import { ArcadeRun } from '../game/arcade';
import { AustinMission } from '../game/austinMission';
import { MapObjectives } from '../game/objectives';
import { afterEach, describe, expect, it } from 'vitest';
import { ParticlePool } from '../fx/particles';
import { BAT, batFromFlush, weaveBat } from '../fx/bats';
import { SIM_DT } from '../game/constants';
import { aabbOverlap } from '../game/math';
import { bridgePieces, moonlightCommand, moonlightStrength } from '../render/cityDecor';
import { buildRoadBridge, roadBridgeProps, bridgeCrossable, bridgePoint, bridgeRescue, cutRoadMesh, ROAD_BRIDGE } from '../sim/roadBridge';
import { stepWorld } from '../sim/worldSim';
import { applyCellDamage } from '../structure/building';
import { MOONLIGHT, moonlightLit, monumentSeat } from '../structure/monument';
import { cellPresent, type BirdFlush, type Building } from '../structure/types';
import { createDozer, stepDozer, type Dozer } from '../vehicle/dozer';
import { biomeById } from './biomes';
import { spawnAsset } from './catalog';
import { BLUFF, bluffTierAt, boxOnPlanBluff, bridgeSpans, planBluffFeatures, planDecor, planSurfaceAt } from './cityPlan';
import { CITY_PLANS } from './cityPlans';
import { climateById } from './climate';
import { countyAt, countyEnvironment } from './counties';
import { regionalPlacement } from './regionalCatalog';
import { regionById } from './regions';
import { pointOnRoad } from './roads';
import { surfaceAt, traversalAt } from './terrain';
import { missionOnSurvey } from './missionTestTown';
import { createTown, type Town } from './town';

const plan = CITY_PLANS['US-TX']!;
const bridge = plan.bridges![0]!;
const lake = { north: bridge.from, south: bridge.to };

function austin(): Town {
  const region = regionById('US-TX')!, county = countyAt('US-TX', 6)!, environment = countyEnvironment(region, 6);
  return createTown({
    district: 'd30', seed: county.seed, campaign: county.level,
    biome: biomeById(environment.biomeId), climate: climateById(environment.climateId), regional: regionalPlacement(region, 6),
  });
}

/** Run the world with the dozer parked, blade up (or driving flat out, blade down). Returns the cash paid and everything put to flight. */
function run(town: Town, dozer: Dozer, seconds: number, throttle = 0, until: () => boolean = () => false): { cash: number; flushed: BirdFlush[] } {
  const particles = new ParticlePool(), flushed: BirdFlush[] = [];
  let cash = 0;
  for (let i = 0; i < Math.round(seconds / SIM_DT) && !until(); i++) {
    stepDozer(dozer, { throttle, steer: 0, blade: throttle > 0 }, SIM_DT);
    const frame = stepWorld(town, dozer, particles, SIM_DT);
    cash += frame.cash;
    flushed.push(...frame.birds);
  }
  return { cash, flushed };
}

// A town takes seconds to build and these tests never yield; let the worker report between them.
afterEach(() => new Promise<void>(resolve => setTimeout(resolve, 0)));

const footprint = (b: Building) => ({ x: b.x, y: b.y, w: b.w * b.cellSize, d: b.d * b.cellSize });
const find = (town: Town, id: string) => town.buildings.find(entry => entry.archetypeId === id)!;
const towers = (town: Town) => town.buildings.filter(entry => entry.archetypeId === 'moonlight-tower');
/** Somewhere quiet for a dozer that is only there to let the world run. */
const parked = (town: Town) => createDozer(town.spawnX, town.spawnY, 0);

/** Knock out the plinth's wall on one side, enough to send the tower over that way. */
function undermine(b: Building, side: 'south' | 'north'): void {
  const particles = new ParticlePool();
  for (const cell of b.cells) {
    if (cell.floor !== 0 || !cellPresent(cell) || (side === 'south' ? cell.gy !== b.d - 1 : cell.gy !== 0)) continue;
    for (let hit = 0; hit < 40 && cellPresent(cell); hit++) applyCellDamage(b, cell, 400, 0, side === 'south' ? 1 : -1, particles, []);
  }
}

