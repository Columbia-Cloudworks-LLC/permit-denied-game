import type { Graphics } from "pixi.js";
import type { OverviewMesh } from "./overviewMesh";
import { ISO_H, ISO_W, ISO_Z } from "../game/constants";
import type { FaceGraphics } from "./solidFace";
import { currentGround, drape, groundZ } from "./groundProjection";
import { daylight } from "./lighting";

export interface Point { x: number; y: number }
export interface Rect extends Point { w: number; d: number }

/** Project along the light ray before applying the isometric camera. */
export function project(x: number, y: number, height: number): Point {
  return projectInto({x:0, y:0}, x, y, height);
}

function projectInto(p: Point, x: number, y: number, height: number): Point {
  const sun = daylight();
  if (currentGround() && height > .01) {
    const top = groundZ(x, y) + height;
    // Damped receiver iterations bound cost even in low sun across a ravine.
    let travel = height;
    for (let i = 0; i < 3; i++) {
      const ground = groundZ(x + sun.dx * travel, y + sun.dy * travel);
      travel = travel * .4 + Math.max(0, Math.min(height * 2.5, top - ground)) * .6;
    }
    height = travel;
  }
  p.x = x + sun.dx * height;
  p.y = y + sun.dy * height;
  return p;
}

// cast() finishes draping the plan outline before handing it to either
// sink. Only the separate projected screen path can escape the call.
export const outline = (length: number) => Array.from({length}, () => ({x:0,y:0}));
const basePoint = {x:0, y:0}, endPoint = {x:0, y:0};
const silhouette = outline(6), rectangle = outline(4), bevels = outline(8);

function corner(out: Point, x: number, y: number, cos: number, sin: number, a: number, b: number) {
  out.x = x + a * cos - b * sin;
  out.y = y + a * sin + b * cos;
}

export function castBox(g: Graphics, x: number, y: number, w: number, d: number, heading: number, lo: number, hi: number) {
  cast(g, sweepInto(silhouette, x,y,w,d,heading,lo,hi,0,0));
}

/** A box sweeps a hexagon between two heights. Work in the box's local axes
 * so the same winding handles all sun directions and rotating vehicles. */
export function sweep(cx: number, cy: number, w: number, d: number, heading: number,
  bottom: number, top: number, leanX = 0, leanY = 0, out = outline(6)): Point[] {
  return sweepInto(out, cx, cy, w, d, heading, bottom, top, leanX, leanY);
}

function sweepInto(points: Point[], cx: number, cy: number, w: number, d: number, heading: number,
  bottom: number, top: number, leanX: number, leanY: number): Point[] {
  const base = projectInto(basePoint, cx, cy, bottom);
  const end = projectInto(endPoint, cx + leanX, cy + leanY, top);
  const dx = end.x - base.x, dy = end.y - base.y;
  const cos = Math.cos(heading), sin = Math.sin(heading);
  const u = (cos * dx + sin * dy < 0 ? -w : w) / 2;
  const v = (cos * dy - sin * dx < 0 ? -d : d) / 2;
  corner(points[0], base.x, base.y, cos, sin, -u, -v);
  corner(points[1], base.x, base.y, cos, sin, u, -v);
  corner(points[2], end.x, end.y, cos, sin, u, -v);
  corner(points[3], end.x, end.y, cos, sin, u, v);
  corner(points[4], end.x, end.y, cos, sin, -u, v);
  corner(points[5], base.x, base.y, cos, sin, -u, v);
  return points;
}

/** Approximate the angular spread of direct light on long ground casts.
 * Lateral spread grows with ray travel. At grazing incidence the same
 * angular change moves the end much farther along the ground. */
export function penumbra(height: number): number {
  // Keep short local shadows crisp. Beyond that, allow one unit of
  // lateral spread per hundred ground units, independent of zoom.
  return Math.max(0, height * daylight().slope - 32) * .01;
}

/** Expand a world-aligned sweep from its two support corners. Preserve
 * the base at ground level, including across stepped tower segments. */
export function spreadSweep(shape: Point[], low: number, high: number, tip: number, out = outline(shape.length)): Point[] {
  const sun = daylight();
  const x = Math.sign(sun.dx), y = Math.sign(sun.dy);
  for (let i = 0; i < shape.length; i++) {
    const p = shape[i], end = i >= 2 && i <= 4;
    const radius = end ? high : low;
    out[i].x = p.x + radius * (i >= 1 && i <= 3 ? x : -x) - (end ? sun.x * tip : 0);
    out[i].y = p.y + radius * (i >= 3 ? y : -y) - (end ? sun.y * tip : 0);
  }
  return out;
}

