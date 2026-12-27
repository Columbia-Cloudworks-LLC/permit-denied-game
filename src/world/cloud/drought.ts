import type { Graphics } from 'pixi.js';
import type { Prop } from '../../structure/types';
import type { Town } from '../town';
import { box } from '../../render/uraniumSigns';
import { cream, fence, pavement, slab, stand, stripe } from './art';
import { face, iron, oxide, rod, drum, zinc } from './metal';
import { Rng } from '../../game/rng';

function pool(g: Graphics) {
  slab(g, 84, 147.98, 6.18, 4.37, 0xccbc9e);
  slab(g, 84.31, 148.22, 5.56, 3.82, 0x68969a);
  slab(g, 84.48, 148.46, 5.38, 3.58, 0xa0aaa0);
  slab(g, 84.75, 148.83, 5.11, 3.2, 0xb7a074);
  for (let i = 0; i < 4; i++) slab(g, 84.49 + 0.16 * i, 148.51 + 0.16 * i, 1.6 - 0.16 * i, 0.16, 0xb7c4ae);
  for (let j = 0; j < 23; j++)
    slab(g, 85 + ((j * 1.31) % 4.68), 150.6 + Math.cos(j * 7) * 1.25, 0.12, 0.08, j % 2 ? oxide : 0x8c7846);
}

function golf(g: Graphics) {
  slab(g, 3.1, 44.03, 13.57, 7.04, 0xa08456);
  for (const [x, y, w, d] of [
    [3.51, 44.62, 7.04, 1.9],
    [8.55, 44.62, 2.63, 4.52],
    [5.8, 47.51, 4.2, 2.63],
    [12.9, 44.3, 2.61, 5.89],
  ]) {
    slab(g, x, y, w, d, 0x995a42);
    slab(g, x + 0.17, y + 0.17, w - 0.34, d - 0.34, 0x737b50);
    for (let i = 0; i < 12; i++)
      slab(g, x + 0.2 + ((i * 0.13) % (w - 0.5)), y + 0.24 + ((i * 0.42) % (d - 0.53)), 0.22, 0.16, 0x958056);
  }
  for (const x of [4.14, 9.5, 14.43]) slab(g, x, 45.23, 0.19, 0.23, iron);
  slab(g, 3.48, 46.8, 3.34, 3.12, 0x958367);
  slab(g, 3.75, 46.98, 2.84, 2.58, 0x736548);
  slab(g, 4.2, 47.42, 2.24, 1.89, 0xb08b5d);
}

function stain(g: Graphics, x: number, y: number, r: number, seed: number) {
  for (let k = 0; k < 3; k++)
    pavement(
      g,
      Array.from({ length: 11 }, (_, i) => {
        const u = (i * Math.PI * 2) / 11,
          l = r * (0.7 + 0.3 * Math.sin(i * 6.54 + seed + 3 * k)) * (1 - 0.23 * k);
        return [x + l * Math.cos(u), y + l * Math.sin(u) * 0.68];
      }),
      k === 1 ? 0x312e33 : 0x4d4235,
      0.063,
      0.26,
    );
}

export function wear(g: Graphics) {
  // Draw all marks on paved surfaces, before any dynamic pieces or tyre tracks.
  const rng = new Rng(82);
  for (const [x, y, w, d] of [
    [63, 95.2, 23, 6],
    [27, 92, 17, 4],
    [63, 59.7, 24, 11],
    [136, 65, 11, 4],
    [96, 40, 24, 4],
    [96, 128.9, 6, 1.5],
  ]) {
    for (let k = 0; k < 28; k++) {
      const u = x + rng.range(0, w),
        v = y + rng.range(0, d);
      if (k < 8) stain(g, u, v, rng.range(0.19, 1.32), k);
      else stripe(g, u, v, u + 0.28, v + 0.75, 0.04, 0x8c8679);
    }
  }
  for (const [x, y] of [
    [53, 133.2],
    [34.4, 134.8],
    [64, 133.4],
    [67.8, 134.9],
    [60, 109.52],
    [7, 109.7],
    [44, 134.7],
    [40, 108.45],
    [13, 158],
    [63.2, 158.36],
    [94, 134.15],
    [22, 93.4],
  ]) {
    stain(g, x, y, 1.05, x);
    for (let k = 0; k < 3; k++) {
      let u = x + rng.range(-1, 1),
        v = y + rng.range(-0.75, 0.75);
      for (let j = 0; j < 8; j++) {
        const a = u + rng.range(0.08, 0.5),
          b = v + rng.range(-0.34, 0.34);
        stripe(g, u, v, a, b, 0.055, 0x302c29);
        if (j % 4 === 2) stripe(g, u, v, u - 0.17, v + 0.3, 0.044, 0x302d27);
        u = a;
        v = b;
      }
    }
  }
}

