import type { Graphics } from 'pixi.js';
import { heightAt, type Relief } from '../world/elevation';
import { worldToScreen } from '../world/iso';
import type { EdgeBounds } from '../world/edgeRoads';

export const band = 34;

/** Full strength at the blade stop. The radius also tapers the ends along
 * the street, so rounding a corner reveals both runs without a hard switch. */
export function tapeAlpha(clearance: number) {
  const t = Math.max(0, Math.min(1, 1 - clearance / band));
  return 0.6 * t * t * (3 - 2 * t);
}

export function warning(
  g: Graphics,
  f: Relief | undefined,
  x: number,
  y: number,
  inset: number,
  bounds: EdgeBounds,
) {
  const { minX, minY, maxX: east, maxY: south } = bounds;
  const nearest = Math.min(x - minX, east - x, y - minY, south - y) - inset;
  if (nearest >= band) return;
  // Adjacent parallelograms share vertices and never stack a black stripe
  // over a yellow base. Every stripe keeps its own translucent alpha.
  function edge(horizontal: boolean, at: number) {
    const normal = Math.abs((horizontal ? y : x) - at);
    if (normal >= band + inset) return;
    const along = horizontal ? x : y;
    const first = horizontal ? minX : minY,
      last = horizontal ? east : south;
    function point(s: number, z: number) {
      const u = horizontal ? s : at,
        v = horizontal ? at : s;
      const p = worldToScreen(u, v, (f ? heightAt(f, u, v) : 0) + z);
      return [p.x, p.y];
    }
    const start = Math.max(first, first + Math.floor(along - first - band - inset));
    const end = Math.min(last, Math.ceil(along + band + inset));
    const top = (s: number) => point(s === first || s === last ? s : Math.min(last, s + 0.76), 1.97);
    for (let s = start; s < end; s++) {
      const alpha = tapeAlpha(Math.hypot(normal, along - s - 0.5) - inset);
      if (!alpha) continue;
      g.poly([
        ...point(s, 0.24),
        ...point(Math.min(last, s + 1), 0.24),
        ...top(Math.min(last, s + 1)),
        ...top(s),
      ]).fill({
        color: Math.floor(s) % 2 ? 0xffdb0a : 0x0d1018,
        alpha,
      });
    }
  }
  edge(false, minX);
  edge(false, east);
  edge(true, minY);
  edge(true, south);
}
