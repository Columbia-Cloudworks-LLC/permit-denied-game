export { ChicagoMission, chicagoSalvage } from './chicagoMission';
export { ChicagoSigns } from '../render/chicagoSigns';
import { ShutdownTower } from './shutdownTower';
import { BoilNotice } from './boilNotice';
import { BasementDeposit } from './basementDeposit';
import { UraniumCityMission } from './uraniumCityMission';
import { SeattleMission } from './seattleMission';
import { JordanValleyMission } from './jordanValleyMission';
import { HoustonMission } from './houstonMission';
import { isNationalCapital, OTTAWA_ID } from './nationalCapital';
import { OttawaMission } from './ottawaMission';
import { WashingtonMission } from './washingtonMission';
import { BransonMission } from './bransonMission';
import { DubuqueMission } from './dubuqueMission';
import { LosAngelesMission } from './losAngelesMission';
import { AustinMission } from './austinMission';
import { NewYorkMission } from './newYorkMission';
import type { Town } from '../world/town';

export function projectsForCity(id: string | undefined, town: Town, contract = 'standard') {
  if (id === 'uranium-city' && contract === 'shutdown') return new ShutdownTower(town);
  if (id === 'uranium-city' && contract === 'water') return new BoilNotice(town);
  if (id === 'uranium-city' && contract === 'deposit') return new BasementDeposit(town);
  if (id === 'uranium-city') return new UraniumCityMission(town);
  if (id === 'seattle') return new SeattleMission(town, contract);
  if (id === 'jordan-valley' && contract === 'standard') return new JordanValleyMission(town);
  if (id === 'houston') return new HoustonMission(town);
  if (id === 'ottawa' && contract === 'standard') return new OttawaMission(town);
  if (id === 'washington-dc' && contract === 'standard') return new WashingtonMission(town, sharedCountyProgress().districtReferences());
  if (id === 'branson') return new BransonMission(town);
  if (id === 'dubuque' && contract === 'standard') return new DubuqueMission(town);
  if (id === 'los-angeles') return new LosAngelesMission(town);
  if (id === 'austin') return new AustinMission(town);
  if (id === 'new-york-city') return new NewYorkMission(town);
}

export { postcard } from '../render/postcard';
/**
 * The North American overworld, loaded on demand (see `overworldLoader.ts`): region manifest,
 * county generator, regional flavor data, progress store, road atlas loader, and map markup. Nothing in the
 * startup graph may import this module statically, or the chunk folds back into the initial JS.
 */
import { sharedCountyProgress } from './countyProgress';
import { destinationById, destinationFor } from '../world/destinations';
import { prepareSiteArt } from '../world/cityPlans/siteArt';
import { applyProfile } from '../world/placeProfiles';
import { countyAt, countyEnvironment, COUNTIES_PER_REGION } from '../world/counties';
import { regionalPlacement } from '../world/regionalCatalog';
import { regionById } from '../world/regions';
import type { Playthrough } from '../debug/playthrough';
import type { SessionRules } from './session';

export { profileFor } from '../world/placeProfiles';
export { CountyProgress, sharedCountyProgress } from './countyProgress';
export { countyAt, countyEnvironment, countyId, countySeed, countyWeather, regionCounties } from '../world/counties';
export { countyClimate, regionClimate } from '../world/regionClimate';
export { regionalPlacement } from '../world/regionalCatalog';
export { regionById, REGIONS } from '../world/regions';

/**
 * Resolve either an exact destination or an original district link. Sandbox re-rolls
 * may carry a custom seed. Challenges retain the district objective and stop seed.
 */
export function resolveCountyLink(rules: SessionRules, search: string): void {
  const params = new URLSearchParams(search);
  const exact = rules.destinationId !== undefined;
  const site = exact ? destinationById(rules.destinationId!)
    : rules.regionId && rules.countyIndex ? destinationFor(rules.regionId, rules.countyIndex) : undefined;
  if (!site || (params.has('region') && params.get('region') !== site.regionId)
    || (params.has('county') && Number(params.get('county')) !== site.index)) {
    delete rules.regionId;
    delete rules.countyIndex;
    delete rules.destinationId;
    return;
  }
  // The layout seed and the map's wildlife/weather roll are independent.
  const mapSeed = params.get('mapSeed');
  if (mapSeed && /^\d{1,10}$/.test(mapSeed) && Number(mapSeed) <= 0xffffffff) rules.mapSeed = Number(mapSeed);
  rules.regionId = site.regionId;
  rules.countyIndex = site.index;
  rules.destinationId = site.id;
  const county = countyAt(site.regionId, site.index, site.id)!;
  const region = regionById(site.regionId)!;
  if (exact || !params.has('level') || rules.kind === 'challenge') rules.level = county.level.id;
  if (!params.has('seed') || rules.kind === 'challenge') rules.seed = county.seed;
  const environment = countyEnvironment(region, county.index, site.id);
  if (!params.has('biome')) rules.biomeId = environment.biomeId;
  if (!params.has('climate')) rules.climateId = environment.climateId;
}

/** Regional flavor for the rules' county; none on legacy level links. */
export function placementForRules(rules: Pick<SessionRules, 'regionId' | 'countyIndex' | 'destinationId'> & Partial<Pick<SessionRules, 'kind'>>) {
  const region = regionById(rules.regionId);
  if (!region || !rules.countyIndex) return undefined;
  const site = destinationFor(region.id, rules.countyIndex, rules.destinationId);
  if (!site) throw new Error('Invalid destination for this district');
  return applyProfile(regionalPlacement(region, rules.countyIndex), site);
}

export { recordVisit } from './placeIndex';
export { destinationById, destinationFor } from '../world/destinations';

/** Validate before replacing a live run. Old district-only recordings resolve to the original site. */
export function validReplaySite({ rules, campaign }: Pick<Playthrough, 'rules' | 'campaign'>): boolean {
  const county = campaign?.county;
  if (!rules.regionId || !rules.countyIndex) return !county && rules.destinationId === undefined;
  const site = destinationFor(rules.regionId, rules.countyIndex, rules.destinationId);
  if (!site) return false;
  if (rules.battle && (site.id !== OTTAWA_ID || !campaign || rules.kind !== 'challenge')) return false;
  if (!rules.battle && !rules.siege && isNationalCapital(site.regionId, site.id) && !sharedCountyProgress().isUnlocked(rules.kind, site.regionId, site.index, site.id)) return false;
  if (!campaign) return true;
  return !!county && destinationFor(county.regionId, county.index, county.destinationId)?.id === site.id;
}

export { recordRampage, finishRewards, clearRewards, finaleBonus } from './rewards';

export { installExhibit } from '../world/exhibit';

// Level jumps and Next Level are synchronous and may select any original
// district within this region. Additional stops need only their own drawing.
export async function prepareCountyArt(regionId: string, destinationId?: string): Promise<void> {
  const ids = new Set<string>();
  if (destinationId) ids.add(destinationId);
  for (let index = 1; index <= COUNTIES_PER_REGION; index++) {
    const original = destinationFor(regionId, index);
    if (original?.planId) ids.add(original.id);
  }
  await Promise.all(Array.from(ids, prepareSiteArt));
}