// The full survey also exercises the dispatched bridge, tower and bat
// colony below. Rebuild fresh bridge states for rescue and kerb impacts.
const survey = austin();
function bridgeSite() {
  const town = missionOnSurvey(plan, survey);
  town.roadBridges = [buildRoadBridge(bridge, town.network)];
  town.props.push(...roadBridgeProps(town.roadBridges));
  return town;
}

describe('Austin', () => {
  const town = survey;

  it('is Texas\'s Downtown county, split by Lady Bird Lake with five streets over it', () => {
    expect(countyAt('US-TX', 6)!.name).toBe('Austin');
    for (let x = 2; x < plan.width; x += 6) {
      const bridged = plan.streets.some(street => street.axis === 'y' && Math.abs(street.at - x) < 4 && street.from < lake.north && street.to > lake.south);
      if (!bridged) expect(surfaceAt(town.surface, x, (lake.north + lake.south) / 2 + (x > 175 ? (x - 175) * .25 : x < 46 ? (x - 46) * .24 : 0)), `lake at ${x}`).toBe('water');
    }
    const crossings = plan.streets.filter(street => street.axis === 'y' && street.from < lake.north && street.to > lake.south);
    expect(crossings.map(street => street.at)).toEqual([15, 46, 72, bridge.at, 176]);
    for (const street of crossings) {
      for (let y = lake.north + 0.5; y < lake.south; y += 1) expect(traversalAt(town.surface, street.at, y), `deck of ${street.at} at ${y}`).toBe('open');
    }
    // Both banks carry buildings.
    expect(town.buildings.filter(b => b.y > lake.south).length).toBeGreaterThan(8);
    expect(town.buildings.filter(b => b.y + b.d * b.cellSize < lake.north).length).toBeGreaterThan(30);
  });

  it('runs Congress Avenue from the bridge to the Capitol, with the university tower beyond it', () => {
    const congress = plan.streets.find(street => street.axis === 'y' && street.at === bridge.at)!;
    expect(congress.roadClass).toBe('commercial');
    const capitol = find(town, 'sunset-granite-capitol');
    expect(capitol.archetypeId).toBe('sunset-granite-capitol');
    const seat = footprint(capitol), tower = footprint(find(town, 'university-main-tower'));
    // The avenue stops at the foot of the grounds, and both buildings stand on its axis.
    expect(congress.from).toBeGreaterThan(seat.y + seat.d);
    expect(congress.from - (seat.y + seat.d)).toBeLessThan(14);
    expect(seat.x + seat.w / 2).toBeCloseTo(bridge.at, 0);
    expect(tower.x + tower.w / 2).toBeCloseTo(bridge.at, 0);
    expect(tower.y + tower.d).toBeLessThan(seat.y);
    // A dome over wings: the middle rises well above either end.
    const top = (b: Building, gx: number) => Math.max(...b.cells.filter(cell => cell.gx === gx).map(cell => cell.floor));
    expect(top(capitol, 10)).toBe(capitol.floors - 1);
    expect(top(capitol, 10)).toBeGreaterThan(top(capitol, 0) + 6);
    expect(top(capitol, 0)).toBe(top(capitol, capitol.w - 1));
    // The campus tower is a slim shaft on a broad base, taller than the Capitol.
    const campus = find(town, 'university-main-tower');
    expect(campus.floors).toBeGreaterThan(capitol.floors + 8);
    expect(campus.cells.filter(cell => cell.floor === 12).length).toBeLessThan(campus.cells.filter(cell => cell.floor === 1).length / 2);
  });

  it('stands the crowned tower in the core and the power plant on the lake west of it', () => {
    const frost = find(town, 'folded-crown-tower'), core = plan.cores[0]!;
    expect(Math.hypot(frost.x - core.x, frost.y - core.y)).toBeLessThan(core.r);
    expect(frost.floors).toBeGreaterThan(30);
    // The crown steps in to a single cell.
    const floorCells = (floor: number) => frost.cells.filter(cell => cell.floor === floor).length;
    expect(floorCells(frost.floors - 1)).toBeLessThan(floorCells(frost.floors - 4));
    expect(floorCells(frost.floors - 4)).toBeLessThan(floorCells(10));
    const plant = find(town, 'deco-power-plant'), at = footprint(plant);
    expect(at.x + at.w).toBeLessThan(bridge.at);
    expect(lake.north - (at.y + at.d)).toBeLessThan(18);
    // Five stacks stand clear above the boiler house.
    const stacks = new Set(plant.cells.filter(cell => cell.floor === plant.floors - 1).map(cell => `${cell.gx},${cell.gy}`));
    expect(stacks.size).toBe(5);
    const wall = footprint(find(town, 'bluff-retaining-wall'));
    expect(lake.north - (wall.y + wall.d)).toBeLessThan(2);
    expect(wall.w).toBeGreaterThan(wall.d * 6);
  });

  it('raises three limestone bluffs as standing rock that nothing is built on', () => {
    expect(plan.bluffs).toHaveLength(3);
    const mesas = town.features.filter(feature => feature.kind === 'mesa' && feature.id.startsWith('bluff-'));
    expect(mesas).toHaveLength(3);
    for (const [index, bluff] of plan.bluffs!.entries()) {
      for (const value of [bluff.x, bluff.y, bluff.w, bluff.d]) expect(Number.isInteger(value)).toBe(true);
      const mesa = mesas[index]!;
      expect(mesa).toMatchObject({ kind: 'mesa', bedrock: 'limestone', x: bluff.x, y: bluff.y, cols: bluff.w, rows: bluff.d, tierHeight: BLUFF.tierHeight });
      const cx = bluff.x + bluff.w / 2, cy = bluff.y + bluff.d / 2;
      expect(bluffTierAt(bluff, cx, cy)).toBe(bluff.tiers ?? 2);
      expect(traversalAt(town.surface, cx, cy)).toBe('rock');
      // The foot is talus the dozer can drive on, and every rock cell of the feature is rock on the grid.
      expect(surfaceAt(town.surface, bluff.x + 0.5, cy)).toBe('talus');
      expect(traversalAt(town.surface, bluff.x + 0.5, cy)).toBe('open');
      if (mesa.kind === 'mesa') mesa.tiers.forEach((tier, i) => {
        const x = mesa.x + (i % mesa.cols) + 0.5, y = mesa.y + Math.floor(i / mesa.cols) + 0.5;
        expect(traversalAt(town.surface, x, y) === 'rock', `cell ${i} of ${bluff.name}`).toBe(tier > 0);
      });
      for (const building of town.buildings) {
        const at = footprint(building);
        expect(aabbOverlap(at.x, at.y, at.w, at.d, bluff.x, bluff.y, bluff.w, bluff.d), `${building.archetypeId} on ${bluff.name}`).toBe(false);
      }
      expect(boxOnPlanBluff(plan, { x: cx, y: cy, w: 1, d: 1 })).toBe(true);
    }
    expect(boxOnPlanBluff(plan, { x: 90, y: 90, w: 4, d: 4 })).toBe(false);
    // Two of them face each other across the lake on the west side.
    expect(plan.bluffs!.filter(bluff => bluff.x + bluff.w < 46).map(bluff => bluff.y > lake.south)).toEqual([false, true]);
    expect(planSurfaceAt({ ...plan, bluffs: undefined })(34, 178)).toBe('grass');
    expect(planBluffFeatures({ ...plan, bluffs: undefined }, 'limestone')).toEqual([]);
    // No other city has bluffs or a bridge that falls.
    for (const regionId of Object.keys(CITY_PLANS).filter(id => id !== 'US-TX')) {
      expect(CITY_PLANS[regionId]!.bluffs).toBeUndefined();
      expect(CITY_PLANS[regionId]!.bridges).toBeUndefined();
    }
  });

  it('stands four moonlight towers, each lighting the ground round its foot', () => {
    const pins = plan.landmarks.filter(pin => pin.buildingId === 'moonlight-tower');
    expect(pins).toHaveLength(4);
    expect(new Set(pins.map(pin => pin.label)).size).toBe(4);
    expect(towers(town)).toHaveLength(4);
    for (const tower of towers(town)) {
      const def = tower.monument!.definition;
      expect(def).toMatchObject({ figure: MOONLIGHT.figure });
      expect(def.height).toBeGreaterThan(20);
      expect(def.girth).toBeLessThan(0.1);
      expect(def.crush).toBeGreaterThan(0);
      expect(moonlightLit(tower)).toBe(true);
      // The pool is far wider than the footing it stands on.
      expect(MOONLIGHT.radius).toBeGreaterThan(tower.w * tower.cellSize * 3);
    }
    expect(town.buildings.filter(moonlightLit)).toHaveLength(4);
    expect(moonlightLit(find(town, 'sunset-granite-capitol'))).toBe(false);
    // One each side of the lake at least.
    expect(towers(town).some(tower => tower.y > lake.south)).toBe(true);
    expect(towers(town).some(tower => tower.y < lake.north)).toBe(true);
  });

  it('shows the pools faintly in clear weather and strongly in a storm', () => {
    expect(moonlightStrength('storm')).toBeGreaterThan(moonlightStrength('overcast'));
    expect(moonlightStrength('overcast')).toBeGreaterThan(moonlightStrength('clear'));
    expect(moonlightStrength('clear')).toBeGreaterThan(0);
    const steady = moonlightCommand(10, 10, MOONLIGHT.radius, 1, 0, 0);
    expect(steady.depth).toBeLessThan(moonlightCommand(10 + MOONLIGHT.radius, 10 + MOONLIGHT.radius, MOONLIGHT.radius, 1, 0, 0).depth);
  });

  it('carries Congress Avenue over the lake on five spans, with a pier head at each kerb of four piers', () => {
    expect(planDecor(plan)!.bridges).toEqual(plan.bridges);
    expect(town.roadBridges).toHaveLength(1);
    const state = town.roadBridges![0]!;
    expect(bridge.bats).toBe(true);
    expect(bridgeSpans(bridge)).toHaveLength(bridge.piers.length + 1);
    expect(state.spans.map(span => span.phase)).toEqual(Array(5).fill('up'));
    expect(bridgeCrossable(state)).toBe(true);
    expect(state.half).toBeGreaterThan(1.2);
    for (const [k, pair] of state.piers.entries()) {
      expect(bridge.piers[k]).toBeGreaterThan(bridge.from);
      expect(bridge.piers[k]).toBeLessThan(bridge.to);
      for (const [index, head] of pair.entries()) {
        expect(head.assetId).toBe(ROAD_BRIDGE.pier);
        expect(town.props).toContain(head);
        const cx = head.x + head.w / 2, cy = head.y + head.d / 2;
        expect(cy).toBeCloseTo(bridge.piers[k]!, 6);
        expect(Math.abs(cx - bridge.at)).toBeCloseTo(state.half + ROAD_BRIDGE.kerb, 6);
        expect(Math.sign(cx - bridge.at)).toBe(index ? 1 : -1);
        // At the kerb, off the pavement, where it does not block a lane.
        expect(pointOnRoad(town.network, cx, cy)).toBe(false);
      }
    }
    // A parapet on each side of every span while it stands.
    expect(bridgePieces(state).length).toBeGreaterThanOrEqual(state.spans.length * 2);
  });
});

