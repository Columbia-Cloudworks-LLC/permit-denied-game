import { JORDAN_VALLEY } from './cityPlans/jordanValley';
import { HOUSTON } from './cityPlans/houston';
import { BRANSON } from './cityPlans/branson';
import { URANIUM_CITY } from './cityPlans/uraniumCity';
import { hashSeed } from '../game/rng';
import type { CityPlan } from './cityPlan';
import { cityPlanFor } from './cityPlans';
import { DULUTH } from './cityPlans/duluth';
import { ST_JOHNS } from './cityPlans/stJohns';
import { PITTSBURGH } from './cityPlans/pittsburgh';
import { BISBEE } from './cityPlans/bisbee';
import { NEW_ORLEANS } from './cityPlans/newOrleans';
import { VANCOUVER } from './cityPlans/vancouver';
import { OTTAWA } from './cityPlans/ottawa';
import { WASHINGTON_DC } from './cityPlans/washingtonDC';
import { PLACES } from './places';

export interface Destination {
  id: string;
  /** The legacy site for a district-only link or pre-expansion save. */
  primary: boolean;
  name: string;
  aliases: string[];
  regionId: string;
  country: 'US' | 'CA';
  index: number;
  districtId: string;
  longitude: number;
  latitude: number;
  point: [number, number];
  population: number | null;
  localityType: string;
  source: string;
  status: 'generated' | 'authored';
  research: 'indexed' | 'reviewed' | 'authored';
  planId?: string;
  seed: number;
}

export type PlaceRow = [
  geoname: number, name: string, regionId: string, index: number, lon: number, lat: number,
  x: number, y: number, population: number, code: string, aliases: string[], primary: boolean,
];

// Promotion to an authored plan never changes a published destination or its district.
const sitePlans: Readonly<Partial<Record<`gn-${number}`, CityPlan>>> = {
  'gn-4140963': WASHINGTON_DC,
  'gn-6094817': OTTAWA,
  'gn-5734089': JORDAN_VALLEY,
  'gn-4699066': HOUSTON,
  'gn-4378219': BRANSON,
  'gn-6172763': URANIUM_CITY,
  'gn-6173331': VANCOUVER,
  'gn-4335045': NEW_ORLEANS,
  'gn-5284905': BISBEE,
  'gn-5206379': PITTSBURGH,
  'gn-5024719': DULUTH,
  'gn-6324733': ST_JOHNS,
};

export function destinationPlan(site: Pick<Destination, 'primary' | 'id' | 'regionId' | 'index'>): CityPlan | undefined {
  const override = sitePlans[site.id as `gn-${number}`];
  return override ?? (site.primary ? cityPlanFor(site.regionId, site.index) : undefined);
}

const reviewed = new Set<number>([4736260]);

/** Gazetteer identity survives a rename or plan upgrade. The inaugural place in each
 * district inherits that district's layout and plan. Extra sites can own their own seeds. */
// The federal district does not occupy a county in either neighboring state.
const capital: PlaceRow = [4140963, 'Washington, D.C.', 'US-DC', 6, -77.03637, 38.89511,
  838.8, 632.3, 0, 'PPLC', ['Washington DC', 'D.C.', 'District of Columbia', 'Washington'], true];
export const DESTINATIONS: readonly Destination[] = [...PLACES, capital].map(([
  geoname, locality, regionId, index, longitude, latitude, x, y, population, localityType, aliases, primary,
]): Destination => {
  const districtId = regionId + '#' + index;
  const id = 'gn-' + geoname;
  const plan = destinationPlan({ id, regionId, index, primary });
  const name = plan?.name ?? locality;
  return {
    id, primary, regionId, country: regionId.startsWith('US-') ? 'US' : 'CA',
    name, aliases: locality === name ? aliases : [locality, ...aliases],
    index, districtId, longitude, latitude, point: [x, y], population: population || null,
    localityType, source: 'https://www.geonames.org/' + geoname + '/',
    seed: hashSeed(primary ? districtId : id), planId: plan?.id,
    status: plan ? 'authored' : 'generated',
    research: plan ? 'authored' : reviewed.has(geoname) ? 'reviewed' : 'indexed',
  };
});

const byDistrict = new Map(DESTINATIONS.filter(site => site.primary).map(site => [site.districtId, site]));
const byId = new Map(DESTINATIONS.map(site => [site.id, site]));

/** Never silently substitute a primary site for a stale, malformed or mismatched explicit ID. */
export function destinationFor(regionId: string, index: number, id?: string): Destination | undefined {
  if (id === undefined) return byDistrict.get(regionId + '#' + index);
  const site = byId.get(id);
  return site?.regionId === regionId && site.index === index ? site : undefined;
}

export function destinationById(id: string): Destination | undefined {
  return byId.get(id);
}
