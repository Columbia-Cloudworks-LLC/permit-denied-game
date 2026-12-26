import type { Building } from '../../structure/types';
import { executive, west, east, colonnade } from './districtWhiteHouse';
import { bronze, capitol, glass, ivory, Masonry, memorial, obelisk, slate, stone } from './districtStone';
import { shade } from '../../render/palette';

function castle(m: Masonry) {
  const red = 0xa55038,
    trim = 0xc7815c,
    roof = 0x514d4e;
  m.box(0, 0.42, 12, 4.15, 0, 4.05, red);
  const p = m.panel(0, 4.57, 0, 12);
  for (let i = 0; i < 18; i++) {
    const x = i * 0.66 + 0.16;
    p.rect(x, 0.88, 0.38, 1.77, 0x332b2a);
    p.poly(
      [
        [x, 2.65],
        [x + 0.08, 2.86],
        [x + 0.19, 2.9],
        [x + 0.31, 2.86],
        [x + 0.38, 2.65],
      ],
      0x332b2a,
    );
    p.rect(x - 0.07, 0.74, 0.52, 0.14, trim);
    p.rect(x + 0.17, 0.88, 0.05, 1.86, red);
    p.rect(x, 3.22, 0.35, 0.4, glass);
  }
  m.windows(m.panel(12, 0.42, 0, 4.15, true), 5, 1.84, 2, 0);
  m.face(roof, [0, 4.75, 4.05], [12, 4.75, 4.05], [12, 2.45, 5.8], [0, 2.45, 5.8]);
  m.face(red, [12, 0, 4.05], [12, 4.75, 4.05], [12, 2.45, 5.8]);
  const tower = (x: number, y: number, w: number, h: number, spire: number, n = 4) => {
    if (n === 4) {
      m.box(x, y, w, w, 0, h, red);
      for (const east of [false, true]) {
        const f = m.panel(x + (east ? w : 0), y + (east ? 0 : w), 0, w, east);
        for (let s = 0; s < 3; s++) {
          const u = w * (0.1 + 0.29 * s);
          f.rect(u, h - 1.64, w * 0.2, 1.18, 0x302a2d);
          f.poly(
            [
              [u, h - 0.46],
              [u + w * 0.1, h - 0.28],
              [u + w * 0.2, h - 0.46],
            ],
            0x302a2d,
          );
        }
        for (let j = 0.57; j < h - 1.8; j += 1.69) {
          f.rect(w * 0.29, j, w * 0.42, 0.87, glass);
          f.rect(w * 0.47, j, 0.08, 0.87, trim);
        }
        f.rect(0, h - 1.83, w, 0.09, trim);
        f.rect(0, h - 0.15, w, 0.13, trim);
      }
      m.box(x - 0.09, y - 0.09, w + 0.18, w + 0.18, h, 0.18, trim);
      for (let k = 0; k < 4; k++) m.box(x + (w * k) / 4, y + w - 0.18, 0.19, 0.2, h + 0.17, 0.35, red);
    } else
      m.turn(
        x + w / 2,
        y + w / 2,
        0,
        [
          [0, w / 2],
          [h - 0.4, w / 2],
          [h - 0.3, w * 0.57],
          [h, w * 0.57],
        ],
        red,
        n,
      );
    if (spire && n === 4) {
      const up: [number, number, number] = [x + w * 0.5, y + w * 0.5, h + 0.14 + spire];
      const u = x - 0.085,
        v = y - 0.085,
        r = w + 0.17,
        e = h + 0.27;
      m.face(0x4b494e, [u, v + r, e], [u + r, v + r, e], up);
      m.face(0x696869, [u + r, v + r, e], [u + r, v, e], up);
    } else if (spire)
      m.turn(
        x + w / 2,
        y + w / 2,
        h + 0.14,
        [
          [0, w * 0.69],
          [spire, 0.04],
        ],
        roof,
        n,
      );
  };
  tower(0, 2.8, 1.6, 6.4, 2.1);
  tower(1.6, 3.7, 0.93, 5, 1.5, 8);
  tower(4, 2.1, 1.76, 10.4, 3.45);
  tower(5.94, 3.05, 1.69, 8.6, 0, 8);
  tower(7.25, 3.81, 0.91, 6.75, 2, 8);
  tower(10.27, 3, 1.72, 6.24, 1.79);
  tower(11.55, 4.12, 0.78, 5.76, 1.5, 8);
  m.box(4.37, 4.5, 2.4, 0.7, 0, 3.6, red);
  m.panel(4.37, 5.2, 0, 2.4).rect(0.49, 0, 1.42, 2.59, 0x452626);
}

