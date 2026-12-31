import type { Graphics } from 'pixi.js';
import { worldToScreen } from '../world/iso';
import type { Sortie } from '../sim/command';
import type { Point } from '../game/worksSites';
import { headingOffset } from './drawIso';
import { clamp } from '../game/math';
import { Flight, type Airframe, type XYZ } from './airframe';
import { helicopter } from './airlift';
import { hornetModel, spiritModel, warthogModel } from './combatJets';
import { clearance, ease, flightTrack, type Track, type Pilot, type Route } from './airRoute';

const dark = 0x152127,
  yellow = 0xffbb34,
  sky = 0x81ece7,
  white = 0xffefc6;
let spirit: Airframe | undefined, warthog: Airframe | undefined;
const hornets: Airframe[] = [];

export function line(g: Graphics, a: Point, b: Point, color: number, width = 2, alpha = 1) {
  g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color, width, alpha });
}
function glint(g: Graphics, p: Point, color: number, r = 5) {
  g.circle(p.x, p.y, r * 2)
    .fill({ color, alpha: 0.24 })
    .circle(p.x, p.y, r)
    .fill(color)
    .circle(p.x, p.y, r * 0.5)
    .fill(white);
}

/** Sample the earlier banked wingtips. A turn leaves a curved wake in
 * the sky rather than a stripe which yaws in lockstep with the nose. */
function wake(g: Graphics, f: Flight, track: Track, tip: XYZ, frame: number) {
  const [x, y, z] = tip;
  const points = [f.point(x, -y, z), f.point(x, y, z)];
  for (let i = 1; i <= 7; i++) {
    const past = track.pose(frame - i * 2.1);
    for (const j of [0, 1]) {
      const p = past.point(x, (j ? 1 : -1) * (y + 0.034 * i * i), z + 0.085 * i);
      const q = points[j];
      line(g, q, p, 0xc0d9e7, 2.4 + 1.12 * i, 0.122 * (1 - i / 8));
      line(g, q, p, 0xf0faff, 1.06 + 0.49 * i, 0.45 * (1 - i / 8));
      points[j] = p;
    }
  }
}

const between = (a: Point, b: Point, u: number) => ({ x: a.x + (b.x - a.x) * u, y: a.y + (b.y - a.y) * u });
function slug(g: Graphics, a: Point, b: Point, color: number) {
  line(g, a, b, 0x27242c, 5.45, 0.32);
  line(g, a, b, color, 3.74, 0.96);
  line(g, between(a, b, 0.32), b, white, 1.62);
}

/** Short-range bursts on the ground and from the relief gunships. */
export function cannon(g: Graphics, origin: Point, hit: Point, frame: number, color: number) {
  const phase = ((frame % 4) + 4) % 4;
  const count = Math.hypot(origin.x - hit.x, origin.y - hit.y) > 104 ? 3 : 1;
  for (let i = 0; i < count; i++) {
    const k = (phase + 4 * i + 1) / (4 * count);
    slug(g, between(origin, hit, k - 0.21 / count), between(origin, hit, k), color);
  }
  if (phase === 0) glint(g, hit, color, 4.1);
  glint(g, origin, color, phase === 0 ? 5.4 : 2.1);
}

export type Run = Route & {
  frame: number;
  hostile?: boolean;
  bursts?: Sortie['bursts'];
  middle?: number;
};

