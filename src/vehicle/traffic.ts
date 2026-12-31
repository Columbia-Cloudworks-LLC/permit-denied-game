import { distanceInside, keepInside } from '../world/survey';
import { seatOnTerrain } from '../world/elevation';
import { AUTHORITY_UNITS, PIN_WEDGE, RUN_SECONDS, RUN_SPEED, STALL_TRACK, WEDGE_MAX } from '../game/authority';
import { DOZER, POLICE_CRUISE } from '../game/constants';
import { clamp, wrapAngle } from '../game/math';
import { SpatialHash } from '../sim/spatial';
import { Rng } from '../game/rng';
import type { CampaignLevelId } from '../game/campaign';
import type { DistrictId } from '../game/session';
import { cellPresent, cellWorldBox, type WorldEvent } from '../structure/types';
import { publicReach, trafficGateways, type Gateway } from './gateways';
import { indexNetwork, offsetPoint, polylineLength, roadSurfaceAt, samplePolyline, type Lane, type RoadNetwork, type RoadSegment } from '../world/roads';
import { policeMayLeaveRoad, rockBetween } from '../world/routing';
import type { Town } from '../world/town';
import { dozerSpeed, type Dozer } from './dozer';
import { vehicleDefinition } from './definitions';
import { countVehicleHit, createVehicle, onDriveway } from './runtime';
import type { TrafficAgent, TrafficPost, TrafficRole, VehicleState } from './types';

/**
 * Through traffic and police. Civilians enter at a map-edge exit, drive lanes to another exit
 * and leave; they keep their following distance and slow for corners. They ignore the dozer
 * until it is in the road just ahead or right beside them: then they brake, steer around it if
 * the road has room, and otherwise turn back. Civilians never leave the road.
 * Police ignore speed and lane rules, pass traffic, and ram the dozer until their counted hits wreck them.
 * A unit given a post drives to it, lies across the approach and braces; the rest hunt, the heavier
 * ones from the dozer's flank or rear.
 * Which units arrive, and when, is the authority director's call (`sim/authority.ts`): it queues
 * each wave here and this module brings the units in at the map edge.
 */

export interface TrafficConfig {
  /** Opt-in Sandbox street rally, independent of the vehicle budget. */
  maximumOccupancy?: boolean;
  /** Accept the local wildlife contract for this Sandbox dispatch. */
  legends?: true;
  /** Most civilian cars on the map at once. */
  civilians: number;
  /** Buses join the mix on city streets. */
  city: boolean;
}

type RouteFailure = 'returnOnly' | 'deadEnd' | 'disconnected' | 'bridge' | 'blocked' | 'invalid' | 'unexpected';
interface FailedSearch { time: number; lane: string; reason: RouteFailure; recoveryId?: number; cut: string[] }

export function trafficStats() {
  return {
    seeded: 0, entries: 0, exits: 0, reroutes: 0, failedRoutes: 0, recoveries: 0,
    failures: { returnOnly: 0, deadEnd: 0, disconnected: 0, bridge: 0, blocked: 0, invalid: 0, unexpected: 0 },
    failedAdmissions: 0, failedRecoveries: 0, skippedRetries: 0, blockedOrigins: 0, examples: [] as FailedSearch[],
    waiting: 0, waits: 0, waitSeconds: 0, maxWait: 0, junctionSeconds: {} as Record<string, number>,
  };
}

export interface TrafficState {
  config: TrafficConfig;
  rng: Rng;
  time: number;
  spawnT: number;
  /** Units dispatched (a wave, or the sandbox key) and waiting for a clear entrance. */
  policeQueued: number;
  /** What dispatch sends: vehicle ids and their weights. */
  dispatch: readonly (readonly [string, number])[];
  /** Units ordered by id (a truck for an open line slot); they enter ahead of the wave mix. */
  ordered: string[];
  exits: Gateway[];
  stats: ReturnType<typeof trafficStats>;
  /** Failed searches by start lane and admission policy, bounded by twice the lane count. */
  cuts: Map<string, string[]>;
  /** Traffic costs are local. A fallen bridge is forbidden, a truck can be passed. */
  laneBlocked: Set<string>;
  closed: Set<string>;
  congestion: Map<string, number>;
  barriers: Obstacle[];
  /** Only lane points in changing pile tiles need elevation probes. */
  samples: RoadSample[];
  sampleGrid: SpatialHash<RoadSample>;
  pileRevision: number;
  roadsRevision: number;
  deckClosures?: number;
  searchTick: number;
  tick: number;
  /** Optional developer observer. Never retain per-tick traces in a live town. */
  onWait?: (record: JunctionWait) => void;
  queues: Map<number, { node: Junction; since: number; tick: number }>;
  blockT: number;
  /** Junction node and the civilians crossing it now; several may hold it when their movements do not cross. */
  junctions: Map<string, JunctionHold[]>;
  /** Braced units knocked off their line so far, and steps the dozer has spent stalled against one: the director voices both. */
  breaches: number;
  stalls: number;
  /** The dozer was stopped by a holding line this step, so Ballast does not hand the speed back. */
  stalled: boolean;
  /** Seconds of run-up the dozer has behind it, up to `RUN_SECONDS`: it builds at speed and bleeds off fast when slow. */
  runUp: number;
}

type Point = { x: number; y: number };

/** An approach and its path through the box. A turning body needs extra lateral clearance. */
interface Movement { from: string; line: Point[]; sweep: number }
/** An active claim remembers when the driver entered and when its platoon began. */
interface JunctionHold extends Movement { id: number; at: number; since: number }

type WaitReason = 'queue' | 'obstruction' | 'priority' | 'reservation' | 'occupied';
interface WaitConflict { reason: WaitReason; blocker: string }
export interface JunctionWait extends WaitConflict {
  id: number; node: string; approach: string; departure: string; gap: number; required: number;
}

/** Cruise speed by road class, scaled up from posted limits so a car can outrun the dozer. */
const CRUISE: Record<RoadSegment['roadClass'], number> = {
  highway: 15, arterial: 12.5, commercial: 10.5, rural: 12, residential: 9.5, service: 7, ramp: 9, driveway: 4,
};
const POLICE_RAM = 13;
const RAM_HEAT = 10;
const RAM_TRACK = 7;
/** The driver's view: a cone out of the front bumper. Buildings block it. */
export const SIGHT = { range: 30, halfAngle: (55 * Math.PI) / 180 };
const MEMORY = 8;
/** How close beside a car the dozer has to be before the driver minds it. */
const NEAR = 2.6;
/** Seconds a platoon may keep feeding one junction before cross traffic gets its turn. */
const PLATOON = 5;
/** Lines across a junction closer than this conflict; the two lanes of the narrowest road sit just wider apart. */
const LINE_GAP = 1.2;
/** A car standing in a junction blocks lines passing within this of its centre. */
const STANDING_GAP = 1.6;
const ACCEL = 6.5;
const BRAKE = 13;
const POINT_STEP = 1.2;
const DOZER_LEAD = 0.6;
/** Lane points dropped each side of a turn. */
const CORNER_TRIM = 2;
/** Most a car moves off its lane's centre toward the kerb. */
const KERB_PAD = 0.36;
/** Distance over which a car off its line gets back onto it. */
const STRAIGHTEN = 5;
/** Clear air a driver leaves beside something it goes around. */
const PASS_MARGIN = 0.75;
/** A car heading for an exit within this distance of it keeps new arrivals out until it has left. */
const EXIT_CLEAR = 26;

const DENSITY: Record<CampaignLevelId, number> = {
  county: 6, village: 8, township: 12, suburb: 14, 'city-borough': 22, 'city-downtown': 28, 'governors-mansion': 6,
};
const DISTRICT_DENSITY: Record<DistrictId, number> = { classic: 4, d10: 6, d30: 12, d100: 24 };

export function trafficConfigFor(town: Pick<Town, 'campaignLevel' | 'district'>): TrafficConfig {
  const civilians = town.campaignLevel ? DENSITY[town.campaignLevel] : DISTRICT_DENSITY[town.district];
  const city = town.campaignLevel === 'city-borough' || town.campaignLevel === 'city-downtown' || town.district === 'd100';
  return { civilians, city };
}

/** Closed networks can retain a local obstacle snapshot for walkers and patrols. */
export function createTraffic(town: Town, config: TrafficConfig, keepLocal = false): TrafficState | null {
  const exits = trafficGateways(town);
  if (!exits.length && !keepLocal) return null;
  const state: TrafficState = {
    stats: trafficStats(), cuts: new Map(), congestion: new Map(), closed: new Set(), barriers: [], tick: 0, queues: new Map(),
    samples: [], sampleGrid: new SpatialHash(8), pileRevision: -1, roadsRevision: -1, searchTick: -1,
    config, rng: new Rng(town.seed ^ 0x7af1c), time: 0, spawnT: 1,
    policeQueued: 0, dispatch: [['police-cruiser', 1]], ordered: [], exits, laneBlocked: new Set(), blockT: 0, junctions: new Map(), breaches: 0, stalls: 0, stalled: false, runUp: 0,
  };
  for (const lane of town.network.lanes) {
    if (laneClass(town.network, lane) === 'driveway') continue;
    for (const p of lanePoints(town.network, lane.id)) {
      const sample = { ...p, lane: lane.id, revision: -1, height: 0 };
      state.samples.push(sample);
      state.sampleGrid.insert(p.x, p.y, 0, 0, sample);
    }
  }
  refreshBlocked(town, state);
  if (exits.length) seedTraffic(town, state);
  // Crossing distances depend on route geometry. Resolve them with the
  // seeded route, before the first control tick examines the intersection.
  for (const v of town.vehicles) if (v.traffic?.role === 'civilian') routeCrossings(town, v, v.traffic);
  state.stats.seeded = civilians(town);
  return state;
}

/** Authority units on the map, running and hunting. A unit on a line post is garrison, not part of a wave. */
export function policeActive(town: Pick<Town, 'vehicles'>): number {
  let n = 0;
  for (const v of town.vehicles) if (v.traffic?.role === 'police' && v.status === 'operational' && !v.traffic.post) n++;
  return n;
}

/** Send a unit to a line slot, or (no post) back to the hunt. */
export function postUnit(v: VehicleState, post?: TrafficPost): void {
  const a = v.traffic;
  if (!a || a.role !== 'police') return;
  a.post = post;
  a.braced = false;
  a.mode = post ? 'post' : 'pursue';
  a.modeT = 0;
  a.repathAt = 0;
  a.stuckT = 0;
  a.waitT = 0;
}

/** Stand a unit on a line slot from the start, already braced. Null when the spot is taken. */
export function garrisonUnit(town: Town, state: TrafficState, id: string, post: TrafficPost): VehicleState | null {
  if (!spotClear(town, post.x, post.y, 2.2)) return null;
  const v = createVehicle(id, post.x, post.y, post.heading, state.rng.int(0, 1));
  const lane = laneNearest(town.network, post.x, post.y, new Map(town.network.lanes.map(l => [l.id, 0])));
  const a = newAgent('police', lane ?? state.exits[0]?.inbound ?? '', POLICE_CRUISE);
  a.post = post;
  a.mode = 'hold';
  a.braced = true;
  v.traffic = a;
  v.autonomous = true;
  v.sleeping = false;
  v.routeStatus = 'driving';
  v.wreckAfterHits = unitOf(v).hits;
  v.hits = 0;
  if (town.network.grade && !v.layer) seatOnTerrain(town.network.grade, v);
  town.vehicles.push(v);
  return v;
}

/** Rubble heaped between a cruiser and the dozer is cover: no straight charge across it. */
export function rubbleBetween(town: Pick<Town, 'pile'>, x0: number, y0: number, x1: number, y1: number): boolean {
  const n = Math.ceil(Math.hypot(x1 - x0, y1 - y0));
  // The last few metres are the dozer's own work face.
  for (let i = 1; i < n - 3; i++) if (town.pile.heightAt(x0 + (x1 - x0) * i / n, y0 + (y1 - y0) * i / n) > 0.5) return true;
  return false;
}

/** Ask for police units at an edge, now or as soon as an entrance is clear. */
export function requestPolice(state: TrafficState, count = 1): void {
  state.policeQueued += count;
}

/** Order one unit of a given kind; it enters at the next clear edge. */
export function orderUnit(state: TrafficState, id: string): void {
  state.ordered.push(id);
  state.policeQueued++;
}

// ---------------------------------------------------------------- lane geometry

const laneCache = new WeakMap<RoadNetwork, Map<string, { x: number; y: number }[]>>();

