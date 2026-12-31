import type { CityPlan, CityPlanProp, CityPlanStreet, PlanPoint } from '../cityPlan';
import { campaignLevelById } from '../../game/campaign';
import { gradeTown, smooth } from '../grading';
import type { Town } from '../town';
import { valleyPerimeter } from '../../render/galenaPerimeter';
import { createVehicle } from '../../vehicle/runtime';
import { aabbOverlap } from '../../game/math';
import { sidewalkProp } from './sidewalkProp';
import { dressSite } from './siteArt';

// North up. Stations along Locust and offsets along Ninth. Keep the near-right
// angles of the original grid, easing its 22 degree skew for axis-aligned lots.
const junction = (u: number, v: number): PlanPoint =>
  [175 + u + .3*v + (u === 105 && v < -26 ? -6 : 0), 185 + v - .3*u];
const ramps: PlanPoint[][] = [];
function connect(...nodes: PlanPoint[]) {
  for (let i = 1; i < nodes.length; i++) ramps.push([nodes[i-1], nodes[i]]);
}

// Bluff, Locust, Main, Central, White, Jackson and Elm. The courthouse
// and Five Flags occupy double blocks. Above 11th, Elm jogs by the mills.
const axes = [-20, 0, 30, 52, 69, 86, 105];
const rows = [-126, -96, -64, -42, -16, 0, 41, 65, 86];
function exists(u: number, v: number) {
  return !(u === 86 && v <= -96) && !(u === 105 && v > 0)
    && !(u === -20 && (v < -42 || v > 65)) && !(u === 86 && v > 41);
}
for (const v of rows) connect(...axes.filter(u => exists(u,v)).map(u => junction(u,v)));
for (const u of axes) connect(...rows.filter(v => exists(u,v)).map(v => junction(u,v)));
for (const u of [0,30,52,69]) connect(junction(u,86), [u+207,291]);
connect(junction(0,-126), [126,22], [119,0]);
connect(junction(52,-126), [184,0]);
connect(junction(105,-126), [234,0]);
connect(junction(0,-96), [105,98], [68,109]);
connect(junction(-20,-42), [118,158], [79,168]);
connect(junction(-20,-16), [117,184], [90,201]);
connect(junction(-20,41), [145,238], [119,240]);
connect(junction(-20,65), [138,269], [119,276]);
connect(junction(105,-64), [275,82], [308,69], [339,53], [368,36], [397,36]);
connect(junction(105,0), [300,164], [312,182], [304,202], [286,231], [275,244]);
connect(junction(86,41), [286,194], [304,202]);
connect(junction(69,65), [275,244]);
connect([397,36], [391,93], [376,134], [357,188], [342,240], [338,291]);
connect([377,291], [389,252], [403,184], [376,134]);
// US 20. The low saddle at Hill and the bend onto the river bridge.
ramps.push([[32,290],[50,291],[78,300],[96,306]], [[96,306],[115,308],[141,302],[165,294],[184,290],[207,291]]);
connect([96,306],[107,282],[119,276],[119,240],[90,201],[79,168],[68,109],[45,72]);
connect([32,254],[65,234],[90,201]);
connect([68,109],[106,127],[118,158],[117,184],[119,240]);

const streets: CityPlanStreet[] = [];
function street(axis: 'x' | 'y', at: number, from: number, to: number,
  roadClass: CityPlanStreet['roadClass'] = 'residential', ...offsets: number[]) {
  streets.push({axis, at, from, to, roadClass, offsets: offsets.length ? offsets : undefined});
}
street('x',290,0,32,'arterial');
street('x',291,207,430,'arterial');
street('x',36,397,430,'arterial');
street('y',397,0,36,'arterial');
street('y',338,291,350);
street('y',377,291,350,'commercial');
street('x',321,332,407);
street('y',407,291,350);
street('y',207,291,350);
street('y',237,291,350,'arterial');
street('x',320,159,247);
street('y',181,320,350);
street('y',96,306,350);
street('y',32,254,350);
street('x',329,0,96,'residential',-3);
street('x',254,0,32);
street('y',73,242,282);
street('x',265,32,73);
street('x',280,32,73);
street('y',69,168,201);
street('x',134,15,45);
street('y',77,329,350);
connect([300,164],[285,173],[286,194]);
connect([275,82],[281,102],[279,126],[279,142],junction(105,0));
street('x',201,0,90,'commercial',2);
street('y',45,0,201);
street('x',72,0,45);
street('x',109,0,68);
street('x',168,0,79);
street('y',15,72,254);

street('y',145,206,238);