describe('Austin: Approved Vendors Only', () => {
  it('tracks both wings in either order, pays on preservation at the finish and never requires the Capitol', () => {
    const town = austin();
    expect([town.spawnX,town.spawnY]).toEqual([46,20]);
    const mission = new AustinMission(town);
    const arcade = new ArcadeRun(town, 'standard','gn-4671654');
    const list = new MapObjectives(town,arcade,countyAt('US-TX',6)!.level,'austin',undefined,mission);
    const step = () => { mission.step(1); return list.step(list.bonusPaid); };
    const drop = (id:string) => { for(const c of find(town,'atx-'+id).cells) c.state='gone'; };
    expect(list.required.map(t=>t.short)).toEqual(['Jenga Tower','Consultants','The 704']);
    expect(list.required[1].text).toContain('$1.1 MILLION for the letter A??');
    const gates = town.props.filter(p => p.austinFixture === 'gantry');
    const position = {x:15, y:148};
    for (const time of [5,10,15]) mission.step(time, position);
    expect(mission.notices[0]).toContain('late fee');
    expect(gates.map(p => p.expressPrice)).toEqual([0,1,0]);
    mission.step(20, position);
    mission.step(25, position);
    expect(mission.notices).toHaveLength(0);
    expect(step().cash).toBe(0);
    drop('704-north');
    drop('consultants');
    step();
    expect(mission.down).toBe(1);
    mission.step(26,position);
    expect(gates.every(p => p.expressPrice === 2)).toBe(true);
    gates[0].broken = true;
    mission.step(27,position);
    expect(gates[1].expressPrice).toBe(3);
    expect(list.required[2].target?.archetypeId).toBe('atx-704-south');
    drop('independent');
    step();
    expect(list.ready).toBe(false);
    const signs=town.props.filter(p=>p.austinFixture==='logo' || p.austinFixture==='gantry');
    expect(signs).toHaveLength(6);
    for(const sign of signs) sign.broken=true;
    expect(step().cash).toBe(1800);
    find(town,'atx-chilis').cells[0].hp--;
    expect(step().cash).toBe(0);
    expect(mission.notices[0]).toContain('45th');
    drop('704-south');
    expect(step().cash).toBe(3600);
    expect(list.ready).toBe(true);
    expect(step().cash).toBe(0);
  });
});

