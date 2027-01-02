import { preserveEffects } from '../fx/fidelity';
import { windHeading } from "../fx/seasonWeather";
import { damageObservers, strikeNeighbour } from './demolition';
import { prepareVehicleContacts, stepVehicleWorld, migrateVehicles, boxContact, crushUnderTracks } from '../vehicle/world';
import { applyCoreImpact } from './coreImpact';
import { applyMonumentCrush, applyMonumentImpact, applyMonumentRoll } from './monumentImpact';
import { applyRailHits } from './railImpact';
import { stepMonorails } from './monorail';
import { stepRoadBridges } from './roadBridge';
import { contactPlane, gradient, heightAt } from "../world/elevation";
import { applyGroundDrag, stepPlanGimmicks } from './planGimmick';
import { roundRadius } from './yardBreaks';
import { shakeTree, stepTrees } from './trees';
import { resistCorePile } from './corePileResistance';
import { retireStructures } from './retirement';
import { DEBRIS, DOZER } from "../game/constants";
import { clamp, len } from "../game/math";
import { ParticlePool } from "../fx/particles";
import {
  applyCellDamage, applyContactDamage,
  buildingBonus,
  footprintSolid,
  stepStructures, prepareStructureSleep,
  type StructureStepResult,
  type StructureStepStats,
} from "../structure/building";
import { applyFixtureDamage, fixtureSolid, fixtureWorldBox, interiorFloorCoverage, type FixtureFrag } from "../structure/interior";
import { cellPresent, cellWorldBox, type BirdFlush, type Building, type Cell, type InteriorFixture, type Prop, type WorldEvent } from "../structure/types";
import { MATERIALS, type Material } from "../structure/materials";
import { keepInside, playableBounds } from "../world/survey";
import { bladeClearance, bladePoints, clampDozer, dozerForward, dozerSpeed, resolveCircleSolid, resolveRoundSolid, type Dozer } from "../vehicle/dozer";
import { stepRoadVehicle } from "../vehicle/roadVehicle";
import { settleTraffic, stepTraffic } from "../vehicle/traffic";
import { stepAuthority } from './authority';
import { douse, stepHazards } from './hazards';
import { armFuse } from './fuse';
import { spill } from './deluge';
import { FIREBALL } from '../game/constants';
import type { Town } from "../world/town";
import { applyAssetHit, destroyProp, trackFromAsset } from "./assets";
import { addDebrisBody, depositSettledParticles, spawnCollapseDebris, stepDebris } from "./debris";
import { SpatialHash } from "./spatial";
import { ensureCollapsedSite, siteContaining, siteFeel } from "../structure/site";
import { getAsset } from "../world/catalog";
import {
  CHURN_SWATH,
  CHURN_TRACK,
  FIELD_CROP_FRAGS_PER_TICK,
  FIELD_SOUNDS_PER_SEC,
  FIELD_SWATH_RADIUS,
  FIELD_TRACK_RADIUS,
  FIELD_TRACK_SEP,
  cropFragmentColor,
  payFieldDamage,
} from "../world/fields";
import { regionalWallPaint } from "../render/wallPaint";
import { openStore, rupture } from "./loose";
import { emitDozerCues } from "./dozerCues";
import { churnFieldAt, movementBlocked, resolveTraversal, terrainTraversalAt, type FieldFeature } from "../world/terrainFeatures";
import { standingCrop } from "../world/season";
import { leaveSeasonalTrack } from "../world/seasonTracks";



export interface SimMetrics {
  buildingsStepped: number;
  buildingsSkipped: number;
  collisionRebuilds: number;
}

export interface SimFrame {
  cash: number;
  events: WorldEvent[];
  birds: BirdFlush[];
  debrisLoad: number;
  metrics: SimMetrics;
}

export interface SolidRef {
  order: number;
  kind: "cell" | "prop" | "fixture";
  building?: Building;
  cell?: Cell;
  prop?: Prop;
  fixture?: InteriorFixture;
  x: number;
  y: number;
  w: number;
  d: number;
}

interface WorldCollision {
  buildings: Building[];
  props: SolidRef[];
  hash: SpatialHash<SolidRef>;
  byBuilding: SolidRef[][];
  nearby: SolidRef[];
  buildingHash?: SpatialHash<Building>;
  nearbyBuildings: Building[];
}
let collisionWorlds = new WeakMap<Town, WorldCollision>();
let cropSoundCredit = 0;

/** Editing changes membership as well as damage. The next step rebuilds both broad phases. */
export function invalidateWorldCollision(): void {
  collisionWorlds = new WeakMap();
}

/** A broken prop's reference is inert in bumpProp and grindProp. Keeping that
 * slot preserves contact order on restoration. Only spatial edits rehash a prop.
 * Building damage can change footprint and interior coverage, so replace just
 * that owner's ground geometry in the original building/prop order. */
function syncCollision(town: Town): { world: WorldCollision; rebuilt: boolean } {
  let world = collisionWorlds.get(town);
  if (!world || world.buildings.length !== town.buildings.length || world.props.length !== town.props.length) {
    world = {
      buildings: [...town.buildings], props: [],
      hash: new SpatialHash<SolidRef>(2.4), byBuilding: [], nearby: [], nearbyBuildings: [],
    };
    collisionWorlds.set(town, world);
    for (const b of town.buildings) {
      hashBuilding(world, b, world.byBuilding.length);
      b.collisionDirty = false;
    }
    for (let i = 0; i < town.props.length; i++) hashProp(world, town.props[i]!, i);
    return { world, rebuilt: true };
  }
  let rebuilt = false;
  for (let i = 0; i < town.buildings.length; i++) {
    const b = town.buildings[i]!;
    if (!b.collisionDirty && world.buildings[i] === b) continue;
    if (world.buildings[i] !== b) world.buildingHash = undefined;
    world.buildings[i] = b;
    hashBuilding(world, b, i);
    b.collisionDirty = false;
    rebuilt = true;
  }
  for (let i = 0; i < town.props.length; i++) {
    const p = town.props[i]!, ref = world.props[i]!;
    if (ref.prop === p && ref.x === p.x && ref.y === p.y && ref.w === p.w && ref.d === p.d) continue;
    hashProp(world, p, i);
    rebuilt = true;
  }
  return { world, rebuilt };
}

