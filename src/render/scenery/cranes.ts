import type { Model } from './model';
import { bright, ink, iron, steel, gold, ivory, glass, sky, sides } from './model';
export const cranePaint = { tower: 0xf89f23, pier: 0xb6382c, channel: 0xe55123 };
export function crane(m: Model, kind: keyof typeof cranePaint, color = cranePaint[kind]) {
  const tower = kind === 'tower',
    dock = kind === 'pier';
  const c = color,
    base = tower ? 12.42 : 4.73;
  const end = tower ? 6.41 : dock ? 3.48 : 7.34,
    tail = tower ? -3 : dock ? -1.49 : -2.6;
  const boom = base + (tower ? 0 : 0.39),
    grab = end - (tower ? 1 : dock ? 0.425 : 1.33);
  if (tower) {
    m.box(0, 0, 0, 1.39, 1.39, 0.586, steel);
    for (const a of sides) for (const b of sides) m.box(0.329 * a, 0.329 * b, 0.486, 0.118, 0.118, base, c);
    for (let i = 0; i < 10; i++) {
      const z = 0.5 + 1.19 * i,
        s = i % 2 ? 1 : -1;
      m.box(0, 0, z, 0.827, 0.827, 0.12, 0xc56022);
      m.rod([0.319 * s, 0.333, z], [-0.319 * s, 0.333, z + 1.19], 0.064, c, 4);
      m.rod([0.331, 0.319 * s, z], [0.331, -0.319 * s, z + 1.19], 0.064, c, 4);
    }
  } else {
    for (const s of sides) {
      m.box(0, s * 0.712, 0, 2.46, 0.402, 0.228, ink);
      for (const x of [-1, 1]) {
        m.box(x, s * 0.712, 0.216, 0.296, 0.304, 4.5, c);
        for (let j = 0; j < 3; j++) m.box(x, s * 0.712, 0.284 + j * 0.274, 0.33, 0.342, 0.133, gold);
        m.rod([x, 0.715 * s, 2.509], [x * 0.33, 0.715 * s, base], 0.085, c);
        m.rod([x, 0.715 * s, 2.509], [x, 0, base], 0.074, c);
      }
      m.box(0, s * 0.712, 2.404, 2.252, 0.188, 0.159, c);
    }
  }
  m.box(0, 0, base, 2.609, 1.969, 0.355, c);
  m.box(0, 0, base + 0.36, 2.618, 1.977, 0.068, iron);
  m.box(tail + 0.689, 0, tower ? base - 0.969 : boom, 1.371, 1.188, 1.055, ivory, 0.076);
  for (let j = 0; j < 5; j++)
    m.box(tail + 0.14 + j * 0.266, 0, (tower ? base - 0.969 : boom) + 0.157, 0.075, 1.212, 0.818, steel);
  const h = tower ? base - 1.116 : boom;
  m.box(0.798, 0.516, h, 1.04, 0.984, 1.115, gold, 0.076);
  m.box(0.813, 0.525, h + 0.425, 1.066, 1.02, 0.554, glass, 0.061);
  m.side(1.041, 0.789, h + 0.804, 0.837, 0.092, sky);
  m.box(0.822, 0.529, h + 1.094, 1.156, 1.063, 0.117, bright);
  m.box(0, 0, boom, 0.285, 0.31, 2.497, c);
  m.box(0, 0, boom + 2.486, 0.198, 0.218, 0.192, 0xff4021);
  const count = dock ? 7 : 13,
    k = (end - tail) / count;
  for (const y of [-0.254, 0.254]) {
    for (const z of [boom, boom + 0.706]) m.box((end + tail) / 2, y, z, end - tail, 0.102, 0.112, c);
    for (let j = 0; j < count; j++)
      m.rod(
        [tail + k * j, y, boom + 0.706 * (j % 2)],
        [tail + k * (j + 1), y, boom + 0.706 * (1 - (j % 2))],
        0.051,
        c,
        4,
      );
  }
  for (const x of [tail, end * 0.59, end]) m.rod([0, 0, boom + 2.49], [x, 0, boom + 0.786], 0.041, iron, 5);
  const drop = tower ? 7.839 : dock ? 3.12 : 1.961;
  m.box(grab, 0, boom - 0.235, 1.079, 0.791, 0.256, iron, 0.04);
  for (const x of [-0.353, 0.353]) {
    m.rod([grab + x, 0, boom], [grab + x * 0.756, 0, drop], 0.029, ink);
    m.box(grab + x, 0, drop, 0.187, 0.419, 0.303, iron);
  }
  m.box(grab, 0, drop - 0.139, 1.184, 0.464, 0.249, gold, 0.041);
  for (let j = -2; j < 3; j++) m.side(0.24, grab + 0.224 * j, drop - 0.135, 0.108, 0.241, ink);
  m.line(
    [
      [grab, 0, drop - 0.142],
      [grab, 0, drop - 0.375],
      [grab + 0.145, 0, drop - 0.487],
      [grab + 0.292, 0, drop - 0.382],
    ],
    0.071,
    iron,
  );
}
