import type { ParticlePool } from '../fx/particles';
import type { BirdFlush, Prop, WorldEvent } from '../structure/types';
import type { Dozer } from '../vehicle/dozer';
import { startleTraffic } from '../vehicle/traffic';
import { vehicleLoadBox } from '../vehicle/world';
import { spawnAsset } from '../world/catalog';
import { bridgeSpans, type CityPlanBridge } from '../world/cityPlan';
import type { RoadMeshQuad, RoadNetwork } from '../world/roads';
import { cellIndex, SURFACE_ID } from '../world/terrain';
import type { Town } from '../world/town';
import { destroyProp } from './assets';

/**
 * A road bridge the dozer can bring down. The deck is the street itself, carried over the water
 * from pier to pier, with a pier head standing at either kerb of every pier. Break a pier head
 * and the span on each side of that pier lets go: it hangs for a moment, then drops into the
 * water and the crossing is cut there. Whatever was on the span goes in with it; the dozer is
 * hauled out at the nearest end that still reaches a bank, hot and with its tracks strained.
 * A bridge with a colony under it loses the bats the first time a span lets go.
 */
export const ROAD_BRIDGE = {
  pier: 'bridge-pier',
  /** How far outside the pavement a pier head stands. */
  kerb: 0.5,
  /** Seconds a span takes to come down once its pier is gone. */
  fall: 0.9,
  /** What a dropped span pays, and a vehicle that went in with it. */
  spanBonus: 350, carBonus: 150,
  /** Engine heat and track stress for riding a span down, and how far back from the break the dozer is set. */
  heat: 18, track: 24, rescue: 1.6,
  /** Bats in the colony, and how far from the bridge traffic takes fright when they come out. */
  bats: 56, scare: 24,
} as const;

export interface RoadBridgeSpan {
  from: number;
  to: number;
  phase: 'up' | 'falling' | 'down';
  /** Seconds since it let go. */
  t: number;
}

export interface RoadBridgeState {
  bridge: CityPlanBridge;
  /** Half the width of the pavement it carries. */
  half: number;
  /** The two pier heads of each pier, low kerb then high kerb, in the bridge's pier order. */
  piers: [Prop, Prop][];
  /** Span `k` runs up to pier `k`; the last runs from the last pier to the far abutment. */
  spans: RoadBridgeSpan[];
  /** The colony has already flown. */
  flushed: boolean;
}

/** A point on the bridge at `along`, `across` units to the south or east of its centre line. */
export const bridgePoint = (bridge: CityPlanBridge, along: number, across = 0): { x: number; y: number } =>
  bridge.axis === 'x' ? { x: along, y: bridge.at + across } : { x: bridge.at + across, y: along };

const alongOf = (bridge: CityPlanBridge, x: number, y: number): number => bridge.axis === 'x' ? x : y;
const acrossOf = (bridge: CityPlanBridge, x: number, y: number): number => (bridge.axis === 'x' ? y : x) - bridge.at;

/** Half the pavement width of the street the bridge carries; a plain street's when no segment is found on its line. */
export function bridgeHalfWidth(network: RoadNetwork, bridge: CityPlanBridge): number {
  const mid = (bridge.from + bridge.to) / 2;
  for (const seg of network.segments) {
    if (seg.roadClass === 'driveway' || seg.roadClass === 'ramp') continue;
    const a = seg.points[0]!, c = seg.points[seg.points.length - 1]!;
    if (Math.abs(acrossOf(bridge, a.x, a.y)) > 0.05 || Math.abs(acrossOf(bridge, c.x, c.y)) > 0.05) continue;
    const lo = Math.min(alongOf(bridge, a.x, a.y), alongOf(bridge, c.x, c.y)), hi = Math.max(alongOf(bridge, a.x, a.y), alongOf(bridge, c.x, c.y));
    if (mid >= lo && mid <= hi) return seg.width / 2;
  }
  return 2;
}

