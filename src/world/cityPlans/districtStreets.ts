import type { Building } from '../../structure/types';
import { Masonry, slate, glass, stone, ivory } from './districtStone';
import { districtSurvey } from './districtScale';
const brick = [0x8b4535, 0xb86545, 0x914a39, 0xbb885c, 0x6f7477, 0x934c44, 0xe0bd91, 0x476962, 0xb27860];
const doors = [0x15483c, 0x80322b, 0x233847, 0x4c3934, 0x373434];
const roof = [0x77716b, 0xa9a196, 0x625e59, 0x666b6d, 0xbab3a1];
const style = (b: Building) => Math.abs(Math.floor(50000 * Math.sin(b.x * 3.5 + b.y * 8.6)));

// Six adjoining DC houses. The end of the row turns onto the cross street.
// All dimensions here are metres, including the window bays and raised entries.
function houses(m: Masonry, b: Building, small = false) {
  const east = b.archetypeId === 'dc-cross',
    k = style(b),
    span = 33.46 / 6;
  for (let i = 0; i < 6; i++) {
    const u = span * i,
      key = k + Math.floor((i + (k % 2)) / 2),
      color = brick[key % brick.length];
    const h = 8.44 + (key % 3) * 0.27;
    const box = (x: number, y: number, w: number, d: number, z: number, height: number, c: number) =>
      east ? m.box(y, x + u, d, w, z, height, c) : m.box(x + u, y, w, d, z, height, c);
    const front = (x: number, y: number, w: number) => (east ? m.panel(y, u + x, 0, w, true) : m.panel(u + x, y, 0, w));
    box(0, 0, span, 13.62, 0, h, color);
    box(0, 0, span, 13.78, h, 0.34, key % 3 ? stone : slate);
    box(0.13, 0.12, span - 0.26, 13.13, h + 0.34, 0.13, roof[(i + k) % 5]);
    if (small) continue;
    box(0.25, 2, 0.83, 1.21, h + 0.46, 0.71, color);
    box(0.18, 1.91, 0.98, 1.38, h + 1.17, 0.18, stone);
    box(0.35, 13.62, 2.63, 0.72, 0.44, h - 1.06, color);
    box(0.23, 13.55, 2.9, 0.93, h - 0.62, 0.22, stone);
    box(0.26, 13.64, 2.8, 0.76, 4.21, 0.15, stone);
    const panel = front(0, 13.62, span),
      bay = front(0.35, 14.34, 2.63);
    for (let j = 0; j < 2; j++) {
      const z = 1.73 + j * 3.5;
      for (let a = 0; a < 2; a++) {
        const x = 0.22 + a * 1.16;
        bay.rect(x - 0.07, z - 0.08, 1.02, 2.19, ivory);
        bay.rect(x, z, 0.88, 2.02, glass);
        bay.rect(x, z + 1, 0.88, 0.07, stone);
      }
    }
    const door = east ? 0.55 : 3.65;
    panel.rect(door, 5.14, 1.24, 2.26, ivory);
    panel.rect(door + 0.11, 5.25, 1.02, 2.02, glass);
    panel.rect(door - 0.2, 0.95, 1.66, 2.9, stone);
    panel.rect(door, 0.95, 1.24, 2.65, doors[(key + i) % 5]);
    panel.rect(door + 0.12, 3.1, 1, 0.33, glass);
    panel.rect(door + 0.94, 1.95, 0.095, 0.15, 0xe5c888);
    for (let j = 0; j < 4; j++) box(3.42, 13.62, 1.62, 0.94 - j * 0.21, j * 0.24, 0.24, 0xb7afa2);
    for (let j = 0; j < 7; j++) box(0.14 + j * 0.8, 13.63, 0.24, 0.19, h - 0.32, 0.32, stone);
  }
  if (!small) {
    const end = east ? m.panel(0, 33.46, 0, 13.62) : m.panel(33.46, 0, 0, 13.62, true);
    m.windows(end, 4, 3.52, 2, 1.28);
  }
}
function streetBlock(m: Masonry, b: Building, small = false) {
  const [w, d, h] = districtSurvey[b.archetypeId.slice(3)],
    k = style(b);
  const major = h > 20,
    modern = (b.y > 530 || k % 7 === 0) && k % 3 !== 0;
  const c = major ? [0xd6c9b4, 0xdad8c9, 0xc8ad92, 0xb8b7b2, 0xaa8267][k % 5] : brick[k % 9];
  const tint = modern ? 0x54747e : c;
  const cornice = modern ? 0xb5bdbe : k % 3 ? 0xded4c2 : 0xc6b495;
  const floors = major ? 9 : 4,
    z = h - (major ? 3 : 1.4);
  const lobby = major ? 4.6 : 4,
    step = (z - lobby) / (floors - 1);
  m.box(0, 0, w, d, 0, z, tint);
  m.box(-0.12, -0.12, w + 0.24, d + 0.24, z, 0.49, cornice);
  m.box(0.65, 0.65, w - 1.3, d - 1.3, z + 0.49, 0.12, roof[(k + 3) % 5]);
  const well = major && k % 3 !== 0;
  if (well) {
    m.box(0.22 * w, 0.24 * d, 0.56 * w, 0.52 * d, z + 0.61, 0.25, 0x514e49);
    m.box(0.24 * w, 0.27 * d, 0.52 * w, 0.46 * d, z + 0.86, 0.09, k % 2 ? 0x6e785a : 0x7f9999);
  }
  const unit = (x: number, y: number, size: number) => {
    m.box(x, y, size * 1.7, size, z + 0.61, h - z - 0.67, 0x88857c);
    m.box(x - 0.1, y - 0.1, size * 1.7 + 0.2, size + 0.2, h - 0.12, 0.12, 0xd1cabc);
  };
  unit(2 + (k % 6), 2, major ? 6 : 3.2);
  if (major || k % 2 === 1) unit(w - (major ? 16 : 8), d - (major ? 10 : 6), major ? 6.7 : 3.45);
  if (small) {
    for (const east of [true, false]) {
      const span = east ? d : w,
        wall = m.panel(east ? w : 0, east ? 0 : d, 0, span, east);
      for (let i = 0; i < floors; i++) wall.rect(0.7, 1 + i * step, span - 1.4, 1.85, modern ? 0x344f5e : 0x514c47);
      for (let i = 1; i < 5; i++) wall.rect((i * span) / 5, 0, 1.23, z, tint, 0.11);
    }
    return;
  }
  if (well) for (let i = 0; i < 11; i++) m.box(w * (0.23 + i * 0.05), d * 0.24, 0.23, d * 0.52, z + 0.97, 0.1, cornice);
  const canopy = [0x25493f, 0x923d25, 0x305264, 0x4d4b48][k % 4];
  for (const east of [false, true]) {
    const span = east ? d : w,
      wall = m.panel(east ? w : 0, east ? 0 : d, 0, span, east);
    const bays = Math.round(span / (modern ? 3.1 : 3.64)),
      pitch = (span - 0.9) / bays;
    wall.rect(0, 0, span, lobby, cornice);
    wall.rect(0, lobby - 0.36, span, 0.32, stone, 0.12);
    for (let j = 0; j < bays; j++) {
      const x = 0.45 + j * pitch;
      wall.rect(x + 0.19, 0.18, pitch - 0.38, lobby - 0.95, glass, 0.15);
      wall.rect(x + 0.23, 2.81, pitch - 0.47, 0.085, stone, 0.18);
      for (let i = 1; i < floors; i++) {
        const y = lobby + (i - 1) * step + 0.46,
          offset = modern ? 0.05 : 0.51;
        const wide = pitch - 2 * offset;
        wall.rect(x + offset, y, wide, step - 0.95, (j + k + i) % 9 ? glass : 0x607481);
        wall.rect(x + pitch * 0.5, y, 0.09, step - 0.95, modern ? 0xa4b7bc : cornice, 0.09);
        if (!modern) wall.rect(x + offset - 0.09, y - 0.14, wide + 0.18, 0.14, cornice, 0.12);
      }
      if (j % 3 === 0 && (major || modern)) wall.rect(x, lobby, 0.39, z - lobby, cornice, 0.18);
    }
    wall.rect(0, z - 0.36, span, 0.28, cornice, 0.13);
    if (!east)
      for (let j = 0; j < 3; j++) {
        const x = (span * j) / 3 + 1.1;
        m.box(x, d, span / 3 - 2.2, 1.16, 3.04, 0.24, j === 1 ? slate : canopy);
        if (j === 1) {
          m.box(x, d + 0.9, 0.18, 0.2, 0, 3.04, slate);
          m.box(x + span / 3 - 2.38, d + 0.9, 0.18, 0.2, 0, 3.04, slate);
        }
      }
  }
}
export const streetModels = { terrace: houses, cross: houses, flat: streetBlock, block: streetBlock };
