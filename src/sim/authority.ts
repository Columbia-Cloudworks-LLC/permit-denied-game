import {
  AUTHORITY_UNITS, ROADBLOCK_INTERVAL, WRECK_CAP, authorityProfile, responseLevel, waveInterval, waveStrength,
  type AuthorityCue, type AuthorityProfile, type ResponseLevel,
} from '../game/authority';
import { Rng } from '../game/rng';
import type { Building, Prop } from '../structure/types';
import type { Dozer } from '../vehicle/dozer';
import { createVehicle } from '../vehicle/runtime';
import { wrapAngle } from '../game/math';
import { vehicleDefinition } from '../vehicle/definitions';
import { garrisonUnit, orderUnit, policeActive, postUnit, requestPolice } from '../vehicle/traffic';
import type { TrafficPost, VehicleState } from '../vehicle/types';
import { spawnAsset } from '../world/catalog';
import { heightAt, seatOnTerrain } from '../world/elevation';
import { polylineLength, roadSurfaceAt, samplePolyline } from '../world/roads';
import { traversalAt } from '../world/terrain';
import type { Town } from '../world/town';

/**
 * The authority response director. Each county's dispatch runs out of one Command HQ: while it
 * stands, reinforcement waves keep arriving at the map edge; as it comes down the cadence slips,
 * and once it is level the response halts or thins to stragglers (`game/authority.ts`).
 *
 * The upper tiers also garrison: units parked broadside in lines round the HQ and the landmark,
 * which re-form on the side the dozer comes from, close up on whichever structure it threatens,
 * and are refilled from the waves while dispatch is up.
 *
 * Everything here is driven by simulation time, world state and a seeded generator, so a recorded
 * run replays the same waves.
 */

export type ReliefState = 'none' | 'pending' | 'beaten' | 'arrived';

/** One place in a line and the unit (vehicle id) sent to it; 0 is open. */
export interface LineSlot { post: TrafficPost; unit: number }
/** Units abreast on a ring round `target`, facing out along `bearing`. */
export interface DefenceLine { target: Building; bearing: number; slots: LineSlot[] }

export interface AuthorityState {
  cia?: import('./cia').CiaDetail;
  mounted?: import('./mounted').MountedPatrol;
  profile: AuthorityProfile;
  rng: Rng;
  time: number;
  /** The Command HQ; null when the map had no lot for one, which leaves dispatch at Full Alert. */
  hq: Building | null;
  /** Share of the HQ demolished, 0 to 1. */
  hqProgress: number;
  level: ResponseLevel;
  /** Timed checklists share one ram shock window across all pursuing vehicles. */
  nextRamShock?: number;
  /** Bonus dispatch pressure after contract checkout. HQ damage still applies. */
  overtime?: number;
  waveT: number;
  waves: number;
  roadblockT: number;
  roadblocksLeft: number;
  /** The spotter's ground station; the helicopter flies while it stands. */
  station: Prop | null;
  spotterUp: boolean;
  relief: ReliefState;
  /** Seconds left on the Guard relief clock. */
  reliefT: number;
  hitCued: boolean;
  lines: DefenceLine[];
  /** Seconds to the next look at the lines, to the next re-forming, and to the next shift between structures. */
  lineT: number;
  reformT: number;
  shiftT: number;
  /** Seconds to the next line unit dispatch may order in. */
  orderT: number;
  /** Breaches and stalls already voiced, against the traffic state's running counts. */
  breachesSeen: number;
  stallsSeen: number;
  heldCueT: number;
  /** Set when props were added mid-run; the world step rebuilds its collision hash and clears it. */
  propsAdded: boolean;
  /** One-shot radio traffic for the session to voice; it drains the list. */
  cues: AuthorityCue[];
}

const HQ_HIT_AT = 0.12;
const CUE_BACKLOG = 16;