/** Stand a bridge's pier heads. The town adds them to its props. */
export function buildRoadBridge(bridge: CityPlanBridge, network: RoadNetwork): RoadBridgeState {
  const half = bridgeHalfWidth(network, bridge);
  const head = (along: number, side: number): Prop => {
    const at = bridgePoint(bridge, along, side * (half + ROAD_BRIDGE.kerb));
    const prop = spawnAsset(ROAD_BRIDGE.pier, 0, 0, 0);
    prop.x = at.x - prop.w / 2;
    prop.y = at.y - prop.d / 2;
    return prop;
  };
  return {
    bridge, half,
    piers: bridge.piers.map((along): [Prop, Prop] => [head(along, -1), head(along, 1)]),
    spans: bridgeSpans(bridge).map((span): RoadBridgeSpan => ({ ...span, phase: 'up', t: 0 })),
    flushed: false,
  };
}

/** Every pier head of every bridge, for the town's props. */
export const roadBridgeProps = (states: readonly RoadBridgeState[]): Prop[] => states.flatMap(state => state.piers.flat());

/** The deck is whole from bank to bank. */
export const bridgeCrossable = (state: RoadBridgeState): boolean => state.spans.every(span => span.phase === 'up');

/** Drop the spans whose piers are gone and land the ones that are falling. Returns the cash paid. */
export function stepRoadBridges(town: Town, dozer: Dozer, dt: number, particles: ParticlePool, events: WorldEvent[], flushed: BirdFlush[]): number {
  let cash = 0;
  for (const state of town.roadBridges ?? []) {
    state.piers.forEach((pair, k) => {
      if (!pair[0].broken && !pair[1].broken) return;
      const released = [state.spans[k]!, state.spans[k + 1]!].filter(span => span.phase === 'up');
      if (!released.length) return;
      const at = bridgePoint(state.bridge, state.bridge.piers[k]!);
      // The pier goes as one: its other head comes down with the one the dozer broke.
      for (const head of pair) cash += destroyProp(town, head, particles, events, at.x, at.y);
      for (const span of released) release(town, state, span);
      events.push({ kind: 'snap', x: at.x, y: at.y, z: 0.5, mag: 1.7, material: 'concrete' });
      if (state.bridge.bats && !state.flushed) flushBats(town, state, events, flushed);
    });
    for (const span of state.spans) {
      if (span.phase !== 'falling') continue;
      span.t += dt;
      if (span.t >= ROAD_BRIDGE.fall) cash += landSpan(town, dozer, state, span, particles, events);
    }
  }
  return cash;
}

/** A span lets go: its pavement comes off the road map, and the deck hangs until it lands. */
function release(town: Town, state: RoadBridgeState, span: RoadBridgeSpan): void {
  span.phase = 'falling';
  span.t = 0;
  town.network.mesh = cutRoadMesh(town.network.mesh, state.bridge, state.half + 1.2, span.from, span.to);
  town.featureRevision++;
  town.visualRevision++;
}

/** The colony pours out from under the whole deck, and drivers near the bridge take fright. */
function flushBats(town: Town, state: RoadBridgeState, events: WorldEvent[], flushed: BirdFlush[]): void {
  const { bridge, half } = state;
  state.flushed = true;
  for (let i = 0; i < ROAD_BRIDGE.bats; i++) {
    const at = bridgePoint(bridge, bridge.from + (i + 0.5) / ROAD_BRIDGE.bats * (bridge.to - bridge.from), (i % 2 ? 1 : -1) * half);
    flushed.push({ x: at.x, y: at.y, bat: i });
  }
  const mid = bridgePoint(bridge, (bridge.from + bridge.to) / 2);
  startleTraffic(town, mid.x, mid.y, ROAD_BRIDGE.scare);
  events.push({ kind: 'bird', x: mid.x, y: mid.y, z: 1.5, mag: 1.4 });
}

/** The ground box of a stretch of the deck, out to `pad` beyond the pavement either side. */
function deckBox(state: RoadBridgeState, from: number, to: number, pad: number): { x: number; y: number; w: number; d: number } {
  const reach = state.half + pad, at = bridgePoint(state.bridge, from, -reach);
  return state.bridge.axis === 'x' ? { x: at.x, y: at.y, w: to - from, d: reach * 2 } : { x: at.x, y: at.y, w: reach * 2, d: to - from };
}