function hashProp(world: WorldCollision, p: Prop, i: number): void {
  const old = world.props[i];
  if (old) world.hash.remove(old.x, old.y, old.w, old.d, old);
  const order = world.buildings.length + i;
  const ref: SolidRef = { kind: "prop", order, prop: p, x: p.x, y: p.y, w: p.w, d: p.d };
  world.props[i] = ref;
  world.hash.insert(p.x, p.y, p.w, p.d, ref, old && (other => other.order > order));
}

/** Solid ground-floor cells and standing ground-floor fixtures. */
function hashBuilding(world: WorldCollision, b: Building, order: number): void {
  const previous = world.byBuilding[order];
  if (previous) for (const ref of previous) world.hash.remove(ref.x, ref.y, ref.w, ref.d, ref);
  const refs: SolidRef[] = [];
  world.byBuilding[order] = refs;
  if (b.retired) return;
  const before = previous && ((other: SolidRef) => other.order > order);
  for (let gx = 0; gx < b.w; gx++) {
    for (let gy = 0; gy < b.d; gy++) {
      if (!footprintSolid(b, gx, gy)) continue;
      const cell = b.grid[0]![gx]![gy]!;
      const box = cellWorldBox(b, cell);
      refs.push({ kind: "cell", order, building: b, cell, ...box });
    }
  }
  const coverage = b.fixtures.some(f => f.floor === 0 && !f.broken) ? interiorFloorCoverage(b) : undefined;
  for (const fixture of b.fixtures) {
    if (!fixtureSolid(b, fixture, coverage)) continue;
    const box = fixtureWorldBox(fixture);
    refs.push({ kind: "fixture", order, building: b, fixture, ...box });
  }
  for (const ref of refs) world.hash.insert(ref.x, ref.y, ref.w, ref.d, ref, before);
}

export function spawnFixtureFrags(town: Town, frags: FixtureFrag[], bodyLimit = Infinity): void {
  for (const frag of frags) {
    if (frag.pileMass) town.pile.addMass(frag.x, frag.y, frag.pileMass, frag.material);
    if (!preserveEffects && town.rubble.length >= bodyLimit) {
      town.pile.addMass(frag.x, frag.y, frag.mass, frag.material);
      continue;
    }
    addDebrisBody(town, {
      x: frag.x,
      y: frag.y,
      w: frag.w,
      d: frag.d,
      material: frag.material,
      layer: frag.layer,
      skin: frag.skin,
      vz: frag.vz,
      omega: frag.omega,
      shape: frag.shape,
      elev: frag.elev,
      mass: frag.mass,
      vx: frag.vx,
      vy: frag.vy,
    });
  }
}

/** Per-step dozer contact inputs shared by the contact passes. */
interface DozerContact {
  divine?: WorldStepOptions['divine'];
  town: Town;
  dozer: Dozer;
  particles: ParticlePool;
  events: WorldEvent[];
  bladeMul: number;
  grind: number;
  speed: number;
  dt: number;
  damaged: Set<Cell>;
  dozerPins: Set<Prop>;
  /** The hull met a solid this step: Ballast never carries the dozer through a wall. */
  solid: boolean;
}

/** Per-step career modifiers; absent runs the stock machine. */
export interface WorldStepOptions {
  divine?: Pick<import('./retribution').Retribution, 'contact'>;
  /** Collision mass multiplier (JATO burn). Scales ram, grind and shove. */
  hitMul?: number;
}

