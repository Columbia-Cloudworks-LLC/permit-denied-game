import type { CityPlan, CityPlanStreet } from '../cityPlan';
import { gradeTown } from '../grading';
import { dressSite } from './siteArt';

const across = (at: number, from: number, to: number, roadClass: CityPlanStreet['roadClass'] = 'commercial'): CityPlanStreet =>
  ({ axis: 'x', at, from, to, roadClass });
const down = (at: number, from: number, to: number, roadClass: CityPlanStreet['roadClass'] = 'commercial'): CityPlanStreet =>
  ({ axis: 'y', at, from, to, roadClass });
const site = (key: string, label: string, x: number, y: number, clear = 1) =>
  ({ buildingId: 'bmo-' + key, label, x, y, clear });
export const barriers = Array.from({ length: 12 }, (_, i) => ({ assetId: 'barricade', x: 12 + 2*i, y: 76 }));
const ridge = (x: number, y: number) => .3 + Math.max(0, 222-x)*.021 + Math.max(0, 58-y)*.035;

export const BRANSON: CityPlan = {
  standardJob: {
    destinationId: 'gn-4378219', title: 'The Show Must Go On',
    objective: 'Driveway denied. Clear 76 to the Landing. Drop the Velvet Palace and spare the restrooms.',
  },
  id: 'branson', name: 'Branson', width: 260, depth: 154,
  land: [[[0,0],[224,0],[237,40],[241,78],[240,112],[228,154],[0,154]]],
  spawn: { x: 6, y: 76, heading: 0 },
  streets: [
    across(76,0,120,'arterial'), across(86,148,235,'arterial'),
    across(21,42,181,'arterial'), across(45,42,148), across(114,42,181),
    down(42,21,114), down(84,21,114), down(120,45,114), down(148,45,114),
    down(181,0,154,'arterial'), down(198,21,136), down(219,45,114), down(235,60,114),
    across(45,181,219), across(60,181,235), across(114,181,235), across(136,148,198),
    across(21,181,198), down(148,114,136), down(64,114,154), across(136,0,120), down(120,114,136),
  ],
  connectorClass: 'commercial',
  ramps: [
    [[120,76],[131,77],[140,83],[148,86]], [[42,21],[20,33],[10,54],[10,76]],
    [[10,76],[20,103],[42,114]], [[148,45],[163,37],[181,21]],
  ],
  props: barriers,
  fountains: [{ x0: 239, y0: 78, x1: 239, y1: 96, jets: 11, height: 8 }],
  rails: [{ name: 'Scenic Railway', axis: 'y', at: 221, from: 48, to: 111,
    consists: [{ at: 64, cars: ['boxcar','boxcar','freight-locomotive'] }] }],
  parks: [
    { name: '76 staging lot', x: 14, y: 62, w: 24, d: 10, cover: 'gravel' },
    { name: 'Palace forecourt', x: 89, y: 54, w: 26, d: 18, cover: 'gravel' },
    { name: 'Landing promenade', x: 235, y: 76, w: 5, d: 23, cover: 'gravel' },
    { name: 'Roark valley', x: 91, y: 26, w: 24, d: 14, trees: 24 },
  ],
  woods: [{ name: 'Shepherd hills', x: 20, y: 1, w: 150, d: 15 },
    { name: 'Green Mountain', x: 72, y: 120, w: 39, d: 10 }],
  landmarks: [
    ...[16,24,32].map((x,i) => site('trailer','Phase ' + (i+1),x,66)),
    site('show','Ozark Opry',23,84),
    ...[47,52,57,62,67,72].map((x,i) => site('booth','Ticket booth ' + (i+1),x,66,.5)),
    site('club','Travel Club',65,83,2), site('box','Independent box office',49,84),
    site('palace','Velvet Palace',89,58,1), site('porcelain','Golden Restrooms',108,61,1),
    site('police','White House Theatre precinct',60,31),
    site('liner','Ozark Queen',125,64), site('inverted','Topsy Turvy',135,91),
    site('guitar','Big Twang',154,73), site('show','Family Jubilee',157,95),
    site('annex','Convention annex',203,95), site('shop','Landing North',224,74),
    site('shop','Landing South',224,93), site('pump','Fountain controls',224,103),
  ],
  cores: [{ x: 199, y: 84, r: 36 }, { x: 99, y: 76, r: 24 }],
  shortBlocks: true, tightLots: true,
  composition: { minDistinctVariants: 7, maxVariantShare: .25, maxFamilyShare: .48, placementAttempts: 8,
    bands: [{ minFloors: 6, maxFloors: 64, forbid: true }] },
  frontages: [
    { x: 44, y: 0, w: 99, d: 46, limit: 9, types: ['cottage','ranch','corner-shop'] },
    { x: 44, y: 115, w: 132, d: 46, limit: 9, types: ['ranch','rowhouse-unit','storefront'] },
    { x: 184, y: 10, w: 36, d: 130, limit: 11, types: ['bakery-walkup','corner-shop','brick-brewpub','storefront'] },
  ],
  fillCount: 56, dollarTarget: 12500, timeLimit: 420, block: { w: 24, d: 24 },
  fitTerrain(town) {
    for (const b of town.buildings) if (b.archetypeId.startsWith('bmo-')) b.rooftop = [];
    gradeTown(town, ridge, ridge);
    dressSite('gn-4378219', town);
  },
};
