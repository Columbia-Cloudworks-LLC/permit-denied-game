import { arcade, stoneRing } from './romanesque';
import { chapel } from './aframe';
import { westFront } from './cathedral';
import type { Graphics } from 'pixi.js';
import { plan, type Church } from './catalog';
import { pen, ivory, ink, gold, tone } from './geometry';

import type { Collect } from './geometry';
export function drawChurch(g: Graphics | undefined, c: Church, x0 = 0, y0 = 0, collect?: Collect) {
  const { mount, box, face, roof, cross, dome, poly, drum } = pen(g, x0, y0, collect);
  const { key: k, width: w, depth: d, height: h, wall, roof: tile } = c;
  const [main, ...wings] = plan(c),
    x = main.x,
    m = x + w / 2,
    X = x + w;
  const front = face(false, d),
    side = face(true, X);
  const is = (...keys: Church['key'][]) => keys.includes(k);
  const gothic = is('cathedral', 'revival', 'carpenter');
  const round = is('romanesque', 'basilica', 'byzantine', 'mission', 'silver', 'onion');
  const glass = gothic ? 'lancet' : round ? 'round' : 'square';
  const rise =
    k === 'aframe' ? 9 : is('carpenter', 'log', 'silver') ? 4.7 : is('metal', 'lds') ? 1.2 : w * 0.38;
  const flat = is('storefront', 'mega', 'modern');
  const total = X + c.wing;
  if (c.parking) {
    mount('parking');
    box(0, d, 0, total, c.parking, 0.03, 0x63676b);
    for (let row = 0; row < c.parking - 3; row += 7)
      for (let j = 0.5; j < total - 1; j += 1.55) {
        if (Math.abs(j - m) < 1.4) continue;
        box(j, d + row + 0.65, 0.03, 0.06, 3, 0.02, ivory);
        box(j, d + row + 0.65, 0.03, 1.5, 0.08, 0.02, ivory);
      }
  }
  mount('wall');
  function hall(a: number, b: number, width: number, depth: number, height: number) {
    box(
      a - 0.08,
      b - 0.08,
      0,
      width + 0.16,
      depth + 0.16,
      0.34,
      0x918a7d,
      !is('cathedral', 'aframe', 'romanesque'),
    );
    box(a, b, 0.34, width, depth, height - 0.34, wall, false);
    const f = face(false, b + depth),
      s = face(true, a + width);
    for (const [panel, start, len, shade] of [
      [f, a, width, 1],
      [s, b, depth, 0.73],
    ] as const) {
      if (is('metal', 'carpenter')) {
        for (let i = 0.15; i < len; i += 0.32)
          panel.rect(start + i, 0.34, 0.05, height - 0.34, tone(wall, shade * 0.8));
      } else if (!is('modern', 'mega', 'storefront', 'mission', 'byzantine')) {
        const step = k === 'log' ? 0.38 : k === 'meetinghouse' ? 0.23 : 0.31;
        for (let v = 0.36, row = 0; v < height; v += step, row++) {
          panel.rect(start, v, len, 0.035, tone(wall, shade * 0.79));
          if (!is('meetinghouse', 'log', 'onion'))
            for (let i = row % 2 ? 0.45 : 0.03; i < len; i += 0.87)
              panel.rect(start + i, v, 0.03, step, tone(wall, shade * 0.83));
        }
      }
    }
    box(
      a - 0.12,
      b - 0.12,
      height - 0.22,
      width + 0.24,
      depth + 0.24,
      0.22,
      is('log', 'aframe') ? 0x65412d : ivory,
      false,
    );
  }
  function wing(p: typeof main) {
    const z = k === 'onion' ? 4 : k === 'lds' ? 3.8 : 3;
    hall(p.x, p.y, p.w, p.d, z);
    mount('roof');
    roof(p.x - 0.15, p.y - 0.15, p.w + 0.3, p.d + 0.3, z, 1.35, tile, 1.3);
    mount('wall');
    for (let i = 1; i < p.w; i += 1.7) face(false, p.y + p.d).windowAt(p.x + i, 0.8, 0.93, 1.7, glass);
    for (let i = 1; i < p.d; i += 2) face(true, p.x + p.w).windowAt(p.y + i, 0.8, 1, 1.7, glass);
  }
  if (k === 'onion') wing(wings[0]);
  hall(x, 0, w, d, h);
  for (let i = 1.25; i < d - 0.6; i += k === 'modern' ? 1.16 : 2.32) {
    if (k === 'modern') {
      side.rect(i, 0.45, 0.46, h - 0.93, ink);
      for (let j = 0; j < 6; j++)
        side.rect(i + 0.07, 0.55 + j * 0.61, 0.3, 0.56, [0xd38a48, 0x5382a6, 0x994046][j % 3]);
    } else if (k !== 'aframe') side.windowAt(i, h * 0.24, 1.22, h * 0.62, glass);
    if (k === 'romanesque') {
      stoneRing(side, i, h * 0.86 - 0.61, 0.61, 0.83);
      side.rect(i - 0.72, h * 0.24 - 0.12, 1.44, 0.16, 0xdab582);
      for (const z of [2, 3.17, 4.34])
        side.shape(gold, [i - 0.15, z], [i, z + 0.21], [i + 0.15, z], [i, z - 0.21]);
      box(X, i - 1.31, 0, 0.31, 0.39, h - 0.21, 0x85402d);
      for (const z of [0.26, 1.13, 4.47, 5.41]) box(X, i - 1.36, z, 0.38, 0.49, 0.18, 0xd0ac82);
      for (let j = 0; j < 4; j++) box(X, i - 0.92 + j * 0.58, h - 0.37, 0.19, 0.23, 0.3, 0xc8966e);
    }
    if (is('cathedral', 'revival', 'basilica', 'byzantine')) {
      box(X - 0.08, i - 0.99, 0, 0.44, 0.36, h - 0.28, tone(wall, 0.92));
      box(X - 0.14, i - 1.03, 0.1, 0.6, 0.45, 0.66, ivory);
    }
    if (k === 'cathedral' && i < d - 3) {
      const y = i - 0.8;
      box(X + 1.59, y - 0.12, 0, 0.89, 0.82, 0.55, 0x9f8b70);
      box(X + 1.72, y, 0, 0.63, 0.58, 4.9, wall);
      box(X + 1.63, y - 0.09, 4.8, 0.81, 0.76, 0.26, ivory);
      poly(
        0xb0a792,
        [X, y + 0.58, 7.8],
        [X + 2.2, y + 0.58, 4.9],
        [X + 1.75, y + 0.58, 4],
        [X + 1.36, y + 0.58, 5.28],
        [X + 0.67, y + 0.58, 6.05],
        [X, y + 0.58, 6.29],
      );
      box(X + 1.74, y, 5.07, 0.55, 0.58, 0.56, ivory);
      poly(0x658779, [X + 1.65, y + 0.58, 5.63], [X + 2.01, y + 0.29, 6.74], [X + 2.37, y + 0.58, 5.63]);
      poly(ink, [X + 2.37, y, 5.63], [X + 2.01, y + 0.29, 6.74], [X + 2.37, y + 0.58, 5.63]);
      poly(ivory, [X, y, 7.8], [X, y + 0.58, 7.8], [X + 2.2, y + 0.58, 4.9], [X + 2.2, y, 4.9]);
    }
  }
  mount('roof');
  if (!flat) {
    front.shape(k === 'aframe' ? ink : wall, [x, h - 0.22], [m, h + rise], [X, h - 0.22]);
    roof(x - 0.24, -0.22, w + 0.48, d + 0.44, h, rise, tile, k === 'romanesque' ? 3 : 0);
    if (k !== 'romanesque')
      for (const a of [x - 0.24, X + 0.24])
        front.shape(
          k === 'aframe' ? 0xd4975c : ivory,
          [a, h],
          [m, h + rise],
          [m, h + rise - 0.29],
          [a, h - 0.29],
        );
  } else {
    box(x - 0.32, -0.32, h, w + 0.64, d + 0.64, 0.36, tile);
    box(x, 0, h + 0.36, w, d, 0.05, tone(tile, 0.77));
    if (k !== 'modern')
      for (let i = 0; i < 3; i++) {
        box(1 + i * 1.7, 1, h + 0.41, 1.2, 1.65, 0.54, 0xaaa99e);
        box(1.14 + i * 1.7, 1.16, h + 0.95, 0.92, 1.32, 0.03, ink);
      }
  }
  mount('wall');
  if (k === 'aframe') {
    chapel(pen(g, x0, y0, collect), d);
  } else if (is('mega', 'storefront', 'modern')) {
    const span = k === 'mega' ? 14 : w - 0.8,
      z = k === 'storefront' ? 2.23 : h - 0.56;
    front.rect(m - span / 2, 0.15, span, z - 0.15, ink);
    for (let i = 0; i < Math.floor(span); i++) {
      front.rect(m - span / 2 + i + 0.08, 0.25, 0.87, z - 0.35, i % 2 ? 0x598699 : 0x6899a7);
      if (k === 'storefront') front.rect(m - span / 2 + i + 0.08, 0.25, 0.87, 1.08, 0x325772);
    }
    if (k === 'mega') {
      for (let a = 1; a < 5; a++)
        for (let b = 1; b < 4; b++) {
          mount('roof');
          box(a * 3.5, b * 4, h + 0.41, 2.15, 2, 0.48, 0x9ba09d);
          box(a * 3.5 + 0.2, b * 4 + 0.2, h + 0.89, 1.75, 1.6, 0.03, 0x404e56);
        }
      mount('wall');
      for (let j = 1; j < 3; j++) front.rect(m - 7, j * 2, 14, 0.12, ink);
      cross(2, d, 1.8, 4, false, ivory);
    }
  } else {
    for (const a of [x + 0.95, X - 0.95]) front.windowAt(a, 0.91, 1.12, Math.max(1.33, h * 0.59), glass);
    if (is('cathedral', 'revival', 'carpenter', 'basilica', 'silver', 'romanesque'))
      front.rose(m, k === 'carpenter' ? h + 0.44 : h * 0.85, Math.min(2.25, w * 0.151));
    if (is('meetinghouse', 'country', 'colonial')) front.windowAt(m, h - 0.14, 1, 1.44, 'round');
  }
  if (k === 'romanesque') arcade(pen(g, x0, y0, collect), m, d, h, rise);
  if (k === 'cathedral') westFront(pen(g, x0, y0, collect), m, d, h, rise);
  if (wings.length) wing(wings[wings.length - 1]);
  for (let j = 0; j < 3; j++)
    box(m - 1.5 + j * 0.1, d, 0.13 * j, 3 - 0.2 * j, 1.38 - j * 0.33, 0.14, 0xcfc6b2);
  if (round || gothic) {
    front.arch(m, 0.36, 2.32, 3.26, ivory, gothic);
    front.arch(m, 0.36, 1.92, 3, ink, gothic);
  }
  front.rect(m - 0.93, 0.34, 1.86, 2.17, ink);
  for (const sign of [-1, 1]) {
    const a = m + sign * 0.42;
    front.rect(a - 0.38, 0.41, 0.76, 1.95, flat ? 0x38546a : 0x713c2c);
    front.rect(a - 0.29, 1.32, 0.58, 0.87, flat ? 0xa4c3c5 : 0x965138);
    front.rect(a - sign * 0.28, 1.12, 0.07, 0.22, gold);
  }
  function tower(
    a: number,
    b: number,
    start: number,
    size: number,
    z: number,
    color: number,
    cap: number,
    spire: number,
  ) {
    const u = a - size / 2,
      v = b - size / 2;
    mount([a, b]);
    box(u, v, start, size, size, z - start, color);
    for (const t of [z - size * 0.96, z - 0.18])
      box(u - 0.12, v - 0.12, t, size + 0.24, size + 0.24, 0.2, ivory);
    for (const [panel, center] of [
      [face(false, b + size / 2), a],
      [face(true, a + size / 2), b],
    ] as const) {
      if (k === 'cathedral') {
        for (const offset of [-1, 1]) {
          const u = center + offset * 1.35;
          panel.rect(u - 0.12, 0.38, 0.24, z - 3.7, ivory);
          for (const v of [1, 7.1, 7.39]) panel.rect(u - 0.19, v, 0.38, 0.15, 0xa28b68);
        }
        for (let j = -2; j <= 2; j++) {
          panel.arch(center + j * 0.45, 7.63, 0.43, 1.16, ivory, true);
          panel.arch(center + j * 0.45, 7.73, 0.27, 0.88, 0x716955, true);
        }
        panel.rect(center - size / 2, 7.28, size, 0.17, ivory);
      }
      panel.arch(center, z - size * 0.83, size * 0.53, size * 0.61, ink);
      for (let j = 0; j < 4; j++)
        panel.rect(center - size * 0.21, z - size * (0.76 - 0.091 * j), size * 0.42, 0.055, 0x998974);
      if (k === 'romanesque') {
        const base = z - size * 0.83;
        stoneRing(panel, center, base + size * 0.345, size * 0.265, size * 0.35);
        panel.rect(center - 0.08, base, 0.16, size * 0.59, ivory);
        for (const t of [base, base + size * 0.34]) panel.rect(center - 0.17, t, 0.34, 0.12, gold);
        for (let j = -2; j <= 2; j++) {
          const u = center + j * 0.44;
          panel.arch(u, base - 0.91, 0.4, 0.59, ivory);
          panel.arch(u, base - 0.91, 0.28, 0.48, 0x6e3729);
        }
        panel.rect(center - size / 2, base - 1.02, size, 0.12, ivory);
      }
      if (start === 0) {
        panel.windowAt(center, 1.2, size * 0.43, z * 0.42, glass);
        for (const sign of [-1, 1])
          panel.rect(center + sign * (size * 0.5 - 0.11) - 0.07, 0, 0.14, z - size, 0xd0bc9c);
        panel.rect(center - size / 2, 0.22, size, 0.27, 0xb79e80);
      }
    }
    if (k === 'cathedral') {
      for (const a of [u, u + size])
        for (const t of [v, v + size]) {
          box(a - 0.16, t - 0.16, z - 0.27, 0.32, 0.32, 1.12, wall);
          poly(ivory, [a - 0.21, t, 0.85 + z], [a, t, 2.06 + z], [a + 0.21, t, 0.85 + z]);
        }
    }
    if (k === 'silver') {
      dome(a, b, z, size * 0.62, 1.85, cap, true);
      z += 1.5;
    }
    poly(cap, [u, b + size / 2, z], [a, b, z + spire], [a + size / 2, b + size / 2, z]);
    poly(tone(cap, 0.68), [a + size / 2, v, z], [a, b, z + spire], [a + size / 2, b + size / 2, z]);
    if (k === 'cathedral') {
      for (const side of [-1, 1]) {
        const x = a + side * size * 0.5;
        poly(0x759986, [x, b + size / 2, z], [a, b, z + spire], [x - side * 0.09, b + size / 2, z]);
      }
      for (const v of [0.2, 0.45, 0.7]) {
        const r = (size / 2) * (1 - v),
          t = z + v * spire;
        poly(
          0x668875,
          [a - r, b + r, t],
          [a + r, b + r, t],
          [a + r - 0.04, b + r - 0.04, t + 0.13],
          [a - r + 0.04, b + r - 0.04, t + 0.13],
        );
        poly(
          0x456958,
          [a + r, b - r, t],
          [a + r, b + r, t],
          [a + r - 0.04, b + r - 0.04, t + 0.13],
          [a + r - 0.04, b - r + 0.04, t + 0.13],
        );
      }
    }
    if (k !== 'romanesque') cross(a, b, z + spire - 0.08, 1.14);
    mount('wall');
  }
  if (is('meetinghouse', 'country', 'colonial', 'carpenter', 'lds')) {
    const s = k === 'carpenter' ? 1.35 : k === 'lds' ? 1 : k === 'country' ? 1.52 : 2;
    const z = h + rise,
      b = d - 1.25;
    mount([m, b]);
    box(m - s / 2, b - s / 2, z - 1.42, s, s, 2.1, ivory);
    box(m - s * 0.57, b - s * 0.57, z + 0.6, s * 1.14, s * 1.14, 0.24, 0x424f55);
    tower(
      m,
      b,
      z + 0.82,
      s * 0.77,
      z + (k === 'meetinghouse' ? 3.4 : 2.2),
      ivory,
      k === 'carpenter' ? tile : 0xf1f2e9,
      k === 'lds' ? 5 : 3.3,
    );
  }
  if (is('cathedral', 'silver', 'revival', 'romanesque')) {
    const s = k === 'cathedral' ? 3.4 : 2.55,
      z = h + (k === 'romanesque' ? 2.2 : 4.3);
    for (const a of k === 'revival' ? [X - 0.74] : [x + s * 0.32, X - s * 0.32])
      tower(
        a,
        d - 0.3,
        0,
        s,
        z,
        wall,
        k === 'silver' ? 0xdae9f6 : tile,
        k === 'romanesque' ? 1.6 : k === 'cathedral' ? 6 : 4,
      );
  }
  if (is('onion', 'basilica', 'byzantine')) {
    const onion = k === 'onion',
      r = onion ? 2.58 : w * 0.33,
      b = d * 0.44,
      z = h + rise;
    mount([m, b]);
    drum(m, b, z - r * 0.74, r, r * 0.74 + 1.25, wall);
    const height = r * (onion ? 1.46 : k === 'basilica' ? 1.13 : 0.61);
    dome(m, b, z + 1.25, r, height, onion ? gold : tile, onion);
    cross(m, b, z + 1.25 + height, 1.85, onion);
    if (onion)
      for (const a of [1.55, X + 1.45]) {
        mount([a, 6.5]);
        dome(a, 6.5, 5.1, 1.35, 2.1, gold, true);
        cross(a, 6.5, 7.2, 1.2, true);
      }
  }
  mount('wall');
  if (k === 'colonial') {
    front.rose(m, h + 0.29, 0.61);
    for (const a of [x + 0.3, X - 0.3]) front.rect(a - 0.09, 0.3, 0.18, h - 0.35, ivory);
  }
  if (k === 'log')
    for (const a of [x + 0.26, X - 0.26])
      front.shape(0x613824, [a, h], [m, h + rise - 0.32], [m, h + rise - 0.72], [a, h - 0.34]);
  if (is('country', 'classical', 'colonial', 'basilica')) {
    const width = k === 'classical' ? w : w * 0.69,
      n = k === 'classical' ? 6 : 4,
      z = h - 0.25,
      a = m - width / 2;
    for (let j = 0; j < n; j++) {
      const u = a + 0.4 + ((width - 0.8) * j) / (n - 1);
      box(u - 0.19, d + 1.38, 0, 0.38, 0.42, z, ivory);
      for (const v of [0.08, z - 0.34]) box(u - 0.32, d + 1.28, v, 0.64, 0.62, 0.3, ivory);
    }
    box(a - 0.2, d, z, width + 0.4, 2, 0.38, ivory);
    const f = face(false, d + 2);
    roof(a - 0.2, d, width + 0.4, 2, z + 0.38, width * 0.22, tile);
    f.shape(ivory, [a - 0.2, z + 0.38], [m, z + 0.38 + width * 0.22], [a + width + 0.2, z + 0.38]);
    f.shape(0xc8b897, [a + 0.65, z + 0.51], [m, z + 0.14 + width * 0.22], [a + width - 0.65, z + 0.51]);
  }
  if (k === 'mission') {
    const f = face(false, d + 0.18);
    f.shape(
      wall,
      [0, h - 0.2],
      [0, h + 0.6],
      [1.3, h + 0.83],
      [2, h + 1.56],
      [2.35, h + 3.1],
      [3, h + 3.2],
      [3.4, h + 3.76],
      [4, h + 4],
      [4.6, h + 3.76],
      [5, h + 3.2],
      [5.65, h + 3.1],
      [6, h + 1.56],
      [6.7, h + 0.83],
      [8, h + 0.6],
      [8, h - 0.2],
    );
    for (const a of [3.28, 4.72]) {
      f.arch(a, h + 1, 1.12, 1.86, ink);
      f.arch(a, h + 1.43, 0.56, 0.74, gold);
      f.rect(a - 0.36, h + 1.4, 0.72, 0.14, gold);
    }
    cross(m, d + 0.18, h + 4, 1.4);
  }
  if (k === 'log') {
    box(X - 0.43, 2, 0, 1.2, 1.55, 7.33, 0x837868);
    for (let i = 1; i <= 14; i++) box(X - 0.46, 1.97, i * 0.5, 1.26, 1.61, 0.055, 0x635f55);
    box(X - 0.55, 1.88, 7.3, 1.44, 1.79, 0.33, 0x554c41);
    cross(m, d, 4, 2.8, false, ivory);
  }
  if (k === 'modern') {
    for (const a of [X + 0.7, X + 2.45]) box(a, d, 0, 0.23, 0.32, 8, ink);
    for (const z of [3, 5.6, 7.8]) box(X + 0.7, d, z, 1.98, 0.32, 0.22, ink);
    front.arch(X + 1.66, 6.22, 0.96, 1.55, gold);
    box(X + 1.08, d, 6, 1.18, 0.45, 0.22, gold);
    cross(X + 1.67, d, 8, 1.6, false, ink);
  }
  if (is('metal', 'mega', 'modern', 'storefront'))
    box(m - 1.83, d, 2.5, 3.66, 1.33, 0.18, k === 'metal' ? tile : ink);
  if (k === 'storefront') {
    front.rect(0.55, 0.78, 1.83, 0.46, 0xf2e9cd);
    front.rect(0.63, 0.86, 1.67, 0.3, 0x325772);
    for (let j = 0; j < 6; j++) front.rect(0.77 + j * 0.24, 0.9, 0.14, 0.21, ivory);
  }
  if (k === 'metal') {
    box(X + 1, d, 0, 0.28, 0.28, 2.6, ink);
    box(X - 0.48, d, 1, 3.24, 0.33, 1.55, ink);
    face(false, d + 0.33).rect(X - 0.37, 1.12, 3.02, 1.31, 0xffebb1);
  }
  if (is('storefront', 'metal')) {
    // Five-by-seven vinyl lettering, projected onto the glazing or marquee.
    const f = face(false, k === 'metal' ? d + 0.34 : d);
    const letters = [
      [15, 16, 16, 16, 16, 16, 15],
      [17, 17, 17, 31, 17, 17, 17],
      [17, 17, 17, 17, 17, 17, 14],
      [30, 17, 17, 30, 20, 18, 17],
    ];
    const t = k === 'metal' ? 0.073 : 0.115;
    const a = k === 'metal' ? X + 1.14 : m,
      b = k === 'metal' ? 1.51 : 2.8;
    if (k === 'storefront') f.rect(0, 2.66, w, 1.12, 0x294457);
    [0, 1, 2, 3, 0, 1].forEach((l, i) =>
      letters[l].forEach((bits, j) => {
        for (let u = 0; u < 5; u++)
          if (bits & (16 >> u))
            f.rect(
              a + (6 * i + u - 17.5) * t,
              b + (6 - j) * t,
              t * 1.04,
              t * 1.04,
              k === 'metal' ? ink : ivory,
            );
      }),
    );
  }
}
