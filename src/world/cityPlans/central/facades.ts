import { FLOOR_Z } from '../../../game/constants';
import { drawWorldPoly } from '../../../render/drawIso';
import type { Building } from '../../../structure/types';

export type Wall = NonNullable<Building['placeWall']>;
type Vertex = [u: number, height: number, out?: number];

/** Use the renderer's actual spans. World coordinates along the wall remain
 * stable when damage, camera fading or painter order splits a run. */
function face([g, b, s, alpha]: Parameters<Wall>) {
  const south = s.dir === 'south',
    cs = b.cellSize;
  const a = south ? s.gx0 : s.gy0,
    end = 1 + (south ? s.gx1 : s.gy1);
  const plane = 1 + (south ? s.gy0 : s.gx0);
  const paint = (color: number, points: Vertex[], opacity = 1) => {
    drawWorldPoly(
      g,
      points.map(([u, v, out = 0.012]) => ({
        x: b.x + (south ? u * cs : plane * cs + out),
        y: b.y + (south ? plane * cs + out : u * cs),
        z: (s.floor + v) * FLOOR_Z,
      })),
      color,
      alpha * opacity,
    );
  };
  const panel = (u: number, w: number, low: number, high: number, color: number, out = 0.012) =>
    paint(color, [
      [u, low, out],
      [u + w, low, out],
      [u + w, high, out],
      [u, high, out],
    ]);
  const ledge = (u: number, w: number, v: number, depth: number, color: number) => {
    paint(
      0x2b2825,
      [
        [u, v - depth * 0.45],
        [u + w, v - depth * 0.45],
        [u + w, v],
        [u, v],
      ],
      0.36,
    );
    panel(u, w, v - 0.06, v, color, depth);
    paint(color, [
      [u, v, 0],
      [u + w, v, 0],
      [u + w, v, depth],
      [u, v, depth],
    ]);
  };
  return { a, end, south, panel, paint, ledge, plane };
}

export const steel: Wall = (...args) => {
  const [, b, s, , detail] = args,
    f = s.floor;
  const { a, end, south, panel, paint, plane } = face(args);
  if (b.archetypeId === 'willis-bundle-tower') {
    if (f >= 42) {
      panel(a, end - a, 0, 1, f === 43 ? 0xc0c1be : 0x666976);
      panel(a, end - a, 0.72, 0.83, 0xb13931);
      return;
    }
    const machine = f === 11 || f === 19 || f === 28 || f === 35 || f === 41;
    if (machine) {
      panel(a, end - a, 0.06, 0.98, 0x191b23);
      if (detail) for (let i = 1; i < 5; i++) panel(a, end - a, i * 0.2, i * 0.2 + 0.041, 0x565962);
    }
    for (let i = a; i < end; i++) {
      if (i % 3 === 0 || detail) panel(i, i % 3 ? 0.074 : 0.15, 0, 1, south ? 0x151b25 : 0x20232d, 0.07);
    }
    return;
  }
  if (f >= 35) {
    panel(a, end - a, 0, 1, f % 2 ? 0xd1d1c6 : 0x90352b);
    return;
  }
  // Five principal tiers. Re-anchor each X where the stepped footprint recedes.
  const [base, height] = f < 6 ? [0, 6] : f < 12 ? [6, 6] : f < 18 ? [12, 6] : f < 24 ? [18, 6] : [24, 8];
  const inset = south ? (f < 12 ? 0 : f < 32 ? 1 : 2) : f < 24 ? 0 : 1;
  const width = (south ? b.w : b.d) - 2 * inset;
  if (plane !== (south ? b.d - (f < 24 ? 0 : 1) : b.w - (f < 12 ? 0 : f < 32 ? 1 : 2))) return;
  if (f === base || f >= 32) panel(a, end - a, 0.02, 0.21, 0x0f1621);
  if (f >= 32) return;
  for (const dir of [-1, 1]) {
    const position = (v: number) => inset + width * (dir === 1 ? v : 1 - v);
    const u0 = position((f - base) / height),
      u1 = position((f + 1 - base) / height);
    // Clip both edges of a ribbon to the current cell range, including
    // continuation into the next span when only part of the brace survives.
    for (const [half, color] of [
      [0.235, 0x121822],
      [0.105, south ? 0x646972 : 0x8a929c],
    ]) {
      if (Math.min(u0, u1) - half >= end || Math.max(u0, u1) + half <= a) continue;
      let corners: Vertex[] = [
        [u0 - half, 0],
        [u0 + half, 0],
        [u1 + half, 1],
        [u1 - half, 1],
      ];
      for (const edge of [a, end]) {
        const clipped: Vertex[] = [];
        let prev = corners.at(-1)!;
        for (const p of corners) {
          if ((prev[0] - edge) * (p[0] - edge) < 0) {
            clipped.push([edge, prev[1] + ((p[1] - prev[1]) * (edge - prev[0])) / (p[0] - prev[0])]);
          }
          if (edge === a ? p[0] >= edge : p[0] <= edge) clipped.push(p);
          prev = p;
        }
        corners = clipped;
      }
      if (corners.length >= 3) paint(color, corners);
    }
  }
};

