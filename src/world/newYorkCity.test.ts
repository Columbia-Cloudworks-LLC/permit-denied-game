import { describe, expect, it } from 'vitest';
import { ParticlePool } from '../fx/particles';
import { ArcadeRun } from '../game/arcade';
import { SIM_DT } from '../game/constants';
import { MapObjectives } from '../game/objectives';
import { projectsForCity } from '../game/overworld';
import { NewYorkMission } from '../game/newYorkMission';
import { applyCellDamage, stepStructures } from '../structure/building';
import type { Building } from '../structure/types';
import { biomeById } from './biomes';
import { climateById } from './climate';
import { countyAt, countyEnvironment } from './counties';
import { regionalPlacement } from './regionalCatalog';
import { regionById } from './regions';
import { traversalAt } from './terrain';
import { createTown } from './town';
import { missionTestTown } from './missionTestTown';
import { NEW_YORK_CITY } from './cityPlans/newYorkCity';

const region = regionById('US-NY')!, county = countyAt(region.id, 6)!;
const environment = countyEnvironment(region, 6);

function dispatchedCity() {
  return createTown({
    district: 'd30', seed: county.seed, campaign: county.level,
    biome: biomeById(environment.biomeId), climate: climateById(environment.climateId),
    regional: regionalPlacement(region, 6),
  });
}

// The route case exercises the full dispatch and mission. Rebuild every
// landmark, including all three sheds and both decks, for each damage case.
function newYork(town = missionTestTown(NEW_YORK_CITY, county.seed)) {
  const mission = projectsForCity('new-york-city', town)!;
  const arcade = new ArcadeRun(town, 'standard', 'gn-5128581');
  const list = new MapObjectives(town, arcade, county.level, 'new-york-city', undefined, mission);
  const get = (id: string) => town.buildings.find(b => b.archetypeId === id)!;
  const step = (gross = 0) => {
    mission.step(1);
    return list.step(gross + list.bonusPaid).cash;
  };
  return { town, mission, arcade, list, get, step };
}

function clear(b: Building) {
  for (const cell of b.cells) cell.state = 'gone';
}

describe('New York City · Special Permit Expired', () => {
  it('faces the sheds and keeps the Brooklyn detour accessible across the river', () => {
    const { town, mission, arcade, list, step } = newYork(dispatchedCity());
    expect([town.spawnX, town.spawnY, town.spawnHeading]).toEqual([62, 177, 0]);
    for (let x = 126; x <= 189; x++) expect(traversalAt(town.surface, x, 220)).toBe('open');
    expect(mission).toBeInstanceOf(NewYorkMission);
    expect(arcade.title).toBe('Special Permit Expired');
    expect(arcade.timeLimit(county.level.timeLimit)).toBe(240);
    expect(list.required.map(t => t.short)).toEqual(['Flatiron sheds', 'The Garden', '432 Park']);
    expect(list.extras).toHaveLength(8);
    expect(step()).toBe(0);
    expect(list.next?.detail).toBe('0/18 bays');
    expect(projectsForCity(undefined, town)).toBeUndefined();
    expect(new ArcadeRun(town, 'wrecking', 'gn-5128581').title).toBe('Wrecking Run');
  });

  it('requires the last bay, retargets out of order, and never makes salvage mandatory', () => {
    const { get, mission, list, step } = newYork();
    const [west, middle, east] = mission.projects[0].parts.map(p => p.building);
    clear(get('nyc-432-park'));
    clear(middle);
    expect(step()).toBe(0);
    expect(list.next?.target).toBe(west);
    expect(list.next?.detail).toBe('6/18 bays');
    clear(west);
    clear(get('nyc-garden'));
    clear(east);
    east.cells[0].state = 'intact';
    expect(step()).toBe(0);
    expect(list.next?.target).toBe(east);
    expect(list.next?.detail).toBe('17/18 bays');
    expect(list.ready).toBe(false);
    clear(east);
    expect(step()).toBe(2000 + 1750 + 1250 + 800 + 1200);
    expect(list.ready).toBe(true);
    expect(list.salvage).toBe(0);
    expect(step()).toBe(0);
    expect(mission.down).toBe(3);
  });

  it('charges only the lost bonuses, reacts once at Ray’s and counts only actual salvage', () => {
    const { town, get, mission, list, step } = newYork();
    const ny = mission as NewYorkMission;
    for (const id of ['nyc-rays', 'nyc-penn', 'chrysler-spire-tower']) get(id).cells[0].hp--;
    ny.step(1, { x: 114, y: 211 });
    expect(ny.notices[0]).toContain('Ray’s');
    expect(ny.standby).toContain('NO SERVICE');
    ny.step(2, { x: 80, y: 165 });
    expect(ny.standby).toBe('');
    expect(ny.notices.filter(line => line.includes('Ray’s'))).toHaveLength(1);
    clear(get('nyc-pearl'));
    get('nyc-bqe').retired = true;
    expect(step(15000)).toBe(3000);
    expect(step(15000)).toBe(0);
    expect(step(16000)).toBe(1500);
    expect(step(16000)).toBe(0);
    for (const b of town.buildings) if (b.archetypeId === 'nyc-shed') clear(b);
    clear(get('nyc-432-park'));
    clear(get('nyc-garden'));
    expect(step(16000)).toBe(1750 + 1200);
    expect(list.ready).toBe(true);
    expect(list.extras.filter(t => t.detail === 'Lost')).toHaveLength(3);
  });

  it('can actually drop both highway decks from ground level without touching the Promenade', () => {
    const { get, step } = newYork();
    const decks = get('nyc-bqe'), promenade = get('nyc-promenade'), particles = new ParticlePool();
    expect(new Set(decks.floorTiles.filter(t => t.floor > 0).map(t => t.floor))).toEqual(new Set([1, 2]));
    for (const c of decks.cells) if (!c.floor) applyCellDamage(decks, c, 100000, 1, 0, particles, []);
    for (let i = 0; i < 480; i++) stepStructures([decks, promenade], SIM_DT, particles, []);
    expect(step()).toBe(1500);
    expect(promenade.cells.every(c => c.state === 'intact')).toBe(true);
  });
});
