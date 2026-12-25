import { BUILDING_FILES, checkShape, parseBuildingPackages, type Archetype, type Shape } from './archetypes';
import { buildVehicle, type VehicleSource } from '../vehicle/definitions';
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

export type DraftKind = 'building' | 'vehicle';

export interface DraftFile {
  name: string;
  path: string;
  text: string;
}

export interface DraftPackage {
  id: string;
  kind: DraftKind;
  files: DraftFile[];
}

/** What a valid draft compiles to: the definition the game's own constructors take. */
export type Subject =
  | { kind: 'building'; definition: Archetype }
  | { kind: 'vehicle'; definition: VehicleDefinition; source: VehicleSource };

export type DraftResult = { ok: true; subject: Subject } | { ok: false; issues: string[] };

export function constructionFiles(files: Record<string, unknown> = BUILDING_FILES): Record<string, unknown> {
  return Object.fromEntries(Object.entries(files).filter(([path]) => path.endsWith('.construction.json')));
}

/** The primary file of a draft: its `.building.json` or `.vehicle.json`. */
export function primaryFile(draft: DraftPackage): DraftFile {
  const suffix = draft.kind === 'vehicle' ? '.vehicle.json' : '.building.json';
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
    const definitions = parseBuildingPackages(virtualFileMap(draft, files));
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
    } catch (error) {
      throw new Error(`${file.name}: malformed JSON: ${String(error)}`);
    }
    return {
      ok: true,
      subject: { kind: 'vehicle', definition: parseVehicleSource(source, file.name), source: source as VehicleSource },
    };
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
