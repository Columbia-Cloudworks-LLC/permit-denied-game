import type { Graphics } from 'pixi.js';
import { drawWorldPoly } from '../../render/drawIso';
import { shade } from '../../render/palette';
import { box } from '../../render/uraniumSigns';
import { steel } from './art';

export type Point = [number, number, number];
export const iron = 0x354047,
  zinc = 0x899592,
  oxide = 0x9b5736,
  enamel = 0x397772;

export function face(g: Graphics, points: Point[], color: number, alpha = 1) {
  drawWorldPoly(
    g,
    points.map(([x, y, z]) => ({ x, y, z })),
    color,
    alpha,
  );
}

// Project a thin rod edge-on to the isometric camera, including diagonal bracing.
export function rod(g: Graphics, a: Point, b: Point, w: number, c: number, alpha = 1) {
  const [x, y, z] = a,
    [u, v, h] = b;
  const across = u - x - v + y,
    up = ((h - z) * 14) / 22 - (u - x + v - y) / 2;
  const size = w / (Math.hypot(across, up) || 1);
  const side = up * size * 0.5,
    lift = (-across * size * 22) / 14;
  face(
    g,
    [
      [x - side, y + side, z - lift / 2],
      [x + side, y - side, z + lift / 2],
      [u + side, v - side, h + lift / 2],
      [u - side, v + side, h - lift / 2],
    ],
    c,
    alpha,
  );
}

export function drum(g: Graphics, x: number, y: number, z: number, r: number, h: number, c: number, top = c, n = 12) {
  const rim: Point[] = Array.from({ length: n }, (_, i) => [
    x + r * Math.cos((i * 2 * Math.PI) / n),
    y + r * Math.sin((i * 2 * Math.PI) / n),
    z + h,
  ]);
  for (let i = 0; i < n; i++) {
    const a = rim[i],
      b = rim[(i + 1) % n];
    if ((a[0] + a[1] + b[0] + b[1]) / 2 < x + y) continue;
    face(g, [[a[0], a[1], z], [b[0], b[1], z], b, a], shade(c, 0.72 - 0.24 * Math.cos(((i + 0.5) * 2 * Math.PI) / n)));
  }
  face(g, rim, top);
}

export function wheel(g: Graphics, x: number, y: number, z: number, r = 0.32) {
  drum(g, x, y, z, 0.09, 0.44, steel);
  const pts: Point[] = Array.from({ length: 10 }, (_, i) => [
    x + r * Math.sin((i * Math.PI) / 5),
    y + r * Math.cos((i * Math.PI) / 5),
    z + 0.44,
  ]);
  pts.forEach((p, i) => {
    rod(g, p, pts[(i + 1) % 10], 0.077, 0xb34122);
    if (!(i % 2)) rod(g, p, [x, y, z + 0.44], 0.045, 0x953526);
  });
  box(g, x - 0.065, y - 0.065, z + 0.44, 0.13, 0.13, 0.09, 0xeb9e71);
}
