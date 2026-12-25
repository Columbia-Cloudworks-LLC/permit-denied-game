import {
  TILE,
  blank,
  canonicalJSON,
  centre,
  intersects,
  key,
  readMap,
  tilePoint,
  indexAt,
  type MapFile,
  type Box,
  type Point,
  type Tile,
  type Piece,
} from '../../maps/document';
import { builtins, footprint, type Layout } from '../../maps/layout';
import type { DraftPackage } from '../package';

/** Tile indices and world coordinates are relative to the top left of the selection. */
export interface Neighborhood extends Pick<MapFile, 'name' | 'objects' | 'tiles' | 'pins' | 'assets'> {
  kind: 'neighborhood';
  schemaVersion: 1;
  cols: number;
  rows: number;
}
export function selection(a: Point, b: Point, size: number): Box {
  const cell = (n: number) => Math.max(0, Math.min(size - 1, Math.floor(n / TILE))) * TILE;
  const x = cell(Math.min(a.x, b.x)),
    y = cell(Math.min(a.y, b.y));
  return { x, y, w: cell(Math.max(a.x, b.x)) + TILE - x, d: cell(Math.max(a.y, b.y)) + TILE - y };
}
function contains(rect: Box, p: Point) {
  return p.x >= rect.x && p.y >= rect.y && p.x < rect.x + rect.w && p.y < rect.y + rect.d;
}
export function whole(rect: Box, o: Piece) {
  return contains(rect, o) && o.x + o.w <= rect.x + rect.w + 0.00001 && o.y + o.d <= rect.y + rect.d + 0.00001;
}
export function capture(doc: MapFile, layout: Layout, rect: Box, local: Record<string, DraftPackage>): Neighborhood {
  const block: Neighborhood = {
    schemaVersion: 1,
    kind: 'neighborhood',
    name: 'New neighborhood',
    cols: rect.w / TILE,
    rows: rect.d / TILE,
    tiles: {},
    objects: {},
    pins: {},
  };
  for (let y = 0; y < block.rows; y++)
    for (let x = 0; x < block.cols; x++) {
      const t = layout.tiles[key(x + rect.x / TILE, y + rect.y / TILE)];
      if (t) block.tiles[key(x, y)] = t;
    }
  for (const [id, o] of Object.entries(layout.objects)) {
    if (!whole(rect, o)) continue;
    block.objects[id] = { ...o, x: o.x - rect.x, y: o.y - rect.y };
    const dependency = doc.assets?.[o.assetId] ?? local[o.assetId];
    if (dependency) (block.assets ??= {})[o.assetId] = dependency;
  }
  for (const [id, p] of Object.entries(doc.pins)) {
    if (p.kind === 'spawn' || (p.target ? !block.objects[p.target] : !contains(rect, p))) continue;
    const at = p.target ? centre(block.objects[p.target]) : { x: p.x - rect.x, y: p.y - rect.y };
    block.pins[id] = { ...p, ...at };
  }
  return structuredClone(block);
}

/** A preview is a transient scene. Its synthetic dozer never goes into the stencil. */
export function previewMap(block: Neighborhood): MapFile {
  const n = Math.max(block.cols, block.rows);
  const doc = blank(n <= 32 ? 32 : n <= 64 ? 64 : 96, block.name);
  let start = 'preview';
  while (Object.hasOwn(block.objects, start) || Object.hasOwn(block.pins, start)) start += '-';
  return {
    ...doc,
    tiles: block.tiles,
    objects: block.objects,
    assets: block.assets,
    pins: { ...block.pins, [start]: doc.pins.start },
  };
}
export function readNeighborhood(raw: string): Neighborhood {
  if (raw.length > 16_000_000) throw Error('This neighborhood file is too large.');
  const b = JSON.parse(raw) as Neighborhood;
  if (
    !b ||
    b.kind !== 'neighborhood' ||
    b.schemaVersion !== 1 ||
    ![b.cols, b.rows].every((n) => Number.isInteger(n) && n > 0 && n <= 96) ||
    ![b.tiles, b.objects, b.pins].every((o) => o && typeof o === 'object' && !Array.isArray(o))
  )
    throw Error('Choose a neighborhood JSON file created in the Library.');
  // Reuse the game parser for all asset, tile, pin and coordinate checks.
  readMap(JSON.stringify(previewMap(b)));
  const rect = { x: 0, y: 0, w: b.cols * TILE, d: b.rows * TILE };
  if (
    Object.keys(b.tiles).some((k) => !contains(rect, tilePoint(k))) ||
    Object.values(b.objects).some((o) => !whole(rect, o)) ||
    Object.values(b.pins).some(
      (p) =>
        p.kind === 'spawn' ||
        !contains(rect, p) ||
        (p.target !== undefined && !b.objects[p.target]) ||
        (['demolish', 'protect'].includes(p.kind) && !p.target),
    )
  )
    throw Error('Check the neighborhood edges and pin targets.');
  const used = new Set(Object.values(b.objects).map((o) => o.assetId));
  for (const id of Object.keys(b.assets ?? {})) if (!used.has(id)) throw Error('Unused embedded asset ' + id);
  return b;
}

