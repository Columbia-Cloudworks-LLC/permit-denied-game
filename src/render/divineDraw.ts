import type { Graphics } from 'pixi.js';
import { FLOOR_Z } from '../game/constants';
import { contactPlane, heightAt } from '../world/elevation';
import { depthKey, worldToScreen } from '../world/iso';
import type { Dozer } from '../vehicle/dozer';
import { CARPET_FRINGE, CARPET_RADIUS, offset, type Encounter, type Retribution } from '../sim/retribution';
import { cast, sweep, type Point } from './shadowGeometry';
import type { ShadowLayer } from './shadowLayer';
import { Model, brass, gleam, iron, smooth, tau, unit, type V } from './divineModel';
import { daylight } from './lighting';
import { bullfrog, guardian, halo, salt, silk } from './divineCreatures';
import { cargo, compass, crescent, hydrant, mirage, offering, phone, restLight, wish } from './divineProps';

type Paint = (g: Graphics) => void;
export interface DivineCommand {
  replaces?: import('../vehicle/types').VehicleState;
  airborne?: boolean;
  key: string;
  mobile: true;
  depth: number;
  run: Paint;
  version?: string;
}
type Submit = (cmd: DivineCommand) => void;
type Visible = (x: number, y: number, r: number) => boolean;
interface Options {
  scale?: number;
  pitch?: number;
  roll?: number;
  attached?: boolean;
  shadow?: number;
  sorted?: boolean;
  depth?: number;
  foot?: number;
  /** Geometry not covered by the pose, e.g. breathing or a wing beat. */
  poseKey?: string;
}
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const along = (a: Point, b: Point, t: number) => ({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) });
const turquoise = 0x65e9fc,
  light = 0xfff3be;
const arc = (n: number) => 4 * unit(n) * (1 - unit(n));
const motion = typeof matchMedia === 'function' ? matchMedia('(prefers-reduced-motion: reduce)') : undefined;

// One frame of the town's painter. Props interleave with the real walls,
// trees and cars. Only fittings mounted on the dozer share its foreground pass.
class Scene {
  private id = 0;
  readonly time: number;
  readonly detail: boolean;
  readonly field;
  constructor(
    readonly state: Retribution,
    readonly d: Dozer,
    readonly shade: Pick<ShadowLayer, 'batch'>,
    private submit: Submit,
    readonly visible: Visible,
    readonly overview: boolean,
    effects: boolean,
  ) {
    this.field = state.town.network.grade;
    this.detail = effects && !overview && state.town.weatherDetail === 'on' && !motion?.matches;
    // Match the vehicle rig's 30 Hz idle animation. Travel, jumps and
    // collisions still use the full 60 Hz simulation pose.
    this.time = this.detail ? Math.floor((state.active?.age ?? d.motorTime) * 30 + 1e-6) / 30 : 0;
  }
  ground(p: Point) {
    return this.field ? heightAt(this.field, p.x, p.y) : 0;
  }
  key() {
    return 'divine:' + this.id++;
  }
  send(depth: number, run: Paint, version?: string) {
    this.submit({ depth, run, key: this.key(), mobile: true, version });
  }
  model(p: Point, heading: number, height: number, sculpt: (m: Model) => void, opts: Options = {}) {
    if (!this.visible(p.x, p.y, 4)) return;
    const base = opts.attached && this.d.elev !== undefined ? this.d.elev : this.ground(p);
    const z = base + height;
    const slope = this.field && height < 0.3 ? contactPlane(this.field, p.x, p.y, heading) : undefined;
    const pose = {
      x: p.x,
      y: p.y,
      z,
      heading,
      scale: opts.scale,
      pitch: opts.pitch ?? Math.atan(slope?.pitch ?? 0),
      roll: opts.roll ?? Math.atan(slope?.roll ?? 0),
    };
    const version =
      opts.poseKey === undefined
        ? undefined
        : [
            opts.poseKey,
            daylight().key,
            this.field?.revision,
            this.overview,
            pose.x,
            pose.y,
            z,
            heading,
            pose.pitch,
            pose.roll,
            pose.scale,
          ].join(':');
    // Both paint passes use the same mesh. On a cache hit neither needs it.
    let model: Model | undefined;
    const rig = () => {
      if (!model) {
        model = new Model(pose);
        sculpt(model);
      }
      return model;
    };
    const depth = opts.attached && !this.overview ? 1e6 + 1 : depthKey(p.x, p.y, z) + (opts.depth ?? 0);
    if (opts.shadow !== 0) this.shade.batch(this.key(), version, (g) => rig().shadow(g, opts.shadow));
    if (opts.foot && height < 0.58) this.pool(p, opts.foot, 0x182539, 0.27 * (1 - height / 0.6));
    this.send(depth, (g) => rig().paint(g, opts.sorted), version);
  }

