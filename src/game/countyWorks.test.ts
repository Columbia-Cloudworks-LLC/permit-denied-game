import { cellPresent, cellWorldBox } from '../structure/types';
import { describe, expect, it } from 'vitest';
import { CountyWorks } from './countyWorks';
import { centre, offset, range } from './worksSites';
import { ArcadeRun } from './arcade';
import { MapObjectives } from './objectives';
import { CAMPAIGN_LEVELS } from './campaign';
import { authorityProfile } from './authority';
import { createAuthority, stepAuthority } from '../sim/authority';
import { newAgent, createTraffic, trafficConfigFor } from '../vehicle/traffic';
import { createTown } from '../world/town';
import { emptyTerrain } from '../world/roads';
import { emptyGrassGrid } from '../world/terrain';
import { PileField } from '../sim/pile';
import { linePoints, pt, RoadBuilder } from '../world/roads';
import { createBuildingFromArchetype } from '../structure/building';
import { ParticlePool } from '../fx/particles';
import { createDozer, stepDozer } from '../vehicle/dozer';
import { stepWorld } from '../sim/worldSim';
import { createVehicle } from '../vehicle/runtime';
import { destroyProp } from '../sim/assets';
import { spawnAsset } from '../world/catalog';
import { SIM_DT as dt } from './constants';

function street(vertical = false, region?: string) {
  const town = createTown({
    seed: 93,
    populate(t) {
      t.maxX = t.maxY = 64;
      t.terrain = emptyTerrain(0, 0, 64, 64);
      t.surface = emptyGrassGrid(0, 0, 64, 64);
      t.pile = new PileField(0, 0, 64, 64);
      const road = new RoadBuilder();
      const a = road.node(5, 30),
        b = road.node(61, 30);
      road.segment(a, b, linePoints(pt(a), pt(b)), { roadClass: 'commercial', width: 6 });
      t.network = road.finish();
      t.spawnX = 10;
      t.spawnY = 26;
      t.buildings.push(createBuildingFromArchetype('bakery', 'OFFICE', 32, vertical ? 14 : 37));
      return t;
    },
  });
  town.traffic = createTraffic(town, trafficConfigFor(town), true);
  town.authority = createAuthority(town, authorityProfile(1));
  const list = new MapObjectives(town, new ArcadeRun(town, 'standard', undefined, 7), CAMPAIGN_LEVELS[0]);
  const w = new CountyWorks(town, 1, list, region),
    s = w.sites[0]!;
  const pool = new ParticlePool(),
    d = createDozer(10, 26, 0);
  const ticks = (n: number) => {
    let cash = 0;
    for (let i = 0; i < n; i++) cash += stepWorld(town, d, pool, dt).cash;
    return cash;
  };
  const sweep = () => w.order({ site: 0, trim: 0, service: 'sweep' });
  return { w, town, s, pool, d, ticks, list, sweep };
}

