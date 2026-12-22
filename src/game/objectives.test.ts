import { expect, it } from 'vitest';
import type { Building } from '../structure/types';
import type { Town } from '../world/town';
import type { ArcadeRun } from './arcade';
import { CAMPAIGN_LEVELS } from './campaign';
import { ChicagoMission } from './chicagoMission';
import { MapObjectives } from './objectives';

function building(archetypeId: string, campaignLandmark = false) {
  return { archetypeId, campaignLandmark, kind: 'shop', floors: 1, roofs: [], floorTiles: [],
    cells: Array.from({length: 10}, () => ({state: 'intact'})) } as unknown as Building;
}
function setup(properties: Building[]) {
  const town = { buildings: properties } as Town;
  const arcade = { properties, job: 'standard', available: ['chain'], targets: [],
    bestStreak: 0, chains: 0, structures: 0 } as unknown as ArcadeRun;
  return { town, arcade };
}
function clear(site: Building) {
  for (const cell of site.cells) cell.state = 'gone';
}

it('reserves the permit branch for a suitable commercial building', () => {
  const office = building('storefront');
  const {town, arcade} = setup([building('church-modern'), building('neighborhood-clinic'),
    building('fire-station'), office]);
  expect(new MapObjectives(town, arcade, CAMPAIGN_LEVELS[5]).next?.target).toBe(office);
});

it('uses the first administrative wing on the Augusta estate', () => {
  const wing = building('mansion-admin-wing');
  const {town, arcade} = setup([building('pump-house'), wing, building('mansion-admin-wing')]);
  Object.assign(arcade, {destinationId: 'gn-4957003'});
  expect(new MapObjectives(town, arcade, CAMPAIGN_LEVELS[6]).next?.target).toBe(wing);
});

it('guides the capitol run past Washington Place before the permit wing', () => {
  const office = building('mansion-admin-wing');
  const house = building('washington-place', true);
  const {town, arcade} = setup([office, house]);
  town.authority = {waveT: 4} as NonNullable<Town['authority']>;
  const list = new MapObjectives(town, arcade, CAMPAIGN_LEVELS[6], 'honolulu-capitol');
  expect(list.next?.target).toBe(house);
  clear(house);
  list.step(0);
  expect(list.next?.target).toBe(office);
  expect(list.next?.reward).toBe('18s dispatch delay');
});

it.each(CAMPAIGN_LEVELS)('requires all $name tasks and remembers early collapses', level => {
  const landmark = building(level.landmark.buildingId, true);
  const office = building('shop');
  const {town, arcade} = setup([landmark, office]);
  const list = new MapObjectives(town, arcade, level);
  expect(list.next?.target).toBe(office);
  clear(landmark);
  list.step(level.dollarTarget);
  expect(list.required.map(t => t.done)).toEqual([false, true, true]);
  expect(list.ready).toBe(false);
  clear(office);
  office.cells[0].state = 'falling';
  list.step(level.dollarTarget);
  expect(list.ready).toBe(false);
  clear(office);
  list.step(level.dollarTarget);
  expect(list.ready).toBe(true);
  expect(list.extras.every(t => !t.done)).toBe(true);
});

it('awards a streak and domino once without buying the required salvage', () => {
  const landmark = building('township-hall', true);
  const {town, arcade} = setup([landmark]);
  const level = CAMPAIGN_LEVELS[2];
  const list = new MapObjectives(town, arcade, level);
  Object.assign(arcade, {bestStreak: 10, chains: 1});
  clear(landmark);
  expect(list.step(level.dollarTarget - 1)).toEqual({cash: 1000, seconds: 12});
  expect(list.step(level.dollarTarget + 999)).toEqual({cash: 0, seconds: 0});
  expect(list.ready).toBe(false);
  list.step(level.dollarTarget + 1000);
  expect(list.ready).toBe(true);
});

it('keeps Chicago open after three towers until the permit office falls', () => {
  const office = building('shop');
  const sites = ['river-mart','willis-bundle-tower','hancock-taper-tower'].map(id => building(id));
  sites.forEach(b => b.cityLandmark = true);
  const {town, arcade} = setup([...sites,office]);
  const chicago = new ChicagoMission(town.buildings);
  const list = new MapObjectives(town, arcade, CAMPAIGN_LEVELS[5], 'chicago', chicago);
  sites.forEach(clear);
  chicago.step(1, undefined);
  list.step(0);
  expect(list.ready).toBe(false);
  expect(list.next?.text).toContain('Chicago Department of Buildings');
  clear(office);
  list.step(0);
  expect(list.ready).toBe(true);
});

it('delays the next wave once when the permit office falls', () => {
  const office = building('shop');
  const {town, arcade} = setup([office, building('village-hall', true)]);
  town.authority = {waveT: 4} as NonNullable<Town['authority']>;
  const list = new MapObjectives(town, arcade, CAMPAIGN_LEVELS[1]);
  list.step(0);
  expect(town.authority.waveT).toBe(4);
  clear(office);
  list.step(0);
  list.step(0);
  expect(town.authority.waveT).toBe(22);
  expect(list.ready).toBe(false);
});
