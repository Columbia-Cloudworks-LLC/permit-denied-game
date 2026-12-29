import { MONUMENT_BALL_GIRTH } from '../../structure/monument';
import { expect, it } from 'vitest';
import quotes from './quotes.json';
import people from './portraits.json';
import { parseSessionFromSearch, sessionFailsOn } from '../../game/session';
import { generationLevel } from '../../game/sessionTransition';
import { regionalLevel } from '../regionalPlacement';
import { createTown, type Town } from '../town';
import { missionStreets } from '../missionTestTown';
import { biomeById } from '../biomes';
import { climateById } from '../climate';
import { ParticlePool } from '../../fx/particles';
import { stepWorld } from '../../sim/worldSim';
import type { Prop } from '../../structure/types';
import { destroyProp } from '../../sim/assets';
import { buildCollapsedSite } from '../../structure/site';
import { coverAtPoint } from '../../sim/dozerCues';
import { spawnAsset } from '../catalog';
import { PLAN_GIMMICK, stepPlanGimmicks } from '../../sim/planGimmick';
import { applyCellDamage, stepStructures } from '../../structure/building';
import { rooftopSupports } from '../../structure/rooftop';
import { surveyStreets } from './streets';
import { fieldCellWorld } from '../fields';
import { churnFieldAt } from '../terrainFeatures';
import { partPose } from '../../vehicle/runtime';
import { VEHICLES } from '../../vehicle/definitions';
import { createDozer } from '../../vehicle/dozer';
import { dispatch, placement, rules } from './campus';

function campus() {
  const session = rules('on');
  return createTown({
    ...session,
    biome: biomeById(session.biomeId),
    climate: climateById(session.climateId),
    campaign: regionalLevel(generationLevel(session, null)!, placement),
    regional: placement,
  });
}

// Site logic runs on the real campus pins, utilities and public streets.
// It does not need a randomly populated business district around the site.
function utilities() {
  const town = missionStreets(placement.cityPlan!, rules('on').seed);
  placement.dressTown!(town);
  return town;
}

// Only footprint, clearance and spawn inspections share this survey.
let survey: Town | undefined;
const surveyedCampus = () => survey ??= campus();

it('has no level, seed or destination link into the secret sandbox', () => {
  expect(
    parseSessionFromSearch('?cloud=1&destination=the-cloud&level=the-cloud&mode=sandbox&seed=49421').cloud,
  ).toBeUndefined();
  expect(sessionFailsOn(rules('on'))).toEqual({ heat: false, track: false, clock: false });
});

it('builds the complete campus with a clear approach to the south gate', () => {
  const town = surveyedCampus();
  expect(town.diagnostic.issues).toEqual([]);
  expect(town.buildings.filter((b) => b.campaignLandmark || b.cityLandmark)).toHaveLength(
    placement.cityPlan!.landmarks.length,
  );
  expect([town.spawnX, town.spawnY, town.spawnHeading]).toEqual([75, 108, -Math.PI / 2]);
  const gate = town.props.find((p) => p.assetId === 'chain-link-gate' && p.w > 4)!;
  expect([gate.x + gate.w / 2, gate.y + gate.d / 2]).toEqual([town.spawnX, 103]);
  const halls = town.buildings.filter((b) => b.archetypeId === 'cloud-factory' || b.archetypeId === 'data-hall');
  expect(halls).toHaveLength(4);
  for (const hall of halls) {
    expect(hall.rooftop).toHaveLength(24);
    expect(hall.rooftop.every((f) => rooftopSupports(hall, f).length > 0)).toBe(true);
  }
});

it('tracks working racks and announces the last shutdown once, even without a collapse', () => {
  const town = utilities(),
    meter = dispatch(town);
  const racks = town.buildings.flatMap((b) => b.fixtures.filter((f) => f.placementId.includes('rack')));
  expect(meter.output()).toBe(100);
  expect(meter.hud.mobileJob).toBe('The Cloud · Slop output 100%');
  expect(meter.next()).toContain('feedback');
  racks[0].broken = true;
  expect(meter.output()).toBeLessThan(100);
  expect(meter.next()).toBeUndefined();
  for (const rack of racks) rack.broken = true;
  expect(meter.output()).toBe(0);
  expect(meter.hud.mobileJob).toBe('The Cloud · Offline · Clearwater');
  expect(meter.hud.report()).toContain('<dt>Slop output</dt><dd>0%</dd>');
  expect(meter.next()).toContain('OFFLINE');
  expect(meter.next()).toBeUndefined();
});

