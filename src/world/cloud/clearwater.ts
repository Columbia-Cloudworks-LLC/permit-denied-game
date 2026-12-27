import { rod } from './metal';
import type { Graphics } from 'pixi.js';
import { box } from '../../render/uraniumSigns';
import { drawWorldPoly } from '../../render/drawIso';
import { dressCanopy } from '../residentialTrees';
import { tankPose } from '../../structure/elevatedTank';
import { createVehicle } from '../../vehicle/runtime';
import { allotments, bleachers } from './park';
import type { Town } from '../town';
import { depthKey } from '../iso';
import { stand, fence, slab, stripe, piece, label, pavement, cream, type Painter } from './art';

const indigo = 0x254666,
  rust = 0x983d2e,
  timber = 0x876247;
const bank = [
  [25, 6],
  [30, 2],
  [43, 1.9],
  [49, 3.4],
  [57, 2.6],
  [62, 6],
  [61, 13],
  [55, 15],
  [47, 14.7],
  [43, 16],
  [34, 14],
  [29, 14.5],
  [25, 11],
];
const bowl = (scale: number) => bank.map(([x, y]) => [43 + (x - 43) * scale, 9 + (y - 9) * scale]);

/** The white bathtub rings, silt and cracks are painted once, under the returning water. */
export function clearwaterGround(g: Graphics) {
  for (const [i, c] of [0xcfa464, 0xf4d798, 0xd9b674, 0xcca46a, 0xe6c083, 0xc69d6c, 0x987359].entries()) {
    pavement(g, bowl(1.04 - i * 0.059), c);
  }
  for (let j = 0; j < 8; j++)
    for (let i = 0; i < 23; i++) {
      const x = 28 + i * 1.37 + Math.sin(j * 45 + i) * 0.42,
        y = 4 + j * 1.22 + Math.cos(i * 17 + j) * 0.38;
      if (Math.hypot((x - 43) / 16, (y - 9) / 5.9) > 1) continue;
      stripe(g, x, y, x + 0.6, y - 0.29, 0.045, 0x845f46);
      stripe(g, x + 0.6, y - 0.29, x + 1.28, y + 0.05, 0.034, 0x906449);
      if (i % 3) stripe(g, x + 0.6, y - 0.29, x + 0.72, y + 0.6, 0.04, 0x926b4d);
    }
  for (let j = 0; j < 95; j++) {
    const u = 44.9 + (j % 12) * 1.22,
      v = 4.99 + Math.floor(j / 12) * 0.99;
    const k = Math.sin(j * 5.04) * 0.31;
    stripe(g, u, v + k, u + 0.61, v + 0.44, 0.072, 0x604735);
    stripe(g, u + 0.61, v + 0.44, u + 1.22, v + Math.sin((j + 1) * 5.04) * 0.31, 0.059, 0x654333);
    if (j % 4 !== 0)
      stripe(g, u + 0.61, v + 0.44, u + 1.22, v + 0.99 + Math.sin((j + 13) * 5.04) * 0.31, 0.047, 0x614530);
  }
  // Old channel at the end of the wharf.
  for (const [i, col] of [0x718870, 0x41867e, 0x27676d].entries()) {
    pavement(
      g,
      [
        [26.5 + i, 7],
        [30 + i, 5 + i * 0.4],
        [36, 4.4 + i * 0.4],
        [42 - i, 6],
        [39 - i, 7.7],
        [33, 10 - i * 0.6],
        [29 + i, 9],
      ],
      col,
    );
  }
  // Main Street's brick promenade, repaired cement walks and shuttered mill spur.
  for (const [x, y, w] of [
    [25, 126, 44],
    [26, 150.5, 24],
    [56, 148, 16],
    [80, 149, 17],
    [106, 152, 16],
  ]) {
    slab(g, x, y, w, 3.3, 0x87634b);
    slab(g, x, y + 0.22, w, 2.96, 0xb47c59);
    for (let i = 0; i < w; i++) {
      slab(g, x + i, y + 0.22, 0.055, 2.96, 0x9c684c);
      slab(g, x + i, y + 2.14, 0.98, 0.92, i % 7 ? 0xb5a591 : 0xd7c6ae);
    }
  }
  for (const x of [98.5, 99.9]) slab(g, x, 112.5, 0.13, 18.5, 0x694537);
  for (let i = 0; i < 24; i++) slab(g, 98, 112.7 + i * 0.77, 2.6, 0.21, 0x75513a);
  for (const x of [98.5, 99.9]) slab(g, x, 112.5, 0.045, 18.5, 0xcd9d73);
  // A compact bus pullout, staff parking and fenced play yard fit between the school and the street.
  slab(g, 13.58, 90.56, 5.42, 4.04, 0x767667);
  for (let i = 0; i < 4; i++) slab(g, 13.93, 90.74 + 1.2 * i, 3.4, 0.062, 0xe8ddac);
  slab(g, 13.75, 94.83, 4.65, 6.38, 0xb39663);
  slab(g, 14.02, 95.07, 4.11, 5.88, 0xa8624d);
  slab(g, 13.72, 98.24, 4.76, 0.14, 0xe8c6a1);
  slab(g, 3.87, 101.02, 9.6, 0.83, 0xbab2a4);
  slab(g, 13.43, 101.47, 5.57, 4.35, 0x767667);
  for (const v of [101.74, 103.51]) slab(g, 13.65, v, 4.62, 0.08, 0xf5c648);
  // School yard with a faded hopscotch court.
  slab(g, 3, 101.85, 10.42, 3.96, 0x9b8c73);
  for (let i = 0; i < 8; i++)
    for (let j = 0; j < 1 + (i % 2); j++) {
      const x = 6 + i * 0.89,
        y = 103.2 + j * 0.86 - (i % 2) * 0.43;
      slab(g, x, y, 0.83, 0.83, 0xe2c9a1);
      slab(g, x + 0.05, y + 0.05, 0.73, 0.73, 0xaa9675);
    }
  // An island of grass among the security fences.
  slab(g, 156.08, 96, 21.37, 9.95, 0x6c773d);
  slab(g, 166.1, 96, 1.5, 9, 0xc9b98a);
  slab(g, 156.08, 100.5, 21.37, 1, 0xb8ac7e);
}

