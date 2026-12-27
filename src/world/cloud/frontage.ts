import { neighborhood } from './drought';
import type { Graphics } from 'pixi.js';
import type { Town } from '../town';
import { box } from '../../render/uraniumSigns';
import { cream, steel, fence, label, slab, pavement, stand, stripe, type Painter } from './art';
import { drum, face, rod, iron, zinc, oxide, enamel } from './metal';

const concrete: Painter = (g, p) => {
  const { x, y, w, d } = p;
  box(g, x, y, 0, w, d, 0.41, 0x82817a);
  box(g, x + 0.04, y + 0.04, 0.41, w - 0.08, d - 0.08, 2.64, 0xa8a698);
  for (const z of [0.53, 1.22, 1.92, 2.6]) box(g, x + 0.05, y + d - 0.04, z, w - 0.1, 0.035, 0.029, 0x73756c);
  for (const u of [0.12, w - 0.22]) box(g, x + u, y + 0.01, 0, 0.14, d, 3.22, 0x86847b);
  box(g, x, y, 3.05, w, d, 0.09, 0xd9d3b9);
};

export const jobsBanner: Painter = (g, p) => {
  fence(g, p);
  const { x, y, w } = p;
  // Zip ties high at the corners, one loose lower corner.
  const v = y + 0.18;
  face(
    g,
    [
      [x + 0.11, v, 1.61],
      [x + w * 0.5, v, 1.45],
      [x + w - 0.1, v, 1.59],
      [x + w - 0.18, v, 0.41],
      [x + 0.28, v, 0.21],
    ],
    0xf9edce,
  );
  face(
    g,
    [
      [x + 0.28, v, 0.21],
      [x + 0.69, v, 0.29],
      [x + 0.34, v, 0.64],
    ],
    0xd3be94,
  );
  for (const u of [0.18, w - 0.23]) {
    for (const z of [0.49, 1.47]) box(g, x + u, v, z, 0.095, 0.04, 0.084, iron);
  }
  label(g, x + 0.26, v + 0.03, 0.93, w - 0.52, '12 JOBS', 0xa93921, 0.14);
};

function smallPark(t: Town) {
  const bench = stand(t, 'picnic-table', 51.36, 80.85, 2.84, 0.91, (g, p) => {
    const { x, y } = p;
    for (const u of [0.17, 2.46]) {
      box(g, x + u, y, 0, 0.17, 0.83, 0.54, iron);
      box(g, x + u, y, 0.54, 0.17, 0.13, 1.09, steel);
    }
    for (let i = 0; i < 4; i++) {
      box(g, x, y + 0.18 + i * 0.18, 0.54, 2.84, 0.16, 0.1, 0xa97542);
      box(g, x, y, 0.76 + i * 0.21, 2.84, 0.17, 0.18, 0x99603c);
    }
    box(g, x + 0.35, y + 0.18, 0.93, 2.14, 0.04, 0.56, 0xb79457);
    box(g, x + 0.4, y + 0.22, 0.96, 2.04, 0.03, 0.49, iron);
    label(g, x + 0.4, y + 0.26, 1.21, 2.04, 'YOUR PARK', cream, 0.05);
  });
  for (const x of [49.44, 52.36]) stand(t, 'jersey-barrier', x, 83.42, 2.9, 0.39, concrete);
  for (let i = 0; i < 4; i++)
    stand(t, 'shrub', 48.01, 79.59 + i * 0.81, 0.47, 0.47, (g, p) => {
      drum(g, p.x + 0.23, p.y + 0.23, 0, 0.22, 0.26, oxide);
      box(g, p.x + 0.2, p.y + 0.18, 0.25, 0.05, 0.06, 0.46, enamel);
      drum(g, p.x + 0.23, p.y + 0.22, 0.69, 0.16, 0.06, i % 2 ? 0xf89e36 : 0xefcddc, cream, 6);
    });
  return bench;
}