it('can shut down the entire campus by breaking switchyard equipment alone', () => {
  const town = utilities(),
    meter = dispatch(town),
    fx = new ParticlePool();
  const bays = town.props.filter((p) => p.assetId === 'switchyard-bay');
  destroyProp(town, bays[0], fx, [], 1, 0);
  expect(meter.output()).toBeLessThan(100);
  expect(meter.output()).toBeGreaterThan(0);
  for (const bay of bays.slice(1)) destroyProp(town, bay, fx, [], 1, 0);
  expect(meter.output()).toBe(0);
});

it('returns water to the lake once when the intake is severed', () => {
  const town = utilities(),
    fx = new ParticlePool(),
    meter = dispatch(town);
  const dozer = createDozer(town.spawnX, town.spawnY, town.spawnHeading);
  const [water, leak] = town.planGimmicks!;
  expect(water.building?.archetypeId).toBe('pump-house');
  expect(town.props).toContain(water.triggers[0]);
  meter.next();
  destroyProp(town, water.triggers[0], fx, [], 1, 0);
  expect(stepPlanGimmicks(town, dozer, 1 / 60, fx, []).cash).toBe(PLAN_GIMMICK.bonus);
  expect(meter.next()).toContain('Water returned');
  expect(stepPlanGimmicks(town, dozer, PLAN_GIMMICK.rise, fx, []).cash).toBe(0);
  expect(water.level).toBe(1);
  expect(leak.fired).toBe(false);
  expect(meter.next()).toBeUndefined();
});

it('tips the cooling tower toward the damaged side and strikes the ground once', () => {
  const town = campus(),
    fx = new ParticlePool(),
    meter = dispatch(town);
  const tower = town.buildings.find((b) => b.archetypeId === 'cloud-cooling-tower')!;
  meter.next();
  for (const cell of tower.cells.filter((c) => c.gx === 0)) applyCellDamage(tower, cell, 100000, 1, 0, fx, []);
  let impacts = 0,
    notices = 0;
  for (let i = 0; i < 360; i++) {
    const step = stepStructures([tower], 1 / 60, fx, []);
    for (const impact of step.monumentImpacts) {
      expect(impact.x1).toBeLessThan(impact.x0);
      expect(Math.hypot(impact.x1 - impact.x0, impact.y1 - impact.y0)).toBeCloseTo(31 * MONUMENT_BALL_GIRTH);
      expect(impact.radius).toBeCloseTo(4.25);
      impacts++;
    }
    meter.record.step(1 / 60);
    if (!impacts) expect(meter.record.history).toHaveLength(0);
    if (meter.next()?.includes('NET ZERO')) notices++;
  }
  expect(impacts).toBe(1);
  expect(notices).toBe(1);
  expect(tower.monument!.phase).toBe('gone');
  expect(meter.record.history.map((r) => r.quote.by)).toEqual(['schmidt']);
});

function visiting(town = utilities()) {
  const site = dispatch(town),
    fx = new ParticlePool();
  const dozer = createDozer(town.spawnX, town.spawnY, town.spawnHeading);
  const hit = (p: Prop) => destroyProp(town, p, fx, [], dozer.x, dozer.y);
  const run = (seconds: number) => {
    for (let tick = 0; tick < 60 * seconds; tick++) {
      stepPlanGimmicks(town, dozer, 1 / 60, fx, []);
      town.stepSite!(dozer, 1 / 60, fx, []);
    }
  };
  return { town, dozer, fx, site, hit, run };
}

it('propagates a strike down a single aisle on a single floor', () => {
  const { site, run } = visiting();
  const { racks } = site.halls[0];
  racks[0].broken = true;
  run(0.2);
  expect(racks.filter((r) => r.broken)).toHaveLength(1);
  run(2);
  const broken = racks.filter((r) => r.broken);
  expect(broken).toHaveLength(4);
  expect(broken.every((r) => r.x === racks[0].x && r.floor === racks[0].floor)).toBe(true);
  expect(site.output()).toBe(95);
});

it('lets damage across two aisles rupture a local return without emptying the other halls', () => {
  const { site, run } = visiting();
  const [front, west] = site.halls;
  for (const f of front.racks.slice(0, 5)) f.broken = true;
  run(9);
  expect(front.b.powerOut).toBe(true);
  expect(west.heat).toBe(0);
  expect(site.output()).toBe(60);
  expect(site.water.fired).toBe(false);
});

