import type { Graphics } from 'pixi.js';
import type { Building } from '../structure/types';
import { DetailPen } from '../render/facadeDetails';

const bronze = 0x8c6030,
  gold = 0xf0bf65,
  iron = 0x243f46,
  stone = 0xf2e0bc;

// One module per roof cell, so even a corner of the lantern can detach.
export function lantern(p: DetailPen, x: number, y: number, snow: boolean) {
  const at = p.point;
  if (x < 3 || x > 11 || y < 2 || y > 5) {
    if (!snow && x !== 14 && y !== 8) {
      p.box(0, 0, 0.14, 0.027, 1, 0.013, 0x608080);
      if (y === 1 || y === 6) p.box(0, 0.46, 0.14, 1, 0.04, 0.015, 0x344f52);
    }
    if ((x === 1 || x === 13) && (y === 1 || y === 7)) {
      p.box(0.19, 0.19, 0.14, 0.62, 0.62, 0.38, stone);
      p.box(0.12, 0.12, 0.52, 0.76, 0.76, 0.1, 0xd8c9a8);
      p.box(0.26, 0.26, 0.62, 0.48, 0.48, 0.35, iron);
      p.box(0.2, 0.2, 0.97, 0.6, 0.6, 0.09, gold);
      p.box(0.36, 0.36, 1.06, 0.28, 0.28, 0.25, bronze);
    }
    return;
  }
  const h = (u: number, v: number) => 0.76 + 0.78 * Math.min(x + u - 3, 12 - x - u, y + v - 2, 6 - y - v);
  const pt = (u: number, v: number) => at(u, h(u, v), v);
  p.box(0, 0, 0.14, 1, 1, 0.53, iron);
  p.box(0, 0, 0.67, 1, 1, 0.09, gold);
  if (y === 5) {
    p.rect(0.09, 0.26, 0.82, 0.32, 0x8bb8b1, 1.005);
    p.rect(0.47, 0.24, 0.06, 0.36, bronze, 1.01);
  }
  if (x === 11) p.world([at(1, 0.26, 0.1), at(1, 0.26, 0.9), at(1, 0.58, 0.9), at(1, 0.58, 0.1)], 0x56828a);
  // Triangulate around the center to retain the sloping hips.
  const corners = [
    [0, 0],
    [1, 0],
    [1, 1],
    [0, 1],
  ];
  for (let i = 0; i < 4; i++) {
    const [u, v] = corners[i],
      [s, t] = corners[(i + 1) % 4];
    const du = h(1, 0.5) - h(0, 0.5),
      dv = h(0.5, 1) - h(0.5, 0);
    const pane = snow ? 0xe2f0ee : du < 0 ? 0x507883 : dv < 0 ? 0x87bab6 : 0xa5d8d0;
    p.world([pt(u, v), pt(s, t), pt(0.5, 0.5)], iron);
    const inset = (a: number) => 0.04 + 0.92 * a;
    p.world([pt(inset(u), inset(v)), pt(inset(s), inset(t)), pt(0.5, 0.5)], pane);
  }
  if (y === 5 || y === 4) {
    p.world([pt(0.12, 0.07), pt(0.3, 0.07), pt(0.68, 0.93), pt(0.5, 0.93)], snow ? 0xffffff : 0xb5ded1);
  }
  if (y === 4 && x >= 5 && x <= 9) p.box(0, 0, 2.32, 1, 0.09, 0.09, gold);
  if (x === 4 || x === 10) p.world([pt(0.94, 0), pt(1, 0), pt(1, 1), pt(0.94, 1)], gold);
}
export function standards(p: DetailPen, i: number) {
  const edge = i === 2 || i === 12;
  if (!edge) return;
  p.box(0.03, 0.16, 1.86, 0.94, 0.22, 0.07, gold);
  p.poly(
    [
      [0.14, 1.86],
      [0.86, 1.86],
      [0.86, -0.66],
      [0.5, -0.96],
      [0.14, -0.66],
    ],
    0x923849,
    0.35,
  );
  for (const sign of [-1, 1]) {
    p.poly(
      [
        [0.5, 0.47],
        [0.5, 0.97],
        [0.5 + sign * 0.26, 1.1],
        [0.5 + sign * 0.26, 0.6],
      ],
      stone,
      0.37,
    );
    p.rect(0.49 + sign * 0.3, -0.58, 0.022, 2.36, gold, 0.38);
  }
}

