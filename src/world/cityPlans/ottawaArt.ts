import { depthKey } from '../iso';
import type { Town } from '../town';
import { Masonry, glass, ivory, slate, stone } from './districtStone';
import { survey, type Envelope } from './ottawaInfill';
import { copper, gothic, hip, library, parliament, peace, trim } from './ottawaGothic';
import { waterfront } from './ottawaWater';
import { METRES_PER_UNIT as M } from './districtScale';

const windowBlue = 0x53788a;

function offices(m: Masonry, w: number, d: number, h: number, c: number, far: boolean, grid = false) {
  const e = h - 0.72;
  m.box(0, 0, w, d, 0, e, c);
  const n = Math.max(1, Math.round(e / 3.86));
  for (const p of [m.panel(0, d, 0, w), m.panel(w, 0, 0, d, true)]) {
    if (far) {
      if (n > 2)
        for (let i = 0; i < n; i += Math.ceil(n / 5))
          p.rect(0.35, 0.31 + (i * e) / n, p.w - 0.7, (e / n) * 0.56, glass);
      continue;
    }
    const bays = Math.max(2, Math.round(p.w / (grid ? 2.86 : 3.75)));
    for (let j = 0; j < n; j++) {
      const v = ((j + 0.14) * e) / n;
      if (grid) {
        p.rect(0.3, v, p.w - 0.6, (0.79 * e) / n, j % 3 ? windowBlue : 0x456677);
        p.rect(0.3, v, p.w - 0.6, (0.27 * e) / n, 0x304756);
      } else {
        for (let i = 0; i < bays; i++) {
          const u = ((i + 0.21) * p.w) / bays,
            width = (p.w / bays) * 0.58;
          p.rect(u, v, width, (0.69 * e) / n, 0x283943);
          p.rect(u + 0.08, v + 0.12, width - 0.16, (0.42 * e) / n, 0x637984);
          p.rect(u - 0.08, v - 0.07, width + 0.16, 0.1, trim);
        }
      }
    }
    if (grid) for (let i = 1; i < bays; i++) p.rect((i * p.w) / bays, 0, 0.18, e, c);
    p.box(p.w / 2 - 1.25, 0, 0, 2.5, 0.15, 2.8, glass);
    p.rect(p.w / 2 - 0.08, 0, 0.16, 2.8, trim, 0.2);
    p.box(p.w / 2 - 1.55, 0, 2.76, 3.1, 1.1, 0.22, stone);
  }
  m.box(-0.12, -0.12, w + 0.24, d + 0.24, e, 0.26, stone);
  m.box(0.24, 0.24, w - 0.48, d - 0.48, e + 0.26, 0.03, 0x827e73);
  if (w > 7 && d > 7) {
    m.box(w * 0.15, d * 0.18, w * 0.28, d * 0.23, e + 0.29, 0.43, 0xa5a29a);
    if (!far)
      for (let i = 0; i < Math.min(w / 5, 4); i++)
        m.cylinder(w * 0.16 + i * 1.2 + 0.5, d * 0.22 + 0.5, h, 0.44, 0.02, slate, 9);
  }
}

