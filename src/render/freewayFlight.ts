import type { Graphics } from 'pixi.js';
import { ISO_H, ISO_Z } from '../game/constants';
import type { Dozer } from '../vehicle/dozer';
import { worldToScreen } from '../world/iso';
import type { drawOrientedIsoBox } from './drawIso';
import { illuminate } from './lighting';

/** The normal fast box painter assumes a horizontal lid. In flight, pitch
 * every corner of the original model around a common axle, including the
 * tracks, blade and attachments. The underside can face the camera too. */
export function flightPainter(d: Dozer) {
  const angle = d.fall!.angle,
    sin = Math.sin(angle),
    cos = Math.cos(angle);
  const fx = Math.cos(d.heading),
    fy = Math.sin(d.heading);
  const faces: { depth: number; xy: number[]; color: number; alpha: number }[] = [];
  function corner(x: number, y: number, z: number) {
    const along = (x - d.x) * fx + (y - d.y) * fy;
    const delta = along * (cos - 1) + (z - 0.64) * sin;
    const px = x + fx * delta,
      py = y + fy * delta,
      pz = d.elev! + 0.64 + (z - 0.64) * cos - along * sin;
    return { ...worldToScreen(px, py, pz), depth: px + py + (pz * 2 * ISO_H) / ISO_Z };
  }
  const box: typeof drawOrientedIsoBox = (_g, x, y, h, w, l, z, height, top, left, right, alpha = 1) => {
    const c = Math.cos(h),
      s = Math.sin(h);
    const points: ReturnType<typeof corner>[] = [];
    for (const lift of [0, height])
      for (let i = 0; i < 4; i++) {
        const u = i < 2 ? w * 0.5 : -w * 0.5,
          v = i === 1 || i === 2 ? l * 0.5 : -l * 0.5;
        points.push(corner(x + u * c - v * s, y + u * s + v * c, z + lift));
      }
    const face = (i: number, j: number, k: number, l: number, color: number) => {
      const a = points[i],
        b = points[j],
        p = points[k],
        q = points[l];
      if ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) <= 0.0001) return;
      faces.push({
        depth: a.depth + b.depth + p.depth + q.depth,
        xy: [a.x, a.y, b.x, b.y, p.x, p.y, q.x, q.y],
        color,
        alpha,
      });
    };
    face(4, 5, 6, 7, illuminate(top, 0.58));
    face(3, 2, 1, 0, illuminate(left, 0.26));
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      face(i, j, j + 4, i + 4, illuminate(i % 2 ? left : right, 0.4));
    }
  };
  return {
    box,
    corner,
    paint(g: Graphics) {
      faces.sort((a, b) => a.depth - b.depth);
      for (const f of faces) g.poly(f.xy).fill({ color: f.color, alpha: f.alpha });
    },
  };
}
