import type { Graphics } from 'pixi.js';
import { serviceMark } from './serviceMark';
import { drawGroundPoly as rect, drawOrientedGround as band, drawOrientedIsoBox as box } from './drawIso';
import { worldToScreen as at } from '../world/iso';
import type { Operation } from '../game/raidPlan';
const ink = 0x172937,
  gold = 0xffb844,
  white = 0xfff7df;
export const soils = [0x738b5b, 0xc97852, 0xa7c5d7, 0x90694e, 0xb1d9e8, 0xd0a763, 0x628878, 0x6587a3];
function paint(g: Graphics) {
  return (x: number, y: number, points: number[][], color: number, alpha = 1) => {
    g.poly(
      points.flatMap(([a, b]) => {
        const q = at(x + a, y + b);
        return [q.x, q.y];
      })
    ).fill({ color, alpha });
  };
}
function flecks(g: Graphics, x: number, y: number, width: number, depth: number, n: number, c: number, light: number) {
  // Low discrepancy samples. Never advance the town generator for surface details.
  for (let i = 0; i < n; i++) {
    const a = x + ((i * 0.618034) % 1) * width,
      b = y + ((i * i * 0.178739 + i * 0.178) % 1) * depth;
    band(g, a, b, i * 0.33, 0.06 + (i % 5) * 0.056, 0.025 + (i % 3) * 0.026, i % 3 ? c : light, 0.16 + (i % 5) * 0.046);
  }
}
function ribs(g: Graphics, x: number, y: number, len: number, rot: boolean) {
  for (let i = 0; i < len; i += 0.55) {
    const q = rot ? x : x + i,
      r = rot ? y + i : y;
    band(g, q, r, -0.79, 0.64, 0.23, i % 2.2 < 1.1 ? gold : 0xffcc70, 0.97);
  }
}
function puddle(g: Graphics, x: number, y: number, s: number, ice: boolean) {
  const poly = paint(g);
  const rim = [
    [0, 0],
    [0.9, -0.3],
    [2.2, 0],
    [2.8, 0.48],
    [2, 1.05],
    [0.5, 0.98],
    [-0.6, 0.4],
  ].map(([a, b]) => [a * s, b * s]);
  poly(x, y, rim, ink, 0.28);
  poly(x + 0.07, y + 0.1, rim, ice ? 0xb8f1fc : 0x99c1c5, 0.49);
  for (let j = 0; j < 4; j++)
    band(g, x + s * (j * 0.52), y + s * (j % 2 ? 0.5 : 0.34), -0.785, s * (0.3 + 0.1 * j), 0.062, 0xdfffff, 0.77);
}
function drain(g: Graphics, x: number, y: number) {
  const p = at(x, y);
  g.ellipse(p.x, p.y, 19, 9).fill(0x252e30).stroke({ color: 0x9e9986, width: 1.7 });
  for (let i = -2; i <= 2; i++)
    g.moveTo(p.x + i * 5.1, p.y - 5 + Math.abs(i))
      .lineTo(p.x + i * 5.1, p.y + 5 - Math.abs(i))
      .stroke({ color: 0x687271, width: 2.5 });
}
function runwayLight(g: Graphics, x: number, y: number, color: number) {
  const p = at(x, y);
  g.ellipse(p.x, p.y + 1, 9, 5).fill(ink);
  g.ellipse(p.x, p.y - 1, 8, 4).fill(0x8b999f);
  g.circle(p.x, p.y - 2, 4.6).fill({ color, alpha: 0.71 });
  g.circle(p.x + 1, p.y - 3, 1.63).fill(white);
}
/** A ditch and drift line continue past the playable edge. In particular, the
 * arctic runway should meet a snow shelf even while the camera follows a sortie. */
