import './installCityArt';
import { vehicleShade } from './objectShade';
import { Graphics } from 'pixi.js';
import { expect, it } from 'vitest';
import { ParticlePool } from '../fx/particles';
import { VEHICLES } from '../vehicle/definitions';
import { createDozer } from '../vehicle/dozer';
import { createVehicle, hitVehicle, partPose } from '../vehicle/runtime';
import type { TrafficAgent } from '../vehicle/types';
import { worldToScreen } from '../world/iso';
import { createTown } from '../world/town';
import { WorldRenderer } from './WorldRenderer';
import { daylight, setSunlight } from './lighting';
import { drawVehicleAssembly, vehicleFaces, vehiclePaint } from './modularVehicle';

function moving(id: string) {
    const v = createVehicle(id, 13.14, 5.6);
    v.sleeping = false;
    v.traffic = { role: 'civilian', paint: 0x315e3c } as TrafficAgent;
    return v;
}

it('rebuilds previous road models without overwriting retained projections', () => {
    const v = moving('pickup');
    const paint = (model: typeof v) => {
        const data: number[][] = [];
        const g = { overviewFaces: {
            quad: (...p: number[]) => data.push(p),
            polygon: (p: number[], color: number) => data.push([...p,color]),
        } } as unknown as Graphics;
        drawVehicleAssembly(g, model, [undefined], true);
        return data;
    };
    const first = vehiclePaint(v, 1).model, start = paint(first);
    v.heading += .9;
    const second = vehiclePaint(v, 1).model;
    const turn = paint(second);
    expect(turn).not.toEqual(start);
    expect(paint(first)).toEqual(start);
    expect(paint(second)).toEqual(turn);
    const retained = new Graphics();
    drawVehicleAssembly(retained,second,[undefined],true);
    const paths = () => JSON.stringify(retained.context.instructions.map(i => 'path' in i.data ? i.data.path.instructions : undefined));
    const before = paths();
    v.heading -= .6;
    paint(vehiclePaint(v,1).model);
    expect(paths()).toBe(before);
    retained.destroy({context:true});
});

it('moves body, cast and contact shadows together without repainting the shape on straight roads', () => {
    const renderer = new WorldRenderer();
    const town = createTown(), v = moving('panel-van');
    town.vehicles = [v];
    town.buildings = []; town.props = []; town.lots = []; town.ground = [];
    const dozer = createDozer(-100, -100, 0), particles = new ParticlePool();
    renderer.debug.effects = false;
    renderer.zoom = 1;
    renderer.layout(1200, 900, 0, 0);
    const draw = () => renderer.draw(town, dozer, particles, [], 1, false);
    type Cache = { entries: Map<string, { graphic: Graphics }> };
    const { drawing, shadows } = renderer as unknown as { drawing: Cache; shadows: { direct: Cache; ao: Cache } };
    draw();
    const objects = [
        drawing.entries.get('vehicle:' + v.id + ':')!.graphic,
        shadows.direct.entries.get('v' + v.id)!.graphic,
        shadows.ao.entries.get('v' + v.id)!.graphic,
    ];
    const shapes = objects.map(g => g.context.instructions[0]);
    v.x += .1;
    v.y += .03;
    v.revision++;
    v.odo += .1;
    v.heading = 1e-6;
    draw();
    const offset = worldToScreen(v.x, v.y);
    for (const [i, graphic] of objects.entries()) {
        expect(graphic.context.instructions[0]).toBe(shapes[i]);
        expect(graphic.x).toBeCloseTo(offset.x);
        expect(graphic.y).toBeCloseTo(offset.y);
    }
    v.heading = .12;
    draw();
    for (const [i, graphic] of objects.entries()) expect(graphic.context.instructions[0]).not.toBe(shapes[i]);
    renderer.zoom = 1.8;
    draw();
    for (const graphic of objects) expect([graphic.x, graphic.y]).toEqual([0, 0]);
    renderer.invalidate();
    expect(objects.every(g => g.destroyed)).toBe(true);
    renderer.root.destroy({ children: true });
});

