import { fanPalm } from '../../render/fanPalm';
import { aabbOverlap } from '../../game/math';
import { standPlanProp } from '../../sim/planGimmick';
import { heightAt } from '../elevation';
import { pointOnRoad } from '../roads';
import { intersectsWater, surfaceAt } from '../terrain';
import type { Town } from '../town';

/** Use the actual curb after lots and driveways have been cut. A skipped tree is
 * preferable to blocking a loading bay or reserving an entire parcel as garden. */
export function sidewalkProp(town: Town, assetId: string, x: number, y: number) {
  const p = standPlanProp({ assetId, x, y });
  if (town.surface.geography && intersectsWater(town.surface, p)) return;
  for (const dx of [-.32, 0, .32]) for (const dy of [-.32, 0, .32]) {
    if (pointOnRoad(town.network, x + dx, y + dy) || surfaceAt(town.surface, x + dx, y + dy) === 'water') return;
  }
  const touches = (px: number, py: number, w: number, d: number) =>
    aabbOverlap(p.x - .1, p.y - .1, p.w + .2, p.d + .2, px, py, w, d);
  if (town.buildings.some(b => touches(b.x, b.y, b.w * b.cellSize, b.d * b.cellSize))
    || town.props.some(q => touches(q.x, q.y, q.w, q.d))
    || town.vehicles.some(v => Math.hypot(v.x - x, v.y - y) < 2)) return;
  p.elev = heightAt(town.terrain, x, y);
  if (assetId === 'desert-palm' || assetId === 'sabal-palm') p.drawSiteProp = fanPalm;
  town.props.push(p);
  return p;
}
