import { Masonry, ivory, stone, slate, glass } from './districtStone';
export type AddSite = (
  x: number,
  y: number,
  w: number,
  d: number,
  h: number,
  paint: (m: Masonry) => void,
  offset?: number,
) => void;
type P = [number, number, number];
const decks = [0xb08a66, 0xc9a886, 0xb1977b],
  sails = [0x1c4c60, 0xe9dfd1, 0x8c3531, 0x364855, 0xf3ead6];
function vessel(m: Masonry, kind: number, length: number, axis: boolean) {
  // The hull follows the slip, with a pointed bow and an open stern cockpit.
  const L = length,
    B = L * 0.272;
  const p = (x: number, y: number, z: number): P => (axis ? [x * B, y * L, z] : [y * L, x * B, z]);
  const hull = (s: number, z: number) =>
    [
      [0.5, -0.02],
      [0.93, 0.16],
      [1, 0.37],
      [0.91, 0.97],
      [0.09, 0.97],
      [0, 0.37],
      [0.07, 0.16],
    ].map(([a, b]) => p(0.5 + (a - 0.5) * s, b, z));
  const cut = hull(0.81, 0),
    upper = hull(1, 0.46);
  for (let i = 0; i < 7; i++) {
    const j = (i + 1) % 7;
    m.face(i > 3 ? 0x415561 : 0x304557, cut[i], cut[j], upper[j], upper[i]);
  }
  m.face(ivory, ...upper);
  m.face(sails[kind % 5], ...hull(0.86, 0.51));
  const box = (x: number, y: number, w: number, d: number, z: number, h: number, c: number) => {
    if (axis) m.box(x * B, y * L, w * B, d * L, z, h, c);
    else m.box(y * L, x * B, d * L, w * B, z, h, c);
  };
  box(0.13, 0.29, 0.74, 0.39, 0.5, 0.51, stone);
  box(0.16, 0.34, 0.68, 0.31, 1, 0.43, glass);
  box(0.11, 0.32, 0.78, 0.36, 1.42, 0.17, ivory);
  box(0.21, 0.74, 0.58, 0.17, 0.51, 0.08, 0x6c7572);
  if (kind % 3 === 1) {
    const h = 0.89 * L;
    box(0.48, 0.45, 0.044, 0.016, 1.58, h, ivory);
    box(0.47, 0.44, 0.052, 0.42, 2, 0.1, slate);
    m.face(0xb5bec2, p(0.49, 0.45, h + 1.55), p(0.51, 0.45, h + 1.55), p(0.5, 0.89, 0.71));
    m.face(ivory, p(0.49, 0.45, h + 1.55), p(0.51, 0.45, h + 1.55), p(0.5, 0.09, 0.71));
  } else if (kind % 3 === 0) box(0.19, 0.39, 0.62, 0.24, 1.58, 0.23, slate);
}
export function waterfront(add: AddSite) {
  // A continuous boardwalk along the Washington Channel and the Anacostia.
  const quay = (line: number[][], width: number) => {
    for (let i = 1; i < line.length; i++) {
      const [x, y] = line[i - 1],
        [a, b] = line[i],
        dx = a - x,
        dy = b - y,
        n = Math.ceil(Math.hypot(dx, dy) / 8);
      for (let j = 0; j < n; j++) {
        const u = x + (j * dx) / n,
          v = y + (j * dy) / n,
          ax = dx / n,
          ay = dy / n,
          len = Math.hypot(ax, ay);
        const ox = Math.min(0, ax) - width,
          oy = Math.min(0, ay) - width;
        add(u + ox, v + oy, Math.abs(ax) + 2 * width, Math.abs(ay) + 2 * width, 4, (m) => {
          const p = (s: number, t: number, z: number): P => [
            s * ax - (t * ay) / len - ox,
            s * ay + (t * ax) / len - oy,
            z,
          ];
          m.face(0x685e53, p(0, width, 0), p(1, width, 0), p(1, width, 0.57), p(0, width, 0.57));
          m.face(0xbfb29c, p(0, -width, 0.57), p(1, -width, 0.57), p(1, width, 0.57), p(0, width, 0.57));
          for (const t of [width - 0.29, -width])
            m.face(stone, p(0, t, 0.6), p(1, t, 0.6), p(1, t + 0.29, 0.6), p(0, t + 0.29, 0.6));
          for (let s = 0.1; s < 1; s += 0.125)
            m.face(
              0x9c9489,
              p(s, -width, 0.59),
              p(s, width, 0.59),
              p(s + 0.008, width, 0.59),
              p(s + 0.008, -width, 0.59),
            );
          const [x, y] = p(0.26, width - 0.36, 0.59);
          m.box(x, y, 0.2, 0.2, 0.6, 0.43, slate);
          if (j % 2 === 0) {
            const [a, b] = p(0.67, -width + 0.27, 0.6);
            m.box(a, b, 0.09, 0.09, 0.6, 2.53, glass);
            m.box(a - 0.095, b - 0.095, 0.28, 0.28, 3.13, 0.41, ivory);
            m.box(a - 0.13, b - 0.13, 0.35, 0.35, 3.54, 0.09, slate);
          }
        });
      }
    }
  };
  quay(
    [
      [604, 568],
      [648, 574],
      [679, 659],
      [706, 720],
      [733, 736],
      [879, 712],
    ],
    2.4,
  );
  quay(
    [
      [896, 710],
      [959, 692],
      [1021, 668],
      [1030, 662],
    ],
    2.55,
  );
  quay(
    [
      [1042, 656],
      [1075, 637],
      [1117, 565],
    ],
    2.05,
  );
  quay(
    [
      [1109, 670],
      [1059, 706],
      [990, 750],
      [899, 775],
    ],
    1.5,
  );
  const dock = (x: number, y: number, len: number, vertical: boolean, roof = false) => {
    add(x, y, vertical ? 2.2 : len, vertical ? len : 2.2, roof ? 6 : 2, (m) => {
      const box = (u: number, v: number, w: number, d: number, z: number, h: number, c: number) => {
        if (vertical) m.box(v, u, d, w, z, h, c);
        else m.box(u, v, w, d, z, h, c);
      };
      box(0, 0, len, 2.2, 0.12, 0.36, 0x695744);
      for (let i = 0; i < len * 2; i++) box(i * 0.5, 0, 0.48, 2.2, 0.48, 0.1, decks[i % 3]);
      for (let i = 0.33; i < len; i += 3) for (const v of [0.13, 1.89]) box(i, v, 0.21, 0.21, 0, 0.96, 0x54463f);
      if (roof) {
        box(len - 6, -1, 6, 4.2, 0.38, 0.25, 0xa48563);
        for (const u of [len - 5.6, len - 0.47])
          for (const v of [-0.56, 2.64]) box(u, v, 0.15, 0.15, 0.63, 2.35, ivory);
        box(len - 6.25, -1.3, 6.5, 4.8, 2.98, 0.28, 0x874435);
        box(len - 6, -1.1, 6, 4.4, 3.26, 0.22, 0xad5741);
        box(len - 5.9, -0.72, 5.8, 3.64, 3.48, 0.22, 0xb0634c);
      }
    });
  };
  // Finger piers, yacht berths and water-taxi shelters. Keep the two road spans open.
  for (const [x, y, len] of [
    [618, 586, 36],
    [630, 614, 33],
    [641, 640, 32],
    [663, 670, 20],
  ]) {
    dock(x, y, len, false);
    for (let i = 0; i < Math.floor((len - 2) / 5); i++) {
      const k = i + y,
        l = 6.3 + (k % 4) * 0.68;
      for (const v of [y - l - 0.32, y + 2.61]) {
        if ((v > y && i === 1) || k % 8 === 0) continue;
        add(x + i * 5 + 0.49, v, l * 0.272, l, 11, (m) => vessel(m, k + (v > y ? 1 : 0), l, true));
      }
    }
  }
  for (const [x, y, len] of [
    [728, 733, 27],
    [759, 731, 32],
    [792, 725, 21],
    [824, 720, 27],
    [857, 714, 17],
    [914, 702, 27],
    [943, 695, 33],
    [965, 687, 19],
    [996, 676, 23],
    [1052, 649, 19],
  ]) {
    dock(x, y, len, true, true);
    for (let i = 0; i < Math.floor((len - 10) / 4.25); i++) {
      const l = 6.9 + ((x + i) % 4) * 0.72;
      for (const u of [x - l - 0.35, x + 2.6]) {
        if ((x + i) % 6 === 0) continue;
        add(u, y + 4 + i * 4.25, l, l * 0.272, 11, (m) => vessel(m, x + y + i + (u > x ? 2 : 0), l, false));
      }
    }
  }
  // Floating fish stalls and striped market canopies.
  for (let i = 0; i < 6; i++)
    add(608 + i * 6.35, 571, 5.9, 5.4, 4, (m) => {
      m.box(0, 0, 5.9, 5.4, 0, 0.58, 0x75574a);
      m.box(0.4, 0.3, 5.1, 4.46, 0.58, 1.44, 0xebe6d8);
      m.box(0.6, 0.7, 4.7, 4.13, 2.02, 0.55, 0x324857);
      for (let j = 0; j < 10; j++) m.box(j * 0.58, 0, 0.58, 5, 2.57, 0.31, j % 2 ? ivory : i % 2 ? 0x87382b : 0x275365);
    });
}
