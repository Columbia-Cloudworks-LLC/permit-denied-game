/** Same driver runs on 05A (copy this file there) and on the current revision.
 * Real fixed-step lane decisions + vehicle world, with an idle player. No Pixi,
 * structural steps or authority waves. Use the browser lab for those. */
import { writeFileSync } from 'node:fs';
import { ParticlePool } from '../../src/fx/particles';
import { authorityProfile } from '../../src/game/authority';
import { SIM_DT } from '../../src/game/constants';
import { createAuthority } from '../../src/sim/authority';
import type { WorldEvent } from '../../src/structure/types';
import { createDozer } from '../../src/vehicle/dozer';
import { createTraffic, trafficConfigFor, settleTraffic, stepTraffic, type JunctionWait } from '../../src/vehicle/traffic';
import { stepVehicleWorld, vehicleStats } from '../../src/vehicle/world';
import { biomeById } from '../../src/world/biomes';
import { climateById } from '../../src/world/climate';
import { countyAt, countyEnvironment } from '../../src/world/counties';
import { placementForRules } from '../../src/game/overworld';
import { regionById } from '../../src/world/regions';
import { CITY_PLANS, COUNTY_PLANS, cityPlanFor } from '../../src/world/cityPlans';
import { indexNetwork, polylineLength } from '../../src/world/roads';
import { createTown, type Town } from '../../src/world/town';

function audit(town: Town) {
  const { network } = town;
  const idx = indexNetwork(network);
  const roads = network.segments.filter(s => s.roadClass !== 'driveway');
  const lanes = new Set(roads.flatMap(s => s.laneIds));
  const nodes = network.nodes.map(n => ({ ...n, segmentIds: n.segmentIds.filter(id =>
    idx.segmentById.get(id)?.roadClass !== 'driveway') })).filter(n => n.segmentIds.length);
  const remaining = new Map(nodes.map(n => [n.id, n]));
  const components: number[] = [];
  for (const first of remaining.keys()) {
    const queue = new Set([first]);
    for (const id of queue) {
      const node = remaining.get(id)!;
      remaining.delete(id);
      for (const road of node.segmentIds) {
        const s = idx.segmentById.get(road)!;
        queue.add(s.startId);
        queue.add(s.endId);
      }
    }
    components.push(queue.size);
  }
  const exits = town.traffic?.exits ?? [];
  const through = new Set<string>();
  const gateways = exits.map(e => {
    const seen = new Set([e.inbound]);
    for (const id of seen) {
      const l = idx.laneById.get(id)!;
      through.add(id);
      for (const next of l.next) {
        if (lanes.has(next) && l.segmentId !== idx.laneById.get(next)?.segmentId) seen.add(next);
      }
    }
    return { ...e, to: exits.filter(o => o !== e && seen.has(o.outbound)).map(o => o.outbound) };
  });
  return {
    components, gateways, pairs: gateways.reduce((n, e) => n + e.to.length, 0),
    lanes: lanes.size, accessibleFromGate: through.size, inaccessibleLanes: [...lanes].filter(id => !through.has(id)),
    laneLength: roads.reduce((n, r) => n + polylineLength(r.points) * r.laneIds.length, 0),
    junctions: nodes.filter(n => n.segmentIds.length >= 3).map(n => [n.id, n.x, n.y]),
    terminals: nodes.filter(n => n.segmentIds.length === 1).length,
    bridges: town.roadBridges?.map(b => b.bridge) ?? [],
    roads: roads.map(s => [s.id, s.roadClass, s.laneIds, s.points.map(p => [p.x, p.y])]),
    bounds: [town.minX, town.minY, town.maxX, town.maxY],
  };
}

function distribution(seconds: number[]) {
  seconds.sort((a, b) => a - b);
  const at = (p: number) => seconds[Math.ceil(seconds.length * p) - 1] ?? 0;
  return { n: seconds.length, p50: at(.5), p95: at(.95), p99: at(.99), max: at(1),
    over5: seconds.filter(n => n > 5).length, over10: seconds.filter(n => n > 10).length,
    over15: seconds.filter(n => n > 15).length };
}

/** Measure continuous junction denials and independent low-speed runs.
 * Retain details for only the eight longest waits, including ongoing episodes. */
