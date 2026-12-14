import type { Graphics } from 'pixi.js';
import { Rng } from '../game/rng';
import { heightAt } from '../world/elevation';
import { depthKey } from '../world/iso';
import { collapseTime, type Pier, type Opening, type FreewayDrive } from '../world/freewayDrive';
import { missingSpan, projectPointToPolyline, type RoadPoint, type RoadSegment } from '../world/roads';
import type { Town } from '../world/town';
import type { DecorPiece } from './cityDecor';
import { pavement, paintDashes } from './streetSurface';
import { drawGroundPoly, drawIsoBox, drawWorldPoly } from './drawIso';
import { DetailPen } from './facadeDetails';

const { white, yellow, asphalt, track } = pavement;
const concrete = 0xd7cdb9,
  lip = 0xfff1d3,
  fascia = 0x9b9388,
  girder = 0x625e5a;

interface Station extends RoadPoint {
  edge: number;
  nx: number;
  ny: number;
  run: number;
  lift: number;
  width: number;
  join?: { axis: 'x' | 'y'; side: number; distance: number; level: (x: number, y: number) => number };
}

// Use a common cross-section at adjacent ends. Independent rotated road
// tiles leave sawteeth on the outside of tight bends and gaps on the inside.
function stations(t: Town, s: RoadSegment, profile?: RoadPoint[]) {
  let run = 0;
  const strip: Station[] = s.points.map((p, i, points) => {
    const a = points[i - 1] ?? p,
      b = points[i + 1] ?? p;
    const length = Math.hypot(b.x - a.x, b.y - a.y);
    run += Math.hypot(p.x - a.x, p.y - a.y);
    return {
      ...p,
      edge: i,
      nx: (a.y - b.y) / length,
      ny: (b.x - a.x) / length,
      run,
      width: s.width,
      lift: p.elev - heightAt(t.terrain, p.x, p.y),
    };
  });
  // The junction node lies on the spine. Finish the ramp in the outside
  // lane, opening each parapet independently where its edge crosses the gore.
  if (!s.portals && s.width < 5 && profile) {
    const deck = (x: number) => projectPointToPolyline(profile, x, 198).elev;
    const ground = (x: number, y: number) => heightAt(t.terrain, x, y);
    const end = strip.at(-1)!;
    for (const p of strip) {
      if (p.run < Math.min(17, end.run * 0.5))
        p.join = { axis: 'y', level: deck, side: Math.sign(strip[1].y - 198), distance: Math.abs(p.y - 198) };
      else if (end.run - p.run < (s.layer === 2 ? 30 : 18))
        p.join = { axis: 'x', level: ground, side: Math.sign(strip.at(-2)!.x - 44), distance: Math.abs(p.x - 44) };
    }
  }
  return strip;
}

function distance(p: Station, w: number) {
  if (!p.join) return Infinity;
  return p.join.distance + p.join.side * w * (p.join.axis === 'x' ? p.nx : p.ny);
}

function at(p: Station, w: number, h = 0) {
  const q = { x: p.x + p.nx * w, y: p.y + p.ny * w, z: p.elev + h };
  if (p.join) {
    const { axis, side } = p.join;
    const d = distance(p, w);
    // Trim the end across its own normal. Sliding vertices along the
    // host axis would stretch the tip into a spike in the intersection.
    const inset = Math.max(0, 2.08 - d);
    const normal = side * (axis === 'x' ? p.nx : p.ny);
    const w0 = inset > 0 && normal ? inset / normal : 0;
    if (w0) {
      q.x += p.nx * w0;
      q.y += p.ny * w0;
    }
    // Keep the free edge on the physical grade. Ease only the joining
    // edge to the host and interpolate linearly across the section. A
    // separate nonlinear profile per stripe can fold a shallow merge.
    if (p.join.distance < 6.6) {
      const t = Math.min(1, Math.max(0, (p.join.distance - 2.1) / 4.5));
      const z = p.join.level(q.x, q.y);
      const roll = Math.max(0, Math.min(1, 0.5 - (Math.sign(normal) * (w + w0)) / p.width));
      q.z += (z - p.elev) * (1 - t * t * (3 - 2 * t)) * roll;
    }
  }
  return q;
}

