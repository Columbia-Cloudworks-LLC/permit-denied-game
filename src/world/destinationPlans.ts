import type { Destination } from './destinations';
import type { CityPlan } from './cityPlan';
import { cityPlanFor } from './cityPlans';

// Promotion to an authored plan never changes a published destination or its district.
const sources: Record<string, () => Promise<CityPlan>> = {
  'gn-4140963': () => import('./cityPlans/washingtonDC').then(m => m.WASHINGTON_DC),
  'gn-6094817': () => import('./cityPlans/ottawa').then(m => m.OTTAWA),
  'gn-5734089': () => import('./cityPlans/jordanValley').then(m => m.JORDAN_VALLEY),
  'gn-4699066': () => import('./cityPlans/houston').then(m => m.HOUSTON),
  'gn-4378219': () => import('./cityPlans/branson').then(m => m.BRANSON),
  'gn-4854529': () => import('./cityPlans/dubuque').then(m => m.DUBUQUE),
  'gn-6172763': () => import('./cityPlans/uraniumCity').then(m => m.URANIUM_CITY),
  'gn-6173331': () => import('./cityPlans/vancouver').then(m => m.VANCOUVER),
  'gn-4335045': () => import('./cityPlans/newOrleans').then(m => m.NEW_ORLEANS),
  'gn-5284905': () => import('./cityPlans/bisbee').then(m => m.BISBEE),
  'gn-5206379': () => import('./cityPlans/pittsburgh').then(m => m.PITTSBURGH),
  'gn-5024719': () => import('./cityPlans/duluth').then(m => m.DULUTH),
  'gn-6324733': () => import('./cityPlans/stJohns').then(m => m.ST_JOHNS),
};
const sitePlans = new Map<string, CityPlan>();

export async function prepareDestinationPlan(id: string): Promise<void> {
  if (Object.hasOwn(sources, id) && !sitePlans.has(id)) sitePlans.set(id, await sources[id]());
}

if (typeof window === 'undefined' || import.meta.env.MODE === 'test') await Promise.all(Object.keys(sources).map(prepareDestinationPlan));

export function destinationPlan(site: Pick<Destination, 'primary' | 'id' | 'regionId' | 'index'>): CityPlan | undefined {
  const override = sitePlans.get(site.id);
  if (!override && Object.hasOwn(sources, site.id)) throw new Error('Load destination plan before entering ' + site.id);
  return override ?? (site.primary ? cityPlanFor(site.regionId, site.index) : undefined);
}
