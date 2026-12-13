import { DOZER } from "../game/constants";
import { aabbOverlap } from "../game/math";
import { roofCoverage } from "../structure/roof";
import { cellWorldBox, type Building, type Prop } from "../structure/types";
import { buildingOccupy } from "./dressing";
import { aabbContainedInBox } from "./parcels";
import type { Town } from "./town";

interface Box { x: number; y: number; w: number; d: number }

const intersects = (a: Box, b: Box) => aabbOverlap(a.x, a.y, a.w, a.d, b.x, b.y, b.w, b.d);

/**
 * Only the roof envelope may overlap a fuel pump. The game's ground collision
 * boxes still count. Require room to approach the pump from an open end,
 * then back out. Shop equipment may occupy the other end of the forecourt.
 */
export function validFuelIsland(town: Town, building: Building, pump: Prop, roof: Box): boolean {
  if (!building.canopy || pump.assetId !== "fuel-pump" || !aabbContainedInBox(pump, roof, 0)) return false;
  const ground = building.cells.filter(cell => cell.floor === 0);
  if (!ground.length || ground.some(cell => cell.role !== "column")) return false;
  const size = building.cellSize;
  for (let gx = Math.floor((pump.x - roof.x) / size); gx < (pump.x + pump.w - roof.x) / size; gx++) {
    for (let gy = Math.floor((pump.y - roof.y) / size); gy < (pump.y + pump.d - roof.y) / size; gy++) {
      if (!building.roofs.some(section => roofCoverage(section).some(tile => tile.gx === gx && tile.gy === gy))) return false;
    }
  }

  const obstacles: Box[] = [
    ...ground.map(cell => cellWorldBox(building, cell)),
    ...building.decorBoxes,
    ...town.props.filter(other => !other.broken && other !== pump),
    ...town.buildings.filter(other => other !== building).flatMap(buildingOccupy),
  ];
  if (obstacles.some(box => intersects(pump, box))) return false;
  const span = 2 * DOZER.radius;
  const run = DOZER.length;
  const cx = pump.x + pump.w / 2;
  const cy = pump.y + pump.d / 2;
  const left = roof.x - run, top = roof.y - run;
  const aisles = [
    ...[pump.y - span, pump.y + pump.d].flatMap(y => [
      { x: left, y, w: cx + run / 2 - left, d: span },
      { x: cx - run / 2, y, w: roof.x + roof.w + run * 1.5 - cx, d: span },
    ]),
    ...[pump.x - span, pump.x + pump.w].flatMap(x => [
      { x, y: top, w: span, d: cy + run / 2 - top },
      { x, y: cy - run / 2, w: span, d: roof.y + roof.d + run * 1.5 - cy },
    ]),
  ];
  // Adjacent pumps may sit flush along the edge of the same aisle.
  return aisles.some(aisle => !obstacles.some(box => intersects(aisle, box)));
}
