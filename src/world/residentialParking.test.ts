import { describe, expect, it } from 'vitest';
import { campaignLevelById } from '../game/campaign';
import { createTraffic, trafficConfigFor } from '../vehicle/traffic';
import { ParticlePool } from '../fx/particles';
import { SIM_DT } from '../game/constants';
import { aabbOverlap, orientedRect, pointInPoly } from '../game/math';
import { Rng, mixSeed } from '../game/rng';
import { vehicleFaces } from '../render/modularVehicle';
import { vehicleDefinition } from '../vehicle/definitions';
import { createDozer } from '../vehicle/dozer';
import { createVehicle, resetVehicleIds } from '../vehicle/runtime';
import { stepDebris } from '../sim/debris';
import type { WorldEvent } from '../structure/types';
import { spawnAsset } from './catalog';
import { boxBounds, boxContact, stepVehicleWorld, vehicleBoxes, vehicleLoadBox } from '../vehicle/world';
import { completeLot } from './parcels';
import { parkHousehold } from './residentialParking';
import { linePoints, projectPointToPolyline, pt, RoadBuilder } from './roads';
import { createTown } from './town';

function driveway(angle = 0, length = 11) {
  const town = createTown();
  town.roadCar = null;
  town.buildings = []; town.props = []; town.vehicles = []; town.features = [];
  const b = new RoadBuilder();
  const arrival = b.node(16, 16, 0), join = b.node(16 - Math.cos(angle) * 14, 16 - Math.sin(angle) * 14, 0);
  const drive = b.segment(join, arrival, linePoints(pt(join), pt(arrival)),
    { roadClass: 'driveway', width: 1.95, layer: 0 });
  town.network = b.finish();
  const lot = completeLot({ id: 'home', x: 0, y: 0, w: 32, d: 32, heading: 0, identity: 'residence',
    accessId: '', templateId: '', zone: 'residential', drivewayId: drive.id,
    boundary: orientedRect(16 - Math.cos(angle) * length / 2, 16 - Math.sin(angle) * length / 2, angle, length, 10) });
  function place(seed = 1, household = 'mechanic') {
    town.vehicles = [];
    return parkHousehold(town, lot, household, 'US-WI', new Rng(seed), box =>
      orientedRect(box.x + box.w / 2, box.y + box.d / 2, 0, box.w, box.d).every(p => pointInPoly(p.x, p.y, lot.boundary)));
  }
  return { town, lot, drive, place };
}

