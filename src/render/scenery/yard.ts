import type { Graphics } from 'pixi.js';
import type { Prop } from '../../structure/types';
import {
  drawModel,
  type Model,
  type Point,
  type Plan,
  sides,
  tire,
  ink,
  iron,
  steel,
  bright,
  ivory,
  gold,
  red,
} from './model';
import { canoe, canoePaint, fishingBoat, kayaks, kayakPaint } from './boats';
import { crane, cranePaint } from './cranes';

export function bike(m: Model, c: number, v: number) {
  for (const x of [-0.319, 0.319]) {
    m.wheelGroup(0, () => {
      const rim = (i: number, r: number): Point => [
        x + Math.cos((i * Math.PI) / 12) * r,
        0,
        0.214 + Math.sin((i * Math.PI) / 12) * r,
      ];
      for (let i = 0; i < 24; i++) {
        m.sheet(tire, rim(i, 0.211), rim(i + 1, 0.211), rim(i + 1, 0.177), rim(i, 0.177));
        m.sheet(steel, rim(i, 0.177), rim(i + 1, 0.177), rim(i + 1, 0.163), rim(i, 0.163));
        if (i % 2 === 0) m.sheet(0x8c9794, rim(i, 0.166), [x, 0, 0.214], rim(i + 0.24, 0.166));
      }
      m.rod([x, -0.033, 0.214], [x, 0.033, 0.214], 0.027, steel);
    });
  }
  const back: Point = [-0.319, 0, 0.214],
    crank: Point = [-0.056, 0, 0.182],
    seat: Point = [-0.13, 0, 0.506],
    fork: Point = [0.19, 0, 0.501];
  m.line([back, seat, crank, back], 0.017, c);
  m.line([seat, ...(v === 1 ? [[-0.064, 0, 0.295] as Point] : []), fork, [0.22, 0, 0.421], crank], 0.021, c);
  m.line([[0.319, 0, 0.214], [0.212, 0, 0.422], fork, [0.163, 0, 0.598], [0.244, 0, 0.619]], 0.016, iron);
  m.rod([0.244, -0.172, 0.619], [0.244, 0.172, 0.619], 0.013, steel);
  for (const s of sides) {
    m.rod([0.244, s * 0.092, 0.619], [0.241, s * 0.18, 0.619], 0.021, tire);
    m.rod([-0.056, s * 0.021, 0.182], [-0.056 + s * 0.042, s * 0.037, 0.182 + s * 0.06], 0.009, steel);
    m.box(-0.056 + s * 0.042, s * 0.06, 0.175 + s * 0.06, 0.052, 0.072, 0.018, ink);
    m.line(
      [
        [-0.319, s * 0.013, 0.232],
        [-0.061, s * 0.024, 0.236],
        [-0.056, s * 0.024, 0.136],
        [-0.319, s * 0.013, 0.191],
      ],
      0.006,
      iron,
    );
  }
  m.rod([-0.056, -0.03, 0.182], [-0.056, 0.032, 0.182], 0.052, iron, 10);
  m.rod([-0.056, -0.037, 0.182], [-0.056, 0.037, 0.182], 0.031, bright, 10);
  m.rod(seat, [-0.156, 0, 0.576], 0.012, steel);
  m.box(-0.153, 0, 0.563, 0.152, 0.085, 0.044, ink, 0.033);
  m.rod([-0.082, -0.031, 0.182], [-0.168, -0.143, 0.003], 0.012, iron);
  if (v === 1) {
    m.box(0.348, 0, 0.451, 0.164, 0.238, 0.128, 0xbf854e, 0.02);
    for (let i = 0; i < 3; i++) m.box(0.348, 0, 0.465 + i * 0.054, 0.179, 0.244, 0.016, 0xeec183, 0.018);
    m.box(0.348, 0, 0.58, 0.133, 0.2, 0.007, 0x624126);
  } else if (v === 2) {
    m.box(-0.363, 0, 0.439, 0.26, 0.141, 0.038, iron);
    m.box(-0.373, 0, 0.471, 0.214, 0.153, 0.11, c, 0.023);
    m.box(-0.373, 0, 0.572, 0.219, 0.159, 0.02, ivory);
  }
}

