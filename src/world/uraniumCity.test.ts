import { ParticlePool } from '../fx/particles';
import { SIM_DT } from '../game/constants';
import { applyCellDamage, stepStructures } from '../structure/building';
import { expect, it } from 'vitest';
import { ArcadeRun } from '../game/arcade';
import { MapObjectives } from '../game/objectives';
import { availableTownValue } from '../game/campaignValue';
import { countyAt, placementForRules, projectsForCity, resolveCountyLink } from '../game/overworld';
import { parseSessionFromSearch } from '../game/session';
import { biomeById } from './biomes';
import { climateById } from './climate';
import { publicStreetsReachable } from './roads';
import { validateTown } from './districts';
import { createTown } from './town';

it.each(['summer', 'winter'] as const)('keeps the Fredette crossing and local services accessible in %s', season => {
  const region = 'CA-SK', index = 1;
  const link = '?mode=challenge&weather=clear&season=' + season + '&destination=gn-6172763';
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
  expect(rules.climateId).toBe('subarctic');
  expect(publicStreetsReachable(town.network, town.spawnX, town.spawnY)).toBe(true);
  const arcade = new ArcadeRun(town, 'standard', 'gn-6172763');
  for (const job of ['big', 'sweep'] as const) {
    arcade.select(job);
    expect(arcade.targets.some(b => b.cityLandmark)).toBe(false);
  }
  arcade.select('standard');
  const mission = projectsForCity('uranium-city', town)!;
  const list = new MapObjectives(town, arcade, county.level, 'uranium-city', undefined, mission);
  expect(arcade.title).toBe('The Three-Year Warranty');
  expect(list.required.map(t => t.short)).toEqual(['CANDU High', 'Art & wood shop', 'Both gyms']);
  const step = () => {
    mission.step(1);
    return list.step(list.bonusPaid).cash;
  };
  const parts = mission.projects.flatMap(job => job.parts.map(p => p.building));
  const [main, art, shop, gym1, gym2] = parts;
  expect(parts).toHaveLength(5);
  const particles = new ParticlePool();
  const knockDown = (b: typeof main) => {
    for (const c of b.cells) if (!c.floor) applyCellDamage(b, c, 100000, 1, 0, particles, []);
    for (let i = 0; i < 480; i++) stepStructures([b], SIM_DT, particles, []);
    expect(b.fullyDown, b.name).toBe(true);
  };
  expect(step()).toBe(0);
  const sign = main.facadeDetails[0];
  if (season === 'summer') {
    mission.step(2, {x: 180, y: 100});
    mission.step(3, {x: 180, y: 100});
    expect(mission.notices.filter(n => n.startsWith('LORADO'))).toHaveLength(1);
    const support = main.grid[sign.floor][sign.gx][sign.gy]!;
    applyCellDamage(main, support, 100000, 1, 0, particles, []);
    for (let i=0; i<90; i++) stepStructures([main], SIM_DT, particles, []);
    expect(step()).toBe(1000);
  }
  knockDown(gym2);
  knockDown(art);
  expect(step()).toBe(0);
  expect(list.next?.target).toBe(main);
  knockDown(main);
  expect(step()).toBe(0);
  expect(list.next?.target).toBe(shop);
  knockDown(shop);
  step();
  expect(list.next?.target).toBe(gym1);
  expect(list.ready).toBe(false);
  if (season === 'winter') {
    town.buildings.find(b => b.regionalSignature === 'Parkes General Store')!.cells[0].hp--;
  }
  // The usual 90% demolition threshold must not finish a warranty job.
  for (const c of gym1.cells.slice(1)) c.state = 'gone';
  step();
  expect(list.ready).toBe(false);
  for (const c of gym1.cells.slice(1)) c.state = 'intact';
  knockDown(gym1);
  expect(step()).toBe(2000 + (season === 'summer' ? 1500 + 1250 : 0));
  expect(list.ready).toBe(true);
  expect(step()).toBe(0);
});