/** A fixed centre light between narrower opening lights. The waterfront
 * showroom gets continuous bronze spandrels and recessed piers instead. */
export const chicagoWindow: Wall = (...args) => {
  const [, b, s, , detail] = args;
  const mart = b.archetypeId === 'river-mart';
  const pier = b.archetypeId === 'navy-pier-hall';
  if (!detail && !mart && !pier) return;
  const { a, end, panel, south, ledge } = face(args);
  const trim = mart ? 0xd8c59b : pier ? 0xd6a776 : 0xe9ddc6;
  if (mart || pier || s.floor === b.floors - 1) ledge(a, end - a, 0.96, 0.19, trim);
  if (s.floor === 0) return;
  for (let i = a; i < end; i++) {
    if (mart && i % 2 === 0) panel(i, 0.16, 0, 1, trim, 0.11);
    if (!detail) continue;
    const ink = mart ? 0x594736 : 0x473f39;
    panel(i + 0.1, 0.82, 0.18, 0.83, ink);
    panel(i + 0.15, 0.72, 0.24, 0.78, south ? 0x425561 : 0x6a8793);
    for (const x of [0.3, 0.68]) panel(i + x, 0.042, 0.21, 0.81, ink, 0.04);
    panel(i + 0.13, 0.78, 0.63, 0.67, ink, 0.04);
    ledge(i + 0.07, 0.88, 0.21, 0.12, trim);
  }
};

/** Masonry bays have a recessed sash, a segmental lintel and a cantilevered
 * shade/downstand at street level. The canopy is broken at service bays. */
export const masonry: Wall = (...args) => {
  const [, b, s, , detail] = args;
  const { a, end, south, panel, paint, ledge } = face(args);
  const f = s.floor;
  const stone = b.wallColor === 0xdac08b || b.wallColor === 0xe9c999;
  const cap = stone ? 0xf4dfb6 : 0xd8b586;
  const fabric = [0x77533b, 0x326561, 0x9b3e37, 0x3b4b5b][b.id % 4];
  if (f === b.floors - 1) ledge(a, end - a, 0.95, 0.26, cap);
  if (f === 0) {
    if ((b.streetFace ?? 'south') === s.dir && b.floors > 1) {
      paint(fabric, [
        [a, 0.94],
        [end, 0.94],
        [end, 0.76, 0.78],
        [a, 0.76, 0.78],
      ]);
      panel(a, end - a, 0.68, 0.76, fabric, 0.78);
      paint(0xffe0af, [
        [a, 0.69, 0.79],
        [end, 0.69, 0.79],
        [end, 0.71, 0.79],
        [a, 0.71, 0.79],
      ]);
      if (detail)
        for (let i = a; i < end; i++) {
          paint(0x342722, [
            [i, 0.44],
            [i, 0.51],
            [i, 0.76, 0.75],
            [i, 0.71, 0.75],
          ]);
        }
    }
    return;
  }
  if (!detail && f % 2 === 0) return;
  for (let i = a; i < end; i++) {
    if (i % 2 === 0) panel(i, 0.11, 0, 1, cap, 0.11);
    if (!detail) continue;
    const outline: Vertex[] = [
      [i + 0.17, 0.17],
      [i + 0.88, 0.17],
      [i + 0.88, 0.67],
      [i + 0.76, 0.8],
      [i + 0.52, 0.86],
      [i + 0.28, 0.8],
      [i + 0.17, 0.67],
    ];
    paint(0x473731, outline);
    panel(i + 0.23, 0.59, 0.23, 0.65, south ? 0x40505a : 0x7395a1);
    panel(i + 0.49, 0.048, 0.2, 0.67, 0xd0b88f);
    panel(i + 0.19, 0.66, 0.45, 0.49, 0x352d2a);
    paint(cap, [
      [i + 0.1, 0.68],
      [i + 0.26, 0.84],
      [i + 0.52, 0.91],
      [i + 0.8, 0.84],
      [i + 0.94, 0.68],
      ...outline.slice(2),
    ]);
    ledge(i + 0.1, 0.83, 0.2, 0.17, cap);
  }
};

