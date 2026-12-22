import type { CityPlan } from '../cityPlan';
import { gradeTown, smooth } from '../grading';
import { sidewalkProp } from './sidewalkProp';
import { dressSite } from './siteArt';

// Unroll the north side of the harbour, retaining the break between
// the low Water Street shelf, the wood-built slope and Military Road.
function streets(x: number, y: number) {
  const water = 2.45 * smooth((74 - y) / 14);
  const gower = 5.55 * smooth((56 - y) / 16);
  const military = 5.4 * smooth((37 - y) / 17);
  const crown = 3 * smooth((15 - y) / 16);
  const city = water + gower + military + crown;
  const summit = 9.6 + 11.2 * smooth((99 - y) / 33) + 2.8 * smooth((49 - y) / 20);
  const climb = smooth((x - 91) / 35) * smooth((100 - y) / 35);
  return city + (summit - city) * climb;
}

function land(x: number, y: number) {
  // Opposite shore backed by the Southside Hills. On the north side
  // the road takes the easier inland rise to the head of the Narrows.
  const south = smooth((y - 109 - 7 * Math.sin((x - 40) / 26)) / 25);
  const rock = Math.sin(x / 3.7 + y / 7) + .65 * Math.cos(y / 2.4 - x / 5);
  if (y > 100) return (13.3 + 2 * rock) * south;
  const head = smooth((x - 91) / 21);
  const ridge = 4.8 * smooth((49 - y) / 24) + 1.7 * rock;
  const basin = .9 * Math.cos(x / 12) * Math.sin(y / 9) * smooth((72 - y) / 24);
  return Math.max(0, streets(x, y) + head * ridge + basin);
}

export const ST_JOHNS: CityPlan = {
  id: 'st-johns',
  name: "St. John's",
  width: 154,
  depth: 136,
  land: [
    [[0,0],[154,0],[154,82],[150,85],[147,93],[138,94],[135,90],[131,90],
      [127,93],[118,86],[113,87],[107,83],[102,81],[98,85],[0,85]],
    [[68,84],[75,84],[75,103],[68,103]],
    [[0,106],[22,112],[50,117],[77,117],[93,111],[104,111],[118,104],
      [125,106],[137,104],[143,112],[154,115],[154,136],[0,136]],
  ],
  ground: ['scrub','grass','grass','scrub'],
  streets: [
    { axis: 'x', at: 77, from: 0, to: 94 }, // Harbour Drive
    { axis: 'x', at: 58, from: 0, to: 94, roadClass: 'commercial' }, // Water
    { axis: 'x', at: 39, from: 0, to: 94 }, // Gower
    { axis: 'x', at: 18, from: 0, to: 123, roadClass: 'commercial' }, // Military
    { axis: 'y', at: 15, from: 0, to: 39 },
    { axis: 'y', at: 44, from: 0, to: 77 },
    { axis: 'y', at: 72, from: 18, to: 77 },
    { axis: 'y', at: 94, from: 0, to: 77 },
    { axis: 'x', at: 39, from: 94, to: 121, offsets: [-2.4,-2.8] },
    { axis: 'y', at: 121, from: 39, to: 67, offsets: [-2.8,-2.2] },
    { axis: 'x', at: 67, from: 121, to: 140, roadClass: 'service' },
    { axis: 'x', at: 77, from: 94, to: 113, roadClass: 'service', offsets: [-1.3] },
  ],
  parks: [
    { name: 'Bannerman Park', x: 19, y: 1, w: 21, d: 13, trees: 15 },
    { name: 'Government House garden', x: 75, y: 3, w: 14, d: 11, trees: 8 },
    { name: 'Harbourside Park', x: 47, y: 80, w: 13, d: 5, trees: 4 },
    { name: 'The Battery', x: 99, y: 62, w: 7, d: 4, cover: 'talus' },
    { name: 'Signal Hill', x: 121, y: 8, w: 29, d: 24, cover: 'scrub' },
    { name: 'North Head', x: 118, y: 71, w: 28, d: 12, cover: 'talus' },
    { name: 'Summit approach', x: 125, y: 42, w: 17, d: 9, cover: 'gravel' },
    { name: 'Southside Hills', x: 23, y: 123, w: 63, d: 13, trees: 23 },
  ],
  landmarks: [
    { buildingId: 'nl-government-house', label: 'Government House', x: 54, y: 4, clear: 2 },
    { buildingId: 'cabot-tower', label: 'Cabot Tower', x: 128, y: 56, clear: 4 },
    { buildingId: 'southcott-row', label: 'Gower Street', x: 49, y: 29.5 },
    { buildingId: 'southcott-row', label: 'Devon Row', x: 21, y: 29.5 },
    { buildingId: 'gower-terrace', label: 'Pilot Terrace', x: 1.5, y: 30.4 },
    { buildingId: 'gower-terrace', label: 'Cochrane Terrace', x: 77, y: 30.4 },
    { buildingId: 'gower-terrace', label: 'Ordnance Terrace', x: 75.9, y: 49.3 },
    { buildingId: 'southcott-row', label: 'Duckworth Street', x: 48.8, y: 48.35 },
    { buildingId: 'southcott-row', label: 'Prescott Row', x: 21.4, y: 48.35 },
    { buildingId: 'gower-terrace', label: 'The Battery', x: 99.5, y: 67 },
    { buildingId: 'gower-terrace', label: 'Military Road', x: 1.5, y: 8.75 },
  ],
  props: [
    { assetId: 'pier-crane', x: 73.4, y: 98 },
    { assetId: 'pier-crane', x: 23, y: 82.8 },
    ...[8,17,29,40,65,80,92].map(x => ({ assetId: 'mooring-bollard', x, y: 84.3 })),
  ],
  ferries: [
    { name: 'Supply berth', axis: 'x', x: 34, y: 86.2 },
    { name: 'Pier 17', axis: 'y', x: 66.8, y: 94 },
  ],
  cores: [{ x: 45, y: 57, r: 30 }],
  frontages: [
    { x: 0, y: 60, w: 94, d: 16, limit: 8, types: ['steel-warehouse','mansion-service','detached-garage'] },
    { x: 0, y: 41, w: 94, d: 17, limit: 11, types: ['rivertown','corner-shop','storefront'] },
    { x: 95, y: 52, w: 19, d: 25, limit: 4, types: ['cottage','walkup'] },
    { x: 0, y: 1, w: 117, d: 40, limit: 25, types: ['storefront','cottage','walkup','colonial'] },
  ],
  shortBlocks: true,
  tightLots: true,
  fillCount: 7,
  block: { w: 27, d: 20 },
  dollarTarget: 5600,
  timeLimit: 110,
  fitTerrain(town) {
    town.pavedWalks = true;
    town.spawnX = 31;
    town.spawnY = 77;
    town.spawnHeading = 0;
    gradeTown(town, land, streets, false, undefined, true);
    const add = (type: string, x: number, y: number) => {
      if (town.props.length < 240) sidewalkProp(town, type, x, y);
    };
    // Preserve reserve lanes for the crane and the longitudinal berth.
    for (const x of [14,26,38,62,77,88]) {
      add('crate-stack', x, 81.4);
      add('pallet-stack', x+.4, 82.9);
    }
    for (const y of [87,89,91,93]) add('crate-stack', 73.2, y);
    for (const x of [11,27,49,66,90]) add('light', x, 74.5);
    for (const x of [18,29,35,48,58,77,86]) {
      add('pine', x, 23.5);
      add('pine-sapling', x+1.4, 22.8);
      add('mature-tree', x, 43);
    }
    dressSite('gn-6324733', town);
  },
};
