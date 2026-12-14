import { aabbOverlap } from '../../../game/math';
import { drawGroundPoly, drawOrientedGround } from '../../../render/drawIso';
import { sidewalkProp } from '../sidewalkProp';
import { pointOnRoad } from '../../roads';
import type { Town } from '../../town';

type Ground = NonNullable<Town['placeGround']>;
type Block = [x: number, y: number, w: number, d: number];

/** Secondary circulation inside large blocks. Reserve the whole service court
 * only when the generated buildings leave space. The last pass of actual
 * driveways and public pavements then covers the joins in these aprons. */
export function courts(town: Town, blocks: Block[], draw: Ground, apron?: number) {
  const rows: Block[] = [];
  for (const [x, y, w, d] of blocks) {
    const add = (
      left: number,
      top: number,
      width: number,
      depth: number,
      cover: 'lot' | 'concrete' | 'parking' | 'planted',
    ) => town.ground.unshift({ x: left, y: top, w: width, d: depth, seed: Math.floor(x + y), heading: 0, z: 0, cover });
    for (let u = x + 2; u + 9 <= x + w; u += 11) {
      for (let v = y + 0.5; v + 5.2 <= y + d; v += 8) {
        // An alley must have an unbroken run off the street at its head.
        if (
          town.buildings.some((b) =>
            aabbOverlap(u - 0.6, y, 10, v + 5.6 - y, b.x, b.y, b.w * b.cellSize, b.d * b.cellSize),
          )
        )
          break;
        if (pointOnRoad(town.network, u + 4, v + 2.5)) break;
        add(u + 6.7, y, 2.3, v + 2.5 - y, 'lot');
        add(u + 6, v + 0.3, 0.62, 2.15, 'planted');
        add(u, v, 9, 5, 'parking');
        sidewalkProp(town, 'mature-tree', u + 6.3, v + 1.2);
        rows.push([u, v, 9, 5]);
      }
    }
    add(x, y, w, d, 'concrete');
  }
  town.placeGround = (g, t) => {
    for (const [x, y] of rows) {
      if (apron !== undefined) drawGroundPoly(g, x, y, 9, 5, apron, .83);
      // Head-in bays with concrete wheel stops and a yellow loading hatch.
      for (let i = 0; i <= 4; i++) {
        drawGroundPoly(g, x + i * 1.47, y + 0.15, 0.055, 2.45, 0xf6e6be, 0.84);
        if (i < 4) drawGroundPoly(g, x + i * 1.47 + 0.27, y + 0.3, 0.93, 0.16, 0xd7d4bc);
      }
      for (let i = 0; i < 5; i++) drawOrientedGround(g, x + 6.65, y + 2.86 + i * 0.39, 0.55, 1.14, 0.075, 0xe0ab51);
    }
    draw(g, t);
  };
  return rows;
}
