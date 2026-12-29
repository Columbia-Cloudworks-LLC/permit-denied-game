import { testCrossroads } from '../world/testCrossroads';
import { describe, expect, it } from 'vitest';
import { SIM_DT } from '../game/constants';
import { campaignLevelById } from '../game/campaign';
import { ParticlePool } from '../fx/particles';
import { stepWorld } from '../sim/worldSim';
import { spawnAsset } from '../world/catalog';
import { createTown } from '../world/town';
import { createDozer, type Dozer } from './dozer';
import { settleTraffic, bullyRam, createTraffic, requestPolice, rubbleBetween, seesDozer, sightBlocked, stepTraffic, trafficConfigFor, type TrafficConfig } from './traffic';
import { createVehicle } from './runtime';
import type { VehicleState } from './types';


function trafficTown(level: Parameters<typeof campaignLevelById>[0], config?: Partial<TrafficConfig>, seed = 19) {
  const town = createTown({ district: 'd30', seed, campaign: campaignLevelById(level) });
  return withTraffic(town, config);
}

function intersection(level: 'county' | 'suburb', config?: Partial<TrafficConfig>) {
  return withTraffic(testCrossroads(campaignLevelById(level)!), config);
}

function withTraffic(town: ReturnType<typeof createTown>, config?: Partial<TrafficConfig>) {
  town.traffic = createTraffic(town, { ...trafficConfigFor(town), ...config });
  // Park the dozer in a far corner so it stays out of the way.
  const dozer = createDozer(town.minX + 1, town.minY + 1, 0);
  return { town, dozer, particles: new ParticlePool() };
}

function run(t: ReturnType<typeof trafficTown>, seconds: number, each?: (time: number) => void): void {
  for (let i = 0; i < Math.round(seconds / SIM_DT); i++) {
    stepWorld(t.town, t.dozer, t.particles, SIM_DT);
    each?.(i * SIM_DT);
  }
}

const agents = (vehicles: VehicleState[], role?: 'civilian' | 'police') =>
  vehicles.filter(v => v.traffic && v.status === 'operational' && (!role || v.traffic.role === role));

describe('pursuit ram', () => {
  const moving = (heading = 0, speed = 8) => Object.assign(createDozer(0, 0, heading), { vx: Math.cos(heading) * speed, vy: Math.sin(heading) * speed });

  it('takes a share of the forward speed on a head-on hit and leaves the heading alone', () => {
    const d = moving();
    bullyRam(d, -1, 0, 0.4, 0.06);
    expect(d.vx).toBeCloseTo(8 * 0.6, 5);
    expect(d.vy).toBeCloseTo(0, 5);
    expect(d.heading).toBe(0);
  });

  it('diverts the speed sideways on a side hit without turning the machine', () => {
    const d = moving();
    bullyRam(d, 0, 1, 0.4, 0.06);
    expect(d.vx).toBeCloseTo(8 * 0.6, 5);
    expect(d.vy).toBeCloseTo(8 * 0.4, 5);
    expect(d.heading).toBeCloseTo(0, 9);
  });

  it('swings the nose away from a front-corner hit and the tail away from a rear-corner one, a few degrees at most', () => {
    const s = Math.SQRT1_2;
    const front = moving(), rear = moving();
    bullyRam(front, -s, s, 0.4, 0.06);
    bullyRam(rear, s, s, 0.4, 0.06);
    expect(front.heading).toBeCloseTo(0.06, 5);
    expect(rear.heading).toBeCloseTo(-0.06, 5);
    expect(front.vy).toBeGreaterThan(0);
    for (let a = 0; a < 6.3; a += 0.1) {
      const d = moving();
      bullyRam(d, Math.cos(a), Math.sin(a), 0.4, 0.06);
      expect(Math.abs(d.heading)).toBeLessThanOrEqual(0.06 + 1e-9);
    }
  });

  it('turns a ballasted dozer less, and a soft hit less again', () => {
    const s = Math.SQRT1_2;
    const stock = moving(), heavy = Object.assign(moving(), { resistanceCut: 0.5 }), soft = moving();
    bullyRam(stock, -s, s, 0.4, 0.06);
    bullyRam(heavy, -s, s, 0.4, 0.06);
    bullyRam(soft, -s, s, 0.4, 0.06, 0.5);
    expect(heavy.heading).toBeCloseTo(stock.heading / 2, 5);
    expect(soft.heading).toBeCloseTo(stock.heading / 2, 5);
    expect(soft.vx).toBeGreaterThan(stock.vx);
  });
});