const pier: Painter = (g, p) => {
  for (const dx of [0, 2.55]) {
    box(g, p.x + dx, p.y + 0.2, 0, 0.22, 0.26, 1.37, timber);
    box(g, p.x + dx, p.y + 0.2, 1.12, 0.22, 0.26, 0.12, 0xd6c5a8);
    box(g, p.x + dx, p.y, 0.58, 0.18, 2.2, 0.23, 0x513727);
  }
  for (let i = 0; i < 7; i++)
    box(
      g,
      p.x - 0.03,
      p.y + i * 0.314,
      0.8,
      2.85,
      0.29,
      0.12,
      [0xad8660, 0x967353, 0x947456, 0xc2a077][(p.id + i) % 4],
    );
};

const memorial: Painter = (g, p) => {
  const c = p.id % 3 === 0 ? 0x797f7c : 0xbabba6;
  box(g, p.x - 0.1, p.y, 0, 0.95, 0.48, 0.16, 0x67685a);
  box(g, p.x, p.y + 0.06, 0.16, 0.75, 0.29, 0.9, c);
  box(g, p.x + 0.09, p.y + 0.08, 1.06, 0.57, 0.25, 0.13, c);
  for (let i = 0; i < 3; i++) box(g, p.x + 0.14, p.y + 0.354, 0.53 + i * 0.13, 0.45, 0.01, 0.045, 0x6a6b63);
  if (p.id % 2) box(g, p.x + 0.35, p.y + 0.45, 0.08, 0.22, 0.22, 0.23, 0xce7b43);
};

