import { regionById } from '../world/regions';
import { destinationById } from '../world/destinations';
import type { CountyProgress } from './countyProgress';
import { OTTAWA_ID } from './nationalCapital';
import { journal } from './journal';

// Credit each state once, in its capital's standard zone, including split states.
// Alaska, Hawaii, the federal district and Canadian regions can't earn a stamp.
export const CAPITAL_ZONES = {
  Eastern: 'CT DE FL GA IN KY ME MD MA MI NH NJ NY NC OH PA RI SC VT VA WV',
  Central: 'AL AR IL IA KS LA MN MS MO NE ND OK SD TN TX WI',
  Mountain: 'AZ CO ID MT NM UT WY',
  Pacific: 'CA NV OR WA',
};
export type Zone = keyof typeof CAPITAL_ZONES;
const zones = (Object.keys(CAPITAL_ZONES) as Zone[]).map(zone => ({
  zone,
  states: CAPITAL_ZONES[zone].split(' ').map(code => regionById('US-' + code)!)
    .sort((a,b) => a.name.localeCompare(b.name, 'en')),
}));
const byState = new Map(zones.flatMap(({ zone, states }) => states.map(state => [state.id, zone] as const)));
export const capitalZone = (id: string) => byState.get(id);

/** Any stop played in a county lights its one marker, including secondary cities. */
export function visitedCounties(visits = journal().visits): Set<string> {
  const played = new Set<string>();
  for (const id of visits) {
    const site = destinationById(id);
    if (site && site.id !== OTTAWA_ID) played.add(site.districtId);
  }
  return played;
}

// Fixed campaign bands, independent of daylight saving or the clock on the device.
// Yukon earns Pacific credit. Iqaluit and St. John's place NU and NL in just one band each.
export const CANADA_ZONES = {
  Pacific: 'BC YT', Mountain: 'AB NT', Central: 'SK MB', Eastern: 'ON QC NU',
  Atlantic: 'NB NS PE', Newfoundland: 'NL',
};
export type CanadaZone = keyof typeof CANADA_ZONES;
const provinces = (Object.keys(CANADA_ZONES) as CanadaZone[]).map(zone => ({
  zone, states: CANADA_ZONES[zone].split(' ').map(code => regionById('CA-' + code)!)
    .sort((a,b) => a.name.localeCompare(b.name,'en')),
}));
const byProvince = new Map(provinces.flatMap(({ zone, states }) => states.map(s => [s.id, zone] as const)));
export const ottawaZone = (id: string) => byProvince.get(id);

export function ottawaReferences(progress: Pick<CountyProgress, 'clearedCount'>, played = visitedCounties()) {
  return leaders(provinces,progress,played);
}

/** Display only states the player has visited. Legacy clears are sufficient evidence of a visit. */
export function districtReferences(progress: Pick<CountyProgress, 'clearedCount'>, played = visitedCounties()) {
  return leaders(zones,progress,played);
}

function leaders<T extends Zone | CanadaZone>(groups: {zone:T;states: typeof zones[number]['states']}[], progress: Pick<CountyProgress, 'clearedCount'>, played: Set<string>) {
  const visited = new Set(Array.from(played, key => key.split('#')[0]));
  return groups.map(({ zone, states }) => {
    const [best] = states.map(({ id, name, postal }) => ({ id, name, postal, count: progress.clearedCount(id) }))
      .filter(s => s.count || visited.has(s.id))
      .sort((a, b) => b.count - a.count);
    const { name, postal, count } = best ?? { name: '', postal: '', count: 0 };
    const road = best?.id.startsWith('US-') ? name + (postal === 'CA' ? ' Street' : postal === 'OH' ? ' Drive' : ' Avenue') : '';
    return { zone, name, postal, count, road, verified: count === 7 };
  });
}
export type Reference = ReturnType<typeof districtReferences>[number];
