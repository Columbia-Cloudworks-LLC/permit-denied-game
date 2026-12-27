import type { Graphics } from 'pixi.js';
import { drawWorldPoly } from '../../render/drawIso';
import { box } from '../../render/uraniumSigns';
import type { Town } from '../town';
import { FIELD_CELL, fieldValue, isPrimaryField } from '../fields';
import { fieldPatches, type FieldFeature } from '../terrainFeatures';
import { SURFACE_ID } from '../terrain';
import { dressCanopy } from '../residentialTrees';
import { board, cream, label, paint, pavement, piece, slab, stand, steel, stripe, type Painter } from './art';
import { gardens, heronPark } from './park';

const timber = 0x835536,
  teal = 0x245d5e,
  rust = 0x9b4233;

// Hand-cut headlands around the store, irrigation lane and back gardens. The blade,
// crop rows, field rewards and tyre ruts all read these same cells.
export function fitLandscape(t: Town) {
  const surface = t.surface;
  for (let i = 0; i < surface.surface.length; i++)
    if (surface.surface[i] === SURFACE_ID.field) surface.surface[i] = SURFACE_ID.dirt;
  t.ground = t.ground.filter((p) => !p.cover.startsWith('field-'));
  t.features = t.features.filter((f) => f.kind !== 'field');
  const rows = (x: number, y: number, cols: number, count: number, crop: FieldFeature['crop'], ripe = false) => {
    const w = cols * FIELD_CELL,
      d = count * FIELD_CELL,
      valid = count * cols;
    const field: FieldFeature = {
      kind: 'field',
      id: 'clearwater-' + x + '-' + y,
      x,
      y,
      w,
      d,
      heading: 0,
      crop,
      state: ripe ? 'mature' : 'short',
      seed: t.seed + Math.floor(x * 113 + y),
      cell: FIELD_CELL,
      cols,
      rows: count,
      valid,
      churn: new Uint8Array(valid),
      value: fieldValue(w * d),
      paid: 0,
      cleared: false,
    };
    field.primary = isPrimaryField(field);
    t.features.push(field);
    t.ground.push(...fieldPatches(field));
    for (let j = Math.round(y); j < y + d - 0.5; j++)
      for (let i = Math.round(x); i < x + w - 0.5; i++) surface.surface[j * surface.cols + i] = SURFACE_ID.field;
  };
  rows(2, 10, 5, 8, 'corn');
  rows(14, 2, 6, 16, 'corn');
  rows(132, 2, 23, 20, 'corn');
  rows(148.5, 2, 12, 16, 'corn');
  rows(132, 152, 39, 24, 'wheat', true);
  rows(160, 152, 31, 24, 'wheat', true);
  surface.stampRevision++;

  // Place shop services beside the apron instead of in the driveway or on tactile paving.
  for (const p of t.props) {
    if (p.assetId === 'stop-sign') {
      p.x = 164.35;
      p.y = 138.05;
      p.heading = 0;
    }
    if (p.assetId === 'power-pole' && p.y < 112) {
      p.x = 156.82;
      p.y = 112.84;
    }
    if (p.assetId === 'light' && p.y > 110) {
      p.x = 78.85;
      p.y = 112.64;
    }
    if (p.assetId === 'traffic-barrel' && p.y > 158) {
      p.x = 122.9;
      p.y = 161.79;
    }
    if (p.assetId === 'fire-hydrant' && p.x < 6 && p.y > 74) {
      p.x = 3.92;
      p.y = 78.4;
    }
    if (p.assetId === 'fire-hydrant' && p.x < 10 && p.y > 125) {
      p.x = 10.97;
      p.y = 129.47;
    }
    if (p.assetId === 'barricade' && p.y > 125) {
      p.x = 9.95;
      p.y = 128.83;
      p.heading = 0;
    }
    if (p.assetId === 'fire-hydrant' && p.x > 145) p.x = 148.04;
    if (p.assetId === 'vending' && p.x > 160) p.x = 164.66;
    if (p.assetId === 'vending' && p.x > 150 && p.x < 153) p.x = 151.79;
  }
}

