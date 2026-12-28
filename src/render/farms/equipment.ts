import { drawModel, gold, type Model } from "../scenery/model";
import { supply } from "./supply";
import { tankSizes } from "../../world/waterAssets";
import type { Graphics } from "pixi.js";
import type { Prop, Rubble } from "../../structure/types";
import type { SeasonId } from "../../world/season";
import { drawWorldPoly } from "../drawIso";
import { illuminate } from "../lighting";
import { shade } from "../palette";
import { cast, project } from "../shadowGeometry";
import { ink, ivory, iron, zinc } from "./style";

type V = [number, number, number];
const tau = Math.PI * 2,
  rust = 0x995332,
  steel = 0x768486,
  sun = 0xe1aa42,
  red = 0xb54229,
  rubber = 0x292c2b;
const ids = new Set([
  ...tankSizes.map(([id]) => id),
  "propane-tank",
  "stock-tank",
  "water-trough",
  "grain-bin",
  "hay-bale-round",
  "hay-bale-square",
  "solar-panel",
  "farm-implement",
  "windpump",
]);

// Body and silhouette use the same local frame, including height-dependent
// lean. Local x follows the machine, y is across it, z is height above soil.
export class Shop {
  readonly c: number;
  readonly s: number;
  readonly front: number;
  readonly side: number;
  constructor(
    private g: Graphics,
    private origin: V,
    heading: number,
    readonly shadow = false,
    readonly wear = 0,
    readonly winter = false,
    readonly variant = 0,
    private leanX = 0,
    private leanY = 0,
    private height = 1,
    private buckle?: (pt: V) => V,
  ) {
    this.c = Math.cos(heading);
    this.s = Math.sin(heading);
    this.front = this.c + this.s;
    this.side = this.c - this.s;
  }
  face(col: number, ...pts: V[]) {
    const world = (this.buckle ? pts.map(this.buckle) : pts).map(([x, y, z]) => ({
      x: this.origin[0] + x * this.c - y * this.s + z * this.leanX,
      y: this.origin[1] + x * this.s + y * this.c + z * this.leanY,
      z: this.origin[2] + z * this.height,
    }));
    if (this.shadow)
      cast(
        this.g,
        world.map((p) => project(p.x, p.y, p.z)),
      );
    else drawWorldPoly(this.g, world, illuminate(col, 0.2));
  }
  box(x: number, y: number, z: number, w: number, d: number, h: number, col: number) {
    const a = w * 0.5 * Math.sign(this.front || 1),
      b = d * 0.5 * Math.sign(this.side || 1);
    this.face(
      shade(col, 0.72),
      [x + a, y - b, z],
      [x + a, y + b, z],
      [x + a, y + b, z + h],
      [x + a, y - b, z + h],
    );
    this.face(
      shade(col, 0.86),
      [x - a, y + b, z],
      [x + a, y + b, z],
      [x + a, y + b, z + h],
      [x - a, y + b, z + h],
    );
    this.face(
      col,
      [x - a, y - b, z + h],
      [x + a, y - b, z + h],
      [x + a, y + b, z + h],
      [x - a, y + b, z + h],
    );
  }
  rod(a: V, b: V, r: number, col: number) {
    const dx = b[0] - a[0],
      dy = b[1] - a[1],
      dz = b[2] - a[2];
    const k = r / (Math.hypot(dx, dy, dz) || 1);
    const u: V = Math.abs(dz) > Math.hypot(dx, dy) ? [r, 0, -dx * k] : [-dy * k, dx * k, 0];
    const v: V = [dy * u[2] - dz * u[1], dz * u[0] - dx * u[2], dx * u[1] - dy * u[0]];
    const tip = (p: V, i: number, j: number): V => [
      p[0] + i * u[0] + (j * k * v[0]) / r,
      p[1] + i * u[1] + (j * k * v[1]) / r,
      p[2] + i * u[2] + (j * k * v[2]) / r,
    ];
    const i = Math.sign(u[0] * this.front + u[1] * this.side + u[2]) || 1;
    const j = Math.sign(v[0] * this.front + v[1] * this.side + v[2]) || 1;
    this.face(shade(col, 0.65), tip(a, i, -j), tip(b, i, -j), tip(b, i, j), tip(a, i, j));
    this.face(col, tip(a, -i, j), tip(b, -i, j), tip(b, i, j), tip(a, i, j));
  }
  // Horizontal cylinder. Draw the visible half of the wrap, then the end grain.
  drum(x: number, y: number, z: number, r: number, width: number, color: number, hay = false) {
    const sign = Math.sign(this.side) || 1;
    const rim = (t: number, k: number, radius = r): V => [
      x + Math.cos(t) * radius,
      y + sign * k * width * 0.5,
      z + Math.sin(t) * radius,
    ];
    const n = hay ? 32 : 14;
    for (let i = 0; i < n; i++) {
      const a = (i * tau) / n,
        b = ((i + 1) * tau) / n,
        m = (a + b) * 0.5;
      if (!this.shadow && Math.cos(m) * this.front + Math.sin(m) < 0) continue;
      this.face(
        shade(color, 0.8 + 0.24 * Math.sin(m) + 0.055 * (i % 3)),
        rim(a, -1),
        rim(b, -1),
        rim(b, 1),
        rim(a, 1),
      );
      if (hay && !this.shadow) {
        for (const q of [-0.65, 0.65])
          this.face(0x815126, rim(a, q), rim(b, q), rim(b, q + 0.047), rim(a, q + 0.047));
        this.face(0xd8ab55, rim(a, -0.53), rim(a + 0.028, -0.54), rim(a + 0.028, 0.6), rim(a, 0.6));
      }
    }
    const cap = (scale: number, c: number) =>
      this.face(c, ...Array.from({ length: n }, (_, i) => rim((i * tau) / n, 1, r * scale)));
    cap(1, shade(color, 0.74));
    if (this.shadow) return;
    if (hay) {
      cap(0.94, 0xe5b657);
      for (let j = 0; j < 125; j++) {
        const t = j * 0.34,
          rad = (0.08 + j * 0.0066) * r;
        this.face(
          j % 4 ? 0xb78032 : 0xf6d57c,
          rim(t, 1, rad),
          rim(t + 0.37, 1, rad + 0.002),
          rim(t + 0.37, 1, rad + 0.022),
          rim(t, 1, rad + 0.019),
        );
      }
      cap(0.083, 0x73482b);
    } else {
      cap(0.7, ink);
      cap(0.54, sun);
      cap(0.27, iron);
      cap(0.13, zinc);
    }
  }
}

