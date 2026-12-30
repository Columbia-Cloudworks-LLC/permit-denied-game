import { planConfluence } from './confluence';
import { estateDistrict } from './estateDistrict';
import { dressCounty } from './dressCounty';
// Regional landmark packages register themselves when this lazy chunk loads.
import './landmarkPack';
import { finishRegionalLayout } from './regionalBrands';
import { cityPlanFor } from './cityPlans';
import { destinationFor } from './destinations';
import { destinationPlan } from './destinationPlans';

import type { RegionFlavorId } from './regions';
import type { RegionalPlacement } from './regionalPlacement';
import { REGIONAL_FLAVORS, REGION_BOOSTS, brandsForRegion, countyArchetypeAt, regionalLandmark, type RegionRef } from './regionalData';
export * from './regionalData';

export function regionalPlacement(region: RegionRef | RegionFlavorId, countyIndex: number): RegionalPlacement {
  const flavor = REGIONAL_FLAVORS[typeof region === 'string' ? region : region.flavor];
  const placement: RegionalPlacement = {
    regionId: typeof region === "string" ? undefined : region.id,
    flavor, archetype: countyArchetypeAt(countyIndex),
    landmark: regionalLandmark(region, countyIndex),
    regionBoosts: typeof region === 'string' ? undefined : REGION_BOOSTS[region.id],
    cityPlan: typeof region === 'string' ? undefined : cityPlanFor(region.id, countyIndex),
    brands: brandsForRegion(region),
  };
  if (countyIndex === 7 && placement.regionId && !placement.cityPlan) {
    // A capitol can have a destination-specific plan (St. John's). Resolve
    // the primary just as countyAt does before fitting a shared estate.
    const primary = destinationFor(placement.regionId, countyIndex);
    placement.cityPlan = primary && destinationPlan(primary);
    if (!placement.cityPlan) placement.estate = estateDistrict(placement.regionId);
  }
  placement.dressTown = town => {
    if (!placement.cityPlan) placement.estate?.dress(town);
    dressCounty(town);
  };
  placement.confluence = planConfluence;
  placement.finish = (layout, seed) => finishRegionalLayout(placement, layout, seed);
  return placement;
}

export { MAX_SIGNATURES, regionalLevel, regionalWeight, SIGNATURE_BONUS, tagRegionalSignatures, type BrandSpec, type RegionalLandmark, type RegionalPlacement } from './regionalPlacement';
