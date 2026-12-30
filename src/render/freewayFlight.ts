import type { Graphics } from 'pixi.js';
import { ISO_H, ISO_Z } from '../game/constants';
import type { Dozer } from '../vehicle/dozer';
import { groundZ } from './groundProjection';
import { worldToScreen } from '../world/iso';
import { mixHex, type drawOrientedIsoBox } from './drawIso';
import { illuminate, sideLight } from './lighting';

// Share the exact rigid transform with the four sling hardpoints.
export function flightTransform(d: Dozer) {
  const pitch = d.fall?.angle ?? 0,
    roll = d.fall?.roll ?? 0;
  const sp = Math.sin(pitch),
    cp = Math.cos(pitch),
    sr = Math.sin(roll),
    cr = Math.cos(roll);
  const fx = Math.cos(d.heading),
    fy = Math.sin(d.heading);
  return (x: number, y: number, z: number) => {
    const u = (x - d.x) * fx + (y - d.y) * fy,
      v = (y - d.y) * fx - (x - d.x) * fy;
    const across = v * cr - (z - 0.64) * sr,
      up = v * sr + (z - 0.64) * cr;
    const forward = u * cp + up * sp;
    return {
      x: d.x + fx * forward - fy * across,
      y: d.y + fy * forward + fx * across,
      z: (d.elev ?? 0) + 0.64 + up * cp - u * sp,
    };
  };
}

/** The normal fast box painter assumes a horizontal lid. In flight, pitch
 * every corner of the original model around a common axle, including the
 * tracks, blade and attachments. The underside can face the camera too. */
export function flightPainter(d: Dozer) {
  // The same geometry sits on the local contact plane during rigging.
  // Once under tension the axle takes over, including on an elevated deck.
  const transform = d.fall ? flightTransform(d) : (x: number, y: number, z: number) => ({ x, y, z: z + groundZ(x, y) });
  const faces: { depth: number; xy: number[]; color: number; alpha: number }[] = [];
  function corner(x: number, y: number, z: number) {
    const { x: px, y: py, z: pz } = transform(x, y, z);
    return { ...worldToScreen(px, py, pz), depth: px + py + (pz * 2 * ISO_H) / ISO_Z };
  }
  // Keep thin fittings in the same depth layer as the plate they
  // belong to. A wheel at the far end of a belt otherwise sorts behind
  // the whole track when the chassis turns broadside.
  type Vertex = { x: number; y: number; z: number };
  function surface(vertices: Vertex[], color: number, host?: Vertex) {
    const pts = vertices.map((p) => corner(p.x, p.y, p.z));
    let area = 0,
      depth = 0;
    for (let i = 0; i < pts.length; i++) {
      const a = pts[i]!,
        b = pts[(i + 1) % pts.length]!;
      area += a.x * b.y - a.y * b.x;
      depth += a.depth;
    }
    if (area <= 0.0001) return;
    const key = host ? corner(host.x, host.y, host.z).depth + 0.002 : depth / pts.length;
    faces.push({ depth: key * 4, xy: pts.flatMap((p) => [p.x, p.y]), color, alpha: 1 });
  }
  function quad(a: ReturnType<typeof corner>, b: typeof a, p: typeof a, q: typeof a, color: number, alpha = 1) {
    if ((b.x - a.x) * (p.y - a.y) - (b.y - a.y) * (p.x - a.x) <= 0.0001) return;
    faces.push({
      depth: a.depth + b.depth + p.depth + q.depth,
      xy: [a.x, a.y, b.x, b.y, p.x, p.y, q.x, q.y],
      color,
      alpha,
    });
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
    const face = (i: number, j: number, k: number, l: number, color: number) =>
      quad(points[i]!, points[j]!, points[k]!, points[l]!, color, alpha);
    face(4, 5, 6, 7, illuminate(top, 0.58));
    face(3, 2, 1, 0, illuminate(mixHex(left, 0x7891a8, 0.12), 0.38));
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      const nx = [c, -s, -c, s][i]!,
        ny = [s, c, -s, -c][i]!;
      face(i, j, j + 4, i + 4, illuminate(mixHex(left, right, 0.5 + (nx - ny) * 0.26), sideLight(nx, ny)));
    }
  };
  return {
    box,
    corner,
    surface,
    // Closed section of the ground model's U-shaped blade. All six
    // bays share both rims even when the underside turns toward us.
    blade(
      point: (u: number, z: number, x: number) => { x: number; y: number; z: number },
      steel: number,
      paint: number,
      accent: number
    ) {
      const profile = [
        [0.165, 0, 0xe2e8e6],
        [0.148, 0.045, 0x465767],
        [0.104, 0.102, steel],
        [0.055, 0.273, mixHex(steel, 0xffffff, 0.22)],
        [0.078, 0.481, steel],
        [0.125, 0.627, 0xd7e3e4],
        [-0.087, 0.627, 0x435461],
        [-0.119, 0.1, steel],
        [-0.119, 0, 0x293943],
      ] as const;
      const row = (u: number) =>
        profile.map(([x, z]) => {
          const p = point(u, z, x);
          return corner(p.x, p.y, p.z);
        });
      let a = row(-1);
      for (let i = 0; i < 6; i++) {
        const b = row((i + 1) / 3 - 1);
        for (let k = 0; k < profile.length; k++) {
          const j = (k + 1) % profile.length;
          quad(a[k]!, b[k]!, b[j]!, a[j]!, k === 5 && (i === 0 || i === 5) ? accent : profile[k]![2]);
        }
        const left = i / 3 - 1;
        // One stiffener and a lower wear strip on the reverse of each bay.
        const back = (lo: number, hi: number, z: number, top: number, color: number) => {
          const p = (u: number, t: number) => point(u, t, -0.129 + 0.052 * Math.max(0, t - 0.1));
          surface([p(lo, z), p(lo, top), p(hi, top), p(hi, z)], color, point(left + 1 / 6, 0.364, -0.103));
        };
        back(left, left + 1 / 3, 0.041, 0.143, steel);
        back(left + 0.03, left + 0.069, 0.121, 0.549, 0xa6b9bf);
        if (i === 0)
          surface(
            profile.map(([x, z]) => point(-1, z, x)),
            paint
          );
        if (i === 5) surface(profile.map(([x, z]) => point(1, z, x)).reverse(), paint);
        a = b;
      }
    },
    paint(g: Graphics) {
      faces.sort((a, b) => a.depth - b.depth);
      for (const f of faces) g.poly(f.xy).fill({ color: f.color, alpha: f.alpha });
    },
  };
}
