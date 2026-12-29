import { ArcadeRun } from '../game/arcade';
import { LosAngelesMission } from '../game/losAngelesMission';
import { MapObjectives } from '../game/objectives';
import { addDebrisBody } from '../sim/debris';
import { heightAt } from './elevation';
import { createVehicle } from '../vehicle/runtime';
import { deckBelow, roadSurfaceAt, samplePolyline, projectPointToPolyline, validateRoadNetwork } from './roads';
import { createTraffic, trafficConfigFor, lanePoints } from '../vehicle/traffic';
import { Graphics } from 'pixi.js';
import { worldToScreen } from './iso';
import { onGround } from '../render/groundProjection';
import { paintStreetSurface, pavement, rampMouth } from '../render/streetSurface';
import { DrawCache } from '../render/drawCache';
import { tapeAlpha } from '../render/losAngelesPerimeter';
import { expect, it } from 'vitest';
import { ParticlePool } from '../fx/particles';
import { SIM_DT } from '../game/constants';
import { stepWorld } from '../sim/worldSim';
import { bladeClearance, bladePoints, createDozer, stepDozer } from '../vehicle/dozer';
import { validateTown } from './districts';
import { biomeById } from './biomes';
import { climateById } from './climate';
import { countyAt, countyEnvironment } from './counties';
import { regionalPlacement } from './regionalCatalog';
import { regionById } from './regions';
import { studies } from './terrainStudies';
import { createTown } from './town';
import { missionStreets } from './missionTestTown';
import { LOS_ANGELES } from './cityPlans/losAngeles';

// The development study and actual county have different seeds, towers,
// traffic, props, grading, and campaign levels. Exercise the dispatched map.
function losAngeles() {
  const region = regionById('US-CA')!,
    county = countyAt(region.id, 6)!;
  const e = countyEnvironment(region, 6);
  return createTown({
    district: 'd30',
    seed: county.seed,
    campaign: county.level,
    biome: biomeById(e.biomeId),
    climate: climateById(e.climateId),
    regional: regionalPlacement(region, 6),
  });
}

// Share only the two read-only inspections of the complete dispatched map.
let survey: ReturnType<typeof losAngeles> | undefined;
const inspectCity = () => survey ??= losAngeles();

// The deck scenarios alter spans, vehicles and railings. Rebuild the
// authored road system and its real fitted terrain for each impact.
function interchange() {
  const town = missionStreets(LOS_ANGELES, countyAt('US-CA', 6)!.seed);
  LOS_ANGELES.fitTerrain!(town);
  return town;
}

it('still climbs from the Hollywood studio block to the mast in the authored county', () => {
  const town = losAngeles();
  const fx = new ParticlePool(),
    d = createDozer(town.spawnX, town.spawnY, town.spawnHeading);
  const mast = town.props.find((p) => p.ridgePanel === 'mast')!;
  const summitHeight = mast.elev;
  const approach = [
    [77, 88],
    [78.5, 79],
    [80, 70.4],
    [75, 61.6],
  ];
  const route = [...approach, ...studies.hollywood.trail!];
  let next = 0;
  for (let i = 0; i < 30 / SIM_DT && next < route.length; i++) {
    const [x, y] = route[next];
    const paved = next < approach.length;
    if (Math.hypot(x - d.x, y - d.y) < (paved ? 3.4 : next < 6 ? 1.9 : 1.28)) {
      next++;
      continue;
    }
    const diff = Math.atan2(y - d.y, x - d.x) - d.heading;
    const turn = Math.atan2(Math.sin(diff), Math.cos(diff));
    const steer = Math.max(-1, Math.min(1, turn * 2.45));
    const throttle = (paved ? 0.77 : 0.86) * Math.max(0.17, 1 - Math.abs(turn) * 0.57);
    stepDozer(d, { throttle, steer, blade: !paved }, SIM_DT);
    stepWorld(town, d, fx, SIM_DT);
  }
  expect(next).toBe(route.length);
  expect(summitHeight).toBeGreaterThan(20);
  expect(Math.abs(d.elev! - summitHeight)).toBeLessThan(1.5);
}, 30000);

