import { Masonry as Stone, glass, ivory, stone } from './districtStone';
import type { DetailPen } from '../../render/facadeDetails';
import { shade } from '../../render/palette';

export const copper = 0x649785;
export const rock = 0xcdb991;
export const trim = 0xe9dcc0;

// All coordinates here are metres in the building's local frame.
export function hip(m: Stone, w: number, d: number, z: number, h: number, c = copper, cap = 0.28) {
  const a = (Math.min(w, d) * (1 - cap)) / 2;
  m.face(shade(c, 0.85), [0, 0, z], [w, 0, z], [w - a, a, z + h], [a, a, z + h]);
  m.face(shade(c, 0.72), [0, 0, z], [a, a, z + h], [a, d - a, z + h], [0, d, z]);
  m.face(shade(c, 0.68), [0, d, z], [a, d - a, z + h], [w - a, d - a, z + h], [w, d, z]);
  m.face(c, [w, 0, z], [w, d, z], [w - a, d - a, z + h], [w - a, a, z + h]);
  if (cap) m.face(shade(c, 1.16), [a, a, z + h], [w - a, a, z + h], [w - a, d - a, z + h], [a, d - a, z + h]);
}

function lancet(p: DetailPen, x: number, v: number, w: number, h: number, detail = true) {
  const arch = (r: number, b: number, c: number) =>
    p.poly(
      [
        [x - r, v],
        [x - r, v + b * 0.74],
        [x - r * 0.69, v + b * 0.86],
        [x, v + b],
        [x + r * 0.69, v + b * 0.86],
        [x + r, v + b * 0.74],
        [x + r, v],
      ],
      c,
    );
  arch(w * 0.64, h * 1.06, trim);
  arch(w * 0.5, h, 0x27383d);
  if (detail) {
    p.rect(x - w * 0.426, v + 0.14, w * 0.85, h * 0.58, 0x586361);
    p.rect(x - 0.062, v, 0.124, h * 0.89, stone);
    p.rect(x - w * 0.5, v + h * 0.58, w, 0.12, stone);
    p.rect(x - w * 0.69, v - 0.14, 1.38 * w, 0.17, trim);
  }
}
export function gothic(m: Stone, w: number, d: number, eave: number, h: number, far: boolean, c = rock, roof = copper) {
  m.box(0, 0, w, d, 0, eave, c);
  m.box(-0.22, -0.22, w + 0.44, d + 0.44, eave - 0.65, 0.65, trim);
  hip(m, w, d, eave, h - eave, roof);
  const rows = Math.max(1, Math.round(eave / 5.35)),
    step = (eave - 1) / rows;
  for (const p of [m.panel(0, d, 0, w), m.panel(w, 0, 0, d, true)]) {
    const n = Math.max(2, Math.floor(p.w / 4.4)),
      bay = p.w / n;
    p.rect(0, 0, p.w, 1.28, 0x9a886d);
    for (let i = 0; i < n; i++) {
      const x = (i + 0.5) * bay;
      for (let j = 0; j < rows; j++) {
        if (far) p.rect(x - 0.87, 1.8 + j * step, 1.72, step * 0.64, 0x435154);
        else lancet(p, x, 1.68 + j * step, bay * 0.48, step * 0.72);
      }
      if (!(i % 2)) {
        p.box(i * bay - 0.28, 0, 0, 0.65, 0.47, eave + 0.28, trim);
        p.poly(
          [
            [i * bay - 0.35, eave],
            [i * bay, eave + 1.85],
            [i * bay + 0.35, eave],
          ],
          rock,
        );
        if (!far) {
          p.poly(
            [
              [x - 1, eave + 1.45],
              [x, eave + 4.18],
              [x + 1, eave + 1.45],
            ],
            trim,
            -1,
          );
          p.rect(x - 0.45, eave + 1.45, 0.9, 1.32, glass, -0.99);
        }
      }
    }
    for (let i = 1; i < rows; i++) p.rect(0, 1 + i * step, p.w, 0.17, trim);
  }
}