it('drops the shared gantries once and overheats only the affected hall', () => {
  const { site, hit, run } = visiting();
  const support = site.yard.spans.at(-1)!.a;
  hit(support);
  run(0.3);
  expect(site.yard.spans.filter((s) => s.down)).toHaveLength(2);
  expect(site.coolant.fired).toBe(true);
  expect(site.water.fired).toBe(false);
  run(10);
  expect(site.halls[0].b.powerOut).toBe(true);
  expect(site.output()).toBe(60);
});

it('cascades roof failures in the real simulation and brings the town back online', () => {
  const { site, hit, town, dozer, fx } = visiting(campus());
  expect(site.homes.every((b) => b.powerOut)).toBe(true);
  hit(site.water.triggers[0]);
  for (let i = 0; i < 360; i++) stepWorld(town, dozer, fx, 1 / 60);
  expect(site.output()).toBeGreaterThan(50);
  expect(site.output()).toBeLessThan(100);
  expect(site.halls[0].b.rooftop.some((f) => f.state === 'gone')).toBe(true);
  expect(site.halls.at(-1)!.racks.every((f) => !f.broken)).toBe(true);
  for (let i = 0; i < 840; i++) stepWorld(town, dozer, fx, 1 / 60);
  expect(site.output()).toBe(0);
  expect(site.homes.every((b) => !b.powerOut)).toBe(true);
  expect(site.watching || site.drawingWater || site.emergency).toBe(false);
  expect(site.survey?.broken).toBe(false);
  expect(site.report()).toContainEqual(['Machine noise', '0%']);
}, 30000);

it('runs a delayed grid collapse and accepts one physical survey response', () => {
  const { site, run, hit, town } = visiting();
  site.bays.slice(0, 3).forEach(hit);
  run(0.5);
  expect(site.emergency).toBe(true);
  expect(site.output()).toBeGreaterThan(0);
  run(5);
  expect(site.output()).toEqual(0);
  expect(site.survey).toBeUndefined();
  run(5);
  const survey = site.survey!;
  expect(town.props).toContain(survey);
  hit(survey);
  run(1);
  expect(site.answer).toBeGreaterThan(0);
  expect(site.survey).toBe(survey);
  expect(site.water.level).toBe(1);
  const notices = Array.from({ length: 12 }, () => site.next());
  expect(notices.filter((t) => t?.includes('response recorded'))).toHaveLength(1);
});

it('keeps departments separate and issues one retroactive demolition permit', () => {
  const { site, hit, run } = visiting();
  expect(site.watching).toBe(true);
  hit(site.station.data.machine);
  run(0.2);
  expect(site.watching).toBe(false);
  expect(site.output()).toBe(100);
  hit(site.station.permit.machine);
  run(0.2);
  run(0.2);
  const notices = Array.from({ length: 12 }, () => site.next());
  expect(notices.filter((t) => t?.includes('APPEAL GRANTED'))).toHaveLength(1);
  expect(site.yard.stations.filter((s) => s.age >= 0)).toHaveLength(2);
  expect(site.report()).toContainEqual(['Auto denials', 'APPROVED']);
  const easels = site.yard.gallery;
  expect(easels.some((f) => f.p.drawSiteProp === f.art)).toBe(false);
  hit(site.station.art.machine);
  run(0.1);
  expect(easels.every((f) => f.p.drawSiteProp === f.art)).toBe(true);
});

