import type { Graphics } from 'pixi.js';
import type { Building } from '../structure/types';
import { DetailPen } from '../render/facadeDetails';
import { shade } from '../render/palette';

const spines = [0xc2573f, 0xe4a849, 0x68989a, 0xf3d6a1, 0x376269, 0xa25539];

export function stacks(p: DetailPen, i: number) {
  p.rect(0.08, 0.29, 0.86, 0.89, 0x513835, 0.094);
  for (let row = 0; row < 2; row++) {
    const z = 0.34 + row * 0.41;
    for (let j = 0; j < 7; j++) {
      const n = (i * 7 + j * 5 + row * 11) % 17;
      if (n === 4) continue;
      p.rect(0.106 + j * 0.116, z, 0.1, 0.23 + 0.035 * (n % 5), spines[n % 6], 0.096);
      if (n % 3 === 0) p.rect(0.106 + j * 0.116, z + 0.06, 0.1, 0.035, 0xf9cd81, 0.098);
    }
    p.rect(0.07, z - 0.055, 0.88, 0.056, 0xd49855, 0.1);
  }
  p.rect(0.07, 1.13, 0.88, 0.084, 0xffd391, 0.1);
  p.rect(0.47, 1.23, 0.045, 0.8, 0x243c40, 0.105);
  if (i % 3 === 0) {
    p.rect(0.64, 1.68, 0.025, 0.37, 0x302e29, 0.11);
    p.poly(
      [
        [0.48, 1.53],
        [0.58, 1.75],
        [0.74, 1.75],
        [0.84, 1.53],
      ],
      0xffc14f,
      0.12,
    );
    p.rect(0.52, 1.5, 0.28, 0.05, 0xffefac, 0.13);
  }
}

export function garden(g: Graphics, b: Building, foreground: boolean) {
  const cs = b.cellSize;
  const p = new DetailPen(g, (u, z, v = 0) => ({ x: b.x + cs * u, y: b.y + cs * v, z }), 1, 1);
  const at = p.point;
  const cx = 6.25,
    cy = 4.35;
  // The garden occupies the open 5 by 3 court. Loss of the garden-side
  // glazing scatters books and leaves, independent of roof panel order.
  const damaged = b.cells.some((c) => c.gx >= 4 && c.gx <= 8 && c.gy >= 6 && c.state !== 'intact');
  const fallen = b.cells.every((c) => c.state === 'gone');
  const drop = fallen
    ? 1
    : b.cells.every((c) => c.state === 'gone' || c.state === 'falling' || c.state === 'breached')
      ? Math.min(...b.cells.map((c) => (c.state === 'gone' ? 1 : c.fallT)))
      : 0;
  if (!foreground) {
    for (let x = 4; x < 9; x++)
      for (let y = 3; y < 6; y++) p.box(x, y, 0.01, 0.98, 0.98, 0.015, (x + y) % 2 ? 0xcdb788 : 0xdac9a7);
    const radial = (i: number, r: number, z: number) =>
      at(cx + r * Math.cos((i * Math.PI) / 8), z, cy + r * Math.sin((i * Math.PI) / 8));
    for (let i = 0; i < 16; i++) {
      p.world([at(cx, 0.035, cy), radial(i, 0.96, 0.035), radial(i + 1, 0.96, 0.035)], 0x56613e);
      if (i === 2 || i === 3) continue;
      p.world(
        [radial(i, 1.18, 0.04), radial(i + 1, 1.18, 0.04), radial(i + 1, 1.18, 0.35), radial(i, 1.18, 0.35)],
        0x734630,
      );
      for (let j = 0; j < 3; j++) {
        const r = 0.84 + j * 0.115;
        p.world(
          [
            radial(i, r, 0.36),
            radial(i + 0.97, r, 0.36),
            radial(i + 0.97, r + 0.1, 0.36),
            radial(i, r + 0.1, 0.36),
          ],
          j === 1 ? 0xcb8141 : 0xe7a557,
        );
      }
    }
    for (let i = 0; i < (damaged ? 43 : 13); i++) {
      const x = 4.1 + ((i * 1.307) % 4.67),
        y = 3.05 + ((i * 1.19) % 2.8);
      p.box(x, y, 0.05, 0.1, 0.065, 0.018, i % 2 ? 0xcf701e : 0xffcd38);
    }
    if (damaged)
      for (let i = 0; i < 13; i++) {
        const x = 4.2 + ((i * 1.37) % 4.45),
          y = 5.7 + ((i * 0.87) % 1.53);
        p.box(x, y, 0.08, 0.23, 0.16, 0.048, spines[i % 6]);
        p.rect(x, 0.09, 0.2, 0.023, 0xffe6b1, y + 0.162);
      }
    p.box(cx - 0.12, cy - 0.12, 0.05, 0.24, 0.24, 2.55 - 2.2 * drop, 0x815337);
    return;
  }
  if (fallen) return;
  if (drop < 0.45)
    for (const dx of [-1, 1])
      p.poly(
        [
          [cx - 0.1, 1],
          [cx + dx * 1.08, 2.98],
          [cx + dx * 0.89, 3.03],
          [cx + 0.1, 1],
        ],
        0x69472f,
        cy,
      );
  // Interlocking faceted sprays with a shaded underside and sunlit tips.
  for (let j = 0; j < 33; j++) {
    const a = j * 2.4,
      r = Math.sqrt(j / 33) * 1.39,
      x = cx + Math.cos(a) * r + drop * 1.38,
      y = cy + Math.sin(a) * r * 0.8;
    const z = (5.12 - r * 0.96 + 0.26 * Math.sin(j * 4)) * (1 - drop * 0.87),
      s = (0.43 + 0.19 * Math.sin(j * 7)) * (1 - drop * 0.55);
    const color = [0xffcb37, 0xf6a326, 0xffdb4b, 0xe58b22, 0xfab52d][j % 5];
    const top = at(x, z + s * 0.92, y),
      base = at(x, z - s, y);
    const node = (n: number) =>
      at(x + s * Math.cos((n * Math.PI) / 3), z, y + s * Math.sin((n * Math.PI) / 3));
    for (let n = -1; n < 3; n++) {
      p.world([base, node(n), node(n + 1)], shade(color, 0.62 + n * 0.05));
      p.world([top, node(n), node(n + 1)], shade(color, 0.91 + n * 0.09));
    }
  }
}
