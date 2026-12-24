import type { Graphics } from 'pixi.js';
import type { Dozer } from '../vehicle/dozer';
import { ISO_Z } from '../game/constants';
import { clamp } from '../game/math';
import { worldToScreen } from '../world/iso';
import { cityArt } from './cityArt';
import { project } from './shadowGeometry';

const TAU = Math.PI * 2;
const ochre = 0xe95820,
  cream = 0xfff0c4,
  dark = 0x322a29;
export const fraction = (n: number) => clamp(n, 0, 1);
export const ease = (n: number) => {
  const t = fraction(n);
  return t * t * (3 - 2 * t);
};
type Point = { x: number; y: number };
type Pose = Point & { z: number };
const lerp = (a: number, b: number, t: number) => a + (b - a) * t;
const screen = (p: Pose) => worldToScreen(p.x, p.y, p.z);
const line = (g: Graphics, a: Point, b: Point, color: number, width = 1, alpha = 1) =>
  g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color, width, alpha });
const poly = (g: Graphics, points: Point[], color: number, alpha = 1) =>
  g.poly(points.flatMap((p) => [p.x, p.y])).fill({ color, alpha });

export function airborneDozer(g: Graphics, d: Dozer, p: Pose, angle: number, heading = d.heading) {
  const ground = d.elev ?? 0;
  const shadow = project(p.x, p.y, Math.max(0, p.z - ground));
  const q = worldToScreen(shadow.x, shadow.y, ground);
  g.ellipse(q.x, q.y, 37, 15).fill({ color: 0x1c1920, alpha: 0.36 / (1 + Math.max(0, p.z - ground) * 0.12) });
  cityArt?.drawDozer(g, {
    ...d,
    x: p.x,
    y: p.y,
    elev: p.z,
    heading,
    fall: { source: 'airlift', start: 0, duration: 1, elapsed: 0, vz: 0, angle, spin: 0 },
  });
}

// Each gore's edge is shared with the next. A decreasing rib height and a
// growing wrinkle wave let the same cloth settle into the final ground pile.
function silk(g: Graphics, o: Pose, i: number, fold: number, t: number, load?: Pose) {
  const light = [0xffedba, 0xff752a, 0xfff6cc, 0xf35e1a],
    shade = [0xd3b687, 0xba421e, 0xe3c686, 0xc5441b];
  const width = lerp(1.68, 0.98, fold),
    rise = lerp(1.53, 0.24, fold);
  const vertex = (j: number, r: number) => {
    const a = (TAU * j) / 24 + i * 0.72,
      flute = Math.sin(7 * a + 1.1 * i);
    const radius = width * r * (1 + fold * (0.16 * flute + 0.15 * Math.cos(3 * a)));
    const crease = fold * r * (flute * 0.17 + (j % 2 ? -0.12 : 0.12) + (1 - r) * 0.5 * Math.sin(4 * a + i));
    const h = rise * Math.sqrt(1 - r * r) + (j % 2 ? -0.09 : 0) * r + crease;
    return worldToScreen(
      o.x + radius * Math.cos(a) * (1 - 0.34 * fold) + 0.15 * h * Math.sin(3 * t + i) * (1 - fold),
      o.y + radius * Math.sin(a) + 0.26 * fold * Math.sin(5 * a + i) * r,
      o.z + Math.max(-0.115, h)
    );
  };
  if (load) {
    for (let j = 0; j < 24; j += 4) {
      const v = vertex(j, 1),
        a = worldToScreen(load.x + (j < 12 ? -0.54 : 0.54), load.y + (j % 8 ? -0.45 : 0.45), load.z + 1.12);
      const sag = 12 * fold * (1 - fold);
      const join = { x: (v.x + a.x) * 0.5 + 18 * fold, y: (v.y + a.y) * 0.5 + sag };
      g.moveTo(v.x, v.y)
        .quadraticCurveTo(join.x, join.y, a.x, a.y)
        .stroke({ width: 1.35, color: 0x322a27, alpha: 0.76 * (1 - fold) });
      g.moveTo(v.x, v.y)
        .quadraticCurveTo(join.x, join.y, a.x, a.y)
        .stroke({ width: 0.67, color: cream, alpha: 0.95 * (1 - fold) });
    }
  }
  for (let k = 0; k < 24; k++) {
    const j = (k % 2 ? 15 + (k + 1) / 2 : 15 - k / 2) % 24;
    const sun = Math.cos((TAU * (j + 0.5)) / 24 + i * 0.72 - 0.9);
    const a = vertex(j, 1),
      b = vertex(j + 1, 1),
      m = vertex(j, 0.76),
      n = vertex(j + 1, 0.76),
      peak = vertex(j, 0);
    const index = (Math.floor(j / 2) + i) % 4;
    poly(g, [a, b, n, m], shade[index]);
    poly(g, [m, n, peak], ((fold > 0.6 ? j % 2 === 1 : sun > 0.5) ? shade : light)[index]);
    line(g, a, b, dark, 0.75, 0.55);
    if (j % 2 === 0) {
      line(g, a, m, dark, 0.7, 0.49);
      line(g, m, peak, dark, 0.7, 0.49);
    }
  }
  if (fold < 1) {
    const cap = vertex(0, 0);
    g.ellipse(cap.x, cap.y, 4 * (1 - fold), 1.9 * (1 - fold)).fill(dark);
  }
}

