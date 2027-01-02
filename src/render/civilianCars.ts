import { wheelPanels, type Wheel } from './wheelPanels';
import { vehicleDefinition } from '../vehicle/definitions';
import { partPose } from '../vehicle/runtime';
import type { VehicleState } from '../vehicle/types';
import { illuminate, sideLight } from './lighting';
import { PartSkin } from './modularVehicle';
import { shade } from './palette';
import type { Vertex } from './vehiclePainter';

const rubber = 0x161d25,
  trim = 0x293643,
  alloy = 0xa9bbc4,
  bright = 0xe0ebec;
const lamp = 0xfff6da,
  amber = 0xffac3a,
  brake = 0xff4135;
const sides = [-1, 1];
type Line = [number, number];
type Point = [number, number, number];
type Surface = (u: number, v: number) => Point;

// Dimensions are fractions of half length, half width and full height.
// All three keep the original wheelbase and the simulation's damage regions.
const profiles = {
  'police-cruiser': {
    belt: 0.595,
    sill: 0.134,
    shoulder: 0.897,
    front: 0.365,
    rear: -0.585,
    brow: 0.214,
    pillar: -0.424,
    crown: 0.774,
    eave: 0.95,
  },
  'state-interceptor': {
    belt: 0.558,
    sill: 0.109,
    shoulder: 0.911,
    front: 0.319,
    rear: -0.815,
    brow: 0.054,
    pillar: -0.38,
    crown: 0.708,
    eave: 0.851,
  },
  car: {
    belt: 0.575,
    sill: 0.142,
    shoulder: 0.89,
    front: 0.36,
    rear: -0.61,
    brow: 0.15,
    pillar: -0.36,
    crown: 0.728,
    eave: 0.925,
  },
  hatchback: {
    belt: 0.594,
    sill: 0.142,
    shoulder: 0.9,
    front: 0.477,
    rear: -0.876,
    brow: 0.219,
    pillar: -0.805,
    crown: 0.754,
    eave: 0.955,
  },
  pickup: {
    belt: 0.616,
    sill: 0.176,
    shoulder: 0.92,
    front: 0.527,
    rear: -0.026,
    brow: 0.35,
    pillar: 0.004,
    crown: 0.798,
    eave: 0.94,
  },
};

export function drawCivilianPart(m: PartSkin, v: VehicleState, road: boolean): boolean {
  const id = m.d.id;
  if (
    id !== 'car' &&
    id !== 'hatchback' &&
    id !== 'pickup' &&
    id !== 'police-cruiser' &&
    id !== 'state-interceptor'
  )
    return false;
  if (m.p.shape === 'wheel') {
    if (m.s.detached) return false; // Shared loose tire tumbles independently.
    wheelPanels(m, v, road, wheels);
    return true;
  }
  // Draw thin insets on the parent's deformed plane, so they don't amplify
  // shear through their own tiny thickness. Loose insets use the stock piece.
  const inset = m.p.id === 'glass' || m.p.id === 'bed-floor';
  if (m.s.detached && inset) return false;
  const mount = inset ? m.d.parts.findIndex((p) => p.id === m.p.parent) : -1;
  const panel = inset ? new PartSkin(m.d, m.p, m.s, partPose(v, mount), v) : m;
  const body = new Body(panel, profiles[id], road, v, inset ? m.d.parts[mount] : m.p);
  const { front, rear } = body.shape;
  switch (m.p.id) {
    case 'frame':
      if (!road) body.block(-0.887, 0.89, -0.7, 0.7, 0.113, 0.245, trim, rubber);
      break;
    case 'engine':
      if (!road) body.block(0.12, 0.808, -0.595, 0.595, 0.21, 0.454, trim, rubber);
      break;
    case 'body-shell':
      body.flanks(-0.4, 0.375);
      body.arch(1);
      body.ends(1);
      body.ends(-1);
      break;
    case 'fender--1':
    case 'fender-1':
      body.arch(-1, Math.sign(m.p.y));
      break;
    case 'cab':
      if (body.truck) {
        body.flanks(rear, 0.375);
        body.arch(1);
        body.ends(1);
        body.deck(1, front);
      }
      body.cabin();
      break;
    case 'glass':
      body.windshield(1);
      break;
    case 'roof':
      body.roof();
      break;
    case 'hood':
      body.deck(1, front);
      break;
    case 'rear-deck':
      body.deck(-1, rear);
      break;
    case 'cargo':
      body.arch(-1);
      body.flanks(-0.4, rear - 0.014);
      body.ends(-1);
      body.bed();
      break;
    case 'bed-floor':
      body.liner();
      break;
    case 'beacon-1':
    case 'beacon--1':
      body.emergencyLights();
      break;
    default:
      return false;
  }
  if (inset) m.faces.push(...panel.faces);
  return true;
}

// PartSkin.poly consumes local vertices synchronously. It retains only
// transformed world vertices and the original model points. Keep a separate
// local scratch array for each face size to avoid rebuilding it per panel.
const localPanels: Vertex[][] = [];

class Body {
  readonly #patrol: boolean;
  readonly #pursuit: boolean;
  readonly #hatch: boolean;
  readonly truck: boolean;
  readonly #paint: number;
  readonly #alternate: boolean;
  readonly #stripe: number;
  readonly #hitSide: number;
  readonly #top: number;
  readonly #edge: number;
  readonly #shadow: number;
  private dx = 0;
  private dy = 0;
  private dz = 0;
  private sx = 0;
  private sy = 0;
  private sz = 0;

  constructor(
    readonly m: PartSkin,
    readonly shape: typeof profiles.car,
    readonly road: boolean,
    readonly vehicle: VehicleState,
    p: PartSkin['p'],
  ) {
    this.#hatch = m.d.id === 'hatchback';
    this.truck = m.d.id === 'pickup';
    this.#patrol = m.d.id === 'police-cruiser';
    this.#pursuit = m.d.id === 'state-interceptor';
    this.#paint = this.#patrol
      ? vehicle.variant
        ? 0x223957
        : 0x283340
      : this.#pursuit && !vehicle.variant
        ? 0x243859
        : m.color;
    this.#alternate = vehicle.variant === 1;
    this.#stripe = this.#alternate ? trim : 0xeaddbc;
    this.#hitSide = vehicle.compact.ly > 0 ? -1 : 1;
    this.#top = m.snow ? 0xeaf5ff : illuminate(shade(this.#paint, 1.15), 0.72);
    this.#edge = m.snow ? 0xc6d9eb : illuminate(shade(this.#paint, 1.32), 0.85);
    this.#shadow = shade(this.#paint, 0.54);
    this.frame(p, m.q);
  }

