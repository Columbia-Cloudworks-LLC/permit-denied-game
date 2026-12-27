import { frontage } from './frontage';
import { createBuildingFromArchetype } from '../../structure/building';
import type { Graphics } from 'pixi.js';
import { drawTopCap, drawWorldPoly } from '../../render/drawIso';
import { monumentSeat } from '../../structure/monument';
import { box } from '../../render/uraniumSigns';
import { buildWorks } from './works';
import { type DecorPiece } from '../../render/cityDecor';
import { iron, drum, oxide, zinc, enamel, wheel } from './metal';
import type { CityPlanStreet } from '../cityPlan';
import { layStreets, perimeter, parking, parkFleet } from './streets';
import { finishGrounds, fitLandscape, townDetails } from './outdoors';
import { steel, cream, paint, hot, stand, type Painter } from './art';
import { depthKey } from '../iso';
import type { Town } from '../town';
import { clearwaterGround, dressClearwater, shore } from './clearwater';
import { annexColumns, annexRows, annexGround, equip } from './annex';
import { animate } from './effects';
import { Campus } from './systems';
import { dressPlant } from './plant';
import { detailStreetObjects } from './hardware';
import { wreckageArt } from './wreckage';

const padColumns = [
  [26, 30],
  [62.5, 26],
  [94.5, 28],
];
const padRows = [
  [24, 21],
  [51, 20.5],
  [77.5, 24.5],
];

// A cut in a gravel lot must stop at the edge of the slab. Retain the
// foundations when a shell retires, just as the foundation painter does.
function topSurface(town: Town, streets: readonly CityPlanStreet[]): Town['placeCover'] {
  const foundations = town.buildings.map((b) => [b.x, b.y, b.x + b.w * b.cellSize, b.y + b.d * b.cellSize]);
  return (x, y) => {
    if (x >= 93.45 && x <= 99.69 && y >= 90.6 && y <= 92.82) return 'dirt';
    if (x >= 94.8 && x <= 105.58 && y >= 77.94 && y <= 95.54 && !(x >= 96 && x <= 104.05 && y >= 79 && y <= 89.35))
      return 'grass';
    if (x >= 120.88 && x <= 123.4 && y >= 96 && y <= 107.3) return 'dirt';
    if (x >= 22.68 && x <= 57.67 && y >= 87.02 && y <= 89.12) return 'parking';
    if (x >= 49.3 && x <= 53.7 && y >= 79.3 && y <= 83.2) return 'grass';
    if ((x >= 95 && x <= 122 && y >= 78 && y <= 101.5) || (x >= 31 && x <= 46 && y >= 96.65 && y <= 100.8))
      return 'parking';
    if (x >= 71.7 && x <= 78.3 && y >= 96 && y <= 107.4) return 'concrete';
    if (x >= 95.5 && x <= 119.7 && y >= 99.72 && y <= 107.5) return 'parking';
    if (x >= 95.5 && x <= 123.5 && y >= 2.6 && y <= 16.7) return 'concrete';
    for (const u of annexColumns)
      if (x >= u && x <= u + 20) {
        for (const v of annexRows) if (y >= v && y <= v + 20) return 'concrete';
      }
    for (const [u, w] of padColumns)
      if (x >= u && x <= u + w) {
        for (const [v, d] of padRows) if (y >= v && y <= v + d) return 'concrete';
      }
    for (const s of streets) {
      const along = s.axis === 'x' ? x : y,
        distance = Math.abs((s.axis === 'x' ? y : x) - s.at);
      if (distance <= 3.24 && along >= s.from && along <= s.to) return distance <= 2 ? 'parking' : 'concrete';
    }
    for (const [x0, y0, x1, y1] of foundations) if (x >= x0 && x <= x1 && y >= y0 && y <= y1) return 'concrete';
  };
}

function ground(g: Graphics, town: Town) {
  clearwaterGround(g);
  const slab = (x: number, y: number, w: number, d: number, c: number) => drawTopCap(g, x, y, w, d, 0.018, c);
  // Machine pads, fire lanes and dry service joints.
  for (const [x, w] of padColumns) {
    for (const [y, d] of padRows) {
      slab(x, y, w, d, 0x87908d);
      slab(x + 0.2, y + 0.2, w - 0.4, d - 0.4, 0xbcbeb5);
      for (let u = 4; u < w; u += 4) slab(x + u, y, 0.048, d, 0x9c9e98);
      for (let v = 4; v < d; v += 4) slab(x, y + v, w, 0.048, 0x9c9e98);
      for (const u of [x + 0.32, x + w - 0.42]) slab(u, y + 0.31, 0.1, d - 0.62, cream);
    }
  }
  // A vast employee lot and the only patch of irrigated grass in the compound.
  parking(g);
  slab(49, 79, 5, 4.5, 0xf6edce);
  slab(49.3, 79.3, 4.4, 3.9, 0x7da046);
  slab(71.7, 96, 6.6, 10, 0x626c6b);
  for (const x of [72, 77.8]) slab(x, 96.2, 0.14, 9.6, paint);
  for (let j = 0; j < 3; j++) slab(72.3, 99 + j * 1.6, 5.4, 0.24, cream);
  annexGround(g);
  finishGrounds(g, town);
  // Concrete waterlines step down into the dry basin.
  for (let i = 0; i < 3; i++) {
    slab(26 + i, 16 - i * 0.48, 37 - i * 2, 0.26, 0x998568);
    slab(62 - i * 0.52, 3 + i * 0.5, 0.26, 13 - i, 0xb59f7e);
  }
}