export function postPerimeter(g: Graphics, op: Operation, edge: number) {
  const soil = soils[op.id - 1];
  const ice = [3, 5, 8].includes(op.id);
  const night = op.id === 8;
  const outer = night ? 0x234264 : ice ? 0x7da2b7 : ink;
  const light = ice ? 0xe1faff : 0xfbd696;
  const poly = paint(g);
  rect(g, -48, -48, edge + 96, edge + 96, soil);
  rect(g, -48, -48, edge + 96, edge + 96, outer, night ? 0.65 : 0.28);
  for (let side = 0; side < 4; side++) {
    const face = (u: number, v: number) =>
      side === 0 ? [u, -v] : side === 1 ? [edge + v, u] : side === 2 ? [edge - u, edge + v] : [-v, edge - u];
    for (let i = -3; i < 23; i++) {
      const u = i * 6.5;
      const z = i * 3.62 + side;
      const a = 2.28 + Math.cos(z) * 1.1;
      const b = 1.12 + Math.sin(z) * 0.7;
      const shape = (v: number, clr: number, alpha: number) =>
        poly(
          0,
          0,
          [face(u, v), face(u + a, v + b), face(u + 6, v + b * 0.5), face(u + 9, v - 0.2), face(u + 2, v - 0.13)],
          clr,
          alpha
        );
      shape(1.85, light, 0.28);
      shape(2.65, outer, 0.42);
      shape(6 + (i % 2) + 3 * b, light, 0.1);
      shape(18 + 4 * a, light, 0.09);
      const [x, y] = face(u, 0.4);
      band(g, x, y, (side * Math.PI) / 2, 6.7, 0.7, ink, 0.74);
      if (i >= 0 && u < edge) {
        const [mx, my] = face(u + 1.2, 0.4);
        band(g, mx, my, (side * Math.PI) / 2, 1.6, 0.18, ice ? 0x95dbfc : gold, 0.9);
      }
    }
  }
}
/** Drift tongues, exposed bedrock, ruts and compacted soil. All of this
 * lives below the street surface and is baked once into the ground. */
export function postSoil(g: Graphics, op: Operation) {
  const id = op.id,
    polar = id === 3 || id === 5 || id === 8,
    prairie = id === 6;
  const arid = id === 2 || id === 4;
  const poly = paint(g);
  const dark = polar ? 0x375673 : arid ? 0x5f4032 : prairie ? 0x735628 : 0x304e37;
  const light = polar ? 0xefdeff : arid ? 0xffca8c : prairie ? 0xf6ce78 : 0xc9d47a;
  // Each shoal has a dark foot and a windward lip. Make them run in
  // the same direction, with independent lengths and scalloped edges.
  for (let i = 0; i < 168; i++) {
    const x = 1 + ((i * 68.47 + op.id * 5.21) % 108),
      y = 1 + ((i * i * 8.163 + 23) % 108);
    const a = 2 + (i % 9) * 1.33,
      b = 0.41 + (i % 5) * 0.45;
    const tail = i % 2 ? 1 : -1;
    const rim = [
      [0, 0],
      [a * 0.16, -b * 0.61],
      [a * 0.5, -b * 0.84],
      [a * 0.8, -b * 0.38],
      [a, -b * 0.4],
      [a * 0.58, 0.15 * b],
      [a * 0.32, b * 0.19],
      [a * 0.07, b * 0.78],
      [-0.13 * a, b * 0.81],
    ];
    poly(x, y, rim, dark, polar ? 0.18 : 0.12);
    poly(x + 0.11 * tail, y - 0.23, rim, light, polar ? 0.32 : 0.26);
    poly(
      x - 0.04,
      y - 0.11,
      [
        [-a * 0.13, b * 0.8],
        [a * 0.07, b * 0.77],
        [a * 0.32, b * 0.2],
        [a * 0.54, b * 0.16],
        [a * 0.27, b * 0.54],
      ],
      polar ? 0xc4f6ff : light,
      0.41
    );
    for (let k = 0; k < 3; k++)
      band(
        g,
        x + a * (k * 0.36 + 0.07),
        y + b * (0.71 + 0.33 * (k % 2)),
        0.08 * tail,
        a * (0.05 + 0.04 * k),
        0.09 + 0.042 * k,
        k ? dark : light,
        0.25
      );
  }
  // Access spurs from the gate to the service road are crushed gravel,
  // independent of the vehicle graph and the interior of the post.
  for (const [x, y, w, d] of [
    [27, 12, 11, 5],
    [71, 12, 9, 5],
    [8, 61, 6, 9],
    [97, 60, 6, 6],
    [30, 90, 17, 11],
    [67, 91, 17, 13],
  ]) {
    rect(g, x, y, w, d, dark, 0.22);
    rect(g, x + 0.34, y + 0.38, w - 0.68, d - 0.74, light, 0.26);
    flecks(g, x, y, w, d, 49, dark, light);
    for (let k = 1; k < d; k += 1.24) band(g, x + w / 2, y + k, 0.015, w - 0.2, 0.24, dark, 0.16);
  }
}