function bale(m: Shop, round: boolean) {
  if (round) {
    m.drum(0, 0, 0.448, 0.448, 0.85, m.variant ? 0xd7a13e : 0xeab54b, true);
    return;
  }
  const h = 0.68;
  for (let i = 0; i < 7; i++) {
    const x = -0.35 + i * 0.116;
    m.box(x, 0, 0, 0.122, 0.63 + (i % 3) * 0.012, h - 0.012 * (i % 2), shade(sun, 0.9 + (i % 4) * 0.047));
  }
  if (m.shadow) return;
  const y = Math.sign(m.side) * 0.333;
  for (let i = 0; i < 24; i++) {
    const x = -0.39 + ((i * 17) % 24) * 0.031,
      z = 0.02 + ((i * 8) % 21) * 0.03;
    m.face(
      i % 3 ? 0xb17a30 : 0xf1d482,
      [x, y, z],
      [x + 0.076, y, z + 0.031],
      [x + 0.087, y, z + 0.045],
      [x, y, z + 0.01],
    );
    m.face(
      i % 3 ? 0xe8bd59 : 0xc28a3a,
      [x, z - 0.315, h],
      [x + 0.07, z - 0.291, h],
      [x + 0.07, z - 0.281, h],
      [x, z - 0.302, h],
    );
  }
  for (const k of [-1, 1]) {
    const v = k * 0.19;
    if (k === 1 && m.wear > 0.5) continue;
    const end = Math.sign(m.front || 1) * 0.419;
    m.box(end, v, 0, 0.017, 0.025, h + 0.013, 0x76542b);
    m.box(0, v, h, 0.844, 0.025, 0.013, 0x76542b);
    m.box(0.26, v, h + 0.012, 0.051, 0.055, 0.024, ivory);
  }
}

