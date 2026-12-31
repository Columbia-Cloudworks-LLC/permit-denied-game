import type { Town } from './town';
import type { HomeYardLayoutInputs } from '../game/session';
import { weatherPresetFor } from './season';
import { createVehicle } from '../vehicle/runtime';
import { migrateVehicles } from '../vehicle/world';
import { seatOnTerrain } from './elevation';
import type { Dozer } from '../vehicle/dozer';
import { fitDepot } from '../render/depot';
import { installHall } from '../render/hall';
import { clamp } from '../game/math';
import { cellPresent, type Building } from '../structure/types';
import { rebuild } from './rebuild';
import { installDisplays } from '../render/displayStructures';
import { recordDamage, type Renewal } from '../game/renewal';

interface Parcel {
  building: Building;
  revision: number;
  base: number;
  // 0 = untouched, 1 = local repair, 2 = needs a new structure
  recorded: number;
}
interface Neighborhood {
  view: Town;
  cars: ReturnType<typeof convoy>;
  parked?: Town['vehicles'];
  parcels: Parcel[];
  closed: boolean;
}

const neighborhoods = new WeakMap<Town, Neighborhood>();

export function populateCommunity(town: Town, options: HomeYardLayoutInputs,
  populate: (town: Town, stage: number, event: string) => void) {
  const stage = options.stage ?? 1;
  const shop = town.buildings[0];
  shop.lotId='vp.shop';
  populate(town, stage, options.event ?? 'market');
  const home = town.home!;
  home.daylight = options.sky === 'night' ? 'overcast' : options.sky ?? 'golden-hour';
  town.weather = weatherPresetFor('summer', options.conditions ?? 'clear', town.climate);
  installHall(town, options);
  fitDepot(town, options);
  installDisplays(town,options);
  rebuild(town,options.renewal ?? {lots:{},level:1,key:false},stage);
  migrateVehicles(town);
  // Breakaway fasteners on the town's prefab walls. Preserve material ratios, the
  // original proving-ground specimens and the exact county tuning outside home.
  for(const b of town.buildings) if(b.lotId?.startsWith('vp.')) {
    for(const c of b.cells) {
      c.hp *= .45;
      c.maxHp *= .45;
      if(c.cladding) { c.cladding.hp *= .45; c.cladding.maxHp *= .45; }
    }
  }
  // Only moving traffic is scenic. Every wall and parked machine belongs to the solver.
  const view: Town = Object.create(town);
  const parcels = town.buildings.filter(b=>b.lotId?.startsWith('vp.')).map(building=>({
    building, revision:building.visualRevision, base:building.cells.filter(cellPresent).length, recorded:0,
  }));
  neighborhoods.set(town,{view,cars:convoy(stage),parcels,closed:false});
  advanceTraffic(town,{x:town.spawnX,y:town.spawnY},0);
}

export function communityView(town: Town) {
  const hood = neighborhoods.get(town);
  if (!hood) return town;
  if (hood.parked !== town.vehicles) {
    hood.view.vehicles = hood.closed ? town.vehicles : [...town.vehicles,...hood.cars.map(c=>c.vehicle)];
    hood.parked = town.vehicles;
  }
  return hood.view;
}

/** Inspect only changed structures. A cracked wall can subsequently become a full rebuild.
 * Each stable lot can request at most one work order per visit. */
export function surveyDamage(town:Town, ledger?:Renewal) {
  const hood=neighborhoods.get(town);
  if (!hood) return;
  for(const site of hood.parcels) {
    const b=site.building;
    if(site.recorded===2 || site.revision===b.visualRevision) continue;
    site.revision=b.visualRevision;
    let solid=0, cracked=false;
    for(const c of b.cells) {
      if(cellPresent(c)) solid++;
      if(c.state==='cracked') cracked=true;
    }
    const lost=site.base-solid;
    if(!b.fullyDown && !cracked && lost<=0) continue;
    const grade=b.fullyDown || lost>=Math.min(4,Math.max(1,Math.ceil(site.base*.15))) ? 2 : 1;
    if(grade<=site.recorded) continue;
    site.recorded=grade;
    if(!hood.closed) {hood.closed=true;hood.parked=undefined;}
    if(ledger) recordDamage(ledger,b.lotId!,grade===2);
  }
}

export function workInProgress(town:Town) {
  return neighborhoods.get(town)?.closed ?? false;
}

// Right-hand circulation. A continuous rounded rectangle keeps every turn inside the
// ten-unit street. No reversing, spawning in front of the player or competing for dispatch.
function lane(distance: number, reverse: boolean) {
  const radius = reverse ? 7 : 3, arc = radius*Math.PI/2;
  const length = 2*(228+140)+4*arc;
  let s = ((reverse ? -distance : distance)%length + length)%length;
  const x0 = -7, y0 = -5;
  let x=x0, y=y0-radius, heading=0;
  for (let edge=0; edge<4; edge++) {
    const span = edge%2 ? 140 : 228;
    const along = Math.min(span,s);
    x+=along*Math.cos(heading); y+=along*Math.sin(heading);
    if ((s-=span)<=0) break;
    const a = heading+Math.min(s,arc)/radius;
    x+=radius*(Math.sin(a)-Math.sin(heading));
    y+=radius*(Math.cos(heading)-Math.cos(a));
    heading=a;
    if ((s-=arc)<=0) break;
  }
  return {x,y,heading: heading + (reverse ? Math.PI : 0)};
}

function convoy(stage: number) {
  const models=['pickup','hatchback','panel-van','car','pickup','car','box-truck','hatchback','pickup','car','panel-van','pickup'];
  const n = 6+Math.min(6,stage*2);
  return models.slice(0,n).map((id,i) => ({
    vehicle:createVehicle(id,0,0,0,i%2), distance: Math.floor(i/2)*1520/n + (i%2 ? 86 : 22),
    reverse: !!(i%2), speed: 4.8,
  }));
}

export function advanceTraffic(town: Town, d: Pick<Dozer,'x'|'y'>, dt: number) {
  const hood=neighborhoods.get(town);
  if (!hood || hood.closed) return;
  for (const car of hood.cars) {
    const v = car.vehicle;
    const ahead = lane(car.distance+4, car.reverse);
    const gap = Math.hypot(d.x-ahead.x,d.y-ahead.y);
    const queued = hood.cars.some(o=>o!==car && car.reverse===o.reverse && Math.hypot(o.vehicle.x-ahead.x,o.vehicle.y-ahead.y)<3.7);
    car.speed += clamp((queued || gap<3.9 ? 0 : 4.8)-car.speed,-8*dt,2*dt);
    const step=car.speed*dt;
    car.distance+=step;
    Object.assign(v,lane(car.distance,car.reverse));
    v.odo+=step;
    if (town.network.grade) seatOnTerrain(town.network.grade,v);
  }
}