/** Points along a lane in its direction of travel, offset to its side of the road. */
export function lanePoints(network: RoadNetwork, laneId: string): { x: number; y: number }[] {
  let cache = laneCache.get(network);
  if (!cache) laneCache.set(network, (cache = new Map()));
  const hit = cache.get(laneId);
  if (hit) return hit;
  const idx = indexNetwork(network);
  const lane = idx.laneById.get(laneId), seg = lane && idx.segmentById.get(lane.segmentId);
  const pts: { x: number; y: number }[] = [];
  if (lane && seg) {
    const total = polylineLength(seg.points), count = Math.max(2, Math.ceil(total / POINT_STEP));
    for (let i = 0; i <= count; i++) {
      const t = lane.dir === 1 ? i / count : 1 - i / count;
      const p = samplePolyline(seg.points, t);
      const point = offsetPoint(p.x, p.y, p.heading, lane.offset);
      if (network.survey) keepInside(network.survey, point);
      pts.push(point);
    }
  }
  cache.set(laneId, pts);
  return pts;
}

function laneClass(network: RoadNetwork, lane: Lane): RoadSegment['roadClass'] {
  return indexNetwork(network).segmentById.get(lane.segmentId)?.roadClass ?? 'residential';
}

/** The other direction of travel on the same segment. */
function oppositeLane(network: RoadNetwork, laneId: string): string | undefined {
  const idx = indexNetwork(network), lane = idx.laneById.get(laneId);
  return lane ? idx.segmentById.get(lane.segmentId)?.laneIds.find(id => id !== laneId) : undefined;
}

// ---------------------------------------------------------------- routing

interface RouteCost { requireClear?: boolean; avoidX?: number; avoidY?: number; police: boolean; state: TrafficState }

/** Cheapest lane sequence from `start` by Dijkstra over lane links; costs are seconds plus penalties. */
function routeFrom(network: RoadNetwork, start: string, cost: RouteCost): { dist: Map<string, number>; prev: Map<string, string> } {
  const idx = indexNetwork(network);
  const dist = new Map<string, number>([[start, 0]]), prev = new Map<string, string>();
  const heap: [number, string][] = [[0, start]];
  const done = new Set<string>();
  while (heap.length) {
    const [d, id] = heapPop(heap);
    if (done.has(id)) continue;
    done.add(id);
    const lane = idx.laneById.get(id)!;
    for (const nextId of lane.next) {
      const next = idx.laneById.get(nextId);
      if (!next || done.has(nextId)) continue;
      const nd = d + laneCost(network, lane, next, cost);
      if (nd < (dist.get(nextId) ?? Infinity)) {
        dist.set(nextId, nd);
        prev.set(nextId, id);
        heapPush(heap, [nd, nextId]);
      }
    }
  }
  return { dist, prev };
}

function laneCost(network: RoadNetwork, from: Lane, lane: Lane, cost: RouteCost): number {
  const cls = laneClass(network, lane);
  if (cost.state.closed.has(lane.id) || (cost.requireClear && cost.state.laneBlocked.has(lane.id))) return Infinity;
  if (!cost.police && (cls === 'driveway' || from.segmentId === lane.segmentId)) return Infinity;
  const pts = lanePoints(network, lane.id), length = (pts.length - 1) * POINT_STEP;
  let c = length / (cost.police ? POLICE_CRUISE : CRUISE[cls]);
  if (cls === 'driveway') c += cost.police ? 2 : 60;
  if (from.segmentId === lane.segmentId) c += cost.police ? 3 : 25;
  if (cost.state.laneBlocked.has(lane.id)) c += cost.police ? 8 : 60;
  if (!cost.police) c += cost.state.congestion.get(lane.id) ?? 0;
  if (cost.avoidX !== undefined && cost.avoidY !== undefined) {
    const near = pts.some(p => Math.hypot(p.x - cost.avoidX!, p.y - cost.avoidY!) < 7);
    if (near) c += 150;
  }
  return c;
}

function unwind(prev: ReadonlyMap<string, string>, start: string, end: string): string[] {
  const out = [end];
  while (out[0] !== start) {
    const p = prev.get(out[0]!);
    if (!p) return [start];
    out.unshift(p);
  }
  return out;
}

function heapPush(h: [number, string][], item: [number, string]): void {
  h.push(item);
  let i = h.length - 1;
  while (i > 0) {
    const p = (i - 1) >> 1;
    if (h[p]![0] <= h[i]![0]) break;
    [h[p], h[i]] = [h[i]!, h[p]!];
    i = p;
  }
}

function heapPop(h: [number, string][]): [number, string] {
  const top = h[0]!, last = h.pop()!;
  if (h.length) {
    h[0] = last;
    let i = 0;
    for (;;) {
      const l = i * 2 + 1, r = l + 1;
      let m = i;
      if (l < h.length && h[l]![0] < h[m]![0]) m = l;
      if (r < h.length && h[r]![0] < h[m]![0]) m = r;
      if (m === i) break;
      [h[m], h[i]] = [h[i]!, h[m]!];
      i = m;
    }
  }
  return top;
}

/** Admission needs an entirely clear trip. Recovery may negotiate a soft
 * obstruction or return to the originating gateway. Cache these separately.
 * An empty cut is a topological failure. Otherwise any new route must cross
 * the old search frontier, so unrelated changes needn't invalidate the miss. */
function canSearch(network: RoadNetwork, state: TrafficState, lane: string, recoveryId?: number): boolean {
  if (!indexNetwork(network).laneById.has(lane)) {
    recordFailure(state, lane, 'invalid', [], recoveryId);
    return false;
  }
  const key = recoveryId === undefined ? lane : 'r:' + lane;
  const cut = state.cuts.get(key);
  if (!cut) return true;
  const blocked = recoveryId === undefined ? state.laneBlocked : state.closed;
  if (cut.every(id => blocked.has(id))) {
    state.stats.skippedRetries++;
    return false;
  }
  state.cuts.delete(key);
  return true;
}

function recordFailure(state: TrafficState, lane: string, reason: RouteFailure, cut: string[], recoveryId?: number): void {
  const stats = state.stats;
  stats.failedRoutes++;
  if (recoveryId === undefined) stats.failedAdmissions++;
  else stats.failedRecoveries++;
  stats.failures[reason]++;
  if (stats.examples.length < 8) stats.examples.push({ time: state.time, lane, reason, recoveryId, cut: cut.slice(0, 6) });
}

function noRoute(network: RoadNetwork, state: TrafficState, lane: string, dist: Map<string, number>, recoveryId?: number): void {
  const admit = recoveryId === undefined;
  const reach = publicReach(network, lane);
  const possible = state.exits.filter(e => reach.has(e.outbound));
  const cut = new Set<string>();
  let reason: RouteFailure;
  if (!possible.some(e => !admit || e.inbound !== lane)) {
    const reverse = oppositeLane(network, lane);
    const back = reverse && publicReach(network, reverse);
    reason = possible.length ? 'returnOnly' : back && state.exits.some(e => back.has(e.outbound)) ? 'deadEnd' : 'disconnected';
  } else {
    const idx = indexNetwork(network);
    const blocked = admit ? state.laneBlocked : state.closed;
    for (const id of dist.keys()) {
      const from = idx.laneById.get(id)!;
      for (const nextId of from.next) {
        const next = idx.laneById.get(nextId);
        if (next && blocked.has(nextId) && !dist.has(nextId) && next.segmentId !== from.segmentId
          && laneClass(network, next) !== 'driveway') cut.add(nextId);
      }
    }
    reason = !cut.size ? 'unexpected' : [...cut].every(id => state.closed.has(id)) ? 'bridge' : 'blocked';
  }
  if (reason !== 'unexpected') state.cuts.set(admit ? lane : 'r:' + lane, [...cut]);
  recordFailure(state, lane, reason, [...cut], recoveryId);
}

/** Replace the agent's route from its current lane, keeping the points still ahead on that lane. */
function replan(town: Town, state: TrafficState, v: VehicleState, a: TrafficAgent, startLane?: string): void {
  const network = town.network;
  const at = a.path[a.pathIndex]?.lane ?? 0;
  const current = startLane ?? a.lanes[at] ?? a.exitLane;
  if (a.role === 'civilian' && !canSearch(network, state, current, v.id)) {
    if (startLane) setPath(network, v, a, [current], true);
    return;
  }
  if (a.role === 'civilian') state.searchTick = state.tick;
  const aware = state.time - a.sawAt < MEMORY;
  const cost: RouteCost = {
    police: a.role === 'police', state,
    ...(a.role === 'civilian' && aware ? { avoidX: a.sawX, avoidY: a.sawY } : {}),
  };
  const { dist, prev } = routeFrom(network, current, cost);
  let target: string | undefined;
  if (a.role === 'police') target = laneNearest(network, a.sawX, a.sawY, dist);
  else {
    let best = Infinity;
    for (const e of state.exits) {
      const d = (dist.get(e.outbound) ?? Infinity) + (e.outbound === a.exitLane ? 0 : 45);
      if (d < best) { best = d; target = e.outbound; }
    }
    if (!target) {
      noRoute(network, state, current, dist, v.id);
      // Retain the old path toward the obstacle, where the local driver can turn around.
      if (!startLane) return;
    } else a.exitLane = target;
  }
  const lanes = target ? unwind(prev, current, target) : [current];
  if (a.role === 'civilian' && target && a.path.length) {
    const changed = a.lanes.length - at !== lanes.length || lanes.some((id, i) => a.lanes[at + i] !== id);
    if (!changed && !startLane) return;
    if (changed) state.stats.reroutes++;
  }
  setPath(network, v, a, lanes, startLane !== undefined);
}

/** The reachable lane passing closest to a point. */
export function laneNearest(network: RoadNetwork, x: number, y: number, reachable: ReadonlyMap<string, number>): string | undefined {
  let best: string | undefined, bestD = Infinity;
  for (const id of reachable.keys()) {
    const lane = indexNetwork(network).laneById.get(id);
    if (!lane || laneClass(network, lane) === 'driveway') continue;
    for (const p of lanePoints(network, id)) {
      const d = Math.hypot(p.x - x, p.y - y);
      if (d < bestD) { bestD = d; best = id; }
    }
  }
  return best;
}

/** Whether driving from the end of one lane onto the next is a turn onto another road, not straight on or a U-turn. */
function turnsOnto(network: RoadNetwork, fromId: string, toId: string): boolean {
  const idx = indexNetwork(network), from = idx.laneById.get(fromId), to = idx.laneById.get(toId);
  if (!from || !to || from.segmentId === to.segmentId) return false;
  const p = lanePoints(network, fromId), q = lanePoints(network, toId);
  if (p.length < 2 || q.length < 2) return false;
  const out = Math.atan2(p[p.length - 1]!.y - p[p.length - 2]!.y, p[p.length - 1]!.x - p[p.length - 2]!.x);
  return Math.abs(wrapAngle(Math.atan2(q[1]!.y - q[0]!.y, q[1]!.x - q[0]!.x) - out)) > 0.35;
}

export function setPath(network: RoadNetwork, v: VehicleState, a: TrafficAgent, lanes: string[], fresh: boolean): void {
  const path: TrafficAgent['path'] = [];
  const idx = indexNetwork(network), hw = vehicleDefinition(v.definitionId).width * v.scale * 0.5;
  lanes.forEach((id, li) => {
    const pts = lanePoints(network, id);
    // Lanes sit close to the centre line, so a car keeps toward its own kerb as far as the pavement allows.
    const lane = idx.laneById.get(id), seg = lane && idx.segmentById.get(lane.segmentId);
    const pad = lane && seg ? clamp(seg.width * 0.5 - Math.abs(lane.offset) - hw - 0.05, 0, KERB_PAD) * Math.sign(lane.offset) * lane.dir : 0;
    // Lanes meet at the middle of a junction, which makes every turn a hook. Leaving out the last
    // stretch in and the first stretch out turns it into a corner a car can follow without swinging wide.
    const trim = pts.length > CORNER_TRIM * 2 + 1;
    const from = trim && li > 0 && turnsOnto(network, lanes[li - 1]!, id) ? CORNER_TRIM : 0;
    const to = trim && li < lanes.length - 1 && turnsOnto(network, id, lanes[li + 1]!) ? pts.length - CORNER_TRIM : pts.length;
    for (let i = from; i < to; i++) {
      const p = pts[i]!, q = pts[Math.max(0, i - 1)]!, r = pts[Math.min(pts.length - 1, i + 1)]!, l = Math.hypot(r.x - q.x, r.y - q.y) || 1;
      path.push({ x: p.x - (r.y - q.y) / l * pad, y: p.y + (r.x - q.x) / l * pad, lane: li });
    }
  });
  a.lanes = lanes;
  a.path = path;
  // Resume at the closest point ahead on the first lane.
  let best = 0, bestD = Infinity;
  const f = Math.cos(v.heading), g = Math.sin(v.heading);
  for (let i = 0; i < path.length && path[i]!.lane === 0; i++) {
    const dx = path[i]!.x - v.x, dy = path[i]!.y - v.y, d = Math.hypot(dx, dy);
    if (!fresh && dx * f + dy * g < -0.5) continue;
    if (d < bestD) { bestD = d; best = i; }
  }
  // A late detour can trim the end of the approach behind a driver already
  // turning. Resume at that corner, never at the origin of the whole lane.
  if (!Number.isFinite(bestD) && a.role === 'civilian') {
    const next = path.findIndex(p => p.lane > 0);
    if (next > 0) best = next - 1;
  }
  a.pathIndex = best;
}

