import { DOZER } from '../game/constants';
import { clamp, wrapAngle } from '../game/math';
import type { ParticlePool } from '../fx/particles';
import type { WorldEvent } from '../structure/types';
import type { Dozer } from '../vehicle/dozer';
import { heightAt } from './elevation';
import {
  indexNetwork,
  missingSpan,
  polylineLength,
  projectPointToPolyline,
  samplePolyline,
  type RoadNetwork,
  type RoadSegment,
} from './roads';

export interface Pier {
  x: number;
  y: number;
  base: number;
  top: number;
  width: number;
  heading: number;
  segmentId: string;
  first: number;
  end: number;
  wear: number;
  /** Seconds since the column gave way. */
  age?: number;
}

export interface Opening {
  side: number;
  lo: number;
  hi: number;
}

interface Panel {
  segmentId: string;
  side: number;
  edge: number;
  wear: number;
}

type Hit = ReturnType<typeof projectPointToPolyline>;
export interface DriveStep {
  d: Dozer;
  dt: number;
  fx: ParticlePool;
  events: WorldEvent[];
}

const gravity = 17;
export const collapseTime = (p: Pier) => Math.sqrt((2 * (p.top + 0.5 - p.base)) / gravity);
const stage = (wear: number) => Math.floor(wear * 4);
const dot = (heading: number, x: number, y: number) => Math.cos(heading) * x + Math.sin(heading) * y;

/** Keep the leading blade corner (or rear track when backing) against the
 * inside face. A little clearance through the centre permits a pivot. */
export function trackLimit(
  s: RoadSegment,
  h: Hit,
  d: { heading: number; x: number; y: number; bladeWidthMul?: number },
) {
  const side = Math.sign((d.y - h.y) * Math.cos(h.heading) - (d.x - h.x) * Math.sin(h.heading)) || 1;
  const along = Math.sin(d.heading - h.heading) * side;
  const across = Math.abs(Math.cos(d.heading - h.heading));
  const extent =
    along >= 0
      ? DOZER.bladeReach * along + DOZER.bladeHalf * Math.min(d.bladeWidthMul ?? 1, 1.25) * across
      : -DOZER.length * 0.5 * along + 0.82 * across;
  return Math.max(0.24, s.width * 0.5 - extent);
}

/** State belongs to this particular interchange. The retained art reads the
 * same fracture stages, missing panels and support cuts as physical contact. */
export class FreewayDrive {
  private panels: Panel[] = [];
  private lengths = new Map<string, number>();
  revision = 0;
  closures = 0;
  readonly #network: RoadNetwork;
  constructor(
    network: RoadNetwork,
    private decks: RoadSegment[],
    readonly piers: Pier[],
    readonly openings: Opening[],
  ) {
    this.#network = network;
    for (const s of decks) this.lengths.set(s.id, polylineLength(s.points));
  }

  panel(segmentId: string, side: number, edge: number) {
    return this.panels.find((p) => p.segmentId === segmentId && p.side === side && Math.abs(edge - p.edge) <= 4);
  }

