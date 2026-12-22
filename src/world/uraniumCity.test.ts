import { expect, it } from 'vitest';
import { ArcadeRun } from '../game/arcade';
import { MapObjectives } from '../game/objectives';
import { availableTownValue } from '../game/campaignValue';
import { countyAt, placementForRules, resolveCountyLink } from '../game/overworld';
import { parseSessionFromSearch } from '../game/session';
import { biomeById } from './biomes';
import { climateById } from './climate';
import { publicStreetsReachable } from './roads';
import { validateTown } from './districts';
import { createTown } from './town';

it.each(['summer', 'winter'] as const)('keeps the Fredette crossing and local services accessible in %s', season => {
  const region = 'CA-SK', index = 1;
  const link = '?mode=challenge&weather=clear&season=' + season + '&destination=gn-6172763';
  const rules = parseSessionFromSearch(link);
  resolveCountyLink(rules, link);
  const county = countyAt(region, index)!;
  const town = createTown({
    seed: rules.seed, district: rules.district, campaign: county.level, regional: placementForRules(rules),
    season: rules.season, weather: rules.weather, biome: biomeById(rules.biomeId!), climate: climateById(rules.climateId!),
  });
  expect(town.seed).toBe(county.seed);
  expect(validateTown(town).issues).toEqual([]);
  expect(availableTownValue(town)).toBeGreaterThanOrEqual(county.level.dollarTarget);
  expect(town.buildings.find(b => b.campaignLandmark)?.archetypeId).toBe(county.level.landmark.buildingId);
  expect(rules.climateId).toBe('subarctic');
  expect(publicStreetsReachable(town.network, town.spawnX, town.spawnY)).toBe(true);
  const arcade = new ArcadeRun(town, 'standard', 'gn-6172763');
  for (const job of ['big', 'sweep'] as const) {
    arcade.select(job);
    expect(arcade.targets.some(b => b.cityLandmark)).toBe(false);
  }
  arcade.select('standard');
  const list = new MapObjectives(town, arcade, county.level, 'uranium-city');
  expect(list.required.map(t => t.short)).toEqual(['Permit office', 'Permanent Temporary Office', 'Salvage $3,000']);
  expect(list.required.some(t => t.target?.cityLandmark)).toBe(false);
  const bonus = list.extras.find(t => t.text.includes('Parkes'))!;
  list.step(3000);
  expect(bonus.done).toBe(false);
  for (const task of list.required) if (task.target) task.target.retired = true;
  const store = town.buildings.find(b => b.regionalSignature === 'Parkes General Store')!;
  if (season === 'winter') store.retired = true;
  list.step(3000);
  expect(list.ready).toBe(true);
  expect(bonus.done).toBe(season === 'summer');
});
