import { gradeTown, smooth } from './grading';
import type { Renewal } from '../game/renewal';
import { createBuildingFromArchetype } from '../structure/building';
import type { Building } from '../structure/types';
import { createVehicle } from '../vehicle/runtime';
import { archetypeById } from './archetypes';
import { spawnAsset } from './catalog';
import { stampBrand } from './regionalBrands';
import type { Town } from './town';
import { finishVilla } from './villaArt';
import { bays, shell } from './villaParts';

// No geometry enters the ledger. These weak keys describe this survey only.
const workSites=new WeakSet<Building>();

/** Resolve once after rebuilding. Bind mounted art to the returned cells, never
 * to a discarded wall that used to stand on a construction pad. */
export function fixture(t:Town,id:string) {
  return t.buildings.find(b=>b.lotId===id&&!workSites.has(b));
}

/** Reuse the exact graded envelope. Even a large hotel has a single-storey
 * replacement crew, with a bounded number of independently knockable posts. */
function workSite(t:Town,b:Building) {
  const timber=b.kind==='house' || b.lotId==='vp.marisol';
  const f=shell(t,{id:b.lotId!,label:'Obra · '+b.name,x:b.x,y:b.y,w:b.w,d:b.d,
    cs:b.cellSize,material:timber?'timber':'steel',posts:bays(b.w,b.d)});
  f.elev=b.elev;
  workSites.add(f);
  if (f.w>=4 && f.d>=3) {
    const x=f.x+f.cellSize*f.w/2, y=f.y+f.cellSize*f.d/2;
    t.props.push(spawnAsset(timber?'lumber':'pallet-stack',x-.95,y-.48));
    if (f.w>=7) t.props.push(spawnAsset('workbench',x+1.45,y-.33));
    if (f.d>=6) t.props.push(spawnAsset('ladder',x-.68,y-1.57));
    for (const p of [f.x,f.x+f.w*f.cellSize-.75])
      t.props.push(spawnAsset('traffic-barrel',p,b.y+b.d*b.cellSize-.9));
  }
  return f;
}

function publicWorks(t:Town,level:number) {
  const label=['','Contratistas','Departamento de Reconstrucción','Depósito Municipal',
    'Reconstrucción · 24 horas','Instituto de Reconstrucción Avanzada'][level];
  function office(id:string,host:string,x:number,front:number,name:string,sign:string) {
    const a=archetypeById(host);
    const b=createBuildingFromArchetype(host,name,x,front-a.d*(a.cellSize??1.15));
    b.lotId=id;
    b.wallColor=0xeed29d;
    stampBrand(b,{id,label:name,signText:sign,faceColor:0x155960,trimColor:0xfdb133,
      textColor:0xfff6d6,fasciaColor:0x117174,hostBuildingIds:[host]});
    delete b.brandId;
    t.buildings.push(b);
  }
  t.ground.push({cover:level<3?'gravel':'parking',x:51,y:148,w:37,d:15,z:.01,seed:690,heading:0});
  // A crew, then the office, then a store and finally a prefabrication shop.
  const vehicles=['pickup','panel-van','forklift','skid-steer','box-truck'];
  for(let i=0;i<level;i++) {
    const v=createVehicle(vehicles[i],53+i*3.25,160.1,Math.PI/2,i%2);
    v.yardOwner='villa';
    t.vehicles.push(v);
  }
  for(let i=0;i<3;i++) t.props.push(spawnAsset(['lumber','pallet-stack','crate-stack'][i],68,149+i*2.8));
  if(level>=2) office('vp.department',['','','campus-office','permit-office','public-works-office','village-hall'][level],
    73,160,label,level===5?'INSTITUTO':'RECONSTRUCCION');
  if(level>=3) office('vp.parts','detached-garage',61,156.8,'Refacciones Municipales','REPUESTOS');
  if(level>=4) office('vp.fabrication','steel-warehouse',52,156.8,'Prefabricados','FACHADAS');
  if(level===5) {
    t.props.push(spawnAsset('model-town',84,157),spawnAsset('garden-bench',84,159));
  }
}

