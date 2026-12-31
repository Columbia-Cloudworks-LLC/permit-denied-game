import { DemolitionJob } from './job';
import { ISO_W, ISO_H } from './constants';
import { clamp, wrapAngle } from './math';
import type { ParticlePool } from '../fx/particles';
import { PileField } from '../sim/pile';
import { createBuilding, createBuildingFromArchetype, applyCellDamage } from '../structure/building';
import { cellWorldBox, cellPresent, type Building, type WorldEvent } from '../structure/types';
import { createVehicle, stepVehicle, wreckFromAbove } from '../vehicle/runtime';
import type { VehicleState } from '../vehicle/types';
import { boxContact, vehicleBoxes, type VehicleBox } from '../vehicle/world';
import { archetypeById } from '../world/archetypes';
import { spawnAsset } from '../world/catalog';
import { emptyTerrain, linePoints, pt, RoadBuilder } from '../world/roads';
import { emptyGrassGrid } from '../world/terrain';
import type { Town } from '../world/town';
import type { Dozer } from '../vehicle/dozer';
import { CrossingCard, dressCrossing } from '../render/publicWorks';

const NORTH = -Math.PI / 2;
const START = [29.5, 32, 34.5] as const;
type Phase = 'waiting' | 'approach' | 'blocked' | 'turn' | 'clearing' | 'patrol' | 'complete' | 'disabled';
interface Driver { v: VehicleState; phase: Phase; stop: number; }
function unit(v: VehicleState): Driver { return { v, phase: 'waiting', stop: 0 }; }

function overlaps(v: VehicleState, q: VehicleBox) {
  return vehicleBoxes(v).some(b => !v.parts[b.part!]!.detached && boxContact(q, b));
}

/** The orange blade faces out toward the right shoulder on the northbound pass. */
function wing(v: VehicleState): VehicleBox {
  return { x: v.x + Math.cos(v.heading) * 2.7, y: v.y + Math.sin(v.heading) * 2.7,
    z: v.elev, w: .32, d: 3.65, h: .77, heading: v.heading + .54 };
}

function steer(v: VehicleState, target: number, speed: number, dt: number, tracked = false) {
  const error = wrapAngle(target - v.heading);
  if (tracked) v.heading += clamp(error, -2 * dt, 2 * dt);
  v.control = { speed, steer: tracked ? 0 : clamp(error * 1.75, -.65, .65), accel: 9 };
  v.sleeping = false;
  v.rest = 0;
}

export class PublicWorks extends DemolitionJob {
  readonly truck = createVehicle('dot-dump-truck', 32, 33.6, Math.PI);
  readonly load = createVehicle('car', 33.15, 24.6, NORTH, 1);
  readonly plow = unit(createVehicle('skid-steer', 49, 30.7, Math.PI));
  readonly police = unit(createVehicle('police-cruiser', 13, 31.35, 0));
  lane = 2;
  time = 0;
  started = false;
  touched = false;
  released = false;
  fired = false;
  countyImpact = false;
  private eligible = false;
  private strike?: { b: Building; x: number; y: number; nx: number; ny: number; speed: number; county: boolean };
  private readonly pieCells;
  private readonly pieHp;
  hit = '';
  private dispatch = '';
  private until = 0;
  private skidTime = 0;
  cue?: 'dispatch' | 'alert' | 'clear';
  private nudged = false;
  private arrest = 0;
  readonly scrubs: {x:number; y:number; heading:number}[] = [];
  get blade() { return wing(this.plow.v); }
  private card?: CrossingCard;

  bind(pick: (lane: number) => void, reset: () => void) {
    this.card = new CrossingCard(this, pick, reset);
  }
  paint(el: HTMLElement, progress: number) { this.card?.paint(el, progress); }
  capture(canvas: HTMLCanvasElement) { this.card?.capture(canvas); }
  receipt(elapsed: number, cash: number) { return this.card?.receipt(elapsed, cash) ?? ''; }

  private width = 0;
  private height = 0;

  /** Refit after a phone rotation without fighting the driver's zoom. */
  fit(width: number, height: number, current: number) {
    if (width === this.width && height === this.height) return current;
    this.width = width;
    this.height = height;
    return clamp(Math.min(width / 974, height / 710), .28, 1.18);
  }

