import { bladePoints, type Dozer } from '../vehicle/dozer';
import type { WorldEvent } from '../structure/types';

// Game coordinates. The river is at the low end (north), the head pond south.
// Each chamber gets its own pair of lower mitre gates. The ninth, upper pair
// holds back the canal, so the flight can empty without draining the head pond.
export const LOCKS = {
  x: 600,
  low: 530,
  count: 8,
  length: 49.9 / 2,
  width: 9.7 / 2,
  rise: 24.1 / 2 / 8,
  river: 0.16,
  winch: 594,
};
const { x, low, count, length, rise, river, width, winch } = LOCKS;
export const gateY = (i: number) => low + i * length;
export const lockLevel = (i: number) => river + (i + 1) * rise;

export class OttawaLocks {
  time = 0;
  // Head above the lower sill, in world units. The navigable pool below the
  // sill stays full, even after the upper water has run through the paddles.
  chambers = Array.from({ length: count }, (_, i) => ({
    i,
    y: gateY(i),
    head: rise,
    tripped: false,
    angle: 0,
    flow: 0,
    spray: 0,
    opened: false,
  }));
  get cleared() {
    return this.chambers.filter((c) => c.opened).length;
  }
  get tripped() {
    return this.chambers.filter((c) => c.tripped).length;
  }
  get discharged() {
    return this.out * width * length * 8;
  } // cubic metres
  private out = 0;
  private surge = 0;
  get pulse() {
    return this.surge;
  }
  fork() {
    const copy = new OttawaLocks();
    copy.chambers = this.chambers.map((c) => ({ ...c }));
    copy.out = this.out;
    copy.time = this.time;
    copy.surge = this.surge;
    return copy;
  }
  contains(a: number, b: number) {
    return Math.abs(a - x) < width / 2 && b >= low && b < gateY(count);
  }
  step(d: Dozer, dt: number, fromX: number, fromY: number, events: WorldEvent[]) {
    if (!(dt > 0)) return;
    this.time += dt;
    const near = !d.fall && !d.deckId && d.y > low - 6 && d.y < gateY(count) + 6 && Math.abs(d.x - x) < 11;
    const blade = near && d.bladeDown ? bladePoints(d) : [];
    const dx = d.x - fromX,
      dy = d.y - fromY;
    const sweep = Math.hypot(dx, dy) < 3;
    const water = (a: number, b: number, z: number, mag: number) =>
      events.push({ kind: 'snap', x: a, y: b, z, mag, yardCue: 'splash' });
    for (const c of this.chambers) {
      const z = lockLevel(c.i);
      if (
        !c.tripped &&
        blade.some((p) => {
          const t = sweep
            ? Math.max(0, Math.min(1, ((p.x - winch) * dx + (p.y - c.y) * dy) / (dx * dx + dy * dy || 1)))
            : 0;
          return (
            Math.hypot(p.x - winch - t * dx, p.y - c.y - t * dy) < 0.83 ||
            (Math.abs(p.y - c.y) < 0.62 && Math.abs(p.x - x) < width / 2)
          );
        })
      ) {
        c.tripped = true;
        c.spray = 1;
        events.push({ kind: 'snap', x: winch, y: c.y, z, mag: 0.7, material: 'metal' });
        water(x, c.y, z, 1.2);
      }
      c.spray = Math.max(0, c.spray - dt * 0.66);
    }
    // Move a finite volume downhill. Each paddle vents the head above its sill.
    // Never transfer more than the downstream pool can accept.
    for (const c of this.chambers) {
      const lower = this.chambers[c.i - 1];
      c.flow = 0;
      if (!c.tripped) continue;
      // If the next pool is full its overflow bypass leads to the river.
      // Each operating gate can vent independently in either direction of travel.
      const free = lower ? Math.max(0, rise - lower.head) : 0;
      const volume = Math.min(c.head, dt * 1.18 * Math.sqrt(c.head / rise));
      c.head -= volume;
      c.flow = volume / dt;
      const received = Math.min(free, volume);
      if (lower) lower.head += received;
      this.out += volume - received;
      if (c.head < 0.03 || c.angle > 0) {
        c.angle = Math.min(1, c.angle + dt * 1.18);
        if (c.angle === 1 && !c.opened) {
          c.opened = true;
          c.spray = 1;
          water(x, c.y, lockLevel(c.i - 1), 1.4);
          if (this.cleared === count) {
            this.surge = 1;
            water(x, low, river, 2.8);
          }
        }
      }
    }
    this.surge = Math.max(0, this.surge - dt / 4);
    if (!near) return;
    const throat = Math.abs(d.x - x) <= width / 2 && Math.abs(fromX - x) <= width / 2;
    const wet = this.contains(d.x, d.y);
    if (wet) {
      if (!this.contains(fromX, fromY)) water(d.x, d.y, lockLevel(Math.floor((d.y - low) / length)), 0.7);
      const drag = Math.exp(-dt * 1.3);
      d.vx *= drag;
      d.vy = d.vy * drag - dt * (0.6 + this.surge * 1.8);
    }
    // The top stop gates hold the canal even after the flight opens. The
    // towpath stays clear and a raised blade can't slip through the bottom pair.
    if (throat) {
      for (let i = 0; i <= count; i++) {
        const y = gateY(i);
        if ((i < count && this.chambers[i].angle > 0.74) || Math.abs(d.y - y) > 1.16) continue;
        d.y = y + (fromY < y ? -1.16 : 1.16);
        d.vy = 0;
      }
    }
  }
}