/** Start a county's response: find its HQ, fortify it, and hand dispatch its unit mix. */
export function createAuthority(town: Town, profile: AuthorityProfile): AuthorityState {
  const hq = town.buildings.find(building => building.commandHq) ?? null;
  const state: AuthorityState = {
    profile, rng: new Rng((town.seed ^ 0x51a7e) >>> 0), time: 0, hq, hqProgress: 0, level: 'full-alert',
    waveT: profile.firstWave, waves: 0, roadblockT: profile.firstWave + ROADBLOCK_INTERVAL * 0.5, roadblocksLeft: profile.roadblocks,
    station: null, spotterUp: false, relief: profile.relief ? 'pending' : 'none', reliefT: profile.relief ?? 0,
    hitCued: false, propsAdded: false, cues: [],
    lines: [], lineT: 1, reformT: 6, shiftT: 10, orderT: ORDER_SECONDS, breachesSeen: 0, stallsSeen: 0, heldCueT: 0,
  };
  if (town.traffic) town.traffic.dispatch = profile.units;
  if (hq) fortify(town, state, hq);
  if (profile.tier === 'guard') checkpoints(town, state);
  if (state.station) { state.spotterUp = true; cue(state, 'spotter-up'); }
  garrison(town, state);
  return state;
}

export function cue(state: AuthorityState, kind: AuthorityCue): void {
  if (state.cues.length < CUE_BACKLOG) state.cues.push(kind);
}

// ---------------------------------------------------------------- placement

interface Box { x: number; y: number; w: number; d: number }

const overlaps = (a: Box, b: Box, pad = 0) =>
  a.x < b.x + b.w + pad && a.x + a.w + pad > b.x && a.y < b.y + b.d + pad && a.y + a.d + pad > b.y;

const buildingBox = (b: Building): Box => ({ x: b.x, y: b.y, w: b.w * b.cellSize, d: b.d * b.cellSize });

function boxFree(town: Town, box: Box, ignore?: Building): boolean {
  if (box.x < town.minX + 1 || box.y < town.minY + 1 || box.x + box.w > town.maxX - 1 || box.y + box.d > town.maxY - 1) return false;
  if (town.buildings.some(b => b !== ignore && !b.retired && overlaps(box, buildingBox(b), 0.3))) return false;
  if (ignore && overlaps(box, buildingBox(ignore), 0.1)) return false;
  if (town.props.some(p => !p.broken && overlaps(box, p, 0.1))) return false;
  return Math.hypot(box.x + box.w / 2 - town.spawnX, box.y + box.d / 2 - town.spawnY) > 4;
}

/** Dispatch runs after grading, including any later roadside placements. */
function addSiteProp(town: Town, state: AuthorityState, p: Prop): void {
  const field = town.network.grade;
  if (field) p.elev = heightAt(field, p.x + p.w / 2, p.y + p.d / 2);
  town.props.push(p);
  state.propsAdded = true;
}

/** Stand one barrier centred at a point, lying along x or along y. Returns it, or null when the spot is taken. */
function placeBarrier(town: Town, state: AuthorityState, assetId: string, cx: number, cy: number, alongY: boolean, ignore?: Building): Prop | null {
  const prop = spawnAsset(assetId, 0, 0);
  if (alongY) {
    const w = prop.w;
    prop.w = prop.d;
    prop.d = w;
    prop.heading = Math.PI / 2;
  }
  prop.x = cx - prop.w / 2;
  prop.y = cy - prop.d / 2;
  if (!boxFree(town, prop, ignore)) return null;
  addSiteProp(town, state, prop);
  return prop;
}

const PERIMETER: Record<AuthorityProfile['tier'], { front: string; side: string }> = {
  local: { front: 'sawhorse', side: 'chain-link-gate' },
  state: { front: 'jersey-barrier', side: 'chain-link-gate' },
  tactical: { front: 'jersey-barrier', side: 'sandbag-wall' },
  guard: { front: 'sandbag-wall', side: 'sandbag-wall' },
};

