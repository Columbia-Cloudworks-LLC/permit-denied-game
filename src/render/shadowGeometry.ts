import type { Graphics } from "pixi.js";
import type { OverviewMesh } from "./overviewMesh";
import { orientedRect } from "../game/math";
import { worldToScreen } from "../world/iso";
import { currentGround, drape, groundZ } from "./groundProjection";
import { daylight } from "./lighting";

export interface Point { x: number; y: number }
export interface Rect extends Point { w: number; d: number }

/** Project along the light ray before applying the isometric camera. */
export function project(x: number, y: number, height: number): Point {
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
  return { x: x + sun.dx * height, y: y + sun.dy * height };
}

/** A box sweeps a hexagon between two heights. Work in the box's local axes
 * so the same winding handles all sun directions and rotating vehicles. */
export function sweep(cx: number, cy: number, w: number, d: number, heading: number,
  bottom: number, top: number, leanX = 0, leanY = 0): Point[] {
  const base = project(cx, cy, bottom);
  const end = project(cx + leanX, cy + leanY, top);
  const dx = end.x - base.x, dy = end.y - base.y;
  const cos = Math.cos(heading), sin = Math.sin(heading);
  const u = (cos * dx + sin * dy < 0 ? -w : w) / 2;
  const v = (cos * dy - sin * dx < 0 ? -d : d) / 2;
  const corner = (p: Point, a: number, b: number) => ({
    x: p.x + a * cos - b * sin, y: p.y + a * sin + b * cos,
  });
  return [corner(base, -u, -v), corner(base, u, -v), corner(end, u, -v),
    corner(end, u, v), corner(end, -u, v), corner(base, -u, v)];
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
export function spreadSweep(shape: Point[], low: number, high: number, tip: number): Point[] {
  const sun = daylight();
  const x = Math.sign(sun.dx), y = Math.sign(sun.dy);
  return shape.map((p, i) => {
    const end = i >= 2 && i <= 4;
    const radius = end ? high : low;
    return {
      x: p.x + radius * (i >= 1 && i <= 3 ? x : -x) - (end ? sun.x * tip : 0),
      y: p.y + radius * (i >= 3 ? y : -y) - (end ? sun.y * tip : 0),
    };
  });
}

export function cast(g: Graphics, points: Point[], alpha = 1, z = 0, color = daylight().shade): void {
  if (points.length < 3) return;
  const ground = currentGround();
  const vertices: number[] = ground ? drape(points, z) : [];
  if (!ground) for (const p of points) {
    const screen = worldToScreen(p.x, p.y, z);
    vertices.push(screen.x, screen.y);
  }
  if (vertices.length < 6) return;
  const sink = (g as Graphics & { shadowFaces?: Pick<OverviewMesh, 'polygon'> }).shadowFaces;
  if (sink) sink.polygon(vertices, color, alpha);
  else g.poly(vertices).fill({ color, alpha });
}

/** Nested contact patches stay visible in diffuse light. */
export function contact(g: Graphics, cx: number, cy: number, w: number, d: number, heading: number, strength = 1): void {
  const spread = Math.min(.43, .15 + Math.min(w, d) * .21);
  const ink = daylight().shade;
  // Clip the corners of short contact patches. Repeated perfectly square
  // contours become especially conspicuous around broken walls and wrecks.
  const footprint=(margin:number)=>{
    const pts=orientedRect(cx,cy,heading,w+margin,d+margin);
    if (Math.max(w,d)>3) return pts;
    const bevel=Math.min(w+margin,d+margin)*.2;
    // Preserve the exact clockwise bevels without building eight
    // temporary arrays for each wheel and contact band.
    const corners: Point[] = [];
    for (let i=0; i<4; i++) {
      const p = pts[i]!;
      for (let side=-1; side<=1; side+=2) {
        const q = pts[(i+side+4)%4]!;
        const dx=q.x-p.x,dy=q.y-p.y,k=bevel/Math.max(.001,Math.hypot(dx,dy));
        corners.push({x:p.x+dx*k,y:p.y+dy*k});
      }
    }
    return corners;
  };
  cast(g, footprint(spread*2), .115 * strength, 0, ink);
  cast(g, footprint(spread*.88), .23 * strength, 0, 0x11192b);
  if (strength >= 1) cast(g, footprint(.13), .21 * strength, 0, 0x111623);
}

export interface Receiver { x0: number; y0: number; x1: number; y1: number; z: number }

/** Sutherland–Hodgman clip in world space. Each surviving deck receives only
 * its own part of the silhouette, including after a neighbouring bay drops. */
export function clipToDeck(poly: Point[], deck: Receiver): Point[] {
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
