import type { Graphics } from 'pixi.js';
import { FLOOR_Z } from '../../game/constants';
import type { Building } from '../../structure/types';
import { Masonry } from '../../world/cityPlans/districtStone';
import { depthKey } from '../../world/iso';
import type { Town } from '../../world/town';
import { shade } from '../palette';
import { Exterior } from './exterior';
import { drawGatehouse, gateRole } from './gatehouse';
import { residence } from './residences';
import { house, wing, gate, coach, utility } from './style';

const gold = 0xf6c56a;
const iron = 0x253a3c;

// Recessed openings behind a second, open frontage. Each bay spans two
// piers, with a shadow line beneath the spandrel and a continuous balcony.
function gallery(e: Exterior, x: number, y: number, w: number, z: number, n: number, levels: number, east = false) {
  const { m, p, timber, tile } = e;
  const pen = m.panel(x, y, z, w, east);
  const run = w / n,
    d = timber ? 0.96 : 0.85;
  const rail = timber ? p.frame : tile || p.form === 'creole' ? iron : p.trim;
  const column = timber ? p.frame : p.trim;
  for (let i = 0; i < levels; i++) {
    const h = i * FLOOR_Z;
    pen.box(-0.09, 0, h, w + 0.18, d + 0.25, 0.15, column);
    for (let j = 0; j < n; j++) {
      const a = run * j;
      const center = a + run * 0.5;
      const entry = !east && j === Math.floor(n / 2) && !i;
      const ironwork = p.form === 'creole';
      const wall = timber ? 0x67422d : p.frame;
      const shadeColor = timber ? 0x443428 : tile ? 0x82472f : 0x344950;
      if (tile) {
        e.arch(pen, a + 0.07, h + 0.14, run - 0.14, 2.1, shadeColor, d);
        e.arch(pen, a + 0.17, h + 0.15, run - 0.34, 1.97, 0x47332e, d + 0.01);
      } else {
        pen.rect(a, h + 0.14, run, 2.04, shadeColor, d);
      }
      const u = run * 0.48;
      pen.rect(center - u / 2, h + 0.17, u, 1.44, entry ? wall : 0x304149, d + 0.03);
      for (const k of [-1, 1]) {
        pen.rect(
          center - u * 0.195 * k - u * 0.15,
          h + 0.6,
          u * 0.3,
          0.91,
          entry ? gold : (i + j) % 4 === 0 ? 0xe9ac63 : 0x628c99,
          d + 0.04,
        );
        pen.rect(center - u * 0.195 * k - u * 0.15, h + 0.6, u * 0.3, 0.42, entry ? 0xc3884a : 0x3b5965, d + 0.05);
      }
      if (!e.far && (ironwork || (j % 2 === 0 && i === 1))) {
        pen.box(center - 0.34, d + 0.13, h + 0.43, 0.68, 0.18, 0.15, 0x805039);
        for (let k = 0; k < 6; k++)
          pen.box(
            center - 0.39 + k * 0.13,
            d + 0.16,
            h + 0.59 + 0.045 * (k % 2),
            0.14,
            0.15,
            0.1,
            k % 3 === 1 ? p.bloom : 0x64813b,
          );
      }
      if (tile) {
        // Arch soffit and tiled keystone.
        const r = run / 2 - 0.09;
        for (let k = 0; k < 10; k++) {
          const edge = (j: number, drop: number) => {
            const t = (j * Math.PI) / 10;
            return [a + run / 2 - r * Math.cos(t), h + 1.46 + Math.sin(t) * 0.73 + drop];
          };
          pen.poly(
            [edge(k, 0), edge(k + 1, 0), [edge(k + 1, 0)[0], h + 2.37], [edge(k, 0)[0], h + 2.37]],
            p.wall,
            d + 0.07,
          );
          pen.poly([edge(k, 0), edge(k + 1, 0), edge(k + 1, 0.11), edge(k, 0.11)], p.trim, d + 0.09);
        }
        pen.box(a + run / 2 - 0.09, d + 0.09, h + 2.12, 0.18, 0.06, 0.21, p.trim);
      }
      if (i > 0) {
        pen.box(a, d, h + 0.73, run, 0.1, 0.09, rail);
        if (!e.far)
          for (let k = 0; k < 9; k++) pen.rect(a + (run * (k + 0.5)) / 9, h + 0.14, 0.045, 0.6, rail, d + 0.045);
      }
    }
    for (let j = 0; j <= n; j++) {
      const u = run * j;
      pen.box(u - 0.12, d - 0.12, h + 0.12, 0.24, 0.24, 2.18, column);
      if (timber) pen.rect(u - 0.075, h + 0.13, 0.072, 2, 0xb77641, d + 0.13);
      if (!i && j % 2 === 1) {
        pen.box(u - 0.085, d + 0.11, h + 1.48, 0.17, 0.17, 0.28, gold);
        pen.box(u - 0.12, d + 0.12, h + 1.76, 0.24, 0.2, 0.07, iron);
      }
      pen.box(u - 0.17, d - 0.17, h + 0.1, 0.34, 0.34, timber && !i ? 0.69 : 0.26, timber ? 0xb3a28a : column);
      pen.box(u - 0.17, d - 0.17, h + 2.05, 0.34, 0.35, 0.16, column);
      if (timber)
        for (const s of [-1, 1]) {
          if ((j === 0 && s < 0) || (j === n && s > 0)) continue;
          pen.poly(
            [
              [u, h + 1.57],
              [u + s * 0.62, h + 2.22],
              [u + s * 0.44, h + 2.22],
              [u, h + 1.8],
            ],
            p.frame,
            d + 0.1,
          );
        }
    }
    pen.box(-0.14, 0, h + 2.22, w + 0.28, d + 0.28, 0.17, column);
    pen.rect(-0.14, h + 2.22, w + 0.28, 0.072, timber ? p.trim : p.frame, d + 0.29);
  }
}

