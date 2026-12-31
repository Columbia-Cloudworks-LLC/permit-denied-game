import { expect, it } from 'vitest';
import { ParticlePool } from '../fx/particles';
import { CountyProgress } from '../game/countyProgress';
import { ArcadeRun } from '../game/arcade';
import { MapObjectives } from '../game/objectives';
import { countyAt, placementForRules, projectsForCity, resolveCountyLink } from '../game/overworld';
import { parseSessionFromSearch } from '../game/session';
import { SIM_DT } from '../game/constants';
import { createDozer } from '../vehicle/dozer';
import { applyCellDamage, stepStructures } from '../structure/building';
import { standPlanProp } from '../sim/planGimmick';
import { buildRoadBridge, roadBridgeProps, stepRoadBridges } from '../sim/roadBridge';
import { biomeById } from './biomes';
import { climateById } from './climate';
import { destinationById, destinationFor } from './destinations';
import { validateTown } from './districts';
import { heightAt } from './elevation';
import { missionStreets } from './missionTestTown';
import { publicStreetsReachable } from './roads';
import { traversalAt } from './terrain';
import { createTown } from './town';
import { DUBUQUE, displays, fixtures, slabs } from './cityPlans/dubuque';
import { dress } from './cityPlans/dubuqueArt';

const id = 'gn-4854529', seed = 1456454715;
const county = countyAt('US-IA',4,id)!;

it('promotes only the secondary Dubuque pin and keeps the Suburb district', () => {
  expect(destinationById(id)).toMatchObject({seed, districtId:'US-IA#4', primary:false, planId:'dubuque'});
  expect(destinationFor('US-IA',4)).toMatchObject({name:'Iowa City', status:'generated'});
  expect(county.level).toMatchObject({id:'suburb',timeLimit:480,dollarTarget:4800});
  expect(countyAt('US-IA',4)!.level.timeLimit).toBe(135);
  const data = new Map<string,string>();
  const store = { getItem:(k:string)=>data.get(k) ?? null, setItem:(k:string,v:string)=>{ data.set(k,v); } };
  expect(new CountyProgress(store).markCleared('US-IA',4,id)).toBe('first');
  const saved = new CountyProgress(store);
  expect(saved.visited(id)).toBe(true);
  expect(saved.visited(destinationFor('US-IA',4)!.id)).toBe(false);
  expect(saved.isCleared('US-IA',4)).toBe(true);
  expect(saved.markCleared('US-IA',4,id)).toBe('repeat');
});

it.each(['summer','winter'])('fits the full Dodge descent, shore lots and crossings in %s', season => {
  const link = '?mode=sandbox&weather=clear&season=' + season + '&destination=' + id;
  const rules = parseSessionFromSearch(link);
  resolveCountyLink(rules,link);
  expect(rules.seed).toBe(seed);
  const regional = placementForRules(rules)!;
  expect(regional.cityPlan).toBe(DUBUQUE);
  const town = createTown({seed, district:rules.district, campaign:county.level, regional,
    season:rules.season, weather:rules.weather, biome:biomeById(rules.biomeId!), climate:climateById(rules.climateId!)});
  expect(town.season).toBe(season);
  expect([town.spawnX,town.spawnY,town.spawnHeading]).toEqual([12,290,0]);
  expect(validateTown(town).issues).toEqual([]);
  expect(publicStreetsReachable(town.network,town.spawnX,town.spawnY)).toBe(true);
  expect(heightAt(town.terrain,12,290)).toBeGreaterThan(heightAt(town.terrain,96,306)+3);
  expect(heightAt(town.terrain,96,306)).toBeGreaterThan(heightAt(town.terrain,207,291)+4);
  for (const [x,y] of [[273,291],[301,291],[320,291],[308,69],[368,36],[285,146],[237,55]])
    expect(traversalAt(town.surface,x,y),[x,y].join(',')).toBe('open');
  for (const pin of DUBUQUE.landmarks)
    expect(town.buildings.some(b=>b.archetypeId===pin.buildingId && b.x===pin.x && b.y===pin.y),pin.label).toBe(true);
  dress(town);
  expect(fixtures(town,slabs).every(p=>p.drawSiteProp)).toBe(true);
  expect(projectsForCity('dubuque',town,'sweep')).toBeUndefined();
});

