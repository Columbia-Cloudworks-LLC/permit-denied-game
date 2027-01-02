import { Container, Graphics } from 'pixi.js';
import type { GroundMark } from '../structure/types';
import type { SeasonId } from '../world/season';
import type { OverviewMesh } from './overviewMesh';
import { drawGroundMark } from './groundDraw';

/** Marks per Graphics. Matches the batch `addSurfaceMark` drops at the cap, so trimming shifts whole buckets. */
const BUCKET = 24;

interface Bucket { graphic: Graphics; mesh?: OverviewMesh; first?: GroundMark; stamp: number; x0: number; y0: number; x1: number; y1: number }

/**
 * Ground marks in fixed-size buckets by age. A new chip or scrape repaints only the newest
 * bucket instead of every mark on the lot, which is what a collapse does every tick.
 */
export class MarkLayer {
  readonly root = new Container();
  private buckets: Bucket[] = [];
  private season = '';
  rebuilt = 0;

  constructor() {
    this.root.once('destroyed', () => this.invalidate());
  }

  private release(b: Bucket) {
    b.mesh?.destroy();
    b.graphic.destroy({ context: true });
  }

  invalidate(): void {
    for (const b of this.buckets) this.release(b);
    this.buckets = [];
  }

  /** `season` is the paint season (`Town.look`). Returns how many marks sit in buckets that are on screen. */
  update(marks: readonly GroundMark[], season: SeasonId, visible: (x: number, y: number, w: number, d: number) => boolean, Mesh?: typeof OverviewMesh): number {
    this.rebuilt = 0;
    if (season !== this.season) this.invalidate();
    this.season = season;
    const count = Math.ceil(marks.length / BUCKET);
    // The standard mark budget expires complete groups. Keep the survivors
    // in age order and recycle just the outgoing Graphics at the tail.
    if (count > 1 && count === this.buckets.length && marks[0] !== this.buckets[0].first) {
      let skip = 1;
      while (skip < count && this.buckets[skip].first !== marks[0]) skip++;
      if (skip < count) {
        for (let i=0; i<skip; i++) {
          const oldest = this.buckets.shift()!;
          this.buckets.push(oldest);
          this.root.setChildIndex(oldest.mesh?.mesh ?? oldest.graphic, count-1);
        }
      }
    }
    while (this.buckets.length > count) this.release(this.buckets.pop()!);
    let shown = 0;
    for (let k = 0; k < count; k++) {
      const from = k * BUCKET, to = Math.min(marks.length, from + BUCKET);
      let b = this.buckets[k];
      if (!b) {
        b = this.buckets[k] = { graphic: new Graphics(), stamp: NaN, x0: 0, y0: 0, x1: 0, y1: 0 };
        this.root.addChild(b.graphic);
      }
      // Marks fade and retint in place, so the stamp covers what a repaint would read.
      let stamp = to - from;
      for (let i = from; i < to; i++) {
        const m = marks[i]!;
        stamp = stamp * 1.000003 + m.x * 7 + m.y * 13 + m.alpha * 101 + m.w + (m.tint ?? 0) * 1e-3;
      }
      if (b.first !== marks[from] || b.stamp !== stamp) {
        b.first = marks[from];
        b.stamp = stamp;
        this.paint(b, marks, from, to, season, Mesh);
      }
      const on = visible(b.x0, b.y0, b.x1 - b.x0, b.y1 - b.y0);
      (b.mesh?.mesh ?? b.graphic).visible = on;
      if (on) shown += to - from;
    }
    return shown;
  }

  private paint(b: Bucket, marks: readonly GroundMark[], from: number, to: number, season: SeasonId, Mesh?: typeof OverviewMesh): void {
    this.rebuilt++;
    b.graphic.clear();
    // A single five-layer scorch already exceeds Pixi's autobatch limit.
    // Keep mixed stroke / tread buckets on Graphics so painter order is exact.
    let vertices = 0;
    if (Mesh) for (let i = from; i < to; i++) {
      const k = marks[i].kind;
      if (k === 'crack' || k === 'tire' || k === 'season-track') { vertices = 0; break; }
      vertices += k === 'scorch' ? 215 : k === 'dust' || k === 'oil' ? 24 : 3;
    }
    if (Mesh && vertices >= 200) {
      if (!b.mesh) {
        b.mesh = new Mesh(false, vertices * 9);
        const i = this.root.getChildIndex(b.graphic);
        this.root.removeChild(b.graphic);
        this.root.addChildAt(b.mesh.mesh, i);
      }
      b.mesh.beginFaces();
    } else if (b.mesh) {
      const i = this.root.getChildIndex(b.mesh.mesh);
      b.mesh.destroy();
      b.mesh = undefined;
      this.root.addChildAt(b.graphic, i);
    }
    b.x0 = b.y0 = Infinity;
    b.x1 = b.y1 = -Infinity;
    for (let i = from; i < to; i++) {
      const m = marks[i]!;
      b.x0 = Math.min(b.x0, m.x - m.w); b.y0 = Math.min(b.y0, m.y - m.w);
      b.x1 = Math.max(b.x1, m.x + m.w); b.y1 = Math.max(b.y1, m.y + m.w);
      drawGroundMark(b.graphic, m, season, b.mesh);
    }
    b.mesh?.endFaces();
  }
}
