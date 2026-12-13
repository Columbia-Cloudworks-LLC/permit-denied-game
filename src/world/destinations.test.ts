import { expect, it } from 'vitest';
import { cityPlanFor } from './cityPlans';
import { countySeed } from './counties';
import { DESTINATIONS, destinationById, destinationFor } from './destinations';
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

it('links every authored plan to the appropriate GeoNames feature, including the Honolulu cluster', () => {
  const authored = DESTINATIONS.filter(s => s.status === 'authored');
  expect(authored.map(s => [s.id, s.planId])).toEqual([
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
    ['gn-5809844', 'seattle'],
    ['gn-5263045', 'milwaukee'],
  ]);
  for (const site of DESTINATIONS) {
    const plan = cityPlanFor(site.regionId, site.index);
    expect(site.status).toBe(plan ? 'authored' : 'generated');
    if (plan) expect(site.name).toBe(plan.name);
  }
  expect(destinationFor('US-TX', 7)!.id).toBe('gn-4736260');
  expect(destinationFor('US-IL', 2)!.name).toBe('Galena');
});
