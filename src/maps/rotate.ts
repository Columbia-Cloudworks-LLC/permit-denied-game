import type { Building } from '../structure/types';
import { initializeCore } from '../structure/coreCollapse';
import { generateRoofs } from '../structure/roof';
import type { Box } from './document';

function turnBox<T extends Box>(r: T, depth: number): T {
  return { ...r, x: depth - r.y - r.d, y: r.x, w: r.d, d: r.w };
}

/** Rotate the compiled instance, including its bearing graph. Shared, validated packages stay frozen. */
export function rotateBuilding(b: Building, turns: number) {
  const details = b.facadeDetails;
  const doors = b.cells.filter((c) => c.doorS || c.loadingS);
  for (let turn = 0; turn < turns; turn++) {
    const depth = b.d,
      worldDepth = b.d * b.cellSize;
    const gridPoint = <T extends { gx: number; gy: number }>(p: T) => ({ ...p, gx: depth - 1 - p.gy, gy: p.gx });
    const absBox = <T extends Box>(r: T) => {
      const t = turnBox({ ...r, x: r.x - b.x, y: r.y - b.y }, worldDepth);
      return { ...t, x: t.x + b.x, y: t.y + b.y };
    };
    b.grid = b.grid.map((f) => Array.from({ length: depth }, (_, x) => f.map((column) => column[depth - 1 - x])));
    for (const floor of b.grid)
      for (const col of floor)
        for (const c of col) {
          const { north, east, south, west } = c.exterior;
          c.exterior = { north: west, east: north, south: east, west: south };
          [c.windowN, c.windowE, c.windowS, c.windowW] = [c.windowW, c.windowN, c.windowE, c.windowS];
          Object.assign(c, gridPoint(c));
          if (c.block) c.block = { ...c.block, turn: (c.block.turn + 1) % 4 };
          if (c.transferSupport) c.transferSupport = c.transferSupport.map(gridPoint);
          if (c.silo) {
            [c.silo.cx, c.silo.cy] = [worldDepth - c.silo.cy, c.silo.cx];
            c.silo.angle += Math.PI / 2;
          }
        }
    [b.w, b.d] = [b.d, b.w];
    b.roofAxis = b.roofAxis === 'x' ? 'y' : 'x';
    for (const tile of [...b.floorTiles, ...(b.loft ?? [])]) {
      Object.assign(tile, gridPoint(tile));
      tile.support = tile.support.map(gridPoint);
    }
    b.layout = {
      ...b.layout,
      rooms: b.layout.rooms.map((r) => ({
        ...turnBox(r, 1),
        floorDesigns: r.floorDesigns?.map((d) => turnBox(d, 1)),
        contents: r.contents.map((c) => ({
          ...turnBox(c, 1),
          rotation: ((c.rotation + 90) % 360) as typeof c.rotation,
        })),
      })),
      stairs: b.layout.stairs?.map((s) => turnBox(s, 1)),
    };
    b.fixtures = b.fixtures.map((f) => ({
      ...absBox(f),
      heading: f.heading + Math.PI / 2,
      support: f.support.map(gridPoint),
      landingSupport: f.landingSupport?.map(gridPoint),
    }));
    b.decorBoxes = b.decorBoxes.map(absBox);
    for (const unit of b.rooftop) {
      Object.assign(unit, gridPoint(unit));
      if (unit.axis === 'y') unit.gx -= unit.span - 1;
      unit.axis = unit.axis === 'x' ? 'y' : 'x';
    }
    if (b.authoredBlocks)
      for (const r of b.roofs) {
        r.coverage = r.coverage?.map(gridPoint);
        r.support = r.support.map(gridPoint);
        const spin = (x: number, y: number) => ({ x: b.x + worldDepth - (y - b.y), y: b.y + x - b.x });
        r.verts = r.verts.map((v) => ({ ...v, ...spin(v.x, v.y) }));
        const hinge = spin(r.hingeX, r.hingeY);
        r.hingeX = hinge.x;
        r.hingeY = hinge.y;
        if (r.ridge) {
          const a = spin(r.ridge.ax, r.ridge.ay),
            z = spin(r.ridge.bx, r.ridge.by);
          Object.assign(r.ridge, { ax: a.x, ay: a.y, bx: z.x, by: z.y });
        }
      }
    for (const s of b.silos ?? []) {
      const def = s.definition;
      s.definition = { ...gridPoint(def), gx: depth - def.gy - def.diameter, feed: gridPoint(def.feed) };
    }
    if (b.coreCollapse) {
      const core = b.coreCollapse.definition;
      initializeCore(b, { ...core, supports: core.supports.map((p) => ({ ...p, x: depth - 1 - p.y, y: p.x })) });
    }
  }
  if (!turns) return;
  // Only south/east detail faces are visible in the fixed projection.
  for (const c of doors) c.doorS = c.loadingS = false;
  b.facadeDetails = [];
  for (const d of details) {
    let side = d.side === 'south' ? 1 : 0;
    let { gx, gy } = d;
    for (let t = 0; t < turns; t++) {
      const depth = (turns - t) % 2 ? b.w : b.d;
      [gx, gy] = [depth - gy - (side % 2 === 0 ? d.width : 1), gx];
      side = (side + 1) % 4;
    }
    if (side < 2) b.facadeDetails.push({ ...d, gx, gy, side: side ? 'south' : 'east' });
  }
  if (!b.authoredBlocks && !b.elevatedTank && !b.openDecks) {
    const tiles = b.floorTiles;
    if (b.silos) b.floorTiles = tiles.filter((t) => !b.grid[t.floor][t.gx][t.gy].silo);
    b.roofs = generateRoofs(b);
    b.floorTiles = tiles;
    if (b.canopy)
      for (const r of b.roofs) r.support = b.cells.filter((c) => c.isSupport).map(({ gx, gy }) => ({ gx, gy }));
  }
}
