import type { CityPlan, CityPlanStreet, PlanPoint } from '../cityPlan';
import { galenaPerimeter } from '../../render/galenaPerimeter';
import { sidewalkProp } from './sidewalkProp';
import { gradeTown, smooth } from '../grading';

// North up. US 20 descends from the northwest, wraps the west side as
// Spring Street and crosses below Main. Field Street enters from the east.
const streets: CityPlanStreet[] = [];
function street(axis: 'x' | 'y', at: number, from: number, to: number,
  roadClass: CityPlanStreet['roadClass'] = 'residential', ...offsets: number[]) {
  streets.push({ axis, at, from, to, roadClass, offsets: offsets.length ? offsets : undefined });
}
street('y', 56, 0, 188, 'arterial', -2,-3,-1);
street('x', 222, 85, 267, 'arterial');
street('y', 304, 243, 272, 'arterial', 2,2);
street('x', 272, 304, 372, 'arterial', 2,4,2);
street('x', 54, 0, 116, 'commercial');
street('y', 25, 20, 54, 'service');
street('y', 87, 19, 84, 'commercial');
street('x', 84, 56, 148, 'residential', 1,2);
street('x', 154, 0, 116, 'rural', -2,-3,-1);

// Franklin descends through the older blocks to the riverfront.
street('y', 116, 54, 258, 'residential', 1,2,1);
street('y', 148, 44, 258);
street('y', 180, 86, 260, 'commercial');
street('y', 85, 119, 258, 'residential', -1,-2,-1);
street('x', 119, 56, 180, 'residential', -1,-2);
street('x', 154, 116, 180, 'commercial');
street('x', 188, 56, 180);
street('x', 258, 85, 180);
street('y', 116, 258, 306, 'rural', 2,5,4);
street('x', 86, 148, 180);
street('x', 136, 148, 180);
street('x', 171, 148, 180);
street('x', 205, 148, 180);

// A pair of crossings leaves a long, open river reach beside Grant Park.
street('x', 154, 180, 372, 'commercial');
street('y', 230, 154, 255);
street('y', 267, 122, 255, 'residential', 1,2);
street('y', 304, 122, 188, 'residential', -2,-3,-1);
street('x', 122, 267, 304);
street('x', 188, 230, 338, 'residential', 1,2,1);
street('x', 255, 230, 267);
street('y', 338, 154, 188, 'residential', 1,3,1);

// The ridge loop and South Prospect extend beyond the commercial blocks.
street('x', 44, 116, 178, 'residential', -2,-4,-2);
street('y', 178, 44, 70, 'residential', 4,5);
street('x', 70, 148, 178, 'residential', 2,4);
street('y', 148, 258, 287);
street('x', 287, 87, 148, 'residential', 1,2);
street('y', 87, 258, 287, 'residential', -2,-3);
street('y', 267, 255, 306, 'rural', -2,-3);
street('x', 286, 230, 267, 'residential', 2,3);
street('y', 230, 255, 286);

street('y', 304, 188, 243);
street('x', 255, 267, 304);
street('x', 119, 20, 56, 'rural');
street('y', 20, 119, 154, 'rural', -1,-3);
street('x', 84, 20, 56, 'residential');
street('y', 20, 84, 119, 'residential', 1,2);
const river: PlanPoint[] = [[294,0],[288,21],[268,36],[273,55],[293,73],[289,89],
  [266,96],[234,89],[216,97],[204,115],[201,139],[201,163],
  [204,183],[201,202],[201,238],[194,257],[197,277],[211,293],[217,306]];
const bank = (side: number): PlanPoint[] => river.map(([x,y]) => [x + side * 7,y]);
const road = (x: number, y: number) => .45 + 11*smooth((167-x)/103)
  + 8*smooth((x-242)/93)*smooth((y-98)/68) + 6*smooth((99-y)/75)*smooth((215-x)/80);
const ground = (x: number, y: number) => road(x,y) +
  smooth((133-y)/55)*smooth((x-177)/60)*(7+3*Math.cos(x/10)+1.5*Math.sin(y/7)) +
  smooth((y-244)/60)*smooth((155-x)/80)*6;
const homes = ['porch-house','cottage','colonial','rowhouse-unit','ranch','walkup','fourplex'];
const shops = ['rivertown','storefront','corner-shop','telephone-exchange','walkup'];

