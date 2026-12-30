import type { Graphics } from 'pixi.js';
import type { RecoveryFlight } from '../fx/recoveryFlight';
import type { CrownStrike, FlyingPanel } from '../fx/crownStrike';
import { worldToScreen } from '../world/iso';
import { cast, project } from './shadowGeometry';
import { shadowHull } from './objectShade';
import { groundZ, onTracks } from './groundProjection';
import type { Dozer } from '../vehicle/dozer';
import type { Town } from '../world/town';
import { flightTransform } from './freewayFlight';
import { drawDozer } from './vehicles';
import { has as skyline, roofSkin } from './skyline/style';
import { DOZER, FLOOR_Z } from '../game/constants';
import { roofColors } from './roofDraw';
import { ease, fraction, sweep } from './airliftDraw';

type Point = { x: number; y: number };
const tau = Math.PI * 2;
const ink = 0x1e2630,
  cream = 0xffefba;
const { sin, cos } = Math;
const line = (g: Graphics, a: Point, b: Point, color: number, width: number, alpha = 1) =>
  g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color, width, alpha });
const shade = (c: number, k: number) => {
  const band = (i: number) => Math.min(255, Math.round(((c >> i) & 255) * k)) << i;
  return band(16) | band(8) | band(0);
};

function rigPose(flight: RecoveryFlight) {
  const d = flight.pose,
    t = flight.local,
    p = flight.from,
    h = p.heading;
  const tug = ease((t - CATCH) / 0.48),
    rise = ease((t - 0.95) / 0.92);
  const dx = cos(h),
    dy = sin(h);
  const recoil = sin(fraction(flight.sinceImpact / 0.62) * Math.PI);
  const lead = tug * (4.15 - 0.8 * recoil) + sin(t * 4) * 0.35 * rise;
  const x = d.x + dx * lead,
    y = d.y + dy * lead,
    z = (d.elev ?? 0) + 1.43 + rise * 8.75 - tug * 0.92 + 0.63 * recoil;
  return { d, t, p, h, tug, rise, recoil, x, y, z };
}

function envelopeSurface(t: number, tug: number, h: number) {
  const fill = ease(t / 0.53),
    s = ease(t / 0.34) * (1 + 0.11 * sin(t * 11) * Math.exp(-2 * t));
  const lean = tug * 0.22 + 0.045 * sin(t * 5);
  const dx = cos(h),
    dy = sin(h);
  const surface = (a: number, v: number, seam = false) => {
    const phi = v * Math.PI;
    const pressure = ease((t + 0.09 - 0.2 * v) / 0.4);
    const radius = 1.7 * s * (0.25 + 0.75 * pressure) * sin(phi) * (0.55 + 0.72 * v) * (seam ? 0.967 : 1);
    const up = 3.26 * s * (1 - cos(phi)) * (1.05 - 0.05 * fill);
    const r = cos(a) * radius,
      side = sin(a) * radius;
    const along = r * cos(lean) + up * sin(lean);
    const px = along * dx - side * dy,
      py = along * dy + side * dx,
      pz = up * cos(lean) - r * sin(lean);
    return { px, py, pz };
  };
  return { surface, s, lean, dx, dy };
}

// Use the same inflation and lean as the cloth. Cast a sparse hull onto
// the actual terrain, below the dozer, pedestrians and building fronts.
export function envelopeShade(g: Graphics, flight: RecoveryFlight) {
  if (!flight.airborne || flight.departed) return;
  const { t, h, tug, x, y, z } = rigPose(flight);
  const height = z - groundZ(x, y);
  const strength = 0.66 * ease((t - 0.95) / 0.26) * ease((30 - height) / 23);
  if (strength < 0.005) return;
  const { surface } = envelopeSurface(t - 0.95, tug, h);
  const points: Point[] = [];
  for (let i = 0; i < 12; i++)
    for (let j = 0; j <= 8; j++) {
      const { px, py, pz } = surface((tau * i) / 12, j / 8);
      const u = x + px, v = y + py;
      points.push(project(u, v, Math.max(0, z + pz - groundZ(u, v))));
    }
  const hull = shadowHull(points);
  const mid = project(x, y, Math.max(0, height + 3.2));
  const blur = Math.min(0.2, 0.012 * height);
  for (const spread of [1 + blur, 1, 1 - blur]) {
    cast(g, hull.map((pt) => ({
      x: mid.x + (pt.x - mid.x) * spread,
      y: mid.y + (pt.y - mid.y) * spread,
    })), strength * 0.4);
  }
}