describe('off-street household vehicles', () => {
  it('aligns to the actual access ribbon in all directions, with room at the landing and between cars', () => {
    for (const angle of [0, .38, 1.3, -Math.PI / 2, Math.PI, 3.7]) {
      const { town, place, drive } = driveway(angle);
      const counts = new Set<number>();
      for (let i = 0; i < 32; i++) {
        const parked = place(mixSeed(i), 'family');
        counts.add(parked.length);
        expect(parked).toHaveLength(town.vehicles.length);
        for (const [j, v] of town.vehicles.entries()) {
          const def = vehicleDefinition(v.definitionId);
          expect(Math.sin(v.heading - angle)).toBeCloseTo(0);
          expect(projectPointToPolyline(drive.points, v.x, v.y).dist + def.width / 2).toBeLessThan(drive.width / 2);
          expect(Math.hypot(v.x - 16, v.y - 16) - def.length / 2).toBeGreaterThan(.6);
          const r = parked[j]!;
          for (const p of vehicleBoxes(v).map(boxBounds)) {
            expect(p.x >= r.x && p.x + p.w <= r.x + r.w && p.y >= r.y && p.y + p.d <= r.y + r.d).toBe(true);
          }
          for (const other of parked.slice(j + 1))
            expect(aabbOverlap(r.x, r.y, r.w, r.d, other.x, other.y, other.w, other.d)).toBe(false);
        }
      }
      expect([...counts].sort()).toEqual([0, 1, 2]);
    }
  });

  it('downsizes for short drives and skips obstructed, tiny, or missing drives', () => {
    const { town, place, lot } = driveway(0, 3.1);
    expect(place(1, 'angler')).toHaveLength(1);
    expect(town.vehicles[0]!.definitionId).toBe('hatchback');
    expect(driveway(0, 2.3).place()).toEqual([]);
    expect(parkHousehold(town, lot, 'angler', 'US-WI', new Rng(1), () => false)).toEqual([]);
    lot.drivewayId = '';
    expect(place()).toEqual([]);
  });

  it('recreates the paint, project and winter look without consuming traffic IDs', () => {
    const { town, place } = driveway();
    resetVehicleIds();
    place();
    const car = town.vehicles[0]!;
    expect(car).toMatchObject({ lotId: 'home', definitionId: 'car', sleeping: true, routeStatus: 'parked',
      autonomous: false, residential: { project: true, snow: false } });
    expect(car.traffic).toBeUndefined();
    expect(car.id).toBeLessThan(0);
    expect(createVehicle('car', 2, 2).id).toBe(1);
    resetVehicleIds();
    place();
    expect(town.vehicles[0]).toEqual(car);
    town.look = 'winter';
    place();
    const snow = town.vehicles[0]!;
    expect(snow.residential?.snow).toBe(true);
    const roof = (v: typeof car) => vehicleFaces(v).filter(f => f.part === 'roof').map(f => f.color);
    expect(roof(snow)).not.toEqual(roof(car));
    snow.revision++;
    expect(roof(snow)).toEqual(roof(car));
  });

  it('does not reserve traffic lane spawns until a parked car is knocked out of its space', () => {
    const town = createTown({ district: 'd30', campaign: campaignLevelById('suburb'), seed: 19 });
    const traffic = () => {
      resetVehicleIds();
      createTraffic(town, trafficConfigFor(town));
      return town.vehicles.filter(v => v.traffic).map(v => [v.id, v.x, v.y, v.definitionId]);
    };
    town.vehicles = [];
    const baseline = traffic(), first = town.vehicles[0]!;
    expect(baseline.length).toBeGreaterThan(0);
    const car = createVehicle('car', first.x - 3.8 * Math.sin(first.heading), first.y + 3.8 * Math.cos(first.heading),
      first.heading, 0, { paint: 0x222222, project: false, snow: false });
    town.vehicles = [car];
    expect(traffic()).toEqual(baseline);
    car.revision++;
    car.x = first.x;
    car.y = first.y;
    town.vehicles = [car];
    expect(traffic()).not.toEqual(baseline);
  });

  it.each([['patio-chair', 3, true], ['boat-trailer', 2, false], ['boat-trailer', 6, true]] as const)(
    'applies a parked car impact to a %s at speed %i once, with no cash', (id, speed, breaks) => {
      const { town } = driveway();
      const car = createVehicle('car', 14, 14, 0, 0, { paint: 0x667377, project: false, snow: false });
      const prop = spawnAsset(id, 15.22, 14);
      prop.y -= prop.d / 2;
      prop.residential = true;
      town.props.push(prop);
      town.vehicles.push(car);
      car.vx = speed;
      car.sleeping = false;
      const far = createDozer(30, 30, 0), particles = new ParticlePool(), events: WorldEvent[] = [];
      let cash = 0;
      for (let i = 0; i < 300; i++) {
        stepDebris(town, far, particles, events, 1, SIM_DT);
        cash += stepVehicleWorld(town, far, particles, events, SIM_DT);
      }
      expect(prop.hp).toBeLessThan(prop.maxHp);
      expect(prop.broken).toBe(breaks);
      expect(events.filter(e => e.kind === 'snap')).toHaveLength(breaks ? 1 : 0);
      expect(car.sleeping).toBe(true);
      expect(cash).toBe(0);
    });

  it('passes a shove to the second car in tandem and settles without penetration', () => {
    const { town } = driveway();
    const car = (x: number) => createVehicle('car', x, 14, 0, 0, { paint: 0x667377, project: false, snow: false });
    const first = car(14), next = car(16.8);
    town.vehicles.push(first, next);
    first.sleeping = false;
    first.vx = 7;
    const far = createDozer(30, 30, 0), pool = new ParticlePool();
    for (let i = 0; i < 300; i++) stepVehicleWorld(town, far, pool, [], SIM_DT);
    expect(next.x).toBeGreaterThan(17);
    expect(first.sleeping && next.sleeping).toBe(true);
    for (const a of vehicleBoxes(first)) for (const b of vehicleBoxes(next)) {
      expect(boxContact(a, b)?.depth ?? 0).toBeLessThan(.001);
    }
  });

  it('keeps sleeping collision boxes live, wakes when pushed, and pays nothing on destruction', () => {
    const { town, place } = driveway();
    place(1);
    const v = town.vehicles[0]!, pool = new ParticlePool(), start = v.x;
    town.vehicles = [v];
    const far = createDozer(30, 30, 0), boxes = vehicleBoxes(v);
    stepVehicleWorld(town, far, pool, [], SIM_DT);
    expect(vehicleBoxes(v)).toBe(boxes);
    expect(v.sleeping).toBe(true);
    const dozer = createDozer(start - 1.45, v.y, 0);
    dozer.vx = 8;
    stepVehicleWorld(town, dozer, pool, [], SIM_DT);
    expect(v.sleeping).toBe(false);
    expect(v.x).toBeGreaterThan(start);
    expect(vehicleBoxes(v)).not.toBe(boxes);
    vehicleLoadBox(town, { x: v.x - 3, y: v.y - 3, w: 6, d: 6 }, 1, 30, 'test-load');
    let cash = 0;
    for (let i = 0; i < 120; i++) cash += stepVehicleWorld(town, far, pool, [], SIM_DT);
    expect(v.status).toBe('wreck');
    expect(v.sleeping).toBe(true);
    expect(cash).toBe(0);
    expect(v.pendingCash).toBe(0);
  });
});
