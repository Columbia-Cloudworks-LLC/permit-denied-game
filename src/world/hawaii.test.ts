import { afterEach, describe, expect, it } from 'vitest';
import { ParticlePool } from '../fx/particles';
import { SIM_DT } from '../game/constants';
import { aabbOverlap } from '../game/math';
import { floodCommand } from '../render/cityDecor';
import { hazardsOf } from '../sim/fuse';
import { applyGroundDrag, groundDragAt, PLAN_GIMMICK, planFloodAt, type PlanGimmickState } from '../sim/planGimmick';
import { bridgeCrossable } from '../sim/roadBridge';
import { stepWorld } from '../sim/worldSim';
import { applyCellDamage } from '../structure/building';
import { cellPresent, type Building } from '../structure/types';
import { createDozer, type Dozer } from '../vehicle/dozer';
import { ARCHETYPES } from './archetypes';
import { biomeById } from './biomes';
import { evaluateCampaignComposition } from './campaignComposition';
import { getAsset } from './catalog';
import { boxOnPlanFixture, inPlanWoods, planDecor, planFixtures, planSurfaceAt, type CityPlan } from './cityPlan';
import { CITY_PLANS, cityPlanFor, COUNTY_PLANS, metroPlanFor } from './cityPlans';
import { climateById } from './climate';
import { countyAt, countyEnvironment } from './counties';
import './landmarkPack';
import { regionalPlacement } from './regionalCatalog';
import { regionById } from './regions';
import { aabbOverlapsRoad, publicStreetsReachable } from './roads';
import { surfaceAt, traversalAt } from './terrain';
import { validateFeatureLayout, type FieldFeature } from './terrainFeatures';
import { sceneryBudgetIssue, sceneryCounts } from './sceneryBudget';
import { ORCHARD_TREES, PALM_GROVES } from './landforms';
import { createTown, type Town } from './town';
import { missionStreets } from './missionTestTown';
import { heightAt } from './elevation';

const PLANS = COUNTY_PLANS['US-HI']!;
const LEVELS = ['county', 'village', 'township', 'suburb', 'city-borough', 'city-downtown', 'governors-mansion'] as const;

function build(index: number): Town {
  const region = regionById('US-HI')!, county = countyAt('US-HI', index)!, environment = countyEnvironment(region, index);
  return createTown({
    district: 'd30', seed: county.seed, campaign: county.level,
    biome: biomeById(environment.biomeId), climate: climateById(environment.climateId), regional: regionalPlacement(region, index),
  });
}

const towns = new Map<number, Town>();
/** The county as first built: for tests that only read it. */
const shared = (index: number): Town => towns.get(index) ?? (towns.set(index, build(index)), towns.get(index)!);

// Keep the actual island's ground and elevation under the destructible
// sites. Clone these together because the grade and the terrain can alias.
function hazardSite(index: number) {
  const survey = shared(index);
  const town = missionStreets(PLANS[index]!, survey.seed);
  const ground = structuredClone({ surface: survey.surface, terrain: survey.terrain, grade: survey.network.grade });
  town.surface = ground.surface;
  town.terrain = ground.terrain;
  town.network.grade = ground.grade;
  town.biome = survey.biome;
  town.climate = survey.climate;
  return town;
}

/** Let the world run with the dozer parked. Returns the cash paid. */
function wait(town: Town, dozer: Dozer, seconds: number): number {
  const particles = new ParticlePool();
  let cash = 0;
  for (let i = 0; i < Math.round(seconds / SIM_DT); i++) cash += stepWorld(town, dozer, particles, SIM_DT).cash;
  return cash;
}

const parked = (town: Town) => createDozer(town.spawnX, town.spawnY, 0);
const piece = (town: Town, name: string): PlanGimmickState => town.planGimmicks!.find(state => state.def.name === name)!;
const count = (town: Town, assetId: string) => town.props.filter(prop => prop.assetId === assetId && !prop.broken).length;
const footprint = (b: Building) => ({ x: b.x, y: b.y, w: b.w * b.cellSize, d: b.d * b.cellSize });

// A town takes seconds to build and these tests never yield; let the worker report between them.
afterEach(() => new Promise<void>(resolve => setTimeout(resolve, 0)));

