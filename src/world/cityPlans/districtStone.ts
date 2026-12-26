import type { Graphics } from 'pixi.js';
import { drawIsoBox, drawWorldPoly } from '../../render/drawIso';
import { DetailPen } from '../../render/facadeDetails';
import { shade } from '../../render/palette';

export const ivory = 0xfff9ed,
  stone = 0xe1dacb,
  slate = 0x535f6b,
  bronze = 0x4c5551,
  glass = 0x324651;
const tau = Math.PI * 2;
type Point = [number, number, number];

/** Local survey coordinates. Cross sections are swept about the vertical axis,
 * with separate sun and shade facets, so the dome reads at street and atlas scale. */
export class Masonry {
  constructor(
    readonly g: Graphics,
    readonly x: number,
    readonly y: number,
    readonly z = 0,
    readonly alpha = 1,
    readonly sx = 1,
    readonly sy = 1,
    readonly sz = 1,
  ) {}
  frame(x: number, y: number, z: number, sx: number, sy = sx, sz = sx) {
    return new Masonry(
      this.g,
      this.x + x * this.sx,
      this.y + y * this.sy,
      this.z + z * this.sz,
      this.alpha,
      sx * this.sx,
      sy * this.sy,
      sz * this.sz,
    );
  }
  face(color: number, ...points: Point[]) {
    drawWorldPoly(
      this.g,
      points.map(([x, y, z]) => ({ x: this.x + x * this.sx, y: this.y + y * this.sy, z: this.z + z * this.sz })),
      color,
      this.alpha,
    );
  }
  box(x: number, y: number, w: number, d: number, z: number, h: number, color: number) {
    drawIsoBox(
      this.g,
      this.x + x * this.sx,
      this.y + y * this.sy,
      w * this.sx,
      d * this.sy,
      this.z + z * this.sz,
      h * this.sz,
      color,
      shade(color, 0.74),
      shade(color, 0.89),
      this.alpha,
    );
  }
  panel(x: number, y: number, z: number, w: number, east = false) {
    return new DetailPen(
      this.g,
      (u, v, o = 0.02) => ({
        x: this.x + (x + (east ? o : u)) * this.sx,
        y: this.y + (y + (east ? w - u : o)) * this.sy,
        z: this.z + (z + v) * this.sz,
      }),
      this.alpha,
      w,
    );
  }
  // An open change in radius is a cornice, a zero end radius is a finial.
  turn(x: number, y: number, z: number, profile: number[][], color: number, count = 24, yscale = 1) {
    const at = (a: number, h: number, r: number): Point => [x + Math.cos(a) * r, y + Math.sin(a) * r * yscale, z + h];
    for (let j = 1; j < profile.length; j++) {
      const [lo, r] = profile[j - 1],
        [hi, s] = profile[j];
      for (let i = 0; i < count; i++) {
        const a = (i * tau) / count,
          b = ((i + 1) * tau) / count,
          t = (a + b) / 2;
        const dot = (Math.cos(t) + Math.sin(t)) * 0.7071;
        if ((hi - lo) * dot + (r - s) * 0.65 < -0.03) continue;
        const k = 0.79 + 0.16 * Math.cos(t + 0.5) + (0.13 * Math.max(0, r - s)) / Math.hypot(hi - lo, r - s);
        this.face(shade(color, k), at(a, lo, r), at(b, lo, r), at(b, hi, s), at(a, hi, s));
      }
    }
    const [h, r] = profile.at(-1)!;
    if (r > 0.01) this.face(color, ...Array.from({ length: count }, (_, i) => at((i * tau) / count, h, r)));
  }
  cylinder(x: number, y: number, z: number, r: number, h: number, c: number, n = 12) {
    this.turn(
      x,
      y,
      z,
      [
        [0, r],
        [h, r],
      ],
      c,
      n,
    );
  }
  column(x: number, y: number, z: number, r: number, h: number, c = ivory) {
    this.cylinder(x, y, z, r * 1.35, h * 0.08, stone, 8);
    this.turn(
      x,
      y,
      z,
      [
        [0.075 * h, r],
        [h * 0.89, r * 0.87],
        [h * 0.94, r * 1.3],
        [h, r * 1.3],
      ],
      c,
      10,
    );
  }
  stairs(x: number, y: number, w: number, h: number, n: number, east = false) {
    for (let i = 0; i < n; i++) {
      const run = (n - i) * 0.22;
      this.box(x, y, east ? run : w, east ? w : run, (h * i) / n, h / n + 0.02, i % 2 ? stone : ivory);
    }
  }
  portico(x: number, y: number, z: number, w: number, h: number, n: number, east = false) {
    this.box(x, y, east ? 1.3 : w, east ? w : 1.3, z, 0.24, stone);
    for (let i = 0; i < n; i++) {
      const u = 0.34 + ((w - 0.68) * i) / (n - 1);
      this.column(x + (east ? 0.96 : u), y + (east ? u : 0.96), z + 0.24, 0.155, h - 0.24);
    }
    this.box(x - 0.12, y - 0.12, east ? 1.58 : w + 0.24, east ? w + 0.24 : 1.58, z + h, 0.26, ivory);
    const p = this.panel(x + (east ? 1.48 : 0), y + (east ? 0 : 1.48), z + h + 0.25, w, east);
    p.poly(
      [
        [-0.15, 0],
        [w / 2, w * 0.21],
        [w + 0.15, 0],
      ],
      ivory,
    );
    p.poly(
      [
        [0.28, 0.09],
        [w / 2, w * 0.175],
        [w - 0.28, 0.09],
      ],
      0xb1aa98,
    );
    for (let i = 1; i < 10; i++) p.rect((i * w) / 11, 0.11, w * 0.06, Math.min(i, 10 - i) * 0.088, stone);
  }
  windows(p: DetailPen, n: number, h: number, levels: number, base = 0, c = glass) {
    const step = p.w / n;
    for (let i = 0; i < n; i++)
      for (let f = 0; f < levels; f++) {
        const u = (i + 0.26) * step,
          v = base + f * h + h * 0.16;
        p.rect(u - 0.055, v - 0.08, step * 0.48 + 0.11, h * 0.72, 0xada997);
        p.rect(u, v, step * 0.48, h * 0.65, c);
        p.rect(u + 0.04, v + h * 0.32, step * 0.4, h * 0.24, 0x69808d);
        p.rect(u + step * 0.22, v, 0.043, h * 0.65, stone);
        p.rect(u - 0.09, v - 0.11, step * 0.48 + 0.18, 0.087, ivory);
      }
  }
  flag(x: number, y: number, z: number) {
    this.box(x, y, 0.055, 0.055, z, 2.65, 0x98968a);
    for (let i = 0; i < 13; i++)
      this.face(
        i % 2 ? ivory : 0xb62835,
        [x, y, z + 2.63 - i * 0.063],
        [x + 1.55, y + 0.16, z + 2.48 - i * 0.063],
        [x + 1.55, y + 0.16, z + 2.41 - i * 0.063],
        [x, y, z + 2.56 - i * 0.063],
      );
    this.box(x, y + 0.03, 0.72, 0.08, z + 2.17, 0.46, 0x1b3454);
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 3; j++)
        this.box(x + 0.08 + 0.15 * i, y + 0.12, 0.05, 0.025, z + 2.23 + 0.126 * j, 0.045, ivory);
  }
  block(x: number, y: number, w: number, d: number, z: number, h: number, floors: number, c = ivory) {
    this.box(x, y, w, d, z, h, c);
    this.windows(this.panel(x, y + d, z, w), Math.round(w * Math.max(1, this.sx / 1.95)), h / floors, floors);
    this.windows(this.panel(x + w, y, z, d, true), Math.round(d * Math.max(1, this.sy / 1.95)), h / floors, floors);
    this.box(x - 0.12, y - 0.12, w + 0.24, d + 0.24, z + h, 0.23, ivory);
    this.box(x + 0.15, y + 0.15, w - 0.3, d - 0.3, z + h + 0.23, 0.13, 0x9c9f99);
  }
  dome(x: number, y: number, z: number, r: number, color: number, stretch = 1) {
    const height = r * stretch;
    const profile = Array.from({ length: 10 }, (_, i) => [
      Math.sin((i * Math.PI) / 20) * height,
      Math.cos((i * Math.PI) / 20) * r,
    ]);
    profile.push([height, 0.04]);
    this.turn(x, y, z, profile, color, 32);
    for (let i = -3; i <= 11; i++) {
      const a = (i * tau) / 32;
      const rib = (j: number, b: number): Point => [
        x + Math.cos(b) * (profile[j][1] + 0.02),
        y + Math.sin(b) * (profile[j][1] + 0.02),
        z + profile[j][0],
      ];
      for (let j = 0; j < 9; j++)
        this.face(shade(color, 0.96), rib(j, a), rib(j + 1, a), rib(j + 1, a + 0.023), rib(j, a + 0.023));
    }
  }
}

