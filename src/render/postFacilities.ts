import type { Graphics } from 'pixi.js';
import { serviceMark } from './serviceMark';
import type { Facility, Operation, Site } from '../game/raidPlan';
import type { Building } from '../structure/types';
import { Masonry } from '../world/cityPlans/districtStone';
import { depthKey, worldToScreen } from '../world/iso';
import { shade } from './palette';
import { wallPen } from './boulevards';
import { FLOOR_Z } from '../game/constants';

export type Station = Facility | 'archive' | 'motor' | 'barracks' | 'stores' | 'gate' | 'shop' | 'intake';

const ink = 0x202f37,
  steel = 0x677b83,
  ivory = 0xefe7d2,
  brass = 0xfbc451,
  snow = 0xe5f6fb;
const finishes = [
  [0xb5ae8a, 0x546748, 0xefbc58], // warm brick and olive canvas
  [0xe7be8f, 0x99533a, 0xff7134],
  [0xb2cdd6, 0x446285, 0xfa613c],
  [0xbcaa8b, 0x574a40, 0xffb741],
  [0xd2dfe2, 0x416177, 0xd53641],
  [0xc4ae8d, 0x724536, 0xffbc4b],
  [0xc7d2bd, 0x325373, 0x58c3d5],
  [0x84a9c6, 0x26476c, 0xeb6046],
];

type Panel = ReturnType<Masonry['panel']>;
function glazing(p: Panel, x: number, z: number, w: number, h: number, n: number, warm: boolean) {
  p.rect(x, z, w, h, ink);
  for (let i = 0; i < n; i++) {
    const u = x + (i * w) / n + 0.05,
      d = w / n - 0.1,
      lit = warm && i % 3 !== 1;
    p.rect(u, z + 0.08, d, h - 0.18, lit ? 0xffbc5b : 0x498088);
    p.poly(
      [
        [u, z + h * 0.38],
        [u + d, z + h * 0.62],
        [u + d, z + h - 0.1],
        [u, z + h - 0.1],
      ],
      lit ? 0xffeb9e : 0x94c5c8
    );
  }
  p.box(x - 0.04, 0.04, z - 0.085, w + 0.08, 0.12, 0.085, ivory);
}

function shutter(p: Panel, x: number, w: number, h: number, c: number) {
  p.rect(x, 0.03, w, h, ink);
  p.rect(x + 0.13, 0.06, w - 0.26, h - 0.23, c);
  for (let v = 0.29; v < h - 0.1; v += 0.25) p.rect(x + 0.13, v, w - 0.26, 0.055, shade(c, 0.72));
  p.box(x - 0.08, 0.04, h, w + 0.16, 0.16, 0.18, steel);
  for (const u of [x, x + w - 0.12])
    for (let i = 0; i < 5; i++) p.rect(u, 0.1 + i * 0.18, 0.12, 0.18, i % 2 ? ink : brass, 0.12);
}

