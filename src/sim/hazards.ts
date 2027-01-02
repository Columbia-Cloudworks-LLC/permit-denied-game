import { preserveEffects } from '../fx/fidelity';
import { SpatialHash } from './spatial';
import { advanceFire } from './spread';
import { wetWall } from './saturation';
import { burstAt, charAt, fireContact, kindle, quench, stepHeat } from './ignition';
import { DEBRIS, FIRE, FIREBALL, FLOOR_Z, type FireballSpec } from '../game/constants';
import type { ParticlePool } from '../fx/particles';
import { applyCellDamage } from '../structure/building';
import { cellCenter, cellPresent, type Building, type Cell, type WorldEvent } from '../structure/types';
import type { Dozer } from '../vehicle/dozer';
import { hitVehicle } from '../vehicle/runtime';
import type { WeatherPreset } from '../world/season';
import type { Town } from '../world/town';
import { destroyProp } from './assets';
import { addDebrisBody } from './debris';
import { armFuse, hazardsOf, type CellFire, type Fuse, type HazardState } from './fuse';

/**
 * Explosions and fire. A broken fuel prop hisses on a fuse (`fuse.ts`), then vents a fireball
 * biased along the way it was pushed: it breaks walls, cooks off other fuel, scorches the ground,
 * leaves burning fuel behind and sets timber alight. Timber spreads fire through connected cells. Ground fuel and hot debris
 * can ignite new surfaces. Rain and snow shorten the burn. Everything it destroys
 * pays as if the blade had done it. The dozer takes engine heat, never damage.
 */

/** How hard the sky is putting fires out, 0 to 1. */
export function wetness(weather: Pick<WeatherPreset, 'kind' | 'intensity'>): number {
  if (weather.kind === 'downpour') return 0.8;
  if (weather.kind === 'rain') return 0.55;
  if (weather.kind === 'flurries') return weather.intensity > 1 ? 0.6 : 0.25;
  return 0;
}

/** How long a blaze lit now will last. */
export function blazeSeconds(town: Town, hazards: HazardState): number {
  return hazards.rng.range(FIRE.minSeconds, FIRE.maxSeconds) * (1 - wetness(town.weather) * 0.7);
}

const flammable = (cell: Cell) => cell.material === 'wood';

/** Set a cell alight for `seconds`. Masonry, steel and glass never catch. Returns whether it lit. */
export function igniteCell(town: Town, building: Building, cell: Cell, seconds: number): boolean {
  const hazards = hazardsOf(town);
  if (cell.burning || !cellPresent(cell) || !flammable(cell) || wetWall(town, building, cell) || seconds <= 0 || (!preserveEffects && hazards.fires.length >= FIRE.maxCells)) return false;
  cell.burning = true;
  hazards.fires.push({ building, cell, age: 0, t: seconds, spreadT: FIRE.spreadSeconds * hazards.rng.range(0.5, 1.2) });
  return true;
}

/** Advance fuses, fireballs and fires by one step. Returns the cash their damage paid. */
export function stepHazards(town: Town, dozer: Dozer, particles: ParticlePool, events: WorldEvent[], dt: number): number {
  const hazards = town.hazards;
  if (!hazards) return 0;
  hazards.flash = Math.max(0, hazards.flash - dt * 2.4);
  const wet=wetness(town.weather);
  let cash = stepHeat(town,hazards,dt,particles,events,wet);
  advanceFire(town,hazards,dt,(b,c,t)=>igniteCell(town,b,c,t));
  if (!hazards.fuses.length && !hazards.fires.length && !hazards.pools.length && !hazards.burn.hot.length) return cash;
  // A fireball may light new fuses; they join the list and burn down on later steps.
  nearbyReady = false;
  for (let i = 0, left = hazards.fuses.length; left > 0; left--) {
    const fuse = hazards.fuses[i];
    fuse.t -= dt;
    if (fuse.t > 0) {
      hiss(fuse, hazards, particles, dt);
      prepareBlast(town, fuse);
      i++;
      continue;
    }
    hazards.fuses.splice(i, 1);
    cash += fireball(town, dozer, hazards, fuse, particles, events);
  }
  cash += burnCells(town, hazards, particles, events, wet, dt);
  burnPools(town, hazards, particles, wet, dt);
  emitFlames(hazards, particles, wet);
  if (inFire(hazards, dozer)) dozer.heat += FIRE.dozerHeat * dt;
  return cash;
}

