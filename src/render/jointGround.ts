import type { Graphics } from 'pixi.js';
import { serviceMark } from './serviceMark';
import { drawGroundPoly as rect, drawOrientedGround as stripe } from './drawIso';
import { worldToScreen } from '../world/iso';
import type { RaidId } from '../game/raidPlan';

const red = 0xd94046,
  milk = 0xf3f1db,
  blue = 0x336b91,
  coal = 0x233445;
export function leaf(g: Graphics, x: number, y: number, r: number, color: number, scale = 1) {
  const side = [
    [0, -1],
    [0.25, -0.59],
    [0.47, -0.69],
    [0.36, -0.06],
    [0.73, -0.44],
    [0.76, -0.24],
    [1, -0.25],
    [0.9, 0.05],
    [1, 0.14],
    [0.46, 0.56],
    [0.54, 0.73],
    [0.07, 0.65],
    [0.07, 1],
  ];
  const half = (sign: number) => side.map(([i, j]) => [x + sign * i * r, y + j * r * scale]);
  g.poly([...half(1), ...half(-1).reverse()].flat()).fill(color);
}
export function canadianGround(g: Graphics, id: RaidId) {
  const ring = (x: number, y: number, r: number, c: number, width = 4) => {
    const p = worldToScreen(x, y, 0);
    g.ellipse(p.x, p.y, 32 * r, 16 * r).stroke({ width, color: c, alpha: 0.88 });
    return p;
  };
  // One faded insignia under the rink ice, not a pair of target-like
  // pads in front of every Canadian checkpoint.
  if (id === 5) {
    const rink = (inset: number, c: number) => {
      const edge: number[] = [];
      for (const [x, y, angle] of [
        [88, 58, 0],
        [24, 58, 1],
        [24, 46, 2],
        [88, 46, 3],
      ]) {
        for (let i = 0; i < 7; i++) {
          const a = (Math.PI * (angle + i / 6)) / 2;
          const p = worldToScreen(x + (4 - inset) * Math.cos(a), y + (4 - inset) * Math.sin(a));
          edge.push(p.x, p.y);
        }
      }
      g.poly(edge).fill(c);
    };
    rink(0, 0x577989);
    rink(0.24, milk);
    rink(0.6, 0xa4ccdd);
    rink(0.95, 0xc3e6ef);
    for (let i = 0; i < 40; i++) {
      const x = 21 + ((i * 17.3) % 70),
        y = 43.5 + ((i * 6.32) % 16);
      stripe(g, x, y, -0.74, 1 + (i % 6) * 0.85, 0.23 + (i % 3) * 0.2, 0xf6ffff, 0.26);
    }
    for (let j = 0; j < 130; j++) {
      const x = 22 + ((j * 1.32) % 69),
        y = 45 + ((j * j * 2.27) % 14);
      stripe(g, x, y, Math.sin(j * 5) * 0.43, 1 + (j % 5), 0.064, 0xffffff, 0.64);
    }
    for (const i of [-25, -12, 0, 12, 25]) rect(g, 55.84 + i, 44.4, 0.32, 15.2, Math.abs(i) === 12 ? blue : red, 0.8);
    for (const x of [35, 77])
      for (const y of [48.6, 55.4]) {
        ring(x, y, 2.9, red);
        rect(g, x - 0.3, y - 0.3, 0.6, 0.6, red);
      }
    for (const x of [24, 88]) ring(x, 52, 2.6, blue);
    ring(56, 52, 5, blue);
    const p = worldToScreen(56, 52);
    leaf(g, p.x, p.y, 86, 0xcb515b, 0.5);
  } else if (id === 6) {
    for (const j of [-1, 1]) {
      const y = 50 + j * 3;
      rect(g, 4, y - 1.55, 104, 3.1, 0x4e4d45, 0.84);
      for (let x = 4; x < 108; x += 1.15) rect(g, x, y - 1.25, 0.44, 2.5, 0x906d4b);
      for (const k of [-0.88, 0.88]) {
        rect(g, 4, y + k - 0.12, 104, 0.26, coal);
        rect(g, 4, y + k - 0.09, 104, 0.1, milk);
        stripe(g, 39, y - 1.5 * j + k, -j * 0.244, 12.25, 0.19, milk, 0.94);
      }
      for (const x of [16, 52, 60, 94])
        for (let i = -3; i < 4; i++) stripe(g, x, y + 3.5 * j + i * 0.62, j * 0.53, 1.35, 0.29, 0xfbb343, 0.91);
    }
  } else if (id === 7) {
    rect(g, 72, 5, 8, 70, 0x48515a);
    for (const x of [72.4, 79.6]) rect(g, x, 6, 0.14, 68, 0xf6c75b);
    for (let y = 7; y < 73; y += 3.2) rect(g, 75.9, y, 0.18, 2, milk);
    for (const j of [-1, 1]) {
      for (let i = 0; i < 4; i++) stripe(g, 76 + j * 0.79, 60 + i * 2.75, j * 0.45, 2, 0.44, milk, 0.88);
      // Hold short markings at the runway crossing.
      for (let k = 0; k < 2; k++) {
        rect(g, 72.31, 35 + j * (4.91 + k * 0.38), 7.38, 0.19, 0xedb94a);
        for (let i = 0; i < 8; i++) rect(g, 72.31 + i * 0.94, 35 + j * (4.07 + k * 0.38), 0.57, 0.16, 0xedb94a);
      }
    }
    for (let i = -2; i <= 2; i++) rect(g, 76 + i * 1.04, 50, 0.41, 3.5, milk, 0.62);
  } else {
    for (let i = 0; i < 14; i++) {
      const x = 5 + i * 7.65;
      for (const y of [30, 38]) {
        rect(g, x, y - 0.3, 3, 0.58, coal);
        rect(g, x + 0.2, y - 0.19, 2.6, 0.35, 0x67eedc);
      }
    }
    // Winged northern shield on the centre apron. Drag marks and panel
    // joints cut through the paint, as on the surrounding hardstand.
    serviceMark(true, (points, color) => {
      const edge = points.flatMap(([u, v]) => {
        const p = worldToScreen(56 + u * 2.36, 51 + v * 2.36);
        return [p.x, p.y];
      });
      g.poly(edge).fill({ color, alpha: 0.84 });
    });
    for (let i = 0; i < 12; i++) {
      const u = 56 + 3.6 * Math.sin(i * 2.4),
        v = 51 + 1.51 * Math.cos(i * 5);
      stripe(g, u, v, 0.16, 0.32 + 0.58 * (i % 4), 0.047, 0xb3c6c8, 0.52);
    }
    for (const y of [49.7, 51.81]) stripe(g, 56, y, 0, 10, 0.053, coal, 0.36);
  }
}
