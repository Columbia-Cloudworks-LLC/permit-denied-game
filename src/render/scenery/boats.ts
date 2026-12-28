import type { Graphics } from 'pixi.js';
import type { Masonry } from '../../world/cityPlans/districtStone';
import {
  drawModel,
  type Model,
  type Plan,
  type Point,
  circle,
  sides,
  ink,
  iron,
  steel,
  bright,
  ivory,
  gold,
  red,
  glass,
  sky,
} from './model';

const teak = 0xb77842,
  rope = 0xf4d398,
  navy = 0x19344a;
export const marinaPaint = [navy, 0x32748b, 0xad4434, 0x255567, 0x37807b];
export const kayakPaint = [red, gold, 0x0caaa5];
export const canoePaint = 0xc34329;
// Waterline, flared topsides, contrasting rub rail and a recessed cockpit.
function hull(
  m: Model,
  plan: Plan,
  z: number,
  h: number,
  c: number,
  rail: number,
  deck: number,
  well = 0.82,
) {
  const ring = (k: number, s: number) => plan.map(([x, y]): Point => [x * k, y * k, z + s * h]);
  const chine = ring(0.846, 0),
    upper = ring(0.989, 0.8),
    lip = ring(1, 1),
    inner = ring(well, 1),
    floor = ring(well * 0.91, 0.455);
  m.join(chine, upper, c);
  m.join(upper, lip, rail);
  m.join(lip, inner, rail);
  m.join(inner, floor, 0x53636a);
  m.face(deck, floor);
}
const dinghy: Plan = [
  [-0.48, -0.354],
  [-0.297, -0.493],
  [0.116, -0.5],
  [0.334, -0.38],
  [0.461, -0.173],
  [0.5, 0],
  [0.461, 0.173],
  [0.334, 0.38],
  [0.116, 0.5],
  [-0.297, 0.493],
  [-0.48, 0.354],
];
const size = (plan: Plan, x: number, y: number, dx = 0, dy = 0): Plan =>
  plan.map(([a, b]) => [a * x + dx, b * y + dy]);
export function fishingBoat(m: Model, c: number, winter: boolean) {
  m.box(0.07, 0, 0.247, 3.479, 0.119, 0.081, steel);
  for (const s of sides) {
    m.box(-0.53, s * 0.371, 0.268, 2.083, 0.085, 0.097, steel);
    m.rod([0.526, s * 0.371, 0.301], [1.571, 0, 0.301], 0.044, steel);
    m.wheel(-0.533, s * 0.573, 0.254, 0.254, 0.191, bright);
    m.box(-0.533, s * 0.574, 0.527, 0.679, 0.226, 0.052, iron, 0.024);
    m.box(-1.484, s * 0.362, 0.204, 0.1, 0.176, 0.104, red);
  }
  m.box(1.762, 0, 0.23, 0.23, 0.174, 0.124, iron, 0.032);
  m.rod([1.551, 0, 0.325], [1.414, 0, 0.841], 0.043, iron);
  m.rod([1.414, -0.104, 0.841], [1.414, 0.104, 0.841], 0.091, gold, 10);
  hull(m, size(dinghy, 3.051, 1.099, -0.104), 0.357, 0.552, c, ivory, 0x73918e);
  for (const x of [-1.127, -0.473, 0.187, 0.791])
    m.box(x, 0, 0.817, 0.211, x > 0.71 ? 0.695 : 0.932, 0.066, winter ? bright : teak, 0.026);
  m.box(-1.56, 0, 0.718, 0.35, 0.23, 0.185, steel, 0.018);
  for (const s of sides) {
    m.box(-1.459, s * 0.14, 0.787, 0.294, 0.04, 0.204, iron, 0.018);
    m.box(-1.42, s * 0.14, 0.948, 0.17, 0.054, 0.062, bright);
  }
  m.box(-1.636, 0, 0.162, 0.108, 0.164, 0.99, iron, 0.027);
  m.box(-1.653, 0, 0.893, 0.373, 0.382, 0.334, ink, 0.081);
  m.box(-1.653, 0, 1.148, 0.379, 0.389, 0.03, red, 0.065);
  m.box(-1.693, 0, 1.23, 0.192, 0.265, 0.035, iron);
  for (const y of [-0.074, 0, 0.074]) m.box(-1.693, y, 1.265, 0.128, 0.027, 0.009, steel);
  m.rod([-0.805, 0.36, 0.902], [1.126, 0.183, 0.953], 0.017, ink);
  m.rod([-0.883, 0.36, 0.902], [-0.633, 0.337, 0.922], 0.033, rope);
  m.rod([-0.525, 0.291, 0.949], [-0.525, 0.385, 0.949], 0.071, steel);
  m.box(0.946, 0, 0.873, 0.33, 0.344, 0.043, ivory, 0.069);
  m.rod([0.958, 0, 0.905], [0.958, 0, 0.97], 0.051, steel);
}