/** The warning: sparks spitting off the wreck and a thread of vapour. */
function hiss(fuse: Fuse, hazards: HazardState, particles: ParticlePool, dt: number): void {
  if ((fuse.sparkT -= dt) > 0) return;
  fuse.sparkT = 0.07;
  particles.sparks(fuse.x, fuse.y, fuse.dirX * 1.5, fuse.dirY * 1.5, 2, 2.6);
  if (hazards.rng.chance(0.35)) particles.spawn('steam', fuse.x, fuse.y, 0.5, 1, 0.6, 2.2);
  if (hazards.rng.chance(0.2)) particles.flames(fuse.x, fuse.y, 0.3, 1, 0.3);
}

/** Blast strength at an offset from the fuse, 1 at the centre to 0 at its reach; it reaches farther the way it vents. */
function strengthAt(fuse: Fuse, radius: number, dx: number, dy: number): number {
  const dist = Math.hypot(dx, dy);
  const cos = dist > 1e-3 ? (dx * fuse.dirX + dy * fuse.dirY) / dist : 0;
  const reach = radius * (1 + FIREBALL.bias * cos);
  return dist >= reach ? 0 : 1 - dist / reach;
}

// Footprints stay fixed during a hazard step. Index only on the first
// query, then visit candidates in town order to preserve damage and RNG.
const footprints = new SpatialHash<number>(12);
const nearbyIndices: number[] = [], nearbyLots: Building[] = [];
const townOrder = (a: number, b: number) => a - b;
let nearbyReady = false;
function buildingsNear(town: Town, x: number, y: number, radius: number): Building[] {
  const lots = town.buildings;
  if (!nearbyReady) {
    footprints.clear();
    for (let i = 0; i < lots.length; i++) {
      const b = lots[i];
      if (!b.retired) footprints.insert(b.x, b.y, b.w*b.cellSize, b.d*b.cellSize, i);
    }
    nearbyReady = true;
  }
  footprints.query(x-radius, y-radius, radius*2, radius*2, nearbyIndices).sort(townOrder);
  nearbyLots.length = 0;
  for (const i of nearbyIndices) {
    const b = lots[i];
    if (!b.retired && x + radius >= b.x && x - radius <= b.x + b.w*b.cellSize &&
        y + radius >= b.y && y - radius <= b.y + b.d*b.cellSize) nearbyLots.push(b);
  }
  return nearbyLots;
}

// Only geometric coefficients can be prepared during the warning. Health,
// cladding, visibility, ignition, impulses, events and RNG all belong to impact.
// One nearby footprint per tick. A short fuse or an edited map just calculates
// the remaining positions synchronously in the normal iteration order.
function blastVector(fuse: Fuse, spec: FireballSpec, b: Building, cell: Cell) {
  const p = cellCenter(b, cell);
  const dx = p.x - fuse.x, dy = p.y - fuse.y;
  const s = strengthAt(fuse, spec.radius, dx, dy) * Math.max(0, 1 - (p.z - 1.1) / (spec.radius * 1.1)) * spec.power;
  const dist = s > 0 ? Math.hypot(dx, dy) || 1 : 1;
  return { gx: cell.gx, gy: cell.gy, floor: cell.floor, s, nx: dx / dist, ny: dy / dist };
}

interface BlastPlan {
  origin: Fuse;
  queue: Building[];
  prepared: Map<Building, { x: number; y: number; size: number; cells: ReturnType<typeof blastVector>[] }>;
}
const blastPlans = new WeakMap<Fuse, BlastPlan>();
function prepareBlast(town: Town, fuse: Fuse) {
  let plan = blastPlans.get(fuse);
  const spec = FIREBALL.kinds[fuse.kind];
  if (!plan) {
    const queue = buildingsNear(town, fuse.x, fuse.y, spec.radius * (1 + FIREBALL.bias)).slice();
    blastPlans.set(fuse, plan = { origin: { ...fuse }, queue, prepared: new Map() });
  }
  const b = plan.queue.pop();
  if (!b) return;
  const { origin } = plan;
  plan.prepared.set(b, { x: b.x, y: b.y, size: b.cellSize,
    cells: b.cells.map(c => blastVector(origin, FIREBALL.kinds[origin.kind], b, c)) });
}

