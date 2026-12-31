import type { Graphics } from 'pixi.js';
import { drawGroundPoly as rect, drawOrientedGround as band, drawWorldPoly } from '../../render/drawIso';
import { standard } from './civicFurniture';
import { ivory, stone, slate } from './districtStone';

const red = 0xbb3333,
  coffee = 0x4b3933,
  steel = 0x283638,
  azure = 0x3970ac,
  green = 0x249463,
  gold = 0xe9ab3a;
const stations = [
  [717.22, 55.7, [green, gold]],
  [688.42, 49.37, [green, gold]],
  [691.62, 514.41, [green, gold, azure, 0xe48424, 0x9fa5ac]],
  [1047.48, 828.66, [green]],
] as const;
const docks = [
  [689.33, 49.04, 4],
  [682.14, 514.72, 5],
  [1042.73, 829.42, 6],
  [721.32, 57.36, 4],
];

export function transitPavement(g: Graphics) {
  for (const [x, y, n] of docks) {
    const w = 0.59 * n + 0.21;
    rect(g, x - 0.36, y - 0.17, w + 0.72, 2.27, 0x8d8070);
    rect(g, x - 0.28, y - 0.09, w + 0.56, 2.11, 0xc9bcaa);
    rect(g, x + 0.02, y + 0.08, w, 0.57, slate);
    rect(g, x + 0.02, y + 0.13, w, 0.075, ivory);
    for (let i = 0; i < n; i++) band(g, x + 0.39 + i * 0.59, y + 1.16, Math.PI * 0.5, 1.59, 0.19, 0x423322, 0.32);
  }
  for (const [x, y] of stations) {
    rect(g, x - 0.29, y - 0.28, 1.29, 1.22, stone);
    band(g, x - 0.37, y + 0.66, -0.62, 1.84, 0.62, 0x433e37, 0.29);
  }
  // Continue the gravel paths behind the Big Chair plaza and frame
  // the civic green with red brick instead of two dead-end tile strips.
  for (const x of [1019.72, 1047.11]) {
    rect(g, x - 0.88, 827.32, 1.76, 8.48, 0x8d5448);
    rect(g, x - 0.72, 827.32, 1.44, 8.48, 0xc7baa4);
    for (let i = 0; i < 10; i++) rect(g, x - 0.74, 827.64 + i * 0.81, 1.48, 0.051, 0x967360);
  }
  for (let i = 0; i < 18; i++) {
    const y = 521.36 - i * 0.36,
      x = 688.08 + 0.69 * Math.sin(i * 0.26);
    band(g, x, y, Math.atan2(0.36, -0.179 * Math.cos(i * 0.26)), 0.41, 0.71, 0x6e665a, 0.21);
  }
  // Inlaid District stars and bars outside the U Street record shops.
  const x = 702.42,
    y = 50.78;
  rect(g, x - 1.27, y - 1.37, 2.54, 2.74, 0x765549);
  rect(g, x - 1.17, y - 1.26, 2.34, 2.52, ivory);
  for (const v of [-0.12, 0.51]) rect(g, x - 1.17, y + v, 2.34, 0.31, red);
  for (const u of [-0.71, 0, 0.71])
    drawWorldPoly(
      g,
      Array.from({ length: 10 }, (_, i) => {
        const r = i % 2 ? 0.131 : 0.333,
          a = (i * Math.PI) / 5;
        return { x: x + u + r * Math.sin(a), y: y - 0.66 - r * Math.cos(a), z: 0.021 };
      }),
      red
    );
}

export function transitStops(add: Parameters<typeof standard>[0], snow: boolean) {
  for (const [x, y, lines] of stations) {
    add(x, y, 0.71, 0.66, 3.88, (m) => {
      m.box(0, 0, 0.71, 0.66, 0, 0.18, slate);
      m.box(0.053, 0.056, 0.59, 0.55, 0.18, 3.57, coffee);
      m.box(0.032, 0.034, 0.63, 0.61, 3.74, 0.079, snow ? ivory : 0x786755);
      for (const p of [m.panel(0.053, 0.61, 0, 0.59), m.panel(0.64, 0.056, 0, 0.55, true)]) {
        p.poly(
          [
            [0.044, 3.09],
            [0.044, 3.57],
            [0.137, 3.57],
            [0.282, 3.31],
            [0.42, 3.57],
            [0.511, 3.57],
            [0.511, 3.09],
            [0.415, 3.09],
            [0.415, 3.37],
            [0.278, 3.143],
            [0.14, 3.37],
            [0.14, 3.09],
          ],
          ivory
        );
        lines.forEach((col, i) => p.rect(0.024, 2.91 - 0.105 * i, 0.508, 0.089, col));
        p.rect(0.09, 1.25, 0.38, 0.79, 0x907e6c);
        p.rect(0.11, 1.28, 0.34, 0.73, 0xd3cfc0);
        for (let i = 0; i < 4; i++) p.rect(0.14 + i * 0.04, 1.44 + 0.1 * i, 0.19, 0.046, lines[i % lines.length]);
      }
    });
  }
  for (const [x, y, n] of docks)
    for (let i = 0; i < n; i++) {
      add(x + 0.59 * i, y, 0.58, 1.91, 1.23, (m) => {
        m.box(0.17, 0.1, 0.27, 0.33, 0, 0.78, steel);
        m.box(0.144, 0.12, 0.32, 0.36, 0.78, 0.11, slate);
        if (i === 1 || i === 4) return;
        const p = m.panel(0.34, 0, 0, 1.91, true);
        for (const u of [0.37, 1.49]) {
          for (const [r, c] of [
            [0.32, steel],
            [0.278, 0xb7b8b0],
            [0.218, slate],
            [0.062, ivory],
          ]) {
            p.poly(
              Array.from({ length: 12 }, (_, j) => [
                u + r * Math.cos((j * Math.PI) / 6),
                0.33 + r * Math.sin((j * Math.PI) / 6),
              ]),
              c
            );
          }
        }
        // Low step-through frames, rear mudguards, saddle and basket.
        p.poly(
          [
            [0.34, 0.35],
            [0.46, 0.62],
            [0.94, 0.68],
            [1.36, 0.84],
            [1.29, 0.58],
            [0.97, 0.38],
          ],
          red
        );
        p.poly(
          [
            [1.44, 0.34],
            [1.36, 0.99],
            [1.45, 1.04],
            [1.54, 0.32],
          ],
          steel
        );
        p.poly(
          [
            [0.91, 0.42],
            [0.73, 0.96],
            [0.81, 0.97],
            [1, 0.48],
          ],
          steel
        );
        p.rect(0.59, 0.89, 0.33, 0.095, steel);
        p.rect(0.21, 0.57, 0.41, 0.093, red);
        p.rect(1.46, 0.74, 0.33, 0.26, coffee);
        p.rect(0.58, 0.489, 0.46, 0.076, ivory);
        m.box(0.05, 0.46, 0.51, 0.077, 1.02, 0.061, steel);
      });
    }
}