export function barrow(m: Model, c: number, v: number) {
  m.wheel(0.38, 0, 0.153, 0.15, 0.104, gold);
  for (const s of sides) {
    m.line(
      [
        [0.38, 0.082 * s, 0.153],
        [0.053, 0.146 * s, 0.23],
        [-0.529, 0.204 * s, 0.429],
      ],
      0.024,
      steel,
    );
    m.rod([-0.533, 0.204 * s, 0.43], [-0.377, 0.19 * s, 0.375], 0.029, ink);
    m.line(
      [
        [-0.26, 0.17 * s, 0.362],
        [-0.24, 0.17 * s, 0.022],
        [-0.111, 0.152 * s, 0.022],
        [-0.067, 0.146 * s, 0.26],
      ],
      0.018,
      iron,
    );
  }
  const shape = (k: number): Plan => [
    [-0.292 * k, -0.262 * k],
    [0.288 * k, -0.234 * k],
    [0.482 * k, -0.167 * k],
    [0.482 * k, 0.167 * k],
    [0.288 * k, 0.234 * k],
    [-0.292 * k, 0.262 * k],
  ];
  const ring = (k: number, z: number) => shape(k).map(([x, y]): Point => [x, y, z]);
  m.join(ring(0.62, 0.248), ring(1, 0.585), c);
  m.join(ring(1, 0.585), ring(0.917, 0.585), c);
  m.join(ring(0.917, 0.585), ring(0.605, 0.285), 0x8b4638);
  m.face(0x562e27, ring(0.605, 0.285));
  if (v === 0) {
    m.face(0x68432d, ring(0.87, 0.524));
    const edge = ring(0.856, 0.533);
    for (let i = 0; i < 6; i++)
      m.face([0x89563a, 0x593729, 0x73452c][i % 3], [edge[i], edge[(i + 1) % 6], [0.01, -0.02, 0.679]]);
    m.box(0.133, 0.069, 0.601, 0.088, 0.054, 0.033, 0xa27c58, 0.015);
  } else if (v === 1) {
    m.rod([0.241, 0, 0.34], [-0.513, 0.117, 0.702], 0.022, 0xe2a667);
    m.box(0.253, 0.018, 0.357, 0.145, 0.166, 0.042, steel, 0.034);
  }
}

