import { shade } from '../palette';
import { labelPixels, type DetailPen } from '../facadeDetails';

const gold = 0xe6a73d,
  cream = 0xffefce,
  glass = 0x183547;

// Keep the print registered to the whole storefront as its bays part.
// Clip both the painted strip and its type to the surviving supports.
const boards = {
  'bmo-liner': ['OZARK QUEEN', glass],
  'bmo-porcelain': ['RESTROOMS', 0x006961],
  'bmo-club': ['TRAVEL CLUB', glass],
  'bmo-police': ['POLICE', glass],
  'bmo-booth': ['FREE', 0xe72b29],
  'bmo-box': ['TICKETS', glass],
} as const;
export function hasShopBoard(id: string): id is keyof typeof boards {
  return Object.hasOwn(boards, id);
}
export function shopBoard(p: DetailPen, id: keyof typeof boards, width: number, start: number, south: boolean) {
  const [title, colour] = boards[id];
  p.box(0,0,2.1,p.w,.32,.19,gold);
  p.rect(0,1.25,p.w,.88,colour,.34);
  labelPixels(width,title,1.37,.62,1,(x,y,size) => {
    const left = (south ? x : width-x-size) - start;
    const lo = Math.max(0,left), hi = Math.min(p.w,left+size);
    if (hi > lo) p.rect(lo,y,hi-lo,size,cream,.36);
  });
}

// Use the same local panel on the standing bays and their torn hinges.
export function palacePanel(p: DetailPen, i: number, cs: number) {
  p.rect(i+.16,.2,cs-.32,1.88,0x8e153b);
  p.rect(i+.38,.67,.21,.85,0xffc559);
  p.rect(i+.24,.98,.5,.24,0xfffaad);
}

