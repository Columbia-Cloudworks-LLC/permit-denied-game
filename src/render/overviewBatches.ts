import type { Graphics } from 'pixi.js';
import type { CachedDraw } from './drawCache';

type Piece = CachedDraw & { depth?: number; mobile?: boolean; chunk?: string };
interface Batch {
  members: Piece[];
  command: CachedDraw;
  seen: number;
}

// Keep the exact sorted order. Each band only contains adjacent paint, so a
// moving car or falling wall splits its local run without moving later cuts.
export class OverviewBatches {
  private groups = new Map<string, Batch>();
  // A traffic or FX split changes the Graphics that owns a facade. Keep
  // the original projected vector instructions while that facade is batched.
  private paint = new Map<string, {
    version: Piece['version']; x: number; y: number;
    instructions: Graphics['context']['instructions'];
  }>();
  private frame = 0;
  private version = 0;

  private readonly bins = new Uint32Array(4096);
  private depths = new Float64Array(0);
  private buckets = new Uint16Array(0);
  private indices = new Uint32Array(0);
  private sorted: Piece[] = [];

  clear() {
    this.groups.clear();
    this.paint.clear();
    this.sorted.length = 0;
  }

  // Most entries arrive in the same order each frame. Keep an insertion
  // permutation for this sequence; use a stable full sort on large changes.
  ordered(pieces: readonly (Piece & {depth:number})[]) {
    return this.collect(this.sort(pieces));
  }

  sort(pieces: readonly (Piece & {depth:number})[]) {
    const n = pieces.length;
    if (n > this.depths.length) {
      const capacity = Math.max(n, this.depths.length * 2, 1024);
      this.depths = new Float64Array(capacity);
      this.buckets = new Uint16Array(capacity).fill(512);
      this.indices = new Uint32Array(capacity);
    }
    const {depths, indices, sorted, buckets, bins} = this;
    let changes = n === sorted.length ? 0 : Infinity;
    for (let i=0; i<n; i++) {
      const d = pieces[i]!.depth;
      if (depths[i] !== d) {
        changes++;
        depths[i] = d;
        buckets[i] = Math.max(0, Math.min(bins.length - 1, Math.floor(d / 256) + 512));
      }
    }
    if (changes) {
      sorted.length = n;
      if (changes > 128) {
        // Scatter once in input order. Keep the exact double precision
        // depth alongside the coarse bin for the final stable insertion.
        bins.fill(0);
        for (let i=0; i<n; i++) bins[buckets[i]!]!++;
        let start = 0;
        for (let i=0; i<bins.length; i++) {
          const count = bins[i]!;
          bins[i] = start;
          start += count;
        }
        for (let i=0; i<n; i++) indices[bins[buckets[i]!]!++] = i;
      }
      let budget = n * 8;
      for (let i=1; i<n; i++) {
        let j=i;
        const current=indices[i]!, d=depths[current]!;
        while (j>0) {
          const prior=indices[j-1]!;
          if (depths[prior]! < d || (depths[prior]===d && prior<current)) break;
          indices[j--]=prior;
        }
        indices[j]=current;
        budget -= i-j;
        if (budget < 0) {
          // Bound work on a large jump or many depths clamped to an end bin.
          indices.subarray(0,n).sort((a,b) => depths[a]! - depths[b]! || a-b);
          break;
        }
      }
    }
    for (let i=0; i<n; i++) sorted[i] = pieces[indices[i]!]!;
    return sorted;
  }

  collect(pieces: readonly Piece[]): CachedDraw[] {
    const frame = ++this.frame;
    const output: CachedDraw[] = [];
    let first = 0, band = -Infinity;
    const flush = (end: number) => {
      if (first === end) return;
      const head = pieces[first]!;
      if (end === first + 1) { output.push(head); return; }
      const key = head.key!;
      let group = this.groups.get(key);
      if (!group || !matches(group.members, pieces, first, end)) {
        const members = pieces.slice(first,end);
        const paint = this.paint;
        const command: CachedDraw = { key: 'overview/' + key, version: ++this.version, run(g) {
          for (const member of members) {
            const x = member.offsetX ?? 0, y = member.offsetY ?? 0;
            const key = member.key!;
            const list = g.context.instructions;
            const old = member.depth === undefined ? undefined : paint.get(key);
            // DrawCache clears this context before repainting, marking bounds
            // and GPU data dirty. The instructions already include translation.
            if (old && old.version === member.version && old.x === x && old.y === y) {
              for (const instruction of old.instructions) list.push(instruction);
              continue;
            }
            const start = list.length;
            if (!x && !y) member.run(g);
            else {
              g.save().translateTransform(x, y);
              try { member.run(g); } finally { g.restore(); }
            }
            if (member.depth !== undefined) {
              paint.set(key, {version: member.version, x, y, instructions: list.slice(start)});
            }
          }
        }};
        group = { members, command, seen: frame };
        this.groups.set(key, group);
      }
      group.seen = frame;
      output.push(group.command);
    };
    for (let i=0; i<pieces.length; i++) {
      const c = pieces[i]!;
      // Shadow order has no depth coordinate. Reuse the previous run heads
      // so retiring a caster cannot shift every later block of 64.
      const next = c.depth === undefined ? 0 : Math.floor(c.depth / 1600);
      const anchor = c.depth === undefined && i > first && c.key && this.groups.has(c.key);
      const live = (c.depth === undefined && !c.retain) || !c.key || c.version === undefined || (c.alpha ?? 1) !== 1 ||
        (c.mobile && !c.retain) || (c.chunk && !c.retain);
      if (live || anchor || next !== band || i-first >= (c.depth === undefined ? 64 : 18)) {
        flush(i);
        first = i;
        band = next;
        if (live) {
          // Moving effects need fresh paint, but adjacent effects can share
          // one Graphics without changing their depth relative to buildings.
          if (c.chunk === 'fx' && !c.key && c.alpha === undefined && !c.offsetX && !c.offsetY) {
            const start = i;
            while (i+1 < pieces.length) {
              const p = pieces[i+1]!;
              if (p.chunk !== 'fx' || p.key || p.alpha !== undefined || p.offsetX || p.offsetY) break;
              i++;
            }
            const end = i + 1;
            output.push(end === start+1 ? c : { run(g) {
              for (let j=start; j<end; j++) pieces[j]!.run(g);
            }});
          } else output.push(c);
          first = i + 1;
        }
      }
    }
    flush(pieces.length);
    for (const [key, group] of this.groups) if (group.seen !== frame) this.groups.delete(key);
    // Exclude retired and out-of-view objects without scanning on every frame.
    if (this.paint.size && frame % 90 === 0) {
      const visible = new Set(pieces.map(c => c.key));
      for (const key of this.paint.keys()) if (!visible.has(key)) this.paint.delete(key);
    }
    return output;
  }
}

function matches(old: Piece[], next: readonly Piece[], start: number, end: number) {
  if (old.length !== end-start) return false;
  for (let j=0; j<old.length; j++) {
    const a=old[j]!, b=next[start+j]!;
    if (a !== b && (a.key !== b.key || a.version !== b.version ||
        a.offsetX !== b.offsetX || a.offsetY !== b.offsetY)) return false;
  }
  return true;
}
