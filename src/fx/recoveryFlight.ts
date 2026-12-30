import { FLOOR_Z, ISO_H, ISO_Z } from '../game/constants';
import { worldToScreen } from '../world/iso';
import { projectPointToPolyline } from '../world/roads';
import type { Dozer } from '../vehicle/dozer';
import type { AudioBus } from '../audio/synth';
import type { RoofHit } from '../sim/recovery';
import type { EncoreWorld } from './encoreWorld';
import type { ParticlePool } from './particles';
import { CrownStrike } from './crownStrike';

export const CONTACT = 3.56;
const clamp = (t: number) => Math.max(0, Math.min(1, t));
const ease = (v: number) => {
  const t = clamp(v);
  return t * t * (3 - 2 * t);
};
const tau = Math.PI * 2;

/** Sampled in seconds. The driver in the mission, its steering and its wallet
 * never enter this path. The same pose drives the machine and the winch lines. */
export class RecoveryFlight {
  readonly strike?: CrownStrike;
  readonly pose: Dozer;
  readonly focus: { x: number; y: number };
  private time = 0;
  private readonly sightlines = new Map<number, [number, number]>();
  lapCover(id: number) {
    const window = this.sightlines.get(id);
    if (!window) return 1;
    const [start, end] = window;
    return 1 - 0.72 * ease((this.time - start + 0.36) / 0.36) * ease((end + 0.46 - this.time) / 0.46);
  }
  private readonly route?: (t: number) => { x: number; y: number; heading: number };
  constructor(
    readonly from: Dozer,
    hit: RoofHit | undefined,
    private world: EncoreWorld,
    fx: ParticlePool,
    readonly delay = 0,
    private readonly longTow = false
  ) {
    this.pose = { ...from, pitch: 0, roll: 0, lastImpact: 0 };
    if (hit) this.strike = new CrownStrike(hit, from.x, from.y, from.heading, fx);
    if (delay) this.route = this.loop();
    const p = this.sample(CONTACT + 0.15);
    this.focus = worldToScreen(p.x, p.y, p.elev);
  }
  get local() {
    return this.time - this.delay;
  }
  get airborne() {
    return this.local >= 0.95;
  }
  // Paint the lap above the finish line. The cutaway should no longer
  // open a hotel just because a track passes near its entrance.
  get foreground() {
    return this.delay > 0 || this.airborne;
  }
  // Let existing facade fades close while the tracks leave the ground.
  get clearOfStreet() {
    return this.delay > 0 || this.local >= 2.23;
  }
  get lifted() {
    return this.local >= 2.17;
  }
  get departed() {
    return this.local > 5.64;
  }
  get sinceImpact() {
    return this.local - CONTACT;
  }
  private tangent = 0;
  get finishHeading() {
    return this.route ? this.tangent : this.from.heading;
  }
  private loop() {
    const d = this.from;
    const road = this.world.view.network.segments
      .filter((s) => s.points.length > 1 && !s.supportLost && s.roadClass !== 'driveway')
      .map((s) => ({ ...projectPointToPolyline(s.points, d.x, d.y), width: s.width }))
      .sort((a, b) => a.dist - b.dist)[0];
    const a = road?.heading ?? d.heading;
    const h = Math.cos(a - d.heading) >= 0 ? a : a + Math.PI;
    const dx = Math.cos(h),
      dy = Math.sin(h);
    // Test both lanes before committing to a racetrack. A return loop that
    // passes through a facade repeatedly opens the player's interior cutaway.
    this.tangent = h;
    const center = road ? (road.y - d.y) * dx - (road.x - d.x) * dy : 0;
    const preferred = Math.sign(center || 1);
    const enter = Math.atan2(Math.sin(h - d.heading), Math.cos(h - d.heading));
    const pivot = .115 * Math.abs(enter) / (Math.PI / 2);
    const candidates = [1, 0.78, 0.54, 0.34].flatMap((scale) =>
      [preferred, -preferred].map((side) => {
        // The far lane sits two radii from the start. Reserve the blade
        // overhang at the curb so it clears spectators and mailboxes.
        const space = road && road.dist < road.width / 2 + 1 ? road.width / 2 + center * side - 1.52 : 6.5;
        const diameter = Math.max(1.25, Math.min(7,space));
        const wide = Math.min(8.1, 2.9 + diameter * .88) * scale;
        const turn = side * diameter * .5 * scale;
        const path = (u: number) => {
          // Counter-rotate the tracks first, then pull away. Ease off on
          // the two hairpins so the blade never snaps around the apex.
          const t = ease((u - pivot) / (1 - 2*pivot));
          const phase = t * tau;
          const angle = phase + .29 * Math.sin(2 * phase),
            along = Math.sin(angle) * wide,
            cross = (1 - Math.cos(angle)) * turn;
          const steer = Math.atan2(Math.sin(angle) * turn, Math.cos(angle) * wide);
          return {
            x: d.x + along * dx - cross * dy,
            y: d.y + along * dy + cross * dx,
            heading: d.heading + enter * (pivot ? ease(Math.min(u,1-u) / pivot) : 1)
              + steer - side * .07 * Math.sin(angle),
          };
        };
        let penalty = .3 * (7 - diameter) + 2 * (1 - scale) + (side === preferred ? 0 : 0.3);
        const sightlines = new Map<number, [number, number]>();
        for (let i = 0; i <= 40; i++) {
          const time = i / 40;
          const p = path(time);
          for (const b of this.world.view.buildings) {
            if (b.retired || b.fullyDown) continue;
            const dist = Math.max(b.x - p.x, p.x - b.x - b.w * b.cellSize, b.y - p.y, p.y - b.y - b.d * b.cellSize);
            if (dist < 2.4) penalty += (2.4 - dist) ** 2;
            // Test the whole blade against the projected roof, including
            // raised signs. A centre ray alone misses the outside track.
            const top = b.elev + b.floors * FLOOR_Z + Math.min(3.8, b.placeRoofHeight ?? 0.45);
            const entry = Math.max(0, b.x - p.x - 1.55, b.y - p.y - 1.55);
            const exit = Math.min(b.x + b.w * b.cellSize - p.x + 2.1, b.y + b.d * b.cellSize - p.y + 2.1);
            if (exit < entry || (d.elev ?? 0) + (entry * 2 * ISO_H) / ISO_Z > top) continue;
            penalty += 0.6;
            const at = this.delay * time;
            sightlines.set(b.id, [sightlines.get(b.id)?.[0] ?? at, i === 40 ? at + 2.17 : at]);
          }
        }
        return { path, penalty, sightlines };
      })
    );
    const best = candidates.sort((a, b) => a.penalty - b.penalty)[0]!;
    for (const [id, span] of best.sightlines) this.sightlines.set(id, span);
    return best.path;
  }
  sample(t: number): Dozer {
    const d = this.from,
      hit = this.strike?.hit;
    const h = d.heading,
      dx = Math.cos(h),
      dy = Math.sin(h),
      z = d.elev ?? 0;
    const sign = this.strike?.snag ?? (Math.sin(h * 2 + 0.6) >= 0 ? 1 : -1);
    const lead = clamp((t - 2.17) / (CONTACT - 2.17)),
      lift = ease(lead);
    const s = t - CONTACT;
    const skid = ease(s / 0.6),
      rebound = Math.sin(Math.PI * clamp(s / 0.62));
    const tip = Math.max(0, (hit?.enter ?? 9) - 0.75);
    const through = Math.min(8, hit ? hit.exit - hit.enter : 5);
    // Let the sling take up the rebound before the fast climb. A finish
    // mostly along Z also clears the skyline on a southeast pull.
    const release = Math.max(0, s - 0.68);
    const flyaway = Math.max(0, s - 1.14);
    // Close to a facade, the lateral swing can cancel almost all the
    // approach in projection. Hoist clear, then accelerate into the lip.
    const close = hit ? ease((3.8 - tip) / 2.4) : 0;
    const approach = 0.3 * lead * lead + 0.7 * lift;
    const dist =
      tip * (approach + close * (lead ** 5 - approach)) +
      through * (0.08 * clamp(s / 0.48) + 0.92 * skid) +
      34 * release * release;
    const rise = (hit ? hit.top - z : 8.6) * lift;
    const sag = Math.sin(lead * Math.PI);
    const cross = sign * (0.56 * sag - 0.45 * rebound + 1.1 * skid);
    const yaw = sign * (0.29 * sag - (hit ? 0.54 : 0.13) * rebound + 0.94 * skid + 0.19 * Math.sin(6 * s) * skid);
    const roll =
      sign *
      (-0.44 * sag +
        0.22 * lift +
        (hit ? 0.68 : 0.24) * rebound +
        tau * ease((s + (hit ? 0 : 0.15)) / 0.97) +
        0.21 * skid * Math.sin(7 * s));
    const pitch =
      -0.57 * sag + 0.17 * lift + (hit ? 0.42 : -0.16) * rebound - 0.88 * skid + 0.36 * skid * Math.sin(8 * s);
    const height =
      z +
      rise +
      sag * (2.65 + 2.35 * close * lift) +
      0.08 * lift +
      rebound * (hit ? 1.48 : 0.42) +
      // In Gas Leak's very long tow the foreshortened approach
      // carries the roll over the back wall. Let the taut line lift
      // the tracks clear of that wall *after* the blade catches.
      (this.longTow && hit ? 6.95 : 2.35) * skid +
      57 * release * release +
      315 * flyaway ** 3;
    return {
      ...this.pose,
      x: d.x + dx * dist - dy * cross,
      y: d.y + dy * dist + dx * cross,
      elev: height,
      heading: h + yaw,
      motorTime: d.motorTime + t,
      fall: { source: 'airlift', start: 0, elapsed: t, duration: 5.64, angle: pitch, roll, spin: 0, vz: 0 },
    };
  }
  skip() {
    this.time = 12;
  }
  step(age: number, audio: AudioBus) {
    const prev = this.local;
    this.time = age;
    const t = this.local,
      crossed = (n: number) => prev < n && t >= n;
    if (this.route && prev < 0) {
      const d = this.world.driver;
      const p = this.route(clamp(age / this.delay));
      d.odo += Math.hypot(d.x - p.x, d.y - p.y);
      Object.assign(d, p);
      this.world.tracks(p.x, p.y, p.heading);
    }
    if (crossed(0.95)) audio.noiseBurst(0.26, 0.13, 1800);
    if (crossed(1.73)) audio.noiseBurst(0.91, 0.22, 300);
    if (crossed(2.17)) {
      audio.impact(1);
      this.world.tracks(this.from.x, this.from.y, this.from.heading);
    }
    if (this.airborne && !this.departed) Object.assign(this.pose, this.sample(t));
    if (!this.strike || t < CONTACT) return;
    if (crossed(CONTACT)) {
      audio.impact(1.45);
      audio.noiseBurst(0.27, 0.26, 1320);
    }
    if (crossed(CONTACT + this.strike.release)) audio.collapse(1.2);
    this.strike.advance(this.sinceImpact);
  }
}