// Set one or more roof volumes over the original occupied floors. The
// broken-state painter still owns every real wall cell and roof section.
function lodge(e: Exterior, w: number, d: number, h: number) {
  const { m, p } = e;
  const cedar = p.form === 'cedar';
  const bay = w * 0.43;
  e.facade(0, 0, w, d, 0, 3, 7, 6);
  gallery(e, 0, d, w, 0, 6, 2);
  gallery(e, w, 0, d, 0, 5, 1, true);
  // A deck overlooking the grounds wraps the side of the great room.
  const deck = m.panel(w, 0, FLOOR_Z, d, true);
  for (let i = 0; i < 6; i++) deck.box((i * d) / 5 - 0.08, 1.01, 0, 0.16, 0.17, 0.94, p.frame);
  for (let i = 0; i < 25; i++) deck.box(((i + 0.5) * d) / 25 - 0.03, 1.08, 0, 0.06, 0.06, 0.71, p.wall);
  deck.box(-0.11, 1, 0.72, d + 0.22, 0.21, 0.12, p.trim);
  e.roof(0, 0, w, d, h, cedar ? 2.05 : 3.15, cedar, 0.54);
  // The great hall projects into the court, between paired stone hearths.
  const start = (w - bay) / 2,
    s = d + 1.22;
  m.box(start, d + 0.15, bay, 1.05, 0, h, p.frame);
  const front = m.panel(start, s, 0, bay);
  for (let i = 0; i < 4; i++) {
    const a = (i * bay) / 4;
    front.rect(a + 0.06, 2.41, bay / 4 - 0.12, h - 2.58, i === 2 ? 0x98c7ce : 0x548797);
    front.rect(a + 0.06, 2.41, bay / 4 - 0.12, 1.6, 0x334f59);
    front.rect(a + 0.07, 4.04, bay / 4 - 0.14, 0.12, 0xb1ccc6);
    front.rect(a, 0, 0.08, h, p.frame);
  }
  for (const z of [2.32, 4.64, 6.81]) front.box(0, 0.06, z, bay, 0.12, 0.17, p.frame);
  e.panel(front, bay / 2 - 0.75, 0.35, 1.5, 1.85, 0, 0);
  for (const u of [0.08, bay - 0.33]) {
    front.box(u, 0.06, 0, 0.25, 0.3, h, p.frame);
    front.box(u - 0.12, 0.08, 0, 0.49, 0.5, 1.26, 0xbdac8c);
    front.box(u - 0.035, 0.39, 1.61, 0.31, 0.19, 0.39, gold);
    front.box(u - 0.08, 0.38, 2, 0.4, 0.21, 0.08, iron);
  }
  for (const k of [0, w - 2.36]) {
    e.gable(k, d - 2.5, 2.36, 3.22, h, cedar ? 1.22 : 1.74, true);
    e.stack(k + 0.78, d * 0.44, h + 1.5, cedar ? 2.24 : 3.42);
  }
  e.gable(start - 0.18, d - 4, bay + 0.36, 5.82, h, cedar ? 2.55 : 3.68, true);
  m.stairs(start - 0.21, s + 0.08, bay + 0.42, 0.34, 4);
  m.box(start - 0.21, s, 0.44, 0.63, 0.36, 0.5, 0x8a7e6a);
  m.box(start + bay - 0.21, s, 0.44, 0.63, 0.36, 0.5, 0x8a7e6a);
  // Entrance canopy below the tall bank of glass.
  e.gable(start - 0.12, s - 0.1, bay + 0.24, 0.87, 2.65, 1.12, true);
}

