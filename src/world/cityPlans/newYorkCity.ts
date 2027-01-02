import { staticTrim } from '../../render/staticTrim';
import { dressSite } from './siteArt';
import { roofScreens } from '../../render/cityRoofs';
import type { CityPlan } from '../cityPlan';
import { gradeTown, smooth } from '../grading';
import { sidewalkProp } from './sidewalkProp';
import { manhattanGround, manhattanWall } from '../../render/boulevards';

// The park and the island's long ridge rise above the two rivers. Lower
// Manhattan eases back to tide level before the playable harbor connector.
function island(x: number, y: number) {
  const edge = Math.min(x - 22, 145 - x);
  const ridge = .7 + 1.48 * smooth((220 - y) / 184);
  const lake = Math.hypot((x - 78) / 11, (y - 59) / 9);
  if (x > 165) return 1.6 * smooth((x - 170) / 27) * smooth((y - 107) / 47);
  return ridge * smooth(edge / 35) * smooth((244 - y) / 37) * smooth((lake - 1) / 2);
}

function parkland(x: number, y: number) {
  const crown = (cx: number, cy: number, r: number) => smooth(1 - Math.hypot(x - cx, y - cy) / r);
  return island(x, y) + 2.5 * crown(79, 46, 7) + 1.5 * crown(86, 74, 6) + 1.1 * crown(72, 81, 7);
}

/**
 * Manhattan in miniature, north at the top of the plan. The island runs off the north edge;
 * the Hudson is west, the East River east, and the harbour south with Liberty Island off the
 * Battery. Avenues run north-south at x = 30, 62, 94, 126; cross streets every 30 units.
 * Central Park takes the middle blocks of the upper island, Midtown and the Financial
 * District are the two cores. Across the East River a compressed waterfront
 * runs south to the Brooklyn Bridge and the Heights.
 */