// ---------------------------------------------------------------- spawning

const CIVILIAN_MIX: readonly [string, number][] = [['car', 39], ['hatchback', 17], ['pickup', 29], ['panel-van', 11], ['box-truck', 4]];
const CITY_MIX: readonly [string, number][] = [['car', 39], ['hatchback', 25], ['pickup', 14], ['panel-van', 15], ['box-truck', 5], ['bus', 2]];
const FINISHES = [0x9e4242, 0xd8d0bb, 0x325570, 0x497467, 0x625a60, 0xd99738, 0x363943, 0xa2afbb];

function pickCivilian(state: TrafficState): string {
  const mix = state.config.city ? CITY_MIX : CIVILIAN_MIX;
  let roll = state.rng.next() * 100;
  for (const [id, w] of mix) if ((roll -= w) <= 0) return id;
  return 'car';
}

function pickUnit(state: TrafficState): string {
  let roll = state.rng.next() * state.dispatch.reduce((n, [, w]) => n + w, 0);
  for (const [id, w] of state.dispatch) if ((roll -= w) <= 0) return id;
  return state.dispatch[0]?.[0] ?? 'police-cruiser';
}

const unitOf = (v: VehicleState) => AUTHORITY_UNITS[v.definitionId] ?? AUTHORITY_UNITS['police-cruiser']!;

export function newAgent(role: TrafficRole, exitLane: string, cruise: number): TrafficAgent {
  return {
    role, mode: role === 'police' ? 'pursue' : 'cruise', lanes: [], path: [], pathIndex: 0, exitLane, cruise,
    modeT: 0, turnStartHeading: 0, sawX: 0, sawY: 0, sawAt: -Infinity, repathAt: 0, stuckT: 0, jamT: 0, hitCd: 0,
    dozerContact: 0, bladeContact: 0, ramContact: 0, ramAfter: 0, ramFails: 0, pinT: 0, braced: false, breached: false, flank: 0, swerve: 0,
    pass: 0, passKey: '', passX: 0, passY: 0, passR: 0, waitT: 0, blockedBy: '', pushT: 0, pushKey: '', backoffs: 0, turnAt: 0,
  };
}

// Intact driveway cars are off-road. They cannot reserve a lane spawn or occupy the
// approach to an exit. Once struck, they can obstruct traffic like any other car.
function spotClear(town: Town, x: number, y: number, radius: number, onLane = false): boolean {
  return !town.vehicles.some(v => !v.suspended && !(onLane && onDriveway(v)) && Math.hypot(v.x - x, v.y - y) < radius);
}

/** Pick among reachable, clear destinations only. Avoiding trivial returns at entry and
 * precomputing the route here saves the old second whole-network search after each spawn. */
export function trip(network: RoadNetwork, state: TrafficState, lane: string): string[] | undefined {
  if (state.laneBlocked.has(lane)) { state.stats.blockedOrigins++; return; }
  if (!canSearch(network, state, lane)) return;
  const { dist, prev } = routeFrom(network, lane, { police: false, state, requireClear: true });
  const options = state.exits.filter(e => e.inbound !== lane && dist.has(e.outbound));
  if (!options.length) { noRoute(network, state, lane, dist); return; }
  const exit = state.rng.pick(options);
  return unwind(prev, lane, exit.outbound);
}

/** Place a vehicle on a lane at point `at`, heading along it. */
function placeOnLane(town: Town, state: TrafficState, id: string, role: TrafficRole, laneId: string, at: number): VehicleState | null {
  const pts = lanePoints(town.network, laneId);
  if (pts.length < 3) return null;
  const def = vehicleDefinition(id), radius = def.length * 0.5;
  let i = clamp(at, 0, pts.length - 2);
  if (town.perimeter) {
    // Admit a bus only once its tail has cleared the painted continuation.
    const clearance = Math.hypot(radius, def.width * .5);
    while (i < pts.length - 1 && distanceInside(town, pts[i]!) < clearance) i++;
    if (i === pts.length - 1) return null;
  }
  const p = pts[i]!, q = pts[i + 1]!;
  if (!spotClear(town, p.x, p.y, Math.max(4.6, radius + 2.8), true)
      || state.barriers.some(o => !o.prop?.broken && boxDistance(o, p.x, p.y) < 0.8)) return null;
  const route = role === 'civilian' ? trip(town.network, state, laneId) : undefined;
  if (role === 'civilian' && !route) return null;
  const heading = Math.atan2(q.y - p.y, q.x - p.x);
  // Leave room for the opposing vehicle on both the entry and its continuation.
  // A pickup and van can wedge nose to nose even on a straight 2.8-unit road.
  if (route && vehicleDefinition(id).width > 1.2) {
    const idx = indexNetwork(town.network);
    let narrowest = Infinity;
    for (const l of route) {
      const segment = idx.segmentById.get(idx.laneById.get(l)!.segmentId)!;
      narrowest = Math.min(narrowest, segment.width);
    }
    if (narrowest < 3.2) id = 'car';
    else if ((id === 'bus' && narrowest < 4.5) || (id === 'box-truck' && narrowest < 3.5)) id = 'panel-van';
  }
  const v = createVehicle(id, p.x, p.y, heading, state.rng.int(0, 1));
  const lane = indexNetwork(town.network).laneById.get(laneId)!;
  const cruise = role === 'police' ? POLICE_CRUISE : CRUISE[laneClass(town.network, lane)] * state.rng.range(0.9, 1.1);
  const exit = route?.at(-1) ?? laneId;
  const a = newAgent(role, exit, cruise);
  v.traffic = a;
  v.autonomous = true;
  v.sleeping = false;
  v.routeStatus = 'driving';
  v.vx = Math.cos(heading) * cruise * 0.6;
  v.vy = Math.sin(heading) * cruise * 0.6;
  if (role === 'police') {
    v.wreckAfterHits = unitOf(v).hits;
    v.hits = 0;
    // Flankers split left, right and rear by turns, so a pack closes a box instead of queueing at the blade.
    if (unitOf(v).flanks) a.flank = FLANKS[v.id % FLANKS.length]!;
  }
  if (town.network.grade && !town.network.interchange?.ride(v, lane.segmentId) && !v.layer)
    seatOnTerrain(town.network.grade, v);
  town.vehicles.push(v);
  if (route) {
    if (id !== 'bus' && state.rng.chance(0.4)) a.paint = state.rng.pick(FINISHES);
    setPath(town.network, v, a, route, true);
  } else replan(town, state, v, a, laneId);
  return v;
}

// Forecast the next approach without consuming a traffic draw. A blocked
// entrance or intervening traffic can change the order before dispatch.
function entranceOrder(state: TrafficState, rng: Rng) {
  return state.exits.map(e => ({ e, k: rng.next() })).sort((a, b) => a.k - b.k).map(o => o.e);
}

function entranceClear(town: Town, dozer: Dozer, e: Gateway) {
  return Math.hypot(e.x - dozer.x, e.y - dozer.y) >= 16 && !town.vehicles.some(o => {
    if (o.suspended || onDriveway(o)) return false;
    const dx = e.x - o.x, dy = e.y - o.y, d = Math.hypot(dx, dy);
    return d < 6 || (d < EXIT_CLEAR && dx * Math.cos(o.heading) + dy * Math.sin(o.heading) > 0.85 * d);
  });
}

export function forecastEntrance(town: Town, state: TrafficState, dozer: Dozer) {
  return entranceOrder(state, state.rng.copy()).find(e => entranceClear(town, dozer, e));
}

/** Enter at a random clear edge, away from the dozer. */
function spawnAtEdge(town: Town, state: TrafficState, dozer: Dozer, role: TrafficRole): VehicleState | null {
  for (const e of entranceOrder(state, state.rng)) {
    if (!entranceClear(town, dozer, e)) continue;
    const ordered = role === 'police' ? state.ordered[0] : undefined;
    const v = placeOnLane(town, state, ordered ?? (role === 'police' ? pickUnit(state) : pickCivilian(state)), role, e.inbound, 2);
    if (v) {
      if (ordered) state.ordered.shift();
      if (role === 'civilian') state.stats.entries++;
      return v;
    }
  }
  return null;
}

/** Start with some cars already on public lanes, clear of the dozer's spawn. */
function seedTraffic(town: Town, state: TrafficState): void {
  const lanes = town.network.lanes.filter(l => laneClass(town.network, l) !== 'driveway' && lanePoints(town.network, l.id).length > 6);
  // Reserve storage for turning and through movements. Only count usable public roads.
  const space = lanes.reduce((n, l) => n + Math.max(0, lanePoints(town.network, l.id).length - 5), 0);
  const want = Math.min(Math.round(state.config.civilians * 0.6), Math.floor(space / 6));
  // Long freeway decks have far fewer graph nodes per mile than the grid.
  // Distribute some of the same civilian fleet along those longer journeys.
  const express = town.network.interchange ? lanes.filter(l => {
    const s = indexNetwork(town.network).segmentById.get(l.segmentId)!;
    return s.layer && (s.width > 5 || s.layer > 1);
  }) : [];
  for (let tries = 0; tries < want * 6 && civilians(town) < want && lanes.length; tries++) {
    const pool = express.length && tries < Math.ceil(want * .23) ? express : lanes;
    const lane = state.rng.pick(pool), pts = lanePoints(town.network, lane.id);
    const at = state.rng.int(3, pts.length - 4), p = pts[at]!;
    if (Math.hypot(p.x - town.spawnX, p.y - town.spawnY) < 14) continue;
    placeOnLane(town, state, pickCivilian(state), 'civilian', lane.id, at);
  }
}

const isAgent = (v: VehicleState, role?: TrafficRole) => !!v.traffic && v.status === 'operational' && (!role || v.traffic.role === role);
function civilians(town: Town): number {
  let n = 0;
  for (const v of town.vehicles) if (isAgent(v, 'civilian')) n++;
  return n;
}

function stepSpawns(town: Town, state: TrafficState, dozer: Dozer, dt: number): void {
  state.spawnT -= dt;
  if (state.spawnT <= 0) {
    state.spawnT = (26 / Math.max(1, state.config.civilians)) * state.rng.range(0.6, 1.4);
    const count = civilians(town);
    // Stop feeding a standstill. Re-evaluate as soon as the entrance or queues drain.
    if (count < state.config.civilians && (count < 6 || town.vehicles.filter(v => isAgent(v, 'civilian') && v.traffic!.stuckT > 3).length * 2 < count))
      spawnAtEdge(town, state, dozer, 'civilian');
  }
  if (state.policeQueued > 0 && spawnAtEdge(town, state, dozer, 'police')) state.policeQueued--;
}

// ---------------------------------------------------------------- perception

/** Whether the dozer is inside the driver's forward cone and not hidden behind a building. */
export function seesDozer(town: Town, v: VehicleState, dozer: Dozer): boolean {
  const d = vehicleDefinition(v.definitionId), f = Math.cos(v.heading), g = Math.sin(v.heading);
  const fx = v.x + f * d.length * 0.5 * v.scale, fy = v.y + g * d.length * 0.5 * v.scale;
  const dx = dozer.x - fx, dy = dozer.y - fy, dist = Math.hypot(dx, dy);
  if (dist > SIGHT.range) return false;
  if (dist > 1e-3 && (dx * f + dy * g) / dist < Math.cos(SIGHT.halfAngle)) return false;
  return !sightBlocked(town, fx, fy, dozer.x, dozer.y);
}

/** A standing ground- or first-floor cell between the two points. */
export function sightBlocked(town: Town, x0: number, y0: number, x1: number, y1: number): boolean {
  const minX = Math.min(x0, x1), maxX = Math.max(x0, x1), minY = Math.min(y0, y1), maxY = Math.max(y0, y1);
  for (const b of town.buildings) {
    if (b.retired) continue;
    const bw = b.w * b.cellSize, bd = b.d * b.cellSize;
    if (b.x > maxX || b.y > maxY || b.x + bw < minX || b.y + bd < minY) continue;
    if (!segmentHitsBox(x0, y0, x1, y1, { x: b.x - 1, y: b.y - 1, w: bw + 2, d: bd + 2 })) continue;
    for (const c of b.cells) {
      if (c.floor > 1 || !cellPresent(c)) continue;
      if (segmentHitsBox(x0, y0, x1, y1, cellWorldBox(b, c))) return true;
    }
  }
  return false;
}

/** Slab test of a line segment against an axis-aligned box. */
function segmentHitsBox(x0: number, y0: number, x1: number, y1: number, box: { x: number; y: number; w: number; d: number }): boolean {
  let t0 = 0, t1 = 1;
  const dx = x1 - x0, dy = y1 - y0;
  for (const [p, d, lo, hi] of [[x0, dx, box.x, box.x + box.w], [y0, dy, box.y, box.y + box.d]] as const) {
    if (Math.abs(d) < 1e-9) {
      if (p < lo || p > hi) return false;
      continue;
    }
    let a = (lo - p) / d, b = (hi - p) / d;
    if (a > b) [a, b] = [b, a];
    t0 = Math.max(t0, a);
    t1 = Math.min(t1, b);
    if (t0 > t1) return false;
  }
  return true;
}