const roofPath: number[] = [];
export function cast(g: Graphics, points: Point[], alpha = 1, z = 0, color = daylight().shade): void {
  if (points.length < 3) return;
  const ground = currentGround();
  // Only a synchronous consumer can lend its own buffer. Other paths
  // may retain these coordinates after the next shadow is submitted.
  const sink = (g as Graphics & { shadowFaces?: Pick<OverviewMesh, 'polygon'> & { shadowPaths?: number[][] } }).shadowFaces;
  const roof = (g as FaceGraphics).overviewFaces;
  // A short contact following a long tower shadow can trim a shared
  // array's backing store. Separate outlines by projected sample count.
  const paths = sink?.shadowPaths;
  let slot = 0;
  if (paths && ground) {
    let a = points[points.length-1], n = 0;
    for (const b of points) {
      n += Math.max(1, Math.ceil(Math.max(Math.abs(a.x-b.x),Math.abs(a.y-b.y))*2));
      a = b;
    }
    slot = Math.clz32(n);
  }
  const vertices = paths ? paths[slot] ??= [] : roof ? roofPath : [];
  if (ground) drape(points, z, vertices);
  else vertices.length = 0;
  if (!ground) for (const p of points) {
    vertices.push((p.x-p.y)*ISO_W, (p.x+p.y)*ISO_H - z*ISO_Z);
  }
  if (vertices.length < 6) return;
  if (sink) sink.polygon(vertices, color, alpha);
  else if (roof) roof.polygon(vertices, color, alpha);
  else g.poly(vertices).fill({ color, alpha });
}

/** Nested contact patches stay visible in diffuse light. */
export function contact(g: Graphics, cx: number, cy: number, w: number, d: number, heading: number, strength = 1): void {
  const spread = Math.min(.43, .15 + Math.min(w, d) * .21);
  const ink = daylight().shade;
  const cos = Math.cos(heading), sin = Math.sin(heading);
  cast(g, footprint(cx,cy,w,d,cos,sin,spread*2), .115 * strength, 0, ink);
  cast(g, footprint(cx,cy,w,d,cos,sin,spread*.88), .23 * strength, 0, 0x11192b);
  if (strength >= 1) cast(g, footprint(cx,cy,w,d,cos,sin,.13), .21 * strength, 0, 0x111623);
}

function footprint(cx:number, cy:number, w:number, d:number, cos:number, sin:number, margin:number) {
  const a = (w+margin)*.5, b = (d+margin)*.5;
  corner(rectangle[0],cx,cy,cos,sin,a,b);
  corner(rectangle[1],cx,cy,cos,sin,a,-b);
  corner(rectangle[2],cx,cy,cos,sin,-a,-b);
  corner(rectangle[3],cx,cy,cos,sin,-a,b);
  if (Math.max(w,d)>3) return rectangle;
  // Clip the corners of short contact patches in clockwise order.
  const bevel=Math.min(w+margin,d+margin)*.2;
  for (let i=0, cursor=0; i<4; i++) {
    const p = rectangle[i];
    for (let side=-1; side<=1; side+=2) {
      const q = rectangle[(i+side+4)%4], r = bevels[cursor++];
      const dx=q.x-p.x, dy=q.y-p.y, k=bevel/Math.max(.001,Math.hypot(dx,dy));
      r.x=p.x+dx*k;
      r.y=p.y+dy*k;
    }
  }
  return bevels;
}

export interface Receiver { x0: number; y0: number; x1: number; y1: number; z: number }

/** Sutherland–Hodgman clip in world space. Each surviving deck receives only
 * its own part of the silhouette, including after a neighbouring bay drops. */
export function clipToDeck(poly: Point[], deck: Receiver): Point[] {
  if (poly.length < 3) return [];
  let i=0;
  for (; i<poly.length; i++) {
    const p=poly[i];
    if (p.x<deck.x0 || p.x>deck.x1 || p.y<deck.y0 || p.y>deck.y1) break;
  }
  if (i===poly.length) return poly;
  for (const axis of ["x", "y"] as const) {
    const lo = axis === "x" ? deck.x0 : deck.y0, hi = axis === "x" ? deck.x1 : deck.y1;
    for (const bound of [lo, hi]) {
      if (poly.length < 3) return [];
      const next: Point[] = [];
      let a = poly[poly.length - 1]!;
      for (const b of poly) {
        const inside = bound === lo ? b[axis] >= bound : b[axis] <= bound;
        if (inside !== (bound === lo ? a[axis] >= bound : a[axis] <= bound)) {
          const t = (bound - a[axis]) / (b[axis] - a[axis]);
          next.push({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
        }
        if (inside) next.push(b);
        a = b;
      }
      poly = next;
    }
  }
  return poly;
}
