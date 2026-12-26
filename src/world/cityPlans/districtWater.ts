import type { Graphics } from 'pixi.js';
import { drawWorldPoly } from '../../render/drawIso';
import type { DecorPiece } from '../../render/cityDecor';
import { depthKey } from '../iso';
import type { Cmd } from '../../render/WorldRenderer';
import type { Town } from '../town';
import { POOL, SCAR_STRIDE } from '../../sim/reflectingPool';
const { x, y, w, d, level } = POOL;
type P = [number, number, number?];
const rand = (i: number) => {
  const f = Math.sin(1.32 + i * 97.17) * 12343.5;
  return f - Math.floor(f);
};
function face(g: Graphics, c: number, a: number, ...points: P[]) {
  drawWorldPoly(
    g,
    points.map(([x, y, z = level]) => ({ x, y, z })),
    c,
    a,
  );
}
function patch(g: Graphics, x: number, y: number, w: number, d: number, c: number, a = 1) {
  face(g, c, a, [x, y], [x + w, y], [x + w, y + d], [x, y + d]);
}
export function paintBasin(g: Graphics, t: Town) {
  for (const [inset, c] of [
    [-1.55, 0xb0a894],
    [-1.29, 0xe8e0c8],
    [-0.44, 0xb3ae9f],
    [-0.31, 0xfff9e5],
    [0, 0x2e626b],
    [0.26, 0x408397],
    [0.9, 0x4d95a8],
    [2, 0x5eacc0],
    [4, 0x67b2c6],
  ]) {
    patch(g, x + inset, y + inset, w - 2 * inset, d - 2 * inset, c);
  }
  if (t.frozen) patch(g, x, y, w, d, 0xc8dfdb, 0.33);
  for (let i = 0; i < w; i += 2.5) {
    for (const j of [-1.42, d]) patch(g, x + i, y + j, 0.044, 1.42, 0x968f84);
    if (i % 5 === 0) patch(g, x + i, y, 0.05, d, 0x2e627a, 0.18);
  }
  for (let j = 2.6; j < d; j += 5) patch(g, x, y + j, w, 0.044, 0x327385, 0.19);
  for (let i = 0; i < 760; i++) {
    const px = x + rand(i) * (w - 2.4),
      py = y + rand(i + 788) * (d - 0.25);
    const l = 0.24 + 2 * rand(i + 105);
    face(
      g,
      i % 3 ? 0xc9fbff : 0x256585,
      0.12 + rand(i + 95) * 0.28,
      [px, py],
      [px + l * 0.57, py - 0.046],
      [px + l, py + 0.05],
      [px + l * 0.42, py + 0.11],
    );
  }
}
const ice = 0xf1ffff,
  foam = 0xa9eff6;
