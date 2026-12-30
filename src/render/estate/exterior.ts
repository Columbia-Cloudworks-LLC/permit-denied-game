import { Masonry } from '../../world/cityPlans/districtStone';
import type { DetailPen } from '../facadeDetails';
import { shade } from '../palette';
import type { EstateDesign } from './residences';

const dark = 0x24343b;
const brass = 0xf4bc61;
type V = [number, number, number];

export class Exterior {
  readonly tile: boolean;
  readonly timber: boolean;
  readonly glass: boolean;
  readonly classical: boolean;
  readonly cover: number;

  constructor(
    readonly m: Masonry,
    readonly p: EstateDesign,
    readonly snow: boolean,
    readonly far: boolean,
  ) {
    const { form } = p;
    this.tile = form === 'hacienda' || form === 'riviera';
    this.timber = form === 'lodge' || form === 'cedar';
    this.glass = this.timber || form === 'modern' || form === 'prairie';
    this.classical = form === 'federal' || form === 'gallery' || form === 'manor';
    this.cover = snow ? 0xe0ebee : p.roof;
  }

  // Every roof is built in local space. The ridge can run along either axis,
  // from a full gable to a four-sided hip, with seams following the slope.
  roof(x: number, y: number, w: number, d: number, z: number, rise: number, hip = true, over = 0.28) {
    const { m, p, cover } = this;
    const l = x - over,
      r = x + w + over,
      n = y - over,
      s = y + d + over;
    const c = (n + s) / 2,
      peak = z + rise;
    const span = hip ? Math.min((r - l) / 2, (s - n) * 0.53) : 0;
    const left: V = [l + span, c, peak],
      right: V = [r - span, c, peak];
    const A: V = [l, n, z],
      B: V = [r, n, z],
      C: V = [r, s, z],
      D: V = [l, s, z];
    m.box(l, n, r - l, s - n, z - 0.2, 0.16, this.timber ? p.frame : p.trim);
    m.box(l - 0.04, n - 0.04, r - l + 0.08, s - n + 0.08, z - 0.06, 0.085, shade(p.roof, 0.69));
    m.face(shade(cover, 0.76), A, B, right, left);
    m.face(shade(cover, 0.81), A, left, D);
    m.face(shade(cover, 1.16), D, C, right, left);
    m.face(hip ? shade(cover, 0.85) : p.wall, B, C, right);
    if (!hip) {
      const pen = m.panel(r, n, z, s - n, true);
      const W = s - n;
      pen.poly(
        [
          [0.12, 0],
          [W / 2, rise - 0.1],
          [W - 0.12, 0],
        ],
        p.frame,
      );
      pen.poly(
        [
          [0.4, 0.08],
          [W / 2, rise - 0.34],
          [W - 0.4, 0.08],
        ],
        this.timber ? 0x54818b : p.trim,
      );
      for (let i = 1; i < 6; i++)
        pen.rect((W * i) / 6 - 0.044, 0, 0.088, ((rise - 0.25) * Math.min(i, 6 - i)) / 3, p.frame);
    }
    const interp = (a: V, b: V, t: number): V => [
      a[0] + (b[0] - a[0]) * t,
      a[1] + (b[1] - a[1]) * t,
      a[2] + (b[2] - a[2]) * t,
    ];
    const line = (a: V, b: V, c: V, d: V, t: number, size: number, color: number) =>
      m.face(color, interp(a, b, t), interp(c, d, t), interp(c, d, t + size), interp(a, b, t + size));
    if (!this.far && !this.snow) {
      if (this.tile) {
        // Back slopes are broad on low Spanish roofs, with hand-laid courses.
        for (let j = 1; j < 10; j++) {
          line(A, left, B, right, j / 10, 0.016, shade(cover, 0.61));
          if (hip) line(A, left, D, left, j / 10, 0.016, shade(cover, 0.72));
        }
      }
      // Parallel seams stop at the diagonal hips, even on a square roof.
      if (hip) {
        const sideCount = Math.round((s - n) * (this.tile ? 4 : 1.42));
        const end = (v: number): V => interp([r, v, z], [right[0], v, peak], 1 - (Math.abs(v - c) * 2) / (s - n));
        for (let i = 1; i < sideCount; i++) {
          const u = n + ((s - n) * i) / sideCount,
            v = u + 0.047;
          m.face(shade(cover, this.tile ? 1.13 : 0.68), [r, u, z], [r, v, z], end(v), end(u));
        }
      }
      const count = Math.max(4, Math.round((r - l) * (this.tile ? 4 : 1.55)));
      for (let i = 0; i < count; i++) {
        const u = l + ((r - l) * i) / count,
          v = Math.min(u + 0.044, r);
        const low = (u: number): V => [u, s, z];
        const high = (u: number): V =>
          u < left[0]
            ? interp(D, left, (u - l) / span)
            : u > right[0]
              ? interp(C, right, (r - u) / span)
              : [u, c, peak];
        m.face(shade(cover, this.tile ? 1.44 : 0.86), low(u), low(v), high(v), high(u));
        if (this.tile || this.p.form === 'lanai') {
          const back = (u: number): V => {
            const [x, y, z] = high(u);
            return [x, 2 * c - y, z];
          };
          m.face(shade(cover, 0.98), [u, n, z], [v, n, z], back(v), back(u));
        }
      }
      if (this.tile || this.p.form === 'shingle') {
        for (let k = 1; k < 8; k++) {
          line(D, left, C, right, k / 8, 0.012, shade(cover, 0.86));
          if (hip) line(B, right, C, right, k / 8, 0.016, shade(cover, 0.67));
        }
      } else if (this.p.form === 'lanai') {
        for (let k = 1; k < 8; k++) line(A, left, D, left, k / 8, 0.017, shade(cover, 0.7));
      }
    }
    if (hip) {
      line(C, D, right, left, 0, 0.016, shade(cover, 1.44));
      line(B, C, right, right, 0, 0.024, shade(cover, 1.18));
    }
    if (right[0] - left[0] > 0.03)
      m.box(left[0] - 0.04, c - 0.085, right[0] - left[0] + 0.08, 0.17, peak - 0.055, 0.135, shade(cover, 1.23));
  }

