import { ARMOR } from '../vehicle/armor';
import { range, offset, type Point } from '../game/worksSites';
import type { CountyWorks } from '../game/countyWorks';
import type { Town } from '../world/town';
import type { VehicleState } from '../vehicle/types';
import { createVehicle, wreckFromAbove } from '../vehicle/runtime';
import { vehicleDefinition } from '../vehicle/definitions';
import { roadSurfaceAt } from '../world/roads';
import { terrainTraversalAt } from '../world/terrainFeatures';
import { heightAt } from '../world/elevation';
import { wrapAngle } from '../game/math';
import type { Dozer } from '../vehicle/dozer';
import type { ParticlePool } from '../fx/particles';

export type Escort = { v: VehicleState; role: string; x: number; y: number; h: number; tank: boolean; lost: boolean };
const formation = [
  ['Route', 'state-interceptor'],
  ['Stagecoach', 'car'],
  ['Spare', 'car'],
  ['Halfback', 'guard-humvee'],
  ['Press', 'panel-van'],
  ['Tail', 'guard-humvee'],
];
const north = [
  ['Leopard', 'guard-troop-truck'],
  ['Provost', 'state-interceptor'],
  ['Ice crew', 'dot-dump-truck'],
  ['Maple', 'guard-humvee'],
  ['Relief', 'guard-troop-truck'],
  ['Reserve', 'guard-humvee'],
];
const near = (p: Point, x: number, y: number, w: number, d: number, m: number) =>
  p.x > x - m && p.x < x + w + m && p.y > y - m && p.y < y + d + m;

/** Look for a real avenue long enough to queue the detail nose to tail.
 * Score the line by distance to the approach. Leave an escape lane at spawn
 * and keep the surveyed plow alleys and wildlife parking places clear. */
function avenue(t: Town, focus: Point) {
  const spawn = { x: t.spawnX, y: t.spawnY };
  let score = Infinity;
  let best: (Point & { h: number; count: number; z: number }) | undefined;
  const segments = t.network.segments
    .filter((s) => s.layer === 0 && !s.cuts?.length && !s.supportLost && s.width >= 2.9)
    .map((s) => ({ a: s.points[0], b: s.points[s.points.length - 1] }))
    .filter(({ a, b }) => range(a, b) > 12)
    .map(({ a, b }) => {
      const n = range(a, b),
        h = Math.atan2(b.y - a.y, b.x - a.x);
      const at = Math.min(n, Math.max(0, (focus.x - a.x) * Math.cos(h) + (focus.y - a.y) * Math.sin(h)));
      return { a, n, h, at, dist: range(offset(a, h, at), focus) };
    })
    .sort((a, b) => a.dist - b.dist);
  for (const { a, n, h, at, dist } of segments.slice(0, 120)) {
    if (dist > score) break;
    for (const sign of [-1, 1]) {
      const angle = h + (sign < 0 ? Math.PI : 0);
      for (let delta = -32; delta <= 42; delta += 4) {
        const pos = at + delta * sign;
        if (pos < 2.5 || pos > n - 2.5) continue;
        const front = offset(a, h, pos);
        const distance = range(front, focus);
        if (distance >= score) continue;
        let count = 0,
          z = 0;
        for (; count < 6; count++) {
          const q = offset(front, angle, -count * 4.9);
          if (
            pos - count * 4.9 * sign < 2.5 ||
            pos - count * 4.9 * sign > n - 2.5 ||
            range(q, spawn) < 9.5 ||
            terrainTraversalAt(t.features, q.x, q.y, t.surface) !== 'open' ||
            t.vehicles.some((v) => range(q, v) < 2.65 + vehicleDefinition(v.definitionId).length * v.scale * 0.5) ||
            t.buildings.some((b) => near(q, b.x, b.y, b.w * b.cellSize, b.d * b.cellSize, 2)) ||
            t.props.some((p) => !p.broken && near(q, p.x, p.y, p.w, p.d, 1.75))
          )
            break;
          const road = roadSurfaceAt(t.network, q.x, q.y, 0);
          if (!road.on) break;
          const elev = t.network.grade ? heightAt(t.network.grade, q.x, q.y) : road.elev;
          if (!count) z = elev;
          if (Math.abs(elev - z) > 1.15) break;
        }
        const cost = distance + (6 - count) * 65;
        if (count && cost < score) {
          score = cost;
          best = { ...front, h: angle, count, z };
        }
      }
    }
  }
  return best;
}

export class Motorcade {
  readonly units: Escort[] = [];
  readonly radio?: VehicleState;
  rolling = 0;
  cascade = 0;
  lost = 0;

