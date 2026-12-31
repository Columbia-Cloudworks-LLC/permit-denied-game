import { supplies } from '../world/waterAssets';
import { spill } from './deluge';
import { LooseField } from "./loose";
import { heightAt } from "../world/elevation";
import { hitVehicle } from '../vehicle/runtime';
import { hitObject, objectFragments } from './objectBehavior';
import { EXPLODE } from "../game/constants";
import { len, norm } from "../game/math";
import { ParticlePool, debrisKind } from "../fx/particles";
import type { Prop, WorldEvent } from "../structure/types";
import { getAsset, treeOf, type AssetDef } from "../world/catalog";
import type { Town } from "../world/town";
import { stockFor } from './stores';
import { addDebrisBody } from "./debris";
import { machineBreak } from "../structure/rooftop";
import { burstAt } from './ignition';
import { armFuse, blackout, hazardsOf, lightGroundFire } from "./fuse";
import { breakYardAsset } from "./yardBreaks";
import { fellTree } from "./trees";

export function applyAssetHit(prop: Prop, amount: number, nx: number, ny: number, town?: Town): void {
  const def = getAsset(prop.assetId);
  hitObject(prop, def, amount, nx, ny);
  if (town && prop.hp > 0 && prop.hp <= prop.maxHp * .5 && !prop.releasedPart) {
    releasePart(town, prop, def, nx, ny);
  }
}

export function destroyProp(
  town: Town,
  prop: Prop,
  particles: ParticlePool,
  events: WorldEvent[],
  impactX: number,
  impactY: number,
  generation = 0,
): number {
  if (prop.broken) return 0;
  const def = getAsset(prop.assetId);
  prop.broken = true;
  prop.hp = 0;
  const cx = prop.x + prop.w * 0.5;
  const cy = prop.y + prop.d * 0.5;
  const [nx, ny] = norm(cx - impactX, cy - impactY);
  if (def.id === 'fire-hydrant' || def.blackout) town.countyWorks?.rupture(prop, nx, ny, !!def.blackout);
  if (def.id === 'fire-hydrant') spill(town,'hydrant',cx,cy,.59,nx,ny);
  const supply = supplies.get(def.id);
  if (supply) {
    const r = supply.radius;
    const raised = def.id === 'farm-standpipe';
    const kind = raised ? 'tower' : def.id === 'process-reservoir' ? 'reservoir' : supply.volume > 1 ? 'tank' : 'pool';
    spill(town, kind, cx, cy, r, nx, ny,
      supply.volume / (Math.PI * r * r), raised ? 3.43 : 0, raised ? prop.variant : undefined);
  }
  if (def.id === "grain-bin") {
    const loose = town.loose ??= new LooseField();
    const stock=stockFor(town,cx,cy,21);
    loose.sources.push({kind:stock.kind,x:cx,y:cy,z:(town.network.grade ? heightAt(town.network.grade,cx,cy) : prop.elev)+1.9,
      dx:nx,dy:ny,age:0,duration:1.65,volume:stock.initial,reach:2.4,delivered:0,contract:false});
  }
  if (prop.waterFixture === 'chlorine') prop.tipDirection = { x: nx, y: ny };
  // A tree cracks at the foot and goes over whole; its litter comes when it lands.
  if (treeOf(def)) particles.burst("wood", cx, cy, 0.3, 0.5);
  else particles.burst(debrisKind(def.material), cx, cy, 0.8 + def.footprint.h * 0.15, 0.7 + def.debris.particles * 0.08);
  if (def.sparks) {
    events.push({ kind: "spark", x: cx, y: cy, z: 0.9, mag: 0.55, material: def.material });
    particles.burst("metal", cx, cy, 1.1, 0.8);
  }
  if (def.breakFx) machineBreak(particles, events, def.breakFx, cx, cy, 0.4 + def.footprint.h * 0.6, 0.8);
  if (def.torch) lightGroundFire(town, cx, cy, def.torch);
  if (def.blackout) {
    blackout(town, cx, cy, def.blackout);
    particles.arcSparks(cx, cy, 1, 2);
    events.push({ kind: "blackout", x: cx, y: cy, z: 1, mag: 1.2 });
  }
  const yardCue = breakYardAsset(town, prop, def, nx, ny, particles);
  let cash = prop.residential ? 0 : def.cash;
  if (def.birdGag) {
    events.push({ kind: "bird", x: cx, y: cy, z: 2.2, mag: 0.4, cash });
  } else if (def.fireball) {
    // Fuel does not go at once: the wreck hisses on a fuse, then the fireball vents the way it was pushed.
    events.push({ kind: "snap", x: cx, y: cy, z: 0.8, mag: 0.5, cash, salvage: def.salvage });
    armFuse(town, cx, cy, def.fireball, nx, ny, generation > 0);
    if (generation === 0) events.push({ kind: "fuse", x: cx, y: cy, z: 0.6, mag: 1 });
  } else if (def.destruction === "explosive") {
    burstAt(hazardsOf(town),'impact',cx,cy,.56,1.4,nx,ny);
    events.push({ kind: "blast", x: cx, y: cy, z: 0.9, mag: 1.4, cash, material: def.material, salvage: def.salvage });
  } else {
    events.push({ kind: "snap", x: cx, y: cy, z: 0.8, mag: 0.5, cash, salvage: def.salvage,
      yardCue: supply || def.id === 'fire-hydrant' ? 'splash' : yardCue ?? (prop.residential ? def.material : undefined) });
  }
  if (!yardCue) spawnFromRecipe(town, prop, def, nx, ny);
  if (def.destruction === "explosive" && !def.fireball && generation <= EXPLODE.maxGeneration) {
    cash += applyExplosion(town, cx, cy, def, particles, events, generation);
  }
  return cash;
}

