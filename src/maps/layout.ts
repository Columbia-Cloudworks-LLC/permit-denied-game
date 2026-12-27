import { CELL } from '../game/constants';
import { Rng } from '../game/rng';
import { parseDraft, type DraftPackage } from '../world/assetPackage';
import { ASSET_CATALOG, registerDraftProp } from '../world/catalog';
import { LANDMARK_ARCHETYPES } from '../world/landmarkPack';
import { discoverYardAssets, type YardAsset } from '../world/yardCatalog';
import { VEHICLES, refreshVehicleIndex } from '../vehicle/definitions';
import { biomeById } from '../world/biomes';
import {
  TILE,
  centre,
  indexAt,
  inside,
  intersects,
  key,
  tilePoint,
  type Box,
  type MapFile,
  type Piece,
  type Point,
  type Tile,
} from './document';

export type Catalog = Map<string, YardAsset>;
const baseline = [
  ...discoverYardAssets(ASSET_CATALOG, undefined, []),
  ...discoverYardAssets([], LANDMARK_ARCHETYPES, [], []),
].filter((a) => !a.fixture && !a.id.startsWith('prop:interior-'));
export const builtins: Catalog = new Map(baseline.map((a) => [a.id, a]));

export function catalogFor(assets: Record<string, DraftPackage> = {}): Catalog {
  const catalog = new Map(builtins);
  for (const [id, draft] of Object.entries(assets)) {
    const result = parseDraft(draft);
    if (!result.ok || result.subject.definition.id !== draft.id) continue;
    const s = result.subject;
    if (s.kind === 'prop') {
      registerDraftProp(s.definition);
      const [prop] = discoverYardAssets([s.definition], [], [], []);
      if (prop) catalog.set(id, { ...prop, name: s.source.name, wreck: s.wreck });
      continue;
    }
    const [asset] =
      s.kind === 'building'
        ? discoverYardAssets([], [s.definition], [], [])
        : discoverYardAssets([], [], [], [s.definition]);
    if (asset) catalog.set(id, s.wreck ? { ...asset, wreck: s.wreck } : asset);
  }
  return catalog;
}

/** Register vehicle definitions only while a map owns the game scene. */
export function bindVehicles(catalog: Catalog) {
  const before = [...VEHICLES];
  for (const [id, a] of catalog)
    if (a.vehicle && a !== builtins.get(id)) {
      const at = VEHICLES.findIndex((v) => v.id === a.vehicle!.id);
      if (at < 0) VEHICLES.push(a.vehicle);
      else VEHICLES[at] = a.vehicle;
    }
  refreshVehicleIndex();
  return () => {
    VEHICLES.splice(0, VEHICLES.length, ...before);
    refreshVehicleIndex();
  };
}
export function footprint(a: YardAsset, turn = 0) {
  const b = a.archetype;
  const w = b ? b.w * (b.cellSize ?? CELL) : (a.vehicle?.length ?? a.w);
  const d = b ? b.d * (b.cellSize ?? CELL) : (a.vehicle?.width ?? a.d);
  return turn % 2 ? { w: d, d: w } : { w, d };
}
/** Local attachment point in the rotated world footprint. Imported packages without
 * a valid origin retain the ordinary centered map stamp. */
function anchor(a: YardAsset, turn: number) {
  const b = a.archetype,
    o = b?.blockPlan?.origin;
  if (!b || !o || o.x < 0 || o.x > b.w || o.y < 0 || o.y > b.d) return;
  // A stock remix should land in exactly the same place as the original.
  if (o.x === b.w / 2 && o.y === b.d / 2) return;
  let { x, y } = o;
  for (let i = 0; i < turn; i++) [x, y] = [(i % 2 ? b.w : b.d) - y, x];
  const size = b.cellSize ?? CELL;
  return { x: Math.round(x * size), y: Math.round(y * size) };
}

