import { missionTestTown } from './missionTestTown';
import { viaduct } from './cityPlans/viaduct';
import { ReflectingPool, POOL } from '../sim/reflectingPool';
import type { WorldEvent } from '../structure/types';
import { EncoreWorld } from '../fx/encoreWorld';
import { createDozer } from '../vehicle/dozer';
import { dressSite, prepareSiteArt } from './cityPlans/siteArt';
import { ParticlePool } from '../fx/particles';
import { METRES_PER_UNIT, districtSurvey, envelope } from './cityPlans/districtScale';
import { Graphics } from 'pixi.js';
import { ISO_W, DOZER, SIM_DT, FLOOR_Z } from '../game/constants';
import { applyCellDamage, stepStructures } from '../structure/building';
import { buildPlanStreets, planSurfaceAt } from './cityPlan';
import { CountyProgress } from '../game/countyProgress';
import { CAPITAL_ZONES } from '../game/districtReferences';
import { WashingtonMission } from '../game/washingtonMission';
import { expect, it } from 'vitest';
import { ArcadeRun } from '../game/arcade';
import { MapObjectives } from '../game/objectives';
import { countyAt, placementForRules, projectsForCity, resolveCountyLink } from '../game/overworld';
import { parseSessionFromSearch } from '../game/session';
import { biomeById } from './biomes';
import { climateById } from './climate';
import { publicStreetsReachable, RoadBuilder } from './roads';
import { validateTown } from './districts';
import { createTown } from './town';
import { districtScene } from './cityPlans/districtScene';
import { WASHINGTON_DC } from './cityPlans/washingtonDC';

it('wades the full reflecting pool and scores only the submerged blade path', () => {
  const p = new ReflectingPool(),
    d = createDozer(204, 386, Math.PI / 2);
  d.vy = 7;
  const notes: WorldEvent[] = [];
  for (let i = 0; i < 35; i++) {
    const y = d.y;
    d.y += 0.1;
    p.step(d, SIM_DT, d.x, y, notes);
  }
  expect(p.wakes.length).toBeGreaterThan(0);
  expect(notes.filter((e) => e.yardCue === 'splash')).toHaveLength(1);
  expect(p.scars.size).toBe(0);
  d.bladeDown = true;
  d.bladeLanded = true;
  for (let i = 0; i < 50; i++) {
    const y = d.y;
    d.y += 0.1;
    p.step(d, SIM_DT, d.x, y, notes);
    d.bladeLanded = false;
  }
  const n = [...p.scars.values()].reduce((n, s) => n + s.size, 0);
  expect(n).toBeGreaterThan(30);
  const copy = p.fork();
  d.bladeDown = false;
  d.y = 417;
  for (let i = 0; i < 300; i++) p.step(d, SIM_DT, d.x, d.y, notes);
  expect(p.wakes).toHaveLength(0);
  expect(copy.wakes.length).toBeGreaterThan(0);
  expect(p.scars).toEqual(copy.scars);
  copy.scars.values().next().value!.clear();
  expect(p.scars).not.toEqual(copy.scars);
  expect(p.contains(204, 391)).toBe(true);
  expect(POOL.level - POOL.bed).toBeCloseTo(0.225);
  expect(new ReflectingPool().scars.size).toBe(0);
});
const id = 'gn-4140963';
function washingtonDC(mode = 'challenge', season = 'summer') {
  const link = '?mode=' + mode + '&weather=clear&season=' + season + '&destination=' + id;
  const rules = parseSessionFromSearch(link);
  resolveCountyLink(rules, link);
  const county = countyAt('US-DC', 6, id)!;
  const town = createTown({
    seed: rules.seed,
    district: rules.district,
    campaign: county.level,
    regional: placementForRules(rules),
    season: rules.season,
    weather: rules.weather,
    biome: biomeById(rules.biomeId!),
    climate: climateById(rules.climateId!),
  });
  return { town, county };
}

function districtContract() {
  const county = countyAt('US-DC', 6, id)!;
  const town = missionTestTown(WASHINGTON_DC, county.seed);
  // The promenade bonus inspects the actual viaduct piers.
  const streets = new RoadBuilder();
  buildPlanStreets(streets, WASHINGTON_DC);
  town.network = streets.finish();
  viaduct(town, 664, 519, 51, 5.3, 'y');
  expect(town.network.interchange!.piers.length).toBeGreaterThan(0);
  return { town, county };
}

