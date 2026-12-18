import { lantern, standards } from './beaux';
import { stacks } from './pavilion';
import { Graphics, type Container } from 'pixi.js';
import type { Building } from '../structure/types';
import type { Town } from '../world/town';
import type { DetailPen } from '../render/facadeDetails';
import { drawGroundPoly, drawWorldPoly } from '../render/drawIso';
import { shade } from '../render/palette';
import type { Library } from './catalog';

const ivory = 0xf5e9ce,
  iron = 0x253642,
  copper = 0xb97b40,
  pane = 0x85b9c2;

export function libraryBay(c: Library, p: DetailPen, i: number, f: number, front: boolean, glass: number) {
  const { key, trim, wall } = c;
  if (key === 'gothic') {
    for (const k of [0, 0.08, 0.14]) {
      p.poly(
        [
          [0.1 + k, 0.3],
          [0.9 - k, 0.3],
          [0.9 - k, 1.46],
          [0.5, 2.1 - k],
          [0.1 + k, 1.46],
        ],
        k === 0 ? ivory : k === 0.08 ? iron : glass,
        0.04 + k,
      );
    }
    p.rect(0.47, 0.3, 0.06, 1.52, ivory, 0.2);
    p.rect(0.23, 1.37, 0.54, 0.06, ivory, 0.2);
    if (i % 2 === 0) p.box(0, 0, 0, 0.18, 0.37, 2.18, 0xbab09c);
    return true;
  }
  if (key === 'pueblo') {
    p.box(0.33, 0, 1.98, 0.19, 0.42, 0.18, 0x70462a);
    return false;
  }
  if (key === 'beaux-arts' && f && front && (i === 2 || i === 12)) {
    p.rect(0, 0.12, 1, 2, 0x514438);
    standards(p, i);
    return true;
  }
  if (key === 'beaux-arts' && front && !f && (i === 4 || i === 10)) {
    p.box(0.08, 0.69, 0, 0.84, 0.75, 0.64, ivory);
    p.box(0.18, 0.77, 0.64, 0.64, 0.55, 0.17, 0xcbbda3);
    p.poly(
      [
        [0.2, 0.81],
        [0.32, 1.63],
        [0.68, 1.63],
        [0.8, 0.81],
      ],
      trim,
      1.16,
    );
    p.box(0.37, 0.94, 1.61, 0.26, 0.26, 0.31, trim);
  }
  if (key === 'beaux-arts' || key === 'romanesque' || key === 'postmodern') {
    if (i % 2 === 0) p.box(0, 0, 0, 0.15, 0.25, 2.15, wall);
    return false;
  }
  if (key === 'prairie' && front && i === 0) {
    p.box(0.26, 0.84, 0, 0.06, 0.06, 3.92, ivory);
    p.poly(
      [
        [0.31, 3.86],
        [1.41, 3.68],
        [1.41, 3.08],
        [0.31, 3.25],
      ],
      trim,
      0.91,
    );
    p.rect(0.48, 3.42, 0.36, 0.18, ivory, 0.93);
  }
  if (key === 'prairie') {
    for (let j = 0; j < 12; j++) p.rect(0, j * 0.17, 0.995, 0.023, 0xb59973);
    return false;
  }
  if (['georgian', 'carnegie', 'suburban'].includes(key)) return false;
  const wood = key === 'timber',
    mill = key === 'mill',
    brutal = key === 'brutalist';
  const frame = wood ? wall : key === 'formalist' ? ivory : iron;
  const z = brutal ? 0.87 : mill ? 0.43 : 0.16;
  p.rect(0, z, 1, 2.13 - z, frame);
  p.rect(0.05, z + 0.06, 0.91, 2 - z, brutal ? iron : shade(glass, (f + i) % 3 === 0 ? 1.16 : 1.4), 0.06);
  p.poly(
    [
      [0.06, 2.03],
      [0.45, 2.03],
      [0.94, 1.46],
      [0.94, 1.31],
    ],
    0x87afb7,
    0.07,
  );
  p.rect(0, 1.68, 1, 0.053, frame, 0.08);
  if (key === 'pavilion' && (front || i >= 4)) stacks(p, i);
  if (mill) {
    for (let j = 1; j < 4; j++) p.rect(j / 4, z, 0.035, 1.64, iron, 0.09);
    for (let j = 1; j < 5; j++) p.rect(0, z + j * 0.33, 1, 0.035, iron, 0.1);
    p.box(0, 0, 0, 0.12, 0.19, 2.2, wall);
  } else if (brutal) {
    p.box(0, 0, 0, 0.2, f ? 0.54 : 0.3, 2.35, wall);
    p.box(0, 0, 1.66, 1, f ? 0.66 : 0.35, 0.66, wall);
    for (let j = 0; j < 3; j++) p.rect(0, 1.78 + j * 0.18, 1, 0.02, 0x78766c, f ? 0.67 : 0.36);
  } else if (key === 'net-zero' && !front && i === 4) {
    p.box(0.06, 0, 0, 0.87, 0.65, 1.7, 0x91a6a8);
    for (const z of [0.14, 0.84, 1.61]) p.box(0.03, 0, z, 0.93, 0.68, 0.08, iron);
  } else if (key === 'net-zero') {
    if (i % 5 === 0)
      for (let j = 0; j < 7; j++)
        p.box(0, 0.1, 0.18 + j * 0.27, 0.73, 0.16, 0.26, j % 2 ? 0x587e43 : 0x709755);
    else for (let j = 0; j < 4; j++) p.box(0, 0, 1.24 + j * 0.23, 1, 0.3, 0.06, wall);
  } else if (key === 'flagship' || key === 'googie') {
    const u = (i + f) % 2 ? 1 : 0;
    p.poly(
      [
        [u, 0.15],
        [u + 0.092, 0.15],
        [1.085 - u, 2.11],
        [1 - u, 2.11],
      ],
      key === 'googie' ? ivory : 0xc4d5d7,
      0.14,
    );
    if (key === 'flagship' && front && f === 1 && i % 5 === 1) {
      p.box(0.02, 0, 0.38, 0.96, 0.59, 1.44, trim);
      p.rect(0.08, 0.49, 0.84, 1.21, pane, 0.61);
    }
  } else if (key === 'pavilion' && !front && i < 4) {
    for (let y = 0; y < 5; y++)
      for (let x = 0; x < 3; x++) {
        p.rect(x / 3, 0.24 + y * 0.36, 0.32, 0.35, wall, 0.14);
        p.rect(x / 3 + 0.065, 0.31 + y * 0.36, 0.19, 0.2, iron, 0.15);
      }
  } else {
    p.box(0, 0, 0, wood ? 0.16 : 0.09, key === 'formalist' ? 0.43 : 0.17, 2.34, frame);
    if (wood) p.box(0, 0, 1.98, 1, 0.45, 0.17, wall);
    if (key === 'podium' && f >= 2) p.rect(0, 0.1, 1, 0.58, 0x697981, 0.12);
    if (key === 'pavilion' && !front && i === 6) {
      p.box(0.1, 0, 0, 0.8, 0.53, 1.09, trim);
      p.rect(0.19, 0.71, 0.62, 0.17, iron, 0.54);
      p.box(0.06, 0.02, 1.09, 0.88, 0.59, 0.09, ivory);
    }
    if (key === 'storefront') p.rect(0, 0.72, 1, 0.14, ivory, 0.12);
    if (key === 'bermed' && !front) p.box(0, 0, 0, 1, 0.46, 1.95, 0x78934e);
  }
  return true;
}

