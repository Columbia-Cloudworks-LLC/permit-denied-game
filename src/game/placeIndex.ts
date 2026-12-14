import { logVisit } from './journal';
import { DESTINATIONS, destinationById, destinationFor, type Destination } from '../world/destinations';
import { regionById } from '../world/regions';
import { rememberStop, stops } from './lastStop';

export function recordVisit(region: string, index: number, destinationId?: string): void {
  const place = destinationFor(region, index, destinationId);
  if (place) {
    logVisit(place.id);
    rememberStop(place);
  }
}

export function recentPlaces(): Destination[] {
  return stops().map(s => destinationById(s.id)).filter((d): d is Destination => !!d);
}

const fold = (s: string) => s.normalize('NFKD').replace(/[\u0300-\u036f'’ʻ]/g, '').toLowerCase()
  .replace(/[^a-z0-9]+/g, ' ').trim();

/** A shortcut in the index, kept outside the numbered stop list and its completion totals. */
export function matchesHome(input: string): boolean {
  const query = fold(input);
  return query === 'mx' || (query.length >= 3 && [
    'mexico', 'home', 'home yard', 'home sweet home', 'hometown', 'villa porvenir',
    'villa porvenir mexico', 'porvenir', 'casa', 'garage', 'heavy shop', 'yard',
  ].some(name => name.startsWith(query)));
}

let index: { place: Destination; names: string[]; region: string; code: string; text: string }[] | undefined;

export function searchPlaces(input: string): Destination[] {
  const query = fold(input);
  index ??= DESTINATIONS.map(place => {
    const names = [place.name, ...place.aliases].map(fold);
    const region = fold(regionById(place.regionId)!.name);
    const code = place.regionId.slice(3).toLowerCase();
    return { place, names, region, code, text: [...names, region, code, fold(place.regionId), fold(place.id)].join(' ') };
  });
  const words = query.split(' ');
  const suffix = words.at(-1)!;
  const regional = words.length > 1 && index.some(row => row.code === suffix);
  const local = words.slice(0, -1).join(' ');
  const matches: Destination[][] = [[], [], [], [], []];
  for (const { place, names, region, code, text } of index) {
    const exact = names.includes(query);
    if (!exact && regional && suffix !== code) continue;
    if (!words.every(word => text.includes(word))) continue;
    const rank = exact || (regional && names.includes(local)) ? 0 :
      code === query || region === query ? 1 :
      names.some(name => name.startsWith(query)) ? 2 :
      regional && names.some(name => name.startsWith(local)) ? 3 : 4;
    matches[rank].push(place);
  }
  return matches.flat();
}