export function kayaks(m: Model, v: number, winter: boolean, paint?: number) {
  for (const x of [-0.72, 0.72]) {
    m.box(x, 0, 0, 0.086, 0.096, 0.732, teak);
    for (const z of [0.145, 0.685]) m.box(x, 0, z, 0.094, 0.942, 0.087, rope);
    m.box(x, 0, 0, 0.141, 0.857, 0.075, iron);
  }
  for (let i = 0; i < 2; i++) {
    const z = 0.232 + 0.54 * i,
      y = i ? 0.035 : -0.025;
    const c = i === 0 && paint !== undefined ? paint : kayakPaint[(i + v) % kayakPaint.length];
    const p: Plan = [
      [-1.305, 0],
      [-0.85, -0.217],
      [-0.26, -0.322],
      [0.341, -0.311],
      [0.866, -0.201],
      [1.305, 0],
      [0.866, 0.201],
      [0.341, 0.311],
      [-0.26, 0.322],
      [-0.85, 0.217],
    ];
    const plan = size(p, 1, 1, 0, y);
    m.prism(size(p, 0.9, 0.758, 0, y), z, 0.201, c, plan);
    m.prism(plan, z + 0.199, 0.032, iron);
    m.prism(plan, z + 0.23, 0.077, winter ? bright : c, size(p, 0.981, 0.832, 0, y));
    const oval = (x: number, w: number, r: number, h: number, color: number) =>
      m.face(
        color,
        circle(16, (a, b) => [x + w * a, y + r * b, z + h]),
      );
    oval(-0.06, 0.355, 0.21, 0.311, ivory);
    oval(-0.06, 0.318, 0.185, 0.314, ink);
    m.box(-0.25, y, z + 0.314, 0.081, 0.242, 0.063, iron, 0.031);
    for (const s of sides) {
      m.line(
        [
          [0.75 * s, y - 0.21, z + 0.089],
          [0.75 * s, y - 0.216, z + 0.296],
          [0.75 * s, y + 0.211, z + 0.323],
          [0.75 * s, y + 0.228, z + 0.086],
        ],
        0.024,
        navy,
      );
      m.rod([0.921 * s, y - 0.124, z + 0.31], [1.03 * s, y + 0.082, z + 0.316], 0.013, iron);
    }
  }
}
export function canoe(m: Model, paint = canoePaint) {
  const v: Plan = [
    [-1.89, 0],
    [-1.38, -0.184],
    [-0.46, -0.257],
    [0.571, -0.253],
    [1.385, -0.18],
    [1.89, 0],
    [1.385, 0.18],
    [0.571, 0.253],
    [-0.46, 0.257],
    [-1.38, 0.184],
  ];
  hull(m, size(v, 1, 1, 0, -0.264), 0.056, 0.409, paint, 0xffc268, 0x773920);
  for (const x of [-1.125, -0.541, 0.029, 0.621, 1.174]) m.box(x, -0.264, 0.41, 0.117, 0.399, 0.063, rope);
  for (const s of sides) {
    m.sheet(0xe3532d, [s * 1.387, -0.424, 0.466], [s * 1.895, -0.264, 0.472], [s * 1.387, -0.103, 0.466]);
    m.rod([s * 1.671, -0.26, 0.392], [s * 1.91, -0.26, 0.585], 0.042, teak);
    const x = 0.864 * s;
    m.line(
      [
        [x, -0.521, 0.45],
        [x, -0.171, 0.541],
        [x, 0.264, 0.55],
        [x, 0.555, 0.269],
      ],
      0.047,
      0xde9943,
    );
    for (const y of [-0.455, -0.076]) m.rod([x - 0.068, y, 0.499], [x + 0.068, y, 0.499], 0.063, navy);
  }
  m.prism(size(v, 0.721, 0.415, 0, 0.552), 0.08, 0.169, teak);
  m.prism(size(v, 0.721, 0.415, 0, 0.552), 0.249, 0.038, ivory);
  m.rod([-0.676, -0.49, 0.546], [0.385, 0.154, 0.554], 0.024, teak);
  m.box(0.431, 0.188, 0.533, 0.272, 0.119, 0.042, red, 0.049);
}
export function rowboat(m: Model) {
  hull(m, size(dinghy, 4.22, 1.741), 0, 0.574, navy, 0xae462b, teak);
  for (let i = -2; i <= 2; i++) m.box(-0.296, i * 0.159, 0.274, 2.327, 0.142, 0.046, 0xe5af6d);
  for (const u of [-1.413, -0.341, 0.796])
    m.box(u, 0, 0.548, 0.326, u > 0.71 ? 1.535 : 1.643, 0.089, ivory, 0.064);
  m.rod([-1.433, -0.16, 0.686], [0.842, 0.739, 0.66], 0.031, teak);
  m.rod([-0.991, -0.626, 0.661], [-1.858, 0.539, 0.667], 0.032, teak);
  m.rod([0.56, 0.631, 0.664], [1.077, 0.839, 0.673], 0.067, rope);
  m.rod([-1.84, 0.54, 0.667], [-1.968, 0.714, 0.669], 0.071, rope);
  m.box(1.485, 0, 0.556, 0.374, 0.797, 0.046, teak, 0.136);
  m.rod([1.74, 0, 0.512], [1.74, 0, 0.676], 0.06, bright);
}