// Small LPG bottles need a different silhouette from a water supply or a
// pallet. Roll a rounded shoulder into a brass valve with a red handle.
function bottle(m: Shop) {
  const point = (a: number, r: number, z: number): V => [r * Math.cos(a), r * Math.sin(a), z];
  function band(z: number, lo: number, top: number, hi: number, color: number) {
    for (let i = 0; i < 12; i++) {
      const a = (i * tau) / 12, b = ((i + 1) * tau) / 12, mid = (a + b) / 2;
      if (lo === hi && !m.shadow && Math.cos(mid) * m.front + Math.sin(mid) * m.side < 0) continue;
      const c = shade(color, 0.82 + 0.21 * Math.cos(mid + 0.8));
      m.face(c, point(a, lo, z), point(b, lo, z), point(b, hi, top), point(a, hi, top));
    }
  }
  band(0, 0.2, 0.08, 0.2, iron);
  band(0.08, 0.2, 0.15, 0.27, zinc);
  band(0.15, 0.27, 0.59, 0.27, ivory);
  if (!m.shadow) band(0.36, 0.273, 0.44, 0.273, red);
  band(0.59, 0.27, 0.68, 0.19, 0xfff4dd);
  band(0.68, 0.19, 0.72, 0.075, 0xfffbeb);
  m.box(0, 0, 0.71, 0.105, 0.105, 0.11, sun);
  m.box(0, 0, 0.81, 0.24, 0.09, 0.05, red);
}