describe('Countywide Public Works', () => {
  it.each([true, false])('earns a physical sweep, water, relay and breach once on either curb (%s)', (opposite) => {
    const { w, town, s, ticks, list, sweep } = street(opposite);
    expect(s).toBeDefined();
    expect(list.required.some((q) => q.target === s.target)).toBe(true);
    expect(sweep()).toBe(true);
    expect(sweep()).toBe(false);
    ticks(52);
    expect(s.phase).toBe('warning');
    expect(s.power.broken).toBe(false);
    const cash = ticks(148);
    expect(s.phase).toBe('swept');
    expect(town.water).toBeDefined();
    expect(s.target.powerOut).toBe(true);
    expect(w.cascade).toBe(true);
    expect(w.breached).toBeGreaterThan(0);
    expect(list.step(cash)).toMatchObject({ cash: 900, seconds: 12 });
    expect(list.step(cash + 900)).toEqual({ cash: 0, seconds: 0 });
    expect(list.salvage).toBeCloseTo(cash);
    expect(town.authority?.level).toBe('full-alert');
    ticks(150);
    expect(sweep()).toBe(false);
    expect(w.calls).toBe(1);
  });
  it('a displaced load misses and leaves the fixtures and building intact', () => {
    const { w, s, ticks, sweep } = street();
    Object.assign(s.load, offset(s, -Math.PI / 2, 7));
    sweep();
    ticks(330);
    expect(s.phase).toBe('missed');
    expect([s.water.broken, s.power.broken, w.breached]).toEqual([false, false, 0]);
    expect(w.cascade).toBe(false);
  });
  it('uses the first intervening vehicle and lets the staged load stay put', () => {
    const { town, s, ticks, sweep } = street();
    const p = offset(s, s.heading, -3.3);
    const car = createVehicle('car', p.x, p.y, s.heading);
    town.vehicles.push(car);
    sweep();
    ticks(140);
    expect(s.phase).toBe('swept');
    expect(range(p, car)).toBeGreaterThan(1);
    expect(range(s.load, s)).toBeLessThan(0.3);
  });
  it('disables dispatch temporarily without awarding a demolition, stacking the outage or stalling the clock', () => {
    const { w, s, ticks, town, d } = street();
    expect(w.order({ service: 'trip', site: 99, trim: 0 })).toBe(false);
    expect(w.order({ service: 'trip', site: 0, trim: 9 })).toBe(false);
    expect(w.order({ service: 'trip', site: 0, trim: 0 })).toBe(true);
    ticks(1);
    expect(s.power.broken).toBe(true);
    const a = town.authority!,
      remaining = a.waveT;
    ticks(35);
    expect(a.waveT).toBe(remaining);
    expect(a.time).toBeGreaterThan(0.5);
    expect(w.breached).toBe(0);
    expect(w.calls).toBe(1);
    w.blackout = 0;
    stepAuthority(town, d, dt);
    expect(a.waveT).toBeLessThan(remaining);
  });
  it('lets an ordinary ram rupture a marked main for free and push a car, without faking a plow strike', () => {
    const { town, w, s, ticks, pool } = street();
    const p = centre(s.water);
    destroyProp(town, s.water, pool, [], p.x, p.y - 1);
    ticks(85);
    expect(w.calls).toBe(2);
    expect(w.cascade).toBe(false);
    expect(s.soaked).toBe(true);
    expect(range(s.load, s)).toBeGreaterThan(2);
    expect(s.power.broken).toBe(true);
    expect(w.order({ site: 0, trim: 0, service: 'flush' })).toBe(false);
  });
  it('respects deck separation, line of sight and cable range, with a physical pull and cooldown', () => {
    const { d, w, town, ticks } = street();
    const car = createVehicle('car', 21, 26);
    town.vehicles.push(car);
    car.layer = 1;
    expect(w.hook(d)).toBe(false);
    car.layer = 0;
    expect(w.hook(d)).toBe(true);
    ticks(30);
    expect(car.x).toBeLessThan(20);
    expect(car.vx).toBeLessThan(-1);
    expect(w.hook(d)).toBe(true);
    expect(w.line.link).toBeUndefined();
    expect(w.hook(d)).toBe(false);
    expect(car.vx).toBeLessThan(-1);
    ticks(158);
    car.x = 50;
    expect(w.hook(d)).toBe(false);
  });
  it('a tow can shear an ordinary hydrant between stations and earn only the tow bonus', () => {
    const { w, town, d, ticks, list } = street();
    const car = createVehicle('car', 23, 26);
    town.vehicles.push(car);
    const prop = spawnAsset('fire-hydrant', 18, 25.85);
    town.props.push(prop);
    w.hook(d);
    ticks(48);
    expect(prop.broken).toBe(true);
    expect(w.repossession).toBe(true);
    expect(list.step(0).cash).toBe(600);
    expect(list.step(600).cash).toBe(0);
  });
  it('arms an occupied strip for the patrol, never a civilian, and spends one call', () => {
    const { w, town, s, ticks } = street();
    const p = offset(s, -Math.PI / 2, 3.7);
    const car = createVehicle('car', p.x, p.y);
    town.vehicles.push(car);
    expect(w.order({ site: 0, trim: 0, service: 'flush', onPatrol: true })).toBe(true);
    ticks(3);
    expect(s.armed).toBe(true);
    expect(w.busy).toBe(false);
    expect(w.order({ site: 0, trim: 0, service: 'flush' })).toBe(false);
    expect(s.water.broken).toBe(false);
    car.traffic = newAgent('police', '', 4);
    ticks(1);
    expect(w.intercepted).toBe(1);
    expect(car.vy).toBeGreaterThan(2);
    expect(s.water.broken).toBe(true);
    expect(w.calls).toBe(1);
  });
  it('sends a local square pass after a real rear tap with the lowered blade even out of calls', () => {
    const { w, s, ticks, d } = street();
    w.calls = 0;
    Object.assign(d, offset(s.plow, s.heading, -5), { heading: s.heading });
    const pool = new ParticlePool();
    for (let i = 0; i < 80 && s.phase === 'ready'; i++) {
      stepDozer(d, { throttle: 1, blade: true, steer: 0 }, dt);
      stepWorld(w.town, d, pool, dt);
    }
    expect(s.phase).toBe('warning');
    expect(w.calls).toBe(0);
    ticks(1);
    expect(s.trim).toBe(0);
  });
  it('breaks a taut line when a wall intervenes and excludes cars behind standing walls', () => {
    const { town, d, w } = street();
    const v = createVehicle('car', 23, 26);
    town.vehicles.push(v);
    expect(w.hook(d)).toBe(true);
    const obstacle = createBuildingFromArchetype('bakery', 'BLOCK', 13, 25);
    const wall = cellWorldBox(
      obstacle,
      obstacle.cells.find((c) => c.floor === 0 && cellPresent(c))!
    );
    obstacle.y += 26 - wall.y - wall.d / 2;
    town.buildings.push(obstacle);
    w.line.step(d, dt);
    expect(w.line.link).toBeUndefined();
    w.line.step(d, 3);
    expect(w.hook(d)).toBe(false);
  });
  it('a destroyed plow cannot be sent and a wasted call never duplicates salvage', () => {
    const { s, sweep, ticks, w } = street();
    expect(sweep()).toBe(true);
    s.plow.status = 'wreck';
    ticks(1);
    expect(w.calls).toBe(w.allowance);
    expect(sweep()).toBe(false);
    expect(w.breached).toBe(0);
  });
  it('works without a suitable street and leaves required tasks alone', () => {
    const { town, list } = street();
    town.network.segments.length = 0;
    const required = list.required.slice();
    const w = new CountyWorks(town, 1, list);
    expect(w.sites).toHaveLength(0);
    expect(list.required).toEqual(required);
    expect(w.order({ service: 'sweep', site: 0, trim: 0 })).toBe(false);
  });
});