/** The train hall, library and turbine hall all have long pilasters,
 * but the rail terminal has stepped chevrons and its own canopy. */
export const deco: Wall = (...args) => {
  const [, b, s, , detail] = args;
  const { a, end, south, panel, paint, ledge } = face(args);
  const plant = b.archetypeId === 'deco-power-plant',
    station = b.archetypeId === 'union-station-terminal';
  const f = s.floor,
    stone = south ? 0xc8b69c : 0xf3e3c7;
  if (plant && f >= 4) {
    panel(a, end - a, 0, 1, south ? 0x8d8c83 : 0xc2c5bc);
    panel(a + 0.12, 0.15, 0, 1, south ? 0xafa79c : 0xe5dbca);
    panel(a, end - a, 0.88, 0.96, 0x4f4c48);
    return;
  }
  if (station && f === 0 && south) {
    ledge(a, end - a, 0.93, 0.88, 0x677167);
    return;
  }
  if (!plant && !f) return;
  for (let i = a; i < end; i++) {
    if (plant && f === 0 && south && i >= 6 && i < 9) continue;
    const sash = plant ? 0x5d8189 : 0x465966;
    panel(i + 0.12, 0.83, 0.07, 0.9, sash);
    if (detail) {
      for (let u = 1; u < 4; u++) panel(i + 0.1 + u * 0.2, 0.034, 0.07, 0.9, 0x313a3f);
      for (let v = 1; v < 4; v++) panel(i + 0.12, 0.83, 0.01 + v * 0.22, 0.034 + v * 0.22, 0x2c3438);
    }
    panel(i, 0.195, 0, 1, stone, 0.16);
    paint(0x988476, [
      [i + 0.195, 0],
      [i + 0.195, 1],
      [i + 0.195, 1, 0.16],
      [i + 0.195, 0, 0.16],
    ]);
    if (!plant && f >= 2) {
      paint(0xc28b4a, [
        [i + 0.17, 0.88],
        [i + 0.52, 0.7],
        [i + 0.92, 0.88],
        [i + 0.92, 0.95],
        [i + 0.52, 0.77],
        [i + 0.17, 0.95],
      ]);
    }
  }
  if (f === 2 || f + 1 === b.floors) ledge(a, end - a, 0.96, 0.25, stone);
};

export const civic: Wall = (...args) => {
  const [, b, s, , detail] = args;
  const { a, end, panel, south, ledge } = face(args);
  const f = s.floor;
  if (b.archetypeId === 'sunset-granite-capitol') {
    if (f === 0) return;
    if (f >= 9) {
      panel(a, end - a, 0, 1, south ? 0x804738 : 0xb46445);
      for (let i = a; i < end; i++) panel(i + 0.44, 0.13, 0, 1, 0xf5c49d, 0.14);
    } else {
      for (let i = a; i < end; i++) {
        panel(i, 0.2, 0, 1, south ? 0xc18b72 : 0xf6cfaf, 0.2);
        if (detail) panel(i + 0.2, 0.09, 0, 1, 0x75493c, 0.16);
      }
    }
    if ([3, 4, 8, 10, 12].includes(f)) ledge(a, end - a, 0.99, 0.31, 0xf4c7a8);
  } else if (b.archetypeId === 'university-main-tower') {
    if (f < 4 || f === 22) return;
    for (let i = a; i < end; i++) panel(i, 0.23, 0, 1, 0xf7edcc, 0.11);
    if (f > 20) ledge(a, end - a, 0.92, 0.23, f >= 23 ? 0xb75832 : 0xd7bb79);
  } else if (f > 1) {
    if (f % 4 === 0) ledge(a, end - a, 0.92, 0.22, 0xb7cbd2);
    if (detail) panel(a, end - a, 0.7, 0.78, south ? 0x556579 : 0x8db6bf);
  }
};
