import type { Building } from '../../structure/types';
import { glass, ivory, Masonry, slate, stone } from './districtStone';
import { shade } from '../../render/palette';
import { wallPen } from '../../render/boulevards';
import { FLOOR_Z } from '../../game/constants';
import type { Graphics } from 'pixi.js';
import { drawWorldPoly } from '../../render/drawIso';

const ink = 0x202a31,
  brick = 0x994c35,
  red = 0xa62027,
  amber = 0xf7a13b;
function artDeco(m: Masonry) {
  m.box(0, 0, 9, 7, 0, 5.46, 0xc7a170);
  m.box(0, 6.9, 9, 0.16, 2.05, 3.47, 0xe2d3ad);
  m.box(0.24, 0.22, 8.52, 6.49, 5.46, 0.09, 0x797c7b);
  m.box(1, 1.2, 2.14, 1.44, 5.55, 0.46, 0x82869a);
  for (let i = 0; i < 6; i++) m.box(1.07 + i * 0.32, 1.34, 0.12, 1.12, 6.01, 0.06, slate);
  m.windows(m.panel(9, 0, 0, 7, true), 6, 2.67, 2);
  const p = m.panel(0, 7.08, 0, 9);
  for (let i = 0; i < 6; i++) {
    p.rect(1.5 + i, 0, 0.99, 2.04, ink);
    p.rect(1.59 + i, 0.34, 0.78, 1.52, 0x3f5e6b);
    p.rect(1.66 + i, 0.82, 0.64, 0.09, stone);
  }
  for (const x of [0.1, 7.58]) {
    p.rect(x, 0.24, 1.32, 1.67, 0x2c3938);
    p.rect(x + 0.13, 0.4, 1.07, 1.33, red);
    p.rect(x + 0.34, 0.62, 0.67, 0.7, 0xf2cf62);
    for (let j = 0; j < 6; j++) p.rect(x + j * 0.24, 2.16, 0.12, 3.2, 0x99734b);
  }
  for (const h of [2.05, 2.18, 2.94, 3.08]) m.box(0.94, 7, 7.15, 1.99, h, 0.11, red);
  m.box(1, 7, 7, 1.9, 2.27, 0.7, 0xfff5da);
  const front = m.panel(1, 8.93, 2.27, 7);
  front.label('PERFORMING ARTS', 0.1, 0.46, 0x2c3034, 0.02, 1);
  for (let j = 0; j < 34; j++) front.rect(j * 0.207, 0, 0.08, 0.08, 0xffeab2);
  for (let j = 0; j < 3; j++)
    m.box(
      3.23 + j * 0.19,
      7.08,
      2.53 - j * 0.38,
      0.82 + j * 0.22,
      3 + j * 0.17,
      4.18 + j * 0.29,
      [0x126967, 0xd8cc9f, 0x8c2922][j],
    );
  const blade = m.panel(3.61, 8.38, 3.19, 1.76);
  for (const [i, ch] of [...'ATLAS'].entries()) blade.label(ch, 3.7 - 0.88 * i, 0.75, ivory, 0.05, 1);
}

function shop(m: Masonry, id: string) {
  const bens = id === 'bens',
    w = bens ? 6 : 7,
    d = bens ? 7 : 5;
  m.block(0, 0, w, d, 0, 4.9, 2, bens ? 0xc64435 : brick);
  const p = m.panel(0, d, 0, w);
  p.rect(0, 0, w, 2.53, ink);
  for (let i = 0; i < 6; i++) {
    p.rect(0.11 + (i * w) / 6, 0.19, w / 6 - 0.19, 1.58, 0x426371);
    p.rect(0.11 + (i * w) / 6, 1.26, w / 6 - 0.19, 0.47, 0x86a7af);
  }
  p.rect(0.34, 0.02, 0.94, 1.91, 0x354552);
  p.rect(0.42, 0.21, 0.75, 1.58, glass);
  p.rect(0, 1.8, w, 0.91, bens ? red : 0x242730);
  p.label(bens ? 'BENS CHILI BOWL' : 'CENTRAL COMMUNICATIONS', 1.96, 0.6, bens ? 0xffe370 : ivory, 0.08, 1);
  if (bens) {
    for (let i = 0; i < 18; i++) p.box((i * w) / 18, 0, 1.66, w / 18, 0.7, 0.15, i % 2 ? 0xdc3229 : 0xffec9e);
    m.box(0, 6.75, 0.98, 0.73, 2.17, 3.88, red);
    const sign = m.panel(0, 7.5, 2.33, 0.98);
    for (let i = 0; i < 4; i++) sign.label('BENS'[i], 2.46 - 0.71 * i, 0.63, 0xffdf78, 0.09, 1);
  } else {
    m.box(w, d - 2.8, 1.03, 2.69, 2.59, 0.13, ink);
    const s = m.panel(w, d - 2.8, 1.65, 2.69, true);
    s.rect(0, 0, 2.69, 0.98, ink);
    s.label('GO GO', 0.22, 0.56, ivory, 0.1, 1);
  }
}