function tank(m: Shop, bin: boolean, trough: boolean) {
  const rx = bin ? 0.65 : trough ? 0.69 : 0.89,
    ry = trough ? 0.236 : rx;
  const h = bin ? 1.91 : trough ? 0.409 : 0.61;
  const n = trough ? 24 : 32;
  const point = (t: number, z: number, r = 1): V => {
    const dx = Math.cos(t),
      dy = Math.sin(t);
    const dent = 1 - m.wear * 0.24 * Math.max(0, Math.cos(t - 0.74)) ** 8 * Math.sin((Math.PI * z) / h);
    return [dx * rx * r * dent, dy * ry * r * dent, z];
  };
  const disk = (z: number, col: number, r = 1) =>
    m.face(col, ...Array.from({ length: n }, (_, i) => point((i * tau) / n, z, r)));
  const ring = (z: number, H: number, r: number, c: number, inner = false) => {
    for (let i = 0; i < n; i++) {
      const a = (i * tau) / n,
        b = ((i + 1) * tau) / n,
        t = (a + b) / 2;
      if (!m.shadow && (Math.cos(t) * m.front) / rx + (Math.sin(t) * m.side) / ry > 0 === inner) continue;
      const light = 0.84 + 0.21 * Math.cos(t + 1) + 0.04 * (i % 3);
      m.face(shade(c, light), point(a, z, r), point(b, z, r), point(b, z + H, r), point(a, z + H, r));
    }
  };
  if (m.shadow) {
    ring(0.01, h, 1, zinc);
    disk(h, zinc);
    if (bin)
      for (let i = 0; i < 8; i++)
        m.face(zinc, point((i * tau) / 8, h), point(((i + 1) * tau) / 8, h), [0, 0, 2.37]);
    return;
  }
  if (!bin) {
    ring(0.02, h - 0.02, 1, iron, true);
    const level = h * (0.81 - 0.49 * m.wear);
    disk(level, m.winter ? 0xcadddd : 0x377888, 0.96);
    for (let i = 0; i < 7; i++) {
      const y = (i - 3) * ry * 0.177,
        x = Math.sin(i * 7) * rx * 0.52;
      m.face(
        i % 2 ? 0x79b1b8 : 0x528b9e,
        [x - 0.15, y, level],
        [x + 0.12, y, level],
        [x + 0.17, y + 0.028, level],
        [x, y + 0.029, level],
      );
    }
    m.rod([-0.43, 0, 0.01], [-0.43, 0, h + 0.12], 0.026, steel);
    m.rod([-0.43, 0, h + 0.12], [-0.25, 0, h + 0.12], 0.03, zinc);
    m.box(-0.21, 0, h + 0.047, 0.13, 0.09, 0.073, rust);
  }
  const bands = bin ? 13 : 4;
  for (let k = 0; k < bands; k++) {
    const z = (k * h) / bands;
    ring(z, h / bands, 1, k === 0 ? 0x737369 : 0xb7c3c2);
    ring(z, 0.022, 1.008, 0x566262);
    ring(z + 0.022, 0.016, 1.01, 0xdde5df);
  }
  ring(h - 0.044, 0.059, 1.027, ivory);
  for (let i = 0; i < n; i++) {
    const a = (tau * i) / n,
      b = (tau * (i + 1)) / n;
    if (!bin) m.face(zinc, point(a, h, 0.925), point(a, h, 1.03), point(b, h, 1.03), point(b, h, 0.925));
    else {
      const peak: V = [0, 0, 2.32];
      m.face(
        m.winter ? 0xe6ecee : shade(m.variant ? 0x79918c : 0xa8b9bd, 0.86 + 0.22 * Math.cos(a + 0.8)),
        point(a, h, 1.073),
        point(b, h, 1.073),
        peak,
      );
      if (i % 2 === 0) m.face(steel, point(a, h, 1.075), point(a + 0.037, h, 1.075), peak);
    }
  }
  if (!bin) return;
  disk(2.32, iron, 0.24);
  disk(2.355, zinc, 0.21);
  for (let i = 0; i < 8; i++) {
    const t = (i * tau) / 8;
    if (Math.cos(t) * m.front + Math.sin(t) * m.side <= 0) continue;
    m.rod(point(t, 0.04, 1.02), point(t, h, 1.02), 0.018, steel);
  }
  if (m.wear >= 0.5) return;
  const dir = 1.08;
  if (Math.cos(dir) * m.front + Math.sin(dir) * m.side < 0) return;
  for (const k of [-0.19, 0.19])
    m.rod(point(dir + k, 0.1, 1.09), point(dir + k, h + 0.12, 1.09), 0.016, rust);
  for (let j = 0; j < 12; j++)
    m.rod(point(dir - 0.19, 0.2 + j * 0.15, 1.09), point(dir + 0.19, 0.2 + j * 0.15, 1.09), 0.012, ivory);
}
function windpump(m: Shop) {
  const radius = (z: number) => 0.428 - z * 0.093;
  const n = Math.sign(m.front) || 1,
    k = Math.sign(m.side) || 1;
  for (const i of [-n, n])
    for (const j of [-k, k]) {
      const pole = (z: number): V => [i * radius(z), j * radius(z), z];
      m.box(i * 0.42, j * 0.42, 0, 0.155, 0.155, 0.15, 0x9c9485);
      m.rod(pole(0.08), pole(3.56), 0.035, zinc);
      for (let s = 0; s < 4; s++) {
        const z = 0.19 + s * 0.81,
          end = z + 0.81;
        const next = (z: number): V => [j * radius(z), -i * radius(z), z];
        m.rod(pole(end), next(end), 0.026, steel);
        m.rod(pole(z), next(end), 0.017, iron);
        if (!m.shadow) m.rod(pole(end), next(z), 0.013, steel);
      }
    }
  m.rod([0, 0, 0.11], [0, 0, 3.65], 0.025, rust);
  m.box(0, 0, 3.45, 0.41, 0.38, 0.17, steel);
  const wheel = () => {
    const at = (a: number, r: number, d = 0): V => [0.31 + d, Math.cos(a) * r, 3.88 + Math.sin(a) * r];
    for (let i = 0; i < 18; i++) {
      const a = (tau * i) / 18,
        b = (tau * (i + 1)) / 18;
      if (m.wear >= 0.5 && (i === 3 || i === 2 || i === 15)) continue;
      const bent = m.wear > 0.58 && i % 4 === 0 ? 0.23 : 0;
      m.face(
        i % 3 ? 0xc0c9c4 : 0x91a6ac,
        at(a, 0.31),
        at(a - 0.07, 0.73, bent),
        at(b - 0.13, 0.73, 0.11 + bent),
        at(b - 0.1, 0.32, 0.06),
      );
      if (!m.shadow)
        m.face(ivory, at(a, 0.31), at(a - 0.07, 0.73, bent), at(a - 0.03, 0.73, bent), at(a + 0.06, 0.31));
      if (i % 3 === 0) m.rod(at(a, 0), at(a, 0.67), 0.012, steel);
      m.rod(at(a, 0.33), at(b, 0.33), 0.014, iron);
      m.rod(at(a, 0.688), at(b, 0.688), 0.011, zinc);
    }
    m.box(0.35, 0, 3.8, 0.18, 0.18, 0.16, red);
  };
  if (n < 0) wheel();
  m.rod([-0.12, 0, 3.89], [-1.27, 0, 3.89], 0.038, steel);
  m.rod([-0.16, 0, 3.78], [-1.24, 0, 3.56], 0.021, rust);
  m.face(ivory, [-0.74, 0, 3.76], [-0.74, 0, 4.01], [-1.45, 0, 4.22], [-1.34, 0, 3.51]);
  m.face(red, [-1.23, 0, 3.56], [-1.33, 0, 4.18], [-1.45, 0, 4.22], [-1.34, 0, 3.51]);
  m.box(0, 0, 3.61, 0.32, 0.24, 0.34, iron);
  m.rod([0, 0, 3.88], [0.31, 0, 3.88], 0.06, zinc);
  if (n > 0) wheel();
}

