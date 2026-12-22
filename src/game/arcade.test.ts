import { expect, it } from 'vitest';
import { ParticlePool } from '../fx/particles';
import { smashAllGround } from '../sim/harness';
import { stepWorld } from '../sim/worldSim';
import { createDozer, stepDozer } from '../vehicle/dozer';
import { biomeById } from '../world/biomes';
import { climateById } from '../world/climate';
import { countyAt, countyEnvironment } from '../world/counties';
import { destinationFor } from '../world/destinations';
import { installExhibit } from '../world/exhibit';
import { applyProfile } from '../world/placeProfiles';
import { regionalPlacement } from '../world/regionalCatalog';
import { regionById } from '../world/regions';
import { createTown } from '../world/town';
import { MapObjectives } from './objectives';
import { ChicagoMission } from './chicagoMission';
import { ArcadeRun } from './arcade';
import { SIM_DT } from './constants';

function build(index: number, id?: string) {
  const region = regionById('US-IL')!;
  const site = destinationFor(region.id, index, id)!;
  const county = countyAt(region.id, index, id)!;
  const env = countyEnvironment(region, index);
  return createTown({
    seed: site.seed, district: 'd30', campaign: county.level, regional: applyProfile(regionalPlacement(region, index), site),
    season: 'summer', weather: 'clear', biome: biomeById(env.biomeId), climate: climateById(env.climateId),
  });
}

function ticks(run: ArcadeRun, n = 3) {
  let extra = 0;
  for (let i = 0; i < n; i++) extra += run.step(SIM_DT);
  return extra;
}

it('counts only new structural losses, with grace for delayed settlement and no duplicate bonus', () => {
  const town = createTown();
  const run = new ArcadeRun(town);
  const b = town.buildings[0];
  for (const cell of b.cells) cell.state = 'gone';
  b.cells[0].state = 'falling';
  run.changed.add(b);
  ticks(run);
  expect(run.streak).toBe(5);
  expect(run.structures).toBe(0);
  ticks(run, 6 * 60);
  b.cells[0].state = 'gone';
  run.changed.add(b);
  ticks(run);
  expect(run.streak).toBe(6);
  expect(run.structures).toBe(1);
  const score = run.score;
  run.changed.add(b);
  ticks(run, 8 * 60);
  expect(run.streak).toBe(6);
  ticks(run, 60);
  expect(run.streak).toBe(0);
  expect(run.score).toBe(score);
  expect(run.bestMultiplier).toBe(3);
  expect(run.bestStreak).toBe(6);
});

it('aggregates destruction identically across render rates and retries using normal input', () => {
  function drive(batch: number) {
    const town = createTown();
    const dozer = createDozer(town.spawnX, town.spawnY, town.spawnHeading);
    const particles = new ParticlePool();
    const run = new ArcadeRun(town);
    for (let frame = 0; frame < 360 / batch; frame++) {
      for (let i = 0; i < batch; i++) {
        stepDozer(dozer, { throttle: 1, steer: 0, blade: true }, SIM_DT);
        stepWorld(town, dozer, particles, SIM_DT);
        run.step(SIM_DT);
      }
    }
    return [run.score, run.streak, run.chains, run.structures];
  }
  const single = drive(1);
  expect(single[0]).toBeGreaterThan(0);
  expect(drive(3)).toEqual(single);
}, 30000);

it('validates rural offers, contract completion, bounded overtime and no fallback victory', () => {
  const town = build(1);
  const run = new ArcadeRun(town, 'chain', 'gn-4235980');
  expect(run.recommended).toBe('big');
  expect(run.job).toBe('standard');
  expect(run.ready).toBe(false);
  expect(run.available).not.toContain('finale');
  const jobs = ['wrecking', 'sweep', 'overtime', 'big'] as const;
  const runs = jobs.map(job => new ArcadeRun(town, job));
  expect(runs.map(r => r.job)).toEqual(jobs);
  let bonus = 0;
  for (const b of town.buildings) {
    for (const cell of b.cells) cell.state = 'gone';
    for (const r of runs) {
      r.changed.add(b);
      bonus += ticks(r);
    }
  }
  for (const r of runs) expect(r.ready).toBe(true);
  // Towns with more than 25 eligible properties require six demolitions.
  expect(runs[2].approachCount).toBe(6);
  expect(bonus).toBe(75);
  expect(ticks(runs[2], 240)).toBe(0);
  runs[2].select('standard');
  expect(runs[2].job).toBe('overtime');
}, 30000);

