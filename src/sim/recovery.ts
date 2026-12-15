import { applyCoreImpact } from './coreImpact';
import { spawnCollapseDebris } from './debris';
import { spawnFixtureFrags } from './worldSim';
import { FLOOR_Z } from '../game/constants';
import { applyCellDamage, stepStructures, buildingBonus } from '../structure/building';
import { ensureCollapsedSite } from '../structure/site';
import { cellPresent, type Building, type WorldEvent } from '../structure/types';
import type { ParticlePool } from '../fx/particles';
import type { Dozer } from '../vehicle/dozer';
import type { Town } from '../world/town';

export type RoofHit = { building: Building; enter: number; exit: number; top: number };

/** The machine's facing is also the aircraft's course. Sweep the width of the
 * tracks down that ray, choosing only the first roof still three storeys high. */
export function findRooftop(town: Town, dz: Dozer): RoofHit | undefined {
  let hit: RoofHit | undefined;
  const dx = Math.cos(dz.heading),
    dy = Math.sin(dz.heading);
  for (const b of town.buildings) {
    if (b.retired || b.fullyDown || b.collapseBonusPaid || b.floors < 3 || b.coreCollapse?.phase === 'falling')
      continue;
    let enter = 0,
      exit = Infinity;
    for (const [p, v, min, width] of [
      [dz.x, dx, b.x, b.w * b.cellSize],
      [dz.y, dy, b.y, b.d * b.cellSize],
    ]) {
      const a = min - 0.72 - p,
        z = min + width + 0.72 - p;
      if (Math.abs(v) < 1e-7) {
        if (a > 0 || z < 0) exit = -1;
        continue;
      }
      enter = Math.max(enter, Math.min(a / v, z / v));
      exit = Math.min(exit, Math.max(a / v, z / v));
    }
    if (exit <= enter || exit < 1 || (hit && enter >= hit.enter)) continue;
    let floors = 0;
    for (const c of b.cells) if (cellPresent(c)) floors = Math.max(floors, c.floor + 1);
    if (floors < 3) continue;
    hit = { building: b, enter, exit, top: (b.elev ?? 0) + floors * FLOOR_Z };
  }
  return hit;
}

/** Only advance the struck building. This uses the same cell prices, structural
 * animations, rooftop salvage, bonus and permanent site as a normal collapse. */
export class RoofStrike {
  cash = 0;
  cells = 0;
  private steps = 0;
  private started = false;
  private readonly events: WorldEvent[] = [];
  done = false;
  constructor(readonly hit: RoofHit) {}
  advance(town: Town, dz: Dozer, fx: ParticlePool, progress: number) {
    if (this.done) return;
    const b = this.hit.building;
    if (!this.started) {
      this.started = true;
      if (b.fullyDown || b.collapseBonusPaid || b.retired) {
        this.done = true;
        return;
      }
      const dx = Math.cos(dz.heading),
        dy = Math.sin(dz.heading);
      for (const cell of b.cells) {
        if (!cellPresent(cell)) continue;
        this.cells++;
        // High-rises retain their merged upper slabs during the fall.
        if (b.coreCollapse && cell.floor > 0 && !cell.silo) continue;
        this.cash += applyCellDamage(b, cell, 1e6, dx, dy, fx, this.events);
      }
      const x = b.x + (b.w * b.cellSize) / 2,
        y = b.y + (b.d * b.cellSize) / 2;
      fx.radialDust(x, y, Math.min(8, b.w * b.cellSize * 0.55), 38);
      fx.burst('spark', x, y, b.floors * FLOOR_Z, 3);
    }
    const def = b.coreCollapse?.definition;
    const seconds = Math.max(3, def ? def.duration + def.warningDuration + 0.35 : 3);
    // Fixed steps also run when the shot is skipped or rendered at low FPS.
    const through = Math.ceil(progress * seconds * 20);
    while (!b.fullyDown && (this.steps < through || (progress >= 1 && this.steps < through + 140))) {
      this.steps++;
      this.events.length = 0;
      const step = stepStructures([b], 0.05, fx, this.events);
      this.cash += step.cash;
      for (const impact of step.coreImpacts) applyCoreImpact(town, { ...dz }, fx, impact, this.events);
      // The machine is leaving. Deposit the debris directly into the real pile.
      for (const rubble of step.rubbleSpawns) spawnCollapseDebris(town, rubble, 0);
      spawnFixtureFrags(town, step.fixtureFrags, 0);
    }
    if (!b.fullyDown && progress < 1) return;
    this.done = true;
    if (b.fullyDown && !b.collapseBonusPaid) {
      ensureCollapsedSite(town, b);
      b.collapseBonusPaid = true;
      this.cash += buildingBonus(b);
    }
  }
}
