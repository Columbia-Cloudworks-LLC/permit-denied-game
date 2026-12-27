import { FLOOR_Z } from '../../game/constants';
import { drawFaceWindow, drawTopCap } from '../../render/drawIso';
import { LETTERS } from '../../render/facadeDetails';
import { box, lettering } from '../../render/uraniumSigns';
import { salvageCash } from '../../structure/cellCash';
import { ROOFTOP_KINDS } from '../../structure/rooftop';
import type { Building } from '../../structure/types';

const steel = 0x324858,
  supply = 0x0985c3,
  drain = 0xe55c3a;
const stripe = (b: Building) => (b.campaignLandmark ? 0x007c89 : 0x64539b);

/** The letters and coolant lines are painted only on surviving deck rectangles. */
function roofMark(b: Building): Building['placeRoof'] {
  const plant = b.archetypeId === 'cloud-factory';
  const text = plant ? (b.campaignLandmark ? 'THE CLOUD' : 'REPLY ALL') : b.x < 60 ? 'SCROLL' : 'COMPLETE';
  const left = (24 - (text.length * 4 - 1) * 0.6) / 2;
  return (g, deck, alpha) => {
    const { x0, x1, y0, y1, z } = deck;
    const paint = (x: number, y: number, w: number, d: number, color: number) => {
      const u = Math.max(x, x0),
        v = Math.max(y, y0);
      const right = Math.min(x + w, x1),
        end = Math.min(y + d, y1);
      if (u < right && v < end) drawTopCap(g, u, v, right - u, end - v, z + 0.06, color, alpha);
    };
    for (const offset of [4.16, 11.32]) {
      paint(b.x + 0.25, b.y + offset, 23.5, 0.17, supply);
      paint(b.x + 0.25, b.y + offset + 0.28, 23.5, 0.17, drain);
    }
    if (y1 <= b.y + 6 || y0 >= b.y + 10) return;
    paint(b.x, b.y + 6, 24, 4, b.powerOut ? 0x435258 : plant ? stripe(b) : b.x < 60 ? 0x33678a : 0x9e5237);
    for (let i = 0; i < text.length; i++) {
      const glyph = LETTERS[text[i]];
      for (let k = 0; k < 15; k++)
        if (glyph[k] === '1') {
          paint(b.x + left + (i * 4 + (k % 3)) * 0.6, b.y + 6.44 + Math.floor(k / 3) * 0.62, 0.61, 0.63, 0xf5fff9);
        }
    }
  };
}

const factoryWall: NonNullable<Building['placeWall']> = (g, b, s, alpha, detail) => {
  const south = s.dir === 'south',
    cs = b.cellSize,
    z = s.floor * FLOOR_Z;
  const x = b.x + (s.gx0 + Number(!south)) * cs,
    y = b.y + (s.gy0 + Number(south)) * cs;
  const first = south ? s.gx0 : s.gy0,
    n = (south ? s.gx1 : s.gy1) - first + 1;
  const panel = (u: number, v: number, w: number, h: number, c: number) =>
    drawFaceWindow(
      g,
      x,
      y,
      x + (south ? n * cs : 0),
      y + (south ? 0 : n * cs),
      z,
      z + FLOOR_Z,
      u / n,
      (u + w) / n,
      v,
      v + h,
      c,
      alpha,
    );
  panel(0, 0, n, 1, south ? 0xdde2df : 0xb4c3c6);
  panel(0, 0, n, 0.1, steel);
  panel(0, 0.86, n, 0.14, stripe(b));
  for (let i = 0; i < n; i++) {
    const bay = first + i;
    panel(i, 0.1, 0.033, 0.76, 0x899a9d);
    if (south && !s.floor && bay === 5) {
      panel(i, 0, 1, 0.89, steel);
      panel(i + 0.09, 0, 0.82, 0.78, 0x839fa8);
      for (let r = 1; r < 6; r++) panel(i + 0.09, r * 0.12, 0.82, 0.025, 0x485967);
      panel(i + 0.28, 0.78, 0.44, 0.05, b.powerOut ? drain : 0x67ffd6);
    } else if (!south || bay < 3 || bay > 8) {
      panel(i + 0.1, 0.22, 0.83, 0.52, steel);
      if (detail) for (let r = 0; r < 5; r++) panel(i + 0.13, 0.25 + r * 0.1, 0.77, 0.04, 0x799098);
    } else if (s.floor) {
      panel(i, 0.14, 1, 0.61, stripe(b));
      const name = b.campaignLandmark ? 'SLOP01' : 'SPAM02';
      lettering(g, x + (i + 0.21) * cs, y + 0.02, z + 0.54, name[bay - 3], 0.145, 0xf5f4e2, alpha);
    } else {
      panel(i + 0.2, 0.21, 0.1, 0.47, 0xadbec0);
      panel(i + 0.2, 0.56, 0.1, 0.12, 0xffb646);
    }
  }
  // Paired insulated returns and service collars are attached to each surviving east bay.
  if (!south)
    for (const [v, c] of [
      [0.39, supply],
      [1.59, drain],
    ]) {
      box(g, x, y, z + v, 0.23, n * cs, 0.21, c, alpha);
      for (let j = 0; j < n; j++) box(g, x, y + j * cs + 0.6, z + v - 0.04, 0.28, 0.12, 0.29, steel, alpha);
    }
};