it('keeps the skyline, road graph and all physical objects within the LA survey', () => {
  const town = inspectCity();
  const { network, buildings, pile, minX, minY, maxX, maxY } = town;
  expect(town.perimeter).toBeDefined();
  expect(validateTown(town).issues).toEqual([]);
  expect([minX, minY, maxX, maxY]).toEqual([0, 0, 228, 226]);
  expect([pile.ox, pile.oy, pile.cols * pile.cell, pile.rows * pile.cell]).toEqual([0, 0, maxX, maxY]);
  for (const name of ['bunker-hill-tower', 'wilshire-sail', 'spring-city-hall', 'grand-concert-hall']) {
    const b = buildings.filter((b) => b.archetypeId === name);
    expect(b).toHaveLength(1);
    expect(b[0].cityLandmark).toBeTruthy();
    expect(b[0].cells.length).toBeGreaterThan(0);
  }
  const inside = ({ x, y }: { x: number; y: number }, w = 0, d = 0) =>
    x >= minX && y >= minY && x + w <= maxX && y + d <= maxY;
  expect(buildings.every((b) => inside(b, b.w * b.cellSize, b.d * b.cellSize))).toBe(true);
  expect(town.props.every((p) => inside(p, p.w, p.d))).toBe(true);
  expect(town.vehicles.every((v) => inside(v))).toBe(true);
  expect(network.segments.every((s) => s.points.every((p) => inside(p)))).toBe(true);
  expect(network.lanes.every((l) => lanePoints(network, l.id).every((p) => inside(p)))).toBe(true);
  const fragment = addDebrisBody(town, { x: -0.1, y: maxY, w: 1.2, d: 1.6, material: 'wood', layer: 'fragment' });
  expect([fragment.x, fragment.y]).toEqual([1, maxY - 1]);
  const cache = new DrawCache();
  const commands = (y: number, t: number) => town.placeDecor!(town, { x: 44, y }, t).map((piece) => piece.cmd);
  const first = commands(185, 0);
  expect(first.length).toBeGreaterThan(0);
  cache.draw(first);
  expect(cache.rebuilt).toBe(first.length);
  cache.draw(commands(198, 1));
  expect(cache.rebuilt).toBe(0);
  cache.clear();
  const decks = network.segments.filter((s) => s.layer > 0);
  const ramps = decks.filter((s) => s.width < 5);
  expect(decks).toHaveLength(9);
  expect(ramps).toHaveLength(5);
  expect(
    validateRoadNetwork(network).issues.filter((issue) => decks.some((s) => issue.detail.split(' ').includes(s.id))),
  ).toEqual([]);
  const centre = network.nodes.filter((n) => n.x === 44 && n.y === 198);
  expect(centre).toHaveLength(2);
  expect(Math.abs(centre[0].elev - centre[1].elev)).toBeGreaterThan(3);
  const [upper] = ramps.filter((s) => s.layer === 2);
  const returnLeg = upper.points.find((p) => p.x > 54 && Math.abs(p.y - 198) < 0.4)!;
  const crossing = decks.find((s) => s.width > 5 && projectPointToPolyline(s.points, returnLeg.x, 198).dist < 0.1)!;
  expect(returnLeg.elev - projectPointToPolyline(crossing.points, returnLeg.x, 198).elev).toBeGreaterThan(2.4);
  const idx = new Map(network.lanes.map((l) => [l.id, l]));
  for (const s of decks)
    for (const id of s.laneIds) {
      const next = idx.get(id)!.next.map((i) => idx.get(i)!.segmentId);
      expect(next.some((other) => other !== s.id)).toBe(true);
      if (s.width > 5 && s.roadClass === 'highway') {
        // Neither direction can turn onto the road underneath by crossing in plan.
        expect(next.every((other) => network.segments.find((o) => o.id === other)!.layer > 0)).toBe(true);
      }
    }
  for (const ramp of ramps)
    for (const id of [ramp.startId, ramp.endId]) {
      expect(network.nodes.find((n) => n.id === id)?.segmentIds.length).toBeGreaterThanOrEqual(3);
    }
}, 30000);

