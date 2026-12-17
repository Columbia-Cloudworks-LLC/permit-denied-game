/**
 * Developer-only Time Challenge probe. Run with vite-node, see docs/authority-survey.md.
 * Uses only shared interfaces so the same probe can be copied to the pre-traffic release.
 */
import { writeFileSync } from 'node:fs';
import { ParticlePool } from '../../src/fx/particles';
import { authorityProfile } from '../../src/game/authority';
import {
  applyCampaignOutcome, creditCampaignEarnings, currentLevel, dollarsReady, evaluateCampaignStep, landmarkDemolitionStatus,
  startCampaign, type CampaignOutcome,
} from '../../src/game/campaignRun';
import { SalvageCombo, STOCK_LOADOUT } from '../../src/game/career';
import { CELL, CRUISER_BOUNTY, SIM_DT } from '../../src/game/constants';
import { sweepSubsteps } from '../../src/game/fixedStep';
import { clamp, wrapAngle } from '../../src/game/math';
import { weatherRisk } from '../../src/game/weatherRisk';
import { createAuthority, towAuthorityWrecks } from '../../src/sim/authority';
import { stepWorld } from '../../src/sim/worldSim';
import { cellWorldBox, type Building } from '../../src/structure/types';
import { createDozer, dozerSpeed, stepDozer, type Dozer } from '../../src/vehicle/dozer';
import { createTraffic, policeActive, trafficConfigFor } from '../../src/vehicle/traffic';
import type { VehicleState } from '../../src/vehicle/types';
import { boxContact, vehicleBoxes } from '../../src/vehicle/world';
import { biomeById } from '../../src/world/biomes';
import { climateById } from '../../src/world/climate';
import { countyAt, countyEnvironment } from '../../src/world/counties';
import { placementForRules } from '../../src/game/overworld';
import { regionById } from '../../src/world/regions';
import { roadSurfaceAt } from '../../src/world/roads';
import { traversalAt } from '../../src/world/terrain';
import { createTown, type Town } from '../../src/world/town';

const maps = (process.env.MAPS ?? 'IL6,NY6,WA6,NV6,WI6,TX6,HI6,HI1,HI4,HI5,MN6,OH6,WI4,MN4').split(',');
const horizon = Number(process.env.DURATION ?? 40);
if (!(horizon >= SIM_DT && Number.isFinite(horizon))) throw Error('DURATION must cover at least one simulation tick');
const hqFirst = process.env.HQ_FIRST === '1';
const recover = process.env.RECOVER === '1';
const sec = (ticks: number) => ticks * SIM_DT;
const distance = (a: {x: number; y: number}, b: {x: number; y: number}) => Math.hypot(a.x - b.x, a.y - b.y);
function gap(b: Building, x: number, y: number) {
  return Math.hypot(Math.max(b.x - x, x - b.x - b.w * b.cellSize, 0), Math.max(b.y - y, y - b.y - b.d * b.cellSize, 0));
}

