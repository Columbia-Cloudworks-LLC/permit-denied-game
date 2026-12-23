import { initializeCore } from '../../structure/coreCollapse';
import { dressSite } from './siteArt';
import { roofScreens } from '../../render/cityRoofs';
import { sidewalkProp } from './sidewalkProp';
import { gradeTown, smooth } from '../grading';
import { soundFront, soundWall } from '../../render/seattle';
import type { CityPlan } from '../cityPlan';

/**
 * Downtown Seattle in miniature, north at the top of the plan. Elliott Bay is the west side and
 * the east edge is the freeway (x = 162); Lake Washington is off the map. Alaskan Way (x = 32)
 * runs along the seawall, and four finger piers reach into the bay where the cross streets at
 * y = 104, 134, 164 and 194 run out onto them: the aquarium, the Great Wheel, Pier 54 and Colman
 * Dock. Each pier carries its street along the south side and its shed along the north, and a
 * ferry lies moored against the south side of the first three, across the slip from the next
 * pier down. Seattle Center is the open superblock in the north (x = 84..136, y = 14..44), and
 * the monorail runs from it down the middle of 5th Avenue (x = 110) to Pike Street.
 * A low shelf carries the piers and Alaskan Way. First and Third each
 * occupy a bench above it. The regraded north end falls to the Center.
 */
function street(x: number, y: number) {
  const lift = (lo: number, hi: number) => smooth((x - lo) / (hi - lo));
  const north = smooth((y - 41) / 56);
  const square = 1 - .55 * smooth((y - 167) / 25);
  const slope = 4.8 * lift(35, 55) + 4.3 * lift(61, 81) + 3 * lift(87, 107);
  const crown = (2.7 + 3.2 * smooth((y - 75) / 50)) * lift(114, 133) + 2 * lift(139, 159);
  return (slope * (.55 + .45 * north) * square + crown) *
    (1 - smooth((x - 83) / 23) * (1 - north) * (1 - lift(128, 153)));
}
const PIER = { west: 6, east: 27, north: 10, south: 4 } as const;
const pier = (street: number) => [[PIER.west, street - PIER.north], [PIER.east, street - PIER.north], [PIER.east, street + PIER.south], [PIER.west, street + PIER.south]] as const;
/** A ferry tied up along the south side of the pier on `street`, its rail just over the pier's edge. */
const berth = (street: number, name: string) => ({ name, axis: 'x' as const, x: 15.5, y: street + PIER.south + 1.2 });