function fireball(town: Town, dozer: Dozer, hazards: HazardState, fuse: Fuse, particles: ParticlePool, events: WorldEvent[]): number {
  const spec: FireballSpec = FIREBALL.kinds[fuse.kind];
  burstAt(hazards,fuse.kind,fuse.x,fuse.y,.35,spec.radius,fuse.dirX,fuse.dirY);
  const { x, y } = fuse, reach = spec.radius * (1 + FIREBALL.bias);
  const seconds = blazeSeconds(town, hazards);
  let cash = 0;

  const plan = blastPlans.get(fuse), src = plan?.origin;
  const prepared = src && x === src.x && y === src.y && fuse.kind === src.kind &&
    src.dirX === fuse.dirX && src.dirY === fuse.dirY ? plan.prepared : undefined;
  blastPlans.delete(fuse);
  for (const b of buildingsNear(town, x, y, reach)) {
    if (fuse.reserved?.has(b)) continue;
    const entry = prepared?.get(b);
    const vectors = entry && entry.x === b.x && entry.y === b.y && entry.size === b.cellSize ? entry.cells : undefined;
    for (let i = 0; i < b.cells.length; i++) {
      const cell = b.cells[i]!;
      if (!cellPresent(cell)) continue;
      const v = vectors?.[i];
      const { s, nx, ny } = v && v.gx === cell.gx && v.gy === cell.gy && v.floor === cell.floor
        ? v : blastVector(fuse, spec, b, cell);
      if (s <= 0) continue;
      const skin = (cell.cladding?.hp ?? 0) * Math.min(1, s * 2);
      cash += applyCellDamage(b, cell, cell.maxHp * FIREBALL.share[cell.material] * s + skin, nx, ny, particles, events);
      if (s > 0.12) igniteCell(town, b, cell, seconds);
    }
  }

  for (const prop of town.props) {
    if (prop.broken) continue;
    const dx = prop.x + prop.w / 2 - x, dy = prop.y + prop.d / 2 - y;
    const s = strengthAt(fuse, spec.radius, dx, dy) * spec.power;
    if (s <= 0) continue;
    const dist = Math.hypot(dx, dy) || 1;
    if(prop.assetId.startsWith('hay-bale'))kindle(hazards,'hay',prop.x+prop.w/2,prop.y+prop.d/2,.38,1.17,seconds*.79);
    if(prop.assetId==='car')kindle(hazards,'rubber',prop.x+prop.w/2,prop.y+prop.d/2,.5,1.07,seconds);
    prop.hp -= FIREBALL.propDamage * s;
    prop.vx += (dx / dist) * FIREBALL.impulse * s;
    prop.vy += (dy / dist) * FIREBALL.impulse * s;
    // Other fuel caught in the blast lights its own short fuse: the chain reaction.
    if (prop.hp <= 0) cash += destroyProp(town, prop, particles, events, x, y, 1);
  }

  for (const v of town.vehicles) {
    const dx = v.x - x, dy = v.y - y;
    const s = strengthAt(fuse, spec.radius + 1, dx, dy) * spec.power;
    if (s <= 0) continue;
    const dist = Math.hypot(dx, dy) || 1, nx = dx / dist, ny = dy / dist;
    hitVehicle(v, [{ x: v.x - nx, y: v.y - ny, z: 0.5, nx, ny, nz: 0.35, impulse: FIREBALL.impulse * s, source: `fireball:${Math.round(x * 10)}:${Math.round(y * 10)}` }]);
  }

  for (const rubble of town.rubble) {
    const dx = rubble.x - x, dy = rubble.y - y;
    const s = strengthAt(fuse, spec.radius, dx, dy) * spec.power;
    if (s <= 0) continue;
    const dist = Math.hypot(dx, dy) || 1, push = s * 7 / Math.max(0.5, Math.sqrt(rubble.mass));
    rubble.vx += (dx / dist) * push;
    rubble.vy += (dy / dist) * push;
    rubble.vz += push * 0.6;
    rubble.sleeping = false;
    rubble.sleepT = 0;
  }

  // Heat only: the machine is never shoved or broken by its own fires.
  dozer.heat += FIREBALL.dozerHeat * strengthAt(fuse, spec.radius, dozer.x - x, dozer.y - y) * spec.power * (spec.dust ? 0.5 : 1);

  if (fuse.kind === 'pump') tapTank(town, hazards, x, y);
  if (spec.pool > 0) {
    const burn = spec.sustained ? FIRE.maxSeconds * (1 - wetness(town.weather) * 0.7) : seconds;
    hazards.pools.push({ kind:fuse.kind,x: x + fuse.dirX * 0.4, y: y + fuse.dirY * 0.4, r: spec.pool, t: burn, igniteT: 0 });
  }
  scorch(town, hazards, fuse, spec.radius, spec.dust ? 0.5 : 1);
  hazards.flash = Math.min(1, 0.5 + spec.power * 0.3) * (spec.dust ? 0.6 : 1);
  hazards.flashTint = 'fire';
  events.push({ kind: 'fireball', x, y, z: 1, mag: 1.8 + spec.power, dirX: fuse.dirX, dirY: fuse.dirY });
  if (spec.dust) {
    dustCloud(town, hazards, fuse, spec, particles);
    return cash;
  }

  particles.flames(x, y, 0.5, 12, 2.2 + spec.power);
  particles.flames(x + fuse.dirX * spec.radius * 0.4, y + fuse.dirY * spec.radius * 0.4, 0.7, 6, 1.6 + spec.power);
  particles.sootPlume(x, y, 1.4, 1 + spec.power * 0.4);
  particles.sparks(x, y, fuse.dirX * 3, fuse.dirY * 3, 12, 4.5);
  particles.radialDust(x, y, spec.radius * 0.5, 12);
  return cash;
}