// ---------------------------------------------------------------- driving

interface RoadSample extends Point { lane: string; revision: number; height: number }
interface Obstacle { z?: number; deck?: string; prop?: Town['props'][number]; x: number; y: number; heading: number; hl: number; hw: number; vx: number; vy: number; speed: number; key: string; agent?: TrafficAgent; dozer?: boolean }

interface Obstacles {
  all: Obstacle[];
  dozer: Obstacle;
  live: Set<number>;
  grid?: SpatialHash<number>;
  indices: number[];
  near: Obstacle[];
}

export function obstacles(town: Town, dozer: Dozer, state: TrafficState): Obstacles {
  const live = new Set<number>();
  const out: Obstacle[] = [];
  for (const v of town.vehicles) {
    if (v.suspended) continue;
    if (v.status === 'operational') live.add(v.id);
    const d = vehicleDefinition(v.definitionId);
    out.push({ x: v.x, y: v.y, z: v.elev, deck: v.deckId, heading: v.heading, hl: d.length * v.scale * 0.5, hw: d.width * v.scale * 0.5, vx: v.vx, vy: v.vy, speed: Math.hypot(v.vx, v.vy), key: `v${v.id}`, agent: v.traffic && v.status === 'operational' && !v.traffic.braced ? v.traffic : undefined });
  }
  // The dozer's box runs from its tail to the blade edge and is as wide as the blade.
  const front = DOZER.bladeReach + DOZER.bladeDepth, mid = (front - DOZER.length * 0.5) * 0.5;
  const bx = dozer.x + Math.cos(dozer.heading) * mid, by = dozer.y + Math.sin(dozer.heading) * mid;
  const body = { z: dozer.elev, deck: dozer.deckId, heading: dozer.heading, hl: (front + DOZER.length * 0.5) * 0.5, hw: DOZER.bladeHalf * (dozer.bladeWidthMul ?? 1) + 0.15, vx: dozer.vx, vy: dozer.vy, speed: dozerSpeed(dozer), key: 'dozer', dozer: true };
  const blade = { x: bx, y: by, ...body };
  out.push(blade);
  // A dozer on the move also blocks the spot it is about to reach.
  if (body.speed > 2) out.push({ x: bx + dozer.vx * DOZER_LEAD, y: by + dozer.vy * DOZER_LEAD, ...body });
  for (const o of state.barriers) if (!o.prop?.broken) out.push(o);
  // Keep the linear walk for small populations. Large fleets index centres,
  // the same points tested by pathGap, once per decision step.
  const grid = out.length >= 96 ? new SpatialHash<number>(16) : undefined;
  if (grid) for (let i = 0; i < out.length; i++) grid.insert(out[i]!.x, out[i]!.y, 0, 0, i);
  return { all: out, dozer: blade, live, grid, indices: [], near: [] };
}

/** The snapshot owns the scratch arrays. A path check returns only its blocker,
 * so the next driver (or a second check for junction clearance) can reuse them. */
function nearbyObstacles(obs: Obstacles, v: VehicleState, radius: number, skip: string): Obstacle[] {
  const { all, grid, indices, near } = obs;
  near.length = 0;
  const self = `v${v.id}`;
  if (grid) {
    grid.query(v.x - radius, v.y - radius, radius * 2, radius * 2, indices);
    // Same first blocker on a tie, including current and predicted dozer boxes.
    indices.sort((a, b) => a - b);
  }
  const n = grid ? indices.length : all.length;
  for (let i = 0; i < n; i++) {
    const o = all[grid ? indices[i]! : i]!, dx = o.x - v.x, dy = o.y - v.y;
    if ((v.deckId || o.deck) && v.deckId !== o.deck && Math.abs((o.z ?? o.prop?.elev ?? 0) - v.elev) > 1.5) continue;
    if (Math.abs(dx) < radius && Math.abs(dy) < radius && o.key !== self && o.key !== skip && dx * dx + dy * dy < radius * radius) near.push(o);
  }
  return near;
}

/** Distance from a point to an obstacle's rectangle. */
function boxDistance(o: Obstacle, x: number, y: number): number {
  const dx = x - o.x, dy = y - o.y, c = Math.cos(o.heading), s = Math.sin(o.heading);
  const a = Math.abs(dx * c + dy * s) - o.hl, b = Math.abs(-dx * s + dy * c) - o.hw;
  if (a <= 0 || b <= 0) return Math.max(a, b);
  return Math.sqrt(a * a + b * b);
}

/**
 * Free distance along the path before something blocks it, and that blocker. `shift` moves the
 * path sideways (left of travel is positive) and `skip` names an obstacle to leave out: together
 * they test the line a car takes around something.
 */
function pathGap(v: VehicleState, a: TrafficAgent, obs: Obstacles, reach: number, shift = 0, skip = ''): { gap: number; blocker?: Obstacle } {
  const d = vehicleDefinition(v.definitionId), half = d.width * v.scale * 0.5 + 0.1, nose = d.length * v.scale * 0.5;
  const near = nearbyObstacles(obs, v, reach + nose + 4 + Math.abs(shift), skip);
  if (!near.length) return { gap: Infinity };
  // A car that is off its line (coming out of a turn, say) sweeps the ground between: start from where it
  // meets the line and carry its sideways error forward, fading over the distance it takes to straighten up.
  const p0 = a.path[Math.max(0, a.pathIndex - 1)], p1 = a.path[a.pathIndex];
  let px = v.x, py = v.y, ex = 0, ey = 0;
  if (p0 && p1 && p0 !== p1) {
    const dx = p1.x - p0.x, dy = p1.y - p0.y, t = ((v.x - p0.x) * dx + (v.y - p0.y) * dy) / (dx * dx + dy * dy || 1);
    px = p0.x + dx * t; py = p0.y + dy * t;
    ex = v.x - px; ey = v.y - py;
    const e = Math.hypot(ex, ey);
    if (e > 1.5) { ex *= 1.5 / e; ey *= 1.5 / e; }
  }
  let walked = 0;
  for (let i = a.pathIndex; i < a.path.length && walked < reach + nose; i++) {
    const p = a.path[i]!, step = Math.hypot(p.x - px, p.y - py), parts = Math.max(1, Math.ceil(step / 0.6));
    const ux = step > 1e-6 ? (p.x - px) / step : Math.cos(v.heading), uy = step > 1e-6 ? (p.y - py) / step : Math.sin(v.heading);
    const sx = -uy * shift, sy = ux * shift;
    for (let k = 1; k <= parts; k++) {
      const at = walked + step * k / parts, fade = Math.max(0, 1 - at / STRAIGHTEN);
      const x = px + (p.x - px) * k / parts + sx + ex * fade, y = py + (p.y - py) * k / parts + sy + ey * fade;
      if (at < nose * 0.5) continue;
      for (const o of near) {
        const bound = o.hl + o.hw + half;
        if (Math.abs(x - o.x) > bound || Math.abs(y - o.y) > bound) continue;
        // Traffic coming the other way is in its own lane beside this one: it counts only if the two would touch.
        const oncoming = o.agent && Math.cos(o.heading) * ux + Math.sin(o.heading) * uy < -0.3;
        if (boxDistance(o, x, y) < (oncoming ? half - 0.1 : half)) return { gap: Math.max(0, at - nose - 0.4), blocker: o };
      }
    }
    walked += step;
    px = p.x; py = p.y;
  }
  return { gap: Infinity };
}

/** Pure-pursuit steering toward the path point one look-ahead away, nudged sideways by `swerve`. */
function pursue(v: VehicleState, a: TrafficAgent, speed: number): { steer: number; turnAhead: number; askew: number } {
  const d = vehicleDefinition(v.definitionId), wb = d.drive.wheelbase * v.scale;
  const f = Math.cos(v.heading), g = Math.sin(v.heading);
  // A glancing impact or a tight turn may put the next point behind the bumper.
  // Never skip the rest of a route merely because the driver is facing away.
  while (a.pathIndex < a.path.length - 1) {
    const p = a.path[a.pathIndex]!, dx = p.x - v.x, dy = p.y - v.y;
    const d2 = dx * dx + dy * dy;
    if (d2 < 1 || (d2 < 9 && dx * f + dy * g < 0)) a.pathIndex++;
    else break;
  }
  const look = clamp(Math.abs(speed) * 0.3 + 1.4, 1.8, 4.2);
  let target = a.path[a.path.length - 1]!;
  for (let i = a.pathIndex; i < a.path.length; i++) {
    if (Math.hypot(a.path[i]!.x - v.x, a.path[i]!.y - v.y) >= look) { target = a.path[i]!; break; }
  }
  let tx = target.x, ty = target.y;
  if (a.swerve) {
    const h = Math.atan2(ty - v.y, tx - v.x);
    tx -= Math.sin(h) * a.swerve;
    ty += Math.cos(h) * a.swerve;
  }
  const alpha = wrapAngle(Math.atan2(ty - v.y, tx - v.x) - v.heading);
  const dist = Math.max(0.5, Math.hypot(tx - v.x, ty - v.y));
  // How sharply the road bends over the next stretch, for corner speed.
  const far = a.path[Math.min(a.path.length - 1, a.pathIndex + 6)]!;
  const turnAhead = Math.abs(wrapAngle(Math.atan2(far.y - v.y, far.x - v.x) - v.heading));
  // How far the car points off the lane it is on.
  const here = a.path[a.pathIndex]!, on = a.path[Math.min(a.path.length - 1, a.pathIndex + 1)]!;
  const askew = on === here ? 0 : Math.abs(wrapAngle(Math.atan2(on.y - here.y, on.x - here.x) - v.heading));
  return { steer: Math.atan2(2 * wb * Math.sin(alpha), dist), turnAhead, askew };
}

function forwardSpeed(v: VehicleState): number {
  return v.vx * Math.cos(v.heading) + v.vy * Math.sin(v.heading);
}

function drive(v: VehicleState, speed: number, steer: number): void {
  const cur = forwardSpeed(v);
  const braking = Math.abs(speed) < Math.abs(cur) || Math.sign(speed) !== Math.sign(cur);
  v.control = { speed, steer, accel: braking ? BRAKE : ACCEL };
}

function onRoad(town: Town, x: number, y: number): boolean {
  return roadSurfaceAt(town.network, x, y).on;
}

const clusterCache = new WeakMap<RoadNetwork, Map<string, string>>();

/** A driveway cuts the host lane for access, but has no civilian through movement to reserve. */
function publicJunction(network: RoadNetwork, node: RoadNetwork['nodes'][number]): boolean {
  if (node.segmentIds.length < 3) return false;
  const idx = indexNetwork(network);
  let n = 0;
  for (const id of node.segmentIds) if (idx.segmentById.get(id)?.roadClass !== 'driveway' && ++n >= 3) return true;
  return false;
}

/** Junction nodes within a few units of each other share one reservation, keyed by the first node id. */
function junctionCluster(network: RoadNetwork, nodeId: string): string {
  let map = clusterCache.get(network);
  if (!map) {
    map = new Map();
    const junctions = network.nodes.filter(n => publicJunction(network, n));
    for (const n of junctions) {
      if (map.has(n.id)) continue;
      const stack = [n];
      map.set(n.id, n.id);
      while (stack.length) {
        const cur = stack.pop()!;
        for (const o of junctions) {
          if (map.has(o.id) || Math.hypot(o.x - cur.x, o.y - cur.y) > 6) continue;
          map.set(o.id, n.id);
          stack.push(o);
        }
      }
    }
    clusterCache.set(network, map);
  }
  return map.get(nodeId) ?? nodeId;
}

interface Junction extends Movement { bend: boolean; id: string; x: number; y: number; along: number; radius: number; approach: string; departure: string }

/** Shortest distance between two line segments; zero when they cross. */
function segmentGap(a: Point, b: Point, c: Point, d: Point): number {
  const side = (p: Point, q: Point, r: Point) => (q.x - p.x) * (r.y - p.y) - (q.y - p.y) * (r.x - p.x);
  if (side(a, b, c) * side(a, b, d) < 0 && side(c, d, a) * side(c, d, b) < 0) return 0;
  const reach = (p: Point, q: Point, r: Point) => {
    const dx = r.x - q.x, dy = r.y - q.y, l = dx * dx + dy * dy;
    const t = l > 1e-9 ? clamp(((p.x - q.x) * dx + (p.y - q.y) * dy) / l, 0, 1) : 0;
    return Math.hypot(p.x - q.x - dx * t, p.y - q.y - dy * t);
  };
  return Math.min(reach(a, c, d), reach(b, c, d), reach(c, a, b), reach(d, a, b));
}

/** Two lines across a junction that pass closer than a car's width. */
function linesCross(p: readonly Point[], q: readonly Point[], gap = LINE_GAP): boolean {
  for (let i = 1; i < p.length; i++)
    for (let k = 1; k < q.length; k++)
      if (segmentGap(p[i - 1]!, p[i]!, q[k - 1]!, q[k]!) < gap) return true;
  return false;
}

