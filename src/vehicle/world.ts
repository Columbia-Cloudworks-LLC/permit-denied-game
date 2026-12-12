import { AUTHORITY_UNITS, BREACH_KEEP, RUN_SECONDS, chargeForce } from '../game/authority';
import { clamp, distToSegment } from '../game/math';
import { DEBRIS, DOZER } from '../game/constants';
import type { Town } from '../world/town';
import { terrainHeightAt, roadSurfaceAt } from '../world/roads';
import { resolveTraversal, terrainTraversalAt } from '../world/terrainFeatures';
import { cellWorldBox } from '../structure/types';
import type { WorldEvent } from '../structure/types';
import type { ParticlePool } from '../fx/particles';
import { SpatialHash } from '../sim/spatial';
import { destroyProp } from '../sim/assets';
import { hitObject } from '../sim/objectBehavior';
import { getAsset } from '../world/catalog';
import { bladePoints, type Dozer } from './dozer';
import { createVehicle, hitVehicle, onDriveway, partPose, detachedRoot, pushMass, stepVehicle, stepDetached, FERRY, RAIL } from './runtime';
import { ferryShore, noteFerryHit, stepFerries } from './ferry';
import { noteRailHit, stepRailCars } from './rail';
import { vehicleDefinition, VEHICLES } from './definitions';
import type { VehicleState, VehicleContact } from './types';
export function migrateVehicles(town: Town): void {
    const ids = new Set(VEHICLES.map(v => v.id));
    town.props = town.props.filter(p => {
        if (!ids.has(p.assetId))
            return true;
        const v = createVehicle(p.assetId, p.x + p.w / 2, p.y + p.d / 2, p.heading, p.variant);
        const def = vehicleDefinition(p.assetId);
        v.scale = Math.min(p.w / def.length, p.d / def.width);
        v.lotId = p.lotId;
        v.elev = p.elev;
        v.yardOwner = town.debrisOwnerAt?.(v.x, v.y);
        town.vehicles.push(v);
        return false;
    });
    if (town.roadCar && !town.vehicles.includes(town.roadCar))
        town.vehicles.push(town.roadCar);
}
export interface VehicleBox {
    x: number;
    y: number;
    w: number;
    d: number;
    z: number;
    h: number;
    heading: number;
    vehicle?: VehicleState;
    prop?: Town['props'][number];
    part?: number;
}
// Keep the exact part boxes in the collision index even while the chassis is asleep.
// The first hit changes revision, returning the body to normal deformation and detachment.
const parkedBoxes = new WeakMap<VehicleState, {
    x: number; y: number; heading: number; elev: number; boxes: VehicleBox[];
}>();
export function vehicleBoxes(v: VehicleState): VehicleBox[] {
    const parked = onDriveway(v);
    const old = parked && parkedBoxes.get(v);
    if (old && old.x === v.x && old.y === v.y && old.heading === v.heading && old.elev === v.elev)
        return old.boxes;
    const d = vehicleDefinition(v.definitionId);
    const boxes = d.parts.flatMap((p, i) => {
        if (p.role === 'glass' || p.role === 'panel')
            return [];
        const q = partPose(v, i), tilt = Math.abs(q.pitch) * q.length / 2 + Math.abs(q.roll) * q.width / 2;
        return [{ x: q.x, y: q.y, w: q.length, d: q.width, z: Math.max(0, q.z - tilt), h: q.height + tilt * 2, heading: q.heading, vehicle: v, part: i }];
    });
    if (parked) parkedBoxes.set(v, { x: v.x, y: v.y, heading: v.heading, elev: v.elev, boxes });
    return boxes;
}
export function boxBounds(b: VehicleBox): {
    x: number;
    y: number;
    w: number;
    d: number;
} {
    const w = Math.abs(Math.cos(b.heading)) * b.w + Math.abs(Math.sin(b.heading)) * b.d, d = Math.abs(Math.sin(b.heading)) * b.w + Math.abs(Math.cos(b.heading)) * b.d;
    return { x: b.x - w / 2, y: b.y - d / 2, w, d };
}
/** SAT in world space; height intervals prevent contact between different decks. */
export function boxContact(a: VehicleBox, b: VehicleBox): {
    nx: number;
    ny: number;
    depth: number;
} | undefined {
    if (a.z + a.h < b.z + .01 || b.z + b.h < a.z + .01)
        return;
    let best = { nx: 0, ny: 0, depth: Infinity };
    for (const h of [a.heading, b.heading])
        for (const offset of [0, Math.PI / 2]) {
            const axis = axisOverlap(a, b, Math.cos(h + offset), Math.sin(h + offset));
            if (!axis)
                return;
            if (axis.depth < best.depth)
                best = axis;
        }
    return best;
}
/** Overlap of two boxes projected on one axis, with the normal pointing from a to b; undefined when separated. */
function axisOverlap(a: VehicleBox, b: VehicleBox, x: number, y: number): { nx: number; ny: number; depth: number } | undefined {
    const radius = (q: VehicleBox) => Math.abs(Math.cos(q.heading) * x + Math.sin(q.heading) * y) * q.w / 2 + Math.abs(-Math.sin(q.heading) * x + Math.cos(q.heading) * y) * q.d / 2;
    const dist = (b.x - a.x) * x + (b.y - a.y) * y, overlap = radius(a) + radius(b) - Math.abs(dist);
    if (overlap <= 0)
        return;
    const sign = dist >= 0 ? 1 : -1;
    return { nx: x * sign, ny: y * sign, depth: overlap };
}
// Reject remote structural loads without posing every part of every pristine driveway car.
function outsideLoad(v: VehicleState, x0: number, y0: number, x1: number, y1: number, radius: number): boolean {
    if (!onDriveway(v)) return false;
    const d = vehicleDefinition(v.definitionId), reach = radius + (d.length + d.width) * .5;
    return v.x < Math.min(x0, x1) - reach || v.x > Math.max(x0, x1) + reach ||
           v.y < Math.min(y0, y1) - reach || v.y > Math.max(y0, y1) + reach;
}
export function vehicleLoad(town: Town, x: number, y: number, z: number, radius: number, impulse: number, source: string): void {
    for (const v of town.vehicles) {
        if (outsideLoad(v, x, y, x, y, radius)) continue;
        const c: VehicleContact[] = [];
        for (let i = 0; i < v.parts.length; i++) {
            const p = partPose(v, i);
            if (Math.hypot(p.x - x, p.y - y) <= radius)
                c.push({ x: p.x, y: p.y, z: Math.min(z, p.z + p.height), nx: 0, ny: 0, nz: -1, impulse, source: `${source}:${i}` });
        }
        hitVehicle(v, c);
    }
}
/** `vehicleLoad` along a line: loads every vehicle part within `radius` of the segment from (x0, y0) to (x1, y1). */
export function vehicleLoadAlong(town: Town, x0: number, y0: number, x1: number, y1: number, z: number, radius: number, impulse: number, source: string): void {
    for (const v of town.vehicles) {
        if (outsideLoad(v, x0, y0, x1, y1, radius)) continue;
        const c: VehicleContact[] = [];
        for (let i = 0; i < v.parts.length; i++) {
            const p = partPose(v, i);
            if (distToSegment(p.x, p.y, x0, y0, x1, y1) <= radius)
                c.push({ x: p.x, y: p.y, z: Math.min(z, p.z + p.height), nx: 0, ny: 0, nz: -1, impulse, source: `${source}:${i}` });
        }
        hitVehicle(v, c);
    }
}
/** `vehicleLoad` over a ground box: loads every vehicle part whose position lies inside it. */
export function vehicleLoadBox(town: Town, box: { x: number; y: number; w: number; d: number }, z: number, impulse: number, source: string): void {
    for (const v of town.vehicles) {
        if (outsideLoad(v, box.x, box.y, box.x + box.w, box.y + box.d, 0)) continue;
        const c: VehicleContact[] = [];
        for (let i = 0; i < v.parts.length; i++) {
            const p = partPose(v, i);
            if (p.x >= box.x && p.x <= box.x + box.w && p.y >= box.y && p.y <= box.y + box.d)
                c.push({ x: p.x, y: p.y, z: Math.min(z, p.z + p.height), nx: 0, ny: 0, nz: -1, impulse, source: `${source}:${i}` });
        }
        hitVehicle(v, c);
    }
}
export const vehicleStats = { active: 0, sleeping: 0, detached: 0, contacts: 0 };
const staticCache = new WeakMap<Town, {
    /** What the hash was built from: site revision, then id, retired and the ground solid counts per building, then id, broken and position per prop. */
    stamp: unknown[];
    hash: SpatialHash<VehicleBox>;
}>();