describe('Hawaiʻi county plans', () => {
  it('authors all seven counties, with Honolulu as the Downtown city', () => {
    expect(Object.keys(PLANS).map(Number)).toEqual([1, 2, 3, 4, 5, 6, 7]);
    expect(CITY_PLANS['US-HI']).toBe(PLANS[6]);
    for (let index = 1; index <= 7; index++) expect(cityPlanFor('US-HI', index)).toBe(PLANS[index]);
    // Only a Downtown plan plays as a metropolis for the response, and other regions keep one plan.
    expect([1, 2, 3, 4, 5, 6, 7].filter(index => metroPlanFor('US-HI', index))).toEqual([6]);
    expect(cityPlanFor('US-TX', 5)).toBeUndefined();
    expect(cityPlanFor('US-TX', 6)).toBe(CITY_PLANS['US-TX']);
    expect(new Set(Object.values(PLANS).map(plan => plan.id)).size).toBe(7);
  });

  it('keeps every plan prop on dry land inside the map, and names real catalog assets', () => {
    for (const plan of Object.values(PLANS)) {
      const at = planSurfaceAt(plan);
      for (const pin of planFixtures(plan)) {
        expect(() => getAsset(pin.assetId)).not.toThrow();
        expect(at(pin.x, pin.y), `${plan.id} ${pin.assetId} at ${pin.x},${pin.y}`).not.toBe('water');
        expect(boxOnPlanFixture(plan, { x: pin.x - 1, y: pin.y - 1, w: 2, d: 2 })).toBe(true);
      }
      expect(planDecor(plan)!.props).toBe(plan.props);
    }
  });
});

