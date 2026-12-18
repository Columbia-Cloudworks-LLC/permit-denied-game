import type { Graphics } from 'pixi.js';
import type { Building } from '../structure/types';
import { pen, ink, ivory, gold, type Point } from './geometry';

const cedar = 0xb86938,
  light = 0xf2b873,
  grain = 0x673821;
const glass = [0x2e586b, 0x39868c, 0x69afa9, 0xf6c359, 0xe67d39, 0xb54a3e];
type UV = [number, number];

export function chapel({ mount, poly, box, face, cross }: ReturnType<typeof pen>, d: number) {
  const f = face(false, d);
  mount('wall');
  // Fanlight radiating from the crossing. Keep the tips inside the rake.
  const edge: UV[] = [
    [0.15, 0.56],
    [4, 9.66],
    [7.85, 0.56],
    [0.15, 0.56],
  ];
  for (let side = 0; side < 3; side++) {
    const [a, b] = edge[side],
      [c, e] = edge[side + 1];
    const point = (i: number, t: number): UV => [
      4 + (a + ((c - a) * i) / 8 - 4) * t,
      5.16 + (b + ((e - b) * i) / 8 - 5.16) * t,
    ];
    for (let i = 0; i < 8; i++)
      for (let j = 0; j < 3; j++) {
        const r = [0.09, 0.41, 0.73][j],
          s = [0.4, 0.718, 0.99][j];
        const color =
          j === 0 ? (i % 2 ? gold : 0xffdf86) : j === 1 ? glass[2 + ((i + side) % 4)] : glass[(i + side) % 3];
        f.shape(color, point(i + 0.04, r), point(i + 0.96, r), point(i + 0.96, s), point(i + 0.04, s));
      }
  }
  for (const sign of [-1, 1]) {
    const x = 4 + sign * 4;
    f.shape(grain, [x, 0.28], [4, 9.98], [4, 9.09], [x - sign * 0.39, 0.28]);
    f.shape(light, [x, 0.28], [4, 9.98], [4, 9.64], [x - sign * 0.16, 0.28]);
    for (const offset of [1.27, 2.57]) {
      const u = 4 + sign * offset;
      f.rect(u - 0.06, 0.39, 0.12, 9.25 - offset * 2.34, grain);
      f.rect(u - 0.05, 0.39, 0.045, 9.25 - offset * 2.34, light);
    }
    box(4 + sign * 1.36 - 0.09, d + 0.71, 0.02, 0.18, 0.18, 2.67, cedar);
    box(4 + sign * 1.36 - 0.16, d + 0.65, 0.02, 0.32, 0.3, 0.49, 0x9e8f77);
  }
  box(2.37, d, 2.59, 3.26, 1.05, 0.17, grain);
  box(2.31, d, 2.76, 3.38, 1.09, 0.09, light);
  cross(4, d + 0.07, 3.62, 3.87, false, grain);
  cross(4, d + 0.24, 3.76, 3.62, false, ivory);
  mount('roof');
  // Paired bands of flush roof glass, each pane follows its own roof support.
  const roof = (u: number, v: number): Point => [4 + u, v, 10 - (9 * u) / 4.24];
  const panel = (x: number, y: number, X: number, Y: number, c: number) =>
    poly(c, roof(x, y), roof(X, y), roof(X, Y), roof(x, Y));
  for (let j = 0; j < d; j++) {
    if (j % 3 === 0) panel(0, j, 4.24, j + 0.073, 0x677078);
    if (j % 3 === 1 || j % 3 === 2) {
      panel(1.13, j + 0.07, 2.13, j + 0.98, ink);
      panel(1.19, j + 0.13, 2.07, j + 0.92, j % 3 === 1 ? 0x547985 : 0x669499);
      panel(1.36, j + 0.13, 1.46, j + 0.92, 0x96bcb5);
      panel(1.72, j + 0.13, 1.75, j + 0.92, ink);
      panel(2.07, j + 0.06, 2.12, j + 0.98, 0xb48a57);
    }
  }
  box(3.91, 0, 10, 0.18, d, 0.09, 0xbd7540);
  box(8.14, 0, 0.94, 0.15, d, 0.13, light);
}