/**
 * Grain dust going up: a rolling tan cloud, a lick of flame, and the bin's roof sheets thrown skyward.
 * The high sheets are particles (debris bodies are held near the ground); bodies land as the wreckage.
 */
function dustCloud(town: Town, hazards: HazardState, fuse: Fuse, spec: FireballSpec, particles: ParticlePool): void {
  const { x, y } = fuse, { rng } = hazards;
  particles.radialDust(x, y, spec.radius * 0.3, 20);
  particles.radialDust(x, y, spec.radius * 0.7, 20);
  // The cloud and the roof leave from the bin's rim, all the way round.
  const rim = (fuse.rim ?? 0) + 0.5;
  for (let i = 0; i < 8; i++) {
    const a = (i / 8) * Math.PI * 2 + rng.range(0, 0.5), rx = x + Math.cos(a) * rim, ry = y + Math.sin(a) * rim;
    particles.cloud(rx, ry, rng.range(1, 4.5), 3, 3.5, i % 2 ? 0xcfb98a : 0xdccba2);
    particles.sheets(rx, ry, 4.5, 1, 13);
    if (i % 2) particles.flames(rx, ry, 1.2, 2, 1.6);
  }
  for (let i = 0; i < 6; i++) {
    const a = rng.range(0, Math.PI * 2), out = rng.range(1.5, 4.5);
    addDebrisBody(town, {
      x: x + Math.cos(a) * rim, y: y + Math.sin(a) * rim, w: rng.range(0.9, 1.5), d: rng.range(0.5, 0.9), material: 'metal',
      layer: 'remnant', shape: 'panel', skin: 'roofing', heading: a, elev: 3.5,
      vx: Math.cos(a) * out + fuse.dirX * 1.5, vy: Math.sin(a) * out + fuse.dirY * 1.5, vz: rng.range(3, 6), omega: rng.range(-5, 5),
    });
  }
}