// Clip the cast shadow against each receiving ribbon. Each corner uses the
// receiver's own height so a shadow reaching a parapet stops at the edge.
function overpassShade(g: Graphics, a: Station, b: Station, w: number, ray: RoadPoint[], express: RoadSegment) {
  const delta = { x: 0.27, y: 0.67 };
  const test = (p: Station, offset: number) => {
    const q = at(p, offset);
    const h = projectPointToPolyline(ray, q.x + delta.x * q.z, q.y + delta.y * q.z);
    const signed =
      (q.y + delta.y * q.z - h.y) * Math.cos(h.heading) - (q.x + delta.x * q.z - h.x) * Math.sin(h.heading);
    return { ...q, signed, clear: missingSpan(express, h.index + 18) ? 0 : h.elev - q.z, dist: h.dist };
  };
  const corners = [test(a, -w), test(b, -w), test(b, w), test(a, w)];
  if (!corners.some((c) => c.clear > 1.15 && c.dist < w + 2.5)) return;
  for (const size of [2.31, 1.96]) {
    let poly = corners;
    for (const sign of [-1, 1]) {
      if (!poly.length) break;
      const clipped: typeof poly = [];
      let p = poly.at(-1)!;
      for (const q of poly) {
        const u = sign * p.signed - size,
          v = sign * q.signed - size;
        if (u <= 0 !== v <= 0) {
          const t = u / (u - v);
          clipped.push({
            x: p.x + t * (q.x - p.x),
            y: p.y + t * (q.y - p.y),
            z: p.z + t * (q.z - p.z),
            signed: sign * size,
            dist: size,
            clear: p.clear + t * (q.clear - p.clear),
          });
        }
        if (v <= 0) clipped.push(q);
        p = q;
      }
      poly = clipped;
    }
    drawWorldPoly(g, poly, 0x141724, size > 2 ? 0.13 : 0.39);
  }
}

function lightPole(g: Graphics, p: Station, w: number) {
  const q = at(p, w, 0.33);
  drawIsoBox(g, q.x - 0.105, q.y - 0.105, 0.21, 0.21, q.z, 0.33, 0xbab3a2, 0x504e4e, 0x696964);
  drawIsoBox(g, q.x - 0.039, q.y - 0.039, 0.078, 0.078, q.z + 0.33, 2.76, 0xa4a39d, 0x494c4d, 0x787a79);
  const k = Math.sign(w);
  const base = at(p, w - k * 0.55, 3.73);
  drawWorldPoly(g, [{ ...q, z: q.z + 3.02 }, { ...q, z: q.z + 3.14 }, base, { ...base, z: base.z - 0.105 }], 0x7d7e77);
  drawIsoBox(g, base.x - 0.19, base.y - 0.11, 0.38, 0.22, base.z - 0.11, 0.15, 0xe5dfca, 0x898982, 0xbebeb4);
  drawIsoBox(g, base.x - 0.156, base.y - 0.09, 0.312, 0.18, base.z - 0.16, 0.055, white, 0xfac96d, 0xffde9c);
}

function insertSections(strip: Station[], wide: boolean, gaps: Opening[]) {
  const result: Station[] = [strip[0]];
  for (let i = 1; i < strip.length; i++) {
    const a = strip[i - 1],
      b = strip[i];
    const cut: number[] = [];
    const split = (x: number, y: number, d: number) => {
      const t = (d - x) / (y - x);
      if (t > 0.0001 && t < 0.9999) cut.push(t);
    };
    if (wide) {
      for (const u of [18.46, 74.54, ...gaps.flatMap((g) => [g.lo, g.hi])]) split(a.x, b.x, u);
    } else if (a.join && a.join.axis === b.join?.axis) {
      split(a.y, b.y, 170.55);
      for (const side of [-1, 1]) split(distance(a, side * 1.8), distance(b, side * 1.8), 3.72);
      for (const d of [2.1, 4.6, 6.2]) split(a.join.distance, b.join.distance, d);
    }
    for (const t of cut.sort((x, y) => x - y)) {
      const p = interpolate(a, b, t);
      if (p.run - result.at(-1)!.run > 0.0001) result.push(p);
    }
    result.push(b);
  }
  return result;
}