export const SEATTLE: CityPlan = {
  standardJob: {
    destinationId: 'gn-5809844', title: 'Return to Sender',
    objective: 'Drop Safeco Plaza. Spare the Space Needle.',
  },
  id: 'seattle',
  name: 'Seattle',
  spawn: { x: 19, y: 134, heading: 0 },
  width: 176,
  depth: 216,
  land: [
    // The mainland behind the seawall
    [[26, 0], [176, 0], [176, 216], [26, 216]],
    // Pier 59, Pier 57, Pier 54 and Colman Dock
    pier(104), pier(134), pier(164), pier(194),
  ],
  water: [
    // The International Fountain's basin
    [[120, 32], [125, 32], [127, 34], [127, 37], [125, 39], [120, 39], [118, 37], [118, 34]],
  ],
  fountains: [
    { x0: 120.5, y0: 35.5, x1: 124.5, y1: 35.5, jets: 5, height: 4.5 },
  ],
  streets: [
    // Alaskan Way, along the seawall
    { axis: 'y', at: 32, from: 14, to: 216, roadClass: 'commercial' },
    // 1st and 3rd Avenues
    { axis: 'y', at: 58, from: 0, to: 216 },
    { axis: 'y', at: 84, from: 0, to: 216 },
    // 5th Avenue, under the monorail from Denny Way south
    { axis: 'y', at: 110, from: 44, to: 216, roadClass: 'arterial' },
    // 7th Avenue
    { axis: 'y', at: 136, from: 0, to: 216 },
    // Western distribution spur, parallel to the lower waterfront.
    { axis: 'y', at: 46, from: 14, to: 74, roadClass: 'service' },
    // The freeway
    { axis: 'y', at: 162, from: 0, to: 216, roadClass: 'arterial' },
    // Mercer Street and Denny Way, either side of Seattle Center
    { axis: 'x', at: 14, from: 32, to: 176 },
    { axis: 'x', at: 44, from: 32, to: 176, roadClass: 'commercial' },
    // Bell Street
    { axis: 'x', at: 74, from: 32, to: 176, offsets: [-1.3, -.7] },
    // Out onto Pier 59
    { axis: 'x', at: 104, from: 8, to: 176 },
    // Pike Street, out onto Pier 57
    { axis: 'x', at: 134, from: 8, to: 176 },
    // Madison Street, out onto Pier 54
    { axis: 'x', at: 164, from: 8, to: 176 },
    // Yesler Way, out onto Colman Dock
    { axis: 'x', at: 194, from: 8, to: 176 },
  ],
  monorails: [
    {
      name: 'Seattle Center Monorail', axis: 'y', at: 110,
      pylons: [33, 38.5, 49.5, 59, 68.5, 79.5, 89, 98.5, 109.5, 119, 128.5, 139.5],
      train: { at: 80.5, cars: 4 },
    },
  ],
  ferries: [berth(104, 'Pier 59 ferry'), berth(134, 'Pier 57 ferry'), berth(164, 'Pier 54 ferry')],
  parks: [
    // Keep a low foreground southeast of the domes and the Mercer signals.
    { name: 'Seventh Avenue plaza', x: 114, y: 108, w: 18, d: 21, trees: 6, tree: 'pine' },
    { name: 'Denny greenway', x: 140, y: 108, w: 17, d: 22, trees: 7, tree: 'pine' },
    { name: 'Mercer verge', x: 140, y: 24, w: 18, d: 15, trees: 5, tree: 'pine' },
    { name: 'Seattle Center', x: 113.5, y: 29.5, w: 20.5, d: 11.5, trees: 10 },
    { name: 'Center House Lawn', x: 86.5, y: 16.5, w: 9, d: 14, trees: 6 },
    { name: 'Victor Steinbrueck Park', x: 36, y: 110, w: 16, d: 11, trees: 7 },
    { name: 'Hillclimb Promenade', x: 36, y: 121, w: 18, d: 5, cover: 'gravel' },
    { name: 'Occidental Square', x: 74, y: 198, w: 8, d: 12, trees: 6 },
  ],
  landmarks: [
    { buildingId: 'saucer-needle-tower', label: 'Space Needle', x: 98, y: 19, clear: 4, view: 5 },
    { buildingId: 'smith-pyramid-tower', label: 'Smith Tower', x: 61, y: 197 },
    { buildingId: 'public-market-arcade', label: 'Pike Place Market', x: 44.75, y: 126.8 },
    { buildingId: 'market-hillclimb', label: 'Lower Market', x: 35.5, y: 126.8 },
    { buildingId: 'waterfront-great-wheel', label: 'Seattle Great Wheel', x: 8, y: 124.4 },
    { buildingId: 'science-center-arches', label: 'Pacific Science Center', x: 88, y: 33, clear: 2 },
    { buildingId: 'garden-glasshouse', label: 'Garden and Glass', x: 112.5, y: 22 },
    { buildingId: 'colman-ferry-terminal', label: 'Colman Dock', x: 8.5, y: 184.4 },
    { buildingId: 'aquarium-pier-shed', label: 'Seattle Aquarium', x: 8, y: 94.4 },
    { buildingId: 'curiosity-pier-shed', label: 'Pier 54', x: 9, y: 154.4 },
    // Second and Yesler. Three independently supported decks widen uphill.
    { buildingId: 'sea-bow', label: 'Sinking Ship bow', x: 64, y: 186 },
    { buildingId: 'sea-mid', label: 'Sinking Ship midships', x: 68, y: 183.7 },
    { buildingId: 'sea-stern', label: 'Sinking Ship stern', x: 72, y: 181.4 },
    { buildingId: 'sea-store', label: 'First Avenue shops', x: 64, y: 170 },
    { buildingId: 'sea-court', label: 'King County Courthouse', x: 89, y: 170 },
    { buildingId: 'sea-county', label: 'County Administration', x: 92, y: 181 },
    { buildingId: 'sea-box', label: 'Safeco Plaza', x: 91, y: 144, clear: 2, view: 15 },
    { buildingId: 'sea-tee', label: 'Rainier Tower', x: 118, y: 141 },
    // Stagger the three glasshouses to give each its own blade approach.
    { buildingId: 'sea-office', label: 'Day One', x: 117, y: 84, clear: 2, view: 13 },
    { buildingId: 'sea-sphere', label: 'West Sphere', x: 115, y: 95 },
    { buildingId: 'sea-sphere', label: 'Center Sphere', x: 120.5, y: 94 },
    { buildingId: 'sea-sphere', label: 'East Sphere', x: 126, y: 95 },
    // Two runs of three signal islands with the work zone between them.
    ...[114, 120, 126, 141, 147, 153].map(x => ({ buildingId: 'sea-signal', label: 'Mercer signal', x, y: 7 })),
    ...[141, 147, 153].map(x => ({ buildingId: 'sea-barrier', label: 'Mercer detour', x, y: 18 })),
  ],
  cores: [
    // The retail and financial core, from Pike Street to Madison
    { x: 100, y: 150, r: 36 },
    // Pioneer Square
    { x: 72, y: 196, r: 10 },
  ],
  // Retain the view back across Pike. Loading fronts give way to a
  // smaller-grained masonry district on the approach to Smith Tower.
  frontages: [
    { x: 85, y: 65, w: 75, d: 135, limit: 13, types: ["residence-tower", "needle-office", "crown-apartments"] },
    { x: 34, y: 133, w: 27, d: 59, limit: 6, types: ['corner-shop', 'brick-brewpub', 'storefront'] },
    { x: 60, y: 104, w: 23, d: 56, limit: 9, types: ['bakery-walkup', 'laundry-lofts', 'walkup-block'] },
    { x: 60, y: 175, w: 58, d: 41, limit: 6, types: ['rivertown', 'bakery-walkup', 'market-apartments'] },
  ],
  shortBlocks: true,
  fillCount: 57,
  fitTerrain(town) {
    town.pavedWalks = true;
    gradeTown(town, (x, y) => Math.max(0, street(x, y) + smooth((x - 36) / 28) * (
      1.3 * Math.sin(x / 12) * Math.sin(y / 11) + 5 * smooth((33 - y) / 33) * smooth((82 - x) / 18)
    )), street, false, undefined, true);
    town.placeGround = soundFront;
    // Plane-tree rhythm on First and Third. Skip every drive and doorway.
    for (const x of [54.58, 80.58, 87.42]) {
      for (let y=52; y<214; y+=7.5) sidewalkProp(town, 'mature-tree', x, y);
    }
    roofScreens(town, 'sound');
    for (const b of town.buildings) {
      b.placeWall = soundWall;
      // Linked glazing ribs, deck edges and cabinet anchor rails come down
      // as units. Bear on the actual perimeter cells, including the street side.
      if (!['sea-sphere','sea-signal','sea-barrier','sea-bow','sea-mid','sea-stern'].includes(b.archetypeId)) continue;
      // The glass curtain wall supports a steel compression ring. Flat metal
      // decks receive the dome renderer, while glass panels render individually.
      if (b.archetypeId === "sea-sphere") for (const panel of b.roofs) panel.material = "metal";
      const supports = b.cells.filter(c => !c.floor && (!c.gx || !c.gy || c.gx === b.w-1 || c.gy === b.d-1))
        .map(c => ({ x: c.gx, y: c.gy, weight: 1 }));
      initializeCore(b, { supports, capacityThreshold: .84, warningDuration: .55, duration: b.floors === 1 ? .85 : 2.3 });
    }
    dressSite('gn-5809844', town);
  },
  dollarTarget: 9000,
  timeLimit: 140,
  block: { w: 26, d: 30 },
};