function gunRun(g: Graphics, a: Run, track: Track, gun: XYZ, color: number, shadowOnly: boolean) {
  const { frame, center, heading, ground, bursts, middle = 0, hostile } = a;
  const travel = 11;
  const step = hostile ? 13.2 : 4,
    count = hostile ? 2 : a.type === 'warthog' && a.tight ? 7 : 6;
  if (frame < -step * count - travel || frame > step * count + 6) return;
  // Each tracer travels from where the actual gun was eleven ticks ago
  // to the scheduled ground hit. This also tracks grade through a run.
  for (let i = -count; i <= count; i++) {
    const tick = step * i;
    const since = frame - tick;
    if (since < -travel || since >= 6) continue;
    const at = headingOffset(center.x, center.y, heading, i * (hostile ? 6.7 : 2), 0);
    const b = bursts?.find((v) => v.tick === tick + middle && Math.abs(v.x - at.x) + Math.abs(v.y - at.y) < 0.1);
    if (bursts?.length && !b) continue;
    const hit = worldToScreen(at.x, at.y, (b?.z ?? ground) + 0.19);
    if (shadowOnly) {
      if (since < 0) continue;
      const u = since / 6;
      g.ellipse(hit.x, hit.y, 4 + u * 18, 2 + u * 9).stroke({ color, width: 3.3 * (1 - u), alpha: 0.72 * (1 - u) });
      continue;
    }
    if (since >= 0) {
      if (since < 3) glint(g, hit, color, 6.1 - since * 1.37);
      continue;
    }
    const muzzle = track.pose(tick - travel).point(...gun);
    const u = 1 + since / travel;
    const segment = Math.min(0.17, 19 / Math.max(1, Math.hypot(hit.x - muzzle.x, hit.y - muzzle.y)));
    slug(g, between(muzzle, hit, Math.max(0, u - segment)), between(muzzle, hit, u), color);
    if (u < 0.17) {
      const p = track.pose(frame).point(...gun);
      const dx = hit.x - p.x, dy = hit.y - p.y;
      const k = (1 - 3.9 * u) / Math.max(1, Math.hypot(dx, dy));
      const flare = (length: number, width: number, color: number, alpha: number) => {
        g.poly([
          p.x - dy * k * width, p.y + dx * k * width,
          p.x + dx * k * length, p.y + dy * k * length,
          p.x + dy * k * width, p.y - dx * k * width
        ]).fill({ color, alpha });
      };
      flare(17, 4.5, color, 0.37);
      flare(12, 2.7, color, 1);
      flare(8, 1.67, white, 1);
    }
  }
}

function payload(g: Graphics, a: Run, track: Track) {
  if (a.frame < -42 || a.frame >= 0) return;
  const u = 1 + a.frame / 42;
  const bay = track.pose(-42).point(0, 0, -0.86);
  const impact = worldToScreen(a.center.x, a.center.y, a.ground + 0.19);
  const trajectory = (v: number) => {
    const p = between(bay, impact, v);
    p.y -= 143 * v * (1 - v);
    return p;
  };
  const p = trajectory(u),
    aft = trajectory(Math.max(0, u - 0.052));
  line(g, p, trajectory(Math.max(0, u - 0.14)), 0xffe59d, 4.2, 0.32);
  line(g, p, aft, dark, 5.9);
  line(g, between(p, aft, 0.65), aft, 0xc2d3cf, 3.42);
  glint(g, p, yellow, 2.82);
}

function exhaust(g: Graphics, f: Flight, frame: number) {
  for (const s of [-1, 1]) {
    const y = s * 0.82;
    const plume = 2.19 + 0.29 * Math.sin(frame * 1.17 + s) + 1.74 * ease((frame - 13) / 25);
    const nozzle = f.point(-7.54, y);
    const end = f.point(-7.54 - plume, y);
    const length = Math.hypot(end.x - nozzle.x, end.y - nozzle.y);
    if (length < 0.25) continue;
    const width = Math.min(1, length * 0.21) * 3.54;
    const vx = (end.y - nozzle.y) / length,
      vy = (nozzle.x - end.x) / length;
    const jet = (k: number, r: number, color: number, alpha: number) => {
      const xy: number[] = [];
      for (const [u, w] of [
        [0, 0.89],
        [0.31, 1],
        [0.76, 0.38],
        [1, 0],
        [0.74, -0.34],
        [0.29, -1],
        [0, -0.89],
      ]) {
        const p = between(nozzle, end, k * u);
        xy.push(p.x + w * vx * r, p.y + w * vy * r);
      }
      g.poly(xy).fill({ color, alpha });
    };
    jet(2.89, width * 1.93, 0x8bbbec, 0.22);
    jet(1.35, width * 1.17, 0xff642d, 0.58);
    jet(1, width * 0.81, 0xffb53d, 0.95);
    jet(0.79, width * 0.43, white, 0.95);
  }
}

/** Ground hits, wakes and tracers are behind every airframe in a
 * formation. A second ship's shot must not cross the lead's canopy. */
