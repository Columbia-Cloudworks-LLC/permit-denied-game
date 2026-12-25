import type { Building, Cell } from '../structure/types';

export const SPLINTER_LIFETIME = .32;

export interface WallHit {
  building: Building;
  cell: Cell;
  age: number;
  pulse: number;
}

export const wallStrength = (cell: Cell) => cell.hp + (cell.cladding?.hp ?? 0);

/** Short-lived visual contacts. One blade can straddle a seam, and the same
 * cell can receive multiple samples in one physics step. Never spawn rubble here. */
export class WallHits {
  readonly recent: WallHit[] = [];

  record(building: Building, cell: Cell, before: number) {
    if (before <= wallStrength(cell)) return;
    const hits = this.recent;
    const hit = hits.find(h => h.cell === cell);
    if (hit) {
      if (hit.age > .1 || hit.pulse > .22 || cell.hp === 0) hit.pulse = 0;
      hit.age = 0;
    } else {
      if (hits.length === 6) hits.splice(hits.indexOf(hits.reduce((a,b) => a.age > b.age ? a : b)), 1);
      hits.push({ building, cell, age: 0, pulse: 0 });
    }
  }

  step(dt: number) {
    for (let i = this.recent.length - 1; i >= 0; i--) {
      const h = this.recent[i];
      h.pulse += dt;
      h.age += dt;
      if (h.pulse >= SPLINTER_LIFETIME) this.recent.splice(i, 1);
    }
  }
}
