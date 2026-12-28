import { clamp, wrapAngle } from '../game/math';
import type { Dozer } from '../vehicle/dozer';
import { rubbleBetween, sightBlocked } from '../vehicle/traffic';
import { heightAt } from '../world/elevation';
import { footpaths, type Walk } from '../world/footpaths';
import { DISTRICT } from '../world/regions';
import type { Town } from '../world/town';
import { cue } from './authority';

export interface FieldAgent {
  id: number;
  path: Walk;
  along: number;
  x: number;
  y: number;
  z: number;
  heading: number;
  stride: number;
  evade: number;
  /** Uninterrupted time following this dozer with a clear view. */
  watch: number;
  sightIn: number;
  hasSight: boolean;
}

const REPORT_TIME = 2.4;
const distance2 = (x: number, y: number) => x * x + y * y;

function reverse(p: FieldAgent) {
  p.along = p.path.length - p.along;
  p.path = p.path.back;
}

function patrol(t: Town, p: FieldAgent, d: Dozer, dt: number) {
  const run = p.evade > 0;
  const pace = run ? 3.8 : p.id ? 1.04 : 0.87;
  const travel = p.watch ? 0 : pace * dt;
  let a = p.path;
  if (travel && p.along + travel >= a.length) {
    // Continue around the block, favouring the driver's direction when
    // shadowing them and the opposite direction when getting out of the way.
    let best = -Infinity,
      next = a.back;
    for (const leg of a.to.links) {
      if (leg.kind !== 'sidewalk' || t.pile.heightAt(leg.to.x, leg.to.y) > 0.46) continue;
      const dist = Math.hypot(d.x - leg.to.x, d.y - leg.to.y);
      const score = (run ? dist : -dist) + (leg === a.back ? -4 : 0);
      if (score > best) {
        next = leg;
        best = score;
      }
    }
    p.along -= a.length;
    p.path = a = next;
  }
  if (travel) {
    const along = Math.min(a.length, p.along + travel);
    const x = a.from.x + a.dx * along;
    const y = a.from.y + a.dy * along;
    if (t.pile.heightAt(x, y) > 0.46) {
      p.along = Math.max(0, p.along);
      reverse(p);
      return;
    }
    p.along = along;
    p.x = x;
    p.y = y;
    p.z = t.network.grade ? heightAt(t.network.grade, x, y) : 0;
    p.stride = (p.stride + travel / (run ? 1.94 : 1.38)) % 1;
  }
  const face = p.watch ? Math.atan2(d.y - p.y, d.x - p.x) : Math.atan2(a.dy, a.dx);
  p.heading += clamp(wrapAngle(face - p.heading), -dt * 7, dt * 7);
}

// One two-person surveillance detail. Simulation is deliberately independent
// of the selected sky, camera, civilian density and the police RNG.
export class CiaDetail {
  readonly agents: FieldAgent[] = [];
  reports = 0;
  private wave = -1;
  private active = false;
  private cooldown = 0;
  private observer?: FieldAgent;

  static forTown(t: Town) {
    if (t.regionId !== DISTRICT.id || !t.authority || !t.traffic) return;
    const routes = t.pedestrians?.sidewalks ?? footpaths(t).sidewalks;
    if (routes.length) return new CiaDetail(routes);
  }

  private constructor(private readonly sidewalks: readonly Walk[]) {}

