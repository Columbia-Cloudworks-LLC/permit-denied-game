import { destroyProp } from '../sim/assets';
import { BasementDeposit } from '../game/basementDeposit';
import { createDozer } from '../vehicle/dozer';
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
  for (const label of ['PARKES', 'DIXIE DINER'])
    expect(town.buildings.some(b => b.facadeDetails.some(d => d.text === label))).toBe(true);
  expect(town.props.some(p => p.townFixture === 'hours')).toBe(true);
  expect(town.props.some(p => p.townFixture === 'wood')).toBe(true);
  expect(town.props.some(p => p.townFixture === 'washer')).toBe(true);
  expect(town.buildings.filter(b => b.kind === 'house' && b.y >= 78).length).toBeGreaterThanOrEqual(2);
  expect(town.props.filter(p => p.waterFixture === 'notice')).toHaveLength(15);
  expect(town.props.filter(p => p.waterFixture === 'reserve')).toHaveLength(1);
  expect(town.props.filter(p => p.waterFixture === 'chlorine')).toHaveLength(1);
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
  expect(arcade.timeLimit(county.level.timeLimit)).toBe(270);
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

it('refunds only cleared basements and keeps each load with its own house', () => {
  const link = '?mode=challenge&destination=gn-6172763&contract=deposit';
  const rules = parseSessionFromSearch(link);
  resolveCountyLink(rules, link);
  expect(rules.contract).toBe('deposit');
  const county = countyAt('CA-SK', 1)!;
  const town = createTown({
    seed: rules.seed, district: rules.district, campaign: county.level, regional: placementForRules(rules),
    season: rules.season, weather: rules.weather, biome: biomeById(rules.biomeId!), climate: climateById(rules.climateId!),
  });
  const arcade = new ArcadeRun(town, 'deposit', county.destinationId);
  expect(arcade.title).toBe('$200 Basement Deposit');
  expect(arcade.timeLimit(210)).toBe(360);
  expect(new ArcadeRun(town, 'deposit', 'gn-5128581').job).toBe('standard');
  const mission = projectsForCity('uranium-city', town, arcade.job);
  if (!(mission instanceof BasementDeposit)) throw Error('Missing deposit contract');
  const list = new MapObjectives(town, arcade, county.level, 'uranium-city', undefined, mission);
  expect(town.buildings.some(b => b.y >= 78 && b.kind === 'house')).toBe(true);
  expect(list.required).toHaveLength(6);
  const d = createDozer(66, 26, 0);
  const tick = () => {
    mission.step(1, d);
    return list.step(list.bonusPaid).cash;
  };
  for (const lot of mission.lots.slice(0,4)) {
    d.x = lot.rack.x - 1.5;
    d.y = lot.rack.y;
    expect(tick()).toBe(0);
  }
  expect(mission.carrying).toBe(4);
  Object.assign(d, mission.flatbed);
  expect(tick()).toBe(1200);
  expect(tick()).toBe(0);
  const particles = new ParticlePool();
  const sweep = (x:number, y:number, bladeDown=true) => {
    d.bladeDown = bladeDown;
    d.y = y;
    for (let i=0; i<=50; i++) {
      d.x = x-5+i*.1;
      mission.step(2,d);
    }
  };
  for (const [i,lot] of mission.lots.entries()) {
    const b = lot.house;
    for (const c of b.cells) if (!c.floor) applyCellDamage(b,c,100000,1,0,particles,[]);
    for (let t=0;t<480;t++) stepStructures([b], SIM_DT, particles, []);
    expect(b.fullyDown).toBe(true);
    sweep(b.x,b.y+1.88,false);
    expect(lot.count).toBe(0);
    sweep(b.x,b.y+1.88);
    expect(lot.count).toBe(6);
    expect(arcade.deposits).toBe(i);
    expect(tick()).toBe(0);
    expect(list.ready).toBe(false);
    if (i===0) {
      expect(mission.lots[1].count).toBe(0);
      b.retired = true;
    }
    if (i === 0) {
      // One remaining load is allowed. Two are not.
      const last = lot.loads[4];
      for (const load of lot.loads) if (!load.buried && load !== last) {
        lot.push([{x:load.x,y:load.y}], b.x + 1.1 - load.x);
      }
      expect(lot.count).toBe(9);
    } else {
      sweep(b.x,b.y+4.38);
      expect(lot.count).toBe(10);
    }
    expect(lot.loads.every(p=>!p.buried || p.z<b.elev)).toBe(true);
    expect(tick()).toBe(i===5 ? 2200 : 200);
    expect(tick()).toBe(0);
  }
  expect(list.ready).toBe(true);
  expect(arcade.ready).toBe(true);
});

