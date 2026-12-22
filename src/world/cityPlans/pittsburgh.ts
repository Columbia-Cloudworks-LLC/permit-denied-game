import type { CityPlan } from '../cityPlan';
import { gradeTown, smooth } from '../grading';
import { sidewalkProp } from './sidewalkProp';
import { dressSite } from './siteArt';

// A crossing includes shoulders, a through deck and matching road grades at
// both landings. A single public surface replaces the stacked freeway decks.
export const crossings = [
  { x: 82, from: 38, to: 62, z: .78, name: 'Fort Duquesne' },
  { x: 82, from: 98, to: 122, z: .78, name: 'Fort Pitt' },
  { x: 112, from: 34, to: 56, z: .73, name: 'Clemente' },
  { x: 142, from: 103, to: 125, z: .73, name: 'Smithfield' },
] as const;

function grade(x: number, y: number) {
  // Keep the rail spur and terminal on a common low bench, then cut two
  // broad pitches into Washington's back. Grandview is a level return.
  if (y >= 133) return .32 + 7.6*smooth((y-144)/19) + 5.2*smooth((y-163)/15);
  for (const b of crossings) {
    if (Math.abs(x-b.x)>8 || y<b.from-8 || y>b.to+8) continue;
    const ramp = smooth((y-b.from+8)/8)*smooth((b.to+8-y)/8);
    return .32 + (b.z-.32)*ramp*smooth((8-Math.abs(x-b.x))/4);
  }
  return .32 + .96*smooth((x-88)/20)*smooth((y-61)/11)*smooth((99-y)/11);
}

