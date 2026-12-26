import type { CityPlan, CityPlanStreet } from '../cityPlan';
import { gradeTown } from '../grading';
import { LOCKS, OttawaLocks } from '../../sim/ottawaLocks';
import { dressSite } from './siteArt';
import { cityBoundary } from './districtBoundary';
import { fillOttawa } from './ottawaInfill';
import { OTTAWA_ID } from '../../game/nationalCapital';

const across = (at: number, from: number, to: number, major = false): CityPlanStreet => ({
  axis: 'x',
  at,
  from,
  to,
  roadClass: major ? 'commercial' : 'residential',
});
const along = (at: number, from: number, to: number, major = false): CityPlanStreet => ({
  ...across(at, from, to, major),
  axis: 'y',
});
const park = (name: string, x: number, y: number, w: number, d: number, trees = 0) => ({ name, x, y, w, d, trees });
const site = (key: string, label: string, x: number, y: number) => ({
  buildingId: 'ott-' + key,
  label,
  x,
  y,
  clear: 1,
});
export const towpath = (y: number) =>
  LOCKS.river + Math.max(0, Math.min(8, (y - LOCKS.low) / LOCKS.length)) * LOCKS.rise;
function relief(x: number, y: number) {
  if (y < 512) return LOCKS.river;
  const base = towpath(y);
  const hill = Math.min(1, Math.max(0, (y - 555) / 34)) * Math.min(1, Math.max(0, (585 - x) / 39));
  return base + (LOCKS.river + LOCKS.count * LOCKS.rise - base) * hill;
}

export const OTTAWA: CityPlan = {
  id: 'ottawa',
  name: 'Ottawa',
  width: 1040,
  depth: 1000,
  standardJob: {
    destinationId: OTTAWA_ID,
    title: 'Right of Passage',
    objective: 'Clear three barricades and use your blade to open all eight locks.',
  },
  perimeter: cityBoundary(true),
  spawn: { x: 461, y: 733, heading: -0.377 },
  land: [
    [
      [0, 0],
      [592, 0],
      [580, 145],
      [528, 208],
      [431, 241],
      [334, 268],
      [185, 290],
      [112, 310],
      [0, 328],
    ],
    [
      [0, 603],
      [122, 578],
      [246, 568],
      [312, 571],
      [443, 546],
      [514, 541],
      [554, 516],
      [552, 488],
      [585, 477],
      [602, 396],
      [664, 334],
      [687, 290],
      [738, 243],
      [788, 125],
      [825, 0],
      [1040, 0],
      [1040, 1000],
      [0, 1000],
    ],
    [
      [542, 155],
      [558, 155],
      [558, 513],
      [542, 513],
    ],
    [
      [31, 265],
      [49, 265],
      [49, 658],
      [31, 658],
    ],
  ],
  streets: [
    ...[34, 78, 121].map((y) => across(y, 0, 445)),
    across(160, 0, 550, true),
    across(249, 0, 244),
    across(206, 0, 106),
    ...[40, 106, 190, 244, 304, 365, 445].map((x) =>
      along(x, 0, x === 40 ? 733 : x === 106 || x === 244 ? 249 : 160, x === 40),
    ),
    along(550, 160, 501, true),
    across(501, 550, 1022, true),
    across(733, 0, 1040, true),
    across(776, 0, 600),
    across(818, 0, 600),
    across(855, 0, 600),
    across(897, 0, 1040, true),
    across(950, 0, 600),
    ...[63, 139, 227, 322, 416, 502, 544, 600].map((x) => along(x, 733, 1000, x === 600)),
    ...[137, 198, 254, 304, 363, 402, 444].map((y, i) => across(y, [819, 810, 777, 716, 716, 716, 716][i], 1040)),
    across(528, 716, 1040),
    across(568, 716, 1040),
    across(615, 716, 1040, true),
    across(683, 716, 1040),
    along(716, 304, 1000, true),
    along(796, 304, 733),
    along(844, 137, 733),
    ...[891, 949, 1001, 1022].map((x) => along(x, 0, 1000)),
    ...[772, 829, 953].map((y) => across(y, 716, 1040)),
    along(806, 733, 1000),
  ],
  connectorClass: 'commercial',
  parks: [
    park('Parliament Hill', 351, 548, 234, 169),
    park('Ottawa Locks', 589, 512, 21, 215),
    park('Major’s Hill Park', 607, 511, 76, 124, 42),
    park('Jacques-Cartier Park', 465, 3, 95, 139, 46),
    park('Canadian Museum of History', 253, 174, 141, 87),
    park('Garden of the Provinces and Territories', 59, 604, 90, 114, 65),
    park('Confederation Park', 614, 905, 94, 89, 55),
  ],
  landmarks: [
    site('wellington', 'Wellington Street barricade', 486, 722),
    site('york', 'York Street barricade', 810, 605),
    site('laurier', 'Rue Laurier barricade', 414, 150),
  ],
  cores: [
    { x: 830, y: 680, r: 84 },
    { x: 360, y: 836, r: 143 },
    { x: 195, y: 96, r: 53 },
  ],
  shortBlocks: true,
  tightLots: true,
  fillCount: 0,
  dollarTarget: 14000,
  timeLimit: 720,
  block: { w: 18, d: 18 },
  fitTerrain(town) {
    town.ottawaLocks = new OttawaLocks();
    fillOttawa(town);
    gradeTown(town, relief, relief);
    dressSite(OTTAWA_ID, town);
  },
};