export function chutes(g: Graphics, heap: Pose, t = 4, load?: Pose) {
  for (const i of [0, 1, 2]) {
    const fold = ease((t - 1.87 - i * 0.09) / 0.94);
    const x = heap.x + (i - 1) * 0.74,
      y = heap.y + (i === 2 ? 0.38 : -0.24);
    const at: Pose = { x, y, z: heap.z + 0.16 + i * 0.07 };
    if (load && fold < 1) {
      const side = (i - 1) * 1.53;
      at.x = lerp(load.x + side + 0.24 * Math.sin(t * 3 + i), x, fold);
      at.y = lerp(load.y - side + 0.17 * Math.cos(t * 4 + i), y, fold);
      at.z = lerp(load.z + (i === 1 ? 8.6 : 6.25) + 0.19 * Math.sin(i + 4 * t), at.z, fold * fold);
    }
    if (fold > 0.75) {
      const p = worldToScreen(x, y, heap.z);
      g.ellipse(p.x, p.y, 31, 13).fill({ color: dark, alpha: (fold - 0.75) * 0.85 });
    }
    silk(g, at, i, fold, t, load);
  }
}

/** The cargo clears the top of the frame just after the wing passes the landing site. */
export function landing(g: Graphics, d: Dozer, heap: Pose, t: number, skyHeight: number, shadowRun: number) {
  if (t < 0.52) sweep(g, d, shadowRun * ((t + 0.24) / 0.7), 1 - ease((t - 0.23) / 0.29));
  if (t < 0) return;
  const aboveFrame = ((skyHeight / 2 + 100) / ISO_Z) * (1 - fraction(t / 0.72)) ** 2;
  const f = fraction(t / 1.92),
    swing = Math.sin(f * 5.5) * (1 - f);
  const h = Math.max(0, t - 1.92),
    bounce = Math.sin(fraction(h / 0.31) * Math.PI);
  const at = {
    x: d.x + 1.75 * swing,
    y: d.y - 0.8 * swing,
    z: (d.elev ?? 0) + aboveFrame + 15 * (1 - f) + bounce * 0.29,
  };
  if (f < 1) {
    const floor = worldToScreen(d.x, d.y, d.elev);
    const shadow = ease(t / 0.4) * (0.09 + 0.15 * f);
    g.ellipse(floor.x, floor.y, 43 + (1 - f) * 25, 18 + (1 - f) * 12).fill({ color: dark, alpha: shadow });
  }
  airborneDozer(g, d, at, 0.16 * swing + 0.08 * bounce);
  chutes(g, heap, t, at);
  if (h > 0 && h < 0.56) {
    const p = worldToScreen(d.x, d.y, d.elev);
    g.ellipse(p.x, p.y, 44 + h * 118, 22 + h * 59).stroke({ width: 4, color: cream, alpha: 0.52 * (1 - h / 0.56) });
  }
}