export function readingRoom(g: Graphics, b: Building) {
  const p = new DetailPen(
    g,
    (u, z, v = 0) => ({ x: b.x + u * b.cellSize, y: b.y + v * b.cellSize, z }),
    1,
    1,
  );
  const front = b.d - 1;
  const ruined = b.cells.every((c) => c.state === 'gone');
  // A broken outline of the lantern remains after the roof is cleared.
  if (ruined)
    for (let i = 0; i < 9; i++) {
      const x = 3 + i,
        y = 3.5 + Math.sin(i * 5.27) * 1.45;
      const dx = 0.85 * Math.cos(i * 3.8),
        dy = 1.15 + 0.67 * Math.sin(i * 7.6);
      p.world(
        [
          p.point(x, 0.08, y),
          p.point(x + 0.11, 0.08, y),
          p.point(x + 0.11 + dx, 0.08, y + dy),
          p.point(x + dx, 0.08, y + dy),
        ],
        iron,
      );
      for (let j = 0; j < 9; j++) {
        const u = x + Math.sin(j * 73 + i) * 0.75,
          v = y + Math.cos(j * 23 + i) * 1.26 + 0.56;
        p.world(
          [p.point(u, 0.07, v), p.point(u + 0.18, 0.07, v + 0.21), p.point(u + 0.36, 0.07, v + 0.04)],
          j % 3 ? 0x79b1b0 : 0xbce1d2,
        );
      }
    }
  for (let x = 4; x <= 10; x++) {
    const c = b.grid[0][x][front];
    if (!c || c.state === 'intact') continue;
    const t =
      c.state === 'gone'
        ? 1
        : c.state === 'falling'
          ? 0.45 + c.fallT * 0.55
          : c.state === 'cracked'
            ? 0.08
            : 0.45;
    if (c.state !== 'cracked' && x !== 7) {
      if (!ruined && c.state === 'gone') {
        for (const u of [0.09, 0.81]) p.box(x + u, 7.64, 0, 0.09, 0.45, 0.66, 0x533521);
        p.box(x, 7.44, 0.66, 1, 0.74, 0.11, 0x9c5d36);
        p.box(x + 0.13, 7.58, 0.77, 0.33, 0.32, 0.04, stone);
        p.box(x + 0.63, 7.64, 0.77, 0.18, 0.16, 0.06, bronze);
        p.box(x + 0.69, 7.69, 0.83, 0.04, 0.04, 0.36, gold);
        p.box(x + 0.48, 7.59, 1.15, 0.46, 0.24, 0.07, 0xffe397);
        p.box(x + 0.51, 7.6, 1.22, 0.4, 0.22, 0.16, 0x198260);
      } else if (ruined) p.box(x, 7.44, 0.08, 0.92, 0.55, 0.09, 0x855333);
    }
    for (let j = 0; j < 6; j++) {
      const u = x + 0.42 + 0.53 * Math.sin(31 * j + x * 8) * t,
        v = 8.97 + (0.1 + Math.cos(j * 7 + x) * 1.19) * t;
      const z = 0.085 + t * (1 - t) * ((j % 3) + 1) * 1.8;
      const color = [0x97382f, 0x235657, 0xdd9d35, 0x253858][(x + j) % 4];
      p.box(u, v, z, 0.26, 0.19, 0.075, color);
      p.rect(u, z + 0.016, 0.24, 0.04, 0xffdfab, v + 0.192);
      if (j % 2 === 0)
        p.world(
          [
            p.point(u + 0.1, z + 0.03, v + 0.3),
            p.point(u + 0.31, z + 0.03, v + 0.24),
            p.point(u + 0.41, z + 0.04, v + 0.43),
            p.point(u + 0.2, z + 0.05, v + 0.49),
          ],
          0xffefce,
        );
    }
  }
}