const gate: Painter = (g, p) => {
  box(g, p.x, p.y, p.elev + 0.81, p.w, 0.28, 0.32, cream);
  for (let i = 0; i < 8; i++) box(g, p.x + i * 0.6, p.y + 0.29, p.elev + 0.81, 0.32, 0.025, 0.32, hot);
  for (const x of [p.x, p.x + p.w - 0.32]) {
    box(g, x, p.y, p.elev, 0.32, 0.4, 1.56, steel);
    box(g, x, p.y, p.elev + 1.56, 0.32, 0.4, 0.22, 0xff4128);
  }
};

const manifold: Painter = (g, p) => {
  const { x, y, elev: z, w } = p;
  for (const u of [0.22, w - 0.47]) box(g, x + u, y, z, 0.25, 1.18, 0.46, steel);
  for (const [dy, c] of [
    [0, enamel],
    [0.6, zinc],
  ]) {
    box(g, x, y + dy, z + 0.45, w, 0.5, 0.49, c);
    box(g, x + 0.18, y + dy - 0.06, z + 0.39, 0.17, 0.62, 0.61, oxide);
  }
  wheel(g, x + 0.76, y + 0.78, z + 0.92, 0.27);
};

// Alternating refurbished skids, blackened exhaust collars and an exposed flywheel.
const diesel: Painter = (g, p) => {
  const { x, y } = p,
    index = Math.round(x + y),
    c = [0x716f54, 0x8e7d56, 0x6d7a72, 0x646e6e, 0x9e8252][index % 5];
  box(g, x, y, 0, 3.3, 1.4, 0.26, iron);
  box(g, x + 0.04, y + 0.09, 0.26, 3.15, 1.21, 1.37, c);
  box(g, x + 0.01, y + 0.08, 1.63, 3.2, 1.27, 0.17, 0x50584e);
  for (let j = 0; j < 7; j++) {
    box(g, x + 0.13, y + 1.31, 0.53 + j * 0.14, 1.91, 0.09, 0.093, iron);
    box(g, x + 3.19, y + 0.13, 0.45 + j * 0.15, 0.08, 1.1, 0.065, steel);
  }
  for (let j = 0; j < 4; j++) {
    box(g, x + 0.28 + j * 0.47, y + 0.22, 1.8, 0.38, 0.88, 0.26, 0x7d827b);
    box(g, x + 0.34 + j * 0.47, y + 0.42, 2.06, 0.29, 0.46, 0.11, iron);
  }
  const h = 3.15 + (index % 3) * 0.78;
  drum(g, x + 2.62, y + 0.69, 1.8, 0.36, 1.34, oxide);
  drum(g, x + 2.62, y + 0.69, 3.14, 0.255, h - 1.34, iron);
  drum(g, x + 2.62, y + 0.69, h + 1.69, 0.33, 0.13, zinc, 0x141c1a);
  for (const z of [2.02, 2.85]) drum(g, x + 2.62, y + 0.69, z, 0.38, 0.09, zinc);
};