/** Water over the ground: every fire and pool of burning fuel within `radius` goes out in steam. */
export function douse(town: Town, x: number, y: number, radius: number, particles: ParticlePool, groundOnly=false): number {
  const hazards = town.hazards;
  particles.spawn('steam', x, y, 0.4, 6, 2.4, 1.8);
  if (!hazards) return 0;
  quench(hazards,x,y,radius,groundOnly);
  let out = 0;
  for (let i = hazards.fires.length - 1; i >= 0; i--) {
    const fire = hazards.fires[i]!, c = cellCenter(fire.building, fire.cell);
    if ((groundOnly && fire.cell.floor>0)||Math.hypot(c.x - x, c.y - y) > radius) continue;
    const side=fire.cell.exterior.south?1:fire.cell.exterior.east?2:0;
    if(side && (fire.age??0)>.6)charAt(hazards,c.x+(side===2?fire.building.cellSize*.5:0),c.y+(side===1?fire.building.cellSize*.5:0),c.z,.69,side,fire.building.id,fire.cell);
    fire.cell.burning = false;
    hazards.fires.splice(i, 1);
    particles.spawn('steam', c.x, c.y, c.z, 2, 1, 2.4);
    out++;
  }
  for (let i = hazards.pools.length - 1; i >= 0; i--) {
    const pool = hazards.pools[i]!;
    if (Math.hypot(pool.x - x, pool.y - y) > radius) {
      const cut=pool.path?.findIndex(p=>Math.hypot(p.x-x,p.y-y)<=radius)??-1;
      if(cut>=0)pool.path!.splice(cut);
      continue;
    }
    charAt(hazards,pool.x,pool.y,0,pool.r*.8);
    hazards.burn.scars.at(-1)!.age=62;
    hazards.pools.splice(i, 1);
    particles.spawn('steam', pool.x, pool.y, 0.4, 8, 1.6, 2.6);
    out++;
  }
  return out;
}

/** The first pump to go under a canopy breaches the tank buried beneath it, which follows with a bigger blast. */
function tapTank(town: Town, hazards: HazardState, x: number, y: number): void {
  for (const b of town.buildings) {
    if (!b.canopy || b.retired || hazards.tanks.has(b)) continue;
    const w = b.w * b.cellSize, d = b.d * b.cellSize, r = FIREBALL.tankReach;
    if (x < b.x - r || x > b.x + w + r || y < b.y - r || y > b.y + d + r) continue;
    hazards.tanks.add(b);
    armFuse(town, b.x + w / 2, b.y + d / 2, 'tank', 0, 0, true).t = FIREBALL.tankDelay;
    return;
  }
}

function pushMark(town: Town, mark: Town['marks'][number]): void {
  if (!preserveEffects && town.marks.length >= DEBRIS.cosmeticCap) town.marks.splice(0, 24);
  town.marks.push(mark);
  town.visualRevision++;
}

/** A soot stain under the blast, and smaller burns thrown out the way it vented. */
function scorch(town: Town, hazards: HazardState, fuse: Fuse, radius: number, depth = 1): void {
  const { rng } = hazards;
  const stain = (x: number, y: number, size: number, alpha: number) => pushMark(town, {
    x, y, w: size, d: size, heading: rng.range(0, Math.PI), kind: 'scorch', material: 'concrete',
    seed: rng.int(1, 1 << 20), alpha: alpha * depth, yardOwner: town.debrisOwnerAt?.(x, y),
  });
  stain(fuse.x + fuse.dirX * radius * 0.15, fuse.y + fuse.dirY * radius * 0.15, radius * 1.15, 0.85);
  for (let i = 0; i < 4; i++) {
    const a = Math.atan2(fuse.dirY, fuse.dirX) + rng.range(-0.9, 0.9) + (fuse.dirX || fuse.dirY ? 0 : rng.range(0, Math.PI * 2));
    const out = radius * rng.range(0.55, 1);
    stain(fuse.x + Math.cos(a) * out, fuse.y + Math.sin(a) * out, radius * rng.range(0.25, 0.45), 0.6);
  }
}

/** Same-floor neighbours, then the cell above and the one below. */
const SPREAD: readonly (readonly [number, number, number])[] = [[1, 0, 0], [-1, 0, 0], [0, 1, 0], [0, -1, 0], [0, 0, 1], [0, 0, -1]];