export function stamp(a: YardAsset, at: Point, turn = 0, free = false): Piece {
  const { w, d } = footprint(a, turn);
  const snap = (v: number) => (free && a.prop ? Math.round(v * 100) / 100 : (Math.round(v / (TILE / 2)) * TILE) / 2);
  const offset = anchor(a, turn) ?? { x: w / 2, y: d / 2 };
  return { assetId: a.id, x: snap(at.x - offset.x), y: snap(at.y - offset.y), w, d, turn };
}
/** Round the displacement symmetrically so a full turn cannot drift across half-tile ties. */
export function turned(o: Piece, asset: YardAsset, free = false): Piece {
  const turn = (o.turn + 1) % 4;
  const { w, d } = footprint(asset, turn);
  const old = anchor(asset, o.turn),
    next = anchor(asset, turn);
  if (old && next) return { ...o, turn, w, d, x: o.x + old.x - next.x, y: o.y + old.y - next.y };
  const step = free && asset.prop ? 0.01 : TILE / 2;
  const delta = Math.sign(o.w - w) * Math.round(Math.abs(o.w - w) / (2 * step));
  const snap = (v: number) => Math.round(v / step) * step;
  return { ...o, turn, w, d, x: snap(o.x + step * delta), y: snap(o.y - step * delta) };
}
export function cellsUnder(b: Box, margin = 0): string[] {
  const cells: string[] = [];
  for (let j = Math.floor((b.y - margin) / TILE); j < Math.ceil((b.y + b.d + margin) / TILE); j++)
    for (let i = Math.floor((b.x - margin) / TILE); i < Math.ceil((b.x + b.w + margin) / TILE); i++)
      cells.push(key(i, j));
  return cells;
}
export type Layout = Pick<MapFile, 'size' | 'tiles' | 'objects'>;
export function placement(layout: Layout, o: Piece, except = '') {
  if (o.x < 0 || o.y < 0 || o.x + o.w > layout.size * TILE || o.y + o.d > layout.size * TILE)
    return { blocked: 'Outside town limits' };
  for (const [id, other] of Object.entries(layout.objects))
    if (id !== except && intersects(o, other))
      return { blocked: 'Overlaps ' + (builtins.get(other.assetId)?.name ?? other.assetId) };
  let uneven = false;
  const z = layout.tiles[indexAt(centre(o))]?.height ?? 0;
  for (const k of cellsUnder(o)) {
    const t = layout.tiles[k];
    if (t?.cover === 'water') return { blocked: 'Needs dry land' };
    if (t?.rail || (t?.road && !o.assetId.startsWith('vehicle:'))) return { blocked: 'Keep the route clear' };
    if ((t?.height ?? 0) !== z) uneven = true;
  }
  return { flatten: uneven && o.assetId.startsWith('building:') };
}

export const ZONES = {
  rural: ['gable-barn', 'ranch', 'detached-garage', 'cottage'],
  suburban: ['porch-house', 'cottage', 'ranch', 'colonial', 'fourplex'],
  storefront: ['rivertown', 'walkup', 'warehouse', 'steel-warehouse'],
  downtown: ['apartment-tower', 'walkup-block', 'avenue-apartments', 'boarding-house'],
};
export type Zone = keyof typeof ZONES;

/** Seeded rows of lots. Rectangles from the zone tool expand into ordinary pieces. */
export function lots(layout: Layout, rect: Box, zone: Zone, seed: number, biome: MapFile['rules']['biome']) {
  const rng = new Rng(seed);
  const out: Piece[] = [];
  const pitch = zone === 'downtown' || zone === 'rural' ? 14 : 9;
  const tree = biomeById(biome)?.trees[0] ?? 'oak';
  for (let y = rect.y; y < rect.y + rect.d; y += pitch)
    for (let x = rect.x; x < rect.x + rect.w; x += pitch) {
      const start = rng.int(0, ZONES[zone].length - 1);
      for (let i = 0; i < ZONES[zone].length; i++) {
        const a = builtins.get('building:' + ZONES[zone][(start + i) % ZONES[zone].length]);
        if (!a) continue;
        const piece: Piece = { x, y, ...footprint(a), assetId: a.id, turn: 0 };
        if (
          piece.w > pitch - 1 ||
          piece.d > pitch - 1 ||
          x + piece.w > rect.x + rect.w ||
          y + piece.d > rect.y + rect.d ||
          placement(layout, piece).blocked
        )
          continue;
        out.push(piece);
        const plant = builtins.get('prop:' + tree);
        if (plant && rng.chance(zone === 'rural' ? 0.95 : 0.6)) {
          const p = stamp(plant, { x: x + pitch - 1, y: y + pitch - 2 });
          if (
            p.x >= x &&
            p.y >= y &&
            p.x + p.w <= Math.min(x + pitch, rect.x + rect.w) &&
            p.y + p.d <= Math.min(y + pitch, rect.y + rect.d) &&
            !intersects(piece, p) &&
            !placement(layout, p).blocked
          )
            out.push(p);
        }
        break;
      }
    }
  return out;
}