// A barrel vault swept from back to front. Each joint is a rib in the
// same profile, so the highlights turn with the steel across the crown.
function shelter(
  m: Masonry,
  w: number,
  d: number,
  cap: number,
  band: number,
  no: string,
  barracks: boolean,
  canada: boolean
) {
  const z = barracks ? 2.34 : 2.99,
    steps = barracks ? 2 : 10;
  const node = (i: number, y: number, up = 0): [number, number, number] => {
    const t = i / steps;
    return [t * (w + 0.32) - 0.16, y, z + up + (barracks ? 1 - Math.abs(2 * t - 1) : 1.57 * Math.sin(t * Math.PI))];
  };
  m.box(0, 0, w, d, 0, z, cap);
  const front = m.panel(0, d, 0, w);
  if (!barracks) {
    shutter(front, 0.34, w - 0.68, z - 0.25, 0x3d5364);
    for (let i = 1; i < 6; i++) front.box(0.37 + ((w - 0.74) * i) / 6, 0.02, 0.1, 0.065, 0.07, z - 0.44, 0x95a9b6);
    front.rect(0.46, 0.87, w - 0.92, 0.21, band, 0.12);
    glazing(front, 0.65, 1.63, w - 1.3, 0.56, 6, false);
  } else {
    for (const x of [0.26, w - 1.6]) glazing(front, x, 0.82, 1.34, 0.94, 2, true);
    front.rect(w / 2 - 0.52, 0.23, 1.04, 1.84, ink);
    front.rect(w / 2 - 0.39, 0.26, 0.78, 1.6, band);
    m.stairs(w / 2 - 0.58, d, 1.16, 0.26, 2);
    front.box(w / 2 - 0.79, 0.01, 2, 1.58, 0.69, 0.13, cap);
  }
  for (let i = 0; i < steps; i++) {
    const a = node(i, 0),
      b = node(i + 1, 0),
      u = node(i, d + 0.03),
      v = node(i + 1, d + 0.03);
    m.face(steel, [a[0], d + 0.03, z - 0.04], [b[0], d + 0.03, z - 0.04], v, u);
    m.face(shade(cap, 0.71 + 0.26 * Math.sin(((i + 0.4) * Math.PI) / steps) + (0.135 * i) / steps), a, b, v, u);
    for (let j = 0; j <= 6; j++) {
      const y = (d * j) / 6;
      m.face(
        j === 6 ? band : shade(cap, 0.63),
        node(i, y, 0.02),
        node(i + 1, y, 0.02),
        node(i + 1, y + 0.069, 0.02),
        node(i, y + 0.069, 0.02)
      );
    }
    m.face(band, u, v, node(i + 1, d + 0.03, -0.13), node(i, d + 0.03, -0.13));
  }
  if (!barracks) {
    const radius = Math.min(d * 0.211, w * 0.19);
    serviceMark(canada, (points, color) => {
      m.face(
        color,
        ...points.map(([u, v]) => {
          const section = (0.5 + (v * radius) / (w + 0.32)) * steps;
          return node(section, d * 0.5 - u * radius, 0.07);
        })
      );
    });
    front.label(no, z + 0.13, 0.81, ivory, 0.12);
  }
  const wall = m.panel(w, 0, 0, d, true);
  if (barracks) {
    glazing(wall, 0.3, 0.77, d - 0.6, 1.04, 4, true);
    m.box(w * 0.25, 0.59, 0.38, 0.43, z + 0.27, 1.35, 0x755243);
    m.box(w * 0.25 - 0.06, 0.55, 0.5, 0.51, z + 1.62, 0.12, ink);
  } else {
    wall.rect(0.01, 0.1, d - 0.02, 0.29, ink);
    glazing(wall, 0.34, 1.84, d - 0.68, 0.74, 5, false);
    for (let i = 0; i < 5; i++) wall.box((i * (d - 0.13)) / 4, 0, 0, 0.135, 0.1, z, steel);
    wall.rect(0.44, 0.18, 0.78, 1.45, ink);
    wall.rect(0.51, 0.18, 0.65, 1.31, band);
  }
}

function bunker(m: Masonry, w: number, d: number, roof: number, coat: number, accent: number) {
  m.box(0, 0, w, d, 0, 2.96, coat);
  for (const east of [false, true]) {
    const p = m.panel(east ? w : 0, east ? 0 : d, 0, east ? d : w, east);
    p.rect(0, 0.1, p.w, 0.3, ink);
    const n = east ? 4 : 2;
    for (let j = 0; j < n; j++) {
      const x = east ? 0.4 + (j * (d - 1.55)) / 3 : j * (w - 2) + 0.4;
      p.box(x, 0, 0.16, 0.92, 0.41, 2.78, 0x68757a);
      p.rect(x, 0.82, 0.92, 0.24, accent, 0.45);
      p.box(x - 0.12, 0, 0.01, 1.17, 0.53, 0.67, steel);
    }
  }
  for (let j = 0; j < 3; j++) {
    const x = j * 0.47 - 0.14;
    m.box(x, -0.12, w - x * 2, d + 0.24, 2.94 + j * 0.38, 0.4, j === 2 ? roof : steel);
  }
  m.box(w / 2 - 1.72, d * 0.5 - 1.28, 3.44, 2.56, 4.1, 0.16, ink);
  for (let j = -2; j <= 2; j++)
    m.box(w / 2 - 0.23 + 0.58 * j, d * 0.5 - 1.1, 0.46, 2.2, 4.26, 0.07, j % 2 ? steel : brass);
  const p = m.panel(w / 2 - 2.12, d, 0, 4.24);
  p.box(0, 0, 0, 4.24, 0.36, 2.92, ink);
  for (const i of [0, 1]) {
    const x = 0.14 + i * 2;
    p.box(x, 0.37, 0.12, 1.94, 0.14, 2.38, steel);
    p.rect(x + 0.15, 0.31, 1.64, 2.04, ink, 0.52);
    p.rect(x + 0.24, 0.41, 1.46, 1.84, 0x586978, 0.54);
    for (const y of [0.59, 1.86]) p.box(x + 0.18, 0.56, y, 1.58, 0.055, 0.19, 0x95a4a3);
  }
  p.box(-0.17, 0.04, 2.76, 4.58, 0.81, 0.26, 0xb1bab1);
  for (let j = 0; j < 11; j++)
    p.poly(
      [
        [j * 0.36, 2.7],
        [j * 0.36 + 0.17, 2.7],
        [j * 0.36 + 0.42, 2.44],
        [j * 0.36 + 0.25, 2.44],
      ],
      brass,
      0.59
    );
}