describe.each([1, 2, 3, 4, 5, 6, 7])('Hawaiʻi county %i', index => {
  const plan: CityPlan = PLANS[index]!, county = countyAt('US-HI', index)!;

  it('is named for its place and plays its own campaign level on the tropical island biome', () => {
    expect(county.name).toBe(plan.name);
    expect(county.level.id).toBe(LEVELS[index - 1]);
    expect(county.level.landmark.buildingId).toBe(plan.landmarks[0]!.buildingId);
    expect(county.level.generation.buildingCount).toBe(plan.fillCount + 1);
    expect(county.level.dollarTarget).toBe(plan.dollarTarget);
    const environment = countyEnvironment(regionById('US-HI')!, index);
    expect(environment).toEqual({ biomeId: 'tropical-island', climateId: 'tropical-island' });
    const town = shared(index);
    expect(town.climate.allowsSnow).toBe(false);
    expect(town.frozen).toBe(false);
    expect(town.groundCondition).toBe('clear');
  });

  it('stands every landmark where the plan pins it and fills the rest', () => {
    const town = shared(index);
    expect(town.diagnostic.issues).toEqual([]);
    for (const [k, pin] of plan.landmarks.entries()) {
      const building = town.buildings.find(entry => entry.archetypeId === pin.buildingId && Math.abs(entry.x - pin.x) < 1e-3 && Math.abs(entry.y - pin.y) < 1e-3);
      expect(building, pin.buildingId).toBeDefined();
      expect(!!building!.campaignLandmark).toBe(k === 0);
      if (k > 0) expect(building!.regionalSignature).toBe(pin.label);
    }
    expect(town.buildings).toHaveLength(plan.fillCount + plan.landmarks.length + 1);
    expect(town.buildings.filter(building => building.campaignLandmark)).toHaveLength(1);
    expect(town.buildings.filter(building => building.commandHq)).toHaveLength(1);
    if (county.level.composition) expect(evaluateCampaignComposition(town.buildings, county.level, ARCHETYPES).issues).toEqual([]);
  });

  it('keeps buildings on dry land, off the streets, out of the parks and clear of each other', () => {
    const town = shared(index);
    for (const building of town.buildings) {
      const { x, y, w, d } = footprint(building);
      for (const [px, py] of [[x, y], [x + w, y], [x, y + d], [x + w, y + d], [x + w / 2, y + d / 2]] as const) {
        expect(surfaceAt(town.surface, px, py), `${building.archetypeId} at ${px},${py}`).not.toBe('water');
      }
      expect(aabbOverlapsRoad(town.network, x, y, w, d), `${building.archetypeId} on a street`).toBe(false);
      expect(plan.parks.some(park => aabbOverlap(x, y, w, d, park.x, park.y, park.w, park.d)), `${building.archetypeId} in a park`).toBe(false);
      expect(boxOnPlanFixture(plan, { x, y, w, d }, 0), `${building.archetypeId} on a plan prop`).toBe(false);
      for (const other of town.buildings) {
        if (other === building) continue;
        const o = footprint(other);
        expect(aabbOverlap(x, y, w, d, o.x, o.y, o.w, o.d), `${building.archetypeId} overlaps ${other.archetypeId}`).toBe(false);
      }
    }
  });

  it('spawns the dozer on open ground with every street reachable, among island flora', () => {
    const town = shared(index);
    expect(traversalAt(town.surface, town.spawnX, town.spawnY)).toBe('open');
    expect(publicStreetsReachable(town.network, town.spawnX, town.spawnY)).toBe(true);
    expect(count(town, 'coconut-palm')).toBeGreaterThan(120);
    expect(town.props.some(prop => ['hibiscus', 'plumeria', 'ti-plant', 'naupaka'].includes(prop.assetId))).toBe(true);
    for (const pin of planFixtures(plan)) expect(town.props.some(prop => prop.assetId === pin.assetId && Math.abs(prop.x + prop.w / 2 - pin.x) < 1e-6 && Math.abs(prop.y + prop.d / 2 - pin.y) < 1e-6), `${pin.assetId} at ${pin.x},${pin.y}`).toBe(true);
    expect(town.planGimmicks).toHaveLength(plan.gimmicks!.length);
    expect(town.planGimmicks!.every(state => !state.fired && state.level === 0)).toBe(true);
  });

  it('fits the island survey while preserving shore, approach and flood datums', () => {
    const t = shared(index), f = t.network.grade!;
    expect(f).toBe(t.terrain);
    expect(f.stone).toBeDefined();
    expect(t.buildings.every(b => b.x >= 0 && b.y >= 0 &&
      b.x + b.w * b.cellSize <= plan.width && b.y + b.d * b.cellSize <= plan.depth)).toBe(true);
    expect(f.high - f.low).toBeGreaterThan(2);
    let rise = 0, error = 0, wet = 0;
    for (let k = f.cols + 1; k < f.height.length; k++) if (k % f.cols)
      rise = Math.max(rise, f.height[k] - f.height[k - f.cols - 1]);
    for (const b of t.buildings) {
      for (const x of [b.x, b.x + b.w * b.cellSize]) for (const y of [b.y, b.y + b.d * b.cellSize])
        error = Math.max(error, Math.abs(heightAt(f,x,y) - b.elev));
    }
    for (const p of t.props) error = Math.max(error, Math.abs(heightAt(f,p.x+p.w/2,p.y+p.d/2) - p.elev));
    for (const { flood } of plan.gimmicks!) {
      if (!flood) continue;
      for (let y = flood.y; y <= flood.y + flood.d; y++) for (let x = flood.x; x <= flood.x + flood.w; x++)
        wet = Math.max(wet, Math.abs(heightAt(f,x,y)));
    }
    expect(rise).toBeLessThan(22/14);
    expect(error).toBeLessThan(.00001);
    expect(wet).toBeLessThan(.00001);
    expect(sceneryBudgetIssue(t,county.level.generation.dressingBudget)).toBeUndefined();
  });

  it('builds the same county every time', () => {
    const key = (town: Town) => [...town.buildings.map(b => `${b.archetypeId}@${b.x.toFixed(2)},${b.y.toFixed(2)}`), ...town.props.map(p => `${p.assetId}@${p.x.toFixed(2)},${p.y.toFixed(2)}`)];
    expect(key(build(index))).toEqual(key(shared(index)));
  });
});

