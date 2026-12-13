import { expect, it } from 'vitest';
import { availableTownValue } from '../game/campaignValue';
import { countyAt, placementForRules, resolveCountyLink } from '../game/overworld';
import { parseSessionFromSearch } from '../game/session';
import { biomeById } from './biomes';
import { climateById } from './climate';
import { validateTown } from './districts';
import { createTown } from './town';

function build(region: string, index: number) {
  const link = '?mode=challenge&weather=clear&season=summer&region=' + region + '&county=' + index;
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
  return town;
}

it('fills the spare frontage deterministically including the authority building', () => {
  const lots = () => build('US-MD', 4).buildings.map(b => [b.x, b.y, b.archetypeId]);
  const original = lots();
  expect(original).toHaveLength(29);
  expect(lots()).toEqual(original);
}, 30000);

it('keeps the Chicago landmarks on their authored coordinates and detects a parcel extended into traffic', () => {
  const town = build('US-IL', 6);
  const tower = town.buildings.find(b => b.archetypeId === 'hancock-taper-tower')!;
  expect([tower.x, tower.y]).toEqual([100.4, 12]);
  const lot = town.lots.find(l => l.id === tower.lotId)!;
  lot.boundary = [{ x: 99, y: 10 }, { x: 115, y: 10 }, { x: 115, y: 27 }, { x: 99, y: 27 }];
  expect(validateTown(town).issues).toContainEqual({ code: 'parcel-road', detail: lot.id + ' occupies a road corridor' });
}, 30000);