function hacienda(e: Exterior, w: number, d: number, h: number) {
  const { m, p } = e;
  const riviera = p.form === 'riviera';
  e.facade(0, 0, w, d, 0, 3, 5, 5);
  gallery(e, w, 0, d, 0, 4, 2, true);
  gallery(e, 0, d, w, 0, 5, 2);
  m.stairs(w / 2 - 1.62, d + 1.1, 3.24, 0.24, 3);
  e.roof(0, 0, w, d, h, 1.75, true, 0.4);
  // Low side galleries flank the deeper central loggia.
  e.roof(-0.12, d - 0.06, w + 0.24, 1.34, 4.93, 0.43, true, 0.15);
  e.roof(w - 0.06, -0.18, 1.26, d + 0.43, 4.91, 0.37, true, 0.14);
  const width = riviera ? 2.23 : 2.58;
  const tower = (x: number, base: number) => {
    const y = d - width + 0.25;
    m.box(x, y, width, width, h - 0.23, base - h + 0.52, p.wall);
    // The belfry has open recesses in place of domestic window bays.
    m.box(x, y, width, width, base, FLOOR_Z, p.wall);
    m.box(x - 0.05, y - 0.05, width + 0.1, width + 0.1, base + 0.08, 0.16, p.trim);
    const top = base + FLOOR_Z;
    for (const east of [false, true]) {
      const face = m.panel(x + (east ? width : 0), y + (east ? 0 : width), base, width, east);
      for (const j of [0.25, 0.75]) {
        const u = j * width;
        e.arch(face, u - 0.45, 0.29, 0.9, 1.57, p.trim, 0.03);
        e.arch(face, u - 0.34, 0.29, 0.68, 1.43, 0x462d23, 0.04);
        face.rect(u - 0.034, 1, 0.068, 0.59, iron, 0.05);
        face.poly(
          [
            [u - 0.095, 1.22],
            [u + 0.095, 1.22],
            [u + 0.17, 0.91],
            [u - 0.17, 0.91],
          ],
          gold,
          0.06,
        );
      }
      face.box(-0.08, 0.09, 1.98, width + 0.16, 0.22, 0.12, p.trim);
    }
    if (riviera) {
      m.box(x - 0.07, y - 0.07, width + 0.14, width + 0.14, top - 0.1, 0.2, p.trim);
      m.dome(x + width / 2, y + width / 2, top + 0.08, width * 0.46, 0x4f9597, 1.12);
      m.cylinder(x + width / 2, y + width / 2, top + 1.18, 0.055, 0.66, gold, 8);
    } else {
      e.roof(x, y, width, width, top + 0.16, 1.14, true, 0.27);
      m.cylinder(x + width / 2, y + width / 2, top + 1.25, 0.085, 0.42, gold);
    }
  };
  if (riviera) tower(0.04, h + 0.12);
  tower(w - width + (riviera ? 0 : 0.22), h + 0.81);
  if (!riviera) e.stack(1.04, 1.27, h + 0.69, 1.65);
}

