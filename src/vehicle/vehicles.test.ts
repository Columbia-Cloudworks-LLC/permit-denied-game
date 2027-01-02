import { describe, expect, it } from 'vitest';
import { VEHICLES, vehicleDefinition, validateVehicle } from './definitions';
import { assemblyMass, createVehicle, CRUSH, detachedRoot, hitVehicle, parkVehicle, partPose, scanPartPose, pushMass, runVehicle, stepDetached, stepVehicle } from './runtime';
import { boxContact, vehicleBoxes, stepVehicleWorld, vehicleLoad, vehicleLoadAlong, vehicleLoadBox, vehicleStats } from './world';
import { createTown } from '../world/town';
import { createDozer, stepDozer } from './dozer';
import { ParticlePool } from '../fx/particles';
import { restoreBay, testVehicleImpact, yardVehicleRoute, runYardFleet } from '../world/testYard';
import { SIM_DT, DEBRIS } from '../game/constants';
import type { VehicleContact } from './types';
import { createRoadVehicle, replaceRoadVehicle } from './roadVehicle';
function contact(v: ReturnType<typeof createVehicle>, id: string, impulse = 8): VehicleContact {
    const d = vehicleDefinition(v.definitionId), p = partPose(v, d.parts.findIndex(p => p.id === id));
    return { x: p.x, y: p.y, z: p.z + p.height * .5, nx: 0, ny: 1, nz: 0, impulse, source: 'test' };
}
const empty = () => { const t = createTown(); t.buildings = []; t.props = []; t.vehicles = []; t.roadCar = null; t.rubble = []; return t; };
describe('modular vehicle contract', () => {
    it('reuses a pose for collision scans without mutating parent or retained poses', () => {
        const car = createVehicle('car',11,17,.45);
        const retained = car.parts.map((_,i)=>partPose(car,i));
        const copy = structuredClone(retained);
        const slot = scanPartPose(car,0);
        for (const detached of [false,true,false]) {
            car.parts[0].detached = detached;
            car.parts[0].bendY += .02;
            car.heading += .021;
            for (let i = 0; i < car.parts.length; i++) {
                const value = scanPartPose(car,i);
                expect(value).toBe(slot);
                expect(value).toEqual(partPose(car,i));
            }
        }
        expect(retained).toEqual(copy);
    });
    it('keeps parked solids until moved or loaded, then wakes without changing identity or paying a household bounty', () => {
        const t = empty(), d = createDozer(2, 2, 0), particles = new ParticlePool();
        const parked = createVehicle('car', 23, 18, 0, 0, { project: false, snow: false, paint: 0 });
        t.vehicles.push(parked);
        const tick = () => stepVehicleWorld(t, d, particles, [], SIM_DT);
        tick();
        const boxes = vehicleBoxes(parked);
        tick();
        expect(vehicleStats.indexedParts).toBe(0);
        expect(vehicleStats.parkedParts).toBe(boxes.length);
        parked.x += 3;
        parked.heading = Math.PI / 2;
        tick();
        expect(vehicleStats.indexedParts).toBe(boxes.length);
        expect(vehicleBoxes(parked)[0]!.x).toBeCloseTo(26);
        vehicleLoadBox(t, { x: 24, y: 16, w: 4, d: 4 }, 3, 150, 'structure');
        expect(parked.sleeping).toBe(false);
        for (let i = 0; i < 60; i++) expect(tick()).toBe(0);
        expect(parked.status).toBe('wreck');
        expect(t.vehicles[0]).toBe(parked);
    });

    it('reuses an active rigid snapshot without mutating the frozen pre-contact geometry', () => {
        const v = createVehicle('pickup', 43, 23, .27);
        v.sleeping = false;
        v.control = { steer: .2, speed: 4, accel: 3 };
        let boxes = vehicleBoxes(v);
        for (const key of ['x', 'y', 'heading', 'steer', 'roll', 'pitch', 'elev', 'scale', 'revision'] as const) {
            expect(vehicleBoxes(v)).toBe(boxes);
            const before = boxes.map(b => [b.x, b.y, b.z, b.heading, b.w, b.d, b.h]);
            v[key] += key === 'revision' ? 1 : .05;
            const next = vehicleBoxes(v);
            expect(next, key).not.toBe(boxes);
            expect(boxes.map(b => [b.x, b.y, b.z, b.heading, b.w, b.d, b.h])).toEqual(before);
            expect(next).toEqual(vehicleBoxes({ ...v }));
            boxes = next;
        }
        stepVehicle(v, SIM_DT);
        expect(vehicleBoxes(v)).not.toBe(boxes);

        const loose = v.parts[2]!;
        loose.detached = true;
        const detached = vehicleBoxes(v);
        loose.x += 2;
        expect(vehicleBoxes(v)).not.toBe(detached);
        const trailer = createVehicle('tractor-trailer', 3, 8);
        expect(vehicleBoxes(trailer)).not.toBe(vehicleBoxes(trailer));
    });

    it('removes a sleeping assembly before another car crosses its old position', () => {
        const t = empty(), d = createDozer(2, 2, 0), particles = new ParticlePool();
        const old = createVehicle('car', 20, 20);
        t.vehicles.push(old);
        stepVehicleWorld(t, d, particles, [], SIM_DT);
        const moving = createVehicle('car', old.x, old.y);
        moving.sleeping = false;
        moving.vx = 6;
        t.vehicles[0] = moving;
        stepVehicleWorld(t, d, particles, [], SIM_DT);
        expect(vehicleStats.contacts).toBe(0);
        expect(old.revision).toBe(0);
        expect(moving.x).toBeGreaterThan(20);
    });

    it('replaces repeated road demos without removing placed or followed yard vehicles', () => {
        const town = empty(), placed = createVehicle('tractor', 12, 10);
        town.vehicles.push(placed); town.roadCar = placed;
        const pool = new ParticlePool(), dozer = createDozer(2, 2, 0);
        let previous;
        for (let i = 0; i < 5; i++) {
            const demo = createRoadVehicle(20, 20);
            replaceRoadVehicle(town, demo);
            stepVehicleWorld(town, dozer, pool, [], SIM_DT);
            expect(town.vehicles).toEqual([placed, demo]);
            expect(town.roadCar).toBe(demo);
            if (previous) expect(town.vehicles).not.toContain(previous);
            previous = demo;
        }
    });
    it('collides with an older sleeping wreck even when the wreck skips its own simulation',()=>{
        const t=empty(),wreck=createVehicle('car',14,10),moving=createVehicle('car',11.5,10),pool=new ParticlePool();
        wreck.status='wreck';wreck.sleeping=true;t.vehicles.push(wreck,moving);moving.vx=6;moving.sleeping=false;
        for(let i=0;i<90;i++)stepVehicleWorld(t,createDozer(2,2,0),pool,[],SIM_DT);
        expect(moving.x).toBeLessThan(wreck.x-1);expect(wreck.x).toBeGreaterThan(14);
    });
    it('discovers twenty-three configurations with two paints and validated mass budgets', () => {
        expect(VEHICLES).toHaveLength(23);
        for (const d of VEHICLES) {
            expect(() => validateVehicle(d)).not.toThrow();
            expect(d.paints).toHaveLength(2);
            expect(d.parts.length).toBeLessThanOrEqual(16);
        }
        const d = structuredClone(VEHICLES[0]!);
        d.parts[1]!.parent = d.parts[1]!.id;
        expect(() => validateVehicle(d)).toThrow(/cycle/);
    });
    it('hits the contacted wheel, leaves the other side intact and deduplicates blade samples', () => {
        const a = createVehicle('tractor', 10, 10), b = createVehicle('tractor', 10, 10), c = contact(a, 'wheel-1--1', 3);
        hitVehicle(a, [c, c, c, c]);
        hitVehicle(b, [c]);
        expect(a.parts).toEqual(b.parts);
        const def = vehicleDefinition('tractor'), near = def.parts.findIndex(p => p.id === 'wheel-1--1'), far = def.parts.findIndex(p => p.id === 'wheel-1-1');
        expect(a.parts[near]!.damage).toBeGreaterThan(0);
        expect(a.parts[far]!.damage).toBe(0);
    });
    it('resolves the same region after rotating the vehicle', () => {
        const a = createVehicle('tractor', 10, 10, 0), b = createVehicle('tractor', 10, 10, Math.PI / 2);
        hitVehicle(a, [contact(a, 'wheel-1--1', 3)]);
        hitVehicle(b, [contact(b, 'wheel-1--1', 3)]);
        expect(a.parts.map(p => p.damage)).toEqual(b.parts.map(p => p.damage));
    });
    it('moves under gentle impact and accumulates permanent damage under sustained pressure', () => {
        const v = createVehicle('car', 10, 10), c = contact(v, 'cab', .2);
        hitVehicle(v, [c]);
        expect(v.vy).toBeGreaterThan(0);
        expect(v.parts.every(p => p.damage === 0)).toBe(true);
        hitVehicle(v, [{ ...c, impulse: 0, load: 24, dt: .5 }]);
        // The body folds toward the new damage over a moment, then keeps it.
        for (let i = 0; i < 60; i++) stepVehicle(v, SIM_DT);
        const damage = v.parts.map(p => p.damage);
        expect(damage.some(n => n > 0)).toBe(true);
        for (let i = 0; i < 60; i++) stepVehicle(v, SIM_DT);
        expect(v.parts.map(p => p.damage)).toEqual(damage);
    });
    it('detaches a parent with its children without duplicating mass', () => {
        const v = createVehicle('combine', 10, 10), d = vehicleDefinition('combine');
        hitVehicle(v, [contact(v, 'header', 50)]);
        const mast = d.parts.findIndex(p => p.id === 'header'), fork = d.parts.findIndex(p => p.id === 'feeder');
        expect(v.parts[mast]!.detached).toBe(true);
        expect(detachedRoot(v, fork)).toBe(mast);
        const roots = v.parts.flatMap((s, i) => s.detached ? [i] : []);
        expect(assemblyMass(v) + roots.reduce((n, i) => n + assemblyMass(v, i), 0)).toBeCloseTo(d.mass, 8);
        v.parts[mast]!.x += 2;
        expect(partPose(v, fork).x).toBeGreaterThan(11);
    });
    it('disables propulsion after engine failure; wreck reward is paid once', () => {
        const tractor = createVehicle('tractor', 10, 10);
        hitVehicle(tractor, [contact(tractor, 'engine', 400)]);
        expect(tractor.status).not.toBe('operational');
        const v = createVehicle('car', 10, 10);
        hitVehicle(v, [contact(v, 'engine', 100)]);
        for (let i = 0; i < 20; i++) stepVehicle(v, SIM_DT);
        expect(v.status).not.toBe('operational');
        for (let i = 0; i < 8; i++)
            testVehicleImpact(v, 'overhead', 30);
        for (let i = 0; i < 60; i++) stepVehicle(v, SIM_DT);
        expect(v.status).toBe('wreck');
        const cash = v.pendingCash;
        testVehicleImpact(v, 'overhead', 30);
        expect(v.pendingCash).toBe(cash);
        expect(cash).toBe(vehicleDefinition('car').cash);
        const x = v.x;
        runVehicle(v, [{ x: 30, y: 10 }]);
        expect(v.autonomous).toBe(false);
        expect(v.x).toBe(x);
    });
    it.each(VEHICLES.map(d => d.id))('drives %s and settles after parking', id => {
        const v = createVehicle(id, 10, 10);
        yardVehicleRoute(v);
        for (let i = 0; i < 360; i++)
            stepVehicle(v, SIM_DT);
        expect(Math.hypot(v.x - 10, v.y - 10)).toBeGreaterThan(2);
        expect(v.parts.every((_, i) => Number.isFinite(partPose(v, i).x))).toBe(true);
        parkVehicle(v);
        for (let i = 0; i < 300; i++)
            stepVehicle(v, SIM_DT);
        expect(v.sleeping).toBe(true);
    });
    it('articulates a trailer and releases it at the hitch', () => {
        const v = createVehicle('tractor-trailer', 10, 10);
        const wheel = vehicleDefinition(v.definitionId).parts.findIndex(p=>p.id==='trailer-wheel-1');
        expect(partPose(v,wheel).z).toBe(0);
        yardVehicleRoute(v);
        for (let i = 0; i < 240; i++)
            stepVehicle(v, SIM_DT);
        const i = vehicleDefinition(v.definitionId).parts.findIndex(p => p.role === 'trailer');
        expect(Math.abs(v.parts[i]!.heading)).toBeGreaterThan(.01);
        expect(Math.abs(v.parts[i]!.heading)).toBeLessThanOrEqual(.8);
        hitVehicle(v, [contact(v, 'trailer', 100)]);
        expect(v.parts[i]!.detached).toBe(true);
        expect(assemblyMass(v, i)).toBeGreaterThan(0);
    });
    it('bounds detached bodies, preserves overflow and wakes on another hit', () => {
        const v = createVehicle('tractor-trailer', 10, 10);
        testVehicleImpact(v, 'overhead', 60);
        const detached = v.parts.filter(p => p.detached).length;
        expect(detached).toBeGreaterThan(0);
        stepDetached(v, .02, { remaining: 0 }, () => 0);
        expect(v.parts.filter(p => p.detached)).toHaveLength(detached);
        expect(v.parts.filter(p => p.detached).every(p => p.sleeping && p.z === 0)).toBe(true);
        const i = v.parts.findIndex(p => p.detached);
        hitVehicle(v, [contact(v, vehicleDefinition(v.definitionId).parts[i]!.id, 1)]);
        expect(v.parts[i]!.sleeping).toBe(false);
    });
    it('preserves deck separation and uses oriented collision', () => {
        const a = { x: 0, y: 0, w: 4, d: 1, z: 0, h: 1, heading: Math.PI / 2 };
        expect(boxContact(a, { ...a, x: 1.5, heading: 0 })).toBeDefined();
        expect(boxContact(a, { ...a, z: 3 })).toBeUndefined();
        expect(boxContact(a, { ...a, x: 3 })).toBeUndefined();
    });
    it('makes the dozer dent and push a parked car through production contact', () => {
        const t = empty(), v = createVehicle('car', 10, 10), dozer = createDozer(7.8, 10, 0), pool = new ParticlePool();
        t.vehicles.push(v);
        dozer.bladeDown = true;
        for (let i = 0; i < 120; i++) {
            dozer.vx = 2.5;
            dozer.x += 2.5 * SIM_DT;
            stepVehicleWorld(t, dozer, pool, [], SIM_DT);
        }
        expect(v.parts.some(p => p.damage > 0)).toBe(true);
        expect(v.x).toBeGreaterThan(10);
        expect(v.parts.every(p => Number.isFinite(p.damage))).toBe(true);
    });
    it('resolves a head-on collision with damage and prevents vehicles crossing through each other', () => {
        const t = empty(), a = createVehicle('car', 10, 10), b = createVehicle('car', 13, 10, Math.PI), pool = new ParticlePool();
        t.vehicles.push(a, b);
        a.vx = 6;
        b.vx = -6;
        a.sleeping = b.sleeping = false;
        for (let i = 0; i < 120; i++)
            stepVehicleWorld(t, createDozer(2, 2, 0), pool, [], SIM_DT);
        expect(a.x).toBeLessThan(b.x);
        expect(a.parts.some(p => p.damage > 0) || b.parts.some(p => p.damage > 0)).toBe(true);
        expect(b.x - a.x).toBeGreaterThan(1.2);
    });
    it('brakes, retries and reports a blocked route without teleporting', () => {
        const v = createVehicle('car', 10, 10);
        runVehicle(v, [{ x: 30, y: 10 }]);
        for (let i = 0; i < 1200; i++)
            stepVehicle(v, SIM_DT, true);
        expect(v.routeStatus).toBe('blocked');
        expect(v.autonomous).toBe(false);
        expect(Math.hypot(v.x - 10, v.y - 10)).toBeLessThan(6);
    });
    it('loads only the vehicles along a line, not those beside its midpoint', () => {
        const t = empty(), onLine = createVehicle('car', 20, 10), beside = createVehicle('car', 15, 18);
        t.vehicles.push(onLine, beside);
        for (let i = 0; i < 8; i++)
            vehicleLoadAlong(t, 10, 10, 30, 10, 20, 1.6, 30, 'mast');
        const pool = new ParticlePool();
        for (let i = 0; i < 60; i++) stepVehicleWorld(t, createDozer(2, 2, 0), pool, [], SIM_DT);
        expect(onLine.status).toBe('wreck');
        expect(beside.status).not.toBe('wreck');
    });
    it('loads only the vehicles inside a box, not those just past its end', () => {
        const t = empty(), inside = createVehicle('car', 20, 10), past = createVehicle('car', 28, 10);
        t.vehicles.push(inside, past);
        for (let i = 0; i < 8; i++)
            vehicleLoadBox(t, { x: 16, y: 7, w: 8, d: 6 }, 20, 30, 'span');
        const pool = new ParticlePool();
        for (let i = 0; i < 60; i++) stepVehicleWorld(t, createDozer(2, 2, 0), pool, [], SIM_DT);
        expect(inside.status).toBe('wreck');
        expect(past.status).not.toBe('wreck');
    });
    it('routes downward loads through production damage and retains the wreck', () => {
        const t = empty(), v = createVehicle('car', 10, 10);
        t.vehicles.push(v);
        for (let i = 0; i < 8; i++)
            vehicleLoad(t, 10, 10, 20, 4, 30, 'slab');
        const pool = new ParticlePool();
        let cash = 0;
        for (let i = 0; i < 60; i++) cash += stepVehicleWorld(t, createDozer(2, 2, 0), pool, [], SIM_DT);
        expect(v.status).toBe('wreck');
        // A load from above flattens the roof rather than folding a side in.
        expect(v.compact.top).toBeGreaterThan(.9);
        expect(cash).toBe(vehicleDefinition('car').cash);
        expect(t.vehicles).toContain(v);
        expect(stepVehicleWorld(t, createDozer(2, 2, 0), pool, [], SIM_DT)).toBe(0);
    });
    it('restores owned moving wrecks without removing a neighbor', () => {
        const t = createTown({ yard: true }), b = t.yard!.bays.find(b => b.vehicle?.definitionId === 'tractor')!, neighbor = t.vehicles.find(v => v !== b.vehicle)!;
        const old = b.vehicle!;
        old.x += 50;
        testVehicleImpact(old, 'overhead', 70);
        restoreBay(t, b, new ParticlePool());
        expect(t.vehicles).not.toContain(old);
        expect(t.vehicles).toContain(neighbor);
        expect(b.vehicle!.status).toBe('operational');
    });
    it('runs the whole fleet in their production yard bays without self damage', () => {
        const t = createTown({ yard: true }), fleet = t.yard!.bays.flatMap(b => b.vehicle ? [b.vehicle] : []), starts = fleet.map(v => ({ x: v.x, y: v.y }));
        runYardFleet(t);
        const pool = new ParticlePool();
        // Each bay starts half a second after the one before it; the last of the fleet needs its turn too.
        // The route is a loop back to the bay, so measure the farthest each one got rather than where it ended.
        const reach = fleet.map(() => 0);
        for (let i = 0; i < 360 + fleet.length * 30; i++) {
            stepVehicleWorld(t, createDozer(2, 2, 0), pool, [], SIM_DT);
            for (let n = 0; n < fleet.length; n++) reach[n] = Math.max(reach[n]!, Math.hypot(fleet[n]!.x - starts[n]!.x, fleet[n]!.y - starts[n]!.y));
        }
        for (let i = 0; i < fleet.length; i++) {
            expect(fleet[i]!.status, fleet[i]!.definitionId).toBe('operational');
            expect(reach[i], fleet[i]!.definitionId).toBeGreaterThan(3);
        }
    });
    it('bounds a 120-wreck yard with twelve active vehicles', () => {
        const t = empty();
        t.maxX = 160;
        t.maxY = 160;
        for (let i = 0; i < 132; i++) {
            const v = createVehicle(VEHICLES[i % 12]!.id, 10 + (i % 12) * 10, 10 + Math.floor(i / 12) * 12);
            if (i < 120) {
                for (let j = 0; j < 5; j++)
                    testVehicleImpact(v, 'overhead', 40);
                stepDetached(v, .02, { remaining: 0 }, () => 0);
                v.sleeping = true;
            }
            else
                runVehicle(v, [{ x: v.x + 5, y: v.y }]);
            t.vehicles.push(v);
        }
        const pool = new ParticlePool(), times: number[] = [];
        for (let i = 0; i < 90; i++) {
            const start = performance.now();
            stepVehicleWorld(t, createDozer(2, 2, 0), pool, [], SIM_DT);
            times.push(performance.now() - start);
        }
        expect(t.vehicles).toHaveLength(132);
        expect(vehicleStats.detached).toBeLessThanOrEqual(DEBRIS.activeCap);
        expect(t.vehicles.every(v => Number.isFinite(v.x) && Number.isFinite(v.y))).toBe(true);
        times.sort((a, b) => a - b);
        console.log(JSON.stringify({ scenario: '120-wrecks-12-active', p95Ms: times[Math.floor(times.length * .95)], ...vehicleStats }));
    });
    it('crushes a car the dozer rams instead of breaking it apart, and leaves a heavy wreck', () => {
        const ram = (id: string) => {
            const t = empty(), v = createVehicle(id, 22, 10, Math.PI / 2), dozer = createDozer(8, 10, 0), pool = new ParticlePool();
            t.vehicles.push(v);
            const fresh = v.parts.map((_, i) => partPose(v, i));
            for (let i = 0; i < 240; i++) {
                stepDozer(dozer, { throttle: 1, steer: 0, blade: true }, SIM_DT);
                stepVehicleWorld(t, dozer, pool, [], SIM_DT);
            }
            return { v, d: vehicleDefinition(id), fresh };
        };
        const car = ram('car'), loose = car.v.parts.flatMap((s, i) => s.detached ? [car.d.parts[i]!.role] : []);
        expect(car.d.crushable).toBe(true);
        expect(car.v.status).toBe('wreck');
        expect(car.v.compact.amount).toBeCloseTo(1, 5);
        // Struck on its side: that side folds in, the roof sags, and nothing but a wheel or two comes away.
        expect(car.v.compact.sideP + car.v.compact.sideN).toBeGreaterThan(.8);
        expect(loose.length).toBeLessThanOrEqual(2);
        expect(loose.every(role => role === 'wheel')).toBe(true);
        const cab = car.d.parts.findIndex(p => p.id === 'cab'), now = partPose(car.v, cab);
        expect(now.width).toBeLessThan(car.fresh[cab]!.width * .75);
        expect(now.height).toBeLessThan(car.fresh[cab]!.height * .85);
        expect(pushMass(car.v)).toBeCloseTo(assemblyMass(car.v) * (1 + CRUSH.heft), 5);
        // A vehicle the dozer's own size keeps the break-apart damage.
        const truck = ram('box-truck');
        expect(truck.d.crushable).toBe(false);
        expect(truck.v.compact.amount).toBe(0);
        expect(truck.v.parts.some(p => p.detached)).toBe(true);
    });
    it('sheds at most two wheels however a car is crushed, and takes more shoving once it is', () => {
        for (let n = 0; n < 12; n++) {
            const v = createVehicle(n % 2 ? 'car' : 'pickup', 10, 10), d = vehicleDefinition(v.definitionId);
            testVehicleImpact(v, n % 3 === 0 ? 'front' : n % 3 === 1 ? 'side' : 'rear', 200);
            for (let i = 0; i < 90; i++) stepVehicle(v, SIM_DT);
            expect(v.compact.amount).toBeCloseTo(1, 5);
            const loose = v.parts.flatMap((s, i) => s.detached ? [d.parts[i]!.role] : []);
            expect(loose.length).toBeLessThanOrEqual(2);
            expect(loose.every(role => role === 'wheel')).toBe(true);
        }
        const fresh = createVehicle('car', 10, 10), crushed = createVehicle('car', 10, 10);
        testVehicleImpact(crushed, 'front', 200);
        for (let i = 0; i < 90; i++) stepVehicle(crushed, SIM_DT);
        crushed.vx = crushed.vy = 0;
        hitVehicle(fresh, [contact(fresh, 'frame', 2)]);
        hitVehicle(crushed, [contact(crushed, 'frame', 2)]);
        expect(crushed.vy).toBeGreaterThan(0);
        expect(crushed.vy).toBeLessThan(fresh.vy * .4);
    });
    it('shrugs off a fender-bender between two cars', () => {
        const t = empty(), a = createVehicle('car', 10, 10), b = createVehicle('car', 13, 10, Math.PI), pool = new ParticlePool();
        t.vehicles.push(a, b);
        a.vx = 2.5;
        b.vx = -2.5;
        a.sleeping = b.sleeping = false;
        for (let i = 0; i < 120; i++)
            stepVehicleWorld(t, createDozer(2, 2, 0), pool, [], SIM_DT);
        expect(a.compact.target).toBe(0);
        expect(b.compact.target).toBe(0);
        expect(a.status).toBe('operational');
    });
    it('gives the excavator a scoop bucket parented through a stick pivot', () => {
        const d = vehicleDefinition('excavator');
        const byId = (id: string) => d.parts.find(p => p.id === id)!;
        expect(byId('boom').parent).toBe('arm');
        expect(byId('coupler').parent).toBe('boom');
        expect(byId('bucket').parent).toBe('coupler');
        expect(['bucket-floor', 'bucket-lip', 'bucket-side--1', 'bucket-side-1'].every(id => byId(id).parent === 'bucket')).toBe(true);
        expect(byId('bucket').shape).toBe('box');
        expect(byId('bucket').height).toBeGreaterThan(byId('bucket-floor').height * 3);
        expect(byId('bucket').width).toBeLessThan(d.width * .4);
        expect(byId('bucket-floor').x).toBeGreaterThan(byId('bucket').x);
        expect(byId('bucket-lip').x).toBeGreaterThan(byId('bucket-floor').x);
        const a = createVehicle('excavator', 0, 0, 0, 0), b = createVehicle('excavator', 0, 0, 0, 1);
        expect(a.parts.map((_, i) => partPose(a, i)).map(p => [p.x, p.y, p.z, p.length, p.width, p.height, p.pitch]))
            .toEqual(b.parts.map((_, i) => partPose(b, i)).map(p => [p.x, p.y, p.z, p.length, p.width, p.height, p.pitch]));
        const aabb = (id: string) => {
            const i = d.parts.findIndex(p => p.id === id), p = d.parts[i]!, q = partPose(a, i);
            const xs: number[] = [], ys: number[] = [], zs: number[] = [];
            for (const la of [-q.length / 2, q.length / 2])
                for (const lb of [-q.width / 2, q.width / 2])
                    for (const t of [0, 1]) {
                        const top = q.height * (p.shape === 'slope' ? 1 - .4 * (la / q.length + .5) : 1);
                        xs.push(q.x + la); ys.push(q.y + lb); zs.push(q.z + top * t + q.pitch * la);
                    }
            return { minX: Math.min(...xs), maxX: Math.max(...xs), minY: Math.min(...ys), maxY: Math.max(...ys), minZ: Math.min(...zs), maxZ: Math.max(...zs) };
        };
        const overlap = (u: ReturnType<typeof aabb>, v: ReturnType<typeof aabb>) =>
            u.minX <= v.maxX && u.maxX >= v.minX && u.minY <= v.maxY && u.maxY >= v.minY && u.minZ <= v.maxZ && u.maxZ >= v.minZ;
        expect(overlap(aabb('boom'), aabb('coupler'))).toBe(true);
        expect(overlap(aabb('coupler'), aabb('bucket'))).toBe(true);
        expect(overlap(aabb('bucket'), aabb('bucket-floor'))).toBe(true);
        expect(aabb('bucket-floor').minZ).toBeGreaterThan(-.02);
        expect(aabb('bucket').maxZ).toBeGreaterThan(aabb('bucket-floor').maxZ);
        hitVehicle(a, [contact(a, 'boom', 80)]);
        const boom = d.parts.findIndex(p => p.id === 'boom'), bucket = d.parts.findIndex(p => p.id === 'bucket');
        expect(a.parts[boom]!.detached).toBe(true);
        expect(detachedRoot(a, bucket)).toBe(boom);
        const dropped = createVehicle('excavator', 10, 10);
        hitVehicle(dropped, [contact(dropped, 'bucket', 80)]);
        expect(dropped.parts[bucket]!.detached).toBe(true);
        expect(detachedRoot(dropped, d.parts.findIndex(p => p.id === 'bucket-lip'))).toBe(bucket);
    });
});