function street(m: Masonry, s: Envelope, far: boolean, pick: number) {
  const { width: w, depth: d, height: h, form } = s;
  if (form === 'tower' || form === 'stone') {
    const c = [0xa99884, 0xd9cdb2, 0xa6abac, 0xcaa681, 0x919c9d, 0xb9b1a2][pick % 6];
    if (h > 44 && w > 30 && d > 30 && pick % 2) {
      offices(m, w, d, 9, c, far);
      offices(m.frame(2, 2, 9, 1), w - 5, d - 6, h - 9, c, far, true);
    } else offices(m, w, d, h, c, far, form === 'tower' && pick % 5 !== 0);
    return;
  }
  const c = [0x95503c, 0xb7754e, 0xb79162, 0x875344, 0xe2cbaa, 0x9b5b46, 0xb06445, 0xd9bfa5][pick % 8];
  const attic = h < 14 && w < 24 && pick % 4 !== 0 ? Math.min(w * 0.29, 3.2, h * 0.34) : 0;
  const e = h - attic;
  if (!attic) offices(m, w, d, h, c, far);
  else {
    m.box(0, 0, w, d, 0, e, c);
    m.box(-0.21, -0.21, w + 0.42, d + 0.42, e - 0.21, 0.24, trim);
    hip(m, w, d, e, attic, pick % 3 ? slate : 0x725045, 0);
    if (!far) {
      for (const p of [m.panel(0, d, 0, w), m.panel(w, 0, 0, d, true)]) {
        const n = Math.max(1, Math.round(e / 3.2));
        m.windows(p, Math.max(2, Math.round(p.w / 3.3)), (e - 0.45) / n, n, 0.25);
      }
      m.box(w * 0.17, d * 0.25, 0.88, 0.91, e, attic * 0.97, c);
      const p = m.panel(0, d, 0, w);
      p.rect(0.44, 0, 1.4, 2.62, trim);
      p.rect(0.6, 0, 1.09, 2.36, pick % 2 ? 0x28483b : 0x752d1f);
      p.box(0.25, 0, 2.62, 1.8, 1.1, 0.24, slate);
    }
  }
  if (!attic && h > 7 && pick % 2) {
    const p = m.panel(0, d, 0, w);
    p.rect(0.38, 0.24, w - 0.76, 2.65, glass);
    const awning = [0x872625, 0x3e675b, 0xc88a40, 0x395675][pick % 4];
    p.box(0.26, 0, 2.84, w - 0.52, 1.03, 0.46, awning);
    if (!far)
      for (let i = 0.52; i < w - 1; i += 1.36) {
        p.rect(i, 2.84, 0.32, 0.46, ivory, 1.05);
        p.rect(i, 0.23, 0.09, 2.61, stone);
      }
  }
}

function chateau(m: Masonry, w: number, d: number, h: number, far: boolean) {
  const lodge = (x: number, y: number, a: number, b: number, top: number) => {
    const f = m.frame(x, y, 0, 1);
    f.box(0, 0, a, b, 0, top - 12, 0xe1cca6);
    const n = Math.round((top - 13) / 4.1);
    for (const p of [f.panel(0, b, 0, a), f.panel(a, 0, 0, b, true)]) {
      if (!far) f.windows(p, Math.floor(p.w / 3.8), 4, n, 1.1);
      else for (let j = 0; j < n; j++) p.rect(0.4, 1.7 + 4 * j, p.w - 0.8, 1.5, 0x766d5b);
      p.rect(0, 8.9, p.w, 0.68, ivory);
      p.rect(0, top - 12.6, p.w, 0.73, trim);
    }
    hip(f, a, b, top - 12, 12, copper, 0.52);
    for (let i = 3; i < a - 1; i += 5.4) {
      f.box(i - 1.1, b - 2, 2.2, 1.83, top - 12, 3.5, trim);
      f.panel(0, b - 0.17, 0, a).rect(i - 0.75, top - 11.5, 1.5, 2.46, glass);
      hip(f.frame(i - 1.24, b - 2.25, 0, 1), 2.48, 2.28, top - 8.5, 2.2, copper, 0);
    }
  };
  lodge(2, 0, w - 4, 29, 47);
  lodge(1, 4, 26, d - 6, 53);
  lodge(w - 29, 7, 28, d - 10, 50);
  lodge(4, d - 33, w - 8, 31, 55);
  lodge(32, d - 29, 32, 29, 58);
  for (const x of [8, 30, w - 30, w - 8]) {
    const r = x === 8 || x === w - 8 ? 7 : 4;
    m.cylinder(x, d - r, 0, r, 45, trim, 12);
    m.turn(
      x,
      d - r,
      45,
      [
        [0, r + 0.4],
        [2, r],
        [h - 46, 0.45],
        [h - 45, 0],
      ],
      copper,
      12,
    );
    for (let j = 0; j < 10; j++) m.panel(x - r, d, 0, 2 * r).rect(r - 0.86, 2 + 4.16 * j, 1.72, 2.65, glass);
  }
}