const cleared = (...states: string[]) =>
  states.flatMap((code) => Array.from({ length: 7 }, (_, i) => 'US-' + code + '#' + (i + 1)));
const record = (keys: string[], places: string[] = []) =>
  new CountyProgress({
    getItem: () => JSON.stringify({ cleared: keys, places }),
    setItem: () => {},
  });
it('requires four distinct continental state capitals in either mode, including legacy saves', () => {
  expect(new Set(Object.values(CAPITAL_ZONES).join(' ').split(' ')).size).toBe(48);
  const three = cleared('FL', 'IL', 'OR', 'CA', 'AK', 'HI', 'WA');
  // Seven or more clears spread across two Mountain states never earn the fourth stamp.
  const blocked = record([...three, ...cleared('ID').slice(0, 6), ...cleared('CO').slice(0, 3), 'CA-AB#7', 'US-DC#6']);
  expect(blocked.districtReferences()[2]).toMatchObject({ zone: 'Mountain', name: 'Idaho', count: 6, verified: false });
  for (const kind of ['challenge', 'sandbox'] as const) {
    expect(blocked.isUnlocked(kind, 'US-DC', 6)).toBe(false);
    expect(record([...three, ...cleared('ID')]).isUnlocked(kind, 'US-DC', 6)).toBe(true);
  }
  expect(blocked.markCleared('US-DC', 6, id)).toBeUndefined();
  const progress = record([...three, ...cleared('AZ', 'ID', 'OH')]);
  expect(progress.districtReferences().map((r) => r.road)).toEqual([
    'Florida Avenue',
    'Illinois Avenue',
    'Arizona Avenue',
    'California Street',
  ]);
  expect(progress.nextChallengeCounty('US-DC', 6)).toBeNull();
  expect(progress.markCleared('US-DC', 6, id)).toBe('first');
  expect(progress.isCleared('US-MD', 6)).toBe(false);
  expect(progress.isCleared('US-VA', 6)).toBe(false);
  expect(record(cleared('OH')).districtReferences()[0].road).toBe('Ohio Drive');
  expect(record([], ['gn-4887398', 'gn-4883817', 'gn-4898015']).clearedCount('US-IL')).toBe(1);
});

it.each(['summer', 'winter'])(
  'connects all quadrants in %s',
  (season) => {
    const { town } = washingtonDC('sandbox', season);
    expect(town.season).toBe(season);
    // A capped ground grid once teleported the rig back to x = 579 on tick one.
    const f = town.network.grade!;
    expect([f.cols - 1, f.rows - 1]).toEqual([WASHINGTON_DC.width, WASHINGTON_DC.depth]);
    expect([town.surface!.cols, town.surface!.rows]).toEqual([f.cols - 1, f.rows - 1]);
    expect(town.spawnX).toBeLessThan(f.ox + f.cols - 1);
    expect(town.buildings.length).toBeGreaterThan(650);
    expect(town.buildings.filter((b) => b.y > 570 && b.x > 650).length).toBeGreaterThan(70);
    expect(planSurfaceAt(WASHINGTON_DC)(244, 399)).not.toBe('water');
    const pool = town.shallowWater!;
    const obelisk = town.buildings.find((b) => b.archetypeId === 'dc-monument')!;
    expect(obelisk.floors * FLOOR_Z + obelisk.monument!.definition.height).toBeCloseTo(envelope('monument').h);
    const hit = { building: obelisk, x0: 450.2, y0: 399.7, x1: 532, y1: 399.7, radius: 4 };
    const events: WorldEvent[] = [];
    pool.impact(hit, events);
    pool.impact({ ...hit, x1: 365, y1: 360 }, events);
    expect(pool.splash).toBeUndefined();
    expect(events).toHaveLength(0);
    pool.impact({ ...hit, x1: 365 }, events);
    expect(pool.splash?.x).toBeCloseTo(413);
    expect(pool.splash?.length).toBeCloseTo(48);
    expect(events.some((e) => e.yardCue === 'splash')).toBe(true);
    const d = createDozer(499, 350, 0);
    for (let i = 0; i < 280; i++) pool.step(d, SIM_DT, d.x, d.y, events);
    expect(pool.splash).toBeUndefined();
    const seen = new Set<string>();
    for (const b of town.buildings) {
      if (!b.archetypeId.startsWith('dc-')) continue;
      const key = b.archetypeId.slice(3);
      const { w, d } = envelope(key);
      seen.add(key);
      expect(Math.abs((b.w * b.cellSize) / w - 1), key + ' width').toBeLessThan(0.02);
      expect(Math.abs((b.d * b.cellSize) / d - 1), key + ' depth').toBeLessThan(0.02);
    }
    expect([...seen].sort()).toEqual(Object.keys(districtSurvey).sort());
    expect(validateTown(town).issues).toEqual([]);
    expect(publicStreetsReachable(town.network, town.spawnX, town.spawnY)).toBe(true);
    expect(town.network.hasDecks).toBe(true);
    expect(town.network.interchange!.piers.length).toBeGreaterThan(0);
    expect(planSurfaceAt(WASHINGTON_DC)(888, 740)).toBe('water');
    expect(planSurfaceAt(WASHINGTON_DC)(1036, 687)).toBe('water');
    for (const pin of WASHINGTON_DC.landmarks)
      expect(
        town.buildings.some((b) => b.archetypeId === pin.buildingId && b.x === pin.x && b.y === pin.y),
        pin.label,
      ).toBe(true);
  },
  60000,
);