export function capitol(m: Masonry) {
  // The center rotunda stands between the two legislative wings, long axis N–S.
  m.box(-0.4, -0.4, 11.8, 22.8, 0, 0.51, stone);
  for (const y of [0, 15.4]) {
    m.block(0.2, y, 10.3, 6.6, 0.48, 4.1, 2);
    m.box(1.2, y + 0.5, 8.3, 5.6, 4.95, 0.32, ivory);
    m.box(2.3, y + 1.15, 6.1, 4.3, 5.27, 0.14, slate);
    for (let i = 0; i < 10; i++) m.box(2.5 + i * 0.6, y + 1.25, 0.44, 4.1, 5.41, 0.04, 0x91a194);
    m.portico(10.46, y + 0.55, 0.48, 5.5, 3.55, 8, true);
    m.stairs(11.72, y + 0.54, 5.55, 0.73, 5, true);
    m.flag(8.5, y + 3, 5.4);
  }
  m.block(1.4, 6.5, 8.1, 9, 0.43, 4.35, 2);
  m.block(0.5, 7.6, 10.1, 6.8, 0.55, 5.34, 3);
  m.portico(10.52, 7.51, 0.63, 6.98, 4.7, 8, true);
  m.stairs(11.79, 7.4, 7, 0.94, 6, true);

  m.box(2.5, 8, 6, 6, 6.18, 0.5, ivory);
  // Keep the drum circular even though the main wings run on the long axis.
  const x = 5.5,
    y = 11;
  const dx = 10.28 / (3.8 * m.sx),
    dy = 10.28 / (3.8 * m.sy),
    dz = 1;
  m = m.frame(x * (1 - dx), y * (1 - dy), 6.6 * (1 - dz), dx, dy, dz);
  m.turn(
    x,
    y,
    6.6,
    [
      [0, 3.75],
      [0.28, 3.8],
      [0.32, 3.51],
      [0.69, 3.51],
      [0.75, 3.7],
      [0.92, 3.7],
    ],
    ivory,
    32,
  );
  m.cylinder(x, y, 7.5, 2.99, 2.85, 0x8d908e, 32);
  for (let i = -4; i <= 12; i++) {
    const a = (i * tau) / 32,
      u = Math.cos(a),
      v = Math.sin(a);
    m.cylinder(x + u * 3.08, y + v * 3.08, 7.85, 0.14, 1.72, glass, 6);
    m.column(x + Math.cos(a + 0.095) * 3.36, y + Math.sin(a + 0.095) * 3.36, 7.47, 0.137, 2.84);
  }
  m.turn(
    x,
    y,
    10.28,
    [
      [0, 3.62],
      [0.26, 3.68],
      [0.32, 3.21],
      [0.94, 3.21],
      [1, 3.39],
      [1.25, 3.39],
      [1.36, 3.12],
    ],
    ivory,
    32,
  );
  for (let i = -4; i <= 12; i++) {
    const a = (i * tau) / 32;
    m.cylinder(x + 3.2 * Math.cos(a), y + 3.2 * Math.sin(a), 10.7, 0.11, 0.42, slate, 6);
  }
  m.dome(x, y, 11.6, 3.12, ivory, 1.46);
  m.turn(
    x,
    y,
    16,
    [
      [0, 0.87],
      [0.18, 0.96],
      [0.35, 0.7],
      [1.43, 0.7],
      [1.56, 0.85],
      [1.88, 0.55],
    ],
    ivory,
    16,
  );
  for (let i = -2; i <= 6; i++)
    m.cylinder(x + 0.68 * Math.cos((i * tau) / 16), y + 0.68 * Math.sin((i * tau) / 16), 16.4, 0.07, 0.92, slate, 6);
  m.turn(
    x,
    y,
    17.88,
    [
      [0, 0.33],
      [0.24, 0.26],
      [0.36, 0.33],
      [1.29, 0.17],
      [1.4, 0.26],
      [1.65, 0.1],
      [1.95, 0.04],
    ],
    bronze,
    9,
  );
}

