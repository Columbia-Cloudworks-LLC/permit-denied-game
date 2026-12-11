import { BUILDING_FILES, checkShape, parseBuildingPackages, type Archetype, type Shape } from '../world/archetypes';
import { buildVehicle, type VehicleSource } from '../vehicle/definitions';
import type { VehicleDefinition } from '../vehicle/types';
import { canonicalJson, fileKind, VEHICLE_BODIES, VEHICLE_FAMILIES, VEHICLE_STEERING } from './schema';

export type TemplateKind = 'porch-house' | 'box';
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

export interface PackageListItem {
  id: string;
  label: string;
  buildingPath: string;
}

/** What a valid draft compiles to: the definition the game's own constructors take. */
export type Subject =
  | { kind: 'building'; definition: Archetype }
  | { kind: 'vehicle'; definition: VehicleDefinition; source: VehicleSource };

export type DraftResult = { ok: true; subject: Subject } | { ok: false; issues: string[] };

const DRAFT_DIR = './data/buildings/draft';
const VEHICLE_DRAFT_DIR = './data/vehicles/draft';

function pretty(value: unknown): string {
  return `${JSON.stringify(value, null, 2)}\n`;
}

function directoryOf(path: string): string {
  return path.slice(0, path.lastIndexOf('/'));
}

function fileName(path: string): string {
  return path.slice(path.lastIndexOf('/') + 1);
}

export function constructionFiles(files: Record<string, unknown> = BUILDING_FILES): Record<string, unknown> {
  return Object.fromEntries(Object.entries(files).filter(([path]) => path.endsWith('.construction.json')));
}

export function listBuildingPackages(files: Record<string, unknown> = BUILDING_FILES): PackageListItem[] {
  return Object.entries(files)
    .filter(([path]) => path.endsWith('.building.json'))
    .map(([buildingPath, value]) => {
      const entry = value as { id: string; label: string };
      return { id: entry.id, label: entry.label, buildingPath };
    })
    .sort((a, b) => a.id.localeCompare(b.id));
}

export function openBuildingPackage(buildingPath: string, files: Record<string, unknown> = BUILDING_FILES): DraftPackage {
  const source = files[buildingPath] as { id: string } | undefined;
  if (!source || !buildingPath.endsWith('.building.json')) throw new Error(`Unknown building package ${buildingPath}`);
  const dir = directoryOf(buildingPath);
  const packFiles = Object.entries(files)
    .filter(([path]) => path.startsWith(`${dir}/`) && (path.endsWith('.building.json') || path.endsWith('.layout.json')))
    .sort(([a], [b]) => a.endsWith('.building.json') === b.endsWith('.building.json') ? a.localeCompare(b) : a.endsWith('.building.json') ? -1 : 1)
    .map(([path, value]) => ({ name: fileName(path), path, text: pretty(value) }));
  return { id: source.id, kind: 'building', files: packFiles };
}

export function openVehiclePackage(path: string, files: Record<string, unknown>): DraftPackage {
  const source = files[path] as { id: string } | undefined;
  if (!source || !path.endsWith('.vehicle.json')) throw new Error(`Unknown vehicle package ${path}`);
  return { id: source.id, kind: 'vehicle', files: [{ name: fileName(path), path, text: pretty(source) }] };
}

/** The primary file of a draft: its `.building.json` or `.vehicle.json`. */
export function primaryFile(draft: DraftPackage): DraftFile {
  const suffix = draft.kind === 'vehicle' ? '.vehicle.json' : '.building.json';
  return draft.files.find(file => file.name.endsWith(suffix)) ?? draft.files[0]!;
}