interface SolidCounts { revision: number; cells: number; standing: number; stripped: number; fixtures: number }
const solidCounts = new WeakMap<Town['buildings'][number], SolidCounts>();

/**
 * What the static hash holds for one building, as three counts: ground-floor cells standing,
 * those that are columns with their cladding stripped (a stripped column has a slimmer footprint),
 * and ground-floor fixtures standing. Cells and fixtures only break and cladding only strips, so
 * any change to the hashed boxes moves at least one count. They are recounted only when the
 * building's revision moves; a tower dropping its upper floors bumps it every step without
 * changing them.
 */
export function buildingSolids(b: Town['buildings'][number]): SolidCounts {
    let memo = solidCounts.get(b);
    if (memo && memo.revision === b.visualRevision && memo.cells === b.cells.length)
        return memo;
    if (!memo)
        solidCounts.set(b, memo = { revision: 0, cells: 0, standing: 0, stripped: 0, fixtures: 0 });
    memo.revision = b.visualRevision; memo.cells = b.cells.length;
    memo.standing = memo.stripped = memo.fixtures = 0;
    for (const c of b.cells) {
        if (c.floor !== 0 || c.hp <= 0)
            continue;
        memo.standing++;
        if (c.role === 'column' && c.cladding?.hp === 0)
            memo.stripped++;
    }
    for (const f of b.fixtures)
        if (!f.broken && f.floor === 0)
            memo.fixtures++;
    return memo;
}