// The river face of the Canadian Museum of History. Sweep the stone walls
// in plan and vary the copper roof line independently, like the two curved
// wings either side of the entrance. The long Grand Hall is glazed.
function history(m: Masonry, w: number, d: number, h: number, far: boolean) {
  type P = [number, number, number];
  const wing = (x: number, y: number, span: number, depth: number, top: number, phase: number, windows: boolean) => {
    const n = far ? 20 : 48;
    const point = (i: number, f: number, r: number): P => {
      const u = i / n;
      const sweep = Math.sin(2 * Math.PI * u + phase);
      const crown = Math.sin(Math.PI * u);
      const z = top * (0.75 + 0.16 * crown + 0.09 * Math.cos(Math.PI * 3 * u + phase));
      return [x + span * u, y + depth * f + sweep * 6 - 3 * crown, r * z];
    };
    for (let i = 0; i < n; i++) {
      const a = point(i, 0, 1),
        b = point(i + 1, 0, 1),
        c = point(i + 1, 1, 1),
        e = point(i, 1, 1);
      const rock = i / n < 0.28 || i / n > 0.85 ? 0xcab695 : 0xdac9ad;
      m.face(rock, point(i, 1, 0), point(i + 1, 1, 0), c, e);
      m.face(0x7c9687, a, b, c, e);
      if (!far || i % 3 === 0) m.face(0x9cb4a3, a, [a[0] + 0.24, a[1], a[2]], [e[0] + 0.24, e[1], e[2]], e);
      for (const r of [0.13, 0.55, 0.91, 1]) {
        m.face(
          r === 1 ? 0x6b8277 : 0xb39a7c,
          point(i, 1, r - 0.02),
          point(i + 1, 1, r - 0.02),
          point(i + 1, 1, r),
          point(i, 1, r),
        );
      }
      if (windows) {
        m.face(0x426677, point(i, 1, 0.09), point(i + 1, 1, 0.09), point(i + 1, 1, 0.95), point(i, 1, 0.95));
        for (let j = 1; j < 5; j++) {
          const r = j * 0.18;
          m.face(
            0x738f98,
            point(i, 1, r + 0.04),
            point(i + 1, 1, r + 0.04),
            point(i + 1, 1, r + 0.11),
            point(i, 1, r + 0.11),
          );
          m.face(0xc3c3ae, point(i, 1, r), point(i + 1, 1, r), point(i + 1, 1, r + 0.012), point(i, 1, r + 0.012));
        }
        m.face(stone, point(i, 1, 0), point(i + 0.1, 1, 0), point(i + 0.1, 1, 1), point(i, 1, 1));
      }
    }
    m.face(0xbca585, point(n, 0, 0), point(n, 1, 0), point(n, 1, 1), point(n, 0, 1));
  };
  wing(0, 11, w * 0.92, 32, h, 0.9, false);
  wing(11, 34, 103, 30, h * 0.89, 0, false);
  wing(105, 37, 72, 29, 29, 2.1, false);
  wing(0, 57, 74, 26, 19, 0.8, false);
  wing(39, d - 38, 112, 28, 21, 1.9, true);
  wing(145, d - 50, w - 145, 32, 24, 1, false);
  for (const [x, y, r, z] of [
    [25, 67, 14, 20],
    [45, 66, 10, 24],
    [127, 45, 18, 29],
    [166, 74, 15, 24],
  ]) {
    m.turn(
      x,
      y,
      0,
      [
        [0, r],
        [z - 5, r],
        [z - 4.7, r + 0.25],
        [z - 4, r],
        [z - 3, r * 0.96],
      ],
      0xdbc7a9,
      20,
    );
    m.turn(
      x,
      y,
      z - 3,
      [
        [0, r],
        [0.6, r + 0.2],
        [3, r * 0.32],
      ],
      0x719389,
      20,
    );
  }
  for (let i = 0; i < 6; i++) m.box(9 + i, 86 + i * 2, 34 - 2 * i, 2, 0.01, 0.97 - i * 0.15, 0xc5b49a);
}

