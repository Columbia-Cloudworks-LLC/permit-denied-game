import type { Graphics } from 'pixi.js';
import type { Point } from '../game/worksSites';
import { ISO_H, ISO_W, ISO_Z } from '../game/constants';
import { currentGround, groundZ } from './groundProjection';
import { worldToScreen } from '../world/iso';
import { daylight, illuminate, shadowFill } from './lighting';
import type { FaceGraphics } from './solidFace';
import { buildVehicleBSP, planeOf, type VehicleFace, type Vertex } from './vehiclePainter';

export type XYZ = [number, number, number];
type Section = [x: number, radius: number, halfHeight: number, center: number, paint?: number];
type Span = [station: number, nose: number, rear: number, offset: number, thickness: number, paint?: number];
const tau = Math.PI * 2;
const dot = (a: Vertex, b: Vertex) => a.x * b.x + a.y * b.y + a.z * b.z;
const vertex = ([x, y, z]: XYZ) => ({ x, y, z });

export const tire = 0x202e36,
  glass = 0x275576,
  silver = 0xc1d1d4;

/** A rigid aircraft in local coordinates (+x nose, +y starboard, +z up).
 * The vehicle painter clips the intersections once, including the roots
 * of the flying surfaces and the nacelles that protrude through them. */
export class Airframe {
  constructor(private readonly cuts: number[][] = []) {}
  private faces: VehicleFace[] = [];
  private order?: ReturnType<typeof buildVehicleBSP>;
  readonly shadows: XYZ[][] = [];

  visit(view: Vertex, emit: (face: VehicleFace) => void) {
    if (!this.order) {
      this.order = buildVehicleBSP(this.faces, this.cuts);
      this.faces = [];
    }
    this.order(view, emit);
  }
  panel(color: number, pts: XYZ[], part = 'airframe') {
    const points = pts.map(vertex);
    const plane = planeOf(points);
    if (!plane) return;
    // Changing the section aspect ratio twists a quad. Two triangles
    // keep its surface well defined even when viewed nearly edge on.
    if (pts.length === 4 && Math.abs(dot(plane.normal, points[3]) - plane.offset) > 0.0001) {
      this.panel(color, [pts[0], pts[1], pts[2]]);
      this.panel(color, [pts[0], pts[2], pts[3]]);
    } else this.faces.push({ points, color, plane, part });
  }
  private loft(rings: XYZ[][], paint: (i: number, k: number) => number) {
    this.panel(paint(0, 0), [...rings[0]].reverse());
    for (let i = 1; i < rings.length; i++) {
      const a = rings[i - 1],
        b = rings[i];
      for (let j = 0; j < a.length; j++) {
        const k = (j + 1) % a.length;
        this.panel(paint(i, j), [a[j], a[k], b[k], b[j]]);
      }
    }
    this.panel(paint(rings.length - 1, 0), rings[rings.length - 1]);
  }
  /** Transverse frames, tail to nose. Paint belongs to the preceding bay. */
  hull(y: number, color: number, sections: Section[], sides = 8, shadow = false) {
    const frames = sections.map(([x, w, h, z]) =>
      Array.from({ length: sides }, (_, i): XYZ => {
        const a = ((i + 0.5) * tau) / sides,
          r = 1 / Math.cos(Math.PI / sides);
        return [x, y + w * r * Math.cos(a), z + h * r * Math.sin(a)];
      })
    );
    this.loft(frames, (i) => sections[i][4] ?? color);
    if (shadow)
      this.shadows.push([
        ...sections.map(([x, w, , z]): XYZ => [x, y + w, z]),
        ...sections.map(([x, w, , z]): XYZ => [x, y - w, z]).reverse(),
      ]);
  }
  /** Bevelled leading edge, cambered upper skin, flap and lower return.
   * Vertical fins use the same section in a different plane. */
  foil(side: number, color: number, sections: Span[], vertical = false, lip?: number) {
    const frames = sections.map(([span, front, back, z, t]) => {
      const p = (x: number, u: number): XYZ => (vertical ? [x, z + u, span] : [x, side * span, z + u]);
      const d = front - back;
      const ring = [
        p(front, 0),
        p(front - (lip ? 0.085 : 0.14) * d, t),
        p(back + 0.24 * d, t * 0.46),
        p(back, t * 0.12),
        p(back, -t * 0.36),
        p(front - 0.22 * d, -t * 0.76),
      ];
      return !vertical && side > 0 ? ring.reverse() : ring;
    });
    this.loft(frames, (i, j) => {
      const c = sections[i][5] ?? color;
      if (!i) return c;
      const edge = !vertical && side > 0 ? 4 - j : j;
      if (edge === 2) return shade(c, 0.83);
      return edge === 0 ? (lip ?? shade(c, 1.16)) : c;
    });
    if (vertical)
      this.shadows.push([
        ...sections.map(([h, x, , y]): XYZ => [x, y, h]),
        ...sections.map(([h, , x, y]): XYZ => [x, y, h]).reverse(),
      ]);
    else
      this.shadows.push([
        ...sections.map(([y, x, , z]): XYZ => [x, side * y, z]),
        ...sections.map(([y, , x, z]): XYZ => [x, side * y, z]).reverse(),
      ]);
  }
  box(color: number, x: number, y: number, z: number, length: number, w: number, h: number) {
    this.hull(
      y,
      color,
      [
        [x - length / 2, w / 2, h / 2, z],
        [x + length / 2, w / 2, h / 2, z],
      ],
      4
    );
  }
  // Translucent, time-varying swept sectors share the BSP with the
  // spinner and nacelle, so a prop can pass behind its own wing.
  propeller(x: number, y: number, z: number, r: number) {
    const point = (i: number): XYZ => [x, y + r * Math.cos((tau * i) / 24), z + r * Math.sin((tau * i) / 24)];
    for (let i = 0; i < 24; i++) this.panel((tau * i) / 8 + y, [[x, y, z], point(i), point(i + 1)], 'prop');
  }
  /** Inset fan, spinner or porthole, coplanar with its surrounding panel. */
  disc(color: number, at: XYZ, radius: number, axis: 'x' | 'y', sign: number, sides = 10) {
    const [x, y, z] = at;
    this.panel(
      color,
      Array.from({ length: sides }, (_, i): XYZ => {
        const a = ((i * tau) / sides) * sign,
          u = radius * Math.cos(a),
          v = radius * Math.sin(a);
        return axis === 'x' ? [x, y + u, z + v] : [x - u, y, z + v];
      })
    );
  }
}

