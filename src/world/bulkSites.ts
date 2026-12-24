import { BUILDING_FILES, parseBuildingPackages, registerArchetypes } from './archetypes';
import type { LooseKind } from '../sim/stores';
import type { Destination } from './destinations';

// These are atlas-only works. Compile the shared headhouse, support rings and
// feed mounts through the same validator as a hand-authored building package.
export const prairie = 'prairie-elevator';
interface Works {
  id: string;
  name: string;
  paint: number;
  bins: LooseKind[];
  floors: number;
}
export const works: Works[] = [
  {
    id: prairie,
    name: 'PRAIRIE POOL',
    paint: 0xa43b31,
    floors: 6,
    bins: ['wheat', 'greenPea', 'barley', 'redLentil', 'canola', 'yellowPea'],
  },
  { id: 'forage-towers', name: 'DAIRY CO OP', paint: 0x497055, floors: 5, bins: ['cornSilage', 'alfalfa'] },
  { id: 'feed-mill', name: 'FARM FEED', paint: 0xb26337, floors: 4, bins: ['feedPellet', 'soyMeal', 'groundCorn'] },
  { id: 'wood-mill', name: 'TIMBER', paint: 0x784938, floors: 4, bins: ['woodPellet', 'sawdust', 'bark', 'woodChip'] },
  { id: 'batch-works', name: 'READY MIX', paint: 0x4b7180, floors: 5, bins: ['cement', 'gravel', 'limestone', 'sand'] },
  { id: 'highway-depot', name: 'ROAD CREW', paint: 0xda7923, floors: 3, bins: ['salt', 'sand'] },
  { id: 'resin-works', name: 'POLYMERS', paint: 0x287888, floors: 4, bins: ['resin', 'blueResin', 'redResin'] },
  { id: 'baking-mill', name: 'BAKEHOUSE', paint: 0x4a638d, floors: 5, bins: ['flour', 'sugar'] },
  { id: 'malt-works', name: 'BREW CO', paint: 0x974420, floors: 4, bins: ['malt', 'spentGrain'] },
];
const packages: Record<string, unknown> = Object.fromEntries(
  Object.entries(BUILDING_FILES).filter(([f]) => f.endsWith('.construction.json')),
);
for (const { id, name, paint, floors, bins } of works) {
  const prairieRow = id === prairie,
    width = 4 + 3 * bins.length,
    depth = 5;
  const layout = 'floor.layout.json';
  const path = './bulk/' + id + '/';
  packages[path + layout] = {
    partitions: false,
    rooms: [{ id: 'deck', kind: 'storage', floor: 0, x: 0, y: 0, w: 1, d: 1, finish: 'concrete', contents: [] }],
  };
  const silos = bins.map((stock, i) => ({
    id: 'bin-' + (i + 1),
    contents: stock,
    gx: 4 + i * 3,
    gy: 2,
    diameter: 3,
    height: prairieRow ? 8.4 : floors * 1.86 - (i % 2) * 0.46,
    minimumSupports: prairieRow ? 7 : 6,
    feed: { gx: 3, gy: 3, floor: floors - 2 },
  }));
  packages[path + 'main.building.json'] = {
    version: 1,
    id,
    label: name,
    w: width,
    d: depth,
    floors,
    cellSize: prairieRow ? 1.05 : 1.12,
    kind: 'industrial',
    construction: 'concrete-bearing',
    roof: 'flat',
    theme: 'warehouse',
    windowStride: 3,
    features: { porch: false, awning: false, parapet: false, chimney: false, garage: false },
    zones: { residential: 0, commercial: 0, industrial: 0 },
    partitions: false,
    connections: [],
    fasciaColor: paint,
    sections: [
      { id: 'lift', role: 'elevator-machinery', x: 0, y: 0, w: 4, d: depth, floor: 0, floors, layout },
      ...silos.map((s) => ({ id: s.id, role: 'silo-base', x: s.gx, y: s.gy, w: 3, d: 3, floor: 0, floors: 1, layout })),
    ],
    silos,
    openings: [{ floor: 0, side: 'south', at: 0.1, kind: 'loading', cell: { x: 1, y: depth - 1 } }],
    facadeDetails: [
      { id: 'loading', kind: 'roll-up-door', floor: 0, gx: 0, gy: depth - 1, side: 'south', width: 3 },
      {
        id: 'name',
        kind: 'signboard',
        floor: floors - 1,
        gx: 0,
        gy: depth - 1,
        side: 'south',
        width: 4,
        text: name,
        faceColor: paint,
        trimColor: 0x403a33,
        textColor: 0xffefd2,
      },
      {
        id: 'roof',
        kind: 'rooftop-sign',
        floor: floors - 1,
        gx: 3,
        gy: 0,
        side: 'east',
        width: 3,
        text: name,
        faceColor: paint,
        trimColor: 0x393930,
        textColor: 0xffefd2,
      },
    ],
  };
}
export const bulkSites = parseBuildingPackages(packages);
registerArchetypes(bulkSites);

// Reserve expandable parcels in the ordinary town generator. Never alter
// a fixed city plan or the governor's estate. Keep the crop row on the prairie.
export function storesFor(site: Destination) {
  const { regionId: r, index: i, seed } = site;
  if (r === 'CA-SK' && site.latitude < 54) return [prairie];
  const farm = i <= 2;
  const choices = farm
    ? ['forage-towers', 'feed-mill', 'grain-elevator']
    : ['wood-mill', 'batch-works', 'resin-works', 'baking-mill', 'malt-works', 'feed-mill'];
  if (!farm && site.latitude > 39) choices.push('highway-depot');
  const ids = [choices[(seed >>> 0) % choices.length]!];
  if (r !== 'US-ID' && (farm || i === 3) && ids[0] !== 'grain-elevator') ids.push('grain-elevator');
  return ids;
}
