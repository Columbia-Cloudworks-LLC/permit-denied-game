import type { Graphics } from 'pixi.js';
import { ISO_H, ISO_Z } from '../game/constants';
import { worldToScreen } from '../world/iso';
import { daylight, illuminate } from './lighting';
import { shade } from './palette';
import { vehiclePanel } from './solidFace';
import { cross, orderVehicleFaces, type VehicleFace, type Vertex } from './vehiclePainter';
import { cast, project, type Point } from './shadowGeometry';
import { groundZ } from './groundProjection';

export type V = [number, number, number];
export const tau = Math.PI * 2;
export const unit = (n: number) => Math.max(0, Math.min(1, n));
export const smooth = (n: number) => {
  const k = unit(n);
  return k * k * (3 - 2 * k);
};
export const brass = 0xe6a83c,
  gleam = 0xffdf87,
  bronze = 0x94552b,
  iron = 0x465059,
  coal = 0x252d38,
  ivory = 0xffedbc;
const subtract = (p: Vertex, q: Vertex) => ({ x: p.x - q.x, y: p.y - q.y, z: p.z - q.z });
const viewZ = (2 * ISO_H) / ISO_Z;

// Convex silhouette of the actual rig projected along the current sky's rays.
function hull<T extends Point>(points: T[]) {
  points.sort((a, b) => a.x - b.x || a.y - b.y);
  const rim: T[] = [];
  function insert(p: T, limit: number) {
    while (rim.length > limit) {
      const a = rim[rim.length - 2],
        b = rim[rim.length - 1];
      if ((b.x - a.x) * (p.y - a.y) > (b.y - a.y) * (p.x - a.x)) break;
      rim.pop();
    }
    rim.push(p);
  }
  for (const p of points) insert(p, 1);
  const split = rim.length;
  for (let i = points.length - 2; i >= 0; i--) insert(points[i], split);
  rim.pop();
  return rim;
}

export interface Pose {
  x: number;
  y: number;
  z: number;
  heading: number;
  scale?: number;
  pitch?: number;
  roll?: number;
}

// All lengths are world units. Transform the vertices before testing the face
// normals, so turning a model changes both its silhouette and its key light.
export class Model {
  readonly faces: VehicleFace[] = [];
  private readonly corners: Vertex[] = [];
  private readonly sun = daylight();
  private readonly cosSun = Math.cos(this.sun.elevation);
  private readonly sinSun = Math.sin(this.sun.elevation);
  private readonly axis: V[];
  constructor(readonly pose: Pose) {
    const { heading, scale = 1, pitch = 0, roll = 0 } = pose;
    const c = Math.cos(heading) * scale,
      s = Math.sin(heading) * scale;
    const u = Math.sin(pitch),
      v = Math.cos(pitch),
      q = Math.sin(roll),
      r = Math.cos(roll);
    this.axis = [
      [c * v, s * v, scale * u],
      [-s * r - c * u * q, c * r - s * u * q, scale * v * q],
      [s * q - c * u * r, -c * q - s * u * r, scale * v * r],
    ];
  }
  vertex([a, b, h]: V) {
    const [x, y, z] = this.axis;
    const p = {
      x: this.pose.x + a * x[0] + b * y[0] + h * z[0],
      y: this.pose.y + a * x[1] + b * y[1] + h * z[1],
      z: this.pose.z + a * x[2] + b * y[2] + h * z[2],
    };
    this.corners.push(p);
    return p;
  }

  face(vertices: Vertex[], paint: number, twoSided = false) {
    const n = cross(subtract(vertices[1], vertices[0]), subtract(vertices[2], vertices[0]));
    const facing = n.x + n.y + n.z * viewZ;
    if (Math.abs(facing) < 1e-7 || (facing < 0 && !twoSided)) return;
    const k = Math.sign(facing) / Math.hypot(n.x, n.y, n.z);
    const nx = n.x * k,
      ny = n.y * k,
      nz = n.z * k;
    const diffuse = (this.sun.x * nx + this.sun.y * ny) * this.cosSun + this.sinSun * nz;
    const albedo = shade(paint, 0.79 + 0.17 * nz + 0.18 * Math.max(0, diffuse));
    const color = illuminate(albedo, diffuse * 1.25 - 0.16);
    this.faces.push({ points: vertices, color, part: 'divine' });
  }

  panel(color: number, ...points: V[]) {
    this.face(
      points.map((v) => this.vertex(v)),
      color,
      true,
    );
  }

