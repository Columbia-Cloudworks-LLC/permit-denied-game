import { mixed } from "./mixed/registry";
import type { Graphics } from 'pixi.js';
import { glazing } from './glazing';
import { flatRoofTone } from './roofFinish';
import { FLOOR_Z } from '../game/constants';
import type { Building } from '../structure/types';
import { drawIsoBox, drawWorldPoly, PAL } from './drawIso';

export type CoreFloorRect = NonNullable<Building['coreCollapse']>['floors'][number];

/** True while the pile has not reached a floor, so its shell only translates as it drops. */
export function coreFloorClear(b: Building, rect: CoreFloorRect, burial: number): boolean {
  return rect.floor * FLOOR_Z - b.coreCollapse!.drop >= burial;
}

/**
 * A floor shell stays coherent while its base is swallowed by the pile. `drop` defaults to the
 * live collapse; a clear floor paints once at drop 0 and is shifted on screen instead.
 */
export function drawCoreFloor(g: Graphics, b: Building, rect: CoreFloorRect, burial = 0, drop = b.coreCollapse!.drop): void {
  const cs = b.cellSize;
  const bottom = rect.floor * FLOOR_Z - drop, top = bottom + FLOOR_Z;
  if (top <= burial) return;
  const x = b.x + rect.x * cs, y = b.y + rect.y * cs, w = rect.w * cs, d = rect.d * cs;
  if (b.openDecks) {
    if (bottom >= burial) drawIsoBox(g, x, y, w, d, bottom, .18, PAL.concrete, PAL.concreteDark, PAL.concrete);
    return;
  }
  if (mixed?.shell(g,b,rect,bottom,burial)) return;
  // Keep the standing facade's window groups registered on the translating
  // shell. Only the exposed top gets the roof finish.
  const cap = rect.floor === b.floors - 1 ? flatRoofTone(b, false).top : PAL.concrete;
  drawIsoBox(g, x, y, w, d, Math.max(burial, bottom), top - Math.max(burial, bottom),
    cap, b.wallColor ?? PAL.concreteDark, b.wallColor ?? PAL.concrete);
  const z0 = Math.max(burial, bottom + .55), z1 = bottom + 1.85;
  if (z1 <= z0) return;
  for (let u = .25; u < w - .3; u += cs) drawWorldPoly(g, [
    { x: x + u, y: y + d + .01, z: z0 }, { x: x + u + cs * .55, y: y + d + .01, z: z0 },
    { x: x + u + cs * .55, y: y + d + .01, z: z1 }, { x: x + u, y: y + d + .01, z: z1 },
  ], glazing(b, "south", rect.floor, rect.x + Math.floor(u / cs)).base, .95);
  for (let u = .25; u < d - .3; u += cs) drawWorldPoly(g, [
    { x: x + w + .01, y: y + u, z: z0 }, { x: x + w + .01, y: y + u + cs * .55, z: z0 },
    { x: x + w + .01, y: y + u + cs * .55, z: z1 }, { x: x + w + .01, y: y + u, z: z1 },
  ], glazing(b, "east", rect.floor, rect.y + Math.floor(u / cs)).base, .95);
}
