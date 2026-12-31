import type { Graphics } from 'pixi.js';
import { drawGroundPoly as tile } from '../../render/drawIso';
import { Masonry, ivory, slate, stone } from './districtStone';

type Place = (x: number, y: number, w: number, d: number, h: number, paint: (m: Masonry) => void) => void;
const iron = 0x2b403e,
  gold = 0xc19e62,
  red = 0xbb3333;

// Keep the trunks, lamp posts and seats on the edges of the walk. These
// pieces are decorative like the rest of the promenade, never cover.
export function standard(add: Place, x: number, y: number, canada: boolean, banner: boolean) {
  add(x - 0.18, y - 0.18, 0.36, 0.36, 4.98, (m) => {
    m.cylinder(0.18, 0.18, 0, 0.23, 0.17, slate, 8);
    m.cylinder(0.18, 0.18, 0.17, 0.14, 0.46, iron, 8);
    m.box(0.132, 0.132, 0.096, 0.096, 0.55, 3.56, iron);
    for (const z of [0.61, 2.26, 3.83]) m.cylinder(0.18, 0.18, z, 0.092, 0.084, gold, 7);
    for (const i of [-1, 1]) {
      const a = 0.18 + i * 0.41;
      m.box(Math.min(0.18, a), 0.14, 0.48, 0.08, 3.49, 0.08, iron);
      m.face(iron, [0.18, 0.2, 3.19], [a, 0.2, 3.52], [a, 0.2, 3.62], [0.18, 0.2, 3.28]);
      m.turn(
        a,
        0.18,
        3.51,
        [
          [0, 0.13],
          [0.42, 0.239],
          [0.51, 0.21],
        ],
        ivory,
        6
      );
      m.turn(
        a,
        0.18,
        4.02,
        [
          [0, 0.29],
          [0.18, 0.095],
          [0.32, 0.027],
        ],
        iron,
        6
      );
      for (const s of [-1, 1])
        m.face(iron, [a + s * 0.11, 0.24, 3.51], [a + s * 0.21, 0.28, 4.05], [a + s * 0.17, 0.32, 4.04]);
    }
    if (!banner) return;
    m.box(0.2, 0.14, 0.92, 0.065, 3.33, 0.08, gold);
    const p = m.panel(0.26, 0.22, 1.77, 0.76);
    if (canada) {
      p.rect(0, 0, 0.76, 1.56, red);
      p.rect(0, 0.51, 0.76, 0.79, ivory);
      p.poly(
        [
          [0.38, 1.24],
          [0.26, 1.03],
          [0.19, 1.08],
          [0.22, 0.94],
          [0.075, 0.98],
          [0.12, 0.79],
          [0.32, 0.72],
          [0.38, 0.58],
          [0.42, 0.72],
          [0.64, 0.83],
          [0.69, 0.99],
          [0.53, 0.94],
          [0.58, 1.08],
          [0.48, 1.03],
        ],
        red,
        0.08
      );
    } else {
      p.rect(0, 0, 0.76, 1.56, 0x164968);
      p.rect(0, 0.57, 0.76, 0.99, ivory, 0.08);
      for (const z of [0.69, 0.96]) p.rect(0, z, 0.76, 0.14, red, 0.13);
      for (const u of [0.15, 0.38, 0.61])
        p.poly(
          [
            [u, 1.45],
            [u + 0.09, 1.31],
            [u, 1.22],
            [u - 0.09, 1.31],
          ],
          red,
          0.14
        );
    }
  });
}

export function seat(add: Place, x: number, y: number, frozen: boolean) {
  add(x, y, 1.89, 0.53, 1.14, (m) => {
    for (const i of [0.12, 1.68]) {
      m.box(i, 0.06, 0.11, 0.074, 0, 0.91, iron);
      m.box(i, 0.42, 0.11, 0.09, 0, 0.58, iron);
      m.box(i, 0.02, 0.11, 0.52, 0.57, 0.058, iron);
    }
    for (let j = 0; j < 3; j++) {
      m.box(0.03, 0.09 + j * 0.15, 1.83, 0.135, 0.39, 0.068, frozen ? ivory : 0x945438);
      m.box(0.03, 0.1, 1.83, 0.06, 0.59 + j * 0.12, 0.101, 0xa76037);
    }
  });
}

export function bed(add: Place, x: number, y: number, w: number, frozen: boolean, tint = red) {
  add(x, y, w, 0.81, 0.98, (m) => {
    m.box(0, 0, w, 0.81, 0, 0.36, stone);
    m.box(0.09, 0.09, w - 0.18, 0.63, 0.36, 0.02, 0x624433);
    const n = Math.floor(w / 0.36);
    for (let i = 0; i < n; i++) {
      const u = ((i + 0.5) * w) / n,
        z = 0.62 + 0.11 * Math.sin(i * 2.24 + x);
      m.box(u - 0.16, 0.12, 0.34, 0.51, 0.36, z - 0.34, i % 3 ? 0x35633a : 0x578345);
      if (frozen) m.box(u - 0.17, 0.09, 0.38, 0.58, z + 0.01, 0.083, 0xe3f5f6);
      else
        for (let j = 0; j < 3; j++)
          m.box(u - 0.12 + j * 0.08, 0.14 + j * 0.16, 0.12, 0.13, z + 0.04, 0.112, (i + j) % 3 ? tint : ivory);
    }
  });
}

export function plaza(g: Graphics, x: number, y: number, w: number, d: number, band: number) {
  tile(g, x, y, w, d, band);
  tile(g, x + 0.17, y + 0.17, w - 0.34, d - 0.34, 0xcbbfac);
  for (let i = 0.19; i < w - 0.54; i += 1.22) tile(g, x + i, y + 0.15, 0.043, d - 0.3, 0x665f51, 0.55);
  for (let j = 0.19; j < d - 0.54; j += 1.22) tile(g, x + 0.15, y + j, w - 0.3, 0.043, 0x665f51, 0.55);
  for (const v of [0.59, d - 0.65]) tile(g, x + 0.59, y + v, w - 1.18, 0.13, band, 0.84);
  for (const u of [0.59, w - 0.65]) tile(g, x + u, y + 0.59, 0.13, d - 1.18, band, 0.84);
}