it('keeps every Clearwater building, school prop, storefront and street fixture in its own footprint', () => {
  const town = surveyedCampus();
  const areas = [
    ...town.buildings.map((b) => ({
      name: b.name,
      x: b.x,
      y: b.y,
      w: b.w * b.cellSize,
      d: b.d * b.cellSize,
    })),
    ...town.props.map((p) => ({ name: p.assetId, x: p.x, y: p.y, w: p.w, d: p.d })),
  ];
  const collisions: string[] = [];
  for (let i = 0; i < areas.length; i++) {
    const a = areas[i];
    for (let j = 0; j < i; j++) {
      const b = areas[j];
      // Touching ends are normal for fences, the dock and pipes. Penetration is not.
      const dx = Math.min(a.x + a.w, b.x + b.w) - Math.max(a.x, b.x);
      const dy = Math.min(a.y + a.d, b.y + b.d) - Math.max(a.y, b.y);
      if (dx > 1e-6 && dy > 1e-6) collisions.push(`${a.name} at ${a.x},${a.y} overlaps ${b.name}`);
    }
  }
  for (const b of town.buildings) {
    for (const r of town.roads) {
      if (b.x < r.x + r.w && b.x + b.cellSize * b.w > r.x && b.y < r.y + r.d && b.y + b.cellSize * b.d > r.y)
        collisions.push(b.name + ' extends into the road');
    }
    for (const f of b.fixtures) {
      if (f.kind === 'partition') continue;
      for (const q of b.fixtures) {
        if (q === f || q.floor !== f.floor) continue;
        if (f.x + 1e-6 < q.x + q.w && f.x + f.w > q.x + 1e-6 && f.y + 1e-6 < q.y + q.d && f.y + f.d > q.y + 1e-6)
          collisions.push(`${b.name} floor ${f.floor} · ${f.placementId} overlaps ${q.placementId}`);
      }
    }
  }
  // Freestanding signs need clear driveways. The machine headers straddle their conveyors.
  for (const p of town.props) {
    const tree = ['oak', 'mature-tree', 'sapling', 'oak-sapling'].includes(p.assetId);
    if (!tree && !(p.assetId === 'billboard' && p.parcelAligned)) continue;
    for (const r of town.roads) {
      if (p.x < r.x + r.w && p.x + p.w > r.x && p.y < r.y + r.d && p.y + p.d > r.y)
        collisions.push(`${p.assetId} in roadway at ${p.x}, ${p.y}`);
    }
  }
  expect(collisions).toEqual([]);
  const school = town.buildings.find((b) => b.archetypeId === 'elementary-school')!;
  expect(town.props.filter((p) => p.lotId === school.lotId).map((p) => p.assetId)).toEqual(
    expect.arrayContaining(['parked-school-bus', 'play-tower', 'swing-set', 'sapling']),
  );
  expect(town.vehicles.filter((v) => v.lotId === school.lotId)).toHaveLength(3);
  expect(town.ground.some((patch) => patch.schoolId === school.archetypeId)).toBe(false);
});

it('removes only the awning of a fallen shop and keeps it down when Clearwater reopens', () => {
  const { site, run, hit, fx } = visiting();
  const stores = site.community.storefronts;
  expect(stores).toHaveLength(5);
  const { host, canopy } = stores.find(({ host }) => host.archetypeId === 'bakery')!;
  expect(stores.every(({ host }) => host.facadeDetails.every((d) => d.kind !== 'signboard'))).toBe(true);
  for (const c of host.cells) if (!c.floor) applyCellDamage(host, c, 100000, 0, 1, fx, []);
  for (let i = 0; i < 240; i++) stepStructures([host], 1 / 60, fx, []);
  run(0.1);
  expect(canopy.broken).toBe(true);
  expect(stores.filter((s) => s.canopy.broken)).toHaveLength(1);
  const closed = canopy.drawSiteProp;
  for (const p of site.bays.slice(0, 3)) hit(p);
  run(24);
  expect(site.output()).toBe(0);
  expect(canopy.broken).toBe(true);
  expect(canopy.drawSiteProp).toBe(closed);
});

it('keeps the road, shoulders and zebra approaches clear, apart from the south security arm', () => {
  const town = surveyedCampus();
  const { drives, turns, ramps } = surveyStreets(town, placement.cityPlan!.streets);
  const publicIds = new Set(town.network.segments.filter((s) => s.roadClass !== 'driveway').map((s) => s.id));
  expect(publicIds.size).toBe(113);
  expect(turns.filter((n) => n.junction === 'cross')).toHaveLength(19);
  expect(turns.filter((n) => n.junction === 'T')).toHaveLength(12);
  expect(ramps).toHaveLength(2 * (19 * 4 + 12 * 3));
  expect(drives).toHaveLength(48);
  const blocked: string[] = [];
  for (const p of town.props) {
    const gate = p.assetId === 'chain-link-gate' && p.w > 4 && p.y + p.d / 2 === 103;
    for (const r of ramps) {
      const x = r.x + r.dx * 2.08,
        y = r.y + r.dy * 2.08;
      if (p.x < x + 0.48 && p.x + p.w > x - 0.48 && p.y < y + 0.48 && p.y + p.d > y - 0.48)
        blocked.push(p.assetId + ' on ramp');
    }
    for (const s of town.network.segments) {
      if (!publicIds.has(s.id) || gate) continue;
      const a = s.points[0],
        b = s.points.at(-1)!,
        margin = s.width / 2 + s.shoulder;
      const x = a.x === b.x ? margin : 0,
        y = a.y === b.y ? margin : 0;
      if (
        p.x < Math.max(a.x, b.x) + x &&
        p.x + p.w > Math.min(a.x, b.x) - x &&
        p.y < Math.max(a.y, b.y) + y &&
        p.y + p.d > Math.min(a.y, b.y) - y
      )
        blocked.push(p.assetId + ' in ' + s.id);
    }
  }
  expect(blocked).toEqual([]);
});