  // Projecting bays have their own lintels, rafters and ridge above the main slope.
  gable(x: number, y: number, w: number, depth: number, z: number, rise: number, glazed: boolean) {
    const { m, p } = this;
    const c = x + w / 2,
      s = y + depth,
      peak = z + rise;
    const beam = this.timber ? p.frame : p.trim;
    m.face(shade(this.cover, 1.15), [x - 0.16, y, z], [c, y, peak], [c, s + 0.18, peak], [x - 0.16, s + 0.18, z]);
    m.face(
      shade(this.cover, 0.83),
      [c, y, peak],
      [x + w + 0.16, y, z],
      [x + w + 0.16, s + 0.18, z],
      [c, s + 0.18, peak],
    );
    if (!this.far && !this.snow)
      for (let i = 0; i < 6; i++) {
        const v = y + ((depth + 0.18) * i) / 6;
        m.face(
          shade(this.cover, 0.65),
          [c, v, peak],
          [x + w + 0.16, v, z],
          [x + w + 0.16, v + 0.044, z],
          [c, v + 0.044, peak],
        );
      }
    const pen = m.panel(x, s, z, w);
    pen.poly(
      [
        [0, 0],
        [w / 2, rise],
        [w, 0],
      ],
      glazed ? dark : p.wall,
    );
    if (glazed) {
      for (let i = 0; i < 6; i++) {
        const u = (i * w) / 6,
          v = ((i + 1) * w) / 6;
        const h = (a: number) => Math.max(0.09, rise * (1 - Math.abs((a * 2) / w - 1)) - 0.12);
        pen.poly(
          [
            [u + 0.04, 0],
            [v - 0.04, 0],
            [v - 0.04, h(v - 0.04)],
            [u + 0.04, h(u + 0.04)],
          ],
          i === 2 ? 0x9cbcc3 : 0x527783,
        );
      }
      pen.rect(0, 0, w, 0.11, beam);
      pen.rect(w / 2 - 0.095, 0, 0.19, rise, beam);
      for (const side of [0, 1]) {
        const a = side ? w * 0.76 : w * 0.24;
        pen.poly(
          [
            [a - 0.075, 0],
            [a + 0.075, 0],
            [w * 0.5, rise * 0.58],
            [w * 0.5, rise * 0.46],
          ],
          p.trim,
        );
      }
    } else {
      pen.rect(0.35, 0.04, w - 0.7, 0.05, shade(beam, 0.7));
      if (w > 1.55) {
        pen.rect(w / 2 - 0.25, 0.16, 0.5, 0.38, dark);
        for (let k = 0; k < 3; k++) pen.rect(w / 2 - 0.22, 0.19 + k * 0.11, 0.44, 0.04, beam);
      }
    }
    for (const j of [0, w]) {
      const end = j === 0 ? -0.16 : w + 0.16;
      pen.poly(
        [
          [end, -0.14],
          [end, 0.04],
          [w / 2, rise + 0.04],
          [w / 2, rise - 0.15],
        ],
        beam,
        0.19,
      );
      pen.poly(
        [
          [end, 0.04],
          [end, 0.09],
          [w / 2, rise + 0.1],
          [w / 2, rise + 0.035],
        ],
        shade(p.trim, 1.1),
        0.2,
      );
    }
    pen.box(-0.11, 0, -0.14, w + 0.22, 0.21, 0.16, beam);
  }