it('keeps road poses within half a screen pixel through turns without changing the physics pose', () => {
    const zoom = 1.35;
    for (const d of VEHICLES.filter(d => d.family === 'truck' || d.family === 'passenger')) {
        const v = moving(d.id);
        let worst = 0;
        for (let step = 0; step < 100; step++) {
            const heading = v.heading = (step / 50 - 1) * Math.PI;
            const steer = v.steer = Math.sin(step) * .65;
            const { model, offsetX, offsetY } = vehiclePaint(v, zoom);
            expect(model).not.toBe(v);
            expect(v.heading).toBe(heading);
            expect(v.steer).toBe(steer);
            for (let i = 0; i < v.parts.length; i++) {
                const a = partPose(v, i), b = partPose(model, i);
                for (const x of [-a.length / 2, a.length / 2]) for (const y of [-a.width / 2, a.width / 2]) {
                    const corner = (q: typeof a) => worldToScreen(
                        q.x + x * Math.cos(q.heading) - y * Math.sin(q.heading),
                        q.y + x * Math.sin(q.heading) + y * Math.cos(q.heading), q.z);
                    const exact = corner(a), local = corner(b);
                    worst = Math.max(worst, zoom * Math.hypot(exact.x - local.x - offsetX, exact.y - local.y - offsetY));
                }
            }
        }
        expect(worst, d.id).toBeLessThan(.5);
    }
});

it('retains a climbing vehicle across height changes and keeps pitched corners within half a pixel', () => {
    const zoom = 1.35;
    for (const d of VEHICLES.filter(d => d.family === 'truck' || d.family === 'passenger')) {
        const v = moving(d.id);
        v.elev = 5;
        v.grade = { pitch: .11, roll: -.05 };
        v.pitch = v.grade.pitch; v.roll = v.grade.roll;
        const model = vehiclePaint(v, zoom).model;
        v.elev += .21; v.x += .4; v.revision++;
        expect(vehiclePaint(v, zoom).model).toBe(model);
        let worst = 0;
        for (let k = 0; k < 40; k++) {
            v.steer = .5 * Math.cos(k);
            v.heading = k * .21;
            v.pitch = v.grade.pitch = Math.sin(k) * .14;
            v.roll = v.grade.roll = Math.cos(k * 1.7) * .09;
            const pose = vehiclePaint(v, zoom);
            expect(pose.model).not.toBe(v);
            for (let i = 0; i < v.parts.length; i++) {
                const a = partPose(v, i), b = partPose(pose.model, i);
                for (const x of [-a.length / 2, a.length / 2]) for (const y of [-a.width / 2, a.width / 2]) {
                    const corner = (p: typeof a) => worldToScreen(
                        p.x + x * Math.cos(p.heading) - y * Math.sin(p.heading),
                        p.y + x * Math.sin(p.heading) + y * Math.cos(p.heading), p.z + p.pitch * x + p.roll * y);
                    const exact = corner(a), local = corner(b);
                    worst = Math.max(worst, zoom * Math.hypot(exact.x - local.x - pose.offsetX, exact.y - local.y - pose.offsetY));
                }
            }
        }
        expect(worst, d.id).toBeLessThan(.5);
        expect(vehiclePaint(v, zoom, v).model).toBe(v);
        expect(vehiclePaint(v, 1.36).model).toBe(v);
    }
});

it('reuses a painted rigid body vertically only while the entire assembly clears the ground', () => {
    const v = moving('car');
    v.grade = { pitch: 0, roll: 0 };
    v.elev = .5;
    const initial = vehiclePaint(v, 1).model;
    const g = new Graphics();
    drawVehicleAssembly(g, initial, [undefined], true);
    v.elev += .11;
    const uphill = vehiclePaint(v, 1);
    expect(uphill.model).toBe(initial);
    const delta = worldToScreen(v.x, v.y, v.elev - initial.elev);
    expect([uphill.offsetX, uphill.offsetY]).toEqual([delta.x, delta.y]);
    v.elev = -.4;
    const clipped = vehiclePaint(v, 1).model;
    expect(clipped).not.toBe(initial);
    drawVehicleAssembly(g, clipped, [undefined], true);
    v.elev = .6;
    expect(vehiclePaint(v, 1).model).not.toBe(clipped);
    v.elev = .7;
    const before = vehiclePaint(v, 1).model;
    drawVehicleAssembly(g, before, [undefined], true);
    v.elev += .02;
    v.pitch = .08;
    expect(vehiclePaint(v, 1).model).not.toBe(before);
    g.destroy();
});

