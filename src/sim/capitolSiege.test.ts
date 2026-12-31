import { describe, expect, it } from 'vitest';
import { createTown } from '../world/town';
import { createTraffic, trafficConfigFor } from '../vehicle/traffic';
import { createAuthority, stepAuthority } from './authority';
import { authorityProfile } from '../game/authority';
import { CountyWorks } from '../game/countyWorks';
import { MapObjectives } from '../game/objectives';
import { ArcadeRun } from '../game/arcade';
import { CAMPAIGN_LEVELS } from '../game/campaign';
import { SIM_DT as dt } from '../game/constants';
import { offset } from '../game/worksSites';
import { createDozer } from '../vehicle/dozer';
import { ParticlePool } from '../fx/particles';
import { destroyProp } from './assets';
import { OTTAWA_ID } from '../game/nationalCapital';
import { emptyTerrain, linePoints, pt, RoadBuilder } from '../world/roads';
import { emptyGrassGrid } from '../world/terrain';
import { PileField } from './pile';
import { createBuildingFromArchetype } from '../structure/building';

function field(canada = false, drill = true) {
  const t = createTown({
    seed: 93,
    populate(t) {
      t.maxX = t.maxY = 128;
      t.terrain = emptyTerrain(0, 0, 128, 128);
      t.surface = emptyGrassGrid(0, 0, 128, 128);
      t.pile = new PileField(0, 0, 128, 128);
      const road = new RoadBuilder();
      for (const y of [35, 56, 84]) {
        const a = road.node(5, y),
          b = road.node(123, y);
        road.segment(a, b, linePoints(pt(a), pt(b)), { roadClass: 'commercial', width: 6 });
      }
      t.network = road.finish();
      t.spawnX = 12;
      t.spawnY = 32;
      for (const x of [42, 83]) t.buildings.push(createBuildingFromArchetype('bakery', 'OFFICE', x, 42));
      return t;
    },
  });
  t.traffic = createTraffic(t, trafficConfigFor(t), true);
  t.authority = createAuthority(t, authorityProfile(7, { challenge: true }));
  const list = new MapObjectives(
    t,
    new ArcadeRun(t, 'standard', undefined, 7),
    CAMPAIGN_LEVELS[6],
    undefined,
    undefined,
    undefined,
    drill
  );
  const region = canada ? 'CA-ON' : 'US-DC';
  const w = new CountyWorks(t, 7, list, region);
  const siege = w.mobilize(list, region, canada ? OTTAWA_ID : undefined, drill, 160);
  const d = createDozer(t.spawnX, t.spawnY, 0);
  const fx = new ParticlePool();
  function run(n: number) {
    for (let i = 0; i < n; i++) {
      w.time += dt;
      w.watch = Math.max(0, w.watch - dt);
      siege.step(d, dt, fx, []);
      list.step(0);
    }
  }
  return { w, t, d, fx, run, siege, list };
}

