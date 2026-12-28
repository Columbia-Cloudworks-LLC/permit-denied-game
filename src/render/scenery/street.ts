import { labelPixels } from '../facadeDetails';
import type { Graphics } from 'pixi.js';
import type { Building } from '../../structure/types';
import type { Masonry } from '../../world/cityPlans/districtStone';
import {
  drawModel,
  type Model,
  sides,
  ink,
  tire,
  iron,
  steel,
  bright,
  ivory,
  gold,
  red,
  glass,
  sky,
} from './model';

export const streetGlass = { van: 0x39667a, tram: 0x366778 };
export const streetPaint = { scooter: 0x97d937, tacos: 0x15988a, food: 0xc92a59, tram: 0xc72e2a };
export function parcelVan(m: Model, cells: boolean[], light: number) {
  const lamp = light ? 0xffab22 : 0x9f461a;
  for (let i = 0; i < 4; i++) {
    if (!cells[i]) continue;
    const x = i - 1.5;
    m.box(x, 0, 0.267, 0.999, 1.631, 0.255, iron);
    m.box(x, 0, 0.488, 1, 1.742, 0.57, ivory, 0.029);
    for (const s of sides) {
      m.side(0.873 * s, x, 0.8, 0.997, 0.17, 0x126a80);
      m.side(0.874 * s, x, 0.767, 0.997, 0.041, 0xde5b36);
      if (!i || i === 3) {
        m.wheel(x, s * 0.836, 0.34, 0.34, 0.213, bright, true);
        m.box(x, 0.882 * s, 0.669, 0.797, 0.116, 0.064, steel, 0.026);
      }
    }
    if (i < 3) {
      m.box(x, 0, 1.055, 1, 1.738, 0.838, ivory, 0.021);
      m.box(x, 0, 1.893, 1, 1.719, 0.081, bright, 0.031);
      for (let j = -2; j <= 2; j++) m.box(x, 0.303 * j, 1.975, 0.981, 0.047, 0.028, 0xb7c1b9);
      for (const s of sides) {
        const y = s * 0.878;
        if (i === 2) {
          m.side(y, x, 1.109, 0.868, 0.681, glass);
          m.side(y * 1.006, x + 0.041, 1.15, 0.728, 0.551, streetGlass.van);
          m.side(y * 1.009, x + 0.31, 1.155, 0.041, 0.557, ink);
          m.side(y, x - 0.436, 0.56, 0.021, 1.185, steel);
          m.side(y, x - 0.281, 1, 0.214, 0.056, ink);
          m.box(0.966, s * 0.959, 1.189, 0.154, 0.237, 0.238, iron, 0.054);
        } else {
          m.side(y, x, 1.106, 0.867, 0.638, 0xe2e3d6);
          m.side(y * 1.005, x, 1.141, 0.809, 0.572, 0xf6f2dd);
          for (const j of [0, 1, 2])
            m.side(
              y * 1.012,
              x - 0.085 * j,
              1.316 + 0.077 * j,
              0.44 - 0.057 * j,
              0.044,
              j === 1 ? red : 0x147589,
            );
        }
      }
    } else {
      m.prism(
        [
          [1, -0.843],
          [1.729, -0.789],
          [1.729, 0.789],
          [1, 0.843],
        ],
        1.04,
        0.84,
        glass,
        [
          [1, -0.817],
          [1.071, -0.816],
          [1.071, 0.816],
          [1, 0.817],
        ],
      );
      for (const s of sides) {
        m.rod([1.664, 0, 1.146], [1.618, s * 0.648, 1.219], 0.019, ink);
        m.rod([1.048, 0.819 * s, 1.894], [1.736, 0.784 * s, 1.038], 0.053, ivory);
        m.rod([1.711, 0.682 * s, 1.106], [1.651, 0.09 * s, 1.175], 0.016, ink);
        m.end(2, s * 0.624, 0.662, 0.345, 0.235, bright);
        m.end(2.016, s * 0.624, 0.701, 0.309, 0.135, 0xfff4a2);
        m.end(2.02, s * 0.624, 0.616, 0.303, 0.066, lamp);
      }
      m.box(1.821, 0, 1.04, 0.363, 1.669, 0.067, ivory, 0.061);
      m.end(2, 0.003, 0.572, 0.738, 0.341, ink);
      for (let j = 0; j < 3; j++) m.end(2.018, 0, 0.627 + 0.097 * j, 0.67, 0.028, steel);
      m.box(1.951, 0, 0.31, 0.171, 1.743, 0.187, iron, 0.057);
      m.end(2.048, 0, 0.347, 0.375, 0.111, ivory);
    }
  }
  if (cells[0]) {
    m.box(-1.972, 0, 0.301, 0.165, 1.823, 0.155, iron);
    m.end(-2.017, 0, 0.528, 0.034, 1.31, steel);
    for (const s of sides) {
      m.end(-2.023, 0.769 * s, 0.631, 0.122, 0.552, red);
      m.end(-2.026, 0.768 * s, 0.933, 0.128, 0.145, lamp);
      m.end(-2.027, 0.365 * s, 1.256, 0.526, 0.433, glass);
      m.end(-2.027, 0.14 * s, 1.006, 0.171, 0.051, ink);
    }
  }
}

