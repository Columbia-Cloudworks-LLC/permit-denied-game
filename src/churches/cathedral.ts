import type { Graphics } from 'pixi.js';
import type { Building } from '../structure/types';
import { pen, ivory, ink, gold, type Point } from './geometry';

type Tools = ReturnType<typeof pen>;
const jewels = [0xb53943, 0x3f83ae, 0xf2b449, 0x4fafa4, 0x713758];

export function westFront(
  { face, box, poly, mount, cross }: Tools,
  m: number,
  d: number,
  h: number,
  rise: number,
) {
  const f = face(false, d);
  mount('roof');
  // Verdigris sheets, standing ribs and gilt ridge cresting.
  for (let y = 0; y < d; y += 3) {
    const X = m + 6.73;
    poly(0x659387, [m, y, h + rise], [m, y + 0.09, h + rise], [X, y + 0.09, h], [X, y, h]);
    for (let j = 0; j < 3; j++) {
      const x = m + j * 2.24,
        z = h + rise * (1 - j / 3);
      poly(0x36584f, [x, y, z], [x, y + 3, z], [x + 0.063, y + 3, z - 0.047], [x + 0.063, y, z - 0.047]);
    }
    box(m - 0.12, y, h + rise, 0.24, 0.2, 0.4, 0xa58342);
    poly(gold, [m - 0.22, y, h + rise + 0.37], [m, y, h + rise + 1.02], [m + 0.22, y, h + rise + 0.37]);
  }
  for (let y = 3; y < d - 2; y += 5) {
    mount([m + 4, y + 0.5]);
    const z = h + rise * 0.36;
    box(m + 3.4, y, z, 1.42, 1.35, 1.23, 0x967e60);
    const s = face(true, m + 4.82);
    s.arch(y + 0.675, z + 0.13, 0.85, 1.03, ivory, true);
    s.arch(y + 0.675, z + 0.16, 0.66, 0.88, ink, true);
    s.rect(y + 0.64, z + 0.16, 0.07, 0.72, gold);
    poly(
      0x233f40,
      [m + 4.86, y - 0.1, z + 1.22],
      [m + 4.86, y + 0.67, z + 2.2],
      [m + 4.86, y + 1.45, z + 1.22],
    );
    poly(
      0x608f84,
      [m + 3.1, y + 0.67, z + 2.2],
      [m + 4.86, y + 0.67, z + 2.2],
      [m + 4.86, y + 1.45, z + 1.22],
      [m + 3.1, y + 1.45, z + 1.22],
    );
  }
  mount('roof');
  cross(m, d, h + rise, 1.34);
  for (const side of [-1, 1])
    for (let i = 0; i < 4; i++) {
      const x = m + side * (0.34 + i * 0.61);
      f.arch(x, 10.11, 0.54, 2.77 - i * 0.48, ivory, true);
      f.arch(x, 10.18, 0.38, 2.43 - i * 0.48, ink, true);
      f.arch(x, 10.24, 0.19, 2.08 - i * 0.48, 0x618795, true);
    }
  mount('wall');
  for (let i = 0; i < 6; i++)
    f.arch(
      m,
      0.35,
      4.16 - i * 0.32,
      5.02 - i * 0.29,
      [0xa39075, ivory, 0x866e58, 0xeed7a6, 0x615143, ink][i],
      true,
    );
  for (const dx of [-2.25, 2.25]) {
    const x = m + dx;
    box(x - 0.15, d, 0, 0.3, 0.34, 5.25, ivory);
    box(x - 0.22, d, 4.84, 0.44, 0.46, 0.23, 0xb89a69);
    f.shape(ivory, [x - 0.24, 5.2], [x, 6.34], [x + 0.24, 5.2]);
  }
  // Recessed stone archivolts and alternating jewel petals.
  for (let i = 0; i < 4; i++) {
    const r = 2.51 - i * 0.12;
    f.shape(
      [0x9d8a6f, ivory, 0x8e785e, gold][i],
      ...Array.from({ length: 40 }, (_, n): [number, number] => [
        m + r * Math.cos((n * Math.PI) / 20),
        7.65 + r * Math.sin((n * Math.PI) / 20),
      ]),
    );
  }
  f.rose(m, 7.65, 2.08);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6,
      x = m + 1.43 * Math.cos(a),
      z = 7.65 + 1.43 * Math.sin(a);
    f.shape(0xffdb83, [x - 0.09, z], [x, z + 0.12], [x + 0.09, z], [x, z - 0.12]);
  }
}

