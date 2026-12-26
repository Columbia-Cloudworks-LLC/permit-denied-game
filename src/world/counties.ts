import { destinationFor, destinationPlan, type Destination } from './destinations';
import { campaignLevelById, type CampaignLevelDef } from '../game/campaign';
import { hashSeed } from '../game/rng';
import { COUNTY_ARCHETYPES, REGIONAL_FLAVORS, regionalLandmark, type CountyArchetype } from './regionalCatalog';
import { profileFor } from './placeProfiles';
import { regionalLevel } from './regionalPlacement';
import { regionById, REGIONS, type RegionDef } from './regions';
import { cityPlanFor } from './cityPlans';
import { countyBiome as climateCountyBiome, countyClimate } from './regionClimate';
import { rollWeatherCondition, type SeasonId, type WeatherConditionId } from './season';

export const COUNTIES_PER_REGION = 7;
export const CAPITOL_COUNTY_INDEX = 7;

export interface CountyDef {
  destinationId: string;
  /** Stable key, e.g. `US-IL#3`. */
  id: string;
  regionId: string;
  index: number;
  name: string;
  /** HUD-length name: the capitol drops its landmark suffix. */
  shortName: string;
  /** Button-length name on the region's own map: `Highway County`, or the capitol city. */
  mapName: string;
  archetype: CountyArchetype;
  level: CampaignLevelDef;
  /** Original district seed or the selected sibling’s independent layout seed. */
  seed: number;
}

export function countyId(regionId: string, index: number): string {
  return `${regionId}#${index}`;
}

export function countySeed(regionId: string, index: number): number {
  return hashSeed(countyId(regionId, index));
}

const COUNTY_NAMES: Readonly<Record<CountyArchetype['id'], string>> = {
  rural: 'Farmstead County',
  roadside: 'Highway County',
  industrial: 'Works County',
  suburban: 'Suburban County',
  'main-street': 'Main Street County',
  downtown: 'Downtown County',
  capitol: 'Capitol District',
};

/** The capitol is named for what stands in it: the Governor's Mansion, or the region's statehouse. */
export function countyName(region: RegionDef, archetype: CountyArchetype): string {
  const city = cityPlanFor(region.id, archetype.index)?.name;
  if (city) return city;
  if (archetype.id === 'capitol') return `${region.capitol} Capitol District — ${countyLevel(region, archetype).landmark.label}`;
  return `${region.name} ${COUNTY_NAMES[archetype.id]}`;
}

/** The county's level as it plays: the base level with the region's landmark, when it overrides the civic one. */
export function countyLevel(region: RegionDef, archetype: CountyArchetype): CampaignLevelDef {
  return regionalLevel(campaignLevelById(archetype.levelId), {
    landmark: regionalLandmark(region, archetype.index),
    cityPlan: cityPlanFor(region.id, archetype.index),
  });
}

const definitions = new Map<string, CountyDef>();

/** A district supplies the objective. The selected place supplies its layout and plan. */
function definition(region: RegionDef, site: Destination): CountyDef {
  const existing = definitions.get(site.id);
  if (existing) return existing;
  const archetype = COUNTY_ARCHETYPES[site.index - 1]!;
  const plan = destinationPlan(site);
  const level = regionalLevel(campaignLevelById(archetype.levelId), {
    landmark: regionalLandmark(region, site.index), cityPlan: plan,
    blockExtra: site.primary ? 0 : profileFor(site).blockExtra,
  });
  const result = {
    id: site.districtId, destinationId: site.id, regionId: region.id, index: site.index,
    name: plan?.name ?? (site.primary ? countyName(region, archetype) : site.name),
    shortName: site.name,
    mapName: region.kind === 'district' || !site.primary ? site.name : archetype.id === 'capitol' ? region.capitol : plan?.name ?? COUNTY_NAMES[archetype.id],
    archetype, level, seed: site.seed,
  };
  definitions.set(site.id, result);
  return result;
}

/** The seven original stops remain the district defaults. */
export function regionCounties(region: RegionDef): CountyDef[] {
  if (region.kind === 'district') return [definition(region, destinationFor(region.id, 6)!)];
  return COUNTY_ARCHETYPES.map(({index}) => definition(region, destinationFor(region.id, index)!));
}

export function countyAt(regionId: string, index: number, destinationId?: string): CountyDef | undefined {
  const region = regionById(regionId);
  const site = destinationFor(regionId, index, destinationId);
  return region && site ? definition(region, site) : undefined;
}

export function allCounties(): CountyDef[] {
  return REGIONS.flatMap(regionCounties);
}

/** Map-load weather roll: the map seed changes each time the overworld opens; the season never does. */
export function countyWeather(mapSeed: number, season: SeasonId, regionId: string, index: number, destinationId?: string): WeatherConditionId {
  return rollWeatherCondition(season, (mapSeed ^ countySeed(regionId, index)) >>> 0, countyClimate(regionId, index, destinationId));
}

/** The county's biome and climate zone: what its ground, sky and buildings are generated for. */
export function countyEnvironment(region: RegionDef, index: number, destinationId?: string) {
  return {
    biomeId: climateCountyBiome(region.id, index, REGIONAL_FLAVORS[region.flavor].biome, destinationId),
    climateId: countyClimate(region.id, index, destinationId).id,
  };
}
