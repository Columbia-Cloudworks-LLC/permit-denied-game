import { expect, it } from 'vitest';
import { authorityProfile } from '../game/authority';
import { CAMPAIGN_LEVELS, campaignLevelById, type CampaignLevelDef } from '../game/campaign';
import { startCampaign } from '../game/campaignRun';
import { parseSessionFromSearch } from '../game/session';
import { generationLevel } from '../game/sessionTransition';
import { edgeExitNodes } from './edgeRoads';
import { findRoadRoute, indexNetwork } from './roads';
import { createTown, type Town } from './town';
import { pumpVitestRpc } from '../sim/benchSupport';
import { lotAllowsAgriculture } from './lotUse';
import { campaignEligible } from './campaignPlacement';
import { ARCHETYPES } from './archetypes';
import { getAsset } from './catalog';
import { expectPlayable, MODE_SEEDS } from './expectPlayable';

/** Tall downtown housing on seed 19 never sits on a farm lot or carries a field. */
function expectDowntownTowersOffFarmland(town: Town): void {
  for (const id of ['apartment-tower', 'laundry-lofts'] as const) {
    for (const building of town.buildings.filter((entry) => entry.archetypeId === id)) {
      const lot = town.lots.find((entry) => entry.id === building.lotId);
      expect(lotAllowsAgriculture(lot!.identity), `${id} ${lot?.id}`).toBe(false);
      expect(town.features.some((feature) => feature.kind === 'field' && feature.lotId === lot!.id)).toBe(false);
    }
  }
}

function expectEligible(town: Town, level: CampaignLevelDef) {
  for (const building of town.buildings) {
    const def = ARCHETYPES.find(a => a.id === building.archetypeId);
    expect(def, building.archetypeId).toBeTruthy();
    expect(
      campaignEligible(def!.campaign, level.id, { landmark: !!building.campaignLandmark || !!def!.campaign?.landmarkOnly }),
      `${building.archetypeId} on ${level.id}`,
    ).toBe(true);
  }
  for (const prop of town.props) {
    expect(campaignEligible(getAsset(prop.assetId).campaign, level.id), prop.assetId).toBe(true);
  }
}

function expectClusteredStreets(town: Town, id: string) {
  const pad = 16;
  // Edge roads run out to the map boundary on purpose so traffic can enter and leave.
  const exits = new Set(edgeExitNodes(town.network, town).map(n => n.id));
  const far = town.network.segments.filter((seg) => {
    if (seg.roadClass === 'driveway' || seg.roadClass === 'ramp') return false;
    if (exits.has(seg.startId) || exits.has(seg.endId)) return false;
    return [0, 0.25, 0.5, 0.75, 1].every((t) => {
      const i = Math.min(seg.points.length - 1, Math.round(t * (seg.points.length - 1)));
      const p = seg.points[i]!;
      return town.lots.every((lot) => {
        const dx = Math.max(lot.x - p.x, 0, p.x - lot.x - lot.w);
        const dy = Math.max(lot.y - p.y, 0, p.y - lot.y - lot.d);
        return dx * dx + dy * dy > pad * pad;
      });
    });
  });
  expect(far.length, `${id} unused outer roads`).toBeLessThanOrEqual(1);
  const bMinX = Math.min(...town.buildings.map((building) => building.x));
  const bMinY = Math.min(...town.buildings.map((building) => building.y));
  const bMaxX = Math.max(...town.buildings.map((building) => building.x + building.w * building.cellSize));
  const bMaxY = Math.max(...town.buildings.map((building) => building.y + building.d * building.cellSize));
  const inner = town.network.nodes.filter((node) => !exits.has(node.id));
  const rMinX = Math.min(...inner.map((node) => node.x));
  const rMinY = Math.min(...inner.map((node) => node.y));
  const rMaxX = Math.max(...inner.map((node) => node.x));
  const rMaxY = Math.max(...inner.map((node) => node.y));
  expect(rMinX, id).toBeGreaterThan(bMinX - 40);
  expect(rMinY, id).toBeGreaterThan(bMinY - 40);
  expect(rMaxX, id).toBeLessThan(bMaxX + 40);
  expect(rMaxY, id).toBeLessThan(bMaxY + 40);
}

