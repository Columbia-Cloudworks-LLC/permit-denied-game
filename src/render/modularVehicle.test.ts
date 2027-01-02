import './installCityArt';
import { describe, expect, it } from 'vitest';
import { VEHICLES, vehicleDefinition } from '../vehicle/definitions';
import { createVehicle, hitVehicle, partPose, stepDetached, stepVehicle } from '../vehicle/runtime';
import { worldToScreen, screenToWorld } from '../world/iso';
import { ISO_H, ISO_Z } from '../game/constants';
import { vehiclePanel } from './solidFace';
import { PanelPainter } from './vehiclePanels';
import type { Graphics } from 'pixi.js';
import { drawVehicleAssembly, vehicleFaces, vehicleRenderGroups } from './modularVehicle';
import { cross, orderVehicleFaces, type VehicleFace, type Vertex } from './vehiclePainter';
const subtract = (a: Vertex, b: Vertex): Vertex => ({ x: a.x - b.x, y: a.y - b.y, z: a.z - b.z });
const dot = (a: Vertex, b: Vertex) => a.x * b.x + a.y * b.y + a.z * b.z;
// Independent pixel-ray check of painter output. Later paint must be nearer the camera.
const project = (face: VehicleFace) => face.points.map(p => worldToScreen(p.x, p.y, p.z));
function sample(face: VehicleFace, x: number, y: number, points = project(face)): number | undefined {
    let inside = false;
    for (let i = 0, j = points.length - 1; i < points.length; j = i++) {
        const a = points[i]!, b = points[j]!;
        if ((a.y > y) !== (b.y > y) && x < (b.x - a.x) * (y - a.y) / (b.y - a.y) + a.x)
            inside = !inside;
    }
    if (!inside)
        return;
    const a = face.points[0]!, n = cross(subtract(face.points[1]!, a), subtract(face.points[2]!, a));
    const o = { ...screenToWorld(x, y), z: 0 }, view = { x: 1, y: 1, z: 2 * ISO_H / ISO_Z };
    return dot(n, subtract(a, o)) / dot(n, view);
}
it('emits only live panels after reusing a larger stable sort workspace', () => {
    const painter = new PanelPainter();
    for (const n of [64, 2, 1, 0, 5, 17, 3]) {
        painter.begin();
        for (let i=0; i<n; i++) {
            painter.world([{x:0,y:0,z:0},{x:1,y:0,z:0},{x:0,y:1,z:0}],i);
        }
        const result: number[] = [];
        painter.draw((_,color)=>result.push(color),undefined,true);
        painter.busy = false;
        expect(result).toEqual(Array.from({length:n},(_,i)=>i));
    }
});

