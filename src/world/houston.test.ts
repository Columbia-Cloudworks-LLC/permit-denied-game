import { missionTestTown } from './missionTestTown';
import { ParticlePool } from '../fx/particles';
import { SIM_DT } from '../game/constants';
import { applyCellDamage, stepStructures } from '../structure/building';
import { planSurfaceAt } from './cityPlan';
import { traversalAt } from './terrain';
import { expect, it } from 'vitest';
import { ArcadeRun } from '../game/arcade';
import { MapObjectives } from '../game/objectives';
import { countyAt, placementForRules, projectsForCity, resolveCountyLink } from '../game/overworld';
import { parseSessionFromSearch } from '../game/session';
import { biomeById } from './biomes';
import { climateById } from './climate';
import { publicStreetsReachable } from './roads';
import { validateTown } from './districts';
import { createTown } from './town';
import { HOUSTON } from './cityPlans/houston';

const id = 'gn-4699066';
function houston(mode: 'sandbox' | 'challenge') {
  const link = '?mode=' + mode + '&weather=clear&season=summer&destination=' + id;
  const rules = parseSessionFromSearch(link);
  resolveCountyLink(rules, link);
  const county = countyAt('US-TX', 6, id)!;
  expect(rules.biomeId).toBe('mixed-woodland');
  expect(rules.climateId).toBe('gulf-subtropical');
  const regional = placementForRules(rules);
  expect(regional?.cityPlan).toBe(HOUSTON);
  if (mode === 'challenge') return { town: missionTestTown(regional!.cityPlan!, rules.seed), county };
  const town = createTown({
    seed: rules.seed, district: rules.district, campaign: county.level, regional,
    season: rules.season, weather: rules.weather, biome: biomeById(rules.biomeId!), climate: climateById(rules.climateId!),
  });
  return { town, county };
}

it('connects the Loop, bayou crossings and both stadiums without replacing Austin', () => {
  expect(countyAt('US-TX', 6)?.shortName).toBe('Austin');
  const { town } = houston('sandbox');
  expect(town.buildings).toHaveLength(HOUSTON.fillCount + HOUSTON.landmarks.length + 1);
  expect(town.roadBridges?.[0].spans).toHaveLength(3);
  for (let y = 91; y <= 107; y++) expect(traversalAt(town.surface, 109, y)).toBe('open');
  expect(town.props.filter(p => p.assetId === 'pier-crane')).toHaveLength(3);
  const tanks = town.props.filter(p => p.assetId === 'harbor-fuel-tank');
  expect(tanks).toHaveLength(4);
  const surface = planSurfaceAt(HOUSTON);
  for (const p of town.props) {
    if (p.assetId !== 'pier-crane' && p.assetId !== 'harbor-fuel-tank') continue;
    for (const x of [p.x, p.x+p.w]) for (const y of [p.y, p.y+p.d]) {
      expect(surface(x,y), p.assetId).toBe('gravel');
    }
  }
  expect(validateTown(town).issues).toEqual([]);
  expect(publicStreetsReachable(town.network, town.spawnX, town.spawnY)).toBe(true);
  expect([town.spawnX, town.spawnY]).toEqual([9, 52]);
  for (const pin of HOUSTON.landmarks) {
    expect(town.buildings.some(b => b.archetypeId === pin.buildingId && b.x === pin.x && b.y === pin.y), pin.label).toBe(true);
  }
});

it('settles Houston preservation pay once, after all three projects in any order', () => {
  const { town, county } = houston('challenge');
  const mission = projectsForCity('houston', town)!;
  const arcade = new ArcadeRun(town, 'standard', id);
  const list = new MapObjectives(town, arcade, county.level, 'houston', undefined, mission);
  expect(arcade.title).toBe('Pending Further Study');
  expect(list.required.map(t => t.short)).toEqual(['Generator yard', '801 St. Joseph', 'Astrodome']);
  const particles = new ParticlePool();
  const clear = (key: string) => {
    const building = town.buildings.find(b => b.archetypeId === 'htx-' + key)!;
    for (const cell of building.cells) {
      if (cell.floor === 0) applyCellDamage(building, cell, 100000, 1, 0, particles, []);
    }
    for (let i = 0; i < 540; i++) stepStructures([building], SIM_DT, particles, []);
    expect(building.fullyDown, building.name).toBe(true);
    mission.step(1);
    return list.step(list.bonusPaid).cash;
  };
  expect(clear('flyover')).toBe(1700);
  expect(clear('hotel')).toBe(0);
  expect(clear('burger')).toBe(0);
  expect(clear('astrodome')).toBe(0);
  expect(list.ready).toBe(false);
  expect(clear('yard')).toBe(4100);
  expect(list.ready).toBe(true);
  expect(list.step(list.bonusPaid).cash).toBe(0);
});

it('keeps the three main waterways, Turning Basin and Hermann Park lake in place', () => {
  const surface = planSurfaceAt(HOUSTON);
  for (const [x,y] of [[109,98],[145,66],[192,91],[279,142],[313,180],[168,207],[109,194]]) {
    expect(surface(x,y), [x,y].join(',')).toBe('water');
  }
  for (const pin of HOUSTON.landmarks) expect(surface(pin.x,pin.y), pin.label).not.toBe('water');
});
