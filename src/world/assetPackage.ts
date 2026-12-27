import {
  BUILDING_FILES,
  checkShape,
  packageShape,
  parseBuildingPackages,
  type Archetype,
  type Shape,
} from './archetypes';
import { outfit } from '../garage/assembly';
import { effects as vehicleEffects } from '../wreck/plan';
import { buildVehicle, type VehicleSource } from '../vehicle/definitions';
import { parsePlan, type Plan } from '../wreck/plan';
import type { VehicleDefinition } from '../vehicle/types';

export const VEHICLE_FAMILIES = ['passenger', 'truck', 'tractor', 'machine', 'rail', 'boat'] as const;
export const VEHICLE_BODIES = [
  'sedan',
  'hatchback',
  'pickup',
  'humvee',
  'van',
  'box',
  'bus',
  'tractor',
  'combine',
  'forklift',
  'skid',
  'excavator',
  'trailer',
  'locomotive',
  'boxcar',
  'tanker',
  'monorail',
  'ferry',
] as const;
export const VEHICLE_STEERING = ['front', 'rear', 'tracks'] as const;

import { ASSET_CATALOG, type AssetDef } from './catalog';

export type DraftKind = 'building' | 'vehicle' | 'prop';

export interface PropSource {
  id: string;
  name: string;
  base: string;
  width: number;
  depth: number;
  height: number;
  strength: number;
  cash: number;
  turn: number;
  color?: number;
}

/** Project the simulator's schema without losing extension fields in the authored files. */
function known(input: unknown, shape: Shape): unknown {
  if (typeof shape === 'string' || !input || typeof input !== 'object') return input;
  if (Array.isArray(input)) return Array.isArray(shape) ? input.map((item) => known(item, shape[0])) : input;
  const fields = shape as Record<string, Shape>;
  return Object.fromEntries(
    Object.entries(input).flatMap(([key, value]) => {
      const child = Object.hasOwn(fields, key) ? fields[key] : (fields[key + '?'] ?? fields['*']);
      return child ? [[key, known(value, child)]] : [];
    }),
  );
}

function parseProp(input: unknown): Subject {
  const shape = {
    id: 'string',
    name: 'string',
    base: 'string',
    width: 'number',
    depth: 'number',
    height: 'number',
    cash: 'number',
    strength: 'number',
    turn: 'number',
    'color?': 'number',
  } as const;
  const source = known(input, shape) as PropSource;
  checkShape(source, shape, 'Prop');
  const base = ASSET_CATALOG.find((a) => a.id === source.base);
  if (
    !base ||
    !source.name.trim() ||
    !/^[a-z0-9][a-z0-9-]*$/.test(source.id) ||
    ASSET_CATALOG.some((a) => a.id === source.id) ||
    ![source.width, source.depth, source.height].every((n) => n >= 0.1 && n <= 40) ||
    ![1, 2, 3, 4, 5].includes(source.strength) ||
    ![0, 1, 2, 3].includes(source.turn) ||
    source.cash < 0 ||
    source.cash > 100000 ||
    (source.color !== undefined && (!Number.isInteger(source.color) || source.color < 0 || source.color > 0xffffff))
  )
    throw Error('Check the prop name, base, size and salvage.');
  const { width: w, depth: d, height: h, turn } = source,
    flipped = turn % 2;
  const sx = w / base.footprint.w,
    sy = d / base.footprint.d,
    sz = h / base.footprint.h;
  const boxes = base.boxes.map((b) => {
    let along = b.along * sx,
      across = b.across * sy;
    for (let i = 0; i < turn; i++) [along, across] = [-across, along];
    return {
      ...b,
      along,
      across,
      z: b.z * sz,
      h: b.h * sz,
      len: flipped ? b.wid * sy : b.len * sx,
      wid: flipped ? b.len * sx : b.wid * sy,
      top: source.color ?? b.top,
      right: source.color ?? b.right,
    };
  });
  const footprint = { w: flipped ? d : w, d: flipped ? w : d, h };
  return {
    kind: 'prop',
    source,
    definition: {
      ...base,
      id: source.id,
      footprint,
      collision: { w: footprint.w, d: footprint.d },
      boxes,
      cash: source.cash,
      hp: base.hp * [0.35, 0.6, 1, 1.6, 2.5][source.strength - 1],
    },
  };
}

export interface DraftFile {
  name: string;
  path: string;
  text: string;
}

export interface DraftPackage {
  schemaVersion?: 1;
  extensions?: Record<string, unknown>;
  id: string;
  kind: DraftKind;
  files: DraftFile[];
}

/** What a valid draft compiles to: the definition the game's own constructors take. */
export type Subject = { wreck?: Plan } & (
  | { kind: 'building'; definition: Archetype }
  | { kind: 'prop'; definition: AssetDef; source: PropSource }
  | { kind: 'vehicle'; definition: VehicleDefinition; source: VehicleSource }
);

export type DraftResult = { ok: true; subject: Subject } | { ok: false; issues: string[] };

export function constructionFiles(files: Record<string, unknown> = BUILDING_FILES): Record<string, unknown> {
  return Object.fromEntries(Object.entries(files).filter(([path]) => path.endsWith('.construction.json')));
}

/** The primary file of a draft: its `.building.json` or `.vehicle.json`. */
export function primaryFile(draft: DraftPackage): DraftFile {
  const suffix = '.' + draft.kind + '.json';
  return draft.files.find((file) => file.name.endsWith(suffix)) ?? draft.files[0]!;
}

