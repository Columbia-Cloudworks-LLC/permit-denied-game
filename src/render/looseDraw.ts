import type { FaceGraphics } from './solidFace';
import { currentGround } from './groundProjection';
import { DOZER, ISO_H, ISO_W, ISO_Z } from '../game/constants';
import type { Dozer } from '../vehicle/dozer';
import type { Graphics } from 'pixi.js';
import {
  looseKey,
  AVALANCHE_DELAY,
  FLIGHT,
  flow,
  throwDistance,
  driftRange,
  type Bank,
  type Jet,
  type LooseField,
} from '../sim/loose';
import { heightAt, type Relief } from '../world/elevation';
import { depthKey } from '../world/iso';
import { drawWorldPoly } from './drawIso';
import { illuminate, sideLight } from './lighting';
import { shade } from './palette';

import { bulk, type LooseKind } from '../sim/stores';
import type { LooseCell } from '../sim/loose';
const ground = (grade: Relief | undefined, x: number, y: number) => (grade ? heightAt(grade, x, y) : 0);
type Point = { x: number; y: number; z: number };
// Irregular russets, cut from the same warm palette as the mound. A
// broken highlight, eye and shaded lower half keep them readable at zoom.
function potato(g: Graphics, p: Point, a: number, r: number, skin: number, eye = true) {
  const x = r * Math.cos(a),
    y = r * Math.sin(a);
  const at = (u: number, v: number, z: number) => ({
    x: p.x + x * u - y * v,
    y: p.y + y * u + x * v,
    z: p.z + r * z,
  });
  const end = at(-1, -0.12, 0.38),
    toe = at(-0.56, 0.62, 0.15),
    heel = at(0.62, 0.58, 0.17),
    tip = at(1, 0.05, 0.53);
  const l = at(-0.72, -0.53, 0.84),
    m = at(0.38, -0.68, 0.96),
    n = at(0.81, -0.37, 0.84);
  drawWorldPoly(
    g,
    [end, l, m, n, tip, at(0.95, 0.34, 0.43), heel, toe, at(-0.92, 0.3, 0.2)],
    shade(skin, 0.67),
  );
  drawWorldPoly(
    g,
    [end, l, m, n, tip, at(0.75, 0.33, 0.52), at(0.38, 0.47, 0.55), at(-0.57, 0.4, 0.6), at(-0.86, 0.25, 0.53)],
    skin,
  );
  drawWorldPoly(g, [l, at(-0.07, -0.62, 0.94), at(0.33, -0.4, 1), at(-0.5, -0.17, 0.97)], shade(skin, 1.22));
  if (eye)
    drawWorldPoly(g, [at(-0.31, -0.06, 0.96), at(-0.18, 0.09, 0.98), at(-0.1, -0.05, 0.95)], shade(skin, 0.48));
}
const projectedKernel = new Array<number>(8);
function speck(g: Graphics, p: Point, a: number, r: number, color: number, alpha = 1) {
  const x = r * Math.cos(a),
    y = r * Math.sin(a);
  // Same four projected vertices, including the raised glint. This is the
  // most numerous shape on a bank, so avoid one array and four objects each.
  const fast = (g as FaceGraphics).overviewFaces;
  if (fast && !currentGround()) {
    const u = (p.x-p.y)*ISO_W, v = (p.x+p.y)*ISO_H - p.z*ISO_Z;
    const du = x-y, dv = x+y, q = projectedKernel;
    q[0]=u-du*ISO_W; q[1]=v-dv*ISO_H;
    q[2]=u-dv*.53*ISO_W; q[3]=v+du*.53*ISO_H-.026*ISO_Z;
    q[4]=u+du*ISO_W; q[5]=v+dv*ISO_H;
    q[6]=u+dv*.53*ISO_W; q[7]=v-du*.53*ISO_H;
    fast.polygon(q, color, alpha);
    return;
  }
  drawWorldPoly(
    g,
    [
      { x: p.x - x, y: p.y - y, z: p.z },
      { x: p.x - y * 0.53, y: p.y + x * 0.53, z: p.z + 0.026 },
      { x: p.x + x, y: p.y + y, z: p.z },
      { x: p.x + y * 0.53, y: p.y - x * 0.53, z: p.z },
    ],
    color,
    alpha,
  );
}

