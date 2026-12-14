import type { CityPlan } from '../cityPlan';
import { gradeTown, smooth } from '../grading';
import { sidewalkProp } from './sidewalkProp';
import { dressSite } from './siteArt';

// Each set of avenues descends between nearly level cross streets. The last
// descent runs out before the rail yard, whose rails and quay share a datum.
function lakeAvenue(_x: number, y: number) {
  return 7.4 * smooth((31 - y) / 16) + 6.7 * smooth((53 - y) / 16) +
    3.6 * smooth((72 - y) / 13) + 2.4 * smooth((9 - y) / 9);
}

export const DULUTH: CityPlan = {
  id: 'duluth', name: 'Duluth', width: 122, depth: 166,
  land: [
    // Western slip, Canal Park with its north breakwater and the Lakewalk.
    [[0,0],[122,0],[122,59],[107,63],[96,74],[88,79],[83,96],[81,102],
      [112,102],[112,106],[43,106],[43,82],[32,82],[32,110],[0,110]],
    // Minnesota Point. Keep the channel open at both ends.
    [[48,132],[114,132],[114,136],[78,136],[82,166],[49,166],[45,151]],
  ],
  streets: [
    { axis: 'y', at: 62, from: 0, to: 166, roadClass: 'commercial' },
    { axis: 'y', at: 12, from: 0, to: 103, roadClass: 'service' },
    { axis: 'y', at: 35, from: 0, to: 77 },
    { axis: 'y', at: 87, from: 0, to: 77 },
    { axis: 'y', at: 112, from: 0, to: 56 },
    { axis: 'x', at: 14, from: 0, to: 122, offsets: [0, -1.2, -.4, 0] },
    { axis: 'x', at: 34, from: 0, to: 122 },
    { axis: 'x', at: 56, from: 0, to: 122, roadClass: 'commercial' },
    { axis: 'x', at: 77, from: 0, to: 87, roadClass: 'service' },
    { axis: 'x', at: 98, from: 48, to: 79 },
    { axis: 'x', at: 149, from: 51, to: 75 },
  ],
  rails: [{
    name: 'Harbor switching lead', axis: 'y', at: 21, from: 72, to: 107,
    consists: [{ at: 82, cars: ['boxcar', 'boxcar', 'freight-locomotive'] }],
  }],
  props: [
    { assetId: 'pier-crane', x: 29, y: 88 }, { assetId: 'pier-crane', x: 29, y: 101 },
    ...[84, 94, 106].map(y => ({ assetId: 'mooring-bollard', x: 31.25, y })),
    ...[86, 93, 103].map(y => ({ assetId: 'mooring-bollard', x: 43.75, y })),
  ],
  parks: [
    { name: 'Switch yard', x: 15, y: 80, w: 17, d: 30, cover: 'gravel' },
    { name: 'Lakewalk', x: 91, y: 59, w: 12, d: 7, trees: 5 },
    { name: 'Canal overlook', x: 67, y: 101, w: 13, d: 5, trees: 3 },
    { name: 'South pier', x: 49, y: 132, w: 26, d: 5, cover: 'gravel' },
    { name: 'Park Point beach', x: 75, y: 140, w: 4, d: 26, cover: 'sand' },
  ],
  landmarks: [
    { buildingId: 'duluth-market', label: 'DeWitt-Seitz Marketplace', x: 49, y: 85, view: 2 },
    { buildingId: 'duluth-central', label: 'Old Central', x: 68, y: 23.5 },
  ],
  frontages: [
    { x: 0, y: 80, w: 18, d: 29, limit: 3, types: ['warehouse', 'steel-warehouse'] },
    { x: 43, y: 78, w: 41, d: 21, limit: 6, types: ['rivertown', 'corner-shop', 'storefront'] },
    { x: 0, y: 48, w: 122, d: 29, limit: 13, types: ['rivertown', 'storefront', 'corner-shop', 'telephone-exchange'] },
    { x: 45, y: 137, w: 35, d: 29, limit: 6, types: ['cottage', 'porch-house'] },
    { x: 0, y: 0, w: 122, d: 48, limit: 24, types: ['porch-house', 'cottage', 'colonial', 'walkup'] },
  ],
  cores: [{ x: 62, y: 56, r: 30 }],
  commandPost: [42, 42],
  fillCount: 22, shortBlocks: true, block: { w: 25, d: 22 },
  timeLimit: 195, dollarTarget: 4500,
  fitTerrain(town) {
    town.pavedWalks = true;
    gradeTown(town, (x, y) => lakeAvenue(x, y) + smooth((56-y)/38) *
      (1.65 * Math.cos(x/6) * Math.sin(y/9) + 3 * smooth((14-y)/12)), lakeAvenue, false, undefined, true);
    const add = (asset: string, x: number, y: number) => {
      if (town.props.length < 300 && !town.buildings.some(b => x > b.x-1 && x < b.x+b.w*b.cellSize+1 &&
        y > b.y-1 && y < b.y+b.d*b.cellSize+1)) sidewalkProp(town, asset, x, y);
    };
    for (const x of [31.8, 58.4, 90.2]) {
      for (let y = 7; y < 59; y += 6.5) add('mature-tree', x, y);
    }
    // The three hipped crowns have no flat deck for an equipment package.
    const central = town.buildings.find(b => b.archetypeId === 'duluth-central');
    if (central) central.rooftop = central.rooftop.filter(f => f.floor < 3);
    for (const y of [83, 91, 99, 105]) for (const x of [15, 17, 25, 27]) {
      add('pallet-stack', x, y);
    }
    for (const x of [48, 52, 68, 76]) for(const y of [94, 138, 143, 153, 161]) {
      add('mature-tree', x, y);
    }
    for (const x of [69, 73, 77, 81, 85, 89, 93]) add('light', x, 103.18);
    for (const y of [2, 6, 29, 38, 51, 60]) {
      for (let x=3; x<119; x+=5.65) add('mature-tree', x, y);
    }
    town.spawnX = 62;
    town.spawnY = 14;
    town.spawnHeading = Math.PI / 2;
    dressSite('gn-5024719', town);
  },
};
