import { storesFor } from './bulkSites';
import { archetypeById } from './archetypes';
import { communityBuildings } from './communityBuildings';
import { townGrowth } from './townGrowth';
import type { Destination } from './destinations';
import { destinationPlan } from './destinationPlans';
import type { RegionalPlacement } from './regionalPlacement';

import { profileFor } from './placeTypes';
export { profileFor } from './placeTypes';

/** The regional factory returns a fresh placement. Its finishing pass closes over this
 * object, so update that same object and keep the shared tables immutable. */
export function applyProfile(placement: RegionalPlacement, site: Destination): RegionalPlacement {
  placement.cityPlan = destinationPlan(site);
  // Authored stops such as Vancouver and Ottawa own their entire site.
  if (placement.cityPlan) placement.estate = undefined;
  // The Fredette and Main Street businesses have their own signage.
  if (site.planId === 'ottawa' || site.planId === 'washington-dc' || site.planId === 'uranium-city' || site.planId === 'jordan-valley') placement.brands = [];
  // The seventh district sizes its communities from the state survey. Authored plans own their counts.
  const population = site.population ?? 10000;
  placement.growth = placement.cityPlan || site.index === 7 ? undefined
    : townGrowth(200 + (population >= 50000 ? 24 : population >= 2500 ? 12 : 0) + (site.seed >>> 0) % 9, communityBuildings(site));
  // Large agricultural footprints seldom fit the random street stock.
  // Let the parcel fitter reserve two storage lots in Idaho towns.
  if (site.regionId === 'US-ID' && placement.growth) {
    placement.growth.community.push(archetypeById('grain-elevator'), archetypeById('orchard-packing-shed'));
  }
  if (placement.growth) {
    for (const id of storesFor(site)) {
      const lots = placement.growth.community;
      if (!lots.some(a => a.id === id)) lots.push(archetypeById(id));
    }
  }
  if (site.primary || site.planId) return placement;
  const profile = profileFor(site);
  placement.trafficScale = profile.traffic;
  placement.blockExtra = profile.blockExtra;
  placement.regionBoosts = { ...placement.regionBoosts, ...profile.boosts };
  return placement;
}