function interpolate(a: Station, b: Station, t: number): Station {
  const mix = (x: number, y: number) => x + t * (y - x);
  return {
    edge: a.edge,
    x: mix(a.x, b.x),
    y: mix(a.y, b.y),
    elev: mix(a.elev, b.elev),
    nx: mix(a.nx, b.nx),
    ny: mix(a.ny, b.ny),
    width: a.width,
    lift: mix(a.lift, b.lift),
    run: mix(a.run, b.run),
    join: a.join && b.join ? { ...a.join, distance: mix(a.join.distance, b.join.distance) } : undefined,
  };
}

function span(g: Graphics, a: Station, b: Station, half: number, drive: FreewayDrive, s: RoadSegment) {
  const gaps = drive.openings;
  const through = !s.portals && half > 2;
  const x = (a.x + b.x) / 2;
  const d = ((a.join?.distance ?? Infinity) + (b.join?.distance ?? Infinity)) / 2;
  const band = (w0: number, w1: number, color: number, z0 = 0, z1 = z0, alpha = 1) =>
    drawWorldPoly(g, [at(a, w0, z0), at(b, w0, z0), at(b, w1, z1), at(a, w1, z1)], color, alpha);
  const dash = (v: number, period = 2.8, len = 1.28) => {
    const u = through ? a.x : a.run,
      end = through ? b.x : b.run;
    paintDashes(
      u,
      end,
      (lo, hi) => {
        const p = interpolate(a, b, (lo - u) / (end - u)),
          q = interpolate(a, b, (hi - u) / (end - u));
        drawWorldPoly(g, [at(p, v - 0.046), at(q, v - 0.046), at(q, v + 0.046), at(p, v + 0.046)], white, 0.95);
      },
      period,
      len,
    );
  };
  const light = a.nx + a.ny > 0 ? 1 : -1;
  const edge = half + 0.23;
  const visible = (m: number) =>
    through
      ? !gaps.some((g) => g.side === m && g.lo <= x && x <= g.hi)
      : (distance(a, m * half) + distance(b, m * half)) * 0.5 > 3.72;
  // Leave the entire cross street flush, including the rounded curb return.
  const crossing = s.portals ? a.run < s.portals[0] || b.edge > s.points.length - 1 - s.portals[1] * 2 : through && (x < 18.46 || x > 74.54);
  if (!crossing && visible(light)) {
    const face = light * edge;
    const depth = Math.min(1, Math.max(0, Math.min(a.lift, b.lift)));
    band(face * 0.92, face * 0.92, girder, -0.73 * depth, -0.26 * depth);
    band(face, face, fascia, -0.37 * depth, -0.06 * depth);
    band(face, face, concrete, -0.12 * depth, 0.02);
  }
  if (!s.portals && !through && (a.y + b.y) * 0.5 < 170.55) return;
  if (!through && Math.max(distance(a, half), distance(a, -half), distance(b, half), distance(b, -half)) < 2.08) return;
  band(-half, half, asphalt);
  if (crossing) return;
  if (through) {
    for (const m of [-1, 1]) {
      for (const v of [0.67, 1.51, 2.28, 3.08]) band(m * (v - 0.09), m * (v + 0.09), track, 0, 0, 0.14);
      band(0.29 * m, 0.37 * m, yellow);
      dash(1.875 * m);
    }
    band(-0.155, 0.155, girder);
    band(0.12, 0.12, fascia, 0, 0.31);
    band(-0.115, 0.12, concrete, 0.31);
    band(-0.11, -0.065, lip, 0.32);
  } else {
    if (d > 4.6) {
      for (const m of [-1, 1]) {
        band(0.055 * m, 0.123 * m, yellow);
        band(0.74 * m, 1.05 * m, track, 0, 0, 0.11);
      }
    } else if (d > 2.1) dash(0, 1.4, 0.57);
  }
  if (d > 6.2 && Math.floor(b.run / 5.5) !== Math.floor(a.run / 5.5))
    drawWorldPoly(g, [at(a, -half), at(a, half), at(a, half, 0.032), at(a, -half, 0.032)], 0x353638, 0.56);
  for (const m of [-1, 1]) {
    if (!visible(m)) continue;
    band(m * (half - 0.25), m * (half - 0.16), white, 0, 0, 0.9);
    const damage = drive.panel(s.id, m, a.edge);
    if (damage?.wear === 1) {
      band(m * half, m * edge, fascia, 0, 0.045);
      if (a.edge % 2) drawWorldPoly(g, [at(a, m * half), at(b, m * edge), at(b, m * half, 0.12)], concrete);
      continue;
    }
    band(m * (half - 0.07), m * edge, concrete, 0, 0.26);
    const side = m === light ? edge : half;
    band(m * side, m * side, m === light ? 0xaca596 : 0x88847e, 0, 0.39);
    band(m * half, m * edge, concrete, 0.39);
    band(m * half, m * (half + 0.07), lip, 0.398);
    if (damage && damage.wear >= 0.25) {
      const off = m * (half + 0.18);
      drawWorldPoly(
        g,
        [at(a, off, 0.402), at(b, m * (half - 0.05), 0.402), at(b, off, 0.402)],
        damage.wear >= 0.75 ? girder : fascia,
      );
      if (damage.wear >= 0.5)
        drawWorldPoly(g, [at(a, m * side, 0.03), at(b, m * side, 0.39), at(b, m * side, 0.2)], girder);
    }
    if (Math.floor(b.run / 3.2) !== Math.floor(a.run / 3.2)) {
      const p = at(a, m * (half + 0.1), 0.4);
      drawIsoBox(g, p.x - 0.063, p.y - 0.063, 0.126, 0.126, p.z, 0.078, white, 0xc07733, yellow);
    }
  }
}