/** Compare the town's solids with a stamp and bring the stamp up to date; false when anything differed. */
function staticStampCurrent(town: Town, stamp: unknown[]): boolean {
    let n = 0, same = true;
    const put = (value: unknown) => {
        if (stamp[n] !== value) { stamp[n] = value; same = false; }
        n++;
    };
    put(town.siteRevision);
    put(town.buildings.length);
    for (const b of town.buildings) {
        const solids = buildingSolids(b);
        put(b.id); put(b.retired); put(solids.standing); put(solids.stripped); put(solids.fixtures);
    }
    for (const p of town.props) { put(p.id); put(p.broken); put(p.x); put(p.y); }
    // Rock formations never change after generation, so the feature list's identity covers them.
    put(town.features);
    if (stamp.length !== n) { stamp.length = n; same = false; }
    return same;
}
export function stepVehicleWorld(town: Town, dozer: Dozer, particles: ParticlePool, events: WorldEvent[], dt: number, bladeMul = 1, engineMul = 1): number {
    migrateVehicles(town);
    if (town.yard?.loads)
        town.yard.loads = town.yard.loads.filter(l => !dropYardLoad(town, l, dt));
    const fixed = staticVehicleHash(town);
    let cash = 0;
    vehicleStats.contacts = 0;
    // At most .12 world units of predicted travel per substep, capped to bound work.
    let maxSpeed = Math.hypot(dozer.vx, dozer.vy);
    for (const v of town.vehicles) maxSpeed = Math.max(maxSpeed, Math.hypot(v.vx, v.vy));
    const steps = Math.min(8, Math.max(1, Math.ceil(maxSpeed * dt / .12))), sub = dt / steps;
    const ctx: SubstepContext = { town, dozer, fixed, particles, events, dynamic: new SpatialHash<VehicleBox>(4), candidates: [], pending: new Map(), solvedPairs: new Set(), sub, bladeMul, engineMul };
    for (let step = 0; step < steps; step++)
        runSubstep(ctx, particles);
    stepRailCars(town, dt, particles, events);
    stepFerries(town, dt, particles, events);
    for (const v of town.vehicles) {
        hitByRubble(town, v);
        cash += collectWreckCash(v, events);
    }
    const budget = { remaining: Math.max(0, DEBRIS.activeCap - town.rubble.filter(r => !r.sleeping).length) };
    for (const v of town.vehicles)
        stepDetached(v, dt, budget, (x, y) => terrainHeightAt(town.terrain, x, y) + town.pile.heightAt(x, y));
    vehicleStats.active = town.vehicles.filter(v => !v.sleeping).length;
    vehicleStats.sleeping = town.vehicles.length - vehicleStats.active;
    vehicleStats.detached = town.vehicles.reduce((n, v) => n + v.parts.filter(s => s.detached && !s.sleeping).length, 0);
    return cash;
}
/** Rebuild the moving-vehicle hash, step every awake vehicle, then apply each one's gathered contacts. */
function runSubstep(ctx: SubstepContext, particles: ParticlePool): void {
    const { town, dozer } = ctx;
    ctx.dynamic.clear();
    for (const v of town.vehicles)
        for (const b of vehicleBoxes(v))
            insertBox(ctx.dynamic, b);
    ctx.pending = new Map();
    ctx.solvedPairs = new Set();
    for (const v of town.vehicles)
        if (!dormant(v, dozer))
            stepVehicleSubstep(ctx, v);
    for (const [v, list] of ctx.pending) {
        hitVehicle(v, list);
        if (list.some(c => c.impulse > 1))
            particles.burst('metal', list[0]!.x, list[0]!.y, list[0]!.z, .12, v.yardOwner);
    }
}
/** Pay out a vehicle's wreck bounty once, as a cash event. */
function collectWreckCash(v: VehicleState, events: WorldEvent[]): number {
    const cash = v.pendingCash;
    if (!cash)
        return 0;
    events.push({ kind: 'cash', x: v.x, y: v.y, z: 1, mag: 1, cash });
    v.pendingCash = 0;
    return cash;
}
/** A yard test load falls under gravity; true once it lands and loads the vehicle below. */
function dropYardLoad(town: Town, l: NonNullable<NonNullable<Town['yard']>['loads']>[number], dt: number): boolean {
    l.vz -= 12 * dt;
    l.z += l.vz * dt;
    const d = vehicleDefinition(l.vehicle.definitionId);
    if (l.z > l.vehicle.elev + d.height)
        return false;
    vehicleLoad(town, l.vehicle.x, l.vehicle.y, l.z, d.length, Math.abs(l.vz) * 1.5, 'yard-plate');
    return true;
}
const insertBox = (hash: SpatialHash<VehicleBox>, b: VehicleBox) => { const a = boxBounds(b); hash.insert(a.x, a.y, a.w, a.d, b); };
/** Ground-floor cells, fixtures and standing props, rebuilt only when any of them change. */
function staticVehicleHash(town: Town): SpatialHash<VehicleBox> {
    const cached = staticCache.get(town);
    const stamp = cached?.stamp ?? [];
    if (staticStampCurrent(town, stamp) && cached)
        return cached.hash;
    const fixed = new SpatialHash<VehicleBox>(4);
    for (const b of town.buildings)
        if (!b.retired)
            insertBuildingBoxes(fixed, b);
    for (const p of town.props)
        if (!p.broken)
            insertBox(fixed, { x: p.x + p.w / 2, y: p.y + p.d / 2, w: p.w, d: p.d, z: p.elev, h: 1, heading: p.parcelAligned ? 0 : p.heading, prop: p });
    for (const box of landformSolids(town.features))
        insertBox(fixed, box);
    staticCache.set(town, { stamp, hash: fixed });
    return fixed;
}
/**
 * Mesas, buttes and outcrops as static solids: one box per run of rock cells along a row, so
 * vehicles see a cliff ahead, stop against it and slide along it like any wall.
 */