function burnCells(
  town: Town,
  hazards: HazardState,
  particles: ParticlePool,
  events: WorldEvent[],
  wet: number,
  dt: number,
): number {
  let cash = 0;
  const fires = hazards.fires;
  for (let i = fires.length - 1; i >= 0; i--) {
    const fire = fires[i]!;
    fire.t -= dt;
    fire.age = (fire.age ?? 0) + dt;
    const standing = cellPresent(fire.cell);
    if (fire.t <= 0 || !standing) {
      const center = cellCenter(fire.building, fire.cell);
      const edge = fire.cell.exterior.south ? 1 : fire.cell.exterior.east ? 2 : 0;
      const offset = fire.building.cellSize * 0.51;
      if (edge && standing)
        charAt(
          hazards,
          center.x + (edge === 2 ? offset : 0),
          center.y + (edge === 1 ? offset : 0),
          center.z,
          0.85,
          edge,
          fire.building.id,
          fire.cell,
        );
      if (!standing && fire.age > 0.3 && fire.t > 0) {
        const { gx, gy, floor } = fire.cell;
        const wakes = hazards.burn.wakes;
        if (wakes.length >= FIRE.maxCells) wakes.shift();
        wakes.push({
          gx,
          gy,
          floor,
          wall: fire.building.id,
          x: center.x,
          y: center.y,
          age: 0,
          burned: fire.age,
          life: fire.t,
        });
        // Char the deck beneath a failed gallery, a bay in from the wall.
        const house = fire.building;
        if (house.loft?.length && fire.age > 1) {
          const k = gx * 4.7 + gy * 1.36;
          const drift = 0.49 + 0.31 * Math.sin(k * 2.1);
          const x = center.x + (house.w / 2 - gx - 0.5) * drift * house.cellSize;
          const y = center.y + (house.d / 2 - gy - 0.5) * drift * house.cellSize;
          charAt(hazards, x, y, 0.04, 1.56 + 0.6 * Math.cos(k), undefined, house.id, fire.cell);
        }
      }
      if (!standing && fire.t > 1 && (center.z > FLOOR_Z || (fire.building.loft?.length && fire.age > 1 && wet < 0.45)))
        kindle(
          hazards,
          'wood',
          center.x,
          center.y,
          0.12,
          0.54 + 0.18 * (fire.age % 1),
          Math.min(fire.t, 3.5 + (fire.age % 1) * 1.8),
        );
      fire.cell.burning = false;
      fires.splice(i, 1);
      // Rain and snow put it out early, into a cloud of steam.
      if (wet > 0 && standing) particles.spawn('steam', center.x, center.y, center.z, 3, 1, 2.4);
      continue;
    }
    const loft = loftHeat(fire, wet);
    cash += applyCellDamage(fire.building, fire.cell, FIRE.dps * dt * (1 + loft * 0.65), 0, 0, particles, events);
    if ((fire.spreadT -= dt * (1 + 3 * loft)) <= 0) {
      fire.spreadT = FIRE.spreadSeconds * hazards.rng.range(0.7, 1.4) * (wet === 0.55 ? 2 : 1 + wet * 1.5);
      spread(town, hazards, fire);
    }
  }
  return cash;
}

// Dry hay along the galleries feeds a connected fire. Losing either the
// neighboring fire or the loft stops the boost. Spread still spends the
// original fuel lifetime, and support loss goes through normal wall damage.
function loftHeat({ building: b, cell: c, age }: CellFire, wet: number): number {
  if (!b.loft?.length || c.floor || wet >= 0.45) return 0;
  const g = b.grid[0],
    x = c.gx,
    y = c.gy;
  if (!(g[x - 1]?.[y]?.burning || g[x + 1]?.[y]?.burning || g[x]?.[y - 1]?.burning || g[x]?.[y + 1]?.burning)) return 0;
  const fed = b.loft.some(
    (tile) =>
      tile.state === 'intact' &&
      tile.gy === y &&
      (c.exterior.north || c.exterior.south || tile.gx < b.w / 2 === x < b.w / 2),
  );
  return fed ? Math.min(1, (age ?? 0) * 1.55) * (1 - 1.9 * wet) : 0;
}