/** Footprint of a landed span, or the whole floodable crossing for terrain caches. */
export function bridgeFloodBox(state: RoadBridgeState, from = state.bridge.from, to = state.bridge.to) {
  return deckBox(state, from, to, 1.6);
}

const inBox = (box: { x: number; y: number; w: number; d: number }, x: number, y: number): boolean =>
  x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.d;

/** The span goes into the water: the crossing is open water there from now on, and everything on it is lost. */
function landSpan(town: Town, dozer: Dozer, state: RoadBridgeState, span: RoadBridgeSpan, particles: ParticlePool, events: WorldEvent[]): number {
  const { bridge } = state;
  span.phase = 'down';
  town.visualRevision++;
  const box = bridgeFloodBox(state, span.from, span.to);
  floodBox(town, box);
  let cash: number = ROAD_BRIDGE.spanBonus;
  const mid = bridgePoint(bridge, (span.from + span.to) / 2);
  for (const prop of town.props) {
    if (prop.broken || prop.assetId === ROAD_BRIDGE.pier || !inBox(box, prop.x + prop.w / 2, prop.y + prop.d / 2)) continue;
    cash += destroyProp(town, prop, particles, events, mid.x, mid.y);
  }
  // A pier with no span left on either side of it has nothing to stand for.
  state.piers.forEach((pair, k) => {
    if (state.spans[k]!.phase !== 'down' || state.spans[k + 1]!.phase !== 'down') return;
    for (const head of pair) head.broken = true;
  });
  vehicleLoadBox(town, box, 1.5, 8, `bridge:${span.from}`);
  const sunk = town.vehicles.filter(v => !v.suspended && !v.afloat && v !== town.roadCar && inBox(box, v.x, v.y));
  if (sunk.length) {
    const gone = new Set(sunk);
    town.vehicles = town.vehicles.filter(v => !gone.has(v));
    cash += sunk.length * ROAD_BRIDGE.carBonus;
  }
  if (inBox(box, dozer.x, dozer.y)) haulOut(state, dozer, events);
  const pieces = Math.max(2, Math.round((span.to - span.from) / 1.6));
  for (let i = 0; i < pieces; i++) {
    const at = bridgePoint(bridge, span.from + (i + 0.5) / pieces * (span.to - span.from), (i % 2 ? 1 : -1) * state.half * 0.5);
    particles.radialDust(at.x, at.y, 1.5, 8);
  }
  events.push({ kind: 'collapse', x: mid.x, y: mid.y, z: 0, mag: 2.2 });
  events.push({ kind: 'cash', x: mid.x, y: mid.y, z: 1.5, mag: 1.8, cash: ROAD_BRIDGE.spanBonus });
  return cash;
}

/** Every surface cell whose centre is in the box becomes water. */
function floodBox(town: Town, box: { x: number; y: number; w: number; d: number }): void {
  const grid = town.surface;
  const ix0 = Math.floor((box.x - grid.ox) / grid.cell), ix1 = Math.ceil((box.x + box.w - grid.ox) / grid.cell);
  const iy0 = Math.floor((box.y - grid.oy) / grid.cell), iy1 = Math.ceil((box.y + box.d - grid.oy) / grid.cell);
  for (let iy = iy0; iy <= iy1; iy++) for (let ix = ix0; ix <= ix1; ix++) {
    const i = cellIndex(grid, ix, iy);
    if (i < 0 || !inBox(box, grid.ox + (ix + 0.5) * grid.cell, grid.oy + (iy + 0.5) * grid.cell)) continue;
    grid.surface[i] = SURFACE_ID.water;
  }
  grid.stampRevision++;
  grid.bridgeRevision = (grid.bridgeRevision ?? 0) + 1;
}

/**
 * Where a dozer that went down with a span is set back on the road: just short of the break on the
 * nearer side whose deck still reaches its bank, or on that bank when nothing of that side is left.
 */
export function bridgeRescue(state: RoadBridgeState, along: number): number {
  const { spans } = state;
  const firstGone = spans.findIndex(span => span.phase !== 'up');
  if (firstGone < 0) return along;
  let lastGone = firstGone;
  spans.forEach((span, k) => { if (span.phase !== 'up') lastGone = k; });
  const low = spans[firstGone]!.from - ROAD_BRIDGE.rescue, high = spans[lastGone]!.to + ROAD_BRIDGE.rescue;
  return along - low <= high - along ? low : high;
}