export type EquipmentPainter = Pick<Shop, 'side'|'front'|'shadow'|'winter'|'variant'|'wear'|'box'|'drum'|'rod'|'face'>;
export const implementPaint = [red, 0x4b805f];
export function implement(m: EquipmentPainter, color = implementPaint[m.variant ? 1 : 0]) {
  const near = Math.sign(m.side) || 1;
  const wheel = (j: number) => m.drum(-0.5, j * 0.402, 0.252, 0.247, 0.153, rubber);
  wheel(-near);
  for (const k of [-1, 1]) {
    m.rod([0.26, k * 0.33, 0.31], [0.91, 0, 0.31], 0.046, color);
    m.box(-0.18, k * 0.29, 0.39, 1.16, 0.078, 0.089, color);
    for (let j = 0; j < 5; j++) {
      const a = -0.739 + j * 0.235;
      m.rod([a, k * 0.25, 0.43], [a - 0.077, k * 0.24, 0.12], 0.021, iron);
      m.rod([a - 0.077, k * 0.24, 0.12], [a - 0.16, k * 0.24, 0.036], 0.036, steel);
    }
  }
  m.box(0.846, 0, 0.282, 0.21, 0.12, 0.083, steel);
  m.box(0.9, 0, 0.36, 0.05, 0.05, 0.073, iron);
  m.box(-0.51, 0, 0.22, 0.1, 0.839, 0.105, iron);
  for (const i of [-0.7, -0.2, 0.29]) m.box(i, 0, 0.351, 0.109, 0.851, 0.125, color);
  m.box(-0.27, 0, 0.46, 0.58, 0.78, 0.223, color);
  m.box(-0.27, 0, 0.68, 0.655, 0.83, 0.06, iron);
  if (m.wear < 0.5) {
    // Split hopper with a seed feed and fluted side guards.
    const lid = m.winter ? ivory : sun;
    for(const x of [-.431,-.109]){
      m.box(x,0,.74,.304,.813,.052,lid);
      m.box(x,0,.79,.184,.574,.061,iron);
      m.box(x,0,.853,.146,.53,.012,m.variant?0xad8346:0xd2a357);
      for(const y of [-.177,0,.177])m.box(x,y,.867,.179,.019,.013,zinc);
      for(const y of [-.316,.316])m.box(x,y,.79,.118,.044,.047,steel)
    }
    m.box(-.269,0,.798,.027,.79,.064,color);
    for(let j=0;j<5;j++)m.box(-.491+j*.112,near*.398,.48,.021,.034,.19,steel)
  }
  else m.box(-0.27, 0, 0.738, 0.55, 0.697, 0.02, ink);
  m.box(-0.27, near * 0.4, 0.537, 0.36, 0.013, 0.082, ivory);
  if (m.wear >= 0.5)
    for (let k = 0; k < 4; k++)
      m.rod([-0.57 + k * 0.17, 0.38, 0.46], [-0.57 + k * 0.17, -0.38, 0.46], 0.012, steel);
  for(const x of [-.739,-.504,-.269,-.034,.201]){
    m.rod([x,.322,.454],[x+.072,.273,.177],.019,zinc);
    m.box(x+.058,.306,.137,.068,.29,.052,color);
  }
  wheel(near);
}

