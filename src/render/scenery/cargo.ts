import type { Graphics } from 'pixi.js';
import {
  drawModel,
  type Model,
  type Plan,
  type Point,
  sides,
  ink,
  iron,
  steel,
  bright,
  ivory,
  gold,
  red,
} from './model';

export const skipPaint = 0xac4f25;
export function skip(m: Model) {
  const rust = skipPaint,
    edge = 0xe39730;
  m.box(0, 0, 0.318, 1.446, 0.788, 0.213, iron, 0.073);
  for (const x of [-0.531, 0.531]) {
    m.rod([x, -0.491, 0.217], [x, 0.491, 0.217], 0.059, ink);
    for (const s of sides) {
      m.wheel(x, 0.395 * s, 0.211, 0.211, 0.135, steel);
      m.rod([x, 0.461 * s, 0.211], [x, 0.495 * s, 0.211], 0.074, rust, 8);
    }
  }
  const rim = (x: number, y: number, z: number): Point[] => [
    [-x, -y, z],
    [x, -y, z],
    [x, y, z],
    [-x, y, z],
  ];
  const base = rim(0.612, 0.354, 0.51),
    outer = rim(0.89, 0.504, 1.241),
    inside = rim(0.792, 0.416, 1.241),
    floor = rim(0.571, 0.296, 0.613);
  m.join(base, outer, rust);
  m.join(outer, inside, edge);
  m.join(inside, floor, 0x713320);
  m.face(ink, floor);
  for (const s of sides) {
    for (const x of [-0.7, 0, 0.7])
      m.rod([x * 0.78, 0.352 * s, 0.514], [x, 0.518 * s, 1.239], 0.046, 0x723826, 4);
    m.box(0, s * 0.504, 1.112, 1.761, 0.064, 0.119, edge);
    m.box(s * 0.794, 0, 0.427, 0.224, 0.354, 0.144, iron, 0.04);
    m.rod([0.58 * s, 0, 0.71], [0.808 * s, 0, 0.71], 0.113, steel, 8);
  }
  for (let j = 0; j < 8; j++) {
    const x = ((j % 4) - 1.5) * 0.289,
      y = Math.floor(j / 4) * 0.264 - 0.132;
    m.box(
      x,
      y,
      0.638,
      0.317,
      0.304,
      0.194 + ((j * 17) % 7) * 0.034,
      [0x5a5553, 0x564739, 0x696156, 0x443e36][j % 4],
      0.094,
    );
  }
}

export function deliveryBed(m: Model, full: boolean) {
  m.box(0, 0, 0.364, 5.436, 1.959, 0.273, iron, 0.089);
  for (let i = -4; i <= 4; i++) m.box(0, i * 0.204, 0.637, 5.219, 0.198, 0.092, i % 2 ? 0xbb7940 : 0xd49758);
  for (const s of sides) {
    m.box(0, 0.987 * s, 0.472, 5.38, 0.129, 0.22, gold);
    for (const axle of [-1.958, -1.063, 1.788]) {
      m.wheel(axle, s * 0.976, 0.41, 0.41, 0.25, bright, true);
      m.box(axle, s * 1.002, 0.827, 1.016, 0.3, 0.089, steel, 0.038);
    }
    for (let i = -4; i <= 4; i++) m.side(1.061 * s, i * 0.517, 0.561, 0.285, 0.094, i % 2 ? red : ivory);
    m.rod([2.294, 0.821 * s, 0.5], [3.541, 0, 0.515], 0.089, iron);
    m.box(2.502, s * 0.803, 0.652, 0.108, 0.107, 0.968, gold);
    m.end(-2.731, 0.712 * s, 0.461, 0.355, 0.166, red);
  }
  m.box(2.505, 0, 1.552, 0.124, 1.727, 0.112, gold);
  for (let j = -2; j <= 2; j++) m.box(2.496, j * 0.292, 0.68, 0.095, 0.065, 0.895, steel);
  m.rod([3.366, 0, 0.022], [3.366, 0, 0.538], 0.054, steel);
  m.box(3.566, 0, 0.434, 0.426, 0.263, 0.156, bright, 0.071);
  if (full) {
    m.box(-0.387, 0, 0.734, 2.942, 1.491, 1.751, 0xc5955d, 0.071);
    for (let j = -2; j <= 2; j++) m.box(-0.387, j * 0.281, 2.488, 2.843, 0.274, 0.035, 0xe3b677);
    for (const u of [-1.543, 0.765]) {
      m.box(u, 0, 0.722, 0.151, 1.537, 1.837, red);
      m.box(u, 0.794, 1.355, 0.182, 0.084, 0.267, iron);
    }
    m.side(0.75, -0.421, 1.352, 0.897, 0.57, ivory);
    m.side(0.76, -0.411, 1.673, 0.637, 0.093, iron);
  } else {
    for (const u of [-2.117, 0.208, 1.358]) m.box(u, 0, 0.732, 0.083, 1.845, 0.039, 0x436657);
    for (let j = -2; j <= 2; j++) m.box(-2.693, j * 0.322, 0.694, 0.131, 0.191, 0.049, bright);
  }
}