/** A gated line across the HQ's street face, fenced flanks, and (tactical tiers) the spotter's ground station. */
function fortify(town: Town, state: AuthorityState, hq: Building): void {
  const box = buildingBox(hq), kit = PERIMETER[state.profile.tier];
  const frontY = box.y + box.d + 2.2, midX = box.x + box.w / 2;
  placeBarrier(town, state, 'chain-link-gate', midX, frontY, false, hq);
  for (const side of [-1, 1]) {
    for (let i = 1; i <= 2; i++) placeBarrier(town, state, kit.front, midX + side * (0.4 + i * 2.5), frontY, false, hq);
    const sideX = side < 0 ? box.x - 1.3 : box.x + box.w + 1.3;
    for (let i = 0; i < 2; i++) placeBarrier(town, state, kit.side, sideX, box.y + box.d * (0.3 + i * 0.45), true, hq);
  }
  motorPool(town, state, hq, box);
  if (!state.profile.spotter) return;
  const pad = { w: 3.2, d: 2.4 };
  const spots = [
    { x: box.x - pad.w - 2.6, y: box.y }, { x: box.x + box.w + 2.6, y: box.y },
    { x: midX - pad.w / 2, y: box.y - pad.d - 1.6 }, { x: box.x - pad.w - 2.6, y: box.y + box.d }, { x: box.x + box.w + 2.6, y: box.y + box.d },
  ];
  for (const spot of spots) {
    const at = { ...spot, ...pad };
    if (!boxFree(town, at, hq) || roadSurfaceAt(town.network, at.x + pad.w / 2, at.y + pad.d / 2).on) continue;
    const station = spawnAsset('spotter-station', at.x, at.y);
    addSiteProp(town, state, station);
    state.station = station;
    // The helicopter's fuel bladder sits beside its pad.
    placeFuel(town, state, 'fuel-bladder', [{ x: at.x + pad.w / 2, y: at.y - 1.3 }, { x: at.x + pad.w / 2, y: at.y + pad.d + 1.3 }], hq);
    return;
  }
}

/** Set a fuel prop down at the first of the spots that is clear and off the road. */
function placeFuel(town: Town, state: AuthorityState, assetId: string, spots: readonly { x: number; y: number; alongY?: boolean }[], hq: Building): Prop | null {
  for (const spot of spots) {
    if (roadSurfaceAt(town.network, spot.x, spot.y).on) continue;
    const prop = placeBarrier(town, state, assetId, spot.x, spot.y, !!spot.alongY, hq);
    if (prop) return prop;
  }
  return null;
}

/**
 * The motor pool's fuel trailer, parked hard against the HQ: behind it by choice, else along a
 * flank. Close enough that its fireball takes the wall with it.
 */
function motorPool(town: Town, state: AuthorityState, hq: Building, box: Box): void {
  const midX = box.x + box.w / 2, midY = box.y + box.d / 2;
  placeFuel(town, state, 'fuel-bowser', [
    { x: midX, y: box.y - 1.1 }, { x: box.x + box.w * 0.25, y: box.y - 1.1 }, { x: box.x + box.w * 0.75, y: box.y - 1.1 },
    { x: box.x - 2.6, y: midY, alongY: true }, { x: box.x + box.w + 2.6, y: midY, alongY: true },
    { x: midX, y: box.y - 2.4 },
  ], hq);
}

interface RoadPoint { x: number; y: number; heading: number; width: number }

/** Points along the centre line of every public road, with the road's direction there. */
function roadPoints(town: Town): RoadPoint[] {
  const out: RoadPoint[] = [];
  for (const seg of town.network.segments) {
    if (seg.roadClass === 'driveway' || seg.roadClass === 'ramp' || (town.network.grade && seg.layer)) continue;
    const steps = Math.floor(polylineLength(seg.points) / 2.4);
    // Keep clear of the junctions at either end.
    for (let i = 2; i < steps - 1; i++) {
      const p = samplePolyline(seg.points, i / steps);
      out.push({ x: p.x, y: p.y, heading: p.heading, width: seg.width });
    }
  }
  return out;
}

