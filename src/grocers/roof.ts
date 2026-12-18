import { vault } from './hall';
import type { DetailPen } from '../render/facadeDetails';
import type { Grocer } from './catalog';
import { shade } from '../render/palette';
const metal = 0xa4b3b3,
  iron = 0x354350,
  white = 0xf2eee0,
  wood = 0x884d2e;

// Reserve the back row for refrigeration and alternate rows for air handlers.
export function unitIndex(g: Grocer, x: number, y: number) {
  if (x % 2 === 0 || y % 2 === 0 || x >= g.w - 1) return -1;
  const n = Math.floor(x / 2) + Math.floor(y / 2) * Math.floor((g.w - 1) / 2);
  return n < g.units ? n : -1;
}

export function panel(g: Grocer, p: DetailPen, x: number, y: number, snow: boolean) {
  const { key: k, w, d, trim, wall } = g;
  const skin = (color: number) => (snow ? 0xe8eff3 : color);
  const roof = k === 'mansard' || k === 'independent' || g.floors > 1 ? 0x777870 : 0xd5d7ce;
  const front = y === d - 1,
    side = x === w - 1;
  const pitch =
    k === 'cedar' || k === 'general' || k === 'dollar' || ((k === 'timber' || k === 'googie') && y >= 3);
  const peak =
    (k === 'regional' && front && (Math.abs(x - 4) <= 2 || Math.abs(x - w + 5) <= 2)) ||
    (k === 'eifs' && front && Math.abs(x - g.entry) <= 2);
  const monitor = k === 'hall' && x >= 5 && x < 11;
  if (monitor) return vault(p, x, y, snow);
  if (pitch || peak) {
    const rise = (u: number) => {
      if (peak)
        return (
          0.35 + 1.55 * (1 - Math.abs(u - (k === 'eifs' ? g.entry + 0.5 : x < w / 2 ? 4.5 : w - 4.5)) / 2.5)
        );
      const t = 1 - Math.abs((u * 2) / w - 1);
      return 0.18 + (k === 'googie' ? 2.4 * Math.sqrt(t * (2 - t)) : t * (k === 'dollar' ? 0.54 : 1.82));
    };
    const a = rise(x),
      b = rise(x + 1),
      at = p.point;
    const face = peak ? wall : k === 'timber' ? wood : 0xe2cda7;
    p.poly(
      [
        [0, 0],
        [1, 0],
        [1, b],
        [0, a],
      ],
      face,
      1,
    );
    p.world([at(1, 0, 0), at(1, 0, 1), at(1, b, 1), at(1, b, 0)], shade(face, 0.76));
    if (peak) {
      p.rect(0.08, 0.16, 0.84, Math.min(a, b) * 0.68, iron, 1.01);
      p.rect(0.14, 0.22, 0.72, Math.min(a, b) * 0.53, 0x90b6be, 1.02);
    }
    const color = skin(k === 'general' || k === 'dollar' ? metal : k === 'googie' ? white : trim);
    p.world([at(0, a, 0), at(1, b, 0), at(1, b, 1), at(0, a, 1)], shade(color, a < b ? 1.12 : 0.91));
    p.world([at(0, a, 0), at(0.04, a + 0.04, 0), at(0.04, a + 0.04, 1), at(0, a, 1)], shade(color, 0.7));
    p.poly(
      [
        [0, a],
        [1, b],
        [1, b - 0.12],
        [0, a - 0.12],
      ],
      trim,
      1.03,
    );
    if (k === 'cedar' && x === 4 && y === 3)
      return () => {
        p.box(0, 0, 1.8, 1, 1, 0.87, white);
        p.rect(0.14, 2, 0.72, 0.46, iron, 1.02);
        p.box(-0.13, -0.13, 2.67, 1.26, 1.26, 0.19, trim);
        p.box(0.19, 0.19, 2.86, 0.62, 0.62, 0.34, trim);
      };
    if (k === 'general' && front) p.box(0, 0.88, 0, 1, 0.13, 1.04, wood);
    if (k === 'general' && x === 4 && y === 1) p.box(0.2, 0.2, 0.94, 0.56, 0.56, 1.6, 0x984b36);
    return;
  }
  p.box(0, 0, 0, 1, 1, 0.07, skin(roof));
  if (k === 'hall') {
    if (!snow) p.box(0, 0, 0.07, 0.035, 1, 0.012, 0xb7ad90);
    if (x === 4 || x === 11) p.box(x === 4 ? 0.76 : 0, 0, 0.07, 0.24, 1, 0.075, iron);
    if ((x === 1 || x === 14) && y % 3 === 1) {
      p.box(0.08, 0.06, 0.08, 0.84, 0.88, 0.19, iron);
      p.box(0.14, 0.13, 0.27, 0.72, 0.74, 0.08, skin(0x81a5a1));
      p.box(0.47, 0.13, 0.35, 0.06, 0.74, 0.035, metal);
    }
  }
  if (k === 'independent') {
    if (!snow) {
      p.box(0, 0, 0.07, 0.024, 1, 0.006, 0x65665e);
      if (y === 3 && x > 0 && x < 8) p.box(0, 0.42, 0.07, 1, 0.3, 0.012, 0x928e81);
    }
    if (front && x === 4)
      return () => {
        for (const u of [-0.65, 1.57]) p.box(u, 0.66, 0, 0.11, 0.16, 1.5, iron);
        p.box(-1, 0.57, 0.48, 3, 0.32, 1.31, 0xaf3525);
        const s = p.plane((u, z, v) => p.point(u - 1, z, v), 3);
        s.rect(0.04, 0.53, 2.92, 1.21, white, 0.91);
        s.rect(0.1, 0.59, 2.8, 1.09, 0xc23726, 0.92);
        s.label('IGA', 0.76, 0.79, 0xffefbf, 0.93, 1);
        for (let j = 0; j < 10; j++) s.box(0.11 + 0.29 * j, 0.91, 1.59, 0.07, 0.04, 0.07, 0xffcb5e);
      };
    if (y === 3 && (x === 2 || x === 6)) {
      p.box(0.06, 0.05, 0.1, 0.88, 0.87, 0.18, iron);
      p.box(0.13, 0.12, 0.28, 0.74, 0.73, 0.1, skin(0x95c8c6));
      p.box(0.47, 0.12, 0.38, 0.06, 0.73, 0.05, metal);
    }
  }
  if (front || side || !x || !y) {
    const high =
      k === 'mission' ? 0.4 + Math.floor(Math.min(x, w - 1 - x) / 2) * 0.24 : k === 'eifs' ? 0.62 : 0.25;
    p.box(
      side && !front && y ? 0.88 : 0,
      front ? 0.86 : 0,
      0,
      front || !y ? 1 : 0.12,
      front || !y ? 0.14 : 1,
      high,
      wall,
    );
    if (front) p.box(0, 0.82, high, 1, 0.22, 0.09, skin(trim));
  }
  if (g.floors > 1) return;
  if (k === 'independent' && x === 2 && y === 2) p.box(0.16, 0.14, 0.07, 0.69, 0.72, 0.23, metal);
  if (k === 'timber' && y === 2 && x >= w - 3) p.box(0.32, 0.4, 0, 0.32, 0.32, 1.47, metal);

  if (k === 'mansard' && front) {
    for (let j = 0; j < 5; j++)
      p.box(0, 0.3 + j * 0.2, 0.81 - j * 0.18, 1, 0.27, 0.19, shade(trim, 1.2 - j * 0.07));
    return;
  }
  if (unitIndex(g, x, y) >= 0) {
    const h = k === 'club' || k === 'mission' ? 0.85 : 0.54;
    p.box(0.03, 0.04, 0.07, 0.94, 0.88, h, k === 'mansard' ? 0x99897a : metal);
    for (let j = 0; j < 3; j++) p.rect(0.1, 0.15 + j * 0.1, 0.8, 0.046, iron, 0.94);
    p.box(0.12, 0.12, h + 0.07, 0.57, 0.56, 0.045, skin(iron));
    p.box(0.29, 0.29, h + 0.12, 0.23, 0.23, 0.04, metal);
  } else if (!y && x > 0 && x <= Math.ceil(w * (k === 'asian' || k === 'club' ? 0.8 : 0.42))) {
    p.box(0.01, 0.25, 0.07, 0.98, 0.6, 0.42, iron);
    for (let j = 0; j < 4; j++) p.box(0.06 + j * 0.23, 0.26, 0.48, 0.1, 0.58, 0.06, metal);
  } else if ((k === 'organic' || k === 'coop') && y >= 2 && y < d - 1 && x > 0 && !side) {
    p.box(0.01, 0.03, 0.1, 0.98, 0.94, 0.19, skin(0x234973));
    p.box(0.46, 0.03, 0.3, 0.035, 0.94, 0.03, metal);
  } else if ((k === 'supercenter' || k === 'club') && y >= 4 && y % 3 === 1 && x % 2 === 1 && !side) {
    p.box(0.12, 0.12, 0.07, 0.76, 0.76, 0.17, white);
    p.box(0.2, 0.2, 0.24, 0.6, 0.6, 0.09, 0xaadeeb);
  } else if (
    (k === 'hall' ? x === 2 || x === 13 : x === w - 2) &&
    y % 2 === 0 &&
    y > 0 &&
    !front &&
    !['discount', 'independent'].includes(k)
  ) {
    p.box(0.33, 0.33, 0.07, 0.34, 0.34, 0.79, metal);
    p.box(0.19, 0.19, 0.86, 0.62, 0.62, 0.12, skin(iron));
  }
  if ((k === 'organic' || k === 'regional') && y === 4) {
    for (let j = 0; j < 6; j++) p.box(0, 0.08, j * 0.135, 1, 0.1, 0.09, iron);
  }
}