it('stops the swept blade inside each edge and illuminates only nearby tape', () => {
  const town = losAngeles(),
    fx = new ParticlePool(),
    g = new Graphics();
  const field = town.network.grade!;
  const vehicle = town.vehicles.find((v) => v.definitionId === 'car')!;
  const panel = vehicle.parts.at(-1)!;
  Object.assign(panel, { detached: true, x: 44, y: 225.95, vy: 9, z: 1, sleeping: false });
  const draw = (x: number, y: number, inset: number) => {
    town.perimeter!.tape(g.clear(), field, x, y, inset);
    return g.context.instructions.length;
  };
  expect([0, 17, 34, 60].map(tapeAlpha)).toEqual([0.6, 0.3, 0, 0]);
  for (const [x, y, h] of [
    [0, 115, Math.PI],
    [228, 140, 0],
    [77, 0, -Math.PI / 2],
    [44, 226, Math.PI / 2],
  ]) {
    const dozer = createDozer(x, y, h);
    dozer.bladeWidthMul = 1.45;
    dozer.bladeDown = true;
    stepWorld(town, dozer, fx, SIM_DT);
    const inset = bladeClearance(dozer);
    expect(Math.min(dozer.x, dozer.y, town.maxX - dozer.x, town.maxY - dozer.y)).toBeCloseTo(inset);
    for (let i = 0; i < 16; i++) {
      dozer.heading = (i * Math.PI) / 8;
      expect(bladePoints(dozer).every((p) => p.x >= 0 && p.y >= 0 && p.x <= town.maxX && p.y <= town.maxY)).toBe(true);
    }
    const stripes = draw(dozer.x, dozer.y, inset);
    expect(stripes).toBeGreaterThan(64);
    expect(stripes).toBeLessThan(76);
    expect(draw(75, 75, inset)).toBe(0);
  }
  expect(panel.y).toBeLessThan(town.maxY);
  const single = draw(44, 224, 2);
  expect(draw(2, 224, 2)).toBeGreaterThan(single);
  expect(draw(44, 207, 2)).toBeLessThan(single);
  expect(draw(44, 190, 2)).toBe(0);
  g.destroy();
}, 30000);

it('keeps the two through lanes under the stack, supports cars upstairs and blocks the piers', () => {
  const town = losAngeles(),
    { network } = town,
    stack = network.interchange!;
  for (const x of [42.42, 44, 45.58])
    for (const dir of [-1, 1]) {
      const d = createDozer(x, 197 - dir * 26, (dir * Math.PI) / 2);
      for (let i = 0; i <= 260; i++) {
        d.y = 197 + dir * (i * 0.2 - 26);
        if (stack.ride(d)) throw Error('Captured through lane at ' + [x, d.y]);
      }
    }
  expect(stack.obscures(createDozer(44, 198, 0))).toBe(true);
  const pier = stack.piers.find((p) => p.width > 5)!;
  const d = createDozer(pier.x - 0.35, pier.y, 0);
  d.vx = 3;
  expect(stack.ride(d)).toBe(false);
  expect(d.vx).toBe(0);
  expect(d.x).toBeLessThan(pier.x - 0.9);
  town.traffic = createTraffic(town, trafficConfigFor(town))!;
  const vehicles = town.vehicles.filter((v) => v.deckId);
  expect(vehicles.length).toBeGreaterThan(0);
  for (const v of vehicles) {
    const deck = network.segments.find((s) => s.id === v.deckId)!;
    expect(v.layer).toBe(deck.layer);
    expect(v.elev).toBeCloseTo(projectPointToPolyline(deck.points, v.x, v.y).elev, 1);
  }
}, 30000);

