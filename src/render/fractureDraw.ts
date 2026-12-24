import type { Graphics } from 'pixi.js';
import { FLOOR_Z } from '../game/constants';
import { cellWorldBox, cellPresent, type Building, type Cell, type Particle, type Material } from '../structure/types';
import { drawWorldPoly } from './drawIso';
import { illuminate, topFaceColor, wallFaceColor } from './lighting';
import { shade } from './palette';
import { wallTone } from './wallPaint';

/** The sill drops with gravity while the head of the panel rotates outward.
 * All trim lives in the panel's own coordinates until it strikes the ground. */
export function hingedWall(g: Graphics, b: Building, c: Cell, alpha: number) {
  const box = cellWorldBox(b, c),
    t = c.fallT;
  const alongX = box.w >= box.d,
    sign = Math.sign((alongX ? c.fallDy : c.fallDx) || 1);
  const a = sign * t * t * 1.39,
    sin = Math.sin(a),
    cos = Math.cos(a);
  const travel = t * t * (0.65 + c.floor * 0.55);
  const originX = box.x + box.w * 0.5 + c.fallDx * travel;
  const originY = box.y + box.d * 0.5 + c.fallDy * travel;
  const base = c.floor * FLOOR_Z * (1 - t * t) + 0.12;
  function at(u: number, v: number, d = 0) {
    const x = (u - 0.5) * b.cellSize,
      h = v * FLOOR_Z;
    const y = (h - t * 0.45 * FLOOR_Z) * sin + d * cos;
    return { x: originX + (alongX ? x : y), y: originY + (alongX ? y : x), z: base + h * cos - d * sin };
  }
  function band(x: number, y: number, w: number, h: number, col: number) {
    drawWorldPoly(g, [at(x, y), at(x + w, y), at(x + w, y + h), at(x, y + h)], col, alpha);
  }
  const mat = c.facadeMaterial,
    col = wallTone(b, mat, alongX ? 'south' : 'east', true);
  const window = c.windowE || c.windowS || c.windowW || c.windowN;
  const trim = illuminate(0xdac9ab, 0.4);
  // A torn top edge exposes the core. On an outward fall the back of
  // the panel comes into view, with the empty window opening still visible.
  drawWorldPoly(g, [at(0, 0), at(0, 0, -0.15), at(0, 0.93, -0.15), at(0, 0.93)], shade(col, 0.64), alpha);
  drawWorldPoly(
    g,
    [at(0, 0.93), at(0, 0.93, -0.15), at(0.69, 0.97, -0.15), at(1, 0.84, -0.15), at(1, 0.84), at(0.69, 0.97)],
    shade(col, 1.25),
    alpha,
  );
  if (window) {
    band(0, 0, 1, 0.29, col);
    band(0, 0.29, 0.18, 0.48, col);
    band(0.82, 0.29, 0.18, 0.48, col);
    band(0, 0.77, 1, 0.07, col);
    band(0.11, 0.26, 0.78, 0.054, trim);
    band(0.14, 0.31, 0.045, 0.48, trim);
    band(0.815, 0.31, 0.045, 0.48, trim);
    band(0.14, 0.77, 0.72, 0.034, trim);
    if (t < 0.68) {
      drawWorldPoly(g, [at(0.19, 0.76), at(0.19, 0.49), at(0.54, 0.76)], 0x8fbac3, alpha * 0.78);
      band(0.46, 0.3, 0.04, 0.47, trim);
    }
  } else {
    band(0, 0, 1, 0.84, col);
    if (mat === 'brick' || mat === 'wood') for (let j = 1; j < 6; j++) band(0, j * 0.14, 1, 0.01, shade(col, 0.71));
  }
  drawWorldPoly(g, [at(0, 0.84), at(0, 0.93), at(0.4, 0.88), at(0.69, 0.97), at(1, 0.84)], col, alpha);
  drawWorldPoly(g, [at(0.04, 0.15), at(0.31, 0.025), at(0.22, 0.1)], shade(col, 0.54), alpha);
}

