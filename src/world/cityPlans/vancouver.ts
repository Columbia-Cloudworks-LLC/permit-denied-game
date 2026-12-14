import type { CityPlan } from '../cityPlan';
import { gradeTown, smooth } from '../grading';
import { dressSite } from './siteArt';
import { sidewalkProp } from './sidewalkProp';

// Intersect paired summit profiles, spurs and the lower coastal ridge. All
// heights use the survey, including when a frozen inlet allows a crossing.
const peaks = [[0,8,11,.32],[19,4,15,.48],[34,10,21,.78],[43,8,22,.85],
  [70,4,12,.47],[88,13,16.6,.56],[114,5,23,.46],[128,12,15,.63],[155,6,13,.48]];

function profile(x:number,y:number) {
  if (y>45) {
    // The apron and CPR sidings share the water datum. The business district
    // sits one terrace above the station forecourt and two above the quays.
    return 1.1*smooth((y-83)/12)+1.75*smooth((y-102)/14)+1.28*smooth((y-122)/14);
  }
  const u=x+1.65*Math.sin(x*.21+y*.34)+2.3*Math.cos(y*.21-x*.08);
  const v=y+1.2*Math.cos(x*.45-y*.15)+.56*Math.sin(y*.61);
  let ridge=0;
  for(const [px,py,h,width] of peaks) {
    const dx=(u-px)+(v-py)*.41*Math.sin(px);
    ridge=Math.max(ridge,h-Math.hypot(.71*(v-py),width*dx));
  }
  // Follow the erosion channels across sloping shoulders and saddles.
  const cut=Math.abs(Math.sin(u*.27+v*.08))**5*2.4+.68*Math.cos(x*1.3+y*.4);
  return Math.max(0,ridge+1.26-cut)*smooth((36-y)/11);
}

