import { applyAssetHit,destroyProp } from '../sim/assets';
import { SIM_DT } from '../game/constants';
import type { ParticlePool } from '../fx/particles';
import type { IsolateLot } from '../debug/isolateLot';
import { invalidateWorldCollision, stepWorld } from '../sim/worldSim';
import { applyCellDamage } from '../structure/building';
import { isCoreBearing } from '../structure/coreCollapse';
import { faceRun } from '../structure/facadeTrim';
import { cellPresent, type Building, type Cell } from '../structure/types';
import { testVehicleImpact } from '../world/testYard';
import { bayBuildings, bayVehicles } from '../world/yardCatalog';

/** Damage states the preview can step an asset to, in order of severity. */
export const DAMAGE_STAGES = ['intact', 'cracked', 'breach', 'multi-breach', 'roof-sag', 'collapse'] as const;
export type DamageStage = typeof DAMAGE_STAGES[number];
export const DAMAGE_LABELS: Record<DamageStage, string> = {
  intact: 'Intact', cracked: 'Cracked', breach: 'Single breach', 'multi-breach': 'Multi-breach', 'roof-sag': 'Roof sag', collapse: 'Supports out',
};

const KILL = 10000;
/** Fixed steps run after the hits so breached cells fall and debris comes to rest. */
const SETTLE: Record<DamageStage, number> = { intact: 0, cracked: 0, breach: 75, 'multi-breach': 90, 'roof-sag': 0, collapse: 300 };
/** The longest the roof-sag stage waits for a panel to start sagging. */
const SAG_LIMIT = 360;
const VEHICLE_HITS: Record<Exclude<DamageStage, 'intact'>, [kind: 'front' | 'side' | 'overhead', strength: number][]> = {
  cracked: [['front', 3]], breach: [['front', 20]], 'multi-breach': [['front', 20], ['side', 20]], 'roof-sag': [['overhead', 20]], collapse: [['overhead', 120]],
};

const hit = (b: Building, cell: Cell, amount: number, particles: ParticlePool): void => {
  if (cellPresent(cell)) applyCellDamage(b, cell, amount, 0, -1, particles, []);
};

/** Ground-floor cells on the two faces the camera shows. */
function visibleGroundCells(b: Building): Cell[] {
  const ground = b.cells.filter(cell => cell.floor === 0);
  const faces = ground.filter(cell => cell.exterior.south || cell.exterior.east);
  if (faces.length) return faces;
  // An inset canopy can stand entirely on posts away from the footprint edges.
  const front = Math.max(...ground.map(cell => cell.gy));
  return ground.filter(cell => cell.gy === front).sort((a, c) => a.gx - c.gx);
}

/** The ground cells that hold the building up: an authored or automatic core's bearing cells, else every ground cell. */
function bearingCells(b: Building): Cell[] {
  const ground = b.cells.filter(cell => cell.floor === 0);
  return b.coreCollapse ? ground.filter(cell => isCoreBearing(b, cell.gx, cell.gy)) : ground;
}

function damageBuilding(b: Building, stage: DamageStage, particles: ParticlePool): void {
  const south = faceRun(b, 'south'), east = faceRun(b, 'east');
  if (!south.length && !east.length) south.push(...visibleGroundCells(b));
  if (stage === 'cracked') for (const cell of visibleGroundCells(b)) hit(b, cell, (cell.cladding?.hp ?? 0) + cell.maxHp * .5, particles);
  else if (stage === 'breach') { const run = south.length ? south : east, cell = run[run.length >> 1]; if (cell) hit(b, cell, KILL, particles); }
  else if (stage === 'multi-breach') {
    const cells = new Set([south, east].flatMap(run => run.filter((_, index) => index % 2 === 1 || run.length === 1)));
    // On a two-by-two footprint both runs can pick the same corner.
    if (cells.size === 1) {
      const other = visibleGroundCells(b).find(cell => !cells.has(cell));
      if (other) cells.add(other);
    }
    for (const cell of cells) hit(b, cell, KILL, particles);
  } else if (stage === 'roof-sag') {
    const top = b.cells.filter(cell => cell.floor === b.floors - 1 && (cell.exterior.south || cell.exterior.east));
    // Open decks can end in a slab with no exterior walls on the highest storey.
    for (const cell of top.length ? top : visibleGroundCells(b)) hit(b, cell, KILL, particles);
  }
  else if (stage === 'collapse') for (const cell of bearingCells(b)) hit(b, cell, KILL, particles);
}

const roofMoved = (b: Building): boolean => b.roofs.some(roof => roof.sag > 0 || roof.state !== 'intact')
  || !!b.openDecks && b.floorTiles.some(tile => tile.floor > 0 && !tile.void && tile.state !== 'intact');

/** Advance the lot's simulation by whole fixed steps, with the parked dozer taking no part. */
export function advanceLot(lot: IsolateLot, particles: ParticlePool, steps: number): void {
  for (let i = 0; i < steps; i++) stepWorld(lot.town, lot.dozer, particles, SIM_DT);
}

/**
 * Take a freshly built lot to a damage stage through the production damage path: the same cell
 * hits, support loss, roof stepping and debris the dozer causes. The lot must be intact on entry.
 */
export function applyDamageStage(lot: IsolateLot, stage: DamageStage, particles: ParticlePool): void {
  if (stage === 'intact') return;
  for (const vehicle of bayVehicles(lot.bay)) for (const [kind, strength] of VEHICLE_HITS[stage]) testVehicleImpact(vehicle, kind, strength);
  const p=lot.bay.prop;
  if(p){
    if(stage==='cracked')applyAssetHit(p,p.maxHp*.45,1,0);
    else destroyProp(lot.town,p,particles,[],p.x-1,p.y);
  }
  const buildings = bayBuildings(lot.bay);
  for (const building of buildings) damageBuilding(building, stage, particles);
  invalidateWorldCollision();
  if (stage === 'roof-sag') {
    // Stop the moment a panel starts to go, so the preview holds the sag rather than the hole it leaves.
    for (let i = 0; i < SAG_LIMIT && !buildings.some(roofMoved); i++) advanceLot(lot, particles, 1);
    advanceLot(lot, particles, 6);
    return;
  }
  advanceLot(lot, particles, SETTLE[stage]);
}

/** Standing share of a lot's building cells, and what its special structures are doing. */
export function lotStatus(lot: IsolateLot): { standing: number; total: number; notes: string[] } {
  let standing = 0, total = 0;
  const notes: string[] = [];
  for (const b of bayBuildings(lot.bay)) {
    total += b.cells.length;
    standing += b.cells.filter(cellPresent).length;
    if (b.coreCollapse) notes.push(`core ${b.coreCollapse.phase} · capacity ${Math.round(b.coreCollapse.capacity * 100)}%`);
    if (b.monument) notes.push(`monument ${b.monument.phase} · support ${Math.round(b.monument.support * 100)}%`);
    if (b.elevatedTank) notes.push(`tank ${b.elevatedTank.phase} · ${b.elevatedTank.legs} legs`);
    for (const silo of b.silos ?? []) notes.push(`silo ${silo.definition.id} ${silo.phase}`);
    const roofs = b.roofs.filter(roof => roof.state !== 'gone').length;
    if (b.roofs.length) notes.push(`roof ${roofs}/${b.roofs.length} sections`);
  }
  for (const v of bayVehicles(lot.bay)) notes.push(`vehicle ${v.status} · ${v.parts.filter(part => part.detached).length} parts off`);
  return { standing, total, notes };
}