// Flood backwards from a building's perimeter over the original terrain. No awareness of traffic,
// loose debris, temporary closures or police. The driver can be delayed or fail like any other.
function approach(town: Town, target: Building) {
  const UNREACHED = 1_000_000;
  const w = Math.ceil(town.maxX - town.minX), h = Math.ceil(town.maxY - town.minY);
  const x = (i: number) => town.minX + i % w + .5, y = (i: number) => town.minY + Math.floor(i / w) + .5;
  const field = new Int32Array(w * h).fill(-1), queue: number[] = [];
  for (let i = 0; i < w * h; i++) {
    const u = x(i), v = y(i);
    if (i % w === 0 || i % w === w - 1 || i < w || i >= w * (h - 1) ||
      traversalAt(town.surface, u, v) !== 'open' || town.buildings.some(b => gap(b, u, v) < 1.6)) continue;
    if (gap(target, u, v) < 3) { field[i] = 0; queue.push(i); }
    else field[i] = UNREACHED;
  }
  const offsets = [1, -1, w, -w, w + 1, w - 1, 1 - w, -w - 1];
  for (let head = 0; head < queue.length; head++) {
    const i = queue[head]!;
    for (const offset of offsets) {
      const j = i + offset;
      const cost = field[i]! + (Math.abs(offset) === 1 || Math.abs(offset) === w ? 10 : 14);
      if (cost < field[j]!) { field[j] = cost; queue.push(j); }
    }
  }
  const centre = { x: target.x + target.w * target.cellSize / 2, y: target.y + target.d * target.cellSize / 2 };
  return (d: Dozer) => {
    if (gap(target, d.x, d.y) < 4) return centre;
    const i = Math.floor(d.x - town.minX) + Math.floor(d.y - town.minY) * w;
    let best = -1, score = Infinity;
    // Look several metres down the route. If deflected into a blocked square, rejoin nearby.
    for (let dx = -5; dx <= 5; dx++) for (let dy = -5; dy <= 5; dy++) {
      const j = i + dy * w + dx, cost = field[j]!;
      if (!(cost >= 0 && cost < UNREACHED) || Math.hypot(x(j) - d.x, y(j) - d.y) > 5.5) continue;
      const aim = cost + .01 * Math.hypot(x(j) - centre.x, y(j) - centre.y);
      if (aim < score) { score = aim; best = j; }
    }
    return best < 0 ? centre : { x: x(best), y: y(best) };
  };
}

function spawnCheck(town: Town, d: Dozer, v: VehicleState, time: number) {
  const boxes = vehicleBoxes(v);
  const inside = town.buildings.filter(b => gap(b, v.x, v.y) < 5 && b.cells.some(c => {
    if (c.floor || c.hp <= 0) return false;
    const q = cellWorldBox(b, c);
    const cell = { x: q.x + q.w / 2, y: q.y + q.d / 2, w: q.w, d: q.d, z: 0, h: 2, heading: 0 };
    return boxes.some(box => boxContact(box, cell));
  })).map(b => b.archetypeId);
  return { time, id: v.id, unit: v.definitionId, x: v.x, y: v.y, clearance: distance(v, d), inside,
    inBounds: v.x >= town.minX && v.x <= town.maxX && v.y >= town.minY && v.y <= town.maxY,
    terrain: traversalAt(town.surface, v.x, v.y), paved: roadSurfaceAt(town.network, v.x, v.y).on,
    nearest: distance(v, d), nearAt: null as number | null, longestStationary: 0, hits: 0 };
}

// settleTraffic clears contact values each step and the wreck collector clears pending cash.
// Observe the writes in this isolated run without changing any values or consuming RNG.
function observe(town: Town, d: Dozer) {
  const spawns: ReturnType<typeof spawnCheck>[] = [];
  const events: { time: number; role: string; id: number }[] = [];
  const payouts: { time: number; role: string; id: number; cash: number }[] = [];
  const contacts = { police: -1, civilian: -1 };
  let tick = 0, roster: VehicleState[] | undefined;
  const attach = (v: VehicleState) => {
    const agent = v.traffic;
    let cash = v.pendingCash;
    Object.defineProperty(v, 'pendingCash', { get: () => cash, set: next => {
      if (cash > 0 && next === 0) payouts.push({ time: sec(tick), role: agent?.role ?? 'parked', id: v.id, cash });
      cash = next;
    } });
    if (!agent) return;
    if (agent.role === 'police') spawns.push(spawnCheck(town, d, v, sec(tick)));
    let last = -Infinity;
    for (const key of ['dozerContact', 'bladeContact', 'ramContact'] as const) {
      let value = agent[key];
      Object.defineProperty(agent, key, { get: () => value, set: next => {
        if (next > 0) {
          if (sec(tick - last) >= 1) events.push({ time: sec(tick), role: agent.role, id: v.id });
          contacts[agent.role] = last = tick;
        }
        value = next;
      } });
    }
  };
  town.vehicles.forEach(attach);
  return { spawns, events, payouts, contacts, beforeStep(t: number) {
    tick = t;
    // Exits and towing may replace the roster. Record new arrivals at insertion, before physics.
    if (roster === town.vehicles) return;
    roster = town.vehicles;
    Object.defineProperty(roster, 'push', { value(this: VehicleState[], ...vs: VehicleState[]) {
      vs.forEach(attach);
      return Array.prototype.push.apply(this, vs);
    } });
  } };
}