export function combatFormation(g: Graphics, passes: Run[], shadowOnly: boolean) {
  const aircraft: { f: Flight; model: Airframe; tip: XYZ; wing: boolean; depth: number }[] = [];
  for (const a of passes) {
    const { frame, type, hostile = false } = a;
    const wing = type === 'spirit',
      cf = type === 'hornet';
    if (frame < (wing ? -117 : -79) || frame > (wing ? 60 : 102)) continue;
    const track = flightTrack(a);
    const f = track.pose(frame);
    const model = wing
      ? (spirit ??= spiritModel())
      : cf
        ? (hornets[+hostile] ??= hornetModel(hostile))
        : (warthog ??= warthogModel());
    const glow = hostile ? 0xff5d47 : cf ? 0x67ffdb : yellow;
    if (!wing) gunRun(g, a, track, cf ? [8.51, 0, -0.32] : [8.44, -0.15, -0.25], glow, shadowOnly);
    if (shadowOnly) {
      f.shadow(g, model, a.ground);
      continue;
    }
    if (wing) payload(g, a, track);
    const tip: XYZ = wing ? [-8.89, 24.8, 0.36] : cf ? [-4.08, 5.81, 0.09] : [-0.54, 8.74, 0.19];
    wake(g, f, track, tip, frame);
    if (cf) exhaust(g, f, frame);
    aircraft.push({ f, model, tip, wing, depth: f.depth });
  }
  for (const { f, model, tip, wing } of aircraft.sort((a, b) => a.depth - b.depth)) {
    f.paint(g, model);
    if (!wing) {
      if (f.view.y < 1.19) f.lamp(g, [tip[0], -tip[1], tip[2]], 0xff5450, 0.82);
      if (f.view.y > -1.19) f.lamp(g, tip, 0x75ffd9, 0.82);
    }
  }
}
export function combatPass(g: Graphics, a: Run, shadowOnly: boolean) {
  combatFormation(g, [a], shadowOnly);
}

type Pass = Pick<Sortie, 'x' | 'y' | 'z' | 'kind' | 'angle' | 'age' | 'onFoot'> & {
  lane?: number;
  stagger?: number;
  ground?: number;
  bursts?: Sortie['bursts'];
};