/** How far a junction's box reaches from its node: half the widest road meeting there, and a little more. */
function junctionRadius(network: RoadNetwork, node: RoadNetwork['nodes'][number]): number {
  const idx = indexNetwork(network);
  return Math.max(...node.segmentIds.map(id => idx.segmentById.get(id)?.width ?? 3)) * 0.5 + 0.6;
}

// Immutable path identity changes on replan. Locate crossings and measure arc lengths
// once, leaving only one distance to update per approach on the hot path.
const crossingCache = new WeakMap<TrafficAgent['path'], {
  lengths: Float64Array; crossings: { index: number; distance: number; junction: Junction }[];
}>();

function routeCrossings(town: Town, v: VehicleState, a: TrafficAgent) {
  const shape = vehicleDefinition(v.definitionId);
  const sweep = Math.hypot(shape.length, shape.width) * 0.5 * v.scale;
  const idx = indexNetwork(town.network);
  const lengths = new Float64Array(a.path.length);
  const crossings: { index: number; distance: number; junction: Junction }[] = [];
  for (let i = 0; i < a.path.length; i++) {
    const p = a.path[i]!, prev = a.path[i - 1];
    if (prev) lengths[i] = lengths[i - 1]! + Math.hypot(p.x - prev.x, p.y - prev.y);
    const next = a.path[i + 1];
    if (!next || next.lane === p.lane) continue;
    const lane = idx.laneById.get(a.lanes[p.lane]!), seg = lane && idx.segmentById.get(lane.segmentId);
    const node = seg && idx.nodeById.get(lane!.dir === 1 ? seg.endId : seg.startId);
    if (!node) continue;
    // A tight, two-arm street corner also needs one turning vehicle at a time.
    const bend = !publicJunction(town.network, node);
    const departure = a.lanes[next.lane]!, turn = turnsOnto(town.network, lane!.id, departure);
    if (bend && !turn) continue;
    // The line driven across: a couple of points back down the lane in, the lane ends, and a couple of points up the lane out.
    const line = [a.path[Math.max(0, i - 2)]!, p, next, a.path[Math.min(a.path.length - 1, i + 3)]!];
    crossings.push({ index: i, distance: lengths[i]! + Math.hypot(node.x - p.x, node.y - p.y),
      junction: { bend, id: junctionCluster(town.network, node.id), x: node.x, y: node.y, along: 0,
        radius: junctionRadius(town.network, node), from: seg!.id, approach: lane!.id,
        departure, line, sweep: turn ? sweep : 0 } });
  }
  const plan = { lengths, crossings };
  crossingCache.set(a.path, plan);
  return plan;
}

function junctionsAhead(town: Town, v: VehicleState, a: TrafficAgent, reach: number): Junction[] {
  const { crossings, lengths } = crossingCache.get(a.path) ?? routeCrossings(town, v, a);
  const out: Junction[] = [], p = a.path[a.pathIndex]!;
  const at = lengths[a.pathIndex]! - Math.hypot(p.x - v.x, p.y - v.y);
  for (const c of crossings) {
    if (c.index < a.pathIndex) continue;
    if (lengths[c.index]! - at >= reach) break;
    c.junction.along = c.distance - at;
    out.push(c.junction);
  }
  return out;
}

function turnsAcrossCentre(line: Point[]): boolean {
  const [a, b, c, d] = line;
  return (b!.x - a!.x) * (d!.y - c!.y) > (b!.y - a!.y) * (d!.x - c!.x);
}

/** Opposing turning cars rotate their corners into the space between their
 * centre lines. Reserve the turning envelopes, using the half-diagonal of each
 * body. Through lanes and turns around opposite kerbs can still run together. */
function pathsConflict(a: Movement, b: Movement): boolean {
  let gap = LINE_GAP;
  if (a.sweep && b.sweep) {
    const p = a.line, q = b.line;
    const dot = (p[1]!.x - p[0]!.x) * (q[1]!.x - q[0]!.x) + (p[1]!.y - p[0]!.y) * (q[1]!.y - q[0]!.y);
    // Only turn pairs crossing the road centre need the extra clearance.
    // Kerb turns on narrow streets can otherwise keep each other queued.
    if (dot < 0 && turnsAcrossCentre(p) && turnsAcrossCentre(q)) gap = Math.max(gap, a.sweep + b.sweep);
  }
  return linesCross(a.line, b.line, gap);
}

/**
 * Two movements through a junction that get along: one follows the other in from the same road
 * (for a while, so the side road gets its turn), or their lines across never come close.
 */
function flowsTogether(h: JunctionHold, j: Junction, now: number): boolean {
  if (h.from === j.from) return now - h.since < PLATOON;
  return !j.bend && !pathsConflict(h, j);
}

/** First reason a ready driver is denied access to a crossing. */
function junctionConflict(town: Town, state: TrafficState, v: VehicleState, j: Junction, obs: Obstacles): WaitConflict | undefined {
  // Give the longest waiting ready approach its turn once conflicting reservations clear.
  // Don't serialize parallel lanes or let a blocked downstream approach hold up the street.
  const order = state.queues.get(v.id)?.since ?? state.time;
  for (const [id, q] of state.queues) {
    if (q.node.id !== j.id || q.node.from === j.from || q.since >= order || state.time - q.since < 1) continue;
    // Both directions at a tight bend share a single reservation even
    // when the two lines are separate. Apply the same rule to the queue
    // so a newer approach cannot keep taking the older driver's turn.
    if (j.bend || pathsConflict(j, q.node)) return { reason: 'priority', blocker: `v${id}` };
  }
  const live = (state.junctions.get(j.id) ?? []).filter(h => h.id !== v.id && state.time - h.at < 10 && obs.live.has(h.id));
  for (const h of live) if (!flowsTogether(h, j, state.time)) return { reason: 'reservation', blocker: `v${h.id}` };
  // Someone standing in the junction with no matching claim closes only the lines that run over them.
  const occupant = town.vehicles.find(o => o !== v && !o.suspended && o.traffic && o.status === 'operational' && Math.hypot(o.x - j.x, o.y - j.y) < j.radius &&
    !live.some(h => h.id === o.id && flowsTogether(h, j, state.time)) && linesCross([o, o], j.line, STANDING_GAP));
  if (occupant) return { reason: 'occupied', blocker: `v${occupant.id}` };
}
/**
 * Take the coming junction when nothing crossing it is in the way and there is room to drive
 * clear of it; otherwise the speed that stops short of it. Junctions too close together to stop
 * between are taken as one, so nobody waits inside a junction for the next.
 */
function yieldAtJunction(town: Town, state: TrafficState, v: VehicleState, a: TrafficAgent, obs: Obstacles, speed: number, skip: string, dt: number): number {
  const half = vehicleDefinition(v.definitionId).length * v.scale * 0.5;
  const reach = 6.5 + Math.max(0, speed) * speed / 18 + half;
  const ahead = junctionsAhead(town, v, a, reach + 16);
  if (!ahead.length && !state.junctions.size) return Infinity;
  const mine = (id: string) => !!state.junctions.get(id)?.some(h => h.id === v.id);
  // Stopped short of the next junction: give it up so cross traffic is not held for nothing.
  const waiting = a.stuckT > 0.4 && !!ahead[0] && ahead[0].along > ahead[0].radius + half + 0.5;
  releaseJunctions(town, state, v, half, waiting ? [] : ahead);
  const k = ahead.findIndex(j => !mine(j.id));
  const first = ahead[k];
  if (!first || first.along > reach) return Infinity;
  const chain = [first];
  for (let i = k + 1; i < ahead.length; i++) {
    const prev = chain[chain.length - 1]!, next = ahead[i]!;
    if (next.along - prev.along >= prev.radius + next.radius + half * 2 + 1.2) break;
    chain.push(next);
  }
  const need = chain.filter((j, i) => !mine(j.id) && chain.findIndex(q => q.id === j.id) === i);
  const last = chain[chain.length - 1]!, room = last.along + last.radius + half + 0.3;
  const beyond = pathGap(v, a, obs, room, a.swerve, skip);
  // Reserve only if we fit beyond the box. A stopped vehicle or an impassable
  // span can't promise storage. A lead car already clearing the junction can.
  const ready = !beyond.blocker || beyond.gap >= room || beyond.blocker.speed > 1.5;
  let denied: WaitConflict | undefined;
  if (!ready) denied = { reason: beyond.blocker!.agent ? 'queue' : 'obstruction', blocker: beyond.blocker!.key };
  else for (const j of need) {
    denied = junctionConflict(town, state, v, j, obs);
    if (denied) break;
  }
  if (denied) {
    const limit = Math.sqrt(2 * 9 * Math.max(0, first.along - first.radius - half - 1.4));
    if (limit < 0.5 && Math.abs(speed) < 0.5) {
      state.onWait?.({ id: v.id, node: first.id, approach: first.approach, departure: first.departure,
        gap: beyond.gap, required: room, reason: denied.reason, blocker: denied.blocker });
      const stats = state.stats;
      if (a.waitingAt !== first.id) { stats.waits++; a.junctionWait = 0; }
      a.waitingAt = first.id;
      a.junctionWait = (a.junctionWait ?? 0) + dt;
      stats.waiting++;
      stats.waitSeconds += dt;
      stats.maxWait = Math.max(stats.maxWait, a.junctionWait);
      stats.junctionSeconds[first.id] = (stats.junctionSeconds[first.id] ?? 0) + dt;
      if (!ready && beyond.blocker && !beyond.blocker.agent && a.junctionWait > 6 && state.time - a.turnAt > 12) {
        a.sawX = beyond.blocker.x; a.sawY = beyond.blocker.y; a.sawAt = state.time;
        startTurn(state, v, a);
      }
      if (ready) {
        const q = state.queues.get(v.id);
        if (q?.node === first) q.tick = state.tick;
        else state.queues.set(v.id, { node: first, since: state.time, tick: state.tick });
      }
    }
    return limit;
  }
  state.queues.delete(v.id);
  a.waitingAt = undefined;
  for (const j of need) {
    const holds = state.junctions.get(j.id) ?? [];
    // A follower inherits the platoon's start, so a long stream still yields to the side road.
    const since = holds.reduce((t, h) => h.from === j.from ? Math.min(t, h.since) : t, state.time);
    holds.push({ id: v.id, at: state.time, since, from: j.from, line: j.line, sweep: j.sweep });
    state.junctions.set(j.id, holds);
  }
  return Infinity;
}

/** Let go of any junction this car holds once it is out of the box and not headed back into it. */
function releaseJunctions(town: Town, state: TrafficState, v: VehicleState, half: number, keep: Junction[]): void {
  for (const [id, holds] of state.junctions) {
    const claim = holds.find(h => h.id === v.id);
    // Rerouting may retain the same junction but request a completely different turn.
    if (!claim || keep.some(j => j.id === id && j.line === claim.line)) continue;
    const inside = town.network.nodes.some(n => (n.id === id || (n.segmentIds.length >= 3 && junctionCluster(town.network, n.id) === id)) &&
      Math.hypot(n.x - v.x, n.y - v.y) < junctionRadius(town.network, n) + half + 0.3);
    if (inside) continue;
    const rest = holds.filter(h => h.id !== v.id);
    if (rest.length) state.junctions.set(id, rest); else state.junctions.delete(id);
  }
}
/**
 * The sideways offset that takes this car around a stopped obstacle, or undefined when neither
 * side works: the line has to stay on the pavement, clear of everything else, with nobody oncoming.
 */
function passOffset(town: Town, v: VehicleState, blocker: Obstacle, obs: Obstacles): { offset: number; reach: number } | undefined {
  const d = vehicleDefinition(v.definitionId), half = d.length * v.scale * 0.5, hw = d.width * v.scale * 0.5;
  const f = Math.cos(v.heading), g = Math.sin(v.heading), self = `v${v.id}`;
  const local = (x: number, y: number) => ({ along: (x - v.x) * f + (y - v.y) * g, lat: -(x - v.x) * g + (y - v.y) * f });
  const at = local(blocker.x, blocker.y), dh = blocker.heading - v.heading;
  const wide = Math.abs(Math.cos(dh)) * blocker.hw + Math.abs(Math.sin(dh)) * blocker.hl;
  const long = Math.abs(Math.cos(dh)) * blocker.hl + Math.abs(Math.sin(dh)) * blocker.hw;
  const end = at.along + long + half + 1.5;
  const others = obs.all.filter(o => o.key !== self && o.key !== blocker.key);
  const sides = [at.lat + wide + hw + PASS_MARGIN, at.lat - wide - hw - PASS_MARGIN].sort((p, q) => Math.abs(p) - Math.abs(q));
  for (const offset of sides) {
    if (Math.abs(offset) > 4.5) continue;
    let ok = true;
    for (let s = half; s <= end && ok; s += 0.7) {
      // Swing out on the way up, then hold the offset alongside.
      const off = offset * clamp((s - half) / Math.max(1, at.along - long - half), 0, 1);
      const x = v.x + f * s - g * off, y = v.y + g * s + f * off;
      const edge = off + Math.sign(offset) * hw * 0.9;
      ok = onRoad(town, x, y) && onRoad(town, v.x + f * s - g * edge, v.y + g * s + f * edge) && !others.some(o => boxDistance(o, x, y) < hw + 0.3);
    }
    // Someone coming the other way down that line.
    ok &&= !others.some(o => {
      if (!o.agent || Math.cos(o.heading - v.heading) > -0.5) return false;
      const p = local(o.x, o.y);
      return Math.abs(p.lat - offset) < hw + o.hw + 0.4 && p.along > 0 && p.along < end + 6 + o.speed * 3;
    });
    if (ok) return { offset, reach: long };
  }
  return undefined;
}