function haulOut(state: RoadBridgeState, dozer: Dozer, events: WorldEvent[]): void {
  const at = bridgePoint(state.bridge, bridgeRescue(state, alongOf(state.bridge, dozer.x, dozer.y)));
  dozer.x = at.x;
  dozer.y = at.y;
  dozer.vx = 0;
  dozer.vy = 0;
  dozer.motionStartX = at.x;
  dozer.motionStartY = at.y;
  dozer.heat = Math.min(100, dozer.heat + ROAD_BRIDGE.heat);
  dozer.track = Math.min(100, dozer.track + ROAD_BRIDGE.track);
  dozer.lastImpact = 0.4;
  events.push({ kind: 'collapse', x: at.x, y: at.y, z: 0, mag: 2 });
}

type MeshPoint = { x: number; y: number };

function quadCorners(q: RoadMeshQuad): MeshPoint[] {
  if (q.poly && q.poly.length >= 3) return q.poly;
  const c = Math.cos(q.heading), s = Math.sin(q.heading), hw = q.w / 2, hd = q.d / 2;
  return [[-hw, -hd], [hw, -hd], [hw, hd], [-hw, hd]].map(([u, v]) => ({ x: q.x + u! * c - v! * s, y: q.y + u! * s + v! * c }));
}

function touches(poly: MeshPoint[], bridge: CityPlanBridge, reach: number, from: number, to: number): boolean {
  let lo = Infinity, hi = -Infinity;
  for (const p of poly) {
    if (Math.abs(acrossOf(bridge, p.x, p.y)) > reach) return false;
    const along = alongOf(bridge, p.x, p.y);
    lo = Math.min(lo, along);
    hi = Math.max(hi, along);
  }
  return hi > from && lo < to;
}

/** The same test as the authoritative cut, across all spans that could still drop. */
export function breakableRoad(quad: RoadMeshQuad, states: readonly RoadBridgeState[]): boolean {
  const poly = quadCorners(quad);
  return states.some(({ bridge, half }) => touches(poly, bridge, half + 1.2, bridge.from, bridge.to));
}

/** The part of a polygon on one side of `along = limit`: at or below it when `keepLow`, else at or above. */
function clipAlong(poly: MeshPoint[], axis: 'x' | 'y', limit: number, keepLow: boolean): MeshPoint[] {
  const value = (p: MeshPoint) => axis === 'x' ? p.x : p.y;
  const inside = (p: MeshPoint) => keepLow ? value(p) <= limit : value(p) >= limit;
  const out: MeshPoint[] = [];
  poly.forEach((p, i) => {
    const q = poly[(i + 1) % poly.length]!;
    if (inside(p)) out.push(p);
    if (inside(p) === inside(q)) return;
    const t = (limit - value(p)) / (value(q) - value(p));
    out.push({ x: p.x + (q.x - p.x) * t, y: p.y + (q.y - p.y) * t });
  });
  return out;
}

/**
 * The road mesh without the stretch of the bridge between `from` and `to`: pavement, shoulders
 * and markings within `reach` of its centre line are cut off at both ends of the gap.
 */
export function cutRoadMesh(mesh: readonly RoadMeshQuad[], bridge: CityPlanBridge, reach: number, from: number, to: number): RoadMeshQuad[] {
  const next: RoadMeshQuad[] = [];
  for (const quad of mesh) {
    const poly = quadCorners(quad);
    if (!touches(poly, bridge, reach, from, to)) { next.push(quad); continue; }
    for (const [limit, keepLow] of [[from, true], [to, false]] as const) {
      const kept = clipAlong(poly, bridge.axis, limit, keepLow);
      if (kept.length >= 3 && Math.abs(polyArea(kept)) > 0.01) next.push({ ...quad, poly: kept });
    }
  }
  return next;
}

function polyArea(poly: MeshPoint[]): number {
  let area = 0;
  poly.forEach((p, i) => { const q = poly[(i + 1) % poly.length]!; area += p.x * q.y - q.x * p.y; });
  return area / 2;
}
