import { it, expect } from 'vitest';
import { validateRoadNetwork } from './roads';
import { ParticlePool } from '../fx/particles';
import { stepWorld } from '../sim/worldSim';
import { SIM_DT } from '../game/constants';
import { playableBounds, distanceInside } from './survey';
import { stepDozer, bladeClearance, createDozer } from '../vehicle/dozer';
import { biomeById } from './biomes';
import { climateById } from './climate';
import { countyAt, countyEnvironment } from './counties';
import { regionalPlacement } from './regionalCatalog';
import { regionById } from './regions';

import { createTown } from './town';
import { missionStreets } from './missionTestTown';
import { CITY_PLANS } from './cityPlans';

function city(id: string, index = 6) {
  const region = regionById(id)!,
    county = countyAt(region.id, index)!;
  const e = countyEnvironment(region, index);
  return createTown({
    district: 'd30',
    seed: county.seed,
    campaign: county.level,
    biome: biomeById(e.biomeId),
    climate: climateById(e.climateId),
    regional: regionalPlacement(region, index),
  });
}

// The network checks keep each fully dispatched city. Destructive tests
// need a fresh copy of its real street graph, terrain, piers and railings.
function viaductSite(id: 'US-NE' | 'US-NV') {
  const plan = CITY_PLANS[id]!;
  const town = missionStreets(plan, countyAt(id, 6)!.seed);
  plan.fitTerrain!(town);
  return town;
}

it.each(['US-NE', 'US-NV', 'US-IL'])(
  'keeps the street below %s independent',
  (id) => {
    const t = city(id),
      net = t.network,
      spans = net.segments.filter((s) => s.portals);
    expect(spans).toHaveLength(2);
    const left = spans.find((s) => s.portals![0])!,
      peak = left.points.at(-1)!;
    const d = createDozer(peak.x, peak.y, Math.PI / 2);
    expect(net.interchange!.ride(d)).toBe(false);
    expect(net.interchange!.piers.length).toBeGreaterThanOrEqual(2);
    d.heading = 0;
    for (const p of left.points) {
      d.x = p.x;
      expect(net.interchange!.ride(d)).toBe(true);
      expect(d.elev).toBeCloseTo(p.elev);
    }
    expect(
      validateRoadNetwork(net).issues.filter((issue) => spans.some((s) => issue.detail.split(' ').includes(s.id))),
    ).toEqual([]);
  },
  60000,
);

it.each(['US-IA', 'US-NV'])(
  'contains a wide blade at both edges in %s',
  (id) => {
    const t = city(id, id === 'US-IA' ? 1 : 6),
      b = playableBounds(t);
    const d = createDozer(b.minX, b.minY, Math.PI);
    d.bladeWidthMul = 1.45;
    stepWorld(t, d, new ParticlePool(), SIM_DT);
    expect(distanceInside(b, d)).toBeGreaterThanOrEqual(bladeClearance(d) - 1e-6);
  },
  60000,
);

it('closes only the damaged I-480 span', () => {
  const t = viaductSite('US-NE'),
    stack = t.network.interchange!,
    pier = stack.piers[0];
  const d = createDozer(pier.x, pier.y - 5, Math.PI / 2),
    fx = new ParticlePool();
  for (let i = 0; i < 170 && pier.age === undefined; i++) {
    stepDozer(d, { throttle: 1, steer: 0, blade: true }, SIM_DT);
    stepWorld(t, d, fx, SIM_DT);
  }
  expect(stack.drive.closures).toBe(1);
  expect(t.network.segments.filter((s) => s.cuts?.length).map((s) => s.id)).toEqual([pier.segmentId]);
}, 60000);

it('lands both ways after pushing through independent Vegas rails', () => {
  const t = viaductSite('US-NV'),
    stack = t.network.interchange!,
    fx = new ParticlePool();
  const s = t.network.segments.find((s) => s.portals?.[0])!,
    peak = s.points.at(-1)!;
  for (const sign of [1, -1]) {
    const d = createDozer(peak.x - 2, peak.y, Math.PI / 2);
    stack.ride(d, s.id);
    let spun = false,
      landed = false;
    for (let i = 0; i < 210 && !landed; i++) {
      stepDozer(d, { throttle: sign, steer: 0, blade: false }, SIM_DT);
      const result = stepWorld(t, d, fx, SIM_DT);
      if (d.fall && d.fall.angle * sign > Math.PI) spun = true;
      landed = result.events.some((e) => e.kind === 'touchdown');
    }
    expect(spun && landed).toBe(true);
    expect(d.fall).toBeUndefined();
  }
}, 60000);