// The underlying bed reflects the proportions. Its individual surface
// fragments keep their source colour, size and silhouette as the seam moves.
function tint(c: LooseCell) {
  if (!c.mix || !c.h) return bulk[c.kind].ridge;
  let r = 0,
    g = 0,
    b = 0;
  for (const [k, h] of c.mix) {
    const col = bulk[k].ridge,
      f = h / c.h;
    r += (col >>> 16) * f;
    g += ((col >> 8) & 255) * f;
    b += (col & 255) * f;
  }
  return (Math.round(r) << 16) | (Math.round(g) << 8) | Math.round(b);
}
// The surface straddles neighbouring samples just like the shared vertices.
// Limit the colour bleed to populated edges. The kernel mix stays local.
// One ring of neighbouring samples around the 8 x 8 bank supplies every
// colour and height lookup. Never keep a cache across a blade or wash tick.
const levels = new Float64Array(100);
const ridges = new Uint32Array(100);
const sides = [-10, 1, 10, -1];
function bedTint(center: number) {
  const base = ridges[center];
  let r = base >>> 16,
    g = (base >> 8) & 255,
    b = base & 255,
    w = 1;
  for (let i = -1; i <= 1; i++)
    for (let j = -1; j <= 1; j++) {
      if (!i && !j) continue;
      const n = center + i + j * 10, h = levels[n];
      if (h < 0.012) continue;
      const col = ridges[n],
        amount = (i && j ? 0.113 : 0.244) * Math.min(1, h / 0.12);
      r += (col >>> 16) * amount;
      g += ((col >> 8) & 255) * amount;
      b += (col & 255) * amount;
      w += amount;
    }
  return (Math.round(r / w) << 16) | (Math.round(g / w) << 8) | Math.round(b / w);
}
function pick(c: LooseCell, u: number) {
  if (c.mix) {
    let n = u * c.h;
    for (const [k, h] of c.mix) if ((n -= h) <= 0) return k;
  }
  return c.kind;
}
function kernel(g: Graphics, p: Point, k: LooseKind, a: number, r: number, col: number, alpha = 1) {
  const m = bulk[k];
  if (m.shape === 'tuber') return potato(g, p, a, 2.03 * r, col);
  if (m.shape === 'grain' || m.shape === 'powder')
    return speck(g, p, a, m.shape === 'powder' ? 0.46 * r : r, col, alpha);
  const x = r * Math.cos(a),
    y = r * Math.sin(a);
  const at = (u: number, v: number, z: number) => ({
    x: p.x + x * u - y * v,
    y: p.y + y * u + x * v,
    z: p.z + r * z,
  });
  const paint = (pts: Point[], scale: number) => drawWorldPoly(g, pts, shade(col, scale), alpha);
  switch (m.shape) {
    case 'bean':
    case 'disc':
    case 'round': {
      const w = m.shape === 'bean' ? 1.38 : 1,
        z = m.shape === 'disc' ? 0.2 : 0.94;
      const l = at(-w, 0, 0.25),
        m1 = at(-0.53, -0.79, z * 0.68),
        n = at(0.6, -0.83, z * 0.76),
        e = at(w, 0, 0.43);
      paint([l, m1, n, e, at(0.52, 0.79, 0.1), at(-0.6, 0.63, 0.02)], 0.68);
      paint([l, m1, n, e, at(0.25, 0.39, z), at(-0.57, 0.28, z * 0.8)], 1.13);
      if (k === 'pinto') paint([m1, at(0, -0.58, z), at(-0.18, 0.08, z)], 0.55);
      return;
    }
    case 'husk':
      paint([at(-1.55, -0.06, 0.1), at(-0.22, -0.49, 0.3), at(1.55, 0, 0.1), at(-0.45, 0.51, 0.1)], 1);
      if (k === 'sunflower')
        drawWorldPoly(g, [at(-1, 0, 0.24), at(0.54, -0.15, 0.33), at(0.99, 0, 0.27)], m.glint, alpha);
      return;
    case 'stone':
      paint([at(-1, 0.5, 0), at(0.18, -0.93, 0.24), at(0.9, 0.52, 0.13)], 0.82);
      paint([at(-1, 0.5, 0), at(0.18, -0.93, 0.24), at(-0.29, 0.04, 0.85)], 1.2);
      return;
    case 'pellet': {
      const l = at(-1, -0.5, 0.38),
        e = at(1, -0.5, 0.43);
      paint([l, e, at(0.9, 0.53, 0), at(-1, 0.43, 0)], 0.74);
      paint([l, e, at(0.85, 0.21, 0.68), at(-1, 0.16, 0.67)], 1.18);
      return;
    }
    default: {
      const w = m.shape === 'fibre' ? 0.36 : 0.75;
      paint([at(-1.8, -w, 0), at(0.34, -w, 0.4), at(1.45, 0.15, 0.2), at(1.17, w, 0.4), at(-1, 0.4, 0)], 1);
      return;
    }
  }
}

