import { describe, expect, it, vi } from 'vitest';
import { ParticlePool } from '../fx/particles';
import { SIM_DT } from '../game/constants';
import { PileField } from '../sim/pile';
import { buildRoadBridge, stepRoadBridges } from '../sim/roadBridge';
import { linePoints, RoadBuilder, type RoadNode } from '../world/roads';
import { emptyGrassGrid, traversalAt } from '../world/terrain';
import { createTown } from '../world/town';
import { createDozer } from './dozer';
import { createVehicle } from './runtime';
import { createTraffic, lanePoints, stepTraffic } from './traffic';
import { stepVehicleWorld } from './world';

/** Two terminals with a direct avenue and a longer route round the block. */
function fixture(detour = true) {
  const town = createTown({ populate: t => t, seed: 2272 });
  const b = new RoadBuilder();
  const link = (a: RoadNode, c: RoadNode) => b.segment(a, c, linePoints(a, c), { roadClass: 'arterial', width: 5 });
  const west = b.node(0, 48), a = b.node(30, 48), c = b.node(70, 48), east = b.node(100, 48);
  link(west, a);
  const main = link(a, c);
  link(c, east);
  const nw = b.node(30, 18), ne = b.node(70, 18);
  if (detour) { link(a, nw); link(nw, ne); link(ne, c); }
  Object.assign(town, { network: b.finish(), pile: new PileField(0, 0, 100, 80), maxX: 100, maxY: 80 });
  const state = town.traffic = createTraffic(town, { civilians: 0, city: false })!;
  const dozer = createDozer(90, 58, 0);
  state.config.civilians = 1;
  state.spawnT = 0;
  stepTraffic(town, dozer, SIM_DT);
  const car = town.vehicles[0]!, driver = car.traffic!;
  const run = (steps: number) => { for (let i = 0; i < steps; i++) stepTraffic(town, dozer, SIM_DT); };
  state.spawnT = Infinity;
  // Let cars through the east end again.
  dozer.y = 70;
  return { town, state, car, driver, run, main, dozer };
}