it('uses one exterior scale for the rig, houses, museums and skyline', () => {
  expect(DOZER.length * METRES_PER_UNIT).toBeCloseTo(4.7);
  expect(DOZER.width * METRES_PER_UNIT).toBeCloseTo(3.1);
  expect(envelope('white').w / DOZER.length).toBeCloseTo(51.21 / 4.7);
  expect(envelope('castle').w / envelope('white').w).toBeCloseTo(136.3 / 51.21);
  expect(envelope('capitol').d / DOZER.length).toBeCloseTo(229 / 4.7);
  expect(envelope('monument').h / envelope('capitol').h).toBeCloseTo(169.29 / 87.78);
  const complex = WASHINGTON_DC.landmarks
    .filter((p) => ['dc-west', 'dc-white', 'dc-east', 'dc-colonnade'].includes(p.buildingId))
    .sort((a, b) => a.x - b.x);
  expect(complex.map((p) => p.buildingId)).toEqual(['dc-west', 'dc-colonnade', 'dc-white', 'dc-colonnade', 'dc-east']);
  for (let i = 1; i < complex.length; i++) {
    const left = complex[i - 1],
      right = complex[i];
    const gap = right.x - left.x - envelope(left.buildingId.slice(3)).w;
    expect(gap).toBeGreaterThanOrEqual(0);
    expect(gap).toBeLessThan(DOZER.width);
  }
});

it('carries custom landmark art into the victory sequence without sharing damage', async () => {
  const { town } = washingtonDC();
  await prepareSiteArt(id);
  dressSite(id, town);
  const capitol = town.buildings.find((b) => b.archetypeId === 'dc-capitol')!;
  const measured = new Set<string>();
  for (const b of town.buildings) {
    if (!b.archetypeId.startsWith('dc-')) continue;
    const key = b.archetypeId.slice(3);
    if (key === 'speaker' || key === 'van') {
      expect(b.ownShell).toBe(true);
      continue;
    }
    expect(b.placeModel?.run, key).toBeTypeOf('function');
    expect(b.placeRoofHeight, key).toBeGreaterThanOrEqual(envelope(key).h);
    if (measured.has(key)) continue;
    // Exercise the actual artist transforms. A rectangular shell projects
    // to ISO_W*(w+d). Allow circular plans, stairs and porticoes.
    const g = new Graphics();
    b.placeModel!.run(g);
    const { w, d } = envelope(key);
    const ratio = g.getLocalBounds().width / (ISO_W * (w + d));
    g.destroy();
    expect(ratio, key + ' projected size').toBeGreaterThan(0.68);
    expect(ratio, key + ' projected size').toBeLessThan(1.4);
    measured.add(key);
  }
  expect(capitol.placeModel?.run).toBeTypeOf('function');
  const show = new EncoreWorld(town, createDozer(town.spawnX, town.spawnY, 0), [capitol], new ParticlePool());
  const copy = show.sim.buildings.find((b) => b.id === capitol.id)!;
  expect(copy.cells[0]).not.toBe(capitol.cells[0]);
  expect(copy.placeModel).toBe(capitol.placeModel);
}, 60000);

