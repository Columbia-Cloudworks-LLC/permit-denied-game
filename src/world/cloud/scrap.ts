import type { Graphics } from 'pixi.js';
import { Rng } from '../../game/rng';
import type { Rubble } from '../../structure/types';
import type { WreckageArt } from '../town';
import { drawOrientedIsoBox, drawWorldPoly } from '../../render/drawIso';
import { shade } from '../../render/palette';

// All dimensions below are in world units. A body owns its seed from release to
// retirement, so crossing a lot boundary or coming to rest never changes its paint.
const metal = 0x51616a,
  dark = 0x263338,
  edge = 0xb8c9c9,
  copper = 0xd27c40;
const grit = [0xae7746, 0xb56040, 0xa9a79a, 0x667781, 0x99ccc6];

export function bar(
  g: Graphics,
  x: number,
  y: number,
  z: number,
  a: number,
  w: number,
  d: number,
  h: number,
  c: number,
) {
  drawOrientedIsoBox(g, x, y, a, w, d, z, h, c, shade(c, 0.54), shade(c, 0.77));
}

/** A broken corner, a sheared face and a sloping cap. Avoid boxes with a fracture line pasted on top. */
export function shard(
  g: Graphics,
  x: number,
  y: number,
  z: number,
  a: number,
  w: number,
  d: number,
  h: number,
  color: number,
  seed: number,
) {
  const ux = Math.cos(a),
    uy = Math.sin(a);
  const pt = (u: number, v: number, k: number) => ({
    x: x + u * w * ux - v * d * uy,
    y: y + u * w * uy + v * d * ux,
    z: z + k * h,
  });
  const f = ((seed >>> 4) % 13) / 31;
  const ring = [
    pt(-0.48, -0.11 - f * 0.65, 0.64),
    pt(0.28 - f, -0.5, 0.92),
    pt(0.5, 0.1 - f * 0.5, 0.58),
    pt(0.22 + f * 0.38, 0.44, 0.36 + f),
    pt(-0.38, 0.32, 0.77),
  ];
  for (let i = 0; i < 5; i++) {
    const p = ring[i],
      q = ring[(i + 1) % 5];
    if (q.y - p.y <= q.x - p.x) continue;
    drawWorldPoly(g, [{ ...p, z }, { ...q, z }, q, p], shade(color, q.y > p.y ? 0.55 : 0.72));
  }
  drawWorldPoly(g, ring, color);
  if (w > 0.32) drawWorldPoly(g, [ring[0], ring[1], pt(-0.06, -0.03, 0.82)], shade(color, 1.19));
}

/** Repaint along with the editable pile tile. Ground fines disappear when scooped. */
export const deposit: WreckageArt['deposit'] = (g, x, y, h, size, lead, seed) => {
  const a = (seed % 32749) * 0.01,
    s = size;
  const scale = Math.min(1, h * 3.9),
    c = shade(grit[lead], 0.85 + (seed % 13) * 0.023);
  const ring = Array.from({ length: 7 }, (_, j) => {
    const t = a + (j * 2 * Math.PI) / 7,
      r = s * (0.48 + 0.13 * Math.sin(a + 3 * j) + 0.12 * scale);
    return { x: x + Math.cos(t) * r, y: y + Math.sin(t) * r, z: 0.009 };
  });
  drawWorldPoly(g, ring, shade(c, 0.58), 0.15 + scale * 0.21);
  if (h < 0.15) {
    const p = ring[seed % 7];
    drawWorldPoly(g, [p, ring[(seed + 1) % 7], { x, y, z: h }], shade(c, 1.13), 0.68);
    if (seed % 3 === 0) bar(g, x, y, 0.01, a, s * 0.49, 0.078, 0.037, c);
    return;
  }
  const top = Math.min(0.92, h * 0.76);
  const peak = { x: x + 0.12 * s * Math.cos(a), y: y + 0.13 * s * Math.sin(a), z: top };
  for (let j = 0; j < 7; j++) {
    const p = ring[j],
      q = ring[(j + 1) % 7];
    drawWorldPoly(g, [p, q, peak], shade(c, 0.92 + 0.23 * Math.sin(j * 0.897 + a + 0.63)), 0.96);
  }
  if (lead === 0 || lead === 3) {
    bar(g, peak.x, peak.y, top * 0.81, a, s * 0.98, s * 0.21, 0.075, lead === 0 ? 0xd6a260 : seed % 4 ? edge : copper);
  } else if (lead === 1) {
    bar(g, peak.x, peak.y, top * 0.76, a, 0.35, 0.2, 0.11, 0xcf7450);
  } else if (lead === 4) {
    drawWorldPoly(g, [peak, ring[1], ring[2]], 0xe2faf6, 0.86);
  } else {
    shard(g, peak.x, peak.y, top * 0.7, a, s * 0.76, s * 0.51, top * 0.35, shade(c, 1.24), seed);
  }
};