describe('civilian circulation', () => {
  it('admits smaller cars at both ends of a narrow route and lets them pass without damage', () => {
    const town = createTown({ populate: t => t, seed: 15 });
    const b = new RoadBuilder();
    const west = b.node(0, 48), a = b.node(25, 48), c = b.node(75, 48), east = b.node(100, 48);
    b.segment(west, a, linePoints(west, a), { roadClass: 'residential' });
    b.segment(a, c, linePoints(a, c), { roadClass: 'service', width: 2.8 });
    b.segment(c, east, linePoints(c, east), { roadClass: 'residential' });
    Object.assign(town, { network: b.finish(), maxX: 100, maxY: 80 });
    const state = town.traffic = createTraffic(town, { civilians: 0, city: false })!;
    state.config.civilians = 2;
    const dozer = createDozer(90, 58, 0), particles = new ParticlePool();
    // Force a pickup and then a panel van in the rural mix. Each would fit on its
    // wider starting road but the route check must look all the way to the exit.
    const roll = vi.spyOn(state.rng, 'next').mockReturnValue(0.7);
    state.spawnT = 0;
    stepTraffic(town, dozer, SIM_DT);
    roll.mockReturnValue(0.9);
    dozer.x = 10;
    state.spawnT = 0;
    stepTraffic(town, dozer, SIM_DT);
    roll.mockRestore();
    state.spawnT = Infinity;
    const cars = [...town.vehicles];
    expect(cars.map(v => v.definitionId)).toEqual(['car', 'car']);
    expect(cars[0]!.x).toBeLessThan(5);
    expect(cars[1]!.x).toBeGreaterThan(95);
    for (let i = 0; i < 900 && town.vehicles.length; i++) {
      stepTraffic(town, dozer, SIM_DT);
      stepVehicleWorld(town, dozer, particles, [], SIM_DT);
    }
    expect(state.stats.exits).toBe(2);
    expect(cars.map(v => v.compact.target)).toEqual([0, 0]);
    expect(cars[0]!.x).toBeGreaterThan(95);
    expect(cars[1]!.x).toBeLessThan(5);
  });

  it('detours around a new wreck, keeps the original car and destination, then admits the next car down the reopened street', () => {
    const { town, state, car, driver, run, main } = fixture();
    const lane = main.laneIds[0]!;
    expect(driver.lanes).toContain(lane);
    expect(state.stats.entries).toBe(1);
    const exit = driver.exitLane;
    const truck = createVehicle('panel-van', 50, 47, Math.PI / 2);
    truck.status = 'wreck';
    town.vehicles.push(truck);
    run(55);
    expect(state.laneBlocked.has(lane)).toBe(true);
    expect(driver.lanes).not.toContain(lane);
    expect(driver.exitLane).toBe(exit);
    expect(town.vehicles[0]).toBe(car);
    expect(state.stats.reroutes).toBe(1);
    truck.y = 12;
    run(70);
    expect(state.laneBlocked.has(lane)).toBe(false);
    expect(driver.lanes).not.toContain(lane); // no oscillation
    town.vehicles = [];
    state.spawnT = 0;
    run(1);
    expect(town.vehicles[0]!.traffic!.lanes.some(id => main.laneIds.includes(id))).toBe(true);
    expect(state.stats.entries).toBe(2);
    expect(state.stats.exits).toBe(0);
  });

  it('refreshes only changed pile tiles, ignores dust and prices multiple simultaneous obstructions', () => {
    const { town, state, run, main, dozer } = fixture();
    const sample = lanePoints(town.network, main.laneIds[0]!)[13]!;
    const read = vi.spyOn(town.pile, 'heightAt');
    run(45);
    expect(read).not.toHaveBeenCalled();
    town.pile.addMass(sample.x, sample.y, 0.01);
    run(10);
    expect(state.laneBlocked.size).toBe(0);
    expect(read.mock.calls.length).toBeGreaterThan(0);
    expect(read.mock.calls.length).toBeLessThan(state.samples.length / 3);
    town.pile.addMass(sample.x, sample.y, 90, 'concrete', 'tower');
    Object.assign(dozer, { x: 45, y: 18 });
    run(10);
    expect(state.laneBlocked.has(main.laneIds[0]!)).toBe(true);
    expect(state.laneBlocked.size).toBeGreaterThan(1);
    expect(state.barriers.some(o => o.key.startsWith('pile:'))).toBe(true);
    town.pile.removeOwner('tower');
    run(10);
    expect(state.laneBlocked.has(main.laneIds[0]!)).toBe(false);
    expect(state.barriers.some(o => o.key.startsWith('pile:'))).toBe(false);
  });

  it.each([true, false])('excludes a falling bridge immediately, with detour = %s', detour => {
    const { town, state, driver, run, main } = fixture(detour);
    const bridge = buildRoadBridge({ name: 'Main', at: 48, axis: 'x', from: 40, to: 60, piers: [50] }, town.network);
    town.roadBridges = [bridge];
    bridge.spans[0]!.phase = 'falling';
    town.featureRevision++;
    run(1);
    expect(state.closed).toEqual(new Set(main.laneIds));
    run(20);
    if (detour) {
      expect(driver.lanes).not.toContain(main.laneIds[0]);
      expect(state.stats.reroutes).toBe(1);
    } else {
      expect(state.stats.failedRecoveries).toBeGreaterThan(0);
      expect(state.stats.failures.bridge).toBe(state.stats.failedRoutes);
      expect(state.stats.examples[0]?.recoveryId).toBe(town.vehicles[0]!.id);
      town.vehicles = [];
      state.spawnT = 0;
      run(1);
      expect(town.vehicles).toHaveLength(0);
    }
  });

  it('remembers a failed admission until the relevant cut reopens', () => {
    const { town, state, run, main } = fixture(false);
    const truck = createVehicle('panel-van', 50, 48, Math.PI / 2);
    truck.status = 'wreck';
    town.vehicles = [truck];
    const attempt = () => { state.spawnT = 0; state.blockT = 0; run(1); };
    attempt();
    expect(state.laneBlocked).toEqual(new Set(main.laneIds));
    expect(state.stats.failedAdmissions).toBe(2);
    expect(state.stats.failures.blocked).toBe(2);
    expect(state.stats.failedRecoveries).toBe(0);
    expect(state.cuts.size).toBe(2);
    // An unrelated road revision does not make this trip possible.
    town.featureRevision++;
    attempt();
    expect(state.stats.skippedRetries).toBe(2);
    expect(state.stats.failedRoutes).toBe(2);
    expect(town.vehicles).toEqual([truck]);
    truck.y = 28;
    attempt();
    expect(state.stats.entries).toBe(2);
    expect(state.stats.exits).toBe(0);
    expect(town.vehicles[1]!.traffic!.lanes.some(id => main.laneIds.includes(id))).toBe(true);
  });

  it('does not seed isolated roads and caches their permanent disconnection', () => {
    const town = createTown({ populate: t => t, seed: 88 });
    const b = new RoadBuilder(), a = b.node(0, 24), c = b.node(100, 24);
    const west = b.node(12, 60), east = b.node(88, 60);
    b.segment(a, c, linePoints(a, c));
    const island = b.segment(west, east, linePoints(west, east));
    Object.assign(town, { network: b.finish(), maxX: 100, maxY: 80 });
    const state = createTraffic(town, { civilians: 20, city: false })!;
    expect(state.stats.failures.disconnected).toBe(2);
    expect(state.stats.skippedRetries).toBeGreaterThan(0);
    expect(state.stats.failedRoutes).toBe(2);
    expect(town.vehicles.length).toBeGreaterThan(0);
    for (const car of town.vehicles) expect(car.traffic!.lanes.some(id => island.laneIds.includes(id))).toBe(false);
    for (const lane of island.laneIds) expect(state.cuts.get(lane)).toEqual([]);
  });

  it('follows the new corner when a closure trims the approach behind the driver', () => {
    const { town, state, car, driver, run, dozer, main } = fixture();
    const approach = driver.path.filter(p => p.lane === 0);
    const end = approach.at(-1)!;
    // Near enough for the new turn to trim both remaining samples, but
    // still on the approach in the original straight-through route.
    car.x = end.x - 1.25;
    car.y = end.y;
    driver.pathIndex = approach.length - 2;
    const bridge = buildRoadBridge({ name: 'Main', at: 48, axis: 'x', from: 40, to: 60, piers: [50] }, town.network);
    town.roadBridges = [bridge];
    bridge.spans[0]!.phase = 'falling';
    town.featureRevision++;
    run(20);
    expect(driver.lanes).not.toContain(main.laneIds[0]);
    expect(driver.path[driver.pathIndex]!.x).toBeGreaterThan(25);
    const particles = new ParticlePool();
    for (let i = 0; i < 600 && car.y > 30; i++) {
      run(1);
      stepVehicleWorld(town, dozer, particles, [], SIM_DT);
      expect(car.x).toBeLessThan(40);
    }
    expect(car.y).toBeLessThanOrEqual(30);
    expect(state.stats.reroutes).toBe(1);
    expect(town.vehicles).toContain(car);
  });

  it('drives the same car around a dropped span and out the opposite gateway', () => {
    const { town, state, car, run, dozer } = fixture();
    town.surface = emptyGrassGrid(0, 0, 100, 80);
    const bridge = buildRoadBridge({ name: 'Main', at: 48, axis: 'x', from: 40, to: 60, piers: [50] }, town.network);
    town.roadBridges = [bridge];
    town.props.push(...bridge.piers.flat());
    bridge.piers[0]![0].broken = true;
    const particles = new ParticlePool();
    let reachedBypass = false, longestStep = 0;
    for (let tick = 0; tick < 1800 && town.vehicles.includes(car); tick++) {
      const { x, y } = car;
      run(1);
      stepVehicleWorld(town, dozer, particles, [], SIM_DT);
      stepRoadBridges(town, dozer, SIM_DT, particles, [], []);
      longestStep = Math.max(longestStep, Math.hypot(car.x - x, car.y - y));
      if (car.x >= 40 && car.x <= 60) {
        expect(Math.abs(car.y - 18)).toBeLessThan(2.5);
        reachedBypass = true;
      }
    }
    expect(traversalAt(town.surface, 50, 48)).toBe('water');
    expect(reachedBypass).toBe(true);
    expect(longestStep).toBeLessThan(0.4);
    expect(car.x).toBeGreaterThan(96);
    expect(state.stats.reroutes).toBe(1);
    expect(state.stats.exits).toBe(1);
    expect(car.compact.target).toBe(0);
  });

  it('waits outside an occupied junction, then clears it and exits exactly once', () => {
    const { town, state, driver, car, dozer, run } = fixture();
    const traffic = createVehicle('pickup', 34, 46.6);
    town.vehicles.push(traffic);
    Object.assign(car, { x: 23, vx: 4 });
    driver.pathIndex = driver.path.findIndex(p => p.x >= 24);
    driver.repathAt = Infinity;
    const particles = new ParticlePool();
    const advance = (steps: number) => {
      for (let i = 0; i < steps; i++) {
        run(1);
        stepVehicleWorld(town, dozer, particles, [], SIM_DT);
      }
    };
    const reasons = new Set<string>();
    state.onWait = e => reasons.add(e.reason);
    advance(180);
    expect(reasons).toEqual(new Set(['obstruction']));
    expect(car.x).toBeLessThan(26);
    expect(car.vx).toBeCloseTo(0);
    expect(state.stats.waiting).toBe(1);
    expect(state.stats.maxWait).toBeGreaterThan(2);
    expect(state.junctions.size).toBe(0);
    traffic.y = 68;
    advance(650);
    expect(town.vehicles).not.toContain(car);
    expect(car.x).toBeGreaterThan(96);
    expect(car.compact.target).toBe(0);
    expect(state.stats.exits).toBe(1);
    expect(state.stats.recoveries).toBe(1);
    expect(state.queues.size + state.junctions.size).toBe(0);
  });
});