function awning(color: number, text: string, closed = false, open = false): Painter {
  return (g, p) => {
    for (const dx of [0.12, p.w - 0.23]) box(g, p.x + dx, p.y + 0.64, 0, 0.11, 0.1, 2.1, timber);
    for (let i = 0; i < 14; i++) {
      const x = p.x + (i * p.w) / 14,
        c = i % 2 ? cream : color;
      box(g, x, p.y, 2.03, p.w / 14, 0.85, 0.09, c);
      box(g, x, p.y + 0.74, 1.8, p.w / 14, 0.12, 0.26, c);
    }
    box(g, p.x, p.y, 2.1, p.w, 0.27, 1.18, color);
    label(g, p.x, p.y + 0.29, 2.7, p.w, text, cream, 0.14);
    if (open) {
      box(g, p.x + 0.08, p.y, 0.1, p.w - 0.16, 0.19, 1.58, 0xffbd63);
      for (let j = 0; j < 4; j++) box(g, p.x + 0.12 + ((p.w - 0.35) * j) / 3, p.y + 0.2, 0.18, 0.1, 0.11, 1.56, timber);
      box(g, p.x + 0.16, p.y + 0.36, 0.06, p.w - 0.32, 0.71, 0.71, 0xb16438);
      for (let i = 0; i < 6; i++) {
        const x = p.x + 0.35 + i * 0.87;
        box(g, x, p.y + 0.42, 0.78, 0.69, 0.52, 0.13, cream);
        box(g, x + 0.04, p.y + 0.45, 0.9, 0.61, 0.46, 0.15, 0xda8a35);
        box(g, x + 0.17, p.y + 0.53, 1.06, 0.31, 0.23, 0.03, rust);
      }
      box(g, p.x + 1.8, p.y + 0.28, 1.15, 2.1, 0.05, 0.55, 0x156445);
      label(g, p.x + 1.8, p.y + 0.36, 1.43, 2.1, 'OPEN', cream, 0.064);
    }
    if (!closed) return;
    for (let i = 0; i < 6; i++) box(g, p.x, p.y, i * 0.29, p.w, 0.13, 0.255, i % 2 ? 0x77654f : 0x8c765c);
    box(g, p.x + 0.15, p.y + 0.14, 0.48, p.w * 0.49, 0.07, 1.05, 0x293637);
    label(g, p.x + 0.15, p.y + 0.22, 1.22, p.w * 0.49, '6 TO 2', cream, 0.058);
    label(g, p.x + 0.15, p.y + 0.22, 0.76, p.w * 0.49, 'CLOSED', 0xff9762, 0.057);
  };
}

/** The atlas school uses a much larger parcel. Keep the school's real props, but fit this block. */
function schoolyard(t: Town) {
  const school = t.buildings.find((b) => b.archetypeId === 'elementary-school')!;
  t.ground = t.ground.filter((patch) => patch.schoolId !== school.archetypeId);
  let swings = 0,
    spaces = 0;
  for (const p of t.props) {
    if (p.lotId !== school.lotId) continue;
    const place = (x: number, y: number) => {
      p.x = x - p.w / 2;
      p.y = y - p.d / 2;
    };
    if (p.assetId === 'parked-school-bus') place(15.95, 102.63);
    if (p.assetId === 'play-tower') place(16.07, 99.6);
    if (p.assetId === 'sapling') place(3.74, 99.9);
    if (p.assetId === 'swing-set') place(15.08 + 1.96 * swings++, 96.68);
  }
  for (const car of t.vehicles) {
    if (car.lotId !== school.lotId) continue;
    car.x = 15.6;
    car.y = 91.34 + 1.2 * spaces;
    car.variant = spaces++ % 2;
  }
}

