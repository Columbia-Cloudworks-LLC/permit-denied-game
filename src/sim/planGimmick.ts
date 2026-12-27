import type { ParticlePool } from '../fx/particles';
import type { Building, Prop, WorldEvent } from '../structure/types';
import type { Dozer } from '../vehicle/dozer';
import { FERRY } from '../vehicle/runtime';
import type { VehicleState } from '../vehicle/types';
import { heightAt } from '../world/elevation';
import { spawnAsset } from '../world/catalog';
import type { CityDecor, CityPlanGimmick, CityPlanProp, PlanFluid } from '../world/cityPlan';
import { roadSurfaceAt } from '../world/roads';
import { surfaceAt } from '../world/terrain';
import type { Town } from '../world/town';
import { destroyProp } from './assets';
import { lightGroundFire } from './fuse';

/**
 * A city plan's set pieces (`CityPlanGimmick`). Each waits on something the dozer can break: a dike
 * gate, a canal wall, a lava crust, a tank, a mooring, or one of the plan's pinned landmarks. The
 * first time that goes, the piece fires once: a flood spreads over its box of ground and drags on
 * everything that drives through it from then on, rock drops where the plan says, fuel burns on
 * the ground, steam vents, or a moored hull is cast loose. Seeded by nothing: what happens is fixed
 * by the plan, so a recorded run replays it.
 *
 * Ground drag is also where a beach biome's deep sand is felt (`BiomeProfile.softSand`).
 */
export const PLAN_GIMMICK = {
  /** Extra drag (1/s at full depth) on anything driving through each fluid. */
  drag: { mud: 2.6, water: 1.5, molasses: 4.2 } satisfies Record<PlanFluid, number>,
  /** Deep sand's drag at `softSand` 1, off the pavement. */
  sand: 2.2,
  /** Seconds a flood takes to spread to full depth. */
  rise: 2.4,
  /** What a piece pays the first time it goes off, and each boulder that lands on something. */
  bonus: 250, crush: 40,
  /** The rock that falls. */
  boulder: 'lava-boulder',
  /** A steam vent: how close it scalds the dozer, and the engine heat it adds. */
  scald: 3.2, heat: 9,
  /** Ground fire radius and seconds for each of a piece's `fires`. */
  fire: 1.3, burn: 7,
  /** How far a pinned landmark may have been nudged from its pin and still be the one meant. */
  pin: 4,
} as const;

export interface PlanGimmickState {
  /** The site draws a shoreline that follows the local terrain. */
  customSurface?: boolean;
  def: CityPlanGimmick;
  /** The props stood for it, in the plan's order. */
  triggers: Prop[];
  /** The pinned landmark it hangs on, when it has one. */
  building?: Building;
  fired: boolean;
  /** How far its flood has spread, 0 to 1. */
  level: number;
}

/** Stand a plan prop with its centre on the plan's point. */
export function standPlanProp(pin: CityPlanProp): Prop {
  const prop = spawnAsset(pin.assetId, 0, 0, pin.heading ?? 0);
  prop.x = pin.x - prop.w / 2;
  prop.y = pin.y - prop.d / 2;
  return prop;
}

/** Stand every set piece's triggers and find the landmark each hangs on. The town adds the props. */
export function buildPlanGimmicks(decor: Pick<CityDecor, 'gimmicks' | 'landmarks'>, buildings: readonly Building[]): PlanGimmickState[] {
  return decor.gimmicks.map(def => {
    const pin = def.landmark === undefined ? undefined : decor.landmarks[def.landmark];
    const building = pin && buildings
      .filter(entry => entry.archetypeId === pin.buildingId && Math.hypot(entry.x - pin.x, entry.y - pin.y) <= PLAN_GIMMICK.pin)
      .sort((a, c) => Math.hypot(a.x - pin.x, a.y - pin.y) - Math.hypot(c.x - pin.x, c.y - pin.y))[0];
    return { def, triggers: (def.triggers ?? []).map(standPlanProp), building, fired: false, level: 0 };
  });
}