/** The dozer right beside the car: the sideways lean away from it (0 when the road has no room), else undefined. */
function dozerBeside(town: Town, v: VehicleState, obs: Obstacles, half: number, hw: number): number | undefined {
  const body = obs.dozer;
  if (boxDistance(body, v.x, v.y) > hw + NEAR) return undefined;
  const f = Math.cos(v.heading), g = Math.sin(v.heading), dx = body.x - v.x, dy = body.y - v.y;
  // Already behind the tail: nothing to do but drive on.
  if (dx * f + dy * g < -half) return undefined;
  const lean = (-dx * g + dy * f >= 0 ? -1 : 1) * 0.6, edge = lean + Math.sign(lean) * hw;
  return onRoad(town, v.x + f * half - g * edge, v.y + g * half + f * edge) ? lean : 0;
}

function endPass(a: TrafficAgent): void {
  a.mode = 'cruise';
  a.modeT = 0;
  a.pass = 0;
  a.passKey = '';
}

/**
 * Held up in cruise by something in the lane: back away from a dozer driving at the car, steer
 * around anything that has stopped, and turn back when there is no way round. True when it took
 * the controls this step.
 */
function handleBlocker(town: Town, state: TrafficState, v: VehicleState, a: TrafficAgent, obs: Obstacles, blocker: Obstacle, gap: number, dt: number): boolean {
  const d = vehicleDefinition(v.definitionId), f = Math.cos(v.heading), g = Math.sin(v.heading);
  const half = d.length * v.scale * 0.5, hw = d.width * v.scale * 0.5, speedNow = forwardSpeed(v);
  if (blocker.dozer) { a.sawX = blocker.x; a.sawY = blocker.y; a.sawAt = state.time; }
  if (blocker.dozer && -(blocker.vx * f + blocker.vy * g) > 1.5) {
    // It is driving at the car: back away while there is clear road behind, then turn and go.
    a.waitT += dt;
    if (a.waitT > 1.2) { return startTurn(state, v, a); }
    const tx = v.x - f * (half + 0.9), ty = v.y - g * (half + 0.9), self = `v${v.id}`;
    const room = onRoad(town, tx, ty) && !obs.all.some(o => o.key !== self && !o.dozer && boxDistance(o, tx, ty) < hw + 0.3);
    drive(v, room ? -3.5 : 0, 0);
    return true;
  }
  // Stopped traffic is waited out unless it has plainly broken down; only wrecks, props and the dozer turn a car back.
  const still = !blocker.agent && blocker.speed < 1.2;
  if (!still || Math.abs(speedNow) > 0.8) { a.waitT = 0; return false; }
  a.waitT += dt;
  if (a.waitT < (blocker.dozer ? 0.6 : 1.2)) return false;
  const way = blocker.key.startsWith('span:') ? undefined : passOffset(town, v, blocker, obs);
  if (way) {
    a.pass = way.offset; a.passKey = blocker.key; a.passX = blocker.x; a.passY = blocker.y; a.passR = way.reach;
    a.waitT = 0; a.stuckT = 0; a.modeT = 0;
    // Too close to swing out that far: back up first.
    a.mode = gap < 1.5 + Math.abs(way.offset) * 1.3 ? 'recoil' : 'pass';
    drive(v, 0, 0);
    return true;
  }
  if (!blocker.agent && a.waitT > (blocker.dozer ? 1.6 : 4.5)) {
    a.sawX = blocker.x; a.sawY = blocker.y; a.sawAt = state.time;
    return startTurn(state, v, a);
  }
  // A wreck or prop in the lane: look for another road before giving up on this one.
  if (!blocker.dozer && !blocker.agent && state.time >= a.repathAt) { a.repathAt = state.time + 3; replan(town, state, v, a); }
  return false;
}

export function stepCivilian(town: Town, state: TrafficState, v: VehicleState, a: TrafficAgent, obs: Obstacles, dt: number): boolean {
  const d = vehicleDefinition(v.definitionId), f = Math.cos(v.heading), g = Math.sin(v.heading);
  const half = d.length * v.scale * 0.5, hw = d.width * v.scale * 0.5, self = `v${v.id}`;
  a.modeT += dt;

  if (a.mode === 'turn-forward' || a.mode === 'turn-reverse' || a.mode === 'recoil') {
    a.waitingAt = undefined;
    releaseJunctions(town, state, v, half, []);
  }
  if (a.mode === 'turn-forward' || a.mode === 'turn-reverse') return threePointTurn(town, state, v, a, obs, half);
  if (a.mode === 'recoil') {
    const tx = v.x - f * (half + 0.8), ty = v.y - g * (half + 0.8);
    const room = onRoad(town, tx, ty) && !obs.all.some(o => o.key !== self && boxDistance(o, tx, ty) < hw + 0.2);
    drive(v, room ? -2.5 : 0, 0);
    if (a.modeT > 0.8) {
      a.modeT = 0;
      if (a.pass) a.mode = 'pass';
      else { a.mode = 'cruise'; replan(town, state, v, a); }
    }
    return true;
  }
  // Going around something: track it, and finish once it is behind the tail or gone.
  if (a.mode === 'pass') {
    const o = obs.all.find(o => o.key === a.passKey);
    if (o) { a.passX = o.x; a.passY = o.y; }
    const behind = (a.passX - v.x) * f + (a.passY - v.y) * g < -(half + a.passR + 0.4);
    if (!o || behind || a.modeT > 9) endPass(a);
  }

  checkRoute(town, state, v, a);
  const speedNow = forwardSpeed(v);
  // Only a dozer right beside the car matters off the path: ease off and lean away from it.
  const beside = dozerBeside(town, v, obs, half, hw);
  a.swerve += clamp((a.mode === 'pass' ? a.pass : beside ?? 0) - a.swerve, -dt * 2.2, dt * 2.2);
  const { steer, turnAhead, askew } = pursue(v, a, speedNow);
  // Slow for the bend ahead, and hold that until the car is square in its lane again.
  let target = a.cruise * Math.max(0.32, (1 - turnAhead / 1.5) * clamp(1.25 - askew / 0.8, 0.35, 1));
  if (a.mode === 'pass') target = Math.min(target, 3.5);
  if (beside !== undefined) target = Math.min(target, 4);
  a.pushT = Math.max(0, a.pushT - dt);
  if (a.pushT > 0) target = Math.min(target, 2.5);
  const reach = 4 + Math.max(0, speedNow) * 1.3;
  const skip = a.mode === 'pass' ? a.passKey : a.pushT > 0 ? a.pushKey : '';
  const { gap, blocker } = pathGap(v, a, obs, Math.min(24, reach), a.swerve, skip);
  if (blocker) {
    // Hold well back from anything that is not traffic, to leave room to steer around it.
    const standoff = blocker.agent ? 1 : 2.4, lead = Math.max(0, blocker.vx * f + blocker.vy * g);
    // Slow enough to stop behind it even if it brakes hard.
    target = Math.min(target, Math.sqrt(lead * lead * 0.7 + 2 * 9 * Math.max(0, gap - standoff)));
    // Behind moving traffic, settle at a time gap instead of riding its bumper.
    if (blocker.agent && lead > 0.5) target = Math.min(target, Math.max(0, lead + (gap - standoff - 0.45 * Math.max(0, speedNow)) * 1.5));
  }
  a.blockedBy = blocker?.key ?? '';
  const limit = yieldAtJunction(town, state, v, a, obs, speedNow, skip, dt);
  if (limit > 0.5 || Math.abs(speedNow) >= 0.5) a.waitingAt = undefined;
  target = Math.min(target, limit);
  if (target < 0.3 && Math.abs(speedNow) < 0.3) a.stuckT += dt; else a.stuckT = Math.max(0, a.stuckT - dt * 2);

  if (a.mode === 'cruise' && blocker && gap < 6) {
    if (handleBlocker(town, state, v, a, obs, blocker, gap, dt)) return true;
  } else a.waitT = Math.max(0, a.waitT - dt);
  // Stopped nose to nose with a car from the other direction, on a narrow road or at a junction mouth: both squeeze by.
  if (blocker?.agent && a.pushT <= 0 && Math.abs(speedNow) < 1 && blocker.speed < 1 && Math.cos(blocker.heading - v.heading) < -0.3) { a.pushT = 1.5; a.pushKey = blocker.key; }
  if (blocker?.agent && blocker.agent.blockedBy === self && Math.abs(speedNow) < 2) {
    // Two cars each in the other's way: the older one eases past at once; the newer waits, then backs off to make room.
    if (v.id < idOf(town, blocker.agent)) { a.pushT = 2; a.pushKey = blocker.key; }
    else if (a.stuckT > 2) {
      a.stuckT = 0;
      if (++a.backoffs >= 4 && Math.cos(blocker.heading - v.heading) < -0.5) { a.backoffs = 0; return startTurn(state, v, a); }
      a.mode = 'recoil'; a.modeT = 0;
      return true;
    }
  }
  // A longer lock-up with no clear pair to blame: ease past whoever is in front.
  if (a.stuckT > 10 && blocker?.agent && a.pushT <= 0 && Math.cos(blocker.heading - v.heading) < 0.3) { a.pushT = 2.5; a.pushKey = blocker.key; a.stuckT = 6; }
  // Pressing on but going nowhere: something unseen holds the car. Back off and try again.
  a.jamT = target > 1 && Math.abs(speedNow) < 0.3 ? a.jamT + dt : 0;
  if (a.jamT > 2) {
    a.jamT = 0;
    if (++a.backoffs >= 3) { a.backoffs = 0; return startTurn(state, v, a); }
    a.mode = 'recoil'; a.modeT = 0; return true;
  }
  // The way round has closed: drop back into the lane and think again.
  if (a.mode === 'pass' && a.stuckT > 2.5) endPass(a);
  if (a.stuckT > 6 && state.time >= a.repathAt && (state.tick + v.id) % 18 === 0 && state.searchTick !== state.tick) {
    a.repathAt = state.time + 3;
    replan(town, state, v, a);
  }
  if (a.stuckT > 2) a.delayed = true;
  if (speedNow > 3 && a.stuckT === 0) {
    a.backoffs = 0;
    if (a.delayed) { a.delayed = false; state.stats.recoveries++; }
  }

  drive(v, target, steer);
  // Leave the map at the exit.
  const end = a.path[a.path.length - 1];
  if (end && a.pathIndex >= a.path.length - 3 && a.lanes[a.lanes.length - 1] === a.exitLane &&
      state.exits.some(e => e.outbound === a.exitLane && Math.hypot(e.x - v.x, e.y - v.y) < 3.5)) return false;
  if (a.pathIndex >= a.path.length - 1 && end && Math.hypot(end.x - v.x, end.y - v.y) < 2) replan(town, state, v, a);
  return true;
}

function idOf(town: Town, a: TrafficAgent): number {
  return town.vehicles.find(v => v.traffic === a)?.id ?? 0;
}

function startTurn(state: TrafficState, v: VehicleState, a: TrafficAgent): boolean {
  a.turnAt = state.time;
  a.mode = 'turn-forward';
  a.modeT = 0;
  a.waitT = 0;
  a.pass = 0;
  a.passKey = '';
  a.turnStartHeading = v.heading;
  return true;
}