  private chip(step: DriveStep, target: Pier | Panel, strength: number, x: number, y: number, z: number) {
    const before = stage(target.wear);
    target.wear = Math.min(1, target.wear + strength);
    if (before === stage(target.wear)) return false;
    const broken = target.wear === 1;
    this.revision++;
    const lift = Math.max(0.08, z - heightAt(this.#network.grade!, x, y));
    step.fx.spawn('concrete', x, y, lift, broken ? 14 : 5, 2.6, 3);
    step.fx.spawn('dust', x, y, lift, broken ? 15 : 4, 1.8, 1);
    step.events.push({
      kind: broken ? 'snap' : 'impact',
      x,
      y,
      z,
      material: 'concrete',
      yardCue: 'concrete',
      mag: broken ? 1.2 : 0.54,
    });
    step.d.lastImpact = 0.16;
    step.d.pitchVel += 0.42;
    return broken;
  }

  /** Test the blade in machine space, including both corners, before the
   * normal solid response removes the incoming speed. Idling cannot grind. */
  supports(step: DriveStep) {
    const { d, dt, fx, events } = step;
    for (const p of this.piers) {
      if (p.age !== undefined) {
        const t = collapseTime(p);
        if (p.age < t) {
          p.age += dt;
          if (p.age >= t) {
            fx.radialDust(p.x, p.y, 1.9, 30);
            fx.spawn('dust', p.x, p.y, 0.22, 24, 4.4, 2.4);
            fx.spawn('concrete', p.x, p.y, 0.32, 16, 3.4, 2);
            events.push({ kind: 'collapse', x: p.x, y: p.y, z: p.base, mag: 1.65, material: 'concrete' });
          }
        }
        continue;
      }
      if (d.deckId || d.fall || Math.abs(p.x - d.x) > 3 || Math.abs(p.y - d.y) > 3) continue;
      const dx = p.x - d.x,
        dy = p.y - d.y,
        r = p.width > 5 ? 0.625 : 0.43;
      const along = dot(d.heading, dx, dy),
        across = Math.abs(dot(d.heading + Math.PI / 2, dx, dy));
      const blade =
        along > 0 &&
        along < DOZER.bladeReach + (d.bladeDown ? 0.22 : 0.1) + r &&
        across < DOZER.bladeHalf * (d.bladeWidthMul ?? 1) + r;
      const range = Math.hypot(dx, dy);
      if (!blade && range > r + 0.49) continue;
      const speed = (dx * d.vx + dy * d.vy) / Math.max(0.1, range);
      const push = Math.max(0, ((d.throttle ?? 0) * along) / Math.max(0.1, range));
      const force = Math.max(0, speed - 1.4) * 0.066 + dt * push * (d.pushT > 0 ? 1.85 : d.bladeDown ? 1.16 : 0.7);
      if (!force) continue;
      const broken = this.chip(step, p, force, p.x, p.y, p.base + 0.57);
      if (broken) {
        const s = indexNetwork(this.#network).segmentById.get(p.segmentId)!;
        (s.cuts ??= []).push({ first: p.first, end: p.end });
        p.age = 0;
        this.closures++;
        for (let i = 0; i < 4; i++) fx.spawn('concrete', p.x, p.y, 0.12 + ((p.top - p.base) * i) / 3, 6, 2.6, 1.2);
        events.push({ kind: 'collapse', x: p.x, y: p.y, z: p.top, mag: 1.16, material: 'concrete' });
      } else if (blade && speed > 0) {
        d.vx -= (speed * dx) / Math.max(0.1, range);
        d.vy -= (speed * dy) / Math.max(0.1, range);
      }
    }
  }

  /** Steer towards a point a blade-length ahead, and damp sideways slip.
   * Reverse follows the tangent with the tail leading. Leave the shared
   * mouths steerable so players can deliberately choose either branch. */
  guide(step: DriveStep, s: RoadSegment, h: Hit) {
    const { d, dt } = step;
    const length = this.lengths.get(s.id)!;
    const wide = s.width > 5;
    const nx = -Math.sin(h.heading),
      ny = Math.cos(h.heading);
    const offset = (d.x - h.x) * nx + (d.y - h.y) * ny;
    const side = Math.sign(offset) || 1;
    const half = s.width * 0.5;
    const mouth = s.portals ? h.t * length < s.portals[0] || (1-h.t)*length < s.portals[1] : wide
      ? h.x < 18.46 || h.x > 74.54 || this.openings.some((g) => g.side === side && h.x >= g.lo && h.x <= g.hi)
      : (h.t * length < 17 && h.t < 0.5 && Math.abs(h.y + ny * side * half - 198) < 3.72) ||
        ((1 - h.t) * length < (s.layer === 2 ? 30 : 18) && Math.abs(h.x + nx * side * half - 44) < 3.72);
    const pose = Math.sin(d.heading - h.heading) * side;
    const outward = (d.vx * nx + d.vy * ny) * side;
    const pressure = pose * (d.throttle ?? 0);
    const dist = Math.abs(offset);
    const limit = trackLimit(s, h, d);
    const panel = this.panel(s.id, side, h.index);
    const through = panel?.wear === 1;
    if (!mouth && dist > limit - 0.04 && (pressure > 0.26 || outward > 2.5 || through)) {
      let open = through;
      if (!open) {
        const wall = panel ?? { segmentId: s.id, side, edge: h.index, wear: 0 };
        if (!panel) this.panels.push(wall);
        // Absorb one ram, then require sustained outward drive or further rams.
        const effort = dt * Math.max(0, pressure) * (d.pushT > 0 ? 1.05 : d.bladeDown ? 0.83 : 0.63);
        open = this.chip(
          step,
          wall,
          effort + Math.min(0.45, Math.max(0, outward - 1.35) * 0.043),
          h.x + nx * side * half,
          h.y + ny * side * half,
          h.elev + 0.3,
        );
        // Hold the nose against the wall while grinding. Steering back into
        // the road or releasing the throttle lets go immediately.
        if (
          !open &&
          pressure > 0.35 &&
          d.yaw * Math.cos(d.heading - h.heading) * side * (d.throttle ?? 0) > 0 &&
          Math.abs(pose) > 0.86
        )
          d.heading -= d.yaw * dt;
      }
      if (open && (outward > 0.1 || pressure > 0.26 || dist > half)) {
        // Walk off a low lip under the machine's weight. A high flyover
        // releases the stalled tracks with enough speed to clear the deck.
        const lift = h.elev - heightAt(this.#network.grade!, h.x, h.y);
        const high = lift > 3.7;
        const clearSpeed = (half - dist + 0.3) / Math.sqrt(Math.max(0.12, (lift * 2) / gravity));
        const kick = Math.max(0, (high ? 5.8 : Math.max(2.4, clearSpeed)) - outward);
        d.vx += nx * side * kick;
        d.vy += ny * side * kick;
        this.launch(d, s, high);
        return;
      }
      if (pressure > 0.26) return;
    }
    const speed = Math.hypot(d.vx, d.vy);
    if (speed < 0.12 || (!mouth && pressure > 0.74)) return;
    const ahead = Math.sign(Math.cos(d.heading - h.heading)) || 1;
    const moving = Math.sign(dot(h.heading, d.vx, d.vy)) || ahead;
    const target = wide ? (Math.abs(offset) > 0.3 ? side : ahead) * 1.48 : 0;
    const forward = samplePolyline(s.points, h.t + (moving * (DOZER.bladeReach + speed * 0.12)) / length);
    const error = target - offset;
    // On a divided roadway ease across to the lane without pointing the
    // blade at a diverging ramp. Heading is also the player's fork choice.
    const correctionAngle = wide ? 0.082 : 0.34;
    const angle =
      forward.heading + (ahead < 0 ? Math.PI : 0) + moving * clamp(error * 0.29, -correctionAngle, correctionAngle);
    const manual = clamp(Math.abs(d.yaw) / 0.65, 0, 1);
    const weight = (1 - 0.96 * manual) * Math.min(1, speed / 1.65) * (mouth ? 0.27 : 1);
    const turn = clamp(wrapAngle(angle - d.heading) * 6.8, -1.95, 1.95) * weight * dt;
    d.heading += turn;
    // The track velocity follows the corrected nose, without adding energy.
    const c = Math.cos(turn),
      sn = Math.sin(turn),
      vx = d.vx;
    d.vx = vx * c - d.vy * sn;
    d.vy = vx * sn + d.vy * c;
    const correction = clamp(error * 2.1, -1.24, 1.24) * weight * dt;
    d.x += nx * correction;
    d.y += ny * correction;
  }

  /** First intact road below the *moving* tracks. The departure deck is
   * excluded until clear, otherwise the shoulder catches the launch. */
  private below(x: number, y: number, ceiling: number, source: string) {
    let z = heightAt(this.#network.grade!, x, y),
      deck: RoadSegment | undefined;
    for (const s of this.decks) {
      if (s.id === source) continue;
      const h = projectPointToPolyline(s.points, x, y);
      if (h.dist > s.width * 0.5 || h.elev > ceiling + 0.015 || h.elev <= z || missingSpan(s, h.index)) continue;
      z = h.elev;
      deck = s;
    }
    return { z, deck };
  }

  launch(d: Dozer, s: RoadSegment, kicked = false) {
    const start = d.elev!;
    const high = (s.layer === 2 || !!s.portals) && start - heightAt(this.#network.grade!, d.x, d.y) > 3.7;
    const vz = kicked ? 3.1 : 0;
    const spin = high ? Math.sign(dot(d.heading, d.vx, d.vy) || d.throttle || 1) : 0;
    // Predict contact to finish a full rotation before landing, even onto
    // an intervening deck. Still sweep against the live surfaces each tick.
    let duration = 0,
      last = start;
    if (spin)
      for (let i = 1; i <= 90; i++) {
        duration = i / 60;
        const z = start + vz * duration - gravity * 0.5 * duration ** 2;
        const floor = this.below(d.x + d.vx * duration, d.y + d.vy * duration, last, s.id);
        if (z <= floor.z) break;
        last = z;
      }
    d.fall = { source: s.id, start, elapsed: 0, angle: 0, vz, spin, duration };
    d.deckId = undefined;
    d.gradePitch = 0;
    d.pitch = d.roll = d.pitchVel = d.rollVel = 0;
  }

  advance(step: DriveStep) {
    const { d, dt, fx, events } = step;
    const fall = d.fall!;
    const floor = this.below(d.x, d.y, d.elev!, fall.source);
    fall.elapsed += dt;
    d.elev! += (fall.vz - gravity * dt * 0.5) * dt;
    fall.vz -= gravity * dt;
    if (fall.spin) {
      // Finish early so the blade clears the pavement as the treads meet it.
      const t = Math.min(1, fall.elapsed / (fall.duration * 0.91));
      fall.angle = fall.spin * 2 * Math.PI * t * t * (3 - 2 * t);
    }
    if (d.elev! > floor.z) return 0;
    d.fall = undefined;
    d.elev = floor.z;
    d.layer = floor.deck?.layer ?? 0;
    d.deckId = floor.deck?.id;
    if (fall.start - floor.z < 0.42) return 0;
    const speed = Math.abs(fall.vz);
    d.vx *= 0.32;
    d.vy *= 0.32;
    d.lastImpact = 0.32;
    d.pitchVel = 0.69;
    d.rideRoll = 0;
    const mag = clamp(speed * 0.19, 0.8, 2.8);
    if (!floor.deck) fx.radialDust(d.x, d.y, 1.04, Math.round(9 * mag));
    events.push({ kind: 'touchdown', x: d.x, y: d.y, z: floor.z, mag, material: 'concrete' });
    const c = Math.cos(d.heading),
      sn = Math.sin(d.heading);
    for (const side of [-1, 1]) {
      const x = d.x - sn * 0.73 * side,
        y = d.y + c * 0.73 * side;
      const lift = Math.max(0, floor.z - heightAt(this.#network.grade!, x, y));
      fx.spawn('dust', x, y, lift + 0.1, 14, 2 + mag, 1.6);
      fx.spawn('concrete', x, y, lift + 0.08, 5, 2.4, 2.6);
    }
    return speed;
  }
}
