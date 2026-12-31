import type { Building } from '../structure/types';
import { cellPresent, cellWorldBox } from '../structure/types';
import { centre, range, type Point } from '../game/worksSites';
import type { MapObjectives } from '../game/objectives';
import type { Target } from './capitolSiege';

/** Aim at live foundation members. A detached roof, sign or airborne
 * fragment isn't a target. Leaving settling to the normal solver matters. */
function support(b: Building, aim: Point) {
  let best = Infinity,
    at: Point | undefined;
  for (const c of b.cells) {
    if (c.floor || !cellPresent(c)) continue;
    const q = centre(cellWorldBox(b, c)),
      d = range(q, aim);
    if (d < best) {
      best = d;
      at = q;
    }
  }
  return at && { ...at, z: b.elev, label: 'City target' };
}

/** A captured battery sweeps a single work order. On a multi-site job
 * it follows the street from part to part. On a large civic building it
 * walks the long axis, so one salvo can cut several structural bays. */
export function batteryRun(list: MapObjectives, wide: boolean) {
  const result: Target[] = [];
  for (const task of list.required) {
    if (task.done || !task.target) continue;
    const parts = task.parts ?? [{ building: task.target, done: false }];
    for (const part of parts) {
      const b = part.building;
      if (part.done || b.retired) continue;
      const center = centre(b);
      const alongX = b.w >= b.d;
      const extent = (alongX ? b.w : b.d) * b.cellSize;
      const span = wide && parts.length === 1 && extent > 8 ? Math.min(10, extent * 0.34) : 0;
      for (const shift of span ? [-span, 0, span] : [0]) {
        const at = support(b, { x: center.x + (alongX ? shift : 0), y: center.y + (alongX ? 0 : shift) });
        if (!at || result.some((other) => range(at, other) < 3.5)) continue;
        if (b.archetypeId === 'dc-van') at.label = 'H Street';
        else if (b.archetypeId === 'dc-studio') at.label = 'Big Chair block';
        else if (b.archetypeId === 'dc-office') at.label = 'Shaw';
        else if (b.archetypeId === 'dc-annex') at.label = 'Parking annex';
        result.push(at);
        if (!wide || result.length >= 5) return result;
      }
    }
    if (result.length) break;
  }
  return result;
}