describe('County response in live traffic', () => {
  function prepared() {
    const play = street(false, 'US-WI');
    const { town, d, w, pool } = play;
    const a = w.detail!;
    a.observe('trip');
    const v = a.lead!;
    expect(v).toBeDefined();
    Object.assign(v, { x: d.x + 10, y: d.y, elev: 0 });
    const run = (count: number) => {
      for (let i = 0; i < count; i++) {
        w.time += dt;
        a.step(d, dt, pool);
      }
    };
    run(225);
    expect(a.lock?.move).toBe('camera');
    return { ...play, a, v, run, town };
  }
  it('commits to the photographed spot, misses when you move, and will not silently retarget after a new report', () => {
    const { a, d, run } = prepared();
    const p = a.lock!;
    a.observe('tow');
    expect(a.predicted).toBe('hook');
    expect(a.lock).toBe(p);
    d.y -= 6;
    run(150);
    expect(a.citations).toBe(0);
    expect(a.escaped).toBe(1);
  });
  it('still has a field camera while the grid stalls new waves and only bills one citation per lock', () => {
    const { w, ticks, town } = street(false, 'US-WI');
    expect(w.order({ service: 'trip', site: 0, trim: 0 })).toBe(true);
    ticks(380);
    expect(w.blackout).toBeGreaterThan(4);
    expect(town.authority!.waves).toBe(0);
    expect(w.detail!.clockCost).toBe(3);
    expect(w.detail!.file.uses.trip).toBe(1);
  });
  it('can freeze a real patrol that crosses the lens and reclaim exactly one order', () => {
    const { a, d, run, town, w, list } = prepared();
    const car = createVehicle('police-cruiser', d.x + 4, d.y);
    car.traffic = newAgent('police', '', 5);
    town.vehicles.push(car);
    w.calls = 1;
    run(140);
    expect(a.pinned).toBe(car);
    expect(a.citations).toBe(0);
    expect(a.control(car, d)).toBe(true);
    expect(w.calls).toBe(2);
    expect(list.step(0).cash).toBe(750);
    run(290);
    expect(a.pinned).toBeUndefined();
    expect(list.step(750).cash).toBe(0);
  });
  it('interrupts a committed action with E and never counts the release as a second hook', () => {
    const { a, d, v, w, ticks } = prepared();
    expect(w.hook(d)).toBe(true);
    expect(w.line.link?.vehicle).toBe(v);
    ticks(1);
    expect(a.turned).toBe(1);
    expect(a.lock).toBeUndefined();
    expect(w.hook(d)).toBe(true);
    ticks(1);
    expect(a.file.uses.tow).toBe(1);
  });
  it('loses the locked shot, tag and successor when HQ is shut down', () => {
    const { a, town, s, run } = prepared();
    a.tag = s;
    town.authority!.level = 'offline';
    run(480);
    expect(a.fired).toBe(0);
    expect(a.lead).toBeUndefined();
    expect(a.tag).toBeUndefined();
    expect(a.down).toBe(true);
  });
  it('allows a tag to mature only under power, and a side throw shears the clamp', () => {
    const { w, a, s, run } = prepared();
    a.tag = s;
    a.tagTime = 1;
    w.blackout = 1;
    run(90);
    expect(a.tagLive).toBe(false);
    w.blackout = 0;
    run(90);
    expect(a.tagLive).toBe(true);
    expect(a.unseal(s, 0)).toBeLessThan(0.25);
    a.tag = s;
    expect(a.unseal(s, 1)).toBe(1);
    expect(a.tag).toBeUndefined();
  });
  it('snaps the enemy line with a reverse flick, after track stress has begun', () => {
    const { a, d, run } = prepared();
    a.lock!.move = 'hook';
    run(145);
    expect(a.tether).toBeGreaterThan(2);
    expect(d.track).toBeGreaterThan(0);
    d.throttle = -1;
    d.bladeDown = true;
    run(18);
    expect(a.tether).toBe(0);
    expect(a.disabled).toBeGreaterThan(1);
  });
  it('limits repeated hazards, puts holes in folding signs, and lets a burst main wash ice away', () => {
    const { a, d, town, pool } = prepared();
    const field = a.terrain,
      p = a.lock!;
    field.land({ ...p, move: 'signs' }, town);
    field.step(town, d, dt, pool);
    const heat = d.heat;
    expect(heat).toBeGreaterThan(0);
    field.step(town, d, dt, pool);
    expect(d.heat).toBe(heat);
    d.bladeDown = true;
    expect(field.step(town, d, dt, pool)).toBe(true);
    expect(field.live[0].mask).not.toBe(127);
    for (let i = 0; i < 8; i++) field.land({ ...p, move: 'ice' }, town);
    expect(field.live).toHaveLength(5);
    field.step(town, d, dt, pool);
    expect(field.grip).toBeLessThan(0.12);
    expect(field.wash(d.x, d.y, 0)).toBe(5);
    field.step(town, d, dt, pool);
    expect(field.grip).toBe(1);
  });
});

