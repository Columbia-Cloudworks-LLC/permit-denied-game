import { type Masonry, glass, ivory, stone, slate } from './districtStone';
import type { Building } from '../../structure/types';

// The familiar garden elevation, with both historic wings. All coordinates here are metres.
type Point = [number, number, number];
const white = 0xfff9eb,
  sash = 0x405362,
  zinc = 0x788387,
  shadow = 0xafa99d;

function windows(
  m: Masonry,
  x: number,
  y: number,
  w: number,
  east: boolean,
  n: number,
  levels: number[],
  height: number,
  trim = true,
) {
  const p = m.panel(x, y, 0, w, east),
    pitch = w / n;
  for (const z of levels)
    for (let i = 0; i < n; i++) {
      const size = Math.min(1.54, pitch * 0.52),
        a = (i + 0.5) * pitch - size / 2;
      p.rect(a - 0.15, z - 0.17, size + 0.3, height + 0.34, 0xaba99e);
      p.rect(a, z, size, height, sash, 0.05);
      p.rect(a + 0.04, z + 0.08, size - 0.08, height * 0.44, glass, 0.08);
      p.rect(a + size / 2 - 0.04, z, 0.08, height, white, 0.1);
      for (let j = 1; j < 4; j++) p.rect(a, z + (height * j) / 4 - 0.04, size, 0.08, ivory, 0.1);
      p.rect(a - 0.21, z - 0.19, size + 0.42, 0.16, white, 0.12);
      if (trim && z > 4) {
        p.rect(a - 0.27, z + height + 0.08, size + 0.54, 0.21, white, 0.1);
        if (i % 2 === 0)
          p.poly(
            [
              [a - 0.23, z + height + 0.3],
              [a + size / 2, z + height + 0.79],
              [a + size + 0.23, z + height + 0.3],
            ],
            stone,
            0.16,
          );
      }
    }
}
function roof(m: Masonry, x: number, y: number, w: number, d: number, h: number) {
  m.box(x - 0.28, y - 0.28, w + 0.56, d + 0.56, h - 0.64, 0.56, white);
  m.box(x + 0.32, y + 0.34, w - 0.68, d - 0.68, h - 0.08, 0.08, zinc);
  for (let i = 1; i < w - 1; i += 1.6) m.box(x + i, y + 0.5, 0.063, d - 1, h, 0.056, 0x97a3a2);
}
function rail(m: Masonry, x: number, y: number, z: number, w: number) {
  m.box(x, y, w, 0.22, z, 0.15, ivory);
  for (let i = 0.1; i < w; i += 0.52) m.box(x + i, y, 0.098, 0.18, z + 0.15, 0.66, white);
  m.box(x, y, w, 0.24, z + 0.81, 0.14, white);
}
function southPortico(m: Masonry) {
  const arc = (i: number, r: number, z: number): Point => [
    25.605 + Math.cos((i * Math.PI) / 40) * r,
    26.03 + Math.sin((i * Math.PI) / 40) * r * 0.84,
    z,
  ];
  const deck = (r: number, z: number, h: number, c: number) => {
    for (let i = 0; i < 40; i++)
      m.face(i < 19 ? ivory : 0xd2ccbd, arc(i, r, z), arc(i + 1, r, z), arc(i + 1, r, z + h), arc(i, r, z + h));
    m.face(c, ...Array.from({ length: 41 }, (_, i) => arc(i, r, z + h)));
  };
  const fence = (r: number, z: number) => {
    for (let i = 0; i <= 40; i++) {
      const [x, y] = arc(i, r, z);
      m.box(x, y, 0.12, 0.13, z, 0.9, white);
      if (i < 40) m.face(white, arc(i, r, z + 0.87), arc(i + 1, r, z + 0.87), arc(i + 1, r, z + 1), arc(i, r, z + 1));
    }
  };
  deck(8.84, 0, 4.35, stone);
  for (let i = 1; i <= 33; i += 6.6) {
    const edges = (u: number, v: number) => arc(i + u, 8.88, v);
    m.face(
      sash,
      edges(0.3, 0.25),
      edges(5.1, 0.25),
      ...Array.from({ length: 13 }, (_, j) =>
        edges(2.7 + Math.cos((j * Math.PI) / 12) * 2.4, 2.07 + Math.sin((j * Math.PI) / 12) * 1.38),
      ),
    );
  }
  for (const side of [-1, 1])
    for (let j = 0; j < 17; j++) {
      const r = side === 1 ? 1 + j * 0.44 : 39 - j * 0.44;
      const p = arc(r, 10.02, 0);
      m.box(p[0] - 1.25, p[1] - 0.45, 2.5, 0.94, 0, (17 - j) * 0.251, j % 2 ? stone : ivory);
    }
  deck(9.28, 4.22, 0.35, 0xb9b7ab);
  fence(9.06, 4.56);
  deck(8.8, 10.53, 0.34, 0x9e9c91);
  fence(8.65, 10.85);
  for (let i = 0; i < 6; i++) {
    const [x, y] = arc(1 + i * 7.6, 8.65, 0);
    m.column(x, y, 4.58, 0.54, 11.99, white);
  }
  deck(9.43, 16.54, 1.16, ivory);
  deck(9.5, 17.7, 0.32, white);
  deck(8.95, 18.02, 0.12, 0xa2a5a1);
  fence(9.2, 18);
}