function compressor(m: Masonry, x: number, y: number, z: number, large: boolean) {
  const s = large ? 1 : 0.71;
  const f = m.frame(x, y, z, s);
  f.box(0, 0, 1.8, 1.76, 0, 0.77, 0xacc1c3);
  for (let j = 0; j < 4; j++) f.box(0.08, 1.76, 1.64, 0.05, 0.08 + j * 0.15, 0.07, ink);
  f.cylinder(0.9, 0.88, 0.77, 0.77, 0.11, steel);
  f.cylinder(0.9, 0.88, 0.88, 0.63, 0.015, ink);
  for (let j = 0; j < 6; j++) {
    const point = (a: number, r: number): [number, number, number] => [
      0.9 + r * Math.sin(a),
      0.88 + r * Math.cos(a),
      0.91,
    ];
    const a = (j * Math.PI) / 3;
    f.face(steel, point(a, 0.1), point(a + 0.3, 0.58), point(a + 0.84, 0.5), point(a + 0.62, 0.13));
  }
  f.cylinder(0.9, 0.88, 0.9, 0.17, 0.06, ivory, 8);
}

function workshop(m: Masonry, kind: Station, w: number, d: number, op: Operation, index: number) {
  const [wall, base, accent] = finishes[op.id - 1];
  const polar = op.id === 3 || op.id === 5 || op.id === 8,
    warm = op.id === 8 || op.id === 3;
  const chiller = op.id === 5 && kind === 'depot';
  const control = kind === 'tower' || kind === 'radar',
    office = kind === 'intake' || kind === 'gate';
  const band = kind === 'archive' ? 0x288f78 : accent,
    roof = polar ? snow : shade(wall, 1.15);
  if (kind === 'vault') return bunker(m, w, d, roof, base, accent);
  if (kind === 'hangar' || kind === 'barracks')
    return shelter(m, w, d, roof, band, index < 0 ? '08' : '0' + (index + 1), kind === 'barracks', op.id > 4);
  const z = kind === 'gate' ? 2.12 : office ? 2.46 : control ? 3.1 : 2.73;
  m.box(0, 0, w, d, 0, z, wall);
  const f = m.panel(0, d, 0, w);
  for (const edge of [f, m.panel(w, 0, 0, d, true)]) {
    const width = edge.w;
    edge.rect(0, 0, width, 0.5, base);
    edge.rect(0, z - 0.52, width, 0.25, band);
    for (let i = 0; i < 8; i++) edge.rect((width * i) / 8, 0.53, 0.032, z - 1.1, shade(wall, 0.68));
    for (const x of [0, width - 0.11]) edge.box(x, 0, 0.02, 0.11, 0.07, z, steel);
  }
  if (office || control || kind === 'archive') {
    f.rect(0.32, 0.04, 1, 1.89, ink);
    f.rect(0.4, 0.08, 0.84, 1.76, base);
    f.rect(0.51, 1.05, 0.62, 0.56, 0x9cccd3);
    f.rect(1.11, 0.83, 0.08, 0.22, ivory);
    glazing(f, 1.55, 0.69, w - 1.82, z - 1.23, 4, warm);
    glazing(m.panel(w, 0, 0, d, true), 0.22, 0.69, d - 0.44, z - 1.23, 4, warm);
    f.box(0.12, 0, z - 0.19, w - 0.24, 0.58, 0.19, base);
    if (kind === 'archive') {
      for (let i = 0; i < 6; i++) f.box(0.05 + i * 0.96, 0.22, 0, 0.095, 0.12, z - 0.19, ivory);
      m.stairs(0.18, d, 1.41, 0.26, 2);
    } else if (kind === 'intake') {
      for (const x of [0.25, w - 0.25]) m.box(x, d + 0.34, 0.09, 0.12, 0, z - 0.19, base);
      f.rect(0.14, 0.27, w - 0.28, 0.13, accent, 0.09);
    }
  } else {
    const count = kind === 'motor' ? 2 : 1;
    for (let i = 0; i < count; i++) shutter(f, 0.24 + (i * (w - 0.18)) / 2, count === 2 ? 2.13 : 3, 2.15, base);
    if (count === 1) {
      f.rect(w - 1.36, 0.16, 0.99, 1.81, ink);
      f.rect(w - 1.27, 0.18, 0.81, 1.61, base);
      f.rect(w - 1.19, 1, 0.65, 0.56, 0x8dbbc0);
      f.box(w - 1.56, 0.02, 1.98, 1.44, 0.43, 0.14, steel);
    }
    glazing(m.panel(w, 0, 0, d, true), 0.37, 1.31, d - 0.74, 0.77, 4, warm);
    for (let i = 0; i < 3; i++) m.box(w + 0.02, 0.48 + 1.45 * i, 0.085, 0.11, 0.02, z, base);
  }
  m.box(-0.12, -0.1, w + 0.24, d + 0.2, z, 0.16, base);
  m.box(-0.13, -0.12, w + 0.26, d + 0.24, z + 0.16, 0.12, roof);
  for (let j = 0; j < 6; j++) m.box(0.36 + (j * (w - 0.8)) / 5, 0, 0.054, d, z + 0.28, 0.04, shade(roof, 0.86));
  if (kind === 'shop' || kind === 'motor') {
    // North lights, galvanized exhaust and flashing.
    for (let j = 0; j < (kind === 'shop' ? 2 : 1); j++) {
      const y = 0.56 + j * 1.55;
      m.box(0.33, y, w - 1.73, 0.84, z + 0.28, 0.45, base);
      m.face(
        roof,
        [0.24, y, z + 0.29],
        [w - 1.34, y, z + 0.29],
        [w - 1.34, y + 0.94, z + 0.86],
        [0.24, y + 0.94, z + 0.86]
      );
      glazing(m.panel(0.33, y + 0.84, z + 0.28, w - 1.73), 0, 0, w - 1.73, 0.47, 5, false);
    }
    for (let j = 0; j < (kind === 'shop' ? 1 : 2); j++) {
      m.cylinder(w - 0.72, 0.73 + j * 0.79, z + 0.28, 0.24, 1.29 - j * 0.36, steel, 8);
      m.cylinder(w - 0.72, 0.73 + j * 0.79, z + 1.57 - j * 0.36, 0.31, 0.14, ink, 8);
    }
  } else if (chiller) {
    for (let j = 0; j < 2; j++)
      for (let i = 0; i < 2; i++) compressor(m, 0.31 + i * 2.36, 0.12 + j * 1.91, z + 0.28, true);
    for (const c of [0, 1]) {
      m.box(w - 0.48 + 0.18 * c, 0.09, 0.13, d - 0.11, z + 0.31, 0.18, c ? 0x44afcf : band);
      m.box(w - 0.48 + 0.18 * c, d + 0.17, 0.13, 0.13, 0.1, z + 0.38, c ? 0x44afcf : band);
    }
  } else if (control) {
    m.box(0.65, 0.51, w - 1.3, d - 1.02, z + 0.28, 0.69, base);
    glazing(m.panel(0.65, d - 0.51, z + 0.28, w - 1.3), 0.08, 0, w - 1.46, 0.66, 4, warm);
    glazing(m.panel(w - 0.65, 0.51, z + 0.28, d - 1.02, true), 0.08, 0, d - 1.18, 0.66, 3, warm);
    m.box(0.46, 0.31, w - 0.92, d - 0.62, z + 0.97, 0.19, roof);
    m.cylinder(w * 0.5, d * 0.5, z + 1.16, 0.54, 0.35, ink, 10);
  } else if (kind === 'gate') {
    const top = z + 0.28;
    m.box(0.5, 0.4, w - 1, d - 0.8, top, 1.12, base);
    glazing(m.panel(0.5, d - 0.4, top, w - 1), 0.08, 0.21, w - 1.16, 0.84, 5, true);
    glazing(m.panel(w - 0.5, 0.4, top, d - 0.8, true), 0.08, 0.21, d - 0.96, 0.84, 4, true);
    m.box(0.25, 0.19, w - 0.5, d - 0.38, top + 1.12, 0.19, band);
    m.box(0.2, 0.14, w - 0.4, d - 0.28, top + 1.31, 0.14, roof);
    const radius = Math.min((w - 0.92) / 4, d * 0.31);
    serviceMark(op.id > 4, (points, color) =>
      m.face(
        color,
        ...points.map(([u, v]): [number, number, number] => [w * 0.53 + u * radius, d * 0.53 + v * radius, top + 1.46])
      )
    );
    for (const [x, h] of [
      [0.52, 2.52],
      [1.06, 1.38],
    ]) {
      m.box(x, 0.71, 0.07, 0.07, top + 1.45, h, ink);
      m.box(x - 0.04, 0.67, 0.15, 0.15, top + 1.45 + h, 0.16, 0xfc5143);
    }
  } else if (kind === 'stores' || kind === 'depot') {
    for (let j = 0; j < 2; j++) {
      const y = 0.36 + j * 1.69;
      m.box(0.34, y, 4.32, 1.49, z + 0.28, 0.35, j ? base : steel);
      for (let i = 0; i < 8; i++) m.box(0.55 + i * 0.52, y, 0.08, 1.52, z + 0.36, 0.32, shade(wall, 0.79));
      m.box(0.31, y - 0.02, 4.38, 1.53, z + 0.64, 0.05, polar ? snow : j ? base : steel);
    }
  } else {
    compressor(m, 0.4, 0.42, z + 0.29, false);
    if (kind === 'archive') {
      m.box(2.22, 1.12, 2.33, 1.45, z + 0.28, 0.12, band);
      m.box(2.55, 1.72, 1.66, 0.26, z + 0.41, 0.04, ivory);
      m.box(3.25, 1.28, 0.26, 1.13, z + 0.42, 0.04, ivory);
    } else {
      m.box(3.02, 0.7, 1.56, 1.15, z + 0.28, 0.15, steel);
      m.box(3.09, 0.77, 1.42, 1.01, z + 0.43, 0.18, 0x42606b);
    }
  }
}

