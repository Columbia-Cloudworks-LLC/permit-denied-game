import { Graphics } from 'pixi.js';
import { interiorCmds } from '../render/interiorDraw';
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
import { dress } from './cityPlans/bransonArt';
import { wallPaintSpans } from '../render/wallPaint';
import { BRANSON } from './cityPlans/branson';
import { standPlanProp } from '../sim/planGimmick';
import { missionTestTown } from './missionTestTown';

const id = 'gn-4378219';
function branson(mode = 'challenge', season = 'summer') {
  const link = '?mode=' + mode + '&weather=clear&season=' + season + '&destination=' + id;
  const rules = parseSessionFromSearch(link);
  resolveCountyLink(rules, link);
  const county = countyAt('US-MO', 5, id)!;
  expect(rules.biomeId).toBe('agricultural-plain');
  expect(rules.climateId).toBe('temperate');
  const regional = placementForRules(rules)!;
  expect(regional.cityPlan).toBe(BRANSON);
  // The two surveys check the full town. Each challenge must own its
  // theatre damage and every one of the real barricade triggers.
  if (mode === 'challenge') {
    const town = missionTestTown(BRANSON, rules.seed);
    town.props.push(...BRANSON.props!.map(standPlanProp));
    return { town, county };
  }
  const town = createTown({
    seed: rules.seed, district: rules.district, campaign: county.level, regional,
    season: rules.season, weather: rules.weather, biome: biomeById(rules.biomeId!), climate: climateById(rules.climateId!),
  });
  return { town, county };
}

it.each(['summer', 'winter'])('connects the Strip to the Landing in %s', season => {
  const {town} = branson('sandbox', season);
  expect(town.season).toBe(season);
  expect(projectsForCity('branson', town)!.projects).toHaveLength(5);
  expect(countyAt('US-MO',5)?.shortName).toBe('Republic');
  expect(planSurfaceAt(BRANSON)(250,88)).toBe('water');
  expect(traversalAt(town.surface,100,76)).toBe('open');
  expect(validateTown(town).issues).toEqual([]);
  expect(publicStreetsReachable(town.network,town.spawnX,town.spawnY)).toBe(true);
  for (const pin of BRANSON.landmarks)
    expect(town.buildings.some(b => b.archetypeId === pin.buildingId && b.x === pin.x && b.y === pin.y),pin.label).toBe(true);
});

it('keeps the striped booths lettered on both faces inside the near band', () => {
  const {town} = branson();
  dress(town);
  const booth = town.buildings.find(b => b.archetypeId === 'bmo-booth')!;
  const near = wallPaintSpans(booth, true).filter(span => !span.floor);
  expect(near.some(s => s.dir === 'south' && s.gx1 - s.gx0 + 1 === booth.w)).toBe(true);
  expect(near.some(s => s.dir === 'east' && s.gy1 - s.gy0 + 1 === booth.d)).toBe(true);
  expect(near).toEqual(wallPaintSpans(booth, false).filter(span => !span.floor));
});

it('keeps the complete Palace shopfront on a close approach and through roof contact', () => {
  const {town} = branson();
  dress(town);
  const palace = town.buildings.find(b => b.archetypeId === 'bmo-palace')!;
  const frontage = (split: boolean) => wallPaintSpans(palace, split).filter(s => !s.floor);
  const whole = frontage(false);
  expect(whole.some(s => s.dir === 'east' && s.gy1 - s.gy0 + 1 === palace.d)).toBe(true);
  expect(frontage(true)).toEqual(whole);
  palace.directedPanels = true;
  palace.visualRevision++;
  expect(frontage(true)).toEqual(whole);
  const view={...town,buildings:[palace]};
  palace.crownMotion={dx:1,dy:0,age:1.5};
  const signs=()=>town.placeDecor!(view,{x:0,y:0},0).length;
  const base=signs();
  const left=palace.grid[0]![0]![palace.d-1]!;
  const right=palace.grid[0]![palace.w-1]![0]!;
  left.state='falling';
  expect(signs()).toBe(base+1);
  right.state='falling';
  expect(signs()).toBe(base+2);
  left.fallT=1;
  left.state='gone';
  expect(signs()).toBe(base+1);
  right.fallT=1;
  expect(signs()).toBe(base);
});

it.each(['bmo-police','bmo-porcelain','bmo-club','bmo-booth','bmo-box'])('carries the upper assembly through roof loss in the replay of %s', id => {
  const {town} = branson();
  dress(town);
  const b=town.buildings.find(b => b.archetypeId === id)!;
  const view={...town,buildings:[b]};
  const count=()=>town.placeDecor!(view,{x:0,y:0},0).length;
  const baseline=count();
  const tile=b.roofs[0]!;
  tile.sag=.01;
  expect(count()).toBe(baseline+1);
  tile.state='sagging';
  expect(count()).toBe(baseline+1);
  tile.state='falling';
  tile.fallT=.54;
  expect(count()).toBe(baseline+1);
  tile.state='gone';
  expect(count()).toBe(baseline);
});

it('settles all five jobs in reverse order only after the last barricade', () => {
  const {town,county} = branson();
  const mission = projectsForCity('branson',town)!;
  const arcade = new ArcadeRun(town,'standard',id);
  expect(arcade.title).toBe('The Show Must Go On');
  expect(arcade.objective).toContain('Velvet Palace');
  const list = new MapObjectives(town,arcade,county.level,'branson',undefined,mission);
  expect(list.required).toHaveLength(5);
  const particles = new ParticlePool();
  for (const job of [...mission.projects].reverse()) {
    for (const {building:b} of job.parts) {
      for (const c of b.cells) if (!c.floor) applyCellDamage(b,c,100000,1,0,particles,[]);
      for (let i=0;i<540;i++) stepStructures([b],SIM_DT,particles,[]);
      expect(b.fullyDown,b.name).toBe(true);
    }
    mission.step(1);
    expect(list.step(0).cash).toBe(0);
  }
  for (let i=0;i<12;i++) {
    expect(list.ready).toBe(false);
    mission.noticeTarget!.broken = true;
    mission.step(2);
    expect(list.step(0).cash).toBe(i===11 ? 9750 : 0);
  }
  expect(list.ready).toBe(true);
  expect(list.step(0).cash).toBe(0);
});

it('records a lost restroom bonus and resets it on retry', () => {
  const {town} = branson();
  const mission = projectsForCity('branson',town)!;
  const wing = town.buildings.find(b=>b.archetypeId === 'bmo-porcelain')!;
  wing.cells[0].hp--;
  mission.step(1);
  expect(mission.extras[0].detail()).toBe('Lost');
  expect(mission.extras[0].earned()).toBe(false);
  const retry = projectsForCity('branson',branson().town)!;
  expect(retry.extras[0].detail()).toBe('Intact');
  expect(retry.down).toBe(0);
});

it("exposes the torn ceramic facing only after the replay blast has opened the roof", () => {
  const { town } = branson();
  const b = town.buildings.find(b => b.archetypeId === "bmo-porcelain")!;
  const g = new Graphics();
  const count = () => {
    g.clear();
    for (const cmd of interiorCmds(b,1,{reveal:true})) if (cmd.kind === "stub") cmd.run(g);
    return g.context.instructions.length;
  };
  const standing = count();
  expect(standing).toBeGreaterThan(0);
  b.victoryReplay = true;
  expect(count()).toBe(standing);
  b.roofs[0]!.state = "gone";
  expect(count()).toBeGreaterThan(standing);
  b.victoryReplay = false;
  expect(count()).toBe(standing);
  g.destroy();
});