// The throat opens first. Each gore bulges between sewn edges, rolls toward
// the tow line and shares its edge vertices with the next one.
function envelope(g: Graphics, x: number, y: number, z: number, t: number, tug: number, h: number) {
  const { surface, s, lean, dx, dy } = envelopeSurface(t, tug, h);
  const ribs = 12,
    parts = ribs * 3,
    bands = 16;
  const grid = Array.from({ length: parts }, (_, i) => {
    const a = (tau * i) / parts + t * 0.13;
    return Array.from({ length: bands + 1 }, (_, j) => {
      const { px, py, pz } = surface(a, j / bands, i % 3 === 0);
      return { ...worldToScreen(x + px, y + py, z + pz), depth: px + py + pz * 1.57 };
    });
  });
  // Use both diagonals at the poles. A single edge has zero length
  // there. Track shared edges to ink the silhouette once, including lean.
  const faces: { xy: number[]; color: number; depth: number }[] = [];
  const rim = new Map<number, [Point, Point]>();
  const seams: [Point, Point][] = [];
  function edge(id: number, p: Point, q: Point) {
    if (!rim.delete(id)) rim.set(id, [p, q]);
  }
  for (let i = 0; i < parts; i++) {
    const next = (i + 1) % parts,
      a = grid[i]!,
      b = grid[next]!;
    for (let j = 0; j < bands; j++) {
      const p = a[j]!,
        q = b[j]!,
        r = b[j + 1]!,
        u = a[j + 1]!;
      if ((r.x - p.x) * (u.y - q.y) - (r.y - p.y) * (u.x - q.x) <= 0) continue;
      const v = (j + 0.5) / bands,
        angle = (tau * (i + 0.5)) / parts + h + t * 0.13;
      const sun = Math.max(0, sin(angle + 0.18));
      // A soft reflection across the lit shoulder, broken by each sewn groove.
      const glint =
        Math.max(0, cos(angle - 1.52 + lean)) ** 12 * Math.exp(-54 * (v - 0.63) ** 2) * (i % 3 === 1 ? 1 : 0.54);
      const light = 0.57 + 0.4 * v + 0.28 * sun + (i % 3 === 1 ? 0.065 : 0);
      const gore = Math.floor(i / 3);
      const base =
        j < 3 || j === 15
          ? ink
          : j === 3 || j === 12
            ? 0xffaf29
            : j === 7 || j === 8
              ? cream
              : j === 9 && gore % 2
                ? 0xfff7da
                : gore % 3 === 0
                  ? 0xff8224
                  : 0xf3461b;
      const color = shade(base, light);
      const xy = [p.x, p.y, q.x, q.y, r.x, r.y, u.x, u.y];
      faces.push({
        xy,
        color:
          color +
          ((Math.min(255 - ((color >> 8) & 255), Math.floor(glint * 96)) << 8) |
            Math.min(255 - (color & 255), Math.floor(glint * 88))),
        depth: p.depth + q.depth + r.depth + u.depth,
      });
      if (i % 3 === 0) seams.push([p, u]);
      const id = i * (bands + 1) + j;
      edge(id * 2, p, q);
      edge((id + 1) * 2, u, r);
      edge(id * 2 + 1, p, u);
      edge((next * (bands + 1) + j) * 2 + 1, q, r);
    }
  }
  faces.sort((a, b) => a.depth - b.depth);
  for (const f of faces)
    g.poly(f.xy)
      .fill(f.color)
      .stroke({ width: 0.72 * s, color: f.color });
  for (const [a, b] of seams) line(g, a, b, 0x662b19, 1.18 * s, 0.59);
  for (const [a, b] of rim.values()) line(g, a, b, ink, 1.55 * s, 0.93);
  const cap = grid[0]![bands]!;
  g.ellipse(cap.x, cap.y, 6 * s, 3 * s).fill(ink);
  g.ellipse(cap.x, cap.y - 1 * s, 4 * s, 2 * s).fill(0xf7ab3e);
  // Short retaining straps run from the crown to the pressure ring.
  for (const i of [0, 3, 6, 9, 12, 15, 18, 21, 24, 27, 30, 33]) {
    const a = grid[i]![14]!,
      b = grid[i]![13]!;
    if (a.depth < cap.depth) continue;
    line(g, cap, a, 0x431f20, 1.7 * s, 0.62);
    line(g, a, b, 0xffeca3, 1.35 * s, 0.86);
  }
  const beacon = 0.5 + 0.5 * cos(10 * t);
  g.circle(cap.x, cap.y - 3 * s, (4 + 4 * beacon) * s).fill({ color: 0xff9d22, alpha: beacon * 0.38 });
  g.circle(cap.x, cap.y - 3 * s, 2.3 * s).fill(cream);
  const valve = worldToScreen(x, y, z);
  g.roundRect(valve.x - 6 * s, valve.y - 3 * s, 12 * s, 10 * s, 2 * s).fill(ink);
  g.circle(valve.x, valve.y + 4 * s, 3.4 * s).stroke({ color: cream, width: 1.5 * s });
  for (const side of [-1, 1]) {
    const points: number[] = [];
    for (let i = 0; i < 10; i++)
      points.push(
        valve.x + side * (3 + i * 1.6) * s - i * (dx - dy) * tug * 2.7,
        valve.y + (2 + i * 3.1 + sin(i * 0.72 - t * 13 + side) * i * 0.43) * s
      );
    g.poly(points, false).stroke({ color: ink, width: 5 * s, alpha: 0.68 });
    g.poly(points, false).stroke({ color: side > 0 ? 0xff5d24 : cream, width: 3.4 * s });
  }
  return cap;
}