  // Rebase common body coordinates onto the original damage region.
  // PartSkin applies pitch, steering, compaction and detachment once.
  private frame(p: PartSkin['p'], q: PartSkin['q']) {
    const { d } = this.m;
    this.sx = q.length / p.length;
    this.sy = q.width / p.width;
    this.sz = q.height / p.height;
    this.dx = -p.x * this.sx;
    this.dy = -p.y * this.sy;
    this.dz = -p.z * this.sz;
    this.sx *= d.length / 2;
    this.sy *= d.width / 2;
    this.sz *= d.height;
  }

  face(points: Point[], color: number, flip = false) {
    if (flip) points.reverse();
    if (this.m.sculpt) points = points.map(this.m.sculpt);
    const local = localPanels[points.length] ??= [];
    for (let i = 0; i < points.length; i++) {
      const point = points[i], vertex = local[i] ??= {x:0, y:0, z:0};
      vertex.x = point[0] * this.sx + this.dx;
      vertex.y = point[1] * this.sy + this.dy;
      vertex.z = point[2] * this.sz + this.dz;
    }
    this.m.poly(local, color, points);
  }

  tile(f: Surface, u: number, v: number, r: number, t: number, tint: number) {
    this.face([f(u, v), f(r, v), f(r, t), f(u, t)], tint);
  }

  wall(x: number, y: number, k = 0.89) {
    const a = this.m.q.heading;
    return illuminate(
      shade(this.#paint, k),
      sideLight(Math.cos(a) * x - Math.sin(a) * y, Math.sin(a) * x + Math.cos(a) * y),
    );
  }

  block(x: number, r: number, y: number, t: number, z: number, h: number, lid: number, side: number) {
    const rim = (v: number): Point[] => [
      [x, y, v],
      [r, y, v],
      [r, t, v],
      [x, t, v],
    ];
    const a = rim(z),
      b = rim(h);
    this.face(b, lid);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.face([a[i], a[j], b[j], b[i]], side);
    }
  }