it('uses live vehicle bodies and gives every parked part room to spawn', () => {
  const town = surveyedCampus();
  const obstructions = [
    ...town.buildings.map((b) => ({
      name: b.name,
      x: b.x,
      y: b.y,
      w: b.w * b.cellSize,
      d: b.d * b.cellSize,
      owner: -1,
    })),
    ...town.props.map((p) => ({ name: p.assetId, x: p.x, y: p.y, w: p.w, d: p.d, owner: -1 })),
  ];
  expect(town.vehicles.some((v) => v.definitionId === 'tractor')).toBe(true);
  expect(town.props.some((p) => VEHICLES.some((v) => v.id === p.assetId))).toBe(false);
  const overlaps: string[] = [];
  for (const [owner, v] of town.vehicles.entries())
    for (const j of v.parts.keys()) {
      const pose = partPose(v, j);
      const u = Math.abs(Math.cos(pose.heading)),
        q = Math.abs(Math.sin(pose.heading));
      const w = u * pose.length + q * pose.width,
        d = u * pose.width + q * pose.length;
      const x = pose.x - w / 2,
        y = pose.y - d / 2;
      const name = v.definitionId + ' ' + j;
      if (!Number.isFinite(x + y + w + d)) overlaps.push(name);
      for (const b of obstructions)
        if (b.owner !== owner && x < b.x + b.w && x + w > b.x && y < b.y + b.d && y + d > b.y)
          overlaps.push(name + ' overlaps ' + b.name);
      obstructions.push({ name, owner, x, y, w, d });
    }
  expect(overlaps).toEqual([]);
});

it('uses the same clear terrain for all six plots and blade damage', () => {
  const town = campus();
  const plots = town.features.filter((f) => f.kind === 'field');
  expect(plots).toHaveLength(6);
  const solid = [
    ...town.props,
    ...town.roads,
    ...town.buildings.map((b) => ({ x: b.x, y: b.y, w: b.w * b.cellSize, d: b.d * b.cellSize })),
  ];
  for (const f of plots) {
    expect(f.x + f.w).toBeLessThanOrEqual(town.surface.cols);
    expect(f.y + f.d).toBeLessThanOrEqual(town.surface.rows);
    expect(solid.some((p) => p.x < f.x + f.w && p.x + p.w > f.x && p.y < f.y + f.d && p.y + p.d > f.y)).toBe(false);
    const { x, y } = fieldCellWorld(f, f.cols - 1, f.rows - 1);
    expect(churnFieldAt(f, x, y, 0.31, 2)).toBe(1);
    expect(f.churn.at(-1)).toBe(2);
    expect(churnFieldAt(f, x, y, 0.31, 2)).toBe(0);
  }
});

it('disconnects wires at a fallen pole and only revives surviving gardens and signs', () => {
  const { town, dozer, site, hit } = visiting(campus());
  const poles = town.props
    .filter((p) => p.assetId === 'power-pole' && Math.abs(p.y - 112.84) < 0.01)
    .sort((a, b) => a.x - b.x);
  expect(poles).toHaveLength(9);
  const decor = () => town.placeDecor!(town, dozer, 0).length;
  const wired = decor();
  hit(poles[4]);
  expect(decor()).toBe(wired - 4);
  hit(poles[5]);
  expect(decor()).toBe(wired - 6);
  const beds = town.props.filter((p) => p.assetId === 'raised-bed' && p.y > 160 && p.x > 97 && p.x < 106);
  expect(beds).toHaveLength(8);
  const saved = beds.map((p) => p.drawSiteProp);
  hit(beds[0]);
  site.community.reopenBeach();
  expect(beds[0].broken).toBe(true);
  expect(beds[0].drawSiteProp === saved[0]).toBe(true);
  expect(beds.slice(1).every((p, i) => p.drawSiteProp !== saved[i + 1])).toBe(true);
  const score = town.props.find((p) => p.assetId === 'billboard' && p.x < 40 && p.y > 160)!;
  const before = score.drawSiteProp;
  site.community.reopenTown();
  expect(score.drawSiteProp === before).toBe(false);
  const after = score.drawSiteProp;
  hit(score);
  site.community.reopenTown();
  expect(score.broken && score.drawSiteProp === after).toBe(true);
});

