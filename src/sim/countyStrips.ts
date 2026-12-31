import { sightBlocked } from '../vehicle/traffic';
import type { VehicleState } from '../vehicle/types';
import type { Town } from '../world/town';
import type { ParticlePool } from '../fx/particles';
import type { Dozer } from '../vehicle/dozer';
import { range, type Point } from '../game/worksSites';
import type { Move } from './countyRoster';

export type Paint = Point & { z: number; angle: number; move: Move; width: number; depth: number };
export type Strip = Paint & { left: number; mask: number; driver: boolean; cars: Set<VehicleState> };
const onDeck = (v: VehicleState, z: number) =>
  !v.layer && !v.afloat && !v.rail && v.dropSpeed === undefined && Math.abs(v.elev - z) < 1.3;
export function covers(p: Paint, o: Point, pad = 0) {
  const x = o.x - p.x,
    y = o.y - p.y;
  return (
    Math.abs(x * Math.cos(p.angle) + y * Math.sin(p.angle)) < p.depth * 0.5 + pad &&
    Math.abs(y * Math.cos(p.angle) - x * Math.sin(p.angle)) < p.width * 0.5 + pad
  );
}
export const signs = (m: Move) => m === 'cones' || m === 'signs';

/** One live strip per discharge. Holes stay open and a strip can catch a
 * particular car just once, even across a substep or a direction change. */
export class HazardStrips {
  readonly live: Strip[] = [];
  grip = 1;
  load = 0;
  touching?: Move;

  land(p: Paint, town: Town) {
    if (this.live.length === 5) this.live.shift();
    let mask = 0;
    for (let i = -3; i <= 3; i++) {
      const x = p.x - (Math.sin(p.angle) * i * p.width) / 7,
        y = p.y + (Math.cos(p.angle) * i * p.width) / 7;
      if (!sightBlocked(town, p.x, p.y, x, y)) mask |= 1 << (i + 3);
    }
    this.live.push({ ...p, mask, left: p.move === 'ice' ? 18 : 11, driver: false, cars: new Set() });
  }

  wash(x: number, y: number, z: number) {
    let count = 0;
    for (const s of this.live) {
      if (!signs(s.move) && s.left > 0 && Math.abs(s.z - z) < 1.3 && Math.hypot(x - s.x, y - s.y) < 8) {
        s.left = 0;
        count++;
      }
    }
    return count;
  }

  trample(q: Point, z: number) {
    for (const s of this.live)
      if (signs(s.move) && Math.abs(s.z - z) < 1.3 && covers(s, q, 0.55)) s.mask &= ~this.lane(s, q, 0.74);
  }

  private lane(s: Strip, q: Point, r: number) {
    const col = (((q.y - s.y) * Math.cos(s.angle) - (q.x - s.x) * Math.sin(s.angle)) * 7) / s.width;
    let mask = 0;
    for (let i = -3; i <= 3; i++) if ((Math.abs(i - col) * s.width) / 7 < r + s.width / 14) mask |= 1 << (i + 3);
    return mask & s.mask;
  }

  step(town: Town, d: Dozer, dt: number, fx: ParticlePool, owner?: VehicleState) {
    this.grip = 1;
    this.load = 0;
    this.touching = undefined;
    let cleared = false;
    for (let i = this.live.length - 1; i >= 0; i--) {
      const s = this.live[i];
      if ((s.left -= dt) <= 0 || !s.mask) {
        this.live.splice(i, 1);
        continue;
      }
      const solid = signs(s.move);
      if (!d.deckId && !d.fall && Math.abs((d.elev ?? 0) - s.z) < 1.3 && range(s, d) < 10) {
        let bits = covers(s, d, 0.95) ? this.lane(s, d, 1.12) : 0;
        if (solid && d.bladeDown) {
          const blade = { x: d.x + Math.cos(d.heading) * 2, y: d.y + Math.sin(d.heading) * 2 };
          if (covers(s, blade, 0.75)) bits |= this.lane(s, blade, 1.42);
        }
        if (bits) {
          this.touching = s.move;
          if (solid) {
            if (d.bladeDown) {
              s.mask &= ~bits;
              cleared = true;
              fx.radialDust(d.x, d.y, 0.45, 6);
            } else {
              this.load = Math.max(this.load, 0.54);
              if (!s.driver) {
                d.heat = Math.min(100, d.heat + (s.move === 'signs' ? 16 : 6));
                d.vx *= 0.48;
                d.vy *= 0.48;
                s.driver = true;
              }
            }
          } else if (s.move === 'brine') {
            this.load = Math.max(this.load, 0.26);
            // Stationary exposure is bounded. Continuing at speed wears the tracks.
            if (Math.hypot(d.vx, d.vy) > 1) d.track = Math.min(100, d.track + dt * 21);
          } else {
            this.grip = Math.min(this.grip, s.move === 'ice' ? 0.08 : 0.17);
            if (s.move === 'grease') this.load = Math.max(this.load, 0.34);
          }
        }
      }
      for (const v of town.vehicles) {
        if (v === owner || s.cars.has(v) || !onDeck(v, s.z) || !covers(s, v, 0.7) || Math.hypot(v.vx, v.vy) < 1.25)
          continue;
        const bits = this.lane(s, v, 0.72);
        if (!bits) continue;
        s.cars.add(v);
        if (solid) {
          s.mask &= ~bits;
          v.vx *= 0.66;
          v.vy *= 0.66;
          fx.radialDust(v.x, v.y, 0.4, 4);
        } else {
          v.omega += Math.sin(v.heading - s.angle) >= 0 ? 1.7 : -1.7;
          v.skidding = true;
          v.vx -= Math.sin(v.heading) * 2.2;
          v.vy += Math.cos(v.heading) * 2.2;
        }
      }
    }
    return cleared;
  }
}