export const VANCOUVER:CityPlan={
  id:'vancouver', name:'Vancouver', width:158,depth:159,
  land:[
    [[0,0],[158,0],[158,37],[134,35],[112,40],[88,39],[69,36],[47,41],[25,36],[0,39]],
    [[0,77],[17,77],[17,71],[37,71],[37,76],[158,76],[158,159],[0,159]],
    [[44,49],[70,49],[70,78],[44,78]],
    [[88,65],[95,65],[95,77],[88,77]],
    [[134,67],[155,67],[155,77],[134,77]],
  ],
  streets:[
    {axis:'x',at:99,from:0,to:158,roadClass:'commercial'},
    {axis:'x',at:122,from:0,to:158},
    {axis:'x',at:145,from:0,to:158,roadClass:'commercial'},
    {axis:'y',at:16,from:84,to:159},
    {axis:'y',at:48,from:53,to:159,roadClass:'commercial'},
    {axis:'y',at:68,from:78,to:122},
    {axis:'y',at:95,from:86,to:159},
    {axis:'y',at:124,from:86,to:159},
    {axis:'y',at:148,from:86,to:159},
    {axis:'x',at:86,from:95,to:148,roadClass:'service'},
    {axis:'x',at:84,from:0,to:48,roadClass:'service'},
  ],
  rails:[
    {name:'CPR passenger lead',axis:'x',at:82,from:72,to:158,
      consists:[{at:75,cars:['freight-locomotive','boxcar','boxcar']},{at:117,cars:['boxcar','boxcar']}]},
    {name:'Burrard freight lead',axis:'x',at:78,from:72,to:158,
      consists:[{at:98,cars:['tank-car','boxcar','boxcar','boxcar']},{at:130,cars:['freight-locomotive','tank-car','boxcar']}]},
  ],
  ferries:[
    {name:'Waterfront berth',axis:'y',x:71.2,y:62},
    {name:'Coal Harbour berth',axis:'y',x:42.8,y:60},
    {name:'SeaBus landing',axis:'y',x:86.8,y:69},
  ],
  parks:[
    {name:'North pier',x:51,y:49,w:19,d:2,cover:'gravel'},
    {name:'Convention Centre terrace',x:18,y:71,w:19,d:11,cover:'gravel'},
    {name:'Gastown terminus',x:135,y:68,w:19,d:8,cover:'gravel'},
    {name:'Railway terminal',x:88,y:66,w:7,d:10,cover:'gravel'},
  ],
  landmarks:[
    {buildingId:'vancouver-station',label:'Waterfront Station',x:72,y:86},
    {buildingId:'vancouver-sails',label:'Canada Place',x:53,y:51.5},
    {buildingId:'vancouver-lookout',label:'Harbour Centre',x:81,y:106},
    {buildingId:'plaza-office-tower',label:'Burrard tower',x:24,y:106},
    {buildingId:'residence-tower',label:'Coal Harbour residences',x:4,y:87},
    {buildingId:'apartment-tower',label:'Waterfront Centre',x:29,y:87},
    {buildingId:'office-compact-twelve',label:'Vancouver Club block',x:55,y:109},
    {buildingId:'office-slab-eight',label:'Pier hotel',x:54,y:86},
    {buildingId:'laundry-lofts',label:'Gastown exchange',x:101,y:89},
    {buildingId:'laundry-lofts',label:'Cordova lofts',x:135,y:89},
    {buildingId:'laundry-lofts',label:'Water Street warehouse',x:112.9,y:89},
    {buildingId:'bakery-walkup',label:'Hotel block',x:129,y:106},
    {buildingId:'market-apartments',label:'Woodwards block',x:102,y:108},
  ],
  commandPost:[101,129],
  props:[
    {assetId:'pier-crane',x:138,y:71},{assetId:'pier-crane',x:150,y:71},
    ...[53,61,69,74].map(y=>({assetId:'mooring-bollard',x:69.35,y})),
    ...[135,142,153].map(x=>({assetId:'mooring-bollard',x,y:75})),
  ],
  cores:[{x:56,y:113,r:33}],
  frontages:[
    {x:95,y:86,w:63,d:39,limit:14,types:['rivertown','storefront','corner-shop','rowhouse-unit']},
    {x:0,y:87,w:94,d:71,limit:24,types:['corner-shop','storefront','rivertown','walkup']},
    {x:95,y:123,w:63,d:36,limit:18,types:['rowhouse-unit','rivertown','corner-shop']},
  ],
  shortBlocks:'narrow',tightLots:true,fillCount:24,
  block:{w:27,d:23},timeLimit:240,dollarTarget:5600,
  fitTerrain(town) {
    town.pavedWalks=true;
    gradeTown(town,profile,profile,false,undefined,true);
    for(const b of town.buildings) {
      // Keep mast and observation platform decks clear of rooftop equipment.
      if(b.archetypeId==='vancouver-sails') b.rooftop=[];
      if(b.archetypeId==='vancouver-lookout') b.rooftop=b.rooftop.filter(f=>f.floor<11);
    }
    const add=(id:string,x:number,y:number)=>{
      if(town.props.length>=240 || town.buildings.some(b=>x>b.x-1 && x<b.x+b.w*b.cellSize+1 &&
        y>b.y-1 && y<b.y+b.d*b.cellSize+1))return;
      sidewalkProp(town,id,x,y);
    };
    for(let x=99;x<155;x+=3.75) {
      add('light',x,95.61);
      add('mature-tree',x+.83,102.48);
    }
    for(let y=53;y<75;y+=4.25) add('light',51.61,y);
    for(const x of [140,143,146,152]) for(const y of [69,71,73]) add('crate-stack',x,y);
    for(let x=1;x<157;x+=2.8+1.54*Math.sin(x)) add('pine',x,32.5+2.1*Math.sin(x*1.62));
    town.spawnX=152;
    town.spawnY=99;
    town.spawnHeading=Math.PI;
    dressSite('gn-6173331',town);
  },
};
