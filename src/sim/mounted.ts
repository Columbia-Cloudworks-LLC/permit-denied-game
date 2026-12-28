import { DOZER, POLICE_CRUISE } from '../game/constants';
import { clamp, wrapAngle } from '../game/math';
import type { Dozer } from '../vehicle/dozer';
import type { obstacles } from '../vehicle/traffic';
import { regionById } from '../world/regions';
import { heightAt } from '../world/elevation';
import { surfaceAt } from '../world/terrain';
import type { Town } from '../world/town';
import { cue } from './authority';
import type { SpatialHash } from './spatial';
import type { SolidRef } from './worldSim';

type Solids = SpatialHash<SolidRef>;
type Traffic = ReturnType<typeof obstacles>;
export interface Rider {
  id: number;
  x: number;
  y: number;
  z: number;
  heading: number;
  vx: number;
  vy: number;
  stride: number;
  side: number;
  hop: number;
  dodge: number;
  escape: number;
  retreat: number;
  goalX: number;
  goalY: number;
  steerT: number;
  gait: number;
  // Timers are in simulation seconds, even during an accelerated blade sweep.
  cast: number;
  tether: number;
}

const sq = (x: number, y: number) => x * x + y * y;
const angles = [0, 0.48, -0.48, 0.95, -0.95, 1.44, -1.44, 2.05, -2.05, 2.73, -2.73, Math.PI];
const floor = (t: Town, x: number, y: number) => (t.network.grade ? heightAt(t.network.grade, x, y) : 0);
const bladeFront = DOZER.bladeReach + DOZER.bladeDepth;
export const CAST_TIME = 0.92,
  THROW_TIME = 0.26,
  BOUND_TIME = 1.5,
  JUMP_TIME = 0.57;

// A patrol belongs to county dispatch, independent of civilian population,
// seasonal rolls, and the randomness used for vehicle reinforcements.
export class MountedPatrol {
  readonly riders: Rider[] = [];
  readonly stats = { dodges: 0, catches: 0, casts: 0, snares: 0, jumps: 0 };
  private readonly nearby: SolidRef[] = [];
  private wave = -1;
  private cooldown = 1.6;
  private engaged = false;
  time = 0;

  static forTown(town: Pick<Town, 'regionId' | 'traffic' | 'authority'>) {
    if (town.authority && town.traffic && regionById(town.regionId)?.country === 'CA')
      return new MountedPatrol();
  }

  private constructor() {}
  get bound() {
    return this.riders.some((p) => p.tether > 0);
  }

  private clear(t: Town, hash: Solids, x: number, y: number, r = 0.46) {
    if (
      x < t.minX + r ||
      x > t.maxX - r ||
      y < t.minY + r ||
      y > t.maxY - r ||
      surfaceAt(t.surface, x, y) === 'water' ||
      t.pile.heightAt(x, y) > 1.15
    )
      return false;
    for (const b of hash.query(x - r, y - r, r * 2, r * 2, this.nearby)) {
      if (b.prop?.broken || b.building?.retired || b.building?.fullyDown) continue;
      if (x + r > b.x && x - r < b.x + b.w && y + r > b.y && y - r < b.y + b.d) return false;
    }
    return true;
  }

  private room(t: Town, hash: Solids, p: Rider, angle: number, length: number, radius = 0.46) {
    const c = Math.cos(angle),
      s = Math.sin(angle);
    let z = p.z;
    const count = Math.ceil(length / 0.45);
    for (let i = 1; i <= count; i++) {
      const u = (i * length) / count,
        x = p.x + u * c,
        y = p.y + u * s;
      if (!this.clear(t, hash, x, y, radius)) return ((i - 1) * length) / count;
      const next = floor(t, x, y);
      if (Math.abs(next - z) > 0.45) return ((i - 1) * length) / count;
      z = next;
    }
    return length;
  }

  // The lead rider screens the road, the second covers the opposite flank.
  // Replacements enter well outside blade reach and only on a fresh wave.
  private dispatch(t: Town, d: Dozer, hash: Solids, initial: boolean) {
    for (const id of [0, 1]) {
      if (this.riders.some((p) => p.id === id)) continue;
      const side = id ? 1 : -1;
      for (const offset of [0, 0.21, -0.21, 0.51, -0.51, 0.98, -0.98, 1.57, -1.57, 2.52, -2.52, Math.PI]) {
        const a = d.heading + offset * side,
          dist = (initial ? 15 : 25) + id * 3.3;
        const x = d.x + dist * Math.cos(a) - id * 2.25 * Math.sin(a);
        const y = d.y + dist * Math.sin(a) + id * 2.25 * Math.cos(a);
        if (
          !this.clear(t, hash, x, y, 0.87) ||
          t.pile.heightAt(x, y) > 0.18 ||
          t.vehicles.some((v) => sq(x - v.x, y - v.y) < 5)
        )
          continue;
        const p: Rider = {
          id,
          side,
          x,
          y,
          z: floor(t, x, y),
          vx: 0,
          vy: 0,
          heading: a + Math.PI,
          stride: 0.31 * id,
          hop: 0,
          dodge: 0,
          escape: 0,
          retreat: 0,
          goalX: 0,
          goalY: 0,
          steerT: 0,
          gait: 0,
          cast: 0,
          tether: 0,
        };
        if (this.room(t, hash, p, p.heading, 3) < 3) continue;
        this.riders.push(p);
        break;
      }
    }
  }

