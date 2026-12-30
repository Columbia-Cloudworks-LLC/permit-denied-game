import type { Graphics } from 'pixi.js';
import { FLOOR_Z } from '../game/constants';
import { cellWorldBox, cellPresent, type Building, type Cell, type Particle, type Material } from '../structure/types';
import { drawWorldPoly } from './drawIso';
import { illuminate, topFaceColor, wallFaceColor } from './lighting';
import { shade } from './palette';
import { palacePanel, hasShopBoard, shopBoard, bransonGold, linerPaint, bransonGlass } from './scenery/landmarks';
import { DetailPen } from './facadeDetails';
import { wallTone } from './wallPaint';

/** The sill drops with gravity while the head of the panel rotates outward.
 * All trim lives in the panel's own coordinates until it strikes the ground. */
export function hingedWall(g: Graphics, b: Building, c: Cell, alpha: number) {
  const box = cellWorldBox(b, c);
  // A corner loses support as one cell, but its two returns break away
  // on different axes. The collision box follows the north/south wall.
  const corner = b.victoryReplay && c.exterior.east && (c.exterior.south || c.exterior.north) && !c.block;
  // From this projection the north return sits behind the rightmost bay.
  // Reversing them punches a hole in the side the instant the joint lets go.
  if (corner && c.exterior.north) hingePanel(g, b, c, alpha, box);
  if (corner) {
    hingePanel(g, b, c, alpha, {
      x: b.x + (c.gx+1)*b.cellSize - .18, y: b.y + c.gy*b.cellSize, w: .18, d: b.cellSize,
    });
  }
  if (!corner || !c.exterior.north) hingePanel(g, b, c, alpha, box);
}

function hingePanel(g: Graphics, b: Building, c: Cell, alpha: number, box: ReturnType<typeof cellWorldBox>) {
  const t = c.fallT;
  const alongX = box.w >= box.d,
    sign = Math.sign((alongX ? c.fallDy : c.fallDx) || 1);
  // The velvet auditorium lining is exposed when the stage drops away.
  // Break up the long straight hinge without moving either joint at rest.
  const velvet = b.crownMotion && b.archetypeId === 'bmo-palace' && c.floor > 0;
  const rib = velvet ? Math.sin(c.gx*4.2 + c.gy*7.9 + c.floor*2.36) : 0;
  const a = sign * (t*t*1.39 + rib*t*t*(1.9*(1-t)+.13)),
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
  const decorated = (hasShopBoard(b.archetypeId) || velvet)
    && (alongX ? c.exterior.south : c.exterior.east);
  // Upper Palace bays are opaque, including the reverse of the cladding.
  const window = !velvet && !decorated && (c.windowE || c.windowS || c.windowW || c.windowN);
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
    // Keep the dark glazing for the first part of the hinge swing.
    // The bright interior appears progressively through the fractured pane.
    if (b.victoryReplay && t < .38) {
      const u = Math.max(0, (t - .04) / .34);
      drawWorldPoly(g, [at(.18,.29),at(.82,.29),at(.82,.77),at(.18,.77)],
        0x132231, alpha * (1 - u*u*(3-2*u)));
    }
    if (t < 0.68) {
      drawWorldPoly(g, [at(0.19, 0.76), at(0.19, 0.49), at(0.54, 0.76)], 0x8fbac3, alpha * 0.78);
      band(0.46, 0.3, 0.04, 0.47, trim);
    }
  } else {
    band(0, 0, 1, 0.84, col);
    if (decorated) {
      // The impact tears loose the gilded pilaster with the cladding. Hide
      // the lit face as the reverse side rotates into view.
      const front = Math.max(0, Math.min(1, (cos - sin * 0.49) * 4));
      if (front) {
        const pen = new DetailPen(g, (u,v,out=0) =>
          at(u / b.cellSize, v / FLOOR_Z, out + 0.09), alpha * front, b.cellSize);
        if (hasShopBoard(b.archetypeId)) {
          const cs = b.cellSize;
          const tile = b.archetypeId === 'bmo-porcelain';
          pen.rect(.1,.11,cs-.2,1.67,tile ? 0x34807a : bransonGlass);
          pen.rect(.12,1.21,cs-.24,.29,tile ? 0xa7e9ce : 0x467691);
          if (tile || b.archetypeId === 'bmo-police') pen.rect(0,0,.17,FLOOR_Z,linerPaint);
          pen.rect(0,FLOOR_Z-.16,cs,.15,tile ? bransonGold : linerPaint);
          if (!c.floor) shopBoard(pen, b.archetypeId, (alongX ? b.w : b.d)*cs, (alongX ? c.gx : c.gy)*cs, alongX);
        } else {
          pen.rect(0,0,0.17,2.15,bransonGold);
          palacePanel(pen,0,b.cellSize);
        }
      }
    }
    if (velvet && !decorated) {
      const reveal = Math.min(1,t*4);
      const brace = rib > 0 ? .72 : .17;
      const top = .59 + .19*rib;
      // Mounting rail, broken backstay and a brass strip seen from inside.
      drawWorldPoly(g,[at(.02,.04),at(.98,.04),at(.98,.82),at(.02,.82)],
        shade(col,.46 + rib*.19),alpha*reveal);
      drawWorldPoly(g,[at(1-brace,.13),at(1-brace+.08,.13),at(brace+.07,top),at(brace,top)],
        0x766052,alpha*reveal);
      drawWorldPoly(g,[at(brace,.06),at(brace+.1,.06),at(brace+.1,.85),at(brace,.85)],
        0x333443,alpha*reveal);
      drawWorldPoly(g,[at(.08,.14),at(.93,.14),at(.93,.19),at(.08,.19)],
        0xc19a60,alpha*reveal);
    }
    if (!decorated && (mat === 'brick' || mat === 'wood')) for (let j = 1; j < 6; j++) band(0, j * 0.14, 1, 0.01, shade(col, 0.71));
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
  surface = topFaceColor(mat),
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
    drawWorldPoly(g, [a, b, d, e], shade(surface, 1 - 0.16 * s), fade);
    drawWorldPoly(
      g,
      [at(-0.23, 0.47, 0.14), at(0.043, 0.53, 0.14), at(0.24, 0.28, 0.14), at(0.045, 0.58, 0.14)],
      shade(surface, 0.61),
      fade,
    );
  }
}