it('drives up each LA connector, across the viaduct and around the full upper return in both directions', () => {
  const town = losAngeles(),
    fx = new ParticlePool();
  const drive = (x: number, y: number, heading: number, points: { x: number; y: number }[]) => {
    const d = createDozer(x, y, heading);
    let next = 0,
      peak = 0,
      previous = heightAt(town.terrain, x, y),
      jump = 0;
    for (let i = 0; i < 2000 && next < points.length; i++) {
      while (next < points.length && Math.hypot(d.x - points[next].x, d.y - points[next].y) < 1.75) next++;
      if (next === points.length) break;
      const p = points[next],
        diff = Math.atan2(p.y - d.y, p.x - d.x) - d.heading;
      const turn = Math.atan2(Math.sin(diff), Math.cos(diff));
      const steer = Math.max(-1, Math.min(1, turn * 2.45));
      const throttle = 0.68 * Math.max(0.17, 1 - Math.abs(turn) * 0.57);
      stepDozer(d, { throttle, steer, blade: false }, SIM_DT);
      stepWorld(town, d, fx, SIM_DT);
      jump = Math.max(jump, Math.abs(d.elev! - previous));
      previous = d.elev!;
      peak = Math.max(peak, d.elev! - heightAt(town.terrain, d.x, d.y));
    }
    expect(next).toBe(points.length);
    expect(d.deckId).toBeUndefined();
    expect(jump).toBeLessThan(0.2);
    return peak;
  };
  expect(drive(12, 198, 0, [{ x: 83, y: 198 }])).toBeGreaterThan(3.4);
  for (const ramp of town.network.segments.filter((s) => s.layer && s.width < 5)) {
    const b = ramp.points.at(-1)!;
    const exit = { x: ramp.points[0].x < 44 ? 12 : 81, y: 198 };
    const reverse = [...ramp.points].reverse();
    const peak = drive(b.x, b.y, b.y < 198 ? Math.PI / 2 : -Math.PI / 2, [...reverse, exit]);
    expect(peak).toBeGreaterThan(ramp.layer === 2 ? 6 : 1);
    if (ramp.layer === 2) expect(drive(12, 198, 0, [...ramp.points, { x: 44, y: 161 }])).toBeGreaterThan(6);
  }
}, 45000);

