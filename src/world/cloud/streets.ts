import type { Graphics } from 'pixi.js';
import type { Town } from '../town';
import type { CityPlanStreet } from '../cityPlan';
import { paintStreetSurface } from '../../render/streetSurface';
import { createVehicle } from '../../vehicle/runtime';
import { box } from '../../render/uraniumSigns';
import { cream, fence, paint, pavement, slab, stand, stripe, steel } from './art';

// The six access arms and the south gate are deliberate barriers. Through streets, their
// footways and the plant service drive get real openings between the fence panels.
export function perimeter(t: Town) {
  function run(horizontal: boolean, at: number, a: number, b: number) {
    const n = Math.ceil((b - a) / 2.55);
    const span = (b - a) / n;
    for (let k = 0; k < n; k++) {
      const u = a + (k + 0.5) * span;
      stand(
        t,
        'chain-link-gate',
        horizontal ? u : at,
        horizontal ? at : u,
        horizontal ? span : 0.17,
        horizontal ? 0.17 : span,
        fence,
      );
    }
  }
  const left = 25,
    right = 123.65;
  for (const x of [left, right]) {
    run(false, x, 23.6, 44.55);
    run(false, x, 51.45, 71.05);
    run(false, x, 77.95, 103);
  }
  for (const y of [23.6, 103]) {
    if (y < 24) {
      run(true, y, left + 0.085, 34.2);
      run(true, y, 37.8, 56.05);
      run(true, y, 62.95, 88.05);
      run(true, y, 94.95, right - 0.085);
    } else {
      run(true, y, left + 0.085, 56.05);
      run(true, y, 62.95, 72.6);
      run(true, y, 77.4, 88.05);
      run(true, y, 94.95, 95.5);
      run(true, y, 119.5, 121.075);
    }
  }
  // Each open freight entrance has its own pair of striped, breakable bollards.
  for (const [axis, at, u] of [
    [0, 23.6, 59.5],
    [0, 23.6, 91.5],
    [0, 103, 59.5],
    [0, 103, 91.5],
    [1, left, 48],
    [1, left, 74.5],
    [1, right, 48],
    [1, right, 74.5],
  ]) {
    for (const side of [-1, 1]) {
      const along = u + side * 3.64;
      const across = at + (at < 50 ? 0.42 : -0.42);
      stand(t, 'traffic-barrel', axis ? across : along, axis ? along : across, 0.36, 0.36, (g, p) => {
        box(g, p.x, p.y, 0, 0.36, 0.36, 0.15, steel);
        for (let j = 0; j < 5; j++)
          box(g, p.x + 0.055, p.y + 0.055, 0.15 + j * 0.19, 0.25, 0.25, 0.19, j % 2 ? steel : paint);
      });
    }
  }
  stand(t, 'chain-link-gate', 122.32, 103, 2.49, 0.34, (g, p) => {
    for (const dx of [0.05, 2.1]) box(g, p.x + dx, p.y, 0, 0.3, 0.32, 1.24, steel);
    box(g, p.x + 0.88, p.y, 0, 0.28, 0.29, 1.32, steel);
    for (const z of [0.48, 1.08]) box(g, p.x + 0.13, p.y + 0.06, z, 1.85, 0.115, 0.13, cream);
    box(g, p.x + 0.87, p.y - 0.21, 0.86, 0.28, 0.7, 0.14, paint);
  });
}

const ink = 0x414b4c;
const stalls = [97.25, 99.75, 102.25, 104.75, 107.25, 109.75, 112.25, 114.75, 117.25, 119.75];
const lanes = [79, 87.35, 91.35];

export function parkFleet(t: Town) {
  for (const [row, slot, model, color] of [
    [0, 0, 'car', 0],
    [0, 1, 'hatchback', 1],
    [1, 5, 'car', 1],
    [2, 8, 'panel-van', 0],
  ] as const) {
    const dir = row === 1 ? 1 : -1;
    t.vehicles.push(createVehicle(model, stalls[slot], lanes[row] + 1.94, (dir * Math.PI) / 2, color));
  }
  t.vehicles.push(createVehicle('tractor-trailer', 39, 98.5, Math.PI));
}

function arrow(g: Graphics, x: number, y: number, dir: number) {
  const head = [
    [-0.12, -0.6],
    [0.12, -0.6],
    [0.12, 0.05],
    [0.44, 0.05],
    [0, 0.64],
    [-0.44, 0.05],
    [-0.12, 0.05],
  ];
  pavement(
    g,
    head.map(([u, v]) => [x + dir * u, y + v]),
    cream,
  );
}

