import { describe, expect, it } from 'vitest';
import { pumpVitestRpc } from '../sim/benchSupport';
import { CAMPAIGN_LEVELS, type CampaignLevelDef } from '../game/campaign';
import { landmarkDemolitionStatus, startCampaign } from '../game/campaignRun';
import { campaignFamily, evaluateCampaignComposition } from './campaignComposition';
import { generateCampaignLayout } from './campaignLayout';
import { createTown } from './town';
import { ARCHETYPES } from './archetypes';
import { expectPlayable, MODE_SEEDS } from './expectPlayable';

function expectLandmarkLayout(level: CampaignLevelDef, seed: number) {
  const a = generateCampaignLayout(level, seed);
  const b = generateCampaignLayout(level, seed);
  const biome = startCampaign(seed).biomeId;
  expect(a.biome.id, level.id).toBe(biome);
  expect(b.biome.id, level.id).toBe(biome);
  expect(a.buildings.map(building => `${building.archetypeId}:${building.x}:${building.y}`))
    .toEqual(b.buildings.map(building => `${building.archetypeId}:${building.x}:${building.y}`));
  const landmarks = a.buildings.filter(building => building.campaignLandmark);
  expect(landmarks, `${level.id} seed ${seed} landmark count`).toHaveLength(1);
  expect(landmarks[0]!.archetypeId).toBe(level.landmark.buildingId);
  const status = landmarkDemolitionStatus(a.buildings, level);
  expect(status.targets).toHaveLength(1);
  expect(status.ready).toBe(false);
  expect(status.progress).toBe(0);
  return a;
}

function expectSkyline(level: CampaignLevelDef, seed: number, a: ReturnType<typeof generateCampaignLayout>) {
  const { id } = level;
  // The level's count, plus its Command HQ.
  expect(a.buildings).toHaveLength(level.generation.buildingCount + 1);
  expect(a.buildings.filter(building => building.commandHq)).toHaveLength(1);
  const report = evaluateCampaignComposition(a.buildings, level, ARCHETYPES);
  expect(report.ok, `${id} seed ${seed}: ${report.issues.join('; ')}`).toBe(true);
  expect(report.ordinary).toBe(level.generation.buildingCount - 1);
  if (id === 'city-borough') {
    expect(report.byClass.skyscraper).toBe(0);
    const mid = a.buildings.filter(building => {
      if (building.campaignLandmark) return false;
      const floors = ARCHETYPES.find(entry => entry.id === building.archetypeId)?.floors ?? building.floors;
      return floors >= 2 && floors <= 8;
    }).length;
    expect(mid / report.ordinary).toBeGreaterThanOrEqual(0.65);
  } else {
    const fourPlus = a.buildings.filter(building => !building.campaignLandmark && (
      ARCHETYPES.find(entry => entry.id === building.archetypeId)?.floors ?? building.floors
    ) >= 4).length;
    expect(fourPlus / report.ordinary).toBeGreaterThanOrEqual(0.7);
    expect(report.byClass.skyscraper / report.ordinary).toBeGreaterThanOrEqual(0.22);
  }
  const families = new Set(a.buildings.filter(building => !building.campaignLandmark).map(building => {
    const def = ARCHETYPES.find(entry => entry.id === building.archetypeId)!;
    return campaignFamily(def);
  }));
  expect(families.size, `${id} seed ${seed} families`).toBeGreaterThanOrEqual(3);
}

// Run the raw generator twice for every unique input. The two mode seeds
// already have their full town checks on both OSes in campaignMaps.test.ts.
describe('campaign generation', () => {
  for (const level of CAMPAIGN_LEVELS) {
    const city = level.id === 'city-borough' || level.id === 'city-downtown';
    const seeds = [...MODE_SEEDS, 0x51a11, 1001];
    if (city) seeds.push(42, 2026, 7, 31415);
    it(`builds deterministic landmarks and reachable lots for ${level.id}`, async () => {
      for (const seed of seeds) {
        const layout = expectLandmarkLayout(level, seed);
        if (city) expectSkyline(level, seed, layout);
        if (!MODE_SEEDS.includes(seed)) {
          expectPlayable(createTown({ district: 'd30', seed, campaign: level }), level);
        }
        await pumpVitestRpc();
      }
    });
  }
});
