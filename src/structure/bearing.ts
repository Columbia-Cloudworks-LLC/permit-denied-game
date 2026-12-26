import { MATERIALS } from "./materials";
import { cellPresent, type Building, type Cell } from "./types";

type Point = { gx: number; gy: number };
const index = (b: Building, p: Point, floor: number) => (floor * b.w + p.gx) * b.d + p.gy;

/** Keep authored spans intact. After damage, a bay can bridge only a material's
 * extra reach beyond the distance to its original nearest bearing. */
export function carried(b: Building, p: Point, floor: number, line: Point[], grounded: readonly boolean[]): boolean {
  const layer = b.grid[floor - 1]!;
  let original = Infinity, remaining = Infinity;
  for (const s of line) {
    const distance = Math.abs(s.gx - p.gx) + Math.abs(s.gy - p.gy);
    original = Math.min(original, distance);
    if (!grounded[index(b, s, floor - 1)]) continue;
    const c = layer[s.gx]![s.gy]!;
    // A parking bay loses its nearest post before a distant bay is disturbed.
    const reach = (b.openDecks ? 1 : MATERIALS[c.material].beamSpan) * c.hp / c.maxHp;
    remaining = Math.min(remaining, distance - reach);
  }
  return remaining !== Infinity && remaining <= original;
}

/** Arcade load budget for ordinary buildings. Compare remaining deck weight
 * with the original frame's reserve, including eccentric loading. A buckled
 * support cannot recover when its falling deck unloads it on the next tick. */
export function checkCapacity(b: Building): void {
  if (b.floors < 2 || b.canopy || b.silos || b.monument || b.elevatedTank) return;
  for (let floor = 0; floor < b.floors - 1; floor++) {
    let count = 0, live = 0, strength = 0, x = 0, y = 0;
    for (const c of b.cells) {
      if (c.floor !== floor || !c.isSupport) continue;
      count++;
      if (!cellPresent(c) || c.buckled) continue;
      live++;
      const capacity = (c.role === "column" ? 1.3 : 1) * (.5 + .5 * c.hp / c.maxHp);
      strength += capacity;
      x += capacity * c.gx;
      y += capacity * c.gy;
    }
    if (!live || live === count || live > count * .55) continue;
    let mass = 0, mx = 0, my = 0;
    for (const t of b.floorTiles) {
      if (t.floor <= floor || t.void || t.state !== "intact") continue;
      mass++;
      mx += t.gx;
      my += t.gy;
    }
    if (!mass) continue;
    const eccentricity = Math.hypot((mx / mass - x / strength) / b.w, (my / mass - y / strength) / b.d);
    const load = mass / (b.w * b.d) * MATERIALS[b.construction.floor].density;
    const reserve = 1 + MATERIALS[b.construction.structure].beamSpan * .25;
    // A setback can have a tiny floor-to-lot ratio. Two posts clustered
    // at one end still cannot carry an entire remote wing.
    const unbalancedPair = live === 2 && count >= 8 && mass >= 4 && eccentricity > .24;
    if (live > 1 && !unbalancedPair && strength * reserve > count * .17 * load * (1 + eccentricity)) continue;
    for (const c of b.cells) {
      if (c.floor === floor && cellPresent(c) && c.isSupport) c.buckled = true;
    }
  }
}

export function bearsCell(b: Building, c: Cell, grounded: boolean[]): boolean {
  if (c.buckled) return false;
  return c.floor === 0 || (grounded[index(b, c, c.floor - 1)] === true &&
    (!b.authoredBlocks || b.grid[c.floor - 1][c.gx][c.gy].isSupport)) ||
    (!!c.transferSupport && carried(b, c, c.floor, c.transferSupport, grounded));
}