export const planGimmickProps = (states: readonly PlanGimmickState[]): Prop[] => states.flatMap(state => state.triggers);

const down = (building: Building | undefined): boolean => !!building && (building.fullyDown || building.collapseBonusPaid || (!!building.monument && building.monument.phase !== 'standing' && building.monument.phase !== 'warning'));

/** Where a piece goes off: the trigger that broke, or the middle of its landmark. */
function origin(state: PlanGimmickState): { x: number; y: number } | undefined {
  const broke = state.triggers.find(prop => prop.broken);
  if (broke) return { x: broke.x + broke.w / 2, y: broke.y + broke.d / 2 };
  const b = state.building;
  return down(b) ? { x: b!.x + b!.w * b!.cellSize / 2, y: b!.y + b!.d * b!.cellSize / 2 } : undefined;
}

/**
 * Fire the pieces whose trigger has gone, and spread the floods that are rising. Returns the cash
 * paid and whether props were added, so the world can rebuild its collision hash.
 */
export function stepPlanGimmicks(town: Town, dozer: Dozer, dt: number, particles: ParticlePool, events: WorldEvent[]): { cash: number; added: boolean } {
  let cash = 0, added = false;
  for (const state of town.planGimmicks ?? []) {
    if (state.fired) {
      if (state.def.flood && state.level < 1) {
        state.level = Math.min(1, state.level + dt / PLAN_GIMMICK.rise);
        town.visualRevision++;
      }
      continue;
    }
    const at = origin(state);
    if (!at) continue;
    state.fired = true;
    cash += PLAN_GIMMICK.bonus;
    events.push({ kind: 'cash', x: at.x, y: at.y, z: 1.4, mag: 1.6, cash: PLAN_GIMMICK.bonus });
    const { def } = state;
    if (def.flood) {
      const { flood } = def;
      particles.burst(flood.fluid === 'molasses' ? 'soot' : 'steam', at.x, at.y, 0.3, 1.4);
      events.push({ kind: 'snap', x: at.x, y: at.y, z: 0.4, mag: 1.4, material: 'concrete' });
    }
    if (def.steam) {
      particles.burst('steam', at.x, at.y, 0.4, 2.4);
      particles.flames(at.x, at.y, 0.3, 6, 1.4);
      lightGroundFire(town, at.x, at.y, PLAN_GIMMICK.fire * 0.8, PLAN_GIMMICK.burn * 0.6);
      if (Math.hypot(dozer.x - at.x, dozer.y - at.y) <= PLAN_GIMMICK.scald) dozer.heat = Math.min(100, dozer.heat + PLAN_GIMMICK.heat);
      events.push({ kind: 'snap', x: at.x, y: at.y, z: 0.6, mag: 1.8, material: 'concrete' });
    }
    for (const [x, y] of def.fires ?? []) {
      lightGroundFire(town, x, y, PLAN_GIMMICK.fire, PLAN_GIMMICK.burn);
      particles.flames(x, y, 0.3, 5, 1.2);
    }
    for (const [x, y] of def.boulders ?? []) {
      cash += dropBoulder(town, x, y, particles, events);
      added = true;
    }
    if (def.castOff) castOff(town, def.castOff, particles, events);
  }
  return { cash, added };
}