function civicHardware(t:Town,stage:number) {
  const octagon=[{x:0,y:3},{x:1,y:1},{x:3,y:0},{x:5,y:1},{x:6,y:3},{x:5,y:5},{x:3,y:6},{x:1,y:5}];
  t.buildings.push(shell(t,{id:'vp.kiosk',label:'Kiosco',x:90,y:107.5,w:7,d:7,posts:octagon}));
  if(stage>=5) t.buildings.push(shell(t,{id:'vp.pavilion',label:'Pabellón Inaugural',x:90.5,y:124.5,w:7,d:7,posts:octagon}));
  if(stage>=4) t.buildings.push(shell(t,{id:'vp.statue',label:'Progreso',x:84.6,y:126.1,w:5,d:3,material:'block'}));
  for(const [i,x] of [81,106].entries()) if(stage>=4+i) {
    t.buildings.push(shell(t,{id:i?'vp.fountain-2':'vp.fountain',label:'Fuente '+(i+1),x:x-3,y:108,w:6,d:6,material:'block'}));
  }
  t.buildings.push(shell(t,{id:'vp.stadium',label:'Gradas · Los Bandidos',x:7,y:125,w:26,d:stage<3?1:stage<5?3:5,
    material:stage<3?'timber':'block'}));
  if(stage>=3) t.buildings.push(shell(t,{id:'vp.concessions',label:'Elotes',x:33.5,y:126,w:5,d:3,material:'timber'}));
  if(stage>=4) t.buildings.push(shell(t,{id:'vp.replay',label:'Repetición',x:30,y:92,w:3,d:2}));
  t.buildings.push(shell(t,{id:'vp.scoreboard',label:'Marcador',x:stage===1?19:17,y:91.6,
    w:stage===1?6:10,d:1,posts:bays(stage===1?6:10,1)}));
}

function improvedProperty(t:Town,b:Building,count:number) {
  const id=b.lotId!;
  if(id==='vp.rafa'){
    // A spare bay on the west strip fits even after the north wing opens.
    const bay=createBuildingFromArchetype('detached-garage','El otro taller',-1.45,-29);
    bay.lotId='vp.spare';
    bay.wallColor=0xe1bb81;
    t.buildings.push(bay);
    if(count>=2) t.props.push(spawnAsset('tool-chest',-.9,-23.9),spawnAsset('tires',.42,-23.85));
    if(count>=5) t.props.push(spawnAsset('pallet-stack',-1.4,-32),spawnAsset('crate-stack',.8,-32));
  }
  if(id.startsWith('vp.jacaranda-')&&count>=2) {
    t.props.push(spawnAsset('flower-border',b.x-.05,b.y+b.d*b.cellSize+1.4));
  }
  // The new shade of stucco and fascia survives beyond opening day.
  const paint=[0xb95037,0x117174,0x274c74,0x983753][count%4];
  b.wallColor=[0xf2c066,0x91c3b7,0xffdfb4,0xe5a181][(count+b.w)%4];
  b.fasciaColor=paint;
  b.facadeDetails=b.facadeDetails.map(d=>d.kind==='signboard'||d.kind==='marquee'||d.kind==='rooftop-sign'
    ?{...d,faceColor:paint,textColor:0xfff6d6}:d);
  b.visualRevision++;
}

/** Recreate this arrival from immutable survey coordinates and compact work orders. */
export function rebuild(t:Town,state:Renewal,stage:number) {
  publicWorks(t,state.level);
  civicHardware(t,stage);
  const works:Building[]=[], open:Building[]=[];
  for(let i=0;i<t.buildings.length;i++){
    const b=t.buildings[i], id=b.lotId;
    if(!id?.startsWith('vp.')||/^vp\.(rack|key|trophy|freight|display|souvenir)/.test(id))continue;
    const order=state.lots[id];
    if(!order)continue;
    if(order.phase==='work') {
      const f=workSite(t,b);
      t.buildings[i]=f;
      works.push(f);
    } else {
      if(!b.ownShell) improvedProperty(t,b,order.count);
      if(order.phase==='open') open.push(b);
    }
  }
  finishVilla(t,stage,state,works,open);
  // Grade all pads once the new works and every freestanding sign are in place.
  const relief=(x:number,y:number) => smooth((-x-18)/37)*(2.2+1.3*Math.sin(y*.086))
    + smooth((-y-39)/20)*2.9 + smooth((x-228)/22)*(1.3+.7*Math.cos(y*.12));
  gradeTown(t,relief,relief);
}