/** Barriers across a road at a point; `vehicleId` parks a truck in the gap. Returns whether anything was set down. */
function blockRoad(town: Town, state: AuthorityState, at: RoadPoint, assetId: string, vehicleId?: string): boolean {
  const px = -Math.sin(at.heading), py = Math.cos(at.heading);
  const alongY = Math.abs(py) > Math.abs(px);
  let placed = false;
  const reach = Math.max(1.4, at.width / 2 - 0.4);
  if (vehicleId) {
    if (town.vehicles.some(v => Math.hypot(v.x - at.x, v.y - at.y) < 5)) return false;
    const truck = createVehicle(vehicleId, at.x, at.y, Math.atan2(py, px), state.rng.int(0, 1));
    truck.parkingBrake = vehicleId === 'dot-dump-truck';
    if (town.network.grade) seatOnTerrain(town.network.grade, truck);
    town.vehicles.push(truck);
    placed = true;
    for (const side of [-1, 1]) placed = !!placeBarrier(town, state, assetId, at.x + px * side * (reach + 1.6), at.y + py * side * (reach + 1.6), alongY) || placed;
  } else {
    for (const off of [-reach, 0, reach]) placed = !!placeBarrier(town, state, off === 0 ? 'chain-link-gate' : assetId, at.x + px * off, at.y + py * off, alongY) || placed;
  }
  return placed;
}

/** The capitol's outer ring: gated sandbag checkpoints on the roads into the grounds. */
function checkpoints(town: Town, state: AuthorityState): void {
  if (town.estateApproach) {
    const { gate, villages } = town.estateApproach;
    const close = (x: number, y: number) => {
      blockRoad(town, state, { x, y, heading: -Math.PI / 2, width: 6 }, 'sandbag-wall');
      for (const side of [-1, 1]) placeBarrier(town, state, 'jersey-barrier', x + side * 5, y, false);
    };
    for (const v of villages) close(v.x, v.north - 5);
    close(gate.x, gate.y);
    close(gate.x, gate.y - 17);
    for (const side of [-1, 1]) {
      for (let i = 0; i < 7; i++) {
        const x = gate.x + side * 14.8, y = gate.y - 10.6 + i * 2.6;
        if (traversalAt(town.surface, x, y) === 'open') placeBarrier(town, state, 'chain-fence', x, y, true);
      }
    }
    return;
  }
  const target = town.buildings.find(b => b.campaignLandmark);
  if (!target) return;
  const box = buildingBox(target), cx = box.x + box.w / 2, cy = box.y + box.d / 2;
  const sites = roadPoints(town)
    .map(p => ({ p, d: Math.hypot(p.x - cx, p.y - cy) }))
    .filter(s => s.d > 16 && Math.hypot(s.p.x - town.spawnX, s.p.y - town.spawnY) > 12)
    .sort((a, b) => a.d - b.d);
  const used: RoadPoint[] = [];
  for (const { p } of sites) {
    if (used.length >= 4) break;
    if (used.some(o => Math.hypot(o.x - p.x, o.y - p.y) < 22)) continue;
    if (blockRoad(town, state, p, 'sandbag-wall')) used.push(p);
  }
}

/** DOT sets a truck and barriers across a road ahead of the dozer, out of its sight line of work. */
function dropRoadblock(town: Town, state: AuthorityState, dozer: Dozer): boolean {
  const sites = roadPoints(town).filter(p => {
    const d = Math.hypot(p.x - dozer.x, p.y - dozer.y);
    return d > 18 && d < 38 && town.pile.heightAt(p.x, p.y) < 0.2;
  });
  for (let tries = 0; tries < 6 && sites.length; tries++) {
    const at = sites.splice(state.rng.int(0, sites.length - 1), 1)[0]!;
    if (blockRoad(town, state, at, 'jersey-barrier', 'dot-dump-truck')) return true;
  }
  return false;
}

// ---------------------------------------------------------------- defensive lines

/** How far out from a structure's corner its lines stand. */
const RING_PAD = 4.5;
/** The dozer inside this range of a structure threatens it; inside `SHIFT_RANGE` a line comes over from the other one. */
const THREAT_RANGE = 45;
const SHIFT_RANGE = 32;
/** A line re-forms when the dozer comes in this far (radians) off every line's bearing. */
const REFORM_ARC = 0.9;
const REFORM_SECONDS = 8;
/** Seconds between line units ordered in for open slots, and how far the dozer must be before a shoved-out unit regroups. */
const ORDER_SECONDS = 6;
const REGROUP_RANGE = 14;
const SHIFT_SECONDS = 15;

const centre = (b: Building) => { const box = buildingBox(b); return { x: box.x + box.w / 2, y: box.y + box.d / 2, r: Math.hypot(box.w, box.d) / 2 + RING_PAD }; };