describe('Hawaiʻi jungle', () => {
  const wooded = (town: Town, x: number, y: number) => ['forest-core', 'forest-floor'].includes(surfaceAt(town.surface, x, y));
  const cells = (town: Town) => {
    let n = 0;
    for (let y = 0.5; y < town.surface.rows; y++) for (let x = 0.5; x < town.surface.cols; x++) if (wooded(town, x, y)) n++;
    return n;
  };

  it('keeps every stand of woods on the map and off the plan\'s own props and set pieces', () => {
    for (const plan of Object.values(PLANS)) {
      expect(plan.woods?.length, plan.id).toBeGreaterThan(0);
      for (const wood of plan.woods!) {
        expect(wood.x >= 0 && wood.y >= 0 && wood.x + wood.w <= plan.width && wood.y + wood.d <= plan.depth, `${plan.id} ${wood.name}`).toBe(true);
        expect([wood.x, wood.y, wood.w, wood.d].every(Number.isInteger), `${plan.id} ${wood.name}`).toBe(true);
      }
      const points = [
        ...planFixtures(plan).map(pin => [pin.x, pin.y] as const),
        ...(plan.gimmicks ?? []).flatMap(gimmick => [...(gimmick.boulders ?? []), ...(gimmick.fires ?? [])]),
      ];
      for (const [x, y] of points) expect(inPlanWoods(plan, x, y), `${plan.id} at ${x},${y}`).toBe(false);
      for (const gimmick of plan.gimmicks ?? []) {
        const flood = gimmick.flood;
        if (flood) expect(plan.woods!.some(wood => aabbOverlap(flood.x, flood.y, flood.w, flood.d, wood.x, wood.y, wood.w, wood.d)), `${plan.id} ${gimmick.name}`).toBe(false);
      }
    }
  });

  it('covers the walls of Hanalei Valley in jungle the dozer cannot push through', () => {
    const town = shared(1);
    expect(cells(town)).toBeGreaterThan(1500);
    // Under Hīhīmanu pali, and at the foot of Nāmolokama.
    expect(surfaceAt(town.surface, 180.5, 100.5)).toBe('forest-core');
    expect(traversalAt(town.surface, 180.5, 100.5)).toBe('forest-core');
    expect(surfaceAt(town.surface, 60.5, 166.5)).toBe('forest-core');
    // The pali stay rock, the loʻi stay water and the valley floor stays open.
    expect(surfaceAt(town.surface, 192.5, 100.5)).toBe('rock');
    expect(surfaceAt(town.surface, 40.5, 135.5)).toBe('water');
    expect(wooded(town, 60.5, 100.5)).toBe(false);
  });

  it.each([1, 2, 3, 4, 5, 6, 7])('county %i keeps its jungle off the streets, lots, buildings and spawn', index => {
    const town = shared(index);
    expect(cells(town)).toBeGreaterThan(60);
    expect(validateFeatureLayout(town.features, town.network, town.buildings, town.spawnX, town.spawnY, town.roadSpawnX, town.roadSpawnY, town.surface, town.lots).filter(issue => issue.includes('forest'))).toEqual([]);
    for (const prop of town.props) expect(traversalAt(town.surface, prop.x + prop.w / 2, prop.y + prop.d / 2), `${prop.assetId} at ${prop.x},${prop.y}`).not.toBe('forest-core');
  });
});

describe('Hanalei Valley', () => {
  it('turns Loʻi Lane to mud when a dike gate goes, and the mud drags on the dozer', () => {
    const town = hazardSite(1), west = piece(town, 'West loʻi dikes'), lane = { x: 40, y: 120 };
    expect(groundDragAt(town, lane.x, lane.y)).toBe(0);
    expect(floodCommand(west, 0)).toBeUndefined();
    west.triggers[0]!.broken = true;
    const cash = wait(town, parked(town), PLAN_GIMMICK.rise + 0.2);
    expect(cash).toBeGreaterThanOrEqual(PLAN_GIMMICK.bonus);
    expect(west.fired).toBe(true);
    expect(west.level).toBe(1);
    expect(planFloodAt(town, lane.x, lane.y)).toEqual({ fluid: 'mud', level: 1 });
    expect(groundDragAt(town, lane.x, lane.y)).toBeCloseTo(PLAN_GIMMICK.drag.mud);
    expect(floodCommand(west, 0)).toBeDefined();
    // The east terraces are still holding.
    expect(piece(town, 'East loʻi dike').fired).toBe(false);
    expect(groundDragAt(town, 90, 120)).toBe(0);
    const dozer = createDozer(lane.x, lane.y, 0);
    dozer.vx = 4;
    applyGroundDrag(town, dozer, 0.5);
    expect(dozer.vx).toBeCloseTo(4 * Math.exp(-PLAN_GIMMICK.drag.mud * 0.5));
    // It fires once.
    expect(wait(town, parked(town), 1)).toBe(0);
  });

  it('cuts the valley crossing when a pier of the Hanalei Bridge is broken', () => {
    const town = build(1), bridge = town.roadBridges![0]!;
    expect(bridge.bridge.name).toBe('Hanalei Bridge');
    expect(bridgeCrossable(bridge)).toBe(true);
    bridge.piers[0]![0].broken = true;
    wait(town, parked(town), 2);
    expect(bridgeCrossable(bridge)).toBe(false);
    expect(surfaceAt(town.surface, 123, 60)).toBe('water');
  });
});