function layered(e: Exterior, w: number, d: number, h: number) {
  const { m, p } = e;
  const adobe = p.form === 'pueblo',
    prairie = p.form === 'prairie';
  for (let j = 0; j < 3; j++) {
    const z = j * FLOOR_Z,
      step = adobe ? 0.48 * j : 0,
      x = step,
      y = step;
    const W = w - step * 2,
      D = d - step * 2;
    e.facade(x, y, W, D, z, 1, adobe ? 5 : 7, adobe ? 5 : 6, !j);
    if (adobe) {
      m.box(x - 0.08, y - 0.08, W + 0.16, D + 0.16, z + 2.14, 0.49, p.wall);
      m.box(x + 0.17, y + 0.17, W - 0.34, D - 0.34, z + 2.63, 0.015, e.snow ? e.cover : shade(p.wall, 0.73));
      for (let i = 0; i < 10; i++) {
        m.box(x + (i * W) / 10 + 0.21, y + D, 0.12, 0.44, z + 2.04, 0.14, 0x553120);
        m.box(x + W, y + (i * D) / 10 + 0.21, 0.4, 0.14, z + 2.04, 0.14, 0x553120);
      }
    } else {
      const q = prairie ? 0.51 : 0.73;
      m.box(-q, -q, W + 2 * q, D + 2 * q, z + 2.1, 0.23, p.frame);
      m.box(-q, -q, W + 2 * q, D + 2 * q, z + 2.33, 0.095, e.snow ? e.cover : p.trim);
      if (!prairie && j === 1) {
        for (let i = 0; i < 5; i++) m.box(0.16 + 0.2 * i, D, 0.08, 0.68, z + 0.09, 2.13, 0xba8455);
        m.box(W - 1.75, D + 0.32, 1.87, 0.36, z + 0.1, 0.28, p.trim);
        for (let k = 0; k < 10; k++) m.box(W - 1.69 + 0.17 * k, D + 0.34, 0.13, 0.29, z + 0.4, 0.18, 0x688744);
      }
    }
  }
  m.stairs(w / 2 - 1.57, d + 0.02, 3.14, 0.28, 3);
  if (adobe) {
    gallery(e, 0, d, w, 0, 5, 1);
    e.stack(w - 2.3, 1, h, 1.19);
    m.box(0.72, 1, 2.5, 2.3, h, 0.85, p.wall);
  } else if (prairie) {
    e.roof(0, 0, w, d, h + 0.05, 1.3, true, 0.83);
    e.facade(w * 0.19, d * 0.28, w * 0.62, d * 0.44, h + 0.59, 1, 6, 4, false);
    e.roof(w * 0.19, d * 0.28, w * 0.62, d * 0.44, h + 3, 0.65, true, 0.49);
  } else {
    m.box(0.7, 1, w - 1.4, d - 2, h, 0.24, e.cover);
    for (let i = 0; i < 7; i++) m.box(0.91 + i * 0.44, 1.22, 0.16, 3.74, h + 0.24, 0.14, 0x966540);
    m.box(w - 2.1, 0.44, 1.05, 2.16, h, 0.9, p.trim);
  }
}