/** The unit a tier parks in its lines, and its length. */
function holder(profile: AuthorityProfile): { id: string; length: number } | null {
  const id = profile.garrison.unit;
  return id ? { id, length: vehicleDefinition(id).length } : null;
}

function slotFree(town: Town, x: number, y: number): boolean {
  if (town.surface.geography && traversalAt(town.surface, x, y) !== 'open') return false;
  const pad = { x: x - 1.6, y: y - 1.6, w: 3.2, d: 3.2 };
  if (pad.x < town.minX + 2 || pad.y < town.minY + 2 || pad.x + pad.w > town.maxX - 2 || pad.y + pad.d > town.maxY - 2) return false;
  if (town.buildings.some(b => !b.retired && !b.fullyDown && overlaps(pad, buildingBox(b), 0.2))) return false;
  return !town.props.some(p => !p.broken && overlaps(pad, p, 0));
}

/** Slots abreast, broadside to `bearing`, on the structure's ring; a slot with no clear ground steps outward or is dropped. */
function lineSlots(town: Town, target: Building, bearing: number, count: number, spacing: number): TrafficPost[] {
  const c = centre(target), tx = -Math.sin(bearing), ty = Math.cos(bearing);
  const out: TrafficPost[] = [];
  for (let i = 0; i < count; i++) {
    const along = (i - (count - 1) / 2) * spacing;
    for (const extra of [0, 2.5, 5, 8]) {
      const r = c.r + extra, x = c.x + Math.cos(bearing) * r + tx * along, y = c.y + Math.sin(bearing) * r + ty * along;
      // Keep the open forecourt and the side garden clear on redeployment.
      const site = town.estatePlan;
      if (site && target.campaignLandmark) {
        const u = x - site.X, v = y - site.Y;
        if (Math.abs(u - site.axis) < 12 && v > site.rear - 1 && v < 43) continue;
        if (Math.abs(u - site.garden.x - 8) < 10 && Math.abs(v - site.garden.y - 4) < 6) continue;
      }
      if (!slotFree(town, x, y)) continue;
      out.push({ x, y, heading: bearing + Math.PI / 2, cx: c.x, cy: c.y, r });
      break;
    }
  }
  return out;
}

/** The bearings the roads come at a structure from, nearest road first, each well clear of the last. */
function approaches(town: Town, target: Building, want: number): number[] {
  const c = centre(target);
  const near = roadPoints(town)
    .map(p => ({ bearing: Math.atan2(p.y - c.y, p.x - c.x), d: Math.hypot(p.x - c.x, p.y - c.y) }))
    .sort((a, b) => a.d - b.d);
  const out: number[] = [];
  for (const { bearing } of near) {
    if (out.length >= want) break;
    if (out.every(o => Math.abs(wrapAngle(o - bearing)) > 1.2)) out.push(bearing);
  }
  // No road that way: face the dozer's way in.
  if (!out.length) out.push(Math.atan2(town.spawnY - c.y, town.spawnX - c.x));
  return out;
}

/** The structures worth a line: the Command HQ and the landmark, while they stand. */
function defended(town: Town, state: AuthorityState): Building[] {
  const landmark = town.buildings.find(b => b.campaignLandmark);
  return [state.hq, landmark].filter((b): b is Building => !!b && !hqStatus(b).down);
}