// The renderer uses the retained model only while every cell and roof tile
// is intact. After the first break, the normal cell collapse owns the wreck.
export function dressStation(b: Building, kind: Station, op: Operation, index = -1) {
  b.placeRoofHeight = 6;
  const [wall, base, tint] = finishes[op.id - 1];
  const vault = kind === 'vault',
    hangar = kind === 'hangar',
    polar = [3, 5, 8].includes(op.id);
  // Damage releases the intact model. Cover only the surviving wall
  // runs and deck rectangles, never bridge a gap left by a fallen cell.
  b.placeWall = (g, lot, span, alpha) => {
    const south = span.dir === 'south';
    if (south ? span.gy0 !== lot.d - 1 : span.gx0 !== lot.w - 1) return;
    const p = wallPen(g, lot, span, alpha),
      start = south ? span.gx0 : span.gy0;
    const skin = shade(vault ? steel : wall, south ? 0.76 : 0.91);
    p.rect(0, 0, p.w, FLOOR_Z, skin);
    p.rect(0, 0.03, p.w, 0.34, base);
    p.rect(0, 1.94, p.w, 0.19, kind === 'archive' ? 0x288f78 : tint);
    for (let j = 0; j < p.w; j++) {
      const col = j + start;
      if (south && (hangar || (vault && col >= 2 && col < 6) || kind === 'motor' || kind === 'shop')) {
        p.rect(j + 0.03, 0.02, 0.94, 1.9, 0x364f5e);
        for (let k = 0; k < 5; k++) p.rect(j + 0.03, 0.23 + 0.33 * k, 0.94, 0.077, steel);
        p.rect(j, 0.8, 1, 0.12, tint);
      } else if (vault) {
        p.box(j + 0.22, 0.02, 0.07, 0.51, 0.25, FLOOR_Z - 0.09, steel);
        p.rect(j + 0.22, 0.83, 0.51, 0.2, tint, 0.29);
      } else {
        p.rect(j, 0.32, 0.06, 1.61, shade(skin, 0.72));
        glazing(p, j + 0.11, 0.82, 0.78, 0.91, 1, false);
      }
    }
  };
  b.placeRoof = (g, deck, alpha) => {
    const { x0, y0, x1, y1, z } = deck;
    const m = new Masonry(g, x0, y0, z, alpha);
    const color = polar ? 0xc7dcea : shade(wall, 0.89);
    const w = x1 - x0,
      d = y1 - y0;
    m.box(0, 0, w, d, 0, 0.12, color);
    if (hangar || vault) {
      for (let col = deck.gx0; col <= deck.gx1; col++) {
        const fraction = (col + 0.5) / b.w;
        const h = (hangar ? 1.46 : 0.97) * Math.sin(Math.PI * fraction);
        const x = b.x + col - x0;
        m.box(x, 0, 0.99, d, 0.12, h, shade(color, 0.84 + 0.12 * Math.cos(fraction)));
        if (deck.gy1 === b.d - 1) m.box(x, d, 0.99, 0.03, 0.12, 0.11, tint);
      }
    } else for (let i = 0.22; i < w; i += 0.74) m.box(i, 0.05, 0.041, d - 0.1, 0.12, 0.04, shade(color, 0.76));
  };
  b.placeModel = {
    key: 'station:' + op.id + ':' + b.id,
    retain: true,
    version: op.id,
    depth: depthKey(b.x + b.w, b.y + b.d, 3),
    run: (g) => workshop(new Masonry(g, b.x, b.y, b.elev), kind, b.w, b.d, op, index),
  };
}