export function wagon(g: Graphics, x: number, y: number, z: number, full: boolean) {
  drawModel(g, 'delivery' + full, x, y, z, (m) => deliveryBed(m, full));
}
export function scrapBed(m: Model, count: number) {
  m.box(-0.24, 0, 0.283, 2.318, 0.922, 0.211, ink, 0.036);
  m.box(-0.248, 0, 0.471, 2.306, 0.901, 0.047, steel);
  for (const s of sides) {
    m.box(-0.251, 0.43 * s, 0.48, 2.337, 0.075, 0.443, gold);
    m.box(-0.251, 0.435 * s, 0.911, 2.372, 0.078, 0.086, iron);
    for (const k of [-1.346, -0.704, 0.008, 0.804]) m.box(k, 0.463 * s, 0.46, 0.057, 0.068, 0.457, 0xb16a1e);
    for (const u of [-0.873, 0.267]) m.wheel(u, 0.473 * s, 0.268, 0.268, 0.174, bright);
    for (const u of [-1.158, -0.33, 0.549]) m.side(0.486 * s, u, 0.676, 0.268, 0.072, ivory);
  }
  m.box(-1.37, 0, 0.468, 0.066, 0.912, 0.504, iron);
  for (let i = 0; i < count; i++) {
    const u = -1.117 + (i % 5) * 0.423,
      h = 0.521 + Math.floor(i / 5) * 0.232;
    const c = [steel, 0xa54823, ivory, 0x4e716c, 0x83533a][(i * 7 + Math.floor(i / 5)) % 5];
    m.box(u, 0, h, 0.395, 0.686, 0.232, c, 0.039);
    m.box(u, 0.051, h + 0.232, 0.312, 0.38, 0.031, iron, 0.016);
    m.box(u, 0.059, h + 0.263, 0.241, 0.276, 0.008, c);
  }
  // The loading ramp pivots up when the salvage requirement is met.
  const tip = count === 20 ? 0.981 : 1.51,
    top = count === 20 ? 1.36 : 0.041;
  const shape: Plan = [
    [0.877, -0.447],
    [tip, -0.447],
    [tip, 0.447],
    [0.877, 0.447],
  ];
  m.sheet(iron, ...shape.map(([a, b]): Point => [a, b, a === tip ? top : 0.46]));
  for (const s of sides) m.rod([0.875, s * 0.442, 0.46], [tip, s * 0.442, top], 0.046, gold);
  for (const k of [0.19, 0.42, 0.65, 0.88]) {
    const u = 0.875 + (tip - 0.875) * k,
      h = 0.467 + (top - 0.46) * k;
    m.box(u, 0, h, 0.042, 0.763, 0.039, steel);
  }
}

export function salvage(g: Graphics, x: number, y: number, z: number, load: number) {
  const count = Math.floor(load * 20);
  drawModel(g, 'scrap' + count, x, y, z, (m) => scrapBed(m, count));
}