/** Park the tier's garrison: its lines dealt out between the HQ and the landmark, on the road approaches. */
function garrison(town: Town, state: AuthorityState): void {
  const { lines, perLine } = state.profile.garrison, unit = holder(state.profile), traffic = town.traffic;
  if (!lines || !unit || !traffic) return;
  const targets = defended(town, state);
  if (!targets.length) return;
  const park = (target: Building, bearing: number, posts: TrafficPost[]) => {
    // Through traffic must not start inside a deployed line.
    town.vehicles = town.vehicles.filter(v => v.suspended || v.traffic?.role !== 'civilian' || posts.every(post => Math.hypot(v.x - post.x, v.y - post.y) > 4));
    state.lines.push({ target, bearing, slots: posts.map(post => ({ post, unit: garrisonUnit(town, traffic, unit.id, post)?.id ?? 0 })) });
  };
  // Deploy the same Guard complement in depth. Keep at least one line for the residence.
  if (town.estateApproach && state.hq) {
    const { gate, villages } = town.estateApproach;
    const hq = state.hq;
    const stations = [...villages.map(v => ({ x: v.x, y: v.south - 9, target: hq })),
      { x: gate.x, y: gate.y + 10, target: hq }];
    // The motor court and the last stretch of private drive guard the entrance.
    const home = targets.find(b => b.campaignLandmark);
    const site = town.estatePlan;
    if (home && site) stations.push({ x: site.X + 35, y: site.Y + 51, target: home },
      { x: site.X + 35, y: site.Y + 62, target: home });
    for (const { x, y, target } of stations.slice(0, site ? lines : lines - 1)) {
      const posts: TrafficPost[] = [];
      for (let i = 0; i < perLine; i++) {
        const u = x + (i - (perLine - 1) / 2) * (unit.length + .6);
        if (slotFree(town, u, y)) posts.push({ x: u, y, cx: x, cy: y - 8, r: 8, heading: Math.PI });
      }
      if (posts.length) park(target, Math.PI / 2, posts);
    }
    if (targets.length > 1) targets.splice(targets.indexOf(state.hq), 1);
  }
  const left = lines - state.lines.length;
  const share = targets.map((_, i) => Math.floor(left / targets.length) + (i < left % targets.length ? 1 : 0));
  targets.forEach((target, i) => {
    // A shoreline or spawn can occupy an entire approach. Try the remaining
    // road bearings before giving up this target's share of the garrison.
    let remaining = share[i]!;
    for (const bearing of approaches(town, target, 5)) {
      if (!remaining) break;
      const posts = lineSlots(town, target, bearing, perLine, unit.length + 0.6)
        .filter(post => Math.hypot(post.x - town.spawnX, post.y - town.spawnY) > 15);
      if (!posts.length) continue;
      remaining--;
      park(target, bearing, posts);
    }
  });
}

/** Stand a line on a new bearing (and perhaps a new structure); its units drive to the new slots. */
function moveLine(town: Town, state: AuthorityState, line: DefenceLine, target: Building, bearing: number, units: ReadonlyMap<number, VehicleState>): boolean {
  const unit = holder(state.profile);
  if (!unit) return false;
  // Dead ahead of the dozer may be somebody's shop: take the nearest bearing with ground for the most of the line.
  let posts: TrafficPost[] = [];
  const ahead = bearing;
  for (const nudge of [0, 0.25, -0.25, 0.5, -0.5]) {
    const found = lineSlots(town, target, ahead + nudge, line.slots.length, unit.length + 0.6);
    if (found.length > posts.length) { posts = found; bearing = wrapAngle(ahead + nudge); }
    if (posts.length === line.slots.length) break;
  }
  if (!posts.length) return false;
  const crew = line.slots.map(slot => units.get(slot.unit)).filter((v): v is VehicleState => !!v);
  line.target = target;
  line.bearing = bearing;
  line.slots = posts.map((post, i) => {
    const v = crew[i];
    if (v) postUnit(v, post);
    return { post, unit: v?.id ?? 0 };
  });
  // More crew than the new ground has room for: the spare hunt.
  for (const v of crew.slice(posts.length)) postUnit(v);
  cue(state, 'line-moving');
  return true;
}

