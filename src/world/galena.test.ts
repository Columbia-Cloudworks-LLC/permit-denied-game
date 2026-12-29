import { expect, it } from 'vitest';
import { regionalLevel } from './regionalPlacement';
import { placementForRules } from '../game/overworld';
import { regionById } from './regions';
import { countyAt, countyEnvironment } from './counties';
import { climateById } from './climate';
import { biomeById } from './biomes';
import { GALENA } from './cityPlans/galena';
import { createTown } from './town';
import { validateTown } from './districts';
import { publicStreetsReachable } from './roads';
import { destinationFor } from './destinations';
import { destinationPlan } from './destinationPlans';

it('plays the river valley in Galena from either the atlas or the original Illinois district link', () => {
  const region = regionById('US-IL')!;
  const county = countyAt(region.id, 2)!;
  const environment = countyEnvironment(region, 2);
  const regional = placementForRules({ regionId: region.id, countyIndex: 2, kind: 'challenge' })!;
  expect(regional.cityPlan).toBe(GALENA);
  expect(county.destinationId).toBe('gn-4893384');
  expect(destinationFor(region.id, 2)).toMatchObject({ status: 'authored', research: 'authored', planId: GALENA.id });
  expect(placementForRules({ regionId: region.id, countyIndex: 2, destinationId: 'gn-4907959' })?.cityPlan).toBeUndefined();
  expect(placementForRules({ regionId: region.id, countyIndex: 2, kind: 'sandbox', destinationId: 'gn-4893384' })?.cityPlan).toBe(GALENA);
  const town = createTown({
    district: 'd30', seed: county.seed, season: 'summer', regional,
    campaign: regionalLevel(county.level, regional),
    climate: climateById(environment.climateId), biome: biomeById(environment.biomeId),
  });
  expect(validateTown(town).issues).toEqual([]);
  expect(town.buildings).toHaveLength(202);
  expect(town.batchOverview).toBe(true);
  expect(town.buildings.filter(b => b.campaignLandmark)).toHaveLength(1);
  expect(town.buildings.filter(b => b.commandHq)).toHaveLength(1);
  expect(town.roadBridges).toHaveLength(2);
  expect(publicStreetsReachable(town.network, town.spawnX, town.spawnY)).toBe(true);
  expect(town.network.nodes.filter(n => n.gateway)).toHaveLength(7);
  expect(destinationPlan(destinationFor(region.id, 2)!)).toBe(GALENA);
  expect(county.level.generation.buildingCount).toBe(GALENA.fillCount + 1);
}, 30000);