it('matches real locations to distinct sourced excerpts and all twelve local portraits', () => {
  const town = campus();
  const photos = import.meta.glob('./portraits/*.jpg');
  const entries = Object.values(quotes);
  expect(people).toHaveLength(12);
  expect(new Set(entries.map((q) => q[0].by))).toEqual(new Set(people.map((p) => p.id)));
  for (const p of people) {
    expect(photos['./portraits/' + p.id + '.jpg']).toBeDefined();
    expect(p.url).toMatch(/^https:\/\/commons\.wikimedia\.org\/wiki\/File:/);
    expect(p.artist && p.license).toBeTruthy();
  }
  for (const name of Object.keys(quotes)) {
    expect(
      town.buildings.filter((b) => b.name === name),
      name,
    ).toHaveLength(1);
  }
  const all = entries.flat();
  expect(new Set(all.map((q) => q.text)).size).toBe(all.length);
  for (const q of all) {
    expect(people.some((p) => p.id === q.by)).toBe(true);
    expect(q.date).toMatch(
      /^(January|February|March|April|May|June|July|August|September|October|November|December) 20\d\d$/,
    );
    expect(q.publisher && new URL(q.source).protocol).toBe('https:');
  }
});

it('queues each actual collapse once, including simultaneous failures and delayed rubble removal', () => {
  const { town, site, run } = visiting();
  const { record } = site;
  const find = (s: string) => town.buildings.find((b) => b.name === s)!;
  find('RUTHS BAKERY').fullyDown = true;
  site.blackout = 0;
  run(0.05);
  expect(record.history).toEqual([]);
  const hall = find('SLOP FACTORY');
  hall.collapseBonusPaid = true;
  run(0.1);
  expect(record.current?.quote).toEqual(quotes['SLOP FACTORY'][0]);
  hall.retired = true;
  find('TRADE SECRET WATER CO').fullyDown = true;
  find('INFINITE SCROLL').fullyDown = true;
  run(0.2);
  expect(record.history).toHaveLength(3);
  expect(record.current?.quote.by).toBe('nadella');
  record.step(30);
  expect(record.current).toBe(record.history[1]);
  record.dismiss();
  expect(record.current).toBe(record.history[2]);
  record.step(30);
  expect(record.current).toBeUndefined();
  expect(record.history).toHaveLength(3);
});

it('keeps the blade from mining gravel through paved surfaces and retired floors', () => {
  const t = campus();
  expect(coverAtPoint(t, 74, 91)).toBe('concrete');
  for (const x of [131, 157]) for (const y of [25, 53]) expect(coverAtPoint(t, x, y)).toBe('concrete');
  expect(coverAtPoint(t, 111, 14)).toBe('concrete');
  expect(coverAtPoint(t, 75, 104)).toBe('concrete');
  expect(coverAtPoint(t, 52, 82)).toBe('grass');
  expect(coverAtPoint(t, 105, 92)).toBe('grass');
  expect(coverAtPoint(t, 110, 92)).toBe('parking');
  for (const b of t.buildings.splice(0)) {
    expect(['concrete', 'parking']).toContain(
      coverAtPoint(t, b.x + b.w * b.cellSize * 0.5, b.y + b.d * b.cellSize * 0.5),
    );
  }
});

