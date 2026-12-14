import type { Graphics } from 'pixi.js';
import type { HomeYardLayoutInputs } from '../game/session';
import type { HomeZone, Town } from '../world/town';
import { createBuildingFromArchetype } from '../structure/building';
import { stampBrand } from '../world/regionalBrands';
import { createVehicle } from '../vehicle/runtime';
import { depthKey, worldToScreen } from '../world/iso';
import { drawCow } from './cow';
import { drawGroundPoly, drawIsoBox } from './drawIso';
import { yardDisplays } from './yardDisplays';
import { spawnAsset } from '../world/catalog';

const cream = 0xffe5ac, red = 0xc04934, brass = 0xe89a35, pine = 0x164b46;
function rack(g: Graphics, x: number, y: number, n: number, stage: number) {
  drawGroundPoly(g,x-.3,y-.2,7.4,1.3,0x221e14,.4);
  for (const dx of [0,6.6]) drawIsoBox(g,x+dx,y,.18,.5,0,3.3,brass,pine,0x1d2727);
  drawIsoBox(g,x,y,6.8,.19,.62,2.53,pine,0x153a39,0x674326);
  drawIsoBox(g,x-.3,y-.18,7.4,.95,3.14,.15,red,0x833320,0xa43a27);
  for(let i=0;i<3;i++){
    const u=x+.32+i*.87;
    drawIsoBox(g,u,y+.2,.73,.06,1.25+i*.22,1.06,cream,cream,cream);
    drawIsoBox(g,u+.12,y+.27,.45,.04,1.84+i*.22,.28,pine,[pine,red,brass][i],pine);
    drawIsoBox(g,u+.33,y+.28,.08,.03,2.18+i*.22,.09,red,red,red);
  }
  for(let i=0;i<Math.min(9,n);i++){
    const u=x+3.1+i%3*1.12,z=2.35-Math.floor(i/3)*.7;
    drawIsoBox(g,u,y+.25,1,.06,z,.53,cream,cream,cream);
    drawIsoBox(g,u+.08,y+.32,.84,.04,z+.34,.16,pine,[red,pine,0x2c6295][i%3],pine);
    for(let k=0;k<5;k++) drawIsoBox(g,u+.19+k*.13,y+.32,.07,.03,z+.08,.19,pine,pine,pine);
  }
  if(stage>=3) drawIsoBox(g,x-.5,y-.55,7.8,1.65,3.31,.1,0x44958a,pine,0x1f3936);
}

function trailer(g: Graphics, label: string) {
  drawGroundPoly(g,45.4,14,5.2,2.3,0x191720,.35);
  drawIsoBox(g,45.5,14,5.5,2,.36,.36,brass,0x9a5222,0xe5a22c);
  for(const x of [46.3,47.2,49.8]){
    const p=worldToScreen(x,16,.4);
    g.ellipse(p.x,p.y,8,10).fill(0x23292c).ellipse(p.x,p.y,4,5).fill(0x97978e);
  }
  if(label==='Pocket Holstein'){
    const p=worldToScreen(48,15,1);
    drawCow(g,p.x,p.y,.43);
  }else{
    drawIsoBox(g,46.4,14.25,2.9,1.5,.73,1.75,cream,0xa97740,0xc5955d);
    for(const x of [46.7,48.85]) drawIsoBox(g,x,14.21,.16,1.58,.73,1.79,red,red,red);
    drawIsoBox(g,47.4,15.77,1,.07,1.25,.55,cream,cream,cream);
  }
}

/** The shelf remains at its original address when the archives open behind it. */
export function installHall(t: Town, options: HomeYardLayoutInputs) {
  const stage=options.stage ?? 1, home=t.home!, shipment=options.visit?.delivery;
  const walls: HomeZone[]=[{x:31,y:10,w:6.9,d:.65}];
  const items=yardDisplays.get(home) ?? [];
  items.push({key:'board:'+stage+':'+options.countiesCleared,depth:depthKey(34.5,10.5,1),
    run:g=>rack(g,31,10,options.countiesCleared,stage)});
  home.pads.push({x:31,y:11,w:7,d:2,color:pine,label:stage>=4?'MUSEO · J':'TABLÓN · J'});
  t.ground.push({x:29,y:1,w:26,d:17,cover:stage>=2?'concrete':'gravel',z:.011,heading:0,seed:337});
  if(stage>=2) {
    const host=stage>=4?'community-hall':'contractor-workshop';
    const b=createBuildingFromArchetype(host,stage>=4?'Museo de Obras Públicas':'Restauración',39,2);
    b.lotId='vp.archive';
    b.wallColor=0xf1bb72;
    stampBrand(b,{id:'hall',label:b.name,signText:stage>=4?'MUSEO':'TALLER',faceColor:pine,trimColor:brass,
      textColor:cream,fasciaColor:pine,hostBuildingIds:[host]});
    delete b.brandId;
    t.buildings.push(b);
    for (const x of [30,54]) t.props.push(spawnAsset('light',x,12));
  }
  if(stage>=3) {
    const shed=createBuildingFromArchetype('detached-garage','Archivo Fotográfico',31,2);
    shed.lotId='vp.photo';
    shed.wallColor=0x86b0a2;
    t.buildings.push(shed);
  }
  if(stage>=5) {
    const v=createVehicle('tractor',41,14);
    t.vehicles.push(v);
    home.pads.push({x:39,y:15,w:4,d:1.4,color:brass,label:'Nº 001'});
  }
  if(shipment) {
    t.vehicles.push(createVehicle('pickup',52.5,15));
    items.push({key:'load:'+shipment,depth:depthKey(48,15,1),run:g=>trailer(g,shipment)});
    home.pads.push({x:45,y:16.5,w:9,d:1.8,color:red,label:shipment.toUpperCase()});
    walls.push({x:45.5,y:14,w:5.5,d:2});
  }
  yardDisplays.set(home,items);
  return walls;
}