export function dryGround(g: Graphics) {
  golf(g);
  pool(g);
  // The old warning track is still visible around the substation.
  slab(g, 26.31, 162.4, 6.86, 5.04, 0x626962);
  slab(g, 26.6, 162.66, 6.2, 4.5, 0x979588);
  for (let i = 0; i < 8; i++) slab(g, 26.7 + i * 0.77, 166.39, 0.59, 0.27, 0x625b43);
  const rng = new Rng(173);
  for (const [x, y, w, d] of [
    [47, 113, 24, 12],
    [57, 138, 15, 9],
    [95.55, 89.66, 8.6, 5.4],
    [2, 53, 14, 15],
    [5, 81, 11, 8],
    [77, 139, 18, 9],
    [156, 96, 21, 9.67],
  ]) {
    for (let k = 0; k < w * d * 0.64; k++) {
      const u = x + rng.range(0, w),
        v = y + rng.range(0, d);
      const crack = k % 4 === 0;
      if (crack) {
        stripe(g, u, v, u + 0.48, v + 0.25, 0.037, 0x936b44);
        stripe(g, u + 0.47, v + 0.25, u + 0.92, v + 0.11, 0.045, 0x936b44);
        stripe(g, u + 0.47, v + 0.25, u + 0.48, v + 0.58, 0.029, 0x936b44);
      } else
        pavement(
          g,
          [
            [u, v],
            [u + 0.33, v - 0.09],
            [u + 0.47, v + 0.08],
            [u + 0.12, v + 0.11],
          ],
          k % 3 ? 0x856542 : 0xdfc681,
          0.042,
          0.37,
        );
    }
  }
}

function miniature(t: Town) {
  const windmill = stand(t, 'shed', 8.04, 45.61, 2.03, 2.06, (g, p) => {
    const { x, y } = p;
    box(g, x, y, 0, 2, 2, 2.76, 0xc9b58b);
    box(g, x + 0.62, y + 2, 0, 0.77, 0.06, 1.12, iron);
    box(g, x + 0.21, y + 2.04, 1.52, 0.42, 0.04, 0.52, 0x376673);
    for (let i = 0; i < 7; i++)
      box(
        g,
        x - 0.1 + 0.14 * i,
        y - 0.07 + 0.14 * i,
        2.76 + 0.23 * i,
        2.22 - 0.28 * i,
        2.2 - 0.28 * i,
        0.24,
        i % 2 ? 0xb46448 : 0x994535,
      );
    const u = x + 1,
      v = y + 2.23;
    for (let i = 0; i < 4; i++) {
      const a = 0.53 + (i * Math.PI) / 2;
      const pt = (r: number, q: number): [number, number, number] => [
        u + r * Math.cos(a) - q * Math.sin(a),
        v,
        3 + r * Math.sin(a) + q * Math.cos(a),
      ];
      rod(g, pt(0, 0), pt(2.68, 0), 0.11, iron);
      face(g, [pt(0.65, 0), pt(2.61, 0), pt(2.61, 0.53), pt(0.65, 0.17)], i % 2 ? 0x6d8d87 : cream);
      for (let j = 0; j < 4; j++) rod(g, pt(1 + 0.43 * j, 0), pt(1 + 0.43 * j, 0.22 + 0.09 * j), 0.047, 0x866550);
    }
    box(g, u - 0.18, v - 0.07, 2.83, 0.36, 0.27, 0.37, oxide);
  });
  for (const [x, y] of [
    [10, 48.11],
    [14.1, 45.03],
  ]) {
    stand(t, 'sawhorse', x, y, 0.27, 0.28, (g, p) => {
      box(g, p.x, p.y, 0, 0.05, 0.05, 1.27, cream);
      face(
        g,
        [
          [p.x, p.y, 1.29],
          [p.x + 0.68, p.y, 1.13],
          [p.x, p.y, 0.96],
        ],
        0xc06347,
      );
    });
  }
  for (const [x, y, r] of [
    [12, 50.12, 0.8],
    [12.63, 48.39, 0.76],
    [14.55, 49.71, 0.92],
    [15.18, 47.41, 0.73],
  ]) {
    stand(t, 'woodpile', x, y, 2 * r, 2 * r, (g, p) => {
      const u = p.x + r,
        v = p.y + r;
      drum(g, u, v, 0, r, 0.18, 0xb58d5c);
      drum(g, u, v, 0.18, r * 0.84, 0.99, iron);
      for (let k = 0; k < 5; k++) drum(g, u, v, 0.19 + k * 0.19, r * 0.88, 0.042, 0x545c58);
      drum(g, u, v, 1.17, r, 0.15, 0xb58d5c, 0xd3ab6c);
      drum(g, u, v, 1.32, r * 0.18, 0.034, iron);
    });
  }
  return windmill;
}

function ballpark(t: Town) {
  const bays = [28.13, 31.29].map((x) => stand(t, 'switchyard-bay', x, 164.66));
  for (let j = 0; j < 3; j++) {
    stand(t, 'chain-link-gate', 27.39 + j * 2.25, 167.35, 2.25, 0.16, fence);
    stand(t, 'chain-link-gate', 33.24, 163.32 + j * 1.59, 0.16, 1.59, fence);
  }
  return bays;
}