/** Longest axis of the existing collision body, including thin fence sections. */
function scrap(g: Graphics, r: Rubble) {
  const { x, y, seed, elev: z } = r;
  const w = Math.max(r.w, r.d),
    d = Math.min(r.w, r.d),
    h = Math.max(0.045, r.thickness);
  const a = r.heading + (r.d > r.w ? Math.PI / 2 : 0),
    cos = Math.cos(a),
    sin = Math.sin(a);
  const piece = (
    u: number,
    v: number,
    turn: number,
    l: number,
    b: number,
    base: number,
    height: number,
    color: number,
  ) =>
    bar(
      g,
      x + w * u * cos - d * v * sin,
      y + w * u * sin + d * v * cos,
      z + h * base,
      a + turn,
      l * w,
      b * d,
      h * height,
      color,
    );
  const coat = r.tint ?? metal;
  const origin = r.origin;
  if (origin === 'branch') {
    piece(-0.04, 0, 0, 0.87, 0.61, 0, 0.78, coat);
    piece(0.28, -0.16, -0.43, 0.42, 0.36, 0.23, 0.48, 0x60422b);
    piece(-0.46, 0, 0, 0.083, 0.54, 0.15, 0.56, 0xe5bb72);
    piece(-0.093, 0.24, 0.034, 0.64, 0.12, 0.7, 0.084, 0x60402e);
  } else if (origin === 'leaf') {
    piece(-0.09, -0.06, 0.13, 0.84, 0.118, 0.045, 0.36, 0x765338);
    for (let i = 0; i < 4; i++) {
      const u = w * (i - 0.18 - 1.36) * 0.235,
        v = d * 0.23 * Math.cos(i * 3);
      shard(
        g,
        x + u * cos - v * sin,
        y + u * sin + v * cos,
        z + 0.029,
        a + i * 0.43,
        w * 0.374,
        d * 0.52,
        h * (i % 2 ? 0.64 : 0.91),
        i % 2 ? 0x607333 : 0x889943,
        seed + i,
      );
    }
  } else if (origin === 'gate') {
    for (const v of [-0.39, 0.36]) piece(0, v, v * 0.08, 0.98, 0.14, 0, 0.63, metal);
    const n = Math.max(2, Math.min(10, Math.round(w / 0.26)));
    for (let j = 0; j < n; j++) {
      if (j === n - 2) continue;
      piece(
        (j + 0.5) / n - 0.5,
        0,
        Math.PI / 2 + 0.11 * Math.sin(seed + j),
        (0.86 * d) / w,
        Math.min(0.08 / d, 0.28),
        0.47,
        0.34,
        edge,
      );
    }
    piece(0.34, 0.06, 0.39, 0.27, 0.21, 0.6, 0.34, coat);
  } else if (origin === 'sign' || origin === 'stripe') {
    piece(-0.14, 0, 0, 0.7, 0.95, 0, 0.78, coat);
    piece(0.325, 0.04, -0.17, 0.33, 0.86, 0.06, 0.9, shade(coat, 0.79));
    piece(-0.14, -0.39, 0, 0.68, 0.08, 0.78, 0.16, edge);
    for (let j = 0; j < 4; j++)
      piece(-0.4 + j * 0.15, 0, origin === 'stripe' ? 0.22 : 0, 0.074, 0.39 + (j % 2) * 0.21, 0.8, 0.13, 0xffedc0);
    piece(0.32, 0.12, -0.17, 0.2, 0.12, 0.96, 0.08, edge);
  } else if (origin === 'box') {
    piece(0, 0, 0, 0.94, 0.9, 0, 0.7, dark);
    piece(-0.18, -0.03, -0.08, 0.59, 0.85, 0.71, 0.28, coat);
    for (let j = 0; j < 4; j++) piece(-0.37 + j * 0.1, -0.016, -0.08, 0.045, 0.59, 0.98, 0.09, dark);
    for (const v of [-0.24, 0.16]) piece(0.28, v, 0.15, 0.24, 0.105, 0.71, 0.26, copper);
    piece(0.35, 0.28, 0.06, 0.1, 0.085, 0.71, 0.1, 0x82d8c3);
  } else if (origin === 'pipe' || origin === 'pole') {
    piece(-0.175, 0, 0, 0.65, 0.62, 0, 0.88, coat);
    piece(0.29, -0.1, -0.2, 0.39, 0.6, 0, 0.82, shade(coat, 0.78));
    for (const u of [-0.4, 0.056]) piece(u, 0, 0, 0.07, 0.82, 0, 1, edge);
    piece(0.134, 0.04, 0.16, 0.058, 0.57, 0.2, 0.62, dark);
  } else if (r.material === 'metal') {
    if (d < w * 0.24 || r.shape === 'beam') {
      piece(-0.18, 0, 0, 0.63, 0.72, 0, 0.88, coat);
      piece(0.29, 0.1, 0.16, 0.42, 0.75, 0, 0.71, shade(coat, 0.8));
      piece(-0.18, -0.24, 0, 0.63, 0.15, 0.88, 0.1, edge);
      piece(0.29, 0.36, 0.16, 0.42, 0.16, 0.72, 0.16, edge);
      piece(0.14, -0.1, -0.22, 0.08, 0.51, 0.66, 0.24, seed % 3 ? dark : copper);
    } else {
      // A folded plate with a torn edge. Carry through the source facade or cabinet paint.
      const corner = (u: number, v: number, k: number) => ({
        x: x + u * w * cos - v * d * sin,
        y: y + u * w * sin + v * d * cos,
        z: z + h * k,
      });
      const A = corner(-0.46, -0.5, 0.18),
        B = corner(0.08, -0.46, 0.99),
        C = corner(-0.08, 0.49, 0.91),
        D = corner(-0.5, 0.39, 0.13);
      const E = corner(0.46, -0.39, 0.26),
        F = corner(0.33, 0.39, 0.09);
      drawWorldPoly(g, [D, C, F, corner(0.34, 0.42, 0), corner(-0.5, 0.4, 0)], dark);
      drawWorldPoly(g, [A, B, C, D], shade(coat, 1.18));
      drawWorldPoly(g, [B, E, F, C], shade(coat, 0.73));
      drawWorldPoly(g, [B, corner(0.119, -0.46, 0.97), corner(-0.03, 0.49, 0.89), C], edge);
      if (w > 0.55) piece(-0.22, 0, 0.07, 0.105, 0.62, 0.58, 0.1, seed % 5 ? dark : copper);
    }
  } else if (r.material === 'wood') {
    const c = r.tint ?? (seed % 3 ? 0xb27b48 : 0x886342);
    piece(-0.08, 0, 0, 0.82, 0.92, 0, 0.89, c);
    for (let j = 0; j < 3; j++)
      piece(
        0.32 + j * 0.025,
        0.28 - j * 0.28,
        0.04 * j,
        0.19 + j * 0.048,
        0.22,
        0,
        0.47 + j * 0.17,
        shade(0xe2b67a, 1 - j * 0.11),
      );
    piece(-0.14, -0.18, 0, 0.56, 0.062, 0.9, 0.06, shade(c, 0.57));
    if (seed % 2 === 0) piece(-0.32, 0.2, 0, 0.045, 0.1, 0.92, 0.065, metal);
  } else {
    const brick = r.material === 'brick';
    const c = r.tint ?? (brick ? 0xb65e43 : 0xa1a399);
    shard(g, x, y, z, a, w, d, h, shade(c, 0.87 + (seed % 12) * 0.024), seed);
    if (brick) piece(-0.02, 0, 0.08, 0.067, 0.66, 0.74, 0.12, 0xe1c79e);
    else if (w > 0.72) {
      // Pair of exposed reinforcement bars, with a short offset at the break.
      for (const v of [-0.11, 0.09]) piece(0.24, v, 0.11, 0.58, 0.067, 0.59, 0.15, 0x623e2c);
      piece(0.09, -0.04, 0.32, 0.23, 0.13, 0.72, 0.14, dark);
    }
  }
}