/** Once a second: voice breaches, drop lines whose structure is down, face the dozer, close up on what it threatens, refill. */
function stepLines(town: Town, state: AuthorityState, dozer: Dozer, dt: number): void {
  const traffic = town.traffic;
  if (!traffic) return;
  state.heldCueT = Math.max(0, state.heldCueT - dt);
  if (traffic.breaches > state.breachesSeen) { state.breachesSeen = traffic.breaches; cue(state, 'line-breach'); }
  if (traffic.stalls > state.stallsSeen) {
    state.stallsSeen = traffic.stalls;
    if (state.heldCueT <= 0) { state.heldCueT = 6; cue(state, 'line-held'); }
  }
  state.reformT -= dt;
  state.shiftT -= dt;
  if ((state.lineT -= dt) > 0 || !state.lines.length) return;
  state.lineT = 1;

  const units = new Map<number, VehicleState>();
  for (const v of town.vehicles) if (v.traffic?.role === 'police' && v.status === 'operational') units.set(v.id, v);
  const standing = defended(town, state);
  state.lines = state.lines.filter(line => {
    if (standing.includes(line.target)) return true;
    // Nothing left to guard: its crew join the hunt.
    for (const slot of line.slots) { const v = units.get(slot.unit); if (v?.traffic?.post === slot.post) postUnit(v); }
    return false;
  });
  for (const line of state.lines) for (const slot of line.slots) if (units.get(slot.unit)?.traffic?.post !== slot.post) slot.unit = 0;

  let threatened: Building | undefined, range = THREAT_RANGE;
  for (const b of standing) {
    const c = centre(b), d = Math.hypot(dozer.x - c.x, dozer.y - c.y);
    if (d < range) { range = d; threatened = b; }
  }
  if (threatened) {
    const c = centre(threatened), bearing = Math.atan2(dozer.y - c.y, dozer.x - c.x);
    const off = (line: DefenceLine) => Math.abs(wrapAngle(line.bearing - bearing));
    const here = state.lines.filter(line => line.target === threatened);
    const away = state.lines.filter(line => line.target !== threatened);
    if (state.reformT <= 0 && here.length && here.every(line => off(line) > REFORM_ARC)) {
      // Nobody faces the dozer: the line farthest round comes about.
      const line = here.reduce((a, b) => (off(a) >= off(b) ? a : b));
      if (moveLine(town, state, line, threatened, bearing, units)) state.reformT = REFORM_SECONDS;
    } else if (state.shiftT <= 0 && range < SHIFT_RANGE && away.length > (state.profile.garrison.lines >= 4 ? 1 : 0)) {
      // The other structure can spare a line: it sets up on the open flank of this one.
      const side = here.reduce((n, line) => n + Math.sign(wrapAngle(line.bearing - bearing)), 0) > 0 ? -1 : 1;
      if (moveLine(town, state, away[0]!, threatened, bearing + side * 0.8, units)) state.shiftT = SHIFT_SECONDS;
    }
  }

  if (state.level === 'offline' || town.countyWorks?.siege?.locked || town.countyWorks?.siege?.cut) return;
  // Dispatch fills the gaps from whatever line-holding units are loose, nearest first.
  // A unit shoved out of its line regroups once the dozer has moved on, and may take a slot again.
  const holders = [...units.values()].filter(v => !v.traffic!.post && v !== town.countyWorks?.detail?.lead && AUTHORITY_UNITS[v.definitionId]?.holds);
  for (const v of holders) if (v.traffic!.breached && Math.hypot(v.x - dozer.x, v.y - dozer.y) > REGROUP_RANGE) v.traffic!.breached = false;
  const loose = holders.filter(v => !v.traffic!.breached);
  let open = -holders.length - traffic.ordered.length;
  for (const line of state.lines) for (const slot of line.slots) {
    if (slot.unit) continue;
    open++;
    if (!loose.length) continue;
    let best = 0;
    for (let i = 1; i < loose.length; i++) {
      if (Math.hypot(loose[i]!.x - slot.post.x, loose[i]!.y - slot.post.y) < Math.hypot(loose[best]!.x - slot.post.x, loose[best]!.y - slot.post.y)) best = i;
    }
    const [v] = loose.splice(best, 1);
    postUnit(v!, slot.post);
    slot.unit = v!.id;
  }
  // Nothing loose to send: order a line unit in, one at a time, slower once the HQ is hurt.
  if (--state.orderT <= 0 && open > 0 && state.profile.garrison.unit) {
    orderUnit(traffic, state.profile.garrison.unit);
    state.orderT = state.level === 'degraded' ? ORDER_SECONDS * 2 : ORDER_SECONDS;
  }
}

// ---------------------------------------------------------------- step