function pinnacle(m: Stone, x: number, y: number, z: number, r: number, h: number, c = copper) {
  m.turn(
    x,
    y,
    z,
    [
      [0, r],
      [0.48 * h, r],
      [0.54 * h, 1.18 * r],
      [0.55 * h, r],
      [h, 0.035],
    ],
    c,
    6,
  );
}
function keep(m: Stone, w: number, d: number, h: number, far: boolean) {
  const z = h * 0.69;
  gothic(m, w, d, z, h - 1.5, far, rock);
  for (const x of [0.55, w - 0.55])
    for (const y of [0.55, d - 0.55]) {
      m.box(x - 0.48, y - 0.48, 0.96, 0.96, 0, z + 2, trim);
      pinnacle(m, x, y, z + 1, 0.66, 5);
    }
  m.cylinder(w / 2, d / 2, h - 1.5, 0.09, 1.5, 0xb59250, 6);
}
export function parliament(m: Stone, site: 'centre' | 'east' | 'west', w: number, d: number, h: number, far: boolean) {
  const f = (x: number, y: number) => m.frame(x, y, 0, 1);
  if (site === 'centre') {
    // Two projecting end pavilions, a recessed entrance and paired turrets.
    gothic(f(0, 0), w, 24, 26, 38, far);
    gothic(f(14, 17), w - 28, 37, 28, 37, far);
    for (const x of [43, 62, 81, 100]) keep(f(x, 29), 8, 12, 42, far);
    gothic(f(0, 4), 30, d - 4, 26, 38, far);
    gothic(f(23, 50), w - 46, d - 6 - 50, 27, 37, far);
    for (const x of [0, 29, 109]) keep(f(x, d - 14), 12, 14, x === 0 ? h : 39, far);
    gothic(f(w - 29, 0), 29, d, 26, 39, far);
    keep(f(w - 12, d - 14), 12, 14, h, far);
    gothic(f(64, d - 11), 25, 12, 24, 32, far);
    for (const x of [58, 84]) keep(f(x, d - 10), 9, 15, 34, far);
  } else {
    // West Block's glazed courtyard and the Mackenzie Tower.
    gothic(m, w, 22, 22, 31, far);
    gothic(f(0, 8), 23, d - 8, 23, 34, far);
    if (site === 'west') {
      const court = f(20, 21);
      court.box(0, 0, w - 40, d - 40, 0, 18, 0x839898);
      hip(court, w - 40, d - 40, 18, 9, 0xaecdc9, 0.08);
      for (let i = 4; i < w - 40; i += 4)
        court.face(0xd7e8df, [i, d - 40, 18], [i + 0.4, d - 40, 18], [w / 2 - 19, d / 2 - 20, 27]);
      gothic(f(12, d - 23), w - 25, 23, 21, 33, far);
    }
    gothic(f(w - 22, 5), 22, d - 5, 22, 33, far);
    keep(f(0, d - 14), 14, 14, 39, far);
    keep(f(w - 17, d - 18), 17, 18, h, far);
    if (site === 'east') keep(f(2, 2), 14, 15, 41, far);
  }
}
function maple(m: Stone, x: number, y: number, z: number) {
  m.cylinder(x, y, z, 0.083, 5.5, 0xb1a275, 7);
  const p = m.panel(x, y, z + 2.2, 6);
  const red = 0xcf2630;
  p.rect(0, 0, 6, 3, red);
  p.rect(1.5, 0, 3, 3, ivory);
  const leaf = [
    [3, 0.3],
    [3, 1],
    [2.29, 0.82],
    [2.38, 1.08],
    [1.83, 1.59],
    [2.03, 1.71],
    [1.97, 2],
    [2.54, 1.77],
    [2.38, 2.41],
    [2.7, 2.22],
    [3, 2.83],
  ];
  p.poly(
    [
      ...leaf,
      ...leaf
        .slice(0, -1)
        .reverse()
        .map(([x, v]) => [6 - x, v]),
    ],
    red,
  );
}
function clock(p: DetailPen) {
  const disc = (r: number, c: number) =>
    p.poly(
      Array.from({ length: 48 }, (_, i) => [
        p.w / 2 + r * Math.cos((i * Math.PI) / 24),
        r * Math.sin((i * Math.PI) / 24),
      ]),
      c,
    );
  const a = p.w / 2;
  disc(3.02, trim);
  disc(2.64, 0x47413a);
  disc(2.39, 0xfff5d0);
  for (let i = 0; i < 60; i++) {
    const cos = Math.cos((i * Math.PI) / 30),
      sin = Math.sin((i * Math.PI) / 30);
    const r = i % 5 ? 2.17 : 1.83,
      k = i % 5 ? 0.022 : 0.082;
    p.poly(
      [
        [a + r * cos + k * sin, r * sin - k * cos],
        [a + 2.3 * cos + k * sin, 2.3 * sin - k * cos],
        [a + 2.3 * cos - k * sin, 2.3 * sin + k * cos],
        [a + r * cos - k * sin, r * sin + k * cos],
      ],
      0x252d2e,
    );
  }
  p.poly(
    [
      [a - 0.19, -0.07],
      [a - 1.27, 0.92],
      [a + 0.14, 0.16],
      [a + 1.68, 1.04],
      [a + 0.1, -0.13],
    ],
    0x222326,
  );
  disc(0.13, 0xcc9833);
}
export function peace(m: Stone, w: number, d: number, h: number) {
  const a = w,
    b = (d - w) / 2;
  gothic(m, w, d, 12, 16, false);
  const entrance = m.panel(0, d, 0, w);
  lancet(entrance, w / 2, 0.04, 6.8, 10.2, false);
  entrance.rect(w / 2 - 2.85, 0, 5.7, 5.6, 0x212624);
  m = m.frame(0, b, 0, 1);
  m.box(0, 0, a, a, 11, 57, rock);
  for (const p of [m.panel(0, a, 0, a), m.panel(a, 0, 0, a, true)]) {
    lancet(p, a / 2, 12, 5, 11);
    for (let i = 0; i < 5; i++) {
      const x = 2.48 + i * 1.81;
      lancet(p, x, 25, 1.1, 14);
      lancet(p, x, 42, 1.2, 11);
      for (let j = 0; j < 8; j++) p.rect(x - 0.5, 42.4 + j, 1, 0.16, 0x7f7462);
    }
    for (const y of [16.3, 28, 32, 36, 46, 52]) for (const x of [0.83, a - 1.14]) p.rect(x, y, 0.35, 0.4, trim);
    p.rect(0, 54, a, 1.3, trim);
    for (let k = 0; k < 12; k++) p.rect(0.2 + k, 66, 0.54, 2, trim);
  }
  clock(m.panel(0, a, 60, a));
  clock(m.panel(a, 0, 60, a, true));
  for (const p of [m.panel(0, a, 0, a), m.panel(a, 0, 0, a, true)])
    for (const z of [12, 23, 40, 54, 65, 68]) p.box(-0.32, 0, z, a + 0.64, 0.34, 0.54, trim);
  hip(m, w, w, 68, h - 68, copper, 0.055);
  for (const x of [0.25, w - 0.25])
    for (const y of [0.25, w - 0.25]) {
      m.box(x - 0.5, y - 0.5, 1, 1, 0, 69, trim);
      pinnacle(m, x, y, 66, 0.94, 9.8);
    }
  maple(m, a / 2, a / 2, h);
}
export function library(m: Stone, w: number, d: number, h: number, far: boolean) {
  const x = w / 2,
    y = d / 2;
  m.turn(
    x,
    y,
    0,
    [
      [0, 17],
      [21, 17],
      [22, 18],
      [23, 17],
    ],
    rock,
    16,
    1.09,
  );
  m.turn(
    x,
    y,
    23,
    [
      [0, 18.5],
      [9, 12],
      [10, 12.6],
      [18, 6.3],
      [19, 7.2],
      [26, 2],
      [28, 2],
      [h - 23, 0],
    ],
    copper,
    16,
    1.09,
  );
  for (let i = 10; i >= -2; i--) {
    const a = (i * Math.PI) / 8,
      dx = Math.cos(a),
      dy = Math.sin(a) * 1.09;
    if (dx + dy < -0.1) continue;
    const u = x + 16.8 * dx,
      v = y + 16.8 * dy;
    m.cylinder(u, v, 0, 2.3, 19, rock, 8);
    if (!far)
      for (const p of [m.panel(u - 2.1, v + 1.8, 1, 4.2), m.panel(u + 1.8, v - 2.1, 1, 4.2, true)])
        lancet(p, 2.1, 2, 2.25, 14);
    pinnacle(m, u, v, 17, 2.35, 13);
    m.turn(
      x + 11.7 * dx,
      y + 11.7 * dy,
      31,
      [
        [0, 1.24],
        [2.8, 1.22],
        [7, 0],
      ],
      copper,
      8,
    );
  }
}
