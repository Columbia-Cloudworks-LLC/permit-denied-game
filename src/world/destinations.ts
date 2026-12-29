import { hashSeed } from '../game/rng';
import { placeRows } from './placeRows';
import { planCards } from './planCards';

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

const reviewed = new Set<number>([4736260]);

/** Gazetteer identity survives a rename or plan upgrade. The inaugural place in each
 * district inherits that district's layout and plan. Extra sites can own their own seeds. */
export const DESTINATIONS: readonly Destination[] = placeRows.map(([
  geoname, locality, regionId, index, longitude, latitude, x, y, population, localityType, aliases, primary,
]): Destination => {
  const districtId = regionId + '#' + index;
  const id = 'gn-' + geoname;
  const plan = planCards[id];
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
