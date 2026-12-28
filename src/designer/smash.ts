import { bindWreck } from '../wreck/runtime';
import { registerDraftProp } from '../world/catalog';
import { CELL, FLOOR_Z, SIM_DT } from '../game/constants';
import type { ParticlePool } from '../fx/particles';
import { createIsolateLot, type IsolateLot } from '../debug/isolateLot';
import { invalidateWorldCollision, stepWorld } from '../sim/worldSim';
import { monumentSweep } from '../structure/monument';
import { rooftopClearance } from '../structure/rooftop';
import { createDozer, dozerSpeed, stepDozer, type DriveInput } from '../vehicle/dozer';
import { VEHICLES, refreshVehicleIndex } from '../vehicle/definitions';
import type { VehicleDefinition } from '../vehicle/types';
import { worldBoundsToScreen, type ScreenAabb } from '../world/iso';
import { bayBuildings, bayVehicles, type YardAsset } from '../world/yardCatalog';
import type { Subject } from './package';

/** Clear ground around the asset in each mode: the catalog pad for inspection, room to drive for the sandbox. */
const EDIT_CLEARANCE = 5;
const SMASH_CLEARANCE = 18;

/**
 * Make a draft vehicle resolvable by id, the way runtime and renderer look definitions up. The
 * editor page owns its copy of the roster, so replacing an entry affects nothing outside it.
 */
export function registerVehicle(definition: VehicleDefinition): void {
  const index = VEHICLES.findIndex(v => v.id === definition.id);
  if (index >= 0) VEHICLES[index] = definition; else VEHICLES.push(definition);
  refreshVehicleIndex();
}

/** The yard-catalog entry for a subject, as `discoverYardAssets` would list it. */
export function subjectAsset(subject: Subject, clearance = EDIT_CLEARANCE): YardAsset {
  if(subject.kind==='prop'){
    const p=subject.definition;
    registerDraftProp(p);
    return {id:'prop:'+p.id,name:subject.source.name,category:p.family,material:p.material,destruction:p.destruction,variants:p.variants,w:p.footprint.w,d:p.footprint.d,clearance:Math.max(clearance,p.footprint.h+3),prop:p};
  }
  if (subject.kind === 'vehicle') {
    const v = subject.definition;
    return { id: `vehicle:${v.id}`, name: v.name, category: 'vehicle', material: 'mixed', destruction: 'assembly', variants: 2,
      w: v.length * 1.8, d: v.width * 1.6, clearance: Math.max(10, clearance), vehicle: v };
  }
  const a = subject.definition, cell = a.cellSize ?? CELL;
  return { id: `building:${a.id}`, name: a.label, category: 'building', material: a.construction.structure,
    destruction: `${a.construction.walls} collapse`, variants: 1, w: a.w * cell, d: a.d * cell,
    clearance: Math.max(clearance, a.floors * 0.55 + 3, a.monument ? monumentSweep(a.monument) * 0.5 : 0), archetype: a };
}

/** One subject alone on its lot, built by the production constructors. */
export function createSubjectLot(subject: Subject, options: { clearance?: number; variant?: number } = {}): IsolateLot {
  if (subject.kind === 'vehicle') registerVehicle(subject.definition);
  const lot = createIsolateLot(subjectAsset(subject, options.clearance), subject.kind === 'vehicle' ? (options.variant ?? 0) % 2 : 0);
  if (subject.wreck) bindWreck(lot.town, lot.bay, subject.wreck);
  invalidateWorldCollision();
  return lot;
}

/** Screen bounds of everything standing on the lot, including what rises above the roof line. */
export function lotBounds(lot: IsolateLot): ScreenAabb {
  let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity, top = 1;
  const grow = (x: number, y: number, w: number, d: number, z: number) => {
    minX = Math.min(minX, x); minY = Math.min(minY, y); maxX = Math.max(maxX, x + w); maxY = Math.max(maxY, y + d); top = Math.max(top, z);
  };
  for (const b of bayBuildings(lot.bay)) {
    const crown = b.monument ? b.monument.definition.height + 0.5 : b.elevatedTank ? b.elevatedTank.definition.height + 0.5 : 1.5 + rooftopClearance(b);
    const silos = Math.max(0, ...(b.silos ?? []).map(s => s.definition.height));
    grow(b.x, b.y, b.w * b.cellSize, b.d * b.cellSize, Math.max(b.floors * FLOOR_Z + crown, silos + 0.5));
    // Frame the rotating tips, including the wide prairie and highland rotors.
    if (b.monument?.definition.figure === "wind-turbine") {
      const h = b.monument.definition.height, margin = h * .15;
      grow(b.x - margin, b.y - margin, b.w * b.cellSize + 2 * margin, b.d * b.cellSize + 2 * margin, b.floors * FLOOR_Z + h * 1.5);
    }
    const span = b.monument?.definition.span;
    if (span) grow(b.x, b.y, b.w * b.cellSize + span.reach, b.d * b.cellSize, 0);
  }
  for (const v of bayVehicles(lot.bay)) {
    const d = VEHICLES.find(def => def.id === v.definitionId), reach = (d?.length ?? 4) * ((d?.modelId ?? d?.id) === 'tractor-trailer' ? 1.6 : 0.75);
    grow(v.x - reach, v.y - reach, reach * 2, reach * 2, (d?.height ?? 2) + 0.4);
  }
  if(lot.bay.prop) {
    const p=lot.bay.prop;
    grow(p.x,p.y,p.w,p.d,lot.bay.asset.prop!.footprint.h);
  }
  if (!Number.isFinite(minX)) return lot.camera;
  return worldBoundsToScreen(minX - 1.5, minY - 1.5, maxX - minX + 3, maxY - minY + 3, 0, top);
}

/** A Test Smash run: the subject on a drivable lot, the dozer facing it, and the running totals. */
export interface SmashSession {
  lot: IsolateLot;
  cash: number;
  ticks: number;
}

/** Build the sandbox lot and park the dozer south of the subject, blade toward it. */
export function createSmash(subject: Subject, variant = 0): SmashSession {
  const lot = createSubjectLot(structuredClone(subject), { clearance: SMASH_CLEARANCE, variant });
  const building = bayBuildings(lot.bay)[0], vehicle = bayVehicles(lot.bay)[0];
  const x = building ? building.x + building.w * building.cellSize / 2 : vehicle ? vehicle.x : lot.pad+(lot.bay.prop?.w??0)/2;
  const y = building ? building.y + building.d * building.cellSize + 6 : vehicle ? vehicle.y + 6 : lot.pad+(lot.bay.prop?.d??0)+6;
  lot.dozer = createDozer(Math.min(x, lot.town.maxX - 2), Math.min(y, lot.town.maxY - 2), -Math.PI / 2);
  return { lot, cash: 0, ticks: 0 };
}

/**
 * One fixed 60 Hz step of the sandbox: the game's own dozer and world step, split the same way
 * the game splits a fast step so the blade never skips a thin wall.
 */
export function stepSmash(session: SmashSession, input: DriveInput, particles: ParticlePool): void {
  const { town, dozer } = session.lot;
  // The game's anti-tunneling rule (game/fixedStep.ts): never more than 0.45 of a cell per sweep.
  const subSteps = Math.min(4, Math.max(1, Math.ceil(Math.abs(dozerSpeed(dozer)) * SIM_DT / (0.45 * CELL))));
  for (let i = 0; i < subSteps; i++) {
    stepDozer(dozer, input, SIM_DT / subSteps);
    session.cash += stepWorld(town, dozer, particles, SIM_DT / subSteps).cash;
  }
  session.ticks++;
}