function marines(g: Graphics, a: Pass, f: Flight, shadowOnly: boolean) {
  const { age, angle } = a;
  if (age < 35 || age >= 200) return;
  const point = (x: number, y: number, z: number) => {
    const p = headingOffset(a.x, a.y, angle, x, y);
    return worldToScreen(p.x, p.y, a.z + z);
  };
  const run = clamp((age - 64) / 34, 0, 1),
    scatter = clamp((age - 168) / 32, 0, 1);
  const across = Math.sin(angle) + Math.cos(angle),
    along = Math.cos(angle) - Math.sin(angle);
  const near = across < 0 ? -1 : 1;
  // When the cabin is seen end-on, stagger the descent on either side
  // of the step. The squad converges on the same firing positions.
  const fan = clamp((1 - Math.abs(along)) / 0.92, 0, 1) * Math.sign(along * across || 1);
  const ropeOut = !a.onFoot && age < 72;
  // The outer lines fan out from the sill. Draw the farthest climber first.
  for (const i of [-near, 0, near]) {
    const drop = ease((age - 38 - i * 3) / 23);
    const z = ropeOut ? (1 - drop) * Math.max(0, f.z - a.z - 0.85) : 0;
    const air = clamp(z / 0.63, 0, 1);
    const touchdown = a.onFoot ? 0 : Math.max(0, 1 - Math.abs(age - 63 - i * 3) / 4);
    const x = i * (0.81 + run * 0.99 + scatter * 2.37);
    const sill = -5.2 - i * fan * 0.87;
    const y = sill + run * (3.32 + i * fan * 0.87) - scatter * 7;
    const landing = point(x, y, 0);
    const anchor = f.point(i * 1.44, 1.28 - i * fan * 0.46, -0.39);
    const end = point(i * 0.81, sill, ease((age - 64) / 8) * (f.z - a.z - 0.2));
    const side = (i === -1 ? 1 : -1) * Math.sign(along || 1);
    const face = air > 0.05 ? side : across > 0 ? -1 : 1;
    const p = point(x, y, z);
    // Solve for the upper glove on the projected rope, then let the
    // pack's weight pull the hips back. Release as the boots settle.
    const grip = clamp((p.y - 18 - anchor.y) / Math.max(1, end.y - anchor.y), 0, 1);
    const palm = anchor.x + (end.x - anchor.x) * grip;
    p.x += (palm - face * 4.6 - p.x) * air;
    if (shadowOnly) {
      const fall = clamp(z / Math.max(1, f.z - a.z - 0.85), 0, 1);
      g.ellipse(landing.x, landing.y, 5.7 + fall * 2.6, 2.5 + fall).fill({
        color: dark,
        alpha: 0.31 - 0.23 * fall,
      });
      if (air < 1) g.ellipse(landing.x, landing.y, 4.2, 1.62).fill({ color: dark, alpha: 0.23 * (1 - air) });
    }
    if (!shadowOnly && ropeOut) {
      line(g, anchor, end, 0x222c29, 1.55);
      line(g, anchor, end, 0xc4ac78, 0.47, 0.73);
    }
    if (z > 0 === shadowOnly) continue;
    const walking = (run > 0 && run < 1) || scatter > 0;
    const stride = walking ? Math.sin(age * 0.68 + i) * 3.22 : 0;
    const muzzle = point(x, y + 0.42, z + 0.57);
    const crouch = touchdown * 1.93 + Math.abs(stride) * 0.23;
    const q = (u: number, v: number) => ({ x: p.x + face * u, y: p.y + v + crouch });
    const panel = (color: number, ...corners: number[]) => {
      for (let j = 0; j < corners.length; j += 2) {
        corners[j] = p.x + face * corners[j];
        corners[j + 1] += p.y + crouch;
      }
      g.poly(corners).fill(color);
    };
    // Two-tone sleeves and trouser folds follow the elbow and knee joints.
    const joint = (from: Point, to: Point, r: number, paint: number) => {
      const width = Math.max(0.1, Math.hypot(to.x - from.x, to.y - from.y));
      const sx = ((to.y - from.y) * r) / width,
        sy = ((from.x - to.x) * r) / width;
      const a = from.x,
        b = from.y,
        c = to.x,
        d = to.y;
      g.poly([a - sx, b - sy, a + sx, b + sy, c + sx * 0.78, d + sy * 0.78, c - sx * 0.78, d - sy * 0.78]).fill(
        dark
      );
      g.poly([
        a - sx * 0.49,
        b - sy * 0.49,
        a + sx * 0.79,
        b + sy * 0.79,
        c + sx * 0.56,
        d + sy * 0.56,
        c - sx * 0.24,
        d - sy * 0.24,
      ]).fill(paint);
    };
    for (const s of [1, -1]) {
      const k = s * 1.77;
      const knee = q(k + 1.1 + air * (s === 1 ? 2.6 : 1.13) + s * stride * 0.58 + touchdown, -4.7 - air * 1.63);
      const toe = k + s * stride + s * air * 1.1;
      const sole = -crouch - Math.max(0, -s * stride * 0.51) - air * (s === 1 ? 2.75 : 0.5);
      joint(q(k, -8.1), knee, 1.96, s > 0 ? 0x495741 : 0x788653);
      joint(knee, q(toe, sole - 1), 1.58, 0x49513c);
      g.circle(knee.x, knee.y, 1.21).fill(0x374039);
      panel(
        dark,
        toe - 1.35,
        sole - 2.6,
        toe + 0.87,
        sole - 2.6,
        toe + 2.08,
        sole - 1.13,
        toe + 2.15,
        sole,
        toe - 1.24,
        sole
      );
      panel(
        0x6f6247,
        toe - 0.94,
        sole - 2.35,
        toe + 0.37,
        sole - 2.35,
        toe + 1.53,
        sole - 1.25,
        toe - 0.99,
        sole - 1.25
      );
    }
    // Bedroll, webbing and a clipped armour plate.
    panel(0x2c382f, -5.52, -13.9, -4.1, -15.33, -1.21, -14.2, -1.06, -7.92, -4.42, -7.31, -5.64, -8.25);
    panel(0x67764d, -5.52, -13.9, -4.1, -15.33, -1.21, -14.2, -2.9, -12.93);
    panel(0x99a36a, -5.36, -12.25, -3.61, -11.79, -3.61, -10.74, -5.36, -11.2);
    panel(0x344235, -3.7, -13.42, -0.49, -15.03, 3.24, -13.41, 2.94, -7.33, -2.75, -6.78);
    panel(0x879056, -2.7, -13.35, 0.4, -14.36, 2.37, -12.5, 2.12, -8.72, -2.2, -8.1);
    panel(0x47583b, 0.64, -13.99, 3.24, -13.41, 2.94, -7.33, 1.36, -8.73);
    line(g, q(-2.62, -13.45), q(0.84, -8.58), 0xc6b77f, 0.94);
    line(g, q(-2.89, -8.04), q(2.58, -8.66), dark, 1.18);
    panel(0xe8b354, -0.37, -9.21, 1.11, -9.21, 1.11, -7.82, -0.37, -7.82);
    const shoulder = q(2.21, -12.91),
      elbow = q(5.85, -11.22);
    const glove = air > 0.05 ? q(4.6, -18.1) : q(4.31, -9.92);
    joint(shoulder, elbow, 1.65, 0x849156);
    joint(elbow, glove, 1.32, 0xa7966c);
    g.circle(glove.x, glove.y, 1.32).fill(dark);
    if (air <= 0.05) {
      line(g, q(-2, -9.9), muzzle, dark, 2.18);
      line(g, q(-1, -10.48), muzzle, 0x657069, 0.76);
    }
    const forearm = q(-3.31, -8.21),
      hand = q(air > 0.05 ? 4.48 : 1.31, -9.94);
    joint(q(-2.84, -12.71), forearm, 1.82, 0x96a460);
    joint(forearm, hand, 1.33, 0x727c51);
    g.circle(hand.x, hand.y, 1.37).fill(dark);
    // Helmet rim, angled goggles, crown and an ear cup.
    panel(
      0x243027,
      -3.11,
      -17.16,
      -1.21,
      -19.59,
      2.59,
      -19.24,
      4.03,
      -16.41,
      3.37,
      -13.72,
      1.21,
      -12.83,
      -2.77,
      -14.07
    );
    panel(0x28536a, -0.76, -16.35, 3.72, -16.71, 3.36, -14.53, 0.44, -14);
    panel(0x93e2e9, -0.56, -16.31, 3.52, -16.37, 2.83, -15.43, 0.45, -15.13);
    panel(0x667947, -3.72, -16.1, -3.28, -18.91, -1.43, -20.66, 2.45, -20.33, 4.22, -17.16, 1.49, -16.24);
    panel(0xa6ae70, -3.28, -18.91, -1.43, -20.66, 2.45, -20.33, 3.11, -18.98, -0.33, -18.17);
    panel(0x899960, -0.33, -18.17, 3.11, -18.98, 4.22, -17.16, 1.49, -16.24);
    panel(0x444f35, -3.2, -17.31, -1.51, -17.08, -1.69, -14.47, -3.11, -14.91);
    if (age >= 102 + i * 4 && age <= 160 + i * 7 && age % 6 < 3)
      cannon(g, muzzle, point(i * 1.8, 0, 0.3), age, yellow);
  }
}

