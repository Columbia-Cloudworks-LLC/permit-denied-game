import { DESTINATIONS, destinationById, destinationFor, type Destination } from '../world/destinations';
import { regionById } from '../world/regions';
import { rememberStop, stops } from './lastStop';

export function recordVisit(region: string, index: number): void {
  const place = destinationFor(region, index);
  if (place) rememberStop(place);
}

export function recentPlaces(): Destination[] {
  return stops().map(s => destinationById(s.id)).filter((d): d is Destination => !!d);
}

const fold = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f'’ʻ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ').trim();
let index: { place: Destination; names: string[]; region: string }[] | undefined;

export function searchPlaces(input: string): Destination[] {
  const query = fold(input);
  index ??= DESTINATIONS.map(place => ({
    place, names: [place.name, ...place.aliases].map(fold),
    region: fold(regionById(place.regionId)!.name),
  }));
  const words = query.split(' ');
  const matches: Destination[][] = [[], [], [], []];
  for (const { place, names, region } of index) {
    const code = place.regionId.slice(3).toLowerCase();
    const text = [...names, region, code, fold(place.regionId)].join(' ');
    if (!words.every(word => text.includes(word))) continue;
    const rank = names.includes(query) ? 0 : code === query || region === query ? 1 :
      names.some(name => name.startsWith(query)) ? 2 : 3;
    matches[rank].push(place);
  }
  return matches.flat();
}