  // Pools and wet patches follow the sampled surface even on a bank.
  pool(p: Point, r: number, color: number, opacity: number, ripple = 0, warning = false) {
    if (!this.visible(p.x, p.y, r) || opacity <= 0.005) return;
    this.send(depthKey(p.x, p.y) - r * 1415, (g) => {
      for (let j = 0; j < 3; j++) {
        const v: number[] = [];
        for (let i = 0; i < 20; i++) {
          const angle = (tau * i) / 20;
          const a = r * (1 - j * 0.22) * (1 + ripple * (0.53 * Math.sin(angle * 5) + 0.42 * Math.cos(angle * 7)));
          const q = offset(p, angle, a);
          const s = worldToScreen(q.x, q.y, this.ground(q) + 0.029);
          v.push(s.x, s.y);
        }
        g.poly(v).fill({ color, alpha: opacity * (0.24 + j * 0.26) });
        if (warning && !j) {
          g.poly(v).stroke({ color: 0x24170f, width: 5 });
          g.poly(v).stroke({ color: 0xfff3ba, width: 2.5 });
        }
      }
    });
  }

  // Split the light cylinder at the depth plane through the receiver. A rising
  // roof or frog occludes the back rays and still catches the front spill.
  beam(p: Point, r: number, power: number) {
    if (!this.visible(p.x, p.y, r + 2)) return;
    const z = this.ground(p),
      t = this.time;
    this.pool(p, r * 1.4, turquoise, 0.49 * power);
    this.pool(p, r * 0.72, light, 0.62 * power);
    const point = (angle: number, rad: number, lift: number) => {
      const q = offset(p, angle, rad);
      const s = worldToScreen(q.x, q.y, lift ? z + lift : this.ground(q) + 0.03);
      return [s.x, s.y];
    };
    for (const side of [-1, 1]) {
      this.send(depthKey(p.x, p.y) + side * r * 1430, (g) => {
        for (let i = 0; i < 14; i++) {
          const a = tau * (i / 28 - 0.125 + (side < 0 ? 0.5 : 0));
          const b = a + tau / 28;
          const strength = (side < 0 ? 0.165 : 0.045) * power;
          g.poly([...point(a, r, 0), ...point(b, r, 0), ...point(b, r * 0.61, 38), ...point(a, r * 0.61, 38)]).fill({
            color: turquoise,
            alpha: strength,
          });
          const spoke = a + 0.1 + 0.049 * Math.sin(i + t * 1.37);
          const w = 0.014 + 0.038 * (0.5 + 0.5 * Math.sin(i * 4.7 + t * 2));
          g.poly([
            ...point(spoke - w, r * 0.97, 0),
            ...point(spoke + w, r * 0.97, 0),
            ...point(spoke, r * 0.62, 30),
          ]).fill({ color: i % 3 ? 0xc4faff : light, alpha: (0.09 + Math.sin(i * 13 + t) * 0.046) * power });
          // Short luminous wall where each rib meets the terrain.
          g.poly([...point(a, r, 0), ...point(b, r, 0), ...point(b, r, 0.15), ...point(a, r, 0.15)]).fill({
            color: 0xc6f4fc,
            alpha: 0.73 * power,
          });
        }
      });
    }
    if (this.detail)
      this.model(
        p,
        0,
        0,
        (m) => {
          for (let i = 0; i < 23; i++) {
            const u = (i * 0.38197 + t * 0.19) % 1;
            const angle = t * 0.52 + i * 2.397;
            const distance = r * (0.7 + Math.sin(i * 7) * 0.34) * (1 - u * 0.36);
            const x = Math.cos(angle) * distance,
              y = Math.sin(angle) * distance;
            const h = u * 13.3;
            const size = 0.076 * Math.sin(u * Math.PI);
            m.rod([x, y, h], [x, y, h + size * 6], size, i % 3 ? light : turquoise, 0.002, 4);
          }
        },
        { depth: r * 1420, shadow: 0, sorted: false },
      );
  }
  splash(p: Point, age: number, color: number, r: number) {
    if (age >= 0.68 || age < 0 || !this.detail) return;
    const u = age / 0.68;
    this.model(
      p,
      0,
      0,
      (m) => {
        for (let i = 0; i < 11; i++) {
          const a = i * 2.4,
            v = r * u * (0.7 + 0.29 * Math.sin(i));
          const z = 0.06 + arc(u) * (1.2 + 0.53 * Math.sin(i * 3));
          const k = 0.12 * (1 - u * 0.8);
          m.oval([Math.cos(a) * v, Math.sin(a) * v, z], [k, k, k * 1.5], i % 4 ? color : gleam, 5, 2);
        }
      },
      { shadow: 0, sorted: false },
    );
  }
}

