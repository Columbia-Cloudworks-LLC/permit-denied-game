import type { Graphics } from 'pixi.js';
import { drawWorldPoly } from '../drawIso';
import { facingPlane, orderVehicleFaces, type VehicleFace } from '../vehiclePainter';
import { shade } from '../palette';

export type Point = [number, number, number];
export type Plan = [number, number][];
export const sides = [-1, 1] as const;
export const tire = 0x202731,
  ink = 0x15202b,
  iron = 0x354650,
  steel = 0x83969f,
  bright = 0xdbe5df,
  ivory = 0xfff2d3,
  gold = 0xffb82d,
  red = 0xdb3829,
  glass = 0x204356,
  sky = 0x65a4b9;
export const circle = (n: number, f: (c: number, s: number) => Point) =>
  Array.from({ length: n }, (_, i) => f(Math.cos((i * Math.PI * 2) / n), Math.sin((i * Math.PI * 2) / n)));
const cross = (a: Point, b: Point): Point => [
  a[1] * b[2] - a[2] * b[1],
  a[2] * b[0] - a[0] * b[2],
  a[0] * b[1] - a[1] * b[0],
];
function unit(v: Point): Point {
  const l = Math.hypot(...v) || 1;
  return [v[0] / l, v[1] / l, v[2] / l];
}

export function litColor(color: number, n: { x: number; y: number; z: number }) {
  return shade(color, 0.79 + 0.23 * n.z + 0.095 * (n.x - n.y));
}

/** Props share the vehicle surface sorter. Local +X points at the nose.
 * Dimensions and the heading are applied before sorting, placement afterwards. */
export class Model {
  faces: VehicleFace[] = [];
  readonly cos: number;
  readonly sin: number;
  constructor(
    heading: number,
    readonly sx: number,
    readonly sy: number,
    readonly sz: number,
  ) {
    this.cos = Math.cos(heading);
    this.sin = Math.sin(heading);
  }
  face(color: number, pts: Point[], lit = false) {
    const points = pts.map(([x, y, z]) => ({
      x: x * this.sx * this.cos - y * this.sy * this.sin,
      y: y * this.sy * this.cos + x * this.sx * this.sin,
      z: z * this.sz,
    }));
    const plane = facingPlane(points);
    if (!plane) return;
    const n = plane.normal;
    this.faces.push({
      color: lit ? litColor(color, n) : color,
      points,
      part: 'prop',
      plane,
    });
  }
  sheet(color: number, ...points: Point[]) {
    const n = this.faces.length;
    this.face(color, points);
    if (n === this.faces.length) this.face(color, points.reverse());
  }
  join(a: Point[], b: Point[], color: number) {
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length;
      this.face(color, [a[i], a[j], b[j], b[i]], true);
    }
  }
  prism(plan: Plan, z: number, h: number, c: number, top = plan) {
    const a = plan.map(([x, y]): Point => [x, y, z]),
      b = top.map(([x, y]): Point => [x, y, z + h]);
    this.join(a, b, c);
    this.face(c, b);
    this.face(c, a.reverse(), true);
  }
  box(x: number, y: number, z: number, w: number, d: number, h: number, c: number, cut = 0) {
    const a = x - w * 0.5,
      b = x + w * 0.5,
      l = y - d * 0.5,
      r = y + d * 0.5,
      k = Math.min(cut, w * 0.45, d * 0.45);
    this.prism(
      k
        ? [
            [a + k, l],
            [b - k, l],
            [b, l + k],
            [b, r - k],
            [b - k, r],
            [a + k, r],
            [a, r - k],
            [a, l + k],
          ]
        : [
            [a, l],
            [b, l],
            [b, r],
            [a, r],
          ],
      z,
      h,
      c,
    );
  }
  // Flat decals on side and end panels. The face points away from the centre.
  side(y: number, x: number, z: number, w: number, h: number, c: number) {
    const k = y < 0 ? -w : w;
    this.face(c, [
      [x + k / 2, y, z],
      [x - k / 2, y, z],
      [x - k / 2, y, z + h],
      [x + k / 2, y, z + h],
    ]);
  }
  end(x: number, y: number, z: number, d: number, h: number, c: number) {
    const k = x < 0 ? -d : d;
    this.face(c, [
      [x, y - k / 2, z],
      [x, y + k / 2, z],
      [x, y + k / 2, z + h],
      [x, y - k / 2, z + h],
    ]);
  }
  rod(a: Point, b: Point, r: number, c: number, n = 6, to = r) {
    const dir = unit([b[0] - a[0], b[1] - a[1], b[2] - a[2]]);
    const u = unit(cross(dir, Math.abs(dir[2]) < 0.9 ? [0, 0, 1] : [0, 1, 0])),
      v = cross(dir, u);
    const ring = (p: Point, size: number) =>
      circle(n, (x, y) => [
        p[0] + size * (u[0] * x + v[0] * y),
        p[1] + size * (u[1] * x + v[1] * y),
        p[2] + size * (u[2] * x + v[2] * y),
      ]);
    const start = ring(a, r),
      end = ring(b, to);
    this.join(start, end, c);
    this.face(c, start.reverse(), true);
    this.face(c, end, true);
  }
  line(nodes: Point[], r: number, c: number, n = 5) {
    for (let i = 1; i < nodes.length; i++) this.rod(nodes[i - 1], nodes[i], r, c, n);
  }
  // Workshop collectors can retain a complete tyre, rim and hub as one part.
  wheelGroup(_side: number, draw: () => void) {
    draw();
  }
  wheel(x: number, y: number, z: number, r: number, width: number, rim = bright, bolts = false) {
    this.wheelGroup(y, () => {
      this.rod([x, y - width / 2, z], [x, y + width / 2, z], r, tire, 16);
      for (const s of sides) {
        if (s * y < 0) continue;
        const v = y + (s * width) / 2;
        const disc = (k: number, h: number, col: number, u = x, l = z, n = 12) => {
          const b = v + h * r * s;
          const pts = circle(n, (a, f) => [u + a * r * k, b, l - s * f * r * k]);
          this.face(col, pts);
        };
        disc(0.81, 0.008, ink);
        disc(0.65, 0.018, rim);
        disc(0.53, 0.028, steel);
        disc(0.39, 0.038, iron);
        disc(0.235, 0.048, rim);
        disc(0.145, 0.058, steel);
        if (bolts)
          for (let i = 0; i < 6; i++)
            disc(
              0.056,
              0.052,
              bright,
              x + Math.cos((i * Math.PI) / 3) * r * 0.43,
              z + Math.sin((i * Math.PI) / 3) * r * 0.43,
              5,
            );
      }
    });
  }
}

