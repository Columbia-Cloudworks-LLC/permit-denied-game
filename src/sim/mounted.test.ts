import { describe, expect, it } from 'vitest';
import { authorityProfile } from '../game/authority';
import { careerLoadout, drivetrainTopSpeed, emptyProfile } from '../game/career';
import { CELL, DOZER, SIM_DT } from '../game/constants';
import { sweepSubsteps } from '../game/fixedStep';
import { createDozer } from '../vehicle/dozer';
import { createTraffic, obstacles } from '../vehicle/traffic';
import { DISTRICT, REGIONS } from '../world/regions';
import { createTown } from '../world/town';
import { createAuthority } from './authority';
import { MountedPatrol } from './mounted';
import { PileField } from './pile';
import { SpatialHash } from './spatial';
import type { SolidRef } from './worldSim';

function street() {
  const town = createTown({ seed: 19, populate: (t) => t });
  town.regionId = 'CA-BC';
  const traffic = (town.traffic = createTraffic(town, { civilians: 0, city: false }, true)!);
  const radio = (town.authority = createAuthority(town, authorityProfile(1)));
  const patrol = (radio.mounted = MountedPatrol.forTown(town)!);
  const d = createDozer(5, 16, 0);
  const hash = new SpatialHash<SolidRef>(2.4);
  const step = (frames: number) => {
    const n = sweepSubsteps(Math.abs(d.vx), SIM_DT, CELL);
    const dt = SIM_DT / n;
    for (let i = 0; i < frames * n; i++) {
      d.x += d.vx * dt;
      d.odo += d.vx * dt;
      patrol.step(town, d, hash, obstacles(town, d, traffic), dt);
    }
  };
  step(1);
  const lead = patrol.riders.find((p) => p.id === 0)!;
  return { town, traffic, radio, patrol, d, hash, step, lead };
}