describe('vehicle surface rendering', () => {
    it('reuses panels across different assemblies without changing projected coordinates or order', () => {
        const record = (out: number[][]) => ({ overviewFaces: {
            quad: (...xy: number[]) => out.push(xy),
            polygon: (points: number[], color: number) => out.push([...points, color]),
        } }) as unknown as Graphics;
        for (const { id } of VEHICLES) for (const road of [true, false]) {
            const v = createVehicle(id, 1, 3, road ? -1.34 : .43);
            Object.assign(v, { pitch: .13, roll: -.08, elev: 1.3, steer: .09, scale: .89 });
            if (!road) v.parts[0]!.crush = .3;
            const expected: number[][] = [], actual: number[][] = [];
            for (const face of vehicleFaces(v, undefined, road)) {
                vehiclePanel(record(expected), project(face).flatMap(p => [p.x, p.y]), face.color);
            }
            drawVehicleAssembly(record(actual), v, [undefined], road);
            expect(actual.length).toBeGreaterThan(0);
            expect(actual).toEqual(expected);
        }
    });
    it('retains parked bounds but recomputes them for every pose input', () => {
        const v = createVehicle('car', 13, 24);
        let groups = vehicleRenderGroups(v);
        for (const field of ['x', 'y', 'heading', 'pitch', 'roll', 'steer', 'elev', 'scale', 'revision'] as const) {
            expect(vehicleRenderGroups(v)).toBe(groups);
            v[field] += field === 'revision' ? 1 : .05;
            const next = vehicleRenderGroups(v);
            expect(next, field).not.toBe(groups);
            expect(next).toEqual(vehicleRenderGroups({ ...v }));
            groups = next;
        }
    });
    it('orders an overlapping detached roof with its wreck and releases distant pieces for culling', () => {
        const v=createVehicle('bus',10,10),d=vehicleDefinition(v.definitionId),i=d.parts.findIndex(p=>p.id==='roof');
        const p=partPose(v,i);
        hitVehicle(v,[{x:p.x,y:p.y,z:p.z+p.height,nx:0,ny:0,nz:-1,impulse:60,source:'falling-plate'}]);
        expect(v.parts[i]!.detached).toBe(true);
        expect(vehicleRenderGroups(v).some(g=>g.roots.includes(undefined)&&g.roots.includes(i))).toBe(true);
        v.parts[i]!.x+=30;v.revision++;
        expect(vehicleRenderGroups(v).some(g=>g.roots.length===1&&g.roots[0]===i)).toBe(true);
        const cached=vehicleRenderGroups(v), revision=v.revision;
        stepDetached(v,1/60,{remaining:0},()=>0);
        expect(v.revision).toBeGreaterThan(revision);
        expect(vehicleRenderGroups(v)).not.toBe(cached);
        expect(v.parts[i]!.z).toBe(0);
    });
    it('splits crossing faces so each side of the intersection paints correctly', () => {
        const face = (part: string, points: Vertex[]): VehicleFace => ({ part, points, color: 0 });
        const flat = face('flat', [{ x: -2, y: -2, z: 1 }, { x: 2, y: -2, z: 1 }, { x: 2, y: 2, z: 1 }, { x: -2, y: 2, z: 1 }]);
        const slope = face('slope', [{ x: -2, y: -2, z: 0 }, { x: 2, y: -2, z: 2 }, { x: 2, y: 2, z: 2 }, { x: -2, y: 2, z: 0 }]);
        for (const input of [[flat, slope], [slope, flat]]) {
            const ordered = orderVehicleFaces(input);
            expect(ordered.length).toBeGreaterThan(2);
            for (const x of [-.8, .8]) {
                const pixel = worldToScreen(x, 0, 1), hits = ordered.map(f => sample(f, pixel.x, pixel.y)).filter((t): t is number => t !== undefined);
                expect(hits.at(-1)).toBeCloseTo(Math.max(...hits), 5);
            }
        }
    });
    it('reuses cut panels without changing stable order or borrowing retained geometry', () => {
        const panel = (part: string, z0: number, z1: number): VehicleFace => ({
            part, color: part.charCodeAt(0),
            points: [{x:-1,y:-1,z:z0},{x:1,y:-1,z:z1},{x:1,y:1,z:z1},{x:-1,y:1,z:z0}],
        });
        const a = panel('a',0,2), b = panel('b',2,0), c = panel('c',1,1);
        const retained = orderVehicleFaces([a,b,c]), original = structuredClone(retained);
        const painter = new PanelPainter();
        for (const input of [[a,b,c],[b],[c,b,a],[],[a,b,c]]) {
            const painted: number[][] = [];
            painter.begin();
            for (const face of input) painter.world(face.points, face.color);
            painter.draw((xy, color) => painted.push([...xy, color]));
            painter.busy = false;
            expect(painted).toEqual(orderVehicleFaces(input).map(face => [
                ...project(face).flatMap(p => [p.x, p.y]), face.color,
            ]));
        }
        expect(retained).toEqual(original);
    });
    it('insets every windshield below its roof and keeps it attached under cab compression', () => {
        // Boxcars and tank cars have no cab.
        for (const d of VEHICLES.filter(d => d.parts.some(p => p.id === 'glass'))) {
            const v = createVehicle(d.id, 10, 10, .7), ci = d.parts.findIndex(p => p.id === 'cab'), gi = d.parts.findIndex(p => p.id === 'glass');
            const cab = d.parts[ci]!, glass = d.parts[gi]!;
            expect(glass.length).toBeLessThan(.03);
            expect(glass.width).toBeLessThan(cab.width);
            expect(glass.z + glass.height).toBeLessThan(cab.z + cab.height);
            const before = partPose(v, gi), c = partPose(v, ci);
            // Production contact compresses the cab, below the attachment failure threshold.
            hitVehicle(v, [{ x: c.x, y: c.y, z: c.z + c.height * .2, nx: 0, ny: 0, nz: -1, impulse: 2, source: 'roof-test' }]);
            // A crushable body folds toward the damage over a moment.
            for (let i = 0; i < 30; i++) stepVehicle(v, 1 / 60);
            const after = partPose(v, gi), parent = partPose(v, ci);
            expect(after.z).toBeLessThan(before.z);
            expect(after.z + after.height).toBeLessThan(parent.z + parent.height);
            const roof = partPose(v, d.parts.findIndex(p => p.id === 'roof'));
            expect(roof.z).toBeCloseTo(parent.z + parent.height, 5);
        }
    });
    it('culls rear-facing headlights, windshields and edge-on wheel hubs', () => {
        const rear = vehicleFaces(createVehicle('car', 0, 0, Math.PI));
        expect(rear.some(f => f.part === 'glass')).toBe(false);
        expect(rear.some(f => f.color === 0xe4d8a0)).toBe(false);
        const front = vehicleFaces(createVehicle('car', 0, 0, 0));
        expect(front.some(f => f.part === 'glass')).toBe(true);
        expect(front.some(f => f.color === 0xe4d8a0)).toBe(true);
        const edge = vehicleFaces(createVehicle('car', 0, 0, Math.PI / 4));
        expect(edge.some(f => f.color === 0x747d70 || f.color === 0xb5b8a1)).toBe(false);
    });
    it('keeps passenger engines inside the body instead of breaking through the rear deck', () => {
        for (const id of ['car', 'hatchback']) {
            const d = vehicleDefinition(id), engine = d.parts.find(p => p.role === 'engine')!, hood = d.parts.find(p => p.id === 'hood')!;
            expect(engine.x).toBeGreaterThan(0);
            expect(engine.z + engine.height).toBeLessThanOrEqual(hood.z);
        }
    });
    it('paints the nearest surface across the complete roster and eight headings', () => {
        let largest = 0;
        for (const d of VEHICLES)
            for (let heading = 0; heading < 8; heading++) {
                const v = createVehicle(d.id, 0, 0, heading * Math.PI / 4), faces = vehicleFaces(v);
                largest = Math.max(largest, faces.length);
                // Each of the 187 pixel rays tests the same projected polygons.
                const polygons = faces.map(project), projected = polygons.flat();
                const minX = Math.min(...projected.map(p => p.x)), maxX = Math.max(...projected.map(p => p.x));
                const minY = Math.min(...projected.map(p => p.y)), maxY = Math.max(...projected.map(p => p.y));
                for (let ix = 0; ix < 17; ix++)
                    for (let iy = 0; iy < 11; iy++) {
                        const x = minX + (maxX - minX) * (ix + .37) / 17, y = minY + (maxY - minY) * (iy + .61) / 11;
                        const hits = faces.map((f, i) => sample(f, x, y, polygons[i])).filter((t): t is number => t !== undefined && Number.isFinite(t));
                        if (hits.length > 1)
                            expect(hits.at(-1), `${d.id} heading ${heading} pixel ${ix},${iy}`).toBeCloseTo(Math.max(...hits), 4);
                    }
                expect(faces.every(f => f.points.every(p => [p.x, p.y, p.z].every(Number.isFinite)))).toBe(true);
            }
        expect(largest).toBeLessThan(1500);
    });
    it('keeps the pickup bed recessed and its liner removable', () => {
        const truck = createVehicle('pickup', 0, 0), d = vehicleDefinition('pickup');
        const floor = d.parts.findIndex(p => p.id === 'bed-floor');
        for (const road of [false, true]) {
            const faces = vehicleFaces(truck, undefined, road);
            const top = (id: string) => Math.max(...faces.filter(f => f.part === id).flatMap(f => f.points.map(v => v.z)));
            expect(top('bed-floor')).toBeGreaterThan(0);
            expect(top('cargo') - top('bed-floor')).toBeGreaterThan(.2);
        }
        truck.parts[floor].detached = true;
        expect(vehicleFaces(truck).some(f => f.part === 'bed-floor')).toBe(false);
        expect(vehicleFaces(truck, floor).some(f => f.part === 'bed-floor')).toBe(true);
    });
    it.each(['car', 'hatchback', 'pickup'])('keeps %s bodywork attached to the original damage regions', id => {
        const v = createVehicle(id, 0, 0), d = vehicleDefinition(id);
        const pane = d.parts.findIndex(p => p.id === 'glass');
        const cab = d.parts.findIndex(p => p.id === 'cab');
        const top = () => Math.max(...vehicleFaces(v).filter(f => f.part === 'glass').flatMap(f => f.points.map(p => p.z)));
        const height = top();
        expect(height).toBeGreaterThan(0);
        v.parts[cab].crush = .5;
        expect(top()).toBeLessThan(height);
        v.parts[pane].damage = .8;
        expect(vehicleFaces(v).some(f => f.part === 'glass')).toBe(false);
        expect(vehicleFaces(v).some(f => f.part === 'roof')).toBe(true);
    });
    it('paints an excavator scoop mouth instead of a single slab at every heading', () => {
        for (let heading = 0; heading < 4; heading++) {
            const v = createVehicle('excavator', 0, 0, heading * Math.PI / 2);
            const faces = vehicleFaces(v);
            const ids = new Set(faces.map(f => f.part));
            expect(ids.has('coupler')).toBe(true);
            expect(ids.has('bucket')).toBe(true);
            expect(ids.has('bucket-floor')).toBe(true);
            expect(ids.has('bucket-lip')).toBe(true);
            const along = (id: string) => faces.filter(f => f.part === id).flatMap(f => f.points.map(p =>
                Math.cos(v.heading) * p.x + Math.sin(v.heading) * p.y));
            expect(Math.max(...along('bucket-lip'))).toBeGreaterThan(Math.max(...along('bucket')));
            if (heading === 0)
                expect(faces.filter(f => f.part === 'bucket-lip' && f.color === 0xb5b8a1).length).toBeGreaterThan(0);
            expect(faces.every(f => f.points.every(p => Number.isFinite(p.z) && p.z >= -1e-6))).toBe(true);
        }
    });
});