  // Join two counterclockwise sections. Consecutive bands may have different
  // radii, offsets, aspect ratios and enamel finishes.
  join(a: Vertex[], b: Vertex[], color: number) {
    for (let i = 0; i < a.length; i++) {
      const j = (i + 1) % a.length;
      this.face([a[i], a[j], b[j], b[i]], color);
    }
  }
  section(x: number, y: number, z: number, rx: number, ry: number, n: number, phase = 0) {
    return Array.from({ length: n }, (_, i) => {
      const a = phase + (tau * i) / n;
      return this.vertex([x + rx * Math.cos(a), y + ry * Math.sin(a), z]);
    });
  }
  loft(n: number, rings: [z: number, xRadius: number, yRadius: number, paint: number, x?: number, y?: number][]) {
    let last: Vertex[] | undefined;
    for (const [z, rx, ry, paint, x = 0, y = 0] of rings) {
      const next = this.section(x, y, z, rx, ry, n);
      if (last) this.join(last, next, paint);
      else this.face([...next].reverse(), paint);
      last = next;
    }
    this.face(last!, rings.at(-1)![3]);
  }
  oval([x, y, z]: V, [rx, ry, rz]: V, color: number, n = 8, bands = 4) {
    const rows: Parameters<Model['loft']>[1] = [];
    for (let i = 0; i <= bands; i++) {
      const a = (i / bands - 0.5) * 2.66;
      rows.push([z + Math.sin(a) * rz, rx * Math.cos(a), ry * Math.cos(a), color, x, y]);
    }
    this.loft(n, rows);
  }

  box([x, y, z]: V, [l, w, h]: V, paint: number, angle = 0) {
    const c = Math.cos(angle) * 0.5,
      s = Math.sin(angle) * 0.5;
    const base = (dz: number) =>
      [
        [1, 1],
        [-1, 1],
        [-1, -1],
        [1, -1],
      ].map(([a, b]) => this.vertex([x + a * l * c - b * w * s, y + a * l * s + b * w * c, z + dz]));
    const bottom = base(-h / 2),
      top = base(h / 2);
    this.join(bottom, top, paint);
    this.face(top, paint);
    this.face(bottom.reverse(), paint);
  }
  // Cylinders and tapered parts share oriented joints, including elbows,
  // eyes, bent pipework, tassels and the individual tips of feathers.
  rod(a: V, b: V, r: number, paint: number, end = r, n = 6) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2];
    const planar = Math.hypot(dx, dy),
      length = Math.hypot(planar, dz);
    if (length < 1e-5) return;
    const ux = planar ? -dy / planar : 1,
      uy = planar ? dx / planar : 0;
    const vx = (-dz * uy) / length,
      vy = (dz * ux) / length,
      vz = planar / length;
    const ring = (p: V, radius: number) =>
      Array.from({ length: n }, (_, i) => {
        const c = Math.cos((tau * i) / n) * radius,
          s = Math.sin((tau * i) / n) * radius;
        return this.vertex([p[0] + ux * c + vx * s, p[1] + uy * c + vy * s, p[2] + vz * s]);
      });
    const low = ring(a, r),
      high = ring(b, end);
    this.join(low, high, paint);
    this.face(low.reverse(), paint);
    this.face(high, paint);
  }
  hoop(x: number, y: number, z: number, r: number, t: number, color = brass, n = 16) {
    const section = (offset: number, h: number) => this.section(x, y, z + h, r + offset, r + offset, n);
    const lo = section(0, -t),
      outer = section(t, 0),
      top = section(0, t),
      inner = section(-t, 0);
    this.join(lo, outer, shade(color, 0.78));
    this.join(outer, top, color);
    this.join(top, inner, shade(color, 1.16));
    this.join(inner, lo, color);
  }

  shadow(g: Graphics, strength = 1) {
    if (this.corners.length < 3) return;
    // Find the rim in light space first. Only its vertices need a full
    // terrain raycast, even on a textile with hundreds of interior stitches.
    const { dx, dy } = this.sun;
    const rim = hull(this.corners.map((p) => ({ x: p.x + dx * p.z, y: p.y + dy * p.z, p })));
    const points = rim.map(({ p }) => project(p.x, p.y, Math.max(0, p.z - groundZ(p.x, p.y))));
    cast(g, hull(points), strength);
  }
  paint(g: Graphics, sorted = true) {
    // Same BSP as the road fleet. A far limb can pass behind the body while
    // a near forearm covers it. Thin fabric panels supply their own row order.
    const list = sorted ? orderVehicleFaces(this.faces) : this.faces;
    for (const f of list) {
      const path: number[] = [];
      for (const v of f.points) {
        const p = worldToScreen(v.x, v.y, v.z);
        path.push(p.x, p.y);
      }
      vehiclePanel(g, path, f.color);
    }
  }
}