describe('traffic', () => {
  it('reuses only unchanged prop footprints when repricing lanes', () => {
    const { town, dozer } = intersection('suburb', { civilians: 0 });
    const t = town.traffic!, point = t.samples[0]!;
    const p = spawnAsset('mailbox', point.x, point.y);
    p.x = point.x - p.w / 2;
    p.y = point.y - p.d / 2;
    town.props = [p];
    const refresh = () => {
      t.blockT = 0;
      stepTraffic(town, dozer, SIM_DT);
      return t.barriers.find(b => b.prop === p);
    };
    const first = refresh();
    expect(first).toBeDefined();
    expect(t.laneBlocked.has(point.lane)).toBe(true);
    expect(refresh()).toBe(first);
    p.x += 10000;
    expect(refresh()).toBeUndefined();
    p.x = point.x - p.w / 2;
    p.parcelAligned = false;
    p.heading = 1.2;
    expect(refresh()?.heading).toBe(1.2);
    p.broken = true;
    expect(refresh()).toBeUndefined();
  });

  it('keeps the first blocker across a cell boundary when a large parked population enables the index', () => {
    const { town, dozer } = intersection('suburb');
    const v = agents(town.vehicles, 'civilian')[0]!;
    const a = v.traffic!;
    Object.assign(v, { x: 12, y: 16, vx: 5, vy: 0, heading: 0 });
    a.path = [12, 14, 16, 18, 20, 22, 24].map(x => ({ x, y: 16, lane: 0 }));
    a.pathIndex = 1;
    const first = createVehicle('car', 16, 16.1), second = createVehicle('car', 16, 15.9);
    // The first car is in the later row of the spatial hash. Their path
    // distances are tied, so array order decides whom the driver follows.
    town.vehicles = [v, first, second];
    town.traffic!.spawnT = town.traffic!.blockT = 10;
    Object.assign(dozer, { x: 70, y: 70 });
    stepTraffic(town, dozer, SIM_DT);
    expect(a.blockedBy).toBe(`v${first.id}`);
    for (let i = 0; i < 100; i++) town.vehicles.push(createVehicle('car', 100 + i, -60));
    stepTraffic(town, dozer, SIM_DT);
    expect(a.blockedBy).toBe(`v${first.id}`);
    first.y += 30;
    stepTraffic(town, dozer, SIM_DT);
    expect(a.blockedBy).toBe(`v${second.id}`);
  });

  it('scales density with the kind of map', () => {
    const county = trafficConfigFor({ campaignLevel: 'county', district: 'd30' });
    const downtown = trafficConfigFor({ campaignLevel: 'city-downtown', district: 'd30' });
    const township = trafficConfigFor({ campaignLevel: 'township', district: 'd30' });
    expect(downtown.civilians).toBeGreaterThan(township.civilians);
    expect(township.civilians).toBeGreaterThan(county.civilians);
  });

  it('drives cars through town and out of the exits without crashing into each other', () => {
    const t = trafficTown('suburb');
    expect(t.town.traffic).toBeTruthy();
    const ids = new Set<number>();
    let maxSpeed = 0;
    run(t, 60, () => {
      for (const v of agents(t.town.vehicles)) { ids.add(v.id); maxSpeed = Math.max(maxSpeed, Math.hypot(v.vx, v.vy)); }
    });
    const live = new Set(agents(t.town.vehicles).map(v => v.id));
    const left = [...ids].filter(id => !live.has(id) && !t.town.vehicles.some(v => v.id === id));
    expect(left.length).toBeGreaterThan(0);
    // Faster than the dozer's top speed, so a car can get away.
    expect(maxSpeed).toBeGreaterThan(8.6);
    // Nobody was wrecked by other traffic while the dozer sat idle in a corner.
    const wrecked = t.town.vehicles.filter(v => v.traffic && v.status !== 'operational');
    expect(wrecked).toHaveLength(0);
  });

  it('only sees the dozer inside the forward cone and not through buildings', () => {
    const t = intersection('county');
    const v = agents(t.town.vehicles)[0] ?? (() => { run(t, 6); return agents(t.town.vehicles)[0]!; })();
    const f = Math.cos(v.heading), g = Math.sin(v.heading);
    const ahead = createDozer(v.x + f * 8, v.y + g * 8, 0);
    const behind = createDozer(v.x - f * 8, v.y - g * 8, 0);
    const blocked = sightBlocked(t.town, v.x, v.y, ahead.x, ahead.y);
    expect(seesDozer(t.town, v, ahead)).toBe(!blocked);
    expect(seesDozer(t.town, v, behind)).toBe(false);
    const b = t.town.buildings[0]!;
    const cx = b.x + b.w * b.cellSize / 2, cy = b.y + b.d * b.cellSize / 2;
    expect(sightBlocked(t.town, cx - b.w * b.cellSize, cy, cx + b.w * b.cellSize, cy)).toBe(true);
  });

  /** One civilian on an otherwise empty map, a few seconds into its drive. */
  function loneDriver(seed = 19) {
    const t = withTraffic(testCrossroads(campaignLevelById('county')!, seed), { civilians: 1 });
    t.town.vehicles = t.town.vehicles.filter(v => !v.traffic);
    run(t, 4);
    const v = agents(t.town.vehicles)[0]!;
    expect(v).toBeTruthy();
    return { t, v };
  }

  it('brakes for a dozer parked in the road ahead, then goes around it or turns back, without touching it', () => {
    const { t, v } = loneDriver(1);
    // Drop the dozer onto the car's path, facing it.
    const a = v.traffic!;
    const p = a.path[Math.min(a.path.length - 1, a.pathIndex + 12)]!;
    Object.assign(t.dozer, createDozer(p.x, p.y, v.heading + Math.PI) as Dozer);
    const start = v.heading;
    let reacted = false, slowest = Infinity;
    run(t, 9, () => {
      if (v.traffic!.mode !== 'cruise') reacted = true;
      slowest = Math.min(slowest, Math.hypot(v.vx, v.vy));
    });
    expect(slowest).toBeLessThan(1);
    expect(reacted).toBe(true);
    expect(v.status).toBe('operational');
    expect(v.compact.target).toBe(0);
    const turned = Math.abs(Math.atan2(Math.sin(v.heading - start), Math.cos(v.heading - start)));
    const f = Math.cos(start), g = Math.sin(start);
    const past = (v.x - t.dozer.x) * f + (v.y - t.dozer.y) * g > 2;
    expect(turned > 1.5 || past || !t.town.vehicles.includes(v)).toBe(true);
  });

  it('pays the dozer no mind when it is behind the car or well off to the side', () => {
    for (const place of ['behind', 'aside'] as const) {
      const { t, v } = loneDriver();
      const f = Math.cos(v.heading), g = Math.sin(v.heading);
      // Twelve units back down the road, or level with the car but out in the lots.
      const at = place === 'behind' ? { x: v.x - f * 12, y: v.y - g * 12 } : { x: v.x + f * 4 - g * 9, y: v.y + g * 4 + f * 9 };
      Object.assign(t.dozer, createDozer(at.x, at.y, v.heading) as Dozer);
      let slowest = Infinity;
      const modes = new Set<string>();
      run(t, 1.5, () => {
        if (!t.town.vehicles.includes(v)) return;
        modes.add(v.traffic!.mode);
        slowest = Math.min(slowest, Math.hypot(v.vx, v.vy));
      });
      expect([...modes], place).toEqual(['cruise']);
      expect(slowest, place).toBeGreaterThan(2.5);
    }
  });

  it('keeps a busy town moving: cars get through, nobody is wrecked and nobody sits stuck', () => {
    const t = trafficTown('suburb');
    const seen = new Set<number>();
    let samples = 0, stopped = 0, longest = 0;
    run(t, 90, time => {
      const live = agents(t.town.vehicles, 'civilian');
      for (const v of live) {
        seen.add(v.id);
        longest = Math.max(longest, v.traffic!.stuckT);
      }
      if (Math.round(time / SIM_DT) % 30) return;
      samples += live.length;
      stopped += live.filter(v => Math.hypot(v.vx, v.vy) < 0.5).length;
    });
    const left = [...seen].filter(id => !t.town.vehicles.some(v => v.id === id)).length;
    // Twice the old traffic, and it still drains: well over one car a three seconds out through the exits.
    expect(t.town.traffic!.config.civilians).toBe(14);
    expect(left).toBeGreaterThan(25);
    expect(stopped / samples).toBeLessThan(0.4);
    expect(longest).toBeLessThan(25);
    expect(t.town.vehicles.filter(v => v.traffic && v.status !== 'operational')).toHaveLength(0);
  });

  it('sends police that chase the dozer and wreck after three hits', () => {
    const t = trafficTown('county', { civilians: 0 });
    requestPolice(t.town.traffic!);
    t.town.vehicles = t.town.vehicles.filter(v => !v.traffic);
    t.dozer = createDozer((t.town.minX + t.town.maxX) / 2, (t.town.minY + t.town.maxY) / 2, 0);
    let closest = Infinity, hits = 0;
    const startHeat = t.dozer.heat;
    run(t, 40, () => {
      for (const v of t.town.vehicles.filter(q => q.traffic?.role === 'police')) {
        closest = Math.min(closest, Math.hypot(v.x - t.dozer.x, v.y - t.dozer.y));
        hits = Math.max(hits, v.hits ?? 0);
      }
    });
    expect(closest).toBeLessThan(3);
    expect(hits).toBeGreaterThan(0);
    expect(t.dozer.heat + t.dozer.track).toBeGreaterThan(startHeat);
    const wrecks = t.town.vehicles.filter(v => v.traffic?.role === 'police' && v.status === 'wreck');
    for (const w of wrecks) expect(w.hits).toBe(3);
  });

  it('keeps convoy contacts physical but charges one thermal shock per recovery window', () => {
    const { town, dozer } = intersection('county', { civilians: 0 });
    requestPolice(town.traffic!, 3);
    for (let tick = 0; tick < 360; tick++) stepTraffic(town, dozer, SIM_DT);
    const cars = town.vehicles.filter(v => v.traffic?.role === 'police');
    expect(cars.length).toBe(3);
    town.authority = { time: 1, nextRamShock: 0 } as NonNullable<typeof town.authority>;
    function ram(i: number, at: number) {
      town.authority!.time = at;
      cars[i].traffic!.ramContact = 12;
      cars[i].x = dozer.x - 1;
      const vx = dozer.vx;
      settleTraffic(town, dozer, []);
      expect(dozer.vx).toBeGreaterThan(vx);
    }
    ram(0, 1);
    const track = dozer.track;
    expect(dozer.heat).toBe(16);
    ram(1, 1.1);
    expect(dozer.heat).toBe(16);
    expect(dozer.track).toBe(track);
    ram(2, 4.5);
    expect(dozer.heat).toBe(32);
    expect(dozer.track).toBeGreaterThan(track);
  });

  it('sends nobody until dispatch queues a wave, then brings in every unit of it', () => {
    const t = intersection('county', { civilians: 0 });
    t.town.vehicles = t.town.vehicles.filter(v => !v.traffic);
    t.dozer = createDozer((t.town.minX + t.town.maxX) / 2, (t.town.minY + t.town.maxY) / 2, 0);
    const units = () => t.town.vehicles.filter(v => v.traffic?.role === 'police').length;
    run(t, 12);
    expect(units()).toBe(0);
    requestPolice(t.town.traffic!, 3);
    run(t, 6);
    expect(units()).toBe(3);
    expect(t.town.traffic!.policeQueued).toBe(0);
  });

  it('sends the units dispatch names, each with its own hit rating', () => {
    const t = intersection('county', { civilians: 0 });
    t.town.vehicles = t.town.vehicles.filter(v => !v.traffic);
    t.town.traffic!.dispatch = [['tactical-van', 1]];
    requestPolice(t.town.traffic!);
    run(t, 2);
    const [van] = t.town.vehicles.filter(v => v.traffic?.role === 'police');
    expect(van?.definitionId).toBe('tactical-van');
    expect(van?.wreckAfterHits).toBe(6);
  });

  it('runs the same pursuit twice from the same seed and alert times (replay determinism)', () => {
    const play = () => {
      const t = trafficTown('township');
      t.dozer = createDozer((t.town.minX + t.town.maxX) / 2, (t.town.minY + t.town.maxY) / 2, 0);
      run(t, 3);
      requestPolice(t.town.traffic!);
      run(t, 6);
      requestPolice(t.town.traffic!, 2);
      run(t, 10);
      return JSON.stringify([t.dozer.x, t.dozer.y, t.dozer.heat, t.dozer.track,
        t.town.vehicles.map(v => [v.id, v.definitionId, v.status, v.x, v.y, v.heading, v.traffic?.role, v.traffic?.mode])]);
    };
    expect(play()).toBe(play());
  });

  it('treats rubble heaped between cruiser and dozer as cover, but not the dozer\'s own work face', () => {
    const x = 60, y = 60;
    const heights = new Map<string, number>();
    const pile = { heightAt: (px: number, py: number) => heights.get(`${Math.round(px)},${Math.round(py)}`) ?? 0 };
    const town = { pile } as unknown as Pick<ReturnType<typeof createTown>, 'pile'>;
    expect(rubbleBetween(town, x, y, x + 16, y)).toBe(false);
    heights.set(`${Math.round(x + 8)},${Math.round(y)}`, 1.2);
    expect(rubbleBetween(town, x, y, x + 16, y)).toBe(true);
    heights.clear();
    heights.set(`${Math.round(x + 15)},${Math.round(y)}`, 1.2);
    expect(rubbleBetween(town, x, y, x + 16, y)).toBe(false);
  });

  it('queues a sandbox police car on request', () => {
    const t = intersection('county', { civilians: 0 });
    requestPolice(t.town.traffic!);
    run(t, 1);
    expect(agents(t.town.vehicles, 'police')).toHaveLength(1);
  });
});