it.each(['spring','summer','autumn','winter'] as const)('tracks the old water annex and 15 notices independently in %s', season => {
  const link = '?mode=challenge&contract=water&destination=gn-6172763&season=' + season;
  const rules = parseSessionFromSearch(link);
  resolveCountyLink(rules, link);
  expect(rules.contract).toBe('water');
  const county = countyAt('CA-SK', 1)!;
  const town = createTown({
    seed: rules.seed, district: rules.district, campaign: county.level, regional: placementForRules(rules),
    season: rules.season, weather: rules.weather, biome: biomeById(rules.biomeId!), climate: climateById(rules.climateId!),
  });
  expect(validateTown(town).issues).toEqual([]);
  const arcade = new ArcadeRun(town, 'water', county.destinationId);
  expect(arcade.title).toBe('Boil Notice Expired');
  expect(arcade.timeLimit(210)).toBe(300);
  const mission = projectsForCity('uranium-city', town, arcade.job)!;
  const list = new MapObjectives(town, arcade, county.level, 'uranium-city', undefined, mission);
  const particles = new ParticlePool();
  const signs = town.props.filter(p => p.waterFixture === 'notice');
  const tank = town.props.find(p => p.waterFixture === 'chlorine')!;
  const reserve = town.props.find(p => p.waterFixture === 'reserve')!;
  const fill = town.buildings.find(b => b.archetypeId === 'uc-fill')!;
  const annex = town.buildings.find(b => b.archetypeId === 'uc-annex')!;
  let time = 0;
  const tick = () => {
    mission.step(++time);
    return list.step(list.bonusPaid).cash;
  };
  const hit = (p: typeof tank, east = true) =>
    destroyProp(town, p, particles, [], p.x + p.w/2 + (east ? -3 : 3), p.y+p.d/2);
  expect(list.next?.target).toBe(annex);
  hit(signs[3]);
  hit(tank, season !== 'winter');
  expect(tick()).toBe(season === 'winter' ? 0 : 1500);
  expect(list.required[1].detail).toBe('1/15');
  expect(mission.noticeTarget).toBeUndefined();
  if (season === 'spring') hit(reserve);
  if (season === 'autumn') fill.cells[0].hp--;
  if (season === 'summer') for (const p of signs) hit(p);
  expect(tick()).toBe(0);
  expect(tank.tipProgress).toBe(1);
  expect(list.ready).toBe(false);
  for (const c of annex.cells) if (!c.floor) applyCellDamage(annex,c,100000,1,0,particles,[]);
  for (let i=0;i<480;i++) stepStructures([annex],SIM_DT,particles,[]);
  expect(annex.fullyDown).toBe(true);
  if (season !== 'summer') {
    expect(tick()).toBe(0);
    expect(mission.noticeTarget).toBe(signs[0]);
    for (const p of signs.slice(0,10)) hit(p);
    mission.step(++time, { x: 134, y: 90 });
    expect(mission.noticeTarget?.x).toBe(149);
    mission.step(++time, { x: 149, y: 105 });
    expect(mission.noticeTarget?.x).toBe(175);
    mission.step(++time, { x: 175, y: 103 });
    expect(mission.noticeTarget).toBe(signs[10]);
    hit(signs[10]);
    hit(signs[11]);
    mission.step(++time, { x: 190, y: 115 });
    expect(mission.noticeTarget?.x).toBe(175);
    mission.step(++time, { x: 175, y: 103 });
    expect(mission.noticeTarget?.x).toBe(149);
    for (const p of signs.slice(12,-1)) hit(p);
    expect(tick()).toBe(0);
    expect(list.ready).toBe(false);
    expect(mission.noticeTarget).toBe(signs[14]);
    hit(signs[14]);
  }
  expect(tick()).toBe((season === 'spring' ? 0 : 1250) + (season === 'autumn' ? 0 : 2000));
  expect(mission.noticeTarget).toBeUndefined();
  expect(list.ready).toBe(true);
  expect(arcade.ready).toBe(true);
  expect(tick()).toBe(0);
});

it.each(['spring','summer','autumn','winter'] as const)('closes the Eldorado exhibit in either order in %s', season => {
  const link = '?mode=challenge&contract=shutdown&destination=gn-6172763&season=' + season;
  const rules = parseSessionFromSearch(link);
  resolveCountyLink(rules, link);
  expect(rules.contract).toBe('shutdown');
  const county = countyAt('CA-SK', 1)!;
  const town = createTown({
    seed: rules.seed, district: rules.district, campaign: county.level, regional: placementForRules(rules),
    season: rules.season, weather: rules.weather, biome: biomeById(rules.biomeId!), climate: climateById(rules.climateId!),
  });
  expect(validateTown(town).issues).toEqual([]);
  const arcade = new ArcadeRun(town, 'shutdown', county.destinationId);
  expect(arcade.title).toBe('The Shutdown Tower');
  expect(arcade.timeLimit(210)).toBe(240);
  const mission = projectsForCity('uranium-city', town, arcade.job)!;
  const list = new MapObjectives(town, arcade, county.level, 'uranium-city', undefined, mission);
  const particles = new ParticlePool();
  const tick = () => {
    mission.step(1);
    return list.step(list.bonusPaid).cash;
  };
  const crush = (kind: 'brochures' | 'relay') => {
    const p = town.props.find(p => p.mineFixture === kind)!;
    destroyProp(town, p, particles, [], p.x-2, p.y);
  };
  if (season === 'spring') crush('relay');
  if (season === 'winter') town.buildings.find(b => b.archetypeId === 'uc-mill')!.cells[0].hp--;
  if (season !== 'autumn') crush('brochures');
  expect(tick()).toBe(season === 'autumn' ? 0 : 1982);
  const [first, last] = season === 'summer' ? [...arcade.targets].reverse() : arcade.targets;
  const drop = (b: typeof first) => {
    for (const c of b.cells) if (!c.floor) applyCellDamage(b,c,100000,1,0,particles,[]);
    for (let i=0;i<480;i++) stepStructures([b],SIM_DT,particles,[]);
    expect(b.fullyDown).toBe(true);
  };
  drop(first);
  expect(tick()).toBe(0);
  expect(arcade.progress).toBe(.5);
  expect(list.ready).toBe(false);
  expect(list.next?.target).toBe(last);
  drop(last);
  expect(tick()).toBe((season === 'winter' ? 0 : 2000) + (season === 'spring' ? 0 : 1250));
  expect(arcade.ready && list.ready).toBe(true);
  expect(tick()).toBe(0);
});