function station(m: Masonry) {
  m.box(0, 0, 15, 7, 0, 4.5, stone);
  m.box(0.21, 0.25, 14.6, 6.4, 4.5, 0.31, ivory);
  for (let k = 0; k < 3; k++) m.box(1 + k * 4.8, 0.3, 3.27, 5.65, 4.81, 0.27, slate);
  m.box(3.1, 6, 8.8, 1.4, 0, 5.63, ivory);
  const p = m.panel(3.1, 7.4, 0, 8.8);
  for (let i = 0; i < 3; i++) {
    const x = 1.55 + i * 2.84;
    p.rect(x - 1, 0.12, 2, 2.63, glass);
    p.poly(
      Array.from({ length: 17 }, (_, j) => [x + Math.cos((Math.PI * j) / 16), 2.74 + Math.sin((Math.PI * j) / 16)]),
      glass,
    );
    for (let j = -3; j < 4; j++) p.rect(x + j * 0.27, 0.22, 0.055, 2.57 + Math.sqrt(1 - (j * 0.27) ** 2), stone);
    for (let j = 0; j < 3; j++) p.rect(x - 1, 0.3 + j * 0.91, 2, 0.068, stone);
    for (const dx of [-1.18, 1.18]) m.column(x + 3.1 + dx, 7.53, 0.2, 0.11, 3.8);
  }
  p.rect(0, 4.09, 8.8, 0.15, 0xb4ad9d);
  p.label('UNION STATION', 4.57, 0.63, 0x46423e, 0.07, 1);
  m.box(2.98, 5.89, 9.04, 1.63, 5.55, 0.26, ivory);
  for (let i = 0; i < 6; i++)
    m.turn(
      3.86 + i * 1.44,
      7.1,
      5.8,
      [
        [0, 0.21],
        [0.27, 0.2],
        [0.84, 0.13],
        [1.01, 0.16],
        [1.19, 0.08],
      ],
      stone,
      7,
    );
  for (const x of [0, 12]) m.windows(m.panel(x, 7, 0, 3), 4, 3.8, 1);
  m.windows(m.panel(15, 0, 0, 7, true), 7, 3.86, 1);
}