function traditional(e: Exterior, w: number, d: number, floors: number) {
  const { m, p } = e;
  const h = floors * FLOOR_Z;
  const lanai = p.form === 'lanai',
    shingle = p.form === 'shingle',
    manor = p.form === 'manor';
  const balcony = lanai || p.form === 'gallery' || p.form === 'creole' || shingle;
  e.facade(0, 0, w, d, 0, floors, lanai ? 9 : 5, lanai ? 7 : 5);
  if (balcony) {
    gallery(e, w, 0, d, 0, lanai ? 6 : 5, lanai ? 2 : 1, true);
    gallery(e, 0, d, w, 0, lanai ? 9 : 5, 2);
    if (!lanai) e.roof(-0.16, d, w + 0.32, 1.21, 4.91, 0.37, true, 0.14);
    m.stairs(w / 2 - 1.55, d + 1.03, 3.1, 0.28, 3);
  }
  const extra = lanai ? 1.08 : 0;
  e.roof(-extra, -extra, w + 2 * extra, d + 2 * extra, h + 0.16, lanai ? 1.94 : manor ? 3.12 : 2.27, true, 0.34);
  if (lanai) {
    m.stairs(w * 0.36, d + 1.02, w * 0.28, 0.36, 4);
    e.gable(w * 0.365, d - 1.28, w * 0.27, 2.87, h + 0.08, 0.96, false);
    m.box(w / 2 - 1, d / 2 - 0.94, 2, 1.88, h + 1.06, 1.26, p.trim);
    for (const east of [false, true]) {
      const face = m.panel(w / 2 - 1 + (east ? 2 : 0), d / 2 + (east ? -0.94 : 0.94), h + 1.45, 2, east);
      for (let i = 0; i < 4; i++) face.rect(0.12 + i * 0.48, 0, 0.33, 0.8, p.frame);
    }
    e.roof(w / 2 - 1, d / 2 - 0.94, 2, 1.88, h + 2.4, 0.77, true, 0.35);
    return;
  }
  if (manor || shingle) {
    for (const x of [0, w - 2.43]) e.gable(x, d - 2.75, 2.43, 3.08, h, 1.86, false);
    e.gable(w * 0.329, d - 3.8, w * 0.342, 4.15, h, 2.19, shingle);
  } else {
    for (const x of [1.07, w * 0.5 - 0.55, w - 2.17]) {
      m.box(x, d - 1.15, 1.1, 1, h + 0.05, 0.96, p.trim);
      e.panel(m.panel(x, d - 0.15, h, 1.1), 0.23, 0.18, 0.64, 0.72, 1, 1, false);
      e.gable(x - 0.04, d - 1.73, 1.18, 1.76, h + 1.02, 0.59, false);
    }
  }
  if (!balcony || p.form === 'gallery') {
    const a = p.form === 'gallery' ? 0.12 : w * 0.23;
    m.stairs(a - 0.24, d, w - 2 * a + 0.48, 0.48, 5);
    m.portico(a, d, 0.46, w - 2 * a, p.form === 'gallery' ? h - 0.52 : 4.24, p.form === 'gallery' ? 6 : 4);
  }
  if (p.form === 'creole') gallery(e, 0, d, w, 2 * FLOOR_Z, 5, 1);
  for (const x of [0.53, w - 1.32]) e.stack(x, d * 0.41, h + 0.39, 2.55);
}

// Existing six-floor capitols retain their stepped chamber, tower and
// lantern silhouette. The tower starts at (2,1) on the eight-cell plan.
function statehouse(e: Exterior, w: number, d: number) {
  const { m, p } = e,
    cs = w / 8;
  const civic = e.classical || p.form === 'shingle';
  e.facade(0, 0, w, d, 0, 2, 7, 6);
  if (civic) {
    m.stairs(w * 0.18, d, w * 0.64, 0.47, 5);
    m.portico(w * 0.2, d, 0.44, w * 0.6, 4.2, 6);
  } else if (e.timber || e.tile) gallery(e, 0, d, w, 0, 5, 2);
  else m.stairs(0.6, d, w - 1.2, 0.42, 5);
  const z = 2 * FLOOR_Z;
  m.box(-0.31, -0.31, w + 0.62, d + 0.62, z - 0.17, 0.27, p.trim);
  m.box(-0.17, -0.17, w + 0.34, d + 0.34, z + 0.1, 0.13, e.cover);
  if (!civic && p.form !== 'modern') e.roof(0, d - 1.65, w, 1.88, z + 0.22, 0.58, true, 0.34);
  const x = 2 * cs,
    y = cs,
    t = 4 * cs;
  e.facade(x, y, t, t, z + 0.18, 3, 4, 4, false);
  for (const east of [false, true]) {
    const pen = m.panel(x + (east ? t : 0), y + (east ? 0 : t), z + 0.2, t, east);
    for (let j = 0; j <= 4; j++) pen.box((t * j) / 4 - 0.085, 0.13, 0, 0.17, 0.19, 6.95, e.timber ? p.frame : p.trim);
  }
  const top = 5 * FLOOR_Z;
  m.box(x - 0.25, y - 0.25, t + 0.5, t + 0.5, top - 0.21, 0.43, p.trim);
  m.box(x - 0.32, y - 0.32, t + 0.64, t + 0.64, top + 0.22, 0.16, e.cover);
  const cx = w / 2,
    cy = y + 2 * cs;
  if (civic) {
    const roof = p.form === 'federal' ? 0x619789 : p.roof;
    m.cylinder(cx, cy, top + 0.37, 1.47, 1.22, 0x47646b, 16);
    for (let i = 0; i < 12; i++) {
      const angle = (Math.PI * 2 * i) / 12;
      m.column(cx + 1.46 * Math.cos(angle), cy + 1.46 * Math.sin(angle), top + 0.36, 0.107, 1.25, p.trim);
    }
    m.cylinder(cx, cy, top + 1.6, 1.65, 0.21, p.trim, 20);
    m.dome(cx, cy, top + 1.81, 1.64, e.snow ? e.cover : roof, 1.08);
    m.cylinder(cx, cy, top + 3.53, 0.12, 0.56, gold, 10);
  } else {
    e.facade(3 * cs, 2 * cs, 2 * cs, 2 * cs, top + 0.35, 1, 2, 2, false);
    if (p.form === 'modern')
      m.box(3 * cs - 0.44, 2 * cs - 0.44, 2 * cs + 0.88, 2 * cs + 0.88, top + 2.67, 0.27, p.trim);
    else e.roof(3 * cs, 2 * cs, 2 * cs, 2 * cs, top + 2.72, e.timber ? 2.17 : 1.06, true, 0.36);
  }
}