export function parking(g: Graphics) {
  slab(g, 95, 78, 27, 23.5, 0x5d6666);
  // A pair of opposing rows share the middle curb. The southern aisle feeds the six gates.
  for (const [row, y] of lanes.entries()) {
    const back = row === 1 ? y + 3.78 : y;
    slab(g, 96, back, 25, 0.078, cream);
    for (let j = 0; j <= stalls.length; j++) slab(g, 95.96 + j * 2.5, y, 0.08, 3.84, cream);
    for (const [i, x] of stalls.entries()) {
      const b = row === 1 ? back - 0.34 : back + 0.27;
      slab(g, x - 0.67, b, 1.34, 0.16, ink);
      slab(g, x - 0.65, b, 1.3, 0.095, row === 2 && i === 8 ? paint : 0xa9af9f);
      if ((i * 7 + row) % 5 === 1) {
        for (const [u, v, r] of [
          [-0.18, 0.15, 0.37],
          [0.12, 0.36, 0.31],
          [0.32, -0.02, 0.14],
          [-0.02, -0.28, 0.1],
        ])
          slab(g, x + u, y + 1.57 + v, r, r * 0.85, 0x515956);
      }
    }
  }
  slab(g, 96.04, 91.18, 24.92, 0.2, 0xb2aa93);
  for (const y of [85, 97.25]) for (const x of [98, 118]) arrow(g, x, y, y === 85 ? 1 : -1);
  for (let i = 0; i < 6; i++) {
    const x = 97.5 + 4 * i;
    slab(g, x - 0.15, 98.87, 0.3, 0.75, 0x515859);
    for (const k of [-1, 1]) slab(g, x + 0.63 * k, 98.8, 0.17, 1.25, 0x495455);
  }
  // Loading apron, reversing marks and striped keep-clear boundaries under the trailer.
  slab(g, 31, 96.65, 15, 4.15, 0x737e7d);
  for (const y of [96.8, 100.48]) {
    slab(g, 31.2, y, 14.65, 0.105, cream);
    for (let i = 0; i < 12; i++) stripe(g, 31.27 + i * 1.18, y, 31.81 + i * 1.18, y + 0.61, 0.09, paint);
  }
  for (const y of [97.65, 99.18]) slab(g, 32.4, y, 11.35, 0.15, 0x575859);
  for (const x of [33, 45]) slab(g, x, 97.04, 0.11, 3.25, cream);
}

type Way = Pick<CityPlanStreet, 'axis' | 'from' | 'to' | 'at'>;
type Mouth = { x: number; y: number; dx: number; dy: number; width: number };

// The lateral offset is measured from the road centre. A ramp at 2.785 lines up with
// the middle of the zebra painted by streetSurface on these 3.4-unit two-lane roads.
export function surveyStreets(t: Town, streets: readonly Way[]) {
  const drives: Mouth[] = [];
  for (const segment of t.network.segments) {
    if (segment.roadClass !== 'driveway') continue;
    const a = segment.points[0],
      b = segment.points.at(-1)!;
    const dx = b.x - a.x,
      dy = b.y - a.y;
    const horizontal = Math.abs(dx) > Math.abs(dy);
    if (
      !streets.some(
        (s) =>
          s.axis === (horizontal ? 'y' : 'x') &&
          Math.abs((horizontal ? a.x : a.y) - s.at) < 0.02 &&
          (horizontal ? a.y : a.x) >= s.from &&
          (horizontal ? a.y : a.x) <= s.to,
      )
    )
      continue;
    drives.push({
      x: a.x,
      y: a.y,
      dx: horizontal ? Math.sign(dx) : 0,
      dy: horizontal ? 0 : Math.sign(dy),
      width: segment.width,
    });
  }
  // Public approaches split at lot lines. Count only real public turns, never a driveway seam.
  const publicIds = new Set(t.network.segments.filter((s) => s.roadClass !== 'driveway').map((s) => s.id));
  const turns = t.network.nodes.filter((n) => n.segmentIds.filter((id) => publicIds.has(id)).length >= 3);
  const ramps: Mouth[] = [];
  const roadById = new Map(t.network.segments.map((s) => [s.id, s]));
  for (const n of turns)
    for (const id of n.segmentIds) {
      if (!publicIds.has(id)) continue;
      const s = roadById.get(id)!;
      const p = s.startId === n.id ? s.points[1] : s.points.at(-2)!;
      const dx = Math.sign(p.x - n.x),
        dy = Math.sign(p.y - n.y);
      for (const side of [-1, 1])
        ramps.push({ x: n.x + dx * 2.785, y: n.y + dy * 2.785, dx: dy * side, dy: dx * side, width: 1.02 });
    }
  return { drives, turns, ramps };
}