function trial(code: string) {
  const county = Number(code.slice(2)), region = regionById('US-' + code.slice(0, 2));
  if (!region || !/^[A-Z]{2}[1-7]$/.test(code)) throw Error('Invalid county code ' + code);
  const { level, seed, name } = countyAt(region.id, county)!; // countyAt already applies the regional level
  const env = countyEnvironment(region, county);
  const town = createTown({ seed, district: 'd10', campaign: level, biome: biomeById(env.biomeId), climate: climateById(env.climateId),
    regional: placementForRules({ regionId: region.id, countyIndex: county }), season: 'summer', weather: 'clear' });
  const d = createDozer(town.spawnX, town.spawnY, town.spawnHeading);
  d.bladeWidthMul = STOCK_LOADOUT.bladeWidthMul;
  d.resistanceCut = STOCK_LOADOUT.resistanceCut;
  const particles = new ParticlePool();
  particles.reseed(seed ^ 0x51f00d);
  particles.ownerAt = town.debrisOwnerAt;
  const config = trafficConfigFor(town);
  town.traffic = createTraffic(town, config);
  const profile = authorityProfile(level.index, { metro: !!town.cityDecor && level.id === 'city-downtown', challenge: true });
  const authority = createAuthority(town, profile);
  town.authority = authority;
  const run = startCampaign(seed);
  Object.assign(run, { levelIndex: level.index - 1, briefing: false, season: 'summer', biomeId: env.biomeId });
  const combo = new SalvageCombo(), risk = weatherRisk('summer', 'clear', town.climate);
  let landmark = landmarkDemolitionStatus(town.buildings, level);
  const objective = landmark.targets.sort((a, b) => gap(a, d.x, d.y) - gap(b, d.x, d.y))[0];
  if (!objective) throw Error('No landmark on ' + code);
  const route = [objective, ...(authority.hq ? [authority.hq] : [])].map(b => ({ b, guide: approach(town, b) }));
  let leg = hqFirst && authority.hq ? 1 : 0, arrived: number | null = null;
  const visits: { target: string; time: number }[] = [];
  const audit = observe(town, d);
  const wreckCount = () => town.vehicles.filter(v => !v.residential && v.status === 'wreck' && v.traffic?.role === 'police').length;
  const waves: number[] = [], stationary = new Map<number, number>();
  // resetRun takes the live clock from the base level. The briefing advertises the regional limit.
  const clock = currentLevel(run).timeLimit;
  let tick = 0, carry = 0, timeLeft = clock, result: CampaignOutcome = 'continue';
  let travel = 0, stopped = 0, maxStop = 0, stop = 0, policeStop = 0, civilianStop = 0, driven = 0;
  let maxHeat = 0, maxTrack = 0, bounty = 0, breaches = 0, nearAt: number | null = null;
  let maxHunting = 0, maxPolice = audit.spawns.length, activeSum = 0, maxNear = 0, maxCivilian = 0, maxQueued = 0;
  let backAt: number | null = null;
  const samples = [];
  for (; tick < Math.round(horizon / SIM_DT) && result === 'continue'; tick++) {
    const now = sec(tick + 1);
    const aim = route[leg]!.guide(d);
    const delta = wrapAngle(Math.atan2(aim.y - d.y, aim.x - d.x) - d.heading);
    let throttle = Math.abs(delta) < .72 ? 1 : 0;
    let steer = clamp(delta * 2, -1, 1);
    // Optional escape attempt after holding forward against a line. Reverse in an arc and leave sideways.
    if (recover && backAt === null && sec(stop) >= .75 && town.traffic?.stalled) backAt = now;
    const escape = backAt === null ? Infinity : now - backAt;
    if (escape < .75) { throttle = -1; steer = -1; }
    else if (escape < 1.85) { throttle = 1; steer = 0; }
    const { topSpeed, accel, turnMul, comboWindow, salvageMul } = STOCK_LOADOUT;
    const input = { throttle, steer, blade: escape >= 1.85, topSpeed, accel, turnMul,
      grip: risk.slip && !roadSurfaceAt(town.network, d.x, d.y).on ? 1 - risk.slip : 1 };
    const { x, y, heat, track } = d;
    const wrecks = wreckCount();
    // Mirror Game.step's stock machine path and judge the actual regional objective on every tick.
    let cash = 0, cells = 0;
    const n = sweepSubsteps(dozerSpeed(d) + accel * SIM_DT, SIM_DT, CELL);
    for (let i = 0; i < n; i++) {
      audit.beforeStep(tick + 1);
      stepDozer(d, input, SIM_DT / n);
      const out = stepWorld(town, d, particles, SIM_DT / n);
      cash += out.cash;
      for (const e of out.events) if (e.kind === 'breach') cells++;
    }
    if (d.heat > heat) d.heat += (d.heat - heat) * risk.heat;
    if (d.track > track && town.pile.heightAt(d.x, d.y) > .05) d.track += (d.track - track) * risk.track;
    const bonus = Math.max(0, wreckCount() - wrecks) * CRUISER_BOUNTY;
    bounty += bonus;
    towAuthorityWrecks(town, d);
    combo.hit(cells, comboWindow);
    combo.step(SIM_DT);
    breaches += cells;
    const total = (cash + bonus) * combo.multiplier(salvageMul) + carry;
    creditCampaignEarnings(run, Math.floor(total));
    carry = total - Math.floor(total);
    if (authority.waves > waves.length) waves.push(now);
    authority.cues.length = 0;
    timeLeft -= SIM_DT;
    landmark = landmarkDemolitionStatus(town.buildings, level);
    result = evaluateCampaignStep({ timeLeft, heat: d.heat, track: d.track, landmarkReady: landmark.ready,
      dollarsReady: dollarsReady(run, level), expired: run.expired, alreadyComplete: run.complete });
    applyCampaignOutcome(run, result);

    if (arrived === null && gap(route[leg]!.b, d.x, d.y) <= 2.5) {
      arrived = now;
      visits.push({ target: leg === 0 ? 'landmark' : 'hq', time: now });
    }
    if (arrived !== null && now - arrived >= 1 && route.length > 1) { arrived = null; leg = 1 - leg; }
    travel += Math.hypot(d.x - x, d.y - y);
    driven += Math.abs(throttle);
    if (throttle > 0 && dozerSpeed(d) < .5) {
      maxStop = Math.max(maxStop, ++stop);
      stopped++;
      if (audit.contacts.police === tick + 1 || town.traffic?.stalled) policeStop++;
      if (audit.contacts.civilian === tick + 1) civilianStop++;
    } else stop = 0;
    maxHeat = Math.max(maxHeat, d.heat);
    maxTrack = Math.max(maxTrack, d.track);
    let near = 0, police = 0, civilians = 0;
    for (const v of town.vehicles) {
      if (v.traffic?.role === 'civilian' && v.status === 'operational') civilians++;
      if (v.traffic?.role !== 'police') continue;
      const row = audit.spawns.find(s => s.id === v.id)!;
      row.hits = v.hits ?? 0;
      if (v.status !== 'operational') continue;
      police++;
      const dist = distance(v, d);
      row.nearest = Math.min(row.nearest, dist);
      if (dist <= 5) { row.nearAt ??= now; nearAt ??= now; near++; }
      const still = !v.traffic.post && Math.hypot(v.vx, v.vy) < .5 ? (stationary.get(v.id) ?? 0) + 1 : 0;
      stationary.set(v.id, still);
      row.longestStationary = Math.max(row.longestStationary, sec(still));
    }
    activeSum += police;
    maxHunting = Math.max(maxHunting, policeActive(town));
    maxPolice = Math.max(maxPolice, police);
    maxCivilian = Math.max(maxCivilian, civilians);
    maxNear = Math.max(maxNear, near);
    maxQueued = Math.max(maxQueued, town.traffic?.policeQueued ?? 0);
    if ((tick + 1) % Math.round(1 / SIM_DT) === 0)
      samples.push({ time: now, x: d.x, y: d.y, speed: dozerSpeed(d), heat: d.heat, track: d.track, police, near, civilians, earned: run.levelEarned });
  }
  const { spawns, events, payouts } = audit;
  const policeEvents = events.filter(e => e.role === 'police');
  const cashFrom = (role: string) => payouts.filter(p => p.role === role).reduce((n, p) => n + p.cash, 0);
  return {
    code, name, seed, duration: sec(tick), outcome: result === 'continue' ? 'horizon' : result,
    rules: { tier: profile.tier, firstWave: profile.firstWave, waveInterval: profile.waveInterval, waveSize: profile.waveSize,
      cap: profile.maxActive, civilians: config.civilians, clock, regionalTimeLimit: level.timeLimit, dollarTarget: level.dollarTarget },
    response: { exits: town.traffic?.exits.length ?? 0, garrison: spawns.filter(s => s.time === 0).length,
      firstEntry: spawns.find(s => s.time > 0)?.time ?? null, nearAt, firstContact: policeEvents[0]?.time ?? null,
      waves, maxQueued, maxHunting, maxPolice, meanPolice: activeSum / tick, maxNear, maxCivilian,
      policeEncounters: policeEvents.length, civilianEncounters: events.length - policeEvents.length,
      lineStalls: town.traffic?.stalls ?? 0, lineBreaches: town.traffic?.breaches ?? 0 },
    mobility: { ...(recover ? { backAt } : {}), travel, driveSeconds: sec(driven), stopped: sec(stopped), longestStop: sec(maxStop),
      policeStop: sec(policeStop), civilianStop: sec(civilianStop), maxHeat, maxTrack },
    objectives: { landmark: level.landmark.label, hq: authority.hq?.archetypeId ?? null, visits,
      transfer: visits.length >= 2 ? visits[1]!.time - visits[0]!.time : null, breaches,
      landmarkProgress: landmark.progress, landmarkReady: landmark.ready, hqProgress: authority.hqProgress, dollarsReady: dollarsReady(run, level) },
    earnings: { total: run.levelEarned, bounty, police: cashFrom('police'), civilian: cashFrom('civilian'), parked: cashFrom('parked'),
      duplicatePayouts: payouts.length - new Set(payouts.map(p => p.id)).size },
    spawns, events, payouts, samples,
  };
}

const rows = [];
for (const code of maps) {
  const row = trial(code);
  rows.push(row);
  console.error(code, row.name, row.outcome, row.duration, 'waves', row.response.waves.length, 'near', row.response.nearAt,
    'police', row.response.policeEncounters, 'stopped', row.mobility.stopped, 'visits', row.objectives.visits.length);
}
const json = JSON.stringify({ revision: process.env.REVISION, hqFirst, horizon, hz: 1 / SIM_DT, rows },
  (_, v) => typeof v === 'number' ? Number(v.toFixed(4)) : v, 2) + '\n';
if (process.env.OUT) writeFileSync(process.env.OUT, json);
else process.stdout.write(json);