/** Fire takes one more cell of the same building, and never leaves it. */
function spread(town: Town, hazards: HazardState, fire: CellFire): void {
  const { building, cell } = fire, start = hazards.rng.int(0, SPREAD.length - 1);
  for (let k = 0; k < SPREAD.length; k++) {
    const [ox, oy, oz] = SPREAD[(start + k) % SPREAD.length]!;
    const next = building.grid[cell.floor + oz]?.[cell.gx + ox]?.[cell.gy + oy];
    if (next && igniteCell(town, building, next, fire.t)) return;
  }
}

function burnPools(town: Town, hazards: HazardState, particles: ParticlePool, wet: number, dt: number): void {
  const pools = hazards.pools;
  for (let i = pools.length - 1; i >= 0; i--) {
    const pool = pools[i]!;
    pool.t -= dt;
    pool.age=(pool.age??0)+dt;
    if (pool.t <= 0) {
      charAt(hazards,pool.x,pool.y,0,pool.r);
      for(const pt of pool.path??[])charAt(hazards,pt.x,pt.y,0,.52);
      pools.splice(i, 1);
      if (wet > 0) particles.spawn('steam', pool.x, pool.y, 0.4, 8, 1.6, 2.6);
      continue;
    }
    if ((pool.igniteT -= dt) > 0) continue;
    pool.igniteT = 0.5;
    fireContact(town,hazards,pool,wet);
    for(const a of pool.path??[])for(const b of buildingsNear(town,a.x,a.y,.7)){
      for(const c of b.cells)if(!c.floor&&!c.burning&&flammable(c)){
        const q=cellCenter(b,c);
        if(Math.hypot(q.x-a.x,q.y-a.y)<.86)igniteCell(town,b,c,pool.t);
      }
    }
    // Burning fuel lights whatever timber stands in it.
    for (const b of buildingsNear(town, pool.x, pool.y, pool.r)) {
      for (const cell of b.cells) {
        if (cell.floor !== 0 || cell.burning || !flammable(cell)) continue;
        const p = cellCenter(b, cell);
        if (Math.hypot(p.x - pool.x, p.y - pool.y) <= pool.r) igniteCell(town, b, cell, pool.t);
      }
    }
  }
}

/** A few flames per step, dealt round the fires in turn; soot off a dry fire, steam off a wet one. */
function emitFlames(hazards: HazardState, particles: ParticlePool, wet: number): void {
  const { fires, pools, rng } = hazards, sources = fires.length + pools.length;
  if (!sources) return;
  for (let n = 0; n < (preserveEffects ? sources : Math.min(FIRE.flameBudget, sources)); n++) {
    const index = hazards.cursor++ % sources;
    let x: number, y: number, z: number;
    if (index < fires.length) {
      const fire = fires[index]!, c = cellCenter(fire.building, fire.cell), half = fire.building.cellSize * 0.4;
      x = c.x + rng.range(-half, half); y = c.y + rng.range(-half, half); z = c.z + rng.range(-0.8, 0.9);
    } else {
      const pool = pools[index - fires.length]!, a = rng.range(0, Math.PI * 2), r = pool.r * Math.sqrt(rng.next()) * Math.min(1, pool.t / 2);
      x = pool.x + Math.cos(a) * r; y = pool.y + Math.sin(a) * r; z = 0.15;
    }
    particles.flames(x, y, z, 1, 0.35);
    if (rng.chance(0.14)) particles.spawn(rng.chance(wet) ? 'steam' : 'soot', x, y, z + 0.6, 1, 0.5, 1.6);
  }
}

/** The dozer is standing in burning fuel or hard against a burning wall. */
function inFire(hazards: HazardState, dozer: Dozer): boolean {
  for(const p of hazards.burn.hot) if(p.z<2 && p.fuel!=='wet' && Math.hypot(p.x-dozer.x,p.y-dozer.y)<p.r+.36)return true;
  for (const pool of hazards.pools) if (Math.hypot(dozer.x - pool.x, dozer.y - pool.y) < pool.r + 0.5 || pool.path?.some(q=>Math.hypot(q.x-dozer.x,q.y-dozer.y)<.89)) return true;
  for (const fire of hazards.fires) {
    if (fire.cell.floor > 1) continue;
    const c = cellCenter(fire.building, fire.cell);
    if (Math.hypot(dozer.x - c.x, dozer.y - c.y) < FIRE.dozerReach + fire.building.cellSize * 0.5) return true;
  }
  return false;
}