export function dressClearwater(t: Town) {
  schoolyard(t);
  const playBall = bleachers(t);
  // Leave a reveal at the shared partition. These small shifts stay on the same supporting tiles.
  for (const b of t.buildings) {
    if (b.archetypeId === 'walkup') {
      for (const f of b.fixtures) {
        if (f.kind === 'counter') f.w -= 0.045;
        if (f.kind === 'sofa') {
          f.x += 0.038;
          f.w -= 0.062;
        }
      }
    } else if (b.archetypeId === 'corner-shop') {
      for (const f of b.fixtures) if (f.kind === 'sofa') f.y += 0.05;
    }
  }
  const add = stand.bind(null, t);

  const storefronts: { host: Town['buildings'][number]; canopy: ReturnType<typeof stand> }[] = [];
  const canopy = (id: string, x: number, y: number, w: number, title: string, c: number, closed = false) => {
    const host = t.buildings.find((b) => b.archetypeId === id)!;
    // The new storefront replaces the stock fascia, leaving ducts, windows and side trim intact.
    host.facadeDetails = host.facadeDetails.filter((d) => d.kind !== 'signboard');
    host.decorBoxes = host.decorBoxes.filter((b) => b.kind !== 'awning');
    const p = add('fence', x, y, w, 0.75, awning(c, title, closed));
    storefronts.push({ host, canopy: p });
    p.siteFront = x + y + w / 2 + 0.58;
    return p;
  };
  const ruth = canopy('bakery', 51.9, 125.58, 5.7, 'RUTHS', rust, true);
  canopy('corner-shop', 59.25, 125.08, 4.45, '5 AND 10', indigo);
  canopy('brick-brewpub', 44.6, 149.79, 8.95, 'LOCAL 208', 0x794833);
  canopy('hardware-store', 31.9, 150.98, 5.6, 'HARDWARE', 0x336e58);
  canopy('roadside-diner', 66.6, 147.41, 10.8, 'BLUE HERON DINER', indigo);
  add('crate-stack', 40.6, 15.3);
  // The tackle box and rod ride the outer section and disappear with it.
  const pierDecks = Array.from({ length: 4 }, (_, j) =>
    add('fence', 43, 15.56 - j * 2.2, 2.8, 2.2, (g, deck) => {
      pier(g, deck);
      if (j !== 3) return;
      const p = { x: deck.x + 0.62, y: deck.y + 1.26 };
      box(g, p.x, p.y, 0.91, 0.51, 0.55, 0.4, 0xde8638);
      box(g, p.x - 0.03, p.y - 0.03, 1.31, 0.57, 0.61, 0.09, cream);
      const a = p.x + 0.5,
        b = p.y;
      drawWorldPoly(
        g,
        [
          { x: a, y: b, z: 0.94 },
          { x: a + 0.04, y: b + 0.04, z: 0.94 },
          { x: a - 0.5, y: b - 2.4, z: 2.39 },
          { x: a - 0.55, y: b - 2.4, z: 2.42 },
        ],
        0x503724,
      );
      box(g, a - 0.55, b - 2.4, 0.08, 0.017, 0.023, 2.33, cream);
      box(g, a - 0.59, b - 2.46, 0.095, 0.14, 0.14, 0.16, rust);
    }),
  );
  for (const [x, y] of [
    [26, 5],
    [30, 2.7],
    [38, 2.16],
    [53.4, 0.71],
    [60, 4],
    [62.3, 13],
    [49, 15.6],
    [31, 14.52],
  ]) {
    add('fence', x, y, 1.56, 0.63, (g, p) => {
      for (let i = 0; i < 5; i++) {
        box(
          g,
          p.x + i * 0.39,
          p.y + 0.21 * Math.sin(i * 4),
          0.07,
          0.42 + 0.12 * Math.sin(i + x),
          0.4,
          0.37 + 0.18 * Math.sin(i * 3 + x),
          [0xa1886b, 0x886f5a, 0xc8b18c][i % 3],
        );
      }
    });
  }
  const mooring = pierDecks[1];
  const boat = add('fence', 38.4, 12.2, 4.3, 1.8, () => {});
  // Bent depth markers on the silt line and long-abandoned bus stops.
  for (const x of [29, 47, 58])
    add('sawhorse', x, 12.8, 0.16, 0.16, (g, p) => {
      for (let i = 0; i < 7; i++) box(g, p.x, p.y, i * 0.29, 0.16, 0.16, 0.29, i % 2 ? cream : rust);
    });
  for (const [x, y] of [
    [8, 32.8],
    [8, 57],
    [12, 68],
    [14, 87],
    [64, 150],
    [144, 93],
    [83, 149],
    [118, 152],
  ])
    add('mailbox', x, y);
  for (const [x, y] of [
    [8, 40],
    [15, 58],
    [7, 86],
    [115, 141],
    [83, 151],
  ])
    add('clothesline', x, y);
  for (const [x, y] of [
    [3.77, 50.42],
    [17.2, 78],
    [3.43, 92.51],
    [25.47, 128.2],
    [48, 128],
    [64, 128],
    [38.45, 153.74],
    [56.14, 146.8],
    [93.5, 150.3],
    [107, 152],
    [122, 146],
    [132, 115],
    [144.3, 84.5],
    [151, 123],
    [158, 98],
    [176.26, 104.25],
    [177, 79],
    [17, 119],
    [3, 63],
    [5.5, 78.25],
    [6, 44],
    [56, 1.4],
    [25.07, 10],
    [3.4, 8.1],
  ])
    add('oak', x, y);
  for (const [x, y] of [
    [16, 34],
    [15.42, 65.51],
    [16.53, 81.35],
    [33, 117.1],
    [67, 122],
    [8, 91],
    [143.43, 97.02],
    [24.7, 16.04],
    [149, 87],
    [175, 95],
    [177, 93],
    [117.4, 130.26],
    [78, 150],
  ])
    add('mature-tree', x, y);
  for (const [x, y, w] of [
    [2, 70, 14],
    [4, 43, 11],
    [5, 90, 10],
    [131, 81, 17],
    [81, 153, 15],
    [107, 154, 5],
    [116, 154, 7.5],
  ]) {
    for (let i = 0; i < w; i += 2.5)
      add('fence', x + i, y, 2.4, 0.15, (g, p) => {
        box(g, p.x, p.y, 0, 0.18, 0.17, 0.95, timber);
        for (const z of [0.24, 0.68]) box(g, p.x, p.y, z, 2.44, 0.1, 0.12, 0xaf8c62);
      });
  }
  t.vehicles.push(createVehicle('tractor', 146.14, 91.58, -0.12));
  add('farm-implement', 148, 97);
  for (let i = 0; i < 4; i++) {
    add('pallet-stack', 101.7, 116 + i * 2.5);
    add('hay-bale-round', 147, 115 + i * 3.4);
    add('woodpile', 12, 139 + i * 4);
  }
  for (const x of [159, 161.8, 164.5, 169, 171.8, 174.6])
    for (const y of [98.6, 102.7]) add('sandbag-wall', x, y, 0.75, 0.46, memorial);
  for (const x of [156, 177.5])
    for (let j = 0; j < 4; j++)
      add('chain-link-gate', x === 177.5 && j > 0 ? 178.72 : x, 97.25 + j * 2.5, 0.17, 2.5, fence);
  for (const y of [96, 106])
    for (let i = 0; i < 8; i++) {
      const width = (177.5 - 156 - 0.17) / 8;
      if (y === 96 || i !== 4) add('chain-link-gate', 156.085 + (i + 0.5) * width, y, width, 0.17, fence);
    }

  for (const tree of t.props)
    if ((tree.assetId === 'oak' || tree.assetId === 'mature-tree') && !tree.crown) {
      dressCanopy(
        tree,
        t,
        { seed: t.seed, community: 'historic', age: 'mature', maintenance: 'weathered', interest: 'angler' },
        tree.id % 4 === 0,
      );
    }
  // The old summer fair still has its festoon poles and three shuttered stalls.
  const stalls = [26.64, 29.86, 33.08].map((x, i) => add('fence', x, 125.2, 3.02, 1.42, kiosk(i, false)));
  for (const [x, y] of [
    [61.73, 128.94],
    [33.1, 128.6],
    [71.1, 149.35],
    [56.27, 149.5],
    [27.6, 150.58],
    [91, 151.9],
    [38, 15.78],
  ]) {
    add('fence', x, y, 1.9, 0.64, (g, p) => {
      for (const u of [0.08, 1.67]) box(g, p.x + u, p.y, 0, 0.12, 0.62, 0.49, indigo);
      for (let i = 0; i < 4; i++) box(g, p.x, p.y + 0.16 * i, 0.46, 1.9, 0.145, 0.11, timber);
      for (let i = 0; i < 2; i++) box(g, p.x, p.y, 0.58 + 0.2 * i, 1.9, 0.1, 0.17, timber);
    });
  }
  for (const [x, y] of [
    [27, 128.9],
    [50, 128.9],
    [56, 128.7],
    [64, 129],
    [29, 152.2],
    [40, 152.2],
    [46, 152.3],
    [57, 150.7],
    [71, 150.75],
    [27, 115],
  ]) {
    add('fence', x, y, 1.33, 0.78, (g, p) => {
      box(g, p.x, p.y, 0, 1.33, 0.78, 0.46, 0xa76c4a);
      box(g, p.x - 0.07, p.y - 0.05, 0.46, 1.47, 0.88, 0.12, 0xdf9660);
      box(g, p.x + 0.08, p.y + 0.05, 0.58, 1.17, 0.68, 0.2, 0x725933);
      for (let k = 0; k < 7; k++)
        box(
          g,
          p.x + 0.11 + k * 0.16,
          p.y + 0.31 + Math.sin(k) * 0.21,
          0.78,
          0.15,
          0.15,
          0.08 + (k % 3) * 0.06,
          [0x927039, 0x704532, 0xa48242][k % 3],
        );
    });
  }
  const waterGardens = allotments(t);
  return {
    boat,
    mooring,
    storefronts,
    reopenBeach() {
      waterGardens();
    },
    reopenTown() {
      playBall();
      if (!ruth.broken) ruth.drawSiteProp = awning(rust, 'RUTHS', false, true);
      stalls.forEach((s, i) => {
        if (!s.broken) s.drawSiteProp = kiosk(i, true);
      });
    },
  };
}

