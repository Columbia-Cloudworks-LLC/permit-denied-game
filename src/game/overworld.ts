/**
 * The North American overworld, loaded on demand (see `overworldLoader.ts`): region manifest,
 * county generator, regional flavor data, progress store, road atlas loader, and map markup. Nothing in the
 * startup graph may import this module statically, or the chunk folds back into the initial JS.
 */
import { countyAt, countyEnvironment } from '../world/counties';
import { regionalPlacement } from '../world/regionalCatalog';
import { regionById } from '../world/regions';
import type { SessionRules } from './session';

export { CountyProgress, sharedCountyProgress } from './countyProgress';
export { countyAt, countyEnvironment, countyId, countySeed, countyWeather, regionCounties } from '../world/counties';
export { countyClimate, regionClimate } from '../world/regionClimate';
export { regionalPlacement } from '../world/regionalCatalog';
export { regionById, REGIONS } from '../world/regions';
export { loadAtlas, type AtlasData } from '../world/atlas';
export { AtlasView } from '../render/atlasView';
export type { CountyViewState } from '../render/overworldMap';

/**
 * Fill a parsed county link from the manifest: its level, seed, and regional biome, unless the
 * link names those itself. An unknown region drops the county fields so the link plays as before.
 */
export function resolveCountyLink(rules: SessionRules, search: string): void {
  if (!rules.regionId || !rules.countyIndex) return;
  const county = countyAt(rules.regionId, rules.countyIndex);
  const region = regionById(rules.regionId);
  if (!county || !region) {
    delete rules.regionId;
    delete rules.countyIndex;
    return;
  }
  const params = new URLSearchParams(search.startsWith('?') ? search.slice(1) : search);
  if (!params.has('level')) rules.level = county.level.id;
  if (!params.has('seed')) rules.seed = county.seed;
  const environment = countyEnvironment(region, county.index);
  if (!params.has('biome')) rules.biomeId = environment.biomeId;
  if (!params.has('climate')) rules.climateId = environment.climateId;
}

/** Regional flavor for the rules' county; none on legacy level links. */
export function placementForRules(rules: Pick<SessionRules, 'regionId' | 'countyIndex'>) {
  const region = regionById(rules.regionId);
  return region && rules.countyIndex ? regionalPlacement(region, rules.countyIndex) : undefined;
}

export { recentPlaces, recordVisit } from './placeIndex';
export { findPlace } from '../render/placeFinder';
export { destinationFor } from '../world/destinations';