function solar(m: Shop) {
  const z = (y: number) => 0.793 - y * 0.504;
  for (const x of [-0.81, 0.81]) {
    m.box(x, 0, 0, 0.19, 0.231, 0.098, 0x999589);
    m.box(x, 0, 0.09, 0.073, 0.073, 0.67, steel);
    for (const s of [-1, 1]) m.rod([x, 0, 0.27], [x, s * 0.51, z(s * 0.51) - 0.056], 0.022, iron);
    m.rod([x, -0.621, z(-0.621) - 0.026], [x, 0.62, z(0.62) - 0.026], 0.044, zinc);
  }
  const panel = (x: number, y: number, w: number, d: number, c: number, h = 0) => {
    const p = (u: number, v: number): V => [u, v, z(v) + h];
    m.face(c, p(x, y), p(x + w, y), p(x + w, y + d), p(x, y + d));
  };
  panel(-1.12, -0.62, 2.24, 1.24, zinc);
  if (m.shadow) return;
  for (let i = 0; i < 2; i++) {
    const x = -1.086 + 1.102 * i;
    panel(x, -0.58, 1.063, 1.16, 0x7193b3);
    for (let k = 0; k < 5; k++)
      for (let j = 0; j < 6; j++) {
        const u = x + 0.016 + 0.208 * k,
          v = -0.566 + j * 0.191;
        const broken = i === 1 && m.wear > 0.22 && k + j > 10 - m.wear * 7;
        panel(u, v, 0.198, 0.18, broken ? 0x142233 : (j + k) % 4 ? 0x213e64 : 0x2e517a, 0.003);
        if (broken) {
          m.face(0x8dabbc, [u, v, z(v)], [u + 0.16, v, z(v)], [u + 0.11, v + 0.11, z(v + 0.11)]);
        } else panel(u + 0.093, v, 0.008, 0.18, 0x527098, 0.005);
      }
  }
  if (m.winter) panel(-1.09, 0.38, 2.18, 0.211, 0xe0e5df, 0.02);
  m.rod([-1.12, 0.62, z(0.62)], [1.12, 0.62, z(0.62)], 0.028, ivory);
}

