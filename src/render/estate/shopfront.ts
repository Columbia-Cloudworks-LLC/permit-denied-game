import { FLOOR_Z } from '../../game/constants';
import type { DetailPen } from '../facadeDetails';
import { shade } from '../palette';
import type { Exterior } from './exterior';
import type { Shop } from './shops';

const brass = 0xf1b967,
  linen = 0xfff0ce,
  black = 0x1e2830;

// Work on both faces of the corner. The display glass, door and lettering
// share one pen so the east window reads correctly from the street.
function awning(p: DetailPen, u: number, w: number, cloth: number, far: boolean, style: Shop['use']) {
  const n = far ? 1 : 2 * Math.floor(w / (style === 'dining' ? 0.88 : 0.64)) + 1;
  const out = style === 'cafe' ? 0.45 : style === 'boutique' ? 0.284 : 0.32;
  const point = p.point;
  for (let i = 0; i < n; i++) {
    const a = u + (i * w) / n,
      b = u + ((i + 1) * w) / n,
      c = i % 2 ? (style === 'boutique' ? shade(cloth, 1.12) : linen) : cloth;
    p.world([point(a, 2.14, 0.12), point(b, 2.14, 0.12), point(b, 2.02, out), point(a, 2.02, out)], c);
    p.poly(
      [
        [a, 2.03],
        [b, 2.03],
        [b, 1.92],
        [(a + b) / 2, style === 'cafe' ? 1.84 : 1.92],
        [a, 1.92],
      ],
      shade(c, 0.76),
      out,
    );
    if (style === 'boutique') p.rect(a, 1.915, b - a, 0.037, linen, out);
  }
}

function goods(p: DetailPen, shop: Shop, x: number, span: number, side: boolean) {
  const coffee = shop.use === 'cafe' || (side && shop.side === 'CAFE');
  const color = shop.cloth;
  if (coffee || shop.use === 'dining') {
    // Counter, porcelain cups or tall bottles, pendant shades.
    p.rect(x - span * 0.5, 0.32, span, 0.28, 0x9f5632);
    p.rect(x - span * 0.5, 0.57, span, 0.055, brass);
    for (const i of [-1, 0, 1]) {
      const u = x + i * span * 0.29;
      p.rect(u - 0.015, 1.19, 0.03, 0.6, black);
      p.rect(u - 0.055, 1.083, 0.11, 0.15, 0xffe49e);
      p.poly(
        [
          [u - 0.035, 1.35],
          [u + 0.035, 1.35],
          [u + 0.17, 1.17],
          [u - 0.17, 1.17],
        ],
        brass,
      );
      if (coffee) {
        p.rect(u - 0.125, 0.62, 0.25, 0.036, linen);
        p.rect(u + 0.05, 0.67, 0.09, 0.075, brass);
        p.rect(u - 0.083, 0.65, 0.171, 0.145, linen);
        p.rect(u - 0.063, 0.78, 0.126, 0.022, 0x613529);
      } else {
        p.rect(u - 0.052, 0.63, 0.104, 0.32, i === 0 ? 0x913832 : 0x356b57);
        p.rect(u - 0.022, 0.93, 0.044, 0.112, 0x3c4532);
        p.rect(u - 0.052, 0.71, 0.104, 0.14, linen);
      }
    }
    return;
  }
  const c = side ? brass : color;
  switch (shop.goods) {
    case 'ski':
      for (const i of [-1, 0, 1]) {
        const u = x + i * span * 0.276;
        for (const k of [-0.072, 0.072]) {
          const left = u + k - 0.05;
          p.rect(left, 0.373, 0.1, 1.123, i === 0 ? linen : i === -1 ? c : 0xf2a03f);
          p.rect(left, 0.86, 0.1, 0.108, shop.paint);
          p.rect(left + 0.025, 0.541, 0.056, 0.214, black);
          p.rect(left, 1.226, 0.1, 0.056, brass);
        }
      }
      break;
    case 'surf':
      for (let i = -1; i <= 1; i++) {
        const u = x + i * span * 0.27,
          a = 0.152,
          h = i === 0 ? 1.65 : 1.47;
        p.poly(
          [
            [u - a, 0.38],
            [u + a, 0.38],
            [u + a + 0.08, h - 0.2],
            [u + 0.08, h],
            [u - a + 0.08, h - 0.2],
          ],
          i === 0 ? linen : i === -1 ? c : 0xe7a343,
        );
        p.rect(u - a + 0.04, 0.85, a * 2, 0.12, shop.paint);
        p.rect(u - a + 0.04, 1.05, a * 2, 0.055, shop.paint);
      }
      break;
    case 'couture':
      // Mannequin and cinched party dress.
      p.rect(x - 0.027, 0.4, 0.054, 1.11, brass);
      p.rect(x - 0.075, 1.38, 0.15, 0.13, linen);
      p.poly(
        [
          [x - 0.25, 1.32],
          [x - 0.085, 1.41],
          [x, 1.29],
          [x + 0.085, 1.41],
          [x + 0.25, 1.32],
          [x + 0.14, 1],
          [x + 0.39, 0.56],
          [x - 0.39, 0.56],
          [x - 0.14, 1],
        ],
        c,
      );
      p.rect(x - 0.16, 0.98, 0.32, 0.058, linen);
      break;
    case 'floral':
    case 'clay':
      for (const i of [-1, 0, 1]) {
        const u = x + i * span * 0.287,
          h = i === 0 ? 1.02 : 0.84;
        p.poly(
          [
            [u - 0.1, 0.38],
            [u - 0.177, h - 0.22],
            [u - 0.064, h - 0.1],
            [u - 0.082, h],
            [u + 0.082, h],
            [u + 0.064, h - 0.1],
            [u + 0.177, h - 0.22],
            [u + 0.1, 0.38],
          ],
          i === 0 ? c : 0xed9357,
        );
        p.rect(u - 0.14, h - 0.19, 0.28, 0.055, linen);
        if (shop.goods === 'floral')
          for (const j of [-1, 0, 1]) {
            p.rect(u + j * 0.08 - 0.016, h, 0.032, 0.25, 0x7eac49);
            p.rect(u + j * 0.096 - 0.066, h + 0.25 - 0.088 * Math.abs(j), 0.132, 0.135, j ? 0xff859a : 0xffd455);
          }
      }
  }
}