// Finish the exposed concrete where a ramp diverges. Project both deck
// levels into the little triangular island before placing its reflector.
function gore(g: Graphics, p: Station, offset: number) {
  const q = at(p, offset),
    join = p.join!;
  const ew = join.axis === 'y';
  const direction = ew ? -Math.sign(p.ny) : -Math.sign(p.nx);
  const host = join.level(q.x, q.y);
  const tip = (u: number, v: number) => {
    const x = q.x + (ew ? direction * u : join.side * v),
      y = q.y + (ew ? join.side * v : direction * u);
    return { x, y, z: join.level(x, y) + (q.z - host) * Math.max(0, 1 - u / 2.15) };
  };
  if (join.distance < 3.72) {
    const floor = Math.min(host, q.z);
    drawIsoBox(
      g,
      q.x - 0.145,
      q.y - 0.145,
      0.29,
      0.29,
      floor - 0.07,
      Math.abs(q.z - host) + 0.46,
      concrete,
      fascia,
      concrete,
    );
    return;
  }
  drawWorldPoly(g, [tip(-0.18, -0.42), tip(2.14, -0.57), tip(-0.18, 0.31), at(p, offset, 0.05)], asphalt);
  const line = (a: number, b: number, c: number, d: number) => {
    const scale = 0.034 / Math.hypot(c - a, d - b),
      du = (b - d) * scale,
      dv = (c - a) * scale;
    drawWorldPoly(g, [tip(a - du, b - dv), tip(a + du, b + dv), tip(c + du, d + dv), tip(c - du, d - dv)], white, 0.9);
  };
  line(0.05, -0.39, 1.96, -0.53);
  line(0.05, 0.22, 1.96, -0.53);
  for (const u of [0.44, 0.82, 1.2]) line(u, -0.39 - 0.073 * u, u + 0.23, 0.24 - 0.393 * (u + 0.23));
  drawIsoBox(g, q.x - 0.155, q.y - 0.155, 0.31, 0.31, q.z, 0.32, yellow, 0x8b6527, 0xe39d36);
  drawIsoBox(g, q.x - 0.16, q.y - 0.16, 0.32, 0.32, q.z + 0.15, 0.084, yellow, 0x393733, 0x3d3c39);
  drawIsoBox(g, q.x - 0.16, q.y - 0.16, 0.32, 0.32, q.z + 0.31, 0.036, 0xffde83, 0xf4c050, 0xf4c050);
}

/** Broken ends share the exact cross-section used for the top skin.
 * Stagger the torn web, with short exposed bars reaching into the opening. */