// A sheared trestle folds at the braces. The drum stays rigid, rotating
// about the edge of its plinth as it falls through the former support.
export function dropStandpipe(g: Graphics, s: import("../../sim/deluge").Outlet, winter: boolean) {
  const height = s.fall!;
  const time = Math.max(0, Math.sqrt(2 * height / 9.81) + s.age);
  const f = Math.min(1, 4.905 * time * time / height);
  const c = Math.cos(.62*f), a = Math.sin(.62*f);
  const buckle = ([x,y,z]: V): V => {
    const part = Math.min(1, z / height);
    const along = x*s.dx + y*s.dy;
    const off = (c-1)*along*part + a*Math.max(0,z-height) + f*part*.66;
    return [x+s.dx*off,y+s.dy*off,Math.max(0,z - part*f*(height-.53) -
      part*along*a + (c-1)*Math.max(0,z-height))];
  };
  supply(new Shop(g,[s.x,s.y,0],0,false,f*.58,winter,s.standpipe,0,0,1,buckle),"farm-standpipe");
}

// Intact props and workshop vehicles use the same full mesh, including
// both sides of the tank, the pump, hitch, wheel hubs and tyre profiles.
export function fieldEquipment(m: Model, variant: number, water: boolean, winter=false, wear=0, paint?:number) {
  const painter: EquipmentPainter = {
    side: 1,
    front: 0,
    shadow: false,
    wear,
    winter,
    variant,
    box: (...args) => m.box(...args),
    rod: (...args) => m.rod(...args),
    drum: (x, y, z, r, w) => m.wheel(x, y, z, r, w, gold),
    face: (c, ...p) => m.face(c, p),
  };
  // Include the far side of the tank for the orbit camera.
  if (water) supply({ ...painter, side: 0 }, 'water-trailer', paint);
  else implement(painter, paint);
}

export function equipment(g: Graphics, p: Prop, season: SeasonId, shadow = false, art?: import("../../world/catalog").VehicleArt) {
  if (!ids.has(p.assetId)) return false;
  if (p.broken) return true;
  const wear = 1 - p.hp / p.maxHp;
  const tilt = p.pose.lean * 0.235;
  const x = p.x + p.w * .5, y = p.y + p.d * .5, angle = p.heading + p.pose.roll;
  const height = 1 - p.pose.crush * .67 - tilt * tilt * .5, winter = season === "winter";
  const leanX = p.pose.leanX * tilt, leanY = p.pose.leanY * tilt;
  const water = p.assetId === "water-trailer";
  if (!shadow && (water || p.assetId === "farm-implement")) {
    drawModel(g, [p.assetId, p.variant, winter, wear, art?.color].join(":"), x, y, p.elev,
      m => fieldEquipment(m, p.variant, water, winter, wear, art?.color), {
        angle, sx: art?.sx, sy: art?.sy, sz: height * (art?.sz ?? 1),
        leanX: leanX / height, leanY: leanY / height,
      });
    return true;
  }
  const m = new Shop(
    g,
    [x, y, p.elev],
    angle,
    shadow,
    wear,
    winter,
    p.variant,
    leanX,
    leanY,
    height,
    art && (([x, y, z]) => [x * art.sx, y * art.sy, z * art.sz]),
  );
  switch (p.assetId) {
    case "propane-tank":
      bottle(m);
      break;
    case "windpump":
      windpump(m);
      break;
    case "solar-panel":
      solar(m);
      break;
    case "farm-implement":
      implement(m, art?.color);
      break;
    case "hay-bale-square":
    case "hay-bale-round":
      bale(m, p.assetId === "hay-bale-round");
      break;
    default:
      if (tankSizes.some(([id]) => id === p.assetId)) supply(m, p.assetId, art?.color);
      else tank(m, p.assetId === "grain-bin", p.assetId === "water-trough");
  }
  return true;
}