  /** Look through the intersection on approach and keep both machines
   * on screen for the shot. Resume following the driver outside the site. */
  frame(focus: {x: number; y: number}, zoom: number, w: number, h: number) {
    // In portrait, a bias towards the driver cuts both the destination and
    // the plow off the right edge. Frame the entire approach, then release
    // the camera to follow normally when the driver leaves the junction.
    const dx = 1.45 * ISO_W * zoom - focus.x, dy = 61 * ISO_H * zoom - focus.y;
    const follow = clamp((this.plow.v.x - 34) / 15, 0, 1);
    const bias = .81 + .19 * follow;
    focus.x += clamp(dx * bias, -w * .435, w * .435);
    focus.y += clamp(dy * .84, -h * .27, h * .27);
  }

  constructor(target: Building, readonly pie: Building, private readonly town: Town) {
    super(target);
    this.pieCells = pie.cells.filter(cellPresent);
    this.pieHp = this.pieCells.reduce((sum,c) => sum+c.hp, 0);
    this.truck.parkingBrake = true;
    this.truck.scale = 1.8;
    this.plow.v.scale = 1.48;
    this.load.paid = true;
    wreckFromAbove(this.load, 8);
    for (let i = 0; i < 40; i++) stepVehicle(this.load, 1 / 60);
    this.load.pendingCash = 0;
    town.vehicles.push(this.truck, this.load, this.plow.v, this.police.v);
    town.wallStrike = (v, b, x, y, nx, ny, speed) => {
      if ((b !== this.target && b !== pie) || (v !== this.load && v !== this.truck) || speed < 1.8) return;
      if (!this.strike || this.strike.speed < speed)
        this.strike = { b, x, y, nx, ny, speed, county: v === this.load && this.skidTime > 0 && !v.bladeHold };
    };
    town.stepSite = (d, dt, particles, events) => this.step(d, dt, particles, events);
  }

  get pieSafe() { return this.pieCells.every(cellPresent) && this.pieCells.reduce((sum,c) => sum+c.hp, 0) >= this.pieHp - .01; }
  get county() { return this.eligible && this.countyImpact && !this.touched; }
  override get payout() { return super.payout + (this.pieSafe ? 350 : 0) + (this.county ? 900 : 0); }
  stage(d: Dozer, lane: number) {
    if (this.started || !Number.isInteger(lane) || START[lane] === undefined) return;
    this.lane = lane;
    d.x = START[lane];
  }

  private say(message: string, seconds = 2) {
    this.dispatch = message;
    this.until = this.time + seconds;
  }

  get instruction() {
    if (this.until > this.time) return this.dispatch;
    if (!this.started) return ['Pry the cab. Watch the cruiser.', 'Build speed for a square shove.', 'Swing the tail. Let No. 14 through.'][this.lane]!;
    if (!this.released) return this.truck.bladeHold ? 'Brake held. Back up for a run or bite an end.' : 'Hit either end with the blade down.';
    if (this.fired) return this.countyImpact ? 'Dispatch has the footage.' : 'Missed the booth. Finish it yourself.';
    if (this.plow.phase === 'disabled' || this.plow.phase === 'complete') return 'No. 14 is off duty. Drive into the booth.';
    if (this.plow.phase === 'blocked') return 'No. 14 is blocked. Move the truck or finish the booth yourself.';
    return 'Clear the lane. No. 14 sweeps the wreck to its right.';
  }