function spray(g: Graphics, a: number, b: number, h: number, r: number, alpha: number, color = ice) {
  face(g, color, alpha, [a - r, b, h], [a, b - r, h + r * 1.46], [a + r, b, h], [a, b + r, h - r]);
}
// Broken, foamy spray fronts viewed edge-on in the camera plane.
function froth(g: Graphics, point: P, r: number, alpha: number, color: number) {
  const [x, y, z = level] = point;
  const arc: P[] = [];
  for (let i = 0; i < 9; i++) {
    const theta = (i * Math.PI * 2) / 9,
      h = r * Math.cos(theta) * 0.45;
    arc.push([x + h, y - h, z + r * Math.sin(theta) * 0.79]);
  }
  face(g, color, alpha, ...arc);
}
// Keep changing surfaces out of the terrain cache. Only the lining strips
// the blade touched need a new mesh. The reflection vanishes as the shaft tips.
export function poolDecor(t: Town, list: DecorPiece[], standing: boolean) {
  const pool = t.shallowWater;
  if (!pool) return;
  if (standing)
    list.push({
      x: 368,
      y,
      w: 45,
      d,
      h: 1,
      cmd: {
        key: 'dc:reflection',
        retain: true,
        version: t.seed,
        depth: depthKey(368, y),
        run: (g) => {
          for (let i = 0; i < 112; i++) {
            const px = 412.65 - i * 0.37,
              half = i < 90 ? 2.65 + (90 - i) * 0.008 : (2.65 * (112 - i)) / 22,
              offset = (rand(i) - 0.5) * 0.85;
            patch(g, px, 399.7 - half + offset, 0.33, half, 0xf9f6da, 0.54);
            patch(g, px, 399.7 + offset, 0.33, half, 0xd9e1d3, 0.35);
          }
        },
      } as Cmd,
    });
  for (const [strip, marks] of pool.scars) {
    const start = x + strip * 16;
    list.push({
      x: start,
      y,
      w: 16,
      d,
      h: 0.35,
      cmd: {
        key: 'dc:lining:' + strip,
        version: marks.size,
        retain: true,
        depth: depthKey(start, y) - 1,
        run: (g) => {
          for (const k of marks) {
            const u = x + (k % SCAR_STRIDE) / 2,
              v = y + Math.floor(k / SCAR_STRIDE) / 2;
            const top = Math.min(y + d, v + 0.5);
            patch(g, u, v, 0.5, top - v, rand(k) > 0.5 ? 0x315e66 : 0x376b75, 0.8);
            const r = rand(2 * k + 3),
              q = rand(k * 3 + 5),
              s = rand(k + 77);
            if (q < 0.83)
              face(g, 0x152f3e, 0.65, [u + r * 0.32, v], [u + 0.5, top - 0.22 * q], [u + 0.14, top], [u, v + 0.35 * s]);
            if (r > 0.28)
              face(
                g,
                q < 0.6 ? 0x8aaba9 : 0xc4cebe,
                0.65,
                [u + 0.3 * s, v + 0.32 * q],
                [u + 0.1 + 0.39 * q, top - 0.05],
                [u + 0.32, v + 0.2 * r, level + 0.13 * s],
              );
            if (s < 0.29)
              face(
                g,
                0xd7d9c7,
                0.64,
                [u + 0.47, v + 0.1],
                [u + 0.43, top - 0.18 * q],
                [u + 0.1 + 0.29 * q, v + 0.27, level + 0.31 * s],
              );
            if (r < 0.2) face(g, foam, 0.3, [u, v + 0.19], [u + 0.45, v], [u + 0.22, v + 0.09]);
          }
        },
      } as Cmd,
    });
  }
  for (const { x: u, y: v, dx, dy, speed, age, cut } of pool.wakes) {
    const a = 1 - age / 1.28;
    list.push({
      x: u - 4,
      y: v - 4,
      w: 8,
      d: 8,
      h: 4,
      cmd: {
        depth: depthKey(u + 1, v + 1),
        run: (g) => {
          for (const sign of [-1, 1]) {
            const side = sign * (0.78 + age * 1.79);
            const p = (f: number, s: number, z = 0): P => [u + dx * f - dy * s, v + dy * f + dx * s, level + z];
            face(
              g,
              foam,
              0.68 * a,
              p(-0.9, side),
              p(0.62, side - sign * 0.47),
              p(1.13, side),
              p(0.13, side + sign * 0.27),
            );
            face(g, ice, 0.94 * a, p(0.88, side), p(0.31, side + sign * 0.27), p(-0.56, side + sign * 0.25));
            if (age < 0.34) froth(g, p(0.84, side, 0.22), 0.39 * (1 - age / 0.44), 0.66 * a, ice);
            for (let i = 0; i < 11; i++) {
              const r = rand(i + u * 31 + v),
                q = age * (1.6 + r);
              if (q >= 1) continue;
              const [px, py, pz] = p(
                r + 0.52,
                side + sign * q * 0.9,
                4 * q * (1 - q) * speed * (cut ? 2.15 : 1.5) * (0.35 + r),
              );
              spray(g, px, py, pz!, r * 0.087 + 0.034, a);
            }
          }
        },
      } as Cmd,
    });
  }
  const hit = pool.splash;
  if (!hit) return;
  const { dx, dy, length, age } = hit;
  const originX = hit.x + (dx * length) / 2,
    originY = hit.y + (dy * length) / 2;
  list.push({
    x: originX - length / 2 - 38,
    y: originY - length / 2 - 38,
    w: length + 76,
    d: length + 76,
    h: 38,
    cmd: {
      depth: depthKey(originX + length / 2, originY + 12),
      run: (g) => {
        const p = (f: number, s: number, z = 0): P => [hit.x + dx * f - dy * s, hit.y + dy * f + dx * s, level + z];
        const clipped = (f: number, s: number): P => {
          const [a, b] = p(f, s);
          return [Math.max(x, Math.min(x + w, a)), Math.max(y, Math.min(y + d, b))];
        };
        for (let j = 0; j < 6; j++) {
          const r = age * 9 - j * 2.15;
          if (r <= 0) continue;
          const wave = (i: number, q: number): P => {
            const angle = (i * Math.PI) / 50;
            return clipped(length / 2 + Math.cos(angle) * (length / 2 + q), Math.sin(angle) * q);
          };
          for (let i = 0; i < 100; i++)
            face(
              g,
              j % 2 ? foam : ice,
              (1 - age / 4.5) * 0.87,
              wave(i, r),
              wave(i + 1, r),
              wave(i + 1, r + 0.55),
              wave(i, r + 0.55),
            );
        }
        const force = Math.min(1, 0.37 + length / 24),
          count = Math.max(5, Math.ceil(length * 1.46));
        for (const sign of [1, -1])
          for (let j = 0; j < count; j++) {
            const f = (length * j) / count,
              step = length / count,
              r = rand(j + sign * 72),
              q = Math.max(0, age - (0.16 * f) / length) * (0.53 + 0.15 * r);
            if (q >= 1) continue;
            const high = 4 * q * (1 - q) * force * (10 + rand(j) * 14),
              s = sign * (1.7 + q * (10 + r * 10)),
              opacity = Math.min(1, (1 - q) * 2);
            const bottom = clipped(f, sign * (1 + q * 7)),
              top = p(f, s, high),
              lip = p(f + step * 1.3, s + sign * 1.4, high * 0.8);
            face(g, 0x4ca6c6, 0.63 * opacity, bottom, clipped(f + step * 1.65, sign * (1 + q * 7)), lip, top);
            face(g, foam, 0.81 * opacity, bottom, p(f - 0.54, s, high * 0.95), top, lip);
            face(
              g,
              ice,
              0.96 * opacity,
              p(f - 0.66, s, high * 0.96),
              p(f + 0.2, s + sign * 0.9, high + 1.25),
              lip,
              p(f, s, high * 0.8),
            );
            // Churning water falls back along the shaft as finer mist clears.
            froth(g, p(f, s, high * 0.93), 1.16 + r * 1.82, 0.58 * opacity, foam);
            froth(g, p(f + 0.34, s + sign, 0.95 * high + 1.06), 0.8 + r * 1.09, 0.79 * opacity, ice);
            for (let k = 0; k < 4; k++) {
              const h = rand(j * 63 + k + 41);
              froth(
                g,
                p(f + rand(k * 12 + j) * 1.6, s * (0.42 + 0.34 * h), high * (0.12 + 0.28 * h)),
                (1.8 + h * 2.7) * force,
                0.42 * opacity,
                k % 2 ? 0x83d6eb : foam,
              );
            }
            for (let k = 0; k < 12; k++) {
              const b = rand(k * 87 + j);
              const [u, v, z] = p(
                f + q * (b - 0.5) * 17,
                s * (0.45 + 1.26 * rand(k + j * 39)),
                high * (0.38 + b) + q * 2,
              );
              spray(g, u, v, z!, b * 0.21 + 0.06, opacity, k % 4 ? ice : foam);
            }
          }
      },
    } as Cmd,
  });
}