export const NEW_YORK_CITY: CityPlan = {
  standardJob: {
    destinationId: 'gn-5128581', title: 'Special Permit Expired',
    objective: 'They wouldn’t open my bid. Strip the Flatiron sheds, drop the Garden and topple 432 Park.',
  },
  id: 'new-york-city',
  name: 'New York City',
  width: 226,
  depth: 306,
  spawn: { x: 62, y: 177, heading: 0 },
  land: [
    // Manhattan
    [[22, 0], [145, 0], [145, 212], [122, 242], [100, 258], [78, 262], [56, 256], [30, 238], [22, 214]],
    // The East River narrows under the bridges. The southern shore turns
    // toward the harbor below the Heights.
    [[181, 106], [226, 98], [226, 306], [162, 306], [154, 270], [161, 234],
     [175, 204], [177, 186], [169, 163], [179, 144]],
    // Hudson finger piers. Public access down the wide middle deck,
    // smaller flanking decks for the riverside promenade.
    [[7, 94], [23, 94], [23, 106], [7, 106]],
    [[10, 119], [23, 119], [23, 125], [10, 125]],
    [[6, 140], [23, 140], [23, 147], [6, 147]],
    [[8, 186], [23, 186], [23, 194], [8, 194]],
    // Harbour causeway down to Liberty Island
    [[59, 254], [65, 254], [65, 287], [59, 287]],
    [[38, 281], [65, 281], [65, 287], [38, 287]],
    // Liberty Island
    [[20, 271], [36, 271], [41, 276], [41, 292], [36, 297], [20, 297], [15, 292], [15, 276]],
  ],
  water: [
    // The Lake in Central Park
    [[70, 55], [75, 51], [82, 51], [87, 56], [86, 62], [80, 66], [73, 65], [69, 60]],
  ],
  streets: [
    // Avenues
    { axis: 'y', at: 30, from: 0, to: 220 },
    { axis: 'y', at: 62, from: 0, to: 284 },
    { axis: 'y', at: 94, from: 0, to: 246 },
    { axis: 'y', at: 126, from: 0, to: 220 },
    { axis: 'y', at: 141, from: 40, to: 190, roadClass: 'commercial' },
    // Cross streets; the park interrupts 70
    { axis: 'x', at: 10, from: 30, to: 126 },
    { axis: 'x', at: 40, from: 30, to: 141 },
    { axis: 'x', at: 70, from: 30, to: 62 },
    { axis: 'x', at: 70, from: 94, to: 126 },
    { axis: 'x', at: 100, from: 12, to: 141 },
    // Midtown crossing and the Brooklyn Bridge from Civic Center.
    { axis: 'x', at: 130, from: 30, to: 226 },
    { axis: 'y', at: 189, from: 130, to: 280 },
    { axis: 'y', at: 217, from: 130, to: 280 },
    { axis: 'x', at: 160, from: 189, to: 217 },
    { axis: 'x', at: 190, from: 189, to: 217 },
    { axis: 'x', at: 250, from: 161, to: 217 },
    { axis: 'x', at: 280, from: 165, to: 217 },
    // Hudson crossing
    { axis: 'x', at: 160, from: 0, to: 141 },
    { axis: 'x', at: 190, from: 13, to: 141 },
    { axis: 'x', at: 220, from: 30, to: 217 },
    { axis: 'x', at: 246, from: 62, to: 94 },
    // Shorter service streets toward the old tip. Broadway's deviation
    // survives as a bend in the blocks south of the tower cluster.
    { axis: 'x', at: 233, from: 47, to: 62, offsets: [1.3, -.4], roadClass: 'service' },
    { axis: 'y', at: 47, from: 220, to: 233, roadClass: 'service' },
    // Liberty Island landing
    { axis: 'x', at: 284, from: 40, to: 62 },
  ],
  parks: [
    { name: 'Central Park', x: 64, y: 42, w: 28, d: 56, trees: 70 },
    { name: 'Hudson River Park', x: 22, y: 73, w: 5, d: 142, cover: 'gravel' },
    { name: 'Pier lawn', x: 8, y: 140, w: 12, d: 7, trees: 3 },
    { name: 'World Trade Center plaza', x: 38, y: 202, w: 11, d: 8, cover: 'gravel' },
    { name: 'Brooklyn Bridge Park', x: 166, y: 227, w: 4, d: 19, trees: 6 },
    { name: 'Brooklyn Heights', x: 174, y: 255, w: 10, d: 18, trees: 8 },
    { name: 'Battery Park', x: 66, y: 248.5, w: 26, d: 9, trees: 8 },
  ],
  landmarks: [
    { buildingId: 'nyc-432-park', label: '432 Park Avenue', x: 106, y: 104, clear: 2 },
    { buildingId: 'nyc-garden', label: 'Madison Square Garden', x: 38, y: 133.7, clear: 1 },
    // Penn has its own street entrance so a careful pass can spare it.
    { buildingId: 'nyc-penn', label: 'Penn Station', x: 40, y: 152 },
    { buildingId: 'empire-state-tower', label: 'Empire State Tower', x: 72.3, y: 132.4 },
    { buildingId: 'chrysler-spire-tower', label: 'Chrysler Spire Tower', x: 112, y: 118.2 },
    { buildingId: 'nyc-grand-central', label: 'Grand Central Terminal', x: 98, y: 117 },
    { buildingId: 'nyc-pearl', label: '375 Pearl Street', x: 108, y: 207 },
    { buildingId: 'nyc-rays', label: 'Ray’s Candy Store', x: 115, y: 177, clear: 1 },
    { buildingId: 'one-world-tower', label: 'One World Tower', x: 40, y: 192.4 },
    { buildingId: 'flatiron-wedge', label: 'Flatiron Wedge', x: 72.8, y: 166 },
    // Three independent six-bay runs. Leave room for a pass parallel to the facade.
    { buildingId: 'nyc-shed', label: 'West Shed', x: 66.2, y: 176.5 },
    { buildingId: 'nyc-shed', label: 'Heritage Shed', x: 74.5, y: 176.5 },
    { buildingId: 'nyc-shed', label: 'East Shed', x: 82.8, y: 176.5 },
    { buildingId: 'nyc-bqe', label: 'BQE Triple Cantilever', x: 171, y: 229 },
    { buildingId: 'nyc-promenade', label: 'Brooklyn Heights Promenade', x: 179, y: 229 },
    { buildingId: 'liberty-statue', label: 'Statue of Liberty', x: 24, y: 280 },
  ],
  cores: [
    { x: 78, y: 138, r: 34 },
    { x: 62, y: 205, r: 18 },
  ],
  frontages: [
    { x: 185, y: 195, w: 40, d: 100, limit: 11, types: ['rowhouse-unit', 'walkup-block', 'bakery-walkup'] },
    { x: 175, y: 120, w: 50, d: 75, limit: 8, types: ['laundry-lofts', 'brick-brewpub', 'market-apartments'] },
    { x: 31, y: 8, w: 29, d: 82, limit: 6, types: ['rowhouse-unit', 'walkup-block', 'bakery-walkup'] },
    { x: 31, y: 158, w: 30, d: 31, limit: 3, types: ['laundry-lofts', 'corner-shop', 'walkup-block'] },
  ],
  fillCount: 69,
  fitTerrain(town) {
    gradeTown(town, parkland, island);
    // Service courts and plazas fill the residual ground between
    // avenue fronts. Keep parcel, drive, curb and road paint above them.
    for (const x of [33, 65, 97]) for (let y = 13; y < 220; y += 30) {
      if (x === 65 && y >= 43 && y < 103) continue;
      town.ground.unshift({ x, y, w: 26, d: 24, heading: 0, cover: 'concrete', seed: x * 17 + y, z: 0 });
    }
    for (const x of [33, 59, 97, 123]) {
      for (let y = 16; y < 217; y += 12) sidewalkProp(town, 'mature-tree', x, y);
    }
    town.placeGround = manhattanGround;
    roofScreens(town, 'manhattan');
    for (const b of town.buildings) b.placeWall = staticTrim(manhattanWall);
    dressSite('gn-5128581', town);
    for (let y = 79; y <= 212; y += 6) sidewalkProp(town, 'mature-tree', 26, y);
    for (const [x, y] of [[8, 95], [8, 105], [11, 120], [11, 124], [7, 141], [7, 146], [9, 187], [9, 193]]) {
      sidewalkProp(town, 'mooring-bollard', x, y);
    }
    for (const x of [38.8, 48.2]) for (const y of [203, 206, 209]) sidewalkProp(town, 'mature-tree', x, y);
  },
  dollarTarget: 16000,
  timeLimit: 240,
  block: { w: 32, d: 30 },
};