const hardware: NonNullable<Building['placeFixture']> = (g, b, f, z, alpha) => {
  const { x, y, w, d, h } = f;
  const west = x < b.x + 6,
    east = x >= b.x + 18;
  const led = b.powerOut ? 0xe94826 : b.campaignLandmark ? 0x40f5c0 : 0x7ad8ff;
  if (west || east) {
    // The power gallery has orange disconnects. The opposite wall carries liquid coolers.
    box(g, x, y, z, w, d, h, west ? 0x8895a1 : 0xbad1d7, alpha);
    box(g, x + 0.08, y + d, z + 0.1, w - 0.16, 0.06, h - 0.2, west ? steel : 0x53878a, alpha);
    for (let i = 0; i < 2; i++) {
      const u = x + 0.26 + i * w * 0.48;
      if (east) box(g, u, y, z + h, 0.19, d, 0.17, i ? drain : supply, alpha);
      box(
        g,
        u,
        y + d + 0.06,
        z + (east ? 0.15 : 1.1),
        0.19,
        0.13,
        east ? h - 0.08 : 0.38,
        east ? (i ? drain : supply) : 0xf38a2c,
        alpha,
      );
    }
    return;
  }
  box(g, x, y, z, w, d, h, 0x1a2a33, alpha);
  for (let i = 0; i < 5; i++) {
    box(g, x + 0.07, y + d, z + 0.13 + i * 0.31, w - 0.14, 0.035, 0.19, 0x394952, alpha);
    box(g, x + 0.12, y + d + 0.04, z + 0.18 + i * 0.31, 0.18, 0.04, 0.08, led, alpha);
  }
  box(g, x + w - 0.14, y + d, z + 0.09, 0.08, 0.1, h - 0.15, 0xdca53d, alpha);
  for (const [i, c] of [0xf4b01f, 0x13b2bb, 0x9559ce].entries()) {
    box(g, x + 0.18 + i * 0.26, y, z + h, 0.16, d, 0.12, c, alpha);
  }
};

export function dressPlant(b: Building) {
  if (b.archetypeId === 'cloud-factory') {
    b.placeWall = factoryWall;
    b.placeFixture = hardware;
    b.trimStoreys = true;
  } else if (b.archetypeId !== 'data-hall') return;
  b.placeRoof = roofMark(b);
  // Real two-cell dead loads. Each machine sags, falls and pays salvage separately.
  b.rooftop = [];
  const kind = b.archetypeId === 'cloud-factory' ? 'chiller' : 'condenser-bank';
  const def = ROOFTOP_KINDS[kind];
  for (const gy of [0, 1, 5, 6])
    for (let gx = 0; gx < b.w; gx += 2) {
      const id = b.rooftop.length + 1,
        floor = b.floors - 1;
      b.rooftop.push({
        id,
        kind,
        floor,
        gx,
        gy,
        axis: 'x',
        span: def.span,
        mass: def.mass,
        heavy: def.heavy,
        salvage: def.salvage,
        value: def.salvage ? salvageCash(def.salvage, def.scrap ?? def.mass) : 0,
        state: 'mounted',
        fallFloor: floor,
        fallT: 0,
        fallen: 0,
        seed: b.id * 100 + id,
      });
    }
}