export function virtualFileMap(
  draft: DraftPackage,
  files: Record<string, unknown> = BUILDING_FILES,
): Record<string, unknown> {
  const map = constructionFiles(files);
  for (const file of draft.files) {
    try {
      map[file.path] = JSON.parse(file.text);
    } catch (error) {
      throw new Error(`${file.name}: malformed JSON: ${String(error)}`);
    }
  }
  return map;
}

export function parseDraftPackage(
  draft: DraftPackage,
  files: Record<string, unknown> = BUILDING_FILES,
): { ok: true; definition: Archetype } | { ok: false; error: string } {
  try {
    const data = virtualFileMap(draft, files);
    if (draft.schemaVersion === 1)
      for (const f of draft.files) data[f.path] = known(data[f.path], packageShape(f.name));
    const definitions = parseBuildingPackages(data);
    const definition = definitions.find((item) => item.id === draft.id) ?? definitions[0];
    if (!definition) return { ok: false, error: 'No building parsed from the draft files.' };
    return { ok: true, definition };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

const vehicleShape: Shape = {
  id: 'string',
  name: 'string',
  family: 'string',
  body: 'string',
  length: 'number',
  width: 'number',
  height: 'number',
  mass: 'number',
  cash: 'number',
  paints: ['number'],
  speed: 'number',
  steering: 'string',
  'lightbar?': 'boolean',
  'crushable?': 'boolean',
};

/** Check a vehicle source and build it with the game's own body-plan builder, which validates the assembly. */
export function parseVehicleSource(input: unknown, label = 'vehicle'): VehicleDefinition {
  checkShape(input, vehicleShape, label);
  const source = input as VehicleSource;
  const issues: string[] = [];
  if (!(VEHICLE_FAMILIES as readonly string[]).includes(source.family)) issues.push(`unknown family ${source.family}`);
  if (!(VEHICLE_BODIES as readonly string[]).includes(source.body)) issues.push(`unknown body ${source.body}`);
  if (!(VEHICLE_STEERING as readonly string[]).includes(source.steering))
    issues.push(`unknown steering ${source.steering}`);
  if (
    source.paints.length !== 2 ||
    source.paints.some((paint) => !Number.isInteger(paint) || paint < 0 || paint > 0xffffff)
  )
    issues.push('paints must be two 0xRRGGBB colours');
  if (!/^[a-z0-9][a-z0-9-]*$/.test(source.id)) issues.push('id must be lower-case letters, digits and dashes');
  if (!Number.isFinite(source.cash) || source.cash < 0) issues.push('cash must be zero or more');
  if (issues.length) throw new Error(`${label}: ${issues.join('; ')}`);
  return buildVehicle(structuredClone(source));
}

/** Parse a draft of either kind into the definition its constructor takes, or the reasons it was rejected. */
export function parseDraft(draft: DraftPackage, files: Record<string, unknown> = BUILDING_FILES): DraftResult {
  try {
    const file = primaryFile(draft);
    const raw = JSON.parse(file.text);
    if (raw && Object.hasOwn(raw, 'destruction')) {
      const wreck = parsePlan(raw.destruction);
      if (
        draft.kind === 'vehicle' &&
        raw.garage &&
        wreck.cues.filter((c) => vehicleEffects.some((k) => c.action === k)).length > 8
      )
        throw Error('Up to eight FX stamps per custom vehicle.');
      delete raw.destruction;
      const stripped = draft.files.map((f) => (f === file ? { ...f, text: JSON.stringify(raw) } : f));
      const base = parseBase({ ...draft, files: stripped }, files);
      if (base.ok) base.subject.wreck = wreck;
      return base;
    }
  } catch (e) {
    if (!(e instanceof SyntaxError)) return { ok: false, issues: [String(e)] };
  }
  return parseBase(draft, files);
}

function parseBase(draft: DraftPackage, files: Record<string, unknown>): DraftResult {
  if (draft.kind === 'building') {
    const result = parseDraftPackage(draft, files);
    return result.ok
      ? { ok: true, subject: { kind: 'building', definition: result.definition } }
      : { ok: false, issues: splitIssues(result.error) };
  }
  const file = primaryFile(draft);
  try {
    let source: unknown;
    try {
      source = JSON.parse(file.text);
      if (draft.kind === 'prop') return { ok: true, subject: parseProp(source) };
      if (draft.schemaVersion === 1 || Object.hasOwn(source as object, 'garage')) source = known(source, vehicleShape);
    } catch (error) {
      throw new Error(`${file.name}: malformed JSON: ${String(error)}`);
    }
    const base = parseVehicleSource(source, file.name);
    const design = JSON.parse(file.text).garage;
    const definition = design === undefined ? base : outfit(source as VehicleSource, design);
    return { ok: true, subject: { kind: 'vehicle', definition, source: source as VehicleSource } };
  } catch (error) {
    return { ok: false, issues: splitIssues(error instanceof Error ? error.message : String(error)) };
  }
}

/** The parsers join every issue of one file with "; " behind a "file: " prefix. */
function splitIssues(message: string): string[] {
  const cut = message.lastIndexOf(': ');
  const head = cut > 0 ? message.slice(0, cut) : '';
  const body = cut > 0 ? message.slice(cut + 2) : message;
  const parts = body.split('; ').filter(Boolean);
  return parts.length > 1 && head ? parts.map((part) => `${head}: ${part}`) : [message];
}