function farmhouse(t: Town) {
  // Independent fence lengths wrap a private strip through the car park.
  const panel = (x: number, y: number, w: number, d: number) => stand(t, 'chain-link-gate', x, y, w, d, fence);
  for (let i = 0; i < 4; i++) {
    panel(96.2 + i * 2.64, 77.93, 2.64, 0.16);
    panel(96.2 + i * 2.64, 95.47, 2.64, 0.16);
  }
  for (let i = 0; i < 7; i++) {
    const y = 79.26 + 2.48 * i;
    if (i !== 5) panel(94.79, y, 0.16, 2.48);
    panel(105.54, y, 0.16, 2.48);
  }
  stand(t, 'mailbox', 95.25, 93.76);
  stand(t, 'patio-chair', 97.08, 90.22);
  stand(t, 'clothesline', 103.8, 94.65);
  stand(t, 'rain-barrel', 104.69, 89.41);
  for (const x of [101.1, 103.54])
    stand(t, 'raised-bed', x, 91.82, 1.94, 2.48, (g, p) => {
      box(g, p.x, p.y, 0, p.w, p.d, 0.23, 0xa86c41);
      box(g, p.x + 0.07, p.y + 0.07, 0.23, p.w - 0.14, p.d - 0.14, 0.05, 0x6c452f);
      for (let i = 0; i < 6; i++) {
        const u = p.x + 0.42 + (i % 2) * 0.88,
          v = p.y + 0.36 + Math.floor(i / 2) * 0.85;
        box(g, u, v, 0.28, 0.08, 0.075, 0.85, 0xbfa476);
        box(g, u - 0.14, v - 0.14, 0.36, 0.33, 0.28, 0.22, i === 1 ? 0x52813c : 0x94803e);
        if (i === 1) drum(g, u + 0.1, v + 0.12, 0.56, 0.104, 0.145, 0xeb4732);
      }
    });
}

function recoveryYard(t: Town) {
  // Beyond the offices, colour-coded bins and pallets of condemned racks.
  for (const [i, c] of [0x4686a4, 0x748a43, 0xd2a23e].entries()) {
    const p = stand(t, 'recycling-bin', 43.12 + i * 1.18, 94.42, 0.79, 0.84, (g, p) => {
      box(g, p.x, p.y, 0, 0.79, 0.84, 1.05, c);
      box(g, p.x - 0.04, p.y - 0.04, 1.05, 0.87, 0.92, 0.12, iron);
      box(g, p.x + 0.16, p.y + 0.84, 0.61, 0.44, 0.03, 0.22, cream);
    });
    p.fragmentColor = c;
  }
  for (let j = 0; j < 6; j++) {
    stand(t, 'utility-cabinet', 28.22 + 1.8 * (j % 3), 93.35 + Math.floor(j / 3) * 1.42, 1.64, 1.27, (g, p) => {
      box(g, p.x, p.y, 0, p.w, p.d, 0.28, oxide);
      for (let k = 0; k < 2 + (j % 3); k++) {
        box(g, p.x + 0.13 * (k % 2), p.y, 0.3 + k * 0.48, 1.53, 1.21, 0.45, steel);
        for (let i = 0; i < 7; i++) box(g, p.x + 0.12 + 0.19 * i, p.y + 1.21, 0.35 + k * 0.48, 0.135, 0.05, 0.29, iron);
        box(g, p.x + 0.3, p.y + 0.4, 0.74 + k * 0.48, 0.71, 0.44, 0.03, 0x859b94);
      }
    });
  }
  stand(t, 'dumpster-corral', 36, 94);
  const genset = stand(t, 'utility-cabinet', 118.97, 98.66, 2.04, 1.14, (g, p) => {
    box(g, p.x, p.y, 0, 2.04, 1.14, 0.18, iron);
    box(g, p.x + 0.03, p.y + 0.09, 0.18, 1.88, 0.97, 0.98, 0xe2a438);
    for (let i = 0; i < 5; i++) box(g, p.x + 0.15, p.y + 1.06, 0.39 + 0.12 * i, 0.87, 0.06, 0.068, steel);
    drum(g, p.x + 1.57, p.y + 0.46, 1.16, 0.116, 0.59, iron);
  });
  const charger = stand(t, 'utility-cabinet', 118.93, 96.72, 0.73, 0.47, (g, p) => {
    box(g, p.x, p.y, 0, p.w, p.d, 1.92, cream);
    box(g, p.x + 0.06, p.y + 0.47, 0.92, 0.6, 0.05, 0.8, iron);
    box(g, p.x + 0.16, p.y + 0.52, 1.36, 0.4, 0.06, 0.23, 0x60b489);
    for (const [z, u, h] of [
      [0.93, 0.37, 0.33],
      [0.33, 0.53, 0.48],
      [0.48, 0.69, 1.2],
    ])
      rod(g, [p.x + u, p.y + 0.56, z], [p.x + u + 0.16, p.y + 0.55, h], 0.063, iron);
  });
  // Saplings in plastic guards and their predecessors.
  for (let i = 0; i < 12; i++) {
    const x = 132.1 + i * 1.54;
    stand(t, 'sapling', x, 70.65, 0.4, 0.37, (g, p) => {
      drum(g, p.x + 0.2, p.y + 0.17, 0, 0.18, 0.81, 0xb4bf8e);
      box(g, p.x + 0.17, p.y + 0.15, 0.81, 0.053, 0.05, 0.54, oxide);
      box(g, p.x + 0.1, p.y + 0.09, 1.19, 0.27, 0.2, 0.21, 0x8e9745);
    });
    if (i % 2 === 0)
      stand(t, 'woodpile', x + 0.31, 69.31, 0.72, 0.69, (g, p) => {
        drum(g, p.x + 0.36, p.y + 0.34, 0, 0.36, 0.39, 0x7f583c, 0xcc9b62, 9);
        drum(g, p.x + 0.36, p.y + 0.34, 0.39, 0.21, 0.02, 0xb47e4c);
      });
  }
  return { genset, charger };
}