export function stepWorld(
  town: Town,
  dozer: Dozer,
  particles: ParticlePool,
  dt: number,
  options: WorldStepOptions = {},
): SimFrame {
  const events: WorldEvent[] = [];
  const birds: BirdFlush[] = [];
  let cash = 0;

  particles.wind = windHeading(town.seed);
  particles.wet = town.weather?.kind === "rain" || town.weather?.kind === "downpour";
  const relief = town.network.grade;
  let landing = 0;
  const x = dozer.motionStartX ?? dozer.x, y = dozer.motionStartY ?? dozer.y;
  if (relief) {
    // Slide along an uncut scarp. Reverse motion and the graded roads stay available.
    const slope = scarp(relief, x, y);
    if (!dozer.deckId && !dozer.fall && slope) {
      const { dx, dy, square } = slope;
      const gain = ((dozer.x - x) * dx + (dozer.y - y) * dy) / square;
      if (gain > 0) {
        dozer.x -= dx * gain;
        dozer.y -= dy * gain;
        const climb = Math.max(0, (dozer.vx * dx + dozer.vy * dy) / square);
        dozer.vx -= dx * climb;
        dozer.vy -= dy * climb;
      }
    }
    const stack = town.network.interchange;
    if (stack) landing = stack.step({ d: dozer, dt, fx: particles, events });
    else dozer.elev = heightAt(relief, dozer.x, dozer.y);
  }
  if (!dozer.fall && !dozer.deckId) resistCorePile(town, dozer, dt);

  migrateVehicles(town);
  if (town.authority?.propsAdded) {
    town.authority.propsAdded = false;
    invalidateWorldCollision();
  }
  const { world, rebuilt } = syncCollision(town);
  const { hash, nearby } = world;
  hash.query(dozer.x - 3, dozer.y - 3, 6, 6, nearby);

  // JATO's collision mass multiplier scales ram, grind and shove alike.
  const bladeMul = options.hitMul ?? 1, engineMul = bladeMul;
  const fwd = dozerForward(dozer);
  const alongBefore = dozer.vx * fwd.x + dozer.vy * fwd.y;
  const contact = prepareContact(town, dozer, particles, events, bladeMul, dt);
  contact.divine = options.divine;
  const pts = bladePoints(dozer);

  if (landing) cash += landOnSolids(contact, nearby, landing);
  else if (!dozer.fall) {
    for (const ref of nearby) {
      cash += bodyContact(contact, ref);
      // A 32 cm tower leg can pass between blade samples and sit in
      // the gap in front of the hull. Grind it once across the blade span.
      if (!ref.building?.elevatedTank || !dozer.bladeDown || !ref.cell || !cellPresent(ref.cell)) continue;
      const dx = ref.x + ref.w / 2 - dozer.x, dy = ref.y + ref.d / 2 - dozer.y;
      const reach = dx * fwd.x + dy * fwd.y;
      if (reach > .75 && reach <= DOZER.bladeReach + .36 &&
          Math.abs(dx * fwd.y - dy * fwd.x) <= DOZER.bladeHalf * (dozer.bladeWidthMul ?? 1) + .14)
        cash += bladeContact(contact, ref);
    }
    for (const pt of pts) cash = bladePointContacts(world, contact, pt, cash);
  }
  // The blade opens a pressure front across the wall, even if the structure stays up.
  for (const e of events) {
    if (e.kind !== "breach" && e.kind !== "chip") continue;
    const force = .78 + Math.min(.65, Math.abs(alongBefore) * .075);
    particles.plume(e.material ?? "concrete", e.x - fwd.x * .88, e.y - fwd.y * .88,
      Math.max(.6, e.z), fwd.x, fwd.y, e.kind === "chip" ? .46 : force, e.kind === "chip" ? 3 : 15);
  }
  cash = clearDestroyedProps(contact, birds, cash);
  cash += stepHazards(town, dozer, particles, events, dt);

  cash += town.exhibit?.step(dozer, dt, events, particles) ?? 0;
  const structStats: StructureStepStats = { stepped: 0, skipped: 0, changed: damageObservers.get(town)?.changed };
  cash = settleStructures(world, town, dozer, particles, events, dt, structStats, cash);

  if (retireStructures(town, dozer, dt) > 0) world.buildingHash = undefined;
  if (!dozer.fall && !dozer.deckId) roughenOverCollapsedSite(town, dozer, dt);

  const debris = stepDebris(town, dozer, particles, events, engineMul, dt);

  // Cars already process aerial hits against individual parts in vehicle/world.
  for (const e of events) {
    if (e.kind !== "rubble-hit" || e.mag < .8) continue;
    for (const {prop} of hash.query(e.x-.2,e.y-.2,.4,.4,nearby)) {
      if (!prop || prop.broken || e.x < prop.x-.2 || e.x > prop.x+prop.w+.2 ||
          e.y < prop.y-.2 || e.y > prop.y+prop.d+.2) continue;
      applyAssetHit(prop, e.mag*22, e.x-prop.x-prop.w/2, e.y-prop.y-prop.d/2, town);
      if (prop.hp <= 0) cash += destroyProp(town,prop,particles,events,e.x,e.y);
    }
  }
  const roadCar = town.roadCar;
  if(roadCar?.roadDemo && roadCar.autonomous && !roadCar.waypoints.length && roadCar.status==='operational') stepRoadVehicle(roadCar,town,0);
  stepAuthority(town, dozer, dt);
  stepTraffic(town, dozer, dt, hash);
  cash += stepVehicleWorld(town,dozer,particles,events,dt,bladeMul,engineMul);
  cash += applyRailHits(town, particles, events);
  cash += stepMonorails(town, dozer, dt, particles, events);
  cash += stepRoadBridges(town, dozer, dt, particles, events, birds);
  if (town.planGimmicks) {
    const pieces = stepPlanGimmicks(town, dozer, dt, particles, events);
    cash += pieces.cash;
    if (pieces.added) invalidateWorldCollision();
  }
  if (town.wrecks) for (const run of town.wrecks) cash += run.step(town, dt, particles, events);
  cash += town.countyWorks?.step(dozer, dt, particles, events) ?? 0;
  cash += town.stepSite?.(dozer, dt, particles, events) ?? 0;
  if (!dozer.fall && !dozer.deckId) applyGroundDrag(town, dozer, dt);
  stepTrees(town, dt, particles, events);
  if (town.yardBreaks?.length) stepYardBreaks(town, dt);
  settleTraffic(town, dozer, events, dt);
  shrugOffDrag(dozer, fwd.x, fwd.y, alongBefore, contact.solid || !!town.traffic?.stalled);

  keepInside(playableBounds(town), dozer, bladeClearance(dozer));
  if (!dozer.fall && (town.surface || town.features.length)) cash = dozerOnTerrain(town, dozer, particles, events, dt, cash);
  if (!dozer.fall && !dozer.deckId) for (const b of town.buildings) if (b.gardens) {
    const points = dozer.bladeDown ? bladePoints(dozer) : cropTrackPoints(dozer);
    for (const bed of b.gardens) {
      if (dozer.x < bed.x-4 || dozer.x > bed.x+bed.w+4 || dozer.y < bed.y-4 || dozer.y > bed.y+bed.d+4) continue;
      const n = churnPoints(bed, points, dozer.bladeDown ? FIELD_SWATH_RADIUS : FIELD_TRACK_RADIUS,
        dozer.bladeDown ? CHURN_SWATH : CHURN_TRACK);
      if (n && town.groundCondition !== "snow") cropFragments(bed, n, 0, dozer, particles);
    }
  }
  if (!dozer.fall && !landing && !dozer.deckId) emitDozerCues(town, dozer, particles, events, dt);
  town.loose?.step(town, dozer, dt);
  town.ottawaLocks?.step(dozer,dt,x,y,events);
  town.shallowWater?.step(dozer,dt,x,y,events);
  town.water?.step(town,dozer,particles,dt);
  particles.step(dt);
  depositSettledParticles(town, particles);

  return {
    cash,
    events,
    birds,
    debrisLoad: debris.load,
    metrics: {
      buildingsStepped: structStats.stepped,
      buildingsSkipped: structStats.skipped,
      collisionRebuilds: rebuilt ? 1 : 0,
    },
  };
}