function kiosk(i: number, open: boolean): Painter {
  return (g, p) => {
    const { x, y, w, d } = p,
      c = [rust, indigo, 0x356248][i];
    for (const dx of [0.1, w - 0.2]) box(g, x + dx, y, 0, 0.11, d, 2.29, timber);
    box(g, x, y, 0, w, d, 0.79, c);
    box(g, x - 0.09, y - 0.07, 0.79, w + 0.18, d + 0.16, 0.13, timber);
    for (let k = 0; k < 9; k++) box(g, x + (k * w) / 9, y - 0.09, 2.19, w / 9, d + 0.27, 0.22, k % 2 ? cream : c);
    if (open) {
      for (let k = 0; k < 6; k++) {
        const h = 0.23 + (k % 3) * 0.13;
        box(g, x + 0.2 + 0.45 * k, y + 0.32, 0.92, 0.35, 0.45, h, [0xf8ab32, 0xee4b53, 0x88ce62][(k + i) % 3]);
      }
      box(g, x + 0.13, y + d + 0.18, 1.69, w - 0.26, 0.09, 0.58, c);
      label(g, x + 0.13, y + d + 0.29, 1.98, w - 0.26, ['JAM', 'BOOKS', 'CORN'][i], cream, 0.073);
    } else
      for (let k = 0; k < 5; k++) box(g, x, y + d - 0.18, 0.93 + k * 0.26, w, 0.16, 0.246, k % 2 ? 0xaa926d : 0x957f60);
  };
}
export type Community = ReturnType<typeof dressClearwater>;