it('covers the LA street grid, canyon, bridge approaches and all elevated ramps at the driven elevation', () => {
  const town = inspectCity(),
    { network, terrain } = town;
  expect(town.streetPaint).toBeDefined();
  expect(town.props.some((p) => p.assetId === 'billboard' && p.x < 174 && p.x + p.w > 158)).toBe(false);
  expect(network.mesh.every((q) => Math.abs(q.z) < 0.02)).toBe(true);
  const buckets = new Map<string, number[][]>();
  const bin = (n: number) => Math.floor(n / 96);
  let polygon: number[] = [];
  let invalid = 0;
  // Record actual projected asphalt outlines separately from paint and
  // curbs. An isometric grade error will move these off the driven lanes.
  const recorder = Object.assign(new Graphics(), {
    poly(p: number[]) {
      polygon = p;
      return this;
    },
    fill(ink: { color: number }) {
      if (!polygon.every(Number.isFinite)) invalid++;
      if (ink.color !== pavement.asphalt) return;
      const xs = polygon.filter((_, i) => i % 2 === 0),
        ys = polygon.filter((_, i) => i % 2);
      for (let x = bin(Math.min(...xs)); x <= bin(Math.max(...xs)); x++)
        for (let y = bin(Math.min(...ys)); y <= bin(Math.max(...ys)); y++) {
          const k = x + ',' + y;
          if (!buckets.has(k)) buckets.set(k, []);
          buckets.get(k)!.push(polygon);
        }
    },
  });
  onGround(network.grade!, () => paintStreetSurface(recorder, network));
  expect(invalid).toBe(0);
  function paved(x: number, y: number, z = heightAt(terrain, x, y)) {
    const q = worldToScreen(x, y, z);
    return buckets.get(bin(q.x) + ',' + bin(q.y))?.some((poly) => {
      let inside = false;
      for (let i = 0, j = poly.length - 2; i < poly.length; j = i, i += 2) {
        const x0 = poly[i],
          x1 = poly[j],
          y0 = poly[i + 1],
          y1 = poly[j + 1];
        if (y0 > q.y !== y1 > q.y && q.x < x0 + ((x1 - x0) * (q.y - y0)) / (y1 - y0)) inside = !inside;
      }
      return inside;
    });
  }
  function checkLanes(raised: boolean) {
    const holes: string[] = [];
    let samples = 0;
    for (const s of network.segments) {
      if (!!s.layer !== raised || s.roadClass === 'driveway') continue;
      for (let i = 1; i < s.points.length; i++) {
        const a = s.points[i - 1],
          b = s.points[i],
          dx = b.x - a.x,
          dy = b.y - a.y;
        const len = Math.hypot(dx, dy);
        if (len < 0.0001) continue;
        const steps = Math.ceil(len / 0.24);
        for (let k = 0; k < steps; k++)
          for (const lane of [-0.43, -0.22, 0, 0.22, 0.43]) {
            const t = (k + 0.5) / steps,
              v = (lane * s.width) / len;
            const x = a.x + t * dx - v * dy,
              y = a.y + t * dy + v * dx;
            samples++;
            const z = raised ? a.elev + t * (b.elev - a.elev) : heightAt(terrain, x, y);
            if (!paved(x, y, z) && holes.length < 10) holes.push(s.id + ' @ ' + x.toFixed(3) + ',' + y.toFixed(3));
          }
      }
    }
    expect(samples).toBeGreaterThan(raised ? 6000 : 40000);
    expect(holes).toEqual([]);
  }
  checkLanes(false);
  for (const n of network.nodes) {
    if (!n.gateway && n.segmentIds.length >= 3 && network.segments.some((s) => !s.layer && n.segmentIds.includes(s.id)))
      expect(paved(n.x, n.y)).toBe(true);
  }
  // At the transfer nodes a lane can project onto either the host road
  // or its new span. Check the ground first so a deck cannot mask a hole.
  for (const item of town.placeDecor!(town, { x: 44, y: 198 }, 0)) item.cmd.run(recorder);
  expect(invalid).toBe(0);
  checkLanes(true);
  recorder.destroy({ context: true });
  for (const y of [88, 115, 140, 168, 198]) {
    for (let x = 158; x <= 174; x += 0.5) expect(heightAt(terrain, x, y)).toBeCloseTo(1.4, 1);
    expect(heightAt(terrain, 166, y - 7)).toBe(0);
  }
  for (const s of network.segments.filter((s) => s.layer && s.width < 5)) {
    for (const start of [true, false]) {
      const gap = rampMouth(s, start, start ? { x: 1, y: 0 } : { x: 0, y: 1 }, 3.72)!;
      expect(gap.hi - gap.lo).toBeGreaterThan(s.width - 0.2);
      expect(gap.hi - gap.lo).toBeLessThan(16);
    }
  }
}, 30000);

it('guides the tracks around the upper hairpin without input and releases the portal onto the street', () => {
  const { network } = interchange(),
    stack = network.interchange!,
    fx = new ParticlePool();
  const s = network.segments.find((r) => r.layer === 2)!;
  for (const direction of [1, -1]) {
    const across = createDozer(direction === 1 ? 13 : 80, 198, direction === 1 ? 0 : Math.PI);
    for (let i = 0; i < 620; i++) {
      stepDozer(across, { throttle: 1, steer: 0, blade: false }, SIM_DT);
      stack.step({ d: across, dt: SIM_DT, fx, events: [] });
      if (across.deckId && network.segments.find((q) => q.id === across.deckId)!.width < 5)
        throw Error('Lane assist selected an exit at ' + across.x);
    }
    expect(across.deckId).toBeUndefined();
    expect(direction === 1 ? across.x > 77 : across.x < 16).toBe(true);
  }
  const p = samplePolyline(s.points, 0.22);
  const d = createDozer(p.x, p.y, p.heading + 0.19);
  stack.ride(d, s.id);
  let worst = 0,
    tipError = 0,
    steps = 0;
  for (; steps < 760 && d.deckId; steps++) {
    stepDozer(d, { throttle: 1, steer: 0, blade: false }, SIM_DT);
    stack.step({ d, dt: SIM_DT, fx, events: [] });
    const h = projectPointToPolyline(s.points, d.x, d.y);
    worst = Math.max(worst, h.dist);
    if (steps > 24 && h.t < 0.94) {
      const tip = bladePoints(d)[2];
      tipError = Math.max(tipError, projectPointToPolyline(s.points, tip.x, tip.y).dist);
    }
  }
  expect(steps).toBeGreaterThan(450);
  expect(worst).toBeLessThan(0.65);
  expect(tipError).toBeLessThan(0.6);
  expect(stack.drive.revision).toBe(0);
  expect(d.y).toBeLessThan(168.1);
  expect(d.deckId).toBeUndefined();
  expect(d.fall).toBeUndefined();
}, 30000);