const bowserPaint = 0xe8ac30;
export function bowser(m: Model, yellow = bowserPaint) {
  const olive = 0x62673c;
  m.box(-0.2, 0, 0.276, 2.09, 0.921, 0.141, olive);
  for (const s of sides) {
    m.wheel(-0.37, 0.46 * s, 0.261, 0.261, 0.17, gold);
    m.box(-0.37, 0.434 * s, 0.538, 0.697, 0.229, 0.061, olive, 0.022);
    m.rod([0.599, 0.42 * s, 0.35], [1.205, 0, 0.35], 0.051, olive);
  }
  m.rod([1.153, 0, 0.35], [1.313, 0, 0.35], 0.067, steel);
  m.rod([1.002, 0, 0.01], [1.002, 0, 0.361], 0.037, iron);
  m.rod([-1.057, 0, 0.909], [0.588, 0, 0.909], 0.491, yellow, 16);
  for (const s of sides) {
    const x = -0.234 + s * 0.821;
    m.rod([x, 0, 0.909], [x + s * 0.126, 0, 0.909], 0.493, 0xf2b836, 16, 0.378);
    m.rod([x + s * 0.128, 0, 0.909], [x + s * 0.139, 0, 0.909], 0.294, 0xcc842b, 14);
    const u = -0.234 + 0.572 * s;
    m.rod([u - 0.047, 0, 0.909], [u + 0.047, 0, 0.909], 0.504, iron, 16);
    m.box(u, 0.488, 0.514, 0.085, 0.043, 0.371, iron);
  }
  m.box(-0.229, 0, 1.32, 0.469, 0.354, 0.102, olive, 0.045);
  m.rod([-0.229, 0, 1.421], [-0.229, 0, 1.513], 0.134, ink, 12);
  m.rod([-0.229, 0, 1.512], [-0.229, 0, 1.535], 0.148, red, 12);
  for (const s of sides) {
    const y = 0.501 * s;
    m.sheet(ivory, [-0.46, y, 0.94], [-0.24, y, 0.72], [-0.02, y, 0.94], [-0.24, y, 1.16]);
    m.sheet(
      red,
      [-0.419, y * 1.01, 0.94],
      [-0.24, y * 1.01, 0.756],
      [-0.061, y * 1.01, 0.94],
      [-0.24, y * 1.01, 1.124],
    );
    m.side(y * 1.03, -0.24, 0.924, 0.043, 0.112, ivory);
    m.side(y * 1.03, -0.24, 0.85, 0.042, 0.039, ivory);
  }
  m.line(
    [
      [0.458, 0.251, 1.32],
      [0.636, 0.381, 1.303],
      [0.819, 0.384, 1.129],
      [0.822, 0.403, 0.743],
      [0.68, 0.406, 0.557],
      [0.535, 0.424, 0.77],
      [0.622, 0.43, 1.021],
    ],
    0.033,
    tire,
  );
  m.box(0.61, 0.427, 0.97, 0.096, 0.085, 0.176, red, 0.021);
}

const faded = [0xbb7153, 0x719680, 0xcc963d];
const yardPaint = [0xe34c36, 0x1ca59c, 0xffc840];

type YardModel = {
  paint: number | number[];
  build: (m: Model, variant: number, color?: number, winter?: boolean) => void;
};

// Placement, damage and weather belong to the scene. The paint and the
// geometry for each variant are the same ones the workshop selects.
export const yardModels = {
  bicycle: { paint: yardPaint, build: (m, v, c = yardPaint[v]) => bike(m, c, v) },
  wheelbarrow: { paint: yardPaint, build: (m, v, c = yardPaint[v]) => barrow(m, c, v) },
  'boat-trailer': {
    paint: yardPaint,
    build: (m, v, c = yardPaint[v], winter = false) => fishingBoat(m, c, winter),
  },
  'kayak-rack': { paint: kayakPaint, build: (m, v, c?: number, winter = false) => kayaks(m, v, winter, c) },
  'outrigger-canoe': { paint: canoePaint, build: (m, _v, c?: number) => canoe(m, c) },
  'fuel-bowser': { paint: bowserPaint, build: (m, _v, c?: number) => bowser(m, c) },
  'pier-crane': { paint: cranePaint.pier, build: (m, _v, c?: number) => crane(m, 'pier', c) },
} satisfies Record<string, YardModel>;

export function yardVehicle(
  g: Graphics,
  p: Prop,
  winter: boolean,
  art?: import('../../world/catalog').VehicleArt,
) {
  const id = p.assetId;
  if (!Object.hasOwn(yardModels, id)) return false;
  const model: YardModel = yardModels[id as keyof typeof yardModels];
  const v = p.variant % 3;
  const color = art?.color ?? (p.worn && model.paint === yardPaint ? faded[v] : undefined);
  const lean = p.pose.lean * 0.32;
  drawModel(
    g,
    [id, v, winter, color].join(':'),
    p.x + p.w / 2 + p.pose.leanX * lean,
    p.y + p.d / 2 + p.pose.leanY * lean,
    p.elev,
    (m) => model.build(m, v, color, winter),
    {
      angle: p.heading + p.pose.roll,
      sx: art?.sx,
      sy: art?.sy,
      sz: (art?.sz ?? 1) * (1 - 0.55 * p.pose.crush),
      tint: p.scorched ? 0.31 : 1,
    },
  );
  return true;
}