/** Shallows, strands of reflected sunlight and the little rings where fish break the surface. */
function shallows(g: Graphics, t: number, l: number) {
  if (l < 0.72) return;
  const a = (l - 0.72) / 0.28;
  for (const [x, y] of [
    [30, 7],
    [36, 6],
    [43.4, 6.5],
    [51, 9],
    [55.5, 10],
    [34, 11.2],
  ]) {
    const f = (t * 0.49 + x * 0.9) % 1;
    for (let r = 0; r < 2; r++)
      for (let j = 0; j < 12; j++) {
        const v = (j / 12) * Math.PI * 2,
          q = v + 0.45,
          s = 0.16 + r * 0.23 + f * 0.83;
        const p = (angle: number, radius: number) => ({
          x: x + radius * Math.cos(angle),
          y: y + radius * Math.sin(angle),
          z: 0.093,
        });
        drawWorldPoly(g, [p(v, s), p(q, s), p(q, s + 0.041), p(v, s + 0.041)], 0xbae6c8, a * (1 - f) * 0.77);
      }
  }
  for (let k = 0; k < 28; k++) {
    const x = 31 + (k % 7) * 0.69 + (k % 3) * 0.3,
      y = 5.2 + Math.sin(k * 7) * 2.1 + Math.cos(t * 0.6 + k) * 0.12;
    const w = 0.13 + 0.2 * Math.sin(t * 1.8 + k) ** 2;
    const p = (dx: number, dy: number) => ({ x: x + dx, y: y + dy, z: 0.107 });
    drawWorldPoly(
      g,
      [p(-w, w), p(0.025, 0.025), p(w, -w), p(-0.03, -0.03)],
      cream,
      0.78 * a * Math.max(0, Math.cos(t * 2 + k)),
    );
  }
}