// Stroke capitals for the large painted signs. Coordinates run from 0 to 6
// across and 0 to 8 up. A space lifts the brush between strokes.
const capitals: Record<string, string> = {
  A: '003860 1252',
  B: '00085867655404 5463615000',
  C: '6758180701105061',
  D: '00084866624000',
  E: '68080060 0454',
  F: '000868 0454',
  G: '67581807011050616434',
  H: '0008 0464 6068',
  I: '0868 3830 0060',
  J: '186861501001',
  K: '0008 0268 2460',
  L: '080060',
  M: '0008346860',
  N: '00086068',
  O: '100107185867615010',
  P: '00085867655404',
  Q: '100107185867615010 3260',
  R: '00085867655404 3460',
  S: '675818070514546361501001',
  T: '0868 3830',
  U: '080110506168',
  V: '083068',
  W: '0810345068',
  X: '0860 0068',
  Y: '083468 3430',
  Z: '08680060',
};
function lettering(p: DetailPen, label: string) {
  const step = Math.min(0.68, (p.w - 0.66) / label.length);
  let left = (p.w - label.length * step) / 2 + 0.21 * step;
  for (const ch of label) {
    for (const path of (capitals[ch] ?? '').split(' ')) {
      for (let i = 2; i < path.length; i += 2) {
        const x = left + Number(path[i - 2]) * step * 0.096,
          y = 2.34 + Number(path[i - 1]) * 0.068;
        const u = left + Number(path[i]) * step * 0.096,
          v = 2.34 + Number(path[i + 1]) * 0.068;
        const len = Math.hypot(u - x, v - y);
        const dx = (0.045 * (u - x)) / len,
          dy = (0.045 * (v - y)) / len;
        p.poly(
          [
            [x - dx - dy, y - dy + dx],
            [u + dx - dy, v + dy + dx],
            [u + dx + dy, v + dy - dx],
            [x - dx + dy, y - dy - dx],
          ],
          linen,
          0.18,
        );
      }
    }
    left += step;
  }
}