/** A copy under a new id in the draft directory, so it can never be mistaken for the package it came from. */
export function cloneDraft(source: DraftPackage, id: string, label?: string): DraftPackage {
  const dir = `${source.kind === 'vehicle' ? VEHICLE_DRAFT_DIR : DRAFT_DIR}/${id}`;
  const primary = primaryFile(source);
  // A construction file the package carries is copied under its own id: two packages exporting one
  // construction id would make the game refuse to load its buildings.
  const renamed = new Map<string, string>();
  const files = source.files.map(file => {
    const moved = { name: file.name, path: `${dir}/${file.name}`, text: file.text };
    if (fileKind(file.name) !== 'construction') return moved;
    try {
      const entry = JSON.parse(file.text) as Record<string, unknown>;
      const next = renamed.size ? `${id}-construction-${renamed.size + 1}` : `${id}-construction`;
      renamed.set(String(entry.id), next);
      const name = `${next}.construction.json`;
      return { name, path: `${dir}/${name}`, text: pretty({ ...entry, id: next }) };
    } catch { return moved; }
  });
  const at = source.files.indexOf(primary);
  const entry = JSON.parse(primary.text) as Record<string, unknown>;
  entry.id = id;
  if (label) entry[source.kind === 'vehicle' ? 'name' : 'label'] = label;
  delete entry.generationOrder;
  const construction = renamed.get(String(entry.construction));
  if (construction) entry.construction = construction;
  files[at] = { ...files[at]!, text: pretty(entry) };
  return { id, kind: source.kind, files };
}

export function newFromTemplate(kind: TemplateKind, id: string, files: Record<string, unknown> = BUILDING_FILES): DraftPackage {
  const sourceId = kind === 'porch-house' ? 'porch-house' : 'ranch';
  const listed = listBuildingPackages(files).find(item => item.id === sourceId);
  if (!listed) throw new Error(`Missing template ${sourceId}`);
  return cloneDraft(openBuildingPackage(listed.buildingPath, files), id, kind === 'box' ? 'DRAFT BOX' : 'DRAFT PORCH');
}

/** A shared construction preset copied into the draft under a new id, for authoring a custom material palette. */
export function addConstructionFile(draft: DraftPackage, fromId: string, files: Record<string, unknown> = BUILDING_FILES): DraftPackage {
  const source = Object.values(constructionFiles(files)).find(value => (value as { id: string }).id === fromId) as Record<string, unknown> | undefined;
  if (!source) throw new Error(`Unknown construction ${fromId}`);
  const id = `${draft.id}-construction`;
  const name = `${id}.construction.json`;
  const primary = primaryFile(draft);
  const file: DraftFile = { name, path: `${directoryOf(primary.path)}/${name}`, text: pretty({ ...source, id }) };
  const entry = JSON.parse(primary.text) as Record<string, unknown>;
  entry.construction = id;
  return { ...draft, files: [...draft.files.filter(item => item.name !== name).map(item => item === primary ? { ...item, text: pretty(entry) } : item), file] };
}

/** Construction ids a draft may reference: the shared presets plus any it carries itself. */
export function constructionIds(draft: DraftPackage, files: Record<string, unknown> = BUILDING_FILES): string[] {
  const ids = Object.values(constructionFiles(files)).map(value => (value as { id: string }).id);
  for (const file of draft.files) {
    if (fileKind(file.name) !== 'construction') continue;
    try { ids.push((JSON.parse(file.text) as { id: string }).id); } catch { /* reported by the parse */ }
  }
  return [...new Set(ids)].sort();
}

export function virtualFileMap(draft: DraftPackage, files: Record<string, unknown> = BUILDING_FILES): Record<string, unknown> {
  const map = constructionFiles(files);
  for (const file of draft.files) {
    try { map[file.path] = JSON.parse(file.text); }
    catch (error) { throw new Error(`${file.name}: malformed JSON: ${String(error)}`); }
  }
  return map;
}

export function parseDraftPackage(draft: DraftPackage, files: Record<string, unknown> = BUILDING_FILES): { ok: true; definition: Archetype } | { ok: false; error: string } {
  try {
    const definitions = parseBuildingPackages(virtualFileMap(draft, files));
    const definition = definitions.find(item => item.id === draft.id) ?? definitions[0];
    if (!definition) return { ok: false, error: 'No building parsed from the draft files.' };
    return { ok: true, definition };
  } catch (error) {
    return { ok: false, error: error instanceof Error ? error.message : String(error) };
  }
}

const vehicleShape: Shape = {
  id: 'string', name: 'string', family: 'string', body: 'string', length: 'number', width: 'number', height: 'number', mass: 'number',
  cash: 'number', paints: ['number'], speed: 'number', steering: 'string', 'lightbar?': 'boolean', 'crushable?': 'boolean',
};