  private step(d: Dozer, dt: number, particles: ParticlePool, events: WorldEvent[]) {
    if (!this.started && (d.throttle || Math.hypot(d.vx, d.vy) > .05)) this.started = true;
    if (!this.started) return 0;
    this.time += dt;
    if (this.load.bladeHold) this.nudged = true;
    this.arrest -= dt;
    this.skidTime = Math.max(0, this.skidTime - dt);
    const truck = this.truck;
    if (!this.released && !truck.parkingBrake) {
      this.released = true;
      this.hit = truck.pivot ? (truck.pivot.axle < 0 ? 'Cab' : 'Tail') : 'Center';
      this.say(this.hit === 'Center' ? 'Brake broken. Keep pushing.' : this.hit + ' swinging. Release the throttle.', 1.75);
      this.cue = 'dispatch';
    }
    if (truck.pivot) {
      const sign = Math.sign(truck.pivot.axle);
      const x = truck.x - Math.cos(truck.heading) * sign * 2.5;
      const y = truck.y - Math.sin(truck.heading) * sign * 2.5;
      const last = this.scrubs.at(-1);
      if (!last || Math.hypot(last.x-x,last.y-y) > .28) {
        this.scrubs.push({ x, y, heading: truck.heading });
        if (this.scrubs.length % 3 === 0) particles.radialDust(x,y,.24,2);
      }
    }
    if (this.load.bladeHold) this.skidTime = 0;
    if (this.time > .45) {
      this.drive(this.police, d, dt, events);
      this.drive(this.plow, d, dt, events);
    }
    if (!this.strike) return 0;
    const { b, x, y, nx, ny, speed, county } = this.strike;
    this.strike = undefined;
    this.skidTime = 0;
    // Transfer one impact through the failing frame. A far corner survives a
    // glancing shot. The ordinary support solver owns the roof and settlement.
    let cash = 0;
    for (const c of b.cells) {
      if (c.floor || !cellPresent(c)) continue;
      const q = cellWorldBox(b,c);
      const r = Math.hypot(x - q.x - q.w / 2, y - q.y - q.d / 2);
      const energy = clamp((speed - r * 1.5) * .53, 0, 1.65);
      cash += applyCellDamage(b, c, (c.maxHp + (c.cladding?.hp ?? 0)) * energy, nx, ny, particles, events);
    }
    particles.radialDust(x, y, 1.4, 14);
    events.push({ kind: 'impact', x, y, z: .5, mag: 2, dirX: nx, dirY: ny, material: 'metal' });
    if (county && b === this.target && cash > 0) {
      this.countyImpact = true;
      this.cue = 'clear';
      this.say('Dispatch  “We have footage of the entire incident.”', 3);
    }
    return cash;
  }

  /** Look down the approach, then up the exit as the turn starts.
   * No lane decision reads the selected starting position or the hit label. */
  private blocked(driver: Driver) {
    const east = driver === this.plow;
    const v = driver.v, reach = Math.min(east ? 4.2 : 3.5, Math.abs(v.x - 32) + .15);
    const gate = { x: v.x + (east ? -1 : 1) * reach / 2, y: v.y, w: reach, d: 1.65, z: 0, h: 1, heading: 0 };
    const exit = { x: east ? 32.7 : 31.3, y: 29.4, w: 1.65, d: 4, z: 0, h: 1, heading: 0 };
    return this.town.vehicles.some(o => o !== v && o !== this.load &&
      (overlaps(o, gate) || (Math.abs(v.x - 32) < 5 && overlaps(o, exit))));
  }

  private drive(driver: Driver, d: Dozer, dt: number, events: WorldEvent[]) {
    const plow = driver === this.plow, v = driver.v;
    const aim = (heading: number, speed: number) => steer(v, heading, speed, dt, plow);
    if (driver.phase === 'complete' || driver.phase === 'disabled') return;
    if (v.status !== 'operational') { driver.phase = 'disabled'; return; }
    if (driver.phase === 'waiting') driver.phase = 'approach';
    if (driver.phase === 'approach' || driver.phase === 'blocked') {
      const direction = plow ? Math.PI : 0;
      if (this.blocked(driver)) {
        driver.phase = 'blocked';
        driver.stop += dt;
        aim(direction, 0);
        return;
      }
      driver.phase = 'approach';
      aim(direction, plow ? 4.2 : 4.85);
      if (plow ? v.x > 33.65 : v.x < 29.05) return;
      driver.phase = 'turn';
    }
    if (driver.phase === 'turn') {
      aim(NORTH, plow ? 3.35 : 3.8);
      if (Math.abs(wrapAngle(v.heading - NORTH)) > .15) return;
      driver.phase = plow ? 'clearing' : 'patrol';
      if (plow) this.cue = 'alert';
    }
    if (driver.phase === 'patrol') {
      const dx = d.x - v.x, dy = d.y - v.y;
      const range = Math.hypot(dx, dy);
      aim(Math.atan2(dy, dx), range < 2 ? 0 : 5.7);
      if (range < 2.35 && this.arrest <= 0) {
        this.arrest = 2.4;
        d.vx += dx * 1.65; d.vy += dy * 1.65;
        d.track += 8;
        d.lastImpact = .25;
        events.push({ kind: 'impact', material: 'metal', x: v.x, y: v.y, z: .6, mag: .8 });
      }
    }
    if (driver.phase !== 'clearing') return;
    aim(NORTH, 4.4);
    if (v.y < 12 || this.fired) {
      driver.phase = 'complete';
      v.control = undefined;
      return;
    }
    const blade = wing(v);
    if (!overlaps(this.load, blade)) return;
    // A single obstruction, one pass. Ejection follows the wing's tangent,
    // so knocking the crawler off bearing changes where the load lands.
    const forward = v.vx * Math.cos(v.heading) + v.vy * Math.sin(v.heading);
    if (forward < 1.3) return;
    const speed = Math.min(16, 3.4 * forward);
    const angle = blade.heading + .83;
    const car = this.load;
    car.vx = Math.cos(angle) * speed;
    car.vy = Math.sin(angle) * speed;
    car.omega = -1.5;
    car.skidding = true;
    car.sleeping = false;
    car.rest = 0;
    this.fired = true;
    this.skidTime = .9;
    this.eligible = this.released || this.nudged;
    this.say('No. 14   /   Clearing the right shoulder.', 1);
    events.push({ kind: 'crush', x: car.x, y: car.y, z: .35, mag: 1.6, material: 'metal' });
  }
}