function landmark(m: Masonry, s: Envelope, far: boolean) {
  const { width: w, depth: d, height: h, form } = s;
  const f = (x: number, y: number, z = 0) => m.frame(x, y, z, 1);
  switch (form) {
    case 'peace':
      return peace(m, w, d, h);
    case 'library':
      return library(m, w, d, h, far);
    case 'centre':
    case 'east':
    case 'west':
      return parliament(m, form, w, d, h, far);
    case 'chateau':
      return chateau(m, w, d, h, far);
    case 'confederation':
      gothic(m, w, d, 27, 35, far);
      for (const x of [0, w / 2 - 12, w - 24]) gothic(f(x, d - 23), 24, 23, 32, h, far);
      break;
    case 'bytown':
      gothic(m, w, d, 9.4, h, far, 0xa59982, 0x4b504e);
      m.panel(0, d, 0, w).label('BYTOWN MUSEUM', 4, 1, ivory, 0.22);
      break;
    case 'basilica':
      gothic(m, w, d, 20, 32, far, 0xaaa698, 0x9fa9b4);
      for (const y of [0, d - 10]) {
        gothic(f(0, y), 10, 10, 32, 36, far, 0xafac9e);
        m.turn(
          5,
          y + 5,
          32,
          [
            [0, 5.6],
            [13, 4.8],
            [14, 5.3],
            [h - 34, 0.22],
            [h - 32, 0],
          ],
          0xc1cbd0,
          8,
        );
      }
      break;
    case 'gallery':
      offices(m, w, d - 14, 22, 0xc4b1a0, far);
      offices(f(75, 8, 22), w - 87, 61, 9, 0xad9687, far);
      offices(f(12, d - 29), w - 36, 29, 20, 0x9fc1c9, far, true);
      m.turn(
        32,
        d - 32,
        0,
        [
          [0, 30],
          [34, 30],
          [h, 0],
        ],
        0x80a7b3,
        8,
      );
      for (let i = -1; i <= 5; i++) {
        const x = 32 + 30 * Math.cos((i * Math.PI) / 4),
          y = d - 32 + 30 * Math.sin((i * Math.PI) / 4);
        if (x + y < d - 14) continue;
        m.cylinder(x, y, 0, 0.42, 34, ivory, 5);
        m.face(stone, [x - 0.37, y, 34], [x + 0.37, y, 34], [32, d - 32, h]);
      }
      break;
    case 'history':
      history(m, w, d, h, far);
      break;
    case 'portage':
    case 'terrasses':
      offices(m, w, d, 12, 0xbfa98c, far);
      for (const [x, y, k] of [
        [0, 0, 1],
        [0.55, 0.04, 0.71],
        [0.13, 0.53, 0.62],
        [0.61, 0.52, 0.83],
      ])
        offices(f(x * w, y * d, 12), w * 0.376, d * 0.385, (h - 12) * k, 0xbbaa91, far, true);
      break;
    case 'hall': {
      const red = 0x994332;
      m.box(1, 0, w - 2, d, 0, 8.8, red);
      hip(m, w, d, 8.8, h - 8.8, 0x657574, 0.18);
      for (const p of [m.panel(w - 1, 0, 0, d, true), m.panel(1, d, 0, w - 2)]) {
        m.windows(p, Math.floor(p.w / 4), 3.7, 2, 0.7);
        p.box(0, 0, 4.1, p.w, 1, 0.52, 0x246858);
        for (let i = 0; i < p.w - 3; i += 4.35) p.box(i, 0, 0, 0.37, 1, 4.1, 0x286151);
      }
      const p = m.panel(1, d, 0, w - 2);
      p.rect(2, 6.2, w - 6, 2.46, 0xf1e8c5);
      p.label('BYWARD MARKET', 6.55, 1.67, 0x673839, 0.14);
      for (let i = 3; i < d - 4; i += 9) {
        m.box(w - 1.04, i, 1.12, 6, 0, 0.92, 0x865e44);
        m.box(w - 1.4, i, 1.9, 6, 2.5, 0.15, i % 2 ? 0xae312b : ivory);
      }
      break;
    }
    case 'arts':
      for (const [x, y, r, k] of [
        [40, 38, 41, h],
        [102, 38, 35, 17],
        [62, 82, 38, 16],
        [125, 78, 33, 13],
      ]) {
        m.turn(
          x,
          y,
          0,
          [
            [0, r],
            [k - 1, r],
            [k, r + 0.5],
          ],
          0xb2a08b,
          6,
        );
        m.turn(
          x,
          y,
          k - 0.7,
          [
            [0, r - 0.64],
            [0.7, r - 1],
          ],
          slate,
          6,
        );
      }
      offices(f(24, d - 22), 91, 21, 12, 0x93abb6, far, true);
      break;
    case 'court':
    case 'senate': {
      const z = h * 0.64;
      offices(f(0, 0), w, d - 6, z, 0xd5c5b1, far);
      hip(m, w, d - 6, z, h - z, form === 'court' ? copper : slate, 0.55);
      const a = w * 0.4;
      m.box((w - a) / 2, d - 17, a, 17, 0, z, stone);
      m.portico((w - a) / 2, d - 2, 0, a, z - 1, 8);
      break;
    }
  }
}