/** The tear and the liner have their own lifetime, independent of the moving water. */
function stepYardBreaks(town: Town, dt: number): void {
  const list = town.yardBreaks!;
  for (let i = list.length - 1; i >= 0; i--) {
    const e = list[i]!;
    e.age += dt;
    if (e.age >= e.life) list.splice(i, 1);
  }
}

/** Blade point contact with every solid it sits inside. */
export function bladeTouches(ref: SolidRef, pt: { x: number; y: number }) {
  if (pt.x < ref.x || pt.y < ref.y || pt.x > ref.x + ref.w || pt.y > ref.y + ref.d) return false;
  const radius = ref.prop ? roundRadius(ref.prop) : 0;
  if (radius && Math.hypot(pt.x - ref.x - ref.w / 2, pt.y - ref.y - ref.d / 2) > radius) return false;
  return true;
}

function bladePointContacts({ hash, nearby }: WorldCollision, c: DozerContact, pt: { x: number; y: number }, cash: number): number {
  hash.query(pt.x - 0.2, pt.y - 0.2, 0.4, 0.4, nearby);
  for (const ref of nearby) {
    if ((ref.building?.elevatedTank && c.dozer.bladeDown) || !bladeTouches(ref, pt)) continue;
    cash += bladeContact(c, ref);
  }
  return cash;
}

/** Props worn to zero hp break apart, pay out, wear the tracks, and may scare up birds. */
function clearDestroyedProps(c: DozerContact, birds: BirdFlush[], cash: number): number {
  const { town, dozer, particles, events } = c;
  for (const p of town.props) {
    if (p.broken || p.hp > 0) continue;
    const def = getAsset(p.assetId);
    cash += destroyProp(town, p, particles, events, dozer.x, dozer.y);
    if (c.dozerPins.has(p)) events.push({ kind: 'bowling-strike', x: p.x, y: p.y, z: .5, mag: 1 });
    dozer.track += trackFromAsset(p, c.speed);
    if (def.birdGag) birds.push({ x: p.x, y: p.y });
  }
  return cash;
}

/** Step every structure, hand their rubble to debris, lean falling cells into neighbours, and pay bonuses. */
function settleStructures(world: WorldCollision, town: Town, dozer: Dozer, particles: ParticlePool, events: WorldEvent[], dt: number, structStats: StructureStepStats, cash: number): number {
  const struct = stepStructures(town.buildings, dt, particles, events, structStats);
  cash += struct.cash;
  const observer = damageObservers.get(town);
  for (const impact of struct.coreImpacts) {
    applyCoreImpact(town, dozer, particles, impact, events);
    if (observer && impact.pulse === Math.floor(impact.building.floors / 2)) {
      cash += strikeNeighbour(observer, impact.building, particles, events);
    }
  }
  for (const impact of struct.monumentImpacts) {
    if (impact.rolling) cash += applyMonumentRoll(town, dozer, impact, particles, events);
    else {
      town.shallowWater?.impact(impact,events);
      applyMonumentImpact(dozer, impact, events);
      if (impact.crush) cash += applyMonumentCrush(town, impact, particles, events);
    }
  }
  const bodyLimit = struct.rubbleSpawns.length + struct.fixtureFrags.length > 32 ? DEBRIS.activeCap : Infinity;
  for (const spawn of struct.rubbleSpawns) {
    spawnStructurePiece(town, spawn, bodyLimit);
  }
  spawnFixtureFrags(town, struct.fixtureFrags, bodyLimit);
  processRuptures(town, struct, particles);

  if (!struct.leans.length) return payCollapseBonuses(town, events, cash);
  if (!world.buildingHash) {
    world.buildingHash = new SpatialHash<Building>(8);
    for (const b of town.buildings) {
      if (!b.retired) world.buildingHash.insert(b.x, b.y, b.w * b.cellSize, b.d * b.cellSize, b);
    }
  }
  const { nearbyBuildings } = world;
  for (const lean of struct.leans) {
    world.buildingHash.query(lean.x - 3.2, lean.y - 3.2, 6.4, 6.4, nearbyBuildings);
    for (const other of nearbyBuildings) {
      const before = cash;
      cash = leanInto(other, lean, particles, events, cash);
      if (cash > before && other !== lean.source) observer?.secondary(lean.source, other);
    }
  }
  return payCollapseBonuses(town, events, cash);
}

/** Driving fast over a collapsed site's rough ground wears the tracks. */
function roughenOverCollapsedSite(town: Town, dozer: Dozer, dt: number): void {
  const overSite = siteContaining(town, dozer.x, dozer.y);
  if (!overSite) return;
  const feel = siteFeel(overSite, dozer.x, dozer.y);
  if (feel > 0.1 && dozerSpeed(dozer) > 1.6) dozer.track += feel * 1.1 * dt;
}