function pavilion(e: Exterior, b: Building, w: number, d: number) {
  const { m, p } = e,
    admin = b.archetypeId === wing,
    garage = b.archetypeId === coach;
  const level = admin ? 1 : b.floors,
    z = FLOOR_Z * level;
  e.facade(0, 0, w, d, 0, level, admin ? 5 : 3, admin ? 4 : 3, !garage);
  if (garage) {
    const pen = m.panel(0, d, 0, w);
    for (let i = 0; i < 2; i++) {
      const x = (i * w) / 2 + 0.32,
        width = w / 2 - 0.64;
      pen.box(x - 0.12, 0.14, 0, width + 0.24, 0.14, 2.08, p.trim);
      pen.rect(x, 0, width, 1.97, p.frame, 0.29);
      if (!e.far)
        for (let j = 0; j < 6; j++) {
          pen.rect(x + (j * width) / 6 + 0.04, 0.06, width / 6 - 0.08, 1.23, shade(p.frame, 1.34), 0.3);
          pen.rect(x + (j * width) / 6 + 0.04, 1.41, width / 6 - 0.08, 0.4, 0x8fa6aa, 0.3);
        }
    }
  } else m.stairs(w / 2 - 1, d, 2, 0.26, 3);
  if (admin) {
    const a = b.cellSize;
    if (e.tile || e.timber || p.form === 'gallery' || p.form === 'creole') gallery(e, 0, d, w, 0, 5, 1);
    else if (e.classical) m.portico(w / 2 - 1.73, d, 0.22, 3.46, 1.96, 4);
    m.box(-0.1, -0.1, w + 0.2, d + 0.2, z, 0.17, p.trim);
    if (e.timber) m.box(0.04, 0.04, w - 0.08, d - 0.08, z + 0.17, 0.04, shade(p.wall, 0.69));
    if (e.tile || e.timber) e.roof(0, d - 1.9, w, 3.03, z + 0.18, 0.82, true, 0.19);
    e.facade(a, 0, w - 2 * a, a * 3, z + 0.17, 1, 5, 3, false);
    if (p.form === 'modern' || p.form === 'pueblo') {
      m.box(a - 0.19, -0.22, w - 2 * a + 0.38, a * 3 + 0.44, z * 2 + 0.12, 0.24, p.trim);
      m.box(a + 0.14, 0.09, w - 2 * a - 0.28, a * 3 - 0.18, z * 2 + 0.36, 0.1, e.cover);
    } else {
      e.roof(a, 0, w - 2 * a, a * 3, z * 2 + 0.27, e.timber ? 1.93 : 1.22, !e.timber, 0.44);
      if (e.timber) e.gable(w / 2 - 1.3, 1.7, 2.6, 2.16, z * 2 + 0.27, 1.58, true);
    }
  } else if (p.form === 'modern' || p.form === 'pueblo' || b.archetypeId === utility) {
    m.box(-0.2, -0.2, w + 0.4, d + 0.4, z, 0.23, p.trim);
    m.box(0.08, 0.08, w - 0.16, d - 0.16, z + 0.23, 0.05, e.cover);
    if (b.archetypeId === utility)
      for (let i = 0; i < 5; i++)
        for (let j = 0; j < 5; j++)
          m.box(
            0.17 + (i * (w - 0.34)) / 5,
            0.17 + (j * (d - 0.34)) / 5,
            (w - 0.34) / 5 - 0.06,
            (d - 0.34) / 5 - 0.06,
            z + 0.29,
            0.045,
            e.snow ? e.cover : 0x355971,
          );
  } else {
    e.roof(0, 0, w, d, z + 0.1, e.timber ? 1.88 : 1.15, !garage);
    if (e.timber && !garage) e.gable(w / 2 - 1.04, d * 0.5, 2.08, d * 0.5 + 0.59, z + 0.1, 1.48, true);
  }
}