// Ring courses are local to one supporting panel, so the whole finial tips with it.
function crown(p: DetailPen, kind: string, snow: boolean) {
  const spire = kind === 'romanesque',
    cupola = kind === 'georgian',
    r = cupola ? 0.69 : spire ? 1.42 : 1.87;
  const ring = (z: number, radius: number) =>
    Array.from({ length: 16 }, (_, i) =>
      p.point(0.5 + radius * Math.cos((i * Math.PI) / 8), z, 0.5 + radius * Math.sin((i * Math.PI) / 8)),
    );
  let prev = ring(0, r);
  function course(z: number, radius: number, color: number) {
    const next = ring(z, radius);
    for (let j = 0; j < 16; j++) {
      const i = (j + 8) % 16,
        k = (i + 1) % 16;
      p.world(
        [prev[i], prev[k], next[k], next[i]],
        shade(color, 0.81 + 0.18 * Math.cos(((i + 2) * Math.PI) / 8)),
      );
    }
    prev = next;
  }
  const roof = snow ? ivory : spire ? 0x384054 : 0x387471;
  course(0.46, r, cupola ? ivory : 0xa55740);
  course(0.6, r * 1.04, ivory);
  course(1.12, r * 0.96, iron);
  course(1.25, r * 1.09, ivory);
  if (!spire && !cupola) {
    course(1.72, r, roof);
    course(2.23, r * 0.77, roof);
    course(2.59, r * 0.43, roof);
  }
  course(spire ? 3.55 : cupola ? 2.32 : 2.78, 0.08, roof);
  course(spire ? 3.91 : cupola ? 2.66 : 3.21, 0, copper);
}