// Wind distortion and the location of the dry apron depend only on the
// lattice and terrain. Keep these with the bank, outside snapshots and
// playback. Heights, shading, moisture and neighbouring samples stay live.
type Corner = { x: number; y: number; z: number; foot: Point; pass: number };
type Lattice = {
  grade?: Relief;
  revision?: number;
  pass: number;
  centers: (number | undefined)[];
  corners: (Corner | undefined)[];
  skirts: (ReturnType<typeof fringe> | undefined)[];
};
const lattices = new WeakMap<Bank, Lattice>();
function fringe(l: Point, r: Point, a: number, i: number, grade?: Relief) {
  const angle = (i * Math.PI) / 2 - Math.PI / 2;
  const ex = Math.cos(angle), ey = Math.sin(angle);
  const toe = (f: number, k: number) => {
    const d = 0.07 + 0.24 * (0.5 + 0.5 * Math.sin(a * 3 + k * 4.23));
    const x = l.x + (r.x - l.x) * f + d * ex;
    const y = l.y + (r.y - l.y) * f + d * ey;
    return { x, y, z: ground(grade, x, y) };
  };
  const A = toe(-0.24, 1), B = toe(0.55, 2), C = toe(1.21, 3);
  const lip = { x: C.x - ex * 0.08, y: C.y - ey * 0.08, z: C.z };
  const grains: Point[] = [];
  const scatter = (k: number) => {
    const p = toe(k * 0.26 - 0.27, k);
    const gap = 0.12 + 0.22 * Math.sin(a + k * 23);
    return { x: p.x + ex * gap, y: p.y + ey * gap, z: p.z };
  };
  return { A, B, C, lip, grains, scatter };
}

/** Neighbouring half-metre samples share their corners, even across patch borders.
 * A sparse fringe of kernels replaces the last thin layer. No screen-space stamps. */