describe('Kalapana', () => {
  it('vents steam and drops basalt across the coast road when a lava crust is broken', () => {
    const town = hazardSite(2), fissure = piece(town, 'Coast road fissure');
    const before = count(town, PLAN_GIMMICK.boulder), fires = hazardsOf(town).pools.length;
    expect(fissure.triggers[0]!.assetId).toBe('lava-crust');
    const dozer = createDozer(60, 88.6, 0);
    fissure.triggers[0]!.broken = true;
    wait(town, dozer, SIM_DT);
    expect(fissure.fired).toBe(true);
    expect(count(town, PLAN_GIMMICK.boulder)).toBe(before + 3);
    for (const p of town.props.filter(p => p.assetId === PLAN_GIMMICK.boulder))
      expect(p.elev).toBeCloseTo(heightAt(town.network.grade!, p.x + p.w/2, p.y + p.d/2));
    for (const [x, y] of fissure.def.boulders!) expect(aabbOverlapsRoad(town.network, x - 0.5, y - 0.5, 1, 1)).toBe(true);
    expect(hazardsOf(town).pools.length).toBeGreaterThan(fires);
    // The dozer was on top of the vent.
    expect(dozer.heat).toBeGreaterThanOrEqual(PLAN_GIMMICK.heat);
  });

  it('drops a crag\'s rock without steam, and lays the lava field as drivable basalt', () => {
    const town = hazardSite(2), crag = piece(town, 'Hākuma bluff'), dozer = createDozer(100, 80, 0);
    crag.triggers[0]!.broken = true;
    wait(town, dozer, SIM_DT);
    expect(count(town, PLAN_GIMMICK.boulder)).toBe(3);
    expect(dozer.heat).toBeLessThan(PLAN_GIMMICK.heat);
    expect(surfaceAt(town.surface, 176, 40)).toBe('talus');
    expect(traversalAt(town.surface, 176, 40)).toBe('open');
    expect(surfaceAt(town.surface, 28, 107)).toBe('rock');
  });
});

describe('Kahului Harbor & Puʻunēnē Mill', () => {
  it('stands the mill, its stack, the fuel farm, the cranes and the cane train', () => {
    const town = shared(3), stack = town.buildings.find(entry => entry.archetypeId === 'mill-smokestack')!;
    expect(stack.monument!.definition.figure).toBe('smokestack');
    expect(stack.monument!.definition.fall).toBe('topple');
    expect(stack.monument!.definition.crush).toBeGreaterThan(0);
    expect(getAsset('harbor-fuel-tank').destruction).toBe('explosive');
    expect(count(town, 'harbor-fuel-tank')).toBe(3);
    expect(count(town, 'pier-crane')).toBe(4);
    expect(town.vehicles.filter(vehicle => vehicle.rail).length).toBe(7);
  });

  it('slicks the yard and the street beside it with molasses when a tank is ruptured', () => {
    const town = build(3), tank = piece(town, 'North molasses tank');
    tank.triggers[0]!.broken = true;
    wait(town, parked(town), PLAN_GIMMICK.rise + 0.2);
    expect(planFloodAt(town, 140, 124)).toEqual({ fluid: 'molasses', level: 1 });
    expect(PLAN_GIMMICK.drag.molasses).toBeGreaterThan(PLAN_GIMMICK.drag.mud);
    // A response unit in the slick is slowed like the dozer.
    const dozer = parked(town), unit = town.vehicles.find(vehicle => vehicle.rail)!;
    const car = { ...unit, rail: undefined, afloat: undefined, sleeping: false, x: 140, y: 124, vx: 6, vy: 0 };
    town.vehicles.push(car);
    applyGroundDrag(town, dozer, 0.25);
    expect(car.vx).toBeCloseTo(6 * Math.exp(-PLAN_GIMMICK.drag.molasses * 0.25));
  });
});