const site = (key: string, label: string, x: number, y: number, clear = 1) =>
  ({buildingId: 'dbq-' + key, label, x, y, clear});
export const displays = [{assetId:'barricade', x:285,y:146}, {assetId:'sawhorse', x:285,y:140}];
export const slabs = Array.from({length:6}, (_,i) => ({
  assetId:'lava-crust', x:237 - 4*(i%3) - (i<3 ? 0 : 2), y:i<3 ? 55 : 51,
}));

export function fixtures(town: Town, pins: CityPlanProp[]) {
  return pins.map(pin => {
    const p = town.props.find(p => p.assetId === pin.assetId && Math.hypot(p.x+p.w/2-pin.x,p.y+p.d/2-pin.y)<.01);
    if (!p) throw Error('Missing Dubuque fixture at ' + pin.x + ', ' + pin.y);
    return p;
  });
}

// The west crest, the Hill junction and the flats are 258, 231 and 186 m.
// Compress the highway run more than its drop. The sharper cross slope at
// Fourth carries the cable cars while Dodge follows the gentler valley.
function road(x: number, y: number) {
  const valley = smooth((y-248)/46);
  const dodge = 5.4*smooth((207-x)/111) + 3.5*smooth((105-x)/95);
  const bluff = 7.4*smooth((178-x-.27*(245-y))/48) + 1.7*smooth((125-x)/85);
  return .28 + valley*dodge + (1-valley)*bluff + 8*smooth((x-355)/75);
}