export function drawBank(g: Graphics, field: LooseField, bank: Bank, grade?: Relief, far = false, compact = false) {
  let grid = lattices.get(bank);
  if (!grid || grid.grade !== grade || grid.revision !== grade?.revision) {
    grid = { grade, revision: grade?.revision, pass: 0, centers: [], corners: new Array(100), skirts: [] };
    lattices.set(bank, grid);
  }
  const { corners, skirts, centers } = grid;
  const pass = ++grid.pass;
  let uniform = true, sample = -1;
  for (let row = 0; row < 10; row++) {
    const key = looseKey(bank.x - .5, bank.y + (row-1)*.5);
    for (let i = 0; i < 10; i++) {
      const c = field.cells.get(key + i), p = row * 10 + i;
      levels[p] = c?.h ?? 0;
      if (c && c.h >= .002) {
        const color = ridges[p] = tint(c);
        if (sample !== -1 && color !== sample) uniform = false;
        sample = color;
      }
    }
  }
  function vertex(x: number, y: number, index: number) {
    let point = corners[index];
    // Up to four live cells meet here. Resolve the shared height once
    // per draw, including water and pile changes between draws.
    if (point?.pass === pass) return point;
    if (!point) {
      const a = x * 41 + y * 19;
      const u = x + 0.092 * Math.sin(a), v = y + 0.086 * Math.cos(a * 3);
      const foot = { x: u, y: v, z: ground(grade, u, v) };
      point = corners[index] = { x: u, y: v, z: 0, foot, pass };
    }
    point.pass = pass;
    point.z = point.foot.z + (levels[index] + levels[index+1] + levels[index+11] + levels[index+10]) * .25;
    return point;
  }
  for (const c of bank.cells) {
    const { x, y, h, kind } = c;
    if (h < 0.002) continue;
    const a = x * 139 + y * 173,
      grain = kind !== 'gravel' && kind !== 'sand';
    const at = 11 + (x - bank.x) * 2 + (y - bank.y) * 20;
    const z = (centers[at] ??= ground(grade, x, y)) + h;
    const u = vertex(x - 0.25, y - 0.25, at-11),
      v = vertex(x + 0.25, y - 0.25, at-10),
      w = vertex(x + 0.25, y + 0.25, at),
      q = vertex(x - 0.25, y + 0.25, at-1);
    const dx = v.z + w.z - u.z - q.z,
      dy = q.z + w.z - u.z - v.z;
    // Normalize the upward surface normal before lighting. The blade can
    // briefly raise a face steeper than the resting slope.
    const sun = Math.max(-0.82, sideLight(-dx, -dy) / Math.hypot(1, dx, dy));
    const tone =
      0.935 +
      0.13 * sun +
      0.058 * Math.min(1, h) +
      0.018 * Math.sin(a) -
      0.29 * c.track -
      (c.soak ?? 0) * (bulk[kind].shape === 'powder' ? 0.38 : 0.265);
    const col = illuminate(
      shade(c.fused ? 0x342d36 : uniform ? sample : bedTint(at), tone * (c.charred ? 0.55 : 1)),
      0.34 + sun * 0.42,
    );
    // A wall can hold a tall vertical cut. Close its two visible faces
    // all the way to the lot instead of leaving a wafer over empty air.
    if (h > 0.15) {
      if (levels[at+1] < 0.002) drawWorldPoly(g, [v, w, w.foot, v.foot], shade(col, 0.79));
      if (levels[at+10] < 0.002) drawWorldPoly(g, [w, q, q.foot, w.foot], shade(col, 0.67));
    }
    // Feather the beach into the apron, with a cast umber edge and an
    // uneven skirt extending partway into each neighbouring dry sample.
    if (h < 0.38 && !far && (!c.soak || h > 0.066)) {
      const edges = [u, v, w, q];
      for (let i = 0; i < 4; i++) {
        if (levels[at+sides[i]] > 0.04) continue;
        const l = edges[i], r = edges[(i + 1) % 4];
        const { A, B, C, lip, grains, scatter } = skirts[at*4+i] ??= fringe(l, r, a, i, grade);
        drawWorldPoly(g, [l, r, C, B, A], 0x65401b, 0.28);
        drawWorldPoly(g, [l, r, lip, B, A], shade(col, 0.93), Math.min(0.95, h * 6));
        for (let k = 0; k < 7; k += compact ? 3 : 1) {
          speck(g, grains[k] ??= scatter(k), a+k, 0.049, k % 3 ? col : bulk[kind].glint, 0.78);
        }
      }
    }
    if (h > 0.01) {
      const opacity = Math.min(1, h * 6.6);
      drawWorldPoly(g, [u, v, w, q], col, opacity);
      if (!far && Math.sin(a * 4) > 0.12) drawWorldPoly(g, [u, w, q], shade(col, 1.035), 0.45 * opacity);
    }
    if (far) continue;
    // Stable local seed: a slumping face carries its highlights down with it.
    const full = c.soak && h < 0.066 ? Math.ceil(h * 64) : c.mix ? 8 : kind === 'potato' ? 5 : grain ? 4 : 2;
    // Fewer subpixel highlights at driving zoom. Keep the local mix legible.
    const count = compact ? Math.min(full, c.mix ? 3 : kind === 'potato' ? 2 : 1) : full;
    for (let j = 0; j < count; j++) {
      const k = a * 3.13 + j * 13.8,
        r = h < 0.1 ? 0.43 : 0.224;
      const ox = r * Math.cos(k),
        oy = r * Math.sin(k * 3.43);
      const which = pick(c, (j + 0.5 + 0.43 * Math.sin(a * 21)) / count),
        m = bulk[which];
      const color = c.mix ? illuminate(shade(m.ridge, tone), 0.34 + sun * 0.42) : col;
      if (c.fused) {
        speck(g, { x: x + ox, y: y + oy, z: z + 0.013 }, k, 0.084, 0x827378, 0.48);
        continue;
      }
      const sweet = m.shape === 'grain' || m.shape === 'husk' || m.shape === 'powder';
      const bright = Math.sin(k * 7) > 0.08 + 0.64 * (c.soak ?? 0);
      const tintShade = sweet
        ? bright
          ? m.glint
          : shade(color, 0.69)
        : shade(color, 1.03 + 0.27 * Math.sin(k * 7));
      const r0 = (sweet ? 0.059 : 0.087) + 0.018 * Math.sin(k * 9);
      const spot = { x: x + ox, y: y + oy, z: z + ox * dx + oy * dy + 0.025 };
      if (m.shape === 'pellet' && c.track > 0.6) speck(g, spot, k, 0.042, tintShade);
      else kernel(g, spot, which, k * 0.37, r0, tintShade, sweet ? 0.79 : 1);
    }
  }
}

/** Feed a fan of coarse ribbons with a free edge of tumbling kernels. Different
 * flight times at each end of the ribbon show the first surge and the last trickle. */