it('tracks paint, elevation and steering, switching to full detail for impacts, diagnostics and close zoom', () => {
    const v = moving('car'), initial = vehiclePaint(v, 1);
    const colors = vehicleFaces(initial.model).map(f => f.color);
    v.traffic!.paint = 0xdf4046;
    const red = vehiclePaint(v, 1);
    expect(red.version).not.toBe(initial.version);
    expect(vehicleFaces(red.model).map(f => f.color)).not.toEqual(colors);
    v.elev = .4;
    const ramp = vehiclePaint(v, 1);
    expect(ramp.version).not.toBe(red.version);
    v.steer = .25;
    expect(vehiclePaint(v, 1).version).not.toBe(ramp.version);
    expect(vehiclePaint(v, 2).model).toBe(v);
    expect(vehiclePaint(v, 1, { x: v.x + 2, y: v.y }).model).toBe(v);
    v.debugParts = true;
    expect(vehiclePaint(v, 1).model).toBe(v);
    v.debugParts = false;
    hitVehicle(v, [{ x: v.x, y: v.y, z: 1, nx: 1, ny: 0, nz: 0, impulse: 6, source: 'dozer' }]);
    expect(v.compact.target).toBeGreaterThan(0);
    expect(vehiclePaint(v, 1).model).toBe(v);
});

it('preserves every panel through a translation, turn and lighting change', () => {
    const v = moving('car');
    const sun = daylight();
    const paint = (model: typeof v) => {
        const panels: number[][] = [];
        const g = {overviewFaces: {
            polygon(xy:number[], color:number) { panels.push([...xy,color]); },
            quad(...args:number[]) { panels.push(args); },
        }} as unknown as Graphics;
        drawVehicleAssembly(g, model, [undefined], true);
        return panels;
    };
    try {
        const first = vehiclePaint(v, .1).model;
        const panels = paint(first);
        expect(panels.length).toBeGreaterThan(40);
        v.x += 5;
        const translated = vehiclePaint(v,.1).model;
        expect(translated).toBe(first);
        expect(paint(translated)).toEqual(panels);
        setSunlight({ ...sun, key:'relit', direct: sun.direct + .3 });
        const changed = paint(translated);
        expect(changed).not.toEqual(panels);
        expect(changed).toEqual(paint({...translated}));
        v.heading += .4;
        const turned = vehiclePaint(v,.1).model;
        expect(turned).not.toBe(first);
        expect(paint(turned)).toEqual(paint({...turned}));
        v.parts[0]!.damage = .2;
        expect(vehiclePaint(v,.1).model).toBe(v);
    } finally { setSunlight(sun); }
});

it.each(['car', 'hatchback', 'pickup'])('retains the trim of a repainted %s across road and close views', id => {
    const v = moving(id);
    const first = vehiclePaint(v, 1);
    const laneKey = first.version, closeKey = vehiclePaint(v, 2).version;
    const road = vehicleFaces(first.model, undefined, true), full = vehicleFaces(v);
    // Both variants use the same traffic paint. The sunroof, roof bars or toolbox must still differ.
    v.variant = 1;
    const second = vehiclePaint(v, 1);
    expect(second.version).not.toBe(laneKey);
    expect(vehiclePaint(v, 2).version).not.toBe(closeKey);
    const trim = id === 'pickup' ? 'cargo' : 'roof';
    const finish = (faces: typeof full) => faces.filter(f => f.part === trim).map(f => f.color);
    expect(finish(road)).not.toEqual(finish(vehicleFaces(second.model, undefined, true)));
    expect(finish(full)).not.toEqual(finish(vehicleFaces(v)));
    expect(road.length).toBeLessThan(full.length);
});

it('refreshes pooled vehicle contact poses even when the silhouette was cached', () => {
    const v = moving('pickup'), poses: ReturnType<typeof partPose>[] = [];
    const sample = (ao: boolean, reuse = false) => {
        const paths: number[][] = [];
        const g = { shadowFaces: { polygon: (p: number[]) => paths.push(p.slice()) } } as unknown as Graphics;
        vehicleShade(g, v, ao, poses, reuse);
        return paths;
    };
    sample(false);
    const part = poses[0], retained = partPose(v, 0);
    const initial = sample(true, true);
    expect(initial.length).toBeGreaterThan(0);
    v.x += 2;
    v.heading += .3;
    const updated = sample(true);
    expect(updated).not.toEqual(initial);
    expect(poses[0]).toBe(part);
    expect(part).toEqual(partPose(v, 0));
    expect(part).not.toEqual(retained);
    sample(false);
    expect(sample(true, true)).toEqual(updated);
});