export function populatePublicWorks(town: Town) {
  const size = 64;
  town.maxX = town.maxY = size;
  town.terrain = emptyTerrain(0, 0, size, size);
  // The approach remains a 64-unit physical site. Continue the meadow
  // under the controls even on a narrow portrait display at minimum zoom.
  town.surface = emptyGrassGrid(-40, -40, size+40, size+40);
  town.pile = new PileField(0, 0, size, size);
  const roads = new RoadBuilder();
  const junction = roads.node(32,32);
  for (const exit of [roads.node(0,32), roads.node(size,32), roads.node(32,0), roads.node(32,size)]) {
    exit.gateway = true;
    roads.segment(junction, exit, linePoints(pt(junction),pt(exit)), { roadClass: 'commercial', width: 8 });
  }
  town.network = roads.finish();
  town.spawnX = START[2];
  town.spawnY = 46.5;
  town.spawnHeading = NORTH;
  const booth = createBuilding({
    name: 'PERMITS', kind: 'shop', x: 36.9, y: 22.4, w: 3, d: 3, cellSize: .95, floors: 1,
    construction: archetypeById('ranch').construction, openings: [], roof: 'flat', theme: 'storefront',
    layout: { partitions: false, rooms: [{ id: 'clerk', kind: 'living', floor: 0, x: 0, y: 0, w: 1, d: 1, finish: 'plank', contents: [] }] },
    facadeDetails: [{ id:'permit', kind:'signboard', floor:0, gx:0, gy:0, side:'south', width:3,
      text:'PERMITS', faceColor:0x963623, trimColor:0xffc248, textColor:0xfff7d8 }],
  });
  booth.fasciaColor = 0xbe4328;
  const pie = createBuildingFromArchetype('bakery', 'PIE SHOP', 20, 20);
  pie.fasciaColor = 0x14816e;
  town.buildings.push(booth, pie);
  town.works = new PublicWorks(booth, pie, town);
  for (const [x,y] of [[17,27],[26,19],[40,19],[45,26],[17.5,39],[41,40],[43,45],[19,46],[25,51],[46,52]]) {
    town.props.push(spawnAsset('mature-tree', x, y));
  }
  for (const [x,y] of [[24,37],[38,38],[26,26],[40,26]]) town.props.push(spawnAsset('light', x, y));
  for (const [x,y] of [[27,39],[36.9,39],[27,43],[36.9,43]]) town.props.push(spawnAsset('barricade', x, y));
  town.props.push(spawnAsset('dumpster', 18,23), spawnAsset('fire-hydrant', 26,24), spawnAsset('trash-can', 40,23));
  // Leave the turning pockets clear. The yard, parking lot and their
  // equipment use the regular prop and vehicle contacts.
  for (const [x,y] of [[16,28],[17.5,28],[42,27],[43,27],[27,46],[37,46],[36.6,20.5],[39.7,20.5]])
    town.props.push(spawnAsset('traffic-barrel',x,y));
  for (const x of [15,16,17,18,19,20,21]) town.props.push(spawnAsset('fence',x,36.65));
  town.props.push(spawnAsset('dumpster',19,38), spawnAsset('mailbox', 27,21), spawnAsset('light', 42,36.6));
  town.vehicles.push(createVehicle('pickup', 21,41.6, NORTH,1),
    createVehicle('panel-van',45.5,23.8, Math.PI/2,1), createVehicle('hatchback',16.1,25,NORTH));
  dressCrossing(town);
  return town;
}
