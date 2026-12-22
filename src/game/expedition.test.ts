// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { AtlasView } from '../render/atlasView';
import { countyCardHtml, splashHtml, type CountyViewState } from '../render/overworldMap';
import { postcard } from '../render/postcard';
import { createAuthority } from '../sim/authority';
import { createTraffic, trafficConfigFor } from '../vehicle/traffic';
import { biomeById } from '../world/biomes';
import { climateById } from '../world/climate';
import { countyAt } from '../world/counties';
import { destinationById } from '../world/destinations';
import { validateTown } from '../world/districts';
import { heightAt, pickTerrain } from '../world/elevation';
import { worldToScreen } from '../world/iso';
import { regionById } from '../world/regions';
import { createTown, type Town } from '../world/town';
import { ArcadeRun } from './arcade';
import { authorityProfile } from './authority';
import { CAMPAIGN_LEVELS } from './campaign';
import { landmarkDemolitionStatus, retryCampaignLevel, startCampaign } from './campaignRun';
import { CountyProgress } from './countyProgress';
import { journal } from './journal';
import { placementForRules, prepareCountyArt, resolveCountyLink, validReplaySite } from './overworld';
import { parseSessionFromSearch } from './session';

// Published identities before authoring. District links and old district saves use the original ID.
const wave = [
  ['Duluth', 'gn-5024719', 'US-MN', 3, 222100760, 'gn-5024719', 85],
  ["St. John's", 'gn-6324733', 'CA-NL', 7, 2915739023, 'gn-6324733', 110],
  ['Pittsburgh', 'gn-5206379', 'US-PA', 4, 1264035182, 'gn-5202215', 115],
  ['Bisbee', 'gn-5284905', 'US-AZ', 4, 2834560075, 'gn-5288661', 100],
  ['Vancouver', 'gn-6173331', 'CA-BC', 7, 2433960896, 'gn-6174041', 95],
  ['New Orleans', 'gn-4335045', 'US-LA', 1, 3421653560, 'gn-4330172', 85],
] as const;

function link(search: string) {
  const rules = parseSessionFromSearch(search);
  resolveCountyLink(rules, search);
  return rules;
}

// Sample after dispatch, including the props and vehicles added by the response director.
function checkContact(town: Town, index: number) {
  const field = town.network.grade!;
  expect(field).toBe(town.terrain);
  town.traffic = createTraffic(town, trafficConfigFor(town));
  expect(town.traffic?.stats.seeded).toBeGreaterThan(0);
  town.authority = createAuthority(town, authorityProfile(index, { challenge: true }));
  let error = 0;
  const check = (x: number, y: number, z: number) => {
    error = Math.max(error, Math.abs(heightAt(field, x, y) - z));
  };
  for (const b of town.buildings) {
    for (const x of [b.x, b.x + b.w * b.cellSize]) {
      for (const y of [b.y, b.y + b.d * b.cellSize]) check(x, y, b.elev);
    }
  }
  for (const p of town.props) check(p.x + p.w / 2, p.y + p.d / 2, p.elev);
  for (const v of town.vehicles) check(v.x, v.y, v.elev);
  expect(error).toBeLessThan(1e-5);
  for (const n of town.network.nodes) {
    if (n.x <= field.ox || n.y <= field.oy || n.x >= field.ox + field.cols - 1 || n.y >= field.oy + field.rows - 1) continue;
    const at = worldToScreen(n.x, n.y, n.elev);
    expect(pickTerrain(field, at.x, at.y)?.z).toBeCloseTo(n.elev, 4);
  }
}