function brokenEnd(g: Graphics, a: Station, half: number, sign: number) {
  const q = (v: number, z: number, run = 0) => {
    const p = at(a, v, z);
    return { x: p.x + sign * a.ny * run, y: p.y - sign * a.nx * run, z: p.z };
  };
  const n = Math.ceil(half * 3.6);
  for (let i = 0; i < n; i++) {
    const u = half * ((2 * i) / n - 1),
      v = half * ((2 * (i + 1)) / n - 1),
      mid = (u + v) / 2;
    const depth = 0.35 + 0.22 * Math.abs(Math.sin(i * 351));
    drawWorldPoly(g, [q(u, 0), q(v, 0), q(v, -0.33), q(mid, -depth, 0.14), q(u, -0.38)], i % 2 ? 0x706963 : 0x878079);
    drawWorldPoly(g, [q(u, 0), q(v, 0), q(mid, 0.01, -depth * 0.58)], 0xaba399);
    drawWorldPoly(
      g,
      [q(mid, -0.15), q(mid + 0.05, -0.15), q(mid + 0.08, -0.24, depth), q(mid + 0.03, -0.24, depth)],
      0x5e4337,
    );
  }
}

/** One small moving command per failed support. Drop the deck as uneven
 * pieces with fresh fracture faces, then retain the settled pile. */
function fallingSlab(g: Graphics, p: Pier, town: Town) {
  const t = Math.min(1, p.age! / collapseTime(p));
  const rng = new Rng(831 + p.first);
  const nx = -Math.sin(p.heading),
    ny = Math.cos(p.heading);
  const h = p.top + 0.5 - p.base;
  const position = (across: number, along: number) => ({
    x: p.x + nx * across + ny * along,
    y: p.y + ny * across - nx * along,
  });
  for (let i = 0; i < 28; i++) {
    const r = rng.range(0.09, 0.32);
    const a = position(rng.range(-p.width * 0.51, p.width * 0.51) * t, rng.range(-2.9, 2.9) * t);
    const z = heightAt(town.terrain, a.x, a.y) + (1 - t * t) * rng.range(0, h - 0.3);
    drawIsoBox(g, a.x - r, a.y - r, r * 2, r * 1.5, z, r * 1.36, i % 2 ? concrete : fascia, 0x665f58, 0x968b7e);
  }
  for (let i = 0; i < 3; i++)
    for (let j = 0; j < 4; j++) {
      const u = (i - 1) * 1.8 + rng.range(-0.26, 0.26) * t;
      const w = p.width / 4;
      const v = (j - 1.5) * w + rng.range(-0.36, 0.36) * t;
      const tilt = rng.range(-0.62, 0.62) * t,
        bank = rng.range(-0.38, 0.38) * t;
      const z = h * Math.max(0, 1 - t * t * rng.range(1, 1.55));
      const q = (k: number, m: number, drop = 0) => {
        const a = position(v + k * w * 0.46, u + m * 0.81);
        return { ...a, z: heightAt(town.terrain, a.x, a.y) + z + Math.max(0.2, 0.32 + tilt * k + bank * m) - drop };
      };
      for (const side of [-1, 1]) {
        drawWorldPoly(g, [q(side, 1), q(side, -1), q(side, -1, 0.2), q(side, 1, 0.2)], fascia);
        drawWorldPoly(g, [q(-1, side), q(1, side), q(1, side, 0.2), q(-1, side, 0.2)], concrete);
      }
      drawWorldPoly(g, [q(-1, 1), q(1, 1), q(1, -1), q(-1, -1)], (i + j) % 3 === 0 ? 0xb5ab9c : asphalt);
      if (j === 0 || j === 3) drawWorldPoly(g, [q(-0.1, -1), q(0.1, -1), q(0.1, 1), q(-0.1, 1)], white, 0.75);
    }
}

