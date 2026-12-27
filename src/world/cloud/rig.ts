import { daylight } from '../../render/lighting';
import type { Graphics } from 'pixi.js';
import type { ParticlePool } from '../../fx/particles';
import { shade } from '../../render/palette';
import { project, cast } from '../../render/shadowGeometry';
import { addDebrisBody } from '../../sim/debris';
import { MONUMENT_BALL_GIRTH as G } from '../../structure/monument';
import type { Rubble } from '../../structure/types';
import type { Town } from '../town';
import { depthKey } from '../iso';
import { piece } from './art';
import { face, rod, type Point } from './metal';

export type Pose = (point: Point) => Point;
const still: Pose = ([x, y, z]) => [x, y, z];
export const clamp = (t: number) => Math.min(1, Math.max(0, t));
export function ease(t: number) {
  t = clamp(t);
  return t * t * (3 - 2 * t);
}

// A vertical storey and a map tile have different lengths. Work in the
// camera's Euclidean metric, then convert back to elevation for projection.
export function hinge([x, y, z]: Point, dx: number, dy: number, angle: number, spin = 0, tx = 0, ty = 0, tz = 0): Pose {
  const c = Math.cos(angle),
    s = Math.sin(angle),
    u = Math.cos(spin),
    v = Math.sin(spin);
  return ([a, b, h]) => {
    const along = (a - x) * dx + (b - y) * dy,
      up = (h - z) * G;
    const shift = along * (c - 1) + up * s;
    const i = a - x + dx * shift,
      j = b - y + dy * shift;
    return [x + tx + i * u - j * v, y + ty + i * v + j * u, z + tz + (up * c - along * s) / G];
  };
}

type Surface = { points: Point[]; color: number; width: number; bias: number; solid: boolean; seam?: boolean };
type Draw = Surface & { depth: number };
const depth = ([x, y, z]: Point) => x + y + z * G * Math.sqrt(2 / 3);

// One set of vertices from installation to salvage. The same buffer feeds
// both the colour pass and the sun pass, including the frames at contact.
export class Part {
  light = false;
  cracks = 0;
  private readonly source: Surface[] = [];
  posed: Surface[] = [];
  revision = 0;
  low: Point = [0, 0, 0];
  center: Point = [0, 0, 0];
  private body?: { r: Rubble; origin: Point; heading: number; base: Surface[]; version: string };
  private flight?: {
    base: Surface[];
    origin: Point;
    vx: number;
    vy: number;
    vz: number;
    axis: number;
    rate: number;
    yaw: number;
    travel: number;
    z: number;
    concrete: boolean;
    rest?: {
      mesh: Surface[];
      age: number;
      pivot: Point;
      duration: number;
      dx: number;
      dy: number;
      angle: number;
      clearance: number;
      height: number;
    };
  };
  retired = false;
  get released() {
    return !!(this.flight || this.body);
  }
  get airborne() {
    return !!this.flight;
  }

