import { expect, it } from 'vitest';
import { communityBuildings, mosques, synagogues } from './communityBuildings';
import { DESTINATIONS } from './destinations';
import { applyProfile } from './placeProfiles';
import { regionalPlacement } from './regionalCatalog';
import { regionById } from './regions';

const towns = DESTINATIONS.filter(site => !site.planId && site.index !== 7);

it('keeps all 80 designs available without repeating a design in one town', () => {
  const variants = new Set<string>();
  for (const site of towns) {
    const ids = communityBuildings(site).map(b => b.id);
    expect(ids.filter(id => ['grocer-supercenter', 'grocer-club'].includes(id)).length).toBeLessThanOrEqual(1);
    expect(new Set(ids).size).toBe(ids.length);
    expect(communityBuildings(site).map(b => b.id)).toEqual(ids);
    for (const id of ids) variants.add(id);
    for (const [family, cities] of [['mosque', mosques], ['synagogue', synagogues]] as const) {
      expect(ids.filter(id => id.startsWith(family + '-'))).toEqual(
        cities[site.id] ? [family + '-' + cities[site.id]] : [],
      );
    }
  }
  for (const [family, count] of Object.entries({church: 20, library: 20, grocer: 20, mosque: 10, synagogue: 10})) {
    expect([...variants].filter(id => id.startsWith(family + '-'))).toHaveLength(count);
  }
});

it('requires independent city evidence even across namesakes and regional neighbors', () => {
  function families(name: string, region: string) {
    const site = towns.find(s => s.name === name && s.regionId === region)!;
    return communityBuildings(site).map(b => b.id.split('-')[0]).filter(k => k === 'synagogue' || k === 'mosque');
  }
  expect(families('Buffalo', 'US-NY')).toEqual(['mosque', 'synagogue']);
  expect(families('Buffalo', 'US-WY')).toEqual([]);
  expect(families('Aurora', 'US-IL')).toEqual(['mosque']);
  expect(families('Savannah', 'US-GA')).toEqual(['synagogue']);
  expect(families('Marion', 'US-IL')).toEqual([]);
});

it('reserves room for both kinds of potato storage in generated Idaho towns', () => {
  const sites = towns.filter(site => site.regionId === 'US-ID');
  expect(sites.length).toBeGreaterThan(0);
  for (const site of sites) {
    const placement = applyProfile(regionalPlacement(regionById(site.regionId)!, site.index), site);
    const ids = placement.growth!.community.map(def => def.id);
    expect(ids).toContain('grain-elevator');
    expect(ids).toContain('orchard-packing-shed');
  }
});