// The field is laid out in metres. The dimensions of the concourses
// approximate the outer footprint, independently of the regulation diamond.
function ballpark(m: Masonry) {
  const cx = 112.75,
    home = 195,
    leg = 27.432 / Math.sqrt(2);
  type Point = [number, number, number];
  const path = (x: number, y: number, a: number, b: number, r: number, z: number, c: number) => {
    const l = Math.hypot(x - a, y - b),
      dx = ((y - b) * r) / l,
      dy = ((a - x) * r) / l;
    m.face(c, [x - dx, y - dy, z], [a - dx, b - dy, z], [a + dx, b + dy, z], [x + dx, y + dy, z]);
  };
  const edge = (a: number, r: number, z: number): Point => [cx + r * Math.sin(a), home - r * Math.cos(a), z];
  const disk = (x: number, y: number, r: number, z: number, c: number) => {
    m.face(
      c,
      ...Array.from({ length: 36 }, (_, i): Point => [
        x + r * Math.sin((i * Math.PI) / 18),
        y + r * Math.cos((i * Math.PI) / 18),
        z,
      ]),
    );
  };
  const seat = 0x344d62,
    facade = 0x9e624e;
  m.box(0, 0, 225.5, 267, 0, 1.16, 0x9e9f95);
  m.box(4, 6, 217, 253, 1.16, 0.24, 0x467440);
  // Outfield seats, out-of-town scoreboard and the main video board.
  for (let i = 0; i < 19; i++) {
    m.box(12, 15, 201, 49 - 2 * i, 1.4 + i * 0.77, 0.78, i % 3 ? seat : 0x54708a);
    for (const x of [28, 58, 88, 116, 148, 176, 198]) m.box(x, 60 - 2 * i, 1.56, 4, 2.17 + i * 0.77, 0.07, 0xd4cec1);
  }
  for (const x of [28, 79, 139, 183]) m.box(x, 20, 1.87, 2.1, 13, 18, slate);
  m.box(120, 18, 66, 5, 19, 21, 0x2c3948);
  const screen = m.panel(120, 23, 19, 66);
  screen.rect(1, 1, 64, 19, 0x164267);
  screen.rect(1, 3, 64, 3, 0xb4323d);
  screen.label('NATIONALS', 8, 7, ivory, 0.18, 1);
  for (const x of [8, 199]) m.box(x, 55, 16, 66, 1.5, 17, facade);
  // Grass, warning track and the arcing fence from pole to pole.
  const field = (i: number, z: number, inset = 0) =>
    edge(((i - 16) * Math.PI) / 64, 122.53 - 20.4 * (Math.abs(i - 16) / 16) ** 2 - inset, z);
  for (let i = 0; i < 32; i++) {
    m.face(i % 2 ? 0x508343 : 0x568d49, [cx, home, 1.45], field(i, 1.45), field(i + 1, 1.45));
    m.face(0xb5794d, field(i, 1.5), field(i + 1, 1.5), field(i + 1, 1.5, 4.5), field(i, 1.5, 4.5));
    m.face(0x254b49, field(i, 1.5), field(i + 1, 1.5), field(i + 1, 4.9), field(i, 4.9));
    m.face(0xf5c643, field(i, 4.9), field(i + 1, 4.9), field(i + 1, 5.18), field(i, 5.18));
  }
  const py = home - 18.44;
  disk(cx, py, 29, 1.52, 0xb5774a);
  m.face(
    0x639447,
    [cx - leg + 2, home - leg, 1.54],
    [cx, home - leg * 2 + 2, 1.54],
    [cx + leg - 2, home - leg, 1.54],
    [cx, home - 2, 1.54],
  );
  disk(cx, py, 2.7, 1.56, 0xc48455);
  disk(cx, home, 4.9, 1.56, 0xb0744c);
  for (const side of [-1, 1]) {
    path(cx, home, cx + side * leg, home - leg, 1.45, 1.55, 0xb4774d);
    path(cx, home, cx + side * 72.2, home - 72.2, 0.19, 1.59, ivory);
    m.box(cx + side * 72.2, home - 72.2, 0.49, 0.49, 1.44, 24, 0xf9c935);
    m.box(cx + side * leg - 0.31, home - leg - 0.31, 0.62, 0.62, 1.6, 0.15, ivory);
  }
  for (const y of [home, home - 2 * leg, py]) m.box(cx - 0.35, y - 0.25, 0.7, 0.5, 1.59, 0.08, ivory);
  // Wrap the three decks around the infield. The cutouts at each end give
  // the foul poles and bullpen walls a clear sight line from the plate.
  const bowl = (i: number, back: number, z: number): Point => {
    const a = (i * Math.PI) / 28,
      r = 1 / Math.max(Math.abs(Math.sin(a)) / 79, Math.max(0, -Math.cos(a)) / 37) + back;
    return edge(a, r, z);
  };
  for (let i = 8; i < 48; i++) {
    const side = i < 14 || i >= 42;
    const bands = side ? 14 : 29;
    for (let j = 0; j < bands; j++) {
      const v = j * 1.06,
        h = 2.5 + j * 0.84 + (j >= 13 ? 3 : 0) + (j >= 20 ? 4 : 0);
      m.face(
        j === 13 || j === 20 ? ivory : j === 16 ? glass : i % 4 === 1 ? 0x395575 : seat,
        bowl(i, v, h),
        bowl(i + 1, v, h),
        bowl(i + 1, v + 1.1, h + 0.84),
        bowl(i, v + 1.1, h + 0.84),
      );
      if (j === 13 || j === 20)
        m.face(glass, bowl(i, v, h - 3), bowl(i + 1, v, h - 3), bowl(i + 1, v, h), bowl(i, v, h));
      if (i % 2 === 0)
        m.face(
          0xa5aaac,
          bowl(i, v, h),
          bowl(i + 0.09, v, h),
          bowl(i + 0.09, v + 1.1, h + 0.84),
          bowl(i, v + 1.1, h + 0.84),
        );
    }
    const r = bands * 1.06,
      h = side ? 14.3 : 33.86;
    m.face(facade, bowl(i, r, 1.1), bowl(i + 1, r, 1.1), bowl(i + 1, r, h), bowl(i, r, h));
    for (let f = 3; f < h - 2; f += 5) {
      m.face(glass, bowl(i + 0.1, r, f), bowl(i + 0.91, r, f), bowl(i + 0.91, r, f + 2.7), bowl(i + 0.1, r, f + 2.7));
      m.face(stone, bowl(i, r, f + 2.7), bowl(i + 1, r, f + 2.7), bowl(i + 1, r, f + 3.1), bowl(i, r, f + 3.1));
    }
    if (i % 6 === 1) {
      const [x, y] = bowl(i, r, 0);
      m.box(x, y, 0.76, 0.76, h, 40 - h, slate);
      m.box(x - 5, y - 1, 10, 1.2, 40, 3, slate);
      for (let l = 0; l < 7; l++) m.box(x - 4.65 + l * 1.37, y + 0.23, 1, 0.11, 40.26, 2.4, ivory);
    }
  }
}