  panel(points: Point[], color: number, solid = false, bias = 0) {
    this.source.push({ points, color, solid, bias, width: 0 });
  }
  seam(a: Point, b: Point, width: number, color: number) {
    this.source.push({ points: [a, b], color, width, bias: 0.21, solid: false, seam: true });
  }
  bar(a: Point, b: Point, width: number, color: number, bias = 0) {
    this.source.push({ points: [a, b], color, width, bias, solid: false });
  }
  box(x: number, y: number, z: number, w: number, d: number, h: number, c: number) {
    const top: Point[] = [
      [x, y, z + h],
      [x + w, y, z + h],
      [x + w, y + d, z + h],
      [x, y + d, z + h],
    ];
    const bottom = top.map(([a, b]): Point => [a, b, z]);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      this.panel([bottom[i], bottom[j], top[j], top[i]], c, true);
    }
    this.panel(top, c, true);
    this.panel(bottom.reverse(), c, true);
  }

  move(pose: Pose = still, floor = 0, mesh = this.source) {
    let minX = Infinity,
      minY = Infinity,
      maxX = -Infinity,
      maxY = -Infinity,
      top = -Infinity;
    this.low = [0, 0, Infinity];
    this.posed = mesh.map((s) => {
      const points = s.points.map((p) => {
        const q = pose(p);
        minX = Math.min(minX, q[0]);
        maxX = Math.max(maxX, q[0]);
        minY = Math.min(minY, q[1]);
        maxY = Math.max(maxY, q[1]);
        top = Math.max(top, q[2]);
        if (q[2] < this.low[2]) this.low = q;
        return q;
      });
      return { ...s, points };
    });
    this.center = [(minX + maxX) / 2, (minY + maxY) / 2, (this.low[2] + top) / 2];
    // Correct the entire rigid body. Clipping the individual corners would
    // shorten a beam every time its low end touches the ground.
    const lift = Math.max(0, floor - this.low[2]);
    if (lift) {
      for (const s of this.posed) for (const p of s.points) p[2] += lift;
      this.center[2] += lift;
    }
    this.revision++;
    return lift;
  }

  release(vx: number, vy: number, vz: number, axis: number, rate: number, yaw: number, concrete = false) {
    if (this.released) return;
    if (!this.posed.length) this.move();
    this.flight = { base: this.posed, origin: this.center, vx, vy, vz, axis, rate, yaw, travel: 0, z: 0, concrete };
  }

  step(dt: number, town: Town, fx: ParticlePool) {
    if (this.retired) return;
    if (this.body) {
      const { r, origin, heading, base } = this.body;
      if (!town.rubble.includes(r)) {
        this.retired = true;
        this.revision++;
        return;
      }
      const v = [r.x, r.y, r.elev, r.heading].join(':');
      if (this.body.version !== v) {
        this.move(
          hinge(origin, 1, 0, 0, r.heading - heading, r.x - origin[0], r.y - origin[1], r.elev - origin[2]),
          0,
          base,
        );
        this.body.version = v;
      }
      return;
    }
    const f = this.flight;
    if (!f) return;
    const [ox, oy] = f.origin;
    const floor = town.pile.heightAt(ox + f.vx * f.travel, oy + f.vy * f.travel);
    if (f.rest) {
      const r = f.rest;
      r.age += dt;
      const progress = clamp(r.age / r.duration);
      const t = ease(progress);
      const bounce = r.height * 4 * progress * (1 - progress);
      const skid = 0.078 * (1 - (1 - progress) ** 3);
      // Keep the lowest point seated throughout the final roll. The
      // separation from the ground is one short restitution arc.
      this.move(
        hinge(r.pivot, r.dx, r.dy, r.angle * t, f.yaw * skid, f.vx * skid, f.vy * skid, -r.clearance),
        floor + bounce,
        r.mesh,
      );
      if (progress === 1) {
        this.settle(town, f.concrete);
        this.flight = undefined;
      }
      return;
    }
    f.travel += dt;
    f.z += dt * (f.vz - 18 * dt);
    f.vz -= 36 * dt;
    const t = f.travel;
    const correction = this.move(
      hinge(f.origin, Math.cos(f.axis), Math.sin(f.axis), f.rate * t, f.yaw * t, f.vx * t, f.vy * t, f.z),
      floor,
      f.base,
    );
    if (correction > 0) {
      const [x, y, z] = this.low;
      fx.radialDust(x, y, f.concrete ? 1.36 : 0.68, f.concrete ? 5 : 2);
      if (!f.concrete && f.vz < -10) fx.burst('metal', x, y, z, 0.27);
      const pose = this.restPose(f.concrete);
      f.rest = {
        ...pose,
        age: 0,
        mesh: this.posed,
        pivot: this.low,
        duration: 0.24 + 0.22 * Math.abs(pose.angle),
        clearance:
          Math.max(
            1,
            ...this.posed.flatMap((s) => s.points.map((p) => Math.hypot(p[0] - x, p[1] - y, (p[2] - z) * G))),
          ) /
            G +
          0.2,
        height: Math.min(0.48, Math.abs(f.vz) * (f.concrete ? 0.009 : 0.023)),
      };
      return this.low;
    }
  }
  // Find a resting face in physical coordinates. Sheet fragments roll onto
  // their broad face. A long truss drops its unsupported end toward level.
  private restPose(concrete: boolean) {
    let dx = 1,
      dy = 0,
      angle = 0,
      longest = 0;
    for (const s of this.posed) {
      if (concrete && s.solid && s.points.length >= 3) {
        const [[x, y, z], [a, b, h], [i, j, k]] = s.points;
        const nx = ((b - y) * (k - z) - (h - z) * (j - y)) * G;
        const ny = ((h - z) * (i - x) - (a - x) * (k - z)) * G;
        const nz = (a - x) * (j - y) - (b - y) * (i - x);
        const horizontal = Math.hypot(nx, ny);
        if (horizontal > 0.001) {
          dx = nx / horizontal;
          dy = ny / horizontal;
          angle = -Math.atan2(horizontal, Math.abs(nz)) * (nz < 0 ? -1 : 1);
          break;
        }
      }
      for (let i = 0; i < s.points.length - 1; i++) {
        const [x, y, z] = s.points[i],
          [a, b, h] = s.points[i + 1];
        const len = Math.hypot(a - x, b - y),
          rise = (h - z) * G;
        if (Math.hypot(len, rise) <= longest || len < 0.001) continue;
        longest = Math.hypot(len, rise);
        dx = (a - x) / len;
        dy = (b - y) / len;
        angle = Math.atan2(rise, len);
      }
    }
    return { dx, dy, angle: angle * (concrete ? 0.88 : 0.92) };
  }

  // Fit a contact rectangle to the actual landed member, along its longest
  // edge. Keep the detailed mesh attached when the blade pushes or crushes it.
  private settle(town: Town, concrete: boolean) {
    let longest = 0,
      heading = 0;
    for (const s of this.posed)
      for (let i = 0; i < s.points.length; i++) {
        const [x, y] = s.points[i],
          [u, v] = s.points[(i + 1) % s.points.length];
        const len = Math.hypot(x - u, y - v);
        if (len > longest) {
          longest = len;
          heading = Math.atan2(y - v, x - u);
        }
      }
    const c = Math.cos(heading),
      s = Math.sin(heading);
    let u0 = Infinity,
      u1 = -Infinity,
      v0 = Infinity,
      v1 = -Infinity;
    for (const surface of this.posed)
      for (const [x, y] of surface.points) {
        const u = x * c + y * s,
          v = y * c - x * s;
        u0 = Math.min(u0, u);
        u1 = Math.max(u1, u);
        v0 = Math.min(v0, v);
        v1 = Math.max(v1, v);
      }
    const u = (u0 + u1) * 0.5,
      v = (v0 + v1) * 0.5,
      x = u * c - v * s,
      y = u * s + v * c;
    const w = Math.max(0.3, u1 - u0),
      d = Math.max(0.25, v1 - v0);
    const r = addDebrisBody(town, {
      x,
      y,
      w,
      d,
      heading,
      material: concrete ? 'concrete' : 'metal',
      layer: this.light ? 'fragment' : 'remnant',
      shape: concrete ? 'chunk' : d > 2 ? 'panel' : 'beam',
      thickness: concrete ? 0.57 : 0.29,
      tint: this.posed[0].color,
      elev: this.low[2],
    });
    r.siteMesh = true;
    r.sleeping = true;
    this.body = { r, origin: [x, y, this.low[2]], heading, base: this.posed, version: '' };
  }
}

