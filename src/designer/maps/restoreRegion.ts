import {
  TILE,
  canonicalJSON,
  indexAt,
  intersects,
  key,
  readMap,
  tilePoint,
  writeMap,
  type MapFile,
  type Point,
  type Box,
  type Tile,
} from '../../maps/document';
import { baseLayout, builtins, cellsUnder, resolveLayout, type Layout } from '../../maps/layout';
import { compareMaps, type Mark } from './compare';
import { selection, whole } from './neighborhood';
import type { DraftPackage } from '../package';

export type Proposal =
  { ok: false; reason: string; fit?: Box } | { ok: true; item: MapFile; changes: ReturnType<typeof compareMaps> };

function inside(rect: Box, p: Point) {
  return p.x >= rect.x && p.y >= rect.y && p.x < rect.x + rect.w && p.y < rect.y + rect.d;
}

function include(rect: Box, b: Box): Box {
  const x = Math.min(rect.x, Math.floor(b.x / TILE) * TILE),
    y = Math.min(rect.y, Math.floor(b.y / TILE) * TILE);
  const right = (p: number, length: number) =>
    length ? Math.ceil((p + length - 1e-6) / TILE) * TILE : (Math.floor(p / TILE) + 1) * TILE;
  return { x, y, w: Math.max(rect.x + rect.w, right(b.x, b.w)) - x, d: Math.max(rect.y + rect.d, right(b.y, b.d)) - y };
}
function fits(rect: Box, limit: number) {
  return (
    [rect.x, rect.y, rect.w, rect.d].every((v) => Number.isInteger(v / TILE) && v >= 0) &&
    rect.w > 0 &&
    rect.d > 0 &&
    rect.x + rect.w <= limit &&
    rect.y + rect.d <= limit
  );
}

// Keep both ends of a move and any attached objectives together. Nothing is expanded without approval.
function boundary(source: MapFile, dest: MapFile, from: Layout, into: Layout, marks: Mark[], rect: Box) {
  let area = rect;
  const terrain = new Set(marks.filter((m) => m.layer === 'terrain').map((m) => m.id));
  const add = (b: Box) => {
    area = include(area, b);
  };
  let previous: number;
  do {
    previous = area.w + area.d;
    // Even an unchanged lot can tilt or move if we restore the ground beneath only part of it.
    if (terrain.size)
      for (const o of Object.values(into.objects)) {
        if (
          intersects(area, o) &&
          !whole(area, o) &&
          cellsUnder(o).some((k) => terrain.has(k) && inside(area, tilePoint(k)))
        )
          add(o);
      }
    for (const mark of marks) {
      if (mark.layer === 'terrain') continue;
      const boxes: Box[] = [];
      for (const side of [mark.before, mark.after]) if (side) boxes.push(side);
      if (mark.layer === 'pins') {
        for (const [doc, layout] of [
          [dest, into],
          [source, from],
        ] as const) {
          const p = doc.pins[mark.id];
          if (!p) continue;
          boxes.push({ ...p, w: 0, d: 0 });
          if (p.target && layout.objects[p.target]) boxes.push(layout.objects[p.target]);
        }
      }
      if (boxes.some((b) => (b.w ? intersects(area, b) : inside(area, b)))) for (const b of boxes) add(b);
    }
  } while (previous !== area.w + area.d);
  return area;
}

function tileFrom(t: Tile | undefined, base: Tile | undefined) {
  const v = { ...t };
  if (base?.road && !v.road) v.road = false;
  if (base?.rail && !v.rail) v.rail = false;
  if (base?.height && v.height === undefined) v.height = 0;
  if (base?.cover && !v.cover) v.cover = 'grass';
  return Object.keys(v).length ? v : undefined;
}