it('paints every campus foundation and salvage profile with finite, repeatable geometry', () => {
  const { town, hit } = visiting(campus());
  const art = town.wreckage!;
  let faces = 0,
    hash = 0;
  const check = (n: number) => {
    if (!Number.isFinite(n)) throw Error('Invalid wreckage coordinate or pigment');
    hash = Math.imul(hash, 31) + Math.round(n * 128);
  };
  const g = {
    overviewFaces: {
      polygon(points: number[], color: number, alpha = 1) {
        for (const n of points) check(n);
        check(color);
        check(alpha);
        faces++;
      },
      quad(...args: number[]) {
        for (const n of args) check(n);
        faces++;
      },
    },
  } as unknown as import('pixi.js').Graphics;
  const footprints = town.buildings.map((b) => buildCollapsedSite(b, town));
  const paint = () => {
    hash = faces = 0;
    for (const site of footprints) art.site(g, site);
    const tower = town.buildings.find((b) => b.monument?.definition.figure === 'cooling-tower')!;
    const shard = {
      x: 50,
      y: 35,
      w: 9.74,
      d: 5.21,
      heading: 0.65,
      elev: 0,
      thickness: 0.1,
      shape: 'panel',
      material: 'metal',
      skin: 'default',
      tint: tower.monument!.definition.color,
      seed: 845,
    } as import('../../structure/types').Rubble;
    const before = faces;
    expect(art.body(g, shard)).toBe(true);
    expect(faces - before).toBeGreaterThan(100);
    art.silk(g, { x: 72.65, y: 110.35, z: 0 });
    for (const p of town.props) {
      if (['barricade', 'vending', 'traffic-barrel', 'stop-sign', 'light', 'fire-hydrant'].includes(p.assetId))
        p.drawSiteProp?.(g, p);
      art.trim(g, p);
    }
    const barrier = spawnAsset('jersey-barrier', 80, 60);
    art.trim(g, barrier);
    art.trim(g, { ...barrier, w: barrier.d, d: barrier.w, heading: Math.PI / 2 });
    for (let m = 0; m < 5; m++) for (const h of [0.1, 0.6, 1.8]) art.deposit(g, 4, 4, h, 1, m, 3563 + m);
    return [faces, hash];
  };
  expect(footprints).toHaveLength(50);
  expect(paint()).toEqual(paint());
  expect(faces).toBeGreaterThan(footprints.length * 20);
  const types = new Set<string>();
  for (const p of [...town.props]) {
    if (p.broken || types.has(p.assetId)) continue;
    types.add(p.assetId);
    hit(p);
    for (const r of town.rubble) art.body(g, Object.freeze({ ...r }));
    town.rubble.length = 0;
  }
  expect(types.size).toBeGreaterThan(50);
});

it('keeps the original town and the occupied inholding distinct from the employee lot', () => {
  const { site, town } = visiting(campus());
  const house = town.buildings.find((b) => b.name === 'LAST HOLDOUT')!;
  expect(house.floors).toBeGreaterThan(1);
  expect(house.cells.some((c) => c.hp > 0)).toBe(true);
  expect(house.fixtures.length).toBeGreaterThan(0);
  expect(new Set(town.buildings.map((b) => b.id)).size).toBe(town.buildings.length);
  const boards = town.props.filter((p) => p.assetId === 'billboard');
  expect(boards).toHaveLength(1);
  expect(boards[0].y).toBeGreaterThan(160); // Herons scoreboard
  expect(town.props.filter((p) => p.assetId === 'chain-link-gate' && p.w === 3.89)).toHaveLength(4);
  expect(site.entrance.closedRoad).toHaveLength(2);
  const plans = site.halls.map(({ b }) => {
    const occupied = new Set<number>();
    for (const f of b.rooftop) {
      for (let i = 0; i < f.span; i++) {
        const x = f.gx + (f.axis === 'x' ? i : 0),
          y = f.gy + (f.axis === 'y' ? i : 0);
        expect(x).toBeLessThan(b.w);
        expect(y).toBeLessThan(b.d);
        expect(occupied.has(y * b.w + x)).toBe(false);
        occupied.add(y * b.w + x);
      }
    }
    return [...occupied].sort().join(',');
  });
  expect(new Set(plans).size).toBe(4);
});

it('drops only unsupported steel, then the falling crane sweeps the expansion once', () => {
  const { site, hit, run, town } = visiting();
  const { posts, girders, mast } = site.works;
  hit(posts[0].p);
  run(0.1);
  expect(girders.filter((s) => s.down)).toHaveLength(2);
  expect(posts.filter((a) => a.p.broken)).toHaveLength(1);
  hit(mast);
  run(0.46);
  expect(posts.filter((a) => a.p.broken)).toHaveLength(1);
  run(0.25);
  expect(posts.find((a) => a.i === 0 && a.j === 2)?.p.broken).toBe(true);
  expect(posts.find((a) => a.i === 4 && a.j === 0)?.p.broken).toBe(false);
  run(0.49);
  const cut = posts.filter((a) => a.p.broken).length;
  expect(cut).toBeGreaterThan(1);
  expect(cut).toBeLessThan(posts.length);
  run(1.35);
  expect(posts.every((a) => a.p.broken)).toBe(true);
  expect(girders.every((s) => s.down)).toBe(true);
  expect(town.rubble.some((r) => r.shape === 'beam')).toBe(true);
  run(2);
  expect(site.works.crane.members.every((m) => m.released && !m.airborne)).toBe(true);
  expect(town.rubble.filter((r) => r.siteMesh).length).toBeGreaterThan(80);
  const count = town.rubble.length;
  run(1);
  expect(town.rubble.length).toBe(count);
  expect(site.output()).toBe(100);
});