export const GALENA: CityPlan = {
  id: 'galena-valley', name: 'Galena', width: 372, depth: 306,
  land: [[[0,0],[372,0],[372,306],[0,306]]],
  water: [[...bank(-1),...bank(1).reverse()]],
  perimeter: galenaPerimeter,
  // Frontage allocation visits streets in order. Alternate the two axes by station.
  streets: streets.reverse().sort((a,b)=>a.at-b.at),
  connectorClass: 'arterial',
  ramps: [
    [[56,188],[56,194],[57,201],[60,208],[65,214],[71,219],[78,221],[85,222]],
    [[267,222],[276,222],[284,223],[291,226],[298,232],[302,238],[304,243]],
  ],
  bridges: [
    { name: 'Meeker Street', axis: 'x', at: 154, from: 194, to: 208, piers: [198,204] },
    { name: 'Spring Street', axis: 'x', at: 222, from: 194, to: 208, piers: [198,204] },
  ],
  parks: [
    { name: 'Grant Park', x: 209, y: 161, w: 17, d: 49, trees: 28 },
    { name: 'Seminary Hill', x: 122, y: 90, w: 19, d: 23, trees: 15 },
    { name: 'Depot green', x: 234, y: 228, w: 26, d: 21, trees: 12 },
  ],
  woods: [
    { name: 'Horseshoe Bend', x: 177, y: 0, w: 194, d: 106 },
    { name: 'North ridge', x: 106, y: 0, w: 71, d: 37 },
    { name: 'Gateway Park', x: 321, y: 197, w: 50, d: 57 },
    { name: 'South bluff', x: 161, y: 273, w: 20, d: 32 },
  ],
  farms: [
    { name: 'West pasture', x: 1, y: 72, w: 10, d: 67, crop: 'corn' },
    { name: 'Old Mill', x: 1, y: 173, w: 35, d: 119, crop: 'soy' },
    { name: 'South farm', x: 40, y: 275, w: 58, d: 28, crop: 'wheat' },
  ],
  landmarks: [
    { buildingId: 'village-hall', label: 'Village Hall', x: 155, y: 176 },
    { buildingId: 'copper-queen-hotel', label: 'DeSoto House', x: 161, y: 192.5 },
    { buildingId: 'brick-brewpub', label: 'Galena Brewing Co.', x: 166, y: 141 },
    { buildingId: 'branch-library', label: 'Galena Public Library', x: 164, y: 228 },
    { buildingId: 'neighborhood-theater', label: 'Turner Hall', x: 132, y: 162 },
    { buildingId: 'post-office', label: 'Old Post Office', x: 184, y: 177 },
    { buildingId: 'boarding-house', label: 'Jail Hill Inn', x: 132, y: 124 },
    { buildingId: 'fire-station', label: 'Galena Fire Department', x: 121, y: 227 },
    { buildingId: 'motel-room-block', label: 'Long Hollow Lodge', x: 36, y: 33 },
    { buildingId: 'roadside-diner', label: 'Route 20 Diner', x: 62, y: 44 },
    { buildingId: 'department-store', label: 'West Ridge Market', x: 65, y: 60 },
    { buildingId: 'bakery-walkup', label: 'Main Street Bakery', x: 168, y: 158.5 },
    { buildingId: 'storefront', label: 'Water Street Books', x: 184, y: 192 },
    { buildingId: 'rivertown', label: 'Riverfront Antiques', x: 184, y: 198 },
    { buildingId: 'storefront', label: 'Levee Coffee', x: 184, y: 204.5 },
    { buildingId: 'corner-shop', label: 'Bridge Street Goods', x: 184, y: 211 },
    { buildingId: 'corner-shop', label: 'Main Street Mercantile', x: 170, y: 176 },
    { buildingId: 'storefront', label: 'Hill Street Press', x: 184, y: 170.5 },
    { buildingId: 'rivertown', label: 'Lead Mine Souvenirs', x: 184, y: 164 },
    { buildingId: 'storefront', label: 'Galena Sweets', x: 184, y: 158 },
  ],
  commandPost: [123,197],
  cores: [{ x: 173, y: 177, r: 42 }],
  frontages: [
    { x: 150, y: 106, w: 43, d: 120, limit: 43, types: shops },
    { x: 20, y: 0, w: 77, d: 83, limit: 19, types: ['storefront','corner-shop','ranch'] },
    { x: 212, y: 110, w: 149, d: 160, limit: 55, types: homes },
    { x: 60, y: 45, w: 118, d: 106, limit: 48, types: homes },
    { x: 55, y: 150, w: 129, d: 130, limit: 58, types: homes },
  ],
  shortBlocks: true, tightLots: true, fillCount: 181, block: { w: 32, d: 34 },
  timeLimit: 180, dollarTarget: 3600,
  fitTerrain(town) {
    // Galena has a separate allowance for street planting and the north ridge.
    town.sceneryLimit = 920;
    town.pavedWalks = true;
    town.spawnX = 180;
    town.spawnY = 195;
    town.spawnHeading = -Math.PI/2;
    gradeTown(town, ground, road);
    for (const x of [85,116,148,180,230,267,304]) {
      for (let y=94; y<259; y+=7.7) {
        for (const side of [-1,1]) sidewalkProp(town, x===180 ? 'light' : 'mature-tree', x+side*3.6, y);
      }
    }
    for (let x=181;x<369;x+=6.2) for (let y=4;y<104;y+=6.3) {
      const drift = Math.sin(x*.26+y*.12);
      if (drift>-.65) sidewalkProp(town, 'mature-tree', x+2*drift, y+2*Math.cos(y+x));
    }
    for (let y=126; y<250; y+=5.3) {
      sidewalkProp(town, 'mature-tree', 192+Math.sin(y), y);
      sidewalkProp(town, 'mature-tree', 212+Math.cos(y), y);
    }
  },
};