export function postGround(g: Graphics, op: Operation, ry: number, xs: number[], ys: number[]) {
  const id = op.id,
    polar = [3, 5, 8].includes(id),
    night = id === 8;
  const accent = [0xffce54, 0xff6533, 0x5be8ff, 0xffb946, 0xdb4162, 0xe87e27, 0xefeac7, 0x66ffe8][id - 1];
  const poly = paint(g);
  // Salting along ploughed banks, or exposed sediment beside the taxi lanes.
  for (const x of xs.slice(1, -1))
    for (const v of [-1, 1]) {
      const a = x + v * 4.35;
      for (let j = 0; j < 35; j++) {
        const y = 3 + j * 3.04;
        if (ys.some((b) => Math.abs(y - b) < 5.3)) continue;
        const r = v * (0.46 + 0.41 * Math.sin(j * 8 + x) + 0.23 * (j % 5));
        poly(
          a,
          y,
          [
            [0, 0],
            [r, 0.37],
            [r * 1.35, 2],
            [r * 0.5, 3.45],
            [0, 3.16],
          ],
          polar ? 0xe8fdff : 0xe6ca87,
          polar ? 0.65 : 0.25
        );
        poly(
          a,
          y,
          [
            [0, 0],
            [r * 0.54, 0.8],
            [r * 0.7, 2.1],
            [0, 3.16],
          ],
          night ? 0x243e55 : 0x483829,
          0.32
        );
      }
      for (let j = 0; j < 11; j++) {
        const y = 6 + 9.42 * j;
        if (ys.some((b) => Math.abs(y - b) < 6)) continue;
        band(g, x + v * 3.55, y, Math.PI / 2, 1.35, 0.18, j % 2 ? white : accent, 0.86);
        band(g, x + v * 3.55, y + 1.43, Math.PI / 2, 1.35, 0.18, ink, 0.72);
      }
    }
  for (const y of ys.slice(1, -1)) {
    if (night) rect(g, 1, y - 3.85, 110, 7.7, 0x102236, 0.55);
    for (const side of [-1, 1]) {
      rect(g, 2, y + side * 3.62, 108, 0.08, polar ? 0xc5e3ec : 0xddc58f, 0.53);
      for (let i = 0; i < 19; i++) rect(g, 2 + i * 5.8, y + side * 1.8, 3 + (i % 4), 0.11, ink, 0.27);
    }
  }
  for (const x of xs.slice(1, -1)) {
    if (night) rect(g, x - 3.8, 1, 7.6, 110, 0x102236, 0.5);
    for (const side of [-1, 1]) {
      rect(g, x + side * 3.58, 1, 0.1, 110, polar ? 0xd7f7fc : 0xe9d2b2, 0.62);
      for (let i = 0; i < 27; i++) rect(g, x + side * 1.8, 3 + i * 4.02, 0.18, 2.1 + (i % 5) * 0.63, ink, 0.19);
    }
    for (const y of ys.slice(1, -1)) {
      drain(g, x + 3.07, y + 5.71);
      for (let i = 0; i < 6; i++) rect(g, x - 3.3 + i * 1.18, y - 5.22, 0.54, 1.02, white, 0.57);
      for (let i = 0; i < 3; i++) rect(g, x - 3.46 + i * 0.88, y + 4.7, 0.4, 0.18, accent, 0.9);
    }
  }
  for (const [x, y] of [
    [38, 77],
    [66, 79],
    [41, 57],
    [78, 26],
    [21, 97],
    [87, 46],
    [31, 24],
    [60, 12],
    [44, 97],
    [73, 95],
  ])
    puddle(g, x, y, 1 + (x % 5) * 0.24, polar);
  for (const s of op.sites) {
    const x = s.x,
      y = s.y;
    rect(g, x - 5.6, y - 4.3, 11.2, 8.6, ink, 0.44);
    rect(g, x - 5.46, y - 4.18, 10.92, 8.38, night ? 0x495e79 : polar ? 0x7795a4 : 0x777a75);
    for (let i = 0; i < 5; i++)
      for (let j = 0; j < 4; j++)
        rect(g, x - 5.38 + i * 2.15, y - 4.12 + j * 2.06, 2.12, 2.02, 0xd5e2df, 0.15 + ((i * 11 + j * 7) % 5) * 0.024);
    for (const side of [-1, 1]) {
      rect(g, x + side * 4.66 - 0.35, y - 4.1, 0.69, 8.2, ink, 0.85);
      ribs(g, x + side * 4.66, y - 3.8, 7.62, true);
      rect(g, x - 4.1, y + side * 3.95, 8.2, 0.1, white, 0.77);
    }
    for (const v of [-1, 1]) runwayLight(g, x + v * 5.25, y + 3.93, accent);
    rect(g, x - 1.6, y + 4, 3.2, 0.16, accent, 0.91);
  }
  for (const x of [13, 26, 39, 68, 80, 100]) {
    for (let i = 0; i < 3; i++)
      for (const v of [-1, 1]) {
        band(g, x + i * 0.88, ry + v * 1.8, 0.62 * v, 1.96, 0.28, white, 0.68);
        rect(g, x + i * 1.8, ry + v * 2.95, 1.2, 0.14, accent, 0.82);
      }
  }
  for (let i = 0; i < 21; i++)
    for (const side of [-1, 1])
      runwayLight(g, 5 + i * 5.08, ry + side * 3.58, i < 3 || i > 17 ? gold : polar ? 0x89ecff : white);
  for (let i = 0; i < 10; i++) {
    for (const x of [49, 63]) {
      rect(g, x - 0.08, 91.4 + i * 1.44, 0.15, 0.79, white, 0.89);
      if (i % 3 === 0) runwayLight(g, x, 91.4 + i * 1.44, accent);
    }
  }
  // Checkpoint aprons, yellow no-stop boxes and paired tread impressions.
  for (const x of [45, 67]) {
    rect(g, x - 3, 95, 6, 7, ink, 0.29);
    rect(g, x - 2.95, 95.15, 5.9, 0.14, accent);
    for (let i = 0; i < 6; i++) band(g, x, 95.94 + i * 1.05, -0.18, 5.8, 0.16, white, 0.56);
  }
  for (const cx of [53.8, 58.2])
    for (const v of [-1, 1]) {
      const x = cx + v * 0.86;
      rect(g, x - 0.25, 78, 0.5, 32, ink, 0.16);
      for (let i = 0; i < 38; i++) band(g, x, 92 + i * 0.46, -0.29 * v, 0.5, 0.17, ink, 0.27);
    }
  // Heel marks of trucks reversing into the inspection bays.
  for (const side of [-1, 1]) {
    const x = 56 + side * 10.8;
    for (const f of [-1, 1]) {
      let last = at(x + f * 0.83, 100);
      for (let j = 1; j <= 18; j++) {
        const u = j / 18;
        const next = at(x + f * 0.83 - side * 6.1 * u * u, 100 - 7.3 * u);
        g.moveTo(last.x, last.y).lineTo(next.x, next.y).stroke({ color: ink, width: 10, alpha: 0.22 });
        last = next;
      }
    }
    for (let j = 0; j < 4; j++) {
      const q = x + side * (j * 0.63 - 1);
      band(g, q, 102, -0.8, 0.95, 0.26, ink, 0.4);
      band(g, q + 0.18, 102.12, -0.8, 0.95, 0.22, white, 0.56);
    }
    for (const y of [97.7, 102.75]) drain(g, x + side * 3.3, y);
  }
  flecks(g, 2, 3, 108, 105, 560, ink, 0xffffff);
  if (id === 6)
    for (let i = 0; i < 34; i++) for (const side of [-1, 1]) rect(g, 4 + i * 3, 50 + side * 6, 2.3, 0.25, gold, 0.82);
  if (id === 1 || id === 4)
    for (const [x, y] of [
      [35, 65],
      [75, 74],
      [56, 26],
    ]) {
      serviceMark(false, (p, c) =>
        poly(
          x,
          y,
          p.map(([u, v]) => [u * 1.74, v * 1.74]),
          c,
          0.83
        )
      );
      flecks(g, x - 3.17, y - 1.14, 6.34, 2.28, 39, ink, white);
      for (const v of [-0.84, 0.18]) band(g, x, y + v, 0, 6.48, 0.044, ink, 0.46);
    }
}
export function junctionGround(g: Graphics) {
  const poly = paint(g);
  for (const x of [27.9, 36.1]) {
    for (let i = 0; i < 16; i++) {
      rect(g, x - 0.14, 36 + i * 0.88, 0.28, 0.86, ink, 0.82);
      rect(g, x - 0.14, 36 + i * 0.88, 0.28, 0.74, i % 2 ? white : gold, 0.84);
    }
  }
  for (const [x, y] of [
    [24, 42],
    [36.1, 47],
    [27, 38],
    [33, 31],
    [39, 37],
    [28, 25],
    [24, 36],
    [41, 31],
    [32, 51],
  ]) {
    if (x === 33 || x === 32 || x === 41) rect(g, x - 1.1, y - 0.92, 2.9, 2.04, ink, 0.28);
    for (let j = 0; j < 5; j++) {
      const v = j * 0.66;
      band(g, x + v, y + 0.23 * Math.cos(j * 2.45), Math.sin(j * 4.1) * 0.55, 0.78, 0.033, ink, 0.42);
    }
  }
  for (const [x, y] of [
    [28.8, 48],
    [35.3, 36],
    [28.8, 27],
    [38.25, 34.85],
    [24.2, 40],
  ])
    drain(g, x, y);
  for (let i = 0; i < 9; i++) rect(g, 27.9 + i * 0.93, 35.86, 0.46, 0.93, white, 0.69);
  for (const cx of [30, 34])
    for (const v of [-1, 1]) {
      for (let i = 0; i < 32; i++) band(g, cx + v * 0.78, 37 + i * 0.57, v * 0.21, 0.51, 0.24, ink, 0.28);
    }
  for (const cy of [30.2, 33.8]) for (const v of [-1, 1]) rect(g, 16, cy + v * 0.88, 34, 0.13, ink, 0.22);
  for (const [x, y] of [
    [24, 44],
    [37, 40],
    [29, 49],
    [40, 45],
    [31, 33],
    [22, 25],
    [46, 28],
  ])
    puddle(g, x, y, 0.77, false);
  // Open trench with a visible water main and shoring.
  rect(g, 11.65, 42.4, 7.46, 13.6, 0xb59c68);
  for (let i = 0; i < 13; i++)
    poly(
      11.9,
      42.71 + i,
      [
        [0, 0],
        [5.4 + 0.66 * Math.sin(i * 4), 0.24],
        [6.8, 1.9],
        [0.2, 1.42],
      ],
      i % 2 ? 0x957347 : 0xa57f4e,
      0.83
    );
  rect(g, 12.9, 44, 4.48, 10.3, 0x664730);
  rect(g, 13.55, 44.8, 3.8, 9.5, 0x3c3428);
  rect(g, 14.35, 44.8, 1.38, 9.5, 0x267b91);
  rect(g, 14.69, 44.8, 0.21, 9.5, 0x76c0ca);
  for (let i = 0; i < 5; i++) rect(g, 14.15, 45 + i * 2.14, 1.82, 0.22, ink);
  for (let i = 0; i < 16; i++)
    for (const x of [13.11, 17.35]) rect(g, x, 44 + i * 0.64, 0.38, 0.6, i % 2 ? 0x936239 : 0xc6955e);
  flecks(g, 11.35, 42.1, 8, 14, 125, 0x3b332d, white);
  // Walking paths with broken turf, cobble edging, planting beds.
  const path = [
    [43, 36],
    [43.1, 46.7],
    [41.3, 49.1],
    [38, 50],
    [38, 55],
    [37.7, 60],
  ];
  for (let i = 1; i < path.length; i++) {
    const [x, y] = path[i - 1],
      [u, v] = path[i],
      d = Math.hypot(x - u, y - v),
      a = Math.atan2(v - y, u - x);
    band(g, (x + u) / 2, (y + v) / 2, a, d + 0.62, 1.78, 0x536633);
    band(g, (x + u) / 2, (y + v) / 2, a, d + 0.41, 1.54, 0xb8ac8c);
    for (let j = 0; j < d; j += 0.65) band(g, x + j * Math.cos(a), y + j * Math.sin(a), a, 0.594, 1.44, 0xcebd96, 0.7);
  }
  for (const [x, y] of [
    [44.15, 38],
    [44.15, 44],
    [39.37, 51],
    [23, 50.7],
    [18, 38.3],
    [11.6, 44.4],
    [47.6, 49],
  ]) {
    rect(g, x - 0.1, y - 0.1, 2.23, 4.48, 0x4c6b37, 0.78);
    for (let i = 0; i < 32; i++) {
      const a = x + 0.24 + ((i * 0.618) % 1) * 1.51,
        b = y + ((i * i * 0.321) % 1) * 4.25;
      band(g, a, b, i, 0.48, 0.32, i % 2 ? 0x53763a : 0x7b953e);
      rect(g, a, b, 0.15, 0.15, i % 3 === 0 ? 0xf4d95e : i % 3 === 1 ? 0xf7ece0 : 0xe97a3d, 0.98);
    }
  }
  flecks(g, 19, 25, 26, 29, 470, 0x24262a, 0xfaeac2);
}
export function yardTrim(g: Graphics, x: number, y: number, kind: 'tree' | 'signal' | 'pit' | 'cone', t: number) {
  const b = (i: number, j: number, h: number, w: number, d: number, r: number, c: number, l: number, s: number) =>
    box(g, x + i, y + j, 0, w, d, h, r, c, l, s);
  if (kind === 'tree') {
    const azimuth = x * 3.12 + y;
    const shade = [0x7cb04b, 0xa1b94b, 0x65953a, 0x83b657][Math.floor(Math.abs(azimuth)) % 4];
    band(g, x - 0.94, y + 0.95, -0.77, 3.83, 1.45, ink, 0.16);
    band(g, x - 1.94, y + 1.94, -0.77, 2.2, 2.03, ink, 0.1);
    b(0, 0, 0, 0.33, 0.36, 2.56, 0x9f6631, 0x624a31, 0x493826);
    for (const [dx, dy, h, s] of [
      [0.57, -0.66, 1.65, 1.23],
      [-0.81, 0.17, 1.99, 1.61],
      [0.9, 0.42, 2.16, 1.28],
      [-0.12, 0.17, 2.73, 1.98],
      [0.2, 0.4, 3.34, 1.16],
    ]) {
      const k = 1 + 0.17 * Math.cos(azimuth + h * 4);
      b(dx * k, dy, h, s * k, s * 0.86, 0.84, shade, 0x58883b, 0x326241);
      b(dx - 0.25, dy - 0.12, h + 0.84, 0.48, 0.6, 0.18, 0xb3ca55, 0x668b35, 0x427037);
    }
  } else if (kind === 'signal') {
    b(0, 0, 0, 0.57, 0.57, 0.32, 0x9a9c88, 0x64694f, ink);
    b(0, 0, 0.32, 0.18, 0.18, 4.36, 0xadbaa7, 0x66736d, ink);
    b(0, 0, 4.6, 5.47, 0.16, 0.2, 0x8ca39d, 0x4b5f56, ink);
    for (const dx of [-2.16, 1.84]) {
      b(dx, 0, 3.16, 0.62, 0.43, 1.55, 0xf4aa21, 0xb66028, ink);
      b(dx, 0.23, 3.21, 0.48, 0.07, 1.36, ink, ink, ink);
      for (let i = 0; i < 3; i++) {
        const p = at(x + dx, y + 0.29, 4.33 - i * 0.43),
          on = i === 1 && t % 1 < 0.55;
        g.circle(p.x, p.y, 4.86).fill(on ? gold : [0x843229, 0x675737, 0x236359][i]);
        if (on) g.circle(p.x, p.y, 12).fill({ color: gold, alpha: 0.3 }).circle(p.x, p.y, 2.7).fill(white);
      }
    }
  } else if (kind === 'pit') {
    for (let j = 0; j < 2; j++)
      for (const dx of [-3.29, 3.29]) {
        b(dx, j * 4.8, 0, 0.18, 0.18, 1.19, 0xc99846, 0x795128, 0x452c26);
        b(dx, j * 4.8 + 2.4, 0.49, 0.081, 4.8, 0.16, gold, 0xe6a238, ink);
        b(dx, j * 4.8 + 2.4, 0.99, 0.081, 4.8, 0.13, gold, 0xe6a238, ink);
        for (let i = 0; i < 6; i++) b(dx, j * 4.8 + i * 0.8, 1, 0.09, 0.25, 0.14, ink, ink, ink);
      }
    for (const j of [0, 4.8, 9.6]) b(0, j, 0.14, 4.67, 0.26, 0.23, 0xda9b55, 0x875d3e, 0x63432d);
  } else {
    b(0, 0, 0, 0.46, 0.46, 0.06, ink, ink, ink);
    for (let i = 0; i < 5; i++)
      b(
        0,
        0,
        0.07 + i * 0.127,
        0.35 - 0.05 * i,
        0.35 - 0.05 * i,
        0.128,
        i % 2 ? white : 0xff9132,
        i % 2 ? 0xebdfbb : 0xf06812,
        i % 2 ? 0xbfaa92 : 0xcd3a12
      );
  }
}
