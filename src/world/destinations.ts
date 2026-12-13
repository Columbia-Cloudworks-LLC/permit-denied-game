import { hashSeed } from '../game/rng';
import { cityPlanFor } from './cityPlans';
import { PLACES } from './places';

export interface Destination {
  id: string;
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
  x: number, y: number, population: number, code: string, aliases: string[],
];

const reviewed = new Set<number>([4736260, 4893384]);

/** Gazetteer identity survives a rename or plan upgrade. The inaugural place in each
 * district inherits that district's layout and plan. Extra sites can own their own seeds. */
export const DESTINATIONS: readonly Destination[] = PLACES.map(([
  geoname, locality, regionId, index, longitude, latitude, x, y, population, localityType, aliases,
]): Destination => {
  const districtId = regionId + '#' + index;
  const plan = cityPlanFor(regionId, index);
  const name = plan?.name ?? locality;
  return {
    id: 'gn-' + geoname, regionId, country: regionId.startsWith('US-') ? 'US' : 'CA',
    name, aliases: locality === name ? aliases : [locality, ...aliases],
    index, districtId, longitude, latitude, point: [x, y], population: population || null,
    localityType, source: 'https://www.geonames.org/' + geoname + '/',
    seed: hashSeed(districtId), planId: plan?.id,
    status: plan ? 'authored' : 'generated',
    research: plan ? 'authored' : reviewed.has(geoname) ? 'reviewed' : 'indexed',
  };
});

const byDistrict = new Map(DESTINATIONS.map(site => [site.districtId, site]));
const byId = new Map(DESTINATIONS.map(site => [site.id, site]));

export function destinationFor(regionId: string, index: number): Destination | undefined {
  return byDistrict.get(regionId + '#' + index);
}

export function destinationById(id: string): Destination | undefined {
  return byId.get(id);
}