export function landformSolids(features: Town['features']): VehicleBox[] {
    const boxes: VehicleBox[] = [];
    for (const f of features) {
        if (f.kind !== 'mesa')
            continue;
        for (let r = 0; r < f.rows; r++) {
            let run = -1;
            for (let c = 0; c <= f.cols; c++) {
                const rock = c < f.cols && f.tiers[r * f.cols + c]! > 0;
                if (rock && run < 0)
                    run = c;
                if (rock || run < 0)
                    continue;
                boxes.push({ x: f.x + (run + c) / 2, y: f.y + r + .5, w: c - run, d: 1, z: 0, h: Math.max(2, f.tierHeight), heading: 0 });
                run = -1;
            }
        }
    }
    return boxes;
}
function insertBuildingBoxes(fixed: SpatialHash<VehicleBox>, b: Town['buildings'][number]): void {
    for (const c of b.cells)
        if (c.floor === 0 && c.hp > 0) {
            const q = cellWorldBox(b, c);
            insertBox(fixed, { x: q.x + q.w / 2, y: q.y + q.d / 2, w: q.w, d: q.d, z: 0, h: 2, heading: 0 });
        }
    for (const f of b.fixtures)
        if (!f.broken && f.floor === 0)
            insertBox(fixed, { x: f.x + f.w / 2, y: f.y + f.d / 2, w: f.w, d: f.d, z: 0, h: f.h, heading: 0 });
}
/** Parked vehicles far from the dozer, with no loose parts in motion, skip the substep. */
function dormant(v: VehicleState, dozer: Dozer): boolean {
    return v.sleeping && !v.autonomous && Math.hypot(v.x - dozer.x, v.y - dozer.y) > 10 && !v.parts.some(p => p.detached && !p.sleeping);
}
interface SubstepContext {
    town: Town;
    particles: ParticlePool;
    events: WorldEvent[];
    dozer: Dozer;
    fixed: SpatialHash<VehicleBox>;
    dynamic: SpatialHash<VehicleBox>;
    /** Shared query buffer. */
    candidates: VehicleBox[];
    /** Contacts gathered per vehicle this substep, applied together at its end. */
    pending: Map<VehicleState, VehicleContact[]>;
    /** Part pairs already resolved this substep, so each pair is pushed apart once. */
    solvedPairs: Set<string>;
    sub: number;
    bladeMul: number;
    engineMul: number;
}
function queueContact(ctx: SubstepContext, v: VehicleState, c: VehicleContact): void {
    let list = ctx.pending.get(v);
    if (!list) {
        list = [];
        ctx.pending.set(v, list);
    }
    list.push(c);
}
function stepVehicleSubstep(ctx: SubstepContext, v: VehicleState): void {
    const { town, sub } = ctx;
    const d = vehicleDefinition(v.definitionId);
    const prevX = v.x, prevY = v.y;
    stepVehicle(v, sub, v.autonomous && obstacleAhead(ctx, v, d));
    if (v.afloat) {
      // A hull belongs on the water: adrift it is stopped at the shore, moored it does not move at all.
      if (!v.afloat.moored && town.surface && !town.frozen) ferryShore(town.surface, v, prevX, prevY);
    }
    else if ((town.surface || town.features.length) && terrainTraversalAt(town.features, v.x, v.y, town.surface) !== 'open') {
      const resolved = resolveTraversal(v.x, v.y, prevX, prevY, town.features, town.surface);
      v.x = resolved.x;
      v.y = resolved.y;
      if (resolved.blocked) { v.vx *= 0.2; v.vy *= 0.2; }
    }
    settleOnGround(town, v, d, sub);
    for (const a of vehicleBoxes(v)) {
        const bounds = boxBounds(a);
        solidContacts(ctx, v, a, bounds);
        vehicleContacts(ctx, v, a, bounds);
        dozerContact(ctx, v, a);
        bladeContacts(ctx, v, a);
    }
    v.x = clamp(v.x, town.minX + d.width, town.maxX - d.width);
    v.y = clamp(v.y, town.minY + d.width, town.maxY - d.width);
}
/** Whether a short box just ahead of the nose touches anything solid or another vehicle. */
function obstacleAhead(ctx: SubstepContext, v: VehicleState, d: ReturnType<typeof vehicleDefinition>): boolean {
    const { candidates } = ctx;
    const nose = { x: v.x + Math.cos(v.heading) * (d.length / 2 + .7), y: v.y + Math.sin(v.heading) * (d.length / 2 + .7), w: .6, d: d.width, z: v.elev, h: 1, heading: v.heading };
    const ahead = boxBounds(nose);
    ctx.fixed.query(ahead.x, ahead.y, ahead.w, ahead.d, candidates);
    let obstacle = candidates.some(b => boxContact(nose, b));
    ctx.dynamic.query(ahead.x, ahead.y, ahead.w, ahead.d, candidates);
    obstacle ||= candidates.some(b => b.vehicle !== v && boxContact(nose, b) !== undefined);
    return obstacle;
}
/** Ride the road or terrain, sink into rubble up to ground clearance, and drag through the excess. */
function settleOnGround(town: Town, v: VehicleState, d: ReturnType<typeof vehicleDefinition>, sub: number): void {
    const road = roadSurfaceAt(town.network, v.x, v.y, v.layer), ground = road.on ? road.elev : terrainHeightAt(town.terrain, v.x, v.y);
    const pile = town.pile.sample(v.x, v.y), resistance = Math.max(0, pile.height - d.drive.clearance);
    v.vx *= Math.exp(-resistance * sub * 6 / d.drive.traction);
    v.vy *= Math.exp(-resistance * sub * 6 / d.drive.traction);
    v.elev = ground + Math.min(pile.height, d.drive.clearance);
}
const contactBody = (v: VehicleState, root: number | undefined) => root === undefined ? v : v.parts[root]!;
/** Push a part's assembly out of static boxes and cancel its velocity into them. */
function solidContacts(ctx: SubstepContext, v: VehicleState, a: VehicleBox, bounds: ReturnType<typeof boxBounds>): void {
    // A moored hull lies against its pier; nothing ashore shifts it.
    if (v.afloat?.moored) return;
    ctx.fixed.query(bounds.x, bounds.y, bounds.w, bounds.d, ctx.candidates);
    for (const b of ctx.candidates) {
        const hit = boxContact(a, b);
        if (!hit)
            continue;
        vehicleStats.contacts++;
        // The hash lives for all substeps. A panel broken by the nose must
        // immediately stop blocking the rear axle and the next car in line.
        if (b.prop?.broken) continue;
        const body = contactBody(v, detachedRoot(v, a.part!));
        const impulse = Math.max(0, body.vx * hit.nx + body.vy * hit.ny);
        if (v.residential && body === v && b.prop?.residential && impulse > .5) {
            const def = getAsset(b.prop.assetId);
            if (def.family === 'residential') {
                hitObject(b.prop, def, impulse * 5, hit.nx, hit.ny);
                if (b.prop.hp <= 0) {
                    destroyProp(ctx.town, b.prop, ctx.particles, ctx.events, a.x, a.y);
                    const loss = impulse * Math.min(.65, .1 + def.mass * .17);
                    body.vx -= hit.nx * loss;
                    body.vy -= hit.ny * loss;
                    queueContact(ctx, v, { x: a.x, y: a.y, z: a.z, nx: -hit.nx, ny: -hit.ny, nz: 0, impulse: loss, source: 'solid' });
                    continue;
                }
            }
        }
        body.x -= hit.nx * Math.min(.18, hit.depth);
        body.y -= hit.ny * Math.min(.18, hit.depth);
        // A derailed car ploughs into a wall instead of stopping dead against it.
        const ram = body === v && !!v.rail?.derailed && impulse > RAIL.wallSpeed;
        if (ram)
            noteRailHit(v, b.x, b.y, hit.nx, hit.ny, impulse);
        if (body === v && v.afloat && impulse > FERRY.wallSpeed)
            noteFerryHit(v, hit.nx, hit.ny, impulse);
        body.vx -= hit.nx * impulse * (ram ? 1 - RAIL.carry : 1);
        body.vy -= hit.ny * impulse * (ram ? 1 - RAIL.carry : 1);
        queueContact(ctx, v, { x: a.x + hit.nx * a.w * .4, y: a.y + hit.ny * a.d * .4, z: a.z + a.h * .5, nx: -hit.nx, ny: -hit.ny, nz: 0, impulse, source: 'solid' });
    }
}
function vehicleContacts(ctx: SubstepContext, v: VehicleState, a: VehicleBox, bounds: ReturnType<typeof boxBounds>): void {
    ctx.dynamic.query(bounds.x, bounds.y, bounds.w, bounds.d, ctx.candidates);
    for (const b of ctx.candidates) {
        const other = b.vehicle!;
        if (other === v)
            continue;
        const pair = v.id < other.id ? `${v.id}:${a.part}/${other.id}:${b.part}` : `${other.id}:${b.part}/${v.id}:${a.part}`;
        if (ctx.solvedPairs.has(pair)) continue;
        const hit = boxContact(a, b);
        if (!hit)
            continue;
        ctx.solvedPairs.add(pair);
        vehicleStats.contacts++;
        collideVehicles(ctx, v, a, other, b, hit);
    }
}
/** Separate two assemblies by mass share and exchange an inelastic impulse along the normal. */
function collideVehicles(ctx: SubstepContext, v: VehicleState, a: VehicleBox, other: VehicleState, b: VehicleBox, hit: { nx: number; ny: number; depth: number }): void {
    const ar = detachedRoot(v, a.part!), br = detachedRoot(other, b.part!), av = contactBody(v, ar), bv = contactBody(other, br);
    const massA = pushMass(v, ar), massB = pushMass(other, br), share = massB / (massA + massB);
    const correction = Math.min(.1, hit.depth);
    av.x -= hit.nx * correction * share;
    av.y -= hit.ny * correction * share;
    bv.x += hit.nx * correction * (1 - share);
    bv.y += hit.ny * correction * (1 - share);
    const speed = Math.max(0, (av.vx - bv.vx) * hit.nx + (av.vy - bv.vy) * hit.ny), j = speed / (1 / massA + 1 / massB);
    av.vx -= hit.nx * j / massA;
    av.vy -= hit.ny * j / massA;
    bv.vx += hit.nx * j / massB;
    bv.vy += hit.ny * j / massB;
    const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, z = Math.max(a.z, b.z) + .1;
    queueContact(ctx, v, { x, y, z, nx: -hit.nx, ny: -hit.ny, nz: 0, impulse: j * .5, source: `vehicle:${other.id}` });
    queueContact(ctx, other, { x, y, z, nx: hit.nx, ny: hit.ny, nz: 0, impulse: j * .5, source: `vehicle:${v.id}` });
}
/**
 * A braced unit on a defensive line meets the dozer. Short of the unit's brace the dozer stops dead
 * against it; at or past it the unit is knocked loose for good and the dozer pays some of its speed.
 * Returns whether the line held.
 */