export function drawJet(g: Graphics, field: LooseField, s: Jet, grade?: Relief, compact = false) {
  const kind = s.kind ?? 'grain',
    mat = bulk[kind];
  const corn = kind === 'grain';
  if (s.fan) {
    // A ruptured base releases a low avalanche. Trace the crest and
    // scatter from its moving front, with the centre hidden by the shell.
    if (s.age < AVALANCHE_DELAY || s.reach < 1) return;
    const age = (s.age - AVALANCHE_DELAY) / s.duration;
    const strength = flow(age);
    for (let i = 0; i < (compact ? 23 : 55); i++) {
      const u = (s.age * 1.93 + i * 0.618) % 1;
      const distance = throwDistance(s, age) * (0.68 + u * 0.5 + 0.13 * Math.sin(i * 14.5));
      const w = 1.36 * Math.sin(i * 15.7) * strength;
      const x = s.x + distance * s.dx - w * s.dy,
        y = s.y + distance * s.dy + w * s.dx;
      const h = field.surface(x, y);
      if (h <= 0.02) continue;
      const p = {
        x,
        y,
        z: ground(grade, x, y) + h + u * (1 - u) * strength * (1.55 + 0.95 * Math.cos(i * 17)),
      };
      kernel(
        g,
        p,
        kind,
        i + s.age * 8,
        0.075 + 0.021 * Math.sin(i * 33),
        mat.roll || mat.moisture
          ? shade(mat.ridge, 1.13 + 0.24 * Math.cos(i * 37))
          : i % 4
            ? mat.glint
            : shade(mat.ridge, 0.68),
        strength,
      );
    }
    return;
  }
  function point(t: number, lane: number, spray: number) {
    const age = (s.age - t * FLIGHT) / s.duration;
    const width = flow(age);
    const r = t * throwDistance(s, age) * spray;
    const across = (lane * (0.38 + t * t * 0.76) + 0.065 * Math.sin(26 * age + lane * 3)) * width;
    const drift = driftRange(s) * t * t;
    const x = s.x + s.dx * r - s.dy * across + drift * Math.cos(s.wind ?? 0),
      y = s.y + s.dy * r + s.dx * across + drift * Math.sin(s.wind ?? 0);
    const z = s.z + 0.52 * t - (s.z - ground(grade, x, y) + 0.52) * t * t;
    return { x, y, z };
  }
  const from = Math.max(0, (s.age - (s.outlet?.stop ?? s.duration)) / FLIGHT);
  let to = Math.min(1, s.age / FLIGHT);
  // End the falling ribbon at the rising crest. Clamping individual
  // vertices to the surface makes the stream turn back uphill.
  const arrived = to === 1;
  if (arrived) {
    let lo = 0,
      hi = 1;
    for (let i = 0; i < 7; i++) {
      const t = (lo + hi) / 2,
        p = point(t, 0, 1);
      if (p.z < ground(grade, p.x, p.y) + field.height(p.x, p.y)) hi = t;
      else lo = t;
    }
    to = hi;
  }
  if (to <= from) return;
  if (mat.roll || mat.moisture > 0.5 || mat.shape === 'chip') {
    const n = kind === 'potato' ? 172 : mat.moisture > 0.5 ? 199 : 302;
    for (let i = 0; i < n; i += compact ? 2 : 1) {
      const t = (s.age / FLIGHT + i * 0.618) % 1;
      if (t < from || t > to) continue;
      const clump = mat.moisture > 0.5;
      const p = point(
        t,
        (clump ? 0.88 : 1.16) * Math.sin(i * 37),
        1 + (clump ? 0.085 : 0.26) * Math.cos(i * 9),
      );
      p.z += 0.16 * Math.sin(i * 17);
      kernel(
        g,
        p,
        kind,
        i * 39 + s.age * 11,
        (clump ? 0.124 : kind === 'potato' ? 0.067 : 0.079) + 0.022 * Math.sin(i * 23),
        illuminate(shade(mat.ridge, 1.15 + 0.24 * Math.cos(i * 18)), 0.55),
      );
    }
    return;
  }
  const colors = corn
    ? [0xb97627, 0xe4a331, 0xffce60, 0xe8a633, 0xf6bd44, 0xffda77, 0xc58530]
    : [0.75, 0.92, 1.19, 0.96, 1.07, 1.27, 0.85].map((k) => shade(mat.ridge, k));
  for (let i = -1; i < 7; i++) {
    const a = i < 0 ? -0.8 : i * 0.22 - 0.77,
      b = i < 0 ? 0.8 : a + 0.3;
    const spray = i < 0 ? 1 : 1 + 0.041 * Math.sin(4 * i + s.age * 8);
    for (let j = 0; j < 9; j++) {
      const t = from + ((to - from) * j) / 9,
        u = from + ((to - from) * (j + 1)) / 9;
      drawWorldPoly(
        g,
        [point(t, a, spray), point(t, b, spray), point(u, b, spray), point(u, a, spray)],
        illuminate(i < 0 ? (corn ? 0xc58933 : shade(mat.ridge, 0.76)) : colors[i], 0.42),
        0.92,
      );
    }
  }
  for (let i = 0; i < (compact ? 51 : 146); i++) {
    const t = (s.age / FLIGHT + i * 0.618) % 1;
    if (t < from || t > to) continue;
    const p = point(t, 1.23 * Math.sin(i * 37), 1 + 0.22 * Math.cos(i * 9));
    p.z += 0.16 * Math.sin(i * 17);
    kernel(
      g,
      p,
      kind,
      i + s.age * 8,
      0.066 + 0.03 * Math.sin(i * 23),
      i % 3 ? mat.glint : shade(mat.ridge, 0.68),
    );
  }
  if (arrived) {
    const lip = point(to, 0, 1);
    // Chaff lifts away from the toe of the stream and hangs over the crest.
    for (let i = 0; i < 12; i++) {
      const t = (s.age * 0.84 + i * 0.764) % 1;
      const r = (0.27 + t * 0.88) * flow((s.age - FLIGHT) / s.duration);
      const x = lip.x + t * 1.85 + Math.sin(i * 19) * 0.75,
        y = lip.y + Math.cos(i * 23) * 0.86;
      const z = lip.z + t * 1.76;
      const puff = Array.from({ length: 9 }, (_, j) => {
        const a = (j * Math.PI * 2) / 9 + i,
          radius = r * (0.87 + 0.19 * Math.cos(a * 3 + i));
        return { x: x + Math.cos(a) * radius, y: y - Math.cos(a) * radius * 0.36, z: z + Math.sin(a) * radius };
      });
      drawWorldPoly(g, puff, corn ? 0xffdea0 : mat.glint, 0.135 * Math.sin(t * Math.PI));
    }
    for (let j = 0; j < (compact ? 19 : 54); j++) {
      const age = (s.age * 2 + j * 0.717) % 1,
        angle = j * 19,
        r = age * 1.64;
      const x = lip.x + Math.cos(angle) * r,
        y = lip.y + Math.sin(angle) * r;
      const z = ground(grade, x, y) + field.height(x, y) + 0.05 + age * (1 - age) * (1 + (j % 3));
      speck(g, { x, y, z }, angle, 0.073, mat.glint, 1 - age);
    }
  }
}

