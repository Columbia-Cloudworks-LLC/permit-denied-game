import { stall } from './hall';
import { market } from './market';
import { Graphics, type Container } from 'pixi.js';
import type { Town } from '../world/town';
import type { DetailPen } from '../render/facadeDetails';
import { drawGroundPoly, drawWorldPoly } from '../render/drawIso';
import { shade } from '../render/palette';
import type { Grocer } from './catalog';
const iron = 0x2e3b40,
  cream = 0xfff1cd,
  steel = 0xadbdbc,
  gold = 0xffbf21,
  red = 0xd9402e,
  green = 0x539044,
  wood = 0xa36539;

function produce(p: DetailPen) {
  for (let j = 0; j < 2; j++) {
    const z = 0.15 + j * 0.32,
      out = 0.52 - j * 0.25;
    p.box(0.05, out, z, 0.9, 0.36, 0.25, wood);
    for (let a = 0; a < 4; a++)
      p.box(0.1 + a * 0.2, out + 0.05, z + 0.25, 0.17, 0.21, 0.14, j ? green : a % 2 ? red : gold);
  }
}

function services(g: Grocer, p: DetailPen, i: number) {
  const { key: k, trim, docks } = g;
  const grade = ['independent', 'coop', 'cedar', 'dollar', 'hall', 'podium', 'googie'].includes(k);
  const base = grade ? 0.04 : 0.34;
  if (i > 0 && i <= docks) {
    p.box(0.02, 0, 0, 0.96, 0.17, 2.07, iron);
    const color = k === 'cedar' ? wood : k === 'podium' ? iron : steel;
    p.rect(0.11, base, 0.78, 1.92 - base, color, 0.18);
    if (['coop', 'cedar', 'dollar'].includes(k)) p.rect(0.49, 0, 0.045, 1.92, iron, 0.19);
    else for (let j = 0; j < 8; j++) p.rect(0.11, base + j * 0.19, 0.78, 0.035, 0x687477, 0.2);
    p.box(0, 0.16, 0, 1, 0.48, base, steel);
    for (const u of [0.04, 0.88]) {
      p.box(u, 0.57, 0, 0.08, 0.11, 0.57, gold);
      if (k === 'club') p.box(u, 0.65, 0.01, 0.09, 1.5, 0.09, gold);
    }
    if (['timber', 'regional', 'carniceria', 'mission'].includes(k)) p.box(0, 0, 2.08, 1, 1.36, 0.16, trim);
    if (!grade) p.box(0.18, 0.61, 0.09, 0.62, 0.07, 0.2, iron);
    if (k === 'club') p.rect(0.03, 1.4, 0.07, 0.14, green, 0.2);
  } else if (k === 'bodega' || (['cedar', 'general', 'dollar'].includes(k) && i < 3)) {
    const z = k === 'bodega' ? 1.06 : 0;
    p.box(0.12, 0.05, z, 0.78, 0.57, 0.71, steel);
    for (let j = 0; j < 5; j++) p.rect(0.2, z + 0.12 + j * 0.1, 0.6, 0.045, iron, 0.64);
  } else if (i === docks + 1) {
    p.box(0.1, 0.12, 0, 0.84, 0.94, 0.84, k === 'coop' ? green : 0x366158);
    p.box(0.05, 0.1, 0.84, 0.94, 1, 0.12, iron);
  } else if (i === docks + 2) {
    for (let j = 0; j < 5; j++)
      p.box(0.05, 0.13, j * 0.16, 0.85, 0.89, 0.11, k === 'club' || k === 'asian' ? 0x3374af : wood);
  }
  if (k === 'podium' && i === 4) {
    p.rect(0, 0, 1, 1.95, iron);
    p.rect(0.08, 1.27, 0.84, 0.55, 0x2563a4);
    p.label('P', 1.32, 0.41, cream, 0.1);
  }
}