export function courier(g: Graphics, b: Building, phase: number) {
  const reverse = b.x > 1069,
    light = phase % 2;
  const cells = Array.from({ length: 4 }, (_, i) =>
    b.cells.some((c) => c.gx === i && c.state !== 'gone' && c.state !== 'falling'),
  );
  drawModel(
    g,
    'courier' + cells.map(Number).join('') + light,
    b.x + 2 * b.cellSize,
    b.y + b.cellSize,
    b.elev,
    (m) => parcelVan(m, cells, light),
    { sx: b.cellSize, sy: b.cellSize, sz: 0.73, angle: reverse ? Math.PI + 0.31 : 0 },
  );
}

export function lunchCart(m: Model) {
  m.box(0, 0, 0.454, 2.8, 1.607, 1.085, 0x0d5961, 0.085);
  for (const s of sides) {
    m.wheel(-0.855, 0.841 * s, 0.461, 0.461, 0.154, ivory, true);
    m.wheel(1.111, s * 0.742, 0.231, 0.23, 0.143);
    m.box(1.095, s * 0.694, 0.273, 0.111, 0.114, 0.341, iron);
    m.box(1.296, 0.691 * s, 1.511, 0.086, 0.087, 1.425, steel);
    m.box(-1.246, 0.691 * s, 1.511, 0.086, 0.087, 1.425, steel);
    m.box(0.175, 0.827 * s, 1.352, 2.427, 0.087, 0.129, gold);
  }
  m.end(1.405, 0, 0.826, 1.476, 0.211, gold);
  m.end(1.41, 0, 1.087, 1.476, 0.054, ivory);
  m.box(0, 0, 1.506, 3.02, 1.93, 0.143, bright, 0.075);
  m.box(0.21, 0, 1.649, 1.437, 1.085, 0.185, iron);
  for (let j = 0; j < 5; j++)
    m.rod(
      [-0.331 + j * 0.259, -0.39, 1.867],
      [-0.331 + j * 0.259, 0.39, 1.867],
      0.095,
      j % 2 ? 0xae5229 : 0xcb692d,
    );
  for (const y of [-0.136, 0.281, 0.633])
    m.rod([-1.031, y, 1.632], [-1.031, y, 2.059], 0.114, y > 0 ? red : gold);
  for (let j = 0; j < 8; j++) {
    const x = -1.399 + j * 0.4,
      c = j % 2 ? red : ivory;
    m.box(x, 0, 2.965, 0.402, 1.414, 0.139, c);
    for (const s of sides) {
      m.sheet(
        c,
        [x - 0.2, 0.707 * s, 3.105],
        [x + 0.2, 0.707 * s, 3.105],
        [x + 0.2, 1.073 * s, 2.887],
        [x - 0.2, 1.073 * s, 2.887],
      );
      m.box(x, 1.074 * s, 2.71, 0.396, 0.053, 0.182, c);
    }
  }
}