function windows(e: Exterior, shop: Shop, p: DetailPen, east: boolean, door: number) {
  const { paint, cloth } = shop;
  const { w } = p;
  p.rect(0, 0, w, 3.51, paint);
  const range = (u: number, end: number) => {
    const span = end - u;
    if (span < 0.7) return;
    const n = Math.max(1, Math.round(span / 1.63));
    const width = span / n;
    for (let i = 0; i < n; i++) {
      const x = u + i * width + 0.05,
        s = width - 0.1;
      p.rect(x, 0.25, s, 1.76, brass);
      p.rect(x + 0.04, 0.3, s - 0.08, 1.68, black);
      p.rect(x + 0.08, 0.38, s - 0.16, 1.53, shop.use === 'boutique' ? 0x43626a : 0x755042);
      if (!e.far) {
        p.poly(
          [
            [x + 0.08, 0.84],
            [x + 0.08, 1.9],
            [x + 0.72 * s, 1.9],
          ],
          shop.use === 'boutique' ? 0x668b94 : 0xa57550,
        );
        goods(p, shop, x + s / 2, s - 0.16, east);
        p.rect(x + 0.08, 1.64, s - 0.16, 0.057, black);
        p.rect(x + 0.46 * s, 1.66, 0.052, 0.32, black);
      }
      p.box(x - 0.04, 0.09, 0.21, s + 0.08, 0.13, 0.11, e.p.trim);
    }
  };
  if (east) range(0.1, w - 0.1);
  else {
    range(0.1, door - 0.53);
    range(door + 0.53, w - 0.1);
    p.rect(door - 0.478, 0, 0.956, 2.1, brass);
    p.rect(door - 0.427, 0, 0.854, 2.034, 0x583429);
    p.rect(door - 0.345, 0.42, 0.69, 1.43, 0x2e4851);
    p.rect(door - 0.345, 1.55, 0.69, 0.063, brass);
    p.rect(door + 0.247, 0.88, 0.063, 0.34, brass);
    p.rect(door - 0.345, 0.13, 0.69, 0.21, 0x864d31);
    p.box(door - 0.52, 0.03, 0.007, 1.04, 0.26, 0.077, 0xe0ccb2);
  }
  for (const u of [0, w - 0.128]) p.box(u, 0.01, 0, 0.128, 0.13, 3.36, shop.paint);
  const label = east ? shop.side : shop.name;
  p.box(-0.055, 0.03, 2.1, w + 0.11, 0.137, 1.046, paint);
  p.rect(0, 2.16, w, 0.035, brass, 0.17);
  p.rect(0, 3.04, w, 0.035, brass, 0.17);
  if (!e.far) {
    lettering(p, label);
    if (w > label.length * 0.68 + 0.96) {
      for (const x of [0.28, w - 0.28])
        p.poly(
          [
            [x - 0.12, 2.61],
            [x, 2.79],
            [x + 0.12, 2.61],
            [x, 2.43],
          ],
          brass,
          0.18,
        );
    }
  } else p.rect(w * 0.31, 2.43, w * 0.38, 0.19, linen, 0.18);
  if (shop.use === 'boutique' && !east) {
    awning(p, 0.035, 1.14, cloth, e.far, 'cafe');
    awning(p, 1.29, w - 1.4, cloth, e.far, shop.use);
  } else awning(p, 0.085, w - 0.17, cloth, e.far, shop.use);
}

// Railings and window baskets continue round the corner of the inn.
function gallery(e: Exterior, p: DetailPen, z: number, wide: boolean) {
  const w = p.w,
    rail = e.timber ? e.p.frame : 0x253e42,
    out = wide ? 0.39 : 0.28;
  p.box(0, 0.02, z, w, out, 0.115, wide ? rail : e.p.trim);
  p.rect(0, z + 0.59, w, 0.069, rail, out);
  for (let i = 0.06; i < w; i += e.far ? 0.83 : 0.265) p.rect(i, z + 0.09, 0.048, 0.52, rail, out);
  for (let i = 0.42; i < w - 0.8; i += 1.57) {
    p.box(i, out, z + 0.27, 0.84, 0.187, 0.22, e.timber ? 0x8c482b : rail);
    p.box(i - 0.05, out, z + 0.48, 0.94, 0.217, 0.14, e.snow ? 0xf8f9ff : 0x528144);
    if (!e.far && !e.snow)
      for (let k = 0; k < 6; k++)
        p.rect(i + k * 0.156, z + 0.49 + 0.085 * (k % 2), 0.121, 0.118, k % 2 ? e.p.bloom : linen, out + 0.24);
  }
}