export function libraryPanel(
  c: Library,
  p: DetailPen,
  b: Building,
  x: number,
  y: number,
  f: number,
  snow: boolean,
) {
  const { key, trim } = c,
    w = b.w,
    d = b.d,
    at = p.point;
  const saw = key === 'mill' || key === 'net-zero';
  function height(u: number, v: number) {
    switch (key) {
      case 'carnegie':
        return 0.18 + 0.61 * Math.max(Math.min(u, w - u, d - v, v - 4), Math.min(u - 3, 8 - u, v, d - v));
      case 'gothic':
        return f ? 0.23 + 0.99 * Math.min(u - 2, 7 - u) : 0.21 + 0.47 * Math.min(u, w - u);
      case 'prairie':
        return 0.18 + 0.75 * Math.min(u, w - u);
      case 'georgian':
      case 'suburban':
        return 0.23 + 0.48 * Math.min(v, d - v);
      case 'timber':
        return 0.28 + 0.26 * Math.abs(u - w / 2);
      case 'googie':
        return 0.25 + 0.57 * Math.abs((u % 6) - 3);
      case 'mill':
      case 'net-zero':
        return 0.18 + 0.51 * (v - y + (y % 3));
      case 'bermed':
        return 0.18 + 0.09 * (d - v);
      default:
        return 0.14;
    }
  }
  const a = height(x, y),
    q = height(x + 1, y),
    h = height(x + 1, y + 1),
    l = height(x, y + 1);
  const color = snow
    ? 0xeaf2f4
    : key === 'bermed'
      ? (x + y) % 3
        ? 0x718e48
        : 0x86a459
      : key === 'googie'
        ? ivory
        : key === 'mill'
          ? 0x686e72
          : key === 'pueblo'
            ? 0xd79f68
            : trim;
  const roof = (u: number, v: number) => at(u, (1 - v) * (a + (q - a) * u) + v * (l + (h - l) * u), v);
  const face = (u: number, v: number, s: number, t: number, tone: number) =>
    p.world([roof(u, v), roof(s, v), roof(s, t), roof(u, t)], tone);
  p.world([at(1, 0, 0), at(1, 0, 1), roof(1, 1), roof(1, 0)], shade(c.wall, 0.81));
  p.world(
    [at(0, 0, 1), at(1, 0, 1), roof(1, 1), roof(0, 1)],
    saw && y % 3 === 2 ? pane : shade(c.wall, 0.71),
  );
  face(0, 0, 1, 1, shade(color, 1 + 0.21 * (a - h)));
  if (key === 'pavilion') {
    if (!snow) {
      face(0.025, 0, 0.055, 1, 0x407f73);
      face(0, 0, 0.018, 1, 0x154c47);
      if (y % 3 === 0) face(0, 0.02, 1, 0.05, 0x195751);
    }
    if ((y === 2 && x >= 4 && x <= 8) || (y === 5 && (x < 4 || x >= 9))) {
      p.box(0.04, 0.1, 0.14, 0.92, 0.78, 0.13, iron);
      p.box(0.08, 0.14, 0.27, 0.84, 0.7, 0.055, snow ? ivory : 0x96d2c8);
      p.box(0.48, 0.14, 0.32, 0.047, 0.7, 0.04, iron);
    }
  }
  if (saw && y % 3 === 2) p.box(0, 0.98, 0.15, 0.055, 0.045, 1.57, iron);
  if (key === 'net-zero' && x % 5 !== 0) {
    face(0.04, 0.04, 0.96, 0.96, snow ? ivory : 0x254868);
    face(0.48, 0.04, 0.51, 0.96, 0x7096b0);
    face(0.04, 0.49, 0.96, 0.52, 0x7096b0);
  } else if (key === 'suburban' || key === 'timber' || key === 'gothic')
    face(0, 0, 0.04, 1, shade(color, 1.35));
  if (
    (key === 'romanesque' && f === 1 && x === 9 && y === 7) ||
    (key === 'postmodern' && f === 2 && x === 9 && y === 6)
  )
    return () => crown(p, key, snow);
  if (key === 'georgian' && x === 5 && y === 3)
    return () =>
      crown(
        p.plane((u, z, v) => at(u, z + a - 0.1, v), 1),
        key,
        snow,
      );
  if (key === 'beaux-arts' || key === 'formalist' || key === 'brutalist' || key === 'pavilion') {
    const edge = y === d - 1 || x === w - 1;
    if (edge)
      p.box(
        0,
        0,
        0.06,
        x === w - 1 ? 1.41 : 1,
        y === d - 1 ? 1.41 : 1,
        key === 'brutalist' ? 0.72 : 0.22,
        snow ? ivory : c.wall,
      );
    if (edge && key === 'pavilion') {
      if (y === d - 1) {
        p.box(0, 1.29, 0.26, x === w - 1 ? 1.41 : 1, 0.12, 0.084, iron);
        for (let i = 0; i < 4; i++) p.box(i * 0.25, 0.11, 0.28, 0.095, 1.17, 0.08, snow ? ivory : 0xe1b16a);
      }
      if (x === w - 1) {
        p.box(1.29, 0, 0.26, 0.12, y === d - 1 ? 1.41 : 1, 0.084, iron);
        for (let i = 0; i < 4; i++) p.box(0.1, i * 0.25, 0.28, 1.17, 0.095, 0.08, snow ? ivory : 0xe1b16a);
      }
    }
    if (edge && key === 'beaux-arts') {
      for (let j = 0; j < 4; j++)
        p.box(y === d - 1 ? j / 4 : 0.92, y === d - 1 ? 0.92 : j / 4, 0.28, 0.13, 0.13, 0.37, ivory);
      p.box(
        y === d - 1 ? 0 : 0.88,
        y === d - 1 ? 0.88 : 0,
        0.64,
        y === d - 1 ? 1 : 0.22,
        y === d - 1 ? 0.22 : 1,
        0.095,
        ivory,
      );
    }
  }
  if (key === 'beaux-arts') lantern(p, x, y, snow);
  if (key === 'pueblo') {
    if (y === d - 1 || x === w - 1) p.box(0, 0, 0.14, 1, 1, 0.31, c.wall);
    if (y === 3) for (let j = 0; j < 5; j++) p.box(j * 0.2, 0.12, 0.15, 0.18, 1.22, 0.17, trim);
  }
  if (key === 'formalist' && x >= 4 && x < 7 && y >= 4 && y < 7) {
    p.box(0, 0, 0.14, 1, 1, 0.64, c.wall);
    p.box(0, 0, 0.78, 1, 1, 0.09, trim);
  }
  if (key === 'prairie' && y === d - 1) face(0, 0.9, 1, 1, ivory);
  if (
    (key === 'bermed' && y === 2 && x % 3 !== 0) ||
    (key === 'brutalist' && x >= 4 && x < 7 && y >= 3 && y < 6)
  ) {
    p.box(0.02, 0.03, a, 0.96, 0.94, 0.32, iron);
    p.box(0.09, 0.1, a + 0.32, 0.82, 0.8, 0.04, snow ? ivory : pane);
  }
  if (
    (key === 'flagship' && f === 3 && x >= 5 && x <= 7 && y >= 2 && y <= 3) ||
    (key === 'storefront' && y === 2 && x % 2 === 1) ||
    (key === 'podium' && f === 7 && x === 5 && y === 3)
  ) {
    p.box(0, 0, 0.14, 1, 1, key === 'flagship' ? 1.54 : 0.65, 0xa7b2af);
    for (let j = 0; j < 4; j++) p.rect(0.08, 0.27 + j * 0.1, 0.84, 0.05, iron, 1.02);
  }
  if (key === 'mill' && x === 1 && y === 1) {
    p.box(0, 0, 0, 0.85, 0.85, 3.46, c.wall);
    p.box(-0.06, -0.06, 3.4, 0.97, 0.97, 0.16, iron);
  }
}

