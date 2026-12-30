import type { Graphics } from 'pixi.js';
import type { Town } from '../../world/town';
import { Masonry } from '../../world/cityPlans/districtStone';
import { drawGroundPoly, drawWorldPoly } from '../drawIso';
import { shade } from '../palette';
import type { EstateDesign } from './residences';

import { distanceToGround } from '../../world/estateGround';
import { Rng } from '../../game/rng';

const tau = 2 * Math.PI;
const ivory = 0xffedcb;
const patina = 0x43867f;

export class Gardens {
  readonly paths: [number, number, number][] = [];
  readonly grass: number;
  readonly foliage: number;
  readonly pave: number;
  readonly water: number;
  readonly dry: boolean;

  constructor(
    readonly m: Masonry,
    readonly p: EstateDesign,
    readonly snow: boolean,
    readonly fall: boolean,
  ) {
    this.dry = p.garden === 'cloister' || p.form === 'pueblo' || p.form === 'hacienda';
    this.grass = snow
      ? 0xd6e1e2
      : this.dry
        ? 0xc9915a
        : fall
          ? 0x9b994f
          : p.garden === 'cascade'
            ? 0x788248
            : 0x74964a;
    this.foliage = snow ? 0x729283 : this.dry ? 0x64733d : p.garden === 'cascade' ? 0x365e3f : 0x38613c;
    this.pave = snow
      ? 0xb5c1c7
      : this.dry
        ? 0xd59966
        : p.garden === 'cascade'
          ? 0xb19a7d
          : p.garden === 'lagoon'
            ? 0xf2d7a2
            : 0xcabb95;
    this.water = snow
      ? 0x9cbdc9
      : p.garden === 'lagoon' || this.dry
        ? 0x36b5b4
        : p.garden === 'cascade'
          ? 0x447e7b
          : 0x528e9c;
  }

  rect(x: number, y: number, w: number, d: number, c: number, alpha = 1) {
    drawGroundPoly(this.m.g, this.m.x + x, this.m.y + y, w, d, c, alpha);
  }
  oval(x: number, y: number, w: number, d: number, c: number, n = 24, rough = 0, z = 0) {
    const { m } = this;
    drawWorldPoly(
      m.g,
      Array.from({ length: n }, (_, i) => {
        const t = (tau * i) / n,
          k = 1 + rough * (Math.sin(3 * t + x * 0.7) + 0.73 * Math.sin(5 * t + y));
        return { x: m.x + x + w * k * Math.cos(t), y: m.y + y + d * k * Math.sin(t), z };
      }),
      c,
    );
  }
  path(x: number, y: number, w: number, d: number) {
    this.rect(x - 0.15, y - 0.15, w + 0.3, d + 0.3, shade(this.pave, 0.68));
    this.rect(x - 0.07, y - 0.07, w + 0.14, d + 0.14, shade(this.pave, 1.26));
    this.rect(x, y, w, d, this.pave);
    for (let i = 0.94; i < Math.max(w, d); i += 1.07)
      if (w > d) this.rect(x + i, y, 0.037, d, 0x634c34, 0.34);
      else this.rect(x, y + i, w, 0.037, 0x634c34, 0.34);
  }

