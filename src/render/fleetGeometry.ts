import { wheelPanels, type Wheel } from './wheelPanels';
import type { VehicleState } from '../vehicle/types';
import { partPose } from '../vehicle/runtime';
import { PartSkin } from './modularVehicle';
import { shade } from './palette';
import { illuminate, sideLight } from './lighting';

export type Point = [number, number, number];
export const both = [-1, 1],
  ink = 0x151e27,
  steel = 0x435463,
  silver = 0x9eb3bf,
  ice = 0xe0eced,
  red = 0xef392d,
  gold = 0xffad25,
  lamp = 0xfff5cf,
  blue = 0x234254;
type Plane = (u: number, v: number) => Point;

// Flat details share the exact supporting plane, including sloping windscreens.
export class Panel {
  constructor(
    readonly m: Model,
    readonly point: Plane,
    readonly flip = false,
  ) {}
  poly(c: number, ...pts: [number, number][]) {
    this.m.face(
      pts.map(([u, v]) => this.point(u, v)),
      c,
      this.flip,
    );
  }
  rect(a: number, b: number, z: number, h: number, c: number) {
    this.poly(c, [a, z], [b, z], [b, h], [a, h]);
  }
  disc(x: number, y: number, w: number, h: number, c: number, n = 12) {
    this.poly(
      c,
      ...Array.from({ length: n }, (_, i): [number, number] => {
        const a = (i * 2 * Math.PI) / n;
        return [x + w * Math.cos(a), y + h * Math.sin(a)];
      }),
    );
  }
  pane(a: number, b: number, z: number, h: number, shine = true) {
    this.rect(a, b, z, h, ink);
    const u = (b - a) * 0.053,
      v = (h - z) * 0.087;
    this.rect(a + u, b - u, z + v, h - v, blue);
    this.rect(a + u, b - u, h - v * 4.4, h - v, 0x396277);
    if (shine && !this.m.road)
      this.poly(0x567e8e, [a + u * 4, z + v], [a + u * 6, z + v], [a + u * 10, h - v], [a + u * 8, h - v]);
  }
  slats(a: number, b: number, z: number, h: number, n: number, c = steel) {
    this.rect(a, b, z, h, ink);
    const t = (h - z) / (n + 1);
    for (let i = 1; i <= n; i++) this.rect(a, b, z + t * i, z + t * (i + 0.32), c);
  }
}