function barricade(m: Masonry, w: number, d: number, key: string) {
  m.box(0, 0, w, d, 0, 0.25, slate);
  m.box(0.06, 0.1, w - 0.12, d - 0.2, 0.25, 1.94, 0xdd731e);
  m.box(0, 0, w, d, 2.19, 0.21, ivory);
  const label = key === 'ott-laurier' ? 'BARRE' : key === 'ott-york' ? 'YORK' : 'CLOSED';
  for (const p of [m.panel(0, d, 0, w), m.panel(w, 0, 0, d, true)]) {
    p.rect(0.12, 0.57, p.w - 0.24, 1.24, 0xbb381e);
    p.label(label, 0.81, 0.64, ivory, 0.12);
    for (let i = 0; i < p.w - 0.42; i += 0.67)
      p.poly(
        [
          [i, 1.85],
          [i + 0.31, 1.85],
          [i + 0.6, 2.16],
          [i + 0.29, 2.16],
        ],
        ivory,
      );
  }
  for (const x of [0.28, w - 0.28]) m.cylinder(x, d / 2, 2.4, 0.17, 0.27, 0xffbb29, 7);
}

export function dress(t: Town) {
  for (const b of t.buildings) {
    const item = survey.get(b);
    if (!b.archetypeId.startsWith('ott-')) continue;
    const w = b.w * b.cellSize,
      d = b.d * b.cellSize;
    const x = b.x + (w - (item?.width ?? w * M) / M) / 2,
      y = b.y + (d - (item?.depth ?? d * M) / M) / 2;
    const pick = Math.floor(7 * b.x + 31 * b.y);
    const cmd = (far: boolean) => ({
      key: (far ? 'ott-far:' : 'ott:') + b.id,
      version: t.seed,
      retain: true,
      // Project Centre Block at its entrance. Its far eastern corner
      // otherwise covers the freestanding tower even though it stands behind it.
      depth: depthKey(b.x + (item?.form === 'centre' ? w / 2 : w), b.y + d, 4),
      run: (g: import('pixi.js').Graphics) => {
        const m = new Masonry(g, x, y, 0, 1, 1 / M, 1 / M, 1 / M);
        if (!item) barricade(m, w * M, d * M, b.archetypeId);
        else if (['tower', 'stone', 'brick'].includes(item.form)) street(m, item, far, pick);
        else landmark(m, item, far);
      },
    });
    b.placeRoofHeight = (item?.height ?? 3) / M + 3;
    b.placeModel = { ...cmd(false), distant: cmd(true) };
  }
  waterfront(t);
}