function path(g: Graphics, x: number, y: number, w: number, d: number, gravel = false) {
  const vertical = d > w,
    length = Math.max(w, d);
  slab(g, x, y, w, d, gravel ? 0x9a724f : 0x8f8677);
  slab(g, x + 0.05, y + 0.05, w - 0.1, d - 0.1, gravel ? 0xc6a473 : 0xc7bca7);
  for (let i = 1.28; i < length - 0.06; i += 1.28)
    if (gravel)
      slab(g, x + 0.25 + ((i * 0.73) % (w - 0.39)), y + 0.25 + ((i * 0.37) % (d - 0.39)), 0.13, 0.1, 0x9c845e);
    else slab(g, x + (vertical ? 0 : i), y + (vertical ? i : 0), vertical ? w : 0.043, vertical ? 0.043 : d, 0x968e7c);
}

function market(g: Graphics) {
  // Patched brick, replacement pavers and a path from every row of storefronts to the kerb.
  for (const [x, y, w, d] of [
    [24, 126.6, 1.35, 5.55],
    [34, 129, 1.42, 3.3],
    [48.6, 129, 1.45, 3.4],
    [65.74, 129, 1.45, 3.4],
    [35.7, 136.98, 1.35, 16.77],
    [49.1, 151.6, 1.4, 3.41],
    [56, 151.17, 1.33, 3.93],
    [69, 151.24, 1.42, 4.22],
    [36.5, 160.7, 1.4, 3.6],
    [26.68, 120.7, 1.5, 4.2],
    [24, 126.65, 2, 1.41],
    [164.62, 105.27, 3.28, 0.95],
    [165.97, 106.05, 1.75, 1.26],
    [144.37, 89.9, 6.8, 1.06],
    [128.9, 87.06, 4.4, 1.38],
    [83, 152.07, 1.4, 3.65],
    [113.2, 153.86, 1.3, 2.34],
    [13.31, 93.8, 1.08, 8.5],
    [13.55, 101.32, 5.47, 0.47],
    [10, 105.58, 1.62, 1.1],
  ])
    path(g, x, y, w, d);
  for (const [x, y, w] of [
    [25, 126, 44],
    [26, 150.5, 24],
    [56, 148, 16],
    [80, 149, 17],
    [106, 152, 16],
  ]) {
    for (let j = 0; j < 3; j++) {
      slab(g, x, y + 0.28 + j * 0.62, w, 0.035, 0x995e44);
      for (let i = 0.55 + (j % 2) * 0.5; i < w; i += 2) slab(g, x + i, y + 0.28 + j * 0.62, 0.032, 0.62, 0x995e44);
    }
  }
  // Town square, the end of the mill siding and a worn pair of farm tracks.
  for (const x of [98.1, 99.55]) {
    slab(g, x, 130.54, 0.83, 0.46, 0x4c4136);
    for (let j = 0; j < 3; j++) slab(g, x + 0.13 + j * 0.23, 130.6, 0.12, 0.35, paint);
  }
  for (const x of [157.55, 158.97]) path(g, x, 148.84, 0.68, 20.8, true);
  for (const y of [91.16, 92.03]) slab(g, 144.15, y, 5.68, 0.14, 0x886a46);
  for (const [x, y, w] of [
    [131.55, 151.54, 25.98],
    [159.81, 151.54, 20.85],
    [131.55, 167.67, 49.47],
    [131.8, 15.2, 16.43],
    [148.25, 12.9, 8.4],
  ]) {
    slab(g, x, y, w, 0.35, 0xad8e60);
    slab(g, x + 0.14, y + 0.19, w - 0.19, 0.095, 0x866942);
  }
}

function treeWells(g: Graphics, t: Town) {
  for (const p of t.props) {
    if (!p.crown) continue;
    const cx = p.x + p.w / 2,
      cy = p.y + p.d / 2;
    const city = cy > 120 && cy < 155 && cx >= 24 && cx <= 123;
    if (city) {
      slab(g, cx - 0.82, cy - 0.82, 1.64, 1.64, 0x98816a);
      slab(g, cx - 0.73, cy - 0.73, 1.46, 1.46, 0x665638);
      for (const k of [-0.58, 0.58]) slab(g, cx + k, cy - 0.56, 0.046, 1.15, 0x443c2a);
    } else {
      const ring = Array.from({ length: 10 }, (_, i) => {
        const a = i * 0.62832,
          r = (0.63 + 0.14 * Math.cos(i * 17 + p.id)) * (p.crown!.girth + 0.76);
        return [cx + Math.sin(a) * r, cy + Math.cos(a) * r];
      });
      pavement(g, ring, 0x816235, 0.04, 0.62);
    }
    for (let i = 0; i < 5; i++) {
      const a = p.id * 7 + i * 2.4;
      const r = 0.47 + 0.16 * i;
      slab(g, cx + Math.cos(a) * r, cy + Math.sin(a) * r, 0.095, 0.067, [0xbb903e, 0x82682e, 0x87954e][i % 3]);
    }
  }
}