export function grounds(root: Container, t: Town, snow: boolean) {
  if (!t.yard) return; // Town lots already have terrain-fitted approaches.
  let g: Graphics | undefined;
  for (const b of t.buildings) {
    const key = b.archetypeId;
    if (!key.startsWith('library-')) continue;
    g ??= root.addChild(new Graphics());
    const w = b.w * b.cellSize,
      y = b.y + b.d * b.cellSize;
    const paint = (u: number, v: number, width: number, depth: number, color: number) =>
      drawGroundPoly(g!, b.x + u, y + v, width, depth, color, snow ? 0.4 : 1);
    if (key === 'library-googie' || key === 'library-suburban') {
      paint(0, 0, w, 4.85, 0x555c5d);
      for (let i = 0; i < 6; i++) {
        const x = b.x + 0.45 + 2.43 * i,
          k = key === 'library-googie' ? 1 : 0;
        drawWorldPoly(
          g,
          [
            { x, y: y + 1.6, z: 0 },
            { x: x + 0.09, y: y + 1.6, z: 0 },
            { x: x + 0.09 + k, y: y + 4.7, z: 0 },
            { x: x + k, y: y + 4.7, z: 0 },
          ],
          ivory,
          0.85,
        );
      }
    } else if (key === 'library-georgian' || key === 'library-prairie') {
      paint(0, 0, w, 3.7, 0x779758);
      paint(w / 2 - 0.9, 0, 1.8, 3.7, 0xcab993);
    } else if (key === 'library-timber' || key === 'library-mill') {
      for (let j = 0; j < 12; j++)
        paint(0.1, j * 0.22, w - 0.2, 0.21, key === 'library-mill' ? 0x92918a : 0xa67749);
    } else if (key === 'library-pueblo' || key === 'library-bermed') {
      const depth = (key === 'library-pueblo' ? 4 : 2) * b.cellSize;
      paint(w / 2 - 2.85, -depth, 5.7, depth + 1, 0xc39d75);
      paint(w / 2 - 1, -depth, 2, depth + 1, ivory);
    }
  }
}