function lineHolds(ctx: SubstepContext, v: VehicleState, nx: number, ny: number): boolean {
    const a = v.traffic, unit = AUTHORITY_UNITS[v.definitionId];
    if (!a?.braced || !unit || v.status !== 'operational')
        return false;
    const { dozer, town } = ctx;
    const closing = dozer.vx * nx + dozer.vy * ny;
    const force = chargeForce(dozerPushMass(dozer, ctx.engineMul, ctx.bladeMul), closing, dozer.bladeDown, dozer.resistanceCut ?? 0, DOZER.maxSpeed, (town.traffic?.runUp ?? 0) / RUN_SECONDS);
    if (force >= unit.brace) {
        a.braced = false;
        a.breached = true;
        a.post = undefined;
        a.mode = 'pursue';
        a.modeT = 0;
        dozer.vx *= BREACH_KEEP;
        dozer.vy *= BREACH_KEEP;
        if (town.traffic) town.traffic.breaches++;
        return false;
    }
    if (closing > 0) {
        dozer.vx -= nx * closing;
        dozer.vy -= ny * closing;
        if (town.traffic) town.traffic.stalled = true;
    }
    return true;
}
/** The dozer body shoves a part above its deck; the lighter side gives way more. A dozer that is not driving at the part is only a wall to it. */
function dozerContact(ctx: SubstepContext, v: VehicleState, a: VehicleBox): void {
    const { dozer, town } = ctx;
    const dozerBox: VehicleBox = { x: dozer.x, y: dozer.y, w: DOZER.radius * 1.6, d: DOZER.radius * 1.6, z: terrainHeightAt(town.terrain, dozer.x, dozer.y), h: .65, heading: dozer.heading };
    const hit = boxContact(dozerBox, a);
    if (!hit || a.z + a.h <= dozerBox.z + .25)
        return;
    const root = detachedRoot(v, a.part!), body = contactBody(v, root);
    const unit = root === undefined && v.traffic?.role === 'police' ? AUTHORITY_UNITS[v.definitionId] : undefined;
    if (unit && lineHolds(ctx, v, hit.nx, hit.ny)) {
        // The unit does not give at all: the dozer backs out of the overlap, and it is no counted hit.
        dozer.x -= hit.nx * Math.min(.08, hit.depth);
        dozer.y -= hit.ny * Math.min(.08, hit.depth);
        v.traffic!.dozerContact = Math.max(v.traffic!.dozerContact, .01);
        return;
    }
    const mass = pushMass(v, root) * (unit?.heft ?? 1);
    const speed = Math.max(0, (dozer.vx - body.vx) * hit.nx + (dozer.vy - body.vy) * hit.ny);
    const push = dozerPushMass(dozer, ctx.engineMul, ctx.bladeMul), give = mass / (mass + push);
    dozer.x -= hit.nx * Math.min(.08, hit.depth) * give;
    dozer.y -= hit.ny * Math.min(.08, hit.depth) * give;
    body.x += hit.nx * Math.min(.12, hit.depth) * (1 - give);
    body.y += hit.ny * Math.min(.12, hit.depth) * (1 - give);
    if (root === undefined && v.traffic)
        v.traffic.dozerContact = Math.max(v.traffic.dozerContact, speed, .01);
    queueContact(ctx, v, { x: a.x - hit.nx * a.w * .4, y: a.y - hit.ny * a.d * .4, z: a.z + .2, nx: hit.nx, ny: hit.ny, nz: 0, impulse: speed * 1.4, source: dozer.vx * hit.nx + dozer.vy * hit.ny > .3 ? 'dozer' : 'solid' });
}
/** How hard the dozer is to shove: engine, a lowered blade and speed all add heft. */
export function dozerPushMass(dozer: Dozer, engineMul: number, bladeMul: number): number {
    const speed = Math.min(1, Math.hypot(dozer.vx, dozer.vy) / DOZER.maxSpeed);
    return 8 * engineMul * (dozer.bladeDown ? bladeMul : 1) * (1 + speed * .5);
}
/** Each blade point touching the part applies a crushing load for this substep, while one of them is driving into the other. */
function bladeContacts(ctx: SubstepContext, v: VehicleState, a: VehicleBox): void {
    const { dozer } = ctx;
    const fx = Math.cos(dozer.heading), fy = Math.sin(dozer.heading), body = contactBody(v, detachedRoot(v, a.part!));
    // A parked blade is only a wall: the load comes from the dozer pushing or the vehicle running onto it.
    const press = clamp(Math.max(dozer.vx * fx + dozer.vy * fy, -(body.vx * fx + body.vy * fy)) / .8, 0, 1);
    if (press <= 0)
        return;
    for (const pt of bladePoints(dozer)) {
        const point: VehicleBox = { x: pt.x, y: pt.y, w: .16, d: .16, z: dozer.bladeDown ? .05 : .4, h: .5, heading: dozer.heading };
        if (!boxContact(point, a))
            continue;
        // The blade reaches a braced unit before the tracks do: it holds or breaks here.
        if (v.traffic?.braced && detachedRoot(v, a.part!) === undefined && lineHolds(ctx, v, fx, fy))
            return;
        if (v.traffic && detachedRoot(v, a.part!) === undefined)
            v.traffic.bladeContact += ctx.sub;
        queueContact(ctx, v, { x: pt.x, y: pt.y, z: point.z + .22, nx: Math.cos(dozer.heading), ny: Math.sin(dozer.heading), nz: 0, impulse: 0, load: 24 * ctx.bladeMul * press, dt: ctx.sub, source: 'blade' });
    }
}
/** Moving debris strikes the first part it touches and bounces off it. */
function hitByRubble(town: Town, v: VehicleState): void {
    // Part boxes are costly to pose, so they are built once and again only after a hit deforms the vehicle.
    let boxes: VehicleBox[] | undefined;
    const bounds = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
    for (const r of town.rubble) {
        if (r.sleeping)
            continue;
        boxes ??= boundBoxes(vehicleBoxes(v), bounds);
        // A body's corners reach at most half its diagonal from its centre.
        const reach = Math.hypot(r.w, r.d) * .5 + .01;
        if (r.x + reach < bounds.minX || r.x - reach > bounds.maxX || r.y + reach < bounds.minY || r.y - reach > bounds.maxY)
            continue;
        if (strikeVehicle(v, boxes, r))
            boxes = undefined;
    }
}
/** Fill `bounds` with the world-axis box around every part; returns the parts. */
function boundBoxes(boxes: VehicleBox[], bounds: { minX: number; minY: number; maxX: number; maxY: number }): VehicleBox[] {
    bounds.minX = bounds.minY = Infinity;
    bounds.maxX = bounds.maxY = -Infinity;
    for (const b of boxes) {
        const a = boxBounds(b);
        bounds.minX = Math.min(bounds.minX, a.x); bounds.minY = Math.min(bounds.minY, a.y);
        bounds.maxX = Math.max(bounds.maxX, a.x + a.w); bounds.maxY = Math.max(bounds.maxY, a.y + a.d);
    }
    return boxes;
}
/** The first part an awake body overlaps takes the hit and nudges the body off; true when one did. */
function strikeVehicle(v: VehicleState, boxes: VehicleBox[], r: Town['rubble'][number]): boolean {
    const other = { x: r.x, y: r.y, w: r.w, d: r.d, z: r.elev, h: r.thickness, heading: r.heading };
    for (const b of boxes) {
        const hit = boxContact(b, other);
        if (!hit)
            continue;
        const impulse = Math.max(0, -((r.vx - v.vx) * hit.nx + (r.vy - v.vy) * hit.ny)) + Math.max(0, -r.vz) * r.mass;
        hitVehicle(v, [{ x: r.x, y: r.y, z: r.elev, nx: -hit.nx, ny: -hit.ny, nz: r.vz < -.5 ? -1 : 0, impulse, source: `debris:${r.id}` }]);
        r.vx += hit.nx * .1;
        r.vy += hit.ny * .1;
        r.vz = Math.max(r.vz, 0);
        return true;
    }
    return false;
}