  // Low planting lives on the ground layer. Canopy trees are submitted by
  // the existing grove pass so they give way to the player and cast shadows.
  bush(x: number, y: number, r: number, flowers = false) {
    const top = this.snow ? 0xe6eff0 : this.fall && !this.dry ? 0xc5863c : shade(this.foliage, 1.42);
    this.oval(x - 0.16, y + 0.1, r * 1.24, r * 0.95, shade(this.foliage, 0.57), 9);
    this.oval(x, y, r, r * 0.86, this.foliage, 10, 0.08);
    this.oval(x + 0.06, y - 0.02, r * 0.72, r * 0.65, top, 8, 0.1, r * 0.43);
    if (flowers && !this.snow)
      for (let j = 0; j < 4; j++) {
        this.oval(
          x + Math.cos(1.8 * j) * r * 0.52,
          y + Math.sin(1.8 * j) * r * 0.58,
          r * 0.28,
          r * 0.25,
          j === 2 ? ivory : this.p.bloom,
          6,
          0,
          r * 0.57,
        );
      }
  }
  agave(x: number, y: number, r: number) {
    this.oval(x, y, r, r * 0.74, shade(this.pave, 0.59), 9);
    for (let k = 0; k < 9; k++) {
      const t = (tau * k) / 9;
      this.m.face(
        [0x3c6d60, 0x82a375, 0x688a63][k % 3],
        [x - 0.12, y, 0.02],
        [x + r * Math.cos(t), y + r * Math.sin(t), r * (k % 2 ? 0.54 : 0.98)],
        [x + 0.11, y + 0.12, 0],
      );
    }
  }
  rock(x: number, y: number, r: number) {
    const stone = this.snow ? 0xb7c1c2 : this.dry ? 0xad5c37 : 0x888377;
    this.oval(x - 0.18, y + 0.1, r * 1.11, r * 0.95, shade(stone, 0.57), 7, 0.07);
    this.m.turn(
      x,
      y,
      0,
      [
        [0, r],
        [0.4 * r, r * 0.8],
        [0.72 * r, r * 0.38],
      ],
      stone,
      7,
      0.83,
    );
    if (this.snow) this.oval(x, y, r * 0.7, r * 0.51, 0xf2fafb, 7, 0.12, r * 0.66);
  }
  // The forecourt water is shallow decorative paving, like the old rills.
  fountain(x: number, y: number, r: number) {
    const m = this.m,
      band = this.dry ? 0x31717a : 0xaca17e;
    const bowl = this.dry ? 0xf1bb72 : 0xf8e3b5;
    this.oval(x - 0.25, y + 0.07, r * 1.16, r * 1.12, shade(this.pave, 0.55), 32);
    m.turn(
      x,
      y,
      0,
      [
        [0, r],
        [0.16, r + 0.12],
        [0.26, r],
        [0.45, r],
        [0.51, r + 0.07],
      ],
      bowl,
      24,
    );
    m.turn(
      x,
      y,
      0.52,
      [
        [0, r - 0.09],
        [0.01, r - 0.09],
      ],
      band,
      24,
    );
    this.oval(x, y, r - 0.23, r - 0.23, this.water, 32, 0, 0.55);
    this.oval(x, y, r * 0.65, r * 0.65, shade(this.water, 1.14), 32, 0, 0.56);
    m.turn(
      x,
      y,
      0.56,
      [
        [0, 0.47],
        [0.16, 0.52],
        [0.26, 0.38],
        [0.79, 0.21],
        [0.89, 0.38],
        [1.09, 1],
        [1.22, 1],
      ],
      bowl,
      16,
    );
    this.oval(x, y, 0.86, 0.86, this.water, 18, 0, 1.8);
    m.turn(
      x,
      y,
      1.81,
      [
        [0, 0.22],
        [0.5, 0.14],
        [0.66, 0.52],
        [0.75, 0.53],
      ],
      band,
      16,
    );
    m.cylinder(x, y, 2.56, 0.105, 0.21, 0xe5bd6f, 10);
    if (this.snow) return;
    for (let i = 0; i < 7; i++) {
      const a = (tau * i) / 7;
      const at = (t: number, dx: number): [number, number, number] => [
        x + Math.cos(a) * t * r * 0.78 + dx,
        y + Math.sin(a) * t * r * 0.78,
        2.7 + 2.35 * t - 4.43 * t * t,
      ];
      for (let k = 0; k < 9; k++) {
        const u = k / 9,
          v = (k + 1) / 9;
        m.face(0xe1fcff, at(u, 0), at(v, 0), at(v, 0.049), at(u, 0.049));
      }
      this.oval(x + Math.cos(a) * r * 0.78, y + Math.sin(a) * r * 0.78, 0.14, 0.1, 0xd5fdff, 7, 0, 0.6);
    }
  }

  pool(x: number, y: number, w: number, d: number) {
    this.path(x - 1, y - 0.81, w + 2, d + 2);
    this.rect(x - 0.36, y - 0.36, w + 0.72, d + 0.72, ivory);
    this.rect(x - 0.14, y - 0.14, w + 0.28, d + 0.28, 0x426166);
    this.rect(x, y, w, d, this.water);
    this.rect(x + 0.34, y + 0.34, w - 0.68, d - 0.68, shade(this.water, 1.17));
    for (let i = 0; i < 5; i++)
      this.rect(x + 0.12 + 0.17 * i, y + 0.27 + i * 0.22, 0.15, d - 0.54 - 0.44 * i, 0xb0eeee, 0.67);
    for (let i = 1; i <= 18; i++)
      this.rect(
        x + 1.23 + (w - 2.35) * (0.5 + 0.5 * Math.cos(i * 8)),
        y + (0.5 + 0.4 * Math.sin(i * 7)) * d,
        0.35 + 0.27 * (i % 3),
        0.058,
        0xffffff,
        0.66,
      );
    for (let i = 0; i < 3; i++) {
      const u = x + w * 0.28 + i * 2.25;
      this.m.box(u, y + d + 0.32, 1.44, 0.54, 0, 0.105, ivory);
      this.m.box(u + 1.06, y + d + 0.36, 0.34, 0.46, 0.105, 0.11, this.p.bloom);
    }
    const u = x + w - 1,
      y0 = y + d + 0.5;
    this.m.cylinder(u, y0, 0, 0.047, 1.34, 0x9a663e, 6);
    for (let i = 0; i < 10; i++) {
      const at = (j: number): [number, number, number] => [
        u + Math.cos((j * tau) / 10),
        y0 + Math.sin((j * tau) / 10),
        1.39,
      ];
      this.m.face(i % 2 ? ivory : this.p.bloom, [u, y0, 1.87], at(i), at(i + 1));
    }
  }