function plague(s: Scene, e: Encounter) {
  for (const f of e.frogs) {
    const age = e.age - f.born;
    if (!f.size) {
      s.pool(f, 1.31, 0x82ac36, 0.82 * unit(3 - age), 0.23);
      s.splash(f, age, 0xbce951, 2.2);
      continue;
    }
    const small = f.size < 1;
    const u = unit(age / (small ? 0.48 : 0.38));
    // Let individual froglets readjust their stance after the first jump.
    // The stagger comes from their launch angles, never from gameplay RNG.
    const phase =
      small && s.detail && age > 0.68
        ? (s.time - f.born - 0.68 - (0.5 + 0.5 * Math.cos(f.angle * 5.3)) * 1.65) % 2.14
        : -1;
    const hop = arc(phase / 0.26);
    const jump = (small ? 1.2 : 1.75) * arc(u) + hop * f.size * 0.87;
    const squash = arc((age - (small ? 0.48 : 0.38)) / 0.19) + arc((phase - 0.26) / 0.12) * 0.61;
    const yaw = small ? f.angle + hop * 0.19 : Math.atan2(s.d.y - f.y, s.d.x - f.x);
    const time = small ? f.angle : s.time;
    s.model(f, yaw, jump, (m) => bullfrog(m, time, jump * 0.52, squash, small || s.overview), {
      scale: f.size,
      foot: 1.45 * f.size,
      sorted: !small,
      poseKey: `frog:${time}:${jump}:${squash}`,
      pitch: hop ? hop * 0.16 : jump > 0 ? (1 - 2 * u) * 0.29 : undefined,
    });
    if (!small) s.splash(f, age - 0.38, 0xa0b348, 1.66);
  }
}