it('trips individual feeds and reduces extraction before the final shutdown', () => {
  const { site, hit, run } = visiting();
  const { towers } = site.works;
  const dead = site.entrance.townside.stressed.find((p) => p.crown?.drought === 'bare')!;
  const live = site.entrance.townside.stressed.find((p) => p !== dead && p.crown?.drought === 'bare')!;
  hit(dead);
  hit(towers[4].foot);
  run(2);
  expect(site.halls[2].b.powerOut).toBe(true);
  expect(site.output()).toBe(60);
  expect(site.water.level).toBeCloseTo(0.16);
  expect(site.water.fired).toBe(false);
  hit(towers[1].foot);
  run(4);
  expect(site.output()).toBe(50);
  expect(site.water.level).toBeCloseTo(0.52);
  expect(live.crown?.drought).toBe('bare');
  hit(towers[5].foot);
  run(3);
  expect(site.output()).toBe(10);
  expect(live.crown?.drought).toBeUndefined();
  expect(dead.broken).toBe(true);
  expect(site.water.level).toBeCloseTo(0.8);
  hit(towers[6].foot);
  run(7);
  expect(site.output()).toBe(0);
  expect(site.water.level).toBe(1);
});

it('releases the garden line and reopens the old road only after both barriers fall', () => {
  const { site, town, hit, run } = visiting(campus());
  const { roadWall, closedRoad, sprinkler, solar, pools, townside } = site.entrance;
  const bed = town.props.find((p) => p.assetId === 'raised-bed' && p.y > 160 && p.x > 97 && p.x < 106)!;
  const dry = bed.drawSiteProp;
  site.next();
  hit(roadWall);
  hit(closedRoad[0]);
  hit(sprinkler);
  run(1);
  expect(site.next()).toBeUndefined();
  expect(bed.drawSiteProp).not.toBe(dry);
  expect(site.water.fired).toBe(false);
  hit(closedRoad[1]);
  expect(site.next()).toContain('County road reopened');
  for (const p of [...pools, townside.windmill, townside.trailer, site.entrance.bench, site.entrance.wall]) hit(p);
  site.generators.forEach(hit);
  run(1);
  expect(solar.broken).toBe(false);
  hit(solar);
  hit(site.water.triggers[1]);
  run(22);
  expect(site.water.level).toBe(1);
  expect(site.output()).toBe(0);
  expect(
    [solar, ...pools, townside.windmill, townside.trailer, site.entrance.bench, site.entrance.wall].every(
      (p) => p.broken,
    ),
  ).toBe(true);
});

it('sheds the footing before the rim and keeps the shell attached to movable rubble', () => {
  const { site, town, fx, dozer } = visiting();
  const {
    tower,
    works: { shell },
  } = site;
  const state = tower.monument!;
  state.phase = 'falling';
  state.dx = -0.6;
  state.dy = 0.8;
  let brokenLegs = 0,
    brokenRim = 0;
  for (let tick = 0; tick < 290; tick++) {
    stepStructures([tower], 1 / 60, fx, []);
    town.stepSite!(dozer, 1 / 60, fx, []);
    if (tick === 104) {
      for (const s of shell.sections)
        if (s.mesh.released) {
          if (!s.course) brokenLegs++;
          if (s.course === 5) brokenRim++;
        }
    }
  }
  expect(brokenLegs).toBeGreaterThan(0);
  expect(brokenRim).toBe(0);
  expect(shell.sections.every((s) => s.mesh.released && !s.mesh.airborne)).toBe(true);
  const debris = town.rubble.filter((r) => r.siteMesh && r.material === 'concrete');
  expect(debris).toHaveLength(60);
  const before = shell.sections.map((s) => s.mesh.center[0]);
  debris[0].x += 1;
  town.stepSite!(dozer, 1 / 60, fx, []);
  expect(shell.sections.filter((s, i) => Math.abs(s.mesh.center[0] - before[i] - 1) < 0.001)).toHaveLength(1);
});
