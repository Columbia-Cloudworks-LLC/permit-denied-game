import { bladePoints, type Dozer } from '../vehicle/dozer';
import type { WorldEvent } from '../structure/types';
import type { MonumentImpact } from '../structure/monument';

// Lincoln Memorial Reflecting Pool. Units are two metres. Unlike flood water,
// this is a sealed basin with a fixed waterline and a driveable floor.
export const POOL = { x: 104, y: 387, w: 309, d: 25.45, level: 0.16, bed: -0.065 };
const { x, y, w, d } = POOL;
export const inPool = (a: number, b: number) => a >= x && a < x + w && b >= y && b < y + d;
export const SCAR_STRIDE = 2 * w;
type Wake = { x: number; y: number; dx: number; dy: number; age: number; speed: number; cut: boolean };
type Breaker = { x: number; y: number; dx: number; dy: number; length: number; age: number };
export class ReflectingPool {
  readonly contains = inPool;
  // Half-unit squares, grouped into 16-unit strips for retained rendering.
  scars = new Map<number, Set<number>>();
  wakes: Wake[] = [];
  splash?: Breaker;
  private wakeDistance = 0;
  fork() {
    const copy = new ReflectingPool();
    copy.scars = structuredClone(this.scars);
    copy.wakes = this.wakes.map((wake) => ({ ...wake }));
    copy.splash = this.splash && { ...this.splash };
    copy.wakeDistance = this.wakeDistance;
    return copy;
  }
  step(rig: Dozer, dt: number, fromX: number, fromY: number, events: WorldEvent[]) {
    for (const wake of this.wakes) wake.age += dt;
    while (this.wakes.length && this.wakes[0].age > 1.28) this.wakes.shift();
    if (this.splash && (this.splash.age += dt) > 4.5) this.splash = undefined;
    if (rig.fall || rig.deckId || rig.x < x - 5 || rig.x > x + w + 5 || rig.y < y - 5 || rig.y > y + d + 5) return;
    const vx = rig.vx,
      vy = rig.vy,
      speed = Math.hypot(vx, vy);
    const wet = inPool(rig.x, rig.y);
    if (wet) {
      const drag = Math.exp(-0.45 * dt);
      rig.vx *= drag;
      rig.vy *= drag;
    }
    const dx = rig.x - fromX,
      dy = rig.y - fromY;
    const travel = Math.hypot(dx, dy);
    if (travel > 4) return;
    if (wet && speed > 0.25 && travel > 0) {
      if (!inPool(fromX, fromY))
        events.push({
          kind: 'snap',
          x: rig.x,
          y: rig.y,
          z: POOL.level,
          mag: 0.3 + Math.min(0.5, speed * 0.06),
          yardCue: 'splash',
        });
      this.wakeDistance += travel;
      if (this.wakeDistance >= 0.46 || !this.wakes.length) {
        this.wakeDistance %= 0.46;
        this.wakes.push({
          x: rig.x,
          y: rig.y,
          dx: vx / speed,
          dy: vy / speed,
          speed: Math.min(1, speed / 9),
          age: 0,
          cut: rig.bladeDown,
        });
      }
    }
    if (!rig.bladeDown) return;
    const blade = bladePoints(rig),
      a = blade[0],
      b = blade[blade.length - 1];
    const slices = Math.max(1, Math.ceil(travel / 0.22)),
      samples = Math.ceil(Math.hypot(a.x - b.x, a.y - b.y) / 0.19);
    let cut = false;
    for (let j = 0; j <= slices; j++)
      for (let i = 0; i <= samples; i++) {
        const px = a.x + ((b.x - a.x) * i) / samples - (dx * j) / slices,
          py = a.y + ((b.y - a.y) * i) / samples - (dy * j) / slices;
        if (!inPool(px, py)) continue;
        const col = Math.floor((px - x) * 2),
          row = Math.floor((py - y) * 2),
          strip = col >> 5;
        let cells = this.scars.get(strip);
        if (!cells) this.scars.set(strip, (cells = new Set()));
        const key = col + row * SCAR_STRIDE;
        if (!cells.has(key)) {
          cells.add(key);
          cut = true;
        }
      }
    if (cut && rig.bladeLanded)
      events.push({
        kind: 'snap',
        x: blade[2].x,
        y: blade[2].y,
        z: POOL.level,
        mag: 0.47,
        material: 'concrete',
        yardCue: 'concrete',
      });
  }
  impact({ building, x0, y0, x1, y1 }: MonumentImpact, events: WorldEvent[]) {
    if (building.monument?.definition.figure !== 'obelisk') return;
    // Clip the *fallen shaft*, so glancing blows only throw a short curtain.
    const dx = x1 - x0,
      dy = y1 - y0,
      span = Math.hypot(dx, dy);
    if (!span) return;
    let lo = 0,
      hi = 1;
    for (const [start, delta, left, right] of [
      [x0, dx, x, x + w],
      [y0, dy, y, y + d],
    ]) {
      if (Math.abs(delta) < 1e-8) {
        if (start <= left || start >= right) return;
        continue;
      }
      const a = (left - start) / delta,
        b = (right - start) / delta;
      lo = Math.max(lo, Math.min(a, b));
      hi = Math.min(hi, Math.max(a, b));
    }
    if (hi <= lo) return;
    this.splash = { x: x0 + dx * lo, y: y0 + dy * lo, dx: dx / span, dy: dy / span, length: span * (hi - lo), age: 0 };
    events.push({ kind: 'snap', x: this.splash.x, y: this.splash.y, z: POOL.level, mag: 2.4, yardCue: 'splash' });
  }
}