it('chips a support, removes one span, drops its car and keeps independent routes open', () => {
  const town = interchange(),
    { network } = town,
    stack = network.interchange!,
    fx = new ParticlePool();
  const p = stack.piers.find((q) => q.width > 5)!;
  const road = network.segments.find((r) => r.id === p.segmentId)!;
  town.traffic = createTraffic(town, trafficConfigFor(town))!;
  const d = createDozer(p.x, p.y + 5.8, -Math.PI / 2);
  const car = createVehicle('car', p.x, p.y - 1.3);
  stack.ride(car, road.id);
  town.vehicles.push(car);
  const screen = worldToScreen(p.x, p.y, p.top + 0.5);
  expect(stack.pick(screen.x, screen.y, 1)?.road).toBe(road.id);
  const pieces = town.placeDecor!(town, d, 0);
  const versions = pieces.map((q) => (q.cmd as { version?: number }).version);
  let fell = false;
  for (let i = 0; i < 144; i++) {
    stepDozer(d, { throttle: p.age === undefined ? 1 : 0, steer: 0, blade: true }, SIM_DT);
    stepWorld(town, d, fx, SIM_DT);
    if (car.dropSpeed !== undefined) fell = true;
  }
  expect(fell).toBe(true);
  expect(car.status).toBe('wreck');
  expect(car.layer).toBe(0);
  expect(stack.piers.filter((q) => q.age !== undefined)).toEqual([p]);
  expect(town.traffic.closed).toEqual(new Set(road.laneIds));
  expect(stack.pick(screen.x, screen.y, 1)?.road).not.toBe(road.id);
  expect(roadSurfaceAt(network, p.x, p.y, 1).on).toBe(false);
  expect(deckBelow(network, p.x, p.y, p.top + 1)).toBeUndefined();
  expect(roadSurfaceAt(network, road.points[2].x, road.points[2].y, 1).on).toBe(true);
  expect(stack.ride(createDozer(p.x, p.y, 0))).toBe(false);
  const g = new Graphics();
  const after = town.placeDecor!(town, d, 0);
  expect(after.map((q) => (q.cmd as { version?: number }).version)).not.toEqual(versions);
  for (const q of after) q.cmd.run(g);
  g.destroy();
}, 30000);

