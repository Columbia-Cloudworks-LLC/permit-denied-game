import type { Town, HomeZone } from './town';
import type { HomeYardLayoutInputs } from '../game/session';
import { weatherPresetFor } from './season';
import { createVehicle } from '../vehicle/runtime';
import { migrateVehicles } from '../vehicle/world';
import { vehicleDefinition } from '../vehicle/definitions';
import { seatOnTerrain } from './elevation';
import type { Dozer } from '../vehicle/dozer';
import { fitDepot } from '../render/depot';
import { installHall } from '../render/hall';
import { clamp } from '../game/math';

type Inventory = Pick<Town, 'buildings' | 'vehicles' | 'props'>;
interface Neighborhood {
  view: Town;
  streets: Inventory;
  base: Inventory;
  walls: HomeZone[];
  cars: ReturnType<typeof convoy>;
}

// Scenery belongs to the renderer and has simple solid boundaries. It is never a target for
// the structural solver, debris, attachment queries, escrow, towing or demolition statistics.
const neighborhoods = new WeakMap<Town, Neighborhood>();

export function populateCommunity(town: Town, options: HomeYardLayoutInputs,
  populate: (town: Town, stage: number, event: string) => void) {
  const stage = options.stage ?? 1;
  const counts = [town.buildings.length, town.props.length, town.vehicles.length];
  populate(town, stage, options.event ?? 'market');
  const home = town.home!;
  home.daylight = options.sky === 'night' ? 'overcast' : options.sky ?? 'golden-hour';
  town.weather = weatherPresetFor('summer', options.conditions ?? 'clear', town.climate);
  const walls = installHall(town, options);
  fitDepot(town, stage);
  const shop = town.buildings[0];
  walls.push({x:shop.x,y:shop.y,w:shop.w*shop.cellSize,d:shop.d*shop.cellSize});
  // Masonry and basins, distinct from grass and drive-through canopies.
  walls.push({x:90.5,y:108,w:6,d:6});
  if (stage>=4) walls.push({x:78,y:108,w:6,d:6},{x:84.5,y:125.8,w:5.2,d:3.6});
  if (stage>=5) walls.push({x:103,y:108,w:6,d:6},{x:91,y:125,w:6,d:6});
  const streets: Inventory = {
    buildings: town.buildings.splice(counts[0]),
    props: town.props.splice(counts[1]),
    vehicles: town.vehicles.splice(counts[2]),
  };
  const view: Town = Object.create(town);
  Object.assign(view, streets);
  migrateVehicles(view);
  streets.props = view.props;
  for (const b of streets.buildings) walls.push({x:b.x, y:b.y, w:b.w*b.cellSize, d:b.d*b.cellSize});
  for (const v of streets.vehicles) {
    const def = vehicleDefinition(v.definitionId);
    const turn = Math.abs(Math.sin(v.heading)) > .7;
    const w = (turn ? def.width : def.length)*v.scale, d = (turn ? def.length : def.width)*v.scale;
    walls.push({x:v.x-w/2, y:v.y-d/2, w,d});
  }
  const cars = convoy(stage);
  streets.vehicles.push(...cars.map(c => c.vehicle));
  const hood = {view, streets, walls, cars, base: {buildings: [], props: [], vehicles: []}};
  neighborhoods.set(town, hood);
  advanceTraffic(town, {x:town.spawnX,y:town.spawnY}, 0);
}

/** Preserve frame-to-frame object identities for Pixi caches. A lane reset replaces whole arrays. */
export function communityView(town: Town) {
  const hood = neighborhoods.get(town);
  if (!hood) return town;
  const {view, streets, base} = hood;
  if (base.buildings !== town.buildings || base.props !== town.props || base.vehicles !== town.vehicles) {
    view.buildings = [...town.buildings, ...streets.buildings];
    view.props = [...town.props, ...streets.props];
    view.vehicles = [...town.vehicles, ...streets.vehicles];
    hood.base = {buildings:town.buildings,props:town.props,vehicles:town.vehicles};
  }
  return view;
}

export function resolveCommunityContact(town: Town, d: Dozer) {
  const hood = neighborhoods.get(town);
  if (!hood) return;
  for (const b of hood.walls) {
    const l = d.x-b.x+.94, r = b.x+b.w+.94-d.x, t = d.y-b.y+.94, bottom = b.y+b.d+.94-d.y;
    const hit = Math.min(l,r,t,bottom);
    if (hit <= 0) continue;
    if (l === hit || r === hit) {
      d.x += l === hit ? -hit : hit;
      d.vx = l === hit ? Math.min(d.vx,0) : Math.max(d.vx,0);
    } else {
      d.y += t === hit ? -hit : hit;
      d.vy = t === hit ? Math.min(d.vy,0) : Math.max(d.vy,0);
    }
  }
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
  if (!hood) return;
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
