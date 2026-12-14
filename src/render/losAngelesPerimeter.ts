import type { Graphics } from 'pixi.js';
import type { CityPlan } from '../world/cityPlan';
import { heightAt, type Relief } from '../world/elevation';
import { worldToScreen } from '../world/iso';
import { basinBackdrop } from './basinBackdrop';

const band = 34;

/** Full strength at the blade stop. The radius also tapers the ends along
 * the street, so rounding a corner reveals both runs without a hard switch. */
export function tapeAlpha(clearance: number) {
  const t = Math.max(0, Math.min(1, 1 - clearance / band));
  return 0.6 * t * t * (3 - 2 * t);
}

function warning(g: Graphics, f: Relief, x: number, y: number, inset: number) {
  const east = f.ox + f.cols - 1,
    south = f.oy + f.rows - 1;
  const nearest = Math.min(x - f.ox, east - x, y - f.oy, south - y) - inset;
  if (nearest >= band) return;
  // Adjacent parallelograms share vertices and never stack a black stripe
  // over a yellow base. Every stripe keeps its own translucent alpha.
  function edge(horizontal: boolean, at: number) {
    const normal = Math.abs((horizontal ? y : x) - at);
    if (normal >= band + inset) return;
    const along = horizontal ? x : y;
    const first = horizontal ? f.ox : f.oy,
      last = horizontal ? east : south;
    function point(s: number, z: number) {
      const u = horizontal ? s : at,
        v = horizontal ? at : s;
      const p = worldToScreen(u, v, heightAt(f, u, v) + z);
      return [p.x, p.y];
    }
    const start = Math.max(first, Math.floor(along - band - inset));
    const end = Math.min(last, Math.ceil(along + band + inset));
    const top = (s: number) => point(s === first || s === last ? s : s + 0.76, 1.97);
    for (let s = start; s < end; s++) {
      const alpha = tapeAlpha(Math.hypot(normal, along - s - 0.5) - inset);
      if (!alpha) continue;
      g.poly([...point(s, 0.24), ...point(s + 1, 0.24), ...top(s + 1), ...top(s)]).fill({
        color: s % 2 ? 0xffdb0a : 0x0d1018,
        alpha,
      });
    }
  }
  edge(false, f.ox);
  edge(false, east);
  edge(true, f.oy);
  edge(true, south);
}

export const losAngelesPerimeter: NonNullable<CityPlan['perimeter']> = {
  backdrop: basinBackdrop,
  tape: warning,
  band,
};