const menuBoard = {
  x: 0.96,
  y: 1.997,
  z: 0.475,
  span: 1.866,
  width: 1.86,
  height: 0.889,
  depth: 0.088,
  inkOffset: 0.08,
};
const cartCentre = { x: 1.5, y: 1 };
const menu = [
  ['DOGS 3', 1.004, 0.211],
  ['SODA 1', 0.711, 0.215],
] as const;
export function hotDogs(m: Model) {
  lunchCart(m);
  const b = menuBoard,
    left = b.x - cartCentre.x;
  m.box(left + b.width / 2, 1, b.z, b.width, b.depth, b.height, ink);
  for (const [word, z, height] of menu)
    labelPixels(b.span, word, z, height, 1, (x, y, w) =>
      m.side(1 + b.inkOffset, x + left + w / 2, y, w, w, ivory),
    );
}

export function foodCart(t: Masonry) {
  drawModel(t.g, 'hotdogs', t.x + cartCentre.x * t.sx, t.y + cartCentre.y * t.sy, t.z, lunchCart, {
    sx: t.sx,
    sy: t.sy,
    sz: t.sz,
    alpha: t.alpha,
  });
  // Keep the original local menu on the front panel, clear of the wheels.
  const b = menuBoard,
    p = t.panel(b.x, b.y, 0, b.span);
  p.rect(0, b.z, b.width, b.height, ink);
  for (const [word, z, height] of menu) p.label(word, z, height, ivory, b.inkOffset, 1);
}