function rapture(s: Scene, e: Encounter) {
  if (e.stage) return;
  const b = e.target,
    lift = e.lift;
  const w = b ? b.w * b.cellSize : 0,
    d = b ? b.d * b.cellSize : 0;
  const center = b ? { x: b.x + w / 2, y: b.y + d / 2 } : e.spot;
  const radius = b ? Math.max(2.3, Math.hypot(w, d) * 0.53) : 1.95;
  if (!s.visible(center.x, center.y, radius + 2)) return;
  const power = smooth(e.age * 1.8) * smooth((e.length - e.age) * 1.45);
  s.beam(center, radius, power);
  if (b && lift > 0) {
    const height = lift + b.floors * FLOOR_Z;
    s.shade.batch(s.key(), undefined, (g) => cast(g, sweep(center.x, center.y, w, d, 0, lift, height), 0.91));
    // The underside comes out of the soil with the building. The gap between
    // the concrete sill and the old foundation makes the altitude legible.
    const edge = (w + d) * 500;
    const base = (b.elev ?? s.ground(center)) - s.ground(center);
    // A shaded excavation is revealed as the sill separates from the pad.
    s.model(
      center,
      0,
      base + 0.026,
      (m) => {
        m.box([0, 0, -0.026], [w, d, 0.06], 0x796653);
        m.box([0, 0, 0.022], [w - 0.47, d - 0.47, 0.054], 0x3f3841);
        for (let i = -1; i <= 1; i++) m.box([i * w * 0.31, 0, 0.048], [0.17, d - 0.21, 0.079], 0x918374);
      },
      { depth: -edge - 90, shadow: 0, poseKey: `pit:${w}:${d}` },
    );
    s.model(
      center,
      0,
      base + lift,
      (m) => {
        m.box([0, 0, -0.31], [w + 0.08, d + 0.08, 0.62], 0x756d61);
        for (let i = 0; i < 5; i++) {
          const x = w * (i / 5 - 0.4);
          m.box([x, 0, -0.5], [0.21, d + 0.17, 0.48], iron);
          const y = d * 0.5;
          m.rod([x, y, -0.54], [x, y, -1.08 - Math.cos(i) * 0.24], 0.085, 0xad643b);
        }
      },
      { depth: -edge - 82, shadow: 0, poseKey: `foundation:${w}:${d}` },
    );
    if (s.detail)
      s.model(
        center,
        0,
        0,
        (m) => {
          for (let i = 0; i < 19; i++) {
            const a = (tau * i) / 19;
            const x = ((w * 0.5 + 0.19) * Math.cos(a)) / Math.max(0.71, Math.abs(Math.cos(a)));
            const y = ((d * 0.5 + 0.19) * Math.sin(a)) / Math.max(0.71, Math.abs(Math.sin(a)));
            const h = lift * ((s.time * 0.34 + i * 0.71) % 1);
            if (x > w * 0.48 || y > d * 0.48)
              m.box([x, y, h], [0.19, 0.24, 0.18], i % 2 ? 0xb59c73 : 0x6e6459, s.time + i);
          }
        },
        { sorted: false, shadow: 0, depth: edge },
      );
  }
  const roof = (b ? b.floors * FLOOR_Z + 1.55 : 1.76) + lift;
  s.model(center, 0, roof + 0.18 * Math.sin(s.time * 3), (m) => halo(m, 0, Math.min(1.55, radius * 0.52), s.time), {
    depth: radius * 1450,
    shadow: 0,
    roll: 0.18,
    pitch: 0.11,
  });
}

function wine(s: Scene, e: Encounter) {
  const p = e.spot;
  const flowing = !!e.stage;
  const t = s.time;
  const source = e.hydrant;
  if (!source || source.broken || Math.hypot(source.x + source.w / 2 - p.x, source.y + source.d / 2 - p.y) > 0.1)
    s.model(p, e.angle, 0, hydrant, { foot: 0.48, poseKey: 'hydrant' });
  if (!flowing) {
    s.pool(p, 0.92, 0xb32756, 0.64);
    return;
  }
  for (const q of e.spots) s.pool(q, 2.02, 0x98265e, 0.73, 0.22);
  s.model(
    p,
    e.angle,
    0,
    (m) => {
      for (let k = -1; k <= 1; k++) {
        const jet = (u: number): V => [
          0.53 + 2.1 * u * k,
          0.25 * Math.sin(u * 5 + t * 3 + k) * u + k * 0.56 * u,
          0.72 * (1 - u) + arc(u) * (2.68 + k * 0.43 + Math.sin(t * 4 + k) * 0.25),
        ];
        for (let i = 0; i < 9; i++) {
          const u = i / 9;
          m.rod(jet(u), jet(u + 0.108), 0.118 - u * 0.048, i % 3 ? 0xa72a68 : 0xd4569d, 0.092 - u * 0.045, 5);
        }
        if (s.detail)
          for (let i = 0; i < 7; i++) {
            const u = (t * 1.52 + i * 0.143) % 1;
            const [x, y, z] = jet(u);
            m.oval(
              [x + 0.38 * Math.sin(i), y + 0.34 * Math.cos(i), z + 0.14],
              [0.066, 0.08, 0.13],
              i % 3 ? 0xe772ac : 0xffbfda,
              4,
              2,
            );
          }
      }
    },
    { shadow: 0.22, sorted: false },
  );
}