/** Share of a building's structural cells demolished, and whether it is down for good. */
export function hqStatus(hq: Building): { progress: number; down: boolean } {
  let gone = 0, falling = false;
  for (const cell of hq.cells) {
    if (cell.state === 'gone') gone++;
    else if (cell.state === 'falling') falling = true;
  }
  const progress = Math.min(1, gone / Math.max(1, Math.ceil(hq.cells.length * 0.9)));
  return { progress, down: hq.fullyDown || (progress >= 1 && !falling) };
}

/** Advance dispatch by one fixed step. Runs before traffic, so a wave it queues can enter this step. */
export function stepAuthority(town: Town, dozer: Dozer, dt: number): void {
  const state = town.authority;
  if (!state) return;
  state.time += dt;
  const { profile } = state;

  if (state.hq) {
    const { progress, down } = hqStatus(state.hq);
    state.hqProgress = progress;
    if (!state.hitCued && progress >= HQ_HIT_AT) { state.hitCued = true; cue(state, 'hq-hit'); }
    const level = responseLevel(progress, down);
    if (level !== state.level) {
      state.level = level;
      cue(state, level === 'offline' ? 'offline' : 'degraded');
      if (level === 'offline' && town.traffic) { town.traffic.policeQueued = 0; town.traffic.ordered.length = 0; }
    }
  }

  if (state.spotterUp && state.station?.broken) { state.spotterUp = false; cue(state, 'spotter-down'); }
  stepLines(town, state, dozer, dt);
  state.cia?.step(town, dozer, dt);

  const siege = town.countyWorks?.siege;
  if (state.relief === 'pending' && !siege) {
    if (state.level === 'offline') { state.relief = 'beaten'; cue(state, 'relief-beaten'); }
    else if ((state.reliefT -= dt) <= 0) { state.reliefT = 0; state.relief = 'arrived'; state.waveT = 0; cue(state, 'relief-arrived'); }
  }

  const traffic = town.traffic;
  if (!traffic) return;
  // The field units and Guard relief keep moving on backup radios.
  // A tripped feeder stops the next dispatch and new roadblocks.
  if (town.countyWorks?.blackout || siege?.cut || siege?.locked) return;
  const strength = waveStrength(profile, state.level, state.relief === 'arrived' && state.level !== 'offline');
  if (strength.maxActive > 0) {
    const escalation = Math.min(4, Math.floor((state.overtime ?? 0) / 30));
    state.waveT -= dt * (1 + .35 * escalation);
    if (state.waveT <= 0) {
      state.waveT = waveInterval(profile, state.level, state.spotterUp);
      const extra = state.level === 'offline' ? 0 : escalation;
      if (extra) traffic.dispatch = authorityProfile(Math.min(town.countyWorks?.detail && profile.county < 7 ? 6 : 7, profile.county + 2 * extra)).units;
      const send = Math.min(strength.waveSize, strength.maxActive + extra - policeActive(town) - (traffic.policeQueued - traffic.ordered.length));
      if (send > 0) {
        requestPolice(traffic, send);
        state.waves++;
        cue(state, 'wave');
      }
    }
  }

  if (state.roadblocksLeft > 0 && state.level !== 'offline') {
    state.roadblockT -= dt;
    if (state.roadblockT <= 0) {
      state.roadblockT = ROADBLOCK_INTERVAL;
      if (dropRoadblock(town, state, dozer)) { state.roadblocksLeft--; cue(state, 'roadblock'); }
    }
  }
}

/**
 * Tow authority wrecks past the cap, oldest and farthest first, so a long run does not pile up
 * hulls for the vehicle step to carry. Call it after the step's wreck count has been read.
 */
export function towAuthorityWrecks(town: Town, dozer: Dozer): number {
  const wrecks = town.vehicles.filter(v => !v.suspended && v.traffic?.role === 'police' && v.status === 'wreck' && v.paid && v.pendingCash === 0);
  let over = wrecks.length - WRECK_CAP;
  if (over <= 0) return 0;
  const gone = new Set<number>();
  for (const v of wrecks) {
    if (over <= 0) break;
    if (Math.hypot(v.x - dozer.x, v.y - dozer.y) < 30) continue;
    gone.add(v.id);
    over--;
  }
  if (gone.size) town.vehicles = town.vehicles.filter(v => !gone.has(v.id));
  return gone.size;
}