/** Exercise the actual decision step with the lead cars held at their stop lines.
 * Limit each admission to two gateways to specify the desired through movement. */
function crossroads(mixedWidths = false, bend = false) {
  const town = createTown({ populate: t => t, seed: 82 });
  const b = new RoadBuilder(), centre = b.node(50, 50);
  const ends = [b.node(0, 50), b.node(100, 50), b.node(50, 0), b.node(50, 100)];
  for (const end of ends) {
    if (bend && (end === ends[1] || end === ends[3])) continue;
    const width = mixedWidths ? (end.x === 50 ? 5.6 : 3.4) : 5;
    b.segment(end, centre, linePoints(end, centre), { roadClass: 'arterial', width });
  }
  Object.assign(town, { network: b.finish(), maxX: 100, maxY: 100 });
  const state = town.traffic = createTraffic(town, { civilians: 0, city: false })!;
  const all = state.exits;
  const dozer = createDozer(12, 12, 0);
  const step = () => stepTraffic(town, dozer, SIM_DT);
  const enter = (from: number, to = from ^ 1, distance = 4.5) => {
    const start = ends[from]!, end = ends[to]!;
    const at = (node: RoadNode) => all.find(e => node.x === e.x && node.y === e.y)!;
    state.exits = [at(start), at(end)];
    Object.assign(dozer, { x: end.x + 9, y: end.y + 9 });
    state.config.civilians++;
    state.spawnT = 0;
    step();
    state.spawnT = Infinity;
    state.exits = all;
    const v = town.vehicles.at(-1)!, a = v.traffic!;
    const i = a.path.findIndex(p => Math.hypot(p.x - 50, p.y - 50) < distance);
    Object.assign(v, { x: a.path[i]!.x, y: a.path[i]!.y, vx: 0, vy: 0 });
    a.pathIndex = i;
    return v;
  };
  const owners = () => state.junctions.get(centre.id)?.map(h => h.id) ?? [];
  return { enter, owners, step, town, state, dozer };
}

