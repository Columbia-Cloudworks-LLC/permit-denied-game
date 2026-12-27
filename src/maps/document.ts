import { roles, type Role } from '../garage/design';
import { BIOME_IDS, type BiomeId } from '../world/biomes';
import { SEASONS, WEATHER_CONDITIONS, type SeasonId, type WeatherConditionId } from '../world/season';
import type { DraftPackage } from '../world/assetPackage';

export const TILE = 2;
export const SIZES = [32, 64, 96] as const;
export const COVERS = ['grass', 'dirt', 'asphalt', 'concrete', 'sand', 'water', 'wash'] as const;
export const PINS = ['spawn', 'demolish', 'protect', 'hazard', 'note'] as const;
export type Size = (typeof SIZES)[number];
export type PinKind = (typeof PINS)[number];
export interface Point {
  x: number;
  y: number;
}
export interface Box extends Point {
  w: number;
  d: number;
}
export interface Tile {
  cover?: (typeof COVERS)[number];
  height?: number;
  road?: boolean;
  rail?: boolean;
}
export interface Piece extends Box {
  assetId: string;
  turn: number;
  variant?: number;
  role?: Role;
  salvage?: number;
  strength?: number;
}
export interface Pin extends Point {
  kind: PinKind;
  target?: string;
  turn?: number;
  threshold?: number;
  amount?: number;
  text?: string;
  unit?: 'police' | 'security' | 'fuel';
}
export interface Rules {
  mode: 'sandbox' | 'challenge';
  seconds: number;
  cash: number;
  biome: BiomeId;
  weather: WeatherConditionId;
  season: SeasonId;
  tier: 1 | 2 | 3;
}
/** Keys are stable object IDs or integer tile indices "column,row". All lengths are world units. */
export interface MapFile {
  schemaVersion: 1;
  name: string;
  size: Size;
  baseSeed?: number;
  rules: Rules;
  tiles: Record<string, Tile>;
  objects: Record<string, Piece>;
  removed: string[];
  pins: Record<string, Pin>;
  assets?: Record<string, DraftPackage>;
}
export const key = (x: number, y: number) => x + ',' + y;
export const indexAt = (p: Point) => key(Math.floor(p.x / TILE), Math.floor(p.y / TILE));
export function tilePoint(k: string) {
  const [x, y] = k.split(',').map(Number);
  return { x: (x + 0.5) * TILE, y: (y + 0.5) * TILE };
}
export const centre = (b: Box) => ({ x: b.x + b.w / 2, y: b.y + b.d / 2 });
export const intersects = (a: Box, b: Box) => a.x < b.x + b.w && b.x < a.x + a.w && a.y < b.y + b.d && b.y < a.y + a.d;
export const inside = (size: Size, x: number, y: number) => x >= 0 && y >= 0 && x < size && y < size;
export function blank(size: Size, name = 'New town'): MapFile {
  return {
    schemaVersion: 1,
    name,
    size,
    rules: {
      mode: 'sandbox',
      seconds: 180,
      cash: 0,
      biome: 'temperate-broadleaf',
      weather: 'clear',
      season: 'summer',
      tier: 1,
    },
    tiles: {},
    objects: {},
    removed: [],
    pins: { start: { kind: 'spawn', x: size + 1, y: size + 9, turn: 3 } },
  };
}

function check(condition: unknown, field: string): asserts condition {
  if (!condition) throw new Error('Check ' + field + ' in the map file.');
}
const record = (v: unknown) => v !== null && typeof v === 'object' && !Array.isArray(v);
const range = (n: number, max: number, min = 0) => Number.isFinite(n) && n >= min && n <= max;
const idOK = (id: string) => /^[a-z0-9_:.~-]{1,128}$/i.test(id) && !Object.hasOwn(Object.prototype, id);
const validTurn = (turn = 0) => Number.isInteger(turn) && range(turn, 3);