it('settles reverse order, freezes the Chair clock, and pays preservation once at the last collapse', () => {
  const { town, county } = districtContract();
  const progress = record(cleared('OH', 'IL', 'AZ', 'CA'));
  const mission = new WashingtonMission(town, progress.districtReferences());
  const arcade = new ArcadeRun(town, 'standard', id);
  const list = new MapObjectives(town, arcade, county.level, 'washington-dc', undefined, mission);
  expect(arcade.title).toBe('Local Experience Required');
  expect(list.required).toHaveLength(4);
  expect(list.extras).toHaveLength(10);
  const particles = new ParticlePool();
  const model = mission.projects[2].parts[1].building;
  for (const [x, y] of [
    [1000, 163],
    [710, 163],
    [832, 109],
    [862, 115],
  ])
    mission.step(1, { x, y });
  expect(mission.notices.join(' ')).toContain('Other Washington');
  expect(list.step(0).cash).toBe(900);
  for (const job of [...mission.projects].reverse()) {
    for (const { building: b } of job.parts) {
      for (const c of b.cells) if (!c.floor) applyCellDamage(b, c, 100000, 1, 0, particles, []);
      for (let i = 0; i < 540; i++) stepStructures([b], SIM_DT, particles, []);
    }
    if (job === mission.projects[2]) {
      expect(model.fullyDown).toBe(true);
      mission.step(21);
      expect(mission.notices.join(' ')).toContain('Illinois');
    } else mission.step(job === mission.projects[3] ? 10 : 90);
    if (mission.down < 4) expect(list.step(0).cash).toBe(0);
  }
  expect(mission.down).toBe(4);
  expect(list.step(0).cash).toBe(10300);
  expect(list.ready).toBe(true);
  expect(mission.streetPlate).toBe(true);
  expect(list.step(0).cash).toBe(0);
}, 60000);

it('allows every optional payout together, including the Mall detour, and resets the effects on retry', () => {
  const { town, county } = districtContract();
  const mission = new WashingtonMission(town, record(cleared('PA', 'IL', 'CO', 'CA')).districtReferences());
  const list = new MapObjectives(
    town,
    new ArcadeRun(town, 'standard', id),
    county.level,
    'washington-dc',
    undefined,
    mission,
  );
  const scene = districtScene(town);
  for (const [x, y] of [
    [710, 163],
    [710, 305],
    [832, 109],
    [860, 115],
    [1000, 163],
  ])
    mission.step(1, { x, y });
  expect(mission.notices.join(' ')).toContain('Pennsylvania');
  for (const b of town.buildings) if (['dc-price', 'dc-hoover'].includes(b.archetypeId)) b.retired = true;
  expect(list.step(14000).cash).toBe(4900);
  expect(scene.slab).toBe(1);
  expect(list.step(18900).cash).toBe(0);
  for (const job of mission.projects) for (const part of job.parts) part.building.retired = true;
  mission.step(5);
  expect(scene.streetcar).toBe(5);
  expect(list.step(18900).cash).toBe(11750);
  expect(list.extras.every((e) => e.done)).toBe(true);
  expect(list.bonusPaid).toBe(16650);
  expect(list.step(30650).cash).toBe(0);
  expect(mission.streetPlate).toBe(true);
  const retry = districtContract().town;
  expect(districtScene(retry)).toEqual({ time: 0 });
  expect(retry.seed).toBe(town.seed);
  expect(new WashingtonMission(retry, record(cleared('PA', 'IL', 'CO', 'CA')).districtReferences()).down).toBe(0);
}, 60000);

it('does not fail a stamp if the timer or preservation bonus is lost', () => {
  const { town } = districtContract();
  const mission = projectsForCity('washington-dc', town) as WashingtonMission;
  mission.step(120);
  expect(mission.extras[2].detail()).toBe('42s ready');
  mission.projects[2].parts[2].building.cells[0].hp--;
  mission.step(130);
  expect(mission.extras[2].detail()).toBe('42s');
  mission.step(172.25);
  expect(mission.extras[2].detail()).toBe('Over time');
  town.buildings.find((b) => b.archetypeId === 'dc-speaker')!.cells[0].hp--;
  for (const job of mission.projects) for (const { building } of job.parts) building.retired = true;
  mission.step(180);
  expect(mission.down).toBe(4);
  expect(mission.extras[2].earned()).toBe(false);
  expect(mission.extras[0].earned()).toBe(false);
  expect(mission.streetPlate).toBe(false);
}, 60000);