export function scooter(m: Model) {
  const lime = streetPaint.scooter;
  m.wheel(-0.527, 0, 0.133, 0.133, 0.088);
  m.wheel(0.565, 0, 0.142, 0.142, 0.091);
  m.box(0.012, 0, 0.093, 0.937, 0.173, 0.086, ink, 0.037);
  m.box(0.022, 0, 0.178, 0.866, 0.187, 0.041, lime, 0.032);
  m.box(0.022, 0, 0.22, 0.748, 0.146, 0.012, iron, 0.024);
  for (let i = -3; i <= 3; i++) m.box(i * 0.084, 0, 0.233, 0.021, 0.117, 0.01, steel);
  for (const s of sides) {
    m.line(
      [
        [-0.635, 0.062 * s, 0.225],
        [-0.572, 0.062 * s, 0.281],
        [-0.459, 0.062 * s, 0.275],
        [-0.344, 0.062 * s, 0.181],
      ],
      0.031,
      ink,
    );
    m.rod([0.561, 0.062 * s, 0.12], [0.503, 0.059 * s, 0.412], 0.026, ink);
  }
  m.rod([0.36, 0, 0.185], [0.524, 0, 0.392], 0.064, lime);
  m.rod([0.529, 0, 0.316], [0.349, 0, 1.403], 0.049, ink, 8);
  m.rod([0.482, 0, 0.576], [0.378, 0, 1.266], 0.058, lime, 8);
  m.rod([0.362, -0.314, 1.391], [0.362, 0.314, 1.391], 0.029, steel);
  for (const s of sides) m.rod([0.362, 0.19 * s, 1.391], [0.362, 0.332 * s, 1.391], 0.041, tire);
  m.box(0.349, 0, 1.371, 0.16, 0.209, 0.062, ink, 0.023);
  m.box(0.33, 0, 1.434, 0.08, 0.135, 0.009, sky);
  m.rod([0.396, 0, 1.306], [0.49, 0, 1.306], 0.047, ivory);
  m.box(-0.634, 0, 0.211, 0.052, 0.092, 0.043, red);
  m.rod([-0.15, 0.08, 0.135], [-0.27, 0.17, 0.015], 0.016, ink);
}
export function tacos(m: Model) {
  const teal = streetPaint.tacos;
  m.box(0, 0, 0.367, 3.597, 1.332, 0.204, iron);
  for (const s of sides) {
    for (const x of [-1.112, 0.948]) {
      m.wheel(x, 0.665 * s, 0.309, 0.309, 0.185, bright, true);
      m.box(x, 0.728 * s, 0.628, 0.763, 0.179, 0.058, bright, 0.021);
    }
    m.rod([1.384, 0.535 * s, 0.427], [2.321, 0, 0.427], 0.061, steel);
    m.box(0, s * 0.676, 0.716, 3.352, 0.061, 0.098, ivory);
  }
  m.rod([2.153, 0, 0.436], [2.153, 0, 0.034], 0.039, iron);
  m.box(0, 0, 0.525, 3.622, 1.351, 1.786, teal, 0.127);
  m.box(0, 0, 2.297, 3.669, 1.406, 0.128, ivory, 0.131);
  m.side(0.682, -0.22, 1.018, 2.37, 1.072, ink);
  m.side(0.685, -0.213, 1.191, 2.27, 0.831, 0x334950);
  m.side(0.691, -0.213, 1.861, 2.27, 0.041, gold);
  m.box(-0.226, 0.832, 1.054, 2.442, 0.356, 0.087, ivory);
  for (let j = 0; j < 5; j++) {
    const x = -1.147 + 0.243 * j;
    m.box(x, 0.815, 1.145, 0.153, 0.134, 0.196, [gold, red, 0x32c6a3, ivory, red][j], 0.025);
    m.box(x, 0.815, 1.339, 0.052, 0.071, 0.059, bright);
  }
  for (let j = 0; j < 9; j++) {
    const x = -1.386 + j * 0.29,
      c = j % 2 ? ivory : 0xeb4627;
    m.sheet(
      c,
      [x - 0.145, 0.709, 2.283],
      [x + 0.145, 0.709, 2.283],
      [x + 0.145, 1.313, 2.091],
      [x - 0.145, 1.313, 2.091],
    );
    m.box(x, 1.314, 1.951, 0.289, 0.061, 0.14, c);
  }
  for (const x of [-1.345, 0.946]) m.rod([x, 0.69, 1.484], [x, 1.304, 2.031], 0.025, bright);
  m.side(0.689, 1.329, 1.081, 0.541, 0.963, iron);
  for (let i = 0; i < 5; i++)
    m.side(0.694, 1.328, 1.165 + i * 0.171, 0.381 - i * 0.022, 0.048, i === 4 ? gold : ivory);
  m.end(1.818, 0, 0.723, 0.879, 1.461, 0x09675e);
  m.end(1.822, 0, 1.374, 0.574, 0.565, glass);
  m.end(1.831, 0.27, 1.208, 0.164, 0.042, ivory);
  m.box(-1.277, 0, 2.413, 0.095, 0.78, 0.131, bright);
  m.box(-1.277, 0, 2.538, 0.152, 0.855, 0.052, iron);
  m.box(0.568, 0, 2.413, 0.882, 0.679, 0.274, steel, 0.074);
  for (let i = 0; i < 5; i++) m.box(0.279 + 0.144 * i, 0, 2.689, 0.061, 0.498, 0.02, iron);
  m.rod([-0.74, 0, 2.421], [-0.74, 0, 2.749], 0.151, iron, 10);
  m.rod([-0.74, 0, 2.749], [-0.74, 0, 2.801], 0.219, bright, 10);
}