function prepareContact(town: Town, dozer: Dozer, particles: ParticlePool, events: WorldEvent[], bladeMul: number, dt: number): DozerContact {
  return {
    town, dozer, particles, events, bladeMul, dt,
    grind: (dozer.bladeDown ? DOZER.grindDps * (0.65 + (dozer.pushT > 0 ? DOZER.pushGrind : 1)) : DOZER.grindDps * 0.45) * bladeMul,
    speed: dozerSpeed(dozer), damaged: new Set(), dozerPins: new Set(), solid: false,
  };
}

/**
 * Ballast & Torque: give back that share of the forward speed rubble, grinding and vehicles took
 * this step. Never after a solid hit, so walls, props and fixtures still stop the machine.
 */
function shrugOffDrag(dozer: Dozer, fx: number, fy: number, alongBefore: number, solid: boolean): void {
  const cut = dozer.resistanceCut ?? 0;
  if (cut <= 0 || solid || alongBefore <= 0) return;
  const lost = alongBefore - (dozer.vx * fx + dozer.vy * fy);
  if (lost <= 0) return;
  dozer.vx += fx * lost * cut;
  dozer.vy += fy * lost * cut;
}

/** Sweep the oriented tread print once, before normal contacts could push the
 * machine off the object. Only the receiving floor takes the downward blow. */
function landOnSolids(c: DozerContact, nearby: SolidRef[], speed: number): number {
  const { town, dozer: d, particles, events } = c;
  const tracks = { x: d.x, y: d.y, w: DOZER.length, d: DOZER.width + .12, heading: d.heading, z: d.elev! - .34, h: .82 };
  crushUnderTracks(town, tracks, speed);
  let cash = 0;
  for (const ref of nearby) {
    const base = ref.prop?.elev ?? ref.building?.elev ?? heightAt(town.network.grade!, ref.x, ref.y);
    if (!boxContact(tracks, { x: ref.x + ref.w / 2, y: ref.y + ref.d / 2, w: ref.w, d: ref.d, z: base, h: .48, heading: 0 })) continue;
    if (ref.prop && !ref.prop.broken) ref.prop.hp = 0;
    if (ref.cell && ref.building && cellPresent(ref.cell))
      cash += applyCellDamage(ref.building, ref.cell, ref.cell.hp + 500, 0, 1, particles, events);
    if (ref.fixture && ref.building && !ref.fixture.broken) {
      const hit = applyFixtureDamage(ref.building, ref.fixture, ref.fixture.hp + 500, 0, 1, particles, events, true);
      spawnFixtureFrags(town, hit.frags);
      cash += hit.cash;
    }
  }
  return cash;
}

/** The blade cannot grind a wall a storey above the tracks, even at adjacent x/y. */
export function beyondReach(d: Dozer, ref: SolidRef) {
  const base = ref.building?.elev ?? ref.prop?.elev;
  return d.elev !== undefined && base !== undefined && Math.abs(d.elev - base) > 1.15;
}

/** The dozer body shoves into a nearby solid; returns cash earned. */
function bodyContact(c: DozerContact, ref: SolidRef): number {
  if (c.town.network.grade && beyondReach(c.dozer, ref)) return 0;
  if (ref.kind === "cell") return ramCell(c, ref);
  if (ref.kind === "prop") {
    bumpProp(c, ref.prop);
    return 0;
  }
  const fixture = ref.fixture;
  const host = ref.building;
  if (!fixture || !host || fixture.broken) return 0;
  const impact = resolveCircleSolid(c.dozer, ref.x, ref.y, ref.w, ref.d, 0.04);
  if (impact > 0) c.solid = true;
  if (impact <= 0.2) return 0;
  const hit = applyFixtureDamage(host, fixture, impact * 7, c.dozer.x - (ref.x + ref.w / 2), c.dozer.y - (ref.y + ref.d / 2), c.particles, c.events, true);
  spawnFixtureFrags(c.town, hit.frags);
  return hit.cash;
}

/** Dense materials and taller structures hit harder: wood ~0.9, a tall concrete block ~1.4. */
export function impactHeft(building: Building, material: Material): number {
  return 0.62 + MATERIALS[material].density * 0.5 + Math.min(6, building.floors) * 0.02;
}

/** Ramming a wall cell: heat, track wear, a thump on hard hits, and damage scaled by impact. */
function ramCell(c: DozerContact, ref: SolidRef): number {
  const { dozer } = c;
  if (!ref.building || !ref.cell) return 0;
  const impact = resolveCircleSolid(dozer, ref.x, ref.y, ref.w, ref.d, 0.08);
  if (impact > 0) c.solid = true;
  if (impact > 0 && c.town.works?.target === ref.building) c.town.works.touched = true;
  if (impact <= 0.4) return 0;
  dozer.heat += impact * DOZER.heatImpact * 0.08;
  dozer.track += impact * 0.35;
  if (impact > 1.6) {
    // Impact energy is closing speed times the structure's weight tier; the jolt drives into the wall.
    const heft = impactHeft(ref.building, ref.cell.material);
    c.events.push({
      kind: "impact",
      x: dozer.x,
      y: dozer.y,
      z: 0.6,
      mag: Math.min(2.6, impact * 0.35 * heft),
      material: ref.cell.material,
      dirX: -dozer.hitNx,
      dirY: -dozer.hitNy,
      heft,
    });
  }
  const cx = ref.x + ref.w / 2, cy = ref.y + ref.d / 2;
  const rear = (cx - dozer.x) * Math.cos(dozer.heading) + (cy - dozer.y) * Math.sin(dozer.heading) < -.25;
  const factor = c.divine?.contact(ref.building, dozer, cx, cy, rear) ?? 1;
  if (!factor) return 0;
  const amt = impact * DOZER.ramScale * 0.35 * c.bladeMul * factor;
  const gained = applyContactDamage(ref.building, ref.cell, amt, dozer.x - (ref.x + ref.w / 2), dozer.y - (ref.y + ref.d / 2), c.particles, c.events);
  c.damaged.add(ref.cell);
  return gained;
}