/** Check a vehicle source and build it with the game's own body-plan builder, which validates the assembly. */
export function parseVehicleSource(input: unknown, label = 'vehicle'): VehicleDefinition {
  checkShape(input, vehicleShape, label);
  const source = input as VehicleSource;
  const issues: string[] = [];
  if (!(VEHICLE_FAMILIES as readonly string[]).includes(source.family)) issues.push(`unknown family ${source.family}`);
  if (!(VEHICLE_BODIES as readonly string[]).includes(source.body)) issues.push(`unknown body ${source.body}`);
  if (!(VEHICLE_STEERING as readonly string[]).includes(source.steering)) issues.push(`unknown steering ${source.steering}`);
  if (source.paints.length !== 2 || source.paints.some(paint => !Number.isInteger(paint) || paint < 0 || paint > 0xffffff)) issues.push('paints must be two 0xRRGGBB colours');
  if (!/^[a-z0-9][a-z0-9-]*$/.test(source.id)) issues.push('id must be lower-case letters, digits and dashes');
  if (!Number.isFinite(source.cash) || source.cash < 0) issues.push('cash must be zero or more');
  if (issues.length) throw new Error(`${label}: ${issues.join('; ')}`);
  return buildVehicle(structuredClone(source));
}

/** Parse a draft of either kind into the definition its constructor takes, or the reasons it was rejected. */
export function parseDraft(draft: DraftPackage, files: Record<string, unknown> = BUILDING_FILES): DraftResult {
  if (draft.kind === 'building') {
    const result = parseDraftPackage(draft, files);
    return result.ok ? { ok: true, subject: { kind: 'building', definition: result.definition } } : { ok: false, issues: splitIssues(result.error) };
  }
  const file = primaryFile(draft);
  try {
    let source: unknown;
    try { source = JSON.parse(file.text); }
    catch (error) { throw new Error(`${file.name}: malformed JSON: ${String(error)}`); }
    return { ok: true, subject: { kind: 'vehicle', definition: parseVehicleSource(source, file.name), source: source as VehicleSource } };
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
  return parts.length > 1 && head ? parts.map(part => `${head}: ${part}`) : [message];
}

/** Every draft file in canonical form. A file that does not parse is returned as typed. */
export function canonicalFiles(draft: DraftPackage): DraftFile[] {
  return draft.files.map(file => {
    try { return { ...file, text: canonicalJson(file.name, JSON.parse(file.text)) }; }
    catch { return file; }
  });
}

export function packageDump(draft: DraftPackage): string {
  return canonicalFiles(draft).map(file => `// ${file.name}\n${file.text.trimEnd()}`).join('\n\n');
}

export function nextDraftId(kind: string, now = Date.now()): string {
  return `draft-${kind}-${now.toString(36)}`;
}

/**
 * A draft from files the author picked from disk: one `.vehicle.json`, or a `.building.json` with
 * its layouts and an optional construction.
 */
export function draftFromFiles(picked: readonly { name: string; text: string }[]): DraftPackage {
  const vehicle = picked.find(file => fileKind(file.name) === 'vehicle');
  const building = picked.find(file => fileKind(file.name) === 'building');
  const primary = building ?? vehicle;
  if (!primary) throw new Error('Pick a .building.json (with its .layout.json files) or a .vehicle.json');
  let id: unknown;
  try { id = (JSON.parse(primary.text) as { id?: unknown }).id; }
  catch (error) { throw new Error(`${primary.name}: malformed JSON: ${String(error)}`); }
  if (typeof id !== 'string' || !id) throw new Error(`${primary.name}: missing id`);
  const kind: DraftKind = building ? 'building' : 'vehicle';
  const dir = `${kind === 'vehicle' ? VEHICLE_DRAFT_DIR : DRAFT_DIR}/${id}`;
  const wanted = kind === 'vehicle' ? [primary] : [primary, ...picked.filter(file => file !== primary && ['layout', 'construction'].includes(fileKind(file.name) ?? ''))];
  return { id, kind, files: wanted.map(file => ({ name: file.name, path: `${dir}/${file.name}`, text: file.text })) };
}
