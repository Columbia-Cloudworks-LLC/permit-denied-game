import { FLOOR_Z } from '../../game/constants';
import { drawFaceWindow, drawTopCap } from '../../render/drawIso';
import { box } from '../../render/uraniumSigns';
import { salvageCash } from '../../structure/cellCash';
import { ROOFTOP_KINDS } from '../../structure/rooftop';
import type { Building } from '../../structure/types';

import type { RooftopKind } from '../../structure/types';
import { enamel as supply, oxide as drain } from './metal';
const steel = 0x36464c;
function vintage(b: Building) {
  return b.campaignLandmark ? 'mill' : b.archetypeId === 'cloud-factory' ? 'glass' : b.x < 60 ? 'retrofit' : 'bunker';
}

// Clipped to real deck fragments so neither the penthouse nor the catwalk
// survives the supporting roof. The individual machines use rooftop physics.
function plantRoof(b: Building): Building['placeRoof'] {
  const type = vintage(b),
    mill = type === 'mill',
    glass = type === 'glass',
    bunker = type === 'bunker';
  const skin = mill ? 0x81776c : glass ? 0xdce2de : bunker ? 0x8e938f : 0xadaba1;
  const service = mill ? 9 : glass ? 5 : bunker ? 7 : 11;
  return (g, deck, a) => {
    const { x0, x1, y0, y1, z } = deck;
    const part = (u: number, v: number, base: number, w: number, d: number, h: number, c: number) => {
      const x = Math.max(b.x + u, x0),
        y = Math.max(b.y + v, y0);
      w = Math.min(b.x + u + w, x1) - x;
      d = Math.min(b.y + v + d, y1) - y;
      if (w > 0.001 && d > 0.001) {
        if (h) box(g, x, y, z + base, w, d, h, c, a);
        else drawTopCap(g, x, y, w, d, z + base, c, a);
      }
    };
    part(0, 0, 0.045, 24, 16, 0, skin);
    for (let i = 1; i < 12; i++) part(2 * i, 0, 0.05, 0.044, 16, 0, glass ? 0xbecbc9 : 0x686c69);
    for (let i = 0; i < (glass ? 3 : 14); i++) {
      part(
        (i * 7.33) % 21,
        (i * 4.85) % 14,
        0.052,
        1 + (i % 3) * 0.5,
        0.65 + (i % 2),
        0,
        glass ? 0xe9efeb : i % 2 ? 0x77776e : 0x959285,
      );
    }
    for (const y of [0, 15.85]) part(0, y, 0.05, 24, 0.15, 0.27, steel);
    for (const x of [0, 23.85]) part(x, 0, 0.05, 0.15, 16, 0.27, steel);
    // Roof walk, handrail and a lagged return alongside the grating.
    part(0.4, service - 0.8, 0.06, 23.2, 1.35, 0.17, steel);
    part(0.4, service - 0.7, 0.23, 23.2, 0.8, 0.09, 0x95a09b);
    const rail = glass ? 0x92b8c0 : 0xdba040;
    for (let i = 0; i < 16; i++) {
      const x = 0.58 + i * 1.51;
      part(x, service - 0.82, 0.19, 0.064, 0.074, 0.87, rail);
      part(x, service + 0.22, 0.29, 0.13, 0.36, 0.33, 0xccccbe);
    }
    part(0.5, service - 0.82, 1.02, 23, 0.072, 0.079, rail);
    part(0.4, service + 0.2, 0.22, 23.2, 0.38, 0.32, supply);
    // Equipment rooms break the parapet line, each with a different section.
    const rooms = mill
      ? [
          [1, 2, 6, 4, 3],
          [7, 2, 3, 4, 1.8],
        ]
      : glass
        ? [[15, 7, 8, 4, 2.35]]
        : bunker
          ? [
              [2, 0.4, 7, 3.5, 4],
              [12, 0.4, 9, 3.5, 3.25],
            ]
          : [[9, 3, 6, 7, 2.6]];
    for (const [x, y, w, d, h] of rooms) {
      part(x, y, 0.06, w, d, h, glass ? 0xddebe6 : mill ? 0xa56649 : bunker ? 0x838989 : 0x768281);
      part(x + 0.2, y + d, 0.55, w - 0.4, 0.05, h - 0.78, glass ? 0x366879 : steel);
      for (let i = 0; i < 7; i++)
        part(x + 0.25, y + d + 0.06, 0.67 + (i * (h - 0.92)) / 7, w - 0.5, 0.04, 0.055, 0x859497);
      for (let i = 0; i < d; i++) part(x + w, y + i + 0.2, 0.13, 0.1, 0.12, h - 0.12, 0x525e60);
      part(x - 0.12, y - 0.12, h, w + 0.24, d + 0.24, 0.18, 0xcbd1c9);
      part(x + 0.12, y + 0.12, h + 0.18, w - 0.24, d - 0.24, 0.04, glass ? 0xe9efeb : steel);
      if (mill || bunker)
        for (let i = 0; i < 2; i++) {
          const u = x + 0.55 + i * 1.36;
          part(u, y + 0.45, h + 0.2, 0.82, 0.84, mill ? 2.5 : 1, 0x697571);
          part(u - 0.1, y + 0.36, h + (mill ? 2.68 : 1.18), 1, 1, 0.15, 0x9bada9);
          part(u + 0.06, y + 0.52, h + (mill ? 2.83 : 1.33), 0.7, 0.67, 0.04, 0x283134);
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
  const type = vintage(b),
    mill = type === 'mill',
    glass = type === 'glass',
    bunker = type === 'bunker';
  panel(
    0,
    0,
    n,
    1,
    mill
      ? south
        ? 0xa05b40
        : 0x794432
      : glass
        ? south
          ? 0xf2f2e6
          : 0xbdcbcd
        : bunker
          ? south
            ? 0x949890
            : 0x696e6b
          : 0xaaa99e,
  );
  panel(0, 0, n, 0.095, steel);
  panel(0, 0.92, n, 0.08, glass ? 0x509994 : 0x495453);
  for (let i = 0; i < n; i++) {
    const bay = first + i;
    const dock = south && !s.floor && (bay === 5 || (!glass && bay === 6));
    if (mill && detail) for (let j = 1; j < 7; j++) panel(i, j * 0.13, 1, 0.014, 0x804735);
    if (dock) {
      panel(i + 0.02, 0, 0.96, 0.91, steel);
      panel(i + 0.09, 0, 0.82, 0.77, 0x899693);
      for (let j = 1; j < 7; j++) panel(i + 0.09, j * 0.11, 0.82, 0.03, 0x44535a);
      for (const dx of [0.03, 0.9]) for (let j = 0; j < 3; j++) panel(i + dx, j * 0.2, 0.065, 0.1, 0xf7b239);
      panel(i + 0.27, 0.8, 0.46, 0.045, b.powerOut ? 0x502f26 : 0xffdfa0);
    } else if (glass) {
      if (south || bay % 3 === 1) {
        panel(i + 0.018, 0.12, 0.964, 0.65, b.powerOut ? 0x263641 : 0x255063);
        panel(i + 0.05, 0.56, 0.89, 0.19, b.powerOut ? 0x394748 : 0x5a899c);
        panel(i + 0.48, 0.12, 0.024, 0.65, steel);
      }
    } else if (mill && south) {
      panel(i + 0.08, 0.2, 0.84, 0.58, 0xd1986b);
      panel(i + 0.12, 0.21, 0.76, 0.52, 0x283c43);
      if (detail)
        for (let j = 0; j < 3; j++)
          for (let k = 0; k < 2; k++) {
            if ((bay * 7 + j + 3 * k) % 11)
              panel(
                i + 0.14 + j * 0.25,
                0.25 + k * 0.23,
                0.21,
                0.2,
                b.powerOut ? 0x364041 : (bay + j) % 3 ? 0x58767b : 0x82959a,
              );
          }
    } else if (!bunker || bay % 5 === 1) {
      panel(i + 0.1, 0.19, 0.81, 0.63, steel);
      for (let r = 0; r < 6; r++) panel(i + 0.13, 0.24 + r * 0.093, 0.75, 0.03, 0x809292);
    } else {
      panel(i + 0.17, 0.28, 0.04, 0.51, 0x777e7a);
      panel(i + 0.54, 0.65, 0.21, 0.03, 0x575d5c);
    }
    const thick = bunker ? 0.21 : 0.115;
    if (!glass)
      box(
        g,
        x + (south ? i * cs : 0),
        y + (south ? 0 : i * cs),
        z,
        south ? thick : 0.18,
        south ? 0.18 : thick,
        FLOOR_Z,
        mill ? 0x995135 : 0x8b928a,
        alpha,
      );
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
  if (b.archetypeId !== 'data-hall' && b.archetypeId !== 'cloud-factory') return;
  b.placeWall = factoryWall;
  if (b.archetypeId === 'cloud-factory') b.placeFixture = hardware;
  b.trimStoreys = true;
  b.placeRoof = plantRoof(b);
  b.placeRoofHeight = 6.5;
  b.rooftop = [];
  const mount = (gx: number, gy: number, kind: RooftopKind, axis: 'x' | 'y' = 'x') => {
    const def = ROOFTOP_KINDS[kind];
    const id = b.rooftop.length + 1,
      floor = b.floors - 1;
    b.rooftop.push({
      id,
      kind,
      floor,
      gx,
      gy,
      axis,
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
  };
  const line = (y: number, start: number, end: number, kind: RooftopKind) => {
    for (let x = start; x < end; x += 2) mount(x, y, kind);
  };
  // Each drawing leaves a full row open for the service walk.
  switch (vintage(b)) {
    case 'mill':
      line(0, 0, 12, 'rtu-large');
      line(1, 6, 12, 'duct-run');
      line(2, 6, 12, 'cooling-tower');
      line(5, 0, 6, 'chiller');
      line(6, 2, 8, 'chiller');
      line(6, 8, 12, 'rtu-large');
      line(7, 6, 12, 'exhaust-hood');
      mount(0, 6, 'comms-mast');
      break;
    case 'glass':
      line(0, 0, 12, 'chiller');
      line(1, 0, 8, 'chiller');
      line(3, 0, 6, 'rtu-large');
      mount(9, 1, 'comms-mast');
      mount(10, 1, 'roof-hatch');
      line(6, 2, 12, 'duct-run');
      line(7, 4, 12, 'condenser-bank');
      break;
    case 'bunker':
      line(2, 0, 12, 'duct-run');
      line(4, 0, 12, 'cooling-tower');
      line(5, 0, 12, 'cooling-tower');
      line(7, 0, 4, 'bulkhead');
      line(7, 4, 10, 'rtu-large');
      mount(11, 7, 'comms-mast');
      break;
    case 'retrofit':
      for (const x of [0, 1, 2, 9, 10, 11])
        for (const y of [0, 2]) mount(x, y, x % 2 ? 'chiller' : 'condenser-bank', 'y');
      line(0, 4, 8, 'rtu-large');
      line(6, 0, 12, 'duct-run');
      line(7, 0, 8, 'rtu-large');
      break;
  }
}