function bumpProp(c: DozerContact, p: Prop | undefined): void {
  const { dozer } = c;
  if (!p || p.broken) return;
  const radius = roundRadius(p);
  const impact = radius ? resolveRoundSolid(dozer, p.x + p.w / 2, p.y + p.d / 2, radius)
    : resolveCircleSolid(dozer, p.x, p.y, p.w, p.d, 0.05);
  if (impact > 0) c.solid = true;
  // A thin panel can sit entirely between the blade samples and the hull.
  // A machine still pushing into it at a crawl must wear it down too.
  if (impact <= 0) return;
  const household = p.residential || (c.town.yard && getAsset(p.assetId).family === "residential");
  if (impact <= .25 && !(dozer.throttle && household)) return;
  if (p.assetId === 'interior-bowling-pins') c.dozerPins.add(p);
  applyAssetHit(p, impact * 6, dozer.x - (p.x + p.w / 2), dozer.y - (p.y + p.d / 2), c.town);
  shakeTree(c.town, p, impact, p.x + p.w / 2 - dozer.x, p.y + p.d / 2 - dozer.y);
  dozer.track += trackFromAsset(p, c.speed) * 0.25;
  const def = getAsset(p.assetId);
  if (def.sparks && p.hp < p.maxHp * 0.7) {
    c.events.push({ kind: "spark", x: p.x + p.w / 2, y: p.y + p.d / 2, z: 0.8, mag: 0.35, material: p.material });
  }
}

/** The blade edge grinds whatever solid a blade point is inside; returns cash earned. */
function bladeContact(c: DozerContact, ref: SolidRef): number {
  if (c.town.network.grade && beyondReach(c.dozer, ref)) return 0;
  if (ref.kind === "cell") return grindCell(c, ref);
  const { dozer, speed } = c;
  if (ref.kind === "prop") {
    grindProp(c, ref.prop);
    return 0;
  }
  const fixture = ref.fixture;
  const host = ref.building;
  if (!fixture || !host || fixture.broken) return 0;
  const hit = applyFixtureDamage(host, fixture, (7 + speed * 3) * c.bladeMul * c.dt, Math.cos(dozer.heading), Math.sin(dozer.heading), c.particles, c.events, true);
  spawnFixtureFrags(c.town, hit.frags);
  return hit.cash;
}

/** Ram plus grind, weighted by how squarely the cell sits ahead; heavy work heats and slows the dozer. */
function grindCell(c: DozerContact, ref: SolidRef): number {
  const { dozer, speed, dt } = c;
  if (!ref.building || !ref.cell) return 0;
  if (c.town.works?.target === ref.building) c.town.works.touched = true;
  if (c.damaged.has(ref.cell) && !dozer.bladeDown) return 0;
  const fx = Math.cos(dozer.heading);
  const fy = Math.sin(dozer.heading);
  const toCx = ref.x + ref.w / 2 - dozer.x;
  const toCy = ref.y + ref.d / 2 - dozer.y;
  const ang = Math.max(0.35, (fx * toCx + fy * toCy) / (len(toCx, toCy) || 1));
  const ram = speed * DOZER.ramScale * ang * c.bladeMul * dt;
  const g = c.grind * dt * ang;
  const factor = c.divine?.contact(ref.building, dozer, ref.x + ref.w / 2, ref.y + ref.d / 2, false) ?? 1;
  if (!factor) return 0;
  const amt = (ram + g) * factor;
  const gained = applyContactDamage(ref.building, ref.cell, amt, fx, fy, c.particles, c.events);
  if (amt > 0.15) {
    dozer.heat += DOZER.heatGrind * dt * (dozer.bladeDown ? 1 : 0.35);
    if (speed > 3) {
      dozer.vx *= 1 - 0.55 * dt;
      dozer.vy *= 1 - 0.55 * dt;
    }
  }
  return gained;
}

function grindProp(c: DozerContact, p: Prop | undefined): void {
  const { dozer, speed } = c;
  if (!p || p.broken) return;
  if (p.assetId === 'interior-bowling-pins') c.dozerPins.add(p);
  applyAssetHit(p, (8 + speed * 4) * c.bladeMul * c.dt, Math.cos(dozer.heading), Math.sin(dozer.heading), c.town);
  shakeTree(c.town, p, (0.6 + speed * 0.2) * c.dt, Math.cos(dozer.heading), Math.sin(dozer.heading));
  const def = getAsset(p.assetId);
  if (def.sparks && p.hp < p.maxHp * 0.75) {
    c.events.push({ kind: "spark", x: p.x + p.w / 2, y: p.y + p.d / 2, z: 0.8, mag: 0.3, material: p.material });
  }
}

const LEAN_SPLASH: readonly (readonly [number, number])[] = [
  [0, 0],
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
];