describe('Austin: a moonlight tower comes down', () => {
  it('goes dark, topples toward the wall it lost, pays once and flattens what it lands across', () => {
    const town = austin(), dozer = parked(town);
    const tower = towers(town)[0]!, seat = monumentSeat(tower), height = tower.monument!.definition.height;
    // A streetlight a third of the way along where it will land, due south.
    const lamp = spawnAsset('light', seat.x - 0.14, seat.y + height / 3, 0);
    town.props.push(lamp);
    undermine(tower, 'south');
    run(town, dozer, 0.1);
    expect(tower.monument!.phase).toBe('warning');
    expect(moonlightLit(tower)).toBe(true);
    const def = tower.monument!.definition;
    const paid = run(town, dozer, def.warningDuration + def.fallDuration + 0.4).cash;
    expect(tower.monument!.phase).toBe('gone');
    expect(tower.monument!.dy).toBeGreaterThan(0.9);
    expect(moonlightLit(tower)).toBe(false);
    expect(paid).toBeGreaterThanOrEqual(def.bonus);
    expect(lamp.broken).toBe(true);
    // The other three still burn, and nothing more is paid for this one.
    expect(town.buildings.filter(moonlightLit)).toHaveLength(3);
    expect(run(town, dozer, 1).cash).toBeLessThan(def.bonus);
  });

});