// Preserve identifiable pieces after the collision recipe has released them.
// Each follows the existing debris body's translation, spin and crush.
export function wreck(g: Graphics, r: Rubble) {
  const w = r.w,
    d = r.d,
    h = Math.max(0.054, r.thickness);
  if (!["rungs", "lid", "hay", "joist", "reel", "vanes", "harrow", "tin", "pv", "basin"].includes(r.skin))
    return false;
  const m = new Shop(g, [r.x, r.y, r.elev], r.heading);
  switch (r.skin) {
    case "reel":
      m.drum(0, 0, d * 0.37, d * 0.37, w * 0.95, 0xd39b43, true);
      break;
    case "rungs":
      for (const i of [-1, 1]) m.box(0, i * d * 0.45, 0, w, 0.044, 0.043, rust);
      for (let i = 0; i < 10; i++) m.box((w * (i - 4.5)) / 10, 0, 0.027, 0.036, d, 0.04, zinc);
      break;
    case "lid":
      m.box(0, 0, 0, w, d, 0.058, sun);
      for (const i of [-1, 1]) m.box(i * w * 0.44, 0, 0.056, 0.025, d, 0.035, steel);
      break;
    case "joist":
    case "hay": {
      const hay = r.skin === "hay";
      const H = hay ? h + 0.25 : h;
      for (let i = 0; i < 4; i++)
        m.box(
          (i % 2) * w * 0.043,
          (i - 1.5) * d * 0.25,
          0,
          w * 0.94,
          d * 0.238,
          H,
          shade(hay ? sun : 0x956442, 0.84 + i * 0.052),
        );
      for (const i of [-1, 1]) {
        m.box(i*w*.31, 0, H, .047, d*(hay?.64:1), .032, hay ? rust : 0x634329);
        if (hay) for (let j=0;j<6;j++) m.rod([w*.41*i,d*(j-3)*.15,H*.5],[w*(.56+.09*Math.sin(j))*i,d*(j-3)*.21,.06],.024, sun);
      }
      break;
    }
    case "basin":
      for (let i=0;i<14;i++) {
        const rim=(k:number,s:number): V => [w*.5*s*Math.cos(k*Math.PI/7),d*.5*s*Math.sin(k*Math.PI/7),s*(h+.08*Math.sin(k*3))];
        m.face(i%2 ? steel : zinc,rim(i,.1),rim(i,.89),rim(i+1,.89),rim(i+1,.1));
        m.face(0xd6d9cd,rim(i,.89),rim(i,1),rim(i+1,1),rim(i+1,.89));
      }
      break;
    case "vanes":
      for (let i = 0; i < 14; i++) {
        if (i===2 || i===9 || i===10) continue;
        const p = (a: number, s: number): V => [
          w * Math.cos(a) * s,
          d * Math.sin(a) * s,
          h + s * 0.21 * (i % 3),
        ];
        m.face(i % 2 ? zinc : steel, p(i * 0.45, 0.06), p(i * 0.45, 0.53), p(i * 0.45 + 0.32, 0.54));
      }
      m.box(0, 0, h, 0.17, 0.17, 0.076, red);
      break;
    case "harrow":
      for (const i of [-1, 1]) m.box(0, i * 0.32 * d, 0, w, 0.068, 0.09, red);
      for (let i = 0; i < 5; i++) m.box((i - 2) * w * 0.21, 0, 0.086, 0.067, d, 0.061, iron);
      m.drum(-w * 0.28, d * 0.3, 0.217, 0.177, 0.13, rubber);
      break;
    case "pv":
      m.box(0, 0, 0, w, d, h, zinc);
      for (let x = 0; x < 6; x++)
        for (let y = 0; y < 3; y++)
          if (x + y < 7)
            m.box((w * (x - 2.5)) / 6, (d * (y - 1)) / 3, h, w * 0.155, d * 0.304, 0.022, 0x294466);
      break;
    default:
      for (let i = 0; i < 10; i++) {
        const z = h * (i % 2 ? 0.93 : 1.41);
        m.box((i - 4.5) * w * 0.1, 0, 0, w * 0.101, d, z, i % 2 ? steel : zinc);
      }
      m.rod([-w / 2, -d / 2, h], [w / 2, -d * 0.29, h + 0.17], 0.03, rust);
  }
  return true;
}