type Draw = { key?: string; version?: number; depth: number; run: (g: Graphics) => void };
export function submitLoose(
  field: LooseField,
  grade: Relief | undefined,
  far: boolean,
  visible: (x: number, y: number, w: number, d: number, z: number, top: number) => boolean,
  submit: (cmd: Draw) => void,
  compact = false,
) {
  for (const p of field.banks.values()) {
    if (!p.cells.size || !visible(p.x - 0.5, p.y - 0.5, 5, 5, -2, 6 + (grade?.high ?? 0))) continue;
    submit({
      key: 'loose:' + p.key + ':' + (far ? 2 : +compact),
      version: p.revision,
      depth: depthKey(p.x + 2, p.y + 2),
      run: (g) => drawBank(g, field, p, grade, far, compact),
    });
  }
  for (const p of field.clouds) {
    const m = bulk[p.kind],
      t = p.age / 1.38,
      r = (0.22 + t * 0.88) * m.dust;
    const x = p.x + Math.cos(p.wind) * t * 1.7,
      y = p.y + Math.sin(p.wind) * t * 1.7;
    if (!visible(x - r, y - r, 2 * r, 2 * r, p.z, p.z + 3)) continue;
    submit({
      depth: depthKey(x, y) + 2150,
      run: (g) => {
        const z = p.z + 0.22 + t * 1.42;
        const outline = Array.from({ length: 9 }, (_, i) => {
          const a = (i * Math.PI * 2) / 9,
            extent = r * (1 + 0.16 * Math.sin(3 * a + x));
          return {
            x: x + extent * Math.cos(a),
            y: y - extent * 0.41 * Math.cos(a),
            z: z + extent * Math.sin(a),
          };
        });
        drawWorldPoly(g, outline, m.glint, 0.21 * Math.sin(t * Math.PI));
      },
    });
  }
  for (const p of field.tubers) {
    if (!visible(p.x - 0.2, p.y - 0.2, 0.4, 0.4, p.z, p.z + 0.4)) continue;
    submit({
      depth: depthKey(p.x, p.y, p.z) + 4,
      run: (g) => {
        const z = ground(grade, p.x, p.y) + field.surface(p.x, p.y);
        speck(g, { x: p.x, y: p.y, z }, p.angle, p.radius * 1.24, 0x533622, 0.39);
        kernel(
          g,
          p,
          p.kind,
          p.angle,
          p.kind === 'potato' ? p.radius * 0.5 : p.radius,
          illuminate(shade(bulk[p.kind].ridge, 1.1 + 0.2 * Math.cos(p.angle)), 0.5),
        );
      },
    });
  }
  for (const s of field.sources)
    if (visible(s.x - 7, s.y - 7, 14, 14, 0, s.z + 1)) {
      submit({
        depth:
          depthKey(s.x, s.y) + (s.fan ? (s.dx + s.dy) * s.reach * 1000 + 1100 : s.dx + s.dy > 0 ? 5600 : 0),
        run: (g) => drawJet(g, field, s, grade, compact),
      });
    }
}