export function executive(m: Masonry) {
  // North portico and its pediment appear behind the Executive Residence.
  m.box(16.25, -11.61, 3.4, 11.61, 0, 13.3, ivory);
  m.box(31.5, -11.61, 3.4, 11.61, 0, 13.3, ivory);
  for (let i = 0; i < 8; i++) m.column(15.84 + 2.78 * i, -11.47, 0.55, 0.52, 12.45, white);
  m.box(14.85, -12.28, 21.5, 13.48, 13, 1.1, white);
  m.face(white, [14.85, -12.28, 14.1], [25.6, -12.28, 18.75], [25.6, 2, 18.75], [14.85, 1.2, 14.1]);
  m.face(zinc, [25.6, -12.28, 18.75], [36.35, -12.28, 14.1], [36.35, 1.2, 14.1], [25.6, 1.2, 18.75]);
  m.box(0, 0, 51.21, 26.06, 0, 4.36, stone);
  m.box(0, 0, 51.21, 26.06, 4.36, 12.66, ivory);
  for (const z of [0, 4.04, 16.07, 16.85]) m.box(-0.16, -0.14, 51.53, 26.35, z, 0.33, white);
  for (const east of [false, true]) {
    const x = east ? 51.21 : 0,
      y = east ? 0 : 26.06,
      w = east ? 26.06 : 51.21,
      n = east ? 7 : 13;
    windows(m, x, y, w, east, n, [0.85], 2.34, false);
    windows(m, x, y, w, east, n, [5.44], 3.69);
    windows(m, x, y, w, east, n, [11.4], 2.95);
    for (let j = 0; j <= n; j++)
      if (east || j < 5 || j > 8) {
        const xx = x + (east ? 0 : (j * w) / n),
          yy = y + (east ? w - (j * w) / n : 0);
        m.box(xx - 0.28, yy - 0.24, 0.56, 0.5, 4.41, 11.78, white);
        m.box(xx - 0.43, yy - 0.38, 0.86, 0.76, 15.48, 0.59, stone);
      }
  }
  m.box(-0.34, -0.34, 51.89, 26.74, 17.05, 0.6, white);
  m.box(0, 0, 51.21, 26.06, 17.65, 0.45, stone);
  rail(m, 0.05, 25.86, 18.1, 51);
  m.box(2, 2, 47.2, 21.9, 18.1, 1.45, ivory);
  for (let i = 0; i < 13; i++) m.panel(2, 23.9, 18.1, 47.2).rect(1.12 + i * 3.57, 0.15, 1.31, 1.04, glass);
  const a: Point = [1.73, 24.11, 19.55],
    b: Point = [49.45, 24.11, 19.55],
    c: Point = [49.45, 1.75, 19.55];
  const top: Point = [6.75, 19.64, 21.34],
    top2: Point = [44.46, 19.64, 21.34],
    top3: Point = [44.46, 6.27, 21.34];
  m.face(zinc, [1.73, 1.75, 19.55], c, top3, [6.75, 6.27, 21.34]);
  m.face(0x68777d, b, c, top3, top2);
  m.face(0x7e8a90, a, b, top2, top);
  m.face(0x98a1a0, top, top2, top3, [6.75, 6.27, 21.34]);
  for (const x of [5, 44.4])
    for (const y of [3.4, 19.75]) {
      m.box(x, y, 1.91, 1.74, 19.9, 3.45, ivory);
      m.box(x - 0.13, y - 0.14, 2.16, 2, 23.33, 0.36, white);
      m.box(x + 0.22, y + 0.25, 1.47, 1.3, 23.7, 0.03, slate);
    }
  m.frame(25.5, 13, 21.3, 2.9, 2.9, 3.35).flag(0, 0, 0);
  southPortico(m);
}

