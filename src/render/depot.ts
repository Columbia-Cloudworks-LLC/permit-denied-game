import type { Town } from '../world/town';
import { spawnAsset } from '../world/catalog';
import { stampBrand } from '../world/regionalBrands';
import { createBuildingFromArchetype } from '../structure/building';
import { createVehicle } from '../vehicle/runtime';
import { drawGroundPoly } from './drawIso';
import type { HomeYardLayoutInputs } from '../game/session';
import { fitRepairYard, shopFront } from './repairYard';
import { depthKey } from '../world/iso';
import { yardDisplays } from './yardDisplays';

/** The clear east-west aisle is shared by every yard tier, including the longest lowboy. */
export function fitDepot(t: Town, options: HomeYardLayoutInputs) {
  const stage = options.stage ?? 1;
  const home=t.home!, shop=t.buildings[0], items=yardDisplays.get(home)!;
  const south=shop.y+shop.d*shop.cellSize;
  const teal=0x186259, yellow=0xffbd35;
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
    if(stage>=2) for(let i=0;i<7;i++) {
      drawGroundPoly(g,1+i*.8,16,.4,3.6,0xe7d39f,.75);
      drawGroundPoly(g,55+i*.8,16,.4,3.6,0xe7d39f,.75);
    }
  };
  for(const x of [4,26]) for(let i=0;i<3;i++) t.props.push(spawnAsset(i===0?'tires':i===1?'workbench':'crate-stack',x,6+i*2.3));
  for(const x of [1,28,57,91,107,131,160]) t.props.push(spawnAsset('light',x,35));
  const row=['pickup','panel-van','forklift','skid-steer','box-truck','pickup','excavator','dot-dump-truck'];
  for(let i=0;i<3+stage;i++) t.vehicles.push(createVehicle(row[i],58+i*4,30, -Math.PI/2,i%2));
  // A common front covers all five loading doors. installDisplays also drops
  // the lights, signage and shutters when the supporting wall is breached.
  items.push({key:'depot:'+stage, depth:depthKey(shop.x+shop.w*shop.cellSize+1,south+.1,4),
    run:g=>shopFront(g,shop.x,south,stage,shop.cellSize)});
  fitRepairYard(t, options);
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