/** The banks normally sort below the player. Redraw only the contact lip
 * on camera-facing edges so the pressed tread actually sinks into the bank.
 * Height and colour come from the same local field as the resting pile. */
export function drawLooseContact(
  g: Graphics,
  field: LooseField,
  d: Dozer,
  grade: Relief | undefined,
  bed: ReturnType<LooseField['support']>,
) {
  const fx = Math.cos(d.heading),
    fy = Math.sin(d.heading);
  const load = field.rearLoad,
    clock = d.motorTime;
  function point(back: number, across: number) {
    const x = d.x - fx * back - fy * across,
      y = d.y - fy * back + fx * across;
    return { x, y, z: ground(grade, x, y) + field.surface(x, y) };
  }
  function section(i: number, side: number) {
    const t = i / 12;
    const back = side ? 1.14 - 1.98 * t : 1.14;
    const across = side ? side * 0.81 : (2 * t - 1) * 0.81;
    const rim = (r: number) =>
      point(
        back + (side ? Math.max(0, 1 - 4 * t) : 1) * r,
        across + (side || Math.sign(across) * Math.max(0, Math.abs(across) * 3 - 1.43)) * r,
      );
    const phase = Math.sin(i * 17.71 + side * 9);
    const inner = rim(-0.015),
      lip = rim(0.12 + 0.06 * phase),
      outer = rim(0.45 + 0.085 * phase);
    const cell = field.cells.get(looseKey(lip.x, lip.y)) ?? field.cells.get(looseKey(inner.x, inner.y));
    const kind = cell ? pick(cell, 0.5 + 0.49 * Math.sin(i * 47)) : undefined;
    const z = ground(grade, inner.x, inner.y) + Math.max(0, bed.z - back * bed.pitch + across * bed.roll);
    const pressure = load * (side ? (1 - t) ** 2 : 1);
    const rough = 0.055 * Math.sin(i * 7.72 + side * 3) + 0.084 * pressure * Math.sin(clock * 13 + i * 1.5);
    const cover = Math.min((side ? 0.08 : 0.11) + 0.25 * pressure, lip.z - z + 0.065 + pressure * 0.28);
    inner.z = z + Math.max(0, cover + rough);
    lip.z = inner.z + 0.055 + pressure * 0.24 + rough;
    // Pull the near face down to the track footprint. Without a skirt,
    // the projected crest leaves a bright line floating above the tread.
    outer.z = Math.min(outer.z, z + 0.025 + rough);
    return { inner, lip, outer, kind, cell, cover, pressure };
  }
  for (const side of [0, -1, 1]) {
    const towards = side ? (fx - fy) * side : -fx - fy;
    if (towards <= 0.04) continue;
    let a = section(0, side);
    for (let i = 1; i <= 12; i++) {
      const b = section(i, side),
        kind = b.kind ?? a.kind;
      const alpha = Math.min(1, towards * 2.6, Math.max(a.cover, b.cover) * 7);
      if (kind && alpha > 0.02) {
        const color = illuminate(
          b.cell ? tint(b.cell) : bulk[kind].ridge,
          0.45 + 0.25 * sideLight(side ? -fy * side : -fx, side ? fx * side : -fy),
        );
        drawWorldPoly(g, [a.lip, b.lip, b.outer, a.outer], shade(color, 0.91 + 0.09 * Math.cos(i * 14)), alpha);
        drawWorldPoly(
          g,
          [a.inner, b.inner, b.lip, a.lip],
          shade(color, 1.01 + 0.125 * Math.sin(i * 23)),
          alpha,
        );
        for (let j = 0; j < 4; j++) {
          const p = j % 2 ? b : a,
            u = 0.45 + 0.43 * Math.sin(36 * i + j * 5);
          speck(
            g,
            {
              x: p.outer.x * u + p.lip.x * (1 - u),
              y: p.outer.y * u + p.lip.y * (1 - u),
              z: p.outer.z * u + p.lip.z * (1 - u),
            },
            7 * i + j,
            0.045,
            (i + j) % 3 ? bulk[kind].glint : shade(color, 0.67),
            alpha * 0.91,
          );
        }
        // A few ballistic flecks curl back over the shoulders. Their
        // height and reach die away with pressure at the rear guard.
        for (let j = 0; j < 6 && b.pressure > 0.04; j++) {
          const k = i * 17 + j * 13,
            t = (clock * (2.5 + 0.4 * Math.sin(k)) + k * 0.618) % 1;
          const outward = Math.sign(side || i - 6.5),
            r = t * Math.sqrt(b.pressure);
          speck(
            g,
            {
              x: b.lip.x - r * (fx * 0.46 + fy * outward * 0.79),
              y: b.lip.y - r * (fy * 0.46 - fx * outward * 0.79),
              z: b.lip.z + r * (1 - t) * (2.4 + 1.5 * Math.sin(41 * k)) - 0.14 * t,
            },
            k + clock * 6,
            0.047 + 0.014 * Math.sin(k),
            k % 3 ? bulk[kind].glint : shade(color, 0.68),
            alpha * (1 - t * t) * Math.min(1, b.pressure * 3),
          );
        }
      }
      a = b;
    }
  }
}