function oval(m: Masonry) {
  // The historical office has 10.9 m and 8.8 m internal axes. Add a
  // surround for the curved outer wall and let the cornice overhang it.
  m = m.frame(30.6 * 0.035, 34.86 * 0.192, 0, 0.965, 0.808, 1);
  // A projecting oval bay, with recessed glazing that follows the curved wall.
  const arc = (a: number, z: number, r = 1): Point => [
    30.6 + 6.25 * r * Math.cos(a),
    34.86 + 6.12 * r * Math.sin(a),
    z,
  ];
  m.turn(
    30.6,
    34.86,
    0.21,
    [
      [0, 6.27],
      [0.47, 6.27],
      [0.61, 6.19],
      [6.35, 6.19],
    ],
    ivory,
    48,
    0.98,
  );
  for (let i = 0; i < 7; i++) {
    const a = 0.25 + i * 0.43;
    const face = (z: number, h: number, d: number, c: number, r: number) =>
      m.face(c, arc(a - d, z, r), arc(a + d, z, r), arc(a + d, z + h, r), arc(a - d, z + h, r));
    face(0.88, 4.59, 0.166, shadow, 1.014);
    face(1, 4.36, 0.132, glass, 1.026);
    face(1, 4.36, 0.009, white, 1.031);
    for (let j = 1; j < 6; j++) face(0.96 + j * 0.74, 0.066, 0.132, ivory, 1.032);
    face(5.51, 0.19, 0.177, white, 1.036);
  }
  m.turn(
    30.6,
    34.86,
    6.35,
    [
      [0, 6.24],
      [0.28, 6.52],
      [0.63, 6.52],
      [0.77, 6.34],
    ],
    white,
    48,
    0.98,
  );
  m.turn(
    30.6,
    34.86,
    7.12,
    [
      [0, 6.05],
      [0.16, 6.05],
    ],
    0x8e9591,
    48,
    0.98,
  );
  for (let i = 0; i <= 30; i++) {
    const [x, y] = arc((i * Math.PI) / 30, 7.12);
    m.box(x, y, 0.135, 0.145, 7.12, 0.69, ivory);
    if (i < 30)
      m.face(
        white,
        arc((i * Math.PI) / 30, 7.79),
        arc(((i + 1) * Math.PI) / 30, 7.79),
        arc(((i + 1) * Math.PI) / 30, 7.92),
        arc((i * Math.PI) / 30, 7.92),
      );
  }
}
export function west(m: Masonry) {
  m.box(0, 0, 38, 35, 0, 6.94, ivory);
  windows(m, 38, 0, 35, true, 11, [1.34], 3.7);
  windows(m, 0, 35, 38, false, 11, [1.34], 3.68);
  roof(m, 0, 0, 38, 35, 7.41);
  rail(m, 0, 35, 7.41, 38);
  m.box(3, 3, 28, 23, 7.42, 3.9, ivory);
  windows(m, 3, 26, 28, false, 8, [8.06], 2.39, false);
  windows(m, 31, 3, 23, true, 6, [8.06], 2.39, false);
  roof(m, 3, 3, 28, 23, 11.5);
  for (let i = 0; i < 4; i++) m.box(6 + i * 5.25, 6, 4, 3.2, 11.52, 0.36, 0xb2bec0);
  for (let j = 0; j < 5; j++) m.box(7 + 0.31 * j, 35, 9 - 0.62 * j, 3 - 0.48 * j, 0, (j + 1) * 0.23, stone);
  oval(m);
}
export function east(m: Masonry) {
  m.box(0, 0, 36, 31, 0, 9.7, ivory);
  windows(m, 0, 31, 36, false, 11, [0.81, 5.4], 3.02);
  windows(m, 36, 0, 31, true, 9, [0.81, 5.4], 3.02);
  m.box(-0.1, -0.1, 36.2, 31.2, 4.55, 0.28, white);
  roof(m, 0, 0, 36, 31, 10);
  rail(m, 0, 31, 10, 36);
  m.box(5.8, 5.6, 24.4, 16.2, 10, 0.39, 0xadb3af);
  for (let i = 0; i < 7; i++) m.box(7 + i * 3.5, 6.3, 0.12, 14, 10.4, 0.12, stone);
}
export function colonnade(m: Masonry, b: Building) {
  const east = b.x > 430;
  m.box(-3, 0, 44, 6, 0, 0.44, stone);
  m.box(-3, 0, 44, 0.48, 0, 4.8, ivory);
  for (let i = 0; i < 16; i++) m.panel(0, 0.5, 0.55, 38).rect(i * 2.4 + 0.3, 0, 1.66, 3.42, glass);
  for (let i = 0; i < 18; i++) {
    const x = -1.9 + i * 2.45;
    if (east) m.box(x, 4.75, 0.64, 0.71, 0.42, 4.15, white);
    else m.column(x, 5.17, 0.42, 0.29, 4.16, white);
  }
  roof(m, -3, 0, 44, 6, 5.2);
  rail(m, -3, 5.79, 5.2, 44);
}