export const jobWall: NonNullable<Building['placeWall']> = (g, b, s, alpha) => {
  wall(wallPen(g, b, s, alpha), b, s.floor, s.dir === 'east');
};

function wall(p: ReturnType<typeof wallPen>, b: Building, floor: number, east: boolean) {
  const w = p.w;
  const sign = east ? p.plane((u, v, o) => p.point(w - u, v, o), w) : p;
  const id = b.archetypeId.slice(3);
  const concrete = id === 'annex' || id === 'hoover' || id === 'forrestal';
  const tower = id === 'yard' || id === 'wharf';
  if (concrete) {
    const tint = id === 'hoover' ? 0xad9c89 : 0xc1b7a8;
    p.rect(0, 0.02, w, 2.33, tint);
    p.rect(0, 0.57, w, 1, ink);
    for (let i = 0; i < w; i++) {
      p.rect(i + 0.1, 0.65, 0.77, 0.82, glass);
      p.box(i, 0.03, 0.01, 0.14, 0.16, 2.28, tint);
      p.rect(i + 0.12, 0.84, 0.69, 0.06, slate, 0.08);
    }
    p.box(0, 0.01, 1.73, w, 0.24, 0.56, stone);
    if (id === 'hoover' && floor === 0) {
      p.rect(0, 0.07, w, 0.46, 0x544f48, 0.31);
      for (let i = 0; i < w; i += 0.18) p.rect(i, 0, 0.034, 0.66, 0xc6a675, 0.32);
      if (w >= 6) sign.label('J EDGAR HOOVER', 0.15, 0.34, ivory, 0.35, 1);
    }
    if (id === 'annex' && w >= 5) {
      const dir = east ? -1 : floor ? 0 : 1;
      p.rect(0.4, 0.48, w - 0.8, 1.15, 0x234b62, 0.33);
      sign.label('YOU ARE HERE', 0.86, 0.52, ivory, 0.35, 1);
      const x = w * 0.5;
      p.poly(
        dir
          ? [
              [x - dir * 0.4, 0.5],
              [x - dir * 0.4, 0.8],
              [x + dir * 0.26, 0.65],
            ]
          : [
              [x - 0.24, 0.77],
              [x + 0.24, 0.77],
              [x, 0.44],
            ],
        amber,
        0.36,
      );
    }
    return;
  }
  if (id === 'popup') {
    p.rect(0, 0, w, FLOOR_Z, brick);
    for (let i = 0.21; i < w - 0.77; i += 1.29) {
      p.rect(i, 0.42, 0.88, 1.51, ivory);
      p.rect(i + 0.09, 0.5, 0.71, 1.34, glass);
    }
    return;
  }
  if (id === 'market') {
    p.rect(0, 0, w, FLOOR_Z, 0x497b82);
    p.rect(0, 0.5, w, 1.05, 0x1b3745);
    for (let j = 0; j < w; j += 0.4) p.box(j, 0.04, 1.48, 0.4, 0.71, 0.16, Math.floor(j * 2.5) % 2 ? ivory : red);
    if (w >= 6) sign.label('FISH MARKET', 1.71, 0.53, ivory, 0.08, 1);
    return;
  }
  // Floor-to-ceiling glazing, transom, fine mullions and the same folded bed.
  p.rect(0, 0, w, FLOOR_Z, 0x2d4351);
  for (let i = 0; i < w; i++) {
    p.rect(i + 0.043, 0.14, 0.89, 1.92, i % 2 ? 0x507487 : 0x658899);
    p.poly(
      [
        [i + 0.05, 1.69],
        [i + 0.93, 0.84],
        [i + 0.93, 1.2],
        [i + 0.05, 2.05],
      ],
      0x87a8b1,
    );
    p.rect(i + 0.04, 1.55, 0.89, 0.073, slate);
    p.rect(i, 0, 0.057, 2.19, stone);
  }
  p.box(0, 0, 2.13, w, 0.15, 0.21, tower ? brick : ivory);
  if (tower) {
    if (id === 'yard' && w >= 6 && floor === 2) {
      p.rect(0.2, 0.59, w - 0.4, 1.19, 0x123749, 0.17);
      sign.label('NOW LEASING', 0.88, 0.63, ivory, 0.19, 1);
    }
    return;
  }
  if (id === 'studio' && w >= 3) {
    for (const x of [0.54, 2.1]) p.rect(x, 0.14, 0.06, 0.41, ink, 0.13);
    p.rect(0.42, 0.42, 1.93, 0.25, ivory, 0.13);
    p.rect(0.53, 0.67, 0.54, 0.21, stone, 0.13);
  }
  if (w >= 3) {
    p.rect(0.05, 1.43, w - 0.1, 0.69, 0x213946, 0.15);
    sign.label(
      id === 'office' ? 'LEASING' : b.x < 1030 ? 'THE LOFT' : b.x < 1037 ? 'THE VIEW' : 'THE PARK',
      1.55,
      0.44,
      ivory,
      0.18,
      1,
    );
  }
}

