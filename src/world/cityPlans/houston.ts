import type { CityPlan, CityPlanStreet } from '../cityPlan';
import { gradeTown } from '../grading';
import { HOUSTON_WATER } from './houstonWater';
import { dressSite } from './siteArt';

const width = 324, depth = 286;
const east = (at: number, from = 0, to = width, roadClass?: CityPlanStreet['roadClass']): CityPlanStreet =>
  ({ axis: 'x', at, from, to, roadClass });
const south = (at: number, from = 0, to = depth, roadClass?: CityPlanStreet['roadClass']): CityPlanStreet =>
  ({ axis: 'y', at, from, to, roadClass });
const plain = (x: number, y: number) => .23 + .48 * (1 - x / width) + .18 * (1 - y / depth);

// North up. The TIGER projection enlarges downtown. Snap shorter cross
// streets to buildable blocks and carry the long diagonals through junctions.
export const HOUSTON: CityPlan = {
  standardJob: {
    destinationId: 'gn-4699066', title: 'Pending Further Study',
    objective: 'Clear the generator yard, the vacant hotel at 801 St. Joseph and the Astrodome. Spare NRG Stadium.',
  },
  id: 'houston', name: 'Houston', width, depth,
  land: [[[0,0],[width,0],[width,depth],[0,depth]]],
  water: HOUSTON_WATER,
  spawn: { x: 9, y: 52, heading: -Math.PI / 2 },
  streets: [
    // I-610, clockwise from the Heights. Curves close the four corners below.
    east(18, 53, 278, 'arterial'), south(307, 48, 201, 'arterial'),
    east(266, 54, 199, 'arterial'), south(26, 52, 237, 'arterial'),
    // Katy and East freeways. North Freeway wraps west of downtown to the Gulf Freeway.
    east(52, 0, 139, 'arterial'), east(76, 164, width, 'arterial'),
    south(164, 0, 76, 'arterial'), south(139, 92, 148, 'arterial'),
    east(148, 139, 190, 'arterial'), south(307, 258, depth, 'arterial'),
    // Southwest / Eastex and the South Freeway.
    east(174, 0, 139, 'arterial'), south(216, 76, 123, 'arterial'),
    south(233, 0, 51, 'arterial'), south(139, 174, depth, 'arterial'),
    // Heights, Northside, Washington corridor.
    south(53, 0, 52), south(81, 0, 52), south(109, 0, 174, 'commercial'),
    south(139, 0, 52), east(35, 53, 139), east(83, 77, 109),
    south(196, 0, 102, 'commercial'), east(49, 164, 233),
    south(260, 0, 76), east(48, 260, width),
    // Downtown and East End. Main cuts across the compressed grid to Midtown.
    south(164, 76, 123), east(123, 139, 216), south(190, 123, 148),
    east(132, 235, 276), south(235, 76, 132), south(260, 76, 132),
    east(176, 222, 276), south(276, 160, 202),
    // Westheimer, Kirby, Montrose, Rice and the stadium district.
    east(141, 0, 139, 'commercial'), south(54, 141, 237),
    south(80, 141, depth, 'commercial'), east(200, 0, 80),
    east(237, 26, 139), south(109, 174, 183), south(54, 266),
    // Third Ward and the southeast approaches.
    east(188, 139, 234), south(166, 188), south(199, 188),
    east(217, 139, 253), east(241, 139, 199), south(226, 188, 217),
    east(272, 259, 307), south(259, 229, depth),
    south(190, 148, 188),
  ],
  connectorClass: 'arterial',
  ramps: [
    [[26,52],[30,36],[39,24],[53,18]], [[278,18],[293,24],[302,34],[307,48]],
    [[307,201],[291,224],[259,229]], [[259,229],[225,252],[199,266]],
    [[54,266],[36,262],[28,251],[26,237]],
    [[139,52],[151,59],[164,76]], [[164,76],[147,83],[139,92]],
    [[190,148],[222,176]], [[222,176],[234,188]], [[234,188],[253,217]],
    [[253,217],[259,229]], [[259,229],[286,244],[307,258]],
    [[139,174],[166,163],[190,148]], [[190,148],[216,123]],
    [[216,76],[229,64],[233,51]],
    [[196,102],[164,123]], [[164,123],[139,148]], [[139,148],[109,174]],
    [[109,183],[101,209],[80,237]],
  ],
  bridges: [
    { name: 'Waugh Drive bat bridge', axis: 'y', at: 109, from: 95, to: 102, piers: [97,100], bats: true },
  ],
  props: [
    ...[118,123].flatMap(y => [293,298].map(x => ({ assetId: 'harbor-fuel-tank', x, y }))),
    { assetId: 'pier-crane', x: 280, y: 156 },
    { assetId: 'pier-crane', x: 294, y: 138 },
    { assetId: 'pier-crane', x: 297, y: 148 },
    { assetId: 'crate-stack', x: 297, y: 130 },
    { assetId: 'crate-stack', x: 297, y: 133 },
    { assetId: 'pallet-stack', x: 294, y: 130 },
  ],
  rails: [{
    name: 'East End freight siding', axis: 'x', at: 153, from: 221, to: 272,
    consists: [{ at: 246, cars: ['boxcar','boxcar','tank-car','tank-car','freight-locomotive'] }],
  }],
  parks: [
    { name: 'Memorial Park', x: 31, y: 63, w: 42, d: 23, trees: 34 },
    { name: 'White Oak Bayou trail', x: 112, y: 61, w: 14, d: 5, trees: 5 },
    { name: 'Buffalo Bayou Park', x: 112, y: 87, w: 23, d: 25, trees: 16 },
    { name: 'Allen’s Landing', x: 179, y: 95, w: 6, d: 5, trees: 3 },
    { name: 'Discovery Green', x: 195, y: 128, w: 8, d: 6, trees: 4 },
    { name: 'Hermann Park', x: 106, y: 186, w: 26, d: 15, trees: 14 },
    { name: 'Rice quadrangle', x: 85, y: 181, w: 12, d: 12, trees: 8 },
    { name: 'NRG Park south lots', x: 84, y: 259, w: 50, d: 4, cover: 'gravel' },
    { name: 'Port of Houston', x: 278, y: 112, w: 23, d: 59, cover: 'gravel' },
    { name: 'MacGregor Park', x: 204, y: 192, w: 23, d: 10, trees: 12 },
  ],
  woods: [
    { name: 'Arboretum', x: 32, y: 87, w: 19, d: 17 },
    { name: 'Bayou woodland', x: 114, y: 85, w: 18, d: 18 },
  ],
  landmarks: [
    { buildingId: 'htx-yard', label: 'Standby generator yard', x: 5, y: 39, clear: 2 },
    { buildingId: 'htx-burger', label: 'Wattaburger', x: 6, y: 58, clear: 2 },
    { buildingId: 'htx-bridge', label: 'Houston Avenue north abutment', x: 129, y: 45 },
    { buildingId: 'htx-bridge', label: 'Houston Avenue south abutment', x: 129, y: 56.5 },
    { buildingId: 'htx-cans', label: 'Beer Can House', x: 82, y: 88 },
    { buildingId: 'htx-flyover', label: 'West Loop flyover', x: 32, y: 153 },
    { buildingId: 'htx-magic', label: 'Magic Island', x: 63, y: 161 },
    { buildingId: 'htx-heritage', label: 'Heritage Plaza', x: 143, y: 111 },
    { buildingId: 'htx-chase', label: 'JPMorgan Chase Tower', x: 170, y: 101 },
    { buildingId: 'htx-pennzoil', label: 'Pennzoil Place north', x: 149, y: 102 },
    { buildingId: 'htx-pennzoil', label: 'Pennzoil Place south', x: 155, y: 109 },
    { buildingId: 'htx-hotel', label: '801 St. Joseph Parkway', x: 170, y: 137, view: 4 },
    { buildingId: 'htx-medical', label: 'Texas Medical Center', x: 85, y: 198 },
    { buildingId: 'htx-stadium', label: 'NRG Stadium', x: 86, y: 241, clear: 2 },
    { buildingId: 'htx-astrodome', label: 'Astrodome', x: 107, y: 242, clear: 3, view: 6 },
  ],
  cores: [{ x: 174, y: 119, r: 33 }, { x: 19, y: 143, r: 16 }, { x: 96, y: 206, r: 11 }],
  shortBlocks: true, tightLots: true,
  composition: {
    minDistinctVariants: 10, maxVariantShare: .19, maxFamilyShare: .4, placementAttempts: 8,
    bands: [{ minFloors: 12, maxFloors: 64, forbid: true }],
  },
  frontages: [
    { x: 137, y: 83, w: 85, d: 74, limit: 22, types: ['hotel-podium','market-apartments','walkup-block','storefront'] },
    { x: 0, y: 12, w: 68, d: 47, limit: 8, types: ['storefront','auto-repair-shop','ranch','corner-shop'] },
    { x: 204, y: 200, w: 109, d: 80, limit: 14, types: ['cottage','ranch','corner-shop','contractor-workshop'] },
    { x: 38, y: 0, w: 110, d: 53, limit: 22, types: ['rowhouse-unit','cottage','corner-shop','ranch'] },
    { x: 151, y: 0, w: 150, d: 72, limit: 24, types: ['cottage','ranch','storefront','rowhouse-unit'] },
    { x: 26, y: 109, w: 110, d: 80, limit: 26, types: ['bakery-walkup','market-apartments','rowhouse-unit','brick-brewpub'] },
    { x: 220, y: 84, w: 100, d: 121, limit: 18, types: ['steel-warehouse','freight-transfer-depot','contractor-workshop','auto-repair-shop','storefront'] },
    { x: 148, y: 176, w: 87, d: 84, limit: 19, types: ['rowhouse-unit','corner-shop','ranch','cottage'] },
    { x: 0, y: 178, w: 80, d: 99, limit: 14, types: ['ranch','cottage','storefront'] },
  ],
  fillCount: 154, dollarTarget: 16500, timeLimit: 330, block: { w: 27, d: 26 },
  fitTerrain(town) {
    // Special roof silhouettes occupy the whole deck. Remove the default
    // equipment here so the collision model agrees even without site art.
    const custom = new Set(['htx-astrodome','htx-stadium','htx-magic','htx-pennzoil','htx-heritage',
      'htx-burger','htx-yard','htx-bridge','htx-cans']);
    for (const b of town.buildings) if (custom.has(b.archetypeId)) b.rooftop = [];
    gradeTown(town, plain, plain);
    dressSite('gn-4699066', town);
  },
};
