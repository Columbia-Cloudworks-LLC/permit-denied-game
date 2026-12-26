import type { Town } from '../town';
import type { Graphics } from 'pixi.js';
import { Rng } from '../../game/rng';
import { drawGroundPoly, drawWorldPoly } from '../../render/drawIso';
import { pointOnRoad } from '../roads';
import { surfaceAt } from '../terrain';
import type { AddSite } from './districtWaterfront';
import { ivory } from './districtStone';

const highway = [
  [-5, 449],
  [63, 511],
  [123, 535],
  [219, 558],
  [330, 616],
  [391, 677],
  [413, 742],
  [425, 808],
  [428, 874],
];
const island = [
  [433, 581],
  [505, 608],
  [586, 672],
  [659, 769],
  [629, 820],
  [605, 727],
  [531, 690],
  [441, 594],
  [433, 581],
];
const promenade = [
  [37, 422],
  [60, 444],
  [110, 454],
  [239, 471],
  [329, 502],
  [377, 525],
  [405, 545],
  [476, 555],
];
const gardens = [
  [104, 351],
  [138, 345],
  [171, 329],
  [211, 328],
  [268, 346],
  [315, 349],
  [377, 343],
  [431, 329],
  [468, 328],
];
// Traffic corridors and paving are laid out in the same coordinates as the
// driveable network. Leave the ceremonial lawns and the river edges green.
export function streetscape(g: Graphics, t: Town) {
  const rect = (a: number, b: number, w: number, d: number, c: number) => drawGroundPoly(g, a, b, w, d, c);
  const rng = new Rng(4140963);
  for (const b of t.buildings) {
    if (
      ![
        'dc-block',
        'dc-cross',
        'dc-terrace',
        'dc-flat',
        'dc-row',
        'dc-yard',
        'dc-wharf',
        'dc-park',
        'dc-weaver',
        'dc-hoover',
        'dc-station',
        'dc-forrestal',
        'dc-library',
        'dc-court',
        'dc-eastern',
      ].includes(b.archetypeId)
    )
      continue;
    const x = b.x,
      y = b.y,
      w = b.cellSize * b.w,
      d = b.cellSize * b.d;
    const pad = b.archetypeId === 'dc-park' ? 2.1 : 1.48;
    rect(x - pad, y - pad, w + pad * 2, d + pad * 2, t.frozen ? 0xd2d3cd : 0xaba999);
    rect(x - 0.84, y - 0.84, w + 1.68, d + 1.68, t.frozen ? 0xdddcd0 : rng.chance(0.5) ? 0xc4b8a6 : 0xc7c2b1);
  }
  for (const seg of t.network.segments) {
    if (seg.roadClass === 'driveway') continue;
    for (let k = 1; k < seg.points.length; k++) {
      const a = seg.points[k - 1],
        b = seg.points[k];
      const dx = b.x - a.x,
        dy = b.y - a.y,
        r = seg.width / 2 + seg.shoulder;
      if (surfaceAt(t.surface, (a.x + b.x) / 2, (a.y + b.y) / 2) === 'water' || Math.abs(dx * dy) > 0.01) continue;
      for (const sign of [-1, 1]) {
        const offset = sign > 0 ? r : -r - 1.09;
        if (dy === 0) rect(Math.min(a.x, b.x), a.y + offset, Math.abs(dx), 1.09, 0xcabfae);
        else rect(a.x + offset, Math.min(a.y, b.y), 1.09, Math.abs(dy), 0xcabfae);
      }
    }
  }
  function trace(line: number[][], r: number, color: number, offset = 0) {
    for (let i = 1; i < line.length; i++) {
      const [x, y] = line[i - 1],
        [a, b] = line[i],
        dx = a - x,
        dy = b - y,
        l = Math.hypot(dx, dy);
      const p = (s: number, o: number) => ({
        x: x + dx * s - (dy / l) * (o + offset),
        y: y + dy * s + (dx / l) * (o + offset),
        z: 0.035,
      });
      drawWorldPoly(g, [p(-0.004, r), p(1.004, r), p(1.004, -r), p(-0.004, -r)], color);
    }
  }
  const ellipse = (x: number, y: number, a: number, b: number) =>
    Array.from({ length: 41 }, (_, i) => [x + a * Math.cos((i * Math.PI) / 20), y + b * Math.sin((i * Math.PI) / 20)]);
  for (const line of [
    gardens,
    promenade,
    [
      [107, 370],
      [154, 357],
      [208, 373],
      [285, 359],
      [360, 371],
      [425, 352],
      [476, 355],
    ],
    [
      [101, 421],
      [168, 425],
      [188, 441],
      [271, 444],
      [333, 432],
    ],
    [
      [169, 305],
      [165, 326],
      [203, 345],
      [211, 375],
    ],
    [
      [315, 305],
      [289, 321],
      [277, 370],
    ],
    [
      [340, 305],
      [375, 346],
      [431, 372],
      [444, 378],
    ],
    [
      [503, 316],
      [524, 342],
    ],
    [
      [648, 418],
      [673, 446],
      [695, 418],
    ],
    [
      [643, 451],
      [694, 451],
    ],
    ellipse(403, 332, 36, 17),
    ellipse(159, 350, 29, 14),
  ])
    trace(line, 0.78, 0xd3c3a7);
  trace(promenade, 1.57, 0x8c897e, 3.36);
  for (const [x, y, w, d] of [
    [723, 165, 42, 31],
    [444, 166, 31, 31],
    [1052, 311, 31, 21],
    [913, 650, 32, 29],
    [639, 421, 60, 39],
  ]) {
    trace(
      [
        [x, y],
        [x + w, y + d],
      ],
      0.56,
      0xd5c8b1,
    );
    trace(
      [
        [x + w, y],
        [x, y + d],
      ],
      0.56,
      0xd5c8b1,
    );
    trace(ellipse(x + w / 2, y + d / 2, w * 0.33, d * 0.33), 0.68, 0xd7cab3);
  }
  // Memorial paths and stone retaining walls. Leave the axis of the pool unobstructed.
  trace(
    [
      [158, 339],
      [199, 350],
      [226, 340],
    ],
    1.21,
    0xc9c3b0,
  );
  trace(
    [
      [158, 339],
      [199, 350],
      [226, 340],
    ],
    0.49,
    0x434844,
  );
  trace(ellipse(147, 443, 9, 7), 1.08, 0xd5c6aa);
  // Virginia bank: parkway curves, wooded paths and the long views across Arlington.
  for (const s of [-3.6, 3.6]) {
    trace(highway, 2.72, 0xc1bca7, s);
    trace(highway, 2.22, 0x626563, s);
    trace(highway, 0.064, 0xdacfa8, s);
  }
  trace(highway, 0.86, 0xd3c4a4, -10);
  for (const line of [
    [
      [-3, 548],
      [100, 556],
      [140, 579],
      [212, 602],
      [268, 657],
      [282, 734],
      [264, 781],
      [218, 819],
      [126, 832],
      [-5, 812],
    ],
    [
      [42, 527],
      [85, 597],
      [135, 636],
      [181, 666],
      [244, 696],
      [320, 707],
      [379, 662],
    ],
    [
      [-4, 729],
      [72, 691],
      [145, 669],
      [198, 634],
      [235, 576],
    ],
    [
      [111, 877],
      [147, 801],
      [156, 731],
      [197, 683],
      [276, 633],
      [304, 614],
    ],
    [
      [252, 870],
      [292, 824],
      [320, 749],
      [317, 665],
      [294, 608],
    ],
    [
      [331, 873],
      [363, 799],
      [367, 727],
      [324, 670],
    ],
    ellipse(175, 686, 103, 93),
    ellipse(175, 686, 43, 39),
    ellipse(175, 686, 20, 17),
  ])
    trace(line, 1.46, 0xb3b0a0);
  for (const [x, y, n, rows] of [
    [14, 565, 42, 10],
    [19, 605, 28, 22],
    [115, 581, 22, 19],
    [216, 623, 23, 12],
    [244, 710, 28, 16],
    [24, 718, 30, 21],
    [105, 754, 25, 14],
    [175, 739, 26, 22],
    [187, 574, 14, 9],
    [35, 826, 37, 11],
    [315, 736, 13, 27],
  ]) {
    // Pale, staggered ranks in the distance across the Potomac.
    for (let j = 0; j < rows; j++)
      for (let i = 0; i < n; i++) {
        if ((i + 1) % 12 === 0) continue;
        rect(x + i * 1.91 + j * 0.59, y + j * 2.85 - i * 0.41, 0.62, 0.45, 0xece9d9);
      }
  }
  // Anacostia Park fields and the riverside trail, below the Douglass Bridge.
  trace(
    [
      [690, 859],
      [748, 803],
      [878, 783],
      [962, 764],
      [1024, 739],
    ],
    1.13,
    0xd1bfa4,
  );
  trace(
    [
      [736, 859],
      [780, 836],
      [855, 834],
      [884, 814],
    ],
    0.84,
    0xb9af95,
  );
  for (const [x, y] of [
    [766, 810],
    [815, 804],
  ]) {
    rect(x, y, 39, 23, t.frozen ? 0xe4ebe9 : 0x719a55);
    for (let i = 0; i < 5; i++) rect(x + 7.8 * i, y, 3.9, 23, t.frozen ? 0xe4e9e6 : 0x85a961);
    trace(
      [
        [x + 1, y + 1],
        [x + 38, y + 1],
        [x + 38, y + 22],
        [x + 1, y + 22],
        [x + 1, y + 1],
      ],
      0.11,
      ivory,
    );
    trace(
      [
        [x + 19.5, y + 1],
        [x + 19.5, y + 22],
      ],
      0.11,
      ivory,
    );
    trace(ellipse(x + 19.5, y + 11.5, 3.65, 3.65), 0.085, ivory);
    for (const s of [-1, 1])
      trace(
        [
          [x + 19.5 + 18.5 * s, y + 6],
          [x + 19.5 + 12 * s, y + 6],
          [x + 19.5 + 12 * s, y + 17],
          [x + 19.5 + 18.5 * s, y + 17],
        ],
        0.11,
        ivory,
      );
  }
  // Waterfront plaza steps and paths linking the ballpark to the river.
  for (const line of [
    [
      [759, 583],
      [760, 697],
      [798, 716],
      [870, 705],
    ],
    [
      [710, 703],
      [725, 691],
      [747, 688],
      [749, 716],
      [774, 728],
    ],
    [
      [915, 653],
      [914, 671],
      [951, 683],
      [990, 669],
      [1020, 653],
    ],
    [
      [648, 659],
      [620, 630],
      [576, 588],
      [538, 578],
    ],
    [
      [600, 575],
      [575, 584],
      [610, 612],
      [647, 655],
    ],
    [
      [547, 563],
      [584, 568],
      [613, 598],
      [618, 620],
    ],
  ])
    trace(line, 1.42, 0xd5c7ae);
  trace(ellipse(734, 709, 12, 10), 0.84, 0xe1d1b6);
  trace(ellipse(587, 587, 9, 7), 1.07, 0xd5c8aa);
  trace(
    [
      [234, 434],
      [257, 449],
      [296, 462],
      [312, 475],
      [341, 487],
    ],
    0.81,
    0xbcb29c,
  );
  trace(island, 1.42, 0x8d8c7c);
  trace(island, 0.24, 0xe5d4a0, 1.3);
  for (const [x, y, a, b] of [
    [502, 628, 13, 8],
    [535, 648, 15, 9],
    [559, 674, 11, 7],
    [591, 695, 15, 10],
    [614, 733, 7, 11],
    [635, 762, 12, 6],
    [635, 786, 8, 9],
  ]) {
    drawWorldPoly(
      g,
      ellipse(x, y, a, b).map(([x, y]) => ({ x, y, z: 0.03 })),
      t.frozen ? 0xcbd9d8 : 0x94a966,
    );
    drawWorldPoly(
      g,
      ellipse(x + a * 0.84, y, b * 0.34, b * 0.28).map(([x, y]) => ({ x, y, z: 0.04 })),
      0xddcfad,
    );
  }
}
export function canopy(t: Town, add: AddSite) {
  const rng = new Rng(4110037);
  const crown = (x: number, y: number, size: number) => {
    if (surfaceAt(t.surface, x, y) === 'water') return;
    const col = t.frozen
      ? 0x90a394
      : t.season === 'autumn'
        ? rng.chance(0.53)
          ? 0xbe873f
          : 0x976445
        : rng.chance(0.4)
          ? 0x637e44
          : rng.chance(0.5)
            ? 0x506c3c
            : 0x475f36;
    const r = size * 0.36;
    add(x - r, y - r, 2 * r, 2 * r, size, (m) => {
      m.box(r - 0.11, r - 0.11, 0.22, 0.22, 0, size * 0.6, 0x554837);
      m.turn(
        r,
        r,
        0.28 * size,
        [
          [0, 0.22 * r],
          [0.19 * size, r],
          [0.52 * size, 0.82 * r],
          [0.71 * size, 0.18 * r],
        ],
        col,
        7,
      );
      if (t.frozen)
        m.turn(
          r,
          r,
          0.78 * size,
          [
            [0, 0.84 * r],
            [0.22 * size, 0.15 * r],
          ],
          ivory,
          7,
        );
    });
  };
  // Low, open oval colonnade in the memorial grounds on the far bank.
  add(151, 664, 48, 44, 8, (m) => {
    m.turn(
      24,
      22,
      0,
      [
        [0, 24],
        [0.68, 23],
        [0.77, 0.01],
      ],
      0xd4cab7,
      52,
      0.81,
    );
    m.turn(
      24,
      22,
      0.78,
      [
        [0, 18.9],
        [1.74, 16],
        [1.91, 0.01],
      ],
      0xc1b39f,
      48,
      0.8,
    );
    for (let i = 0; i < 54; i++) {
      const a = (2 * Math.PI * i) / 54;
      m.cylinder(24 + 20 * Math.cos(a), 22 + 16 * Math.sin(a), 0.78, 0.46, 5.15, ivory, 6);
    }
    m.turn(
      24,
      22,
      5.93,
      [
        [0, 21.71],
        [1, 21.71],
        [1, 18.21],
        [0, 18.21],
      ],
      ivory,
      56,
      0.8,
    );
    m.box(13, 34, 22, 7, 0.6, 6.6, 0xe1dcd0);
    m.box(12.6, 33.6, 22.8, 7.8, 7.2, 0.37, ivory);
    m.box(13.3, 34.3, 21.4, 6.4, 7.57, 0.18, 0xbcb7ab);
    m.stairs(16, 41, 16, 4, 6);
  });
  for (const [x, y] of [
    [766, 810],
    [815, 804],
  ])
    for (const s of [1, 38])
      add(x + s, y + 9, 0.34, 5, 1.32, (m) => {
        for (const v of [0, 4.5]) m.box(0, v, 0.09, 0.09, 0, 1.2, ivory);
        m.box(0, 0, 0.09, 4.6, 1.2, 0.09, ivory);
      });
  for (let j = 0; j < 24; j++) crown(741 + j * 5.7, 801 - j * 0.78, rng.range(4, 7));
  for (let j = 0; j < 19; j++) crown(761 + j * 6.45, 710 + (j < 4 ? 7 : -0.08 * j), rng.range(4, 6));
  for (let j = 0; j < 19; j++) crown(537 + j * 4.5, 573 + Math.max(0, j - 6) * 3.5, rng.range(3.8, 6));
  const grove = (x: number, y: number, n: number, rx: number, ry: number) => {
    for (let i = 0; i < n; i++) {
      const a = rng.range(0, 6.283),
        r = Math.sqrt(rng.range(0, 1));
      crown(x + r * rx * Math.cos(a), y + r * ry * Math.sin(a), rng.range(3.64, 8.5));
    }
  };
  for (const [x, y, n, w, d] of [
    [24, 510, 60, 35, 53],
    [95, 570, 38, 25, 32],
    [169, 625, 35, 60, 19],
    [305, 672, 46, 19, 70],
    [224, 815, 67, 62, 33],
    [363, 809, 97, 49, 72],
    [146, 725, 53, 41, 18],
    [59, 681, 42, 37, 30],
    [235, 670, 21, 16, 24],
    [42, 787, 32, 30, 22],
    [462, 834, 57, 24, 50],
    [573, 692, 23, 52, 13],
    [617, 753, 18, 13, 38],
    [643, 769, 19, 22, 16],
    [83, 336, 32, 15, 23],
    [130, 367, 21, 19, 7],
    [268, 328, 32, 38, 13],
    [299, 369, 24, 26, 9],
    [177, 445, 18, 36, 8],
    [312, 458, 31, 28, 16],
    [357, 353, 23, 19, 15],
    [474, 453, 16, 12, 9],
    [449, 332, 18, 21, 8],
    [660, 454, 14, 22, 6],
    [816, 439, 7, 5, 13],
    [737, 181, 11, 14, 9],
  ])
    grove(x, y, n, w, d);
  for (const line of [highway, island, promenade, gardens])
    for (let j = 1; j < line.length; j++) {
      const [x, y] = line[j - 1],
        [a, b] = line[j],
        dx = a - x,
        dy = b - y,
        L = Math.hypot(dx, dy);
      for (let i = 0; i < L; i += rng.range(4.2, 7.1)) {
        const offset = (rng.chance(0.6) ? 1 : -1) * (line === highway ? 12 : 3.8);
        crown(x + (dx * i - dy * offset) / L, y + (dy * i + dx * offset) / L, rng.range(4.2, 7.1));
      }
    }
  // Street trees occupy unused curb space, avoiding doorways, roadway and missions.
  for (const b of t.buildings) {
    if (!['dc-block', 'dc-flat', 'dc-terrace', 'dc-cross', 'dc-yard'].includes(b.archetypeId)) continue;
    for (let i = 0; i < b.w * b.cellSize; i += 8.2) {
      const x = b.x + 1.8 + i,
        y = b.y + b.d * b.cellSize + 1.94;
      if (
        y > 865 ||
        x > 1117 ||
        pointOnRoad(t.network, x, y) ||
        t.buildings.some(
          (o) =>
            x > o.x - 0.88 && y > o.y - 0.88 && x < o.x + o.w * o.cellSize + 0.88 && y < o.y + o.d * o.cellSize + 0.88,
        )
      )
        continue;
      if (rng.chance(0.76)) crown(x, y, rng.range(3.1, 5.65));
    }
  }
}
