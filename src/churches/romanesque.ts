import type { Graphics } from 'pixi.js';
import type { Building } from '../structure/types';
import { pen, ivory, gold } from './geometry';
type Tools = ReturnType<typeof pen>;

export function stoneRing(
  f: ReturnType<Tools['face']>,
  x: number,
  z: number,
  r: number,
  R: number,
  full = false,
) {
  const pt = (i: number, s: number): [number, number] => [
    x + s * Math.cos((i * Math.PI) / 15),
    z + s * Math.sin((i * Math.PI) / 15),
  ];
  for (let i = 0; i < (full ? 30 : 15); i++) {
    const outer = i === 7 ? R + 0.08 : R;
    f.shape(
      i === 7 ? gold : i % 2 ? 0xb47a52 : 0xf0d6a6,
      pt(i, r),
      pt(i, outer),
      pt(i + 0.98, outer),
      pt(i + 0.98, r),
    );
  }
}
export function arcade({ face, box, mount }: Tools, m: number, d: number, h: number, rise: number) {
  mount('roof');
  for (let y = 3; y < d - 3; y += 0.5) {
    box(m - 0.13, y, h + rise, 0.26, 0.51, 0.15, 0x955433);
    box(m - 0.09, y, h + rise + 0.15, 0.18, 0.19, 0.16, 0xe0b577);
  }
  mount('wall');
  const f = face(false, d);
  stoneRing(f, m, h * 0.85, 1.65, 1.91, true);
  for (const s of [-1, 1]) {
    for (const a of [1.22, 1.57]) {
      const x = m + s * a;
      box(x - 0.13, d, 0.3, 0.26, 0.32, 2.17, 0xd8ad7e);
      for (const z of [0.36, 2.23]) box(x - 0.19, d, z, 0.38, 0.4, 0.21, ivory);
    }
    const x = m + s * 2.46;
    f.arch(x, 0.61, 1.07, 4.67, 0x723828);
    f.windowAt(x, 0.88, 0.84, 4.11, 'round');
    stoneRing(f, x, 4.74, 0.54, 0.68);
  }
  stoneRing(f, m, 2.43, 1.14, 1.38);
  stoneRing(f, m, 2.43, 1.41, 1.71);
}
export function roundNave(g: Graphics, b: Building) {
  const { face, box, poly } = pen(g, b.x, b.y),
    m = b.w / 2;
  for (let y = 0; y < b.d; y++) {
    box(m - 1.24, y, 0, 2.48, 0.98, 0.04, 0xab825c);
    poly(
      y % 2 ? 0x66362b : 0x395160,
      [m - 0.8, y + 0.5, 0.06],
      [m, y, 0.06],
      [m + 0.8, y + 0.5, 0.06],
      [m, y + 0.98, 0.06],
    );
  }
  for (let y = 2; y < b.d; y += 3) {
    let whole = true;
    for (const sign of [-1, 1]) {
      const state = b.grid[0][sign < 0 ? 0 : b.w - 1][y]?.state;
      const sound = state === 'intact' || state === 'cracked';
      whole = whole && sound;
      const x = m + sign * 2.65;
      box(x - 0.53, y, 0, 1.06, 0.94, 0.35, 0xb88a68);
      box(x - 0.37, y + 0.1, 0.35, 0.74, 0.74, sound ? 2.4 : 0.14 * (1 + (y % 4)), 0x975333);
      if (sound) {
        box(x - 0.51, y, 2.66, 1.02, 0.96, 0.27, ivory);
        box(x - sign * 1.1 - 0.84, y, 0.1, 1.68, 0.52, 0.61, 0x743e28);
      } else
        for (let j = 0; j < 6; j++)
          box(
            x + Math.sin(j * 32 + y * 74 + sign) * 1.54,
            y + Math.cos(j * 14 + y * sign) * 1.24,
            0,
            0.41,
            0.32,
            0.13 + 0.06 * j,
            j % 2 ? 0xcbac87 : 0x8b5238,
          );
    }
    if (whole) stoneRing(face(false, y + 0.88), m, 2.93, 2.33, 2.96);
  }
}