/** Lanes that leave the town through an exit node, and lanes that enter from one. */
function exitLanes(town: Town) {
  const idx = indexNetwork(town.network);
  const exits = edgeExitNodes(town.network, town);
  const inbound: string[] = [], outbound: string[] = [];
  for (const n of exits) {
    const seg = idx.segmentById.get(n.segmentIds[0]!)!;
    for (const id of seg.laneIds) {
      const lane = idx.laneById.get(id)!;
      const arrivesAtExit = (seg.endId === n.id) === (lane.dir === 1);
      (arrivesAtExit ? outbound : inbound).push(id);
    }
  }
  return { exits, inbound, outbound };
}

function checkExits(town: Town, level: CampaignLevelDef) {
  const { exits, inbound, outbound } = exitLanes(town);
  expect(exits.length, level.id).toBeGreaterThanOrEqual(2);
  for (const start of inbound) {
    expect(outbound.some(end => findRoadRoute(town.network, start, end)), `${level.id} ${start}`).toBe(true);
  }
}

function headquarters(town: Town, index: number) {
  const hqs = town.buildings.filter(b => b.commandHq);
  expect(hqs.map(b => b.archetypeId), `county ${index}`).toEqual([authorityProfile(index).hq.buildingId]);
  expect(hqs[0]!.campaignLandmark).toBeFalsy();
  expect(town.buildings.filter(b => b.campaignLandmark)).toHaveLength(1);
  return [hqs[0]!.x, hqs[0]!.y, hqs[0]!.archetypeId];
}

const geometry = (town: Town) => town.buildings.map(b => [b.archetypeId, b.x, b.y]);

// Generate each mode independently, then reuse the same pristine map for
// every survey. Only density measurements survive the current level.
it.each(MODE_SEEDS)('reproduces every campaign map in both modes for seed %i', async seed => {
  const footprints = [];
  for (const level of CAMPAIGN_LEVELS) {
    const sandbox = parseSessionFromSearch(`?mode=sandbox&level=${level.id}&seed=${seed}`);
    const challenge = parseSessionFromSearch(`?mode=challenge&level=${level.id}&seed=${seed}`);
    const run = startCampaign(seed);
    run.levelIndex = level.index - 1;
    const definition = generationLevel(challenge, run);
    expect(definition).toBe(campaignLevelById(level.id));
    const a = createTown({ district: 'd30', seed: sandbox.seed, campaign: generationLevel(sandbox, null) });
    const b = createTown({ district: 'd30', seed: challenge.seed, campaign: definition });
    expect(a.biome.id, level.id).toBe(run.biomeId);
    expect(b.biome.id, level.id).toBe(run.biomeId);
    expect(geometry(b), level.id).toEqual(geometry(a));
    expect(a.lots.length).toBeGreaterThan(0);
    expect(b.lots.length).toBeGreaterThan(0);
    expect(headquarters(a, level.index)).toEqual(headquarters(b, level.index));
    checkExits(a, level);
    expectPlayable(a, level);
    if (seed === 19) {
      expectEligible(a, level);
      if (level.id === 'city-downtown') expectDowntownTowersOffFarmland(a);
      if (level.id === 'city-borough' || level.id === 'city-downtown') expectClusteredStreets(a, level.id);
      if (level.index <= 6) footprints.push(footprint(a, level.id));
    }
    await pumpVitestRpc();
  }
  if (seed === 19) {
    for (let i = 1; i < footprints.length; i++) {
      expect(footprints[i]!.count, `${footprints[i]!.id} count`).toBeGreaterThanOrEqual(footprints[i - 1]!.count);
    }
    expect(footprints[0]!.coverage).toBeLessThan(footprints[5]!.coverage);
    expect(footprints[0]!.setback).toBeGreaterThan(footprints[5]!.setback);
  }
});

function footprint(town: Town, id: string) {
  const area = Math.max(1, (town.maxX - town.minX) * (town.maxY - town.minY));
  const covered = town.buildings.reduce((sum, building) => sum + building.w * building.d * building.cellSize * building.cellSize, 0);
  return { id, count: town.buildings.length, coverage: covered / area, setback: town.lots[0]?.setbacks.side ?? 0 };
}