export function frontage(t: Town) {
  farmhouse(t);
  const bench = smallPark(t);
  const { genset, charger } = recoveryYard(t);
  const roadWall = stand(t, 'jersey-barrier', 44.52, 88.05, 0.58, 2.45, (g, p) => {
    const { x, y, d } = p;
    box(g, x, y, 0, 0.58, d, 2.86, 0x97978d);
    box(g, x - 0.06, y, 2.86, 0.7, d, 0.16, 0xc6c5ba);
    for (const v of [0.16, 1.94])
      for (let j = 0; j < 6; j++) box(g, x + 0.58, y + v, 0.08 + j * 0.38, 0.06, 0.23, 0.38, j % 2 ? 0xe4b855 : iron);
  });
  const wall = stand(t, 'jersey-barrier', 122.01, 96.65, 2.82, 0.5, concrete);
  const closedRoad = t.props.filter(
    (p) => p.assetId === 'chain-link-gate' && Math.abs(p.x - 25) < 0.2 && p.y < 89.1 && p.y + p.d > 87.02,
  );
  const solar = stand(t, 'chain-link-gate', 75, 70.93, 2.48, 0.36, (g, p) => {
    fence(g, p);
    const { x: u, y: v } = p;
    for (const x of [u + 0.8, u + 1.67]) box(g, x, v + 0.12, 1.5, 0.08, 0.21, 0.48, steel);
    box(g, u + 0.6, v + 0.01, 1.97, 1.32, 0.79, 0.1, 0xcad9d6);
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 5; i++) box(g, u + 0.66 + i * 0.242, v + 0.05 + j * 0.24, 2.07, 0.217, 0.209, 0.03, 0x25457a);
    box(g, u + 1.05, v + 0.16, 0.71, 0.49, 0.33, 0.59, iron);
    box(g, u + 1.2, v + 0.49, 1.04, 0.16, 0.05, 0.125, 0x7dff43);
  });
  for (const side of [-1, 1])
    for (let i = 0; i < 4; i++) stand(t, 'chain-link-gate', 75 + side * (2.67 + 2.86 * i), 70.93, 2.86, 0.18, fence);
  // Separate valves and breakable pool shells. A smashed basin leaves the drain on the apron.
  const pools = [
    [52.15, 25.69, 6.78, 2.99],
    [49.5, 97.9, 7.58, 2.54],
  ].map(([x, y, w, d]) => {
    const p = stand(t, 'birdbath', x, y, w, d, (g, p) => {
      box(g, p.x, p.y, 0, p.w, p.d, 0.36, 0xc6d5c8);
      box(g, p.x + 0.2, p.y + 0.18, 0.36, p.w - 0.4, p.d - 0.36, 0.07, 0x188eac);
      box(g, p.x + 0.36, p.y + 0.36, 0.43, p.w - 0.72, p.d - 0.72, 0.04, 0x43c5cf);
    });
    p.hp = p.maxHp = 22;
    return p;
  });
  // A marble arcade frames the lake-facing end of the executive pool.
  for (let i = 0; i < 3; i++)
    stand(t, 'jersey-barrier', 43.3 + 1.94 * i, 25.76, 1.88, 2.84, (g, p) => {
      const { x, y } = p;
      box(g, x, y, 0, 1.88, 2.84, 0.26, cream);
      for (const u of [0.05, 1.61]) box(g, x + u, y + 0.06, 0.26, 0.19, 2.58, 2.88, 0xb6c8c6);
      box(g, x + 0.25, y + 0.06, 0.26, 1.36, 2.54, 2.85, 0x356d76);
      for (const h of [1.19, 2.15]) box(g, x + 0.23, y + 2.61, h, 1.41, 0.042, 0.063, 0x92d2dc);
      box(g, x - 0.03, y - 0.13, 3.13, 1.95, 3.14, 0.24, cream);
      box(g, x + 0.12, y + 0.07, 3.37, 1.64, 2.84, 0.035, 0x81aaae);
    });
  const sprinkler = stand(t, 'fire-hydrant', 51.43, 101.96, 0.38, 0.38, (g, p) => {
    drum(g, p.x + 0.19, p.y + 0.19, 0, 0.136, 0.67, enamel);
    box(g, p.x - 0.04, p.y + 0.08, 0.66, 0.51, 0.21, 0.14, zinc);
  });
  const lights = [
    [26, 97],
    [55.81, 91],
    [66, 102],
    [84, 102],
    [120.54, 102],
    [122, 65],
    [97, 24.4],
    [26, 40],
    [55, 28.1],
    [131, 43.5],
    [174, 68],
    [44, 70.6],
  ].map(([x, y]) =>
    stand(t, 'light', x, y, 0.52, 0.52, (g, p) => {
      box(g, p.x, p.y, 0, 0.52, 0.52, 0.65, steel);
      box(g, p.x + 0.16, p.y + 0.16, 0.65, 0.2, 0.2, 6.3, zinc);
      for (const dx of [-0.62, 0.21]) {
        box(g, p.x + dx, p.y - 0.04, 6.52, 0.71, 0.58, 0.74, iron);
        box(g, p.x + dx + 0.06, p.y + 0.54, 6.59, 0.59, 0.035, 0.53, 0x8a978f);
      }
    }),
  );
  return {
    townside: neighborhood(t),
    closedRoad,
    pools,
    lights,
    sprinkler,
    bench,
    roadWall,
    solar,
    wall,
    genset,
    charger,
  };
}