function pillar(g: Graphics, p: Pier) {
  const w = p.width > 5 ? 1.25 : 0.86,
    h = p.top - p.base;
  const box = (size: number, z: number, depth: number) =>
    drawIsoBox(g, p.x - size / 2, p.y - size / 2, size, size, z, depth, concrete, 0x8c877d, 0xc8beaa);
  box(w + 0.34, p.base, 0.19);
  box(w, p.base + 0.18, h - 0.28);
  for (let i = 0; i < Math.floor(p.wear * 4); i++) {
    const z = p.base + 0.25 + h * (0.12 + i * 0.17);
    const u = p.x + w * 0.5,
      v = p.y + w * 0.5;
    drawWorldPoly(
      g,
      [
        { x: u - w, y: v, z: z + 0.12 },
        { x: u, y: v, z: z - 0.12 },
        { x: u, y: v, z: z + 0.02 },
      ],
      girder,
    );
    drawWorldPoly(
      g,
      [
        { x: u, y: v, z: z - 0.12 },
        { x: u, y: v - w, z: z + 0.13 },
        { x: u, y: v, z: z + 0.02 },
      ],
      0x4e4843,
    );
  }
  box(w + 0.2, p.top - 0.65, 0.43);
  const c = Math.cos(p.heading),
    s = Math.sin(p.heading);
  const q = (u: number, v: number, z: number) => ({ x: p.x - s * u + c * v, y: p.y + c * u + s * v, z: p.top + z });
  const k = p.width * 0.38;
  for (const sign of [-1, 1]) {
    const side = sign * 0.55;
    drawWorldPoly(
      g,
      [q(-k, side, 0), q(k, side, 0), q(k, side, -0.26), q(0.6, side, -0.86), q(-0.6, side, -0.86), q(-k, side, -0.26)],
      sign * c > 0 ? 0xb3a996 : 0x79756e,
    );
    drawWorldPoly(
      g,
      [q(sign * k, -0.55, 0), q(sign * k, 0.55, 0), q(sign * k, 0.55, -0.26), q(sign * k, -0.55, -0.26)],
      concrete,
    );
  }
  drawWorldPoly(g, [q(-k, -0.55, 0), q(k, -0.55, 0), q(k, 0.55, 0), q(-k, 0.55, 0)], girder);
}

function gantry(g: Graphics, x: number, y: number, z: number) {
  // The north sign spans the express connector as well. Its east foot
  // must sit outside the raised parapet, even when viewed from below.
  const span = y < 198 ? 11.2 : 8;
  const rise = y < 198 ? 1 : 0;
  for (const u of [-4, span - 4]) {
    drawIsoBox(g, x + u - 0.09, y - 0.08, 0.18, 0.16, z, 3.55 + rise, concrete, 0x49494a, 0x989894);
    drawIsoBox(g, x + u - 0.23, y - 0.22, 0.46, 0.44, z, 0.46, concrete, fascia, 0xbdb8a9);
  }
  z += rise;
  const pen = new DetailPen(g, (u, v, out = 0) => ({ x: x - 4 + u, y: y + out, z: z + v }), 1, span);
  for (const h of [2.89, 3.54]) pen.box(0, 0, h, span, 0.15, 0.12, 0xaaa9a3);
  for (let i = 0; i < span * 2; i++) pen.rect(i * 0.5, 2.9, 0.055, 0.66, 0x827e76, 0.1);
  for (const [left, label] of [
    [0.27, '110 N'],
    [4.21, '10 W'],
  ] as const) {
    const panel = new DetailPen(g, (u, v, out = 0) => ({ x: x - 4 + left + u, y: y + 0.2 + out, z: z + v }), 1, 3.52);
    panel.rect(0, 2.55, 3.52, 1.72, 0xece5c8);
    panel.rect(0.06, 2.61, 3.4, 1.6, 0x106252, 0.04);
    panel.label(label, 3.25, 0.68, white, 0.07);
    if (left > 4) panel.rect(0.08, 2.64, 3.36, 0.49, yellow, 0.08);
    panel.rect(1.67, 2.73, 0.15, 0.46, left > 4 ? 0x383836 : white, 0.12);
    panel.rect(1.51, 2.82, 0.47, 0.13, left > 4 ? 0x383836 : white, 0.13);
  }
}