  private ice = 0;
  private hitAt = -2;
  constructor(
    readonly w: CountyWorks,
    readonly canada: boolean,
    ottawa: boolean
  ) {
    const t = w.town;
    this.radio = w.detail?.standby;
    const road = avenue(t, ottawa ? { x: 550, y: 484 } : { x: t.spawnX, y: t.spawnY });
    if (!road) return;
    const roles = w.command?.base
      ? [
          ['Sentinel', 'guard-troop-truck'],
          ['Escort', 'guard-humvee'],
          ['Convoy', 'guard-troop-truck'],
          ['Flank', 'guard-humvee'],
          ['Reserve', 'guard-humvee'],
          ['Tail', 'guard-troop-truck'],
        ]
      : canada
        ? north
        : formation;
    for (let i = 0; i < road.count; i++) {
      const [role, id] = roles[i];
      const p = offset(road, road.h, -4.9 * i);
      const tank = (canada || !!w.command?.base) && i === 0;
      const tracked = tank && w.trackedArmor;
      const v = createVehicle(tracked ? ARMOR.id : id, p.x, p.y, road.h, i === 2 || i === 1 ? 3 : i % 4);
      v.elev = t.network.grade ? heightAt(t.network.grade, p.x, p.y) : road.z;
      v.parkingBrake = true;
      v.scale = tracked ? 1 : Math.min(4.4 / vehicleDefinition(id).length, id === 'car' ? 1.57 : 1.12);
      v.wreckAfterHits = i === 0 ? 2 : 3;
      t.vehicles.push(v);
      this.units.push({ ...p, v, h: road.h, role, tank, lost: false });
    }
  }
  get front() {
    return this.units[0]?.v;
  }
  get broken() {
    return this.units[0]?.lost || this.lost >= 3;
  }
  member(v: VehicleState) {
    return this.units.some((e) => e.v === v);
  }
  /** A square impact on the glacis rejects the integrated forward step,
   * regardless of the drivetrain. The rear, the cable and a falling wall work. */
  glacis(v: VehicleState, d: Dozer, sub: number, speed: number, fresh: boolean, fx: ParticlePool) {
    const head = this.units[0];
    if (!head?.tank || head.lost || head.v !== v || !v.parkingBrake || v.status !== 'operational') return false;
    const facing = Math.cos(v.heading) * (d.x - v.x) + Math.sin(v.heading) * (d.y - v.y);
    if (facing < 0.55 && d.bladeDown && speed > 1.4) {
      wreckFromAbove(v, 9);
      return false;
    }
    if (speed > 0) {
      const x = Math.cos(d.heading),
        y = Math.sin(d.heading);
      d.x -= x * speed * sub;
      d.y -= y * speed * sub;
      const rebound = fresh && speed > 2.4 && this.w.time - this.hitAt > 1.25;
      const kick = speed + (rebound ? (d.bladeDown ? 2.8 : 5) : 0);
      d.vx -= x * kick;
      d.vy -= y * kick;
      if (rebound) {
        this.hitAt = this.w.time;
        d.heat += d.bladeDown ? 12 : 45;
        d.track += d.bladeDown ? 14 : 40;
        d.lastImpact = 0.55;
        fx.sparks(d.x + x, d.y + y, 1, -x, -y, 2);
        this.w.report('Armor held  /  Hook it or get behind it.', 'alert');
      }
    }
    return true;
  }
  step(dt: number, phase: number, scrambled: boolean, relief: boolean) {
    const { w, units } = this;
    const lead = units[0];
    if (!lead) return;
    if (!this.rolling && (this.canada ? relief : phase >= 2)) this.rolling = 0.001;
    if (this.rolling) this.rolling += dt;
    if (this.cascade) this.cascade += dt;
    this.ice -= dt;
    for (let i = 0; i < units.length; i++) {
      const e = units[i],
        v = e.v;
      const tug = w.line.link?.vehicle === v;
      if (
        !e.lost &&
        (v.status !== 'operational' ||
          (w.carried(v) && Math.hypot(v.vx, v.vy) > 2) ||
          (tug && w.line.link!.tension > 0.28) ||
          v.pivot ||
          (v.bladeHold && (!v.parkingBrake || range(e, v) > 1.5) && !e.tank) ||
          (!this.rolling && !e.tank && range(e, v) > 2.5))
      ) {
        e.lost = true;
        this.lost++;
        v.control = undefined;
        if (!i) {
          this.cascade = 0.001;

          if (!tug && v.status === 'operational') wreckFromAbove(v, 7);
          w.report(
            w.siege?.battle
              ? 'River anchor down  /  Convoy stalled'
              : this.canada || this.w.command?.base
                ? 'Anchor down  /  Relief column moving'
                : 'Route car down  /  Emergency braking',
            'clear'
          );
        }
      }
      if (e.lost || e.tank || w.carried(v)) continue;
      const pile = this.cascade > 0;
      const age = pile ? this.cascade : this.rolling;
      if (!age || age < i * 0.075) continue;
      const run = pile ? 1.15 + i * 0.34 : 3.45;
      if (age > run) {
        if (v.control) {
          v.control = undefined;
          v.parkingBrake = !pile;
        }
        continue;
      }
      v.parkingBrake = false;
      v.sleeping = false;
      v.rest = 0;
      // The escort closes on the pilot. Once comms are lost each driver
      // dodges a different way. A wreck's momentum stays with the physics.
      const bearing = pile && i ? Math.atan2(lead.v.y - v.y, lead.v.x - v.x) : e.h;
      const steering = wrapAngle(bearing - v.heading) + (scrambled && !pile ? (i % 2 ? 1 : -1) * 0.18 : 0);
      const speed = pile ? 9.7 + Math.min(i, 4) : i === 0 ? 4.9 : 5.25;
      v.control ??= { speed, steer: 0, accel: 10 };
      v.control.speed = speed;
      v.control.steer = steering;
      if (this.canada && i === 2 && this.ice <= 0) {
        this.ice = 0.95;
        const q = offset(v, v.heading, -2.2);
        w.detail?.terrain.land({ ...q, move: 'ice', z: v.elev, angle: v.heading, width: 5, depth: 6 }, w.town);
      }
    }
  }
}