// The office, studios, market and parking annex keep the same signs after
// a breach. The intact model uses the measured height, even for a low kiosk.
function storefront(m: Masonry, b: Building) {
  const w = b.w,
    d = b.d,
    floors = b.floors;
  m.box(0, 0, w, d, 0, floors * FLOOR_Z, slate);
  for (let f = 0; f < floors; f++) {
    wall(m.panel(0, d, f * FLOOR_Z, w), b, f, false);
    wall(m.panel(w, 0, f * FLOOR_Z, d, true), b, f, true);
  }
  m.box(-0.045, -0.045, w + 0.09, d + 0.09, floors * FLOOR_Z, 0.12, stone);
  m.box(0.2, 0.2, w - 0.4, d - 0.4, floors * FLOOR_Z + 0.12, 0.035, slate);
}
export const localBuildings: Record<string, (m: Masonry, b: Building) => void> = {
  atlas: artDeco,
  office: storefront,
  studio: storefront,
  annex: storefront,
  market: storefront,
  popup(m, b) {
    m.block(0, 0, b.w, b.d, 0, 4.34, 2, brick);
    m.block(0.08, 0.08, b.w - 0.16, b.d - 0.16, 4.7, 2.24, 1, 0x7c858c);
  },
  corner: (m) => shop(m, 'corner'),
  bens: (m) => shop(m, 'bens'),
  cart(m) {
    m.box(0, 0, 3, 2, 0.35, 1.14, 0xb8c4c1);
    m.box(0, 0, 3, 2, 1.5, 0.14, slate);
    m.box(0.16, 0.09, 0.07, 0.07, 1.5, 1.48, slate);
    m.box(2.75, 0.11, 0.07, 0.07, 1.5, 1.48, slate);
    for (let i = 0; i < 8; i++) m.box(i * 0.4 - 0.1, -0.1, 0.4, 2.17, 2.87, 0.22, i % 2 ? red : ivory);
    const p = m.panel(0, 2, 0, 3);
    p.rect(0.07, 0.46, 2.86, 1, ink);
    p.label('DOGS 3', 1.02, 0.36, ivory, 0.08, 1);
    p.label('SODA 1', 0.56, 0.36, ivory, 0.08, 1);
  },
  price(m) {
    for (const x of [0.2, 1.62]) m.box(x, 0.5, 0.14, 0.1, 0, 2.44, slate);
    m.box(-0.29, 0.5, 2.58, 0.14, 0.76, 1.79, 0x24201e);
    // A portable generator on the pavement, with a vented motor and a little red tank.
    m.box(0.18, 0.87, 1.56, 0.88, 0.06, 0.13, ink);
    m.box(0.3, 0.94, 1.32, 0.7, 0.19, 0.48, slate);
    m.box(0.24, 0.92, 1.43, 0.73, 0.67, 0.16, red);
    m.box(0.45, 1.24, 0.29, 0.24, 0.83, 0.06, ink);
    for (let i = 0; i < 6; i++) m.box(0.84 + i * 0.11, 1.642, 0.06, 0.04, 0.25, 0.33, ink);
    for (const x of [0.19, 1.62]) m.box(x, 1.64, 0.11, 0.1, 0.17, 0.71, ink);
    const p = m.panel(-0.29, 0.67, 0.81, 2.58);
    p.label('MARKET', 0.99, 0.57, ivory, 0.03, 1);
    p.label('PRICE', 0.27, 0.57, ivory, 0.03, 1);
  },
  plaza(m) {
    m.box(-0.28, -0.27, 2.56, 2.54, 0.02, 0.28, stone);
    m.box(-0.21, -0.2, 2.42, 2.4, 0.3, 0.2, 0x749449);
    m.cylinder(1, 1, 0.4, 0.11, 2.05, 0x674b36);
    m.turn(
      1,
      1,
      1.66,
      [
        [0, 0.22],
        [0.41, 0.93],
        [0.96, 1.11],
        [1.73, 0.68],
        [1.9, 0.19],
      ],
      0x5b8148,
      10,
    );
  },
};