function observer(town: Town) {
  const t = town.traffic!;
  const pending: JunctionWait[] = [];
  t.onWait = record => pending.push(record);
  const index = indexNetwork(town.network);
  const byReason: Record<string, number> = {};
  type Episode = {
    id: number; model?: string; node: string; x?: number; y?: number;
    approach: string; departure: string; start: number; ticks: number; seconds: number;
    byReason: Record<string, number>; first: JunctionWait; last: JunctionWait;
    holds: number[]; ongoing?: boolean;
  };
  const active = new Map<number, Episode>(), stopped = new Map<number, number>();
  const durations: number[] = [], slow: number[] = [], longest: Episode[] = [];
  function finish(e: Episode, ongoing = false) {
    e.ongoing = ongoing;
    e.seconds = e.ticks * SIM_DT;
    durations.push(e.seconds);
    longest.push(e);
    longest.sort((a, b) => b.seconds - a.seconds);
    if (longest.length > 8) longest.pop();
    active.delete(e.id);
  }
  function moved(id: number, ticks: number) {
    if (ticks * SIM_DT >= 1) slow.push(ticks * SIM_DT);
    stopped.delete(id);
  }
  const seen = new Set<number>();
  function sample(step: number) {
    seen.clear();
    for (const record of pending) {
      const { id, node, approach, departure, reason } = record;
      seen.add(id);
      let e = active.get(id);
      if (!e || e.node !== node) {
        if (e) finish(e);
        const n = index.nodeById.get(node);
        e = { id, model: town.vehicles.find(v => v.id === id)?.definitionId, node, x: n?.x, y: n?.y,
          approach, departure, start: (step + 1) * SIM_DT, ticks: 0, seconds: 0,
          byReason: {}, first: record, last: record, holds: t.junctions.get(node)?.map(h => h.id) ?? [] };
        active.set(id, e);
      }
      e.last = record;
      e.ticks++;
      e.byReason[reason] = (e.byReason[reason] ?? 0) + SIM_DT;
      byReason[reason] = (byReason[reason] ?? 0) + SIM_DT;
    }
    pending.length = 0;
    for (const e of active.values()) if (!seen.has(e.id)) finish(e);
    seen.clear();
    for (const v of town.vehicles) {
      if (v.traffic?.role !== 'civilian' || v.status !== 'operational' || v.vx ** 2 + v.vy ** 2 > .25) continue;
      seen.add(v.id);
      stopped.set(v.id, (stopped.get(v.id) ?? 0) + 1);
    }
    for (const [id, ticks] of stopped) if (!seen.has(id)) moved(id, ticks);
  }
  function results() {
    const censored = active.size;
    for (const e of active.values()) finish(e, true);
    for (const [id, ticks] of stopped) moved(id, ticks);
    return {
      waits: t.stats?.failures && { ...distribution(durations), byReason, censored, longest },
      stalls: { ...distribution(slow), minSeconds: 1 },
      closedAtEnd: [...(t.closed ?? [])], blockedAtEnd: [...(t.laneBlocked ?? [])],
    };
  }
  return { sample, results };
}

