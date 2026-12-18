import { expect, it } from 'vitest';
import { availableTownValue } from '../game/campaignValue';
import { countyAt, placementForRules, resolveCountyLink } from '../game/overworld';
import { parseSessionFromSearch } from '../game/session';
import { biomeById } from './biomes';
import { climateById } from './climate';
import { DESTINATIONS } from './destinations';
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

it('sizes every generated stop independently of its siblings, leaving plans and estates intact', () => {
  for (const site of DESTINATIONS) {
    const place = placementForRules({ regionId: site.regionId, countyIndex: site.index, destinationId: site.id })!;
    if (site.planId || site.index === 7) {
      expect(place.cityPlan?.id).toBe(site.planId);
      expect(place.growth?.total).toBeUndefined();
    } else {
      expect(place.cityPlan).toBeUndefined();
      expect(place.growth?.total).toBeGreaterThanOrEqual(200);
      expect(place.growth?.total).toBeLessThanOrEqual(250);
    }
  }
});

it('fills neighborhoods deterministically including the authority building', () => {
  const lots = () => {
    const town = build('US-MD', 4);
    expect(town.batchOverview).toBe(true);
    expect(town.sceneryLimit).toBe(town.buildings.length * 4);
    expect(town.buildings.filter(b => b.commandHq)).toHaveLength(1);
    expect(town.buildings.every(b => b.cells.length && b.lotId)).toBe(true);
    expect(town.lots.filter(l => l.identity === 'residence').length).toBeGreaterThan(80);
    expect(new Set(town.lots.map(l => l.frontage.segmentId)).size).toBeGreaterThan(60);
    return town.buildings.map(b => [b.x, b.y, b.archetypeId]);
  };
  const original = lots();
  expect(original.length).toBeGreaterThanOrEqual(200);
  expect(new Set(original.map(([x, y]) => x + ',' + y)).size).toBe(original.length);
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

it('fits all five community families on real streets in the Cleveland district', () => {
  const town = build('US-OH', 6);
  for (const family of ['church', 'grocer', 'library', 'mosque', 'synagogue']) {
    const sites = town.buildings.filter(b => b.archetypeId.startsWith(family + '-'));
    expect(sites.length, family).toBeGreaterThan(0);
    for (const b of sites) {
      expect(b.cells.length).toBeGreaterThan(0);
      expect(b.roofs.length).toBeGreaterThan(0);
      expect(town.lots.find(l => l.id === b.lotId)?.drivewayId).toBeTruthy();
      expect(b.campaignLandmark || b.commandHq).toBeFalsy();
    }
  }
});