describe('intersection right of way', () => {
  it('admits opposing nonconflicting lanes together', () => {
    const { enter, owners, step } = crossroads();
    const eastbound = enter(0), westbound = enter(1);
    step();
    expect(owners()).toEqual([eastbound.id, westbound.id]);
  });

  it('separates opposing left turns whose centre lines miss but whose body envelopes overlap', () => {
    const { enter, owners, step, town, state, dozer } = crossroads(true);
    const cars = vi.spyOn(state.rng, 'next').mockReturnValue(.15);
    const eastbound = enter(0, 3, 7), westbound = enter(1, 2, 7);
    cars.mockRestore();
    step();
    expect(owners()).toEqual([eastbound.id]);
    const particles = new ParticlePool();
    let served = false;
    for (let i = 0; i < 900 && town.vehicles.length; i++) {
      step();
      expect(owners().length).toBeLessThanOrEqual(1);
      if (owners().includes(westbound.id)) served = true;
      stepVehicleWorld(town, dozer, particles, [], SIM_DT);
    }
    expect(served).toBe(true);
    expect(state.stats.maxWait).toBeLessThan(5);
    expect(state.stats.exits).toBe(2);
    expect([eastbound.compact.target, westbound.compact.target]).toEqual([0, 0]);
  });

  it('lets compatible opposing kerb turns proceed together on a narrow street', () => {
    const { enter, owners, step, state } = crossroads(true);
    const vans = vi.spyOn(state.rng, 'next').mockReturnValue(.9);
    const eastbound = enter(0, 2, 7), westbound = enter(1, 3, 7);
    vans.mockRestore();
    step();
    expect(owners()).toEqual([eastbound.id, westbound.id]);
  });

  it('protects an older ready turn on an exclusive bend once the live claim clears', () => {
    const { enter, owners, step, town, state } = crossroads(false, true);
    const first = enter(0, 2), queued = enter(2, 0);
    step();
    expect(owners()).toEqual([first.id]);
    const wait = state.queues.get(queued.id)!;
    expect(wait.node.bend).toBe(true);
    wait.since = state.time - 1;
    step();
    expect(owners()).toEqual([first.id]);
    const later = enter(0, 2);
    town.vehicles = [later, queued];
    step();
    expect(owners()).toEqual([queued.id]);
    expect(later.control!.speed).toBe(0);
  });

  it('expires an abandoned reservation and serves an older side road with a clear box', () => {
    const { enter, owners, step, state } = crossroads();
    const leader = enter(0, 1, 7), crossing = enter(2);
    for (let i = 0; i < 80; i++) step();
    expect(owners()).toEqual([leader.id]);
    const claim = [...state.junctions.values()][0]![0]!;
    claim.at = state.time - 10;
    step();
    expect(owners()).toEqual([crossing.id]);
    expect(state.queues.size).toBe(0);
  });

  it('drops a reservation when the driver backs away short of the junction', () => {
    const { enter, owners, step } = crossroads();
    const leader = enter(0, 1, 7), crossing = enter(2);
    step();
    expect(owners()).toEqual([leader.id]);
    Object.assign(leader.traffic!, { mode: 'recoil', modeT: 0 });
    step();
    expect(owners()).toEqual([crossing.id]);
  });

  it('interrupts a platoon for a waiting side road once the first car clears', () => {
    const { enter, owners, step, town, state } = crossroads();
    const leader = enter(0), crossing = enter(2);
    for (let i = 0; i < 80; i++) step();
    expect(owners()).toEqual([leader.id]);
    expect(state.queues.has(crossing.id)).toBe(true);
    const next = enter(0);
    // The main street gets first call every tick. Only the older claim should win.
    town.vehicles = [next, crossing];
    step();
    expect(owners()).toEqual([crossing.id]);
    expect(next.control!.speed).toBe(0);
    expect(crossing.control!.speed).toBeGreaterThan(0);
    town.vehicles = [next];
    step();
    expect(owners()).toEqual([next.id]);
    expect(state.queues.size).toBe(0);
  });
});