/** Crack and separate a slab into two leaves with slightly different fall angles. */
export function fallingSlab(
  g: Graphics,
  x: number,
  y: number,
  z: number,
  cs: number,
  t: number,
  mat: Material,
  fade: number,
) {
  for (const side of [-1, 1]) {
    const angle = side * t * t * (side < 0 ? 0.87 : 0.49),
      s = Math.sin(angle),
      c = Math.cos(angle);
    const at = (u: number, v: number, h: number) => ({
      x: x + cs * (0.5 + side * (0.25 + 0.16 * t) + u * c) - h * s,
      y: y + v * cs,
      z: z + cs * (0.25 * Math.abs(s) + u * s) + h * c,
    });
    const a = at(-0.245, 0, 0.14),
      b = at(0.245, 0, 0.14),
      d = at(0.24, 1, 0.14),
      e = at(-0.23, 1, 0.14);
    drawWorldPoly(g, [e, d, at(0.24, 1, 0), at(-0.23, 1, 0)], wallFaceColor(mat, 'south'), fade);
    drawWorldPoly(g, [b, d, at(0.24, 1, 0), at(0.245, 0, 0)], wallFaceColor(mat, 'east'), fade);
    drawWorldPoly(g, [a, b, d, e], shade(topFaceColor(mat), 1 - 0.16 * s), fade);
    drawWorldPoly(
      g,
      [at(-0.23, 0.47, 0.14), at(0.043, 0.53, 0.14), at(0.24, 0.28, 0.14), at(0.045, 0.58, 0.14)],
      shade(topFaceColor(mat), 0.61),
      fade,
    );
  }
}

/** Marks on the exposed slab must sort with the floor, above the lot below it. */
export function floorScars(g: Graphics, b: Building, gx: number, gy: number, alpha: number) {
  const cell = b.grid[0]?.[gx]?.[gy];
  if (!cell || cellPresent(cell)) return;
  const seed = gx * 37 + gy * 43,
    cs = b.cellSize;
  const at = (a: number, r: number) => ({
    x: b.x + cs * (gx + 0.5 + Math.cos(a) * r),
    y: b.y + cs * (gy + 0.5 + Math.sin(a) * r),
    z: 0.183,
  });
  const tone = shade(topFaceColor(cell.material), 0.68);
  const fan = Array.from({ length: 11 }, (_, i) => at((i * Math.PI * 2) / 11, 0.36 + 0.135 * Math.sin(seed + i * 8)));
  drawWorldPoly(g, fan, tone, 0.29 * alpha);
  for (let j = 0; j < 7; j++) {
    const a = j * 3.73 + seed,
      r = 0.13 + 0.29 * Math.abs(Math.sin(a * 17));
    drawWorldPoly(g, [at(a, r), at(a + 0.34, r * 0.92), at(a + 0.12, r * 0.54)], j % 2 ? tone : 0xb6a38a, 0.75 * alpha);
  }
}

/** Folded corrugated skin peeled from a bin or vehicle. The metal particle's
 * size describes the span of sheet, never the thickness of a solid block. */
export function flyingSheet(g: Graphics, p: Particle, fade: number) {
  const fx = Math.cos(p.rot),
    fy = Math.sin(p.rot);
  const pitch = p.settled ? 0 : p.rot * 1.65 + p.spin * 0.4;
  const cp = Math.cos(pitch),
    sp = Math.sin(pitch);
  const w = p.size * 0.54,
    d = w * 0.57;
  const at = (u: number, v: number, r = 0) => {
    const curl = (Math.abs(v) * 0.21 + Math.max(0, u - 0.18) * 0.45 + r) * d;
    const x = cp * u * w - sp * curl;
    return {
      x: p.x + x * fx - v * d * fy,
      y: p.y + x * fy + v * d * fx,
      z: Math.max(0.018, p.z + sp * u * w + cp * curl),
    };
  };
  const light = 0.45 + 0.3 * cp - 0.17 * sp * (fx + fy);
  const sheet = illuminate(0x98a39f, light);
  for (let j = 0; j < 5; j++) {
    const a = j * 0.2 - 0.5,
      b = a + 0.2;
    const end = 0.45 + 0.08 * Math.sin(j * 15 + p.size);
    drawWorldPoly(g, [at(-0.5, a), at(0.18, a), at(0.18, b), at(-0.44, b)], shade(sheet, j % 2 ? 0.88 : 1), fade);
    drawWorldPoly(g, [at(0.18, a), at(end, a), at(end - 0.065, b), at(0.18, b)], shade(sheet, 1.25 - 0.41 * sp), fade);
    drawWorldPoly(
      g,
      [at(-0.5, a), at(-0.48, a + 0.032, 0.018), at(end, a + 0.032, 0.018), at(end, a)],
      shade(sheet, 1.38),
      fade,
    );
  }
}