describe('Kailua & Lanikai', () => {
  it('drags on anything in the deep beach sand, and not on the pavement or the lawns', () => {
    const town = shared(4);
    expect(town.biome.softSand).toBeGreaterThan(0);
    expect(surfaceAt(town.surface, 144, 20)).toBe('sand');
    expect(groundDragAt(town, 144, 20)).toBeCloseTo(PLAN_GIMMICK.sand * town.biome.softSand!);
    expect(groundDragAt(town, 130, 20)).toBe(0);
    expect(groundDragAt(town, 66, 90)).toBe(0);
    // The islets stand offshore.
    expect(surfaceAt(town.surface, 180, 100)).not.toBe('water');
    expect(surfaceAt(town.surface, 166, 100)).toBe('water');
  });

  it('scatters burning torches when a beach pavilion comes down', () => {
    const town = hazardSite(4), torches = piece(town, 'Pavilion torches 1'), fires = hazardsOf(town).pools.length;
    expect(torches.building!.archetypeId).toBe('beach-pavilion');
    expect(getAsset('tiki-torch').torch).toBeGreaterThan(0);
    wait(town, parked(town), 0.2);
    expect(torches.fired).toBe(false);
    torches.building!.fullyDown = true;
    wait(town, parked(town), SIM_DT);
    expect(torches.fired).toBe(true);
    expect(hazardsOf(town).pools.length).toBe(fires + torches.def.fires!.length);
    expect(piece(town, 'Pavilion torches 2').fired).toBe(false);
  });
});

describe('Waikīkī & Diamond Head', () => {
  it('washes the Ala Wai across the boulevard when the canal wall is breached', () => {
    const town = hazardSite(5), wall = piece(town, 'Ala Wai canal wall');
    expect(surfaceAt(town.surface, 80, 32)).toBe('water');
    expect(wall.triggers.every(prop => prop.assetId === 'canal-wall')).toBe(true);
    wall.triggers[2]!.broken = true;
    wait(town, parked(town), PLAN_GIMMICK.rise + 0.2);
    expect(planFloodAt(town, 90, 44)).toEqual({ fluid: 'water', level: 1 });
    expect(groundDragAt(town, 90, 44)).toBeCloseTo(PLAN_GIMMICK.drag.water);
    expect(groundDragAt(town, 90, 70)).toBe(0);
  });

  it('sends scree onto Monsarrat Avenue when the crater-rim station comes down', () => {
    const town = hazardSite(5), scree = piece(town, 'Crater-rim scree');
    expect(scree.building!.archetypeId).toBe('crater-rim-bunker');
    expect(surfaceAt(town.surface, 171, 100)).toBe('rock');
    scree.building!.fullyDown = true;
    wait(town, parked(town), SIM_DT);
    expect(count(town, PLAN_GIMMICK.boulder)).toBe(scree.def.boulders!.length);
  });
});

describe('Honolulu', () => {
  it('stands Aloha Tower on its pier as a clock tower that topples', () => {
    const town = shared(6), tower = town.buildings.find(entry => entry.archetypeId === 'aloha-tower')!;
    expect(tower.campaignLandmark).toBe(true);
    expect(tower.monument!.definition.figure).toBe('clock-tower');
    expect(tower.monument!.definition.fall).toBe('topple');
    expect(town.monorails).toHaveLength(1);
  });

  it('casts the barge loose up the slip into the seawall when a mooring is knocked out', () => {
    const town = build(6), moorings = piece(town, 'Barge moorings');
    const barge = town.vehicles.find(vehicle => vehicle.afloat)!, seat = barge.afloat!, dozer = parked(town);
    wait(town, dozer, 0.5);
    expect(seat.moored).toBe(true);
    moorings.triggers[0]!.broken = true;
    wait(town, dozer, SIM_DT);
    expect(seat.moored).toBe(false);
    expect(barge.vy).toBeLessThan(0);
    let struck = false;
    const particles = new ParticlePool();
    for (let i = 0; i < 12 / SIM_DT; i++) {
      stepWorld(town, dozer, particles, SIM_DT);
      struck ||= !!seat.splash;
      expect(traversalAt(town.surface, barge.x, barge.y)).toBe('water');
    }
    expect(struck).toBe(true);
    expect(barge.y).toBeLessThan(seat.y - 2);
  });
});