  // A spring spills through three stone shelves into the lower pond.
  spring(x: number, y: number, w: number, d: number) {
    for (const [scale, c] of [
      [1.13, shade(this.foliage, 0.8)],
      [1.05, 0x978c71],
      [1, 0x375f58],
      [0.93, this.water],
      [0.69, shade(this.water, 1.2)],
    ])
      this.oval(x, y, w * scale, d * scale, c, 44, 0.088);
    for (let j = 1; j < 17; j++)
      this.rect(x + w * 0.6 * Math.cos(j * 1.4), y + d * 0.57 * Math.sin(j * 1.7), 0.64, 0.054, 0xcae9e4, 0.72);
    for (let j = 0; j < 18; j++) {
      const a = (j * tau) / 18;
      const u = x + Math.cos(a) * w,
        v = y + Math.sin(a) * d;
      if (j % 3 === 0) this.bush(u, v, 0.57, j % 2 === 0);
      else this.rock(u, v, 0.21 + 0.36 * (0.5 + 0.5 * Math.cos(j * 11)));
    }
    const u = x - w * 0.52,
      v = y - d * 0.41;
    for (let j = 2; j >= 0; j--) {
      const s = u - 0.39 * j,
        t = v - 0.42 * j,
        z = j * 0.34;
      this.rock(s - 0.84, t, 1 + 0.17 * j);
      this.rock(s + 0.92, t, 0.67 + 0.24 * j);
      this.m.box(s - 0.66, t - 0.39, 1.67, 0.72, 0, z + 0.39, 0x6e7067);
      this.m.box(s - 0.52, t - 0.4, 1.19, 0.79, z + 0.36, 0.13, this.water);
      for (const q of [-0.43, -0.18, 0.08, 0.39])
        this.m.face(
          this.snow ? 0xe9eff4 : q < 0 ? 0xbfecec : 0xe2fffd,
          [s + q, t + 0.4, z + 0.48],
          [s + q + 0.23, t + 0.4, z + 0.48],
          [s + q + 0.43, t + 0.85, z + 0.02],
          [s + q + 0.19, t + 0.85, z + 0.02],
        );
    }
  }
  roseBed(x: number, y: number, w: number, d: number) {
    this.rect(x - 0.16, y - 0.16, w + 0.32, d + 0.32, shade(this.pave, 1.17));
    this.rect(x, y, w, d, shade(this.grass, 0.9));
    for (const u of [x, x + w - 0.26]) this.m.box(u, y, 0.26, d, 0, 0.29, this.foliage);
    for (const v of [y, y + d - 0.26]) this.m.box(x, v, w, 0.26, 0, 0.29, this.foliage);
    const n = Math.floor(w / 1.14);
    for (let i = 0; i < n; i++)
      for (const v of [y + 0.83, y + d - 0.88]) {
        this.bush(x + 0.74 + (i * (w - 1.48)) / Math.max(1, n - 1), v, 0.42, true);
      }
    this.oval(x + w / 2, y + d / 2, w * 0.32, d * 0.22, this.foliage, 18);
    this.oval(x + w / 2, y + d / 2, w * 0.28, d * 0.17, shade(this.grass, 1.22), 18);
    this.bush(x + w / 2, y + d / 2, 0.74, true);
  }

  court(x: number, y: number) {
    this.rect(x - 0.34, y - 0.34, 16.68, 7.68, 0xc4a785);
    this.rect(x, y, 16, 7, this.snow ? 0xe2ebe8 : 0x4d8369);
    this.rect(x + 1, y + 0.8, 14, 5.4, this.snow ? 0xc2d5db : 0x387a6a);
    for (const k of [1, 4.46, 11.54, 15]) this.rect(x + k, y + 0.8, 0.07, 5.4, ivory);
    for (const k of [0.8, 1.37, 5.63, 6.2]) this.rect(x + 1, y + k, 14, 0.075, ivory);
    this.rect(x + 4.46, y + 3.5, 7.08, 0.065, ivory);
    this.m.box(x + 7.94, y + 0.45, 0.086, 6.1, 0, 0.49, 0x253f3c);
    this.m.box(x + 7.94, y + 0.45, 0.09, 6.1, 0.49, 0.062, ivory);
  }