export function bay(g: Grocer, p: DetailPen, i: number, f: number, front: boolean, glass: number) {
  const { key: k, trim, wall, w, doors } = g;
  const door = doors.includes(i);
  const timber = ['cedar', 'general', 'timber', 'organic'].includes(k);
  const box = ['supercenter', 'discount', 'club', 'dollar'].includes(k);
  p.rect(0, 0, 1, 2.35, wall);
  if (timber || box) {
    for (let j = 0; j < 6; j++) {
      if (k === 'cedar' || k === 'general') p.rect(0, j * 0.37, 1, 0.055, shade(wall, 0.68));
      else p.rect(j / 6, 0, 0.024, 2.35, shade(wall, 0.84));
    }
  }
  if (f) {
    const wide = k === 'podium';
    p.rect(wide ? 0.025 : 0.16, 0.35, wide ? 0.95 : 0.68, 1.79, wide ? iron : cream);
    p.rect(wide ? 0.06 : 0.2, 0.46, wide ? 0.88 : 0.6, 1.58, glass);
    p.rect(0.475, 0.46, 0.05, 1.58, steel);
    p.box(0, 0, 0.22, 1, 0.18, 0.12, wide ? steel : cream);
    if (!wide && i % 2) p.box(0.2, 0, 0.35, 0.56, 0.4, 0.43, steel);
    return true;
  }
  p.box(0, 0, 1.92, 1, 0.14, 0.43, trim);
  if (box) p.rect(0, 1.91, 1, 0.09, k === 'discount' ? gold : cream, 0.16);
  if (!front) {
    services(g, p, i);
    if (k === 'independent') market(p, i, false);
    return true;
  }
  const tire = k === 'club' && i >= w - 4;
  if (tire || (k === 'club' && Math.abs(i - g.entry) <= 1)) {
    p.rect(0.02, 0, 0.96, 1.9, iron);
    for (let j = 0; j < (tire ? 9 : 3); j++) p.rect(0.07, 1.72 - j * 0.19, 0.86, 0.165, steel);
    if (tire) p.box(0.06, 0.1, 0, 0.12, 0.16, 0.65, gold);
  } else if (!box || door || doors.some((x) => Math.abs(x - i) === 1)) {
    const z = door ? 0.04 : 0.32;
    p.rect(0.02, z, 0.96, 1.91 - z, k === 'cedar' ? cream : iron);
    p.rect(0.09, z + 0.08, 0.82, 1.72 - z, glass);
    p.poly(
      [
        [0.1, 1.2],
        [0.78, 1.77],
        [0.91, 1.77],
        [0.91, 1.56],
        [0.36, 1.06],
      ],
      0x91babe,
      0.08,
    );
    p.rect(0.477, z, 0.046, 1.87 - z, cream, 0.09);
    p.rect(0.04, 1.42, 0.92, 0.05, cream, 0.09);
    if (door) p.box(0.32, 0.1, 0.85, 0.36, 0.09, 0.07, gold);
    if (k === 'carniceria' && !door)
      for (let j = 0; j < 5; j++) p.rect(0.1 + j * 0.18, 0.3, 0.038, 1.55, iron, 0.12);
    if (k === 'hall' || k === 'mission')
      for (let j = 0; j <= 10; j++)
        p.box(
          0.45 + 0.43 * Math.cos(j * 0.314),
          0.05,
          1.36 + 0.39 * Math.sin(j * 0.314),
          0.12,
          0.21,
          0.16,
          cream,
        );
  }
  if (k === 'hall') {
    stall(p, i);
    return true;
  }
  const porch = ['timber', 'cedar', 'general', 'mansard', 'regional', 'googie'].includes(k);
  const striped = ['bodega', 'hall', 'carniceria'].includes(k);
  if (porch || striped || ['mission', 'eifs', 'asian'].includes(k) || door) {
    const depth = porch ? 1.31 : 0.77;
    for (let j = 0; j < 4; j++)
      p.box(j * 0.25, 0, 1.76, 0.25, depth, 0.15, striped && j % 2 ? cream : k === 'googie' ? cream : trim);
    if (porch && i % 2 === 0 && !door) {
      p.box(0.04, depth - 0.18, 0, 0.15, 0.16, 1.8, timber ? wood : cream);
      p.box(0, depth - 0.23, 0, 0.24, 0.26, 0.48, 0x918778);
    }
  }
  if (k === 'mission') p.box(0.35, 0.14, 2.09, 0.26, 0.47, 0.22, wood);
  if (k === 'podium') for (let j = 0; j < 4; j++) p.rect(0, 1.96 + j * 0.095, 1, 0.04, steel, 0.16);

  if (k === 'bodega') p.box(0, 0.15, 1.62, 1, 0.23, 0.19, steel);
  if (k === 'asian' && (i === 2 || i === 3)) {
    // Hand-lettered 大 and 米 on red tile.
    p.rect(0, 0.86, 1, 0.92, red, 0.24);
    p.rect(0.14, 1.28, 0.72, 0.08, cream, 0.26);
    p.poly(
      [
        [0.46, 1.69],
        [0.54, 1.69],
        [0.54, 1.32],
        [0.22, 0.99],
        [0.13, 0.99],
        [0.46, 1.36],
      ],
      cream,
      0.26,
    );
    p.poly(
      [
        [0.5, 1.36],
        [0.86, 1],
        [0.76, 1],
        [0.46, 1.27],
      ],
      cream,
      0.26,
    );
    if (i === 3) {
      p.rect(0.46, 0.93, 0.08, 0.74, cream, 0.27);
      for (const u of [0.23, 0.66]) p.rect(u, 1.47, 0.09, 0.15, cream, 0.27);
    }
  }
  if (k === 'independent') market(p, i, true);
  if (door) return true;
  if (k === 'coop' && i === 1) {
    p.box(0.03, 0.06, 0.42, 0.94, 0.25, 1.19, wood);
    for (let n = 0; n < 9; n++)
      p.rect(
        0.13 + (n % 3) * 0.25,
        0.56 + Math.floor(n / 3) * 0.32,
        0.19,
        0.24,
        [cream, gold, steel][n % 3]!,
        0.33,
      );
    p.box(0.14, 1.08, 0, 0.65, 0.37, 0.83, wood);
    p.rect(0.21, 0.16, 0.53, 0.59, iron, 1.46);
    for (let j = 0; j < 3; j++) p.rect(0.3, 0.3 + j * 0.13, 0.34, 0.035, cream, 1.47);
  }
  if (k === 'general' && i === 1) {
    p.box(0.05, 0.33, 0.39, 0.91, 0.33, 0.11, wood);
    for (const u of [0.1, 0.8]) p.box(u, 0.38, 0, 0.09, 0.13, 0.4, iron);
  }
  if (k === 'carniceria' && i === 1) {
    p.box(0, 0.99, 0.18, 1, 0.62, 0.68, gold);
    p.box(-0.08, 0.94, 0.86, 1.16, 0.71, 0.08, steel);
    for (const u of [0.08, 0.77]) p.box(u, 1.6, 0, 0.18, 0.08, 0.29, iron);
  }
  if ((k === 'supercenter' && i === 1) || (k === 'club' && i === w - 6)) {
    p.box(0.45, 3.48, 0, 0.1, 0.1, 3.94, iron);
    p.box(-0.16, 3.44, 3.86, 1.31, 0.18, 0.09, steel);
    for (const u of [-0.27, 0.9]) p.box(u, 3.32, 3.78, 0.39, 0.41, 0.14, cream);
  }
  if ((k === 'supercenter' && i % 5 === 2) || (k === 'podium' && i % 2 === 0))
    p.box(0.38, 1.19, 0, 0.18, 0.19, 0.71, k === 'podium' ? steel : gold);
  if (k === 'mission' && i === 1) {
    p.box(-0.1, 2.36, 0, 1.2, 1, 0.24, wood);
    p.box(0.34, 2.66, 0.24, 0.19, 0.21, 1.26, green);
    p.box(0.08, 2.68, 0.69, 0.71, 0.16, 0.18, green);
    for (const u of [0.08, 0.63]) p.box(u, 2.68, 0.84, 0.16, 0.17, 0.28, green);
  }
  if (
    (k === 'dollar' && i === 1) ||
    (k === 'supercenter' && i === w - 7) ||
    (k === 'general' && i === w - 1)
  ) {
    p.box(0.05, 0.06, 0, 0.89, 0.61, 1.07, steel);
    for (let j = 0; j < 5; j++) p.rect(0.12 + j * 0.16, 0.08, 0.05, 0.93, iron, 0.68);
    p.rect(0.06, 0.41, 0.88, 0.21, red, 0.69);
  }

  if (['hall', 'cedar', 'bodega', 'coop', 'asian', 'carniceria', 'eifs'].includes(k) && i % 2 === 0)
    produce(p);
  if (k === 'bodega' || k === 'general' || k === 'coop' || k === 'carniceria') {
    p.rect(0.1, 1.04, 0.76, 0.54, i % 2 ? red : green, 0.14);
    p.label(
      k === 'general' ? 'POP' : k === 'coop' ? 'BUY' : k === 'bodega' ? 'ICE' : 'SOL',
      1.16,
      0.27,
      cream,
      0.16,
    );
  }
  if (k === 'organic' || k === 'timber' || k === 'mission' || k === 'podium') {
    if (i % 3 === 0) {
      p.box(0.04, 0.25, 0, 0.92, 0.51, 0.41, k === 'mission' ? 0xc45831 : wood);
      for (let j = 0; j < 4; j++)
        p.box(0.12 + 0.19 * j, 0.31, 0.4, 0.17, 0.31, 0.32 + (j % 3) * 0.24, j % 2 ? green : 0x356236);
    } else if (k === 'organic' || k === 'podium')
      for (let j = 0; j < 2; j++) {
        p.box(0.22 + 0.43 * j, 0.21, 0, 0.05, 0.06, 0.66, steel);
        p.box(0.22 + 0.43 * j, 0.73, 0, 0.05, 0.06, 0.66, steel);
        p.box(0.22 + 0.43 * j, 0.21, 0.65, 0.05, 0.58, 0.05, steel);
      }
  }
  if (k === 'supercenter' && i >= w - 4) {
    p.box(0, 0.3, 0, 1, 1.74, 0.42, green);
    for (let j = 0; j < 3; j++) p.box(0.1, 0.38 + j * 0.5, 0.42, 0.76, 0.41, 0.23, wood);
    for (let j = 0; j < 6; j++) p.box(j / 6, 2, 0, 0.036, 0.05, 1.65, steel);
    p.box(0, 2, 1.63, 1, 0.06, 0.07, iron);
  }
  if (k === 'club' && i === 1) {
    for (const u of [0, 2.5]) {
      p.box(u, 2.58, 0, 0.17, 0.17, 1.97, steel);
      p.box(u - 0.16, 2.49, 0, 0.5, 0.45, 0.93, red);
      p.rect(u - 0.09, 0.51, 0.36, 0.31, iron, 2.96);
    }
    p.box(-0.6, 1.7, 1.97, 4, 2.17, 0.29, red);
    p.rect(-0.6, 2.01, 4, 0.08, cream, 3.88);
  }
  if ((k === 'regional' || k === 'organic') && i === 1) {
    p.box(0.3, 1.5, 0, 0.15, 0.16, 1.62, iron);
    p.box(-0.21, 1.24, 0.58, 1.2, 0.69, 0.11, wood);
    p.box(-0.41, 0.93, 1.56, 1.6, 1.33, 0.13, red);
    p.box(-0.09, 1.16, 1.69, 0.95, 0.81, 0.15, gold);
  }
  if (k === 'regional' && i >= w - 4) {
    p.box(0, 0.97, 1.65, 1, 2.35, 0.19, trim);
    p.box(0.08, 3, 0, 0.09, 0.1, 1.71, iron);
    p.box(0, 3, 1, 0.44, 0.12, 0.45, trim);
    p.label(String(w - i), 1.05, 0.32, cream, 3.14);
  }
  if ((k === 'googie' || k === 'dollar') && i === w - 1) {
    p.box(0.37, 1.35, 0, 0.14, 0.18, 3.8, steel);
    p.poly(
      [
        [-0.68, 3.41],
        [1.55, 4.18],
        [1.21, 3.09],
        [-0.42, 2.89],
      ],
      k === 'googie' ? red : gold,
      1.61,
    );
    p.label(g.sign, 3.27, 0.47, k === 'googie' ? cream : iron, 1.63);
  }
  if (
    ['dollar', 'general', 'mansard', 'independent', 'supercenter', 'discount', 'googie'].includes(k) &&
    i === 0
  ) {
    p.box(0.05, 0.14, 0, 0.91, 0.58, 1.12, cream);
    p.label('ICE', 0.54, 0.34, 0x285291, 0.74);
  }
  if ((k === 'mansard' && i === 2) || (k === 'dollar' && i === w - 2) || (k === 'independent' && i === 1)) {
    p.box(0.05, 0.08, 0, 0.79, 0.54, 1.31, red);
    p.rect(0.15, 0.64, 0.54, 0.46, iron, 0.63);
  }
  if (
    [
      'club',
      'supercenter',
      'discount',
      'asian',
      'mansard',
      'googie',
      'timber',
      'eifs',
      'independent',
    ].includes(k) &&
    (i === w - 5 || (['supercenter', 'club', 'asian'].includes(k) && (i === 3 || i === w - 9)))
  ) {
    const y = k === 'discount' ? 0.26 : 1.58;
    for (const u of [0, 1.14]) {
      for (const v of [y, y + 1.45]) p.box(u, v, 0, 0.07, 0.07, 0.63, steel);
      p.box(u, y, 0.63, 0.07, 1.54, 0.07, steel);
    }
    for (let j = 0; j < 4; j++) p.box(0.22, y + j * 0.25, 0.18, 0.72, 0.42, 0.36, j % 2 ? steel : iron);
  }
  return true;
}