// The two circular segments outside the weave give a boost. Clip each
// fringe to the contact radius and follow the street grade along its arc.
function carpetShadow(s: Scene, e: Encounter) {
  const p = e.spot;
  if (!s.visible(p.x, p.y, CARPET_RADIUS)) return;
  const fringe = Math.acos(CARPET_FRINGE / CARPET_RADIUS);
  const curve = (angle: number, halfWidth: number) => {
    const vertices: number[] = [];
    for (let i = -8; i <= 8; i++) {
      const q = offset(p, e.angle + angle + halfWidth * i / 8, CARPET_RADIUS);
      const v = worldToScreen(q.x, q.y, s.ground(q) + 0.04);
      vertices.push(v.x, v.y);
    }
    return vertices;
  };
  s.send(depthKey(p.x, p.y) - CARPET_RADIUS * 1415, (g) => {
    const half = Math.PI / 2 - fringe;
    const center = [...curve(0, half), ...curve(Math.PI, half)];
    for (const side of [-1, 1]) {
      g.poly(curve(side * Math.PI / 2, fringe)).fill({ color: 0x00ab98, alpha: 0.72 }).stroke({ color: light, width: 2 });
    }
    g.poly(center).fill({ color: 0xb72d13, alpha: 0.51 }).stroke({ color: 0xffb631, width: 2 });
  });
}

function flyingCarpet(s: Scene, e: Encounter) {
  const riding = e.stage === 1 && e.boost > 0;
  if (!e.stage) {
    carpetShadow(s, e);
    s.model(e.spot, e.angle, 0.09, (m) => silk(m, s.time, e.age / 0.66, 0.14, false, s.overview), {
      sorted: false,
      foot: 1.56,
      poseKey: `unroll:${s.time}:${unit(e.age / 0.66)}`,
    });
  } else if (riding) {
    const lift = s.state.rise;
    // The blade touches the leading edge first. Pull the weave under
    // the tracks as they lift, keeping its heading continuous through turns.
    const pickup = smooth((0.85 - e.boost) / 0.19);
    const center = along(e.spot, s.d, pickup);
    const turn = s.d.heading - e.angle;
    const heading = e.angle + Math.atan2(Math.sin(turn), Math.cos(turn)) * pickup;
    s.model(
      center,
      heading,
      lift + mix(0.09, -0.085, pickup),
      (m) => silk(m, s.time, 1, unit(lift), true, s.overview, pickup),
      {
        sorted: false,
        depth: -4,
        shadow: 0.94,
      },
    );
    const d = s.d;
    s.shade.batch(s.key(), undefined, (g) => cast(g, sweep(d.x, d.y, 2.65, 1.7, d.heading, lift, lift + 1.46)));
  } else if (e.boost > 0) {
    s.model(e.spot, e.angle, 0.09, (m) => silk(m, s.time, e.boost, 0.3, false, s.overview), {
      scale: unit(e.boost * 2),
      sorted: false,
    });
  }
}

