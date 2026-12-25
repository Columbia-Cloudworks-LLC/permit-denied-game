import '../world/communityBuildings';
import { LANDMARK_ARCHETYPES } from '../world/landmarkPack';
import { bulkSites } from '../world/bulkSites';
import { discoverYardAssets, type YardAsset } from '../world/yardCatalog';
import { vehicleDefinition } from '../vehicle/definitions';
import { partPose } from '../vehicle/runtime';
import type { VehicleState } from '../vehicle/types';
import { cellWorldBox, type Building, type Cell, type InteriorFixture, type Prop } from '../structure/types';
import { footprintSolid } from '../structure/building';
import { isCoreBearing } from '../structure/coreCollapse';
import type { IsolateLot } from '../debug/isolateLot';

// Install the same optional art and community registries as the game before discovering the yard.
import '../render/installCityArt';
import '../render/installStoreys';
import '../grocers/install';
import '../libraries/install';
import '../render/utilities/install';
import '../render/farms/install';
import '../render/installMosques';
import '../churches/install';
import '../render/estate/install';

export function auditCatalog(): YardAsset[] {
  const atlas = discoverYardAssets([], [...LANDMARK_ARCHETYPES, ...bulkSites], [], []);
  return [...discoverYardAssets(), ...atlas].sort((a, b) => a.id.localeCompare(b.id));
}

export const directions = { south: [0, -1], east: [-1, 0], north: [0, 1], west: [1, 0] } as const;
export type Side = keyof typeof directions;
export const sides = Object.keys(directions) as Side[];

type Piece =
  | { kind: 'cell'; b: Building; c: Cell }
  | { kind: 'fixture'; b: Building; f: InteriorFixture }
  | { kind: 'prop'; p: Prop }
  | { kind: 'part'; v: VehicleState; part: number };

export type Target = Piece & { index: number; label: string };

/** Freeze the address book at tick zero. A hole stays selectable, even after the site retires. */
export function targets(lot: IsolateLot): Target[] {
  const result: Target[] = [];
  const add = (piece: Piece, label: string) => result.push({ ...piece, index: result.length, label });
  for (const b of lot.town.buildings) {
    const prefix = lot.town.buildings.length > 1 ? b.name + ' · ' : '';
    if (!lot.bay.asset.fixture) for (const c of b.cells) {
      if (c.floor || !footprintSolid(b, c.gx, c.gy)) continue;
      const tag = c.silo?.id ?? (isCoreBearing(b, c.gx, c.gy) ? 'core' : c.doorS ? 'door' : c.loadingS ? 'loading bay' : c.role ?? 'wall');
      add({ kind: 'cell', b, c }, `${prefix}${c.gx},${c.gy} · ${tag}`);
    }
    for (const f of b.fixtures) if (f.floor === 0 && !f.broken) {
      add({ kind: 'fixture', b, f }, `${prefix}${f.kind} #${f.id}`);
    }
  }
  for (const p of lot.town.props) add({ kind: 'prop', p }, `${p.assetId} #${p.id}`);
  for (const v of lot.town.vehicles) {
    const def = vehicleDefinition(v.definitionId);
    def.parts.forEach((part, i) => add({ kind: 'part', v, part: i }, `${v.definitionId} · ${part.id}`));
  }
  return result;
}

export function anchor(t: Target) {
  if (t.kind === 'part') return partPose(t.v, t.part);
  const box = t.kind === 'cell' ? cellWorldBox(t.b, t.c) : t.kind === 'prop' ? t.p : t.f;
  return { x: box.x + box.w / 2, y: box.y + box.d / 2, z: t.kind === 'cell' ? 1.1 : .45 };
}

export function health(t: Target) {
  if (t.kind === 'part') {
    const part = t.v.parts[t.part];
    return { state: part.detached ? 'detached' : t.v.status, hp: 100 * (1 - part.damage), max: 100, skin: 0, skinMax: 0 };
  }
  if (t.kind !== 'cell') {
    const p = t.kind === 'prop' ? t.p : t.f;
    return { state: p.broken ? 'broken' : p.hp < p.maxHp ? 'damaged' : 'intact', hp: p.hp, max: p.maxHp, skin: 0, skinMax: 0 };
  }
  const { state, hp, maxHp, cladding } = t.c;
  return { state, hp, max: maxHp, skin: cladding?.hp ?? 0, skinMax: cladding?.maxHp ?? 0 };
}

export function initialTarget(all: Target[]) {
  const front = all.filter(t => t.kind === 'cell' && t.c.exterior.south);
  return (front[front.length >> 1] ?? all[0]).index;
}

export function approach(t: Target): Side {
  return t.kind === 'cell' ? sides.find(s => t.c.exterior[s]) ?? 'south' : 'south';
}

export function cutSide(all: Target[], indices: number[]): Side {
  const first = all[indices[0]];
  if (indices.length === 1) return approach(first);
  return sides.find(d => indices.every(i => {
    const t = all[i];
    return t.kind === 'cell' && t.c.exterior[d];
  })) ?? approach(first);
}

/** Split at corners, changes of depth and gaps, including courtyards and stepped wings. */
export function wallRun(all: Target[], target: Target, side: Side): number[] {
  if (target.kind !== 'cell' || !target.c.exterior[side]) return [target.index];
  const across = side === 'south' || side === 'north';
  const axis = across ? 'gx' : 'gy', fixed = across ? 'gy' : 'gx';
  const line = new Map<number, number>();
  for (const t of all) if (t.kind === 'cell' && t.b === target.b && t.c.exterior[side] &&
      t.c[fixed] === target.c[fixed]) line.set(t.c[axis], t.index);
  let start = target.c[axis];
  while (line.has(start - 1)) start--;
  const run: number[] = [];
  for (; line.has(start); start++) run.push(line.get(start)!);
  return run;
}

export function section(all: Target[], target: Target, side: Side, size: 'piece' | 'section' | 'wall' | 'floor') {
  if (size === 'piece' || target.kind !== 'cell') return [target.index];
  if (size === 'floor') return all.filter(t => t.kind === 'cell' && t.b === target.b).map(t => t.index);
  const run = wallRun(all, target, side);
  if (size === 'wall') return run;
  const center = run.indexOf(target.index);
  return run.slice(Math.max(0, center - 1), center + 2);
}
