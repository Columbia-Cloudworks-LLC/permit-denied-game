import type { Town } from '../world/town';
import { cellCenter, type Building, type Cell } from '../structure/types';
import { looseKey } from './loose';

// Water samples cannot occupy a solid wall. Wet the exposed face rather
// than testing just its inaccessible centre. An upstairs wall stays dry.
export function damp(t: Town, x: number, y: number) {
  const q = t.water?.at(x, y);
  return !!(q && (q.wet > 0 || q.h > 0.008)) || (t.loose?.cells.get(looseKey(x, y))?.soak ?? 0) > 0.18;
}
export function wetWall(t: Town, b: Building, c: Cell, deep = false) {
  if (c.floor || (!t.water && !t.loose)) return false;
  const { x, y } = cellCenter(b, c),
    s = b.cellSize * 0.78;
  const test = (a: number, d: number) => (deep ? (t.water?.at(a, d)?.h ?? 0) > 0.032 : damp(t, a, d));
  return (
    test(x, y) ||
    (c.exterior.south && test(x, y + s)) ||
    (c.exterior.north && test(x, y - s)) ||
    (c.exterior.east && test(x + s, y)) ||
    (c.exterior.west && test(x - s, y))
  );
}

// One metre per ground-fire or firebreak sample. Coordinates may be negative.
const STRIDE = 65536;
export const surfaceKey = (x: number, y: number) => Math.round(x) + STRIDE * Math.round(y);

// The test and home yards restore one area at a time. Never allow a parcel,
// live ember or residual moisture to reappear inside a freshly reset bay.
export function clearCascade(t: Town, area: { x: number; y: number; w: number; d: number }) {
  const { x, y, w, d } = area;
  const inside = (p: { x: number; y: number }) => p.x >= x && p.x <= x + w && p.y >= y && p.y <= y + d;
  t.water?.clear(t, inside);
  t.loose?.clearArea(x, y, w, d);
  const reset = (keys?: Set<number>) => {
    if (!keys) return;
    for (const k of keys) {
      const row = Math.round(k / STRIDE);
      if (inside({ x: k - row * STRIDE, y: row })) keys.delete(k);
    }
  };
  reset(t.firebreaks);
  const h = t.hazards;
  if (!h) return;
  const b = h.burn;
  const state = b.spread;
  if (state) {
    reset(state.spent);
    for (const [k, s] of state.heat) if (inside(s)) state.heat.delete(k);
    state.embers = state.embers.filter((e) => !inside(e) && !inside({ x: e.tx, y: e.ty }));
  }
  b.hot = b.hot.filter((p) => !inside(p));
  b.fronts = b.fronts.filter((p) => !inside(p));
  b.wakes = b.wakes.filter((p) => !inside(p));
  b.scars = b.scars.filter((p) => !inside(p));
  h.fuses = h.fuses.filter((p) => !inside(p));
  h.pools = h.pools.filter((p) => !inside(p));
  for (const p of h.pools)
    if (p.path) {
      const i = p.path.findIndex(inside);
      if (i >= 0) p.path.splice(i);
    }
  h.fires = h.fires.filter((f) => {
    if (!inside(cellCenter(f.building, f.cell))) return true;
    state?.lastLaunch.delete(f.building.id);
    f.cell.burning = false;
    return false;
  });
}