export function grounds(root: Container, t: Town, snow: boolean) {
  if (!t.yard) return; // Town lots already have terrain-fitted approaches.
  let g: Graphics | undefined;
  for (const b of t.buildings) {
    if (!b.archetypeId.startsWith('grocer-')) continue;
    g ??= root.addChild(new Graphics());
    const k = b.archetypeId.slice(7),
      w = b.w * b.cellSize,
      y = b.y + b.d * b.cellSize;
    const walk = ['hall', 'bodega', 'podium', 'coop'].includes(k);
    const gravel = ['general', 'cedar', 'mission'].includes(k);
    const opacity = snow ? 0.36 : 1;
    drawGroundPoly(g, b.x, y, w, 4.9, walk ? 0xaba89a : gravel ? 0xbc9f7d : 0x51575a, opacity);
    drawGroundPoly(g, b.x, y, w, 1.36, k === 'general' ? wood : 0xc4beb0, opacity);
    if (walk || gravel) continue;
    for (let u = 0.31; u < w - 1.2; u += 2.23) {
      const x = b.x + u,
        dx = k === 'independent' ? 1 : 0;
      drawWorldPoly(
        g,
        [
          { x, y: y + 1.66, z: 0 },
          { x: x + 0.08, y: y + 1.66, z: 0 },
          { x: x + 0.08 + dx, y: y + 4.74, z: 0 },
          { x: x + dx, y: y + 4.74, z: 0 },
        ],
        cream,
        opacity,
      );
    }
  }
}