// Trace the same bent fault at shared tile edges. Only the centre kink
// and local chips depend on the individual tile. The longest split runs
// with the blade, with two shorter forks opening out across the deck.
export function roofScars(g: Graphics, b: Building, gx: number, gy: number, alpha: number) {
  const hit = b.roofImpact;
  if (!hit) return;
  const { dx, dy, floor } = hit, cs = b.cellSize;
  const seed = gx * 47 + gy * 59;
  const at = (u: number, v: number) => ({
    x: b.x + cs * (gx + u), y: b.y + cs * (gy + v), z: floor * FLOOR_Z + 0.233,
  });
  const corners = [[0,0], [1,0], [1,1], [0,1]].map(([u,v]) => {
    const p = at(u, v);
    const x = (p.x - hit.x) / cs, y = (p.y - hit.y) / cs;
    return { u, v, run: x * dx + y * dy, side: y * dx - x * dy };
  });
  for (const fork of [0, -1, 1]) {
    const length = fork ? 4.9 : 8.4;
    const fault = ({run, side}: typeof corners[number]) =>
      side - fork * (0.18 + 0.64 * run) + 0.31 * Math.sin(2.04 * run + 2.7 * fork);
    const ends: {u: number; v: number; run: number}[] = [];
    for (let k = 0; k < 4; k++) {
      const a = corners[k]!, q = corners[(k + 1) % 4]!;
      const fa = fault(a), fq = fault(q);
      if ((fa < 0) === (fq < 0)) continue;
      const t = fa / (fa - fq);
      ends.push({u: a.u + t * (q.u - a.u), v: a.v + t * (q.v - a.v), run: a.run + t * (q.run - a.run)});
    }
    if (ends.length < 2) continue;
    const a = ends[0]!, q = ends[1]!;
    const distance = (a.run + q.run) * 0.5;
    if (distance < -0.25 || distance >= length || Math.hypot(a.u-q.u, a.v-q.v) < 0.01) continue;
    const strength = Math.min(1, 1 - distance / length) * (fork ? 0.74 : 1);
    const u = (a.u + q.u) * 0.37 + 0.13 + 0.1 * Math.sin(seed + fork);
    const v = (a.v + q.v) * 0.37 + 0.13 + 0.1 * Math.cos(seed + fork);
    const width = Math.min(0.025 + 0.12 * strength, u, v, 1-u, 1-v);
    const p = at(a.u, a.v), r = at(q.u, q.v), m = at(u,v);
    const lip = at(u - width * dy, v + width * dx);
    for (const end of [p, r]) drawWorldPoly(g, [end, m, lip], 0x463336, alpha * (0.42 + 0.52 * strength));
    drawWorldPoly(g, [p, m, at(u + width * dy * 0.55, v - width * dx * 0.55)], 0xf8ddac, alpha * 0.74);
    for (let i = 0; i < 4; i++) {
      const angle = seed + i * 4.58 + fork;
      const x = u * 0.56 + 0.22 + 0.19 * Math.sin(angle);
      const y = v * 0.56 + 0.22 + 0.19 * Math.cos(angle * 1.7);
      const size = Math.min(0.05 + width * (0.56 + 0.28 * Math.sin(angle)), x, y, 1-x, 1-y);
      drawWorldPoly(g, [at(x-size, y), at(x+size, y-size), at(x, y+size*0.6)],
        i === 0 ? 0x77223b : i === 1 ? 0xebca8a : 0x614e47, alpha * (0.3 + 0.6 * strength));
    }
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