describe('Capitol siege', () => {
  it('redirects an actual incoming shell before grid loss without duplicating it or charging twice', () => {
    const { siege, run } = field();
    run(905);
    const warning = siege.intercept!;
    expect(warning.ours).toBe(false);
    expect(siege.redirect('column')).toBe(true);
    expect(siege.rounds).toHaveLength(1);
    expect(siege.rounds[0]).toBe(warning);
    expect(siege.charges).toBe(2);
    expect(siege.returned).toBe(1);
    expect(siege.intercept).toBeUndefined();
    expect(siege.redirect('column')).toBe(false);
    run(135);
    expect(siege.columnDown).toBe(true);
  });

  it('walks a captured battery across a project and charges for one diversion', () => {
    const { siege, list, t, w, run, fx } = field();
    const buildings = t.buildings.filter((b) => b.name === 'OFFICE');
    expect(buildings).toHaveLength(2);
    list.required.push({
      text: 'Block',
      short: 'Block',
      target: buildings[0],
      parts: buildings.map((building) => ({ building, done: false })),
      done: false,
    });
    destroyProp(t, w.sites[0].power, fx, [], 0, 0);
    siege.column.front!.status = 'wreck';
    if (siege.radio) siege.radio.status = 'wreck';
    run(148);
    expect(siege.locked).toBe(true);
    const charges = siege.charges;
    expect(siege.redirect('target')).toBe(true);
    const rounds = siege.rounds.filter((r) => r.ours);
    expect(rounds).toHaveLength(2);
    expect(rounds[1].duration).toBeGreaterThan(rounds[0].duration);
    expect(siege.charges).toBe(charges - 1);
    expect(siege.salvos).toBe(0);
    run(181);
    for (const b of buildings) expect(b.cells.some((c) => c.hp <= 0)).toBe(true);
    expect(list.ready).toBe(false);
  });

  it('escalates at each federal quarter, even with an intact line', () => {
    const { run, siege, t, d } = field();
    expect(siege.limit).toBe(300);
    expect(siege.column.units).toHaveLength(6);
    expect(siege.redirect('column')).toBe(false);
    for (const [left, phase] of [
      [226, 0],
      [225, 1],
      [150, 2],
      [75, 3],
    ]) {
      siege.left = left;
      run(1);
      expect(siege.phase).toBe(phase);
    }
    stepAuthority(t, d, dt);
    expect(t.authority?.reliefT).toBe(75);
    expect(siege.column.front!.control).toBeDefined();
  });
  it('waits for contact, then stops the pilot and sends the rear escort forward', () => {
    const { w, run, siege, fx, t } = field();
    destroyProp(t, w.sites[0].power, fx, [], 0, 0);
    run(1);
    expect(siege.grid).toBe(true);
    expect(siege.redirect('column')).toBe(true);
    expect(siege.redirect('column')).toBe(false);
    run(100);
    expect(siege.column.front!.status).toBe('operational');
    run(54);
    expect(siege.column.front!.status).toBe('wreck');
    expect(siege.columnDown).toBe(true);
    expect(siege.column.units[3].v.control?.speed).toBeGreaterThan(5);
    expect(siege.shots).toBe(1);
  });
  it('repels a frontal charge exactly once and allows a blade flank', () => {
    const { d, fx, siege } = field(true);
    const v = siege.column.front!;
    Object.assign(d, offset(v, v.heading, 3), {
      heading: v.heading + Math.PI,
      vx: -8 * Math.cos(v.heading),
      vy: -8 * Math.sin(v.heading),
    });
    expect(siege.column.glacis(v, d, dt, 8, true, fx)).toBe(true);
    expect(d.heat).toBe(45);
    expect(d.track).toBe(40);
    siege.column.glacis(v, d, dt, 1, false, fx);
    expect(d.track).toBe(40);
    Object.assign(d, offset(v, v.heading, -3), { heading: v.heading, bladeDown: true });
    expect(siege.column.glacis(v, d, dt, 5, true, fx)).toBe(false);
    expect(v.status).toBe('wreck');
  });
  it('cuts the reinforcement route, survives a shortened relief wave and keeps the campaign checklist', () => {
    const { w, t, siege, run, fx, list } = field(true, false);
    expect(siege.quota).toBe(2);
    destroyProp(t, siege.piers[0], fx, [], 0, 0);
    destroyProp(t, w.sites[0].power, fx, [], 0, 0);
    run(1);
    expect(siege.cut).toBe(true);
    expect(siege.grid).toBe(true);
    expect(siege.redirect('column')).toBe(true);
    run(280);
    if (!siege.silent) {
      expect(siege.redirect('radio')).toBe(true);
      run(140);
    }
    expect(siege.hold).toBeGreaterThan(0);
    expect(siege.locked).toBe(false);
    run(315);
    expect(siege.locked).toBe(true);
    expect(siege.crossfire).toBeGreaterThan(0);
    expect(t.authority!.relief).toBe('beaten');
    expect(list.ready).toBe(false);
  });
  it.each([false, true])('only lifts on a win and freezes all work orders during the closing shot (%s)', (won) => {
    const { w, siege, d } = field(true);
    const start = { x: d.x, y: d.y };
    siege.close(won, d);
    for (let i = 0; i < 320; i++) expect(siege.ending(d, dt)).toBe(false);
    for (let i = 0; i < 220; i++) siege.ending(d, dt);
    expect(siege.end!.time).toBe(siege.end!.duration);
    expect(w.time).toBe(0);
    expect(d.x < start.x && d.y < start.y).toBe(won);
    expect(siege.redirect('grid')).toBe(false);
  });
});