function reeds(g: Graphics, x: number, y: number, time: number) {
  for (let j = 0; j < 9; j++) {
    const u = x + j * 0.19,
      v = y + 0.36 * Math.cos(j * 3.77),
      h = 0.36 + 0.36 * Math.abs(Math.sin(j * 12.34));
    const drift = 0.17 * Math.sin(time * 0.75 + u);
    drawWorldPoly(
      g,
      [
        { x: u, y: v, z: 0.11 },
        { x: u + 0.09, y: v, z: 0.11 },
        { x: u + drift, y: v, z: h + 0.23 },
      ],
      j % 2 ? 0x92914a : 0x6e7c3b,
    );
    if (j % 3 === 1) box(g, u + drift - 0.02, v, h, 0.095, 0.085, 0.31, 0x82582f);
  }
}

/** The town bird, outlined against the setting sun, follows the tank's curved plating. */
function heron(g: Graphics, tank: ReturnType<typeof tankPose>, level: number) {
  const paint = (points: number[][], color: number) =>
    drawWorldPoly(
      g,
      points.map(([u, v]) => {
        const a = Math.PI / 4 - u,
          r = tank.radius + 0.05;
        return { x: tank.x + Math.cos(a) * r, y: tank.y + Math.sin(a) * r, z: tank.z + v * tank.height };
      }),
      color,
    );
  paint(
    [
      [0.76, 0.09],
      [0.86, 0.09],
      [0.86, 0.94],
      [0.76, 0.94],
    ],
    0x30404a,
  );
  paint(
    [
      [0.77, 0.1],
      [0.85, 0.1],
      [0.85, 0.19 + level * 0.73],
      [0.77, 0.19 + level * 0.73],
    ],
    0x52deff,
  );
  for (let i = 0; i < 6; i++)
    paint(
      [
        [0.74, 0.16 + i * 0.14],
        [0.8, 0.16 + i * 0.14],
        [0.8, 0.18 + i * 0.14],
        [0.74, 0.18 + i * 0.14],
      ],
      cream,
    );
  paint(
    Array.from({ length: 20 }, (_, i) => [
      0.58 * Math.cos((i * Math.PI) / 10),
      0.61 + 0.304 * Math.sin((i * Math.PI) / 10),
    ]),
    0xe8a451,
  );
  paint(
    [
      [-0.52, 0.54],
      [-0.12, 0.54],
      [0.07, 0.58],
      [-0.11, 0.71],
      [-0.02, 0.79],
      [0.1, 0.78],
      [0.13, 0.73],
      [0.44, 0.71],
      [0.02, 0.69],
      [0.17, 0.57],
      [0.02, 0.45],
      [-0.19, 0.45],
    ],
    indigo,
  );
  paint(
    [
      [-0.39, 0.56],
      [-0.25, 0.78],
      [0.02, 0.56],
      [-0.2, 0.51],
    ],
    cream,
  );
  paint(
    [
      [-0.42, 0.42],
      [0.22, 0.42],
      [0.36, 0.39],
      [-0.31, 0.39],
    ],
    indigo,
  );
}

