import type { Graphics } from 'pixi.js';
import type { InteriorFixture, Prop } from '../../structure/types';
import {
  Model,
  drawModel,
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
  type Point,
} from './model';

export const serviceGlass = { side: 0x366579, front: 0x376175 };
export const serviceTrim = { ladder: 0xb9cac7, hatch: 0xc4d3cb };
export const servicePaint = { engine: 0xd52a21, kart: [0xffb812, 0x0fa7df], flatbed: 0xe38b16 };
export const engineHeight = (bayHeight: number) => bayHeight / 1.47;

/** Cab front, gasket, split windscreen and recessed bumper, in chassis coordinates. */
function cab(m: Model, x: number, len: number, b: number, c: number, roof: number) {
  const nose = x + len / 2,
    rear = x - len / 2;
  m.box(x, 0, 0.36, len, b * 2, 0.64, c, 0.09);
  m.box(x, 0, 0.96, len, b * 2, 0.065, iron, 0.095);
  m.box(x - 0.035, 0, 1.02, len - 0.09, b * 2 - 0.08, 0.56, glass, 0.09);
  for (const s of sides) {
    const y = s * (b - 0.037);
    m.side(y, x - 0.035, 1.14, len - 0.34, 0.4, serviceGlass.side);
    m.side(y, x - 0.22, 1.12, 0.046, 0.44, ink);
    m.side(s * b, x - 0.02, 0.8, len - 0.18, 0.07, ivory);
    m.side(s * b, x - len * 0.31, 0.909, 0.18, 0.04, iron);
    m.side(s * b, rear + 0.066, 0.51, 0.018, 0.48, 0x732823);
    m.end(nose - 0.079, s * b * 0.445, 1.13, b * 0.79, 0.38, serviceGlass.front);
    m.end(nose - 0.076, s * b * 0.445, 1.48, b * 0.79, 0.04, sky);
    m.rod([nose - 0.072, s * b * 0.78, 1.09], [nose - 0.072, s * b * 0.16, 1.16], 0.014, ink);
    m.rod([nose - 0.28, y, 1.17], [nose - 0.2, s * (b + 0.125), 1.23], 0.02, steel);
    m.box(nose - 0.19, s * (b + 0.12), 1.2, 0.067, 0.135, 0.225, ink, 0.016);
    m.box(nose - 0.095, s * (b - 0.095), 1, 0.085, 0.09, 0.605, roof);
    m.box(rear + 0.07, s * (b - 0.07), 0.95, 0.13, 0.14, 0.65, c, 0.02);
    m.end(nose, s * (b - 0.23), 0.55, 0.32, 0.25, ink);
    m.end(nose + 0.006, s * (b - 0.23), 0.64, 0.29, 0.12, 0xfff6b0);
    m.end(nose + 0.006, s * (b - 0.23), 0.575, 0.29, 0.046, gold);
  }
  m.box(x - 0.03, 0, 1.565, len + 0.04, 2 * b + 0.04, 0.11, roof, 0.105);
  m.box(nose + 0.026, 0, 0.295, 0.153, 2 * b + 0.06, 0.168, bright, 0.045);
  m.box(nose + 0.11, 0, 0.343, 0.022, 0.37, 0.095, ink);
  m.end(nose, 0, 0.5, 1.65 * b - 0.35, 0.417, ink);
  for (let j = 0; j < 5; j++) m.end(nose + 0.004, 0, 0.54 + j * 0.082, 1.65 * b - 0.39, 0.024, steel);
  m.end(nose + 0.01, 0, 0.665, 0.114, 0.109, bright);
}
export function pumper(m: Model, bay: number) {
  const c = servicePaint.engine,
    ruby = 0x9e1e23;
  m.box(-0.04, 0, 0.31, 3.88, 1.7, 0.3, ink, 0.1);
  m.box(-0.77, 0, 0.48, 2.51, 1.89, 0.96, c, 0.055);
  m.box(-0.76, 0, 1.43, 2.51, 1.88, 0.067, bright, 0.04);
  m.box(-0.76, 0, 1.493, 2.35, 1.66, 0.034, iron);
  cab(m, 1.19, 1.44, 0.932, c, ivory);
  for (const s of sides) {
    const y = s * 0.951;
    for (const x of [-1.39, 1.245]) {
      m.wheel(x, s * 0.9, 0.372, 0.372, 0.26, bright, true);
      m.box(x, s * 0.953, 0.752, 0.82, 0.144, 0.065, bright, 0.025);
      for (const dir of sides)
        m.rod([x + dir * 0.39, s * 0.99, 0.76], [x + dir * 0.47, s * 0.99, 0.58], 0.032, bright);
    }
    m.box(-0.1, y, 0.372, 1.42, 0.15, 0.105, steel);
    m.side(y, -0.77, 0.84, 2.44, 0.074, ivory);
    for (const x of [-1.63, -0.976]) {
      m.side(y, x, 0.96, 0.595, 0.4, ruby);
      m.side(y * 1.006, x, 0.993, 0.551, 0.35, 0xb3c1bd);
      for (let j = 0; j < 4; j++) m.side(y * 1.01, x, 1.038 + j * 0.066, 0.546, 0.014, steel);
      m.side(y * 1.014, x, 1.02, 0.19, 0.049, iron);
    }
    // Pump controls with pressure gauges and two flanged hose ports.
    m.box(-0.097, y, 0.535, 0.956, 0.041, 0.82, iron, 0.01);
    for (let i = 0; i < 4; i++) {
      const x = -0.41 + i * 0.208;
      m.rod([x, y, 1.161], [x, y * 1.045, 1.161], 0.077, i === 3 ? gold : ivory, 10);
      m.side(y * 1.047, x, 1.142, 0.049, 0.04, ink);
    }
    for (const x of [-0.29, 0.094]) {
      m.rod([x, y, 0.82], [x, y * 1.072, 0.82], 0.132, bright, 10);
      m.rod([x, y * 1.07, 0.82], [x, y * 1.095, 0.82], 0.096, ink, 10);
      m.side(y * 1.1, x, 0.8, 0.132, 0.036, red);
    }
    m.box(-0.83, 0.814 * s, 1.503, 2.224, 0.06, 0.073, bright);
    m.box(1.546, s * 0.48, 1.709, 0.182, 0.55, 0.119, red, 0.032);
    m.box(1.546, s * 0.56, 1.824, 0.13, 0.22, 0.018, 0xff8864);
    m.box(-1.858, s * 0.818, 1.5, 0.16, 0.13, 0.105, ruby);
    m.end(-2.028, s * 0.764, 0.6, 0.174, 0.54, ink);
    for (let i = 0; i < 3; i++)
      m.end(-2.03, s * 0.764, 0.637 + 0.158 * i, 0.133, 0.115, [gold, red, ivory][i]);
  }
  // A bed of folded hose and a separate, hollow ladder on the running rack.
  for (let j = 0; j < 4; j++)
    m.box(-0.814, -0.24 - j * 0.124, 1.533, 2, 0.11, 0.123, j % 2 ? 0xce842c : 0xedb452, 0.043);
  for (const y of [0.12, 0.622]) m.box(-0.662, y, 1.538, 2.52, 0.061, 0.139, bright);
  for (let j = 0; j < 12; j++)
    m.box(-1.825 + j * 0.212, 0.372, 1.585, 0.061, 0.484, 0.058, serviceTrim.ladder);
  m.box(1.55, 0, 1.676, 0.215, 1.566, 0.057, iron, 0.033);
  m.box(1.55, 0, 1.732, 0.18, 0.38, 0.086, 0xffeda1);
  m.box(0.909, 0.367, 1.674, 0.462, 0.715, 0.043, serviceTrim.hatch, 0.064);
  for (let j = 0; j < 5; j++) m.box(0.77 + 0.07 * j, 0.367, 1.715, 0.032, 0.505, 0.018, steel);
  // Numerals follow the three roll-up doors. Stencil on the visible half of the cab roof.
  const label = [
    ['010', '110', '010', '010', '111'],
    ['111', '001', '111', '100', '111'],
    ['111', '001', '111', '001', '111'],
  ][bay];
  label.forEach((row, i) => {
    for (let j = 0; j < row.length; j++)
      if (row[j] === '1') m.box(0.711 + 0.122 * i, -0.297 - 0.144 * j, 1.68, 0.1222, 0.1442, 0.008, ruby);
  });
  for (const s of sides) {
    m.rod([1.156, 0.717 * s, 1.702], [1.454, 0.717 * s, 1.71], 0.036, steel, 8, 0.068);
    m.rod([1.441, 0.717 * s, 1.71], [1.468, 0.717 * s, 1.71], 0.068, iron, 8);
    m.box(-1.838, 0.372 + s * 0.25, 1.675, 0.151, 0.065, 0.022, red);
    m.box(-0.831, -0.429 + s * 0.125, 1.652, 0.095, 0.234, 0.022, ruby);
  }
  m.box(-2, 0, 0.291, 0.112, 1.964, 0.135, bright);
  m.end(-2.035, 0, 0.526, 1.18, 0.818, steel);
  for (let i = 0; i < 6; i++) m.end(-2.04, 0, 0.61 + i * 0.127, 1.11, 0.07, bright);
}