export function airSupport(g: Graphics, a: Pass, formationBank?: number, shadowOnly = false, driver?: Pilot) {
  const { age, angle, kind } = a;
  if (kind === 'veto') {
    if (shadowOnly) return;
    const p = worldToScreen(a.x, a.y, a.z);
    for (let i = 0; i < 5; i++) {
      const u = ((age + i * 16) % 80) / 80;
      g.ellipse(p.x, p.y, u * 296, u * 148).stroke({ width: 4, color: sky, alpha: 1 - u });
    }
    return;
  }
  if (kind === 'marine') {
    const dx = Math.min(0, age - 36) * 0.54 + Math.max(0, age - 118) * 0.47;
    const clear = clearance(a, angle, driver, 147, 89);
    const p = clear(
      headingOffset(a.x, a.y, angle, dx, -5.7),
      a.z + 9.62 - 1.65 * ease((age - 73) / 41) + Math.abs(dx) * 0.28
    );
    const flight = new Flight(
      p,
      p.z,
      angle,
      0.06 * Math.sin(age / 12),
      -0.1 * Math.min(1, Math.abs(dx) / 8),
      0.408
    );
    marines(g, a, flight, shadowOnly);
    if (!a.onFoot && Math.abs(dx) < 39) helicopter(g, flight, age / 60, a.z, shadowOnly);
    return;
  }
  if (kind !== 'stealth' && kind !== 'strafe') return;
  if (formationBank !== undefined) {
    const f = new Flight(a, a.z + 7.2, angle, formationBank, 0.09, 0.337);
    const model = (warthog ??= warthogModel());
    if (shadowOnly) return f.shadow(g, model, a.ground ?? a.z);
    return f.paint(g, model);
  }
  const wing = kind === 'stealth',
    middle = wing ? 118 : 104;
  combatPass(
    g,
    {
      center: a,
      heading: angle,
      ground: a.z,
      type: wing ? 'spirit' : 'warthog',
      frame: age - middle,
      middle,
      bursts: a.bursts,
      driver,
      spread: a.lane,
      stagger: a.stagger,
    },
    shadowOnly
  );
}