function intervention(s: Scene, e: Encounter) {
  const t = s.time,
    age = e.age,
    miss = e.stage === 4;
  const locked = e.guided;
  const u = locked ? smooth((age - locked.at) / Math.max(0.02, 6 - locked.at)) : 0;
  const ascent = e.stage === 3 ? unit((age - 6) / 2.48) : 0;
  const tumble = miss ? unit((age - 6) / 0.69) : 0;
  const nose = offset(s.d, s.d.heading, 1.58);
  const p = along(locked ?? nose, e.spot, miss ? tumble : u);
  const heading = locked?.heading ?? s.d.heading;
  const altitude = 1.26 + smooth(age / 2.2) * 1.64 + arc(age / 6) * 0.72 + 0.14 * Math.sin(t * 4);
  const lift = miss ? altitude * (1 - tumble * tumble) : mix(altitude, 0.13, smooth(ascent * 1.67));
  if (!miss) s.beam(e.spot, 1.91, smooth(age * 1.6));
  const bank = Math.sin(t * 2.27) * 0.135;
  // On a miss the rug slips sideways, rolls up and drops away first.
  const slip = smooth(tumble);
  const rollUp = smooth((tumble - 0.31) / 0.69);
  if (tumble < 1)
    s.model(
      offset(p, heading, -slip * 0.81, -slip * 1.25),
      heading,
      lift,
      (m) => silk(m, t, Math.min(age * 2.4, 1 - rollUp), unit(lift), false, s.overview, 1 - smooth(ascent * 5) - slip),
      {
        scale: 0.86 * (1 - rollUp * 0.96),
        sorted: false,
        roll: bank + slip * 1.27,
        pitch: -0.075,
        depth: 2,
        poseKey: `flight:${t}:${unit(age * 2.4)}:${unit(lift)}:${ascent}`,
      },
    );
  const air = e.stage === 3 ? altitude + ascent * ascent * 15 : lift;
  if (miss && tumble >= 1) {
    s.pool(e.spot, 1.91, 0x8daf36, 0.77, 0.24);
    s.splash(e.spot, age - 6.69, 0x9ebe47, 1.98);
  }
  const jump = unit(ascent * 2.4) + arc(tumble);
  // Rotate about the frog's center of mass, not the ground under its feet.
  // The two offsets keep that pivot on the ballistic arc through a full roll.
  const yaw = heading + 0.13 * Math.sin(2 * t);
  const spin = s.detail ? tau * slip : 0;
  const pivot = 1.12;
  const seat = offset(p, yaw, 0, pivot * Math.sin(spin));
  const impact = miss ? arc((age - 6.69) / 0.23) : 0;
  s.model(
    seat,
    yaw,
    air + 0.075 + pivot * (1 - Math.cos(spin)) + s.ground(p) - s.ground(seat),
    (m) => bullfrog(m, t, jump, impact, s.overview),
    {
      roll: bank * (1 - ascent) * (1 - slip) + spin,
      scale: 0.79 * (1 - 0.6 * smooth((ascent - 0.54) / 0.46)),
      depth: 12,
      foot: 1.02,
      poseKey: `passenger:${t}:${jump}:${impact}`,
    },
  );
  if (ascent > 0) s.model(p, heading, air + 3.06, (m) => halo(m, 0, 0.73, t), { shadow: 0, depth: 15, roll: bank });
}

function forecast(s: Scene) {
  const e = s.state.forecast(s.d);
  if (!e) return;
  const t = s.time, a = e.angle;
  const attached = e.kind === 'salt' || e.kind === 'alarms';
  const p = attached ? s.d : e.spot;
  const radius = 1.2 + Math.min(2, s.state.run.warningSeconds);
  const safe = ['rest','wishes','tithe','guilt','interest','crescent'].includes(e.kind);
  if (e.kind === 'carpet') carpetShadow(s, e);
  else for (const at of e.spots.length ? e.spots : [p]) {
    s.pool(at, e.spots.length ? radius*.52 : radius, safe ? turquoise : brass, .76, .06, true);
  }
  if (e.kind === 'rapture' || e.kind === 'intervention') s.beam(p,radius*.65,.46);
  // Anchor the omen to the cab so a tall facade cannot swallow the entire warning.
  s.model(s.d,a,3.45 + .18*Math.sin(t*4),m=>{
    switch(e.kind) {
      case 'intervention':
      case 'frog': bullfrog(m,t,0,0,true); break;
      case 'angel': guardian(m,t,0); break;
      case 'rapture':
      case 'cheek': halo(m,0,1.4,t); break;
      case 'wine': hydrant(m); break;
      case 'tithe': offering(m,t,0); break;
      case 'salt': salt(m,1,t); break;
      case 'desert': mirage(m,0); break;
      case 'rest': restLight(m,t); break;
      case 'guilt': phone(m,t,0); break;
      case 'carpet': silk(m,t,1,.5,true,true); break;
      case 'wishes': wish(m,1,t); break;
      case 'interest': cargo(m,t,0); break;
      case 'alarms': compass(m,0,0); break;
      case 'crescent': crescent(m,t); break;
    }
  },{attached:true,scale:.83,shadow:0});
}