  // Two separate doors on the sedan, one long door on the three-door
  // hatch, a tall cut line and an exposed step under the pickup cab.
  flanks(a: number, b: number) {
    const { sill, belt, shoulder } = this.shape;
    const skirt = sill + 0.055,
      crease = belt - 0.061;
    for (const s of sides) {
      const wall: Surface = (x, z) => [-x * s, s * 0.965, z];
      const base = this.wall(0, s);
      this.face(
        [
          [a, 0.965 * s, sill],
          [b, 0.965 * s, sill],
          [b, 0.965 * s, crease],
          [a, 0.965 * s, crease],
        ],
        base,
        s > 0,
      );
      this.face(
        [
          [a, 0.965 * s, crease],
          [b, 0.965 * s, crease],
          [b, shoulder * s, belt],
          [a, shoulder * s, belt],
        ],
        this.wall(0, s, 1.18),
        s > 0,
      );
      const l = Math.min(-a * s, -b * s),
        r = Math.max(-a * s, -b * s);
      this.tile(wall, l, sill, r, skirt, this.#hatch ? rubber : this.#shadow);
      if (!this.road) this.tile(wall, l, crease - 0.037, r, crease - 0.02, this.#hatch ? this.#shadow : alloy);
      if (this.truck) {
        this.tile(wall, l, skirt + 0.04, r, skirt + 0.113, this.#stripe);
        if (a >= -0.03) {
          this.block(
            a + 0.02,
            b - 0.02,
            s * 0.99 - 0.078,
            s * 0.99 + 0.078,
            sill - 0.035,
            sill + 0.022,
            alloy,
            trim,
          );
          if (!this.road)
            this.block(
              a + 0.041,
              b - 0.041,
              s * 1.023 - 0.016,
              s * 1.023 + 0.016,
              sill + 0.022,
              sill + 0.029,
              rubber,
              rubber,
            );
        }
      } else if (!this.#hatch) {
        this.tile(wall, l, skirt - 0.012, r, skirt + 0.009, bright);
      }
      if (this.truck && a < -0.03) continue;
      if (this.#patrol) {
        this.tile(wall, -0.344, skirt, 0.344, crease - 0.04, this.#alternate ? 0xe5d9b5 : bright);
        this.tile(wall, -0.338, skirt, 0.338, skirt + 0.038, this.#alternate ? amber : trim);
        // Shield with a tapered point, set on each front door.
        const u = -s * 0.165;
        this.face(
          [
            wall(u, 0.266),
            wall(u + 0.07, 0.341),
            wall(u + 0.07, 0.424),
            wall(u - 0.07, 0.424),
            wall(u - 0.07, 0.341),
          ],
          trim,
        );
        this.face(
          [
            wall(u, 0.295),
            wall(u + 0.052, 0.35),
            wall(u + 0.052, 0.401),
            wall(u - 0.052, 0.401),
            wall(u - 0.052, 0.35),
          ],
          amber,
        );
      } else if (this.#pursuit) {
        this.tile(wall, l, crease - 0.105, r, crease - 0.046, amber);
        this.tile(wall, l, crease - 0.135, r, crease - 0.12, amber);
        this.tile(wall, l, skirt, r, skirt + 0.031, trim);
      }
      const door = (x: number) => {
        const u = -x * s;
        this.tile(wall, u - 0.006, skirt, u + 0.006, crease, this.#shadow);
        if (!this.road) {
          this.tile(wall, u - 0.054 * s - 0.041, crease - 0.113, u - 0.054 * s + 0.041, crease - 0.081, trim);
          this.tile(
            wall,
            u - 0.054 * s - 0.035,
            crease - 0.103,
            u - 0.054 * s + 0.035,
            crease - 0.083,
            this.#hatch ? alloy : bright,
          );
        }
      };
      door(this.truck ? 0.013 : this.#hatch ? -0.257 : -0.345);
      if (!this.#hatch && !this.truck) door(-0.015);
      if (!this.road) this.tile(wall, -0.31 * s - 0.005, skirt, -0.31 * s + 0.005, crease, this.#shadow);
      if (this.#hatch && !this.#alternate) this.tile(wall, l, skirt - 0.005, r, skirt + 0.017, 0xea5832);
    }
  }

  // Cut the actual side panel around the tire. A dark recessed backing
  // remains when the wheel comes loose. Leave the arch lip on its fender.
  arch(end: number, only?: number) {
    const { belt, sill, shoulder } = this.shape;
    const crease = belt - 0.061,
      pos = end * 0.64;
    const radius = this.truck ? 0.201 : this.#hatch ? 0.235 : 0.217;
    const l = end > 0 ? 0.375 : -0.94,
      r = end > 0 ? 0.94 : -0.4;
    const arcs: Line[] =
      this.truck || this.road
        ? [
            [-1, sill],
            [-0.975, 0.367],
            [-0.685, 0.489],
            [0.685, 0.489],
            [0.975, 0.367],
            [1, sill],
          ]
        : [
            [-1, sill],
            [-0.98, 0.29],
            [-0.79, 0.394],
            [-0.43, 0.47],
            [0, 0.493],
            [0.43, 0.47],
            [0.79, 0.394],
            [0.98, 0.29],
            [1, sill],
          ];
    for (const s of sides) {
      if (only && only !== s) continue;
      const y = 0.965 * s,
        base = this.wall(0, s);
      const strip = (a: Point, b: Point, c: Point, d: Point, tint: number) =>
        this.face([a, b, c, d], tint, s > 0);
      strip(
        [l, y, crease],
        [r, y, crease],
        [r, shoulder * s, belt],
        [l, shoulder * s, belt],
        this.wall(0, s, 1.18),
      );
      if (this.road) {
        // At road scale the whole arch is about six pixels high. An inset
        // dark shape behind the wheel saves the individual folded lips.
        strip([l, y, sill], [r, y, sill], [r, y, crease], [l, y, crease], base);
        this.face(
          arcs.map(([x, z]) => [pos + x * radius, y, z]),
          rubber,
          s < 0,
        );
        if (this.truck)
          for (const [a, b] of [
            [l, pos - radius],
            [pos + radius, r],
          ])
            strip(
              [a, y, sill + 0.095],
              [b, y, sill + 0.095],
              [b, y, sill + 0.168],
              [a, y, sill + 0.168],
              this.#stripe,
            );
        continue;
      }
      strip(
        [l, 0.926 * s, sill],
        [r, 0.926 * s, sill],
        [r, 0.926 * s, crease],
        [l, 0.926 * s, crease],
        rubber,
      );
      for (const x of [l, r]) {
        this.face(
          [
            [x, 0.71 * s, sill],
            [x, 0.965 * s, sill],
            [x, 0.965 * s, crease],
            [x, 0.71 * s, crease],
          ],
          trim,
          (x === l) === (s === 1),
        );
      }
      const lip = this.#hatch ? rubber : this.truck ? trim : this.wall(0, s, 1.06);
      const panel = (x: number, z: number): Point => [pos + x * radius, y, z];
      const inner = (x: number, z: number): Point => [
        pos + x * (radius - 0.023),
        1.012 * s,
        sill + (z - sill) * 0.91,
      ];
      for (let j = 1; j < arcs.length; j++) {
        const [x, z] = arcs[j - 1],
          [u, h] = arcs[j];
        strip(panel(x, z), panel(u, h), panel(u, crease), panel(x, crease), base);
        strip(
          inner(x, z),
          inner(u, h),
          panel(u, h),
          panel(x, z),
          j === 1 || j === arcs.length - 1 ? this.#shadow : lip,
        );
      }
      for (const [a, b] of [
        [l, pos - radius],
        [pos + radius, r],
      ]) {
        strip([a, y, sill], [b, y, sill], [b, y, crease], [a, y, crease], base);
        if (this.truck)
          strip(
            [a, y, sill + 0.095],
            [b, y, sill + 0.095],
            [b, y, sill + 0.168],
            [a, y, sill + 0.168],
            this.#stripe,
          );
        if (Math.abs((a + b) / 2) > 0.81) {
          strip(
            [a, y, crease - 0.115],
            [b, y, crease - 0.115],
            [b, y, crease - 0.062],
            [a, y, crease - 0.062],
            end > 0 ? amber : brake,
          );
        }
      }
    }
  }

  ends(e: number) {
    const { belt, sill, shoulder } = this.shape;
    const c = belt - 0.061,
      bumper = sill + 0.103;
    const front = e === 1,
      x = 0.981 * e;
    const f: Surface = (w, z) => [x, w * e, z];
    this.tile(f, -0.822, sill, 0.822, c, this.wall(e, 0));
    this.face([f(-0.822, c), f(0.822, c), [x, 0.78 * e, belt], [x, -0.78 * e, belt]], this.wall(e, 0, 1.12));
    for (const s of sides) {
      const edge: Point = [0.94 * e, 0.965 * s, c];
      const corner: Point = [x, 0.822 * s, c];
      const cap: Point = [0.94 * e, shoulder * s, belt];
      const tip: Point = [x, 0.78 * s, belt];
      const flip = e * s < 0;
      this.face(
        [[x, 0.822 * s, sill], [0.94 * e, 0.965 * s, sill], edge, corner],
        this.wall(0.7 * e, 0.7 * s),
        flip,
      );
      this.face([corner, edge, cap], this.#edge, flip);
      this.face([corner, cap, tip], this.#edge, flip);
    }
    this.block(
      x - 0.024,
      x + 0.024,
      -0.88,
      0.88,
      sill - 0.017,
      bumper,
      this.#hatch ? trim : bright,
      this.#hatch ? rubber : alloy,
    );
    const bumperFace: Surface = (y, z) => [1.005 * e, y * e, z];
    this.tile(bumperFace, -0.845, sill - 0.017, 0.845, sill + 0.024, rubber);
    if (this.road) {
      this.tile(f, -0.8, bumper + 0.025, 0.8, c - 0.02, rubber);
      if (front) this.tile(f, -0.33, bumper + 0.086, 0.33, bumper + 0.122, this.#hatch ? brake : alloy);
      for (const s of sides)
        this.tile(f, s * 0.604 - 0.184, bumper + 0.044, s * 0.604 + 0.184, c - 0.035, front ? lamp : brake);
      return;
    }
    if (front && this.#patrol) {
      for (const s of sides)
        this.block(0.991, 1.049, s * 0.288 - 0.033, s * 0.288 + 0.033, sill + 0.01, c + 0.058, alloy, rubber);
      for (const z of [bumper, c - 0.049])
        this.block(1.018, 1.056, -0.336, 0.336, z, z + 0.041, trim, rubber);
    }
    if (front && this.#pursuit)
      this.block(0.963, 1.037, -0.915, 0.915, sill - 0.038, sill + 0.007, trim, rubber);
    if (front) this.nose(f, c, bumper);
    else this.tail(f, c, bumper);
    const plate = front ? bumperFace : f;
    const z = front ? sill + 0.01 : bumper + 0.017;
    this.tile(plate, -0.15, z, 0.15, z + 0.088, 0xf3ebcf);
    this.tile(plate, -0.107, z + 0.031, 0.105, z + 0.057, 0x55657a);
  }

  nose(f: Surface, top: number, base: number) {
    const high = top - 0.012,
      mid = (high + base) * 0.5;
    if (this.#hatch) {
      this.face(
        [f(-0.6, base + 0.012), f(0.6, base + 0.012), f(0.441, mid + 0.032), f(-0.441, mid + 0.032)],
        rubber,
      );
      this.tile(f, -0.47, mid + 0.045, 0.47, high - 0.015, trim);
      this.tile(f, -0.46, mid + 0.043, 0.46, mid + 0.066, brake);
    } else {
      this.tile(f, -0.816, base + 0.014, 0.816, high, this.truck ? alloy : rubber);
      this.tile(f, -0.79, base + 0.027, 0.79, high - 0.012, rubber);
      for (const z of this.truck ? [mid - 0.044, mid + 0.029] : [mid - 0.052, mid, mid + 0.052])
        this.tile(f, -0.4, z, 0.4, z + (this.truck ? 0.033 : 0.014), this.truck ? alloy : 0x697981);
    }
    this.tile(f, -0.074, mid + 0.002, 0.074, mid + 0.066, bright);
    this.tile(f, -0.049, mid + 0.014, 0.049, mid + 0.053, this.#hatch ? brake : this.#shadow);
    for (const s of sides) {
      const a = this.#hatch ? mid + 0.03 : mid - 0.031;
      const z = this.m.s.damage > 0.38 && s < 0 ? 0x4e5a5a : lamp;
      const light = (u: number, v: number, r: number, t: number, tint: number) =>
        this.tile(f, s === 1 ? u : -r, v, s === 1 ? r : -u, t, tint);
      light(0.433, a - 0.036, 0.806, high - 0.003, rubber);
      light(0.45, a - 0.011, 0.785, high - 0.015, alloy);
      light(0.476, a + 0.002, 0.749, high - 0.023, z);
      light(0.735, a, 0.79, high - 0.018, amber);
      if (this.#hatch) light(0.667, base + 0.024, 0.767, mid - 0.023, 0xe4d8a0);
      else {
        light(0.45, base + 0.038, 0.705, a - 0.024, 0xe4d8a0);
        light(0.706, base + 0.038, 0.79, a - 0.024, amber);
        light(0.591, a, 0.611, high - 0.014, trim);
      }
    }
  }

  tail(f: Surface, top: number, base: number) {
    if (this.truck) {
      this.tile(f, -0.65, base + 0.036, 0.65, top - 0.018, this.#shadow);
      this.tile(f, -0.632, base + 0.05, 0.632, top - 0.03, this.wall(-1, 0, 1.08));
      this.tile(f, -0.174, top - 0.115, 0.174, top - 0.044, rubber);
      this.tile(f, -0.138, top - 0.082, 0.138, top - 0.05, alloy);
    } else {
      this.tile(f, -0.808, base + 0.022, 0.808, top - 0.019, this.#hatch ? this.#shadow : rubber);
      this.tile(f, -0.33, base + 0.022, 0.33, top - 0.039, this.wall(-1, 0, 0.74));
      this.tile(f, -0.804, top - 0.03, 0.804, top - 0.009, this.#hatch ? trim : alloy);
    }
    for (const s of sides) {
      const u = this.truck ? 0.69 : this.#hatch ? 0.58 : 0.357;
      const v = this.truck ? base + 0.027 : base + 0.053;
      const w = 0.798;
      const bar = (a: number, b: number, z: number, h: number, t: number) =>
        this.tile(f, s > 0 ? a : -b, z, s > 0 ? b : -a, h, t);
      bar(u - 0.018, w + 0.018, v - 0.019, top - 0.014, 0x691c2a);
      bar(u, w, v, top - 0.034, brake);
      bar(u, w, v + 0.023, v + 0.049, bright);
      if (!this.truck && !this.#hatch) {
        bar(u + 0.127, u + 0.144, v, top - 0.035, 0x8d2233);
        bar(u + 0.273, u + 0.291, v, top - 0.035, 0x8d2233);
      }
    }
  }

  // Sloped side glass lives in the same plane as the surrounding pillars.
  cabin() {
    const { belt, rear, front, brow, pillar, crown, eave } = this.shape;
    const foot = 0.841;
    this.face(
      [
        [rear, -this.shape.shoulder, belt],
        [front, -this.shape.shoulder, belt],
        [front, this.shape.shoulder, belt],
        [rear, this.shape.shoulder, belt],
      ],
      this.#top,
    );
    const mid = this.#hatch ? -0.139 : -0.027;
    for (const s of sides) {
      const f: Surface = (x, t) => [x * s, s * (foot + (crown - foot) * t), belt + (eave - belt) * t];
      const pane = (l: number, r: number, a: number, b: number, low: number, high: number, color: number) => {
        this.face([f(l * s, low), f(r * s, low), f(b * s, high), f(a * s, high)], color, s > 0);
      };
      pane(rear, front, pillar, brow, 0, 1, this.wall(0, s, 1.04));
      pane(rear + 0.048, front - 0.037, pillar + 0.039, brow - 0.027, 0.051, 0.96, rubber);
      const glass = this.m.s.damage > 0.48 ? 0x132129 : this.#hatch ? 0x203845 : 0x2d5163;
      const sidePane = (l: number, r: number, a: number, b: number) => {
        pane(l, r, a, b, 0.123, 0.892, glass);
        if (!this.road && this.m.s.damage < 0.35) {
          pane(l * 0.27 + a * 0.73, r * 0.27 + b * 0.73, a, b, 0.685, 0.892, 0x3e6270);
          pane(l + 0.008, l + (r - l) * 0.19, a + (b - a) * 0.27, a + (b - a) * 0.42, 0.124, 0.889, 0x507687);
        }
      };
      if (!this.truck) sidePane(rear + 0.117, mid - 0.033, pillar + 0.077, mid - 0.037);
      sidePane(
        this.truck ? rear + 0.054 : mid + 0.018,
        front - 0.091,
        this.truck ? pillar + 0.035 : mid + 0.007,
        brow - 0.037,
      );
      pane(rear + 0.044, front - 0.04, rear + 0.059, front - 0.054, 0.029, 0.07, this.#hatch ? trim : alloy);
      if (s === this.#hitSide && this.m.s.damage > 0.23) {
        const center = this.truck ? 0.162 : 0.045;
        this.face(
          [
            f((center - 0.15) * s, 0.134),
            f((center + 0.084) * s, 0.28),
            f((center + 0.142) * s, 0.89),
            f((center - 0.048) * s, 0.89),
          ],
          rubber,
          s > 0,
        );
        this.face(
          [f((center - 0.15) * s, 0.134), f((center + 0.079) * s, 0.302), f((center + 0.117) * s, 0.609)],
          alloy,
          s > 0,
        );
        continue;
      }
      // Outboard mirrors, held clear of the side glass on a short stalk.
      const x = front - (this.truck ? 0.086 : 0.121);
      const y = s * (this.truck ? 1.067 : 1.016);
      this.block(
        x - 0.023,
        x + 0.019,
        s * 0.876 - 0.114,
        s * 0.876 + 0.114,
        belt + 0.018,
        belt + 0.074,
        trim,
        rubber,
      );
      const high = belt + (this.truck ? 0.188 : 0.138);
      const shell = this.truck ? alloy : this.#top;
      this.block(x - 0.04, x + 0.038, y - 0.092, y + 0.092, belt + 0.051, high, shell, trim);
      if (!this.road) {
        this.tile((u, z) => [x - 0.04, y - u, z], -0.074, belt + 0.063, 0.074, high - 0.012, 0x7fabbf);
        this.tile(
          (u, z) => [x + 0.038, y + u, z],
          -0.092,
          belt + 0.079,
          0.092,
          high,
          this.truck ? alloy : this.#paint,
        );
      }
    }

    if (!this.road)
      this.face(
        [
          [pillar, -crown, eave],
          [brow, -crown, eave],
          [brow, crown, eave],
          [pillar, crown, eave],
        ],
        rubber,
      );
    for (const e of sides) {
      const a = e === 1 ? front : rear,
        b = e === 1 ? brow : pillar;
      this.face(
        [
          [a, -foot * e, belt],
          [a, foot * e, belt],
          [b, crown * e, eave],
          [b, -crown * e, eave],
        ],
        e === 1 ? rubber : this.wall(-1, 0),
      );
    }
    this.windshield(-1);
  }

  windshield(e: number) {
    const { front, rear, brow, pillar, crown, belt, eave } = this.shape;
    const a = e === 1 ? front : rear,
      b = e === 1 ? brow : pillar;
    const f: Surface = (u, t) => [
      a + (b - a) * t,
      e * u * (0.841 + (crown - 0.841) * t),
      belt + t * (eave - belt),
    ];
    const tile = (u: number, v: number, r: number, t: number, color: number) =>
      this.tile(f, u, v, r, t, color);
    const back = e < 0,
      gate = back && this.#hatch,
      edge = gate ? 0.735 : 0.892;
    const low = gate ? 0.171 : 0.104;
    tile(-0.96, 0.022, 0.96, 0.989, rubber);
    tile(-edge, low, edge, 0.929, back ? 0x284552 : 0x385e72);
    tile(-edge, 0.66, edge, 0.927, back ? 0x325469 : 0x466e84);
    tile(-edge, low, edge, low + 0.103, back ? 0x203541 : 0x284758);
    if (this.m.s.damage < 0.26) {
      for (const [u, w] of this.road
        ? [[-0.55, 0.21]]
        : [
            [-0.69, 0.075],
            [-0.542, 0.28],
            [0.407, 0.072],
          ]) {
        this.face(
          [f(u, low + 0.106), f(u + w, low + 0.106), f(u + w + 0.209, 0.927), f(u + 0.209, 0.927)],
          back ? 0x3d6073 : 0x60899c,
        );
      }
    } else if (!this.road) {
      this.face([f(-0.69, 0.69), f(-0.49, 0.927), f(0.23, 0.927), f(0.03, 0.685), f(-0.364, 0.37)], rubber);
      this.face([f(-0.37, 0.37), f(0.065, 0.57), f(0.033, 0.69)], alloy);
    }
    if (back) {
      tile(-0.25, 0.861, 0.25, 0.922, brake);
      if (gate) {
        for (const s of sides) {
          tile(s * 0.85 - 0.086, 0.09, s * 0.85 + 0.086, 0.715, 0x971e2e);
          tile(s * 0.85 - 0.062, 0.12, s * 0.85 + 0.062, 0.667, brake);
          tile(s * 0.85 - 0.062, 0.281, s * 0.85 + 0.062, 0.381, lamp);
        }
        this.face([f(-0.38, 0.278), f(0.207, 0.205), f(0.21, 0.26), f(-0.38, 0.326)], rubber);
      }
    } else if (!this.road) {
      for (const x of [-0.73, 0.04])
        this.face([f(x, 0.105), f(x + 0.607, 0.151), f(x + 0.598, 0.187), f(x, 0.14)], rubber);
    }
  }

  emergencyLights() {
    const s = Math.sign(this.m.p.y),
      z = this.shape.eave + 0.079;
    const x = this.#pursuit ? -0.015 : 0.091,
      w = this.#pursuit ? 0.032 : 0.068;
    const y = s * (this.#pursuit ? 0.322 : 0.37),
      u = this.#pursuit ? 0.309 : 0.362;
    const lens = s < 0 ? 0xf03b30 : 0x2468e3;
    const h = z + (this.#pursuit ? 0.063 : 0.127);
    this.block(x - w, x + w, y - u, y + u, z, h - 0.056, alloy, rubber);
    this.block(x - w, x + w, y - u, y + u, h - 0.056, h, lens, shade(lens, 0.72));
    if (!this.road)
      for (const t of [-0.68, 0.07, 0.74])
        this.block(
          x - w * 0.78,
          x + w * 0.78,
          y + u * t - 0.026,
          y + u * t + 0.026,
          h,
          h + 0.005,
          t === 0.07 ? bright : shade(lens, 1.38),
          alloy,
        );
  }

  roof() {
    const { pillar, brow, crown, eave } = this.shape;
    const a = pillar - 0.03,
      b = brow + 0.026,
      w = crown + 0.024,
      h = eave + 0.079;
    const dark = this.#hatch && !this.#alternate && !this.m.snow;
    const vinyl =
      this.#alternate && !this.#hatch && !this.truck && !this.m.snow && !this.vehicle.residential?.project;
    const cap = this.#patrol
      ? this.#alternate
        ? 0xffefce
        : bright
      : this.#pursuit
        ? trim
        : vinyl
          ? 0xf0e6ca
          : dark
            ? 0x293742
            : this.#top;
    const ring = (z: number, i: number): Point[] => [
      [a + i, -w + 0.098 + i, z],
      [a + 0.044 + i, -w + i, z],
      [b - 0.044 - i, -w + i, z],
      [b - i, -w + 0.098 + i, z],
      [b - i, w - 0.098 - i, z],
      [b - 0.044 - i, w - i, z],
      [a + 0.044 + i, w - i, z],
      [a + i, w - 0.098 - i, z],
    ];
    const lo = ring(eave - 0.017, 0),
      hi = ring(h, 0.036);
    for (let i = 0; i < 8; i++) {
      const j = (i + 1) % 8;
      this.face(
        [lo[i], lo[j], hi[j], hi[i]],
        vinyl ? 0xc7bca3 : dark ? (i === 5 ? 0x53626c : trim) : i === 5 ? this.#edge : this.wall(0, 0, 0.984),
      );
    }
    this.face(hi, cap);
    const f: Surface = (x, y) => [x, y, h];
    if (this.m.s.damage > 0.17) {
      this.fold(f, a + 0.058, b - 0.061, cap);
    } else if (this.#patrol) {
      // A saved unit number replaces the original stencil.
      if (
        this.vehicle.custom &&
        vehicleDefinition(this.vehicle.definitionId).garage?.design.layers.some(
          (layer) => layer.panel === 'roof' && layer.kind === 'text',
        )
      )
        return;
      // Aerial identifier 12. Stencil stays on the crushable roof.
      const n = (x: number, r: number, y: number, t: number) => this.tile(f, x, y, r, t, trim);
      n(-0.369, -0.069, -0.314, -0.236);
      n(-0.138, -0.069, -0.415, -0.31);
      n(-0.369, -0.317, -0.412, -0.14);
      for (const x of [-0.369, -0.245, -0.121]) n(x, x + 0.052, 0.014, 0.389);
      n(-0.317, -0.245, 0.014, 0.095);
      n(-0.193, -0.121, 0.308, 0.389);
    } else if (this.#pursuit) {
      for (const y of [-0.516, 0.516]) this.tile(f, a + 0.066, y - 0.014, b - 0.08, y + 0.014, alloy);
    } else if (!this.m.snow && !this.#hatch && !this.truck && !this.#alternate) {
      this.tile(f, -0.166, -0.538, 0.074, 0.538, rubber);
      this.tile(f, -0.149, -0.501, 0.062, 0.501, 0x294657);
      this.face([f(-0.148, -0.445), f(0.062, -0.19), f(0.062, 0.093), f(-0.148, -0.174)], 0x416779);
      this.tile(f, 0.054, -0.5, 0.064, 0.5, alloy);
    } else if (this.truck) {
      for (const s of sides) {
        this.tile(f, a + 0.052, s * 0.656 - 0.023, b - 0.054, s * 0.656 + 0.023, this.#edge);
        if (!this.road)
          this.block(
            a - 0.008,
            a + 0.019,
            s * 0.567 - 0.067,
            s * 0.567 + 0.067,
            eave + 0.035,
            h + 0.014,
            amber,
            0x9e4f20,
          );
      }
    }
    if (this.#hatch && this.#alternate) {
      for (const s of sides) {
        const y = s * 0.609;
        for (const x of [a + 0.15, b - 0.15])
          this.block(x - 0.053, x + 0.053, y - 0.05, y + 0.05, h, h + 0.071, trim, rubber);
        this.block(a + 0.062, b - 0.055, y - 0.034, y + 0.034, h + 0.053, h + 0.096, alloy, trim);
      }
    } else if (this.#hatch) {
      if (!this.m.snow && this.m.s.damage <= 0.17) {
        this.tile(f, a + 0.039, -0.394, b - 0.039, -0.217, 0x425462);
        this.tile(f, a + 0.039, -0.179, b - 0.039, -0.124, 0x425462);
        const fin = (x: number, y: number, z: number): Point => [a + x, 0.023 + y, h + z];
        this.face([fin(0.077, -0.032, 0), fin(0.147, -0.032, 0), fin(0.077, 0, 0.069)], trim);
        this.face([fin(0.077, 0.032, 0), fin(0.077, 0, 0.069), fin(0.147, 0.032, 0)], 0x536773);
        this.face([fin(0.077, -0.032, 0), fin(0.077, 0, 0.069), fin(0.077, 0.032, 0)], rubber);
      }
      this.block(a - 0.107, a + 0.018, -0.807, 0.807, eave - 0.018, eave + 0.061, this.#top, trim);
      this.block(a - 0.108, a - 0.101, -0.35, 0.35, eave - 0.004, eave + 0.034, brake, brake);
    }
  }

  deck(e: number, start: number) {
    const { belt, shoulder } = this.shape;
    const end = 0.94 * e,
      tip = 0.981 * e,
      inner = 0.731;
    const crown = e < 0 ? 0.031 : this.truck ? 0.047 : 0.037;
    const f: Surface = (x, y) => [x, y, belt + crown];
    for (const s of sides) {
      const flip = e * s > 0;
      this.face(
        [
          [start, shoulder * s, belt],
          [end, shoulder * s, belt],
          f(end - 0.031 * e, inner * s),
          f(start, inner * s),
        ],
        this.wall(0, s, 1.14),
        flip,
      );
      this.face(
        [[end, shoulder * s, belt], [tip, 0.78 * s, belt], f(end - 0.031 * e, inner * s)],
        this.#edge,
        flip,
      );
      if (s === 1)
        this.face(
          [[start, shoulder, belt], f(start, inner), f(start, -inner), [start, -shoulder, belt]],
          this.#shadow,
          e < 0,
        );
    }
    const x = end - 0.031 * e;
    this.face([[tip, -0.78 * e, belt], [tip, 0.78 * e, belt], f(x, inner * e), f(x, -inner * e)], this.#edge);
    const a = Math.min(start, x),
      b = Math.max(start, x);
    this.tile(f, a, -inner, b, inner, this.#top);
    if (
      this.m.s.damage > 0.17 &&
      (this.vehicle.compact.lx * e < -0.25 || this.m.s.damage > 0.63) &&
      b - a > 0.11
    ) {
      this.fold(f, a, b, this.#top);
      return;
    }
    for (const s of sides) {
      const line = (y: number, w: number, k: number) => this.tile(f, a, s * y - w, b, s * y + w, k);
      if (!this.road) line(0.693, 0.008, shade(this.#top, 0.73));
      if (e > 0 && !this.road) {
        this.face(
          [
            f(a + 0.018, s * 0.531),
            f(b - 0.021, s * 0.389),
            f(b - 0.021, s * 0.435),
            f(a + 0.018, s * 0.619),
          ],
          this.#edge,
          s < 0,
        );
      }
    }
    if (this.#pursuit) {
      if (e < 0) {
        for (const s of sides)
          this.block(-0.911, -0.872, s * 0.51 - 0.039, s * 0.51 + 0.039, belt, belt + 0.082, rubber, trim);
        this.block(-0.958, -0.862, -0.87, 0.87, belt + 0.075, belt + 0.11, trim, rubber);
      } else
        for (const s of sides) {
          for (let i = 0; i < 4; i++)
            this.tile(
              f,
              a + 0.119 + i * 0.043,
              s * 0.258 - 0.093,
              a + 0.143 + i * 0.043,
              s * 0.258 + 0.093,
              rubber,
            );
          this.face([f(b - 0.188, s * 0.687), f(b, s * 0.37), f(b, s * 0.694)], lamp, s < 0);
        }
    }
    if (e < 0) return;
    if (this.truck) {
      this.tile(f, a + 0.023, -0.493, a + 0.062, 0.493, trim);
      if (!this.road)
        for (let i = -5; i <= 5; i++)
          this.tile(f, a + 0.023, i * 0.08 - 0.009, a + 0.062, i * 0.08 + 0.009, alloy);
    }
    if (this.#hatch && !this.m.snow && !this.#alternate) {
      this.tile(f, a, -0.394, b, -0.217, trim);
      this.tile(f, a, -0.179, b, -0.124, trim);
    }
    if (this.#hatch)
      for (const s of sides) {
        this.face([f(b - 0.211, 0.718 * s), f(b, 0.393 * s), f(b, 0.724 * s)], trim, s < 0);
        this.face([f(b - 0.164, 0.695 * s), f(b, 0.447 * s), f(b, 0.693 * s)], lamp, s < 0);
      }
  }

  // A diagonal crease running out of the struck edge, with bare metal
  // along its ridge. Leave the opposite half of the sheet intact.
  fold(f: Surface, a: number, b: number, base: number) {
    const sign = this.#hitSide;
    const foldAt = (t: number, y: number, z = 0) => {
      const p = f(a + (b - a) * t, sign * y);
      p[2] += z * Math.min(1, this.m.s.damage * 2);
      return p;
    };
    const a0 = foldAt(0.02, 0.54),
      a1 = foldAt(0.173, 0.57, 0.07);
    const b0 = foldAt(0.85, 0.608, 0.103),
      b1 = foldAt(0.99, 0.465);
    const mid = foldAt(0.397, 0.107, 0.074),
      tip = foldAt(0.549, -0.426);
    const flap = (v: Point[], tint: number) => this.face(v, tint, sign < 0);
    flap([a0, tip, mid], shade(base, 0.67));
    flap([a0, mid, a1], shade(base, 0.51));
    flap([mid, tip, b1], shade(base, 1.09));
    flap([mid, b1, b0], shade(base, 0.57));
    flap([mid, b0, a1], shade(base, 1.22));
    flap([a1, mid, foldAt(0.21, 0.49, 0.093)], bright);
    flap([mid, b0, foldAt(0.62, 0.378, 0.119)], alloy);
  }

  bed() {
    const { belt, shoulder, rear } = this.shape;
    const gate = -0.927,
      cab = rear - 0.014;
    const floor = 0.334;
    for (const s of sides) {
      const y = 0.742 * s;
      this.face(
        [
          [-0.94, shoulder * s, belt],
          [cab, shoulder * s, belt],
          [cab, y, belt],
          [-0.94, y, belt],
        ],
        this.#top,
        s > 0,
      );
      this.face(
        [
          [gate, y, floor],
          [cab, y, floor],
          [cab, y, belt],
          [gate, y, belt],
        ],
        trim,
        s < 0,
      );
      if (!this.road)
        this.block(
          gate,
          cab - 0.012,
          s * 0.793 - 0.047,
          s * 0.793 + 0.047,
          belt,
          belt + 0.016,
          alloy,
          rubber,
        );
      this.block(-0.803, -0.474, s * 0.626 - 0.115, s * 0.626 + 0.115, floor, 0.46, 0x515960, 0x323a42);
    }
    if (this.road) {
      this.block(cab - 0.008, rear + 0.012, -0.95, 0.95, 0.184, belt - 0.012, rubber, trim);
      this.block(-0.98, gate, -0.79, 0.79, floor, belt, this.#top, 0x343e48);
      this.block(
        this.#alternate ? -0.31 : cab - 0.04,
        cab,
        -shoulder,
        shoulder,
        floor,
        belt,
        this.#alternate ? alloy : this.#top,
        this.#shadow,
      );
      return;
    }
    if (this.#alternate) {
      // Bolt a cross-bed toolbox to the rail, clear of the floor and wells.
      this.block(-0.303, -0.086, -0.77, 0.77, 0.409, belt + 0.016, alloy, 0x596873);
      this.block(-0.315, -0.074, -0.822, 0.822, belt + 0.016, belt + 0.065, bright, trim);
      for (const y of [-0.535, 0.535])
        this.block(-0.302, -0.26, y - 0.091, y + 0.091, belt + 0.065, belt + 0.08, trim, rubber);
    }
    this.block(-0.979, gate, -0.8, 0.8, floor, belt, this.#top, 0x343e48);
    this.block(cab - 0.039, cab, -shoulder, shoulder, 0.192, belt, this.#top, this.#shadow);
    this.block(cab - 0.008, rear + 0.012, -0.95, 0.95, 0.184, belt - 0.012, rubber, trim);
    this.block(cab - 0.038, cab - 0.017, -0.729, 0.729, floor, belt - 0.026, trim, rubber);
    // Bridge the tapered shoulder above the tailgate.
    for (const s of sides) {
      this.face(
        [
          [-0.981, 0.78 * s, belt],
          [-0.94, shoulder * s, belt],
          [-0.94, 0.74 * s, belt],
        ],
        this.#top,
        s > 0,
      );
      this.block(-0.784, -0.494, s * 0.626 - 0.101, s * 0.626 + 0.101, 0.46, 0.472, 0x67727a, trim);
    }
    for (const x of [-0.874, -0.134])
      for (const s of sides)
        this.block(
          x,
          x + 0.044,
          s * 0.793 - 0.031,
          s * 0.793 + 0.031,
          belt + 0.017,
          belt + 0.023,
          trim,
          rubber,
        );
  }

  liner() {
    const { rear } = this.shape;
    const f: Surface = (x, y) => [x, y, 0.342];
    this.tile(f, -0.929, -0.744, rear - 0.04, 0.744, this.m.snow ? 0xd3e1ec : 0x1d242b);
    for (let i = -5; i <= 5; i += this.road ? 2 : 1) {
      const y = i * 0.121;
      this.tile(f, -0.914, y - 0.019, rear - 0.079, y + 0.019, this.m.snow ? this.#top : 0x43505a);
    }
  }
}

// The game's vertical projection is compressed. A slightly taller sidewall
// keeps a round-looking tire and puts the tread under the metal lip.
function wheels(m: Wheel, vehicle: VehicleState, road: boolean) {
  const { q, d } = m;
  const truck = d.id === 'pickup',
    hatch = d.id === 'hatchback';
  const a = q.length * 0.508,
    h = q.height * 0.632,
    w = q.width * 0.482;
  const n = road ? 10 : 16;
  const at = (t: number, y: number, r = 1): Vertex => ({
    x: a * r * Math.cos(t),
    y,
    z: h * (1 + r * Math.sin(t)),
  });
  const rim = (s: number, r: number, offset: number, count = n) =>
    Array.from({ length: count }, (_, j) =>
      at((-s * 2 * Math.PI * j) / count, s * (w + offset * q.width), r),
    );
  const l = rim(-1, 1, 0), r = rim(1, 1, 0);
  for (let i = 0; i < n; i++) {
    const j = (i + 1) % n;
    m.poly([l[i], r[(n - i) % n], r[n - 1 - i], l[j]], i % 2 ? 0x1e2529 : 0x242a2e);
  }
  m.poly(l, rubber);
  m.poly(r, rubber);
  const s = Math.sign(m.p.y);
  if (d.id === 'police-cruiser') {
    m.poly(rim(s, 0.68, 0.007), alloy);
    m.poly(rim(s, 0.617, 0.015), trim);
    m.poly(rim(s, 0.325, 0.023), bright);
    return;
  }
  m.poly(rim(s, 0.693, 0.007), truck ? 0x8c9395 : alloy);
  if (road) {
    m.poly(rim(s, 0.399, 0.014, 8), vehicle.variant === 1 && !truck && !hatch ? bright : trim);
    return;
  }
  if (vehicle.variant === 1 && !truck && !hatch) {
    m.poly(rim(s, 0.56, 0.012), bright);
    m.poly(rim(s, 0.399, 0.018), 0x708391);
    m.poly(rim(s, 0.339, 0.021), alloy);
    return;
  }
  m.poly(rim(s, 0.532, 0.014), trim);
  const spokes = hatch ? 5 : truck ? 6 : 8;
  const phase = vehicle.odo / Math.max(0.01, q.height * 0.5);
  for (let i = 0; i < spokes; i++) {
    const t = (i * 2 * Math.PI) / spokes + phase;
    const span = hatch ? 0.246 : truck ? 0.13 : 0.115;
    const spoke = (u: number, k: number) => at(t + u, s * (w + 0.02 * q.width), k);
    const pts = [spoke(-0.27, 0.17), spoke(-span, 0.56), spoke(span, 0.56), spoke(0.27, 0.17)];
    m.poly(s > 0 ? pts.reverse() : pts, truck ? 0x8f9ba0 : bright);
  }
  m.poly(rim(s, 0.258, 0.026, 8), truck ? bright : alloy);
  m.poly(rim(s, 0.133, 0.032, 8), hatch ? brake : trim);
}