// Release the last piece of the recipe early. No extra mass, cash or bodies.
// A single lethal hit still produces the same pieces as multiple scrapes.
function releasePart(town: Town, p: Prop, def: AssetDef, nx: number, ny: number): void {
  const part = def.id === "windpump" ? "vanes" : def.id === "grain-bin" ? "rungs" :
    def.id === "farm-implement" ? "lid" : def.id === "solar-panel" ? "pv" : undefined;
  if (!part) return;
  const h = def.footprint.h, elev = town.network.grade ? 0 : p.elev;
  const frag = objectFragments(def, { ...p, h, elev }, nx, ny).pop()!;
  const long = part === "rungs";
  addDebrisBody(town, { ...frag, x:p.x+p.w/2, y:p.y+p.d/2, w:long?1.85:.67, d:long?.27:.57,
    heading:p.heading, elev:elev+h*.79, skin:part, vz:.65, omega:2.4, shape:"panel" });
  p.releasedPart = true;
}

function spawnFromRecipe(town: Town, prop: Prop, def: AssetDef, nx: number, ny: number): void {
  if (fellTree(town, prop, def, nx, ny)) return;
  if (def.destruction === 'crush' && def.debris.pileMass > 0) town.pile.addMass(prop.x + prop.w / 2, prop.y + prop.d / 2, def.debris.pileMass, def.material);
  if (!prop.releasedPart) releasePart(town, prop, def, nx, ny);
  const fragments = objectFragments(def, { ...prop, elev: town.network.grade ? 0 : prop.elev, h: def.footprint.h }, nx, ny);
  if (prop.releasedPart) fragments.pop();
  for (const fragment of fragments) {
    const body = addDebrisBody(town, { ...fragment, heading: Math.atan2(ny, nx) });
    town.wreckage?.salvage(body, prop);
  }
}

function applyExplosion(
  town: Town,
  x: number,
  y: number,
  source: AssetDef,
  particles: ParticlePool,
  events: WorldEvent[],
  generation: number,
): number {
  const blast: Blast = {
    x, y, generation,
    radius: source.explodeRadius || EXPLODE.radius,
    damage: source.explodeDamage || EXPLODE.damage,
    impulse: source.explodeImpulse || EXPLODE.impulse,
  };
  particles.burst("dust", x, y, 0.6, 1.4);
  particles.burst("metal", x, y, 0.8, 1.1);
  blastVehicles(town, blast);
  let cash = 0;
  for (const other of town.props) cash += blastProp(town, other, blast, particles, events);
  blastRubble(town, blast);
  return cash;
}

interface Blast { x: number; y: number; radius: number; damage: number; impulse: number; generation: number }

function blastVehicles(town: Town, { x, y, radius, impulse }: Blast): void {
  for(const v of town.vehicles){const dx=v.x-x,dy=v.y-y,dist=Math.hypot(dx,dy);if(dist<radius)hitVehicle(v,[{x:v.x,y:v.y,z:v.elev+.7,nx:dx/(dist||1),ny:dy/(dist||1),nz:0,impulse:impulse*(1-dist/radius),source:'explosion'}]);}
}

/** Damages and shoves one prop in the blast; a prop it breaks pays out and may chain. */
function blastProp(town: Town, other: Prop, blast: Blast, particles: ParticlePool, events: WorldEvent[]): number {
  const { x, y, radius, damage, impulse, generation } = blast;
  if (other.broken) return 0;
  const ox = other.x + other.w * 0.5;
  const oy = other.y + other.d * 0.5;
  const dist = len(ox - x, oy - y);
  if (dist > radius || dist < 1e-4) return 0;
  const falloff = 1 - dist / radius;
  other.hp -= damage * falloff;
  other.vx += ((ox - x) / dist) * impulse * falloff;
  other.vy += ((oy - y) / dist) * impulse * falloff;
  if (other.hp > 0) {
    if (other.hp <= other.maxHp*.5 && !other.releasedPart) releasePart(town, other, getAsset(other.assetId), ox-x, oy-y);
    return 0;
  }
  const def = getAsset(other.assetId);
  if (def.destruction !== "explosive" || generation < EXPLODE.maxGeneration) {
    return destroyProp(town, other, particles, events, x, y, generation + 1);
  }
  // The last chain generation breaks without exploding again.
  other.broken = true;
  other.hp = 0;
  spawnFromRecipe(town, other, def, (ox - x) / dist, (oy - y) / dist);
  const cash = other.residential ? 0 : def.cash * .5;
  events.push({ kind: "snap", x: ox, y: oy, z: 0.7, mag: 0.4, cash, salvage: def.salvage });
  return cash;
}

function blastRubble(town: Town, { x, y, radius, impulse }: Blast): void {
  for (const r of town.rubble) {
    const dist = len(r.x - x, r.y - y);
    if (dist > radius || dist < 1e-4) continue;
    const falloff = 1 - dist / radius;
    r.vx += ((r.x - x) / dist) * impulse * falloff * 1.4;
    r.vy += ((r.y - y) / dist) * impulse * falloff * 1.4;
    r.sleeping = false;
    r.touchedAt = 0;
  }
}

export function trackFromAsset(prop: Prop, speed: number): number {
  const def = getAsset(prop.assetId);
  if (def.trackHazard <= 0) return 0;
  return speed > 5.5 ? def.trackHazard * 34 : def.trackHazard * 10;
}
