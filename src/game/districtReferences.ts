import { regionById } from '../world/regions';
import { destinationById } from '../world/destinations';
import type { CountyProgress } from './countyProgress';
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
    if (site) played.add(site.districtId);
  }
  return played;
}

/** Display only states the player has visited. Legacy clears are sufficient evidence of a visit. */
export function districtReferences(progress: Pick<CountyProgress, 'clearedCount'>, played = visitedCounties()) {
  const visited = new Set(Array.from(played, key => key.split('#')[0]));
  return zones.map(({ zone, states }) => {
    const [best] = states.map(({ id, name, postal }) => ({ id, name, postal, count: progress.clearedCount(id) }))
      .filter(s => s.count || visited.has(s.id))
      .sort((a, b) => b.count - a.count);
    const { name, postal, count } = best ?? { name: '', postal: '', count: 0 };
    const road = best ? name + (postal === 'CA' ? ' Street' : postal === 'OH' ? ' Drive' : ' Avenue') : '';
    return { zone, name, postal, count, road, verified: count === 7 };
  });
}
export type Reference = ReturnType<typeof districtReferences>[number];