// The moving wedge at the cutting edge is narrower than a field cell.
// Sample both sides of the leading ridge. The load determines its curl,
// and the actual mixture supplies each kernel that spills at the corners.
export function drawBladeBank(
  g: Graphics,
  field: LooseField,
  d: Dozer,
  grade: Relief | undefined,
  bed: ReturnType<LooseField['support']>,
) {
  const load = field.bladeLoad;
  if (load <= 0.01) return;
  const fx = Math.cos(d.heading),
    fy = Math.sin(d.heading),
    half = DOZER.bladeHalf * (d.bladeWidthMul ?? 1),
    clock = d.motorTime;
  const at = (r: number, b: number) => {
    const x = d.x + r * fx - b * fy,
      y = d.y + r * fy + b * fx;
    return { x, y, z: ground(grade, x, y) + field.surface(x, y) };
  };
  function section(i: number) {
    const side = i / 8 - 1,
      b = side * (half + 0.24),
      jitter = Math.sin(13.7 * i + clock * 6);
    const base = at(1.46, b * 0.92),
      top = at(1.78 + 0.075 * jitter, b),
      toe = at(2.35 + 0.13 * jitter, b * 1.26);
    const c = field.cells.get(looseKey(top.x, top.y)) ?? field.cells.get(looseKey(base.x, base.y));
    const z = ground(grade, base.x, base.y) + bed.z + bed.pitch * 1.45 + b * bed.roll;
    const pressure = load * Math.min(1, (c?.h ?? 0) * 2.8) * (1 - 0.57 * side ** 4);
    top.z = Math.max(z, Math.min(top.z, z + 0.22)) + pressure * (0.77 + 0.1 * jitter);
    base.z = Math.min(top.z, z + pressure * 0.48);
    toe.z = Math.min(top.z - 0.02, toe.z);
    return { c, pressure, base, top, toe };
  }
  const rim = Array.from({ length: 17 }, (_, i) => section(i));
  const leftFirst = fx - fy >= 0;
  for (let j = 0; j < 16; j++) {
    const i = leftFirst ? j + 1 : 16 - j;
    const a = rim[i - 1],
      b = rim[i],
      c = b.c ?? a.c;
    if (c && a.pressure + b.pressure > 0.055) {
      const color = illuminate(tint(c), 0.55),
        alpha = Math.min(1, (a.pressure + b.pressure) * 2.3);
      drawWorldPoly(g, [a.top, b.top, b.toe, a.toe], shade(color, 0.9 + 0.07 * Math.sin(i * 33)), alpha);
      drawWorldPoly(g, [a.base, b.base, b.top, a.top], shade(color, 1.14), alpha);
    }
  }
  // The crest curls forward over the next facet. Draw its loose kernels
  // last so a neighbouring facet cannot hide them when moving west.
  for (let i = 1; i <= 16; i++) {
    const a = rim[i - 1],
      b = rim[i],
      c = b.c ?? a.c;
    if (c && a.pressure + b.pressure > 0.055) {
      const alpha = Math.min(1, (a.pressure + b.pressure) * 2.3);
      for (let j = 0; j < 7; j++) {
        const seed = i * 31 + j * 57,
          k = pick(c, (seed * 0.618) % 1);
        const t = (clock * 2.85 + seed * 0.671) % 1;
        const side = (i - 8) / 8;
        const spill = side ** 3 * t * 0.85;
        const drift = 0.14 * Math.sin(seed * 19) + spill;
        const throwLength = 0.56 + 0.33 * Math.cos(seed * 43);
        const p = {
          x: b.top.x + t * fx * throwLength - fy * drift,
          y: b.top.y + t * fy * throwLength + fx * drift,
          z:
            b.top.z * (1 - t) +
            b.toe.z * t +
            0.025 +
            t * (1 - t) * (1.86 + 1.6 * Math.sin(seed * 17)) * b.pressure,
        };
        kernel(
          g,
          p,
          k,
          clock * 7 + seed,
          0.072 + 0.016 * Math.sin(seed * 14),
          j % 3 ? bulk[k].glint : shade(bulk[k].ridge, 0.74),
          alpha * (1 - t * 0.63),
        );
      }
    }
  }
}