export function finishGrounds(g: Graphics, t: Town) {
  market(g);
  for (const [x, y] of stops) {
    const curb = y < 109 ? 105.89 : y < 120 ? 112.11 : 130.89;
    const from = Math.min(curb, y - 1.02),
      to = Math.max(curb, y + 1);
    path(g, x - 2.24, from, 4.48, to - from);
  }
  path(g, 149.64, 126.19, 3.27, 4.71, true);
  heronPark(g);
  gardens(g);
  treeWells(g, t);
  // Mark working clearances for the intake, emergency diesels and substation.
  for (const [x, y, w, d] of [
    [62.93, 52.11, 24, 7.62],
    [62.94, 60.7, 24, 2.56],
    [62.94, 67.7, 24, 2.56],
    [63.53, 64, 23.24, 2.14],
    [49.44, 10.85, 15.28, 2.13],
    [96.6, 25.44, 22.84, 18.12],
  ]) {
    for (const side of [0, d]) slab(g, x, y + side, w, 0.083, paint);
    for (const side of [0, w]) slab(g, x + side, y, 0.075, d, paint);
    for (let i = 0; i < 5; i++)
      stripe(g, x + 0.12 + i * 0.47, y + d + 0.08, x + 0.49 + i * 0.47, y + d + 0.41, 0.093, paint);
  }
  for (const span of [
    [31, 45, 5],
    [39, 45, 5],
    [112, 114, 6],
    [128.8, 53, 2.2],
  ]) {
    const [x, y, w] = span;
    for (let j = 0; j < 5; j++) slab(g, x + (j * w) / 5, y, w / 5 - 0.19, 0.095, cream);
  }
  // A faded centre stripe and the return bus pullout. Two wheel marks stop at the curb.
  slab(g, 12.9, 104, 5.52, 1.55, 0x77756e);
  for (let i = 0; i < 6; i++) slab(g, 13.58 + i * 0.86, 104.09, 0.42, 1.24, cream);
  for (const y of [102.06, 103.04]) slab(g, 14.54, y, 4.54, 0.081, 0x545656);
  slab(g, 79.29, 96.99, 3.28, 1.17, 0xa0a098);
  path(g, 14.04, 17.16, 2.19, 1.18, true);
  path(g, 41.89, 17.22, 2.2, 0.93, true);
  path(g, 142, 14.94, 4.36, 1.93, true);
}

function linePoles(t: Town) {
  const posts = t.props
    .filter((p) => p.assetId === 'power-pole' && Math.abs(p.y - 112.84) < 0.01)
    .sort((a, b) => a.x - b.x);
  const wires = posts.slice(1).map((p, i) => {
    const a = posts[i],
      b = p;
    const x = a.x + 0.16,
      y = a.y + 0.16,
      len = p.x - a.x;
    const spans = [-0.32, 0.32].map((offset) =>
      piece(x, y - 0.5, len, 1, 3.35, (g) => {
        const wire = (k: number, z: number) => ({
          x: x + (len * k) / 12,
          y: y + offset,
          z: z - 2.32 * (k / 12) * (1 - k / 12),
        });
        for (let j = 0; j < 12; j++)
          drawWorldPoly(g, [wire(j, 3.08), wire(j + 1, 3.08), wire(j + 1, 3.13), wire(j, 3.13)], 0x3a332b, 0.87);
      }),
    );
    return { a, b, spans };
  });
  for (const pole of posts)
    pole.drawSiteProp = (g, p) => {
      box(g, p.x + 0.035, p.y + 0.035, 0, 0.25, 0.25, 3.15, timber);
      box(g, p.x + 0.06, p.y - 0.38, 2.83, 0.18, 1.08, 0.15, 0x95633b);
      box(g, p.x + 0.027, p.y + 0.027, 0.75, 0.266, 0.266, 0.18, paint);
      for (const d of [-0.32, 0.32]) box(g, p.x + 0.1, p.y + 0.1 + d, 2.96, 0.12, 0.12, 0.19, 0x8eaea6);
    };
  const before = t.placeDecor!;
  t.placeDecor = (world, dozer, clock) => {
    const pieces = before(world, dozer, clock);
    for (const { a, b, spans } of wires) if (!a.broken && !b.broken) pieces.push(...spans);
    return pieces;
  };
}