describe('Washington Place & ʻIolani Palace', () => {
  it('floods the Capitol mall from a reflecting pool, slowing whatever crosses it', () => {
    const town = hazardSite(7), pool = piece(town, 'West reflecting pool');
    expect(surfaceAt(town.surface, 65, 66)).toBe('water');
    pool.triggers[1]!.broken = true;
    wait(town, parked(town), PLAN_GIMMICK.rise + 0.2);
    expect(planFloodAt(town, 70, 88)).toEqual({ fluid: 'water', level: 1 });
    expect(groundDragAt(town, 100, 88)).toBe(0);
  });

  it('brings Washington Place\'s roof down when its lanai columns are knocked out', () => {
    const town = build(7), house = town.buildings.find(entry => entry.archetypeId === 'washington-place')!;
    expect(house.campaignLandmark).toBe(true);
    expect(house.roofs.length).toBeGreaterThan(0);
    const particles = new ParticlePool();
    const bearing = new Set(house.roofs.flatMap(roof => roof.support.map(at => `${at.gx},${at.gy}`)));
    for (const cell of house.cells) {
      if (cell.floor !== 0 || !bearing.has(`${cell.gx},${cell.gy}`)) continue;
      for (let hit = 0; hit < 60 && cellPresent(cell); hit++) applyCellDamage(house, cell, 400, 0, 1, particles, []);
    }
    wait(town, parked(town), 8);
    expect(house.roofs.every(roof => roof.state !== 'intact')).toBe(true);
  });
});