  trellis(x: number, y: number, w: number) {
    const { m, p } = this;
    const wood = this.dry ? 0x865132 : p.frame;
    this.path(x, y, w, 2.24);
    this.rect(x - 0.3, y + 0.32, w, 2.2, 0x413225, 0.39);
    for (let j = 0; j < 4; j++) {
      const u = x + 0.14 + (j * (w - 0.29)) / 3;
      for (const v of [y + 0.06, y + 1.96]) {
        m.box(u - 0.1, v, 0.29, 0.31, 0, 0.45, p.trim);
        m.box(u - 0.035, v + 0.055, 0.16, 0.18, 0.45, 1.73, wood);
      }
    }
    for (const v of [y + 0.15, y + 2.02]) m.box(x - 0.06, v, w + 0.16, 0.14, 2.14, 0.17, wood);
    for (let j = 0; j < 14; j++) {
      const u = x + (j * w) / 13;
      m.box(u - 0.06, y - 0.15, 0.115, 2.62, 2.29, 0.12, this.snow ? ivory : shade(wood, 1.36));
      if (j % 4 !== 2) {
        this.oval(u, y + 0.14, 0.5, 0.42, this.foliage, 8, 0.14, 2.48);
        this.oval(u, y + 0.21, 0.23, 0.2, j % 2 === 1 ? p.bloom : shade(this.foliage, 1.36), 8, 0, 2.56);
      }
    }
  }
}

type Point = [number, number];
type Site = NonNullable<Town['estatePlan']>;

// Use quadratic bends with shared tangents. Offset both sides from the
// same samples so the gravel, edging and curb follow the same curve.
function walk(a: Gardens, width: number, points: Point[]) {
  const path: Point[] = [points[0]];
  for (let i = 1; i < points.length - 1; i++) {
    const [x, y] = path[path.length - 1],
      [u, v] = points[i],
      [fx, fy] = points[i + 1];
    const endX = i === points.length - 2 ? fx : (u + fx) / 2;
    const endY = i === points.length - 2 ? fy : (v + fy) / 2;
    for (let j = 1; j <= 8; j++) {
      const t = j / 8,
        s = 1 - t;
      path.push([x * s * s + 2 * u * t * s + t * t * endX, y * s * s + 2 * v * t * s + t * t * endY]);
    }
  }
  ribbon(a, width, path, false);
}
function ribbon(a: Gardens, width: number, path: Point[], motor: boolean) {
  const { m, pave } = a;
  for (const [x, y] of path) a.paths.push([x, y, width * 0.5]);
  const normals = path.map((_, i) => {
    const b = path[Math.max(0, i - 1)],
      c = path[Math.min(i + 1, path.length - 1)];
    const dx = c[0] - b[0],
      dy = c[1] - b[1],
      len = Math.hypot(dx, dy) || 1;
    return [dy / len, -dx / len];
  });
  function band(r: number, color: number) {
    const side = (sign: number) =>
      path.map(([u, v], i) => ({
        x: m.x + u + sign * r * normals[i][0],
        y: m.y + v + sign * r * normals[i][1],
        z: 0,
      }));
    drawWorldPoly(m.g, [...side(1), ...side(-1).reverse()], color);
  }
  band(width / 2 + 0.17, shade(pave, 0.63));
  band(width / 2 + 0.09, shade(pave, 1.28));
  band(width / 2, motor ? shade(pave, 0.9) : pave);
}

function plaza(a: Gardens, x: number, y: number, rx: number, ry: number, rough = 0) {
  for (const [s, color] of [
    [1.04, shade(a.pave, 0.62)],
    [1.01, ivory],
    [0.97, a.pave],
  ])
    a.oval(x, y, rx * s, ry * s, color, 48, rough);
  // Stone compass inlay or a river-stone border in the drive itself.
  if (a.p.garden === 'cascade' || a.p.garden === 'sound') {
    for (let j = 0; j < 32; j++) {
      const t = (j * tau) / 32;
      if (Math.abs(Math.sin(t)) < 0.52)
        a.oval(x + 0.8 * rx * Math.cos(t), y + 0.77 * ry * Math.sin(t), 0.24, 0.24, shade(a.pave, 1.22), 8);
    }
    return;
  }
  const radius = Math.min(rx, ry) * 0.75;
  a.oval(x, y, radius, radius, shade(a.pave, 0.68), 24);
  a.oval(x, y, radius - 0.08, radius - 0.08, ivory, 24);
  a.oval(x, y, radius - 0.21, radius - 0.21, shade(a.pave, 1.12), 24);
  for (let i = 0; i < 8; i++) {
    const pt = (angle: number, r: number): [number, number, number] => [
      x + Math.cos(angle) * r,
      y + Math.sin(angle) * r,
      0,
    ];
    const t = (i * tau) / 8;
    const tip = pt(t, radius * (i % 2 ? 0.51 : 0.87));
    a.m.face(a.dry ? patina : a.p.frame, [x, y, 0], tip, pt(t + tau / 16, radius * 0.29));
    a.m.face(shade(a.pave, 0.79), [x, y, 0], tip, pt(t - tau / 16, radius * 0.29));
  }
}