  private evade(t: Town, d: Dozer, hash: Solids, p: Rider, sideways: number) {
    // Commit to the closer clear shoulder. A blocked curb favours the other
    // side or a diagonal exit instead of a last-frame flip through the blade.
    let best = -Infinity,
      angle = 0;
    for (const side of [-1, 1]) {
      for (const rake of [0, 0.46, -0.46, 0.95]) {
        const a = d.heading + side * (Math.PI / 2 - rake);
        const score =
          this.room(t, hash, p, a, 4.6) -
          Math.abs(rake) +
          side * clamp(sideways, -1, 1) * 1.6 +
          (p.side === side ? 0.11 : 0);
        if (score > best) {
          best = score;
          angle = a;
        }
      }
    }
    p.escape = angle;
    p.dodge = 0.6;
    p.cast = p.tether = 0;
    p.steerT = 0;
    this.stats.dodges++;
  }

  private ride(t: Town, d: Dozer, hash: Solids, p: Rider, forward: number, lateral: number, range: number) {
    const c = Math.cos(d.heading),
      s = Math.sin(d.heading);
    const pace = Math.hypot(d.vx, d.vy);
    let a = 0,
      speed = 0;
    if (p.dodge > 0) {
      a = p.escape;
      speed = 9;
    } else {
      if (p.steerT <= 0) {
        p.steerT = 0.105;
        const screen = !this.engaged || (range > 6.6 && forward > 5 && !p.retreat);
        const ahead = screen ? 9 + p.id * 3 : clamp(pace * 0.42 - 1.15, -1.15, 5.5);
        const side = screen ? p.id * 2.55 : p.side * (p.tether ? 5.3 : 4.05);
        let x = d.x + c * ahead - s * side - p.x,
          y = d.y + s * ahead + c * side - p.y;
        if (p.retreat) {
          x = p.x - d.x;
          y = p.y - d.y;
        }
        // Keep clear of the nose when crossing between flanks.
        if (!screen && !p.retreat && range < 5 && forward > 0 && Math.abs(lateral) < 2.5) {
          const push = (lateral >= 0 ? 1 : -1) * 6;
          x -= s * push;
          y += c * push;
        }
        const goal = Math.atan2(y, x),
          length = Math.hypot(x, y);
        let best = -Infinity;
        const probe = clamp(length, 0.6, 3.6);
        for (const offset of angles) {
          const dir = goal + offset * p.side;
          const free = this.room(t, hash, p, dir, probe);
          const score = free * 1.55 + Math.cos(offset) * 1.6 + 0.32 * Math.cos(dir - p.heading);
          if (score > best) {
            best = score;
            p.goalX = Math.cos(dir);
            p.goalY = Math.sin(dir);
          }
          if (!offset && free === probe) break;
        }
        p.gait = p.retreat
          ? 8.7
          : Math.min(screen ? (this.engaged ? 2 : 1.25) : 10.6, Math.max(0, (length - 0.24) * 2.4));
      }
      a = Math.atan2(p.goalY, p.goalX);
      speed = p.gait;
    }
    if (p.cast > 0) speed *= 0.48;
    return { vx: Math.cos(a) * speed, vy: Math.sin(a) * speed };
  }

  private lasso(t: Town, d: Dozer, hash: Solids, p: Rider, range: number, forward: number, dt: number) {
    if (
      !this.engaged ||
      p.retreat ||
      p.dodge ||
      p.hop ||
      d.deckId ||
      d.fall ||
      range > 8.4 ||
      range < 2.3 ||
      this.room(t, hash, p, Math.atan2(d.y - p.y, d.x - p.x), range, 0.08) < range
    ) {
      p.cast = p.tether = 0;
      return;
    }
    if (p.tether > 0) {
      p.tether = Math.max(0, p.tether - dt);
    } else if (p.cast > 0) {
      p.cast = Math.max(0, p.cast - dt);
      if (!p.cast && range <= 6.6 && forward < 2.2) {
        p.tether = BOUND_TIME;
        this.stats.snares++;
        cue(t.authority!, 'lasso');
      }
    } else if (this.cooldown <= 0 && range <= 5.8 && Math.abs(forward) < 2.1) {
      this.cooldown = 8.5;
      p.cast = CAST_TIME;
      this.stats.casts++;
    }
  }