describe.each(wave)('%s', (name, id, regionId, index, seed, original, timeLimit) => {
  it('keeps links, retries, historical recordings and district saves distinct', () => {
    const primary = id === original;
    expect(destinationById(id)).toMatchObject({ name, regionId, index, seed, primary, status: 'authored' });
    const district = link('?region=' + regionId + '&county=' + index);
    expect(district.destinationId).toBe(original);
    const rules = link('?mode=challenge&destination=' + id + '&seed=8&weather=fog');
    expect(rules).toMatchObject({ destinationId: id, seed, weather: 'fog', level: CAMPAIGN_LEVELS[index - 1].id });
    const plan = placementForRules(rules)!.cityPlan!;
    expect(plan.name).toBe(name);
    expect(placementForRules(district)!.cityPlan === plan).toBe(primary);
    const campaign = retryCampaignLevel({ ...startCampaign(seed), levelIndex: index - 1,
      county: { regionId, index, destinationId: id, weather: 'fog', mapSeed: 91 } });
    expect(campaign.county).toMatchObject({ destinationId: id, weather: 'fog' });
    expect(validReplaySite({ rules, campaign })).toBe(true);
    delete campaign.county!.destinationId;
    expect(validReplaySite({ rules, campaign })).toBe(primary);
    delete rules.destinationId;
    expect(validReplaySite({ rules, campaign })).toBe(true);

    const key = regionId + '#' + index;
    const legacy = new CountyProgress({ getItem: () => JSON.stringify({ cleared: [key] }), setItem: () => {} });
    expect(legacy.visited(original)).toBe(true);
    expect(legacy.visited(id)).toBe(primary);
    const storage = new Map<string, string>();
    const store = { getItem: (k: string) => storage.get(k) ?? null, setItem: (k: string, value: string) => storage.set(k, value) };
    const progress = new CountyProgress(store);
    expect(progress.isUnlocked('sandbox', regionId, index)).toBe(true);
    if (index === 7) {
      expect(progress.markCleared(regionId, index, id)).toBeUndefined();
      for (let i = 1; i <= 6; i++) progress.markCleared(regionId, i);
    }
    expect(progress.markCleared(regionId, index, id)).toBe('first');
    const restored = new CountyProgress(store);
    expect(restored.visited(id)).toBe(true);
    expect(restored.visited(original)).toBe(primary);
    expect(restored.markCleared(regionId, index, original)).toBe('repeat');
    expect(new CountyProgress(store).clearedCount(regionId)).toBe(index === 7 ? 7 : 1);
  });

  it('shows the correct destination, favorite, photograph, objective and threat on dispatch', () => {
    const region = regionById(regionId)!;
    const level = countyAt(regionId, index, id)!.level;
    const response = authorityProfile(index);
    const progress = new CountyProgress();
    const view: CountyViewState = { kind: 'challenge', selected: index, destinationId: id, season: 'summer', weather: () => 'clear' };
    const card = document.createElement('div');
    new AtlasView(card);
    card.innerHTML = countyCardHtml(region, progress, view);
    const favorite = card.querySelector<HTMLButtonElement>('[data-favorite="' + id + '"]')!;
    favorite.click();
    expect(journal().favorites.has(id)).toBe(true);
    expect(favorite.getAttribute('aria-pressed')).toBe('true');
    favorite.click();
    expect(journal().favorites.has(id)).toBe(false);
    expect(card.querySelector('h3')?.textContent).toBe(name);
    expect(card.querySelector('.county-card')?.classList.contains('locked')).toBe(index === 7);
    expect(card.querySelector('figcaption')?.textContent).toBe('On location');
    const photo = postcard(destinationById(id)!);
    const print = card.querySelector('img')!;
    expect(print.getAttribute('src')).toBe(photo.src);
    print.dispatchEvent(new Event('error'));
    expect(print.getAttribute('src')).toBe('/atlas/prints/district-' + index + '.webp');
    expect(card.querySelector('figcaption')?.textContent).toBe('Sample layout');
    print.dispatchEvent(new Event('error'));
    expect(print.closest('button')?.disabled).toBe(true);
    expect(card.querySelector('.job-target')?.textContent).toContain(level.landmark.label);
    for (const value of [response.tierLabel, response.hq.label, 'Authored']) expect(card.textContent).toContain(value);
    if (name === 'Vancouver') {
      expect(region.capitol).toBe('Victoria');
      expect(countyAt(regionId, index)).toMatchObject({ shortName: 'Victoria', mapName: 'Victoria' });
      expect(card.querySelector('.dossier-status')?.textContent).not.toMatch(/capit[oa]l/i);
    }
    card.innerHTML = splashHtml(region, index, 'sandbox', 'summer', 'clear', id);
    expect(card.querySelector('h2')?.textContent).toBe(name);
  });

  it('retains all five original jobs, a single marked objective, command HQ, clock and cash goal', async () => {
    await prepareCountyArt(regionId, id);
    const rules = link('?mode=challenge&destination=' + id + '&season=summer&weather=clear');
    const level = countyAt(regionId, index, id)!.level;
    const { dollarTarget } = CAMPAIGN_LEVELS[index - 1];
    expect(level).toMatchObject({ index, dollarTarget, timeLimit });
    const town = createTown({ seed, district: rules.district, campaign: level, regional: placementForRules(rules),
      season: rules.season, weather: rules.weather, biome: biomeById(rules.biomeId), climate: climateById(rules.climateId) });
    expect(validateTown(town).issues).toEqual([]);
    const { targets } = landmarkDemolitionStatus(town.buildings, level);
    expect(targets).toHaveLength(1);
    expect(targets[0]).toMatchObject({ campaignLandmark: true, archetypeId: level.landmark.buildingId });
    const bases = town.buildings.filter(b => b.commandHq);
    expect(bases.map(b => b.archetypeId)).toEqual([authorityProfile(index).hq.buildingId]);
    expect(bases[0].regionalSignature).toBeUndefined();
    const run = new ArcadeRun(town, 'standard', id);
    expect(run.available).toEqual(expect.arrayContaining(['standard', 'wrecking', 'sweep', 'overtime', 'big']));
    expect(run.available).not.toContain('finale');
    for (const job of run.available) {
      run.select(job);
      expect(run.job).toBe(job);
      expect(run.timeLimit(timeLimit)).toBe(job === 'overtime' ? 65 : job === 'sweep' ? 220 : job === 'big' ? 110 : timeLimit);
      if (job !== 'standard') expect(run.target).toBeDefined();
    }
    checkContact(town, index);
    expect(town.placeGround).toBeTypeOf('function');
  });
});