function patio(a: Gardens, x: number, y: number) {
  const { pave } = a;
  for (let k = 0; k < 6; k++)
    a.oval(x, y, 3.8 - k * 0.19, 3.45 - k * 0.19, [ivory, 0x975337, 0xe1a469, patina, ivory, pave][k], 8);
  for (let i = 0; i < 16; i++) {
    const u = x + 2.34 * Math.cos((i * tau) / 16),
      v = y + 2.04 * Math.sin((i * tau) / 16);
    a.oval(u, v, 0.27, 0.27, 0xa05436, 4);
    a.oval(u, v, 0.15, 0.15, ivory, 4);
  }
  a.fountain(x, y, 1.51);
  for (const u of [x - 3.62, x + 3.62])
    for (const v of [y - 2.48, y + 2.48]) {
      a.m.turn(
        u,
        v,
        0,
        [
          [0, 0.32],
          [0.56, 0.45],
          [0.66, 0.49],
        ],
        0xab5538,
        10,
      );
      a.agave(u, v, 0.75);
    }
}

function arrival(a: Gardens, s: Site) {
  const { axis: x, entry, drive, pads, n, garden } = s;
  const { grass, foliage, pave } = a;
  const front = s.rear + s.d * 1.15,
    y = Math.max(front + 5.4, 31.5);
  const bend = garden.x > 35 ? -1 : 1;
  const nearPath = (u: number, v: number) => a.paths.some(([x, y, r]) => Math.hypot(x - u, y - v) < r + 0.8);
  const courtyard = drive === 'court' || s.form === 'patio';
  // Each motor court meets the recessed door, even on the deep U plans.
  a.path(x - 4.45, entry - 0.32, 8.9, Math.max(4.83, front - entry + 2.9));
  if (courtyard) {
    const mid = entry + 4.35;
    a.path(x - 4.25, entry + 0.92, 8.5, 8.1);
    for (let i = -4; i <= 4; i++)
      for (let j = -3; j <= 4; j++) {
        if (Math.abs(i) + Math.abs(j) > 4)
          a.oval(x + i * 0.94, mid + j * 0.97, 0.19, 0.19, (i + j) % 2 ? patina : ivory, 4);
      }
    patio(a, x, mid);
    // The outside of the arcade opens to an off-axis carriage court.
    plaza(a, x + bend * 1.4, Math.max(mid + 6.7, front + 3), 6.2, 3.38);
    for (const u of [-1, 1]) {
      const start = Math.max(mid + 4, front + 2);
      for (let i = 0; i < 8; i++) {
        const px = x + u * (6.8 + i * 0.52),
          py = start + i * 1.12;
        if (nearPath(px, py)) continue;
        if (Math.abs(px - garden.x - 8) < 9 && Math.abs(py - garden.y - 4) < 5) continue;
        if (i % 2 === 0) a.agave(px, py, 0.75);
        else a.bush(px, py, 0.63, true);
      }
    }
  } else if (drive === 'switchback') {
    const side = bend * (6 + n * 0.8);
    plaza(a, x, front + 2.6, 6.26, 3.51, 0.026);
    // A long planted bank separates the gravel bend from the lower lawn.
    for (let j = 0; j < 13; j++) {
      const u = x + side * 0.67 * Math.sin((j * Math.PI) / 12) - bend * 4.6,
        v = front + 7 + (j * (42 - front - 7)) / 12;
      if (nearPath(u, v)) continue;
      if (Math.abs(u - garden.x - 8) < 9 && Math.abs(v - garden.y - 4) < 4.8) continue;
      if (j % 3 === 1) a.rock(u, v, 0.55 + 0.14 * (j % 4));
      else a.bush(u, v, 0.53 + 0.21 * Math.cos(j), j % 3 === 2);
    }
  } else if (drive === 'terrace') {
    const terrace = Math.max(front + 3.4, 28);
    for (const side of [-1, 1]) {
      const u = x + side * 5.13 - 1.9,
        v = terrace + (side === 1 ? 2.16 : 0);
      a.path(u - 0.5, v - 0.55, 4.8, 9.52);
      a.rect(u - 0.14, v - 0.14, 4.08, 8.68, ivory);
      a.rect(u, v, 3.8, 8.4, shade(a.water, 0.72));
      a.rect(u + 0.14, v + 0.14, 3.52, 8.12, a.water);
      for (let k = 0; k < 5; k++) {
        a.m.box(u + 0.14, v + 0.33 + k * 1.65, 0.75, 0.68, 0, 0.12, a.p.trim);
        a.rect(u + 1.23, v + 0.89 + k * 1.65, 2.07, 0.065, 0xf3fcff, 0.72);
      }
    }
    plaza(a, x, front + 1.56, 5.7, 2.74);
  } else if (drive === 'crescent') {
    walk(a, 1.55, [
      [35, 47],
      [x - 8 * bend, 42],
      [x - 8 * bend, y],
      [x - 6 * bend, front + 3],
      [x, front + 2],
    ]);
    plaza(a, x, front + 2, 5.28, 3.34);
    const center = y + 2.9;
    a.oval(x, center, 5.51, 4.35, shade(grass, 1.13), 38, 0.079);
    for (let k = 0; k < 18; k++) {
      const t = 1.55 + k * 0.24;
      a.bush(x + 4.8 * Math.cos(t), center + 3.5 * Math.sin(t), 0.53 + 0.17 * Math.cos(3 * t), k % 2 === 0);
    }
    a.fountain(x, center, 1.82);
  } else if (drive === 'island') {
    const radius = 8.1 + n * 0.52;
    plaza(a, x, y + 1, radius, 8.18, 0.027);
    a.oval(x, y + 1, radius - 3.15, 4.93, foliage, 42, 0.042);
    a.oval(x, y + 1, radius - 3.45, 4.64, shade(grass, 1.18), 42, 0.042);
    for (let j = 0; j < 21; j++) {
      const t = (tau * j) / 21;
      if (Math.abs(Math.sin(t)) > 0.95) continue;
      a.bush(x + (radius - 4.18) * Math.cos(t), y + 1 + 4.03 * Math.sin(t), 0.68, j % 2 === 0);
    }
    a.fountain(x, y + 1, 2.36);
  } else {
    const center = y + 2.55;
    plaza(a, x, front + 2, 6.28, 2.84);
    for (const side of [-1, 1]) {
      const u = x + side * 5.91;
      a.oval(u, center, 2.95, 6.89, shade(pave, 1.25), 36);
      a.oval(u, center, 2.75, 6.64, foliage, 36);
      a.oval(u, center, 2.35, 6.24, shade(grass, 1.18), 36);
      for (let j = -4; j <= 4; j++) a.bush(u + side * 1.42 * Math.sin(j * 0.85), center + j * 1.22, 0.59, true);
      a.fountain(u, center, 1.3);
    }
  }
  // The two lamps flank the single motor entrance.
  const lodge = pads['gate-south'];
  a.path(lodge.x - 0.66, lodge.y - 0.33, 5.98, 6.1);
  a.path(28.98, 48.55, 12.1, 5.5);
}

