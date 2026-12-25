import { FLOOR_Z, ISO_H, ISO_Z } from '../game/constants';
import { coveredBuilding, coveredSupport } from '../structure/covered';
import { cellWorldBox, type Building, type Cell } from '../structure/types';
import { mergeFlatRoofDecks, type WallSpan } from './buildingSurfaces';

const cache = new WeakMap<Building, { revision: number; view?: DamageView }>();

/** Keep a path to the actual impact in a recessed facade or beneath an overhang.
 * Scope it to this shell. Neither ground-level neighbours nor the driver fade. */
export function damageView(b: Building) {
  if (b.visualRevision <= 1 || b.fullyDown || !coveredBuilding(b)) return;
  const old = cache.get(b);
  if (old?.revision === b.visualRevision) return old.view;
  // Only authored cells belong to b.cells. Keep the gap visible after a broken
  // support falls out of the grid, until the driver leaves this building.
  const damaged = b.cells.filter(c => c.hp < c.maxHp && coveredSupport(b, c));
  const view = damaged.length ? new DamageView(b, damaged) : undefined;
  cache.set(b, { revision: b.visualRevision, view });
  return view;
}

class DamageView {
  private readonly rays: { x: number; y: number; radius: number }[] = [];
  readonly decks;
  readonly opacity: number;

  constructor(b: Building, damaged: Cell[]) {
    const cs = b.cellSize;
    // A condenser fan is drawn in several overlapping layers, all tinted.
    this.opacity = b.archetypeId === 'ccgt-condenser' ? .065 : b.canopy ? .18 : .09;
    for (const c of damaged) {
      if (b.canopy) {
        const box = cellWorldBox(b, c);
        this.rays.push({ x: box.x + box.w / 2, y: box.y + box.d / 2, radius: .34 });
      } else {
        const x = b.x + c.gx * cs, y = b.y + c.gy * cs;
        if (c.exterior.south && c.gy < b.d - 1) this.rays.push({ x: x + cs / 2, y: y + cs, radius: .44 });
        if (c.exterior.east && c.gx < b.w - 1) this.rays.push({ x: x + cs, y: y + cs / 2, radius: .44 });
      }
    }
    // Separate only the strip that blocks the view from the rest of a flat deck.
    if (!b.canopy) this.decks = mergeFlatRoofDecks(b, (floor, gx, gy) => {
      const z = (floor + 1) * FLOOR_Z;
      return this.blocks(b.x + gx * cs, b.y + gy * cs, cs, cs, z - .2, z + .4);
    });
  }

  // In this projection the line from a point toward the camera advances
  // equally in x and y as it rises. Test the band above blade height as well.
  blocks(x: number, y: number, w: number, d: number, bottom: number, top: number) {
    if (top < .5) return false;
    const slope = ISO_Z / (2 * ISO_H);
    for (const r of this.rays) {
      // Upper balconies and trim can extend past their wall plane.
      if (bottom < FLOOR_Z && (x + w <= r.x + .1 || y + d <= r.y + .1)) continue;
      const enter = Math.max(.22, (bottom - 2.14) * slope, x - r.x - r.radius, y - r.y - r.radius);
      const exit = Math.min((top - .44) * slope, x + w - r.x + r.radius, y + d - r.y + r.radius);
      if (enter <= exit) return true;
    }
    return false;
  }

  wall(b: Building, s: WallSpan, normal: number) {
    const c = b.grid[s.floor][s.gx0][s.gy0];
    if (!s.floor && c.hp < c.maxHp && coveredSupport(b, c) && c.exterior[s.dir]) return 1;
    const cs = b.cellSize, south = s.dir === 'south', z = s.floor * FLOOR_Z;
    return this.blocks(b.x + (s.gx0 + +!south) * cs, b.y + (s.gy0 + +south) * cs,
      south ? cs : .08, south ? .08 : cs, z, z + FLOOR_Z) ? Math.min(normal, this.opacity) : normal;
  }
}
