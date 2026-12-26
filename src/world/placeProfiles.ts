import { storesFor } from './bulkSites';
import { archetypeById } from './archetypes';
import { communityBuildings } from './communityBuildings';
import { townGrowth } from './townGrowth';
import { destinationPlan, type Destination } from './destinations';
import { countyClimate } from './regionClimate';
import { regionById } from './regions';
import type { RegionalPlacement } from './regionalPlacement';

/** A theme biases the campaign's eligible building pool. These are interpretations,
 * not claims about an individual town's economy, road grid or waterfront. */
type Theme = readonly [name: string, weights: Readonly<Record<string, number>>];
const themes = {
  prairie: ['Prairie', { 'grain-elevator': 3, 'feed-store': 3, 'farm-equipment-shed': 3, 'gable-barn': 2 }],
  lakes: ['Lakes & works', { 'freight-transfer-depot': 3, 'steel-warehouse': 2, 'side-by-side-duplex': 3 }],
  brick: ['Brick & rail', { 'rowhouse-unit': 3, 'printing-works': 3, 'textile-mill': 3, 'sawtooth-factory': 2 }],
  atlantic: ['Atlantic', { cottage: 4, 'contractor-workshop': 3, 'freight-transfer-depot': 2, 'corner-shop': 3 }],
  roadside: ['Roadside', { 'roadside-diner': 3, 'porch-house': 3, 'poultry-house': 2 }],
  desert: ['Desert', { 'service-station-canopy': 3, 'motel-room-block': 4, 'self-storage-row': 2 }],
  highland: ['High country', { ranch: 3, 'stable-block': 3, 'hardware-store': 3, 'motel-room-block': 3 }],
  pacific: ['Pacific', { 'garden-center-shop': 3, 'campus-office': 4, 'orchard-packing-shed': 2, 'strip-retail-block': 3 }],
  timber: ['Northern forest', { cottage: 4, 'contractor-workshop': 3, 'hardware-store': 2, warehouse: 2 }],
} satisfies Record<string, Theme>;

function themeFor(site: Destination): keyof typeof themes {
  const landscape = countyClimate(site.regionId, site.index).landscape;
  if (['CA-NL', 'CA-NS', 'CA-PE', 'CA-NB'].includes(site.regionId)) return 'atlantic';
  if (site.regionId === 'US-PA') return 'brick';
  if (landscape === 'desert' || landscape === 'canyonlands') return 'desert';
  if (landscape === 'alpine') return 'highland';
  if (landscape === 'boreal' || site.latitude >= 60) return 'timber';
  return ({
    'grain-belt': 'prairie', 'great-lakes-works': 'lakes', 'northeast-rowhouse': 'brick',
    'southern-roadside': 'roadside', 'southwest-plaza': 'desert', 'mountain-west': 'highland',
    pacific: 'pacific', 'northern-timber': 'timber',
  } as const)[regionById(site.regionId)!.flavor];
}

const bands = {
  rural: ['crossroads', 0.65, 4, { cottage: 4, ranch: 3, 'farmhouse-rear-wing': 3, 'manufactured-home': 2 }],
  local: ['main street', 0.85, 2, { 'corner-shop': 3, storefront: 3, 'bakery-walkup': 3, 'auto-repair-shop': 2 }],
  urban: ['city blocks', 1, 0, { 'stepped-apartments': 3, 'walkup-block': 4, 'hotel-podium': 3, 'plaza-office-tower': 2 }],
  unknown: ['district', 1, 1, {}],
} as const;

export function profileFor(site: Destination) {
  const key = themeFor(site);
  const size = site.population === null ? 'unknown' : site.population < 2500 ? 'rural' : site.population < 50000 ? 'local' : 'urban';
  const [suffix, traffic, blockExtra, boosts] = bands[size];
  const [prefix, regional] = themes[key];
  if (site.primary || site.planId) {
    // The original seeds consume the exact same random sequence as the first atlas.
    return { id: site.planId ?? 'original-' + site.index, label: site.planId ? 'Authored' : 'Original district', traffic: 1, blockExtra: 0, boosts: {} };
  }
  return { id: key + '-' + size, label: prefix + ' · ' + suffix, traffic, blockExtra, boosts: { ...regional, ...boosts } };
}

/** The regional factory returns a fresh placement. Its finishing pass closes over this
 * object, so update that same object and keep the shared tables immutable. */
export function applyProfile(placement: RegionalPlacement, site: Destination): RegionalPlacement {
  placement.cityPlan = destinationPlan(site);
  // The Fredette and Main Street businesses have their own signage.
  if (site.planId === 'ottawa' || site.planId === 'washington-dc' || site.planId === 'uranium-city' || site.planId === 'jordan-valley') placement.brands = [];
  // The seventh district uses the fixed governor's estate. Authored plans own their counts.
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