function run() {
  const town = missionStreets(DUBUQUE,seed);
  town.roadBridges = DUBUQUE.bridges!.map(b=>buildRoadBridge(b,town.network));
  town.props.push(...roadBridgeProps(town.roadBridges), ...DUBUQUE.props!.map(standPlanProp));
  DUBUQUE.fitTerrain!(town);
  const mission = projectsForCity('dubuque',town)!;
  const arcade = new ArcadeRun(town,'standard',id);
  expect(arcade.title).toBe('One Minute Late');
  const list = new MapObjectives(town,arcade,county.level,'dubuque',undefined,mission);
  const particles = new ParticlePool(), dozer = createDozer(286,291,0);
  const site = (name:string) => town.buildings.find(b=>b.archetypeId==='dbq-'+name)!;
  const settle = (name:string) => {
    const b = site(name);
    for (const c of b.cells) if (!c.floor) applyCellDamage(b,c,1e5,1,0,particles,[]);
    for (let i=0;i<480;i++) stepStructures([b],SIM_DT,particles,[]);
    expect(b.fullyDown).toBe(true);
  };
  const tick = (n:number) => {
    for (let i=0;i<n;i++) {
      stepRoadBridges(town,dozer,SIM_DT,particles,[],[]);
      town.stepSite!(dozer,SIM_DT,particles,[]);
    }
    mission.step(n*SIM_DT);
  };
  return {town,mission,list,site,dozer,settle,tick,bridge:town.roadBridges[0]};
}

it.each([false,true])('takes one final preservation snapshot with the booth first and the bridge last (clock damage %s)', damage => {
  const {town,mission,list,site,dozer,settle,tick,bridge} = run();
  expect(list.required).toHaveLength(5);
  expect(list.extras).toHaveLength(7);
  settle('permit');
  tick(1);
  expect(list.step(4799).cash).toBe(0);
  expect(list.required[4].done).toBe(true);
  expect(list.victoryLine).toBeUndefined();
  for (const p of fixtures(town,slabs).reverse()) p.broken=true;
  tick(1);
  expect(mission.projects[3].detail).toBe('0/6');
  tick(40);
  expect(mission.projects[3].detail).toBe('6/6');
  for (const p of fixtures(town,displays)) p.broken=true;
  settle('arena');
  tick(1);
  expect(list.step(4800).cash).toBe(1500);
  if (damage) site('clock').cells[0].hp--;
  bridge.piers[0][0].broken = true;
  tick(1);
  expect(mission.projects[0].detail).toBe('Falling');
  expect(list.step(6300).cash).toBe(0);
  expect(list.ready).toBe(false);
  tick(60);
  expect(dozer.x).toBeLessThan(275);
  expect(list.step(6300).cash).toBe(damage ? 7750 : 10250);
  expect(list.ready).toBe(true);
  expect(list.bonusPaid).toBe(damage ? 9250 : 11750);
  expect(list.victoryLine).toContain(damage ? '12:01 PM' : '11:59 AM');
  expect(town.victoryFocus!.receipt).toContain(damage ? 'APPEAL DISMISSED' : 'LATE FEE REVERSED');
  site('clock').cells[1].hp--;
  expect(list.step(6300).cash).toBe(0);
  expect(list.extras[4].done).toBe(!damage);
});

it('follows the last untouched fixture, credits the far pier and never counts theater damage toward the arena', () => {
  const {town,mission,settle,tick,bridge} = run();
  expect(mission.extras.every(e=>e.detail()==='Intact')).toBe(true);
  settle('theater');
  bridge.piers[1][1].broken=true;
  tick(60);
  expect(mission.down).toBe(1);
  expect(mission.projects[1].detail).toBe('0%');
  expect(mission.extras[1].detail()).toBe('Lost');
  settle('arena');
  const [board,stage] = fixtures(town,displays);
  stage.broken=true;
  tick(1);
  expect(mission.noticeTarget).toBe(board);
  board.broken=true;
  const [last,...others] = fixtures(town,slabs);
  for (const p of others) p.broken=true;
  tick(60);
  expect(mission.noticeTarget).toBe(last);
  expect(mission.projects[3].detail).toBe('5/6');
  last.broken=true;
  tick(1);
  expect(mission.down).toBe(3);
  tick(60);
  expect(mission.down).toBe(4);
  expect(mission.noticeTarget).toBeUndefined();
});