// A diagonal can gain a whole row of highlights in one frame. Average the
// coverage across one raster step on both the tow line and the four slings.
// Composite widest first so the overlapping centre retains its opacity.
function cableStroke(
  g: Graphics, a: Point, b: Point, zoom: number, scale: number,
  color: number, width: number, opacity: number, sag = 0
) {
  const x = Math.abs(b.x - a.x), y = Math.abs(b.y - a.y);
  if (opacity <= 0 || x + y < 0.001) return;
  const step = Math.max(x, y) / (zoom * Math.hypot(x, y));
  const samples = 6;
  for (let i = 0; i < samples; i++) {
    const edge = 1 - (2 * i + 1) / samples;
    g.moveTo(a.x, a.y);
    if (sag) g.quadraticCurveTo((a.x + b.x) * 0.5, (a.y + b.y) * 0.5 + sag, b.x, b.y);
    else g.lineTo(b.x, b.y);
    g.stroke({ color, width: Math.max(step, width * scale) + edge * step, alpha: opacity / (samples - i * opacity) });
  }
}

const CATCH = 1.86;

// The aircraft sweeps in from behind. Bring its hook down to the actual
// moving cap before the harness takes the load. Never grow a line out of
// the throat or let the free end stop in the middle of the sky.
function pickup(g: Graphics, cap: Point, h: number, t: number, tug: number, zoom: number, scale: number) {
  const approach = 0.38;
  if (t < CATCH - approach) return;
  const fall = fraction((CATCH - t) / approach);
  const offset = (580 * fall * fall) / zoom;
  const reach = 85 * (0.12 + 0.88 * tug);
  const dir = worldToScreen(reach * cos(h), reach * sin(h), 180);
  const slope = dir.x / -dir.y;
  const along = (up: number) => ({
    x: cap.x + (offset + up) * slope,
    y: cap.y - offset - up,
  });
  const latch = along(2 * scale);
  const sky = along(4096 / zoom);
  const alpha = ease((1 - fall) * 4);
  cableStroke(g, latch, sky, zoom, scale, ink, 4.25, alpha * 0.86);
  cableStroke(g, latch, sky, zoom, scale, cream, 1.82, alpha);
  // Short swaged collar and a steel eye over the beacon. The highlight
  // closes on the pin once, then follows the cap throughout the roll.
  const neck = along(9 * scale);
  line(g, latch, neck, ink, 5.6 * scale, alpha);
  line(g, latch, neck, 0xffad28, 3.1 * scale, alpha);
  g.circle(latch.x, latch.y, 3.3 * scale).stroke({ color: ink, width: 3 * scale, alpha });
  g.circle(latch.x, latch.y, 3.3 * scale).stroke({ color: 0xd5e4e8, width: 1.45 * scale, alpha });
  const locked = fraction((t - CATCH) / 0.16);
  if (locked > 0 && locked < 1)
    g.circle(latch.x, latch.y, (2 + locked * 5) * scale).fill({ color: cream, alpha: 0.72 * sin(Math.PI * locked) });
}