it('drops straight through a failed low span, crushes the landing footprint once and spares the next lane', () => {
  const town = interchange(),
    { network } = town,
    stack = network.interchange!,
    fx = new ParticlePool();
  const p = stack.piers.find((q) => q.width > 5)!;
  const d = createDozer(p.x, p.y, 0);
  stack.ride(d, p.segmentId);
  const s = network.segments.find((s) => s.id === p.segmentId)!;
  s.cuts = [{ first: p.first, end: p.end }];
  p.age = 1;
  const car = createVehicle('car', d.x, d.y),
    beside = createVehicle('car', d.x, d.y + 2.9);
  car.elev = p.base;
  beside.elev = p.base;
  town.vehicles.push(car, beside);
  const prop = town.props.find(p => p.assetId === 'chain-fence')!;
  prop.x = d.x - prop.w / 2;
  prop.y = d.y - prop.d / 2;
  prop.elev = p.base;
  let slams = 0;
  for (let i = 0; i < 52; i++) {
    stepDozer(d, { throttle: 0, steer: 0, blade: false }, SIM_DT);
    const out = stepWorld(town, d, fx, SIM_DT);
    if (d.fall) {
      expect(d.fall.angle).toBe(0);
      expect(d.x).toBeCloseTo(p.x, 5);
      expect(prop.broken).toBe(false);
      expect(car.status).toBe('operational');
    }
    slams += out.events.filter((e) => e.kind === 'touchdown').length;
  }
  expect(slams).toBe(1);
  expect(d.fall).toBeUndefined();
  expect(d.elev).toBeCloseTo(heightAt(network.grade!, d.x, d.y), 3);
  expect(prop.broken).toBe(true);
  expect(car.status).toBe('wreck');
  expect(car.compact.top).toBeGreaterThan(0.9);
  expect(beside.status).toBe('operational');
}, 30000);

it('holds against casual contact, then opens only the pushed rail and lands forward and backward flips upright', () => {
  const town = interchange(),
    { network } = town,
    stack = network.interchange!,
    fx = new ParticlePool();
  const s = network.segments.find((s) => s.layer === 2)!;
  for (const sign of [1, -1]) {
    const p = samplePolyline(s.points, sign > 0 ? 0.4 : 0.57);
    const d = createDozer(p.x, p.y, p.heading + Math.PI / 2);
    stack.ride(d, s.id);
    const edge = projectPointToPolyline(s.points, d.x, d.y).index;
    let slams = 0,
      flight = 0,
      angle = 0;
    for (let i = 0; i < 260 && !slams; i++) {
      stepDozer(d, { throttle: sign, steer: d.fall ? 1 : 0, blade: false }, SIM_DT);
      const out = stepWorld(town, d, fx, SIM_DT);
      if (i === 36) {
        expect(d.deckId).toBe(s.id);
        expect(d.fall).toBeUndefined();
      }
      if (d.fall) {
        flight++;
        expect(d.fall.spin).toBe(sign);
        angle = Math.max(angle, sign * d.fall.angle);
      }
      slams += out.events.filter((e) => e.kind === 'touchdown').length;
    }
    expect(stack.drive.panel(s.id, sign, edge)?.wear).toBe(1);
    expect(stack.drive.panel(s.id, -sign, edge)).toBeUndefined();
    expect(flight).toBeGreaterThan(35);
    expect(angle).toBeCloseTo(2 * Math.PI);
    expect(slams).toBe(1);
    expect(d.fall).toBeUndefined();
    expect(d.pitch).toBe(0);
    expect(d.elev).toBeCloseTo(heightAt(network.grade!, d.x, d.y), 3);
  }
}, 30000);

it('lands on the first surviving deck and leaves the street underneath untouched', () => {
  const town = interchange(),
    { network } = town,
    stack = network.interchange!,
    fx = new ParticlePool();
  const high = network.segments.find((s) => s.layer === 2)!;
  const cross = projectPointToPolyline(high.points, 59, 198);
  const low = roadSurfaceAt(network, cross.x, cross.y, 1);
  expect(low.on).toBe(true);
  const d = createDozer(cross.x, cross.y, 0);
  stack.ride(d, high.id);
  high.cuts = [{ first: cross.index - 2, end: cross.index + 3 }];
  const under = createVehicle('car', cross.x, cross.y);
  under.elev = heightAt(network.grade!, cross.x, cross.y);
  const onRoad = createVehicle('car', cross.x, cross.y);
  stack.ride(onRoad, low.segmentId!);
  town.vehicles.push(under, onRoad);
  let landed = false;
  for (let i = 0; i < 70; i++) {
    stepDozer(d, { throttle: 0, steer: 0, blade: false }, SIM_DT);
    const out = stepWorld(town, d, fx, SIM_DT);
    if (out.events.some((e) => e.kind === 'touchdown')) {
      landed = true;
      break;
    }
  }
  expect(landed).toBe(true);
  expect(d.deckId).toBe(low.segmentId);
  expect(d.elev).toBeCloseTo(low.elev, 1);
  expect(onRoad.status).toBe('wreck');
  expect(under.status).toBe('operational');
}, 30000);