it('offers the finale only on the Springfield estate, even before refitting', () => {
  const town = build(7);
  expect(new ArcadeRun(town, 'finale', 'gn-4951788').job).toBe('standard');
  const run = new ArcadeRun(town, 'finale', 'gn-4250542');
  expect(run.job).toBe('finale');
  expect(run.targets).toHaveLength(4);
  expect(run.timeLimit(180)).toBe(115);
}, 30000);

it.each(['standard', 'chain'] as const)('Chicago %s pays for a real domino once', job => {
  const id = 'gn-4887398';
  const town = build(6, id);
  const run = new ArcadeRun(town, job, id);
  expect(run.job).toBe(job);
  const list = new MapObjectives(town, run, countyAt('US-IL', 6, id)!.level, 'chicago',
    job === 'standard' ? new ChicagoMission(town.buildings) : undefined);
  const b = run.properties.find(site => run.neighbour(site))!;
  const recipient = run.neighbour(b)!;
  const particles = new ParticlePool();
  const dozer = createDozer(town.spawnX, town.spawnY, town.spawnHeading);
  run.secondary(b, b);
  expect(run.chains).toBe(0);
  smashAllGround(b);
  for (let i = 0; i < 540; i++) {
    stepWorld(town, dozer, particles, SIM_DT);
    run.step(SIM_DT);
  }
  expect(recipient.cells.some(c => c.state === 'gone')).toBe(true);
  expect(run.chains).toBe(1);
  run.secondary(b, recipient);
  expect(run.chains).toBe(1);
  expect(list.step(0).cash).toBeGreaterThanOrEqual(1000);
  expect(list.extras.find(task => task.cash === 1000)?.done).toBe(true);
  expect(list.step(list.bonusPaid).cash).toBe(0);
  if (job === 'chain') expect(run.ready).toBe(true);
  else expect(list.ready).toBe(false);
}, 30000);

it('requires three broken supports and a settled cow, never a hunt for the remaining columns', () => {
  const id = 'gn-4243951';
  const town = build(1, id);
  installExhibit(town, id, 'big');
  const run = new ArcadeRun(town, 'big', id);
  const b = run.target!;
  const e = town.exhibit!;
  expect(run.objective).toContain('3 supports');
  for (const c of b.cells.slice(0, 2)) c.state = 'gone';
  run.changed.add(b);
  ticks(run, 240);
  expect(run.status).toBe('2/3 supports');
  run.exhibit(b.name);
  const first = run.score;
  run.exhibit(b.name);
  expect(run.score).toBe(first);
  b.cells[2].state = 'gone';
  run.changed.add(b);
  e.ages[0] = 1;
  e.statue.vx = 2;
  ticks(run, 240);
  expect(run.ready).toBe(false);
  e.statue.vx = 0;
  ticks(run, 179);
  expect(run.progress).toBeLessThan(1);
  ticks(run, 2);
  expect(run.ready).toBe(true);
  expect(run.structures).toBe(0);
  expect(run.status).toBe('Gladys grounded');
}, 30000);

it('lets the stock grain crew substitute an actual blade push for a second demolition pass', () => {
  const id = 'gn-4235980';
  const town = build(1);
  installExhibit(town, id, 'big');
  const run = new ArcadeRun(town, 'big', id);
  const b = run.target!;
  const e = town.exhibit!;
  for (const c of b.cells.slice(0, Math.ceil(.77 * .2 * b.cells.length))) c.state = 'gone';
  run.changed.add(b);
  ticks(run);
  expect(run.ready).toBe(false);
  e.discovered = true;
  expect(run.ready).toBe(false);
  e.pushed = true;
  expect(run.ready).toBe(true);
  e.pushed = false;
  for (const c of b.cells.slice(0, Math.ceil(.77 * .35 * b.cells.length))) c.state = 'gone';
  run.changed.add(b);
  ticks(run);
  expect(run.ready).toBe(true);
}, 30000);

it('includes the final settled impact between samples exactly once', () => {
  const town = createTown();
  const run = new ArcadeRun(town);
  const b = town.buildings[0];
  for (const cell of b.cells) cell.state = 'gone';
  run.changed.add(b);
  run.step(SIM_DT);
  expect(run.structures).toBe(0);
  run.flushDamage();
  const final = run.score;
  run.flushDamage();
  expect(run.structures).toBe(1);
  expect(run.score).toBe(final);
});