// Rotate about the section centre in the strike frame. Use the same
// transform for both faces and the cut edge, even at grazing angles.
export function panelTransform(p: FlyingPanel, age: number, dx: number, dy: number) {
  const ca = cos(age * p.spin), sa = sin(age * p.spin);
  const cr = cos(age * p.roll), sr = sin(age * p.roll);
  const cy = cos(age * p.yaw), sy = sin(age * p.yaw);
  const nx = dx * cy - dy * sy, ny = dy * cy + dx * sy;
  return (x: number, y: number, z: number) => {
    const u = x * dx + y * dy, v = y * dx - x * dy;
    const h = z * ca - u * sa;
    const along = u * ca + z * sa, side = v * cr - h * sr;
    return { x: along * nx - side * ny, y: along * ny + side * nx, z: h * cr + v * sr };
  };
}

function debris(g: Graphics, c: CrownStrike, t: number, snow: boolean) {
  const { dx, dy, hit, style } = c,
    b = hit.building;
  const origin = worldToScreen(c.x, c.y, hit.top);
  if (t < 0.48) {
    // A brief expanding fan at the blade, always aligned with the
    // direction of travel, followed by the heavier rotating slabs.
    for (let i = 0; i < 27; i++) {
      const sector = sin(7.31 * i) * 1.18,
        v = 8 + 4 * cos(i * 9.4);
      const point = (u: number) =>
        worldToScreen(
          c.x + u * v * (dx * cos(sector) - dy * sin(sector)),
          c.y + u * v * (dy * cos(sector) + dx * sin(sector)),
          hit.top + u * (11 + sin(i * 5.7) * 6 - 14 * u)
        );
      const a = point(t),
        b = point(Math.max(0, t - 0.055));
      const alpha = fraction((0.48 - t) * 3.2);
      line(g, a, b, 0xff791c, 5.6, alpha * 0.58);
      line(g, a, b, 0xffefa2, 2.4, alpha);
    }
  }
  if (t < 0.38) {
    for (let i = 0; i < 5; i++)
      g.circle(origin.x, origin.y, 13 + 10 * i + 46 * t).fill({ color: 0xffb140, alpha: 0.115 * (1 - t / 0.38) });
  }
  const ordered = c.panels
    .map((p) => {
      const a = t - p.start;
      const z = p.z + b.elev + p.lift * a - 10 * a * a;
      const drift = p.drift * a;
      const speed = p.speed * a;
      const x = p.x + speed * dx - drift * dy,
        y = p.y + speed * dy + drift * dx;
      return { p, a, x, y, z, depth: x + y + 1.57 * z };
    })
    .sort((a, b) => a.depth - b.depth);
  for (const { p, a, x, y, z } of ordered) {
    if (a < 0 || a > 1.78 || z < b.elev) continue;
    const rotate = panelTransform(p, a, dx, dy);
    if (p.roof.verts.length < 3) continue;
    const [a0, b0, c0] = p.roof.verts;
    const ux = b0.x - a0.x, uy = b0.y - a0.y, uz = b0.z - a0.z;
    const vx = c0.x - a0.x, vy = c0.y - a0.y, vz = c0.z - a0.z;
    const nx = uy * vz - uz * vy, ny = uz * vx - ux * vz, nz = ux * vy - uy * vx;
    const mag = Math.hypot(nx, ny, nz) || 1;
    const normal = rotate(nx / mag, ny / mag, nz / mag);
    const vertices = p.roof.verts.map((v) => {
      const delta = rotate(v.x - p.x, v.y - p.y, v.z - p.z);
      return worldToScreen(x + delta.x, y + delta.y, z + delta.z);
    });
    const palace = b.archetypeId === 'bmo-palace' && !!b.crownMotion;
    const tower = !b.placeRoof && skyline(b);
    const paint = tower
      ? { top: roofSkin(b.archetypeId, p.roof.floor === b.floors - 1, snow), edge: 0x47606a }
      : palace && !snow
      ? { top: 0x8e153b, edge: 0x50172c }
      : roofColors(b, p.roof, p.roof.verts, snow);
    const alpha = fraction((1.78 - a) * 3) * fraction((z - b.elev) * 0.75) * (b.crownMotion ? ease(a / 0.14) : 1);
    const shadow = worldToScreen(x, y, Math.min(z, hit.top - 1.9));
    g.ellipse(shadow.x, shadow.y, 14, 5).fill({ color: 0x211d22, alpha: 0.17 * alpha * fraction(1 - a * 1.65) });

    const [v, w, q, r] = vertices;
    const inverted = (w.x - v.x) * (q.y - v.y) - (w.y - v.y) * (q.x - v.x) < 0;
    const sign = inverted ? -1 : 1;
    const rim = worldToScreen(-normal.x * 0.14 * sign, -normal.y * 0.14 * sign, -normal.z * 0.14 * sign);
    for (const point of vertices) {
      point.x -= rim.x * 0.5;
      point.y -= rim.y * 0.5;
    }
    const undersideOut = inverted !== (nz < 0);
    const sun = sign * (0.38 * normal.x + 0.52 * normal.y + 0.76 * normal.z);
    const value = 0.89 + 0.26 * sun + 0.08 * sin(17 * p.roof.id);
    const lerp = (a: Point, b: Point, t: number) => ({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t });
    const joint = (i: number, j: number) => lerp(lerp(v, w, i), lerp(r, q, i), j);

    // On the stepped marquee roof the deck tears under the brass strip.
    // Keep the torn edge in local coordinates as it spins.
    const tear = 0.63 + 0.29 * sin(3.85 * p.roof.id);
    const face = palace && vertices.length === 4
      ? [v, w, joint(1, tear), joint(0.7, tear * 0.9), joint(0.62, tear + 0.06), r]
      : vertices;
    for (let k = 0; k < face.length; k++) {
      const a = face[k]!, b = face[(k + 1) % face.length]!;
      if (((b.x - a.x) * rim.y - (b.y - a.y) * rim.x) * sign >= 0) continue;
      g.poly([a.x, a.y, b.x, b.y, b.x + rim.x, b.y + rim.y, a.x + rim.x, a.y + rim.y])
        .fill({ color: palace ? 0x452833 : 0x392d29, alpha });
    }
    const underside = tower ? 0x455a67 : palace ? 0x50535b : 0x76523d;
    g.poly(face.flatMap((v) => [v.x, v.y]))
      .fill({ color: shade(undersideOut ? underside : paint.top, value), alpha })
      .stroke({ color: undersideOut ? ink : paint.edge, width: 1.35, alpha });
    if (vertices.length !== 4) continue;
    if (tower) {
      // Galvanised ribs and a cut lip pick up sky light as the bays roll over.
      if (undersideOut) for (const u of [.22, .78]) {
        line(g, joint(u, 0), joint(u, 1), ink, 4.4, alpha);
        line(g, joint(u + .055, 0), joint(u + .055, 1), 0xadd1d6, 2.2, alpha);
      }
      line(g, v, w, 0xecffff, 2.8, alpha * (.52 + .46 * Math.max(0, sun)));
    } else if (palace) {
      line(g, v, w, shade(0xe6a73d, value), 2.6, alpha);
      if (undersideOut) {
        const rib = joint(0.27, 0.85 * tear);
        line(g, joint(0.27, 0), rib, ink, 3.3, alpha);
        line(g, joint(0.22, 0), rib, 0xa7afb0, 1.2, alpha);
      } else {
        line(g, v, joint(0.64, 0), 0xffec9f, 1.3, alpha * Math.max(0, sun));
        line(g, joint(0.7, tear * 0.9), joint(0.57, 0.48 * tear), 0x461729, 1.3, alpha);
      }
    } else if (undersideOut) {
      for (const u of [0.22, 0.78]) {
        line(g, joint(u, 0), joint(u, 1), 0x352823, 3.5, 0.9 * alpha);
        line(g, joint(u + 0.04, 0), joint(u + 0.04, 1), 0xe0b77d, 1.5, 0.86 * alpha);
      }
      if (p.roof.id % 3 === 0) line(g, joint(0.21, 0.17), joint(0.79, 0.84), 0xdb9b52, 2, alpha);
    } else {
      line(g, v, w, 0xe5d2ae, 1.6, 0.72 * alpha);
      if (p.roof.id % 4 === 0) line(g, joint(0.36, 0), joint(0.36, 0.57), 0x2d2827, 1.4, 0.7 * alpha);
    }
  }
  if (t > 1.5) return;
  // The first fragments distinguish a snapped fascia, fan grille, coping or sign.
  for (let i = 0; i < 40; i++) {
    // The blade exposes the fittings under the skin. Hold their dark
    // outlines back until the sparks have cleared and the pieces have
    // separated. Their trajectories still share the instant of impact.
    const fitting = i < 4;
    const reveal = fitting ? ease((t - 0.042 - 0.016 * i) / 0.087) : ease((t - (i % 5) * 0.006) / 0.047);
    if (reveal <= 0) continue;
    const k = i * 137.5,
      side = sin(k) * t * 7,
      run = (4 + cos(k) * 5) * t;
    const p = worldToScreen(
      c.x + dx * run - dy * side,
      c.y + dy * run + dx * side,
      hit.top + t * (5 + sin(k * 0.34) * 8) - 10 * t * t
    );
    const a = k + t * (5 + (i % 7)),
      u = cos(a),
      v = sin(a),
      alpha = reveal * fraction((1.5 - t) * 2);
    const width = (i % 4) + 1.5;
    const point = (x: number, y: number) => ({ x: p.x + u * x - v * y, y: p.y + v * x + u * y });
    if (i === 0 && style.feature === 'duct') {
      // A rim seen edge-on becomes a narrow ellipse. Its louvres rotate with it.
      const squeeze = 0.15 + 0.85 * Math.abs(cos(t * 5.1));
      const rim = (offset: number) =>
        Array.from({ length: 16 }, (_, j) => {
          const q = point(cos((j * tau) / 16) * 12, sin((j * tau) / 16) * 12 * squeeze + offset);
          return [q.x, q.y];
        }).flat();
      g.poly(rim(3.5)).fill({ color: 0x455359, alpha });
      g.poly(rim(0)).fill({ color: ink, alpha }).stroke({ color: 0xbdc9cb, width: 2.5, alpha });
      for (const j of [-5, 0, 5]) line(g, point(j, -8 * squeeze), point(j, 8 * squeeze), 0xbac7cf, 2.1, alpha);
    } else if (fitting) {
      const width = 7 + (i % 3) * 5;
      const lit = style.feature === 'marquee' || style.feature === 'cornice';
      const bend = 3 + sin(a * 2) * 3;
      const at = (x: number, y: number) => {
        const q = point(x, y);
        return [q.x, q.y];
      };
      g.poly([
        ...at(-width, -2),
        ...at(1, -3),
        ...at(width, bend - 3),
        ...at(width - 2, bend + 2),
        ...at(0, 3),
        ...at(-width, 4),
      ])
        .fill({ color: lit ? 0x85233a : 0x6f8084, alpha })
        .stroke({ color: ink, width: 1.4, alpha });
      line(g, point(-width, -2), point(1, -3), lit ? 0xffb53b : 0xe0e7e6, 2.3, alpha);
      if (lit)
        for (const j of [-0.7, -0.15, 0.46]) {
          const lamp = point(width * j, j > 0 ? bend * 0.48 : 1);
          g.circle(lamp.x, lamp.y, 1.58).fill({ color: cream, alpha });
        }
    } else line(g, point(-width, 0), point(width, 0), i % 3 ? 0xffc65a : ink, width * 0.46, alpha);
  }
}

