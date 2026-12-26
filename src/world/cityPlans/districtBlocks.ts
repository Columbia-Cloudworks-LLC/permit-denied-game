import type { Building } from '../../structure/types';
import { type Masonry, glass, ivory, slate, stone } from './districtStone';
import { districtSurvey } from './districtScale';

// Metric curtain walls. Each bay spans a few metres even on a block-long frontage.
function volume(
  m: Masonry,
  x: number,
  y: number,
  w: number,
  d: number,
  z: number,
  h: number,
  n: number,
  concrete: boolean,
  c: number,
  balconies = false,
) {
  const step = h / n,
    lintel = concrete ? 0.4 : 0.23;
  m.box(x, y, w, d, z, h, c);
  for (const east of [false, true]) {
    const length = east ? d : w,
      count = Math.max(2, Math.round(length / (concrete ? 3.06 : 3.62))),
      bay = length / count;
    const p = m.panel(east ? x + w : x, east ? y : y + d, z, length, east);
    for (let j = 0; j < n; j++) {
      const v = j * step;
      p.rect(0, v + 0.12 * step, length, step * (1 - lintel), concrete ? 0x2f383a : glass);
      p.rect(0, v + 0.49 * step, length, step * (concrete ? 0.18 : 0.32), concrete ? 0x515a5e : 0x647e8b);
      p.rect(0, v + 0.94 * step, length, 0.06 * step, stone, 0.05);
    }
    for (let i = 0; i < count; i++) {
      const u = bay * i;
      p.rect(u, 0, bay * (concrete ? 0.19 : 0.085), h, c, 0.06);
      p.rect(u + bay * 0.57, 0, 0.095, h, concrete ? slate : 0x95a2a4, 0.06);
      if (!concrete && i % 4 === 1) p.rect(u + 0.18, 0, bay * 0.72, h, c, 0.09);
      if (balconies && i % 4 === 3)
        for (let j = 1; j < n; j++) {
          p.box(u - 0.87, 0.02, j * step - 0.19, bay + 1.32, 1.38, 0.2, stone);
          p.rect(u - 0.87, j * step, bay + 1.32, 0.94, 0x94a7ae, 1.41);
        }
    }
  }
  m.box(x - 0.1, y - 0.1, w + 0.2, d + 0.2, z + h - 0.25, 0.25, stone);
  m.box(x + 0.57, y + 0.57, w - 1.14, d - 1.14, z + h, 0.04, 0x908f83);
  const count = Math.max(1, Math.floor(w / 17));
  for (let i = 0; i < count; i++) {
    const u = x + (w * (i + 0.5)) / count;
    m.box(u - 2, y + d * 0.45, 4, 2.75, z + h + 0.05, 0.67, 0xb1b6b1);
    for (let j = 0; j < 4; j++) m.box(u - 1.73 + j * 0.92, y + d * 0.45 + 0.24, 0.78, 2.24, z + h + 0.73, 0.05, slate);
  }
}

function hoover(m: Masonry) {
  const [w, d, h] = districtSurvey.hoover,
    thickness = 23.22;
  volume(m, 0, 0, w, thickness, 0, h - 1, 11, true, 0xad9c89);
  volume(m, 0, thickness, thickness, d - 2 * thickness, 0, 39, 9, true, 0xb7a793);
  volume(m, w - thickness, thickness, thickness, d - 2 * thickness, 0, 39, 9, true, 0xad9c89);
  volume(m, 0, d - thickness, w, thickness, 0, 24, 6, true, 0xbaab96);
  m.box(-0.89, d - thickness - 0.89, w + 1.78, thickness + 1.78, 21.52, 3.38, 0xc0b49f);
  const p = m.panel(w / 2 - 17, d, 0, 34);
  p.rect(0, 0, 34, 5.22, 0x4e4540, 0.31);
  for (let j = 0; j < 68; j++) p.rect(j * 0.5, 0, 0.085, 5.18, 0xc6a675, 0.36);
  p.label('J EDGAR HOOVER', 1.74, 1.28, ivory, 0.45, 1);
}

function forrestal(m: Masonry) {
  const [w, d, h] = districtSurvey.forrestal;
  volume(m, 5, 0, w - 10, 35, 0, h - 0.9, 8, true, 0xb6ae9a);
  for (const x of [3, w - 43]) volume(m, x, 35, 40, d - 65, 0, 26, 6, true, 0xbdb7ab);
  for (let i = 0; i < 19; i++) {
    const x = 3 + (i * (w - 6)) / 18;
    for (const y of [d - 27, d - 6]) m.box(x, y, 1.62, 1.8, 0, 10.2, 0xb7ae9b);
  }
  volume(m, 0, d - 30, w, 30, 10, 21.88, 5, true, 0xc3bdad);
}

function waterfront(m: Masonry, b: Building) {
  const wharf = b.archetypeId === 'dc-wharf';
  const [w, d, h] = districtSurvey[wharf ? 'wharf' : 'yard'];
  const variant = Math.floor(b.x + 2 * b.y) % 3,
    brick = [0x924e38, 0xb5906a, 0x866557][variant];
  if (b.y < 300) {
    const tint = [0xb3947b, 0xbbae9d, 0x947267][variant];
    volume(m, 0, 0, w, d, 0, h - 5, 8, variant === 1, tint);
    volume(m, 4, variant === 0 ? 11 : 4, w - 8, d - 16, h - 5, 4.12, 1, false, 0x827e74);
    return;
  }
  volume(m, 0, 0, w, d, 0, 8, 2, false, brick);
  volume(m, 1, 1, w - 2, d - 3, 8, h - 13, wharf ? 6 : 7, false, wharf ? 0xb5b1aa : brick, true);
  volume(m, 5, 4, w - 10, d - 11, h - 5, 4.17, 1, false, 0x958e80);
  if (!wharf) {
    const p = m.panel(4, d, 0, 14);
    p.rect(0, 3, 14, 2.7, 0x123749, 0.22);
    p.label('NOW LEASING', 3.63, 1.24, ivory, 0.3, 1);
  }
}
export const commercial = { hoover, forrestal, wharf: waterfront, yard: waterfront };
