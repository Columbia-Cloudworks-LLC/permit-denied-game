import { bladePoints, createDozer } from '../vehicle/dozer';
import type { WorldEvent } from '../structure/types';
import { DOZER, FLOOR_Z, SIM_DT } from '../game/constants';
import { METRES_PER_UNIT as M } from './cityPlans/districtScale';
import { precinct } from './cityPlans/ottawaInfill';
import { LOCKS, gateY, OttawaLocks } from '../sim/ottawaLocks';
import { CountyProgress } from '../game/countyProgress';
import { CANADA_ZONES, ottawaReferences, visitedCounties } from '../game/districtReferences';
import { OttawaMission } from '../game/ottawaMission';
import { publicStreetsReachable } from './roads';
import { prepareSiteArt } from './cityPlans/siteArt';
import { heightAt } from './elevation';
import { expect, it } from 'vitest';
import { countyAt, placementForRules, resolveCountyLink } from '../game/overworld';
import { parseSessionFromSearch } from '../game/session';
import { biomeById } from './biomes';
import { climateById } from './climate';
import { validateTown } from './districts';
import { createTown } from './town';
import { OTTAWA_ID as id } from '../game/nationalCapital';
import { survey } from './cityPlans/ottawaInfill';

function ottawa(mode = 'challenge', season = 'summer') {
  const link = '?mode=' + mode + '&weather=clear&season=' + season + '&destination=' + id;
  const rules = parseSessionFromSearch(link);
  resolveCountyLink(rules, link);
  const county = countyAt('CA-ON', 7, id)!;
  return createTown({
    seed: rules.seed,
    district: rules.district,
    campaign: county.level,
    regional: placementForRules(rules),
    season: rules.season,
    weather: rules.weather,
    biome: biomeById(rules.biomeId!),
    climate: climateById(rules.climateId!),
  });
}

const completed = (...codes: string[]) =>
  codes.flatMap((code) => Array.from({ length: 7 }, (_, i) => 'CA-' + code + '#' + (i + 1)));
const progress = (cleared: string[], places: string[] = []) => {
  let data = JSON.stringify({ cleared, places });
  const store = {
    getItem: () => data,
    setItem: (_key: string, value: string) => {
      data = value;
    },
  };
  const read = () => new CountyProgress(store);
  return { p: read(), read };
};
it('only credits an entire province or territory and keeps the two capitals independent', () => {
  const codes = Object.values(CANADA_ZONES).join(' ').split(' ');
  expect(new Set(codes).size).toBe(13);
  expect(codes).toHaveLength(13);
  const keys = completed('YT', 'NT', 'SK', 'NU', 'NB', 'NL');
  const other = completed('BC', 'AB', 'MB', 'ON', 'NS', 'NL');
  for (const kind of ['challenge', 'sandbox'] as const) {
    expect(progress(keys).p.isUnlocked(kind, 'CA-ON', 7, id)).toBe(true);
    expect(progress(other).p.isUnlocked(kind, 'CA-ON', 7, id)).toBe(true);
    for (let i = 0; i < 6; i++) {
      const mixed = keys.filter((_, j) => j !== 7 * i);
      const { p } = progress([...mixed, ...completed('PE', 'AB', 'QC').filter((k) => !k.endsWith('7')), 'US-DC#6']);
      expect(p.isUnlocked(kind, 'CA-ON', 7, id)).toBe(false);
      expect(p.markCleared('CA-ON', 7, id)).toBeUndefined();
    }
    expect(progress(keys).p.isUnlocked(kind, 'US-DC', 6)).toBe(false);
  }
  const { p } = progress(['CA-AB#4', 'CA-NT#2', 'CA-NT#3']);
  expect(ottawaReferences(p, new Set(['CA-BC#4']))[0]).toMatchObject({ postal: 'BC', count: 0 });
  expect(p.ottawaReferences()[1]).toMatchObject({ zone: 'Mountain', postal: 'NT', count: 2 });
  expect(p.ottawaReferences()[2]).toMatchObject({ name: '', count: 0 });
  expect(visitedCounties(new Set([id])).size).toBe(0);
});
it('preserves legacy Ottawa clears, keeps Toronto playable and saves national wins separately', () => {
  const legacy = progress(completed('ON').slice(0, 6), [id]).p;
  expect(legacy.isCleared('CA-ON', 7)).toBe(true);
  expect(legacy.ottawaCleared).toBe(false);
  expect(legacy.isUnlocked('challenge', 'CA-ON', 7, id)).toBe(false);
  const province = progress(completed('ON').slice(0, 6)).p;
  expect(province.isUnlocked('challenge', 'CA-ON', 7, 'gn-6167865')).toBe(true);
  expect(province.markCleared('CA-ON', 7, 'gn-6167865')).toBe('first');
  expect(province.clearedCount('CA-ON')).toBe(7);
  const { p, read } = progress(completed('BC', 'AB', 'MB', 'QC', 'PE', 'NL'));
  expect(p.markCleared('CA-ON', 7, id)).toBe('first');
  expect(read().ottawaCleared).toBe(true);
  expect(read().markCleared('CA-ON', 7, id)).toBe('repeat');
  expect(read().isCleared('CA-ON', 7)).toBe(false);
  expect(read().totalCleared()).toBe(42);
  p.clearAll();
  expect(read().isUnlocked('sandbox', 'CA-ON', 7, id)).toBe(false);
});