function observe(code: string, mult: number, seconds: number, override?: number) {
  const regionId = (code.startsWith('CA-') ? 'CA-' : 'US-') + code.slice(-3, -1);
  const county = Number(code.at(-1));
  const region = regionById(regionId)!;
  const env = countyEnvironment(region, county);
  const { level, seed: countySeed } = countyAt(regionId, county)!;
  const seed = override ?? countySeed;
  const plan = cityPlanFor(regionId, county);
  const town = createTown({
    seed, district: 'd30', campaign: level, biome: biomeById(env.biomeId), climate: climateById(env.climateId),
    regional: placementForRules({ regionId: region.id, countyIndex: county }), season: 'summer', weather: 'clear',
  });
  const d = createDozer(town.spawnX, town.spawnY, town.spawnHeading);
  const particles = new ParticlePool();
  const config = trafficConfigFor(town);
  config.civilians = Math.round(config.civilians * mult);
  town.traffic = createTraffic(town, config);
  town.authority = createAuthority(town, authorityProfile(level.index, {
    metro: !!town.cityDecor && level.id === 'city-downtown', challenge: false,
  }));
  const t = town.traffic;
  const graph = audit(town);
  const base = { code, name: plan?.name ?? region.name, seed, mult, seconds, requested: config.civilians, graph };
  if (!t || !seconds) return { ...base, observed: false };
  const sensor = observer(town);
  let ai = 0, physics = 0, contacts = 0, checks = 0, candidates = 0, moving = 0, stalled = 0, count = 0;
  let completed = 0, removed = 0, distance = 0, sleeping = 0, samples = 0, cash = 0;
  const damaged = new Set<number>(), identities = new Map<number, string>(), speeds: number[] = [];
  const steps = Math.round(seconds / SIM_DT);
  const series: number[][] = [], time: number[] = [];
  const flow: Record<string, number> = {};
  for (let i = 0; i < steps; i++) {
    const prev = town.vehicles;
    const events: WorldEvent[] = [];
    const a = performance.now();
    stepTraffic(town, d, SIM_DT);
    const b = performance.now();
    cash += stepVehicleWorld(town, d, particles, events, SIM_DT);
    const c = performance.now();
    settleTraffic(town, d, events, SIM_DT);
    time.push(performance.now() - a);
    sensor.sample(i);
    ai += b - a;
    physics += c - b;
    contacts += vehicleStats.contacts;
    checks += vehicleStats.checks;
    candidates += vehicleStats.candidates;
    sleeping += vehicleStats.sleeping;
    if (prev !== town.vehicles) for (const v of prev) {
      if (v.traffic?.role !== 'civilian' || town.vehicles.includes(v)) continue;
      if (t.exits.some(e => Math.hypot(v.x - e.x, v.y - e.y) < 4)) completed++;
      else removed++;
    }
    if (i % 15 !== 0) continue;
    samples++;
    let n = 0, m = 0, stop = 0;
    for (const v of town.vehicles) {
      if (v.traffic?.role !== 'civilian') continue;
      identities.set(v.id, v.definitionId);
      if (v.parts.some(p => p.damage > 0)) damaged.add(v.id);
      if (v.status !== 'operational') continue;
      const speed = Math.hypot(v.vx, v.vy);
      speeds.push(speed);
      distance += speed * SIM_DT * 15;
      n++;
      if (speed > .5) m++;
      if (v.traffic.stuckT > 5) stop++;
      const lane = v.traffic.lanes[v.traffic.path[v.traffic.pathIndex]?.lane ?? 0];
      if (lane && speed > .5) flow[lane] = (flow[lane] ?? 0) + 1;
    }
    count += n;
    moving += m;
    stalled += stop;
    if (i % 60 === 0) series.push([i / 60, n, m, stop, completed]);
  }
  time.sort((a, b) => a - b);
  speeds.sort((a, b) => a - b);
  return {
    ...base, observed: true, population: count / samples, moving: moving / samples, stalled: stalled / samples,
    completed, removed, unique: identities.size, models: [...new Set(identities.values())], damaged: damaged.size,
    distance, speed: count ? distance * 4 / count : 0, medianSpeed: speeds[Math.floor(count / 2)] ?? 0,
    ai: ai / steps, physics: physics / steps, p95: time[Math.floor(steps * .95)],
    contacts, checks: checks / steps, candidates: candidates / steps, sleeping: sleeping / steps, cash,
    stats: t.stats, series, flow, ...sensor.results(),
  };
}

const plans = [...new Set([...Object.keys(CITY_PLANS).map(r => r.slice(3) + '6'),
  ...Object.entries(COUNTY_PLANS).flatMap(([r, counties]) => Object.keys(counties).map(c => r.slice(3) + c))])];
const regional = [...plans, 'MN6', 'WI4', 'WA4', 'MN1', 'IL5', 'OH4', 'CA-ON5', 'AZ2', 'NE3'];
const codes = process.env.CODES?.split(',') ?? regional;
const out = process.env.OUT ?? 'artifacts/circulation.json';
const rows = [];
const seeds = (process.env.SEEDS ?? process.env.SEED)?.split(',').map(Number) ?? [undefined];
for (const code of codes) for (const seed of seeds) for (const m of (process.env.MULT ?? '1').split(',').map(Number)) {
  const row = observe(code, m, Number(process.env.SECONDS_RUN ?? 120), seed);
  rows.push(row);
  console.log(code, m, row.graph.components.length, row.graph.gateways.length, row.graph.pairs, row.moving?.toFixed(1), row.completed, row.stats?.exits, row.waits?.p95, row.waits?.max, row.stats?.failedRoutes);
  writeFileSync(out, JSON.stringify(rows));
}