function chair(m: Masonry) {
  const oak = 0x7e3524;
  m.box(-0.32, -0.32, 3.64, 3.64, 0, 0.35, 0xaaa08e);
  m.box(-0.16, -0.16, 3.32, 3.32, 0.35, 0.32, 0x6b5b4b);
  for (const x of [0.09, 2.59])
    for (const y of [0.1, 2.55]) {
      m.turn(
        x + 0.15,
        y + 0.15,
        0.66,
        [
          [0, 0.15],
          [0.45, 0.1],
          [1.52, 0.17],
          [1.95, 0.2],
        ],
        oak,
        8,
      );
      if (y < 1) m.box(x, y, 0.31, 0.31, 2.4, 4.78, oak);
    }
  m.box(-0.05, -0.06, 3.08, 3, 2.51, 0.41, oak);
  for (let i = 0; i < 22; i++) m.box(0.01 + i * 0.135, 0.06, 0.135, 2.8, 2.92, 0.12, i % 2 ? 0xcf8969 : 0x863728);
  for (let i = 0; i < 4; i++) m.box(0.18, 0.12 + i * 0.83, 2.59, 0.17, 1.6, 0.16, oak);
  for (const z of [3.35, 4.38, 5.46, 6.54]) m.box(0.25, 0.1, 2.58, 0.25, z, 0.35, oak);
  m.box(-0.09, 0.035, 3.18, 0.41, 6.99, 0.35, 0x93442c);
  m.box(0.95, 3.16, 1.1, 0.05, 0.38, 0.22, 0xb4965e);
}

function warehouse(m: Masonry, w: number, d: number) {
  const brick = 0xb35839;
  m.box(0, 0, w, d, 0, 2.75, brick);
  for (const east of [false, true]) {
    const p = m.panel(east ? w : 0, east ? 0 : d, 0, east ? d : w, east);
    for (let i = 0.4; i < p.w - 0.55; i += 1.15) {
      p.rect(i, 0.23, 0.79, 1.64, glass);
      p.poly(
        [
          [i, 1.87],
          [i + 0.18, 2.14],
          [i + 0.38, 2.22],
          [i + 0.61, 2.14],
          [i + 0.79, 1.87],
        ],
        glass,
      );
      p.rect(i + 0.35, 0.23, 0.06, 1.85, ivory);
      p.rect(i, 1.39, 0.79, 0.09, ivory);
      p.rect(i - 0.15, 0, 0.11, 2.73, shade(brick, 0.74));
    }
  }
  m.face(0x6d777d, [w + 0.18, -0.16, 2.68], [w + 0.18, d + 0.16, 2.68], [w / 2, d + 0.16, 4.4], [w / 2, -0.16, 4.4]);
  m.face(brick, [-0.18, d + 0.16, 2.68], [w + 0.18, d + 0.16, 2.68], [w / 2, d + 0.16, 4.4]);
  m.box(w * 0.35, 0.9, w * 0.3, d - 1.8, 3.96, 0.71, brick);
  m.box(w * 0.32, 0.78, w * 0.36, d - 1.56, 4.64, 0.21, slate);
  m.panel(0, d + 0.19, 2.7, w).label('EASTERN MARKET', 0.05, 0.52, ivory, 0.08, 1);
}