export function racer(m: Model, blue: boolean) {
  const body = servicePaint.kart[Number(blue)],
    accent = blue ? 0x1649a3 : 0xe33423;
  m.box(0, 0, 0.148, 2.25, 0.75, 0.103, ink, 0.13);
  for (const s of sides) {
    for (const x of [-0.764, 0.74]) {
      const r = x > 0 ? 0.211 : 0.254;
      m.wheel(x, 0.544 * s, r, r, x > 0 ? 0.216 : 0.29, bright, true);
      m.rod([x, 0, 0.197], [x, 0.5 * s, 0.197], 0.035, steel);
    }
    m.line(
      [
        [-0.91, 0.395 * s, 0.226],
        [-0.475, 0.363 * s, 0.232],
        [0.472, 0.363 * s, 0.222],
        [0.99, 0.22 * s, 0.199],
      ],
      0.041,
      accent,
    );
    m.box(0.015, 0.49 * s, 0.135, 0.91, 0.262, 0.251, body, 0.102);
    m.side(s * 0.624, 0.015, 0.18, 0.698, 0.107, ink);
    m.side(s * 0.629, 0.128, 0.204, 0.322, 0.063, ivory);
    m.rod([-0.55, s * 0.243, 0.27], [-0.62, s * 0.249, 0.599], 0.046, ink);
    m.box(-0.275, s * 0.22, 0.314, 0.394, 0.097, 0.169, iron, 0.045);
  }
  m.box(-0.29, 0, 0.241, 0.448, 0.459, 0.112, tireColor, 0.035);
  m.prism(
    [
      [-0.517, -0.26],
      [-0.43, -0.26],
      [-0.43, 0.26],
      [-0.517, 0.26],
    ],
    0.3,
    0.483,
    ink,
    [
      [-0.674, -0.213],
      [-0.566, -0.213],
      [-0.566, 0.213],
      [-0.674, 0.213],
    ],
  );
  m.box(-0.623, 0, 0.734, 0.144, 0.43, 0.108, iron, 0.046);
  m.box(-1.119, 0, 0.193, 0.121, 1.055, 0.105, accent, 0.05);
  m.box(1.048, 0, 0.135, 0.344, 1.184, 0.175, accent, 0.139);
  m.box(1.095, 0, 0.31, 0.18, 0.987, 0.047, ivory, 0.047);
  m.box(1.214, 0, 0.161, 0.045, 0.88, 0.086, ink);
  m.prism(
    [
      [0.485, -0.204],
      [1.175, -0.27],
      [1.175, 0.27],
      [0.485, 0.204],
    ],
    0.294,
    0.236,
    body,
    [
      [0.48, -0.195],
      [0.671, -0.187],
      [0.671, 0.187],
      [0.48, 0.195],
    ],
  );
  m.sheet(ink, [0.68, -0.13, 0.531], [1.043, -0.19, 0.364], [1.043, 0.19, 0.364], [0.68, 0.13, 0.531]);
  // Two racing numbers lie directly on the inclined number plate.
  const mark = (p: [number, number][]) =>
    m.sheet(ivory, ...p.map(([u, v]): Point => [u, v, 0.536 - (u - 0.68) * 0.46]));
  if (blue) {
    mark([
      [0.725, -0.093],
      [0.998, -0.108],
      [0.998, -0.056],
      [0.725, -0.037],
    ]);
    mark([
      [0.725, 0.041],
      [0.998, 0.047],
      [0.998, 0.11],
      [0.725, 0.096],
    ]);
  } else {
    mark([
      [0.717, 0.102],
      [0.717, -0.105],
      [0.776, -0.118],
      [0.776, 0.111],
    ]);
    mark([
      [0.77, -0.118],
      [0.986, -0.015],
      [0.986, 0.059],
      [0.77, -0.042],
    ]);
  }
  for (const side of sides) {
    for (let j = 0; j < 3; j++) m.box(0.094 - j * 0.094, 0.486 * side, 0.385, 0.042, 0.244, 0.008, accent);
    m.box(1.094, side * 0.359, 0.356, 0.155, 0.051, 0.009, accent);
    m.rod([-0.492, 0.142 * side, 0.628], [-0.451, 0.149 * side, 0.389], 0.024, accent);
    m.rod([-0.451, 0.149 * side, 0.389], [-0.278, 0.064 * side, 0.362], 0.024, accent);
  }
  m.box(-0.27, 0, 0.35, 0.069, 0.146, 0.037, steel, 0.021);
  // Visible steering column, three-spoke rim and rear-mounted finned engine.
  m.rod([0.48, 0, 0.22], [0.217, 0, 0.622], 0.034, steel);
  const point = (i: number): Point => [
    0.208 - 0.109 * Math.cos((i * Math.PI) / 8),
    0.188 * Math.sin((i * Math.PI) / 8),
    0.65 + 0.144 * Math.cos((i * Math.PI) / 8),
  ];
  m.line(
    Array.from({ length: 17 }, (_, i) => point(i)),
    0.022,
    tireColor,
  );
  for (let i = 0; i < 3; i++) m.rod([0.208, 0, 0.65], point((i * 16) / 3), 0.018, steel);
  m.box(-0.897, 0.127, 0.311, 0.388, 0.444, 0.278, iron, 0.044);
  for (let j = 0; j < 5; j++) m.box(-1.023 + j * 0.061, 0.121, 0.589, 0.032, 0.318, 0.056, steel);
  m.rod([-1.055, -0.224, 0.442], [-0.653, -0.224, 0.442], 0.109, bright, 10);
  m.rod([-1.177, -0.224, 0.442], [-1.055, -0.224, 0.442], 0.062, ink, 8);
  m.box(-0.905, 0.334, 0.415, 0.24, 0.101, 0.155, accent);
}
const tireColor = 0x242932;

