import { describe, expect, it } from 'vitest';
import { createTown } from '../world/town';
import { createDozer, stepDozer } from '../vehicle/dozer';
import { stepWorld } from '../sim/worldSim';
import { ParticlePool } from '../fx/particles';
import { populatePublicWorks } from './publicWorks';
import { SIM_DT } from './constants';
import { parseSessionFromSearch, sessionFailsOn } from './session';
import { clamp, wrapAngle } from './math';

function crossing(lane = 2, seed = 15) {
  const town = createTown({ seed, populate: populatePublicWorks });
  const job = town.works!;
  const d = createDozer(town.spawnX, town.spawnY, town.spawnHeading);
  job.stage(d, lane);
  const pool = new ParticlePool();
  function tick(throttle = 0, blade = false, steer = 0) {
    stepDozer(d, { throttle, steer, blade }, SIM_DT);
    return stepWorld(town, d, pool, SIM_DT);
  }
  function coast(ticks: number) { for (let i = 0; i < ticks; i++) tick(); }
  function charge() {
    for (let i = 0; i < 130 && !job.released; i++) tick(1, true);
    expect(job.released).toBe(true);
  }
  return { town, d, job, tick, charge, coast };
}

describe('Public Works / order 014', () => {
  it('opens as a standalone order and waits on the line until the driver starts', () => {
    const rules = parseSessionFromSearch('?job=public-works&level=county&seed=15');
    expect(rules).toMatchObject({ job:'public-works', kind:'challenge', seed:15 });
    expect(rules.level).toBeUndefined();
    expect(sessionFailsOn(rules)).toEqual({ clock:false, heat:false, track:false });
    const { job, d, coast, tick } = crossing();
    coast(160);
    expect(job.time).toBe(0);
    expect(job.load.pendingCash).toBe(0);
    job.stage(d, 0);
    expect(d.x).toBe(29.5);
    tick(1);
    job.stage(d, 2);
    expect(d.x).toBe(29.5);
  });

  it('refits on rotation and remembers manual zoom until the next resize', () => {
    const { job } = crossing();
    const wide = job.fit(844,390,1);
    expect(job.fit(844,390,.8)).toBe(.8);
    const portrait = job.fit(390,844,wide);
    expect(portrait).toBeLessThan(.42);
    expect(job.fit(844,390,portrait)).toBe(wide);
  });

  it('cab hit closes the east gate while the patrol turns into the intersection', () => {
    const { job, charge, coast } = crossing(0);
    charge();
    expect(job.truck.pivot!.axle).toBeLessThan(0);
    coast(245);
    expect(job.hit).toBe('Cab');
    expect(job.truck.x).toBeGreaterThan(34);
    expect(job.plow.phase).toBe('blocked');
    expect(job.police.phase).toBe('patrol');
    expect(job.fired).toBe(false);
    expect(job.settle()).toBe(0);
  });

  it('carries the middle of the truck into the inspection car on a square run', () => {
    const { job, charge, tick } = crossing(1);
    charge();
    expect(job.hit).toBe('Center');
    for (let i = 0; i < 130; i++) tick(1,true);
    expect(job.truck.y).toBeLessThan(25);
    expect(job.load.y).toBeLessThan(22);
    expect(job.county).toBe(false);
  });

  it.each([15, 14531089])('pays once after the tail shot, county strike and roof settlement, seed %i', seed => {
    const { job, charge, tick, coast } = crossing(2, seed);
    charge();
    expect(job.truck.pivot!.axle).toBeGreaterThan(0);
    coast(205);
    expect(job.hit).toBe('Tail');
    expect(job.police.phase).toBe('blocked');
    expect(job.truck.x).toBeLessThan(30);
    for (let i = 0; i < 100 && !job.countyImpact; i++) tick();
    expect(job.fired).toBe(true);
    expect(job.countyImpact).toBe(true);
    expect(job.touched).toBe(false);
    expect(job.settle()).toBe(0);
    coast(130);
    expect(job.pieSafe).toBe(true);
    expect(job.settle()).toBe(2450);
    expect(job.settle()).toBe(0);
  });

  it('allows a third of a second to lift off after a full-speed bite', () => {
    const { job, charge, tick, coast, d } = crossing();
    charge();
    for (let i = 0; i < 20; i++) tick(1, true);
    coast(415);
    expect(d.y).toBeGreaterThan(33);
    expect(job.county).toBe(true);
    expect(job.settle()).toBe(2450);
  });

  it('makes an actual miss when the wreck is outside the wing, with no scripted damage', () => {
    const { job, charge, coast } = crossing();
    job.load.x = 27.6;
    charge();
    coast(530);
    expect(job.plow.phase).toBe('complete');
    expect(job.fired).toBe(false);
    expect(job.status().progress).toBe(0);
    expect(job.county).toBe(false);
  });

  it('responds to the real truck pose even when the starting stripe says tail', () => {
    const { job, d, charge, coast } = crossing();
    d.x = 29.5;
    charge();
    coast(240);
    expect(job.hit).toBe('Cab');
    expect(job.plow.phase).toBe('blocked');
  });

  it('allows driving straight to the booth after a turn and withholds the county bonus', () => {
    const { d, job, charge, tick } = crossing();
    charge();
    for (let i = 0; i < 750 && !job.status().ready; i++) {
      const target = Math.atan2(23.7 - d.y, 38.15 - d.x);
      const error = wrapAngle(target - d.heading);
      tick(Math.abs(error) < .55 ? 1 : 0, true, clamp(error * 5, -1, 1));
    }
    expect(job.touched).toBe(true);
    expect(job.county).toBe(false);
    expect(job.settle()).toBe(1550);
  });
});