export const PITTSBURGH: CityPlan = {
  id: 'pittsburgh', name: 'Pittsburgh', width: 166, depth: 198,
  land: [
    // North Shore, Golden Triangle, South Shore. The Ohio opens west.
    [[0,0],[166,0],[166,26],[118,34],[105,34],[90,38],[74,38],[41,57],[0,60]],
    [[39,80],[44,74],[75,62],[89,62],[106,56],[118,56],[166,45],
      [166,106],[148,103],[135,103],[89,98],[75,98],[44,86]],
    [[0,102],[44,105],[75,122],[89,122],[134,125],[148,125],[166,128],[166,198],[0,198]],
    ...crossings.map(({x,from,to})=>[[x-5,from-1],[x+5,from-1],[x+5,to+1],[x-5,to+1]] as const),
  ],
  water: [[[46,78],[48,76],[52,76],[54,78],[54,82],[52,84],[48,84],[46,82]]],
  fountains: [
    { x0:50,y0:80,x1:50,y1:80,jets:1,height:12 },
    { x0:48,y0:80,x1:52,y1:80,jets:6,height:4.5 },
    { x0:50,y0:78,x1:50,y1:82,jets:6,height:4.5 },
  ],
  streets: [
    { axis:'y',at:82,from:0,to:198,roadClass:'arterial' },
    { axis:'y',at:112,from:0,to:91,roadClass:'commercial' },
    { axis:'y',at:142,from:49,to:198,roadClass:'commercial' },
    { axis:'y',at:25,from:0,to:49 },
    { axis:'y',at:53,from:0,to:31 },
    { axis:'x',at:9,from:0,to:166 },
    { axis:'x',at:31,from:0,to:112,roadClass:'commercial' },
    { axis:'x',at:69,from:82,to:166 },
    { axis:'x',at:91,from:82,to:166,roadClass:'commercial' },
    { axis:'x',at:80,from:60,to:82,roadClass:'service' },
    { axis:'x',at:137,from:0,to:166,roadClass:'commercial' },
    { axis:'x',at:181,from:0,to:166 },
    { axis:'y',at:18,from:137,to:198,offsets:[0,-2,-4,-1,1,0] },
    { axis:'y',at:112,from:137,to:198,offsets:[0,2.5,3,1,0] },
  ],
  rails: [{ name:'P&LE riverbank line',axis:'x',at:129,from:0,to:137,
    consists:[{ at:23,cars:['boxcar','boxcar','tank-car','freight-locomotive'] },
      { at:94,cars:['boxcar','boxcar','boxcar'] }] }],
  parks: [
    {name:'Point State Park',x:54,y:72,w:20,d:16},
    {name:'Great Lawn',x:61,y:69,w:13,d:4},
    {name:'Mon Wharf',x:92,y:94,w:18,d:4,cover:'gravel'},
    {name:'Market Square',x:116,y:73,w:8,d:5,cover:'gravel'},
    {name:'Duquesne Incline',x:35,y:141,w:10,d:36,cover:'gravel'},
    {name:'Grandview Overlook',x:52,y:170,w:19,d:8},
  ],
  landmarks: [
    {buildingId:'pittsburgh-glass',label:'One PPG Place',x:96,y:78,view:1},
    // Reuse structural cores, with individual skyline and facade treatments.
    {buildingId:'office-compact-twelve',label:'Gateway Center',x:87,y:75},
    {buildingId:'office-slab-eight',label:'Gateway Park West',x:97,y:59.9},
    {buildingId:'needle-office',label:'Fifth Avenue Place',x:117,y:56.8},
    {buildingId:'setback-office-tower',label:'Gulf Tower',x:145.5,y:55.5},
    {buildingId:'plaza-office-tower',label:'BNY Mellon Center',x:127.25,y:75},
    {buildingId:'twin-office-building',label:'Wood Street block',x:115.6,y:78.95},
    {buildingId:'pittsburgh-freight',label:'Station Square Freight House',x:117,y:141},
  ],
  commandPost:[33,17],
  frontages: [
    {x:86,y:57,w:78,d:45,limit:15,types:['office-slab-eight','walkup-block','laundry-lofts','office-compact-twelve','bakery-walkup','rivertown','corner-shop']},
    {x:0,y:111,w:166,d:42,limit:8,types:['warehouse','steel-warehouse','rivertown']},
    {x:0,y:163,w:166,d:35,limit:15,types:['rowhouse-unit','porch-house','walkup','cottage']},
    {x:0,y:0,w:166,d:36,limit:18,types:['rowhouse-unit','storefront','bakery-walkup','rivertown']},
  ],
  cores:[{x:112,y:80,r:32}],
  shortBlocks:true,tightLots:true,fillCount:37,block:{w:30,d:22},
  dollarTarget:4800,timeLimit: 115,
  fitTerrain(town) {
    town.pavedWalks=true;
    gradeTown(town,(x,y)=>Math.max(0,grade(x,y)+smooth((y-144)/12)*
      (1.85*Math.sin(x/9)*Math.cos(y/9)+2.35*smooth((y-183)/16))),grade,false,undefined,true);
    const glass=town.buildings.find(b=>b.archetypeId==='pittsburgh-glass');
    if(glass) glass.rooftop=glass.rooftop.filter(f=>f.floor<13);
    for(let i=0;i<8;i++) {
      for(const s of [-1,1]) {
        if(town.props.length<380) sidewalkProp(town,'mature-tree',54+i*3.05,80+s*(5.4+i*.83));
        if(town.props.length<380) sidewalkProp(town,'light',54+i*3.05,80+s*(7.3+i*.92));
      }
    }
    for(const x of [29,33,47,51,73,91,98,123,130,152]) {
      for(let y=145;y<177;y+=4.4) {
        if(town.props.length>=380 || town.buildings.some(b=>x>b.x-1.5 && x<b.x+b.w*b.cellSize+1.5 &&
          y>b.y-1.5 && y<b.y+b.d*b.cellSize+1.5)) continue;
        sidewalkProp(town,'mature-tree',x,y);
      }
    }
    for(let x=3;x<72;x+=3.7) {
      if(town.props.length<380) sidewalkProp(town,'mature-tree',x,54-Math.max(0,x-38)*.56);
      if(town.props.length<380) sidewalkProp(town,'mature-tree',x,108+Math.max(0,x-41)*.55);
    }
    town.spawnX=82;
    town.spawnY=147;
    town.spawnHeading=-Math.PI/2;
    dressSite('gn-5206379',town);
  },
};
