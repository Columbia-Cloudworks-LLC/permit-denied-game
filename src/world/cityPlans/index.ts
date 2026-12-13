import type { CityPlan } from '../cityPlan';
import { fitStudy, studies } from '../terrainStudies';
import { AUSTIN } from './austin';
import { CHICAGO } from './chicago';
import { HAWAII_COUNTIES } from './hawaii';
import { LAS_VEGAS } from './lasVegas';
import { MILWAUKEE } from './milwaukee';
import { NEW_YORK_CITY } from './newYorkCity';
import { OMAHA } from './omaha';
import { SEATTLE } from './seattle';

/** The Downtown county (County 6) is the one a city plan replaces. */
export const CITY_PLAN_COUNTY_INDEX = 6;

/**
 * Authored cities by region. To tailor a region's Downtown: write its plan here, add its landmark
 * packages under `landmarkData/`, and list its coordinates in `cityPlanSites.ts` so the state sheet
 * pins the county to the real place (then rebuild the atlas). See docs/city-plans.md.
 */
export const CITY_PLANS: Readonly<Record<string, CityPlan>> = {
  'US-CA': {
    ...studies.hollywood.plan,
    id: 'los-angeles',
    name: 'Los Angeles',
    fitTerrain: town => fitStudy(town, studies.hollywood),
  },
  'US-HI': HAWAII_COUNTIES[6]!,
  'US-IL': CHICAGO,
  'US-NE': OMAHA,
  'US-NV': LAS_VEGAS,
  'US-NY': NEW_YORK_CITY,
  'US-TX': AUSTIN,
  'US-WA': SEATTLE,
  'US-WI': MILWAUKEE,
};

/**
 * Regions that author more than their Downtown: a plan per county index, each played on that
 * county's own campaign level. The Downtown one is also listed in `CITY_PLANS`.
 */
export const COUNTY_PLANS: Readonly<Record<string, Readonly<Record<number, CityPlan>>>> = {
  'US-HI': HAWAII_COUNTIES,
};

export function cityPlanFor(regionId: string | undefined, countyIndex: number): CityPlan | undefined {
  if (!regionId) return undefined;
  return COUNTY_PLANS[regionId]?.[countyIndex] ?? (countyIndex === CITY_PLAN_COUNTY_INDEX ? CITY_PLANS[regionId] : undefined);
}

/** A plan that plays as a metropolis for the authority response: only a Downtown county's. */
export function metroPlanFor(regionId: string | undefined, countyIndex: number): boolean {
  return countyIndex === CITY_PLAN_COUNTY_INDEX && !!cityPlanFor(regionId, countyIndex);
}