export function skiff(g: Graphics, x: number, y: number, z: number) {
  drawModel(g, 'skiff', x + 2.15, y + 0.9, z, rowboat);
}

export function marinaHull(m: Model, type: number, paint: number) {
  const sail = type === 1,
    yacht = type === 0;
  const plan: Plan = [
    [-3.407, -0.677],
    [-3.13, -0.843],
    [-1.85, -0.92],
    [0.507, -0.951],
    [1.828, -0.829],
    [2.751, -0.533],
    [3.497, 0],
    [2.751, 0.533],
    [1.828, 0.829],
    [0.507, 0.951],
    [-1.85, 0.92],
    [-3.13, 0.843],
    [-3.407, 0.677],
  ];
  hull(m, plan, 0.014, yacht ? 0.867 : 0.647, paint, ivory, teak);
  const z = yacht ? 0.88 : 0.661;
  m.prism(size(plan.slice(3, 10), 0.896, 0.86, 0.111), z - 0.115, 0.118, ivory);
  m.box(0.187, 0, z - 0.211, 3.97, 1.751, 0.222, ivory, 0.228);
  for (const s of sides) {
    m.box(-2.481, 0.594 * s, z - 0.19, 1.456, 0.309, 0.253, ivory, 0.08);
    m.box(-2.471, 0.584 * s, z + 0.064, 1.266, 0.224, 0.075, 0xabcacc, 0.053);
    for (const u of [-2.87, -1.97]) m.rod([u, s * 0.752, z], [u, s * 0.752, z + 0.269], 0.024, steel);
    m.rod([-2.87, s * 0.752, z + 0.27], [-1.97, s * 0.752, z + 0.27], 0.031, bright);
    for (const u of [-0.471, 0.019, 0.511]) m.side(0.958 * s, u, z * 0.49, 0.29, 0.126, 0x94c4ce);
    m.line(
      [
        [1.305, s * 0.847, z + 0.049],
        [1.42, s * 0.804, z + 0.328],
        [2.36, s * 0.607, z + 0.301],
        [3.187, 0, z + 0.242],
      ],
      0.029,
      steel,
    );
  }
  m.box(-3.22, 0, z - 0.217, 0.34, 1.553, 0.111, teak, 0.056);
  for (const s of sides) m.rod([-3.408, 0.232 * s, z - 0.136], [-3.408, 0.232 * s, 0.044], 0.04, bright);
  for (let j = 0; j < 3; j++)
    m.rod([-3.422, -0.214, 0.086 + j * 0.168], [-3.422, 0.214, 0.086 + j * 0.168], 0.031, steel);
  for (let i = -3; i <= 3; i++)
    m.box(-2.482, i * 0.116, z * 0.455, 1.402, 0.108, 0.078, i % 2 ? 0xcd9056 : teak);
  m.box(2.16, 0, z + 0.008, 0.646, 0.642, 0.065, steel, 0.072);
  m.box(2.16, 0, z + 0.074, 0.539, 0.558, 0.019, glass, 0.048);
  m.box(2.31, 0, z + 0.094, 0.088, 0.534, 0.008, sky, 0.012);
  m.rod([2.91, 0, z], [2.91, 0, z + 0.116], 0.072, iron, 8);
  m.rod([2.91, -0.119, z + 0.114], [2.91, 0.119, z + 0.114], 0.031, bright);
  for (const s of sides) {
    m.rod([2.36, 0.607 * s, z], [2.36, 0.607 * s, z + 0.294], 0.023, steel);
    m.box(0.966, 0.742 * s, z + 0.026, 0.138, 0.075, 0.074, s < 0 ? red : 0x21a785, 0.023);
  }
  if (sail) {
    m.box(-0.121, 0, z, 2.44, 1.253, 0.24, ivory, 0.179);
    m.box(-0.095, 0, z + 0.231, 2.233, 1.11, 0.184, glass, 0.141);
    m.box(-0.068, 0, z + 0.414, 2.284, 1.139, 0.137, ivory, 0.136);
    m.rod([0.336, 0, z + 0.488], [0.336, 0, 7.346], 0.052, iron, 8);
    for (const u of [-3.08, 3.1]) m.rod([0.336, 0, 7.29], [u, 0, z + 0.205], 0.019, steel, 4);
    m.rod([0.308, 0, 1.924], [-2.52, 0, 1.924], 0.059, iron);
    m.rod([0.258, 0, 2.038], [-2.42, 0, 2.038], 0.113, 0xc7402c, 8);
    for (const u of [-0.39, -1.158, -1.955]) m.rod([u, 0, 2.038], [u - 0.059, 0, 2.038], 0.124, ivory);
    m.sheet(red, [0.34, 0, 7.282], [-0.555, 0, 7.152], [0.34, 0, 6.935]);
    for (const s of sides) m.rod([0.33, 0, 4.959], [-0.58, s * 0.814, z], 0.019, navy, 4);
    m.box(-0.72, 0, z + 0.553, 0.51, 0.71, 0.058, steel, 0.05);
    m.box(-0.72, 0, z + 0.612, 0.407, 0.599, 0.021, sky, 0.039);
    m.box(-1.982, 0, z - 0.035, 0.517, 0.631, 0.143, bright, 0.054);
  } else {
    const h = yacht ? 0.761 : 0.63;
    m.box(-0.181, 0, z, 3.246, 1.47, 0.229, ivory, 0.21);
    const a: Plan = [
      [-1.65, -0.68],
      [1.32, -0.68],
      [1.65, -0.422],
      [1.65, 0.422],
      [1.32, 0.68],
      [-1.65, 0.68],
    ];
    m.prism(a, z + 0.216, h, glass, size(a, 0.718, 0.878, -0.25));
    for (const s of sides) {
      m.rod([1.318, 0.682 * s, z + 0.214], [0.693, 0.6 * s, z + h + 0.216], 0.055, ivory);
      m.rod([-0.245, 0.682 * s, z + 0.214], [-0.286, 0.601 * s, z + h + 0.214], 0.038, ivory);
    }
    m.box(-0.277, 0, z + h + 0.203, 2.763, 1.48, 0.152, ivory, 0.19);
    if (yacht) {
      m.box(-0.394, 0, z + 1.117, 1.976, 1.064, 0.292, glass, 0.17);
      m.box(-0.394, 0, z + 1.408, 1.923, 1.03, 0.12, sky, 0.17);
      for (const s of sides) m.rod([0.52, 0.46 * s, z + 1.467], [0.247, 0.49 * s, z + 1.9], 0.048, bright);
      m.rod([-0.864, 0, z + 1.994], [-0.981, 0, z + 2.819], 0.021, iron);
      m.box(-0.097, 0, z + 2.018, 0.377, 0.68, 0.032, glass, 0.08);
      for (const s of sides) m.box(-0.715, 0.454 * s, z + 1.356, 0.16, 0.115, 0.563, bright);
      m.box(-0.363, 0, z + 1.882, 1.787, 1.242, 0.134, ivory, 0.195);
      m.rod([-0.603, 0, z + 1.981], [-0.603, 0, z + 2.21], 0.148, steel);
      m.box(-0.609, 0, z + 2.194, 0.176, 0.74, 0.092, iron, 0.046);
    } else {
      m.box(-0.464, 0, z + 1.001, 1.46, 0.816, 0.073, navy, 0.072);
      for (let i = 0; i < 5; i++) m.box(-1.01 + i * 0.138, 0, z + 1.075, 0.053, 0.651, 0.022, steel);
      m.rod([-1.561, 0.557, z + 0.916], [-1.79, 0.583, z + 1.892], 0.027, iron);
      m.rod([-0.018, 0, z + 1], [0, 0, z + 1.21], 0.116, gold, 10);
    }
  }
}

export function marina(t: Masonry, kind: number, len: number, axis: boolean) {
  const beam = len * 0.272,
    scale = len / 7,
    type = kind % 3;
  const paint = marinaPaint[kind % marinaPaint.length];
  const x = t.x + (t.sx * (axis ? beam : len)) / 2,
    y = t.y + (t.sy * (axis ? len : beam)) / 2;
  drawModel(t.g, 'marina' + type + '-' + paint, x, y, t.z, (m) => marinaHull(m, type, paint), {
    angle: axis ? -Math.PI / 2 : Math.PI,
    sx: (axis ? t.sy : t.sx) * scale,
    sy: (axis ? t.sx : t.sy) * scale,
    sz: t.sz,
    alpha: t.alpha,
  });
}