/** Stable keys describe a lot, never the order in which the engine allocated bodies. */
export function baseLayout(doc: MapFile): Layout {
  const { size, baseSeed } = doc;
  const base: Layout = { size, tiles: {}, objects: {} };
  if (baseSeed === undefined) return base;
  const rng = new Rng(baseSeed);
  for (let i = 0; i < size; i++)
    for (let s = 8; s < size; s += 16) {
      base.tiles[key(s, i)] = { road: true };
      base.tiles[key(i, s)] = { road: true };
    }
  for (let y = 0; y < size; y += 16)
    for (let x = 0; x < size; x += 16) {
      const zone = rng.pick(Object.keys(ZONES) as Zone[]);
      for (const [dx, dy] of [
        [0, 0],
        [10, 0],
        [0, 10],
        [10, 10],
      ]) {
        const block = { x: (x + dx) * TILE + 1, y: (y + dy) * TILE + 1, w: dx ? 11 : 13, d: dy ? 11 : 13 };
        for (const o of lots(base, block, zone, rng.int(1, 1e8), 'temperate-broadleaf'))
          base.objects['lot-' + o.x + '-' + o.y] = o;
      }
    }
  return base;
}
export function resolveLayout(doc: MapFile, base = baseLayout(doc)): Layout {
  const objects = { ...base.objects };
  for (const id of doc.removed) delete objects[id];
  Object.assign(objects, doc.objects);
  const tiles = { ...base.tiles };
  for (const [k, t] of Object.entries(doc.tiles)) tiles[k] = { ...tiles[k], ...t };
  return { size: doc.size, objects, tiles };
}
export function eraseObject(doc: MapFile, id: string) {
  if (id.startsWith('lot-') && !doc.removed.includes(id)) doc.removed.push(id);
  delete doc.objects[id];
  for (const [pid, p] of Object.entries(doc.pins)) if (p.target === id) delete doc.pins[pid];
}
export function place(doc: MapFile, layout: Layout, id: string, o: Piece) {
  const test = placement(layout, o, id);
  if (test.blocked) return test.blocked;
  if (test.flatten)
    for (const k of cellsUnder(o))
      doc.tiles[k] = { ...doc.tiles[k], height: layout.tiles[indexAt(centre(o))]?.height ?? 0 };
  doc.objects[id] = o;
  for (const p of Object.values(doc.pins)) if (p.target === id) Object.assign(p, centre(o));
}

export function stroke(a: Point, b: Point, orthogonal = false) {
  let x = Math.floor(a.x / TILE),
    y = Math.floor(a.y / TILE);
  const ex = Math.floor(b.x / TILE),
    ey = Math.floor(b.y / TILE);
  const dx = Math.abs(ex - x),
    dy = Math.abs(ey - y),
    n = Math.max(dx, dy, 1);
  const out: string[] = [];
  if (!orthogonal) {
    for (let i = 0; i <= n; i++) out.push(key(Math.round(x + ((ex - x) * i) / n), Math.round(y + ((ey - y) * i) / n)));
  } else {
    out.push(key(x, y));
    while (x !== ex || y !== ey) {
      if (x !== ex && (dx >= dy || y === ey)) x += Math.sign(ex - x);
      else y += Math.sign(ey - y);
      out.push(key(x, y));
    }
  }
  return [...new Set(out)];
}
export function brush(layout: Layout, at: Point, diameter: number, shape: 'square' | 'round' | 'fill') {
  const cx = Math.floor(at.x / TILE),
    cy = Math.floor(at.y / TILE);
  const out: string[] = [];
  if (!inside(layout.size, cx, cy)) return out;
  if (shape === 'fill') {
    const cover = layout.tiles[key(cx, cy)]?.cover ?? 'grass';
    const seen = new Set<string>(),
      queue = [[cx, cy]];
    while (queue.length) {
      const [x, y] = queue.pop()!,
        k = key(x, y);
      if (!inside(layout.size, x, y) || seen.has(k)) continue;
      seen.add(k);
      if ((layout.tiles[k]?.cover ?? 'grass') !== cover) continue;
      out.push(k);
      queue.push([x + 1, y], [x - 1, y], [x, y + 1], [x, y - 1]);
    }
  } else {
    const r = Math.floor(diameter / 2),
      offset = diameter % 2 === 0 ? 0.5 : 0;
    for (let i = -r; i < diameter - r; i++)
      for (let j = -r; j < diameter - r; j++)
        if (
          inside(layout.size, cx + i, cy + j) &&
          (shape === 'square' || Math.hypot(i + offset, j + offset) < diameter / 2)
        )
          out.push(key(cx + i, cy + j));
  }
  return out;
}
export function tileBox(k: string): Box {
  const p = tilePoint(k);
  return { x: p.x - TILE / 2, y: p.y - TILE / 2, w: TILE, d: TILE };
}
export function paint(doc: MapFile, k: string, change: Tile) {
  doc.tiles[k] = { ...doc.tiles[k], ...change };
}