function crown(e: Exterior, shop: Shop, w: number, d: number, z: number) {
  const { m, p, far } = e;
  const dining = shop.use === 'dining';
  if (p.form === 'modern' || p.form === 'pueblo') {
    // Roof terrace, shaded by a timber ramada or a crisp canopy.
    const adobe = p.form === 'pueblo',
      beam = adobe ? p.frame : shop.paint;
    m.box(-0.08, -0.08, w + 0.16, d + 0.16, z - 0.16, 0.23, p.trim);
    m.box(0.16, 0.16, w - 0.32, d - 0.32, z + 0.07, 0.074, e.snow ? e.cover : 0xb89573);
    for (const x of [0.42, w * 0.73]) for (const y of [0.47, d * 0.58]) m.box(x, y, 0.11, 0.11, z + 0.1, 1.05, beam);
    m.box(0.27, d * 0.58, w * 0.73, 0.11, z + 1.08, 0.13, beam);
    for (let i = 0; i <= 9; i++) m.box(0.27 + i * w * 0.071, 0.32, 0.104, d * 0.61, z + 1.2, 0.11, beam);
    if (!adobe) m.box(0.16, 0.22, w * 0.8, d * 0.68, z + 1.3, 0.14, e.snow ? e.cover : p.trim);
    for (const east of [true, false]) {
      const pen = m.panel(east ? w : 0, east ? 0 : d, z, east ? d : w, east);
      pen.box(0, -0.13, 0, pen.w, 0.16, 0.44, p.wall);
      pen.box(-0.04, -0.16, 0.43, pen.w + 0.08, 0.26, 0.095, p.trim);
      if (adobe) for (let i = 0.21; i < pen.w; i += 0.54) pen.box(i, 0, -0.14, 0.135, 0.2, 0.14, p.frame);
    }
    return;
  }
  if (e.timber) {
    if (shop.use === 'cafe') {
      e.gable(0, -0.2, w, d + 0.48, z, 2.04, true);
      e.stack(0.21, d * 0.32, z + 0.56, 1.29);
      return;
    }
    e.roof(0, 0, w, d, z, 1.48, false, 0.32);
    const span = w * (dining ? 0.5 : 0.62);
    e.gable((w - span) / 2, d * 0.43, span, d * 0.57 + 0.32, z, 1.82, true);
    e.stack(w - 0.93, d * 0.29, z + 0.65, 1.68);
    return;
  }
  const tropical = p.form === 'lanai' || p.form === 'riviera';
  if (e.tile || tropical) {
    e.roof(0, 0, w, d, z, 1.03, true, 0.33);
    if (shop.use === 'boutique' && p.form !== 'hacienda') {
      m.box(w * 0.36, d * 0.32, w * 0.28, d * 0.36, z + 0.83, 0.51, p.trim);
      m.box(w * 0.37, d * 0.33, w * 0.26, d * 0.36, z + 0.96, 0.314, shop.paint);
      e.roof(w * 0.35, d * 0.31, w * 0.3, d * 0.38, z + 1.39, 0.52, true, 0.128);
    } else if (p.form === 'hacienda' && shop.use !== 'cafe') {
      // A little stepped bell wall over the hacienda's street door.
      const u = w * 0.23;
      m.box(u - 0.54, d - 0.22, 1.08, 0.23, z - 0.05, 1.08, p.wall);
      const pen = m.panel(u - 0.54, d + 0.02, z, 1.08);
      e.arch(pen, 0.22, 0.17, 0.64, 0.81, black);
      pen.rect(0.52, 0.63, 0.04, 0.26, brass);
      pen.poly(
        [
          [0.45, 0.65],
          [0.63, 0.65],
          [0.71, 0.33],
          [0.37, 0.33],
        ],
        brass,
        0.083,
      );
      e.roof(u - 0.62, d - 0.28, 1.24, 0.44, z + 1.14, 0.29, false, 0.12);
    } else {
      m.box(w * 0.26, d * 0.4, w * 0.48, d * 0.2, z + 0.86, 0.46, p.trim);
      m.box(w * 0.29, d * 0.4, w * 0.42, d * 0.2 + 0.02, z + 1, 0.246, shop.paint);
      e.roof(w * 0.23, d * 0.36, w * 0.54, d * 0.28, z + 1.48, 0.56, true, 0.1);
    }
    return;
  }
  const hip = p.form !== 'shingle' && p.form !== 'manor';
  e.roof(0, 0, w, d, z, hip ? 1.35 : 1.78, hip);
  if (p.form === 'prairie') {
    m.box(0.65, d * 0.388, w - 1.3, d * 0.224, z + 1.07, 0.52, shop.paint);
    e.roof(0.53, d * 0.356, w - 1.06, d * 0.288, z + 1.72, 0.38, true, 0.1);
  } else if (!hip || e.classical) {
    const n = dining ? 3 : shop.use === 'cafe' ? 1 : 2;
    for (let i = 0; i < n; i++) {
      const x = (w * (i + 0.5)) / n - 0.47;
      m.box(x, d * 0.67, 0.94, d * 0.26, z + 0.32, 0.86, p.trim);
      if (!far) e.panel(m.panel(x, d * 0.93, z + 0.32, 0.94), 0.16, 0.09, 0.62, 0.76, 0, 1);
      e.gable(x, d * 0.65, 0.94, d * 0.28, z + 1.18, 0.51, false);
    }
    if (!hip) e.stack(w - 0.89, d * 0.41, z + 1, 1.4);
  } else {
    m.box(w / 2 - 0.58, d / 2 - 0.58, 1.16, 1.16, z + 1, 0.88, p.trim);
    m.box(w / 2 - 0.46, d / 2 - 0.606, 0.92, 1.22, z + 1.32, 0.32, shop.paint);
    e.roof(w / 2 - 0.61, d / 2 - 0.61, 1.22, 1.22, z + 1.94, 0.64, true, 0.18);
    m.cylinder(w / 2, d / 2, z + 2.58, 0.085, 0.22, brass, 6);
  }
}

