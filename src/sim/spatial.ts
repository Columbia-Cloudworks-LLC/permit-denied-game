/** Cell index bias, so negative cells pack into one non-negative integer key. */
const BIAS = 0x80000;
const SPAN = 0x100000;

export class SpatialHash<T> {
  private readonly cells = new Map<number, T[]>();
  /** Reused per query: items spanning several cells are reported once. */
  private readonly seen = new Set<T>();

  constructor(private readonly cellSize: number) {}

  /** Emptied buckets, reused so a hash rebuilt every step does not churn arrays. */
  private readonly spare: T[][] = [];

  clear(): void {
    for (const bucket of this.cells.values()) {
      bucket.length = 0;
      this.spare.push(bucket);
    }
    this.cells.clear();
  }

  /** Replacing one owner's geometry can require inserting before its neighbours.
   * A replacement keeps the order of equal-ranked items within that owner. */
  insert(x: number, y: number, w: number, d: number, item: T, before?: (existing: T) => boolean): void {
    const size = this.cellSize;
    const x0 = Math.floor(x / size), x1 = Math.floor((x + w) / size);
    const y0 = Math.floor(y / size), y1 = Math.floor((y + d) / size);
    for (let iy = y0; iy <= y1; iy++) {
      for (let ix = x0; ix <= x1; ix++) {
        const key = (ix + BIAS) * SPAN + (iy + BIAS);
        const bucket = this.cells.get(key);
        if (bucket) {
          const at = before ? bucket.findIndex(before) : -1;
          if (at < 0) bucket.push(item);
          else bucket.splice(at, 0, item);
        } else {
          const fresh = this.spare.pop() ?? [];
          fresh.push(item);
          this.cells.set(key, fresh);
        }
      }
    }
  }

  /** Remove one insertion, using the same world bounds. Empty cells release their occupants. */
  remove(x: number, y: number, w: number, d: number, item: T): void {
    const size = this.cellSize;
    const x1 = Math.floor((x + w) / size), y1 = Math.floor((y + d) / size);
    for (let iy = Math.floor(y / size); iy <= y1; iy++) {
      for (let ix = Math.floor(x / size); ix <= x1; ix++) {
        const key = (ix + BIAS) * SPAN + (iy + BIAS);
        const bucket = this.cells.get(key);
        if (!bucket) continue;
        const i = bucket.indexOf(item);
        if (i >= 0) bucket.splice(i, 1);
        if (!bucket.length) { this.cells.delete(key); this.spare.push(bucket); }
      }
    }
  }

  /** Conservative broad phase for an entire assembly. Use the actual
   * extrema to include a part that ends exactly on a cell boundary.
   * The optional overlap test must be pure: items can span several buckets. */
  hasCells(minX: number, minY: number, maxX: number, maxY: number, overlaps?: (item: T) => boolean): boolean {
    const x0 = Math.floor(minX / this.cellSize), x1 = Math.floor(maxX / this.cellSize);
    const y0 = Math.floor(minY / this.cellSize), y1 = Math.floor(maxY / this.cellSize);
    for (let iy = y0; iy <= y1; iy++) {
      for (let ix = x0; ix <= x1; ix++) {
        const bucket = this.cells.get((ix + BIAS) * SPAN + (iy + BIAS));
        if (bucket && (!overlaps || bucket.some(overlaps))) return true;
      }
    }
    return false;
  }

  query(x: number, y: number, w: number, d: number, out: T[]): T[] {
    out.length = 0;
    const size = this.cellSize;
    const x0 = Math.floor(x / size), x1 = Math.floor((x + w) / size);
    const y0 = Math.floor(y / size), y1 = Math.floor((y + d) / size);
    if (x0 === x1 && y0 === y1) {
      const bucket = this.cells.get((x0 + BIAS) * SPAN + (y0 + BIAS));
      if (bucket) for (let i = 0; i < bucket.length; i++) out.push(bucket[i]!);
      return out;
    }
    for (let iy = y0; iy <= y1; iy++) {
      for (let ix = x0; ix <= x1; ix++) this.collect(this.cells.get((ix + BIAS) * SPAN + (iy + BIAS)), out);
    }
    this.seen.clear();
    return out;
  }

  /** For indexes containing a single, zero-area insertion per item. No item
   * can occur in two buckets, so a point query needs no deduplication set. */
  queryPoints(x: number, y: number, w: number, d: number, out: T[]): T[] {
    out.length = 0;
    const size = this.cellSize;
    const x0 = Math.floor(x / size), x1 = Math.floor((x + w) / size);
    const y0 = Math.floor(y / size), y1 = Math.floor((y + d) / size);
    for (let iy = y0; iy <= y1; iy++) {
      for (let ix = x0; ix <= x1; ix++) {
        const bucket = this.cells.get((ix + BIAS) * SPAN + (iy + BIAS));
        if (bucket) for (let i = 0; i < bucket.length; i++) out.push(bucket[i]!);
      }
    }
    return out;
  }

  /** Append a bucket's items not yet reported in this query. */
  private collect(bucket: T[] | undefined, out: T[]): void {
    if (!bucket) return;
    for (let i = 0; i < bucket.length; i++) {
      const item = bucket[i]!;
      if (this.seen.has(item)) continue;
      this.seen.add(item);
      out.push(item);
    }
  }
}