const stops = [
  [7.7, 114.4],
  [67.6, 129.92],
  [144.88, 104.36],
] as const;

const shelter: Painter = (g, p) => {
  const { x, y } = p;
  for (const a of [0.08, 3.74]) for (const b of [0.1, 1.18]) box(g, x + a, y + b, 0, 0.11, 0.11, 2.57, teal);
  box(g, x + 0.14, y + 0.11, 0.62, 3.64, 0.08, 1.76, 0x9bc2bd, 0.51);
  for (const u of [1.36, 3.25]) box(g, x + u, y + 0.44, 0, 0.13, 0.38, 0.46, steel);
  for (let i = 0; i < 3; i++) box(g, x + 1.21, y + 0.34 + i * 0.18, 0.46, 2.35, 0.155, 0.13, 0xab7140);
  box(g, x + 2.5, y + 0.45, 0.59, 0.35, 0.23, 0.13, 0xf7d648);
  // Mount the timetable on the front post, just under the fascia.
  box(g, x + 0.09, y + 1.23, 0.63, 0.84, 0.11, 1.29, cream);
  box(g, x + 0.17, y + 1.35, 1.6, 0.67, 0.03, 0.22, rust);
  for (let i = 0; i < 5; i++) box(g, x + 0.18, y + 1.35, 0.81 + i * 0.15, 0.46 + (i % 2) * 0.16, 0.02, 0.044, teal);
  box(g, x, y, 2.42, 3.95, 1.45, 0.17, teal);
  box(g, x, y + 1.38, 2.07, 3.95, 0.08, 0.5, teal);
  label(g, x, y + 1.47, 2.3, 3.95, 'ROUTE 6', cream, 0.067);
};

