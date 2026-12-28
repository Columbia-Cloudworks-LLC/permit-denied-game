import { describe, expect, it } from 'vitest';
import { campaignLevelById } from '../game/campaign';
import { SIM_DT } from '../game/constants';
import { hashSeed } from '../game/rng';
import { trafficDemand } from '../game/trafficPreference';
import { createDozer } from '../vehicle/dozer';
import { createTraffic, obstacles } from '../vehicle/traffic';
import { emptyGrassGrid } from '../world/terrain';
import { createTown } from '../world/town';
import { PileField } from './pile';
import { Pedestrians } from './pedestrians';
import { Condition } from './massCrowd';

function rally(autumn = false, maximumOccupancy = true, civilians = 12, mapSeed?: number) {
  const town = createTown({ seed: hashSeed('US-DE#5'), populate: (t) => t });
  town.maxX = town.maxY = 96;
  town.spawnX = town.spawnY = 48;
  town.spawnHeading = 0;
  town.pile = new PileField(0, 0, 96, 96);
  town.surface = emptyGrassGrid(0, 0, 96, 96);
  town.season = autumn ? 'autumn' : 'summer';
  town.regionId = 'US-DE';
  const config = { city: true, civilians, maximumOccupancy };
  town.traffic = createTraffic(town, config, true);
  const life = new Pedestrians(town, config, mapSeed);
  const traffic = obstacles(town, createDozer(48, 48, 0), town.traffic!);
  const advance = (n: number) => {
    for (let i = 0; i < n; i++) life.step(town, traffic, SIM_DT);
  };
  return { town, life, m: life.crowd!, traffic, advance };
}