// The collapsing rooftop and intact garage model use the same local coordinates.
export function landmarkTop(
  id: 'trailer' | 'liner',
  w: number,
  d: number,
  box: (u: number, v: number, a: number, c: number, h: number, rise: number, color: number) => void,
  face: (color: number, ...points: number[][]) => void,
  solid = false,
) {
  const m = w / 2,
    n = d / 2;
  switch (id) {
    case 'trailer':
      box(0.04, 0.04, w - 0.08, d - 0.08, 0, 0.129, 0xbac4be);
      for (let i = 0.244; i < w - 0.122; i += 0.433) box(i, 0.09, 0.047, d - 0.18, 0.126, 0.052, cream);
      box(0.62, 0.774, 1.168, 1.14, 0.18, 0.437, 0x728184);
      box(0.59, 0.727, 1.236, 1.221, 0.598, 0.071, 0xe1e6d8);
      for (let i = 0; i < 6; i++) box(0.755 + i * 0.153, 0.886, 0.077, 0.898, 0.672, 0.031, glass);
      for (const u of [2.414, 3.809]) {
        box(u, 1.252, 0.484, 0.516, 0.17, 0.146, glass);
        box(u - 0.038, 1.191, 0.572, 0.638, 0.317, 0.063, cream);
      }
      break;
    case 'liner': {
      // Use the collapsing roof's own transform for every part of the ship.
      const profile = (s: number, h: number) =>
        [
          [0.035, 0.217],
          [0.084, 0.096],
          [0.413, 0.031],
          [0.691, 0.065],
          [0.865, 0.204],
          [1, 0.5],
          [0.865, 0.796],
          [0.691, 0.935],
          [0.413, 0.969],
          [0.084, 0.904],
          [0.035, 0.783],
        ].map(([a, c]) => [m + (a - 0.5) * w * s, n + (c - 0.5) * d * s, h]);
      const belt = (a: number[][], c: number[][], color: number) => {
        for (let i = solid ? 0 : 5; i < (solid ? a.length : 10); i++) {
          const j = (i + 1) % a.length;
          face(shade(color, 1.22 - Math.abs(i - 5) * 0.109), a[i], a[j], c[j], c[i]);
        }
      };
      const hull = profile(0.98, 1.571);
      belt(profile(0.81, 0), profile(0.89, 0.427), 0xae302c);
      belt(profile(0.89, 0.427), hull, glass);
      belt(hull, profile(1, 1.737), cream);
      face(0xd19c61, ...profile(1, 1.737));
      for (let i = 0; i < 11; i++)
        box(1.328 + i * 0.591, d - (i < 5 ? 0.42 : 0.39), 0.208, 0.048, 1.164, 0.144, cream);
      for (let i = 0; i < 2; i++) {
        const y = 0.741 + i * 0.349,
          l = 8.682 - i * 1.493,
          u = 1.121 + i * 0.62,
          h = 1.737 + i * 0.916;
        box(u, y, l, d - 2 * y, h, 0.833, cream);
        for (let j = 0.177; j < l - 0.391; j += 0.563)
          box(u + j, d - y, 0.396, 0.053, h + 0.216, 0.386, glass);
        box(u + l, y + 0.112, 0.044, d - 2 * y - 0.224, h + 0.23, 0.373, glass);
        box(u - 0.179, y - 0.132, l + 0.329, d - 2 * y + 0.26, h + 0.818, 0.097, 0xe7e8dd);
        if (!i)
          for (const q of [2.177, 4.256, 6.329]) {
            box(q, d - y - 0.029, 1.429, 0.371, h + 0.47, 0.225, 0xe76e28);
            box(q + 0.059, d - y, 0.132 + 0.99, 0.312, h + 0.695, 0.076, cream);
          }
      }
      box(8.135, 1.134, 1.043, 2.703, 3.566, 0.439, glass);
      box(8.014, 1.012, 1.31, 2.949, 4, 0.132, cream);
      for (const x of [2.967, 5.104, 7.221]) {
        const ring = (h: number, scale = 1) =>
          Array.from({ length: 14 }, (_, k) => [
            x + scale * 0.581 * Math.cos((k * Math.PI) / 7),
            n + scale * 0.621 * Math.sin((k * Math.PI) / 7),
            h,
          ]);
        for (const [lo, hi, color] of [
          [3.548, 5.51, 0xe78e2f],
          [5.51, 5.82, 0xd33b26],
          [5.82, 6.402, glass],
        ]) {
          const a = ring(lo),
            b = ring(hi);
          for (let j = -2; j < (solid ? 12 : 6); j++) {
            const i = (j + 14) % 14,
              k = (i + 1) % 14;
            face(shade(color, 1.12 - 0.057 * ((j + 2) % 8)), a[i], a[k], b[k], b[i]);
          }
        }
        // Meet the shell exactly. Even a tiny gap admits flashing pixels of
        // white deck between the flue and the lip during the pullback.
        face(0x33424b, ...ring(6.402));
        face(0x081722, ...ring(6.402, .83));
      }
      box(10.33, n - 0.43, 0.754, 0.86, 1.745, 0.124, glass);
      box(10.41, n - 0.345, 0.586, 0.69, 1.871, 0.07, 0xa8cace);
      for (const y of [n - 0.91, n + 0.91]) {
        box(10.218, y, 0.116, 0.111, 1.738, 0.304, glass);
        box(10.159, y - 0.026, 0.232, 0.163, 2.038, 0.091, cream);
      }
      for (const x of [1.427, 9.855]) {
        box(x, n, 0.087, 0.088, 1.732, 4.821, glass);
        box(x, n - 0.618, 0.101, 1.277, 5.448, 0.086, cream);
        face(0xdd3527, [x, n, 6.498], [x - 0.892, n, 6.257], [x, n, 5.974]);
      }
      break;
    }
  }
}
export { gold as bransonGold, cream as linerPaint, glass as bransonGlass };
export const trailerPaint = 0xdedcc8;
export const officeSign = {
  text: 'PHASE TWO',
  x: 0.213,
  width: 3.234,
  z: 1.381,
  height: 0.419,
  offset: 0.162,
};
export function officeWall(
  p: Pick<DetailPen, 'rect' | 'box' | 'poly'>,
  w: number,
  full: boolean,
  south: boolean,
  label: () => void,
) {
  // Office cladding and deck live on intact wall spans, like the original sign.
  p.rect(0, 0.05, w, 2.25, trailerPaint);
  p.rect(0, 0.03, w, 0.49, glass, 0.035);
  p.rect(0, 1.955, w, 0.285, 0xd85b27, 0.045);
  for (let i = 0.068; i < w; i += 0.209) p.rect(i, 0.541, 0.02, 1.36, 0xa3aaa4, 0.04);
  for (let i = 0.5; i < w; i++) {
    p.rect(i - 0.418, 0.907, 0.821, 0.878, cream, 0.061);
    p.rect(i - 0.37, 0.958, 0.735, 0.781, glass, 0.08);
    p.rect(i - 0.339, 1.544, 0.675, 0.122, 0x6496a2, 0.091);
    p.rect(i - 0.024, 0.981, 0.048, 0.764, 0xaab8ac, 0.11);
  }
  if (!full) return;
  if (south) {
    for (const x of [1.059, 1.944]) {
      for (const [r, c] of [
        [0.408, 0x19232d],
        [0.279, 0xb9c3bb],
        [0.212, glass],
        [0.124, gold],
      ])
        p.poly(
          Array.from(
            { length: 16 },
            (_, i) =>
              [x + r * Math.cos((i * Math.PI) / 8), 0.416 + r * Math.sin((i * Math.PI) / 8)] as [
                number,
                number,
              ],
          ),
          c,
          0.17,
        );
    }
    p.box(0.563, 0.019, 0.863, 1.912, 0.244, 0.089, 0x6c7878);
    p.rect(w - 1.152, 0.44, 1.04, 1.745, glass, 0.132);
    p.rect(w - 1.072, 0.514, 0.878, 1.602, 0xe87835, 0.147);
    p.rect(w - 0.96, 1.296, 0.648, 0.672, glass, 0.154);
    p.rect(w - 1.012, 1, 0.2, 0.064, cream, 0.171);
    for (let i = 0; i < 3; i++) p.box(w - 1.187, 0.01, i * 0.15, 1.134, 1.023 - i * 0.269, 0.154, 0x526571);
    p.rect(0.213, 1.166, 3.234, 0.838, glass, 0.132);
    label();
  } else {
    p.box(0.22, 0, 0.212, w - 0.44, 0.394, 0.194, 0x3c4e59);
    p.box(w * 0.5 - 0.113, 0.18, 0.233, 0.226, 0.917, 0.166, glass);
    for (const u of [0.18, w - 0.46]) p.rect(u, 0.41, 0.27, 0.201, 0xbe342a, 0.09);
  }
}