// A single dedicated garden takes up a whole flank of the grounds. The
// other side remains open for the long walk between residence and offices.
function pleasureGarden(a: Gardens, s: Site) {
  const { x, y } = s.garden;
  switch (a.p.garden) {
    case 'cascade':
    case 'sound':
      a.spring(x + 8, y + 4, 6.78, 3.42);
      if (a.p.garden === 'sound') {
        for (let j = 0; j < 8; j++) a.m.box(x + 11, y + 5.4 + j * 0.46, 1.39, 0.405, 0, 0.16, a.p.frame);
        for (const i of [0, 1]) a.m.cylinder(x + 11.1 + 1.17 * i, y + 5.55, 0, 0.091, 0.55, a.p.trim, 8);
      }
      break;
    case 'cloister':
    case 'lagoon':
      a.pool(x + 1.2, y + 1, 13.37, 4.92);
      if (s.ground === 'casita' || s.ground === 'cove') a.trellis(x + 1, y - 1.38, 8.47);
      break;
    case 'terrace':
      a.court(x, y + 0.25);
      break;
    case 'parterre':
      a.roseBed(x, y, 7.3, 7.4);
      a.roseBed(x + 8.7, y, 7.3, 7.4);
      a.path(x + 7.4, y, 1.22, 7.44);
      break;
    case 'meadow':
      a.trellis(x + 1.6, y, 12.82);
      for (let i = 0; i < 36; i++) {
        const t = (i * tau) / 36;
        a.bush(x + 8 + 7.1 * Math.cos(t), y + 5.2 + 2.46 * Math.sin(t), 0.4 + 0.19 * Math.sin(7 * t), true);
      }
      a.oval(x + 8, y + 5.2, 4.17, 1.72, shade(a.grass, 1.1), 36);
      break;
    case 'orchard':
      for (let j = 0; j < 3; j++) {
        a.rect(x, y + 0.55 + j * 2.81, 16, 1.39, shade(a.foliage, 0.84));
        for (let i = 0; i < 8; i++) a.bush(x + 1 + i * 2, y + 1.24 + j * 2.81, 0.78, (i + j) % 3 !== 0);
      }
      break;
  }
}