/** Thin curved shell of the Net Zero tower. Its collision panels travel as a
 * unit, with broken aggregate, exposed ties and pieces of the painted rim. */
function spalledShell(g: Graphics, r: Rubble) {
  const rng = new Rng(r.seed),
    a = r.heading,
    c = Math.cos(a),
    s = Math.sin(a);
  const pt = (u: number, v: number, h: number) => ({ x: r.x + u * c - v * s, y: r.y + u * s + v * c, z: r.elev + h });
  const W = r.w,
    D = r.d,
    arc = rng.range(-0.22, 0.22);
  const slivers: Array<{ x: number; y: number; w: number; d: number; a: number; h: number; c: number }> = [];
  const columns = Math.max(3, Math.round(W / 1.75)),
    rows = Math.max(2, Math.round(D / 1.36));
  const stripe = r.seed % 3 === 0 ? rng.int(0, rows - 1) : -1;
  for (let row = 0; row < rows; row++) {
    for (let col = 0; col < columns; col++) {
      const u = (col + 0.5) / columns - 0.5,
        v = (row + 0.5) / rows - 0.5;
      const p = pt(
        (u + rng.range(-0.09, 0.09) / columns) * W,
        (v + arc * (u * u - 0.08) + rng.range(-0.08, 0.08) / rows) * D,
        0,
      );
      const rim = col === 0 || row === 0 || col === columns - 1 || row === rows - 1;
      const scale = rim ? rng.range(0.63, 1.16) : 1.13;
      const h = rng.range(0.17, 0.4) + (1 - Math.abs(u * 2)) * 0.14;
      slivers.push({
        x: p.x,
        y: p.y,
        w: (scale * W) / columns,
        d: (scale * D) / rows,
        a: a + u * arc + rng.range(-0.27, 0.27),
        h,
        c: row === stripe ? 0xb04e33 : rng.pick([0x8d908a, 0xb3b5ac, 0xacaba2, 0xc5c4ba, 0xa2a49d]),
      });
    }
  }
  slivers.sort((l, r) => l.x + l.y - r.x - r.y);
  for (const [i, p] of slivers.entries()) {
    const { x, y, w, d, h } = p;
    const k = rng.int(1, 65536);
    shard(g, x + 0.015, y + 0.02, r.elev, p.a, w * 1.045, d * 1.035, 0.068, 0x454b49, k);
    shard(g, x, y, r.elev + 0.044, p.a, w, d, h, p.c, k);
    if (i % 4 === 0) {
      const u = Math.cos(p.a) * w * 0.34,
        v = Math.sin(p.a) * w * 0.34;
      bar(g, x + u, y + v, r.elev + h * 0.69, p.a + 0.15, w * 0.67, 0.067, 0.054, 0x774936);
      bar(g, x + u - 0.16 * s, y + v + 0.16 * c, r.elev + h * 0.71, p.a + 0.23, w * 0.5, 0.057, 0.052, metal);
    }
    if (i % 3 === 1)
      shard(g, x + 0.34 * w * s, y - 0.35 * d * c, r.elev + 0.04, p.a + 1.16, 0.42, 0.29, 0.16, 0xd2cfc4, k + 71);
  }
}