export function smoker(m: Model, large: boolean) {
  const r = large ? 1.242 : 0.434,
    l = large ? 4.72 : 1.847,
    z = large ? 2.38 : 1.04;
  const wood = 0x994c32;
  const drums = large ? [-2.62, 2.18] : [0];
  const wheels = large ? [-4.408, -3.202, -1.997, 4.313] : [-0.641, 0.681];
  m.box(
    0,
    0,
    large ? 0.68 : 0.33,
    large ? 11 : 2.19,
    large ? 2.972 : 0.837,
    large ? 0.44 : 0.22,
    large ? gold : wood,
  );
  for (const s of sides) {
    for (const u of wheels)
      m.wheel(
        u,
        s * (large ? 1.469 : 0.419),
        large ? 0.51 : 0.184,
        large ? 0.51 : 0.184,
        large ? 0.39 : 0.121,
        bright,
        large,
      );
    if (large) {
      for (const a of [-3.198, 4.323])
        m.box(a, s * 1.472, 1.072, a < 0 ? 3.77 : 1.327, 0.413, 0.125, iron, 0.046);
      for (let j = -4; j <= 4; j++) m.side(s * 1.497, j * 1.103, 0.774, 0.612, 0.118, j % 2 ? red : ivory);
    }
  }
  for (const u of drums) {
    m.rod([u - l / 2, 0, z], [u + l / 2, 0, z], r, iron, 16);
    for (const a of [-0.425, 0, 0.425]) {
      const x = u + l * a;
      m.rod([x - 0.038 * r, 0, z], [x + 0.038 * r, 0, z], 1.026 * r, ink, 16);
    }
    for (const s of sides) {
      const x = u + s * l * 0.216;
      m.box(x, r * 0.989, z + r * 0.083, l * 0.327, 0.115 * r, r * 0.137, wood);
      m.rod([x, r * 0.788, z + r * 0.583], [x, r * 0.898, z + r * 0.736], 0.156 * r, steel, 10);
      m.rod([x, r * 0.866, z + r * 0.663], [x, r * 0.918, z + r * 0.75], 0.115 * r, ivory, 10);
      m.box(x, r * 1.217, z - r * 0.418, l * 0.38, r * 0.46, r * 0.064, 0xad6541);
      m.rod(
        [x - l * 0.15, r * 0.579, z + 0.809 * r],
        [x + l * 0.15, r * 0.579, z + 0.809 * r],
        r * 0.042,
        steel,
      );
    }
    const x = u - l * 0.379;
    m.rod([x, 0, z + r * 0.88], [x, 0, z + r * 2.39], r * 0.177, ink, 10);
    m.rod([x, 0, z + r * 2.391], [x, 0, z + r * 2.413], r * 0.231, steel, 10);
    m.rod([x, 0, z + r * 2.414], [x, 0, z + r * 2.425], r * 0.124, ink, 10);
  }
  m.box(large ? 5.002 : 1.142, 0, z - r * 0.842, l * 0.221, r * 1.63, r * 1.287, ink, 0.074);
  m.end(large ? 5.531 : 1.355, 0, z - r * 0.576, r * 1.008, r * 0.733, wood);
  for (const k of [-1, 0, 1])
    m.end(large ? 5.54 : 1.364, k * 0.237 * r, z - r * 0.465, r * 0.115, r * 0.471, ink);
}

export function foodTrailer(m: Model, present: boolean[]) {
  for (let i = 0; i < 6; i++)
    if (present[i]) {
      const x = i - 2.5;
      m.box(x, 0, 0.58, 1, 2, 0.25, steel);
      m.box(x, 0, 0.83, 1, 1.965, 0.83, streetPaint.food);
      for (const s of sides) {
        m.side(0.99 * s, x, 1.248, 1, 0.101, ivory);
        if (i === 1 || i === 4) {
          m.wheel(x, s * 0.997, 0.488, 0.488, 0.266, bright, true);
          m.box(x, s * 1.064, 0.976, 1.113, 0.332, 0.111, steel, 0.042);
        }
      }
      m.box(x, -0.913, 1.659, 1, 0.17, 1.25, 0x5c3231);
      m.box(x, 0.999, 1.654, 1, 0.495, 0.133, ivory);
      m.box(x, -0.14, 1.664, 1, 1.359, 0.12, 0x875136);
      m.box(x, 0, 2.91, 1, 2.42, 0.182, i % 2 ? red : ivory);
      m.box(x, 1.21, 2.748, 1, 0.101, 0.345, i % 2 ? red : ivory);
      if (!i || i === 5) m.box(x + 0.415 * Math.sign(x), 0.907, 1.605, 0.15, 0.19, 1.398, iron);
      for (let j = 0; j < 3; j++) {
        const h = x - 0.286 + j * 0.217;
        m.box(h, 0.942, 1.788, 0.138, 0.129, 0.204, [red, gold, 0x23836c][(j + i) % 3]);
        m.box(h, 0.942, 1.992, 0.077, 0.076, 0.073, bright);
      }
      if (i === 1 || i === 3) {
        m.box(x, -0.415, 3.092, 0.757, 0.827, 0.285, steel, 0.064);
        for (let j = 0; j < 4; j++) m.box(x - 0.216 + j * 0.144, -0.419, 3.376, 0.054, 0.565, 0.014, iron);
      }
      if (i === 5) for (const s of sides) m.rod([2.937, s * 0.818, 0.616], [3.684, 0, 0.514], 0.073, iron);
    }
}