export function memorial(m: Masonry) {
  m.stairs(8.25, 0.1, 7.8, 1.27, 15, true);
  m.box(-0.4, -0.4, 8.8, 8.8, 0, 0.58, stone);
  m.box(-0.16, -0.16, 8.32, 8.32, 0.58, 0.47, ivory);
  m.box(0.88, 0.88, 6.24, 6.24, 1, 3.52, 0x9c9487);
  m.panel(7.15, 2.41, 1.07, 3.18, true).rect(0, 0, 3.18, 3, 0x504e46);
  for (let i = 0; i < 8; i++) m.column(0.24 + (i * 7.54) / 7, 7.78, 1.04, 0.21, 3.75);
  for (let i = 0; i < 11; i++) m.column(7.78, 0.24 + (i * 7.54) / 11, 1.04, 0.21, 3.75);
  m.box(-0.18, -0.18, 8.36, 8.36, 4.79, 0.42, ivory);
  m.box(0.12, 0.12, 7.76, 7.76, 5.21, 0.58, stone);
  for (let i = 0; i < 16; i++) m.box(0.16 + i * 0.48, 7.88, 0.27, 0.02, 5.34, 0.32, 0xb4aa97);
  m.box(-0.02, -0.02, 8.04, 8.04, 5.79, 0.22, ivory);
  m.box(0.41, 0.41, 7.18, 7.18, 6.01, 0.25, 0xbfc0b5);
}

