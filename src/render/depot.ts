import type { Town } from '../world/town';
import { spawnAsset } from '../world/catalog';
import { stampBrand } from '../world/regionalBrands';
import { createBuildingFromArchetype } from '../structure/building';
import { createVehicle } from '../vehicle/runtime';
import { drawGroundPoly, drawIsoBox } from './drawIso';
import { depthKey } from '../world/iso';
import { yardDisplays } from './yardDisplays';
import { DetailPen } from './facadeDetails';

/** The clear east-west aisle is shared by every yard tier, including the longest lowboy. */
export function fitDepot(t: Town, stage:number) {
  const home=t.home!, shop=t.buildings[0], items=yardDisplays.get(home)!;
  const south=shop.y+shop.d*shop.cellSize;
  const teal=0x186259, yellow=0xffbd35, steel=0x363e42;
  const oldGround=t.placeGround;
  t.placeGround=(g,town)=>{
    oldGround?.(g,town);
    for(const x of [5,24,47,69,90,113,137,159]){
      for(let i=0;i<4;i++) drawGroundPoly(g,x+i*4,21,.9,.12,0xf0d98c,.9);
    }
    for(let x=56;x<=164;x+=4) {
      drawGroundPoly(g,x,28,.11,6,0xf8e5ab,.7);
      drawGroundPoly(g,x+.8,33.5,2.4,.24,yellow,.87);
    }
    for(const x of [home.apron.x-1,home.apron.x+home.apron.w+.85])
      drawGroundPoly(g,x,home.apron.y,.18,home.apron.d,0xffcb25);
    if(stage>=2) for(let i=0;i<7;i++) {
      drawGroundPoly(g,1+i*.8,16,.4,3.6,0xe7d39f,.75);
      drawGroundPoly(g,55+i*.8,16,.4,3.6,0xe7d39f,.75);
    }
  };
  for(const x of [4,26]) for(let i=0;i<3;i++) t.props.push(spawnAsset(i===0?'tires':i===1?'workbench':'crate-stack',x,6+i*2.3));
  for(const x of [1,28,57,91,107,131,160]) t.props.push(spawnAsset('light',x,35));
  const row=['pickup','panel-van','forklift','skid-steer','box-truck','pickup','excavator','dot-dump-truck'];
  for(let i=0;i<3+stage;i++) t.vehicles.push(createVehicle(row[i],58+i*4,30, -Math.PI/2,i%2));
  // Three roll-up doors and a porcelain shop sign on the service face. Keep their
  // paint behind the cab when the player stops on the apron.
  items.push({key:'depot:'+stage,depth:depthKey(shop.x+shop.w*shop.cellSize+1,south+.1,4),run:g=>{
    const pen=new DetailPen(g,(u,v,out=0)=>({x:9+u,y:south+out,z:v}),1,14);
    for(const x of [0,5,10]){
      pen.rect(x,0,4,2.1,steel);
      const lift=stage>=3?1.3:stage===2?.7:.1;
      for(let i=lift;i<2.02;i+=.23)pen.rect(x+.13,i,3.74,.21,stage>=3?0x398979:0x8e9c93);
      for(const j of [x,x+3.85]) pen.rect(j,0,.15,2.1,yellow);
    }
    pen.box(-.25,.08,2.12,14.5,.58,.2,yellow);
    pen.rect(1.8,2.32,10.4,1.54,teal,1.5);
    pen.label('HEAVY SHOP',2.52,1.06,0xffe6a1,1.53);
    if(stage>=4) {
      drawIsoBox(g,8.4,south,15.2,1.4,2.13,.13,0x23897a,teal,steel);
      for(const x of [8.6,23.2]) drawIsoBox(g,x,south+1,.16,.18,0,2.2,yellow,teal,steel);
    }
  }});
  if(stage>=2){
    for(let i=0;i<4;i++)t.props.push(spawnAsset(i%2?'tires':'pallet-stack',60+i*3.4,4));
    t.vehicles.push(createVehicle('forklift',59,8,1.4));
  }
  for(const [i,x] of [91,118,141].entries()){
    if(stage<i+3) continue;
    const id=['farm-equipment-shed','steel-warehouse','contractor-workshop'][i];
    const b=createBuildingFromArchetype(id,['Lavado','Refacciones','Ensambles'][i],x,26);
    b.lotId='vp.hq-'+i;
    b.wallColor=0xe1b55e;
    stampBrand(b,{id:b.lotId,label:b.name,signText:b.name.toUpperCase(),faceColor:teal,trimColor:yellow,textColor:0xffedbf,fasciaColor:teal,hostBuildingIds:[id]});
    delete b.brandId;
    t.buildings.push(b);
    t.vehicles.push(createVehicle(i===0?'pickup':'forklift',x-3,28,Math.PI/2));
    for(let n=0;n<3;n++) t.props.push(spawnAsset(n===1?'tires':'crate-stack',x-2,31+n*1.5));
  }
}