function school(t: Town) {
  const tank = stand(t, 'water-trailer', 6.12, 105.11, 3.8, 1.35);
  stand(t, 'birdbath', 17.93, 97.71, 0.36, 0.42, (g, p) => {
    box(g, p.x, p.y, 0, 0.36, 0.42, 0.85, zinc);
    drum(g, p.x + 0.15, p.y + 0.2, 0.85, 0.31, 0.17, iron);
    box(g, p.x, p.y, 0.99, 0.08, 0.17, 0.18, zinc);
  });
  for (let i = 0; i < 4; i++)
    stand(t, 'trash-can', 8.88 + i * 0.62, 105.28, 0.44, 0.42, (g, p) => {
      drum(g, p.x + 0.22, p.y + 0.21, 0, 0.204, 0.52, 0x9eaab4, cream, 8);
      drum(g, p.x + 0.22, p.y + 0.21, 0.52, 0.081, 0.06, 0x518bb9);
    });
  return tank;
}

export function neighborhood(t: Town) {
  const windmill = miniature(t),
    bays = ballpark(t),
    trailer = school(t);
  const stressed: Prop[] = [];
  for (const p of t.props) {
    if (!p.crown || p.x > 125 || p.y < 28 || (p.x < 19 && p.y > 134)) continue;
    const curb = p.y > 112 && p.x > 40 && p.x < 73;
    p.crown.drought = (curb ? Math.round(p.x) % 3 !== 1 : p.id % 4 === 0) ? 'bare' : 'dry';
    stressed.push(p);
  }
  const hoop = stand(t, 'power-pole', 91.57, 148.32, 0.34, 0.34, (g, p) => {
    box(g, p.x, p.y, 0, 0.15, 0.15, 3.64, steelGrey);
    box(g, p.x - 0.72, p.y, 2.94, 1.65, 0.14, 1.06, cream);
    box(g, p.x - 0.29, p.y + 0.14, 3.04, 0.78, 0.023, 0.48, oxide);
    box(g, p.x - 0.23, p.y + 0.17, 3.09, 0.63, 0.02, 0.36, cream);
    drum(g, p.x + 0.09, p.y + 0.54, 2.93, 0.32, 0.075, oxide);
    for (let i = 0; i < 7; i++)
      rod(g, [p.x - 0.21 + i * 0.1, p.y + 0.59, 2.94], [p.x - 0.11 + i * 0.07, p.y + 0.6, 2.55], 0.024, cream);
  });
  for (let i = 0; i < 5; i++)
    stand(t, 'hedge', 92.52 + 0.86 * i, 152.47, 0.71, 0.58, (g, p) => {
      for (let j = 0; j < 6; j++)
        drum(g, p.x + 0.34, p.y + 0.29, j * 0.35, 0.43 - 0.059 * j, 0.39, 0x876037, 0xa88446, 7);
    });
  const ladder = stand(t, 'fence', 87.42, 152.44, 1.25, 0.42, (g, p) => {
    for (const x of [p.x, p.x + 1.16]) box(g, x, p.y, 0, 0.07, 0.39, 0.73, zinc);
    for (const z of [0.18, 0.46]) box(g, p.x, p.y, z, 1.22, 0.07, 0.06, zinc);
  });
  const spout = stand(t, 'birdbath', 39.54, 129.65, 1.34, 1.36, (g, p) => {
    drum(g, p.x + 0.67, p.y + 0.68, 0, 0.66, 0.4, 0x99948a);
    drum(g, p.x + 0.67, p.y + 0.68, 0.4, 0.23, 0.74, 0x777b71);
    drum(g, p.x + 0.67, p.y + 0.68, 1.14, 0.49, 0.13, 0xbbb9a2, 0x766e5f);
  });
  // Inside the fenced cemetery the utility easement jogs around the last two plots.
  for (const y of [98.5, 106]) stand(t, 'chain-link-gate', 178.11, y, 1.05, 0.16, fence);
  const poles = [83.51, 103.36].map((y) =>
    stand(t, 'bridge-pier', 180.42, y, 1.43, 1.4, (g, p) => {
      box(g, p.x, p.y, 0, p.w, p.d, 0.46, 0xb9b8a6);
      for (const x of [p.x, p.x + 1.08]) box(g, x, p.y + 0.34, 0.46, 0.26, 0.3, 5.87, iron);
      box(g, p.x - 0.56, p.y + 0.34, 5.94, 2.63, 0.31, 0.36, zinc);
      for (let i = 0; i < 3; i++) drum(g, p.x - 0.36 + i, p.y + 0.49, 6.3, 0.12, 0.52, 0x587864);
    }),
  );
  return { stressed, hoop, ladder, spout, windmill, trailer, bays, poles };
}
const steelGrey = 0x697679;
