import { describe, expect, it } from 'vitest';
import { SIM_DT } from '../game/constants';
import { legendFor } from '../game/legendJobs';
import { parseSessionFromSearch } from '../game/session';
import type { WorldEvent } from '../structure/types';
import { createDozer } from '../vehicle/dozer';
import { emptyGrassGrid } from '../world/terrain';
import { createTown } from '../world/town';
import { PileField } from './pile';
import { Pedestrians } from './pedestrians';

function county(regionId: string, civilians = 12, job = true, mapSeed = 1, autumn = false) {
  const town = createTown({
    seed: 123,
    ...(regionId === 'US-WV' ? {} : { populate: (t: ReturnType<typeof createTown>) => t }),
  });
  if (regionId !== 'US-WV') {
    town.maxX = town.maxY = 96;
    town.spawnX = town.spawnY = 48;
    town.spawnHeading = 0;
    town.pile = new PileField(0, 0, 96, 96);
    town.surface = emptyGrassGrid(0, 0, 96, 96);
  }
  town.regionId = regionId;
  town.season = autumn ? 'autumn' : 'summer';
  const life = new Pedestrians(town, { civilians, city: true, legends: job ? true : undefined }, mapSeed);
  const run = life.legend!;
  const d = createDozer(town.spawnX, town.spawnY, town.spawnHeading);
  const advance = (n: number, events: WorldEvent[] = []) => {
    let cash = 0;
    for (let i = 0; i < n; i++) cash += run.step(town, d, i === 0 ? events : [], SIM_DT);
    return cash;
  };
  return { life, run, d, advance };
}
describe('Local Legends', () => {
  it('restricts the five jobs by region and keeps Deserted maps empty', () => {
    expect(['US-MT', 'CA-ON', 'US-FL', 'US-AK', 'US-WV', 'US-TX', 'US-DC', 'other'].map(legendFor)).toEqual([
      'bison',
      'goose',
      'gator',
      'bigfoot',
      'moth',
      undefined,
      undefined,
      undefined,
    ]);
    expect(county('US-KS', 0).run).toBeUndefined();
    expect(county('US-IL').run).toBeUndefined();
    expect(parseSessionFromSearch('?mode=sandbox&legends=1').legends).toBe(true);
    for (const mode of ['challenge', 'sandbox&traffic=deserted'])
      expect(parseSessionFromSearch('?mode=' + mode + '&legends=1').legends).toBeUndefined();
  });
  it('gives the existing seasonal and Canadian encounters priority over wild sightings', () => {
    // With town seed 123, map seed 13 wins both the sighting roll and
    // the old Autumn roll. Summer in Canada retains the moose instead.
    const fall = county('CA-BC', 12, false, 13, true);
    expect(fall.life.encounter?.kind).toBe('zombie');
    expect(fall.run).toBeUndefined();
    const summer = county('CA-BC', 12, false, 13);
    expect(summer.life.encounter?.kind).toBe('moose');
    expect(summer.run).toBeUndefined();
    const reserved = county('CA-BC', 12, true, 13, true);
    expect(reserved.life.encounter).toBeUndefined();
    expect(reserved.run.kind).toBe('goose');
  });
  it('makes free-roam sightings repeatable and never credits the contract reward', () => {
    const { run, d, advance } = county('US-LA', 12, false, 9);
    expect(run.contract).toBe(false);
    expect(run.animals).toEqual(county('US-LA', 12, false, 9).run.animals);
    d.x += 7;
    advance(80);
    d.x -= 11;
    expect(advance(330)).toBe(0);
    expect(run.result).toBe('spotted');
    expect(county('US-OR', 12, false, 2).run).toBeUndefined();
  });
  it('requires a stopped dozer, waits for six birds and rewards patience with a secret, never extra cash', () => {
    const { run, d, advance } = county('CA-BC');
    Object.assign(d, run.marks[1]);
    d.bladeDown = true;
    expect(advance(190)).toBe(0);
    expect(run.progress).toBe(0);
    d.bladeDown = false;
    expect(advance(480)).toBe(350);
    expect(run.animals.filter((p) => p.arrived)).toHaveLength(6);
    expect(advance(240)).toBe(0);
    expect(run.gold?.id).toBe(6);
    expect(advance(420)).toBe(0);
    expect(run.visible).toBe(false);
  });
  it('steers a herd to the pen and pays for five arrivals only once', () => {
    const { run, d, advance } = county('US-KS');
    expect(advance(60)).toBe(0);
    expect(run.progress).toBe(0);
    d.x += 8;
    expect(advance(350)).toBe(650);
    expect(run.animals.filter((a) => a.arrived).length).toBeGreaterThanOrEqual(5);
    expect(advance(300)).toBe(0);
  });
  it('lures the gator back to the starting point', () => {
    const { run, d, advance } = county('US-LA');
    expect(advance(60)).toBe(0);
    expect(run.phase).toBe(0);
    d.x += 7;
    expect(advance(75)).toBe(0);
    expect(run.phase).toBe(1);
    d.x -= 11;
    expect(advance(330)).toBe(500);
    expect(advance(100)).toBe(0);
  });
  it('requires ordered tracks and an uninterrupted still shot', () => {
    const { run, d, advance } = county('US-OR');
    Object.assign(d, run.marks[1]);
    advance(60);
    expect(run.phase).toBe(0);
    for (const mark of run.marks) {
      Object.assign(d, mark);
      advance(1);
    }
    expect(run.animals).toHaveLength(1);
    d.vx = 2;
    expect(advance(120)).toBe(0);
    d.vx = 0;
    expect(advance(80)).toBe(0);
    d.bladeDown = true;
    advance(1);
    d.bladeDown = false;
    expect(advance(80)).toBe(0);
    expect(advance(20)).toBe(750);
    expect(advance(90)).toBe(0);
  });
  it('draws Mothman only after a nearby breach and lands on a stationary signal', () => {
    const { run, d, advance } = county('US-WV');
    const breach: WorldEvent = { kind: 'breach', x: d.x + 30, y: d.y, z: 0, mag: 1 };
    advance(20, [breach]);
    expect(run.animals).toHaveLength(0);
    expect(advance(185, [{ ...breach, x: d.x + 3 }])).toBe(0);
    expect(run.animals).toHaveLength(1);
    d.bladeDown = true;
    expect(advance(120)).toBe(900);
    expect(advance(120)).toBe(0);
  });
  it('ends at sixty seconds and rejects late completion', () => {
    const { run, advance, d } = county('US-LA');
    expect(advance(3600)).toBe(0);
    expect(run.result).toBe('expired');
    d.x += 7;
    advance(60);
    d.x -= 12;
    expect(advance(360)).toBe(0);
  });
});
