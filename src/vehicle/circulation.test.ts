import { describe, expect, it, vi } from 'vitest';
import { ParticlePool } from '../fx/particles';
import { SIM_DT } from '../game/constants';
import { PileField } from '../sim/pile';
import { buildRoadBridge } from '../sim/roadBridge';
import { linePoints, RoadBuilder, type RoadNode } from '../world/roads';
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
      expect(state.stats.failedRoutes).toBeGreaterThan(0);
      town.vehicles = [];
      state.spawnT = 0;
      run(1);
      expect(town.vehicles).toHaveLength(0);
    }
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
    advance(180);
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