export function orient(source: Neighborhood, turn: number): Neighborhood {
  let b = source;
  for (let i = 0; i < turn % 4; i++) {
    const depth = b.rows * TILE;
    const next: Neighborhood = { ...b, cols: b.rows, rows: b.cols, tiles: {}, objects: {}, pins: {} };
    for (const [k, t] of Object.entries(b.tiles)) {
      const [x, y] = k.split(',').map(Number);
      next.tiles[key(b.rows - 1 - y, x)] = t;
    }
    for (const [id, o] of Object.entries(b.objects)) {
      // Mirror the outer edge onto the half-tile grid. Keep free-placed decorations precise.
      const edge = Math.max(0, depth - o.y - o.d);
      const x = o.assetId.startsWith('prop:') ? Math.round(edge * 1e6) / 1e6 : Math.floor(edge + 0.000001);
      next.objects[id] = { ...o, x, y: o.x, w: o.d, d: o.w, turn: (o.turn + 1) % 4 };
    }
    for (const [id, p] of Object.entries(b.pins)) {
      const at = p.target ? centre(next.objects[p.target]) : { x: Math.min(depth - 0.001, depth - p.y), y: p.x };
      const pin = { ...p, ...at };
      if (p.turn !== undefined || p.kind === 'hazard') pin.turn = ((p.turn ?? 0) + 1) % 4;
      next.pins[id] = pin;
    }
    b = next;
  }
  return b;
}
export function anchor(block: Neighborhood, point: Point): Box {
  const w = block.cols * TILE,
    d = block.rows * TILE;
  return { x: Math.round((point.x - w / 2) / TILE) * TILE, y: Math.round((point.y - d / 2) / TILE) * TILE, w, d };
}
function shifted<T extends Point>(p: T, at: Point): T {
  return { ...p, x: p.x + at.x, y: p.y + at.y };
}
function eachTile(b: Neighborhood, rect: Box, visit: (k: string, t: Tile) => void) {
  for (let y = 0; y < b.rows; y++)
    for (let x = 0; x < b.cols; x++) visit(key(x + rect.x / TILE, y + rect.y / TILE), b.tiles[key(x, y)] ?? {});
}
export function plan(doc: MapFile, layout: Layout, local: Record<string, DraftPackage>, b: Neighborhood, rect: Box) {
  const limit = doc.size * TILE;
  if (rect.x < 0 || rect.y < 0 || rect.x + rect.w > limit || rect.y + rect.d > limit)
    return { blocked: 'Outside town limits' };
  for (const o of Object.values(layout.objects))
    if (intersects(rect, o))
      return { blocked: 'Move to open land · ' + (builtins.get(o.assetId)?.name ?? o.assetId) + ' in the way' };
  for (const [id, asset] of Object.entries(b.assets ?? {})) {
    const existing = doc.assets?.[id] ?? local[id];
    if (existing ? canonicalJSON(asset) !== canonicalJSON(existing) : builtins.has(id))
      return { blocked: 'Different asset already uses ' + id };
  }
  for (const p of Object.values(doc.pins)) {
    if (p.kind !== 'spawn' && p.kind !== 'hazard') continue;
    const at = { x: p.x - rect.x, y: p.y - rect.y };
    const t = b.tiles[indexAt(at)];
    if (
      (t?.cover === 'water' && !t.road && !t.rail) ||
      Object.values(b.objects).some((o) => intersects(o, { x: at.x - 0.92, y: at.y - 0.92, w: 1.84, d: 1.84 }))
    )
      return { blocked: p.kind === 'spawn' ? 'Keep the dozer start clear' : 'Keep the hazard clear' };
  }
  let replaces = false;
  eachTile(b, rect, (k, t) => {
    const old = layout.tiles[k];
    if (
      old &&
      ((old.cover && old.cover !== 'grass' && old.cover !== t.cover) ||
        (old.road && !t.road) ||
        (old.rail && !t.rail) ||
        (old.height && old.height !== t.height))
    )
      replaces = true;
  });
  return { replaces };
}

