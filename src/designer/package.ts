import { BUILDING_FILES } from '../world/archetypes';
import { canonicalJson, fileKind } from './schema';
import { constructionFiles, primaryFile, type DraftFile, type DraftKind, type DraftPackage } from '../world/assetPackage';
export { constructionFiles, primaryFile, parseDraftPackage, parseVehicleSource, parseDraft, virtualFileMap,
  type DraftFile, type DraftKind, type DraftPackage, type DraftResult, type Subject } from '../world/assetPackage';

export type TemplateKind = 'porch-house' | 'box';
export interface PackageListItem {
  id: string;
  label: string;
  buildingPath: string;
}

const DRAFT_DIR = './data/buildings/draft';
const PROP_DRAFT_DIR = './data/props/draft';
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

/** A copy under a new id in the draft directory, so it can never be mistaken for the package it came from. */
export function cloneDraft(source: DraftPackage, id: string, label?: string): DraftPackage {
  const dir = `${source.kind === 'vehicle' ? VEHICLE_DRAFT_DIR : source.kind==='prop'?PROP_DRAFT_DIR:DRAFT_DIR}/${id}`;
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
  if (label) entry[source.kind === 'building' ? 'label' : 'name'] = label;
  delete entry.generationOrder;
  const construction = renamed.get(String(entry.construction));
  if (construction) entry.construction = construction;
  files[at] = { ...files[at]!, text: pretty(entry) };
  return { ...source, id, kind: source.kind, files };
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
  const prop=picked.find(file=>fileKind(file.name)==='prop');
  const primary = building ?? vehicle ?? prop;
  if (!primary) throw new Error('Pick a .building.json (with its .layout.json files) a .prop.json or a .vehicle.json');
  let id: unknown;
  try { id = (JSON.parse(primary.text) as { id?: unknown }).id; }
  catch (error) { throw new Error(`${primary.name}: malformed JSON: ${String(error)}`); }
  if (typeof id !== 'string' || !id) throw new Error(`${primary.name}: missing id`);
  const kind: DraftKind = building ? 'building' : vehicle?'vehicle':'prop';
  const dir = `${kind === 'vehicle' ? VEHICLE_DRAFT_DIR : kind==='prop'?PROP_DRAFT_DIR:DRAFT_DIR}/${id}`;
  const wanted = kind !== 'building' ? [primary] : [primary, ...picked.filter(file => file !== primary && ['layout', 'construction'].includes(fileKind(file.name) ?? ''))];
  return { id, kind, files: wanted.map(file => ({ name: file.name, path: `${dir}/${file.name}`, text: file.text })) };
}
