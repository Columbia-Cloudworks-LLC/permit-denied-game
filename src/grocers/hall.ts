import type { Graphics } from 'pixi.js';
import type { Building } from '../structure/types';
import { DetailPen } from '../render/facadeDetails';
const iron = 0x193f40,
  cream = 0xffefc2,
  gilt = 0xf5bb51;
const covers = [0x156b64, 0xba4435, 0xd28527, 0x256568, 0x396078, 0xe08b31, 0xba4435, 0x167267];
const stock = [0xd9533c, 0xeeb453, 0xef7892, 0x8cba49, 0xe98439, 0xeeb453, 0xe56533, 0xf398b0];

export function vault(p: DetailPen, x: number, y: number, snow: boolean) {
  const at = p.point;
  const height = (u: number) => 1.14 + 1.65 * (1 - ((x + u - 8) / 3) ** 2);
  const left = height(0),
    right = height(1);
  p.poly(
    [
      [0, 0],
      [1, 0],
      [1, right],
      [0, left],
    ],
    iron,
    1,
  );
  p.world([at(1, 0, 0), at(1, 0, 1), at(1, right, 1), at(1, right, 0)], iron);
  if (x === 10)
    for (let i = 0; i < 2; i++) {
      const v = i * 0.5 + 0.05;
      p.world(
        [at(1, 0.18, v), at(1, 0.18, v + 0.4), at(1, 0.97, v + 0.4), at(1, 0.97, v)],
        y % 3 ? 0x83afa7 : 0xffce76,
      );
    }
  p.poly(
    [
      [0.07, 0.18],
      [0.93, 0.18],
      [0.93, height(0.9) - 0.19],
      [0.07, height(0.1) - 0.19],
    ],
    y === 9 ? 0xeeb24f : 0x87ada5,
    1.01,
  );
  p.rect(0, 0.94, 1, 0.09, iron, 1.02);
  p.poly(
    [
      [0.05, 0.21],
      [0.16, 0.21],
      [0.96, height(0.89) - 0.17],
      [0.86, height(0.89) - 0.17],
    ],
    iron,
    1.03,
  );
  const point = (u: number, v: number) => at(u, left + (right - left) * u, v);
  const strip = (u: number, v: number, s: number, t: number, c: number) =>
    p.world([point(u, v), point(s, v), point(s, t), point(u, t)], c);
  strip(0, 0, 1, 1, snow ? 0xe1eeed : [0x67988b, 0x58897d, 0x4d8478, 0x377468, 0x2c6059, 0x224d4b][x - 5]);
  if ((x === 7 || x === 8) && y > 0 && y < 9) {
    strip(0.04, 0.04, 0.96, 0.96, iron);
    strip(0.11, 0.1, 0.89, 0.9, snow ? 0xe2eeeb : x === 7 ? 0xafdad3 : 0x79afa8);
    strip(0.11, 0.46, 0.89, 0.52, iron);
  }
  strip(0, 0.935, 1, 1, y % 3 === 0 ? gilt : iron);
  strip(0, 0, 0.04, 1, iron);
  if (y === 9 && x === 8)
    return () => {
      const ring = (r: number, c: number) =>
        p.poly(
          Array.from({ length: 32 }, (_, j) => [
            r * Math.cos((j * Math.PI) / 16),
            1.64 + r * 1.15 * Math.sin((j * Math.PI) / 16),
          ]),
          c,
          1.09,
        );
      ring(0.99, iron);
      ring(0.87, gilt);
      ring(0.76, cream);
      for (let j = 0; j < 12; j++)
        p.rect(
          0.63 * Math.sin((j * Math.PI) / 6) - 0.034,
          1.59 + 0.71 * Math.cos((j * Math.PI) / 6),
          0.07,
          0.1,
          iron,
          1.12,
        );
      p.poly(
        [
          [-0.045, 1.6],
          [0.045, 1.68],
          [-0.36, 1.99],
          [-0.44, 1.91],
        ],
        iron,
        1.14,
      );
      p.poly(
        [
          [-0.02, 1.68],
          [0.02, 1.59],
          [0.55, 1.94],
          [0.51, 2.02],
        ],
        iron,
        1.14,
      );
      ring(0.09, 0xb34026);
    };
}
export function stall(p: DetailPen, i: number) {
  if (i === 7 || i === 8) return;
  const n = Math.floor(i / 2),
    depth = [1.2, 0.84, 1.47, 0.63, 0.63, 1.31, 1.03, 1.44][n];
  const flower = n === 2 || n === 7,
    bread = n === 1 || n === 5;
  const v = depth * 0.69;
  p.box(0.07, v, 0.05, 0.86, 0.57, 0.55, 0x9e592d);
  for (let j = 0; j < 3; j++) p.rect(0.1, 0.15 + j * 0.147, 0.8, 0.034, 0xf2b268, v + 0.58);
  for (let j = 0; j < 4; j++) {
    const u = 0.12 + j * 0.2;
    if (flower) {
      p.box(u, v + 0.12, 0.59, 0.065, 0.07, 0.41, 0x347047);
      p.box(u - 0.05, v + 0.08, 0.93 + 0.15 * (j % 2), 0.2, 0.19, 0.18, j % 2 ? stock[n] : 0xffcc42);
    } else if (bread) {
      p.box(u, v + 0.04, 0.6, 0.154, 0.48, 0.16, stock[n]);
      for (let k = 0; k < 3; k++) p.box(u + 0.02, v + 0.1 + k * 0.13, 0.76, 0.1, 0.04, 0.018, cream);
    } else
      for (let k = 0; k < 2; k++)
        p.box(u, v + 0.08 + k * 0.23, 0.61, 0.176, 0.18, 0.16, k ? stock[n] : 0xfac34e);
  }
  if (i % 2 === 0) p.box(0.02, depth - 0.09, 0, 0.055, 0.065, 1.67, iron);
  for (let j = 0; j < 3; j++) {
    const u = j / 3,
      r = (j + 1) / 3,
      c = (i + j) % 2 ? cream : covers[n];
    p.world(
      [p.point(u, 2.23, 0.14), p.point(r, 2.23, 0.14), p.point(r, 1.76, depth), p.point(u, 1.76, depth)],
      c,
    );
    p.poly(
      [
        [u, 1.77],
        [r, 1.77],
        [r, 1.61],
        [u + 0.167, 1.53],
        [u, 1.61],
      ],
      c,
      depth,
    );
  }
}
export function aftermath(g: Graphics, b: Building) {
  const p = new DetailPen(
    g,
    (u, z, v = 0) => ({ x: b.x + u * b.cellSize, y: b.y + b.d * b.cellSize + v, z }),
    1,
    1,
  );
  // The clock lands face up at the broken entrance.
  if (b.grid[0][8][b.d - 1].state === 'gone') {
    const dial = (r: number, color: number) =>
      p.world(
        Array.from({ length: 24 }, (_, i) =>
          p.point(
            8.24 + Math.cos((i * Math.PI) / 12) * r,
            0.11,
            1.33 + Math.sin((i * Math.PI) / 12) * r * 1.15,
          ),
        ),
        color,
      );
    dial(0.96, iron);
    dial(0.84, gilt);
    dial(0.75, cream);
    for (let i = 0; i < 12; i++)
      p.box(
        8.2 + 0.63 * Math.sin((i * Math.PI) / 6),
        1.3 + 0.72 * Math.cos((i * Math.PI) / 6),
        0.12,
        0.07,
        0.08,
        0.02,
        iron,
      );
    p.box(8.21, 0.71, 0.12, 0.066, 0.62, 0.025, iron);
    p.box(8.24, 1.29, 0.12, 0.42, 0.06, 0.025, iron);
    for (let j = 0; j < 5; j++)
      p.world(
        [p.point(8.26, 0.15, 1.34), p.point(8.8, 0.15, 1.49 + j * 0.1), p.point(8.78, 0.15, 1.53 + j * 0.1)],
        0x80634a,
      );
  }
  if (b.cells.every((c) => c.state === 'gone'))
    for (let i = 0; i < 8; i++) {
      const u = 5 + Math.sin(i * 8) * 0.6,
        v = (i + 1.35 - b.d) * b.cellSize,
        reach = 2.3 + 1.4 * Math.sin(i * 3.7),
        slope = 0.92 * Math.cos(i * 5);
      p.world(
        [
          p.point(u, 0.06, v),
          p.point(u + reach, 0.06, v + slope),
          p.point(u + reach, 0.06, v + slope + 0.12),
          p.point(u, 0.06, v + 0.09),
        ],
        iron,
      );
      for (let j = 0; j < 6; j++) {
        const x = u + reach * 0.6 + Math.cos(i + j * 7) * 1.27;
        p.box(x, v + 0.45 * Math.sin(j * 8), 0.06, 0.2, 0.14, 0.04, j % 3 ? 0x799e97 : 0xb5d7ce);
      }
    }
  for (let i = 0; i < b.w; i++) {
    const c = b.grid[0][i][b.d - 1];
    if (!c || c.state === 'intact' || i === 7 || i === 8) continue;
    const n = Math.floor(i / 2);
    const t =
      c.state === 'gone'
        ? 1
        : c.state === 'falling'
          ? 0.38 + c.fallT * 0.62
          : c.state === 'cracked'
            ? 0.1
            : 0.38;
    for (let j = 0; j < 6; j++) {
      const u = i + j / 6,
        v = 0.62 + 0.22 * Math.sin(i * 5 + j * 0.5);
      const z = 0.12 + (1 - t) * 1.54 + 0.13 * Math.abs(Math.sin(j * 5 + i));
      p.world(
        [
          p.point(u, z, v),
          p.point(u + 0.17, z, v + 0.04),
          p.point(u + 0.17, 0.07, v + 0.63),
          p.point(u, 0.07, v + 0.58),
        ],
        (j + i) % 2 ? covers[n] : cream,
      );
    }
    for (let j = 0; j < 7; j++) {
      const u = i + 0.46 + Math.sin(31 * i + j * 9) * t,
        v = 1.1 + t * (1.4 + Math.cos(17 * j + i) * 1.34),
        z = 0.025 + (1 - t) * Math.abs(Math.sin(t * 9 + j)) * 0.68;
      p.box(u, v, z, 0.15, n === 1 || n === 5 ? 0.37 : 0.17, 0.12, j === 0 ? gilt : stock[n]);
    }
  }
}