describe('island farms', () => {
  const fieldsOf = (town: Town) => town.features.filter((feature): feature is FieldFeature => feature.kind === 'field');
  const inBox = (box: { x: number; y: number; w: number; d: number }, x: number, y: number) => x >= box.x && x <= box.x + box.w && y >= box.y && y <= box.y + box.d;
  const treesIn = (town: Town, farm: { x: number; y: number; w: number; d: number; orchard?: string }) =>
    town.props.filter(prop => prop.assetId === farm.orchard && inBox(farm, prop.x + prop.w / 2, prop.y + prop.d / 2)).map(prop => ({ x: prop.x + prop.w / 2, y: prop.y + prop.d / 2 }));

  it('draws every farm block on open ground, clear of the parks, the woods, the bluffs and the plan\'s own props', () => {
    for (const plan of Object.values(PLANS)) {
      const at = planSurfaceAt(plan);
      for (const farm of plan.farms ?? []) {
        expect(!!farm.crop !== !!farm.orchard, farm.name).toBe(true);
        if (farm.orchard) expect(() => getAsset(farm.orchard!)).not.toThrow();
        for (const [x, y] of [[farm.x, farm.y], [farm.x + farm.w, farm.y], [farm.x, farm.y + farm.d], [farm.x + farm.w, farm.y + farm.d], [farm.x + farm.w / 2, farm.y + farm.d / 2]] as const) {
          expect(['water', 'rock', 'talus', 'forest-core', 'forest-floor', 'sand'], `${farm.name} at ${x},${y}`).not.toContain(at(x, y));
          expect(inPlanWoods(plan, x, y), farm.name).toBe(false);
        }
        expect(plan.parks.some(park => aabbOverlap(farm.x, farm.y, farm.w, farm.d, park.x, park.y, park.w, park.d)), farm.name).toBe(false);
        expect(boxOnPlanFixture(plan, farm), farm.name).toBe(false);
        for (const other of plan.farms!) if (other !== farm) expect(aabbOverlap(farm.x - 2, farm.y - 2, farm.w + 4, farm.d + 4, other.x, other.y, other.w, other.d), `${farm.name} and ${other.name}`).toBe(false);
      }
    }
  });

  it.each([1, 2, 3])('grows what county %i\'s plan says, where it says', index => {
    const town = shared(index), plan = PLANS[index]!;
    expect(plan.farms!.length).toBeGreaterThan(0);
    for (const farm of plan.farms!) {
      if (farm.crop) {
        const field = fieldsOf(town).find(entry => inBox(farm, entry.x + entry.w / 2, entry.y + entry.d / 2));
        expect(field, farm.name).toBeDefined();
        expect(field!.crop).toBe(farm.crop);
        expect(field!.value).toBeGreaterThan(0);
        expect(['short', 'mature']).toContain(field!.state);
        continue;
      }
      const trees = treesIn(town, farm);
      expect(trees.length, farm.name).toBeGreaterThanOrEqual(12);
      // Rows of one kind: every tree is dead in line with its neighbours, and stands on bare orchard soil off the streets.
      const rows = new Set(trees.map(tree => (farm.w >= farm.d ? tree.y : tree.x).toFixed(3)));
      expect(rows.size, farm.name).toBeGreaterThanOrEqual(3);
      expect(rows.size, farm.name).toBeLessThanOrEqual(trees.length / 3);
      for (const tree of trees) {
        expect(surfaceAt(town.surface, tree.x, tree.y), farm.name).toBe('dirt');
        expect(aabbOverlapsRoad(town.network, tree.x - 0.3, tree.y - 0.3, 0.6, 0.6), farm.name).toBe(false);
        for (const building of town.buildings) {
          const b = footprint(building);
          expect(inBox(b, tree.x, tree.y), `${farm.name} tree in ${building.archetypeId}`).toBe(false);
        }
        expect(town.lots.some(lot => inBox(lot, tree.x, tree.y)), farm.name).toBe(false);
      }
    }
    // Nothing temperate grows on the island.
    for (const field of fieldsOf(town)) expect(['pineapple', 'sugarcane', 'taro']).toContain(field.crop);
  });

  it('farms Hanalei Valley and Kalapana with tropical crops and fruit', () => {
    const hanalei = shared(1), kalapana = shared(2);
    expect(fieldsOf(hanalei).map(field => field.crop).sort()).toEqual(['pineapple', 'taro']);
    for (const id of ['banana-plant', 'coffee-shrub', 'mango-tree']) expect(count(hanalei, id), id).toBeGreaterThanOrEqual(12);
    expect(fieldsOf(kalapana).map(field => field.crop)).toEqual(['sugarcane']);
    for (const id of ['papaya-tree', 'macadamia-tree']) expect(count(kalapana, id), id).toBeGreaterThanOrEqual(12);
    // Banana rows run the long way down the patch at the banana's own spacing.
    const patch = PLANS[1]!.farms!.find(farm => farm.orchard === 'banana-plant')!;
    const row = treesIn(hanalei, patch).filter((tree, _, all) => tree.y === all[0]!.y).map(tree => tree.x).sort((a, b) => a - b);
    expect(row.length).toBeGreaterThanOrEqual(6);
    for (let k = 1; k < row.length; k++) expect(row[k]! - row[k - 1]!).toBeCloseTo(2.2);
  });

  it('charges only planned tree species inside a bounded orchard to that planting', () => {
    const town = shared(1);
    const totals = sceneryCounts(town);
    // This seed has three authored orchards. They must not consume the
    // allowance for other scenery when terrain queries are indexed.
    expect(town.props).toHaveLength(483);
    expect(totals.trees).toHaveLength(3);
    expect(totals.trees.every(n => n > 0 && n <= ORCHARD_TREES.authored)).toBe(true);
    expect(totals.grove + totals.orchard + totals.dressing).toBe(town.props.length);
    expect(sceneryBudgetIssue(town, countyAt('US-HI', 1)!.level.generation.dressingBudget)).toBeUndefined();
    expect(sceneryBudgetIssue(town, totals.dressing - 1)).toMatch(/dressing assets/);

    const tree = town.props.find(p => p.assetId === 'banana-plant')!;
    const probe = { ...town, props: [tree] };
    expect(sceneryBudgetIssue(probe, 0)).toBeUndefined();
    expect(sceneryBudgetIssue({ ...probe, cityDecor: undefined }, 0)).toMatch(/dressing assets/);
    expect(sceneryBudgetIssue({ ...probe, props: [{ ...tree, x: town.minX }] }, 0)).toMatch(/dressing assets/);
    expect(sceneryBudgetIssue({ ...probe, props: [{ ...tree, assetId: 'coffee-shrub' }] }, 0)).toMatch(/dressing assets/);
    expect(sceneryBudgetIssue({ ...probe, props: Array(ORCHARD_TREES.authored + 1).fill(tree) }, 170)).toMatch(/orchard block/);
    const palm = town.props.find(p => p.assetId === 'coconut-palm')!;
    expect(sceneryBudgetIssue({ ...probe, props: Array(PALM_GROVES.cap + 1).fill(palm) }, 0)).toMatch(/dressing assets/);
  });

  it('pays for mowing a pineapple field like any other', () => {
    const town = build(1), field = fieldsOf(town).find(entry => entry.crop === 'pineapple')!;
    const dozer = createDozer(field.x + field.w / 2, field.y + field.d / 2, 0);
    dozer.bladeDown = true;
    const particles = new ParticlePool();
    for (let i = 0; i < 20; i++) stepWorld(town, dozer, particles, SIM_DT);
    expect(field.churn.some(mark => mark > 0)).toBe(true);
    expect(field.paid).toBeGreaterThan(0);
    expect(particles.items.some(p => p.alive && p.kind === 'crop')).toBe(true);
  });
});