export function frontageGround(g: Graphics) {
  // The farm's driveway cuts out through a gap in the west fence.
  slab(g, 94.8, 77.94, 10.78, 17.6, 0xb49b68);
  slab(g, 95.28, 78.4, 9.8, 16.65, 0x999154);
  slab(g, 93.45, 90.6, 6.24, 2.22, 0xbda375);
  for (const y of [90.97, 92.2]) slab(g, 93.45, y, 6.24, 0.32, 0x99835f);
  for (let i = 0; i < 19; i++)
    slab(g, 96 + ((i * 2.33) % 8.5), 93.21 + Math.sin(i * 5.71) * 1.42, 0.27, 0.13, 0xb4a057);
  slab(g, 42, 24.01, 13.63, 4.09, 0x7cb646);
  slab(g, 44, 100.39, 11, 2.53, 0x80aa45);
  pavement(
    g,
    Array.from({ length: 19 }, (_, i) => [
      51.43 + 2.95 * Math.cos((i * Math.PI) / 18),
      102.95 + 2.17 * Math.sin((i * Math.PI) / 18),
    ]),
    0x8fa952,
  );
  // Freshly sealed four-lane entrance. The unsealed alternative ends at precast concrete.
  slab(g, 101.5, 96.1, 16, 10.98, 0x333d47);
  for (let j = 0; j <= 4; j++) {
    const x = 101.5 + j * 4;
    for (let i = 0; i < 5; i++) slab(g, x - 0.05, 96.15 + i * 2.18, 0.11, 1.72, cream);
    if (j === 4) break;
    for (const y of [97.1, 103.67]) {
      slab(g, x + 1.88, y + 0.87, 0.24, 1.19, cream);
      pavement(
        g,
        [
          [x + 1.33, y + 0.93],
          [x + 2, y],
          [x + 2.67, y + 0.93],
        ],
        cream,
      );
    }
    slab(g, x + 0.37, 99.73, 3.26, 1.58, 0x3a8065);
    stripe(g, x + 1.12, 100.31, x + 1.8, 100.87, 0.22, cream);
    stripe(g, x + 1.68, 100.84, x + 2.87, 99.99, 0.22, cream);
  }
  pavement(
    g,
    [
      [121.2, 96],
      [122.74, 96],
      [122.6, 99.3],
      [123.1, 102.43],
      [123.26, 107.31],
      [121.36, 107.31],
      [121.56, 102.1],
      [120.89, 99.42],
    ],
    0xaf845c,
  );
  for (let j = 0; j < 13; j++) {
    const x = 121.87 + Math.sin(j * 2.07) * 0.46,
      y = 97.44 + j * 0.72;
    slab(g, x, y, 0.44, 0.27, 0x725039);
    slab(g, x + 0.06, y + 0.08, 0.37, 0.21, 0x5b4434);
  }
  // A trace of the old east-west county road is still drivable under the security wall.
  slab(g, 22.68, 87.02, 34.99, 2.1, 0x746d61);
  for (let i = 0; i < 17; i++) {
    const x = 23 + i * 2.06;
    slab(g, x, 88, 1.27, 0.089, 0xcba465);
    if (i % 4 === 1) slab(g, x + 0.62, 87.12, 0.46, 0.77, 0x575951);
  }
}