  stack(x: number, y: number, z: number, h: number) {
    const { m, p, timber } = this;
    const stone = timber ? 0x9c9380 : this.tile ? p.wall : 0xb0674d;
    m.box(x, y, 0.79, 0.73, z, h, stone);
    if (!this.far) {
      for (let j = 0.11; j < h - 0.1; j += 0.23) {
        m.box(x - 0.01, y - 0.01, 0.81, 0.75, z + j, 0.027, shade(stone, 0.61));
        m.box(x + 0.18 + ((0.42 * j) % 0.4), y + 0.73, 0.04, 0.02, z + j, 0.21, shade(stone, 0.65));
      }
    }
    m.box(x - 0.092, y - 0.09, 0.98, 0.91, z + h - 0.1, 0.17, p.trim);
    for (const u of [x + 0.1, x + 0.45]) m.box(u, y + 0.19, 0.22, 0.29, z + h + 0.07, 0.24, p.frame);
  }

  arch(pen: DetailPen, u: number, z: number, w: number, h: number, color: number, out = 0.05) {
    const a = [
      [u, z],
      [u + w, z],
    ];
    const r = Math.min(h * 0.45, w * 0.5);
    for (let i = 0; i <= 10; i++) {
      const t = (Math.PI * i) / 10;
      a.push([u + w / 2 + (Math.cos(t) * w) / 2, z + h - r + r * Math.sin(t)]);
    }
    pen.poly(a, color, out);
  }

  panel(pen: DetailPen, u: number, z: number, w: number, h: number, row: number, index: number, arch = false) {
    const { p, glass } = this;
    const door = row === 0 && index === 0;
    const frame = glass ? p.frame : p.trim;
    const pane = (c: number, gap: number) => {
      if (arch) this.arch(pen, u + gap, z + gap, w - 2 * gap, h - 2 * gap, c);
      else pen.rect(u + gap, z + gap, w - 2 * gap, h - 2 * gap, c);
    };
    pane(shade(p.wall, 0.53), -0.075);
    pane(frame, -0.03);
    pane(dark, 0.04);
    const warm = (row * 3 + index * 7) % 9 === 3 || (door && this.timber);
    const t = warm ? 0xffcb78 : glass ? 0x73a4b2 : 0x527281;
    pane(door ? p.frame : t, 0.105);
    if (this.far) return;
    const lower = h * (arch ? 0.52 : 0.62);
    pen.rect(
      u + 0.105,
      z + 0.1,
      w - 0.21,
      lower - 0.1,
      door ? shade(p.frame, 1.29) : warm ? 0xb97538 : glass ? 0x3b5966 : 0x2b444c,
    );
    if (door) {
      for (let k = 0; k < 2; k++) {
        pen.rect(u + 0.13 + (k * w) / 2, z + 0.31, w / 2 - 0.26, h * 0.56, shade(p.frame, 0.76));
        pen.rect(u + 0.13 + (k * w) / 2, z + 0.33 + h * 0.22, w / 2 - 0.26, h * 0.28, 0xfac16c);
        pen.rect(u + w * 0.46 + k * 0.078 * w, z + 0.66, 0.04, 0.19, brass);
      }
    } else {
      if (glass)
        pen.poly(
          [
            [u + 0.12, z + 0.3],
            [u + 0.12, z + h - 0.15],
            [u + w * 0.58, z + h - 0.15],
            [u + w * 0.31, z + 0.3],
          ],
          warm ? 0xffdd93 : 0x91b6be,
        );
      pen.rect(u + w * 0.5 - 0.026, z + 0.05, 0.052, h - 0.1, frame);
      pen.rect(u + 0.06, z + lower, w - 0.12, 0.057, frame);
      if (!glass && !arch) pen.rect(u + 0.07, z + h * 0.34, w - 0.14, 0.036, frame);
      if (['gallery', 'federal', 'shingle', 'lanai', 'creole'].includes(p.form))
        for (const a of [u - 0.2, u + w + 0.06]) pen.rect(a, z, 0.14, h, p.frame);
    }
    pen.box(u - 0.08, 0.03, z - 0.055, w + 0.16, 0.13, 0.083, p.trim);
  }