function littleMiracles(s: Scene) {
  const { state, d, time } = s;
  const warned = state.warning;
  const shows = (who: 'Jesus' | 'Yahweh' | 'Allah') =>
    (state.shake > 0 && state.extras?.[who]) || (warned && (warned === 'intervention' || state.run.speaker === who));
  if (shows('Jesus'))
    s.model(offset(d, d.heading, -0.27, -0.55), d.heading, 2.64, (m) => halo(m, 0, 0.61, time), {
      attached: true,
      shadow: 0,
      roll: 0.31,
      pitch: 0.13,
    });
  if (shows('Yahweh'))
    s.model(
      offset(d, d.heading, 1.38, 0.18),
      d.heading + Math.PI,
      d.bladeDown ? 0.68 : 1.02,
      (m) => bullfrog(m, time, 0, 0, true),
      { attached: true, scale: 0.39, shadow: 0 },
    );
  if (shows('Allah'))
    s.model(offset(d, d.heading, -0.7, 0.91), d.heading, 0.89, (m) => silk(m, time, 1, 0.5, true, true), {
      attached: true,
      scale: 0.34,
      roll: 0.72,
      shadow: 0,
      sorted: false,
    });
}

function act(s: Scene, e: Encounter) {
  const { d, time: t } = s;
  const p = e.spot,
    a = e.angle,
    z = e.age;
  const bob = 0.12 * Math.sin(t * 3.6);
  const hit = e.stage ? smooth(1 - (e.length - z) / 1.5) : 0;
  switch (e.kind) {
    case 'frog':
      plague(s, e);
      break;
    case 'rapture':
      rapture(s, e);
      break;
    case 'carpet':
      flyingCarpet(s, e);
      break;
    case 'intervention':
      intervention(s, e);
      break;
    case 'wine':
      wine(s, e);
      break;
    case 'cheek':
    case 'angel': {
      const h = Math.atan2(d.y - p.y, d.x - p.x);
      const travel = e.kind === 'angel' ? smooth((2 - e.cooldown) / 0.7) : 1;
      const q = offset(along(e.departure ?? p, p, travel), h, 0.93);
      // Storefronts draw as a single run ending at the near corner. A
      // guardian on the south or east facade shares that corner's order.
      const b = e.target;
      let depth = 0;
      if (b) {
        const x = b.x + b.w * b.cellSize,
          y = b.y + b.d * b.cellSize;
        if (q.x >= x || q.y >= y) depth = Math.max(0, depthKey(x, y) - depthKey(q.x, q.y) + 550);
      }
      s.pool(q, 1.46, brass, 0.51);
      const close = e.cooldown > 0 ? smooth(e.cooldown) : 0;
      if (e.kind === 'angel')
        s.model(q, h, 3.17 + bob + 2.1 * arc(travel), (m) => guardian(m, t, close), {
          depth,
          pitch: 0.19,
          roll: bob * 0.55 + arc(travel) * 0.39,
          poseKey: `guardian:${t}:${close}`,
        });
      else
        s.model(
          q,
          h,
          1.46 + bob,
          (m) => {
            // A sprung brass bumper bolted to the bottom of the halo.
            halo(m, 0, 1.23, t);
            for (const side of [-1, 1]) {
              const y = side * 0.78;
              m.rod([0.94, y, 0], [0.94, y, 0.58 - close * 0.41], 0.12, iron, 0.15);
              m.rod([0.94, y, 0.08], [0.94, y, -0.11], 0.18, brass);
            }
            const z = 0.61 - 0.41 * close;
            m.box([0.94, 0, z], [0.33, 2.19, 0.24], brass);
            for (const side of [-1, 1]) m.box([0.95, side * 0.79, z + 0.14], [0.31, 0.42, 0.18], iron);
          },
          { depth, pitch: -1.05 + close * 0.5, roll: 0.12 * Math.sin(t * 2) },
        );
      break;
    }
    case 'tithe':
      if (!e.stage)
        s.model(p, a, 1.04 + bob, (m) => offering(m, t, e.held), {
          pitch: 0.07 + bob,
          roll: 0.27 * Math.cos(t * 2),
          foot: 0.86,
        });
      else s.splash(p, 1.8 - e.length + z, brass, 1.55);
      break;
    case 'salt':
      for (const side of [-1, 1]) {
        const track = offset(d, d.heading, 0, side * 0.81);
        if (e.buildup > 0 && (d.throttle ?? 0) > .25) {
          s.splash(offset(track,d.heading,-.82), z % .6, 0xfff9ec, .84);
        }
        const near = side * (Math.cos(d.heading) - Math.sin(d.heading)) > 0;
        s.model(track, d.heading, 0.34, (m) => salt(m, e.buildup / 1.5, t), { attached: near, shadow: 0.6 });
      }
      break;
    case 'desert':
      for (const k of [-1, 0, 1]) {
        const sign = offset(p, Math.PI / 4, 0, k * 1.77);
        s.model(sign, a + k * 1.76, 0, (m) => mirage(m, k), { foot: 0.42, roll: 0.12 * Math.sin(t * 2 + k) });
      }
      break;
    case 'rest':
      e.spots.forEach((q, i) => {
        const coasting = Math.abs(d.throttle ?? 0) <= .15;
        s.pool(q, coasting ? 2.2 : 1.26, coasting ? turquoise : brass, coasting ? .8 : .31 + bob);
        s.model(q, a, 0, (m) => restLight(m, t + i), { foot: 0.68 });
      });
      break;
    case 'guilt':
      if (hit < 0.8)
        s.model(p, 0, 0.04, (m) => phone(m, t, hit), { foot: 1.06, pitch: -hit * 1.8, scale: 1 - 0.46 * hit });
      if (e.stage) s.splash(p, 1.5 - e.length + z, 0xd33731, 1.7);
      break;
    case 'wishes':
      if (!e.stage)
        e.spots.forEach((q, i) => {
          s.pool(q, 1.27, [0x69c774, turquoise, brass][i], 0.42);
          s.model(q, a, 0.17 + 0.13 * Math.sin(t * 3 + i), (m) => wish(m, i, t), { foot: 0.72, roll: bob * 0.4 });
        });
      else if (z < 4) s.splash(e.spots[e.stage - 1], z - 2.8, brass, 1.3);
      break;
    case 'interest': {
      const release = e.stage ? smooth((z + 1.8 - e.length) * 1.2) : 0;
      if (release < 1)
        s.model(p, a, 0, (m) => cargo(m, t, release), {
          foot: 1.21,
          scale: 1 - release * 0.62,
          poseKey: release ? undefined : 'copper',
        });
      if (e.stage) s.splash(p, z + 1.8 - e.length, brass, 1.72);
      break;
    }
    case 'alarms': {
      const bearing = a - (Math.PI / 2) * (1 - smooth((z - e.stage * 1.95) * 4)) * (e.stage ? 1 : 0);
      s.model(d, bearing, 3.87 + bob, (m) => compass(m, e.stage, e.cooldown ? e.buildup : 0), {
        attached: true,
        scale: 1.25,
        pitch: bob * 0.65,
        roll: 0.1 * Math.sin(t * 2.2),
        shadow: 0.43,
      });
      break;
    }
    case 'crescent':
      s.beam(p, 3.93, 0.48);
      s.model(p, -0.76 + Math.sin(t) * 0.29, 4.84 + bob, (m) => crescent(m, t), {
        scale: 1.31,
        pitch: -0.13,
        roll: 0.24,
        shadow: 0,
      });
      break;
  }
}

export function submitDivine(
  state: Retribution,
  d: Dozer,
  shadows: Pick<ShadowLayer, 'batch'>,
  submit: Submit,
  visible: Visible,
  overview: boolean,
  effects: boolean,
) {
  if (!state.active && !state.warning && !state.shake) return;
  const scene = new Scene(state, d, shadows, submit, visible, overview, effects);
  if (state.warning) forecast(scene);
  else if (state.shake) littleMiracles(scene);
  if (state.active) act(scene, state.active);
}