export function van(g: Graphics, b: Building, phase: number) {
  const reverse = b.x > 1069,
    angle = reverse ? Math.PI + 0.31 : 0,
    c = Math.cos(angle),
    s = Math.sin(angle);
  const at = ([u, v, z]: number[]) => ({
    x: b.x + (2 + (u - 2) * c - (v - 1) * s) * b.cellSize,
    y: b.y + (1 + (v - 1) * c + (u - 2) * s) * b.cellSize,
    z: b.elev + z * 0.7,
  });
  const f = (k: number, ...ps: number[][]) => drawWorldPoly(g, ps.map(at), k);
  const box = (x: number, y: number, z: number, w: number, d: number, h: number, color: number) => {
    const u = x + w,
      v = y + d,
      r = z + h;
    const a = reverse ? y : v,
      j = reverse ? x : u;
    f(shade(color, 0.73), [x, a, z], [u, a, z], [u, a, r], [x, a, r]);
    f(shade(color, 0.87), [j, y, z], [j, v, z], [j, v, r], [j, y, r]);
    f(color, [x, y, r], [u, y, r], [u, v, r], [x, v, r]);
  };
  const alive = (x: number) => b.cells.some((a) => a.gx === x && a.state !== 'gone' && a.state !== 'falling');
  const lamp = phase % 2 ? 0xffaf28 : 0x813d25;
  for (const i of reverse ? [3, 2, 1, 0] : [0, 1, 2, 3])
    if (alive(i)) {
      box(i, 0.09, 0.27, 1, 1.82, 0.24, ink);
      box(i, 0.1, 0.51, 1, 1.8, i === 3 ? 0.56 : 1.38, ivory);
      for (const y of [0.04, 1.69]) {
        if (i === 0 || i === 3) {
          const x = i + 0.5;
          for (const [r, color] of [
            [0.34, 0x1b2529],
            [0.19, 0x92a3a8],
          ]) {
            f(
              color,
              ...Array.from({ length: 14 }, (_, j) => [
                x + r * Math.cos(j * 0.449),
                reverse ? y - 0.04 : y + 0.27,
                0.37 + r * Math.sin(j * 0.449),
              ]),
            );
          }
          box(i === 3 ? 3.86 : 0.02, y, 0.86, 0.14, 0.28, 0.15, lamp);
        }
      }
      if (reverse && i === 0) {
        box(-0.04, 0.14, 0.51, 0.04, 1.72, 1.37, ivory);
        box(-0.09, 0.97, 0.53, 0.05, 0.05, 1.32, slate);
        for (const y of [0.17, 1.62]) box(-0.11, y, 0.78, 0.07, 0.17, 0.32, lamp);
      }
      if (i < 3) {
        box(i + 0.035, 0.07, 1.03, 0.93, 1.86, 0.67, i === 2 ? glass : 0xd3d4cd);
        for (const y of [0.4, 0.88, 1.41]) box(i, y, 1.89, 0.99, 0.047, 0.04, stone);
      } else {
        f(glass, [3, 0.15, 1.84], [3, 1.85, 1.84], [3.65, 1.85, 1.09], [3.65, 0.15, 1.09]);
        box(3.99, 0.23, 0.53, 0.025, 1.54, 0.36, slate);
        box(4, 0.65, 0.63, 0.025, 0.7, 0.32, ink);
      }
    }
}

export function speaker(m: Masonry, t: number) {
  m.box(0, 0, 1, 1, 0, 1.91, ink);
  const p = m.panel(0, 1, 0, 1);
  for (const y of [0.55, 1.4]) {
    const r = 0.31 + 0.045 * Math.sin(t * 9 + y);
    for (const [ratio, k] of [
      [1.11, 0x626364],
      [1, 0x090d11],
      [0.74, 0x2b333b],
      [0.34, 0x181e22],
    ])
      p.poly(
        Array.from({ length: 18 }, (_, j) => [
          0.5 + ratio * r * Math.cos(j * 0.349),
          y + ratio * r * Math.sin(j * 0.349),
        ]),
        k,
      );
  }
  const levels = 5 + Math.floor(3 * (1 + Math.sin(t * 8)));
  for (let i = 0; i < 11; i++)
    p.rect(0.07 + i * 0.08, 1.79, 0.061, 0.081, i > levels ? 0x333431 : i >= 8 ? 0xe93628 : 0x77ca54);
}