// A long return has a ridge running down the length of the court. At the
// near end the eaves fold back into a hip, with tile courses on both slopes.
function returnRoof(e: Exterior, w: number, d: number, z: number, rise: number) {
  const { m, cover, p } = e;
  const l = -0.32,
    r = w + 0.32,
    n = -0.24,
    s = d + 0.32,
    c = w / 2,
    h = z + rise;
  const tip = s - w * 0.44,
    back = n + w * 0.44;
  m.box(l, n, r - l, s - n, z - 0.18, 0.18, p.trim);
  m.face(shade(cover, 0.75), [l, n, z], [r, n, z], [c, back, h]);
  m.face(shade(cover, 1.1), [l, n, z], [c, back, h], [c, tip, h], [l, s, z]);
  m.face(shade(cover, 0.86), [r, n, z], [r, s, z], [c, tip, h], [c, back, h]);
  m.face(shade(cover, 1.19), [l, s, z], [r, s, z], [c, tip, h]);
  if (!e.far && !e.snow) {
    const count = Math.round((s - n) * (e.tile ? 3.4 : 1.4));
    for (let j = 1; j < count; j++) {
      const y = n + ((s - n) * j) / count;
      const t = Math.min(1, (y - n) / (back - n), (s - y) / (s - tip));
      const x = r + (c - r) * t;
      m.face(
        shade(cover, e.tile ? 1.24 : 0.67),
        [r, y, z],
        [r, y + 0.052, z],
        [x, y + 0.052, z + t * rise],
        [x, y, z + t * rise],
      );
    }
    if (e.tile)
      for (let j = 1; j < 11; j++) {
        const t = j / 11;
        m.face(shade(cover, 0.72), [l + (c - l) * t, s, z], [l + (c - l) * t + 0.04, s, z], [c, tip, h]);
        m.face(shade(cover, 1.4), [r - (r - c) * t, s, z], [r - (r - c) * t + 0.04, s, z], [c, tip, h]);
      }
  }
  m.box(c - 0.09, back, 0.18, tip - back, h - 0.07, 0.15, shade(cover, 1.3));
}

// Low links, inhabited end pavilions and garden galleries sit on their own
// slabs. Keep sightlines to the high central hall from the entrance.
function addition(e: Exterior, w: number, d: number, end: boolean, inside: boolean) {
  const { m, p, timber, tile } = e;
  const deep = d > w * 1.22,
    flat = p.form === 'pueblo' || p.form === 'modern';
  const nx = Math.max(2, Math.round(w / 1.48)),
    ny = Math.max(2, Math.round(d / 1.48));
  const loggia = tile || p.form === 'creole' || p.form === 'gallery';
  const z = FLOOR_Z + 0.17;
  e.facade(0, 0, w, d, 0, 1, nx, ny, false);
  if (loggia && (deep || w > 4.3)) {
    gallery(e, 0, d, w, 0, nx, 1);
    if (inside && deep) gallery(e, w, 0, d, 0, ny, 1, true);
  }
  const W = w + (inside && deep && loggia ? 1.07 : 0);
  const D = d + (loggia && (deep || w > 4.3) ? 1.04 : 0);
  if (flat) {
    const adobe = p.form === 'pueblo';
    const over = adobe ? 0.07 : 0.51;
    m.box(-over, -over, w + 2 * over, d + 2 * over, z - 0.19, 0.25, p.trim);
    m.box(0.14, 0.14, w - 0.28, d - 0.28, z + 0.05, 0.09, e.cover);
    if (adobe) {
      for (const x of [0, w - 0.18]) m.box(x, 0, 0.18, d, z + 0.07, 0.34, p.wall);
      m.box(0, d - 0.18, w, 0.18, z + 0.07, 0.34, p.wall);
      for (let i = 0; i < nx * 2; i++)
        m.box(((i + 0.38) * w) / (nx * 2) - 0.055, d, 0.13, 0.31, z - 0.42, 0.14, p.frame);
    } else {
      const a = Math.min(1.2, w * 0.34);
      for (let j = 0; j < ny; j++)
        m.box(
          w - a - 0.25,
          0.33 + (j * (d - 0.65)) / ny,
          a - 0.1,
          (d - 0.65) / ny - 0.09,
          z + 0.17,
          0.06,
          e.snow ? e.cover : 0x528698,
        );
    }
  } else if (timber || p.form === 'shingle') {
    if (deep) e.gable(-0.18, -0.22, w + 0.36, d + 0.55, z, 1.9, timber);
    else {
      e.roof(0, 0, w, d, z, 1.68, false, 0.41);
      if (w > 4.4) e.gable(w * 0.29, d * 0.4, w * 0.42, d * 0.6 + 0.48, z, 1.6, true);
    }
    if (w > 5.5) e.stack(w * 0.19, d * 0.44, z + 0.82, 1.83);
  } else if (D > W * 1.3) {
    returnRoof(e, W, D, z, tile ? 1.02 : 1.55);
    if (!tile && e.classical) e.gable(0.13, d - 1.42, w - 0.26, 1.88, z, 1.13, false);
  } else {
    const broad = p.form === 'prairie';
    e.roof(0, 0, W, D, z, broad ? 0.84 : tile ? 1.08 : 1.45, true, broad ? 0.65 : 0.33);
    if (end && e.classical && W > 3.3) e.gable(W * 0.16, D - 1.56, W * 0.68, 1.97, z, 1.27, false);
  }
  if (end && tile && deep) {
    // A small square belvedere at the end of an arcade.
    const u = w * 0.53 - 0.94,
      v = d - 2.3;
    e.facade(u, v, 1.88, 1.88, z + 0.22, 1, 2, 2, false);
    e.roof(u, v, 1.88, 1.88, z + 2.61, 0.89, true, 0.26);
  }
}

