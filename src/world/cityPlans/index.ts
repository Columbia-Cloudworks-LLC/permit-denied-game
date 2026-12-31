import type { CityPlan } from '../cityPlan';
import { CITY_PLAN_COUNTY_INDEX } from '../districtInfo';
export { CITY_PLAN_COUNTY_INDEX } from '../districtInfo';

// Load a region's original stops together. Level jumps within it are synchronous.
const metros: Record<string, () => Promise<CityPlan>> = {
  'US-CA': () => import('./losAngeles').then(m => m.LOS_ANGELES),
  'US-IL': () => import('./chicago').then(m => m.CHICAGO),
  'US-NE': () => import('./omaha').then(m => m.OMAHA),
  'US-NV': () => import('./lasVegas').then(m => m.LAS_VEGAS),
  'US-NY': () => import('./newYorkCity').then(m => m.NEW_YORK_CITY),
  'US-TX': () => import('./austin').then(m => m.AUSTIN),
  'US-WA': () => import('./seattle').then(m => m.SEATTLE),
  'US-WI': () => import('./milwaukee').then(m => m.MILWAUKEE),
};
const districts: Record<string, () => Promise<Readonly<Record<number, CityPlan>>>> = {
  'US-HI': () => import('./hawaii').then(m => m.HAWAII_COUNTIES),
  'US-IL': () => import('./galena').then(m => ({ 2: m.GALENA })),
};

const downtown: Record<string, CityPlan> = {};
const counties: Record<string, Readonly<Record<number, CityPlan>>> = {};
export const CITY_PLANS: Readonly<typeof downtown> = downtown;
export const COUNTY_PLANS: Readonly<typeof counties> = counties;

export async function prepareDistrictPlans(regionId: string): Promise<void> {
  const metro = Object.hasOwn(metros, regionId) && metros[regionId];
  const district = Object.hasOwn(districts, regionId) && districts[regionId];
  const [center, stops] = await Promise.all([
    metro && !downtown[regionId] ? metro() : undefined,
    district && !counties[regionId] ? district() : undefined,
  ]);
  if (stops) counties[regionId] = stops;
  const plan = center ?? stops?.[CITY_PLAN_COUNTY_INDEX];
  if (plan) downtown[regionId] = plan;
}

// Catalog generation and server tools enumerate every plan in a synchronous pass.
if (typeof window === 'undefined' || import.meta.env.MODE === 'test') {
  await Promise.all([...new Set([...Object.keys(metros), ...Object.keys(districts)])].map(prepareDistrictPlans));
}

export function cityPlanFor(regionId: string | undefined, countyIndex: number): CityPlan | undefined {
  if (!regionId) return undefined;
  if ((Object.hasOwn(districts, regionId) && !counties[regionId]) ||
      (countyIndex === CITY_PLAN_COUNTY_INDEX && Object.hasOwn(metros, regionId) && !downtown[regionId])) {
    throw new Error('Load district plans before entering ' + regionId);
  }
  return COUNTY_PLANS[regionId]?.[countyIndex] ?? (countyIndex === CITY_PLAN_COUNTY_INDEX ? CITY_PLANS[regionId] : undefined);
}

/** A plan that plays as a metropolis for the authority response: only a Downtown county's. */
export function metroPlanFor(regionId: string | undefined, countyIndex: number): boolean {
  return countyIndex === CITY_PLAN_COUNTY_INDEX && !!cityPlanFor(regionId, countyIndex);
}