describe('Mounted county patrol', () => {
  it('requires Canadian dispatch, including on deserted streets, independent of the season or state abbreviation', () => {
    const { radio, traffic, patrol } = street();
    expect(patrol.riders).toHaveLength(2);
    for (const r of [...REGIONS, DISTRICT])
      expect(!!MountedPatrol.forTown({ regionId: r.id, authority: radio, traffic })).toBe(r.country === 'CA');
    for (const regionId of [undefined, 'CA', 'CA-ZZ', 'US-CA', 'US-AK'])
      expect(MountedPatrol.forTown({ regionId, authority: radio, traffic })).toBeUndefined();
    expect(MountedPatrol.forTown({ regionId: 'CA-ON', traffic })).toBeUndefined();
    expect(MountedPatrol.forTown({ regionId: 'CA-ON', authority: radio })).toBeUndefined();
  });
  it.each([0, 5, 7])('moves clear of a level %i drivetrain before the blade arrives', (level) => {
    const { patrol, d, step, lead } = street();
    d.vx = drivetrainTopSpeed(level);
    for (let i = 0; i < 3 / SIM_DT && lead.x - d.x > DOZER.bladeReach + DOZER.bladeDepth + 0.42; i++) step(1);
    expect(patrol.stats.dodges).toBeGreaterThan(0);
    expect(Math.abs(lead.y - d.y)).toBeGreaterThan(DOZER.bladeHalf);
    expect(patrol.stats.catches).toBe(0);
    expect(lead.retreat).toBe(0);
  });
  it('picks the other shoulder when a wall cuts off the usual escape', () => {
    const { patrol, d, step, lead, hash } = street();
    hash.insert(12, 14, 12, 1, { kind: 'cell', order: 0, x: 12, y: 14, w: 12, d: 1 });
    d.vx = drivetrainTopSpeed(0);
    step(Math.ceil(13 / d.vx / SIM_DT));
    expect(lead.y).toBeGreaterThan(d.y + DOZER.bladeHalf);
    expect(patrol.stats.catches).toBe(0);
  });
  it('breaks an intercept on a direct high speed pass once, then leaves the other rider in play', () => {
    const { patrol, d, step, radio, lead } = street();
    d.vx = drivetrainTopSpeed(10);
    step(Math.ceil(17 / d.vx / SIM_DT));
    expect(lead.retreat).toBeGreaterThan(0);
    expect(patrol.stats.catches).toBe(1);
    expect(radio.cues).toEqual(['mountie-beaten']);
    d.vx = 0;
    step(Math.ceil(4 / SIM_DT));
    expect(patrol.riders.map((r) => r.id)).toEqual([1]);
  });
  it('requires both actual overlap and enough speed even with a fully upgraded blade', () => {
    const near = (speed: number, hydraulics: number, offset: number) => {
      const { patrol, d, step, lead } = street();
      const profile = emptyProfile();
      profile.coreUpgrades.hydraulics = hydraulics;
      d.bladeWidthMul = careerLoadout(profile).bladeWidthMul;
      d.vx = speed;
      lead.x = d.x + DOZER.bladeReach + DOZER.bladeDepth + 0.42;
      lead.y += offset;
      step(1);
      return patrol.stats.catches;
    };
    expect(near(0, 10, 0)).toBe(0);
    expect(near(drivetrainTopSpeed(0), 10, 0)).toBe(0);
    expect(near(drivetrainTopSpeed(5), 0, 0)).toBe(0);
    expect(near(drivetrainTopSpeed(5), 10, 0)).toBe(1);
    expect(near(51.2, 10, 4)).toBe(0);
  });
  it('telegraphs one shared lasso then releases it on timeout, distance or cover', () => {
    for (const reason of ['time', 'distance', 'wall']) {
      const { patrol, d, step, lead, radio, hash } = street();
      step(Math.ceil(3 / SIM_DT));
      expect(patrol.stats.casts).toBe(0);
      d.odo = 2;
      lead.x = d.x;
      lead.y = d.y - 4.1;
      step(1);
      expect(lead.cast).toBeGreaterThan(0);
      expect(patrol.bound).toBe(false);
      step(Math.ceil(1 / SIM_DT));
      expect(patrol.bound).toBe(true);
      expect(radio.cues).toEqual(['lasso']);
      if (reason === 'distance') d.x += 10;
      if (reason === 'wall')
        hash.insert(1, 13, 10, 0.4, { kind: 'cell', order: 1, x: 1, y: 13, w: 10, d: 0.4 });
      step(reason === 'time' ? Math.ceil(1.55 / SIM_DT) : 1);
      expect(patrol.bound).toBe(false);
      expect(patrol.stats.casts).toBe(1);
    }
  });
  it('keeps a driver on an elevated road out of reach of ground patrols', () => {
    const { patrol, d, step, lead } = street();
    d.deckId = 'overpass';
    d.vx = drivetrainTopSpeed(10);
    step(Math.ceil(15 / d.vx / SIM_DT));
    d.vx = 0;
    lead.x = d.x;
    lead.y = d.y - 4;
    step(Math.ceil(3 / SIM_DT));
    expect(patrol.stats.catches).toBe(0);
    expect(patrol.stats.dodges).toBe(0);
    expect(patrol.stats.casts).toBe(0);
  });
  it('jumps a low rubble ridge during an escape', () => {
    const { town, patrol, step, lead } = street();
    const pile = (town.pile = new PileField(0, 0, 32, 32));
    // Put a half-unit ridge across the escape path three metres ahead.
    for (let row = 25; row <= 26; row++) pile.height.fill(0.5, row * pile.cols, (row + 1) * pile.cols);
    lead.dodge = 0.6;
    lead.escape = -Math.PI / 2;
    step(Math.ceil(0.3 / SIM_DT));
    expect(lead.hop).toBeGreaterThan(0);
    expect(patrol.stats.jumps).toBe(1);
    step(Math.ceil(0.6 / SIM_DT));
    expect(lead.hop).toBe(0);
    expect(lead.y).toBeLessThan(12.5);
  });
  it('only replaces missing riders on a new response wave', () => {
    const { radio, patrol, step, lead, d } = street();
    patrol.riders.pop();
    // Reinforcements need a clear approach from 28 units out.
    d.x = 1;
    step(5);
    expect(patrol.riders).toEqual([lead]);
    radio.waves++;
    step(5);
    expect(patrol.riders).toHaveLength(2);
    expect(patrol.riders[0]).toBe(lead);
    expect(patrol.riders[1]!.id).toBe(1);
  });
  it('withdraws when headquarters goes offline and ignores later waves', () => {
    const { radio, patrol, step } = street();
    radio.level = 'offline';
    radio.waves++;
    step(Math.ceil(4 / SIM_DT));
    expect(patrol.riders).toHaveLength(0);
    expect(patrol.bound).toBe(false);
  });
});