const washington = 'washington-place',
  capitol = 'granite-statehouse';
const members = new Set([house, wing, coach, gate, utility, capitol, washington]);

/** The landmark cache is used only while all cells and roof panels are intact.
 * On impact the normal sectional painters take over, including partial roofs. */
export function outfitEstate(t: Town) {
  const p = residence(t);
  if (!p) return;
  for (const b of t.buildings) {
    const id = b.archetypeId;
    if (!members.has(id)) continue;
    const w = b.w * b.cellSize,
      d = b.d * b.cellSize;
    const snow = t.groundCondition === 'snow';
    const duty = gateRole(t, b);
    const part = (far: boolean) => ({
      key: 'residence:' + b.id + (far ? ':far' : ''),
      version: t.regionId + ':' + snow,
      retain: true,
      depth: depthKey(b.x + w, b.y + d, 4),
      run: (g: Graphics) => {
        const site = b.campaignLandmark ? t.estatePlan : undefined;
        const main = site?.base ?? { x: 0, y: 0, w: b.w, d: b.d };
        const cs = b.cellSize;
        const drawBlock = (x: number, y: number) =>
          new Exterior(new Masonry(g, b.x + x * cs, b.y + y * cs), p, snow, far);
        const drawArms = (west: boolean) => {
          if (!site) return;
          for (const r of site.arms.filter((a) => west ? a.x < main.x : a.x >= main.x).sort((a, b) => a.x + a.y - b.x - b.y)) {
            addition(drawBlock(r.x, r.y), r.w * cs, r.d * cs, r.y + r.d >= main.y + main.d || r.x === 0, west);
          }
        };
        drawArms(true);
        const e = drawBlock(main.x, main.y),
          w = main.w * cs,
          d = main.d * cs;
        if (duty && t.regionId) drawGatehouse(e, duty, t.regionId.slice(3), w, d);
        else if (id === capitol) statehouse(e, w, d);
        else if (id === house || id === washington) {
          const h = b.floors * FLOOR_Z;
          if (e.timber) lodge(e, w, d, h);
          else if (e.tile) hacienda(e, w, d, h);
          else if (['modern', 'prairie', 'pueblo'].includes(p.form)) layered(e, w, d, h);
          else traditional(e, w, d, b.floors);
        } else pavilion(e, b, w, d);
        drawArms(false);
      },
    });
    b.placeRoofHeight = duty === 'lookout' ? 11.6 : id === house || id === capitol ? 5.45 : 3.5;
    b.placeModel = { ...part(false), distant: part(true) };
  }
}