// The live antenna and warning lights share the same support as the
// retained model. Project the lip and the reflector separately as it sweeps.
export function stationLights(g: Graphics, site: Site, t: number, lit: boolean, jammed: boolean) {
  const { x, y, kind } = site;
  const control = kind === 'radar' || kind === 'tower';
  if (control) {
    const a = lit ? t * 1.45 + x : 0,
      c = Math.cos(a),
      s = Math.sin(a);
    const p = (along: number, across: number, h: number) =>
      worldToScreen(x + along * c - across * s, y + along * s + across * c, h);
    const line = (v: ReturnType<typeof p>, w: ReturnType<typeof p>, color: number, width: number) =>
      g.moveTo(v.x, v.y).lineTo(w.x, w.y).stroke({ color, width });
    const axis = p(0, 0, 5.71),
      feed = p(0.92, 0, 7.25);
    for (const sign of [-1, 1]) {
      line(p(0, 0.42 * sign, 4.54), axis, ink, 5.2);
      line(p(0, 0.38 * sign, 4.54), axis, steel, 2.2);
    }
    const rim = (i: number, r = 1) => {
      const b = (Math.PI * i) / 8,
        f = Math.cos(b) * r,
        u = Math.sin(b) * r;
      return p(1.24 * f + 0.34 * r * r, 1.69 * u, 5.71 - 0.58 * f + 0.84 * r * r);
    };
    for (let j = 0; j < 16; j++) {
      const v = rim(j),
        w = rim(j + 1);
      g.poly([axis.x, axis.y, v.x, v.y, w.x, w.y]).fill(j % 2 ? 0x84aeb9 : 0x9fc6d0);
    }
    for (let j = 0; j < 16; j++) {
      const v = rim(j);
      if (!(j % 2)) line(axis, v, steel, 1.45);
      line(v, rim(j + 1), ivory, 2.86);
      if (!(j % 4)) line(v, feed, ink, 1.52);
    }
    line(axis, feed, ink, 3.6);
    g.circle(feed.x, feed.y, 4.5).fill(lit ? 0xff6543 : steel);
    if (jammed)
      g.ellipse(axis.x, axis.y, 26 + ((t * 46) % 60), 13 + ((t * 23) % 30)).stroke({
        color: 0xff6338,
        alpha: 1 - ((t * 0.7667) % 1),
        width: 2,
      });
  }
  const width = kind === 'vault' ? 3.74 : kind === 'hangar' ? 2.89 : 2.31;
  const depth = kind === 'vault' ? 2.94 : kind === 'hangar' ? 2.44 : 1.93;
  const z = kind === 'vault' ? 3.34 : kind === 'hangar' ? 3.13 : control ? 3.38 : 3;
  for (const sign of [-1, 1]) {
    const q = worldToScreen(x + sign * width, y + depth, z);
    g.moveTo(q.x, q.y)
      .lineTo(q.x, q.y - 7)
      .stroke({ color: ink, width: 3.5 });
    g.circle(q.x, q.y - 7, 3.5).fill(ink);
    if (!lit) continue;
    const color = kind === 'vault' ? brass : 0xff5b3b;
    g.circle(q.x, q.y - 7, 9)
      .fill({ color, alpha: 0.18 })
      .circle(q.x, q.y - 7, 3.2)
      .fill(color)
      .circle(q.x, q.y - 8, 1.4)
      .fill(ivory);
  }
}