/** Swing toward the far lane, back up the other way, then drive off on the opposite lane. */
function threePointTurn(town: Town, state: TrafficState, v: VehicleState, a: TrafficAgent, obs: Obstacles, half: number): boolean {
  const lane = a.lanes[a.path[a.pathIndex]?.lane ?? 0] ?? a.exitLane;
  const opposite = oppositeLane(town.network, lane);
  const pts = opposite ? lanePoints(town.network, opposite) : [];
  const f = Math.cos(v.heading), g = Math.sin(v.heading);
  let side = 1;
  if (pts.length) {
    const p = pts[Math.floor(pts.length / 2)]!;
    side = f * (p.y - v.y) - g * (p.x - v.x) >= 0 ? 1 : -1;
  }
  const turned = Math.abs(wrapAngle(v.heading - a.turnStartHeading));
  // Boxed in with no room to swing either way: give up and drive on from here.
  if (state.time - a.turnAt > 8) return finishTurn(town, state, v, a, turned > 1.57 ? opposite : undefined);
  // Each swing also stops short of anything in the way.
  const self = `v${v.id}`, hw = vehicleDefinition(v.definitionId).width * v.scale * 0.5;
  const open = (p: { x: number; y: number }) => !obs.all.some(o => o.key !== self && boxDistance(o, p.x, p.y) < hw + 0.15);
  if (a.mode === 'turn-forward') {
    const nose = { x: v.x + f * (half + 0.6), y: v.y + g * (half + 0.6) };
    drive(v, open(nose) ? 2.6 : 0, 0.65 * side);
    if (turned > 1.25 || a.modeT > 1.8 || !onRoad(town, nose.x, nose.y)) {
      if (turned > 2.4) return finishTurn(town, state, v, a, opposite);
      a.mode = 'turn-reverse';
      a.modeT = 0;
    }
    return true;
  }
  const tail = { x: v.x - f * (half + 0.6), y: v.y - g * (half + 0.6) };
  drive(v, open(tail) ? -2.8 : 0, -0.65 * side);
  if (turned > 2.5 || a.modeT > 2 || !onRoad(town, tail.x, tail.y)) {
    if (turned > 1.9 || a.modeT > 2) return finishTurn(town, state, v, a, opposite);
    a.mode = 'turn-forward';
    a.modeT = 0;
  }
  return true;
}

function finishTurn(town: Town, state: TrafficState, v: VehicleState, a: TrafficAgent, opposite: string | undefined): boolean {
  a.mode = 'cruise';
  a.modeT = 0;
  a.repathAt = state.time + 1.2;
  replan(town, state, v, a, opposite);
  return true;
}

/** Closing speed when the police nose meets the dozer's full footprint, blade included. */
/** Where flankers come in from, off the dozer's heading: either rear quarter, or dead astern. */
const FLANKS = [2.1, -2.1, Math.PI, 1.3, -1.3] as const;
/** A flanker steers for a point this far out on its side until it is this close, then turns in. */
const FLANK_OUT = 4.5;
const FLANK_TURN_IN = 7;
/** Inside this range of its post a unit leaves the lanes and drives straight for the slot. */
const POST_DIRECT = 12;
/** Parked on the post: how far off it may sit, how far off its heading, and how fast it swings round. */
const POST_REACH = 1.5;
/** Seconds a unit tries for its slot before it settles for where it has got to. */
const POST_GIVE_UP = 16;
const POST_ALIGNED = 0.3;
const POST_SWING = 1.3;

/** Signed angle to lie along `heading`, either way round: a truck broadside is broadside nose-left or nose-right. */
function broadside(heading: number, want: number): number {
  let diff = wrapAngle(want - heading);
  if (diff > Math.PI / 2) diff -= Math.PI;
  else if (diff < -Math.PI / 2) diff += Math.PI;
  return diff;
}

/**
 * Hold a line slot: drive the lanes toward it, cut across to it round the structure it guards,
 * swing broadside and brace. Returns false when the unit should follow lanes this step.
 */
function stepPost(v: VehicleState, a: TrafficAgent, post: TrafficPost, speedNow: number, dt: number): boolean {
  const dx = post.x - v.x, dy = post.y - v.y, d = Math.hypot(dx, dy);
  if (a.mode === 'hold') {
    // Shoved off the slot (or the line moved): drive back to it.
    if (d > POST_REACH * 2.2) { a.mode = 'post'; a.braced = false; a.modeT = 0; return stepPost(v, a, post, speedNow, dt); }
    const swing = broadside(v.heading, post.heading);
    if (!a.braced && Math.abs(swing) > POST_ALIGNED) v.heading = wrapAngle(v.heading + clamp(swing, -POST_SWING * dt, POST_SWING * dt));
    else if (Math.abs(speedNow) < 0.6) a.braced = true;
    drive(v, 0, 0);
    return true;
  }
  a.braced = false;
  a.waitT += dt;
  const out = Math.hypot(v.x - post.cx, v.y - post.cy);
  // Cannot get onto the slot (rubble, a wreck, a wall): dig in here, as long as here is still by the structure.
  if (a.waitT > POST_GIVE_UP && d > POST_REACH && out < post.r + POST_DIRECT) { post.x = v.x; post.y = v.y; }
  if (d < POST_REACH || (post.x === v.x && post.y === v.y)) { a.mode = 'hold'; a.modeT = 0; a.waitT = 0; drive(v, 0, 0); return true; }
  // Far from the structure the roads are quicker; near it, the unit works round the perimeter.
  if (d > POST_DIRECT && out > post.r + POST_DIRECT) return false;
  // Round the building, never through it: step along the ring until the slot is in the clear.
  const here = Math.atan2(v.y - post.cy, v.x - post.cx), there = Math.atan2(post.y - post.cy, post.x - post.cx);
  const round = wrapAngle(there - here);
  let tx = post.x, ty = post.y;
  if (Math.abs(round) > 0.7) {
    const at = here + Math.sign(round) * 0.7;
    tx = post.cx + Math.cos(at) * (post.r + 1.5);
    ty = post.cy + Math.sin(at) * (post.r + 1.5);
  }
  const alpha = wrapAngle(Math.atan2(ty - v.y, tx - v.x) - v.heading);
  if (Math.abs(alpha) > 2.2) drive(v, -3, -Math.sign(alpha) * 0.65);
  else drive(v, Math.min(7, 2 + d * 0.8) * Math.max(0.4, 1 - Math.abs(alpha) / 2), clamp(alpha * 1.4, -0.65, 0.65));
  a.stuckT = Math.abs(speedNow) < 0.4 ? a.stuckT + dt : 0;
  if (a.stuckT > 1.5) { a.stuckT = 0; a.mode = 'recoil'; a.modeT = 0; }
  return true;
}

function noseStrike(v: VehicleState, a: TrafficAgent, dozer: Dozer): void {
  const d = vehicleDefinition(v.definitionId), f = Math.cos(v.heading), g = Math.sin(v.heading);
  const nose = d.length * v.scale * 0.5;
  const body: Obstacle = { x: dozer.x + Math.cos(dozer.heading) * DOZER.bladeReach * 0.25, y: dozer.y + Math.sin(dozer.heading) * DOZER.bladeReach * 0.25,
    heading: dozer.heading, hl: DOZER.length * 0.5 + DOZER.bladeReach * 0.25, hw: DOZER.width * 0.5 + 0.1, vx: 0, vy: 0, speed: 0, key: 'dozer' };
  const hw = d.width * v.scale * 0.4;
  const touching = [-hw, 0, hw].some(side => boxDistance(body, v.x + f * nose - g * side, v.y + g * nose + f * side) < 0.3);
  if (!touching) return;
  const dx = dozer.x - v.x, dy = dozer.y - v.y, l = Math.hypot(dx, dy) || 1;
  const closing = ((v.vx - dozer.vx) * dx + (v.vy - dozer.vy) * dy) / l;
  a.ramContact = Math.max(a.ramContact, closing, 0.01);
}

function stepPolice(town: Town, state: TrafficState, v: VehicleState, a: TrafficAgent, dozer: Dozer, obs: Obstacles, dt: number): void {
  a.modeT += dt;
  // Dispatch radios the dozer's position; police always know where it is. A unit with a post routes to that instead.
  const post = a.post;
  a.sawX = post ? post.x : dozer.x;
  a.sawY = post ? post.y : dozer.y;
  const dist = Math.hypot(dozer.x - v.x, dozer.y - v.y);
  const unit = unitOf(v), speedNow = forwardSpeed(v), pace = unit.pace;
  a.pinT = Math.max(0, a.pinT - dt);
  if (a.mode === 'recoil') {
    drive(v, -5, 0);
    if (a.modeT > unit.recoil) { a.mode = post ? 'post' : dist < 20 ? 'ram' : 'pursue'; a.modeT = 0; }
    return;
  }
  if (post) {
    if (stepPost(v, a, post, speedNow, dt)) return;
  } else if (a.mode === 'post' || a.mode === 'hold') { a.mode = 'pursue'; a.braced = false; }
  // A custom patrol can start before the author draws any roads. Use local pursuit until there is a lane.
  if (!post && !a.exitLane && !a.lanes.length) a.mode = 'ram';
  // Lanes first; the cruiser leaves the road only at close range with a clear line to the dozer.
  if (!post && a.mode === 'pursue' && policeMayLeaveRoad({
    dozerNearby: dist < 22, pursuitAllowed: state.time >= a.ramAfter,
    offRoadBlocked: (dist >= 9 && !seesDozer(town, v, dozer)) || rubbleBetween(town, v.x, v.y, dozer.x, dozer.y) || rockBetween(town.surface, v.x, v.y, dozer.x, dozer.y),
  })) { a.mode = 'ram'; a.modeT = 0; }
  if (a.mode === 'ram') {
    noseStrike(v, a, dozer);
    if (dist > 28 && (a.exitLane || a.lanes.length)) { a.mode = 'pursue'; a.repathAt = 0; }
    else {
      const lead = Math.min(0.5, dist / 20);
      let tx = dozer.x + dozer.vx * lead, ty = dozer.y + dozer.vy * lead;
      // A flanker heads for its side of the dozer first and turns in from there.
      const flank = town.countyWorks?.detail?.flank(v, dozer) || a.flank;
      if (flank && dist > FLANK_TURN_IN) {
        tx += Math.cos(dozer.heading + flank) * FLANK_OUT;
        ty += Math.sin(dozer.heading + flank) * FLANK_OUT;
      }
      const alpha = wrapAngle(Math.atan2(ty - v.y, tx - v.x) - v.heading);
      // Facing away: reverse-steer around instead of circling wide.
      if (Math.abs(alpha) > 2.2 && dist < 8) drive(v, -4, -Math.sign(alpha) * 0.65);
      else drive(v, POLICE_RAM * pace * Math.max(0.45, 1 - Math.abs(alpha) / 2), clamp(alpha * 1.4, -0.65, 0.65));
      // Wedged against the tracks is where a pinning unit wants to be, not stuck.
      a.stuckT = Math.abs(speedNow) < 0.4 && a.pinT <= 0 ? a.stuckT + dt : 0;
      if (a.stuckT > 1.5) {
        a.stuckT = 0;
        // Twice wedged short of the dozer: take the roads round for a while.
        if (++a.ramFails >= 2) { a.ramFails = 0; a.mode = 'pursue'; a.ramAfter = state.time + 4; a.repathAt = 0; }
        else { a.mode = 'recoil'; a.modeT = 0; }
      }
      return;
    }
  }
  if (state.time >= a.repathAt) {
    a.repathAt = state.time + 0.5;
    replan(town, state, v, a);
  }
  const { steer, turnAhead } = pursue(v, a, speedNow);
  let target = POLICE_CRUISE * pace * Math.max(0.45, 1 - turnAhead / 1.9);
  const { gap, blocker } = pathGap(v, a, obs, Math.min(20, 3 + Math.max(0, speedNow) * 0.9));
  // Go around traffic instead of queueing behind it.
  const wantSwerve = blocker && !blocker.dozer && gap < 9 ? 1.7 : 0;
  a.swerve += clamp(wantSwerve - a.swerve, -dt * 3, dt * 3);
  if (gap < 1.6) target = Math.min(target, 2.5);
  a.stuckT = Math.abs(speedNow) < 0.4 ? a.stuckT + dt : Math.max(0, a.stuckT - dt);
  if (a.stuckT > 3) { a.mode = 'recoil'; a.modeT = 0; a.stuckT = 0; a.swerve = -1.7; }
  drive(v, target, steer);
}

// ---------------------------------------------------------------- world step

/**
 * Civilian drivers within `radius` of a fright (a bridge letting go, its bats pouring out) back off
 * and remember the spot, so they route round it. Returns how many took fright.
 */
export function startleTraffic(town: Town, x: number, y: number, radius: number): number {
  const state = town.traffic;
  if (!state) return 0;
  let startled = 0;
  for (const v of town.vehicles) {
    const a = v.traffic;
    if (!a || a.role !== 'civilian' || v.status !== 'operational' || Math.hypot(v.x - x, v.y - y) > radius) continue;
    a.sawX = x; a.sawY = y; a.sawAt = state.time;
    a.mode = 'recoil'; a.modeT = 0;
    startled++;
  }
  return startled;
}

// The sampling grid belongs to one traffic plan. Cache a prop's exact
// footprint against that grid, including empty hits. Replaying the lane
// list in prop order preserves Set ordering for equal-cost route choices.
type PropLanes = { obstacle: Obstacle; lanes: string[]; relevant: boolean };
const propLanes = new WeakMap<TrafficState, WeakMap<NonNullable<Obstacle['prop']>, PropLanes>>();

/** Reprice only lanes alongside stationary obstructions. Expensive pile reads belong to
 * changed tiles, and no driver searches for a route just because a prop has changed. */