// Fragments of the coping skip across the exposed floor in the direction
// of the cut. The strike leaves a scar that rides the floor into the pile.
function tornStorey(g: Graphics, c: CrownStrike, age: number) {
  const b = c.hit.building, core = b.coreCollapse;
  if (!b.strippedCrown || !core || core.phase === 'settled' || age < .24) return;
  const f = b.floors - 1, slab = core.floors[f];
  if (!slab) return;
  const z = b.elev + f * FLOOR_Z + .26 - core.drop;
  const visible = ease((z - b.elev - .66) / FLOOR_Z);
  if (visible <= 0) return;
  const w = slab.w * b.cellSize, d = slab.d * b.cellSize;
  const cx = b.x + slab.x*b.cellSize + w/2, cy = b.y + slab.y*b.cellSize + d/2;
  const reach = .45 * Math.min(w,d);
  const p = (u: number, v: number, h = 0) =>
    worldToScreen(cx + reach * (u*c.dx - v*c.dy), cy + reach * (u*c.dy + v*c.dx), z + h);
  for (let i=0; i<32; i++) {
    const seed = b.id + 43*i;
    const u = ((i*13)%32)/17 - .91;
    const v = sin(seed*1.73) * (.18 + .37*cos(seed)**2);
    const t = fraction((age - .44 - .18*u - .09*sin(seed)) / (.36 + .08*sin(seed*3)));
    const alpha = visible * ease(t*3);
    if (alpha <= 0) continue;
    const q = p(u-.21*(1-t),v);
    const h = (3+1.6*sin(seed*5))*t*(1-t);
    const s = p(u-.21*(1-t),v,h);
    const r = 5 + 3*cos(seed);
    g.ellipse(q.x,q.y,r*1.45,r*.71).fill({color: 0x251b19, alpha: .54*alpha});
    const face = [s.x-r,s.y,s.x-r*.3,s.y-r*.63,s.x+r,s.y+r*.33,s.x,s.y+r*.47];
    g.poly(face).fill({color: i%5 === 1 ? 0x92bcc2 : i%3 ? 0x685852 : 0x413e3a, alpha});
    line(g,{x:face[0],y:face[1]},{x:face[2],y:face[3]}, i%5 === 1 ? 0xe1ffff : 0xe2cbad,2.5,alpha);
  }
  // A small release of powdered plaster as the supports give way.
  const time = core.phase === 'warning' ? core.elapsed-core.definition.warningDuration :
    core.phase === 'falling' ? core.elapsed : -1;
  if (time < -.32 || time > 1.46) return;
  for (let i=0; i<13; i++) {
    const t = fraction((time+.2-.12*sin(i*14)) / 1.47);
    const a = visible * ease(t*6) * (1-ease((t-.21)/.79));
    if (a <= 0) continue;
    const q = p(.46*sin(i*3.6)+.22*t, .32*cos(i*6.9), (3+sin(i*7.2))*Math.sqrt(t));
    const r = (7+21*Math.sqrt(t)) * (1+.28*cos(i*11));
    for (let k=3; k>=0; k--) {
      const size = r*(1+.28*k);
      g.ellipse(q.x,q.y,size,size*.76).fill({color: k ? 0xb8aa93 : 0xf4dfbd, alpha: (k ? .078 : .17)*a});
    }
  }
}