// Each shelf ends at the same contour used to grade the land.
// The wall only breaks where the private drive enters the property.
function boundary(a: Gardens, s: Site) {
  const { m, p, grass, foliage } = a;
  const { edge, center, land } = s.landscape;
  for (const [k, tone] of [
    [1, 0.88],
    [0.944, 0.95],
    [0.86, 1],
    [0.68, 1.045],
  ]) {
    const points = edge.map(([u, v], i) => {
      const f = k === 1 ? 1 : k + 0.025 * Math.sin((i * tau) / 16 + k * 15);
      return { x: m.x + center.x + (u - center.x) * f, y: m.y + center.y + (v - center.y) * f, z: 0 };
    });
    drawWorldPoly(m.g, points, shade(grass, tone));
  }
  // Broken patches of groundcover pick out hollows along the bank.
  const rng = new Rng(0x6715 + s.axis * 17 + s.n);
  for (let i = 0; i < 90; i++) {
    const [u, v] = edge[(i * 31) % edge.length];
    const t = rng.range(0.54, 0.93);
    const x = center.x + (u - center.x) * t,
      y = center.y + (v - center.y) * t;
    const r = rng.range(1.1, 3.4);
    if (distanceToGround(s, m.x + x, m.y + y) > -r * 1.45) continue;
    const c = shade(grass, rng.range(0.97, 1.065));
    a.oval(x, y, r, r * rng.range(0.42, 0.92), c, 16, 0.12);
  }
  const stone = a.dry || land === 'pass' || land === 'cape';
  const wall = stone ? shade(p.wall, 0.74) : shade(foliage, 0.94),
    top = stone ? p.trim : shade(foliage, 1.28);
  const solid = edge.map(([x, y]) => !(y > 44 && Math.abs(x - 35) < 5.8));
  for (let i = 0; i < edge.length; i++) {
    const j = (i + 1) % edge.length,
      prev = (i + edge.length - 1) % edge.length;
    if (!solid[i]) continue;
    const [x, y] = edge[i],
      [u, v] = edge[j];
    const r = Math.hypot(u - x, v - y),
      dx = (0.26 * (v - y)) / r,
      dy = (0.26 * (x - u)) / r;
    if (solid[j]) {
      for (const k of [-1, 1])
        m.face(
          k === 1 ? wall : shade(wall, 0.8),
          [x + k * dx, y + k * dy, 0],
          [u + k * dx, v + k * dy, 0],
          [u + k * dx, v + k * dy, 0.57],
          [x + k * dx, y + k * dy, 0.57],
        );
      m.face(top, [x + dx, y + dy, 0.57], [u + dx, v + dy, 0.57], [u - dx, v - dy, 0.57], [x - dx, y - dy, 0.57]);
    }
    if (!solid[prev] || !solid[j] || i % 5 === 0) {
      m.box(x - 0.35, y - 0.35, 0.7, 0.7, 0, 1.07, p.trim);
      m.box(x - 0.4, y - 0.4, 0.8, 0.8, 1.07, 0.125, p.frame);
    } else if (i % 3 && (i + s.n) % 8 < 5) {
      const cx = x - dx * 3.7,
        cy = y - dy * 3.7;
      if (a.dry && i % 4 === 1) a.agave(cx, cy, 0.73);
      else a.bush(cx, cy, 0.52 + 0.16 * Math.cos(i), i % 2 === 0);
    }
  }
}

// Drift planting follows the gaps between paths and the building pads.
function borders(a: Gardens, t: Town, s: Site) {
  const { garden, axis } = s;
  const lots = t.buildings.filter((b) => b.y < s.Y + 56);
  const safe = (u: number, v: number) =>
    distanceToGround(s, s.X + u, s.Y + v) < -1.5 &&
    !(
      Math.abs(u - axis) < 10 &&
      v > s.entry - 1 &&
      v < (s.drive === 'court' || s.drive === 'switchback' ? 32 : 45)
    ) &&
    !(Math.abs(u - 35) < 9 && v > 40) &&
    !(Math.abs(u - axis) < 6 && v < 8 && v > s.rear - 2) &&
    !(Math.abs(u - garden.x - 8) < 9.3 && Math.abs(v - garden.y - 4) < 5.83) &&
    !lots.some(
      (b) =>
        u > b.x - s.X - 1.24 &&
        u < b.x - s.X + b.w * b.cellSize + 1.24 &&
        v > b.y - s.Y - 1.3 &&
        v < b.y - s.Y + b.d * b.cellSize + 2.45,
    ) &&
    !a.paths.some(([x, y, r]) => (x - u) ** 2 + (y - v) ** 2 < (r + 0.89) ** 2);
  const rng = new Rng(91 * s.axis + 3 * s.rear + s.n);
  // Plant in arcs above the terraces and along the side lanes. Individual
  // clumps stop where a carriage can turn or the lawn drops to the shore.
  for (let k = 0; k < 105; k++) {
    const x = rng.range(7, 63),
      y = rng.range(6, 47);
    const h = rng.range(-Math.PI, Math.PI);
    for (let j = 0; j < 8; j++) {
      const angle = h + j * 0.24;
      const u = x + Math.cos(angle) * 4.6,
        v = y + Math.sin(angle) * 3.83;
      if (!safe(u, v)) continue;
      const radius = rng.range(0.43, 0.85);
      a.oval(u, v, radius * 1.51, radius * 1.38, shade(a.grass, 0.74), 12, 0.062);
      if (a.dry && j % 3 === 1) a.agave(u, v, radius);
      else if (j % 4 === 2 && (a.dry || a.p.garden === 'cascade')) a.rock(u, v, radius * 0.82);
      else a.bush(u, v, radius * 0.88, j % 3 !== 2);
    }
  }
}