export const buildings: Record<string, (m: Masonry, b: Building) => void> = {
  capitol,
  white: executive,
  west,
  east,
  colonnade,
  lincoln: memorial,
  monument: obelisk,
  castle,
  station,
  park: ballpark,
  chair,
  eastern: (m, b) => warehouse(m, b.w, b.d),
  court(m) {
    m.block(0, 0, 9, 7, 0.05, 4.4, 2);
    m.portico(1, 7, 0.41, 7, 3.97, 8);
    m.stairs(1, 8.3, 7, 0.72, 7);
  },
  library(m) {
    m.block(0, 0, 9, 7, 0, 4.75, 3);
    const roof = m.frame(4.5, 3.5, 0, 1 / m.sx, 1 / m.sy, 1);
    roof.cylinder(0, 0, 5.1, 9, 1.21, ivory);

    roof.dome(0, 0, 6.3, 9.3, 0x71968a, 1.55 / 9.3);
    roof.cylinder(0, 0, 7.79, 0.74, 0.7, 0xd9ac52);
  },
  natural(m) {
    m.block(0, 0, 10, 4.94, 0.03, 3.94, 4, stone);
    for (const x of [0, 7.68]) m.block(x, 4.93, 2.32, 1.91, 0.03, 3.94, 4, stone);
    m.block(3.57, 4.93, 2.86, 1.14, 0, 4.2, 3);
    const porch = m.frame(3.93, 6.06, 0, 0.36, 0.95, 1);
    porch.portico(0, 0, 0.03, 6, 3.91, 6);
    const drum = m.frame(5, 4.05, 0, 1 / m.sx, 1 / m.sy, 1);
    drum.cylinder(0, 0, 4.45, 11.63, 1.31, stone);
    drum.dome(0, 0, 5.66, 12.1, 0x63887b, 1.89 / 12.1);
    drum.cylinder(0, 0, 7.37, 1.06, 0.18, bronze);
  },
  nga(m) {
    m.block(0, 0.85, 9, 5.15, 0.03, 3.43, 2, stone);
    for (const x of [0.4, 5.82]) {
      m.box(x, 1.5, 2.78, 3.8, 3.82, 0.14, 0x99a5a2);
      for (let i = 0; i < 7; i++) m.box(x + i * 0.44, 1.5, 0.043, 3.8, 3.96, 0.04, ivory);
    }
    m.frame(3.58, 6, 0, 0.263, 0.95, 1).portico(0, 0, 0.03, 7, 3.42, 8);
    const dome = m.frame(4.5, 3.44, 0, 1 / m.sx, 1 / m.sy, 1);
    dome.cylinder(0, 0, 3.83, 8.32, 0.67, stone);
    dome.dome(0, 0, 4.5, 8.67, bronze, 1.11 / 8.67);
  },
  jefferson(m) {
    m = m.frame(0.42, 0.92, 0, 1);
    m.cylinder(3.5, 3, 0.1, 3.92, 0.74, ivory, 32);
    m.cylinder(3.5, 3, 0.84, 2.43, 3.46, 0xbfb8a9);
    for (let i = 0; i < 24; i++)
      m.column(3.5 + 3.27 * Math.cos((i * Math.PI) / 12), 3 + 3.27 * Math.sin((i * Math.PI) / 12), 0.83, 0.16, 3.65);
    m.cylinder(3.5, 3, 4.44, 3.71, 0.49, ivory, 32);
    m.dome(3.5, 3, 4.9, 3.41, ivory, 0.58);
  },
  weaver(m) {
    for (let i = 0; i < 23; i++) {
      const x = i * 0.37,
        y = 1.22 * Math.sin((i * Math.PI) / 22);
      m.box(x, y, 0.44, 5 - y * 2, 1.04, 5.6, 0xbcb39f);
      for (let f = 0; f < 7; f++) m.box(x, 5 - y, 0.36, 0.03, 1.25 + f * 0.74, 0.37, glass);
      if (i % 2 === 0) m.column(x, 4.7 - y, 0, 0.13, 1.13, stone);
      m.box(x, y, 0.44, 5 - y * 2, 6.63, 0.15, stone);
    }
  },
};