/** A cloud of condensate drifts across the lake while the tower has water and power. */
function dressSkyline(town: Town) {
  const works = buildWorks(town);
  const tower = town.buildings.find((b) => b.monument?.definition.figure === 'cooling-tower')!;
  const seat = monumentSeat(tower),
    lip = seat.z + seat.height;
  // When the blade tunnels under the shell, keep the machine below the
  // concrete in clean captures. In play it has the same locator as a street
  // hidden by a high-rise. Once the tower rolls clear, its pad is open.
  town.siteOccludes = (x, y) => {
    const s = tower.monument!;
    return s.phase !== 'gone' && s.progress < 0.9 && Math.hypot(x - seat.x, y - seat.y) < 5.45;
  };
  const angles = Array.from({ length: 10 }, (_, i) => [Math.cos((i * Math.PI) / 5), Math.sin((i * Math.PI) / 5)]);
  town.placeDecor = (_, _dozer, clock) => {
    const pieces: DecorPiece[] = [];
    works.paintWorks(pieces);
    const opacity = works.shell.pressure;
    if (!opacity || town.weatherDetail === 'off') return pieces;
    pieces.push({
      x: seat.x - 5,
      y: seat.y - 10,
      w: 15,
      d: 15,
      h: lip + 20,
      cmd: {
        depth: depthKey(seat.x + 5, seat.y + 5, lip),
        run(g: Graphics) {
          const time = town.weatherDetail === 'reduced' ? 0 : clock;
          for (let i = 0; i < 15; i++) {
            const t = (time * 0.18 + i / 15) % 1;
            const drift = 6 * t * t + Math.sin(i * 7.1 + time) * (0.8 + t);
            const radius = 0.88 + 1.7 * t;
            const points = angles.map(([u, v]) => {
              const offset = drift + radius * u;
              return { x: seat.x + offset, y: seat.y - offset, z: lip + 0.8 + 15 * t + radius * v * 2.45 };
            });
            drawWorldPoly(
              g,
              points,
              i % 3 ? 0xf7f9ec : 0xd7e5e5,
              opacity * 0.32 * Math.sin(t * Math.PI) ** 0.65 * (1 - 0.68 * t),
            );
          }
        },
      },
    });
    return pieces;
  };
  return works;
}

export function dressCampus(town: Town, streets: readonly CityPlanStreet[]) {
  // An inholding inside the reserved equipment pad. A new generator lot would
  // re-roll Clearwater's existing businesses, driveways and the quote tour.
  town.buildings.push(createBuildingFromArchetype('farmhouse-rear-wing', 'LAST HOLDOUT', 96, 79));
  town.batchOverview = true;
  town.placeGround = ground;
  town.placeCover = topSurface(town, streets);
  for (const b of town.buildings) dressPlant(b);
  // Keep ordinary lot clutter on the town side. The industrial yards have their own clearances.
  const triggers = new Set(town.planGimmicks!.flatMap((state) => state.triggers));
  const inside = (x: number, y: number) =>
    (x > 24 && x < 182 && y > 1 && y < 106) || (x > 23 && x < 105 && y > 112 && y < 132);
  town.props = town.props.filter((p) => triggers.has(p) || !inside(p.x, p.y));
  town.vehicles = town.vehicles.filter((v) => !inside(v.x, v.y));
  const add = stand.bind(null, town);
  perimeter(town);
  add('chain-link-gate', 75, 103, 4.8, 0.4, gate);
  for (const x of [71, 79]) {
    add('traffic-barrel', x, 104.3);
  }
  parkFleet(town);
  for (const x of [65, 69, 73, 77, 81, 85]) {
    for (const y of [54, 58]) add('switchyard-bay', x, y);
    add('backup-generator', x, 62, 3.3, 1.4, diesel);
    add('backup-generator', x, 69, 3.3, 1.4, diesel);
  }
  for (const x of [72, 76, 80, 84]) add('fuel-bowser', x, 65);
  for (const x of [38, 42]) add('switchyard-bay', x, 91);
  add('switchyard-bay', 55, 98);
  for (const x of [38, 42, 46]) for (const y of [82, 85]) add('utility-cabinet', x, y);
  for (const x of [12, 30, 48, 66, 84, 102, 120, 138]) add('power-pole', x, 113);
  const [water, leak] = town.planGimmicks!;
  for (const p of [...water.triggers, ...leak.triggers]) {
    p.x += p.w / 2 - 1.5;
    p.y += p.d / 2 - 0.6;
    p.w = 3;
    p.d = 1.2;
    p.drawSiteProp = manifold;
  }
  for (const x of [51, 54, 57, 60]) water.triggers.push(add('utility-cabinet', x, 12, 3, 1.2, manifold));
  for (const x of [34, 37, 40, 46, 49, 52]) add('utility-cabinet', x, 51.5, 3, 1.2, manifold);
  for (const x of [99, 102, 105, 108, 111, 114, 117]) add('utility-cabinet', x, 70.5, 3, 1.2, manifold);
  const works = dressSkyline(town);
  fitLandscape(town);
  const community = dressClearwater(town);
  shore(town, community.boat, community.mooring);
  const yard = equip(town);

  townDetails(town);
  layStreets(town, streets);
  const entrance = frontage(town);
  detailStreetObjects(town.props);
  town.wreckage = wreckageArt(town);
  animate(new Campus(town, yard, community, works, entrance));
  town.overviewProps = town.props.filter(
    (p) =>
      p.drawSiteProp ||
      !!p.crown ||
      p.assetId === 'oak' ||
      p.assetId === 'mature-tree' ||
      p.assetId === 'switchyard-bay' ||
      p.assetId === 'fuel-bowser',
  );
}