describe('Maximum Occupancy', () => {
  it('preserves the vehicle budget and leaves ordinary, empty and ineligible towns free of outbreaks', () => {
    expect(trafficDemand(22, 'sandbox', 'maximum')).toBe(22);
    expect(rally(false, false).m).toBeUndefined();
    expect(rally(true, true, 0).m).toBeUndefined();
    const { life, m, advance } = rally();
    expect(m.count).toBe(2500);
    expect(life.encounter?.kind).not.toBe('zombie');
    advance(90);
    expect(m.stats.exposures).toBe(0);
    expect(m.load).toBe(0);
    expect(m.exposeWalker(m.x[0], m.y[0])).toBe(false);
    const other = rally(true, true, 12, 1);
    expect(other.m.count).toBe(2500);
    expect(other.m.contagious).toBe(false);
    expect(other.life.encounter?.kind).not.toBe('zombie');
  });
  it('spreads a collapse alarm outward, then regroups survivors', () => {
    const { m, life, advance } = rally();
    const x = m.x[0] - 1,
      y = m.y[0];
    life.react([{ kind: 'collapse', x, y, z: 0, mag: 1 }]);
    const far = m.x.findIndex((px, i) => i < m.count && Math.hypot(px - x, m.y[i] - y) > 17);
    const mid = m.x.findIndex((px, i) => i < m.count && Math.abs(Math.hypot(px - x, m.y[i] - y) - 12) < 0.5);
    expect(m.stats.scatter).toBeGreaterThan(500);
    expect(m.panic[far]).toBe(0);
    expect(m.panic[mid]).toBeGreaterThan(0);
    advance(18);
    expect(m.vx[0]).toBeGreaterThan(1);
    expect(Math.abs(m.vx[mid])).toBeLessThan(1);
    advance(54);
    expect(Math.hypot(m.vx[mid], m.vy[mid])).toBeGreaterThan(1);
    advance(220);
    expect(m.panic[0]).toBe(0);
  });
  it('tosses signs only on real blade contact, skipping the forecast and elevated decks', () => {
    const { m, traffic, advance } = rally();
    const i = m.sign.findIndex(Boolean);
    const car = { ...traffic.dozer, x: m.x[i], y: m.y[i], speed: 8, vx: 8 };
    traffic.all.push(car);
    advance(1);
    expect(m.stats.deflections).toBe(0);
    Object.assign(traffic.dozer, { ...car, deck: 'overpass' });
    advance(1);
    expect(m.stats.deflections).toBe(0);
    traffic.dozer.deck = undefined;
    advance(1);
    expect(m.lift[i]).toBeGreaterThan(0);
    expect(m.toss[i]).toBeGreaterThan(0);
    expect(m.load).toBe(0);
    traffic.dozer.x = 48;
    advance(60);
    expect(m.lift[i]).toBe(0);
    expect(m.sign[i]).toBe(0);
  });
  it('incubates contact cases, recruits outdoor walkers and ends the whole event together', () => {
    const { m, life, advance } = rally(true, false);
    expect(m.count).toBe(240);
    expect(life.encounter?.kind).toBe('zombie');
    advance(45);
    expect(m.stats.exposures).toBeGreaterThan(0);
    expect(m.infected).toBe(0);
    const p = life.encounter!.members[0];
    expect(m.exposeWalker(p.x, p.y)).toBe(true);
    expect(m.exposeWalker(30, 30)).toBe(false);
    expect(m.condition[240]).toBe(Condition.Exposed);
    const initial = m.stats.exposures;
    advance(120);
    expect(m.condition[240]).toBe(Condition.Undead);
    expect(m.infected).toBeGreaterThan(initial);
    expect(m.nearHorde(p.x, p.y)).toBe(true);
    life.encounter!.age = 47.99;
    advance(3);
    expect(life.encounter).toBeUndefined();
    expect(m.infected).toBe(0);
    expect(m.load).toBe(0);
    expect(m.exposeWalker(p.x, p.y)).toBe(false);
    expect(m.condition).not.toContain(Condition.Exposed);
    expect(m.condition.slice(0, m.count)).not.toContain(Condition.Undead);
  });
  it('moves an exposed party member into the horde once and leaves people indoors alone', () => {
    const town = createTown({
      district: 'd30',
      campaign: campaignLevelById('city-borough'),
      seed: hashSeed('US-DE#5'),
      season: 'autumn',
    });
    town.regionId = 'US-DE';
    const config = { city: true, civilians: 12 };
    town.traffic = createTraffic(town, config);
    const life = new Pedestrians(town, config);
    const traffic = obstacles(town, createDozer(town.spawnX, town.spawnY, town.spawnHeading), town.traffic!);
    const event = life.encounter!;
    const point = event.members[0];
    const walker = life.people.find((p) => p.companion && !p.path.door && !p.inside)!;
    const party = walker.companion!.group;
    const inside = life.people.find((p) => p !== walker && !p.companion)!;
    inside.inside = 2;
    for (const p of [walker, inside]) {
      p.x = point.x;
      p.y = point.y;
    }
    event.age = 1;
    const population = life.people.length + life.crowd!.count;
    life.step(town, traffic, SIM_DT);
    expect(life.people.includes(walker)).toBe(false);
    expect(life.people.includes(inside)).toBe(true);
    expect(party.members).toHaveLength(0);
    expect(life.people.length + life.crowd!.count).toBe(population);
    expect(life.crowd!.stats.transfers).toBeGreaterThan(0);
  });
  it('keeps rounded positions inside the outer ring after a long flight from a collapse', () => {
    const { m, advance, traffic, life } = rally();
    // This sequence previously took a walker to 76.440002 at tick 283,
    // just across the boundary of the last valid column.
    m.count = 500;
    for (let step = -120; step < 430; step++) {
      traffic.dozer.x = 48 + 10 * Math.sin(step * SIM_DT);
      traffic.dozer.vx = 10 * Math.cos(step * SIM_DT);
      traffic.dozer.speed = Math.abs(traffic.dozer.vx);
      if (step === 180) life.react([{ kind: 'collapse', x: 61, y: 52, z: 0, mag: 1 }]);
      advance(1);
      expect(m.x.subarray(0, m.count).every((x) => Math.abs(x - 48) < 28.44)).toBe(true);
      expect(m.y.subarray(0, m.count).every((y) => Math.abs(y - 48) < 28.44)).toBe(true);
    }
  });
  it('repeats the same outbreak and track pressure from the same inputs', () => {
    const run = () => {
      const { m, advance, traffic, life } = rally(true);
      advance(140);
      traffic.dozer.x = 59;
      advance(1);
      expect(m.load).toBeGreaterThan(0);
      life.react([{ kind: 'blast', x: 65, y: 51, z: 0, mag: 1 }]);
      advance(45);
      const f = life.encounter!.field;
      expect(f.target).toBe(f.cell(65, 51));
      return [m.x, m.y, m.condition, m.load, m.stats];
    };
    expect(run()).toEqual(run());
  });
});