// Cross the city before painting the sparks. The aircraft can darken
// roofs and pavement, but should never cut a dark band through a flare.
export function aircraftShadow(g: Graphics, flight: RecoveryFlight) {
  const t = flight.local;
  if (t <= 1.28 || t >= 3.24 || flight.departed || !flight.foreground || !flight.airborne) return;
  sweep(g, flight.from, (t - 2.13) * 45, ease((t - 1.28) / .46) * ease((3.24 - t) / .58) * .57);
}

export function drawRecovery(g: Graphics, flight: RecoveryFlight, town: Town, driver: Dozer, zoom = 1) {
  if (flight.strike) tornStorey(g, flight.strike, flight.sinceImpact);
  if (flight.strike && flight.sinceImpact >= 0 && flight.sinceImpact < 2.48)
    debris(g, flight.strike, flight.sinceImpact, town.groundCondition === 'snow');
  if (flight.departed || !flight.foreground) return;
  if (!flight.airborne) {
    onTracks(town.network.grade, driver, () => drawDozer(g, driver, false, 1, true), town.loose?.support(driver));
    return;
  }
  const { d, t, h, tug, rise, recoil, x, y, z } = rigPose(flight);
  const ring = worldToScreen(x, y, z);
  // The inverted chassis used to disappear against dark shingles on a
  // high rise. Reflected light catches the silhouette as it clears the cut.
  if (flight.strike && recoil > 0) {
    const hub = worldToScreen(d.x, d.y, (d.elev ?? 0) + 0.64);
    for (let j = 0; j < 4; j++)
      g.ellipse(hub.x, hub.y, 29 + 9 * j, 17 + 8 * j).fill({ color: 0xffce73, alpha: 0.138 * recoil });
  }
  const map = flightTransform(d);
  // In a distant shot a tread is only a couple of pixels tall.
  // Separate the load from the reflections behind it with a narrow
  // shaded rim. Construct it in the rolling chassis frame so that the
  // blade can clear the cab instead of inheriting a fixed halo.
  // The upside-down tracks can merge with the dark backs of torn
  // panels even close up. Keep a little edge light until the cab clears.
  const impact = flight.sinceImpact;
  const bounceLight = flight.strike
    ? .82 * ease((impact + .025) / .21) * ease((.96 - impact) / .36)
    : 0;
  const separation = Math.max(bounceLight, ease((.53 - zoom) / .28) * ease((t - 2.17) / .23));
  if (separation > 0 && flight.lifted) {
    const part = (u: number, v: number, w: number, radius: number, bottom: number, top: number) => {
      const points: Point[] = [];
      const c = cos(d.heading), s = sin(d.heading);
      for (const x of [u - w, u + w]) for (const y of [v - radius, v + radius]) for (const h of [bottom, top]) {
        const p = map(d.x + c * x - s * y, d.y + s * x + c * y, h);
        points.push(worldToScreen(p.x, p.y, p.z));
      }
      return shadowHull(points).flatMap(q => [q.x, q.y]);
    };
    const lift = .04 + .28 * ease(d.lift);
    const shapes = [
      part(-.08, 0, 1.09, .82, -.03, .39),
      part(-.21, 0, .8, .55, .32, .94),
      part(.02, -.16, .49, .49, .85, 1.47),
      part(DOZER.bladeReach - .08, 0, .15, DOZER.bladeHalf, lift, lift + .63),
    ];
    // A little more reflected light helps when the airborne load
    // crosses falling cladding in the wide view.
    const wide = ease((.40 - zoom) / .13) * bounceLight;
    for (const path of shapes)
      g.poly(path).stroke({color: 0x111b24, width: (3.5 + .9*wide) / zoom, alpha: .79 * separation, join: 'round'});
    for (const path of shapes)
      g.poly(path).stroke({color: 0xffdb82, width: (1.38 + .75*wide) / zoom, alpha: Math.min(1, (.72 + .27 * recoil) * separation + .19*wide), join: 'round'});
  }
  const anchors: { point: Point; socket: Point; depth: number }[] = [];
  // Lug centres follow the actual top of the engine rail and the much lower
  // forward deck. Transform both ends of each clevis through the full roll.
  for (const rear of [true, false])
    for (const side of [-1, 1]) {
      const u = rear ? -0.78 : 0.54,
        v = rear ? 0.04 + side * 0.48 : side * 0.46;
      const mount = (height: number) =>
        map(d.x + u * cos(d.heading) - v * sin(d.heading), d.y + u * sin(d.heading) + v * cos(d.heading), height);
      const base = rear ? 0.985 : 0.59;
      const a = mount(base + 0.145),
        b = mount(base - 0.042);
      anchors.push({
        point: worldToScreen(a.x, a.y, a.z),
        socket: worldToScreen(b.x, b.y, b.z),
        depth: a.x + a.y + 1.57 * a.z,
      });
    }
  anchors.sort((a, b) => a.depth - b.depth);
  const cableScale = Math.min(1.86, Math.max(1, 0.92 / zoom));
  function cable({ point: q, socket }: (typeof anchors)[number], front: boolean) {
    const sag = (1 - tug) * rise * 15 + recoil * 5;
    const fasten = ease((t - 0.95) / 0.19);
    const light = front ? 0xffdb89 : 0xcca066;
    const opacity = fasten * (front ? 1 : 0.88);
    cableStroke(g, q, ring, zoom, cableScale, ink, 4.05, opacity, sag);
    cableStroke(g, q, ring, zoom, cableScale, light, 1.78, opacity, sag);
    line(g, socket, q, ink, 5.4, fasten);
    line(g, socket, q, 0x9fb4bc, 2.9, fasten);
    g.circle(q.x, q.y, 2.65 * fasten)
      .fill(ink)
      .stroke({ color: light, width: 1.45 * fasten });
  }
  for (const a of anchors.slice(0, 2)) cable(a, false);
  if (flight.lifted) drawDozer(g, d);
  else onTracks(town.network.grade, driver, () => drawDozer(g, driver, false, 1, true), town.loose?.support(driver));
  for (const a of anchors.slice(2)) cable(a, true);
  if (t > 0.95) {
    const cap = envelope(g, x, y, z, t - 0.95, tug, h);
    pickup(g, cap, h, t, tug, zoom, cableScale);
  }
}