describe('Austin: the Congress Avenue bridge', () => {
  it('drops the span either side of a broken pier into the lake, and the bats come out once', () => {
    const town = austin(), dozer = parked(town), state = town.roadBridges![0]!;
    const meshBefore = town.network.mesh.length, stamp = town.surface.stampRevision;
    state.piers[1]![0].hp = 0;
    const first = run(town, dozer, SIM_DT * 2);
    expect(state.spans.map(span => span.phase)).toEqual(['up', 'falling', 'falling', 'up', 'up']);
    // The whole pier goes with the head that broke, and the colony leaves from under the deck.
    expect(state.piers[1]!.every(head => head.broken)).toBe(true);
    expect(first.flushed.filter(entry => entry.bat !== undefined)).toHaveLength(ROAD_BRIDGE.bats);
    for (const bat of first.flushed) {
      expect(bat.y).toBeGreaterThanOrEqual(bridge.from);
      expect(bat.y).toBeLessThanOrEqual(bridge.to);
    }
    expect(state.flushed).toBe(true);
    expect(bridgeCrossable(state)).toBe(false);
    // The pavement is off the road map at once; the deck is still there to drive on until it lands.
    expect(town.network.mesh.length).not.toBe(meshBefore);
    const mid = (state.spans[1]!.from + state.spans[2]!.to) / 2;
    expect(traversalAt(town.surface, bridge.at, mid)).toBe('open');
    expect(bridgePieces(state).length).toBeGreaterThan(0);

    const landed = run(town, dozer, ROAD_BRIDGE.fall + 0.2);
    expect(state.spans.map(span => span.phase)).toEqual(['up', 'down', 'down', 'up', 'up']);
    expect(landed.cash).toBeGreaterThanOrEqual(ROAD_BRIDGE.spanBonus * 2);
    expect(town.surface.stampRevision).toBeGreaterThan(stamp);
    for (let y = state.spans[1]!.from + 0.5; y < state.spans[2]!.to; y += 1) {
      for (const across of [-state.half + 0.2, 0, state.half - 0.2]) expect(surfaceAt(town.surface, bridge.at + across, y), `deck at ${y}`).toBe('water');
    }
    // The spans that still stand carry the street as far as the break, and the other four crossings are whole.
    expect(traversalAt(town.surface, bridge.at, state.spans[0]!.from + 1.5)).toBe('open');
    expect(traversalAt(town.surface, bridge.at, state.spans[4]!.to - 1.5)).toBe('open');
    for (const at of [15, 46, 72, 176]) expect(traversalAt(town.surface, at, mid)).toBe('open');
    // A second pier pays for its spans but there are no more bats to scare.
    state.piers[3]![1].hp = 0;
    const second = run(town, dozer, ROAD_BRIDGE.fall + 0.3);
    expect(state.spans.map(span => span.phase)).toEqual(['up', 'down', 'down', 'down', 'down']);
    expect(second.flushed).toEqual([]);
    expect(second.cash).toBeGreaterThanOrEqual(ROAD_BRIDGE.spanBonus * 2);
    // The pier between two fallen spans is gone with them.
    expect(state.piers[2]!.every(head => head.broken)).toBe(true);
    expect(bridgePieces(state).every(piece => piece.y < state.spans[1]!.from + 0.01)).toBe(true);
  });

  it('hauls a dozer that rides a span down back to the nearer standing end, hot and strained', () => {
    const town = bridgeSite(), state = town.roadBridges![0]!;
    const span = state.spans[1]!, dozer = createDozer(bridge.at, span.from + 1.2, Math.PI / 2);
    state.piers[1]![0].hp = 0;
    run(town, dozer, ROAD_BRIDGE.fall + 0.3);
    expect(state.spans[1]!.phase).toBe('down');
    expect(dozer.x).toBeCloseTo(bridge.at, 6);
    expect(dozer.y).toBeLessThan(state.spans[1]!.from);
    expect(dozer.y).toBeGreaterThan(bridge.from);
    expect(traversalAt(town.surface, dozer.x, dozer.y)).toBe('open');
    expect(dozer.heat).toBeGreaterThan(ROAD_BRIDGE.heat * 0.6);
    expect(dozer.track).toBeGreaterThan(ROAD_BRIDGE.track * 0.6);
    // With the first span gone too, the way out is the bank itself.
    expect(bridgeRescue({ ...state, spans: state.spans.map((s, k) => k < 3 ? { ...s, phase: 'down' as const } : s) }, bridge.from + 2)).toBeLessThan(bridge.from);
    expect(bridgeRescue({ ...state, spans: state.spans.map(s => ({ ...s, phase: 'up' as const })) }, 155)).toBe(155);
  });

  it('breaks a pier head when the dozer grinds along the kerb', () => {
    const town = bridgeSite(), state = town.roadBridges![0]!;
    const dozer = createDozer(bridge.at + state.half - 0.35, bridge.from + 0.6, Math.PI / 2);
    run(town, dozer, 8, 1, () => !bridgeCrossable(state));
    expect(bridgeCrossable(state)).toBe(false);
    expect(state.piers.some(pair => pair.some(head => head.broken))).toBe(true);
  });

  it('cuts only the pavement of the fallen stretch out of the road mesh, and stands while nobody touches it', () => {
    const town = austin(), mesh = town.network.mesh, state = town.roadBridges![0]!;
    const cut = cutRoadMesh(mesh, bridge, state.half + 1.2, 204, 210);
    const corners = (quad: typeof mesh[number]) => quad.poly ?? [];
    const inGap = (x: number, y: number) => Math.abs(x - bridge.at) < 0.5 && y > 204.05 && y < 209.95;
    expect(cut.some(quad => corners(quad).some(point => inGap(point.x, point.y)))).toBe(false);
    // Pavement is left on both sides of the gap, and streets away from the bridge are untouched.
    expect(cut.some(quad => quad.poly?.some(point => Math.abs(point.x - bridge.at) < 3 && Math.abs(point.y - 204) < 1e-6))).toBe(true);
    expect(cut.some(quad => quad.poly?.some(point => Math.abs(point.x - bridge.at) < 3 && Math.abs(point.y - 210) < 1e-6))).toBe(true);
    const far = (quad: typeof mesh[number]) => Math.abs(quad.x - bridge.at) > 12;
    expect(cut.filter(far)).toEqual(mesh.filter(far));
    expect(bridgePoint(bridge, 150, 1)).toEqual({ x: bridge.at + 1, y: 150 });
    // Left alone, the bridge stands, the bats stay put and every tower burns.
    const dozer = parked(town);
    const quiet = run(town, dozer, 2);
    expect(bridgeCrossable(state)).toBe(true);
    expect(quiet.flushed.filter(entry => entry.bat !== undefined)).toEqual([]);
    expect(town.network.mesh).toBe(mesh);
    expect(town.buildings.filter(moonlightLit)).toHaveLength(4);
  });
});

describe('bats', () => {
  it('fly the same swarm every time: up and away east, each on its own line', () => {
    const swarm = Array.from({ length: 40 }, (_, n) => batFromFlush(98, 150, n));
    expect(swarm).toEqual(Array.from({ length: 40 }, (_, n) => batFromFlush(98, 150, n)));
    for (const bat of swarm) {
      expect(bat.bat).toBe(true);
      expect(bat.vx).toBeGreaterThan(0);
      expect(bat.vz).toBeGreaterThan(0);
      expect(bat.life).toBeGreaterThanOrEqual(BAT.life);
    }
    expect(new Set(swarm.map(bat => bat.vy.toFixed(3))).size).toBeGreaterThan(30);
    const bat = swarm[0]!, start = bat.vz;
    for (let i = 0; i < 120; i++) weaveBat(bat, SIM_DT);
    expect(bat.vz).toBeGreaterThan(0);
    expect(Math.abs(bat.vz - BAT.climb)).toBeLessThan(Math.abs(start - BAT.climb) + 1e-9);
  });
});