export function townDetails(t: Town) {
  const add = stand.bind(null, t);
  linePoles(t);
  // School run, library stop and a rural stop picked up by the route on the way back.
  for (const [x, y] of stops) {
    const stop = add('fence', x, y, 3.96, 1.48, shelter);
    stop.siteFront = x + y + 2.8;
    stop.parcelAligned = true;
  }
  // Village lighting and the two mill bumpers stand clear of the kerb cuts.
  for (const [x, y] of [
    [24.91, 130.1],
    [37.36, 130.28],
    [51.01, 130.24],
    [63.64, 130.42],
    [70.4, 137.83],
    [57.15, 137.77],
    [48.22, 137.76],
    [25, 137.86],
    [54.97, 15.61],
    [32.5, 15.67],
    [149.12, 104.04],
  ])
    add('light', x, y);
  for (const x of [98.5, 99.9])
    for (const y of [112.92, 130.74])
      add('traffic-barrel', x, y, 0.45, 0.42, (g, p) => {
        box(g, p.x, p.y, 0, 0.45, 0.42, 0.43, steel);
        box(g, p.x - 0.13, p.y, 0.41, 0.71, 0.35, 0.19, rust);
        box(g, p.x + 0.012, p.y + 0.34, 0.41, 0.28, 0.04, 0.19, cream);
      });
  for (const x of [96, 102, 108, 114, 120]) {
    const p = add('traffic-barrel', x, 26, 0.49, 0.49);
    p.variant = x % 3;
  }
  for (const [x, y] of [
    [96.2, 42],
    [121.55, 34.92],
    [116.9, 40.59],
    [119.9, 40.59],
    [121, 37.15],
  ])
    add('pallet-stack', x, y);
  for (const y of [28.6, 30.3, 32.02]) add('lumber', 120.55, y);
  // Broken station equipment should read separately from the empty truck lane.
  for (const x of [132.34, 147.47, 157.18, 175.39]) for (const y of [24.9, 52.23]) add('traffic-barrel', x, y);
  for (const [x, y] of [
    [143, 16.02],
    [134.4, 16.29],
    [179.32, 129.1],
    [179.59, 125.18],
  ])
    add('hay-bale-round', x, y);
  board(t, 147.29, 129.48, 4.73, 'EGGS 3', teal);
  add('fence', 150.98, 126.94, 2.65, 1.27, (g, p) => {
    for (const x of [p.x + 0.06, p.x + 2.4]) box(g, x, p.y + 0.07, 0, 0.12, 0.12, 2.07, timber);
    box(g, p.x, p.y + 0.2, 0, 2.65, 0.94, 0.88, 0xb07540);
    for (let i = 0; i < 3; i++) {
      box(g, p.x + 0.08 + i * 0.85, p.y + 0.47, 0.88, 0.77, 0.55, 0.18, 0x697a5b);
      for (let j = 0; j < 3; j++) box(g, p.x + 0.16 + i * 0.85 + j * 0.2, p.y + 0.63, 1.04, 0.15, 0.21, 0.17, cream);
    }
    for (let i = 0; i < 8; i++) box(g, p.x + i * 0.33, p.y, 2.03, 0.33, 1.27, 0.19, i % 2 ? cream : rust);
    box(g, p.x + 2.39, p.y + 0.92, 0.87, 0.23, 0.21, 0.47, teal);
    box(g, p.x + 2.44, p.y + 1.01, 1.34, 0.11, 0.032, 0.015, steel);
  });
  // Shade the footpaths, lay a shelterbelt behind the crops and soften the survey edge.
  for (const [x, y] of [
    [2.08, 28.36],
    [2.63, 52.09],
    [6.21, 80.22],
    [4.73, 114.3],
    [15.83, 124.15],
    [29.84, 113.57],
    [47.62, 118.59],
    [54.1, 113.8],
    [62.44, 117.84],
    [67.9, 138.2],
    [47.34, 154.12],
    [34.11, 154.03],
    [38.85, 138.17],
    [98.23, 144.25],
    [108.23, 139.39],
    [117.91, 139.66],
    [79.46, 141.5],
    [92.4, 162.9],
    [96.05, 169.03],
    [107.6, 163.58],
    [117.34, 169.4],
    [60.21, 1.55],
    [72.4, 10.19],
    [77.16, 4.9],
    [92.3, 3.28],
    [140.86, 16.11],
    [158.27, 4],
    [166.79, 8.26],
    [180.15, 9.66],
    [181.32, 14.58],
    [180.71, 24.69],
    [181.34, 36.8],
    [180.18, 42.2],
    [181.13, 58.59],
    [179.18, 67.65],
    [182, 88.51],
    [181.8, 100.05],
    [147.14, 101.89],
    [149.27, 99.49],
    [131.57, 102.05],
    [145.22, 116.43],
    [172.6, 127.67],
    [142.73, 150.05],
    [182.19, 150.4],
    [182.06, 159.8],
    [182.04, 165.47],
    [165.07, 169.84],
  ])
    add('oak', x, y, 0.72, 0.72);
  for (const [x, y] of [
    [4, 26],
    [3.5, 46.51],
    [2.78, 66.2],
    [15.06, 117.25],
    [30.65, 113.94],
    [62.91, 116.1],
    [62.07, 137.94],
    [38.1, 138.55],
    [95.5, 144.14],
    [91.88, 165.09],
    [107.82, 166.49],
    [146.61, 103.24],
    [145.31, 119.17],
    [163.16, 170.03],
    [180.97, 61.06],
    [181.05, 94.07],
    [158.98, 11.56],
  ])
    add('shrub', x, y);
  for (const p of t.props) {
    if (!p.crown && ['oak', 'mature-tree', 'sapling', 'oak-sapling'].includes(p.assetId))
      dressCanopy(
        p,
        t,
        { seed: t.seed, community: 'historic', age: 'established', maintenance: 'weathered', interest: 'gardener' },
        false,
      );
  }
}