export const DUBUQUE: CityPlan = {
  id:'dubuque', name:'Dubuque', width:430, depth:350,
  standardJob:{
    destinationId:'gn-4854529', title:'One Minute Late',
    objective:'Driveway denied at 12:01. Drop two spans of the Julien. Settle five scores and spare the clock.',
  },
  perimeter: valleyPerimeter([[211,2,-1],[307,21,-1],[369.5,20.5,-1],[290.5,21.5,1]]),
  spawn:{x:12,y:290,heading:0}, streets, ramps, connectorClass:'commercial',
  land:[
    // Iowa bank with the Port, Ice Harbor and the lower levee.
    [[0,0],[286,0],[280,45],[268,76],[291,98],[306,141],[315,159],[322,187],
      [293,244],[283,252],[257,242],[251,248],[255,258],[282,267],[275,287],[275,303],[269,350],[0,350]],
    // Schmitt Island. US 61/151 is a through route even with the Julien out.
    [[298,23],[328,0],[349,0],[346,36],[354,73],[339,113],[319,136],[299,127],[308,99],[293,65]],
    [[390,0],[430,0],[430,350],[312,350],[320,321],[326,299],[326,285],[325,261],[338,230],[351,185],[365,127],[383,60]],
  ],
  water:[[[209,0],[213,0],[230,18],[250,23],[253,38],[251,63],[258,75],[272,64],[278,64],
    [270,74],[259,81],[253,77],[247,64],[248,41],[246,29],[227,23]]],
  bridges:[{name:'Julien Dubuque Bridge',axis:'x',at:291,from:275,to:326,piers:[286,315]}],
  rails:[{name:'Mississippi riverfront freight',axis:'y',at:270,from:108,to:238,
    consists:[{at:166,cars:['freight-locomotive','boxcar','boxcar','boxcar']}]}],
  parks:[
    {name:'Dodge turnaround',x:263,y:282,w:12,d:18,cover:'gravel'},
    {name:'Intermodal forecourt',x:283,y:137,w:12,d:13,cover:'gravel'},
    {name:'Green alley',x:219,y:48,w:22,d:10,cover:'gravel'},
    {name:'Town Clock Plaza',x:192,y:198,w:17,d:9,cover:'gravel'},
    {name:'Cable right of way',x:146,y:245,w:17,d:13},
    {name:'The old Pack',x:227,y:71,w:13,d:9,cover:'dirt'},
    {name:'Jackson Park',x:161,y:119,w:12,d:11,trees:9},
    {name:'Bee Branch',x:253,y:33,w:12,d:31,trees:11},
    {name:'Riverwalk',x:297,y:205,w:7,d:16,trees:5},
    {name:'Miller Riverview',x:331,y:59,w:8,d:23,trees:10},
    {name:'Schmitt Island fields',x:309,y:82,w:27,d:26},
  ],
  woods:[
    {name:'Illinois bluffs',x:386,y:71,w:44,d:180},
    {name:'South bluff',x:112,y:313,w:58,d:37},
    {name:'North ridge',x:50,y:0,w:62,d:81},
    {name:'Catfish Creek ridge',x:6,y:214,w:41,d:34},
    {name:'Fenelon hillside',x:121,y:245,w:17,d:16},
    {name:'Eagle Point approach',x:259,y:0,w:24,d:53},
    {name:'Schmitt Island timber',x:298,y:7,w:42,d:33},
  ],
  props:[...displays,...slabs],
  landmarks:[
    site('arena','Five Flags Arena',198,227,3), site('theater','Five Flags Theater',210.7,230,3),
    site('permit','Permit booth',201,193,3), site('clock','Town Clock',216,197,5),
    site('pauls','Paul’s Tavern',190,267), site('jule','The Jule',288,131,2),
    site('eagle','Eagle Country Market',225,37,2),
    site('upper','Fenelon Place',142,255), site('lower','Fourth Street Elevator',164,248),
    site('court','Dubuque County Courthouse',236,178,3), site('shot','Shot Tower',313,189,5),
    site('mill','Millwork District',258,126), site('mill','Sash and Door',285,110),
    site('hall','City Hall',194,120), site('parish','Cathedral',178,267),
    site('parish','North End parish',170,92), site('union','Bluff Credit Union',54,306),
    site('port','Port of Dubuque',280,212),
  ],
  cores:[{x:214,y:198,r:68},{x:223,y:75,r:39},{x:366,y:305,r:26}],
  frontages:[
    {x:151,y:118,w:118,d:162,limit:99,types:['bakery-walkup','brick-brewpub','storefront','corner-shop','rowhouse-unit']},
    {x:135,y:0,w:116,d:115,limit:50,types:['rowhouse-unit','corner-shop','cottage','storefront']},
    {x:0,y:0,w:145,d:293,limit:113,types:['ranch','cottage','rowhouse-unit','corner-shop']},
    {x:326,y:241,w:104,d:109,limit:26,types:['storefront','ranch','corner-shop']},
  ],
  fillCount:300, tightLots:true, shortBlocks:'narrow', block:{w:25,d:25},
  timeLimit:480, dollarTarget:4800,
  fitTerrain(town) {
    town.pavedWalks = true;
    // Keep every project fixture, planting and street light. Trim repeated
    // lot furniture after neighborhood dressing to fit the Suburb allowance.
    const budget = campaignLevelById('suburb').generation.dressingBudget;
    let excess = town.props.length - (budget-65);
    const optional = new Set(['vending','hvac','trash-can','pallet-stack','crate-stack','dumpster','traffic-barrel']);
    town.props = town.props.filter(p => {
      if (excess <= 0 || !optional.has(p.assetId)) return true;
      excess--;
      return false;
    });
    for (const b of town.buildings) if (b.archetypeId.startsWith('dbq-')) b.rooftop = [];
    for (const p of fixtures(town,displays)) {
      const width = p.assetId === 'barricade' ? 4.8 : 4.2;
      const depth = p.assetId === 'barricade' ? .55 : 1.85;
      p.x += (p.w-width)/2;
      p.y += (p.d-depth)/2;
      p.w = width;
      p.d = depth;
    }
    town.vehicles.push(createVehicle('bus',291.4,138.9,Math.PI),createVehicle('panel-van',192.4,274.6,0));
    gradeTown(town,(x,y) => road(x,y) + 1.4*Math.sin(.09*y)*smooth((145-x)/42),road);
    const plant = (id:string,x:number,y:number) => {
      if (town.props.length >= budget) return;
      // Awnings and porches can extend beyond the structural footprint.
      if (town.buildings.some(b=>b.decorBoxes.some(r=>aabbOverlap(x-1,y-1,2,2,r.x,r.y,r.w,r.d)))) return;
      sidewalkProp(town,id,x,y);
    };
    for (const [x,y] of [[196,188],[198,206],[218,193],[221,198],[220,204],[194,219],[218,241],[281,138],
      [292,150],[240,45],[222,51],[185,265],[185,275],[310,195],[292,211],[170,262],[278,220]])
      plant('mature-tree',x,y);
    for (let y=72;y<275;y+=11) for (const u of [0,30,52]) {
      const x=175 + u + .3*(y-185+.3*u) + 3.8;
      plant(u===30?'light':'mature-tree',x,y);
    }
    const panels = fixtures(town,slabs);
    // Use simulation time in both modes. Indirect hits and multiple pieces
    // broken on one tick each initiate exactly one flip.
    town.stepSite = (_,dt) => {
      for (const p of panels) if (p.broken && p.tipProgress !== 1)
        p.tipProgress = Math.min(1,(p.tipProgress ?? 0) + dt/.6);
      return 0;
    };
    dressSite('gn-4854529',town);
  },
};