function shade(c: number, k: number) {
  return (
    (Math.min(255, (c >> 16) * k) << 16) | (Math.min(255, ((c >> 8) & 255) * k) << 8) | Math.min(255, (c & 255) * k)
  );
}

/** Camera, lighting and hardpoints all use the same heading/pitch/bank. */
export class Flight {
  private readonly origin: Point;
  private readonly forward: Vertex;
  private readonly right: Vertex;
  private readonly up: Vertex;
  readonly view: Vertex;
  constructor(
    readonly p: Point,
    readonly z: number,
    h: number,
    bank: number,
    pitch: number,
    readonly scale: number
  ) {
    const c = Math.cos(h),
      s = Math.sin(h),
      b = Math.cos(bank),
      r = Math.sin(bank),
      v = Math.cos(pitch),
      u = Math.sin(pitch);
    this.origin = worldToScreen(p.x, p.y, z);
    this.forward = { x: c * v, y: s * v, z: u };
    this.right = { x: -s * b - c * u * r, y: c * b - s * u * r, z: v * r };
    this.up = { x: s * r - c * u * b, y: -c * r - s * u * b, z: v * b };
    this.view = this.local({ x: 1, y: 1, z: (2 * ISO_H) / ISO_Z });
  }
  get depth() {
    return this.p.x + this.p.y + this.z * ((2 * ISO_H) / ISO_Z);
  }
  private local(d: Vertex) {
    return { x: dot(d, this.forward), y: dot(d, this.right), z: dot(d, this.up) };
  }
  private world(x: number, y: number, z: number) {
    const a = this.forward,
      b = this.right,
      c = this.up,
      k = this.scale;
    return {
      x: (a.x * x + b.x * y + c.x * z) * k,
      y: (a.y * x + b.y * y + c.y * z) * k,
      z: (a.z * x + b.z * y + c.z * z) * k,
    };
  }
  hardpoint(x: number, y: number, z = 0) {
    const q = this.world(x, y, z);
    return { x: this.p.x + q.x, y: this.p.y + q.y, z: this.z + q.z };
  }
  point = (x: number, y: number, z = 0) => {
    const q = this.world(x, y, z);
    return { x: this.origin.x + (q.x - q.y) * ISO_W, y: this.origin.y + (q.x + q.y) * ISO_H - q.z * ISO_Z };
  };
  /** A projected point remains on its receiver even on a graded road.
   * An aircraft banks about its centreline, so the two tips have different
   * sun travel. This also keeps rotating blade shadows attached to the hub. */
  cast(ground: number, x: number, y: number, z = 0) {
    const q = this.world(x, y, z);
    const sun = daylight(),
      h = this.z + q.z;
    const a = this.p.x + q.x,
      b = this.p.y + q.y;
    if (currentGround()) {
      for (let i = 0; i < 2; i++) {
        const dz = Math.max(0, h - ground);
        ground = groundZ(a + sun.dx * dz, b + sun.dy * dz);
      }
    }
    const dz = Math.max(0, h - ground);
    return worldToScreen(a + sun.dx * dz, b + sun.dy * dz, ground + 0.04);
  }
  shadow(g: Graphics, model: Airframe, ground: number) {
    const sun = daylight();
    const h = Math.max(0, this.z - ground);
    const strength = (0.31 / (1 + h * 0.048)) * (0.38 + sun.direct * 0.62);
    const origin = this.cast(ground, 0, 0);
    const spread = Math.min(0.095, 0.0037 * h * Math.max(1, sun.slope));
    for (const shape of model.shadows) {
      const xy: number[] = [],
        edge: number[] = [];
      for (const v of shape) {
        const a = this.cast(ground, ...v);
        xy.push(a.x, a.y);
        edge.push(a.x + (a.x - origin.x) * spread, a.y + (a.y - origin.y) * spread);
      }
      // Outer, weaker silhouette softens as the aircraft climbs.
      g.poly(edge).fill(shadowFill(strength * 0.29));
      g.poly(xy).fill(shadowFill(strength * 0.75));
    }
  }
  /** One precise pin light plus a dim lens, fixed to the moving hardpoint. */
  lamp(g: Graphics, at: XYZ, tint: number, level = 1) {
    const p = this.point(...at);
    g.circle(p.x, p.y, 4.7).fill({ color: tint, alpha: 0.26 * level });
    g.circle(p.x, p.y, 2.02).fill({ color: tint, alpha: level });
    g.circle(p.x, p.y, 0.97).fill({ color: 0xfffce2, alpha: level });
  }
  paint(g: Graphics, model: Airframe, time = 0) {
    const fast = (g as FaceGraphics).overviewFaces;
    const sun = daylight(),
      c = Math.cos(sun.elevation);
    const light = this.local({ x: sun.x * c, y: sun.y * c, z: Math.sin(sun.elevation) });
    const sky = this.local({ x: 0, y: 0, z: 1 });
    const view = this.view;
    // Project the basis once. Retained panels only need two dot products
    // per vertex, even during a four-ship combined pass.
    const basis = (v: Vertex) => worldToScreen(v.x * this.scale, v.y * this.scale, v.z * this.scale);
    const a = basis(this.forward),
      b = basis(this.right),
      c0 = basis(this.up),
      o = this.origin;
    const scratch: number[] = [];
    model.visit(view, (face) => {
      const plane = (face.plane ??= planeOf(face.points));
      if (!plane || (face.part !== 'prop' && dot(plane.normal, view) < 0.0001)) return;
      const n = plane.normal,
        top = dot(n, sky),
        lit = dot(n, light);
      // A sliver of cool skylight separates the shadowed side from the
      // ground at grazing angles. Roofs keep their own warmer town palette.
      const rim = Math.max(0, 1 - dot(n, view) * 1.15);
      const base = 0.62 + 0.26 * top + 0.18 * lit + 0.09 * rim;
      let color = illuminate(shade(face.color, base), lit, 1.25);
      if (face.color === glass) {
        const catchLight = Math.max(0, top * 0.8 + lit * 0.4);
        color =
          catchLight > 0.82 ? 0xb3f3fe : catchLight > 0.58 ? 0x5db6d1 : catchLight > 0.33 ? 0x30769c : 0x15344c;
      }
      const xy = fast ? scratch : [];
      xy.length = face.points.length * 2;
      let i = 0;
      for (const v of face.points) {
        xy[i++] = o.x + a.x * v.x + b.x * v.y + c0.x * v.z;
        xy[i++] = o.y + a.y * v.x + b.y * v.y + c0.y * v.z;
      }
      if (face.part === 'prop') {
        const wave = Math.sin(face.color + time * 43);
        const alpha = 0.13 + 0.58 * Math.max(0, wave) ** 4;
        if (fast) fast.polygon(xy, wave > 0.45 ? tire : silver, alpha);
        else g.poly(xy).fill({ color: wave > 0.45 ? tire : silver, alpha });
        return;
      }
      if (fast) fast.polygon(xy, color, 1);
      else g.poly(xy).fill(color);
    });
  }
}