export function harborDecks(town: Town, decks: RoadSegment[], express: RoadSegment | undefined, piers: Pier[]) {
  type Piece = DecorPiece & { cmd: import('./drawCache').CachedDraw };
  const pieces: Piece[] = [];
  const drive = town.network.interchange!.drive;
  const moving: { p: Pier; piece: Piece }[] = [];
  function add(points: RoadPoint[], margin: number, bias: number, run: (g: Graphics) => void) {
    const x = Math.min(...points.map((p) => p.x)) - margin,
      y = Math.min(...points.map((p) => p.y)) - margin;
    const w = Math.max(...points.map((p) => p.x)) + margin - x,
      d = Math.max(...points.map((p) => p.y)) + margin - y;
    // The drawing cache clears on town or sunlight changes. A stable
    // version keeps this concrete tessellated across traffic and camera updates.
    const cmd = {
      key: 'harbor:' + pieces.length,
      version: town.seed,
      retain: true,
      depth: depthKey(x + w / 2, y + d / 2) + bias,
      run,
    };
    pieces.push({ x, y, w, d, h: 13, cmd });
  }
  for (const p of piers) {
    add([{ ...p, elev: p.base }], 5, p.top > 6 ? 20500 : 3400, (g) => {
      if (p.age === undefined) pillar(g, p);
      else fallingSlab(g, p, town);
    });
    moving.push({ p, piece: pieces.at(-1)! });
  }
  const profile = decks
    .filter((s) => s.width > 5)
    .flatMap((s) => s.points)
    .sort((a, b) => a.x - b.x);
  const gaps = drive.openings;
  const ray = express?.points
    .slice(18, -9)
    .map((p) => ({ x: p.x + 0.27 * p.elev, y: p.y + 0.67 * p.elev, elev: p.elev }));
  for (const s of decks) {
    const strip = s.portals ? stations(town,s) : insertSections(stations(town, s, profile), s.width > 5, gaps),
      upper = s === express;
    for (let start = 0; start < strip.length - 1; start += 12) {
      const batch = strip.slice(start, start + 13);
      add(batch, s.width / 2 + 0.6, upper ? 33000 : s.width > 5 ? 12000 : 14100, (g) => {
        for (let i = 1; i < batch.length; i++) {
          const a = batch[i - 1],
            b = batch[i];
          if (missingSpan(s, a.edge)) continue;
          span(g, a, b, s.width / 2, drive, s);
          if (s.cuts)
            for (const cut of s.cuts) {
              if (b.edge === cut.first && a.edge !== b.edge) brokenEnd(g, b, s.width / 2, 1);
              if (a.edge === cut.end && a === strip.find((p) => p.edge === cut.end)) brokenEnd(g, a, s.width / 2, -1);
            }
          if (ray && express && !upper && (a.x > 47 || (s.width < 5 && a.y > 202))) overpassShade(g, a, b, s.width / 2, ray, express);
        }
      });
      for (let i = 1; i < batch.length; i++) {
        const a = batch[i - 1],
          b = batch[i];
        if (s.width < 5)
          for (const side of [-1, 1]) {
            const v = (s.width * side) / 2;
            if (Math.abs(distance(a, v) - 3.72) < 0.00001 && a.y > 171) {
              add([a], 3, upper ? 38800 : 15100, (g) => {
                if (!missingSpan(s, a.edge)) gore(g, a, v);
              });
            }
          }
        if ((upper || s.portals) && a.run > 9 && strip.at(-1)!.run - b.run > 9 && Math.floor(a.run / 14) !== Math.floor(b.run / 14))
          add([a], 3, 40500, (g) => {
            if (!missingSpan(s, a.edge) && drive.panel(s.id, 1, a.edge)?.wear !== 1) lightPole(g, a, 1.9);
          });
        if (!s.portals && s.width > 5 && a.x < 43 && b.x >= 43)
          add([a], 5, 17500, (g) => {
            if (!missingSpan(s, a.edge) && drive.panel(s.id, -1, a.edge)?.wear !== 1) lightPole(g, a, -3.71);
          });
      }
    }
  }
  if (express) for (const y of [178.8, 220.8]) {
    const z = heightAt(town.terrain, 44, y);
    add([{ x: 44, y, elev: z }], 8, y < 198 ? 41000 : 4650, (g) => gantry(g, 44, y, z));
  }
  let revision = 0;
  return () => {
    if (revision !== drive.revision) {
      revision = drive.revision;
      for (const piece of pieces) piece.cmd.version = town.seed + revision;
    }
    if (drive.closures)
      for (const { p, piece } of moving) {
        if (p.age === undefined) continue;
        const t = Math.min(1, p.age / collapseTime(p));
        piece.cmd.depth = depthKey(p.x, p.y) + Math.round((1 - t) * (p.top > 6 ? 20500 : 3400)) - 1300;
        piece.cmd.version = 'slab-' + t;
        piece.cmd.retain = t === 1;
      }
    return pieces;
  };
}

