import { expect, it } from 'vitest';
import { hashSeed } from '../game/rng';
import { countyAt, countySeed } from './counties';
import { countyAt as countyCard } from './countyCards';
import { DESTINATIONS, destinationById, destinationFor } from './destinations';
import { destinationPlan } from './destinationPlans';
import { REGIONS } from './regions';

it('keeps an independent durable identity and the original campaign seed for every primary site', () => {
  const ids = new Set<string>();
  const positions = new Set<string>();
  for (const region of REGIONS) {
    for (let i = 1; i <= 7; i++) {
      const site = destinationFor(region.id, i)!;
      expect(site.districtId).toBe(region.id + '#' + i);
      expect(site.country).toBe(region.country);
      expect(site.seed).toBe(countySeed(region.id, i));
      expect(site.id).toMatch(/^gn-\d+$/);
      expect(destinationById(site.id)).toBe(site);
      expect(site.name.trim()).toBeTruthy();
      expect(site.longitude).toBeGreaterThan(-180);
      expect(site.longitude).toBeLessThan(-50);
      expect(site.latitude).toBeGreaterThan(18);
      expect(site.latitude).toBeLessThan(84);
      expect(site.point.every(Number.isFinite)).toBe(true);
      ids.add(site.id);
      positions.add(site.point.join());
    }
  }
  expect(ids.size).toBe(441);
  expect(positions.size).toBe(ids.size);
  expect(destinationById('absent')).toBeUndefined();
  expect(destinationFor('US-IL', 8)).toBeUndefined();
});

it('keeps the original authored plans on their GeoNames features and gives every plan one owner', () => {
  const authored = DESTINATIONS.filter(s => s.status === 'authored');
  expect(new Set(authored.map(s => s.planId)).size).toBe(authored.length);
  expect(authored.map(s => [s.id, s.planId])).toEqual(expect.arrayContaining([
    ['gn-5368361', 'los-angeles'],
    ['gn-5855600', 'hanalei'],
    ['gn-5847768', 'kalapana'],
    ['gn-5847411', 'kahului'],
    ['gn-5847486', 'kailua'],
    ['gn-5854380', 'waikiki'],
    ['gn-5856195', 'honolulu'],
    ['gn-5854788', 'honolulu-capitol'],
    ['gn-4887398', 'chicago'],
    ['gn-5074472', 'omaha'],
    ['gn-5506956', 'las-vegas'],
    ['gn-5128581', 'new-york-city'],
    ['gn-4671654', 'austin'],
    ['gn-4699066', 'houston'],
    ['gn-5809844', 'seattle'],
    ['gn-5263045', 'milwaukee'],
  ]));
  for (const site of DESTINATIONS) {
    const plan = destinationPlan(site);
    expect(site.status).toBe(plan ? 'authored' : 'generated');
    if (plan) expect(site.name).toBe(plan.name);
  }
  expect(destinationFor('US-TX', 7)!.id).toBe('gn-4736260');
  expect(destinationFor('US-IL', 2)!.name).toBe('Galena');
});

it('preserves the complete first-edition district-to-ID assignment independent of row order', () => {
  const original = DESTINATIONS.filter(site => site.primary && site.regionId !== 'US-DC');
  expect(original).toHaveLength(441);
  const manifest = original.map(site => site.districtId + '=' + site.id).sort();
  expect(hashSeed(manifest.join('|'))).toBe(1812284870);
});

it('resolves each optional site independently and rejects mismatched IDs instead of substituting', () => {
  const sizes = new Map<string, number>();
  const seeds = new Set<number>();
  const positions = new Set<string>();
  for (const site of DESTINATIONS) {
    const { id, regionId, index, districtId, seed, primary } = site;
    const district = destinationFor(regionId, index)!;
    expect(district.primary).toBe(true);
    expect(site === district).toBe(primary);
    expect(destinationById(id)).toBe(site);
    expect(destinationFor(regionId, index, id)).toBe(site);
    expect(destinationFor(regionId, index % 7 + 1, id)).toBeUndefined();
    expect(destinationFor('XX-XX', index, id)).toBeUndefined();
    expect(seed).toBe(hashSeed(primary ? districtId : id));
    const county = countyAt(regionId, index, id)!;
    expect(county.destinationId).toBe(id);
    const card = countyCard(regionId, index, id)!;
    expect(card.shortName).toBe(county.shortName);
    expect(card.level.landmark.label).toBe(county.level.landmark.label);
    expect(card.level.timeLimit).toBe(county.level.timeLimit);
    expect(card.level.dollarTarget).toBe(county.level.dollarTarget);
    expect(county.seed).toBe(seed);
    expect(county.shortName).toBe(site.name);
    sizes.set(districtId, (sizes.get(districtId) ?? 0) + 1);
    seeds.add(seed);
    positions.add(site.point.join());
  }
  expect(DESTINATIONS).toHaveLength(1001);
  expect(seeds.size).toBe(DESTINATIONS.length);
  expect(positions.size).toBe(DESTINATIONS.length);
  expect(sizes.size).toBe(442);
  expect(new Set(sizes.values())).toEqual(new Set([1, 2, 3]));
  expect(destinationFor('US-IL', 6, '')).toBeUndefined();
  expect(destinationFor('US-IL', 6, 'gn-0')).toBeUndefined();
  expect(destinationFor('US-IL', 6, 'gn-4883817')).toMatchObject({ name: 'Aurora', status: 'generated', planId: undefined });
  expect(destinationFor('US-IL', 6, 'gn-4898015')).toMatchObject({ name: 'Joliet', status: 'generated', planId: undefined });
  expect(destinationFor('US-IL', 6)?.planId).toBe('chicago');
});