/** Precompute generated lots once for the entire selection session. The two input snapshots stay immutable. */
export function regionalRestore(source: MapFile, dest: MapFile, local: Record<string, DraftPackage> = {}) {
  const size = source.size < dest.size ? source.size : dest.size;
  const base = baseLayout(dest);
  const from = resolveLayout(source),
    into = resolveLayout(dest, base);
  const changes = compareMaps(dest, source);
  const localMarks = changes.marks.filter(
    (m) => m.layer !== 'pins' || (source.pins[m.id]?.kind !== 'spawn' && dest.pins[m.id]?.kind !== 'spawn'),
  );
  // Visit a changed building and its attached objectives together. Group adjacent terrain edits into small blocks.
  const lots = new Set(localMarks.filter((m) => m.layer === 'objects').map((m) => m.id));
  const seen = new Set<string>();
  const spots = localMarks
    .filter((m) => {
      if (m.layer === 'pins' && lots.has((source.pins[m.id] ?? dest.pins[m.id]).target ?? '')) return false;
      if (m.layer !== 'terrain') return true;
      const p = m.after ?? m.before!;
      const block = key(Math.floor(p.x / (TILE * 4)), Math.floor(p.y / (TILE * 4)));
      if (seen.has(block)) return false;
      seen.add(block);
      return true;
    })
    .sort((a, b) => Number(a.layer === 'terrain') - Number(b.layer === 'terrain'));
  function suggest(index: number) {
    if (!spots.length) return;
    const mark = spots[index % spots.length];
    const b = mark.after ?? mark.before!;
    const x = Math.floor(b.x / (TILE * 4)) * TILE * 4,
      y = Math.floor(b.y / (TILE * 4)) * TILE * 4;
    const rect =
      mark.layer === 'terrain'
        ? { x, y, w: TILE * 4, d: TILE * 4 }
        : selection(
            { x: b.x - TILE, y: b.y - TILE },
            { x: b.x + b.w + TILE - 0.001, y: b.y + b.d + TILE - 0.001 },
            size,
          );
    const fit = boundary(source, dest, from, into, localMarks, rect);
    return fits(fit, size * TILE) ? fit : rect;
  }

  function propose(rect: Box): Proposal {
    const limit = size * TILE;
    if (!fits(rect, limit)) return { ok: false, reason: 'Select whole tiles inside both maps.' };
    const fit = boundary(source, dest, from, into, localMarks, rect);
    if (!fits(fit, limit))
      return { ok: false, reason: 'This change crosses the shared map edge. Select a smaller area.' };
    if (fit.w !== rect.w || fit.d !== rect.d)
      return {
        ok: false,
        fit,
        reason: 'The boundary cuts through an affected lot, move or linked pin. Include the whole change or redraw.',
      };

    const item = structuredClone(dest);
    for (let x = rect.x / TILE; x < (rect.x + rect.w) / TILE; x++)
      for (let y = rect.y / TILE; y < (rect.y + rect.d) / TILE; y++) {
        const k = key(x, y);
        const t = source.baseSeed === dest.baseSeed ? source.tiles[k] : tileFrom(from.tiles[k], base.tiles[k]);
        if (t) item.tiles[k] = structuredClone(t);
        else delete item.tiles[k];
      }
    const hidden = new Set(item.removed);
    const usedOutside = new Set<string>();
    for (const [id, o] of Object.entries(into.objects)) {
      if (!whole(rect, o)) {
        usedOutside.add(o.assetId);
        continue;
      }
      delete item.objects[id];
      if (base.objects[id]) hidden.add(id);
    }
    const copied = new Set<string>();
    for (const [id, o] of Object.entries(from.objects)) {
      if (!whole(rect, o)) continue;
      if (into.objects[id] && !whole(rect, into.objects[id]))
        return { ok: false, reason: 'Include both locations of the moved object.' };
      const generated = base.objects[id];
      if (generated) hidden.delete(id);
      if (!generated || canonicalJSON(generated) !== canonicalJSON(o)) item.objects[id] = structuredClone(o);
      if (copied.has(o.assetId)) continue;
      copied.add(o.assetId);
      const pack = source.assets?.[o.assetId] ?? local[o.assetId];
      const existing = item.assets?.[o.assetId] ?? local[o.assetId];
      if (pack === existing || (pack && existing && canonicalJSON(pack) === canonicalJSON(existing))) {
        if (pack && !item.assets?.[o.assetId]) (item.assets ??= {})[o.assetId] = structuredClone(pack);
        continue;
      }
      if (usedOutside.has(o.assetId))
        return {
          ok: false,
          reason:
            'A different version of ' +
            o.assetId +
            ' is used outside this area. Include those objects or save a copy instead.',
        };
      if (pack) (item.assets ??= {})[o.assetId] = structuredClone(pack);
      else if (builtins.has(o.assetId) && item.assets) delete item.assets[o.assetId];
      else return { ok: false, reason: 'The source needs its original asset ' + o.assetId + '.' };
    }
    item.removed = [...hidden];
    const inArea = (p: MapFile['pins'][string], layout: Layout) =>
      p.kind !== 'spawn' &&
      (p.target && layout.objects[p.target] ? whole(rect, layout.objects[p.target]) : inside(rect, p));
    for (const [id, p] of Object.entries(dest.pins)) if (inArea(p, into)) delete item.pins[id];
    for (const [id, p] of Object.entries(source.pins)) {
      if (!inArea(p, from)) continue;
      if (item.pins[id]) return { ok: false, reason: 'A pin outside this selection already uses that ID.' };
      item.pins[id] = structuredClone(p);
    }

    const result = resolveLayout(item, base);
    const start = Object.values(dest.pins).find((p) => p.kind === 'spawn')!;
    const obstructed = (layout: Layout) => {
      const t = layout.tiles[indexAt(start)];
      return (
        (t?.cover === 'water' && !t.road && !t.rail) ||
        Object.values(layout.objects).some((o) =>
          intersects(o, { x: start.x - 0.92, y: start.y - 0.92, w: 1.84, d: 1.84 }),
        )
      );
    };
    if (obstructed(result) && !obstructed(into))
      return { ok: false, reason: 'That would block the current dozer start. Move the start or adjust the selection.' };
    for (const [id, p] of Object.entries(item.pins)) {
      if (p.target && !result.objects[p.target] && (into.objects[p.target] || inArea(p, from)))
        return { ok: false, reason: 'Include the building for the linked pin ' + id + '.' };
    }
    try {
      const valid = readMap(writeMap(item));
      const delta = compareMaps(dest, valid);
      if (!delta.marks.length)
        return {
          ok: false,
          reason: 'No local changes here. Try a different area. The dozer start and level rules stay as they are.',
        };
      return { ok: true, item: valid, changes: delta };
    } catch (err) {
      return { ok: false, reason: err instanceof Error ? err.message : 'This selection could not be restored.' };
    }
  }
  return { size, suggest, propose, spots: spots.length };
}