/** Moving ground silhouette of the same twin-tail, eight-engine flying boat. */
function sweep(g: Graphics, d: Dozer, distance: number, opacity = 1) {
  const u = Math.cos(d.heading),
    v = Math.sin(d.heading);
  const shape = (a: number, b: number) => worldToScreen(d.x + a * u - b * v, d.y + a * v + b * u, d.elev);
  const sides: Point[] = [];
  for (const s of [-1, 1]) {
    const wing = [
      [10, 0],
      [9, 1.4],
      [5, 2.5],
      [3.4, 2.5],
    ];
    for (let i = 0; i < 4; i++) {
      const x = 4 + i * 2.85,
        y = 3.6 - i * 0.48;
      wing.push([y, x - 0.65], [y + 0.98, x - 0.57], [y + 1.16, x], [y + 0.98, x + 0.57], [y, x + 0.65]);
    }
    wing.push(
      [1, 17],
      [0.54, 18],
      [-0.5, 18],
      [-1.64, 17],
      [-1, 2.6],
      [-6, 2.4],
      [-8, 6],
      [-9.3, 6],
      [-9, 2],
      [-9.5, 0]
    );
    const points = wing.map(([a, b]) => shape(distance + a * 0.94, b * s * 0.94));
    sides.push(...(s < 0 ? points : points.reverse()));
  }
  poly(g, sides, 0x0c1525, 0.53 * opacity);
}

export function recovery(g: Graphics, d: Dozer, p: Pose, t: number, tilt: number, still: boolean) {
  const dx = Math.cos(d.heading),
    dy = Math.sin(d.heading);
  if (!still && t > 0.55 && t < 3.48) sweep(g, d, (t - 1.95) * 38);
  const rise = ease(t / 1.06),
    snag = ease((t - 1.65) / 0.59);
  const length = rise * 10.3,
    lead = snag * 9 + 0.42 * Math.sin(t * 4) * rise;
  const at = { x: p.x + lead * dx, y: p.y + lead * dy, z: p.z + 1.4 + length - snag * 1.05 };
  const a = screen(at);
  airborneDozer(g, d, p, tilt, d.heading + 0.41 * Math.sin(12 * t) * snag);
  if (!rise || still) return;
  for (const side of [-1, 1]) {
    const anchor = worldToScreen(p.x + side * 0.63 * dy, p.y - side * 0.63 * dx, p.z + 1.24);
    line(g, anchor, a, 0x211d1b, 3);
    line(g, anchor, a, 0xffed9b, 1.4);
  }
  if (snag > 0) {
    const tow = worldToScreen(at.x + dx * snag * 65, at.y + dy * snag * 65, at.z + snag * 21);
    line(g, a, tow, dark, 3);
    line(g, a, tow, cream, 1.4);
  }
  // Inflating striped envelope, neck, and tied-off tail.
  const radius = 1.12 * ease(t / 0.4);
  const panel = (angle: number, h: number) => {
    const r = radius * Math.sqrt(Math.max(0, 1 - (h - 1) ** 2)) * (0.83 + 0.17 * h);
    return worldToScreen(at.x + r * Math.cos(angle), at.y + r * Math.sin(angle), at.z + radius * h * 1.55);
  };
  for (let i = 0; i < 24; i++) {
    const j = (i % 2 ? 15 + (i + 1) / 2 : 15 - i / 2) % 24;
    const a = (j * TAU) / 24,
      b = ((j + 1) * TAU) / 24;
    const front = Math.cos(a - 0.79);
    for (let k = 0; k < 10; k++) {
      const l = k * 0.2,
        r = l + 0.2;
      const paint = k === 4 || k === 5 ? cream : front > 0.83 ? 0xd43c23 : front > 0.38 ? ochre : 0xff9d33;
      poly(g, [panel(a, l), panel(b, l), panel(b, r), panel(a, r)], paint);
    }
  }
  const shine = panel(1.77, 1.68);
  g.ellipse(shine.x, shine.y, 6 * radius, 3 * radius).fill({ color: 0xfff6cb, alpha: 0.8 });
  g.circle(a.x, a.y, 4 * rise).fill(navy);
}
const navy = 0x193748;