export function obelisk(m: Masonry) {
  const ring = (r: number, z: number): Point[] => [
    [1.5 - r, 1.5 - r, z],
    [1.5 + r, 1.5 - r, z],
    [1.5 + r, 1.5 + r, z],
    [1.5 - r, 1.5 + r, z],
  ];
  m.box(-0.5, -0.5, 4, 4, 0, 0.36, stone);
  const sections = [
    [0.36, 1.48],
    [7.3, 1.31],
    [8.45, 1.28],
    [24.7, 0.93],
    [27.35, 0],
  ];
  for (let i = 1; i < sections.length; i++) {
    const [lo, r] = sections[i - 1],
      [hi, s] = sections[i],
      a = ring(r, lo),
      b = ring(s, hi);
    m.face([0, 0xbbb4a3, 0xa59a89, 0xc4bcaf, 0xaea493][i], a[2], a[3], b[3], b[2]);
    m.face([0, 0xf9edcf, 0xe3d6bf, 0xfff6dc, 0xf9eed2][i], a[1], a[2], b[2], b[1]);
  }
  for (let i = 0; i < 2; i++)
    for (const u of [0.49, 1.19])
      m.panel(i ? 2.45 : 0.56, i ? 0.56 : 2.45, 23.81, 1.88, !!i).rect(u, 0, 0.18, 0.24, slate);
}
