import { fitAustin } from './central/terraces';
import type { CityPlan } from '../cityPlan';

// Compressed 45th–South Lamar corridor. Keep the core on a 26-unit grid,
// reserve the western strip for MoPac and give East Austin two blocks past I-35.
const CONGRESS = 124;
const LAKE = {north:198, south:220};
const width = 228, depth = 294;
export const AUSTIN: CityPlan = {
  standardJob: {
    destinationId: 'gn-4671654', title: 'Approved Vendors Only',
    objective: 'Three references required. Drop the Independent, the consultants and both 704 wings.',
  },
  id: 'austin', name: 'Austin', width, depth,
  spawn: { x: 46, y: 20, heading: Math.PI / 2 },
  land: [[[0,0],[width,0],[width,depth],[0,depth]]],
  water: [
    // A broad western bend narrows at the Congress piers, then turns toward Holly.
    [[0,190],[20,192],[46,198],[82,198],[112,198],[139,198],[170,202],[200,209],[228,216],
     [228,238],[199,232],[171,224],[140,220],[106,220],[76,223],[46,220],[19,214],[0,209]],
    [[62,135],[64,135],[65,150],[69,161],[70,176],[70,192],[69,203],[67,203],[68,168],[63,150]],
    [[167,139],[169,139],[167,166],[170,179],[169,203],[166,203],[167,179],[165,165]],
    [[0,281],[10,270],[18,247],[29,235],[34,211],[38,212],[33,237],[21,250],[14,272],[2,286]],
  ],
  streets: [
    {axis:'y',at:15,from:0,to:depth,roadClass:'arterial',offsets:[-.3,-.5,-.3]},
    {axis:'y',at:46,from:0,to:depth,roadClass:'arterial'},
    {axis:'y',at:72,from:0,to:depth},
    {axis:'y',at:98,from:0,to:190},
    {axis:'y',at:98,from:228,to:depth},
    {axis:'y',at:CONGRESS,from:112,to:depth,roadClass:'commercial'},
    {axis:'y',at:150,from:0,to:190},
    {axis:'y',at:150,from:228,to:depth},
    {axis:'y',at:176,from:0,to:depth,roadClass:'arterial'},
    {axis:'y',at:202,from:0,to:190},
    {axis:'y',at:202,from:254,to:depth},
    ...[8,34,60,86,112,138,164,190,228,254,280].map(at => ({
      axis:'x' as const, at, from:at===190 ? 46 : 0, to:at===228 ? 176 : width,
      roadClass:at===164 || at===8 ? 'commercial' as const : undefined,
    })),
  ],
  bridges: [
    {name:'Ann W. Richards Congress Avenue Bridge',axis:'y',at:CONGRESS,from:LAKE.north,to:LAKE.south,piers:[202.4,206.8,211.2,215.6],bats:true},
  ],
  bluffs: [
    { name: 'Shoal Creek bluff', x: 28, y: 170, w: 13, d: 16, tiers: 3 },
    { name: 'Zilker bluff', x: 21, y: 257, w: 13, d: 18, tiers: 3 },
    { name: 'Travis Heights bluff', x: 184, y: 258, w: 15, d: 18 },
  ],
  parks: [
    { name:'Barton Springs', x:1, y:230.8, w:11, d:20, trees:0 },
    { name:'Mini Golf', x:36, y:231, w:7, d:20, trees:0 },
    { name: 'South Mall', x: 116, y: 73, w: 16, d: 9, trees: 8 },
    { name: 'Capitol Great Walk', x: 112, y: 102.4, w: 24, d: 6.6, trees: 10 },
    { name: 'Capitol Grounds West', x: 101.5, y: 90, w: 8.5, d: 19, trees: 8 },
    { name: 'Capitol Grounds East', x: 138, y: 90, w: 8.5, d: 19, trees: 8 },
    { name: 'Wooldridge Square', x: 76.5, y: 117, w: 12, d: 16, trees: 8 },
    { name: 'Republic Square', x: 76.5, y: 181, w: 14, d: 5, trees: 7 },
    { name: 'Auditorium Shores', x: 76, y: 223.6, w: 44, d: 1.3, trees: 6 },
    { name: 'Zilker Park', x: 51, y: 236, w: 17, d: 7, trees: 9 },
  ],
  landmarks: [
    { buildingId:'atx-independent', label:'The Independent', x:78, y:144 },
    { buildingId:'atx-sail', label:'Sail Tower', x:80, y:167 },
    { buildingId:'atx-sixth', label:'Sixth and Guadalupe', x:104, y:145 },
    { buildingId:'atx-consultants', label:'Strategic Municipal Solutions', x:103, y:169 },
    { buildingId:'atx-city-hall', label:'Austin City Hall', x:132, y:181 },
    { buildingId:'atx-library', label:'Austin Central Library', x:52, y:145 },
    { buildingId:'atx-waterline', label:'Waterline', x:153.6, y:168 },
    { buildingId:'atx-paramount', label:'Paramount Theatre', x:130, y:144 },
    { buildingId:'atx-stadium', label:'Darrell K Royal Stadium', x:154.8, y:65 },
    { buildingId:'atx-long-center', label:'Long Center', x:102, y:234 },
    { buildingId:'atx-palmer', label:'Palmer Events Center', x:78, y:235 },
    { buildingId:'atx-chilis', label:'Chili’s at 45th and Lamar', x:53, y:14, clear:2 },
    { buildingId:'atx-yard', label:'Independent Contractor', x:30, y:17 },
    { buildingId:'atx-704-north', label:'The 704 North', x:51, y:245 },
    { buildingId:'atx-spoke', label:'Broken Spoke', x:53, y:259, clear:1 },
    { buildingId:'atx-704-south', label:'The 704 South', x:51, y:269 },
    { buildingId: 'sunset-granite-capitol', label: 'Texas State Capitol', x: 111.9, y: 91, clear: 1, view: 16 },
    { buildingId: 'university-main-tower', label: 'UT Tower', x: 118.8, y: 66 },
    { buildingId: 'folded-crown-tower', label: 'Frost Bank Tower', x: 133, y: 169 },
    { buildingId: 'deco-power-plant', label: 'Seaholm Power Plant', x: 49.8, y: 172 },
    { buildingId: 'bluff-retaining-wall', label: 'Lady Bird Lake Retaining Wall', x: 78, y: 194.6 },
    { buildingId: 'moonlight-tower', label: '12th and Rio Grande Moonlight Tower', x: 84, y: 103 },
    { buildingId: 'moonlight-tower', label: 'Zilker Park Moonlight Tower', x: 58, y: 232 },
    { buildingId: 'moonlight-tower', label: '11th and Lydia Moonlight Tower', x: 188, y: 122 },
    { buildingId: 'moonlight-tower', label: 'Canterbury and Lynn Moonlight Tower', x: 209, y: 182 },
  ],
  cores: [
    // Congress Avenue and Sixth Street
    { x: CONGRESS, y: 156, r: 34 },
    // South Congress
    { x: CONGRESS, y: 242, r: 10 },
  ],
  shortBlocks: true, tightLots: true,
  fitTerrain: fitAustin,
  // The named towers own the skyline. Reserve the low-rise frontages first.
  composition: {
    minDistinctVariants: 10, maxVariantShare: .19, maxFamilyShare: .4, placementAttempts: 8,
    bands: [{ minFloors: 12, maxFloors: 64, forbid: true }],
  },
  frontages: [
    { x: 18, y: 0, w: 70, d: 56, limit: 12, types: ['storefront','ranch','corner-shop','cottage'] },
    { x: 88, y: 0, w: 88, d: 80, limit: 15, types: ['porch-house','boarding-house','market-apartments','cottage'] },
    { x: 178, y: 5, w: 50, d: 187, limit: 23, types: ['porch-house','ranch','storefront','cottage','rowhouse-unit'] },
    { x: 10, y: 225, w: 86, d: 68, limit: 17, types: ['ranch','cottage','brick-brewpub','storefront','corner-shop'] },
    { x: 149, y: 230, w: 76, d: 62, limit: 12, types: ['ranch','cottage','porch-house','rowhouse-unit'] },
    { x: 78, y: 92, w: 86, d: 86, limit: 8, types: ['market-apartments','walkup-block','laundry-lofts'] },
    { x: 127, y: 149, w: 71, d: 29, limit: 6, types: ['corner-shop','bakery-walkup','brick-brewpub','laundry-lofts'] },
    { x: 96, y: 230, w: 50, d: 35, limit: 5, types: ['storefront','rivertown','market-apartments'] },
  ],
  fillCount: 128,
  dollarTarget: 16000,
  timeLimit: 390,
  block: { w: 26, d: 26 },
};
