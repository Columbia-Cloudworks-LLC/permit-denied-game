import { campaignLevelById, districtTimeLimit } from '../game/campaign';
import { destinationFor } from './destinations';
import { planCards } from './planCards';
import { COUNTY_ARCHETYPES, regionalLandmark } from './regionalData';
import { regionById, type RegionDef } from './regions';

export { COUNTIES_PER_REGION, CAPITOL_COUNTY_INDEX } from './districtInfo';

/** A stop's printed objective, without its building packages and layout functions. */
export function countyAt(regionId: string, index: number, destinationId?: string) {
  const region = regionById(regionId);
  const site = destinationFor(regionId, index, destinationId);
  if (!region || !site) return undefined;
  const archetype = COUNTY_ARCHETYPES[index - 1]!;
  const plan = planCards[site.id];
  const base = campaignLevelById(archetype.levelId);
  return {
    regionId, index, destinationId: site.id, shortName: site.name, archetype,
    level: {
      timeLimit: plan?.timeLimit ?? districtTimeLimit(base, regionId),
      dollarTarget: plan?.dollarTarget ?? base.dollarTarget,
      landmark: plan ? { label: plan.landmark } : regionalLandmark(region, index) ?? base.landmark,
    },
  };
}

export type CountyDef = NonNullable<ReturnType<typeof countyAt>>;

export function regionCounties(region: RegionDef): CountyDef[] {
  if (region.kind === 'district') return [countyAt(region.id, 6)!];
  return COUNTY_ARCHETYPES.map(({ index }) => countyAt(region.id, index)!);
}