  // Patrol real sidewalks. Further sightings on this large map enter on a
  // dispatch wave well ahead of the driver, never beside a moving blade.
  private post(t: Town, d: Dozer, initial: boolean) {
    const c = Math.cos(d.heading),
      s = Math.sin(d.heading);
    for (const id of [0, 1]) {
      if (this.agents.some((p) => p.id === id)) continue;
      const side = id ? -4.9 : 4.7,
        ahead = (initial ? 6.4 : 34) + id * 2.5;
      const tx = d.x + c * ahead - s * side,
        ty = d.y + s * ahead + c * side;
      let best = initial ? 100 : 225,
        path: Walk | undefined;
      for (const leg of this.sidewalks) {
        if (leg.length < 0.65) continue;
        const x = (leg.from.x + leg.to.x) / 2,
          y = (leg.from.y + leg.to.y) / 2;
        const score = distance2(x - tx, y - ty);
        if (
          score >= best ||
          distance2(x - d.x, y - d.y) < (initial ? 5.5 : 26) ** 2 ||
          this.agents.some((p) => distance2(x - p.x, y - p.y) < 7 ** 2) ||
          t.pile.heightAt(x, y) > 0.35 ||
          t.vehicles.some((v) => distance2(x - v.x, y - v.y) < 2)
        )
          continue;
        best = score;
        path = (d.x - x) * leg.dx + (d.y - y) * leg.dy > 0 ? leg : leg.back;
      }
      if (!path) continue;
      const x = (path.from.x + path.to.x) / 2,
        y = (path.from.y + path.to.y) / 2;
      this.agents.push({
        id,
        path,
        x,
        y,
        along: path.length / 2,
        z: t.network.grade ? heightAt(t.network.grade, x, y) : 0,
        heading: Math.atan2(path.dy, path.dx),
        stride: id * 0.35,
        evade: 0,
        watch: 0,
        sightIn: 0,
        hasSight: false,
      });
    }
  }

  step(t: Town, d: Dozer, dt: number) {
    const radio = t.authority!;
    if (radio.level === 'offline') {
      this.agents.length = 0;
      this.observer = undefined;
      return;
    }
    const ground = !d.deckId && !d.fall;
    if (this.wave !== radio.waves && ground) {
      this.post(t, d, this.wave < 0);
      this.wave = radio.waves;
    }
    if (Math.abs(d.odo) > 0.7 || d.lastImpact > 0) this.active = true;
    this.cooldown = Math.max(0, this.cooldown - dt);
    for (let i = this.agents.length - 1; i >= 0; i--) {
      const p = this.agents[i];
      const x = d.x - p.x,
        y = d.y - p.y;
      const range = Math.hypot(x, y);
      if (range > 58) {
        if (this.observer === p) this.observer = undefined;
        this.agents.splice(i, 1);
        continue;
      }
      p.evade = Math.max(0, p.evade - dt);
      if (ground && !p.evade && (range < 3.2 || distance2(x + d.vx * 0.56, y + d.vy * 0.56) < 2.65 ** 2)) {
        p.evade = 1.45;
        if (p.path.dx * x + p.path.dy * y > 0) reverse(p);
      }
      const canWatch =
        this.active &&
        !this.cooldown &&
        ground &&
        !p.evade &&
        range <= 14 &&
        (!this.observer || this.observer === p);
      p.sightIn -= dt;
      if (!canWatch) {
        p.hasSight = false;
        p.sightIn = 0;
      } else if (p.sightIn <= 0 || p.watch + dt >= REPORT_TIME) {
        // Recheck on the actual transmission step, even on a substepped pass.
        p.sightIn = 0.1;
        p.hasSight = !sightBlocked(t, p.x, p.y, d.x, d.y) && !rubbleBetween(t, p.x, p.y, d.x, d.y);
      }
      if (!p.hasSight) {
        p.watch = 0;
        if (this.observer === p) this.observer = undefined;
      } else {
        this.observer = p;
        p.watch += dt;
        if (p.watch >= REPORT_TIME) {
          // Advance only the next scheduled wave. The director still owns
          // reinforcement caps, HQ damage, unit choice and the actual spawn.
          radio.waveT -= Math.min(3, Math.max(0, radio.waveT - 0.8));
          cue(radio, 'cia-report');
          this.reports++;
          this.cooldown = 16;
          this.observer = undefined;
          p.watch = 0;
        }
      }
      patrol(t, p, d, dt);
    }
  }
}