// One coordinate frame for an assembled model. X and Y span -1..1 and Z spans
// 0..1. Convert back to the owning part before applying damage and articulation.
export class Model {
  readonly id: string;
  readonly s: number;
  readonly alt: boolean;
  readonly paint: number;
  readonly ratio: number;
  readonly height: number;
  private readonly skin: PartSkin;
  private readonly base: PartSkin['p'];
  constructor(
    readonly m: PartSkin,
    readonly v: VehicleState,
    readonly road: boolean,
  ) {
    const { p, d } = m;
    this.id = p.id;
    this.s = Math.sign(p.y);
    this.alt = v.variant === 1;
    this.paint = v.residential?.paint ?? v.traffic?.paint ?? d.paints[v.variant];
    this.ratio = d.length / d.width;
    this.height = d.height;
    const mount = p.role === 'glass' && !m.s.detached ? d.parts.findIndex((a) => a.id === p.parent) : -1;
    this.base = mount < 0 ? p : d.parts[mount];
    this.skin = mount < 0 ? m : new PartSkin(d, p, m.s, partPose(v, mount), v);
  }
  finish() {
    if (this.skin !== this.m) this.m.faces.push(...this.skin.faces);
  }
  face(points: Point[], c: number, flip = false) {
    const { q, d } = this.skin,
      p = this.base;
    if (flip) points.reverse();
    if (this.skin.sculpt) points = points.map(this.skin.sculpt);
    this.skin.poly(
      points.map(([x, y, z]) => ({
        x: ((x * d.length * 0.5 - p.x) * q.length) / p.length,
        y: ((y * d.width * 0.5 - p.y) * q.width) / p.width,
        z: ((z * d.height - p.z) * q.height) / p.height,
      })),
      c,
      points,
    );
  }
  top(z: number) {
    return new Panel(this, (x, y) => [x, y, z]);
  }
  side(s: number, b: number) {
    return new Panel(this, (x, z) => [x, s * b, z], s > 0);
  }
  end(e: number, a: number) {
    return new Panel(this, (y, z) => [e * a, y, z], e < 0);
  }
  lit(c: number, x: number, y: number) {
    const h = this.skin.q.heading;
    return illuminate(
      shade(c, 0.87),
      sideLight(x * Math.cos(h) - y * Math.sin(h), y * Math.cos(h) + x * Math.sin(h)),
    );
  }
  // Connect corresponding rings. Topology stays convex at each cut corner.
  loft(lo: Point[], hi: Point[], c: number, wall = c, lid = true) {
    if (lid) this.face(hi, illuminate(shade(c, 1.11), 0.74));
    for (let i = 0; i < hi.length; i++) {
      const j = (i + 1) % hi.length,
        x = lo[j][1] - lo[i][1],
        y = (lo[i][0] - lo[j][0]) * this.ratio,
        d = Math.hypot(x, y);
      this.face([lo[i], lo[j], hi[j], hi[i]], this.lit(wall, x / d, y / d));
    }
  }
  ring(a: number, b: number, l: number, r: number, z: number, cut = 0): Point[] {
    if (!cut)
      return [
        [a, l, z],
        [b, l, z],
        [b, r, z],
        [a, r, z],
      ];
    const dy = Math.min(cut, (r - l) * 0.44, (b - a) * 0.44 * this.ratio),
      dx = dy / this.ratio;
    return [
      [a + dx, l, z],
      [b - dx, l, z],
      [b, l + dy, z],
      [b, r - dy, z],
      [b - dx, r, z],
      [a + dx, r, z],
      [a, r - dy, z],
      [a, l + dy, z],
    ];
  }
  block(a: number, b: number, l: number, r: number, z: number, h: number, c: number, cut = 0, wall = c) {
    this.loft(this.ring(a, b, l, r, z, cut), this.ring(a, b, l, r, h, cut), this.m.snow ? ice : c, wall);
  }
  // Extrude a counterclockwise X/Z profile across the vehicle.
  profile(l: number, r: number, c: number, pts: [number, number][], side = c) {
    const band = (y: number) => pts.map(([x, z]): Point => [x, y, z]);
    const a = band(l),
      b = band(r);
    this.face(a.slice(), this.lit(side, 0, -1));
    this.face(b.slice(), this.lit(side, 0, 1), true);
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length;
      this.face(
        [a[i], b[i], b[j], a[j]],
        a[j][0] < a[i][0] ? shade(c, 1.13) : this.lit(c, Math.sign(a[j][2] - a[i][2]), 0),
      );
    }
  }
  drum(x: number, y: number, r: number, z: number, h: number, c: number, n = 12) {
    const loop = (t: number) =>
      Array.from({ length: n }, (_, i): Point => [
        x + (r * Math.cos((i * 2 * Math.PI) / n)) / this.ratio,
        y + r * Math.sin((i * 2 * Math.PI) / n),
        t,
      ]);
    this.loft(loop(z), loop(h), c);
  }
  fan(x: number, y: number, r: number, z: number) {
    const f = this.top(z),
      w = r / this.ratio;
    f.disc(x, y, w, r, steel, 16);
    f.disc(x, y, w * 0.85, r * 0.85, ink, 16);
    for (let i = -2; i <= 2; i++) {
      const a = w * (0.79 - 0.06 * i * i);
      f.rect(x - a, x + a, y + (i * 0.28 - 0.043) * r, y + (i * 0.28 + 0.043) * r, steel);
    }
    f.disc(x, y, w * 0.22, r * 0.22, silver, 8);
  }
  screen(x: number, r: number, z: number, h: number, w: number, split = false, e = 1) {
    const f = new Panel(this, (u, v) => [e * (x + ((r - x) * (v - z)) / (h - z)), u, v], e < 0);
    f.pane(-w, w, z, h);
    if (split) f.rect(-0.022, 0.022, z, h, ink);
    if (!this.road)
      for (const s of both) {
        const y = s * w * 0.48;
        f.poly(
          ink,
          [y - 0.22 * w, z + 0.04 * (h - z)],
          [y - 0.14 * w, z + 0.04 * (h - z)],
          [y + 0.25 * w, z + 0.29 * (h - z)],
          [y + 0.17 * w, z + 0.29 * (h - z)],
        );
      }
  }
  warning(p: Panel, y: number, z: number) {
    p.poly(red, [y - 0.22, z], [y + 0.22, z], [y, z + 0.19]);
    p.poly(gold, [y - 0.139, z + 0.028], [y + 0.139, z + 0.028], [y, z + 0.147]);
  }
  beacon(x: number, y: number, z: number) {
    this.drum(x, y, 0.105, z, z + 0.039, ink, 8);
    this.drum(x, y, 0.086, z + 0.039, z + 0.123, 0xff8c15, 8);
    this.top(z + 0.123).disc(x, y, 0.052 / this.ratio, 0.052, lamp, 8);
  }
}

// Deep sidewalls and pressed-steel hubs. The outside face turns with its axle.
export function roadWheel(m: PartSkin, v: VehicleState, road: boolean) {
  wheelPanels(m,v,road,paintWheel);
}
function paintWheel(m: Wheel, v: VehicleState, road: boolean) {
  const { q, p, d } = m,
    heavy = d.id.startsWith('guard-') || d.id === 'tactical-van' || d.id === 'dot-dump-truck';
  const lift = d.id === 'forklift',
    factor = lift ? (p.x > 0 ? 1.1 : 0.8) : heavy ? 1.14 : 1;
  const n = road ? 10 : 16,
    s = Math.sign(p.y),
    a = q.length * 0.5 * factor,
    b = q.width * 0.5,
    h = q.height * 0.59 * factor;
  const at = (t: number, r: number, y: number) => ({
    x: a * Math.cos(t) * r,
    y: b * y,
    z: h * (1 + Math.sin(t) * r),
  });
  const rim = (y: number, r: number) =>
    Array.from({ length: n }, (_, i) => at((-Math.sign(y) * i * 2 * Math.PI) / n, r, y));
  const l = rim(-1, 1),
    r = rim(1, 1);
  for (let i = 0; i < n; i++)
    m.poly([l[i], r[(n - i) % n], r[n - i - 1], l[(i + 1) % n]], i % 2 ? 0x222b30 : 0x30383c);
  m.poly(l, ink);
  m.poly(r, ink);
  m.poly(rim(s * 1.013, heavy ? 0.62 : 0.705), heavy ? steel : silver);
  m.poly(rim(s * 1.027, 0.51), heavy ? 0x283234 : steel);
  m.poly(rim(s * 1.04, 0.273), lift ? 0xfaca5f : heavy ? 0x92917b : ice);
  if (!road)
    for (let i = 0; i < 6; i++) {
      const t = (i * Math.PI) / 3 + v.odo / h;
      m.poly(
        [-0.21, 0.21].flatMap((u, i) =>
          (i ? [0.48, 0.324] : [0.324, 0.48]).map((k) => at(t - s * u, k, s * 1.045)),
        ),
        heavy ? silver : ink,
      );
    }
}
