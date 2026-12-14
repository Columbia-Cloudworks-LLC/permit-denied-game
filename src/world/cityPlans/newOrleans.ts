import type { CityPlan } from '../cityPlan';
import { gradeTown, smooth } from '../grading';
import { sidewalkProp } from './sidewalkProp';
import { dressSite } from './siteArt';

// Local axes follow the riverfront rather than magnetic north.
// The grade eases almost imperceptibly up from Royal to Decatur,
// then crowns on the levee above the rail bed and falls to the wharf.
function grade(_x: number, y: number) {
  return .43 + .27*smooth(y/52) + .22*smooth((y-44)/20) +
    .98*smooth((y-69)/5) - 1.9*smooth((y-75)/7);
}

export const NEW_ORLEANS: CityPlan = {
  id: 'new-orleans', name: 'New Orleans', width: 125, depth: 108,
  land: [[[0,0],[125,0],[125,81],[113,83],[99,85],[88,86],[38,86],[18,84],[0,81]]],
  ground: ['grass','grass','grass'],
  streets: [
    { axis: 'x', at: 15, from: 0, to: 125 }, // Royal
    { axis: 'x', at: 40, from: 0, to: 125 }, // Chartres
    { axis: 'x', at: 66, from: 0, to: 125, roadClass: 'commercial' }, // Decatur
    { axis: 'y', at: 15, from: 0, to: 66 },
    { axis: 'y', at: 36, from: 0, to: 66 }, // St Peter
    { axis: 'y', at: 74, from: 0, to: 66 }, // St Ann
    { axis: 'y', at: 95, from: 0, to: 66 }, // Esplanade
    { axis: 'y', at: 104, from: 0, to: 66 },
  ],
  parks: [
    { name: 'Jackson Square', x: 39, y: 43, w: 32, d: 20 },
    { name: 'Cathedral garden', x: 48, y: 18, w: 14, d: 6 },
    { name: 'Washington Artillery Park', x: 37, y: 70, w: 36, d: 6 },
    { name: 'Woldenberg Park', x: 1, y: 70, w: 32, d: 8 },
    { name: 'Moonwalk', x: 23, y: 79, w: 77, d: 5, cover: 'gravel' },
    { name: 'French Market', x: 93, y: 70, w: 29, d: 6, cover: 'gravel' },
    ...[0,18,43].map((y,i) => ({ name: 'Esplanade '+(i+1), x: 97.5, y, w: 4, d: i?20:13 })),
  ],
  landmarks: [
    { buildingId: 'cabildo-arcade', label: 'The Cabildo', x: 39.6, y: 29.4 },
    { buildingId: 'st-louis-cathedral', label: 'St. Louis Cathedral', x: 49.825, y: 24.8 },
    { buildingId: 'presbytere-hall', label: 'Presbytère', x: 62.3, y: 29.4 },
    { buildingId: 'pontalba-house', label: 'Upper Pontalba', x: 26.1, y: 44.2 },
    { buildingId: 'pontalba-house', label: 'Lower Pontalba', x: 78.1, y: 44.2 },
    { buildingId: 'corner-shop', label: 'Coffee stand', x: 79, y: 70.4 },
    { buildingId: 'creole-court', label: 'Royal Street court', x: 21, y: 3 },
    { buildingId: 'creole-court', label: 'Royal carriage house', x: 49.5, y: 3 },
    { buildingId: 'creole-court', label: 'Royal mews', x: 60, y: 3 },
    { buildingId: 'creole-court', label: 'Decatur merchants', x: 110, y: 44.3 },
    { buildingId: 'creole-court', label: 'Upper Chartres', x: 2.1, y: 28.3 },
    { buildingId: 'creole-court', label: 'Chartres court', x: 21, y: 28.3 },
    { buildingId: 'creole-court', label: 'Downriver court', x: 80, y: 28.3 },
  ],
  commandPost: [109, 19],
  rails: [{ name: 'Riverfront tracks', axis: 'x', at: 77.8, from: 1, to: 124, consists: [] }],
  ferries: [{ name: 'River landing', axis: 'x', x: 46, y: 87.2 }],
  frontages: [
    { x: 0, y: 39, w: 124, d: 28, limit: 10, types: ['corner-shop','storefront','rivertown'] },
    { x: 0, y: 0, w: 124, d: 40, limit: 42, types: ['storefront','rivertown','corner-shop','cottage','walkup'] },
  ],
  cores: [{ x: 54, y: 47, r: 29 }],
  fillCount: 16, shortBlocks: 'narrow', tightLots: true,
  block: { w: 24, d: 24 }, dollarTarget: 4200, timeLimit: 180,
  fitTerrain(town) {
    town.pavedWalks = true;
    town.spawnX = 88;
    town.spawnY = 66;
    town.spawnHeading = Math.PI;
    gradeTown(town,(x,y) => Math.max(0,grade(x,y)+.105*Math.cos(x/7)*Math.sin(y/9)),grade,false,undefined,true);
    const plant=(id:string,x:number,y:number)=>{
      if (town.props.length>=170 || town.buildings.some(b => x>b.x-1.7 && x<b.x+b.w*b.cellSize+1.7 &&
        y>b.y-1.7 && y<b.y+b.d*b.cellSize+1.7)) return;
      const count=town.props.length;
      sidewalkProp(town,id,x,y);
      if (town.props.length===count || id!=='oak' && id!=='mature-tree') return;
      // Broad, spreading shade in the park, smaller crowns in the lanes.
      const seed=Math.round(x*7501+y*919);
      const height=(id==='oak'?5.8:3.82)+seed%13*.09;
      town.props[count].crown={
        seed,form:'oak',stage:'mature',height,radius:height*.435,
        girth:.39,bark:0x584131,sparse:false,
      };
    };
    // The brick base of the bronze has the same fracture and salvage
    // as the ordinary circular masonry hearth in the prop catalogue.
    plant('fire-pit',55,53);
    for (const x of [42,68,46.7,63.3]) for (const y of [45.5,60.5]) plant('oak',x,y);
    for (const y of [4,9,21,27,33,46,52,58]) plant('oak',99.5,y);
    for (const x of [41,46,50,60,64,69]) plant('oak',x,21);
    for (const x of [41,46,64,69]) plant('mature-tree',x,26);
    for (const x of [39,44,48,62,66,71]) plant('sabal-palm',x,71.5);
    for (let x=5;x<37;x+=5.5) plant('mature-tree',x,73);
    for (const x of [11,20,30,86,91,111,118]) for (const y of [61,52,9,26]) plant('mature-tree',x,y);
    for (const x of [41,69]) for (const y of [49,57]) plant('flower-border',x,y);
    for (const x of [4,22,32,48,62,89,121]) for (const y of [4,20,36,47,60]) plant('mature-tree',x,y);
    // These decks carry pitched spires, a shallow slate ridge or dormers.
    // Keep conventional mechanical plant on the ordinary flat-roofed blocks.
    for (const b of town.buildings) {
      if (b.archetypeId === 'st-louis-cathedral' || b.archetypeId === 'pontalba-house' ||
          b.archetypeId === 'cabildo-arcade' || b.archetypeId === 'presbytere-hall') b.rooftop = [];
    }
    dressSite('gn-4335045',town);
  },
};
