import { aabbOverlap, convexOverlap, orientedRect, pointBounds, pointInPoly } from "../game/math";
import type { Building, Lot } from "../structure/types";
import { boxBounds, vehicleBoxes } from "../vehicle/world";
import { buildingOccupy } from "./dressing";
import { aabbCorners } from "./parcels";
import { pointOnRoad, terrainHeightAt } from "./roads";
import { traversalAt } from "./terrain";
import type { Town } from "./town";

export interface Rect { x: number; y: number; w: number; d: number }
export interface Point { x: number; y: number }
export const overlaps = (a: Rect, b: Rect, gap = 0) =>
  aabbOverlap(a.x - gap, a.y - gap, a.w + gap * 2, a.d + gap * 2, b.x, b.y, b.w, b.d);
export const centered = (x: number, y: number, w: number, d: number): Rect =>
  ({ x: x - w / 2, y: y - d / 2, w, d });

/** Reserve exterior ground-floor thresholds, including separate doors on attached housing. */
export function landings(b: Building): Rect[] {
  const size = b.cellSize;
  return b.cells.filter(c => !c.floor && (c.doorS || c.loadingS)).map(c => ({
    x: b.x + c.gx * size - .14, y: b.y + (c.gy + 1) * size, w: size + .28, d: c.loadingS ? 1.7 : .96,
  }));
}

/** Slice the street network once. Only nearby ribbons take part in each lot's SAT checks. */
function streets(town: Town) {
  return town.network.segments.flatMap(segment => {
    const out = [];
    for (let i = 1; i < segment.points.length; i++) {
      const a = segment.points[i - 1]!, b = segment.points[i]!;
      const dx = b.x - a.x, dy = b.y - a.y, width = segment.width + 2 * segment.shoulder;
      const poly = orientedRect((a.x + b.x) / 2, (a.y + b.y) / 2, Math.atan2(dy, dx), Math.hypot(dx, dy) + .12, width);
      const { minX, minY, maxX, maxY } = pointBounds(poly);
      out.push({ x: minX, y: minY, w: maxX - minX, d: maxY - minY, poly, id: segment.id });
    }
    return out;
  });
}

/** Parcel-local broad phase. Existing props include the region's authored set pieces. */
export function parcelSurvey(town: Town) {
  const roads = streets(town);
  const fixed = [
    centered(town.spawnX, town.spawnY, 3.5, 3.5), centered(town.roadSpawnX, town.roadSpawnY, 3.5, 3.5),
    ...town.vehicles.flatMap(v => vehicleBoxes(v).map(boxBounds)),
    ...town.buildings.flatMap(buildingOccupy), ...town.buildings.flatMap(landings),
  ];
  const panels: Rect[] = [];
  return (lot: Lot) => {
    const occupied: Rect[] = [...fixed.filter(b => overlaps(b, lot)), ...town.props.filter(b => overlaps(b, lot))];
    const nearby = roads.filter(r => overlaps(r, lot));
    const grid = town.surface;
    const clear = (box: Rect, parking = false, gap = .09, ignore?: (obstacle: Rect) => boolean) => {
      if (occupied.some(b => overlaps(box, b, gap) && !ignore?.(b))) return false;
      const corners = aabbCorners(box);
      if (!corners.every(c => pointInPoly(c.x, c.y, lot.boundary))) return false;
      for (const road of nearby) {
        if (parking && road.id === lot.drivewayId) continue;
        if (overlaps(road, box) && convexOverlap(road.poly, corners)) return false;
      }
      // Vehicle queries also include the rounded end of each driveway.
      // A box can miss the square ribbon and still be centred on that cap.
      if (!parking && pointOnRoad(town.network, box.x + box.w / 2, box.y + box.d / 2)) return false;
      // Reject even a narrow finger of water through the middle of a long object.
      const cell = grid.cell;
      const startX = Math.floor((box.x - grid.ox) / cell), startY = Math.floor((box.y - grid.oy) / cell);
      for (let i = startX; i <= (box.x + box.w - grid.ox) / cell; i++) {
        for (let j = startY; j <= (box.y + box.d - grid.oy) / cell; j++) {
          if (traversalAt(grid, grid.ox + (i + .5) * cell, grid.oy + (j + .5) * cell) !== "open") return false;
        }
      }
      const h = terrainHeightAt(town.terrain, box.x, box.y);
      return corners.every(p => Math.abs(h - terrainHeightAt(town.terrain, p.x, p.y)) < .16);
    };
    return { occupied, panels, clear };
  };
}
