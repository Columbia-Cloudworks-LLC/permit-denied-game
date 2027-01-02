import { BodyGrid } from '../sim/bodyGrid';
import { axleResistance, carry, lever, pry, sweepAxle } from './bladeDynamics';
import { keepInside } from '../world/survey';
import { AUTHORITY_UNITS, BREACH_KEEP, RUN_SECONDS, chargeForce } from '../game/authority';
import { clamp, distToSegment } from '../game/math';
import { DEBRIS, DOZER } from '../game/constants';
import type { Town } from '../world/town';
import { deckBelow, terrainHeightAt, roadSurfaceAt } from '../world/roads';
import { resolveTraversal, terrainTraversalAt } from '../world/terrainFeatures';
import { cellWorldBox } from '../structure/types';
import type { WorldEvent } from '../structure/types';
import type { ParticlePool } from '../fx/particles';
import { SpatialHash } from '../sim/spatial';
import { destroyProp } from '../sim/assets';
import { hitObject } from '../sim/objectBehavior';
import { getAsset } from '../world/catalog';
import { contactPlane, heightAt, seatOnTerrain } from '../world/elevation';
import { bladePoints, type Dozer } from './dozer';
import { createVehicle, hitVehicle, wreckFromAbove, onDriveway, scanPartPose, detachedRoot, pushMass, stepVehicle, stepDetached, FERRY, RAIL } from './runtime';
import { ferryShore, noteFerryHit, stepFerries } from './ferry';
import { noteRailHit, stepRailCars } from './rail';
import { vehicleDefinition, stockVehicleSource } from './definitions';
import type { VehicleState, VehicleContact } from './types';
export function migrateVehicles(town: Town): void {
    if (town.props.some(p => stockVehicleSource(p.assetId))) town.props = town.props.filter(p => {
        if (!stockVehicleSource(p.assetId))
            return true;
        const v = createVehicle(p.assetId, p.x + p.w / 2, p.y + p.d / 2, p.heading, p.variant);
        const def = vehicleDefinition(p.assetId);
        v.scale = Math.min(p.w / def.length, p.d / def.width);
        v.lotId = p.lotId;
        v.elev = p.elev;
        if (town.network.grade) seatOnTerrain(town.network.grade, v);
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
    /** Static owners retain their relative position after localized replacement. */
    owner?: number;
    /** Only fixed geometry stores the projected footprint between steps. */
    footprint?: ReturnType<typeof boxBounds>;
}
// An active vehicle's final pose usually starts the next substep. Share the
// exact, immutable part boxes until a pose input changes. A correction after
// posing can change x/y without bumping revision. Detached and articulated
// assemblies have additional pose inputs, so always rebuild their geometry.
const posedBoxes = new WeakMap<VehicleState, {
    x: number; y: number; heading: number; elev: number; scale: number; pitch: number; roll: number; steer: number;
    revision: number; definitionId: string; boxes: VehicleBox[];
}>();
export function vehicleBoxes(v: VehicleState): VehicleBox[] {
    const rigid = !vehicleDefinition(v.definitionId).parts.some(p => p.role === 'trailer') && !v.parts.some(p => p.detached);
    const old = rigid && posedBoxes.get(v);
    if (old && old.x === v.x && old.y === v.y && old.heading === v.heading && old.elev === v.elev &&
        old.revision === v.revision && old.scale === v.scale && old.steer === v.steer &&
        old.pitch === v.pitch && old.roll === v.roll && old.definitionId === v.definitionId)
        return old.boxes;
    const d = vehicleDefinition(v.definitionId);
    const boxes: VehicleBox[] = [];
    for (let i = 0; i < d.parts.length; i++) {
        const p = d.parts[i]!;
        if (p.role === 'glass' || p.role === 'panel') continue;
        const q = scanPartPose(v, i), tilt = Math.abs(q.pitch) * q.length / 2 + Math.abs(q.roll) * q.width / 2;
        boxes.push({ x: q.x, y: q.y, w: q.length, d: q.width, z: Math.max(0, q.z - tilt), h: q.height + tilt * 2, heading: q.heading, vehicle: v, part: i });
    }
    if (rigid) posedBoxes.set(v, {
        x: v.x, y: v.y, heading: v.heading, elev: v.elev, scale: v.scale, pitch: v.pitch, roll: v.roll, steer: v.steer,
        revision: v.revision, definitionId: v.definitionId, boxes,
    });
    return boxes;
}
export function boxBounds(b: VehicleBox): {
    x: number;
    y: number;
    w: number;
    d: number;
} {
    const cos = Math.abs(Math.cos(b.heading)), sin = Math.abs(Math.sin(b.heading));
    const w = cos * b.w + sin * b.d, d = sin * b.w + cos * b.d;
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
/** A roof under a tread takes the load. A car below an intact landing deck does not. */
export function crushUnderTracks(town: Town, tracks: VehicleBox, speed: number): void {
    for (const v of town.vehicles) {
        if (v.suspended || !v.alive || v.status === 'wreck' || Math.abs(v.elev - (tracks.z + .34)) > .82) continue;
        const def = vehicleDefinition(v.definitionId);
        if (!boxContact(tracks, { x: v.x, y: v.y, w: def.length * v.scale, d: def.width * v.scale, heading: v.heading, z: v.elev, h: .8 })) continue;
        wreckFromAbove(v, speed);
    }
}
// Reject remote structural loads without posing every part of every pristine driveway car.
function outsideLoad(v: VehicleState, x0: number, y0: number, x1: number, y1: number, radius: number): boolean {
    if (v.suspended) return true;
    if (!onDriveway(v)) return false;
    const d = vehicleDefinition(v.definitionId), reach = radius + (d.length + d.width) * .5;
    return v.x < Math.min(x0, x1) - reach || v.x > Math.max(x0, x1) + reach ||
           v.y < Math.min(y0, y1) - reach || v.y > Math.max(y0, y1) + reach;
}
// Loads copy scalar coordinates from each pose. Empty contact lists still
// update vehicle status through hitVehicle, without producing a Map per miss.
const loadContacts: VehicleContact[] = [];
export function vehicleLoad(town: Town, x: number, y: number, z: number, radius: number, impulse: number, source: string): void {
    for (const v of town.vehicles) {
        if (outsideLoad(v, x, y, x, y, radius)) continue;
        const c = loadContacts;
        c.length = 0;
        for (let i = 0; i < v.parts.length; i++) {
            const p = scanPartPose(v, i);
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
        const c = loadContacts;
        c.length = 0;
        for (let i = 0; i < v.parts.length; i++) {
            const p = scanPartPose(v, i);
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
        const c = loadContacts;
        c.length = 0;
        for (let i = 0; i < v.parts.length; i++) {
            const p = scanPartPose(v, i);
            if (p.x >= box.x && p.x <= box.x + box.w && p.y >= box.y && p.y <= box.y + box.d)
                c.push({ x: p.x, y: p.y, z: Math.min(z, p.z + p.height), nx: 0, ny: 0, nz: -1, impulse, source: `${source}:${i}` });
        }
        hitVehicle(v, c);
    }
}
export const vehicleStats = {
    active: 0, sleeping: 0, detached: 0, contacts: 0,
    candidates: 0, checks: 0, indexedParts: 0, parkedParts: 0, staticRebuilds: 0, staticUpdates: 0,
};
interface FixedWorld {
    hash: SpatialHash<VehicleBox>;
    buildings: (SolidCounts & { building: Town['buildings'][number]; retired?: boolean; boxes: VehicleBox[] })[];
    props: (VehicleBox | undefined)[];
    features: Town['features'];
}
const staticCache = new WeakMap<Town, FixedWorld>();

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

export function stepVehicleWorld(town: Town, dozer: Dozer, particles: ParticlePool, events: WorldEvent[], dt: number, bladeMul = 1, engineMul = 1): number {
    migrateVehicles(town);
    if (town.yard?.loads)
        town.yard.loads = town.yard.loads.filter(l => !dropYardLoad(town, l, dt));
    vehicleStats.candidates = vehicleStats.checks = vehicleStats.indexedParts = vehicleStats.parkedParts = vehicleStats.staticRebuilds = vehicleStats.staticUpdates = 0;
    const fixed = staticVehicleHash(town);
    let cash = 0;
    vehicleStats.contacts = 0;
    // At most .12 world units of predicted travel per substep, capped to bound work.
    let maxSpeed = Math.hypot(dozer.vx, dozer.vy);
    for (const v of town.vehicles) maxSpeed = Math.max(maxSpeed, Math.hypot(v.vx, v.vy));
    const steps = Math.min(8, Math.max(1, Math.ceil(maxSpeed * dt / .12))), sub = dt / steps;
    let dynamic = fleets.get(town);
    if (!dynamic) fleets.set(town, dynamic = new FleetIndex());
    const ctx: SubstepContext = { town, dozer, fixed, particles, events, dynamic, candidates: [], nearby: [], hits: [], pending: new Map(), solvedPairs: new Set(), sub, bladeMul, engineMul };
    for (let step = 0; step < steps; step++)
        runSubstep(ctx, particles);
    // A later contact can push either member of an already solved pair.
    // Resolve the final footprint without applying drag or gravity twice.
    const field = town.network.grade;
    if (field) for (const v of town.vehicles) {
        if (v.suspended || v.layer || v.afloat || v.dropSpeed !== undefined) continue;
        const pile = town.pile.heightAt(v.x, v.y);
        v.elev = heightAt(field, v.x, v.y) + (pile > 0 ? Math.min(pile, vehicleDefinition(v.definitionId).drive.clearance) : 0);
    }
    stepRailCars(town, dt, particles, events);
    stepFerries(town, dt, particles, events);
    const moving = movingRubble;
    moving.length = 0;
    for (const r of town.rubble) if (!r.sleeping) moving.push(r);
    if (moving.length && town.vehicles.length) sweepRubble(town, moving, dynamic);
    for (const v of town.vehicles) {
        cash += collectWreckCash(v, events);
    }
    const budget = { remaining: Math.max(0, DEBRIS.activeCap - moving.length) };
    moving.length = 0;
    const support = (x: number, y: number) => terrainHeightAt(town.terrain, x, y) + town.pile.heightAt(x, y);
    vehicleStats.active = vehicleStats.detached = 0;
    for (const v of town.vehicles) {
        stepDetached(v, dt, budget, support);
        if (!v.sleeping) vehicleStats.active++;
        for (let i = 0; i < v.parts.length; i++) {
            const part = v.parts[i]!;
            if (!part.detached) continue;
            if (town.perimeter) {
                const p = vehicleDefinition(v.definitionId).parts[i]!;
                keepInside(town, part, Math.hypot(p.length, p.width) * v.scale / 2);
            }
            if (!part.sleeping) vehicleStats.detached++;
        }
    }
    vehicleStats.sleeping = town.vehicles.length - vehicleStats.active;
    return cash;
}
const CELL = 4;
interface Envelope {
    boxes: VehicleBox[];
    minX: number; minY: number; maxX: number; maxY: number;
    order: number;
}

/** Index whole assemblies, then test their exact part boxes. A detached wheel
 * can travel arbitrarily far, so a separated vehicle indexes parts individually.
 * Sleeping entries keep their immutable snapshot until the pose or membership changes.
 */
class FleetIndex {
    readonly grid = new SpatialHash<Envelope>(CELL);
    private readonly parked = new Map<VehicleState, Envelope>();
    private readonly moving: Envelope[] = [];

    // Only immutable poses can reuse the substep envelope. A change in
    // suspension, body damage or a detached part replaces the boxes.
    parkedBounds(v: VehicleState, boxes: VehicleBox[]) {
        const old = this.parked.get(v);
        return old?.boxes === boxes ? old : undefined;
    }

    refresh(vehicles: VehicleState[]): void {
        for (const body of this.moving) this.remove(body);
        this.moving.length = 0;
        for (const body of this.parked.values()) body.order = -1;
        for (let order = 0; order < vehicles.length; order++) {
            const v = vehicles[order]!;
            // A previously parked load stays marked for removal at the end of refresh.
            if (v.suspended) continue;
            const boxes = vehicleBoxes(v);
            const old = this.parked.get(v);
            const dormant = v.sleeping && !v.autonomous;
            if (dormant && old?.boxes === boxes) {
                old.order = order;
                vehicleStats.parkedParts += boxes.length;
                continue;
            }
            if (old) {
                this.remove(old);
                this.parked.delete(v);
            }
            if (dormant && posedBoxes.get(v)?.boxes === boxes) {
                this.parked.set(v, this.add(boxes, order));
            } else if (v.parts.some(p => p.detached)) {
                for (const b of boxes) this.moving.push(this.add([b], order));
            } else this.moving.push(this.add(boxes, order));
            vehicleStats.indexedParts += boxes.length;
        }
        for (const [v, body] of this.parked) if (body.order < 0) {
            this.remove(body);
            this.parked.delete(v);
        }
    }

    private add(boxes: VehicleBox[], order: number): Envelope {
        const body = { boxes, minX: 0, minY: 0, maxX: 0, maxY: 0, order };
        boundBoxes(boxes, body);
        this.grid.insert(body.minX, body.minY, body.maxX - body.minX, body.maxY - body.minY, body);
        return body;
    }

    private remove(body: Envelope): void {
        this.grid.remove(body.minX, body.minY, body.maxX - body.minX, body.maxY - body.minY, body);
    }
}

const fleets = new WeakMap<Town, FleetIndex>();

/** Freeze the pre-integration poses for the whole substep, including sleepers. */
function runSubstep(ctx: SubstepContext, particles: ParticlePool): void {
    const { town, dozer } = ctx;
    ctx.dynamic.refresh(town.vehicles);
    ctx.pending.clear();
    ctx.solvedPairs.clear();
    for (const v of town.vehicles) {
        if (v.suspended) continue;
        if (!dormant(v, dozer) || v.layer > 0 || v.dropSpeed !== undefined)
            stepVehicleSubstep(ctx, v);
    }
    for (const [v, list] of ctx.pending) {
        hitVehicle(v, list);
        if (list.some(c => c.impulse > 1)) {
            const { x, y, z } = list[0]!;
            // Contacts use world heights. The particle renderer adds the ground back.
            const ground = town.network.grade ? heightAt(town.network.grade, x, y) : 0;
            particles.burst('metal', x, y, Math.max(0, z - ground), .12, v.yardOwner);
        }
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
function removeFixed(hash: SpatialHash<VehicleBox>, box: VehicleBox): void {
    const b = boxBounds(box);
    hash.remove(b.x, b.y, b.w, b.d, box);
}

function insertFixed(hash: SpatialHash<VehicleBox>, box: VehicleBox, owner: number, replacing: boolean): void {
    const b = boxBounds(box);
    box.owner = owner;
    box.footprint = b;
    const before = replacing ? (other: VehicleBox) => other.owner! > owner : undefined;
    hash.insert(b.x, b.y, b.w, b.d, box, before);
}

/** Cache the lot and parked poses without integrating any vehicles. The
 * dynamic grid is still populated in original fleet order at the substep. */
export function prepareVehicleContacts(town: Town): void {
    staticVehicleHash(town);
    // Start from the actual fleet. Refresh still validates each exact pose
    // and assigns contact order after the first traffic decisions.
    const fleet = new FleetIndex();
    fleet.refresh(town.vehicles.filter(v => v.sleeping && !v.autonomous));
    fleets.set(town, fleet);
    for (const v of town.vehicles) if (!v.sleeping || v.autonomous) vehicleBoxes(v);
}

/** Rebuild on topology edits. Ordinary damage, restoration and movement
 * replace only the affected owner in the existing hash, in original order. */
function staticVehicleHash(town: Town): SpatialHash<VehicleBox> {
    let world = staticCache.get(town);
    const n = town.buildings.length;
    const replacing = !!world && world.features === town.features && world.buildings.length === n && world.props.length === town.props.length;
    if (!world || !replacing) {
        world = { hash: new SpatialHash<VehicleBox>(4), buildings: [], props: new Array(town.props.length), features: town.features };
        staticCache.set(town, world);
        vehicleStats.staticRebuilds++;
    }
    const { hash, buildings, props } = world;
    for (let i = 0; i < n; i++) {
        const b = town.buildings[i]!, old = buildings[i], solids = buildingSolids(b);
        if (old?.building === b && old.retired === b.retired && old.standing === solids.standing &&
            old.stripped === solids.stripped && old.fixtures === solids.fixtures) continue;
        if (old) for (const box of old.boxes) removeFixed(hash, box);
        const boxes = b.retired ? [] : buildingBoxes(b);
        buildings[i] = { ...solids, building: b, retired: b.retired, boxes };
        for (const box of boxes) insertFixed(hash, box, i, replacing);
        if (replacing) vehicleStats.staticUpdates++;
    }
    for (let i = 0; i < town.props.length; i++) {
        const p = town.props[i]!, old = props[i];
        const heading = p.parcelAligned ? 0 : p.heading, x = p.x + p.w / 2, y = p.y + p.d / 2;
        if (p.broken ? !old : old?.prop === p && old.x === x && old.y === y && old.w === p.w &&
            old.d === p.d && old.z === p.elev && old.heading === heading) continue;
        if (old) removeFixed(hash, old);
        const box = p.broken ? undefined : { x, y, w: p.w, d: p.d, z: p.elev, h: 1, heading, prop: p };
        props[i] = box;
        if (box) insertFixed(hash, box, n + i, replacing);
        if (replacing) vehicleStats.staticUpdates++;
    }
    if (!replacing) for (const box of landformSolids(town.features, town.network.grade)) insertFixed(hash, box, n + props.length, false);
    return hash;
}
/**
 * Mesas, buttes and outcrops as static solids: one box per run of rock cells along a row, so
 * vehicles see a cliff ahead, stop against it and slide along it like any wall.
 */
export function landformSolids(features: Town['features'], field?: Town['network']['grade']): VehicleBox[] {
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
                // Include both edges of each draped rock strip. A zero-based
                // collision box lets elevated vehicles pass through the cliff.
                let low = Infinity, high = -Infinity;
                for (let k = run; k <= c; k++) for (let j = r; j <= r + 1; j++) {
                    const z = field ? heightAt(field, f.x + k, f.y + j) : 0;
                    low = Math.min(low, z);
                    high = Math.max(high, z);
                }
                boxes.push({ x: f.x + (run + c) / 2, y: f.y + r + .5, w: c - run, d: 1,
                    z: low, h: high - low + Math.max(2, f.tierHeight), heading: 0 });
                run = -1;
            }
        }
    }
    return boxes;
}
function buildingBoxes(b: Town['buildings'][number]): VehicleBox[] {
    const boxes: VehicleBox[] = [];
    for (const c of b.cells)
        if (c.floor === 0 && c.hp > 0) {
            const q = cellWorldBox(b, c);
            boxes.push({ x: q.x + q.w / 2, y: q.y + q.d / 2, w: q.w, d: q.d, z: b.elev, h: 2, heading: 0 });
        }
    for (const f of b.fixtures)
        if (!f.broken && f.floor === 0)
            boxes.push({ x: f.x + f.w / 2, y: f.y + f.d / 2, w: f.w, d: f.d, z: b.elev, h: f.h, heading: 0 });
    return boxes;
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
    dynamic: FleetIndex;
    nearby: Envelope[];
    hits: { b: VehicleBox; hit: NonNullable<ReturnType<typeof boxContact>>; x: number; y: number; order: number }[];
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
    // The waypoint follower alone consumes this nose probe. Through traffic
    // and police already have direct controls from the driver's path check.
    const followsRoute = v.autonomous && !v.control && v.waypoints.length > 0;
    if (town.network.grade) v.grade = v.deckId ? { pitch: v.gradePitch ?? 0, roll: 0 } : v.layer || v.dropSpeed !== undefined
        ? undefined : contactPlane(town.network.grade, v.x, v.y, v.heading);
    if (v.bladeHold) {
        v.bladeHold = Math.max(0, v.bladeHold - sub);
        if (v.seated && !ctx.dozer.bladeDown && v.status !== 'operational' && (ctx.dozer.throttle ?? 0) >= 0)
            v.skidding = Math.hypot(v.vx, v.vy) > 2;
        if (!v.bladeHold || !ctx.dozer.bladeDown || (ctx.dozer.throttle ?? 0) < 0) v.seated = false;
    }
    if (v.pivot) sweepAxle(v, sub, () => axleBlocked(ctx, v));
    else stepVehicle(v, sub, followsRoute && obstacleAhead(ctx, v, d));
    if (v.afloat) {
      // A hull belongs on the water: adrift it is stopped at the shore, moored it does not move at all.
      if (!v.afloat.moored && town.surface && !town.frozen) ferryShore(town.surface, v, prevX, prevY);
    }
    else if (!v.layer && v.dropSpeed === undefined && (town.surface || town.features.length) && terrainTraversalAt(town.features, v.x, v.y, town.surface) !== 'open') {
      const resolved = resolveTraversal(v.x, v.y, prevX, prevY, town.features, town.surface);
      v.x = resolved.x;
      v.y = resolved.y;
      if (resolved.blocked) { v.vx *= 0.2; v.vy *= 0.2; }
    }
    settleOnGround(town, v, d, sub);
    const boxes = vehicleBoxes(v);
    const split = v.parts.some(p => p.detached);
    let fixed = true, others = true;
    const reach = DOZER.bladeReach + DOZER.bladeDepth + DOZER.bladeHalf * (ctx.dozer.bladeWidthMul ?? 1) + .16;
    if (!split) {
        const all = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
        boundBoxes(boxes, all);
        ctx.dynamic.grid.query(all.minX, all.minY, all.maxX - all.minX, all.maxY - all.minY, ctx.nearby);
        // A shared bucket often holds a sidewalk or the next lane. If no
        // footprint intersects the entire assembly, none of its parts can
        // make contact. Keep the existing ordered queries on a possible hit.
        fixed = ctx.fixed.hasCells(all.minX, all.minY, all.maxX, all.maxY, box => {
            const b = box.footprint!;
            return b.x <= all.maxX && b.y <= all.maxY && b.x + b.w >= all.minX && b.y + b.d >= all.minY;
        });
        others = ctx.nearby.some(body => body.boxes[0]!.vehicle !== v &&
            body.minX <= all.maxX && body.minY <= all.maxY && body.maxX >= all.minX && body.maxY >= all.minY);
        const { x, y } = ctx.dozer;
        if (!fixed && !others && (x < all.minX - reach || x > all.maxX + reach ||
            y < all.minY - reach || y > all.maxY + reach)) {
            confineVehicle(town, v, d);
            return;
        }
    }
    const driver = ctx.dozer;
    if (!driver.fall && Math.hypot(driver.x - v.x, driver.y - v.y) <= reach + (d.length + d.width) * v.scale * .5)
        pushBlade(ctx, v, boxes, d.length * v.scale);
    for (const a of boxes) {
        const bounds = boxBounds(a);
        if (fixed) solidContacts(ctx, v, a, bounds);
        if (split) ctx.dynamic.grid.query(bounds.x, bounds.y, bounds.w, bounds.d, ctx.nearby);
        if (others) vehicleContacts(ctx, v, a, bounds);
        // Test each part (including a distant loose wheel) against the current
        // dozer position. Another contact can move the dozer mid-substep.
        if (!ctx.dozer.fall && Math.abs(a.x - ctx.dozer.x) <= bounds.w / 2 + reach && Math.abs(a.y - ctx.dozer.y) <= bounds.d / 2 + reach) {
            dozerContact(ctx, v, a);
            if (split && detachedRoot(v, a.part!) !== undefined) bladeContacts(ctx, v, a);
        }
    }
    confineVehicle(town, v, d);
}

function confineVehicle(town: Town, v: VehicleState, d: ReturnType<typeof vehicleDefinition>): void {
    const margin = town.perimeter ? Math.hypot(d.length, d.width) * v.scale / 2 : d.width;
    keepInside(town, v, margin);
}
/** Whether a short box just ahead of the nose touches anything solid or another vehicle. */
function obstacleAhead(ctx: SubstepContext, v: VehicleState, d: ReturnType<typeof vehicleDefinition>): boolean {
    const { candidates } = ctx;
    const nose = { x: v.x + Math.cos(v.heading) * (d.length / 2 + .7), y: v.y + Math.sin(v.heading) * (d.length / 2 + .7), w: .6, d: d.width, z: v.elev, h: 1, heading: v.heading };
    const ahead = boxBounds(nose);
    ctx.fixed.query(ahead.x, ahead.y, ahead.w, ahead.d, candidates);
    if (candidates.some(b => boxContact(nose, b))) return true;
    ctx.dynamic.grid.query(ahead.x, ahead.y, ahead.w, ahead.d, ctx.nearby);
    return ctx.nearby.some(body => body.boxes.some(b => b.vehicle !== v && boxContact(nose, b) !== undefined));
}
/** Ride the road or terrain, sink into rubble up to ground clearance, and drag through the excess. */
function settleOnGround(town: Town, v: VehicleState, d: ReturnType<typeof vehicleDefinition>, sub: number): void {
    const { network, terrain } = town;
    if (v.dropSpeed === undefined && network.interchange?.ride(v)) return;
    // On a surveyed map, every layer-zero road already shares the ground.
    // A parked vehicle upstairs must still notice the loss of its span.
    let ground: number;
    if (v.layer > 0 || v.dropSpeed !== undefined) {
        const road = v.layer > 0 && roadSurfaceAt(network, v.x, v.y, v.layer);
        if (road && road.on) {
            v.elev = road.elev;
            return;
        }
        v.layer = 0;
        ground = terrainHeightAt(terrain, v.x, v.y);
        const deck = deckBelow(network, v.x, v.y, v.elev);
        const stop = Math.max(ground, deck?.elev ?? -Infinity);
        v.sleeping = false;
        v.dropSpeed = (v.dropSpeed ?? 0) + 12 * sub;
        v.elev = Math.max(stop, v.elev - v.dropSpeed * sub);
        if (v.elev > stop) return;
        if (network.interchange && v.dropSpeed > 3) wreckFromAbove(v, v.dropSpeed);
        v.dropSpeed = undefined;
        if (deck && deck.elev > ground) {
            v.layer = deck.layer;
            if (network.interchange) v.deckId = deck.segmentId;
            return;
        }
    } else if (network.grade && !v.layer) ground = heightAt(network.grade, v.x, v.y);
    else {
        const road = roadSurfaceAt(network, v.x, v.y, v.layer);
        ground = road.on ? road.elev : terrainHeightAt(terrain, v.x, v.y);
    }
    const pile = town.pile.heightAt(v.x, v.y), resistance = Math.max(0, pile - d.drive.clearance);
    v.vx *= Math.exp(-resistance * sub * 6 / d.drive.traction);
    v.vy *= Math.exp(-resistance * sub * 6 / d.drive.traction);
    v.elev = ground + Math.min(pile, d.drive.clearance);
}
const contactBody = (v: VehicleState, root: number | undefined) => root === undefined ? v : v.parts[root]!;
/** Push a part's assembly out of static boxes and cancel its velocity into them. */
function solidContacts(ctx: SubstepContext, v: VehicleState, a: VehicleBox, bounds: ReturnType<typeof boxBounds>): void {
    // A moored hull lies against its pier; nothing ashore shifts it.
    if (v.afloat?.moored) return;
    ctx.fixed.query(bounds.x, bounds.y, bounds.w, bounds.d, ctx.candidates);
    for (const b of ctx.candidates) {
        const hit = candidateContact(a, b);
        if (!hit) continue;
        vehicleStats.contacts++;
        // The hash lives for all substeps. A panel broken by the nose must
        // immediately stop blocking the rear axle and the next car in line.
        if (b.prop?.broken) continue;
        const body = contactBody(v, detachedRoot(v, a.part!));
        const impulse = Math.max(0, body.vx * hit.nx + body.vy * hit.ny);
        if (body === v && impulse > .5) {
            if (b.prop && ctx.town.countyWorks?.shear(v, b.prop, impulse, ctx.particles, ctx.events)) continue;
            if (b.owner! < ctx.town.buildings.length) {
                const target = ctx.town.buildings[b.owner!]!;
                ctx.town.wallStrike?.(v, target, b.x, b.y, hit.nx, hit.ny, impulse);
                ctx.town.countyWorks?.strike(v, target, b.x, b.y, hit.nx, hit.ny, impulse);
            }
        }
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
function candidateContact(a: VehicleBox, b: VehicleBox) {
    vehicleStats.candidates++;
    const reach = (a.w + a.d + b.w + b.d) * .5;
    if (Math.abs(b.x - a.x) > reach || Math.abs(b.y - a.y) > reach) return;
    vehicleStats.checks++;
    return boxContact(a, b);
}

function vehicleContacts(ctx: SubstepContext, v: VehicleState, a: VehicleBox, bounds: ReturnType<typeof boxBounds>): void {
    const { nearby, hits } = ctx;
    hits.length = 0;
    for (const body of nearby) {
        if (body.boxes[0]!.vehicle === v || body.minX > bounds.x + bounds.w || body.maxX < bounds.x ||
            body.minY > bounds.y + bounds.d || body.maxY < bounds.y) continue;
        for (const b of body.boxes) {
            const hit = candidateContact(a, b);
            if (!hit) continue;
            // Reproduce the original per-part hash order: first shared cell
            // (row, column), then vehicle and part in insertion order.
            const box = boxBounds(b);
            const x = Math.floor(Math.max(bounds.x, box.x) / CELL);
            const y = Math.floor(Math.max(bounds.y, box.y) / CELL);
            hits.push({ b, hit, x, y, order: body.order });
        }
    }
    if (hits.length > 1) hits.sort((p, q) => p.y - q.y || p.x - q.x || p.order - q.order || p.b.part! - q.b.part!);
    for (const { b, hit } of hits) {
        const other = b.vehicle!;
        const pair = v.id < other.id ? `${v.id}:${a.part}/${other.id}:${b.part}` : `${other.id}:${b.part}/${v.id}:${a.part}`;
        if (ctx.solvedPairs.has(pair)) continue;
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
    if (speed > 3 && av === v && bv === other) ctx.town.countyWorks?.relay(v, other);
    const x = (a.x + b.x) / 2, y = (a.y + b.y) / 2, z = Math.max(a.z, b.z) + .1;
    queueContact(ctx, v, { x, y, z, nx: -hit.nx, ny: -hit.ny, nz: 0, impulse: j * .5, source: `vehicle:${other.id}` });
    queueContact(ctx, other, { x, y, z, nx: hit.nx, ny: hit.ny, nz: 0, impulse: j * .5, source: `vehicle:${v.id}` });
}
/**
 * A braced unit on a defensive line meets the dozer. Short of the unit's brace the dozer stops dead
 * against it; at or past it the unit is knocked loose for good and the dozer pays some of its speed.
 * Returns whether the line held.
 */
function lineHolds(ctx: SubstepContext, v: VehicleState, nx: number, ny: number, turned = false): boolean {
    const a = v.traffic, unit = AUTHORITY_UNITS[v.definitionId];
    if (!a?.braced || !unit || v.status !== 'operational')
        return false;
    const { dozer, town } = ctx;
    const closing = dozer.vx * nx + dozer.vy * ny;
    const force = chargeForce(dozerPushMass(dozer, ctx.engineMul, ctx.bladeMul), closing, dozer.bladeDown, dozer.resistanceCut ?? 0, DOZER.maxSpeed, (town.traffic?.runUp ?? 0) / RUN_SECONDS);
    if (turned || force >= unit.brace) {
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
    const dozerBox: VehicleBox = { x: dozer.x, y: dozer.y, w: DOZER.radius * 1.6, d: DOZER.radius * 1.6, z: dozer.elev ?? terrainHeightAt(town.terrain, dozer.x, dozer.y), h: .65, heading: dozer.heading };
    const hit = boxContact(dozerBox, a);
    if (!hit || a.z + a.h <= dozerBox.z + .25)
        return;
    const root = detachedRoot(v, a.part!), body = contactBody(v, root);
    const unit = root === undefined && v.traffic?.role === 'police' ? AUTHORITY_UNITS[v.definitionId] : undefined;
    if ((v.parkingBrake || v.pivot) && v.status === 'operational') {
        const closing = Math.max(0, dozer.vx * hit.nx + dozer.vy * hit.ny);
        dozer.vx -= hit.nx * closing;
        dozer.vy -= hit.ny * closing;
        dozer.x -= hit.nx * hit.depth;
        dozer.y -= hit.ny * hit.depth;
        return;
    }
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
function axleBlocked(ctx: SubstepContext, v: VehicleState): boolean {
    const town = ctx.town;
    for (const a of vehicleBoxes(v)) {
        if (detachedRoot(v, a.part!) !== undefined) continue;
        const { x, y, w, d } = boxBounds(a);
        if (x < town.minX || y < town.minY || x + w > town.maxX || y + d > town.maxY) return true;
        if (!v.layer && terrainTraversalAt(town.features, a.x, a.y, town.surface) !== 'open') return true;
        if (v.layer && !roadSurfaceAt(town.network, a.x, a.y, v.layer).on) return true;
        ctx.fixed.query(x, y, w, d, ctx.candidates);
        if (ctx.candidates.some(b => !b.prop?.broken && boxContact(a, b))) return true;
        ctx.dynamic.grid.query(x, y, w, d, ctx.nearby);
        if (ctx.nearby.some(e => e.boxes.some(b => b.vehicle !== v && boxContact(a, b)))) return true;
    }
    return false;
}

/** Each attached assembly gets one impulse, irrespective of the number of
 * overlapping parts. An unloaded point across a gap has no weight. */
function pushBlade(ctx: SubstepContext, v: VehicleState, boxes: VehicleBox[], length: number) {
    const { dozer: d, town, sub } = ctx;
    const fx = Math.cos(d.heading), fy = Math.sin(d.heading), speed = d.vx * fx + d.vy * fy;
    const press = clamp(Math.max(speed, -(v.vx * fx + v.vy * fy)) / .8, 0, 1);
    if (!press) return;
    let x = 0, y = 0, z = 0, count = 0;
    let strikeX = 0, strikeY = 0;
    for (const pt of bladePoints(d)) {
        const base = d.deckId ? d.elev! : town.network.grade ? heightAt(town.network.grade, pt.x, pt.y) : 0;
        const point = { ...pt, w: .16, d: .16, z: base + (d.bladeDown ? .05 : .4), h: .5, heading: d.heading };
        if (!boxes.some(a => boxContact(point, a) && detachedRoot(v, a.part!) === undefined)) continue;
        // Keep the first actual steel contact for local damage. The centre
        // of pressure may be empty space between the front and rear wheels.
        if (!count) { strikeX = pt.x; strikeY = pt.y; }
        x += pt.x; y += pt.y; z += point.z + .22; count++;
    }
    if (!count) return;
    x /= count; y /= count; z /= count;
    const fresh = !v.bladeHold;
    v.bladeHold = .16;
    if (town.countyWorks?.siege?.column.glacis(v, d, sub, speed, fresh, ctx.particles)) return;
    const push = dozerPushMass(d, ctx.engineMul, ctx.bladeMul);
    const patch = lever(v, length, x, y, fx, fy);
    if (v.pivot) {
        const p = v.pivot;
        // Push at walking speed while the tooth is still under the loose
        // end. Backing off lets the remaining angular momentum run down.
        const torque = ((x - p.x) * fy - (y - p.y) * fx) * speed;
        if (d.bladeDown && torque * p.rate > 0)
            p.rate = Math.sign(p.rate) * Math.min(2.55, Math.abs(p.rate) + Math.abs(torque) * sub * push / (length * length));
        return;
    }
    if (v.status === 'operational' && (v.parkingBrake || v.traffic?.braced)) {
        const resistance = axleResistance(town, v, length, patch.offset);
        const turned = d.bladeDown && pry(v, length, patch, speed, push / (12 * resistance));
        const held = v.parkingBrake ? !turned && speed * push < (d.bladeDown ? 65 : 115) * resistance
            : lineHolds(ctx, v, fx, fy, turned);
        if (fresh && speed > 1) {
            if (!d.bladeDown) d.heat += Math.min(7, speed * .72);
            ctx.events.push({ kind: 'impact', material: 'metal', x, y, z, dirX: fx, dirY: fy, mag: Math.min(1.6, speed * .19) });
        }
        if (held) {
            if (speed > 0) {
                // The driver already integrated this tick. Undo only motion into the brake.
                d.x -= fx * speed * sub;
                d.y -= fy * speed * sub;
                if (v.parkingBrake) {
                    d.vx -= fx * speed;
                    d.vy -= fy * speed;
                    d.track += 14 * sub;
                }
                d.lastImpact = Math.max(d.lastImpact, fresh ? .32 : .04);
            }
            return;
        }
        if (v.parkingBrake && turned) {
            d.vx *= .28;
            d.vy *= .28;
            d.axleLoad = .4;
        }
        v.parkingBrake = false;
        d.lastImpact = .36;
        ctx.particles.burst('metal', x, y, .3, .4, v.yardOwner);
        if (turned) return;
    }
    if (v.traffic) v.traffic.bladeContact += sub;
    const mass = pushMass(v);
    const incoming = speed - v.vx * fx - v.vy * fy;
    const road = !v.rail && !v.afloat && !v.custom && !v.roadDemo;
    if (road && d.bladeDown && speed > .05 && !v.traffic?.breached) {
        v.seated = true;
        v.skidding = false;
        carry(d, v, fx, fy, mass, push * (1 + (d.resistanceCut ?? 0)));
        if (fresh) v.omega += clamp(patch.offset * patch.lateral * incoming * 1.65 / length, -1.8, 1.8);
    }
    const strike = fresh && road && speed > 1 && incoming > 1 && !v.wreckAfterHits;
    if (strike) {
        d.lastImpact = Math.max(d.lastImpact, Math.min(.36, incoming * .04));
        if (!d.bladeDown) {
            const loss = clamp(mass / (push + mass), .09, .58);
            d.vx -= fx * speed * loss;
            d.vy -= fy * speed * loss;
            d.track += loss * Math.min(10, incoming);
        }
    }
    // Light bodywork folds under the initial blow. Sustained pressure then
    // keeps loading it even when both bodies have matched speeds.
    const impulse = strike ? Math.min(14, incoming) * (d.bladeDown ? .88 : 1.15) : 0;
    queueContact(ctx, v, { x: strikeX, y: strikeY, z, nx: fx, ny: fy, nz: 0, impulse,
        load: 24 * ctx.bladeMul * press * (d.bladeDown && road ? 2 : 1), dt: sub, source: 'blade' });
}

/** A detached wheel has its own rigid body and cannot lever the parent. */
function bladeContacts(ctx: SubstepContext, v: VehicleState, a: VehicleBox): void {
    const { dozer } = ctx;
    const fx = Math.cos(dozer.heading), fy = Math.sin(dozer.heading), body = contactBody(v, detachedRoot(v, a.part!));
    // A parked blade is only a wall: the load comes from the dozer pushing or the vehicle running onto it.
    const press = clamp(Math.max(dozer.vx * fx + dozer.vy * fy, -(body.vx * fx + body.vy * fy)) / .8, 0, 1);
    if (press <= 0)
        return;
    for (const pt of bladePoints(dozer)) {
        const point: VehicleBox = { x: pt.x, y: pt.y, w: .16, d: .16, z: (dozer.bladeDown ? .05 : .4) +
            (dozer.deckId ? dozer.elev! : ctx.town.network.grade ? heightAt(ctx.town.network.grade, pt.x, pt.y) : 0), h: .5, heading: dozer.heading };
        if (!boxContact(point, a))
            continue;
        queueContact(ctx, v, { x: pt.x, y: pt.y, z: point.z + .22, nx: Math.cos(dozer.heading), ny: Math.sin(dozer.heading), nz: 0, impulse: 0, load: 24 * ctx.bladeMul * press, dt: ctx.sub, source: 'blade' });
    }
}
/** Moving debris strikes the first part it touches and bounces off it. */
// A strike changes velocities and vehicle parts, never the rubble's
// footprint. Bound each piece once, preserving vehicle and impact order.
const movingRubble: Town['rubble'] = [];
let rubbleReach = new Float64Array(0);
let rubbleSize = new Float64Array(0);
const airborneIndex = new BodyGrid<number>(4);
const hitsByIndex: number[] = [];
const originalOrder = (a: number, b: number) => a - b;
function sweepRubble(town: Town, moving: Town['rubble'], fleet: FleetIndex): void {
    const indexed = moving.length >= 128 && town.vehicles.length >= 4;
    if (indexed) airborneIndex.clear();
    if (rubbleReach.length < moving.length) {
        const capacity = Math.max(moving.length,rubbleReach.length * 2,128);
        rubbleReach = new Float64Array(capacity);
        rubbleSize = new Float64Array(capacity*2).fill(NaN);
    }
    let minX = Infinity, minY = Infinity, maxX = -Infinity, maxY = -Infinity;
    for (let i = 0; i < moving.length; i++) {
        const r = moving[i]!;
        if (rubbleSize[2*i] !== r.w || rubbleSize[2*i+1] !== r.d) {
            rubbleSize[2*i] = r.w;
            rubbleSize[2*i+1] = r.d;
            rubbleReach[i] = Math.hypot(r.w, r.d) * .5 + .01;
        }
        const reach = rubbleReach[i];
        if (indexed) airborneIndex.insertSquare(i,r,rubbleReach,i);
        minX = Math.min(minX, r.x - reach);
        minY = Math.min(minY, r.y - reach);
        maxX = Math.max(maxX, r.x + reach);
        maxY = Math.max(maxY, r.y + reach);
    }
    const bounds = { minX: 0, minY: 0, maxX: 0, maxY: 0 };
    for (const v of town.vehicles) {
        let boxes = vehicleBoxes(v);
        const old = fleet.parkedBounds(v, boxes);
        if (old && (maxX < old.minX || minX > old.maxX || maxY < old.minY || minY > old.maxY)) continue;
        boundBoxes(boxes, bounds);
        if (maxX < bounds.minX || minX > bounds.maxX || maxY < bounds.minY || minY > bounds.maxY) continue;
        if (indexed) airborneIndex.query(bounds.minX, bounds.minY, bounds.maxX - bounds.minX,
            bounds.maxY - bounds.minY, hitsByIndex).sort(originalOrder);
        let local = indexed;
        for (let cursor = 0; cursor < (local ? hitsByIndex.length : moving.length); cursor++) {
            const i = local ? hitsByIndex[cursor] : cursor;
            const r = moving[i]!, reach = rubbleReach[i]!;
            if (r.x + reach < bounds.minX || r.x - reach > bounds.maxX || r.y + reach < bounds.minY || r.y - reach > bounds.maxY)
                continue;
            if (strikeVehicle(v, boxes, r, town.network.grade ? heightAt(town.network.grade, r.x, r.y) : 0) && i + 1 < moving.length) {
                boxes = boundBoxes(vehicleBoxes(v), bounds);
                // A strike can move a panel beyond the queried box. Continue
                // from the next original index with the new full footprint.
                local = false;
                cursor = i;
            }
        }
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
function strikeVehicle(v: VehicleState, boxes: VehicleBox[], r: Town['rubble'][number], base: number): boolean {
    const other = { x: r.x, y: r.y, w: r.w, d: r.d, z: base + r.elev, h: r.thickness, heading: r.heading };
    for (const b of boxes) {
        const hit = boxContact(b, other);
        if (!hit)
            continue;
        const impulse = Math.max(0, -((r.vx - v.vx) * hit.nx + (r.vy - v.vy) * hit.ny)) + Math.max(0, -r.vz) * r.mass;
        hitVehicle(v, [{ x: r.x, y: r.y, z: other.z, nx: -hit.nx, ny: -hit.ny, nz: r.vz < -.5 ? -1 : 0, impulse, source: `debris:${r.id}` }]);
        r.vx += hit.nx * .1;
        r.vy += hit.ny * .1;
        r.vz = Math.max(r.vz, 0);
        return true;
    }
    return false;
}