function apron(g: Graphics, m: Mouth, crossing: boolean) {
  const { x, y, dx, dy, width } = m;
  const rect = (a: number, b: number, w: number, d: number, c: number) => {
    const u = x + dx * a + dy * b,
      v = y + dy * a + dx * b;
    slab(
      g,
      u + Math.min(dx * w + dy * d, 0),
      v + Math.min(dy * w + dx * d, 0),
      Math.abs(dx * w + dy * d),
      Math.abs(dy * w + dx * d),
      c,
      0.04,
    );
  };
  const half = width / 2;
  rect(1.7, -half, 0.56, width, 0x968e7c);
  rect(1.72, -half + 0.04, 0.51, width - 0.08, 0xd4c8af);
  if (crossing) {
    rect(1.82, -0.39, 0.31, 0.78, 0xc48e49);
    for (let i = 0; i < 4; i++) rect(1.88, -0.32 + i * 0.195, 0.16, 0.085, 0xffcf6d);
  } else {
    rect(2.21, -half, 0.97, width, 0xb9b19e);
    for (const k of [-1, 1]) rect(1.72, k * half - 0.042, 1.46, 0.084, 0x7e786d);
  }
}

// Long continuous walks cross the lot seams. Junction asphalt masks their ends,
// then the dropped curbs are laid over the wearing course.
export function layStreets(t: Town, streets: readonly Way[]) {
  const { drives, turns, ramps } = surveyStreets(t, streets);
  t.streetPaint = (g, town) => {
    // Connect the exposed approach aprons before painting the curb.
    slab(g, 71.7, 105.8, 6.6, 1.6, 0x626c6b);
    slab(g, 95.5, 105.85, 24.2, 1.65, 0x505d5c);
    slab(g, 121.1, 99.76, 2.34, 6.25, 0xaaa592);
    for (let j = 0; j < 4; j++) slab(g, 121.1, 100.88 + j * 1.48, 2.34, 0.055, 0x887e71);
    for (const s of streets) {
      const ew = s.axis === 'x';
      const block = (a: number, v: number, w: number, d: number, c: number) => {
        if (ew) slab(g, a, s.at + v, w, d, c);
        else slab(g, s.at + v, a, d, w, c);
      };
      for (const side of [-1, 1]) {
        const v = side === 1 ? 2.015 : -3.24;
        const rural =
          (ew && ((s.at === 20 && side < 0) || (s.at === 158 && side > 0))) || (!ew && s.at === 127 && side > 0);
        const main = ew && s.at === 134;
        const a = s.from,
          b = s.to;
        block(a, v, b - a, 1.225, 0x887d6b);
        block(a, v + 0.055, b - a, 1.115, rural ? 0xb8a784 : main ? 0xd5c4a7 : 0xc7c1b1);
        for (let u = a + 1.8, k = 0; u < b - 0.05; u += 2.32, k++) {
          const aged = (k + Math.floor(s.at) + side) % 13 === 0;
          if (aged && u + 2.32 < b) block(u, v + 0.06, 2.32, 1.105, main ? 0xb59072 : 0xbcb6a5);
          block(u, v + 0.03, 0.042, 1.17, rural ? 0xa39375 : 0xa19885);
        }
        if (main) block(a, v + 0.49, b - a, 0.21, 0xab7154);
      }
    }
    paintStreetSurface(g, town.network);
    for (const d of drives) apron(g, d, false);
    for (const [x, y, dx, dy, width] of [
      [21, 102.8, -1, 0, 3.1],
      [21, 92.55, -1, 0, 3.34],
      [37, 158, 0, 1, 1.7],
    ]) {
      apron(g, { x, y, dx, dy, width }, false);
    }
    for (let i = 0; i < 6; i++) apron(g, { x: 97.5 + 4 * i, y: 109, dx: 0, dy: -1, width: 3.25 }, false);
    for (const r of ramps) apron(g, r, true);
    // Repaired service cuts and inspection covers are flush with the street.
    for (const [i, n] of turns.entries()) {
      const x = n.x + 0.62,
        y = n.y - 0.51;
      if (i % 3 === 1) continue;
      const disk = (r: number, c: number) =>
        pavement(
          g,
          Array.from({ length: 8 }, (_, j) => [
            x + r * Math.cos((j * Math.PI) / 4),
            y + r * Math.sin((j * Math.PI) / 4),
          ]),
          c,
        );
      disk(0.34, 0x37383a);
      disk(0.27, 0x696761);
      for (const k of [-1, 0, 1]) slab(g, x - 0.17, y + k * 0.105, 0.34, 0.042, 0x3b4141);
    }
    for (const [x, y] of [
      [15.1, 109.55],
      [46, 134.68],
      [68.5, 133.12],
      [94, 158.67],
      [37, 19],
      [139, 109.45],
      [155, 133.05],
      [19.85, 89],
    ]) {
      const scar = [
        [0, 0.08],
        [0.84, 0],
        [1.51, 0.1],
        [1.72, 0.63],
        [1, 0.81],
        [0.9, 0.69],
        [0.11, 0.76],
      ];
      pavement(
        g,
        scar.map(([u, v]) => [x + u, y + v]),
        0x383537,
        0.047,
        0.48,
      );
      pavement(
        g,
        scar.map(([u, v]) => [x + 0.05 + u * 0.92, y + 0.03 + v * 0.92]),
        0x49484a,
      );
    }
  };
}