export function marisol(g: Graphics, x: number, y: number, present: boolean[]) {
  drawModel(g, 'marisol' + present.map(Number).join(''), x, y, 0, (m) => foodTrailer(m, present));
}

// The theater reflects a passing car. Clip each moving panel to the panes
// so the masonry mullions remain stationary for the entire 4.7 second cue.
export function tramSide(rect: (x: number, z: number, w: number, h: number, c: number) => void) {
  rect(0, 0.366, 4, 0.156, ink);
  rect(0, 0.498, 4, 0.834, streetPaint.tram);
  rect(0.038, 1.308, 3.924, 0.108, ivory);
  rect(0.04, 0.576, 3.925, 0.088, ivory);
  for (const x of [0.23, 1.454, 2.756]) rect(x, 1.415, 0.774, 0.088, steel);
  for (let j = 0; j < 12; j++) {
    const x = 0.064 + j * 0.325;
    rect(x, 0.749, 0.289, 0.497, ink);
    rect(x + 0.025, 0.813, 0.235, 0.385, j % 3 ? sky : streetGlass.tram);
    rect(x + 0.027, 1.113, 0.204, 0.063, bright);
  }
  for (const x of [0.431, 1.787, 3.226]) {
    rect(x, 0.531, 0.323, 0.733, iron);
    rect(x + 0.031, 0.786, 0.106, 0.395, glass);
    rect(x + 0.183, 0.786, 0.106, 0.395, glass);
    rect(x + 0.154, 0.539, 0.016, 0.656, steel);
  }
  for (const x of [0.294, 1.063, 2.822, 3.618]) rect(x, 0.241, 0.248, 0.221, ink);
  rect(3.77, 0.553, 0.194, 0.134, gold);
  rect(0, 0.52, 0.1, 0.151, red);
}
export function streetcar(m: Model) {
  // The game reflection clips this pattern to theater windows. Complete its
  // other three sides and running gear for a free-standing vehicle.
  m.box(0, 0, 0.344, 3.985, 0.901, 0.975, streetPaint.tram, 0.064);
  m.box(0, 0, 1.314, 3.96, 0.945, 0.1, ivory, 0.051);
  for (const s of sides) {
    tramSide((x, z, w, h, c) => {
      if (z < 0.3) return;
      m.side(s * (0.453 + (z > 0.73 ? 0.007 : 0) + (c === ink ? 0 : 0.003)), s * (x + w / 2 - 2), z, w, h, c);
    });
    for (const x of [-1.43, -1, 1, 1.43]) m.wheel(x, s * 0.377, 0.242, 0.239, 0.129, bright);
    m.end(s * 1.996, 0, 0.75, 0.762, 0.501, glass);
    m.end(s * 2.002, 0, 0.75, 0.036, 0.5, steel);
    for (const y of [-0.289, 0.289]) m.end(s * 2.01, y, 0.546, 0.132, 0.113, s > 0 ? ivory : red);
    m.box(s * 1.143, 0, 1.41, 0.646, 0.648, 0.104, steel, 0.052);
    for (let i = -2; i <= 2; i++) m.box(s * 1.143 + i * 0.1, 0, 1.516, 0.062, 0.521, 0.025, iron);
  }
}

export function reflection(t: Masonry, phase: number) {
  const p = t.panel(0, 0, 0, 9);
  const rect = (x: number, z: number, w: number, h: number, c: number) => {
    const a = x + phase * 12 - 3.5;
    for (let i = 1; i < 8; i++) {
      const l = Math.max(1.52, i + 0.101, a),
        r = Math.min(7.5, i + 1, a + w);
      if (r > l) p.rect(l, z, r - l, h, c);
    }
  };
  tramSide(rect);
}