export function body(g: Graphics, r: Rubble, towerColor?: number) {
  // Keep pitched roof skins, bin sheets, trees, glass, furniture and farm parts on their dedicated paths.
  if (r.skin !== 'default' || r.powder || r.pitch || r.material === 'glass') return false;
  if (
    r.shape === 'panel' &&
    r.material === 'metal' &&
    Math.min(r.w, r.d) > 1.5 &&
    towerColor !== undefined &&
    r.tint === towerColor
  ) {
    spalledShell(g, r);
  } else if (!r.origin && Math.max(r.w, r.d) < 0.29) {
    shard(
      g,
      r.x,
      r.y,
      r.elev,
      r.heading,
      r.w,
      r.d,
      Math.max(0.034, r.thickness),
      r.tint ??
        (r.material === 'wood'
          ? 0xb78651
          : r.material === 'metal'
            ? metal
            : r.material === 'brick'
              ? 0xae5239
              : 0xaaa89b),
      r.seed,
    );
  } else scrap(g, r);
  return true;
}

// The three canopies left at the drop zone settle in separate folds.
// Hems, cloth panels and slack lines follow the same landing coordinates.
export const silk: WreckageArt['silk'] = (g, p) => {
  for (let j = 0; j < 3; j++) {
    const a = [-0.43, 0.27, -0.18][j],
      x = p.x + (j - 1) * 0.74,
      y = p.y + (j === 2 ? 0.38 : -0.24);
    const at = (u: number, v: number, z: number) => ({
      x: x + Math.cos(a) * u - Math.sin(a) * v,
      y: y + Math.cos(a) * v + Math.sin(a) * u,
      z: p.z + z,
    });
    drawWorldPoly(
      g,
      [
        at(-0.83, -0.16, 0),
        at(-0.29, -0.52, 0),
        at(0.84, -0.23, 0),
        at(0.79, 0.35, 0),
        at(-0.26, 0.47, 0),
        at(-0.8, 0.26, 0),
      ],
      0x201813,
      0.31,
    );
    for (let i = 0; i < 5; i++) {
      const u = -0.74 + i * 0.29,
        h = 0.13 + 0.09 * Math.sin(j + 1.36 * i) ** 2;
      const color = (i + j) % 3 === 0 ? 0xffedba : 0xca572d;
      const row = (v: number, k: number) => [
        at(u - 0.053, v + 0.04, 0.026),
        at(u + 0.11, v, h * k),
        at(u + 0.28, v - 0.01, 0.028),
      ];
      const r = row(-0.32, 0.46),
        m = row(-0.03, 1),
        f = row(0.38 - i * 0.017, 0.39);
      for (const [l, b] of [
        [r, m],
        [m, f],
      ])
        for (let k = 0; k < 2; k++) {
          drawWorldPoly(g, [l[k], l[k + 1], b[k + 1], b[k]], shade(color, k === 0 ? 1 : 0.72));
        }
      drawWorldPoly(g, [f[0], f[1], f[2], at(u + 0.23, 0.39, 0.01), at(u - 0.053, 0.43, 0.01)], shade(color, 0.49));
    }
    const h = at(0.56, 0.24, 0.04);
    bar(g, h.x, h.y, h.z, a + 0.19, 0.64, 0.067, 0.025, dark);
    bar(g, h.x + 0.45, h.y + 0.075, h.z, a + 0.5, 0.36, 0.044, 0.021, edge);
  }
};