interface Placement {
  leanX?: number;
  leanY?: number;
  angle?: number;
  sx?: number;
  sy?: number;
  sz?: number;
  alpha?: number;
  tint?: number;
}
const stills = new Map<string, VehicleFace[]>();
// drawWorldPoly projects synchronously. Neither painter retains world
// vertices, so each polygon size needs only one temporary ring.
const rings: {x:number; y:number; z:number}[][] = [];
// One assembled mesh can serve every copy in a row of berths or parking bays.
// A bounded cache keeps moving props and editor rotations from accumulating.
export function drawModel(
  g: Graphics,
  key: string,
  x: number,
  y: number,
  z: number,
  paint: (m: Model) => void,
  { angle = 0, sx = 1, sy = 1, sz = 1, alpha = 1, tint = 1, leanX = 0, leanY = 0 }: Placement = {},
) {
  const id = [key, angle, sx, sy, sz].join(':');
  let faces = stills.get(id);
  if (!faces) {
    const m = new Model(angle, sx, sy, sz);
    paint(m);
    faces = orderVehicleFaces(m.faces);
    if (stills.size >= 96) stills.delete(stills.keys().next().value!);
    stills.set(id, faces);
  }
  for (const f of faces) {
    const n = f.points.length;
    const ring = rings[n] ??= Array.from({length:n},()=>({x:0,y:0,z:0}));
    for (let i=0; i<n; i++) {
      const p=f.points[i], v=ring[i];
      v.x=x+p.x+p.z*leanX; v.y=y+p.y+p.z*leanY; v.z=z+p.z;
    }
    drawWorldPoly(g,ring,tint === 1 ? f.color : shade(f.color,tint),alpha);
  }
}