// Paint underneath the surviving shell. Tie each transverse arch to its
// own row so the opening advances with the real damage front.
export function nave(g: Graphics, b: Building) {
  const { box, poly, face } = pen(g, b.x, b.y);
  const m = b.w / 2;
  const standing = (x: number, y: number) => {
    const c = b.grid[0][x]?.[y];
    return c && (c.state === 'intact' || c.state === 'cracked');
  };
  for (let y = 2; y < b.d - 1; y += 3) {
    if (standing(0, y)) face(true, 0.08).windowAt(y, 2.1, 1.26, 5.4, 'lancet');
  }
  for (let y = 1; y < b.d; y++) {
    const broken = !standing(0, y) && !standing(b.w - 1, y);
    if (!broken) {
      for (const x of [1.2, 7.74]) {
        box(x, y, 0, 4.05, 0.99, 0.018, y % 2 ? 0x796249 : 0x69503c);
        if (y % 3 === 1)
          for (let j = 0; j < 5; j++) {
            const u = x + j * 0.62;
            poly(
              [0xbd8251, 0x797d8e, 0xb26852, 0xe2ac5c, 0x6e9398][j],
              [u, y, 0.03],
              [u + 0.5, y, 0.03],
              [u + 1.28, y + 0.94, 0.03],
              [u + 0.78, y + 0.94, 0.03],
            );
          }
      }
    }
    if (broken) {
      for (const side of [-1, 1]) {
        const x = m + side * 3.55;
        if (y % 3 === 2) {
          box(x - 0.39, y, 0, 0.78, 0.8, 0.14, 0x93836d);
          box(x - 0.24, y + 0.09, 0.14, 0.48, 0.55, 0.13, 0xc5af88);
        }
        for (let i = 0; i < 3; i++) {
          const u = x + Math.sin(y * 24 + i) * 1.62,
            v = y + Math.cos(y + i * 8) * 0.36;
          box(u, v, 0, 0.23 + ((y * i) % 4) * 0.08, 0.19, 0.08, i % 2 ? 0x897358 : 0xaf9676);
        }
      }
    }
    if (broken && [2, 6, 7, 15, 18].includes(y)) continue;
    box(m - 1.14, y, 0, 2.28, 0.99, 0.036, broken ? 0x815b4a : 0x84333b);
    for (const x of [m - 1.03, m + 0.94]) box(x, y, 0.04, 0.085, 0.98, 0.012, 0xd4a655);
    poly(
      broken ? 0xb99567 : 0xffdc93,
      [m - 0.42, y + 0.5, 0.06],
      [m, y + 0.12, 0.06],
      [m + 0.42, y + 0.5, 0.06],
      [m, y + 0.89, 0.06],
    );
  }
  for (let y = 2; y < b.d - 1; y += 3) {
    for (const x of [2, 8])
      if (standing(x === 2 ? 0 : b.w - 1, y)) {
        box(x, y, 0.1, 3, 0.58, 0.44, 0x714328);
        box(x, y + 0.45, 0.5, 3, 0.12, 0.43, 0x94542f);
      }
    if (!standing(0, y) || !standing(b.w - 1, y)) continue;
    for (const sign of [-1, 1]) {
      const x = m + sign * 3.55;
      box(x - 0.24, y, 0, 0.48, 0.52, 6.5, 0x845437);
      for (const z of [0.15, 5.98, 6.35]) box(x - 0.36, y - 0.1, z, 0.72, 0.72, 0.24, 0xd1ae73);
      const f = face(false, y + 0.52);
      for (let j = 0; j < 6; j++) {
        const pt = (t: number, r: number): [number, number] => [
          m + sign * r * Math.cos((t * Math.PI) / 12),
          6.5 + 4.63 * Math.sin((t * Math.PI) / 12) + ((r - 3.55) * t) / 6,
        ];
        f.shape(0x633c2a, pt(j, 3.83), pt(j + 1, 3.83), pt(j + 1, 3.24), pt(j, 3.24));
        f.shape(0xd7974a, pt(j, 3.39), pt(j + 1, 3.39), pt(j + 1, 3.31), pt(j, 3.31));
      }
    }
    box(m - 0.035, y, 7.6, 0.07, 0.08, 3.3, ink);
    box(m - 0.26, y - 0.18, 7.1, 0.52, 0.45, 0.55, gold);
    for (const z of [7.03, 7.63]) box(m - 0.31, y - 0.22, z, 0.62, 0.55, 0.09, ink);
    box(m - 0.17, y + 0.27, 7.17, 0.34, 0.03, 0.39, 0xffefaa);
  }
  if (!standing(6, b.d - 1))
    for (let i = 0; i < 94; i++) {
      const x = m + Math.sin(i * 78) * 2.63,
        y = b.d - 1.25 + Math.sin(i * 31.1) * 1.92;
      const pt = (a: number, v: number): Point => [x + a, y + v, 0.09];
      poly(jewels[i % 5], pt(0, 0), pt(0.11 + (i % 4) * 0.075, 0.03), pt(0.07, 0.09 + (i % 3) * 0.07));
    }
}