export function bayVehicle(g: Graphics, f: InteriorFixture | Prop, z: number, alpha: number, fire: boolean) {
  const h = fire ? 4.071 : 2.5,
    w = fire ? 2.185 : 1.4;
  const id = 'placementId' in f ? f.placementId : '';
  const bay = id === 'engine-1' ? 1 : id === 'engine-2' ? 2 : 0;
  const blue = id === 'kart-4';
  drawModel(
    g,
    fire ? 'pumper' + bay : 'racer' + blue,
    f.x + f.w / 2,
    f.y + f.d / 2,
    z,
    (m) => (fire ? pumper(m, bay) : racer(m, blue)),
    {
      angle: f.heading + Math.PI / 2,
      sx: f.d / h,
      sy: f.w / w,
      sz: ('floor' in f ? (fire ? engineHeight(f.h) : f.h) : 1) * (1 - f.pose.crush * 0.55),
      alpha,
    },
  );
}

export function timberBed(m: Model, load: number) {
  m.box(0, 0, 0.326, 3.7, 1.5, 0.206, ink);
  cab(m, 1.326, 1.205, 0.797, servicePaint.flatbed, gold);
  m.box(-0.655, 0, 0.521, 2.691, 1.71, 0.144, iron);
  for (const s of sides) {
    for (const axle of [-1.362, 1.341]) m.wheel(axle, 0.772 * s, 0.322, 0.322, 0.26, bright, true);
    for (const a of [-1.87, -0.742, 0.417]) m.box(a, 0.815 * s, 0.63, 0.084, 0.089, 0.583, 0xf5b731);
    for (let j = 0; j < 5; j++) m.side(0.86 * s, -1.7 + 0.505 * j, 0.564, 0.23, 0.054, j % 2 ? ivory : red);
  }
  for (let i = 0; i < 7; i++)
    m.box(-0.659, -0.694 + i * 0.231, 0.664, 2.664, 0.226, 0.045, i % 2 ? 0x946444 : 0xad7650);
  for (let j = 0; j < load; j++) {
    const v = -0.541 + (j % 4) * 0.36,
      h = 0.712 + Math.floor(j / 4) * 0.25;
    m.box(-0.659, v, h, 2.688, 0.326, 0.23, j % 2 ? 0xe6a458 : 0xefbb74, 0.014);
    m.box(-0.969, v + 0.051, h + 0.231, 1.771, 0.015, 0.005, 0xcf8e4e);
    for (const u of [-1.422, 0.022]) m.box(u, v, h + 0.23, 0.065, 0.33, 0.012, 0x28685e);
  }
  for (let i = 0; i < 3; i++) m.box(1.63, (i - 1) * 0.522, 1.675, 0.13, 0.159, 0.058, 0xffdf71, 0.03);
  for (let i = 0; i < 3; i++) m.box(1.17, (i - 1) * 0.37, 1.675, 0.556, 0.064, 0.022, 0xe99a25, 0.02);
  m.box(0.648, 0, 0.67, 0.098, 1.633, 0.794, steel);
  for (let i = 0; i < 5; i++) m.box(0.639, 0, 0.78 + i * 0.13, 0.126, 1.425, 0.065, iron);
}

export function lumberTruck(g: Graphics, x: number, y: number, z: number, load: number) {
  drawModel(g, 'lumber' + load, x, y, z, (m) => timberBed(m, load));
}
