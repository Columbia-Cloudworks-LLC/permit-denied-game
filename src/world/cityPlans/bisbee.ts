import type { CityPlan } from '../cityPlan';
import { gradeTown, smooth } from '../grading';
import { sidewalkProp } from './sidewalkProp';
import { dressSite } from './siteArt';
import { pitRadius, pond } from './bisbeePit';

// Main follows the wash to the foot of Brewery Gulch. A second bench
// climbs out of the commercial floor, then folds back above it.
function road(x: number, y: number) {
  const west = 5.6*smooth((100-x)/28) + 6.4*smooth((65-x)/30) + 4*smooth((30-x)/28);
  const north = 7.9*smooth((76-y)/26) + 7*smooth((43-y)/24);
  const gulch = smooth((134-x)/28)*smooth((x-67)/33);
  return 13.9 + west + north*(1-.48*gulch) + 4.9*smooth((y-89)/24);
}

function ground(x: number, y: number) {
  const r = pitRadius(x,y);
  let cut=0;
  for (let i=0; i<6; i++) cut+=2.28*smooth((r-8.2-4.25*i)/3.2);
  if (r<33) return cut;
  const rough = Math.sin(x/5.5+y/6.3) + Math.cos(x/4.6-y/8.8)*.68 + Math.cos(y/2.4)*.37;
  const crest = 10*smooth((18-y)/19) + 9*smooth((y-97)/26) + 12*smooth((x-133)/29);
  const spine = 5*smooth((45-y)/32)*smooth((x-48)/23)*smooth((96-x)/16);
  const mesa = road(x,y) + crest + spine + rough*(1.65 + crest*.14);
  return cut + (mesa-cut)*smooth((r-33)/17);
}

export const BISBEE: CityPlan = {
  id: 'bisbee', name: 'Bisbee', width: 176, depth: 160,
  land: [[[0,0],[176,0],[176,160],[0,160]]],
  water: [pond],
  ground: ['scrub','dirt','dirt','gravel','scrub'],
  streets: [
    // Three different curves, narrowing as they approach the plaza.
    { axis: 'x', at: 82, from: 0, to: 34, offsets: [-1.3,-3.6,-2], roadClass: 'commercial' },
    { axis: 'x', at: 82, from: 34, to: 68, offsets: [1.9,3.7,2.1], roadClass: 'commercial' },
    { axis: 'x', at: 82, from: 68, to: 102, offsets: [.5,1.2,.7], roadClass: 'commercial' },
    { axis: 'x', at: 82, from: 102, to: 176, offsets: [-3,-2.5,1,2,-1], roadClass: 'arterial' },
    { axis: 'x', at: 48, from: 9, to: 102, offsets: [1.3,1.9,.5] },
    { axis: 'x', at: 18, from: 10, to: 135, offsets: [-2.7,-3,-1.8] },
    { axis: 'y', at: 34, from: 18, to: 82, offsets: [-1.2,-1.6] },
    { axis: 'y', at: 68, from: 18, to: 82 },
    { axis: 'y', at: 102, from: 18, to: 82, offsets: [2.1,2.8,1.7] },
    { axis: 'y', at: 135, from: 18, to: 82, offsets: [-3.1,-4,-2] },
    { axis: 'x', at: 48, from: 102, to: 135, offsets: [-2.3,-1.8] },
    { axis: 'y', at: 10, from: 18, to: 48, offsets: [-1] },
    { axis: 'x', at: 110, from: 9, to: 81, offsets: [1.4,2.2,1.1] },
    { axis: 'y', at: 34, from: 82, to: 110, offsets: [-1.3,-2] },
    { axis: 'y', at: 68, from: 82, to: 110, offsets: [1.2,2.2] },
  ],
  parks: [
    { name: 'Lavender Pit', x: 101, y: 89, w: 75, d: 71, cover: 'talus' },
    { name: 'Mining overlook', x: 115, y: 86, w: 30, d: 3, cover: 'gravel' },
    { name: 'Plaza garden', x: 108, y: 67, w: 13, d: 8, trees: 4 },
    { name: 'Iron stairs', x: 62.1, y: 52, w: 2.9, d: 26, cover: 'gravel' },
    { name: 'Hill stair', x: 94, y: 21, w: 3, d: 23, cover: 'gravel' },
    { name: 'Upper ridge', x: 20, y: 0, w: 41, d: 4, cover: 'scrub' },
  ],
  landmarks: [
    { buildingId: 'copper-queen-hotel', label: 'Copper Queen Hotel', x: 81, y: 69 },
    { buildingId: 'bisbee-library', label: 'Copper Queen Library', x: 49, y: 73 },
    { buildingId: 'muheim-block', label: 'Muheim Block', x: 108.9, y: 37.6 },
    { buildingId: 'muheim-block', label: 'General Office', x: 87, y: 88 },
    { buildingId: 'muheim-block', label: 'Main Street Shops', x: 2.6, y: 68 },
    { buildingId: 'muheim-block', label: 'Lower Main', x: 16.5, y: 68.6 },
  ],
  commandPost: [12,89],
  cores: [{ x: 86, y: 79, r: 30 }],
  frontages: [
    { x: 0, y: 69, w: 104, d: 34, limit: 14, types: ['rivertown','storefront','corner-shop','telephone-exchange'] },
    { x: 85, y: 39, w: 47, d: 31, limit: 6, types: ['corner-shop','rivertown','walkup'] },
    { x: 0, y: 0, w: 170, d: 140, limit: 35, types: ['cottage','porch-house','walkup','ranch','colonial'] },
  ],
  shortBlocks: 'narrow', tightLots: true, fillCount: 40, block: { w: 32, d: 31 },
  timeLimit: 100, dollarTarget: 4800,
  fitTerrain(town) {
    town.pavedWalks = true;
    town.spawnX = 140;
    town.spawnY = 82.8;
    town.spawnHeading = Math.PI;
    // Drape standing rock onto the survey instead of drawing a second cliff
    // from datum zero. The ochre ash palette also colours broken ore country.
    gradeTown(town, ground, road, true, undefined, true).stone = 'tuff';
    const plant = (id: string, x: number, y: number) => {
      if (town.props.length<380) sidewalkProp(town,id,x,y);
    };
    for (let x=5; x<129; x+=6.4) for (const y of [26,43,54,65,98,106]) {
      plant('mesquite',x,y);
      plant('agave',x+1.7,y+.7);
    }
    for (let x=7; x<110; x+=8.4) plant('light',x,78);
    for (let x=114; x<145; x+=2.5) plant('chain-fence',x,92.4);
    dressSite('gn-5284905', town);
  },
};