function refreshBlocked(town: Town, state: TrafficState, dozer?: Dozer): void {
  state.laneBlocked.clear();
  state.closed.clear();
  state.barriers.length = 0;
  state.roadsRevision = town.featureRevision;
  state.deckClosures = town.network.interchange?.drive.closures;
  const near: RoadSample[] = [];
  function mark(o: Obstacle, permanent = false, lanes?: string[]): boolean {
    let relevant = false;
    const r = o.hl + o.hw + 1;
    for (const p of state.sampleGrid.query(o.x - r, o.y - r, r * 2, r * 2, near)) {
      const distance = boxDistance(o, p.x, p.y);
      if (distance > 1.25) continue;
      relevant = true;
      if (distance > 0.92) continue;
      state.laneBlocked.add(p.lane);
      lanes?.push(p.lane);
      if (permanent) state.closed.add(p.lane);
    }
    return relevant;
  }
  // Close only the two directed lanes owned by each failed segment. A
  // spatial lane query here would also shut the street running underneath.
  if (state.deckClosures) for (const p of town.network.interchange!.piers) {
    if (p.age === undefined) continue;
    const s = indexNetwork(town.network).segmentById.get(p.segmentId)!;
    for (const lane of s.laneIds) {
      state.closed.add(lane);
      state.laneBlocked.add(lane);
    }
    state.barriers.push({ key: 'deck:' + s.id + ':' + p.first, x: p.x, y: p.y, heading: p.heading,
      z: p.top + .5, deck: s.id, hl: 3.1, hw: s.width / 2, vx: 0, vy: 0, speed: 0 });
  }
  const barrier = (key: string, x: number, y: number, hl: number, hw: number, heading = 0): Obstacle =>
    ({ key, x, y, hl, hw, heading, vx: 0, vy: 0, speed: 0 });

  let index = propLanes.get(state);
  if (!index) propLanes.set(state, index = new WeakMap());
  for (const p of town.props) {
    if (p.broken) continue;
    const x = p.x + p.w / 2, y = p.y + p.d / 2, heading = p.parcelAligned ? 0 : p.heading;
    const known = index.get(p), old = known?.obstacle;
    if (known && old && old.x === x && old.y === y && old.hl === p.w / 2 && old.hw === p.d / 2 &&
        old.heading === heading && old.key === `p${p.id}`) {
      for (const lane of known.lanes) state.laneBlocked.add(lane);
      if (known.relevant) state.barriers.push(old);
      continue;
    }
    const obstacle = barrier(`p${p.id}`, x, y, p.w / 2, p.d / 2, heading);
    obstacle.prop = p;
    const lanes: string[] = [];
    const relevant = mark(obstacle, false, lanes);
    index.set(p, {obstacle, lanes, relevant});
    if (relevant) state.barriers.push(obstacle);
  }
  if (dozer && dozerSpeed(dozer) < 1)
    mark(barrier('dozer', dozer.x, dozer.y, DOZER.length / 2, DOZER.bladeHalf * (dozer.bladeWidthMul ?? 1), dozer.heading));

  state.congestion.clear();
  for (const v of town.vehicles) {
    if (v.suspended) continue;
    const a = v.traffic;
    if (a && v.status === 'operational' && !a.braced) {
      const lane = a.lanes[a.path[a.pathIndex]?.lane ?? 0];
      if (lane && a.stuckT > 1) state.congestion.set(lane, Math.min(20, (state.congestion.get(lane) ?? 0) + 4));
    } else if (!onDriveway(v) && Math.hypot(v.vx, v.vy) < 1) {
      const d = vehicleDefinition(v.definitionId);
      mark(barrier('car', v.x, v.y, d.length * v.scale / 2, d.width * v.scale / 2, v.heading));
    }
  }
  for (const b of town.roadBridges ?? []) for (const s of b.spans) {
    if (s.phase === 'up') continue;
    // Short adjacent boxes so centre-based driver queries see even the ends of long gaps.
    const n = Math.ceil((s.to - s.from) / 4), length = (s.to - s.from) / n;
    for (let i = 0; i < n; i++) {
      const along = s.from + length * (i + 0.5), x = b.bridge.axis === 'x';
      const o = barrier(`span:${b.bridge.at}:${along}`, x ? along : b.bridge.at, x ? b.bridge.at : along, length / 2, b.half + 0.5, x ? 0 : Math.PI / 2);
      mark(o, true);
      state.barriers.push(o);
    }
  }
  for (const r of town.rubble) {
    if (r.skin !== 'log' && (r.layer !== 'remnant' || r.thickness < 0.4 || r.w * r.d < 1)) continue;
    const o = barrier(`debris:${r.id}`, r.x, r.y, r.w / 2, r.d / 2, r.heading);
    if (mark(o)) state.barriers.push(o);
  }
  const changed = town.pile.revision !== state.pileRevision;
  state.pileRevision = town.pile.revision;
  for (const p of state.samples) {
    if (changed) {
      const revision = town.pile.tileRevisionAt(p.x, p.y);
      if (p.revision !== revision) {
        p.height = town.pile.heightAt(p.x, p.y);
        p.revision = revision;
      }
    }
    if (p.height > 0.35) state.laneBlocked.add(p.lane);
    if (p.height > 0.6) state.barriers.push(barrier(`pile:${p.x}:${p.y}`, p.x, p.y, 0.5, 0.5));
  }
}

/** One deterministic slot per driver for non-urgent route checks. Never change course
 * in the middle of a crossing. Perception, reservations and physics stay at 60 Hz. */
function checkRoute(town: Town, state: TrafficState, v: VehicleState, a: TrafficAgent): void {
  if (a.mode !== 'cruise' || a.repathAt > state.time || (state.tick + v.id) % 18 || state.searchTick === state.tick) return;
  const here = a.path[a.pathIndex]?.lane ?? 0;
  if (here > 0 && a.path[a.pathIndex - 2]?.lane !== here) return;
  for (let i = here + 1; i < a.lanes.length; i++) {
    const lane = a.lanes[i]!;
    if (!state.laneBlocked.has(lane) && !(a.stuckT > 3 && state.congestion.has(lane))) continue;
    a.repathAt = state.time + 3;
    replan(town, state, v, a);
    break;
  }
}

/** Drivers perceive, decide and set their controls for this step. */
export function stepTraffic(town: Town, dozer: Dozer, dt: number, solids?: SpatialHash<import('../sim/worldSim').SolidRef>): void {
  const state = town.traffic;
  if (!state) return;
  state.time += dt;
  state.stalled = false;
  state.runUp = dozerSpeed(dozer) >= DOZER.maxSpeed * RUN_SPEED ? Math.min(RUN_SECONDS, state.runUp + dt) : Math.max(0, state.runUp - dt * 3);
  state.blockT -= dt;
  state.tick++;
  state.stats.waiting = 0;
  if (state.blockT <= 0 || state.roadsRevision !== town.featureRevision || state.deckClosures !== town.network.interchange?.drive.closures || (state.tick % 9 === 0 && state.pileRevision !== town.pile.revision)) {
    state.blockT = 0.5;
    refreshBlocked(town, state, dozer);
  }
  stepSpawns(town, state, dozer, dt);
  const obs = obstacles(town, dozer, state);
  if (solids) town.authority?.mounted?.step(town, dozer, solids, obs, dt);
  town.pedestrians?.step(town, obs, dt);
  const gone = new Set<VehicleState>();
  for (const v of town.vehicles) {
    const a = v.traffic;
    if (!a) continue;
    if (v.status !== 'operational') { v.control = undefined; continue; }
    if (v.suspended || town.countyWorks?.carried(v)) { v.control = undefined; continue; }
    a.hitCd = Math.max(0, a.hitCd - dt);
    if (town.countyWorks?.detail?.control(v, dozer)) {
      if (town.countyWorks.detail.charge && v === town.countyWorks.detail.lead) noseStrike(v, a, dozer);
      continue;
    }
    if (a.role === 'police') stepPolice(town, state, v, a, dozer, obs, dt);
    else if (!stepCivilian(town, state, v, a, obs, dt)) gone.add(v);
  }
  if (gone.size) {
    state.stats.exits += gone.size;
    for (const v of gone) obs.live.delete(v.id);
    town.vehicles = town.vehicles.filter(v => !gone.has(v));
  }
  for (const [id, q] of state.queues) if (q.tick !== state.tick) state.queues.delete(id);
  for (const [id, holds] of state.junctions) {
    const live = holds.filter(h => state.time - h.at <= 10 && obs.live.has(h.id));
    if (live.length) state.junctions.set(id, live); else state.junctions.delete(id);
  }
}

/**
 * Read this step's dozer contacts: every police collision is one of the unit's counted hits, a ram
 * hurts the dozer, and units pressed against the tracks drag its speed down.
 */
/**
 * A pursuit ram bullies the dozer off its line. It takes `shove` of the forward speed, and the part
 * of the hit that lands across the hull comes back as sideways drift, so the speed is diverted
 * rather than lost. A hit on a front or rear corner also swings the heading by up to `twist`
 * radians; dead ahead, dead astern and square on the side it does not turn the machine at all.
 * (`hx`, `hy`) points from the unit to the dozer. Ballast & Torque steadies the swing.
 */
export function bullyRam(dozer: Dozer, hx: number, hy: number, shove: number, twist: number, weight = 1): void {
  const fx = Math.cos(dozer.heading), fy = Math.sin(dozer.heading);
  const across = hx * -fy + hy * fx, lever = -(hx * fx + hy * fy);
  const bleed = (dozer.vx * fx + dozer.vy * fy) * shove * weight;
  dozer.vx += -fx * bleed + -fy * across * Math.abs(bleed);
  dozer.vy += -fy * bleed + fx * across * Math.abs(bleed);
  dozer.heading = wrapAngle(dozer.heading + 2 * lever * across * twist * weight / (1 + 2 * (dozer.resistanceCut ?? 0)));
}

export function settleTraffic(town: Town, dozer: Dozer, events: WorldEvent[], dt = 0): void {
  if (!town.traffic) return;
  const moving = dozerSpeed(dozer);
  let wedge = 0;
  for (const v of town.vehicles) {
    const a = v.traffic;
    if (!a) continue;
    const contact = a.dozerContact, blade = a.bladeContact, ram = a.ramContact;
    a.dozerContact = 0;
    a.bladeContact = 0;
    a.ramContact = 0;
    if (v.suspended || a.role !== 'police' || v.status !== 'operational') continue;
    const unit = unitOf(v), pins = unit.wedge >= PIN_WEDGE;
    if (contact > 0 || ram > 0) {
      wedge += unit.wedge;
      if (pins) a.pinT = 0.3;
    }
    // Any touch while charging ends the charge: back off and come again. A pinning unit stays on.
    if (ram > 0 && a.mode === 'ram' && !pins) { a.mode = 'recoil'; a.modeT = 0; a.ramFails = 0; }
    if (a.hitCd > 0) continue;
    const rammed = ram > 2, struck = contact > 2 || (blade > 0 && moving > 2);
    if (!rammed && !struck) continue;
    a.hitCd = 0.9;
    const force = Math.min(12, Math.max(ram, contact));
    countVehicleHit(v);
    events.push({ kind: 'impact', x: v.x, y: v.y, z: 0.6, mag: Math.min(1, force / 8), material: 'metal' as WorldEvent['material'] });
    if (rammed) {
      // A convoy can land several contacts before a driver can reverse. Preserve
      // each shove, but charge heat and wear once per recovery window in challenges.
      const state = town.authority;
      if (!state || state.nextRamShock === undefined || state.time >= state.nextRamShock) {
        const timed = state?.nextRamShock !== undefined;
        if (timed) state.nextRamShock = state.time + 3.5;
        const heat = (RAM_HEAT + force * 1.1) * unit.ram;
        dozer.heat = Math.min(100, dozer.heat + (timed ? Math.min(16, heat) : heat));
        dozer.track = Math.min(100, dozer.track + (RAM_TRACK + force * 0.8) * unit.ram);
      }
      // A jolt, not a shove: the heavier the dozer is set to push, the less it moves.
      const dx = dozer.x - v.x, dy = dozer.y - v.y, l = Math.hypot(dx, dy) || 1;
      const kick = force * vehicleDefinition(v.definitionId).mass / (vehicleDefinition(v.definitionId).mass + 24);
      dozer.vx += dx / l * kick;
      dozer.vy += dy / l * kick;
      if (unit.shove > 0) bullyRam(dozer, dx / l, dy / l, unit.shove, unit.twist, Math.min(1, force / 8));
    }
    if (v.status === 'operational') { a.mode = 'recoil'; a.modeT = 0; }
  }
  // Grinding against a line that will not move chews the tracks.
  if (town.traffic.stalled && dt > 0) {
    dozer.track = Math.min(100, dozer.track + STALL_TRACK * dt);
    town.traffic.stalls++;
  }
  if (wedge > 0 && dt > 0) {
    // Drag, not a wall: Ballast & Torque gives its share back in `shrugOffDrag`.
    const keep = Math.max(0, 1 - Math.min(WEDGE_MAX, wedge) * dt);
    dozer.vx *= keep;
    dozer.vy *= keep;
  }
}
