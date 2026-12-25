import type { Building, Cell } from './types';

// The play camera sees these inner walls through another wing. Both industrial
// roofs also project beyond their load-bearing posts.
const covered = new Set([
  'courtyard-apartment', 'courtyard-midrise', 'creole-court',
  'garden-apartment-block', 'la-palazzo', 'ccgt-condenser', 'mega-beaver-travel-plaza',
]);

export function coveredBuilding(b: Building) {
  return covered.has(b.archetypeId);
}

export function coveredSupport(b: Building, c: Cell) {
  return !c.floor && coveredBuilding(b) && (b.canopy ||
    (c.exterior.south && c.gy < b.d - 1) || (c.exterior.east && c.gx < b.w - 1));
}

/** Repaint on the first tap, then on a change in the shape of the damage. */
export function supportWear(c: Cell, hp = c.hp) {
  const fraction = hp / c.maxHp;
  return fraction >= 1 ? 0 : fraction > .8 ? 1 : fraction > .58 ? 2 :
    fraction > .45 ? 3 : fraction > .26 ? 4 : fraction > 0 ? 5 : 6;
}
