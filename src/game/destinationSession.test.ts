import { describe, expect, it } from 'vitest';
import { destinationById, destinationFor, DESTINATIONS } from '../world/destinations';
import { countyAt } from '../world/counties';
import { profileFor } from '../world/placeProfiles';
import { placementForRules, resolveCountyLink, validReplaySite } from './overworld';
import { parseSessionFromSearch, startsAtTitle } from './session';
import { startCampaign, retryCampaignLevel } from './campaignRun';
import { CountyProgress, type ProgressStore } from './countyProgress';

const aurora = 'gn-4883817', chicago = 'gn-4887398', joliet = 'gn-4898015';
const link = (search: string) => {
  const rules = parseSessionFromSearch(search);
  resolveCountyLink(rules, search);
  return rules;
};

describe('destination setup', () => {
  it('keeps a separate encounter roll on both district and exact destination links', () => {
    for (const mode of ['sandbox', 'challenge']) {
      expect(link('?mode=' + mode + '&destination=' + aurora + '&mapSeed=0').mapSeed).toBe(0);
      expect(link('?mode=' + mode + '&region=US-IL&county=6&mapSeed=4294967295').mapSeed).toBe(0xffffffff);
    }
    for (const invalid of ['', 'x', '-7', '1.5', '4294967296']) {
      expect(link('?destination=' + aurora + '&mapSeed=' + invalid).mapSeed).toBeUndefined();
    }
    expect(link('?destination=unknown&mapSeed=15').mapSeed).toBeUndefined();
  });

  it('resolves exact, original and rerolled links and disallows cross-district IDs', () => {
    expect(startsAtTitle('?destination=' + aurora)).toBe(false);
    expect(link('?region=US-IL&county=6').destinationId).toBe(chicago);
    expect(link('?mode=sandbox&destination=' + aurora + '&seed=8')).toMatchObject({ seed: 8, destinationId: aurora });
    expect(link('?mode=challenge&destination=' + aurora + '&level=county&seed=8')).toMatchObject({
      level: 'city-downtown', regionId: 'US-IL', countyIndex: 6, seed: destinationById(aurora)!.seed,
    });
    for (const search of ['?region=US-TX&destination=' + aurora, '?county=1&destination=' + aurora,
      '?region=US-IL&county=6&destination=unknown', '?home=1&destination=' + aurora]) {
      expect(link(search).regionId).toBeUndefined();
      expect(link(search).destinationId).toBeUndefined();
    }
  });

  it('keeps exact site and plan ownership consistent across every campaign and sandbox link', () => {
    for (const site of DESTINATIONS) {
      const rules = link('?mode=challenge&destination=' + site.id);
      const placement = placementForRules(rules)!;
      const free = link('?mode=sandbox&destination=' + site.id);
      const county = countyAt(site.regionId, site.index, site.id)!;
      expect([rules.seed, free.seed, rules.level, free.level]).toEqual([site.seed, site.seed, county.level.id, county.level.id]);
      expect(placement.cityPlan?.id).toBe(site.planId);
      expect(placementForRules(free)!.cityPlan?.id).toBe(site.planId);
      expect(placement.trafficScale ?? 1).toBe(profileFor(site).traffic);
    }
    expect(placementForRules(link('?destination=' + aurora))!.cityPlan).toBeUndefined();
    expect(placementForRules(link('?destination=' + chicago))!.cityPlan?.id).toBe('chicago');
  });

  it('preserves replay identity and weather on retry and accepts old recordings', () => {
    const rules = link('?mode=challenge&destination=' + aurora);
    const run = startCampaign(rules.seed);
    run.levelIndex = 5;
    run.county = { regionId: 'US-IL', index: 6, destinationId: aurora, weather: 'fog', mapSeed: 23 };
    const campaign = retryCampaignLevel(run);
    expect(campaign.county).toEqual(run.county);
    expect(validReplaySite({ rules, campaign })).toBe(true);
    expect(validReplaySite({ rules: { ...rules, destinationId: joliet }, campaign })).toBe(false);
    delete campaign.county!.destinationId;
    expect(validReplaySite({ rules, campaign })).toBe(false);
    delete rules.destinationId;
    expect(validReplaySite({ rules, campaign })).toBe(true);
  });
});

function storeWith(value: object) {
  let raw = JSON.stringify(value);
  const store: ProgressStore = { getItem: () => raw, setItem: (_, next) => { raw = next; } };
  return store;
}

describe('district progression with optional stops', () => {
  it('credits only the selected settlement while six distinct districts unlock the capital', () => {
    const store = storeWith({ cleared: [], places: [] });
    const progress = new CountyProgress(store);
    progress.markCleared('US-IL', 7);
    progress.markCleared('US-IL', 4, aurora);
    progress.markCleared('US-IL', 6, aurora);
    progress.markCleared('US-IL', 6, joliet);
    const restored = new CountyProgress(store);
    expect(restored.clearedCount('US-IL')).toBe(1);
    expect(restored.visited(chicago)).toBe(false);
    expect(restored.visited(aurora)).toBe(true);
    expect(restored.visited(joliet)).toBe(true);
    for (let index = 1; index <= 4; index++) restored.markCleared('US-IL', index);
    expect(restored.isUnlocked('challenge', 'US-IL', 7)).toBe(false);
    restored.markCleared('US-IL', 5);
    expect(restored.isUnlocked('challenge', 'US-IL', 7)).toBe(true);
  });

  it('repairs partial first-edition records in both directions', () => {
    const progress = new CountyProgress(storeWith({ cleared: ['US-IL#2'], places: [chicago] }));
    expect(progress.visited(destinationFor('US-IL', 2)!.id)).toBe(true);
    expect(progress.isCleared('US-IL', 6)).toBe(true);
    expect(progress.visited(aurora)).toBe(false);
  });

  it('never overwrites unread progress and persists pending clears after recovery', () => {
    const saved = storeWith({ cleared: ['US-IL#1'] });
    let blocked = true, full = true;
    const progress = new CountyProgress({
      getItem: key => { if (blocked) throw Error('unreadable'); return saved.getItem(key); },
      setItem: (key, next) => { if (full) throw Error('quota'); saved.setItem(key, next); },
    });
    progress.markCleared('US-IL', 6, aurora);
    blocked = false;
    progress.markCleared('US-IL', 3);
    expect(new CountyProgress(saved).clearedCount('US-IL')).toBe(1);
    full = false;
    progress.markCleared('US-IL', 6, joliet);
    const recovered = new CountyProgress(saved);
    expect(recovered.clearedCount('US-IL')).toBe(3);
    expect(recovered.visited(aurora)).toBe(true);
    expect(recovered.visited(joliet)).toBe(true);
    expect(recovered.visited(chicago)).toBe(false);
  });
});