/** Rock lands at a point: it breaks the props under it, then stands there as an obstacle to shove aside. */
function dropBoulder(town: Town, x: number, y: number, particles: ParticlePool, events: WorldEvent[]): number {
  let cash = 0;
  const rock = spawnAsset(PLAN_GIMMICK.boulder, 0, 0, 0, Math.floor(Math.abs(x * 7 + y * 13)));
  rock.x = x - rock.w / 2;
  rock.y = y - rock.d / 2;
  if (town.network.grade) rock.elev = heightAt(town.network.grade, x, y);
  for (const prop of town.props) {
    if (prop.broken || prop.x > rock.x + rock.w || prop.x + prop.w < rock.x || prop.y > rock.y + rock.d || prop.y + prop.d < rock.y) continue;
    cash += destroyProp(town, prop, particles, events, x, y) + (prop.residential ? 0 : PLAN_GIMMICK.crush);
  }
  town.props.push(rock);
  particles.radialDust(x, y, 1.3, 8);
  events.push({ kind: 'collapse', x, y, z: 0, mag: 1.3 });
  return cash;
}

/** Part the lines of the ferry at the plan's berth `ferry` and send it off along (`dx`, `dy`). */
function castOff(town: Town, order: NonNullable<CityPlanGimmick['castOff']>, particles: ParticlePool, events: WorldEvent[]): void {
  const berth = town.cityDecor?.ferries[order.ferry];
  const hull = berth && town.vehicles.find(v => v.afloat?.moored && Math.abs(v.afloat.x - berth.x) < 0.01 && Math.abs(v.afloat.y - berth.y) < 0.01);
  if (!hull || town.frozen) return;
  const length = Math.hypot(order.dx, order.dy) || 1;
  hull.afloat!.moored = false;
  hull.vx = order.dx / length * FERRY.kick;
  hull.vy = order.dy / length * FERRY.kick;
  hull.sleeping = false;
  hull.rest = 0;
  hull.revision++;
  hull.pendingCash += FERRY.bonus;
  particles.burst('steam', hull.x, hull.y, 0.4, 1.2, hull.yardOwner);
  events.push({ kind: 'snap', x: hull.x, y: hull.y, z: 0.6, mag: 1.8, material: 'metal' });
}

/** The flood standing at a point, deepest first: its fluid and how far it has risen. */
export function planFloodAt(town: Pick<Town, 'planGimmicks'>, x: number, y: number): { fluid: PlanFluid; level: number } | undefined {
  let best: { fluid: PlanFluid; level: number } | undefined;
  for (const state of town.planGimmicks ?? []) {
    const flood = state.def.flood;
    if (!flood || state.level <= 0 || x < flood.x || y < flood.y || x > flood.x + flood.w || y > flood.y + flood.d) continue;
    if (!best || PLAN_GIMMICK.drag[flood.fluid] * state.level > PLAN_GIMMICK.drag[best.fluid] * best.level) best = { fluid: flood.fluid, level: state.level };
  }
  return best;
}

/**
 * Extra drag (1/s) the ground puts on something driving over a point: a flood it stands in, or a
 * beach biome's deep sand off the pavement. Zero on ordinary ground.
 */
export function groundDragAt(town: Pick<Town, 'planGimmicks' | 'biome' | 'surface' | 'network'>, x: number, y: number): number {
  const flood = planFloodAt(town, x, y);
  const wet = flood ? PLAN_GIMMICK.drag[flood.fluid] * flood.level : 0;
  const soft = town.biome.softSand ?? 0;
  if (soft <= 0 || !town.surface || surfaceAt(town.surface, x, y) !== 'sand' || roadSurfaceAt(town.network, x, y).on) return wet;
  return Math.max(wet, PLAN_GIMMICK.sand * soft);
}

/** Slow the dozer and every ground vehicle by the drag of the ground each stands on. */
export function applyGroundDrag(town: Town, dozer: Dozer, dt: number): void {
  if (!town.planGimmicks?.length && !town.biome.softSand) return;
  const slow = (body: { x: number; y: number; vx: number; vy: number }) => {
    const drag = groundDragAt(town, body.x, body.y);
    if (drag <= 0) return;
    const keep = Math.exp(-drag * dt);
    body.vx *= keep;
    body.vy *= keep;
  };
  slow(dozer);
  for (const v of town.vehicles as VehicleState[]) if (!v.afloat && !v.rail && !v.sleeping) slow(v);
}