describe('Wildlife crossings', () => {
  it('uses the same burst main to draw gators in and drive caribou away', () => {
    for (const region of ['US-LA', 'CA-NT']) {
      const { w, wild, g, d, pool } = reserves(region);
      const q = offset(g.center, Math.atan2(g.anchor.y - g.center.y, g.anchor.x - g.center.x), 6);
      w.jets.push({ ...q, z: g.center.z, dx: 1, dy: 0, age: 0, moved: new Set() });
      wild.step(d, dt, pool, []);
      expect(g.drive?.cause).toBe('water');
      const gap = range(g.drive!.target, q);
      if (region === 'US-LA') expect(gap).toBeLessThan(1);
      else expect(gap).toBeGreaterThan(6);
      expect(wild.flares).toBe(3);
    }
  });
  it('turns a live crossing with a second flare but never spends one on a duplicate warning', () => {
    const { wild, g, pool, d, aim } = reserves();
    expect(wild.launch(aim)).toBe(true);
    expect(wild.launch(aim)).toBe(false);
    const old = g.drive!;
    for (let i = 0; i < 180; i++) wild.step(d, dt, pool, []);
    expect(wild.launch({ herd: 0, x: old.origin.x, y: old.origin.y })).toBe(true);
    expect(Math.cos(g.drive!.angle - old.angle)).toBeLessThan(0);
    expect(wild.turns).toBe(1);
    expect(wild.runs).toBe(1);
    expect(wild.flares).toBe(1);
  });
  function reserves(region = 'US-AK') {
    const play = street(false, region);
    const { w } = play;
    const wild = w.wildlife!,
      g = wild.herds[0];
    const target = wild.patrol(g)!;
    return { ...play, wild, g, target, aim: { herd: 0, x: target.x, y: target.y } };
  }
  it('gives an actual vehicle time to clear the mark and only pays for contact', () => {
    const { w, wild, aim, g, target, ticks, list } = reserves();
    expect(g.kind).toBe('moose');
    expect(wild.herds[1]?.kind).toBe('caribou');
    expect(wild.launch({ ...aim, x: Infinity })).toBe(false);
    expect(wild.launch({ ...aim, x: -99 })).toBe(false);
    expect(wild.launch({ ...aim, herd: 99 })).toBe(false);
    expect(wild.launch(aim)).toBe(true);
    expect(wild.launch(aim)).toBe(false);
    expect(wild.flares).toBe(2);
    expect(w.calls).toBe(2);
    ticks(60);
    expect(wild.strikes).toBe(0);
    expect(g.drive!.age).toBeLessThan(0);
    expect(target.hits).toBe(0);
    ticks(169);
    expect(wild.strikes).toBe(1);
    expect(w.detail!.disabled).toBeGreaterThan(0);
    expect(range(target, aim)).toBeGreaterThan(0.2);
    expect(list.step(0).cash).toBeGreaterThanOrEqual(850);
    expect(list.step(0).cash).toBe(0);
  });
  it('aims at a point, never homes on a vehicle or hits a raised deck', () => {
    for (const moved of [{ x: 0, y: 0 }, { layer: 1 }, { elev: 5 }]) {
      const { wild, g, aim, target, pool, d } = reserves();
      expect(wild.launch(aim)).toBe(true);
      Object.assign(target, moved);
      for (let i = 0; i < 246; i++) wild.step(d, dt, pool, []);
      expect(wild.strikes).toBe(0);
      expect(g.drive!.target.x).toBeCloseTo(aim.x);
    }
  });
  it('charges windshield height exactly once per run and deflects off the blade', () => {
    for (const bladeDown of [false, true]) {
      const { wild, g, pool, d } = reserves();
      Object.assign(d, { x: g.leader.x - 1.31, y: g.leader.y, heading: 0, bladeDown });
      for (let i = 0; i < 45; i++) wild.step(d, dt, pool, []);
      expect(d.heat).toBe(bladeDown ? 0 : 15);
      expect(d.track).toBe(bladeDown ? 0 : 10);
    }
  });
  it('braces the muskox crescent against a slow nudge, then releases on a blade slam', () => {
    const { wild, g, pool, d } = reserves('CA-NU');
    expect(g.kind).toBe('muskox');
    expect(g.animals.length).toBeGreaterThan(3);
    Object.assign(d, { x: g.leader.x - 1.25, y: g.leader.y, heading: 0, vx: 1 });
    wild.step(d, dt, pool, []);
    expect(g.shield).toBeGreaterThan(0);
    expect(d.vx).toBeCloseTo(0);
    d.bladeLanded = d.bladeDown = true;
    wild.step(d, dt, pool, []);
    expect(g.drive?.cause).toBe('blade');
    expect(wild.flares).toBe(3);
  });
  it('warns before a warden redirects the herd and lets a flare reverse that call', () => {
    const { wild, g, w, d, target, pool, aim } = reserves('CA-NT');
    expect(g.kind).toBe('caribou');
    expect(g.animals.length).toBeGreaterThan(14);
    wild.launches = 1;
    w.detail!.wildAlert(2);
    Object.assign(d, { x: target.x, y: target.y + 1 });
    w.blackout = 1;
    wild.step(d, dt, pool, []);
    expect(g.drive).toBeUndefined();
    w.blackout = 0;
    for (let i = 0; i < 16; i++) wild.step(d, dt, pool, []);
    expect(g.drive?.cause).toBe('warden');
    expect(wild.launch(aim)).toBe(true);
    expect(wild.saves).toBe(1);
    expect(g.drive?.cause).toBe('flare');
  });
  it('reacts to nearby sirens independently and gives no player bonus for a county-caused hit', () => {
    const { wild, g, w, pool, d, target } = reserves();
    w.detail!.wildAlert(1);
    Object.assign(target, { x: g.center.x + 5, y: g.center.y, vx: -4 });
    wild.step(d, dt, pool, []);
    expect(g.drive?.cause).toBe('siren');
    for (let i = 0; i < 190; i++) wild.step(d, dt, pool, []);
    expect(wild.strikes).toBe(0);
    expect(wild.crossfire).toBeGreaterThan(0);
  });
});