/** One edit. Copy even the empty terrain so a pasted block masks any generated streets beneath it. */
export function paste(
  doc: MapFile,
  layout: Layout,
  local: Record<string, DraftPackage>,
  b: Neighborhood,
  rect: Box,
  id: (prefix: string) => string,
) {
  const error = plan(doc, layout, local, b, rect).blocked;
  if (error) throw Error(error);
  eachTile(b, rect, (k, t) => {
    const old = layout.tiles[k];
    if (!old && !Object.keys(t).length) return;
    const next: Tile = { ...doc.tiles[k], ...t };
    if (old?.road && !t.road) next.road = false;
    if (old?.rail && !t.rail) next.rail = false;
    if (old?.cover && !t.cover) next.cover = 'grass';
    if (old?.height && t.height === undefined) next.height = 0;
    doc.tiles[k] = next;
  });
  if (b.assets) doc.assets = { ...doc.assets, ...structuredClone(b.assets) };
  const assigned = new Map<string, string>();
  for (const [from, o] of Object.entries(b.objects)) {
    const to = id('item');
    assigned.set(from, to);
    doc.objects[to] = shifted(structuredClone(o), rect);
  }
  for (const p of Object.values(b.pins)) {
    const next = shifted(structuredClone(p), rect);
    if (p.target) {
      next.target = assigned.get(p.target)!;
      Object.assign(next, centre(doc.objects[next.target]));
    }
    doc.pins[id('pin')] = next;
  }
}

export function starterBlocks(): Neighborhood[] {
  function block(name: string, cols: number, rows: number, street: number, items: [string, number, number][]) {
    const b: Neighborhood = {
      kind: 'neighborhood',
      schemaVersion: 1,
      name,
      cols,
      rows,
      tiles: {},
      objects: {},
      pins: {},
    };
    for (let x = 0; x < cols; x++) b.tiles[key(x, street)] = { road: true };
    for (const [i, [assetId, x, y]] of items.entries()) {
      const a = builtins.get(assetId)!;
      b.objects['lot' + i] = { assetId, x, y, turn: 0, ...footprint(a) };
    }
    return b;
  }
  const market = block('Market Row', 11, 6, 4, [
    ['building:rivertown', 1, 1],
    ['building:warehouse', 8, 1],
    ['building:rivertown', 15, 1],
    ['prop:oak', 1, 10],
    ['prop:oak', 19, 10],
  ]);
  const village = block('Pine Court', 11, 9, 4, [
    ['building:porch-house', 2, 2],
    ['building:colonial', 9, 2],
    ['building:cottage', 17, 2],
    ['building:ranch', 1, 12],
    ['building:detached-garage', 9, 12],
    ['building:porch-house', 16, 12],
    ['prop:pine', 1, 0],
    ['prop:pine', 15, 3],
    ['prop:pine', 7, 14],
    ['prop:pine', 14, 15],
  ]);
  const bridge = block('Creek Crossing', 11, 8, 4, [
    ['building:cottage', 2, 2],
    ['building:porch-house', 15, 2],
    ['prop:oak', 1, 13],
    ['prop:pine', 4, 12],
    ['prop:oak', 15, 11],
    ['prop:oak', 19, 13],
  ]);
  for (let y = 0; y < 8; y++)
    for (let x = 4; x <= 6; x++) {
      const k = key(x, y);
      bridge.tiles[k] = { ...bridge.tiles[k], cover: 'water' };
    }
  return [market, village, bridge];
}