  step(t: Town, d: Dozer, hash: Solids, traffic: Traffic, dt: number) {
    const radio = t.authority!;
    this.time += dt;
    this.cooldown = Math.max(0, this.cooldown - dt);
    if (this.wave !== radio.waves && !d.deckId && !d.fall && radio.level !== 'offline') {
      this.dispatch(t, d, hash, this.wave < 0);
      this.wave = radio.waves;
    }
    if (Math.abs(d.odo) > 1 || radio.waves || d.lastImpact > 0) this.engaged = true;
    const c = Math.cos(d.heading),
      s = Math.sin(d.heading);
    const speed = c * d.vx + s * d.vy;
    const width = DOZER.bladeHalf * (d.bladeWidthMul ?? 1);
    for (let i = this.riders.length - 1; i >= 0; i--) {
      const p = this.riders[i];
      const x = p.x - d.x,
        y = p.y - d.y,
        range = Math.hypot(x, y);
      const forward = x * c + y * s,
        lateral = y * c - x * s;
      if (range > 48 || p.retreat >= 3.5) {
        this.riders.splice(i, 1);
        continue;
      }
      if (radio.level === 'offline' || p.retreat) p.retreat += dt;
      p.steerT -= dt;
      p.hop = Math.max(0, p.hop - dt);
      p.dodge = Math.max(0, p.dodge - dt);
      // Speed fixes the time left for the horse's finite sidestep. Estimate
      // lateral drift from yaw and velocity, capped by the rider's sightline.
      const gap = forward - bladeFront - 0.42;
      const closing = speed - c * p.vx - s * p.vy;
      const look = clamp(gap / Math.max(1, closing), 0, 0.57);
      const miss = lateral + look * ((p.vy - d.vy) * c - (p.vx - d.vx) * s - d.yaw * forward * 0.55);
      if (!d.deckId && !d.fall && !p.retreat) {
        if (
          !p.dodge &&
          speed > 1.25 &&
          gap >= -2 &&
          gap < Math.min(6.24, closing * 0.61 + 1.1) &&
          Math.abs(miss) < width + 1.02
        )
          this.evade(t, d, hash, p, lateral);
        // Test actual contact, not the traffic system's predicted box. A
        // glancing pass, a stationary upgrade or a JATO near miss can't win.
        const fast = speed >= POLICE_CRUISE * 1.5;
        const wide = width >= DOZER.bladeHalf * 1.32 && speed >= POLICE_CRUISE;
        if ((fast || wide) && gap <= 0 && gap >= -1.2 && Math.abs(lateral) < width + 0.28) {
          if (!p.dodge) this.evade(t, d, hash, p, lateral);
          p.retreat = dt;
          p.steerT = 0;
          p.dodge = 0.45;
          p.cast = p.tether = 0;
          this.stats.catches++;
          cue(radio, 'mountie-beaten');
        }
      }
      this.lasso(t, d, hash, p, range, forward, dt);
      let { vx, vy } = this.ride(t, d, hash, p, forward, lateral, range);
      if (!p.dodge) {
        for (const other of this.riders) {
          if (p === other) continue;
          const u = p.x - other.x,
            v = p.y - other.y,
            l = Math.hypot(u, v);
          if (l < 2.3 && l > 0.01) {
            vx += (u * (2.3 - l) * 3) / l;
            vy += (v * (2.3 - l) * 3) / l;
          }
        }
        for (const car of traffic.all) {
          if (car.deck || car.prop || car.dozer || sq(p.x - car.x, p.y - car.y) > 25) continue;
          const u = p.x - car.x - car.vx * 0.17,
            v = p.y - car.y - car.vy * 0.17;
          const l = Math.max(0.05, Math.hypot(u, v)),
            detour = car.hw + 1.26 - l;
          if (detour > 0) {
            vx += (u * detour * 6) / l;
            vy += (v * detour * 6) / l;
          }
        }
      }
      const accel = (p.dodge ? 46 : 24) * dt;
      p.vx += clamp(vx - p.vx, -accel, accel);
      p.vy += clamp(vy - p.vy, -accel, accel);
      const nx = p.x + p.vx * dt,
        ny = p.y + p.vy * dt;
      if (this.clear(t, hash, nx, ny) && Math.abs(floor(t, nx, ny) - p.z) < 0.45) {
        p.x = nx;
        p.y = ny;
      } else {
        p.steerT = 0;
        if (p.dodge) p.escape += p.side * 0.48;
        p.vx = p.vy = 0;
      }
      p.z = floor(t, p.x, p.y);
      const moving = Math.hypot(p.vx, p.vy);
      const facing = moving > 0.23 ? Math.atan2(p.vy, p.vx) : Math.atan2(-y, -x);
      const turn = (p.dodge ? 10 : 5.5) * dt;
      p.heading += clamp(wrapAngle(facing - p.heading), -turn, turn);
      p.stride = (p.stride + (moving * dt) / (moving > 4 ? 3.65 : 2.08)) % 1;
      if (
        !p.hop &&
        moving > 3 &&
        t.pile.heightAt(p.x + p.vx * 0.2, p.y + p.vy * 0.2) > 0.27 &&
        t.pile.heightAt(p.x, p.y) < 0.25
      ) {
        p.hop = JUMP_TIME;
        this.stats.jumps++;
      }
    }
  }
}