export function shore(t: Town, boat: ReturnType<typeof stand>, mooring: ReturnType<typeof stand>) {
  const tank = t.buildings.find((b) => b.archetypeId === 'elevated-water-tower')!;
  const water = t.planGimmicks![0];
  const before = t.placeDecor!;
  t.placeDecor = (town, dozer, clock) => {
    const pieces = before(town, dozer, clock);
    const phase = tank.elevatedTank?.phase;
    if (phase === 'standing' || phase === 'warning') {
      const p = tankPose(tank);
      pieces.push(piece(tank.x, tank.y, 6, 6, p.z + p.height, (g) => heron(g, p, water.level)));
    }
    const l = water.level,
      time = t.weatherDetail === 'on' ? clock : 0;
    for (const [u, v] of [
      [25.8, 10.3],
      [29, 12.9],
      [37.6, 13.72],
      [44.3, 14.63],
      [52.8, 14.18],
      [58.7, 6.1],
      [48, 3.6],
      [30, 3.02],
    ]) {
      pieces.push(piece(u, v, 1.95, 0.72, 1.31, (g) => reeds(g, u, v, time)));
    }
    if (l > 0)
      pieces.push(
        piece(
          25,
          2,
          37,
          15,
          0.1,
          (g) => {
            for (const [i, col] of [0x7cb8a0, 0x4aa3a0, 0x337e8e, 0x295f79].entries()) {
              const path = bank.map(([x, y]) => [
                34 + (x - 34) * (0.25 + 0.75 * l - i * 0.04),
                7 + (y - 7) * (0.33 + 0.67 * l - i * 0.065),
              ]);
              pavement(g, path, col, 0.07, 0.96);
            }
            for (let i = 0; i < 36; i++) {
              const x = 34 + (((i * 17) % 31) - 5) * l,
                y = 7 + (((i * 7) % 17) * 0.48 - 2.1) * l;
              const phase = time * 1.7 + i;
              drawWorldPoly(
                g,
                [
                  { x, y, z: 0.08 },
                  { x: x + l * 1.2, y, z: 0.08 },
                  { x: x + l * 1.5, y: y + 0.09, z: 0.08 },
                  { x: x + 0.55, y: y + 0.09, z: 0.08 },
                ],
                0xa4e8ce,
                0.37 + 0.28 * Math.sin(phase),
              );
            }
            if (t.weatherDetail !== 'off') shallows(g, time, l);
          },
          depthKey(25, 2, 0.05),
        ),
      );
    if (!boat.broken)
      pieces.push(
        piece(boat.x, boat.y, boat.w, boat.d, 2, (g) => {
          const x = boat.x,
            y = boat.y,
            z = 0.05 + l * (0.32 + 0.085 * Math.sin(time * 2.1));
          if (!mooring.broken) {
            rod(g, [x + 4.05, y + 0.88, z + 0.52], [41, y + 0.93, 0.16 + l * 0.24], 0.058, 0x60432b);
            rod(g, [41, y + 0.93, 0.16 + l * 0.24], [41.81, 13.04, 0.9], 0.058, 0x60432b);
          }
          if (l > 0)
            pavement(
              g,
              [
                [x - 0.12, y + 0.8],
                [x + 0.58, y + 0.1],
                [x + 3.48, y + 0.05],
                [x + 4.27, y + 0.79],
                [x + 3.81, y + 1.95],
                [x + 0.34, y + 1.96],
              ],
              0x193f56,
              0.085,
              0.64 * l,
            );
          for (let j = 0; j < 9; j++) {
            const d = Math.min(1.72, (j + 1) * 0.68, (9 - j) * 0.57);
            const u = x + j * 0.46,
              v = y + (1.8 - d) / 2;
            box(g, u, v, z, 0.465, d, 0.28, indigo);
            box(g, u, v, z + 0.28, 0.465, d, 0.12, 0xd6a571);
            for (const a of [v, v + d - 0.09]) box(g, u, a, z + 0.4, 0.465, 0.09, 0.23, rust);
            if (j % 3 === 1) box(g, u, v, z + 0.46, 0.34, d, 0.12, cream);
          }
        }),
      );
    return pieces;
  };
}