/** Migrate a prototype v0 with a duration field. Preserve extension fields at every level. */
export function readMap(raw: string): MapFile {
  check(raw.length <= 16_000_000, 'file size');
  const doc = JSON.parse(raw) as MapFile;
  check(record(doc) && record(doc.rules), 'level rules');
  if (Number(doc.schemaVersion) === 0) {
    const old = doc.rules as Rules & { duration?: number };
    old.seconds ??= old.duration ?? 180;
    delete old.duration;
    doc.removed ??= [];
    doc.schemaVersion = 1;
  }
  check(doc.schemaVersion === 1, 'schemaVersion (expected 1)');
  check(SIZES.includes(doc.size), 'map size (32, 64 or 96)');
  check(typeof doc.name === 'string' && doc.name.trim() && doc.name.length <= 120, 'town name');
  check(doc.baseSeed === undefined || Number.isSafeInteger(doc.baseSeed), 'baseSeed');
  const r = doc.rules;
  check(
    ['challenge', 'sandbox'].includes(r.mode) &&
      range(r.seconds, 86400, 1) &&
      range(r.cash, 1e10) &&
      [1, 2, 3].includes(r.tier) &&
      BIOME_IDS.includes(r.biome) &&
      SEASONS.includes(r.season) &&
      WEATHER_CONDITIONS.includes(r.weather),
    'level rules',
  );
  check(
    record(doc.tiles) &&
      record(doc.objects) &&
      record(doc.pins) &&
      Array.isArray(doc.removed) &&
      doc.removed.every((id) => typeof id === 'string' && idOK(id)),
    'map tables',
  );
  const n = doc.size * TILE;
  const point = (p: Point) => record(p) && range(p.x, n) && range(p.y, n);
  for (const [k, t] of Object.entries(doc.tiles)) {
    const [x, y] = k.split(',').map(Number);
    check(
      k === key(x, y) &&
        Number.isInteger(x) &&
        Number.isInteger(y) &&
        inside(doc.size, x, y) &&
        record(t) &&
        COVERS.includes(t.cover ?? 'grass') &&
        range(t.height ?? 0, 12, -6) &&
        [t.rail, t.road].every((v) => v === undefined || typeof v === 'boolean'),
      'tile ' + k,
    );
  }
  check(Object.keys(doc.objects).length <= n * n && Object.keys(doc.pins).length <= n * n, 'object count');
  for (const [id, o] of Object.entries(doc.objects)) {
    check(
      idOK(id) &&
        point(o) &&
        range(o.w, n - o.x + 0.001, 0.01) &&
        range(o.d, n - o.y + 0.001, 0.01) &&
        typeof o.assetId === 'string' &&
        idOK(o.assetId) &&
        validTurn(o.turn) &&
        o.turn !== undefined &&
        range(o.strength ?? 1, 5, 0.1) &&
        range(o.salvage ?? 1, 10) &&
        (o.role === undefined || roles.includes(o.role)) &&
        Number.isInteger(o.variant ?? 0) &&
        range(o.variant ?? 0, 1024),
      'object ' + id,
    );
  }
  for (const [id, p] of Object.entries(doc.pins)) {
    check(
      idOK(id) &&
        !Object.hasOwn(doc.objects, id) &&
        point(p) &&
        PINS.includes(p.kind) &&
        validTurn(p.turn) &&
        range(p.threshold ?? 100, 100, 1) &&
        range(p.amount ?? 0, 1e8) &&
        (p.text === undefined || (typeof p.text === 'string' && p.text.length <= 400)) &&
        (p.target === undefined || (typeof p.target === 'string' && idOK(p.target))) &&
        ['police', 'security', 'fuel'].includes(p.unit ?? 'police'),
      'pin ' + id,
    );
  }
  check(Object.values(doc.pins).filter((p) => p.kind === 'spawn').length === 1, 'exactly one dozer spawn');
  check(doc.assets === undefined || record(doc.assets), 'embedded assets');
  for (const [id, a] of Object.entries(doc.assets ?? {})) {
    check(
      idOK(id) &&
        record(a) &&
        ['building', 'vehicle', 'prop'].includes(a.kind) &&
        id === a.kind + ':' + a.id &&
        Array.isArray(a.files) &&
        a.files.every(
          (f) => record(f) && typeof f.name === 'string' && typeof f.path === 'string' && typeof f.text === 'string',
        ),
      'embedded asset ' + id,
    );
  }
  return doc;
}

const order = ['schemaVersion', 'name', 'size', 'baseSeed', 'rules', 'tiles', 'objects', 'removed', 'pins', 'assets'];
function sorted(value: unknown, root = false): unknown {
  if (Array.isArray(value)) return value.map((v) => sorted(v));
  if (!record(value)) return value;
  const rank = (k: string) => (root && order.includes(k) ? order.indexOf(k) : order.length);
  return Object.fromEntries(
    Object.entries(value as object)
      .sort(([a], [b]) => rank(a) - rank(b) || (a < b ? -1 : a > b ? 1 : 0))
      .map(([k, v]) => [k, sorted(v)]),
  );
}
export function canonicalJSON(value: unknown): string {
  return JSON.stringify(sorted(value, true), null, 2) + '\n';
}
export function writeMap(doc: MapFile): string {
  return canonicalJSON({ ...doc, removed: [...doc.removed].sort() });
}

export const bundledMaps = import.meta.glob<string>('../content/custom/*.json', { query: '?raw', import: 'default' });
export const mapSlugs = Object.keys(bundledMaps)
  .map((path) => path.split('/').pop()!.slice(0, -5))
  .sort();
export async function openBundledMap(slug: string) {
  const load = bundledMaps['../content/custom/' + slug + '.json'];
  if (!load) throw new Error('This map is not in this game build.');
  return readMap(await load());
}