// Ground paint is retained with the basin. Nothing in this pass is a body.
export function harborGround(g: Graphics) {
  const rng = new Rng(110);
  for (const x of [19, 48.1]) {
    const w = x === 19 ? 20.9 : 25.4;
    drawGroundPoly(g, x, 171, w, 53, 0x78874e);
    // Naturalised margins, with a gravel maintenance strip along the fence.
    const u = x === 19 ? 19 : 72.85;
    drawGroundPoly(g, u, 171, 0.62, 53, 0xb6a780);
    for (let row = 0; row < 53; row += 1.85) drawGroundPoly(g, u, 171 + row, 0.62, 0.08, 0x706d55);
    for (let row = 0; row < 53; row += 2.3)
      drawIsoBox(g, u + 0.24, 171 + row, 0.08, 0.08, 0, 0.52, 0xc8c2ab, 0x59554b, 0x8e8677);
    drawWorldPoly(
      g,
      [
        { x: u + 0.28, y: 171, z: 0.42 },
        { x: u + 0.28, y: 224, z: 0.42 },
        { x: u + 0.28, y: 224, z: 0.49 },
        { x: u + 0.28, y: 171, z: 0.49 },
      ],
      0x57584c,
    );
    for (let i = 0; i < 330; i++) {
      const u = x + rng.next() * (w - 1.6),
        v = 171 + rng.next() * 51;
      const size = 0.13 + rng.next() ** 2 * 0.86;
      drawGroundPoly(g, u, v, size, size * 0.83, i % 3 ? 0x4c663c : 0xf6d778, 0.16);
    }
  }
}

export function harborShadows(g: Graphics, town: Town) {
  for (const p of town.network.interchange!.piers) {
    if (p.age !== undefined) continue;
    const l = p.top - p.base;
    drawGroundPoly(g, p.x - 0.88, p.y - 0.88, 1.76, 1.76, 0x272021, 0.27);
    drawWorldPoly(
      g,
      [
        { x: p.x - 0.56, y: p.y, z: 0 },
        { x: p.x + 0.56, y: p.y, z: 0 },
        { x: p.x + l * 0.27 + 0.62, y: p.y + l * 0.67, z: 0 },
        { x: p.x + l * 0.27 - 0.62, y: p.y + l * 0.67, z: 0 },
      ],
      0x181827,
      0.36,
    );
  }
  for (const s of town.network.segments) {
    if (!s.layer) continue;
    const strip = stations(town, s);
    for (const side of [0, 1]) {
      const shadow = (p: Station, sign: number) => {
        const w = s.width / 2 + 0.2 + 0.4 * side;
        return { x: p.x + sign * w * p.nx + 0.27 * p.lift, y: p.y + sign * w * p.ny + 0.67 * p.lift, z: 0.025 };
      };
      const stride = s.cuts ? 1 : 2;
      for (let j = 0; j < strip.length - 1; j += stride) {
        if (missingSpan(s, j)) continue;
        const a = strip[j],
          b = strip[Math.min(strip.length - 1, j + stride)];
        const landing = s.portals ? Math.min(s.portals[0] ? a.run : Infinity, s.portals[1] ? strip.at(-1)!.run - b.run : Infinity) : s.width > 5 ? Math.min(a.x - 16, 77 - a.x) : Math.min(a.run, strip.at(-1)!.run - b.run);
        const strength = Math.min(1, Math.max(0, (landing - 2.5) / 4));
        if (a.lift < 0.26 || !strength) continue;
        drawWorldPoly(
          g,
          [shadow(a, -1), shadow(b, -1), shadow(b, 1), shadow(a, 1)],
          0x191720,
          (side ? 0.115 : 0.38) * Math.min(1, a.lift * 0.7) * strength,
        );
      }
    }
  }
}
