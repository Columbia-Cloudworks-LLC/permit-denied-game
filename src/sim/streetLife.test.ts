import { describe, expect, it } from 'vitest';
import { authorityProfile } from '../game/authority';
import { SIM_DT } from '../game/constants';
import { createDozer } from '../vehicle/dozer';
import { createTraffic, obstacles, stepTraffic } from '../vehicle/traffic';
import { biomeById } from '../world/biomes';
import { createRelief } from '../world/elevation';
import { legacyJunctions } from '../world/streetSurvey';
import { footpaths } from '../world/footpaths';
import { RoadBuilder } from '../world/roads';
import { emptyGrassGrid } from '../world/terrain';
import { createTown } from '../world/town';
import { createAuthority } from './authority';
import { LegendRun } from './legends';
import { MountedPatrol } from './mounted';
import { Pedestrians } from './pedestrians';
import { PileField } from './pile';
import { SpatialHash } from './spatial';
import type { SolidRef } from './worldSim';

function block(region = 'CA-BC', civilians = 6) {
  const t = createTown({ seed: 123, populate: (x) => x });
  t.regionId = region;
  t.maxX = t.maxY = 96;
  t.spawnX = t.spawnY = 48;
  t.spawnHeading = 0;
  t.pile = new PileField(0, 0, 96, 96);
  t.surface = emptyGrassGrid(0, 0, 96, 96);
  const b = new RoadBuilder();
  const a = b.node(12, 48),
    z = b.node(82, 48);
  b.segment(a, z, [a, z], { roadClass: 'commercial', width: 5.6 });
  t.network = b.finish();
  const config = { city: true, civilians, maximumOccupancy: true, legends: true as const };
  const state = (t.traffic = createTraffic(t, config, true)!);
  const life = (t.pedestrians = new Pedestrians(t, config));
  const radio = (t.authority = createAuthority(t, authorityProfile(1)));
  const patrol = (radio.mounted = MountedPatrol.forTown(t));
  const d = createDozer(48, 48, 0);
  const obs = obstacles(t, d, state);
  return { t, state, life, patrol, d, obs };
}

describe('Shared streets', () => {
  it('walks on closed local roads without starting through traffic', () => {
    const { t, state, life, d } = block();
    expect(state.exits).toHaveLength(0);
    expect(life.people.length).toBeGreaterThan(5);
    expect(life.groups.length).toBeGreaterThan(0);
    const before = life.people.map((p) => p.x);
    for (let i = 0; i < 90; i++) stepTraffic(t, d, SIM_DT);
    expect(life.people.some((p, i) => Math.abs(p.x - before[i]) > 0.1)).toBe(true);
    expect(t.vehicles).toHaveLength(0);
  });
  it('makes a galloping patrol clear space around walkers and demonstrators', () => {
    const { t, life, d, patrol, obs } = block();
    patrol!.step(t, d, new SpatialHash<SolidRef>(2.4), obs, SIM_DT);
    const rider = patrol!.riders[0],
      m = life.crowd!;
    const walker = life.people.find((p) => !p.companion && Math.abs(p.x - d.x) > 9)!;
    life.step(t, obs, SIM_DT);
    life.step(t, obs, SIM_DT);
    Object.assign(rider, { x: walker.x - 1, y: walker.y, vx: 5, vy: 0 });
    life.step(t, obs, SIM_DT);
    expect(walker.panic).toBeGreaterThan(0);
    const target = m.x.findIndex(
      (v, i) => i < m.count && Math.hypot(v - d.x, m.y[i] - d.y) > 12 && !m.panic[i],
    );
    expect(target).toBeGreaterThanOrEqual(0);
    Object.assign(rider, { x: m.x[target] - 1, y: m.y[target] });
    for (let i = 0; i < 6; i++) life.step(t, obs, SIM_DT);
    expect(m.panic[target]).toBeGreaterThan(0);
  });
  it.each(['CA-BC', 'US-KS', 'US-FL', 'US-OR'])(
    'keeps %s contract markers clear at maximum occupancy',
    (region) => {
      const { life } = block(region),
        m = life.crowd!,
        job = life.legend!;
      expect(m.count).toBeGreaterThan(1000);
      expect(job.contract).toBe(true);
      expect(life.encounter).toBeUndefined();
      for (const p of job.marks) {
        let min = Infinity;
        for (let i = 0; i < m.count; i++) min = Math.min(min, Math.hypot(m.x[i] - p.x, m.y[i] - p.y));
        expect(min).toBeGreaterThan(1.22);
      }
    },
  );
  it('marks and connects paved city junctions across biomes while leaving rural approaches unmarked', () => {
    const { t } = block('US-TX');
    t.biome = biomeById('arid-scrub')!;
    const roads = new RoadBuilder();
    const center = roads.node(48, 48);
    for (const [x, y] of [
      [16, 48],
      [80, 48],
      [48, 80],
      [48, 16],
    ]) {
      const end = roads.node(x, y);
      roads.segment(center, end, [center, end], { roadClass: 'residential', width: 4.2 });
    }
    t.network = roads.finish();
    t.network.grade = createRelief(0, 0, 96, 96, () => 0);
    expect(legacyJunctions(t).size).toBe(1);
    expect(footpaths(t).crossings.length).toBeGreaterThan(0);
    t.network.segments[0].roadClass = 'rural';
    expect(legacyJunctions(t).size).toBe(0);
    expect(footpaths(t).crossings).toHaveLength(0);
  });
  it('fits a playable herd along a side street when the forward approach dead-ends', () => {
    const { t } = block('US-MT');
    t.spawnHeading = Math.PI / 2;
    const paths = { ...footpaths(t), clear: (x: number, y: number) => x < 57 && Math.abs(y - 48) < 2 };
    const job = LegendRun.create(t, paths, { civilians: 6, city: false, legends: true });
    expect(job?.kind).toBe('bison');
    expect(job!.animals.length).toBeGreaterThanOrEqual(5);
    expect(job!.animals.every((a) => a.x < t.spawnX)).toBe(true);
    expect(job!.marks[0].x).toBeLessThan(t.spawnX - 12);
  });
  it('preserves the Canadian patrol on Deserted streets without civilian or wildlife spawns', () => {
    const { life, patrol } = block('CA-ON', 0);
    expect(patrol).toBeDefined();
    expect(life.people).toHaveLength(0);
    expect(life.crowd ?? life.encounter ?? life.legend).toBeUndefined();
  });
  it('returns the same neighbors in the same order with the point-only query', () => {
    const grid = new SpatialHash<number>(1.5);
    for (let i = 0; i < 100; i++) grid.insert((i % 10) - 5, Math.floor(i / 10) - 5, 0, 0, i);
    for (let x = -6; x < 5; x += 0.57)
      expect(grid.queryPoints(x, -2.2, 3.4, 5.8, [])).toEqual(grid.query(x, -2.2, 3.4, 5.8, []));
  });
});
