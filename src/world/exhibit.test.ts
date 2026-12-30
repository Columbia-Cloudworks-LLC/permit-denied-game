import { it, expect } from 'vitest';
import { ParticlePool } from '../fx/particles';
import { MapObjectives } from '../game/objectives';
import { ArcadeRun, mapJob, type JobKind } from '../game/arcade';
import { careerLoadout, emptyProfile } from '../game/career';
import { SIM_DT } from '../game/constants';
import { applyCellDamage } from '../structure/building';
import { cellPresent } from '../structure/types';
import { stepWorld } from '../sim/worldSim';
import { createDozer, stepDozer } from '../vehicle/dozer';
import { biomeById } from './biomes';
import { climateById } from './climate';
import { countyAt, countyEnvironment } from './counties';
import { destinationById } from './destinations';
import { validateTown } from './districts';
import { installExhibit } from './exhibit';
import { applyProfile } from './placeProfiles';
import { regionalPlacement } from './regionalCatalog';
import { regionById } from './regions';
import { createTown } from './town';

const visits: [string, JobKind, string, number][] = [
  ['gn-4243951', 'big', 'cow', 1], ['gn-4235980', 'big', 'grain', 1],
  ['gn-4915703', 'sweep', 'fair', 4], ['gn-4233813', 'sweep', 'mall', 4],
  ['gn-4250542', 'finale', 'office', 4],
];

it.each(visits)('keeps %s intact in Standard and puts %s within a powered pass', (id, job, kind, count) => {
  const site = destinationById(id)!;
  const region = regionById(site.regionId)!;
  const county = countyAt(region.id, site.index, id)!;
  const env = countyEnvironment(region, site.index);
  const town = createTown({
    seed: site.seed, district: 'd30', campaign: county.level,
    regional: applyProfile(regionalPlacement(region, site.index), site),
    season: 'summer', weather: 'clear', biome: biomeById(env.biomeId), climate: climateById(env.climateId),
  });
  const original = town.buildings.slice();
  expect(validateTown(town).issues).toEqual([]);
  installExhibit(town, id, 'standard');
  expect(town.exhibit).toBeUndefined();
  expect(town.buildings).toEqual(original);
  installExhibit(town, id, job);
  expect(town.buildings.filter(b => b.campaignLandmark)).toHaveLength(1);
  expect(validateTown(town).issues).toEqual([]);
  const e = town.exhibit!;
  expect(e.kind).toBe(kind);
  expect(e.targets).toHaveLength(count);
  const run = new ArcadeRun(town, job, id);
  expect(run.targets).toEqual(e.targets);
  expect(mapJob(id)).toBe(job);
  const list = new MapObjectives(town, run, county.level);
  expect(list.required.length).toBeGreaterThan(1);
  for (const target of e.targets) expect(list.required.some(row => row.target === target)).toBe(true);
  if (job === 'sweep') expect(list.required.some(row => row.target?.campaignLandmark)).toBe(true);
  if (kind === 'office') expect(list.required.every(row => row.text.includes('Illinois Department'))).toBe(true);
  const profile = emptyProfile();
  profile.coreUpgrades = { ...profile.coreUpgrades, drivetrain: 10, ballast: 10, hydraulics: 10, salvage: 10 };
  const load = careerLoadout(profile);
  const d = createDozer(town.spawnX, town.spawnY, town.spawnHeading);
  d.bladeWidthMul = load.bladeWidthMul;
  d.resistanceCut = load.resistanceCut;
  const particles = new ParticlePool();
  if (kind === 'office') {
    const first = e.targets[0];
    const axis = first.x + first.w * first.cellSize / 2;
    // Follow the bends in both resort communities before the powered pass.
    const waypoints = town.network.segments.flatMap(s => s.roadClass === 'rural' ? s.points : [])
      .filter(p => p.y <= town.spawnY && p.y > first.y + 21).sort((a, b) => b.y - a.y);
    waypoints.push({ x: axis, y: first.y + 12, elev: 0 }, { x: axis, y: first.y + first.d * first.cellSize / 2, elev: 0 });
    let frame = 0;
    for (const p of waypoints) {
      while (Math.hypot(p.x - d.x, p.y - d.y) > 5 && frame++ < 4200) {
        const angle = Math.atan2(p.y - d.y, p.x - d.x) - d.heading;
        const steer = Math.max(-1, Math.min(1, 3 * Math.atan2(Math.sin(angle), Math.cos(angle))));
        stepDozer(d, { ...load, throttle: 1, steer, blade: true }, SIM_DT);
        stepWorld(town, d, particles, SIM_DT);
        run.step(SIM_DT);
      }
    }
    expect(frame).toBeLessThan(4200);
  }
  for (let i=0; i<540; i++) {
    stepDozer(d, {...load, throttle: 1, steer: 0, blade: true}, SIM_DT);
    stepWorld(town,d,particles,SIM_DT);
    run.step(SIM_DT);
    if (e.ages[0] > 2.8) break;
  }
  expect(run.score).toBeGreaterThan(0);
  expect(e.discovered).toBe(true);
  if (kind === 'grain') {
    expect(town.loose!.cells.size).toBeGreaterThan(30);
    expect(e.targets[0].silos!.some(s => s.tear !== undefined)).toBe(true);
  }
  if (kind === 'cow' || kind === 'fair') {
    expect(Math.abs(e.statue.spin)).toBeGreaterThan(.5);
    // Controlled fixture after the driving check: verify that exactly three
    // failed posts are sufficient to initiate the progressive roof failure.
    const b = e.targets[0];
    for (const post of b.cells) {
      if (b.cells.filter(c => !cellPresent(c)).length >= 3) break;
      if (cellPresent(post)) applyCellDamage(b,post,post.maxHp,1,0,particles,[]);
    }
    for (let i=0; i<120; i++) e.step(d,SIM_DT,[],particles);
    expect(b.cells.some(cellPresent)).toBe(false);
  }
  if (kind === 'mall' || kind === 'office') expect(e.links.some(l => l.fall===1)).toBe(true);
}, 30000);
