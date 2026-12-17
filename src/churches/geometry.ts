import type { Graphics } from 'pixi.js';
import { worldToScreen } from '../world/iso';
import { CELL } from '../game/constants';

export type Point = [number, number, number];
type UV = [number, number];
export const ivory = 0xfff2d3,
  ink = 0x23303d,
  gold = 0xf2b946;
export function tone(color: number, factor: number) {
  const channel = (shift: number) => Math.min(255, Math.round(((color >> shift) & 255) * factor));
  return channel(16) * 65536 + channel(8) * 256 + channel(0);
}

// Local lengths in grid cells, with vertical units corrected for the game's projection.
export type Surface = 'wall' | 'roof' | 'parking' | [number, number];
export type Collect = (surface: Surface, color: number, points: Point[]) => void;
export function pen(g: Graphics | undefined, x0: number, y0: number, collect?: Collect) {
  let surface: Surface = 'wall';
  function mount(value: Surface) {
    surface = value;
  }
  function poly(color: number, ...points: Point[]) {
    if (collect) return collect(surface, color, points);
    g!
      .poly(
        points.flatMap(([x, y, z]) => {
          const p = worldToScreen(x0 + x * CELL, y0 + y * CELL, z * CELL * 1.55);
          return [p.x, p.y];
        }),
      )
      .fill(color);
  }
  function box(x: number, y: number, z: number, w: number, d: number, h: number, color: number, lid = true) {
    const X = x + w,
      Y = y + d,
      Z = z + h;
    poly(tone(color, 0.73), [X, y, z], [X, Y, z], [X, Y, Z], [X, y, Z]);
    poly(color, [x, Y, z], [X, Y, z], [X, Y, Z], [x, Y, Z]);
    if (lid) poly(tone(color, 1.1), [x, y, Z], [X, y, Z], [X, Y, Z], [x, Y, Z]);
  }
  function face(side: boolean, plane: number) {
    function shape(color: number, ...pts: UV[]) {
      poly(color, ...pts.map(([u, v]): Point => (side ? [plane, u, v] : [u, plane, v])));
    }
    function rect(x: number, z: number, w: number, h: number, color: number) {
      shape(color, [x, z], [x + w, z], [x + w, z + h], [x, z + h]);
    }
    function arch(x: number, z: number, w: number, h: number, color: number, pointed = false) {
      const r = w / 2,
        b = z + h - (pointed ? w * 0.88 : r);
      const top: UV[] = pointed
        ? [
            [x - r, b],
            [x - r * 0.72, b + w * 0.48],
            [x, z + h],
            [x + r * 0.72, b + w * 0.48],
            [x + r, b],
          ]
        : Array.from({ length: 13 }, (_, i) => [
            x - r * Math.cos((i * Math.PI) / 12),
            b + r * Math.sin((i * Math.PI) / 12),
          ]);
      shape(color, [x - r, z], ...top, [x + r, z]);
    }
    function windowAt(x: number, z: number, w: number, h: number, style: string) {
      const square = style === 'square',
        pointed = style === 'lancet';
      function layer(offset: number, c: number) {
        if (square) rect(x - w / 2 + offset, z + offset, w - 2 * offset, h - 2 * offset, c);
        else arch(x, z + offset, w - 2 * offset, h - 2 * offset, c, pointed);
      }
      layer(0, side ? 0xb8b19e : ivory);
      layer(0.085, ink);
      const n = pointed ? 2 : 3,
        step = (w - 0.32) / n,
        rows = Math.max(2, Math.floor(h / 0.53));
      for (let i = 0; i < n; i++)
        for (let j = 0; j < rows; j++) {
          const dz = (h - (square ? 0.3 : pointed ? w * 0.84 : w * 0.55)) / rows;
          rect(
            x - w / 2 + 0.16 + i * step,
            z + 0.15 + j * dz,
            step - 0.04,
            dz - 0.055,
            pointed
              ? [0x538caa, 0xd09551, 0xa74349, 0x5662a5][(i + j) % 4]
              : j === rows - 1
                ? 0xb4d6d6
                : 0x628397,
          );
        }
      rect(x - w * 0.57, z - 0.07, w * 1.14, 0.12, side ? 0xa89f8e : ivory);
    }
    function rose(x: number, z: number, r: number) {
      function ring(radius: number, color: number) {
        shape(
          color,
          ...Array.from({ length: 32 }, (_, i): UV => [
            x + radius * Math.cos((i * Math.PI) / 16),
            z + radius * Math.sin((i * Math.PI) / 16),
          ]),
        );
      }
      ring(r, ivory);
      ring(r * 0.88, ink);
      for (let i = 0; i < 12; i++) {
        const p = (a: number, s: number): UV => [
          x + r * s * Math.cos((a * Math.PI) / 6),
          z + r * s * Math.sin((a * Math.PI) / 6),
        ];
        shape(
          [0xb7494b, 0x4996bb, 0xe2ae4e][i % 3],
          p(i, 0.17),
          p(i - 0.42, 0.59),
          p(i, 0.8),
          p(i + 0.42, 0.59),
        );
      }
      ring(r * 0.22, ivory);
      ring(r * 0.14, 0x4e749c);
    }
    return { shape, rect, arch, windowAt, rose };
  }
  function cross(x: number, y: number, z: number, h: number, orthodox = false, color = gold) {
    const t = h * 0.088;
    box(x - t / 2, y, z, t, t, h, color);
    box(x - h * 0.3, y, z + h * 0.62, h * 0.6, t, t, color);
    if (orthodox) {
      box(x - h * 0.17, y, z + h * 0.83, h * 0.34, t, t, color);
      face(false, y + t).shape(
        color,
        [x - h * 0.22, z + h * 0.37],
        [x + h * 0.22, z + h * 0.2],
        [x + h * 0.22, z + h * 0.12],
        [x - h * 0.22, z + h * 0.29],
      );
    }
  }
  function dome(x: number, y: number, z: number, r: number, h: number, color: number, onion = false) {
    const profile = onion
      ? [
          [0, 0.56],
          [0.15, 0.88],
          [0.35, 1],
          [0.54, 0.88],
          [0.75, 0.44],
          [1, 0],
        ]
      : [
          [0, 1],
          [0.28, 0.96],
          [0.55, 0.84],
          [0.78, 0.63],
          [0.93, 0.38],
          [1, 0],
        ];
    // Paint the far half first, then the near half for each ring.
    for (let j = 1; j < profile.length; j++)
      for (let i = -15; i < 9; i++) {
        const p = (index: number, k: number): Point => {
          const [v, s] = profile[k],
            a = (index * Math.PI) / 12;
          return [x + r * s * Math.cos(a), y + r * s * Math.sin(a), z + v * h];
        };
        poly(
          tone(color, 0.86 + 0.26 * Math.sin((i * Math.PI) / 12) + j * 0.035 - (i % 2 === 0 ? 0.07 : 0)),
          p(i, j - 1),
          p(i + 1, j - 1),
          p(i + 1, j),
          p(i, j),
        );
      }
  }
  function roof(x: number, y: number, w: number, d: number, z: number, h: number, color: number, hip = 0) {
    const X = x + w,
      m = x + w / 2,
      Y = y + d;
    const a: Point = [m, y + hip, z + h],
      b: Point = [m, Y - hip, z + h];
    poly(tone(color, 1.14), [x, y, z], a, b, [x, Y, z]);
    poly(tone(color, 0.8), [X, y, z], a, b, [X, Y, z]);
    for (let i = 0; i < d; i += 0.56) {
      const seam = (j: number): Point[] => [
        [X, y + j, z],
        [m, y + hip + j * (1 - (2 * hip) / d), z + h],
      ];
      poly(tone(color, 0.64), ...seam(i), ...seam(i + 0.045).reverse());
    }
    if (hip) poly(color, [x, Y, z], b, [X, Y, z]);
    box(m - 0.09, y + hip, z + h - 0.08, 0.18, d - 2 * hip, 0.16, tone(color, 1.16));
  }
  function drum(x: number, y: number, z: number, r: number, h: number, color: number) {
    const p = (i: number, v: number, s = 1): Point => [
      x + s * r * Math.cos((i * Math.PI) / 12),
      y + s * r * Math.sin((i * Math.PI) / 12),
      z + v,
    ];
    for (let i = -3; i < 9; i++) {
      const light = 0.85 + 0.17 * Math.sin((i * Math.PI) / 12);
      poly(tone(color, light), p(i, 0), p(i + 1, 0), p(i + 1, h), p(i, h));
      poly(
        tone(ivory, light),
        p(i, h - 0.18, 1.05),
        p(i + 1, h - 0.18, 1.05),
        p(i + 1, h, 1.05),
        p(i, h, 1.05),
      );
      poly(
        ink,
        p(i + 0.17, h - 1.68),
        p(i + 0.83, h - 1.68),
        p(i + 0.83, h - 0.68),
        p(i + 0.7, h - 0.47),
        p(i + 0.5, h - 0.38),
        p(i + 0.3, h - 0.47),
        p(i + 0.17, h - 0.68),
      );
      poly(
        0x578092,
        p(i + 0.32, h - 1.55),
        p(i + 0.68, h - 1.55),
        p(i + 0.68, h - 0.65),
        p(i + 0.32, h - 0.65),
      );
    }
    poly(ivory, ...Array.from({ length: 24 }, (_, i) => p(i, h, 1.05)));
  }
  return { mount, poly, box, face, cross, dome, roof, drum };
}