function carport() {
  const town = interchange();
  const mission = new LosAngelesMission(town);
  const arcade = new ArcadeRun(town, 'standard', 'gn-5368361');
  const list = new MapObjectives(town, arcade, countyAt('US-CA', 6)!.level, 'los-angeles', undefined, mission);
  const site = (id: string) => town.buildings.find(b => b.archetypeId === 'la-' + id)!;
  function drop(...ids: string[]) {
    for (const id of ids) for (const c of site(id).cells) c.state = 'gone';
  }
  function step() {
    mission.step(1, { x: 77, y: 97 });
    return list.step(list.bonusPaid).cash;
  }
  return { town, list, mission, site, step, drop };
}

it('moves the LA pin between unfinished towers and pays each bonus once, after settlement for preservation', () => {
  const { town, list, mission, site, step, drop } = carport();
  expect(list.required.map(t => t.short)).toEqual([
    'That’s Show Business', 'A Little Shady', 'Light Pollution', 'Under Construction', 'Made in Tuscany',
  ]);
  expect(list.extras).toHaveLength(8); // Seven local extras plus the standard city salvage bonus.
  expect(site('palazzo').floorTiles.some(t => t.gx === 6 && t.gy === 6)).toBe(false);
  expect(site('glare').wallFrame!(0)).not.toBe(site('glare').wallFrame!(3));
  const scenes = town.placeDecor!(town, { x: 23, y: 140 }, 1).map(p => (p.cmd as { key?: string }).key);
  expect(scenes).toContain("basin:queue");
  expect(scenes).toContain("basin:snow");
  expect(step()).toBe(0);
  for (const [i, kind] of ['lawyer', 'parking', 'shade'].entries()) {
    const props = town.props.filter(p => p.laFixture === kind);
    expect(props).toHaveLength([6, 5, 4][i]);
    const paint = props[1].drawSiteProp;
    props[0].broken = true;
    expect(step()).toBe(0);
    if (!i) {
      expect(mission.notices.join(' ')).toContain('BULLDOZER');
      expect(props[1].drawSiteProp).not.toBe(paint);
    }
    for (const p of props) p.broken = true;
    expect(step()).toBe([1200, 900, 900][i]);
    expect(step()).toBe(0);
  }
  drop('broadcast', 'glare', 'bureau', 'central', 'market');
  expect(step()).toBe(1500);
  expect(list.next?.target).toBe(site('west'));
  expect(list.next?.detail).toContain('1/3');
  drop('west', 'east');
  site('east').coreCollapse!.phase = 'falling';
  expect(step()).toBe(0);
  expect(list.next?.target).toBe(site('east'));
  site('east').coreCollapse!.phase = 'settled';
  expect(step()).toBe(0);
  expect(list.next?.target).toBe(site('palazzo'));
  drop('palazzo');
  expect(step()).toBe(4500);
  expect(list.ready).toBe(true);
  expect(list.victoryLine).toContain('carport');
  expect(step()).toBe(0);
}, 30000);

it('withholds damaged LA landmarks without failing the five required projects', () => {
  const { town, list, mission, site, step, drop } = carport();
  site('tiki').cells[0].hp--;
  site('griddle').cells[0].hp--;
  town.props.find(p => p.ridgePanel === 'Y')!.broken = true;
  expect(step()).toBe(0);
  expect(mission.notices[0]).toContain('Tiki');
  drop('broadcast', 'glare', 'bureau', 'palazzo', 'west', 'central', 'east');
  expect(step()).toBe(0);
  expect(list.ready).toBe(true);
  expect(list.extras.filter(t => t.detail === 'Lost')).toHaveLength(3);
}, 30000);