export function entrance(shop: Shop) {
  const b = shop.house;
  return ((b.cells.find((c) => !c.floor && c.doorS)?.gx ?? 0) + 0.5) * b.cellSize;
}

export function drawShop(e: Exterior, shop: Shop) {
  const { house: b, paint } = shop;
  const { m, p } = e;
  const w = b.w * b.cellSize,
    d = b.d * b.cellSize,
    base = 3.65;
  const south = m.panel(0, d, 0, w),
    east = m.panel(w, 0, 0, d, true);
  m.box(0, 0, w, d, 0, base, paint);
  if (b.floors > 1) {
    e.facade(0, 0, w, d, base, b.floors - 1, b.w === 4 ? 3 : 4, b.d === 3 ? 2 : 4, false);
  }
  const door = entrance(shop);
  windows(e, shop, east, true, door);
  windows(e, shop, south, false, door);
  // Only the projecting lip is visible. A full slab would overpaint the
  // upper windows on the rear half of its top face.
  for (const face of [south, east])
    face.box(-0.06, 0.01, 3.213, face.w + 0.12, 0.117, 0.15, e.timber ? p.frame : p.trim);
  if (b.floors > 1) {
    const verandah = e.timber || p.form === 'creole' || p.form === 'lanai' || p.form === 'gallery';
    for (let i = 0; i < b.floors - 1; i++) {
      if (i > 0 && !verandah && i % 2 === 0) continue;
      gallery(e, south, base + i * FLOOR_Z, verandah);
      if (verandah || b.floors > 2) gallery(e, east, base + i * FLOOR_Z, verandah);
    }
  }

  crown(e, shop, w, d, base + (b.floors - 1) * FLOOR_Z);
}