/** A falling cell leans into a neighbouring building within 3.1 units, damaging the cells it lands on. */
function leanInto(other: Building, lean: StructureStepResult["leans"][number], particles: ParticlePool, events: WorldEvent[], cash: number): number {
  const right = other.x + other.w * other.cellSize;
  const bot = other.y + other.d * other.cellSize;
  const qx = clamp(lean.x, other.x, right);
  const qy = clamp(lean.y, other.y, bot);
  const dist = len(lean.x - qx, lean.y - qy);
  if (dist > 3.1) return cash;
  const toX = (other.x + right) / 2 - lean.x;
  const toY = (other.y + bot) / 2 - lean.y;
  const toward = lean.dx * toX + lean.dy * toY;
  if (toward < -0.4 && dist > 1.4) return cash;
  const gx = Math.floor((qx - other.x) / other.cellSize);
  const gy = Math.floor((qy - other.y) / other.cellSize);
  for (const [ox, oy] of LEAN_SPLASH) {
    const cell = other.grid[0]?.[gx + ox]?.[gy + oy];
    if (!cell || !cellPresent(cell)) continue;
    cash += applyCellDamage(other, cell, Math.max(24, lean.mag * 0.85), lean.dx, lean.dy, particles, events);
    const above = other.grid[1]?.[gx + ox]?.[gy + oy];
    if (above && cellPresent(above)) {
      cash += applyCellDamage(other, above, Math.max(16, lean.mag * 0.5), lean.dx, lean.dy, particles, events);
    }
  }
  return cash;
}

/** Each fully-down building leaves a collapsed site and pays its bonus once. */
function payCollapseBonuses(town: Town, events: WorldEvent[], cash: number): number {
  for (const b of town.buildings) {
    if (!b.fullyDown) continue;
    ensureCollapsedSite(town, b);
    if (b.collapseBonusPaid) continue;
    b.collapseBonusPaid = true;
    const bonus = buildingBonus(b);
    cash += bonus;
    events.push({
      kind: "cash",
      x: b.x + (b.w * b.cellSize) / 2,
      y: b.y + (b.d * b.cellSize) / 2,
      z: 2,
      mag: 2.2,
      demolitionBonus: true,
      cash: bonus,
    });
  }
  return cash;
}

export function terrainPins(dozer: Pick<Dozer, "x" | "y" | "heading">) {
  return [
    { x: dozer.x, y: dozer.y },
    { x: dozer.x + Math.cos(dozer.heading) * DOZER.radius, y: dozer.y + Math.sin(dozer.heading) * DOZER.radius },
    { x: dozer.x - Math.cos(dozer.heading) * DOZER.radius * 0.6, y: dozer.y - Math.sin(dozer.heading) * DOZER.radius * 0.6 },
  ];
}

/** Populate world-space lookups at load time, after placement and dispatch.
 * Both normal sync paths still run each tick, including the very first one. */
export function prepareWorld(town: Town): void {
  syncCollision(town);
  // Dispatch has already placed its props. The index above includes them.
  // A later roadblock sets the flag again and still wakes the normal step.
  if (town.authority) town.authority.propsAdded = false;
  prepareVehicleContacts(town);
  prepareStructureSleep(town.buildings);
}

/** Borrow the current contact index for a synchronous read-only scan. */
export function contactIndex(town: Town) {
  const { hash, byBuilding, props } = syncCollision(town).world;
  return { hash, solids: [...byBuilding.flat(), ...props].filter(r => !r.prop?.broken) };
}

export function scarp(f: NonNullable<Town["network"]["grade"]>, x: number, y: number) {
  const { dx, dy } = gradient(f, x, y, .55);
  const square = dx * dx + dy * dy;
  return square > 1.1 ? { dx, dy, square } : undefined;
}

/** Keep the dozer out of water and forest cores, leave seasonal tracks, and flatten crops. */
function dozerOnTerrain(town: Town, dozer: Dozer, particles: ParticlePool, events: WorldEvent[], dt: number, cash: number): number {
  const pins = terrainPins(dozer);
  if (pins.some((pin) => movementBlocked(terrainTraversalAt(town.features, pin.x, pin.y, town.surface), town.frozen))) {
    const startX = dozer.motionStartX ?? dozer.x;
    const startY = dozer.motionStartY ?? dozer.y;
    const resolved = resolveTraversal(dozer.x, dozer.y, startX, startY, town.features, town.surface, town.frozen);
    dozer.x = resolved.x;
    dozer.y = resolved.y;
    if (resolved.blocked) {
      dozer.vx *= 0.28;
      dozer.vy *= 0.28;
    }
  }
  if (town.network.grade) {
    // Street endpoints include a traffic buffer beyond the surveyed ground.
    const f = town.network.grade;
    const inset = bladeClearance(dozer);
    clampDozer(dozer, f.ox + inset, f.oy + inset, f.ox + f.cols - 1 - inset, f.oy + f.rows - 1 - inset);
    if (!town.network.interchange?.ride(dozer)) {
      dozer.elev = heightAt(f, dozer.x, dozer.y);
      dozer.gradePitch = contactPlane(f, dozer.x, dozer.y, dozer.heading).pitch;
    }
  }
  if (dozerSpeed(dozer) > 1.15 && !town.shallowWater?.contains(dozer.x,dozer.y)) leaveSeasonalTrack(town, dozer.x, dozer.y, dozer.heading);
  if (town.features.some((feature) => feature.kind === "field")) {
    cash += flattenCrops(town, dozer, particles, events, dt);
  }
  return cash;
}

function cropTrackPoints(dozer: Dozer): { x: number; y: number }[] {
  const f = dozerForward(dozer);
  const rx = -f.y;
  const ry = f.x;
  return [
    { x: dozer.x + rx * FIELD_TRACK_SEP, y: dozer.y + ry * FIELD_TRACK_SEP },
    { x: dozer.x - rx * FIELD_TRACK_SEP, y: dozer.y - ry * FIELD_TRACK_SEP },
  ];
}

