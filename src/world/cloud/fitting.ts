import type { ParticlePool } from '../../fx/particles';
import type { Town } from '../town';
import type { Prop } from '../../structure/types';
import type { Graphics } from 'pixi.js';
import { Part, assembly, clamp } from './rig';
import { steel } from './art';
import { enamel, face, oxide, rod, zinc, type Point } from './metal';

// The two feed pipes and the valve stay independent after the brackets shear.
export function fitting(p: Prop, index: number) {
  const { x, y, elev: z, w } = p;
  const pipes = [enamel, zinc].map((c, i) => {
    const m = new Part(),
      v = y + 0.6 * i;
    m.box(x, v, z + 0.45, w, 0.5, 0.49, c);
    m.box(x + 0.18, v - 0.06, z + 0.39, 0.17, 0.62, 0.61, oxide);
    for (const u of [0.22, w - 0.47]) m.box(x + u, v, z, 0.25, 0.56, 0.46, steel);
    return m;
  });
  const valve = new Part(),
    hub: Point = [x + 0.76, y + 0.78, z + 1.36];
  valve.bar([x + 0.76, y + 0.78, z + 0.93], hub, 0.2, steel, 0.94);
  const edge = (i: number): Point => [
    hub[0] + 0.27 * Math.sin((i * Math.PI) / 5),
    hub[1] + 0.27 * Math.cos((i * Math.PI) / 5),
    hub[2],
  ];
  for (let i = 0; i < 10; i++) {
    valve.bar(edge(i), edge(i + 1), 0.085, 0xb34122, 1.15);
    if (i % 2 === 0) valve.bar(edge(i), hub, 0.047, 0x953526, 1.15);
  }
  valve.box(hub[0] - 0.065, hub[1] - 0.065, hub[2], 0.13, 0.13, 0.09, 0xeb9e71);
  const members = [...pipes, valve];
  p.drawSiteProp = () => {}; // The moving assembly owns the paint in both states.
  const art = assembly('intake-' + index, members);
  function step(dt: number, town: Town, fx: ParticlePool) {
    if (!p.broken) return;
    if (!valve.released) {
      pipes[0].release(1.7, -3.38, 5.3, 2.35, 1.32, 0.94);
      pipes[1].release(-2.1, -1.28, 4.25, 0.56, -1.68, -1.21);
      valve.release(-3.9, -2.16, 11.6, 1.6, 6.1, -5);
      return;
    }
    for (const m of members) m.step(dt, town, fx);
  }
  return { art, step };
}

// Evaluate each droplet from its emission time. Reducing the pump pressure
// affects only new parcels, so the leading edge keeps its momentum.
export function jet(x: number, y: number, j: number, emitted: number, t: number): Point {
  const phase = j * 2.39996;
  const a = phase + 0.21 * Math.sin(8 * emitted + phase);
  const pressure = clamp((2.47 - emitted) * 0.63) * (0.85 + 0.15 * Math.sin(1.74 * j + emitted * 10));
  const v = (4.12 + 2.23 * Math.cos(j * 5.1)) * pressure;
  const lift = (18 + 6.7 * Math.sin(phase * 4)) * pressure;
  return [
    x + 0.18 * Math.cos(phase) + t * v * Math.cos(a),
    y + 0.13 * Math.sin(phase) + t * (v * Math.sin(a) - 0.81),
    0.48 + lift * t - 21 * t * t,
  ];
}

export function spray(g: Graphics, x: number, y: number, age: number) {
  for (let j = 0; j < 31; j++) {
    const period = 0.043 + (j % 4) * 0.007;
    const start = (j % 7) * 0.009;
    const recent = Math.min(Math.floor((age - start) / period), Math.floor((2.39 - start) / period));
    for (let k = recent; k >= 0; k--) {
      const emitted = start + k * period,
        t = age - emitted;
      if (t > 1.32) break;
      const p = jet(x, y, j, emitted, t);
      const a = clamp((2.47 - emitted) * 1.48);
      const c = (j + k) % 5 === 1 ? 0xf2ffff : j % 3 ? 0x9ddfee : 0x63b5d9;
      if (p[2] <= 0) {
        if (p[2] > -1.45 && k % 3 === 0) {
          const u = p[0],
            v = p[1],
            r = 0.14 - 0.19 * p[2];
          for (let m = 0; m < 3; m++)
            rod(
              g,
              [u, v, 0.08],
              [u + r * Math.sin(m * 2), v + r * Math.cos(m * 2), 0.21 + r],
              0.055,
              0xd3f2f5,
              a * 0.68,
            );
        }
        continue;
      }
      const from = jet(x, y, j, emitted, Math.max(0, t - period * Math.max(0.18, 1 - t)));
      rod(g, from, p, (0.062 + 0.112 * clamp(1 - t * 1.45)) * a, c, a * (0.5 + 0.28 * Math.cos(k + j)));
    }
  }
  // Fine entrained mist clears last.
  for (let i = 0; i < 14; i++) {
    const t = (age * 1.36 + i * 0.378) % 1;
    const u = x + Math.cos(i * 6.9) * t * 1.55,
      v = y + Math.sin(i * 5.1) * t * 1.28 - t;
    const h = t * (4.2 + 1.43 * Math.sin(i)) * clamp((3 - age) * 0.69);
    const r = 0.14 + 0.54 * t;
    face(
      g,
      Array.from({ length: 8 }, (_, k) => {
        const side = r * Math.cos(0.7854 * k);
        return [u + side, v - side, Math.max(0.1, h + 2 * r * Math.sin(0.7854 * k))];
      }),
      0xd4efed,
      0.16 * Math.sin(t * Math.PI) * clamp((3.08 - age) * 1.3) * clamp((age - t * 0.54) * 4),
    );
  }
}