export function timberHall(g: Graphics, b: Building) {
  const { poly, box, face } = pen(g, b.x, b.y);
  const wall = (x: number, y: number) => ['intact', 'cracked'].includes(b.grid[0][x][y].state);
  for (let y = 0; y < b.d; y++) {
    const up = wall(0, y) && wall(7, y);
    for (let j = 0; j < 3; j++) {
      const v = y + j / 3;
      box(1.1, v, 0, 5.8, 0.32, 0.04, up ? (j % 2 ? 0xad704b : 0xbc8158) : 0x896349);
    }
    if (up) {
      box(3.37, y, 0.05, 1.26, 1, 0.014, 0x24636a);
      for (const x of [3.43, 4.5]) box(x, y, 0.065, 0.05, 1, 0.01, gold);
      if (y % 3 === 1)
        for (let i = 0; i < 5; i++) {
          const u = 1.45 + i * 0.91;
          poly(
            glass[i],
            [u, y, 0.08],
            [u + 0.44, y, 0.08],
            [u + 1.1, y + 0.7, 0.08],
            [u + 0.66, y + 0.7, 0.08],
          );
        }
    }
  }
  for (let y = 1; y < b.d - 1; y += 2) {
    const f = face(false, y + 0.2);
    if (!wall(0, y) || !wall(7, y)) {
      for (const x of [0.65, 5.22]) {
        const d = Math.sin(x * 13 + y * 7) * 0.78;
        poly(
          grain,
          [x, y, 0.08],
          [x + 2.12, y + d, 0.08],
          [x + 2.12, y + d + 0.16, 0.08],
          [x, y + 0.16, 0.08],
        );
        box(x + 0.36, y + 0.1, 0.09, 0.31, 0.29, 0.12, cedar);
        for (let j = 0; j < 4; j++)
          box(
            x + Math.sin(7 * j + y) * 0.85 + 0.87,
            y + Math.cos(j * 17 + x) * 0.72,
            0.09,
            0.35,
            0.09,
            0.055,
            j % 2 ? light : grain,
          );
      }
      if (y !== 5) box(3.37, y, 0.05, 1.26, 1.3, 0.02, 0x3f6764);
      continue;
    }
    for (const side of [-1, 1]) {
      const x = 4 + side * 3.86;
      f.shape(grain, [x, 0.16], [4, 9.79], [4, 8.79], [x - side * 0.47, 0.16]);
      f.shape(light, [x - side * 0.06, 0.16], [4, 9.61], [4, 9.16], [x - side * 0.28, 0.16]);
      box(side === -1 ? 1.14 : 4.86, y, 0.22, 2, 0.46, 0.18, cedar);
      box(side === -1 ? 1.14 : 4.86, y + 0.39, 0.39, 2, 0.085, 0.46, grain);
    }
    box(2.14, y, 5.21, 3.72, 0.16, 0.18, cedar);
    box(3.98, y, 3.57, 0.04, 0.04, 1.68, ink);
    box(3.78, y - 0.16, 3.16, 0.44, 0.36, 0.46, 0xffda7b);
    box(3.73, y - 0.2, 3.62, 0.54, 0.44, 0.075, grain);
  }
  for (let i = 0; i < 8; i++) {
    if (wall(i, b.d - 1)) continue;
    for (let j = 0; j < 13; j++) {
      const u = i + Math.sin(j * 8 + i) * 0.85 + 0.48,
        v = b.d + 0.16 + Math.cos(i * 2 + j * 17) * 1.27;
      poly(
        glass[(i + j) % 6],
        [u, v, 0.09],
        [u + 0.09, v + 0.19, 0.1],
        [u + 0.12 + (j % 4) * 0.074, v + 0.04, 0.1],
      );
    }
  }
}
