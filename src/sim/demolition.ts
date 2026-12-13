import type { ParticlePool } from '../fx/particles';
import { applyCellDamage } from '../structure/building';
import { cellPresent, type Building, type WorldEvent } from '../structure/types';
import type { Town } from '../world/town';

export interface DamageObserver {
  changed: Set<Building>;
  exhibit?(reason: string): void;
  secondary(source: Building, recipient: Building): void;
  neighbour(source: Building): Building | undefined;
}

// The town is also the lifetime of its demolition ledger. No globals to reset on retry.
export const damageObservers = new WeakMap<Town, DamageObserver>();

/** Halfway through a tower drop, a single slab hits the nearest exposed frontage.
 * Only the chain contract adds slab strikes. Normal sites keep their original physics.
 * Limit the bite to a three-wide bay, never an entire neighbouring tower. */
export function strikeNeighbour(observer: DamageObserver, source: Building, particles: ParticlePool, events: WorldEvent[]): number {
  const other = observer.neighbour(source);
  if (!other) return 0;
  const x = source.x + source.w * source.cellSize / 2;
  const y = source.y + source.d * source.cellSize / 2;
  let nearest = Infinity, gx = 0, gy = 0;
  for (const cell of other.cells) {
    if (cell.floor || !cellPresent(cell)) continue;
    const r = (other.x + (cell.gx + .5) * other.cellSize - x) ** 2 + (other.y + (cell.gy + .5) * other.cellSize - y) ** 2;
    if (r < nearest) { nearest = r; gx = cell.gx; gy = cell.gy; }
  }
  if (!Number.isFinite(nearest)) return 0;
  const dx = other.x + (gx + .5) * other.cellSize - x;
  const dy = other.y + (gy + .5) * other.cellSize - y;
  const distance = Math.max(.01, Math.sqrt(nearest));
  let cash = 0;
  for (const cell of other.cells) {
    if (cell.floor > 1 || !cellPresent(cell) || Math.abs(cell.gx - gx) > 1 || Math.abs(cell.gy - gy) > 1) continue;
    const load = cell.maxHp * (cell.floor ? .8 : 1.1) + (cell.cladding?.hp ?? 0);
    cash += applyCellDamage(other, cell, load, dx / distance, dy / distance, particles, events);
  }
  if (cash > 0) {
    particles.radialDust(x + dx, y + dy, 2, 14);
    observer.secondary(source, other);
  }
  return cash;
}