  facade(
    x: number,
    y: number,
    w: number,
    d: number,
    z: number,
    floors: number,
    bays: number,
    sideBays: number,
    door: number | boolean = true,
  ) {
    const { m, p } = this;
    const h = 2.35 * floors;
    const arched = this.tile || p.form === 'creole';
    m.box(x, y, w, d, z, h, p.wall);
    m.box(x - 0.05, y - 0.05, w + 0.1, d + 0.1, z, 0.25, this.timber ? 0xa59981 : p.trim);
    for (const east of [false, true]) {
      const W = east ? d : w,
        n = east ? sideBays : bays;
      const pen = m.panel(x + (east ? w : 0), y + (east ? 0 : d), z, W, east);
      const span = W / n;
      const win = Math.min(1.85, span * (this.glass ? 0.93 : arched ? 0.7 : 0.56));
      for (let level = 0; level < floors; level++) {
        const floor = level * 2.35;
        if (this.timber && level === 0) {
          pen.rect(0, floor, W, 2.35, 0x95826c);
          if (!this.far)
            for (let j = 0; j < 7; j++) {
              pen.rect(0, j * 0.32, W, 0.022, 0x75614f);
              for (let k = 0.15 + (j % 2) * 0.42; k < W; k += 0.84) pen.rect(k, j * 0.32, 0.029, 0.32, 0x75614f);
            }
        }
        if ((p.form === 'shingle' || this.timber) && !this.far)
          for (let j = 0; j < 9; j++) pen.rect(0, floor + 0.25 + j * 0.22, W, 0.024, shade(p.wall, 0.56));
        for (let i = 0; i < n; i++) {
          const isDoor = door !== false && !east && i === (typeof door === 'number' ? door : Math.floor(n / 2)) && level === 0;
          const H = this.glass ? 1.98 : isDoor ? 1.87 : 1.46;
          const width = isDoor ? Math.min(span * 0.84, 1.52) : win;
          this.panel(
            pen,
            (i + 0.5) * span - width / 2,
            floor + (isDoor ? 0.23 : this.glass ? 0.19 : 0.44),
            width,
            H,
            level,
            isDoor ? 0 : i + 1,
            arched && (level === 0 || p.form === 'riviera'),
          );
        }
        if (this.timber || this.classical || p.form === 'lanai') {
          for (const u of [0, W - 0.13]) pen.box(u, 0.04, floor, 0.13, 0.09, 2.3, this.timber ? p.frame : p.trim);
        }
        if (level || this.glass) pen.box(0, 0.075, floor - 0.06, W, 0.15, 0.15, this.timber ? p.frame : p.trim);
      }
      pen.box(-0.065, 0.03, h - 0.22, W + 0.13, 0.21, 0.18, this.timber ? p.frame : p.trim);
    }
  }
}
