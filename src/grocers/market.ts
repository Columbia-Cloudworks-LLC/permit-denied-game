import type { Graphics } from 'pixi.js';
import type { Building } from '../structure/types';
import { DetailPen } from '../render/facadeDetails';

const fruit = [0xe95329, 0xff9731, 0xffc04d, 0xbacf47, 0x799839];
const cream = 0xffefc5,
  blue = 0x28689b;

function peach(p: DetailPen, x: number, y: number, z: number, c: number) {
  p.box(x, y, z, 0.138, 0.139, 0.113, c);
  p.rect(x + 0.01, z + 0.075, 0.053, 0.037, 0xffdf8a, y + 0.14);
}

export function market(p: DetailPen, i: number, front: boolean) {
  if (!front) {
    if (i >= 4) {
      for (let j = 0; j < 7; j++) p.rect(0, 0.18 + j * 0.24, 1, 0.025, 0x853b33, 0.04);
      if (i === 4 || i === 5) {
        const sign = p.plane((u, z, v) => p.point(1 - u, z, v), 1);
        sign.rect(0.08, 0.39, 0.84, 1.23, cream, 0.08);
        sign.rect(0.13, 0.44, 0.74, 1.13, blue, 0.09);
        // Painted fruit on paired enamel panels.
        sign.poly(
          [
            [0.2, 0.97],
            [0.35, 1.19],
            [0.63, 1.19],
            [0.79, 0.97],
            [0.72, 0.71],
            [0.51, 0.58],
            [0.28, 0.69],
          ],
          i === 5 ? 0xff9629 : 0xe54c34,
          0.1,
        );
        sign.poly(
          [
            [0.49, 1.16],
            [0.25, 1.29],
            [0.21, 1.47],
            [0.45, 1.39],
          ],
          0xa7c953,
          0.11,
        );
        sign.poly(
          [
            [0.29, 0.95],
            [0.42, 1.12],
            [0.5, 1.12],
            [0.35, 0.95],
          ],
          cream,
          0.11,
        );
      }
    }
    if (i === 3)
      for (let n = 0; n < 3; n++) {
        p.box(0.1, 0.16, 0.55 + n * 0.29, 0.76, 0.62, 0.25, 0x568b65);
        p.rect(0.31, 0.67 + n * 0.29, 0.34, 0.07, 0x243e39, 0.79);
      }
    return;
  }
  if (i === 4) return;
  for (let j = 0; j < 4; j++) {
    const u = j / 4,
      c = j % 2 ? cream : i < 3 ? blue : 0xda4933;
    const v = i === 2 ? 0.59 : 1.14;
    p.world(
      [p.point(u, 2.25, 0.14), p.point(u + 0.25, 2.25, 0.14), p.point(u + 0.25, 1.8, v), p.point(u, 1.8, v)],
      c,
    );
    p.poly(
      [
        [u, 1.81],
        [u + 0.25, 1.81],
        [u + 0.25, 1.69],
        [u + 0.18, 1.62],
        [u + 0.07, 1.62],
        [u, 1.69],
      ],
      c,
      v,
    );
  }
  if (i === 0 || i === 8) p.box(i === 8 ? 0.91 : 0.04, 1.01, 0, 0.052, 0.06, 1.8, cream);
  if (i < 5) return;
  for (let tier = 1; tier >= 0; tier--) {
    const y = 0.75 - tier * 0.42,
      z = 0.15 + tier * 0.36;
    p.box(0.05, y, z, 0.9, 0.43, 0.25, 0xa66132);
    p.rect(0.06, z + 0.13, 0.88, 0.043, 0xe2a353, y + 0.44);
    for (let row = 0; row < 2; row++)
      for (let j = 0; j < 5; j++) {
        if (i === 6 && tier === 0 && j < 3) continue;
        peach(p, 0.09 + j * 0.165, y + 0.04 + row * 0.17, z + 0.25, fruit[(i - 5 + tier + (j % 2)) % 5]);
      }
  }
  p.box(0.38, 0.63, 0.91, 0.04, 0.04, 0.32, 0xab7641);
  p.rect(0.24, 1.06, 0.38, 0.23, cream, 0.68);
  p.rect(0.29, 1.13, 0.24, 0.056, 0x992f25, 0.69);
}

export function spill(g: Graphics, b: Building) {
  const p = new DetailPen(
    g,
    (u, z, v = 0) => ({ x: b.x + u * b.cellSize, y: b.y + b.d * b.cellSize + v, z }),
    1,
    1,
  );
  for (let i = 5; i <= 8; i++) {
    const cell = b.grid[0][i][b.d - 1];
    if (!cell || (cell.state === 'intact' && cell.cladding?.hp !== 0)) continue;
    const t = cell.state === 'gone' ? 1 : cell.state === 'falling' ? 0.24 + 0.76 * cell.fallT : 0.24;
    p.box(i + 0.17, 0.45, 0.02, 0.64, 0.39, 0.14, 0xb87942);
    for (let j = 0; j < 12; j++) {
      const f = Math.min(1, t * (1 + 0.11 * (j % 4))),
        a = 1 - (1 - f) ** 2;
      const x = i + 0.4 + Math.sin(i * 8 + j * 5) * a * 1.14,
        y = 0.62 + a * (j === 0 ? 3.75 : 0.46 + ((j * 1.71) % 2.4));
      const z = 0.02 + 0.52 * (1 - f) * Math.abs(Math.cos(f * 8));
      p.box(x, y, 0.01, 0.15, 0.14, 0.008, 0x514338);
      peach(p, x, y, z, fruit[(i + j) % 5]);
    }
  }
}
