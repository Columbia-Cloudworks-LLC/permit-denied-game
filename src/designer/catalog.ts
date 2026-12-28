import { vehicleFiles } from '../vehicle/definitions';
import { specialModels } from '../garage/specialModels';
import { specialSource } from '../garage/specialAssembly';
import { BUILDING_FILES, parseContentFiles } from '../world/archetypes';
import { openBuildingPackage, openVehiclePackage, type DraftKind, type DraftPackage } from './package';

/** The three shelves of the editor's catalog. */
export type CatalogGroup = 'buildings' | 'special' | 'vehicles';
export const CATALOG_GROUPS: readonly { id: CatalogGroup; label: string }[] = [
  { id: 'buildings', label: 'Buildings' },
  { id: 'special', label: 'Monuments & special' },
  { id: 'vehicles', label: 'Vehicles' },
];

export interface CatalogItem {
  kind: DraftKind;
  group: CatalogGroup;
  id: string;
  label: string;
  path: string;
  /** Short facts shown under the label and matched by search. */
  tags: string[];
}

/**
 * Landmark packages live outside `src/world/data/` so the game loads them lazily; the editor reads
 * the same files directly. Keys are rewritten to the `./landmarkData/...` form `landmarkPack.ts` uses.
 */
const LANDMARK_FILES = parseContentFiles(Object.fromEntries(Object.entries(import.meta.glob<string>(
  ['../world/landmarkData/**/*.building.json', '../world/landmarkData/**/*.layout.json'],
  { eager: true, query: '?raw', import: 'default' },
)).map(([path, text]) => [path.replace('../world/', './'), text])));

/** Every building file the editor can open: the eager packages, the shared constructions and the landmarks. */
export const ALL_BUILDING_FILES: Record<string, unknown> = { ...BUILDING_FILES, ...LANDMARK_FILES };

export const VEHICLE_FILES: Record<string, unknown> = Object.fromEntries(
  Object.entries(vehicleFiles).map(([path, value]) => [path.replace('../world/', './'), value]),
);

// Local vehicle packages use the same reader, clone and export paths as JSON stock.
for (const spec of specialModels.values()) {
  VEHICLE_FILES['./data/vehicles/special/' + spec.id + '/main.vehicle.json'] = specialSource(spec);
}

interface BuildingEntry {
  id: string; label: string; kind: string; w: number; d: number; floors: number; roof: string; construction: string;
  monument?: { figure: string }; elevatedTank?: unknown; silos?: unknown[]; coreCollapse?: unknown; canopy?: unknown; openDecks?: unknown;
}

function buildingItem(path: string, entry: BuildingEntry): CatalogItem {
  const special = [entry.monument && `monument:${entry.monument.figure}`, entry.elevatedTank && 'elevated-tank', entry.silos?.length && 'silos'].filter((tag): tag is string => !!tag);
  const tags = [
    `${entry.w}×${entry.d}×${entry.floors}`, entry.kind, entry.construction, entry.roof, ...special,
    ...(entry.coreCollapse ? ['core-collapse'] : []), ...(entry.canopy ? ['canopy'] : []), ...(entry.openDecks ? ['open-decks'] : []),
    ...(path.startsWith('./landmarkData/') ? ['landmark'] : []),
  ];
  return { kind: 'building', group: special.length ? 'special' : 'buildings', id: entry.id, label: entry.label, path, tags };
}

export function listCatalog(buildings: Record<string, unknown> = ALL_BUILDING_FILES, vehicles: Record<string, unknown> = VEHICLE_FILES): CatalogItem[] {
  const items: CatalogItem[] = [];
  for (const [path, value] of Object.entries(buildings)) if (path.endsWith('.building.json')) items.push(buildingItem(path, value as BuildingEntry));
  for (const [path, value] of Object.entries(vehicles)) {
    const v = value as { id: string; name: string; family: string; body: string; steering: string };
    const tags = [v.family, v.body, v.steering, ...(specialModels.get(v.id)?.styles ?? [])];
    if (v.id === 'bus') tags.push('Clearwater', 'parked-school-bus');
    if (v.id === 'fire-engine') tags.push('fire truck', 'pumper', 'firetruck');
    if (v.id === 'kart') tags.push('go-kart', 'track');
    items.push({ kind: 'vehicle', group: 'vehicles', id: v.id, label: v.id === 'bus' ? 'School bus' : v.name, path, tags });
  }
  return items.sort((a, b) => a.group.localeCompare(b.group) || a.id.localeCompare(b.id));
}

export function searchCatalog(items: readonly CatalogItem[], group: CatalogGroup, query: string): CatalogItem[] {
  const words = query.toLowerCase().split(/\s+/).filter(Boolean);
  return items.filter(item => item.group === group && words.every(word => `${item.id} ${item.label} ${item.tags.join(' ')}`.toLowerCase().includes(word)));
}

export function openCatalogItem(item: CatalogItem): DraftPackage {
  return item.kind === 'vehicle' ? openVehiclePackage(item.path, VEHICLE_FILES) : openBuildingPackage(item.path, ALL_BUILDING_FILES);
}