function runFlight(locks: OttawaLocks, order: number[]) {
  const notes: WorldEvent[] = [];
  const d = createDozer(LOCKS.winch, 500, Math.PI / 2);
  for (const i of order) {
    d.bladeDown = true;
    d.y += gateY(i) - bladePoints(d)[2].y;
    locks.step(d, SIM_DT, d.x, d.y, notes);
    d.bladeDown = false;
    for (let frame = 0; frame < 210; frame++) locks.step(d, SIM_DT, d.x, d.y, notes);
    expect(locks.chambers[i].opened).toBe(true);
  }
  return notes;
}
it('requires the blade and physically opens each mitre pair, in either direction', () => {
  expect(LOCKS.length * M).toBeCloseTo(49.9);
  expect(LOCKS.width * M).toBeCloseTo(9.7);
  expect(LOCKS.rise * LOCKS.count * M).toBeCloseTo(24.1);
  const locks = new OttawaLocks(),
    d = createDozer(LOCKS.winch, LOCKS.low, Math.PI / 2);
  for (let i = 0; i < 2000; i++) {
    d.y += 0.1;
    locks.step(d, SIM_DT, d.x, d.y - 0.1, []);
  }
  expect(locks.tripped).toBe(0);
  const fork = locks.fork();
  const notes = runFlight(locks, [7, 6, 5, 4, 3, 2, 1, 0]);
  expect(locks.cleared).toBe(8);
  expect(notes.filter((e) => e.yardCue === 'splash').length).toBeGreaterThanOrEqual(16);
  expect(locks.discharged).toBeCloseTo(49.9 * 9.7 * 24.1, 3);
  expect(fork.tripped).toBe(0);
  runFlight(fork, [0, 2, 4, 6, 1, 3, 5, 7]);
  expect(fork.cleared).toBe(8);
  // A mid-flight opening can still be discharging into lower chambers.
  const held = fork.chambers.reduce((sum, c) => sum + c.head, 0) * LOCKS.length * LOCKS.width * M ** 3;
  expect(fork.discharged + held).toBeCloseTo(locks.discharged, 4);
  for (let i = 0; i < 1800; i++) fork.step(d, SIM_DT, d.x, d.y, notes);
  expect(fork.discharged).toBeCloseTo(locks.discharged);
});
it('holds a rig at a closed gate, gives way after venting, and keeps the upper canal impounded', () => {
  const locks = new OttawaLocks(),
    d = createDozer(LOCKS.x, gateY(4) - 0.9, Math.PI / 2);
  const events: WorldEvent[] = [];
  d.vy = 4;
  locks.step(d, SIM_DT, d.x, d.y - 0.1, events);
  expect(d.vy).toBe(0);
  expect(locks.tripped).toBe(0);
  d.bladeDown = true;
  for (let step = 0; step < 220; step++) locks.step(d, SIM_DT, d.x, d.y, events);
  expect(locks.cleared).toBe(1);
  d.y = gateY(4);
  d.vy = 4;
  locks.step(d, SIM_DT, d.x, d.y - 0.1, events);
  expect(d.vy).toBeGreaterThan(0);
  expect(d.vy).toBeLessThan(4);
  d.y = gateY(8) - 0.7;
  locks.step(d, SIM_DT, d.x, d.y - 0.1, events);
  expect(d.vy).toBe(0);
  expect(locks.tripped).toBe(1);
});
it.each(['summer', 'winter'])(
  'keeps the entire Ottawa street network, eight towpath controls and full-scale buildings playable in %s',
  async (season) => {
    await prepareSiteArt(id);
    const town = ottawa(season === 'summer' ? 'challenge' : 'sandbox', season);
    expect(town.season).toBe(season);
    expect(town.buildings.length).toBeGreaterThan(1000);
    expect(town.buildings.reduce((n, b) => n + b.cells.length, 0)).toBeLessThan(200000);
    const grade = town.network.grade!;
    expect([grade.cols - 1, grade.rows - 1]).toEqual([1040, 1000]);
    expect([town.spawnX, town.spawnY]).toEqual([461, 733]);
    expect(publicStreetsReachable(town.network, town.spawnX, town.spawnY)).toBe(true);
    expect(validateTown(town).issues).toEqual([]);
    expect(DOZER.length * M).toBeCloseTo(4.7);
    expect(precinct.peace[5]).toBe(92.2);
    const paint = (name: string) => town.buildings.find((b) => b.name === name)!.placeModel!;
    const tower = paint('Peace Tower'),
      centre = paint('Centre Block');
    expect(tower.depth).toBeGreaterThan(centre.depth);
    expect(tower.distant!.depth).toBeGreaterThan(centre.distant!.depth);
    for (const [name, , , , , h] of Object.values(precinct)) {
      const b = town.buildings.find((b) => b.name === name)!;
      const s = survey.get(b)!;
      expect(s.height).toBe(h);
      expect(b.placeModel).toBeDefined();
      expect(Math.abs(b.cellSize * b.w * M - s.width), name + ' width').toBeLessThan(1.7);
      expect(Math.abs(b.cellSize * b.d * M - s.depth), name + ' depth').toBeLessThan(1.7);
      expect(Math.abs(b.floors * FLOOR_Z * M - h)).toBeLessThan((FLOOR_Z * M) / 2 + 0.01);
    }
    const locks = town.ottawaLocks!;
    expect(locks.cleared).toBe(0);
    expect(heightAt(grade, LOCKS.winch, gateY(8)) - heightAt(grade, LOCKS.winch, gateY(0))).toBeCloseTo(24.1 / M, 1);
    const mission = new OttawaMission(town);
    mission.step(0);
    expect(mission.noticeTarget?.y).toBeCloseTo(gateY(7) - 0.5);
    runFlight(locks, [0, 1, 2, 3, 4, 5, 6, 7]);
    mission.step(33);
    expect(mission.down).toBe(1);
    expect(mission.noticeTarget).toBeUndefined();
    for (const job of mission.projects) for (const part of job.parts) part.building.retired = true;
    mission.step(60);
    expect(mission.down).toBe(4);
    expect(mission.extras.every((e) => e.earned())).toBe(true);
    town.buildings.find((b) => b.name === 'Peace Tower')!.cells[0].hp = 0;
    expect(mission.extras[0].earned()).toBe(false);
  },
  60000,
);