function flattenCrops(
  town: Town,
  dozer: Dozer,
  particles: ParticlePool,
  events: WorldEvent[],
  dt: number,
): number {
  const bladeDown = dozer.bladeDown;
  const points = bladeDown ? bladePoints(dozer) : cropTrackPoints(dozer);
  const radius = bladeDown ? FIELD_SWATH_RADIUS : FIELD_TRACK_RADIUS;
  const mark = bladeDown ? CHURN_SWATH : CHURN_TRACK;
  cropSoundCredit = Math.min(FIELD_SOUNDS_PER_SEC, cropSoundCredit + FIELD_SOUNDS_PER_SEC * dt);
  let cash = 0;
  let frags = 0;
  let flattened = 0;
  for (const feature of town.features) {
    if (feature.kind !== "field") continue;
    const newly = churnPoints(feature, points, radius, mark);
    if (newly <= 0) continue;
    flattened += newly;
    const wasCleared = !!feature.cleared;
    cash += payFieldDamage(feature, newly);
    frags += cropFragments(feature, newly, frags, dozer, particles);
    cropFeedback(feature, wasCleared, dozer, events);
  }
  if (flattened > 0) {
    town.featureRevision += 1;
    particles.burst("dust", dozer.x, dozer.y, 0.22, 0.28 + Math.min(0.2, flattened * 0.01));
  }
  return cash;
}

function churnPoints(feature: FieldFeature, points: readonly { x: number; y: number }[], radius: number, mark: number): number {
  let newly = 0;
  for (const point of points) newly += churnFieldAt(feature, point.x, point.y, radius, mark);
  return newly;
}

/** Crop bits thrown from a standing field, capped per tick; returns how many were thrown. */
function cropFragments(feature: FieldFeature, newly: number, frags: number, dozer: Dozer, particles: ParticlePool): number {
  const take = Math.min(FIELD_CROP_FRAGS_PER_TICK - frags, Math.min(4, 1 + Math.floor(newly / 6)));
  if (take <= 0 || !standingCrop(feature.state)) return 0;
  particles.cropFrags(dozer.x, dozer.y, 0.32, take, cropFragmentColor(feature.crop));
  return take;
}

/** A rate-limited crush sound, and a cash pop when this pass clears a standing field. */
function cropFeedback(feature: FieldFeature, wasCleared: boolean, dozer: Dozer, events: WorldEvent[]): void {
  if (cropSoundCredit >= 1) {
    cropSoundCredit -= 1;
    events.push({ kind: "crush", x: dozer.x, y: dozer.y, z: 0.2, mag: dozer.bladeDown ? 0.38 : 0.22 });
  }
  if (!wasCleared && feature.cleared && standingCrop(feature.state)) {
    events.push({ kind: "cash", x: dozer.x, y: dozer.y, z: 0.4, mag: 1.2, cash: Math.max(1, Math.floor((feature.value ?? 0) * 0.2)) });
  }
}

// Also used on the private copy of the town during the closing shots.
export function spawnStructurePiece(town:Town, spawn:StructureStepResult['rubbleSpawns'][number],bodyLimit:number) {
    if (spawn.sinks && !town.frozen && town.surface && terrainTraversalAt(town.features, spawn.x, spawn.y, town.surface) === 'water') return;
    if(spawn.wall && spawn.floor===0)openStore(town,spawn.wall,spawn.x,spawn.y);
    if(spawn.binSheet) {
      const {x,y,dx,dy,elev}=spawn;
      const sheet=addDebrisBody(town,{x,y,w:spawn.panelW!,d:spawn.panelD!,elev,material:'metal',
        skin:'roofing',layer:'remnant',tint:0x9caeac,heading:Math.atan2(dy,dx),
        vx:dx*2.65,vy:dy*2.65,vz:-1.28,omega:dx*.85,thickness:.11});
      sheet.binSheet=true;
      sheet.pitch=-.63;
      return;
    }
    const cap = preserveEffects ? Infinity : spawn.aggregate ? DEBRIS.activeCap : bodyLimit;
    if (spawn.wreckRule?.debris && town.wreckSpawn) {
      town.wreckSpawn(town, spawn, cap, spawn.wreckRule);
      return;
    }
    const pieces=spawnCollapseDebris(town, spawn, cap);
    if (spawn.wall && pieces.length) {
      const tone=(spawn.material!=="glass"?spawn.wall.wallColor:undefined) ?? regionalWallPaint(spawn.wall,spawn.material)?.tone;
      if (tone!==undefined) for (const piece of pieces) {
        if (piece.layer==="remnant" && piece.seed%4!==1) piece.tint=tone;
      }
    }
}

export function processRuptures(town:Town, struct:StructureStepResult, particles:ParticlePool) {
  for (const r of struct.ruptures) {
    if (r.bin && r.building) rupture(town, r.building, r.bin, r.dirX, r.dirY, town.exhibit?.kind === "grain" && town.exhibit.targets[0] === r.building, r.z, r.side || r.kind==='silo');
    if (r.bin?.burst || r.bin?.definition.contents || r.bin?.stock?.kind==='potato' || r.building?.archetypeId==='blast-furnace-works') continue;
    if (r.kind === 'leak') continue;
    if (r.kind === 'cistern') {
      spill(town,'pool',r.x,r.y,r.radius,r.dirX,r.dirY,.76,r.z);
      continue;
    }
    if (r.kind === 'water') {
      spill(town,'tower',r.x,r.y,r.radius,r.dirX,r.dirY,r.building?.elevatedTank?.definition.height ?? 2);
      // Immediate splash is limited to the shattered shell and its lip.
      // The flood must actually reach any more distant flames.
      if (town.hazards) douse(town,r.x,r.y,r.radius*1.35,particles);
    }
    else Object.assign(armFuse(town, r.x, r.y, 'silo', r.dirX, r.dirY, true), { t: FIREBALL.siloDelay, rim: r.radius });
  }
}