function lit(s: Surface) {
  if (!s.solid) return s.color;
  const [[x, y, z], [a, b, h], [i, j, k]] = s.points;
  const nx = ((b - y) * (k - z) - (h - z) * (j - y)) * G;
  const ny = ((h - z) * (i - x) - (a - x) * (k - z)) * G;
  const nz = (a - x) * (j - y) - (b - y) * (i - x);
  if (nx + ny + nz * Math.sqrt(2 / 3) <= 0) return -1;
  const sun = daylight();
  const l = (nx * sun.x + ny * sun.y) * Math.cos(sun.elevation) + nz * Math.sin(sun.elevation);
  const len = Math.hypot(nx, ny, nz) || 1;
  return shade(s.color, 0.69 + (0.26 * nz) / len + (0.3 * l) / len);
}

function shadow(g: Graphics, s: Surface) {
  const pts = s.points.map((p) => project(...p));
  if (!s.width) {
    cast(g, pts);
    return;
  }
  const [a, b] = pts;
  const dx = b.x - a.x,
    dy = b.y - a.y;
  const scale = (s.width * 0.44) / (Math.hypot(dx, dy) || 1);
  const corner = (p: typeof a, t: number) => ({ x: p.x - t * scale * dy, y: p.y + t * scale * dx });
  cast(g, [corner(a, 1), corner(b, 1), corner(b, -1), corner(a, -1)]);
}

// Sort faces within an assembly so the rear shell is hidden by the near
// skin. Cache stationary geometry and invalidate both passes together.
export function assembly(id: string, parts: Part[], minimumDepth = -Infinity) {
  for (const p of parts) if (!p.posed.length) p.move();
  let version = '';
  let art: ReturnType<typeof piece> | undefined;
  let surfaces: Surface[] = [];
  const key = 'cloud-' + id;
  return {
    show(out: ReturnType<typeof piece>[]) {
      const next = daylight().key + ':' + parts.reduce((n, p) => n + p.revision, 0);
      if (next !== version) {
        version = next;
        surfaces = parts.flatMap((p) =>
          p.retired
            ? []
            : p.posed.flatMap((s) => {
                if (!s.seam) return [s];
                return p.cracks > 0.02 ? [{ ...s, width: s.width * p.cracks }] : [];
              }),
        );
        if (!surfaces.length) {
          art = undefined;
          return;
        }
        let x = Infinity,
          y = Infinity,
          x1 = -Infinity,
          y1 = -Infinity,
          h = 0;
        const paint: Draw[] = [];
        for (const s of surfaces) {
          let total = 0;
          for (const p of s.points) {
            x = Math.min(x, p[0]);
            y = Math.min(y, p[1]);
            x1 = Math.max(x1, p[0]);
            y1 = Math.max(y1, p[1]);
            h = Math.max(h, p[2]);
            total += depth(p);
          }
          const color = lit(s);
          if (color !== -1) paint.push({ ...s, color, depth: total / s.points.length + s.bias });
        }
        paint.sort((a, b) => a.depth - b.depth);
        art = piece(
          x - 0.3,
          y - 0.3,
          x1 - x + 0.6,
          y1 - y + 0.6,
          h + 0.25,
          (g) => {
            for (const s of paint)
              if (s.width) rod(g, s.points[0], s.points[1], s.width, s.color);
              else face(g, s.points, s.color);
          },
          depthKey((x + x1) / 2, (y + y1) / 2, h) + Math.min(8500, h * 390),
        );
        art.cmd.depth = Math.max(art.cmd.depth, minimumDepth);
        Object.assign(art.cmd, { key, version });
      }
      if (art) out.push(art);
    },
    shade(layer: Parameters<NonNullable<Town['placeShade']>>[0]) {
      if (art)
        layer.batch(key, version, (g) => {
          for (const s of surfaces) if (!s.seam) shadow(g, s);
        });
    },
  };
}
