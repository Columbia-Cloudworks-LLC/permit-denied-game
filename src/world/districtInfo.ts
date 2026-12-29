import { hashSeed } from '../game/rng';
import { countyClimate } from './regionClimate';
import { rollWeatherCondition, type SeasonId, type WeatherConditionId } from './season';

export const CITY_PLAN_COUNTY_INDEX = 6;
export const COUNTIES_PER_REGION = 7;
export const CAPITOL_COUNTY_INDEX = 7;

export function countyId(regionId: string, index: number): string {
  return `${regionId}#${index}`;
}

export function countySeed(regionId: string, index: number): number {
  return hashSeed(countyId(regionId, index));
}

/** Map-load weather roll: the map seed changes each time the overworld opens; the season never does. */
export function countyWeather(mapSeed: number, season: SeasonId, regionId: string, index: number, destinationId?: string): WeatherConditionId {
  return rollWeatherCondition(season, (mapSeed ^ countySeed(regionId, index)) >>> 0, countyClimate(regionId, index, destinationId));
}