export function countryGarden(g: Graphics, t: Town, s: Site, p: EstateDesign, snow: boolean) {
  const m = new Masonry(g, s.X, s.Y);
  const a = new Gardens(m, p, snow, t.look === 'autumn');
  const { pads } = s;
  boundary(a, s);
  // Cover the simulated gravel with the same local stone as each terrace.
  const { lanes } = s.landscape;
  for (const lane of lanes) {
    ribbon(
      a,
      lane.width,
      lane.points.map(({ x, y }): Point => [x, y]),
      lane.member === 'mansion',
    );
  }
  // Rounded landings meet the terrace on whichever side the path reached.
  for (const lane of lanes.slice(1)) {
    const end = lane.points.at(-1)!;
    const r = lane.width * 0.5 + 0.42;
    a.oval(end.x, end.y, r + 0.15, r + 0.15, shade(a.pave, 0.69), 18);
    a.oval(end.x, end.y, r + 0.08, r + 0.08, shade(a.pave, 1.28), 18);
    a.oval(end.x, end.y, r, r, a.pave, 18);
    const start = lane.points[0];
    const onMain = lanes[0].points.includes(start);
    a.oval(start.x, start.y, lane.width * 0.6, lane.width * 0.6, onMain ? shade(a.pave, 0.9) : a.pave, 18);
  }
  const service = pads.service;
  a.path(service.x - 0.47, service.y - 0.44, 5.54, 6.89);
  for (const id of ['admin-west', 'admin-east']) {
    const { x, y } = pads[id];
    a.path(x - 0.6, y - 0.42, 10.4, 8.51);
  }
  const pavilion = pads['gate-north'];
  a.path(pavilion.x - 0.38, pavilion.y - 0.39, 5.36, 6.2);
  const garage = pads.garage;
  a.path(garage.x - 0.5, garage.y - 0.61, 7.91, 9.71);
  arrival(a, s);
  pleasureGarden(a, s);
  borders(a, t, s);
  // Plant around the two actual shade trees. Small gaps give way to paths.
  for (const id of ['court-tree-w', 'court-tree-e']) {
    const { x, y } = s.equipment[id];
    a.oval(x + 0.5, y + 0.58, 1.89, 1.66, shade(a.grass, 0.79), 20, 0.13);
    for (let j = 0; j < 7; j++) {
      const angle = (j * tau) / 7;
      a.bush(x + 0.5 + 1.34 * Math.cos(angle), y + 0.64 + 1.09 * Math.sin(angle), 0.43, j % 2 === 0);
    }
  }
}

// The two historic garden lots in Honolulu end before Beretania Street.
// Keep the ceremonial drive, banyans and the Capitol pools across the road.
export function islandGarden(g: Graphics, p: EstateDesign) {
  const m = new Masonry(g, 0, 0),
    a = new Gardens(m, p, false, false);
  a.path(67.45, 26.36, 20.68, 13.13);
  a.path(56.13, 26.56, 47.24, 1.16);
  for (const x of [54.3, 90.65]) {
    a.roseBed(x + 1.69, 20.48, 7.11, 4.92);
    a.roseBed(x, 37.02, 12.45, 4.89);
    a.trellis(x + 1, 28.53, 9.42);
  }
  a.oval(77.5, 20.4, 8.44, 4.14, 0x3f6640, 36);
  a.oval(77.5, 20.4, 8.07, 3.81, 0xf1dbb3, 36);
  // The Guard parks behind the house. Leave the middle of the motor court dry.
  a.oval(77.5, 20.4, 7.89, 3.62, 0xc7b695, 36);
  for (const x of [65.76, 89.24]) {
    a.oval(x, 22.67, 2.49, 2.49, 0x447252, 28);
    a.oval(x, 22.67, 2.31, 2.31, ivory, 28);
    a.fountain(x, 22.67, 1.92);
  }
  for (const side of [-1, 1]) {
    a.path(77.5 + side * 11.11, 28.18, 1.13, 11.71);
    for (let i = 0; i < 8; i++) a.bush(77.5 + side * (3.4 + i * 0.81), 43.4, 0.45, true);
  }
}
