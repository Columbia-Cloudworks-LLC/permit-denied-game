import { ARMOR } from './armor';
import type { PartRole, VehicleDefinition, VehiclePart } from './types';
/** Standard body plans and the art each accepts, in body-picker order.
 * The first model is the default for older, resized files without modelId. */
const bodies = {
    sedan: ['car', 'police-cruiser', 'state-interceptor'],
    hatchback: ['hatchback'],
    pickup: ['pickup'],
    humvee: ['guard-humvee'],
    van: ['panel-van', 'tactical-van'],
    box: ['box-truck', 'dot-dump-truck', 'guard-troop-truck'],
    bus: ['bus'],
    tractor: ['tractor'],
    combine: ['combine'],
    forklift: ['forklift'],
    skid: ['skid-steer'],
    excavator: ['excavator'],
    trailer: ['tractor-trailer'],
    locomotive: ['freight-locomotive'],
    boxcar: ['boxcar'],
    tanker: ['tank-car'],
    monorail: ['monorail-car'],
    ferry: ['state-ferry'],
    special: [], // Scenery models are registered by the workshop.
};
export const VEHICLE_BODIES = Object.keys(bodies) as (keyof typeof bodies)[];
export interface VehicleSource {
    /** The workshop keeps the body identity when the saved asset receives a new id. */
    modelId?: string;
    id: string;
    name: string;
    family: 'passenger' | 'truck' | 'tractor' | 'machine' | 'rail' | 'boat';
    body: keyof typeof bodies;
    length: number;
    width: number;
    height: number;
    mass: number;
    cash: number;
    paints: [
        number,
        number
    ];
    speed: number;
    steering: 'front' | 'rear' | 'tracks';
    /** Roof beacon pair for emergency vehicles. */
    lightbar?: boolean;
    /** Overrides the mass rule for whether hits crush this vehicle. */
    crushable?: boolean;
}
/** Vehicles up to this mass are smaller than the dozer and crush under it. */
const CRUSHABLE_MASS = 5;
/** Mass share, strength, mount strength and deformation by role, before scaling to the vehicle's mass. */
function roleStats(role: PartRole): Pick<VehiclePart, 'mass' | 'strength' | 'mount' | 'deform'> {
    const strong = role === 'frame' || role === 'engine';
    if (strong)
        return { mass: 8, strength: 85, mount: 1e6, deform: .24 };
    return {
        mass: role === 'trailer' ? 5 : role === 'cab' ? 3 : 1,
        strength: role === 'glass' ? 6 : role === 'wheel' || role === 'track' ? 35 : 24,
        mount: role === 'trailer' ? 65 : 38,
        deform: .68,
    };
}
/** Collects parts in definition order; part indices are their identity at runtime. */
class PartList {
    readonly parts: VehiclePart[] = [];
    add(id: string, role: PartRole, x: number, y: number, z: number, length: number, width: number, height: number, parent = 'frame', shape: VehiclePart['shape'] = 'box', color: VehiclePart['color'] = 'paint'): VehiclePart {
        const { mass, strength, mount, deform } = roleStats(role);
        const part: VehiclePart = { id, parent: id === 'frame' ? null : parent, role, x, y, z, length, width, height, mass, strength, mount, deform, color, shape };
        this.parts.push(part);
        return part;
    }
    find(id: string): VehiclePart {
        return this.parts.find(p => p.id === id)!;
    }
}
/** Shared proportions every body plan builds from. */
interface Chassis { s: VehicleSource; l: number; w: number; h: number; tracked: boolean; tractor: boolean; cabX: number; cabL: number; cabW: number; cabH: number }
/** Assemblies use local +X forward. Children are placed in vehicle space, then inherit parent displacement. */
export function buildChassis(s: VehicleSource): VehicleDefinition {
    if (s.body === 'special') throw Error('A special model requires its workshop assembly.');
    if (s.family === 'rail')
        return buildRailCar(s);
    if (s.family === 'boat')
        return buildFerry(s);
    const { length: l, width: w, height: h } = s;
    const list = new PartList();
    const tracked = s.steering === 'tracks', tractor = s.body === 'tractor' || s.body === 'trailer';
    const passenger = s.family === 'passenger', humvee = s.body === 'humvee';
    list.add('frame', 'frame', 0, 0, .22, l * .86, w * .64, .22, '', 'box', 'steel');
    list.add('engine', 'engine', tractor || passenger || humvee ? (humvee ? .3 : .22) * l : -.26 * l, 0, passenger ? .28 : .4, l * .26, w * .53, passenger ? .24 : h * .25, 'frame', 'box', 'dark');
    const enclosed = s.body === 'bus' || s.body === 'van';
    const c: Chassis = { s, l, w, h, tracked, tractor, cabX: cabOffset(s, tractor) * l,
        cabL: l * (enclosed ? .88 : humvee ? .36 : .34), cabW: w * (enclosed ? .76 : humvee ? .84 : .68), cabH: h - .58 };
    addRunningGear(list, c);
    addCab(list, c, enclosed);
    for (const attach of BODY_ATTACHMENTS)
        attach(c, list);
    const parts = list.parts;
    const shares = parts.reduce((n, p) => n + p.mass, 0);
    for (const p of parts) {
        p.mass = s.mass * p.mass / shares;
        p.strength *= Math.sqrt(s.mass / 2);
        p.mount *= Math.sqrt(s.mass / 2);
    }
    const d: VehicleDefinition = { ...s, crushable: s.crushable ?? s.mass <= CRUSHABLE_MASS, parts, drive: { steering: s.steering, speed: s.speed, accel: passenger ? 9.2 : 2,
            turn: tracked ? 1.4 : .65, wheelbase: l * .64, traction: tracked ? .9 : .65, clearance: tracked || tractor ? .28 : .13, push: s.mass * .65 } };
    validateVehicle(d);
    return d;
}
/** Rolling stock is plate steel: its skin and mounts take this many times a road vehicle's load. */
const RAIL_STRENGTH = 3;
/**
 * A rail car: an underframe on two trucks with a body on top. It has no driver; it stands on a
 * rail line and rolls along it until it is shoved off (`rail.ts`). The second part is the centre
 * sill, in the engine slot every vehicle has.
 */
function buildRailCar(s: VehicleSource): VehicleDefinition {
    const { length: l, width: w, height: h } = s;
    const list = new PartList(), deck = .62;
    list.add('frame', 'frame', 0, 0, .4, l * .96, w * .78, .22, '', 'box', 'steel');
    list.add('engine', 'engine', 0, 0, .2, l * .5, w * .3, .2, 'frame', 'box', 'dark');
    for (const end of [-1, 1])
        for (const side of [-1, 1])
            list.add(`wheel-${end}-${side}`, 'wheel', end * l * .34, side * w * .4, 0, .46, w * .14, .46, 'frame', 'wheel', 'dark');
    if (s.body === 'locomotive') {
        list.add('hood', 'equipment', l * .12, 0, deck, l * .62, w * .62, h * .56);
        list.add('nose', 'equipment', l * .455, 0, deck, l * .07, w * .62, h * .3, 'hood', 'slope');
        list.add('cab', 'cab', -l * .31, 0, deck, l * .2, w * .92, h - deck - .1);
        list.add('glass', 'glass', -l * .21 + .01, 0, deck + (h - deck) * .5, .02, w * .8, (h - deck) * .28, 'cab', 'box', 'glass').surface = 'front';
        list.add('roof', 'panel', -l * .31, 0, h - .1, l * .22, w * .98, .1, 'cab').surface = 'top';
        list.add('stack', 'equipment', l * .2, 0, deck + h * .56, l * .08, w * .3, h * .1, 'hood', 'box', 'dark');
        for (const side of [-1, 1])
            list.add(`walkway-${side}`, 'panel', l * .12, side * w * .4, deck, l * .62, w * .14, .06, 'frame', 'box', 'steel');
    }
    else if (s.body === 'tanker') {
        list.add('tank', 'equipment', 0, 0, deck + .1, l * .86, w * .74, h - deck - .28);
        for (const end of [-1, 1])
            list.add(`head-${end}`, 'equipment', end * l * .45, 0, deck + .22, l * .05, w * .56, h - deck - .52, 'tank');
        list.add('dome', 'equipment', 0, 0, h - .18, l * .1, w * .3, .18, 'tank', 'box', 'steel');
        for (const end of [-1, 1])
            list.add(`saddle-${end}`, 'panel', end * l * .3, 0, deck, l * .08, w * .8, .14, 'frame', 'box', 'steel');
    }
    else if (s.body === 'monorail') {
        // A low streamlined car: the body hangs over the beam, glazed down both sides, blunt at both ends.
        list.add('body', 'equipment', 0, 0, deck - .1, l * .84, w * .92, h - deck);
        for (const end of [-1, 1])
            list.add(`nose-${end}`, 'equipment', end * l * .455, 0, deck - .1, l * .09, w * .72, (h - deck) * .7, 'body');
        for (const side of [-1, 1])
            list.add(`windows-${side}`, 'glass', 0, side * (w * .46 + .02), deck + (h - deck) * .34, l * .74, .02, (h - deck) * .36, 'body', 'box', 'glass').surface = side < 0 ? 'left' : 'right';
        list.add('roof', 'panel', 0, 0, h - .1, l * .82, w * .84, .08, 'body', 'box', 'steel').surface = 'top';
    }
    else {
        list.add('body', 'equipment', 0, 0, deck, l * .94, w * .9, h - deck - .08);
        list.add('roof', 'panel', 0, 0, h - .08, l * .96, w * .94, .08, 'body', 'box', 'steel').surface = 'top';
        for (const side of [-1, 1])
            list.add(`door-${side}`, 'panel', 0, side * (w * .45 + .015), deck + .06, l * .22, .04, (h - deck) * .78, 'body', 'box', 'dark').surface = side < 0 ? 'left' : 'right';
    }
    const parts = list.parts;
    const shares = parts.reduce((n, p) => n + p.mass, 0);
    for (const p of parts) {
        p.mass = s.mass * p.mass / shares;
        p.strength *= Math.sqrt(s.mass / 2) * RAIL_STRENGTH;
        p.mount *= Math.sqrt(s.mass / 2) * RAIL_STRENGTH;
    }
    const d: VehicleDefinition = { ...s, crushable: false, parts, drive: { steering: s.steering, speed: s.speed, accel: 1,
            turn: .3, wheelbase: l * .68, traction: .9, clearance: .3, push: s.mass * .65 } };
    validateVehicle(d);
    return d;
}
/**
 * A double-ended car ferry: a dark hull at the waterline, the car deck, a glazed passenger cabin,
 * a wheelhouse at either end and a funnel amidships. It has no driver; it lies moored on a city
 * plan's water until it is rammed loose (`ferry.ts`). Plate steel, like rolling stock.
 */
function buildFerry(s: VehicleSource): VehicleDefinition {
    const { length: l, width: w, height: h } = s;
    const list = new PartList(), deck = .5, cabin = 1.05, top = 1.85;
    list.add('frame', 'frame', 0, 0, 0, l * .9, w * .86, deck, '', 'box', 'dark');
    list.add('engine', 'engine', 0, 0, .1, l * .3, w * .3, .3, 'frame', 'box', 'dark');
    for (const end of [-1, 1])
        list.add(`prow-${end}`, 'equipment', end * l * .47, 0, 0, l * .06, w * .56, deck, 'frame', 'box', 'dark');
    list.add('car-deck', 'equipment', 0, 0, deck, l * .94, w * .96, cabin - deck);
    list.add('cabin', 'cab', 0, 0, cabin, l * .7, w * .84, top - cabin);
    for (const side of [-1, 1])
        list.add(`windows-${side}`, 'glass', 0, side * (w * .42 + .02), cabin + .28, l * .64, .02, .32, 'cabin', 'box', 'glass').surface = side < 0 ? 'left' : 'right';
    list.add('sun-deck', 'panel', 0, 0, top, l * .74, w * .9, .08, 'cabin', 'box', 'steel').surface = 'top';
    for (const end of [-1, 1])
        list.add(`wheelhouse-${end}`, 'equipment', end * l * .25, 0, top + .08, l * .09, w * .42, .5, 'cabin');
    list.add('funnel', 'equipment', 0, 0, top + .08, l * .07, w * .26, h - top - .08, 'cabin', 'box', 'dark');
    const parts = list.parts;
    const shares = parts.reduce((n, p) => n + p.mass, 0);
    for (const p of parts) {
        p.mass = s.mass * p.mass / shares;
        p.strength *= Math.sqrt(s.mass / 2) * RAIL_STRENGTH;
        p.mount *= Math.sqrt(s.mass / 2) * RAIL_STRENGTH;
    }
    const def: VehicleDefinition = { ...s, crushable: false, parts, drive: { steering: s.steering, speed: s.speed, accel: 1,
            turn: .3, wheelbase: l * .68, traction: .9, clearance: .3, push: s.mass * .65 } };
    validateVehicle(def);
    return def;
}
/** Cab center along the length, as a fraction of it. */
function cabOffset(s: VehicleSource, tractor: boolean): number {
    if (s.body === 'bus' || s.body === 'van')
        return -.04;
    if (tractor)
        return -.2;
    if (s.body === 'humvee')
        return -.07;
    if (s.family === 'truck')
        return .27;
    return s.body === 'combine' ? .18 : -.05;
}
/** Two tracks, or four wheels sized by body: big rear tractor wheels, big front combine wheels. */
function addRunningGear(list: PartList, { s, l, w, h, tracked, tractor }: Chassis): void {
    if (tracked) {
        for (const side of [-1, 1])
            list.add(`track-${side}`, 'track', 0, side * w * .37, 0, l * .86, w * .25, .48, 'frame', 'track', 'dark');
        return;
    }
    // A Humvee's wheels sit out at the corners.
    const reach = s.body === 'humvee' ? .36 : .32;
    for (const end of [-1, 1]) {
        const diameter = wheelDiameter(s, tractor, h, end);
        for (const side of [-1, 1])
            list.add(`wheel-${end}-${side}`, 'wheel', end * l * reach, side * w * .43, 0, diameter, w * .16, diameter, 'frame', 'wheel', 'dark');
    }
}
/** Tractors ride big rear wheels, combines big front ones; others scale with height. */
function wheelDiameter(s: VehicleSource, tractor: boolean, h: number, end: number): number {
    if (tractor)
        return end < 0 ? .96 : .58;
    if (s.body === 'combine')
        return end > 0 ? 1 : .65;
    if (s.body === 'humvee')
        return .66;
    return Math.min(.7, h * .36);
}
function addCab(list: PartList, { h, cabX, cabL, cabW, cabH }: Chassis, enclosed: boolean): void {
    list.add('cab', 'cab', cabX, 0, .48, cabL, cabW, cabH);
    // A thin pane on the front skin, with a painted reveal on every edge.
    list.add('glass', 'glass', cabX + cabL / 2 + .01, 0, .48 + cabH * .39, .02, cabW * .86, cabH * .49, 'cab', 'box', 'glass').surface = 'front';
    list.add('roof', 'panel', cabX, 0, h - .1, cabL + .04, cabW + (enclosed ? .1 : .06), .1, 'cab').surface = 'top';
}
function addHood({ s, l, w, h, tractor }: Chassis, list: PartList): void {
    if (s.body !== 'sedan' && s.body !== 'hatchback' && !tractor)
        return;
    list.add('hood', 'panel', .3 * l, 0, .58, l * .33, w * .7, h * .23, 'frame', 'slope');
    for (const side of [-1, 1])
        list.add(`fender-${side}`, 'panel', -.27 * l, side * w * .32, .62, l * .3, w * .22, .15);
}
function addCargo({ s, l, w, h }: Chassis, list: PartList): void {
    if (s.body !== 'pickup' && s.body !== 'box')
        return;
    list.add('cargo', 'equipment', -.23 * l, 0, .48, l * .48, w * .88, s.body === 'box' ? h * .8 : .38);
    if (s.body === 'pickup')
        list.add('bed-floor', 'panel', -.23 * l, 0, .89, l * .39, w * .65, .06, 'cargo', 'box', 'dark');
}
/** Van and bus side skins; a bus adds a glazed band on each. */
function addSideSkins({ s, cabX, cabL, cabW, cabH }: Chassis, list: PartList): void {
    if (s.body !== 'van' && s.body !== 'bus')
        return;
    for (const side of [-1, 1])
        list.add(`side-${side}`, 'panel', cabX, side * (cabW / 2 + .015), .48, cabL, .04, cabH);
    if (s.body !== 'bus')
        return;
    for (const side of [-1, 1])
        list.add(`windows-${side}`, 'glass', cabX, side * (cabW / 2 + .045), .48 + cabH * .44, cabL * .86, .02, cabH * .42, `side-${side}`, 'box', 'glass').surface = side < 0 ? 'left' : 'right';
}
function addCombine({ s, l, w, h }: Chassis, list: PartList): void {
    if (s.body !== 'combine')
        return;
    list.add('hopper', 'equipment', -.24 * l, .08 * w, .6, l * .48, w * .84, h * .73);
    list.add('header', 'equipment', .61 * l, 0, .15, .75, w * 1.45, .48);
    list.add('feeder', 'equipment', .46 * l, 0, .23, l * .35, w * .32, .24, 'header', 'box', 'steel');
    list.add('auger', 'equipment', -.18 * l, -.63 * w, h * .68, l * .6, .2, .2, 'hopper', 'box', 'steel');
    list.add('auger-elbow', 'equipment', -.38 * l, -.42 * w, h * .68, .2, w * .44, .2, 'auger', 'box', 'steel');
}
function addForklift({ s, l, w, h }: Chassis, list: PartList): void {
    if (s.body !== 'forklift')
        return;
    list.add('counterweight', 'equipment', -.38 * l, 0, .35, l * .22, w * .85, .7);
    list.add('mast', 'equipment', .46 * l, 0, .1, .18, w * .6, h * 1.2, 'frame', 'box', 'steel');
    for (const side of [-1, 1])
        list.add(`fork-${side}`, 'equipment', .7 * l, side * w * .2, .1, l * .46, .12, .08, 'mast', 'box', 'steel');
}
/** Skid steer arm and bucket, or the excavator arm and boom placeholder reshaped below. */
function addArm({ s, l, w, h }: Chassis, list: PartList): void {
    if (s.body !== 'skid' && s.body !== 'excavator')
        return;
    list.add('arm', 'equipment', .27 * l, -.3 * w, .68, l * .85, .18, .22, 'cab', 'slope');
    if (s.body === 'skid') {
        list.add('bucket', 'equipment', .76 * l, 0, .12, l * .26, w * .85, .38, 'arm', 'slope', 'steel');
        Object.assign(list.find('arm'), { z: .65, pitch: -.26 });
    }
    if (s.body === 'excavator')
        list.add('boom', 'equipment', .45 * l, -.3 * w, .9, .24, .23, h * .7, 'arm', 'slope');
}
function addTrailer({ s, l, w }: Chassis, list: PartList): void {
    if (s.body !== 'trailer')
        return;
    list.add('trailer', 'trailer', -l * 1.04, 0, .34, l * .85, w * 1.03, .48);
    list.add('drawbar', 'equipment', -l * .53, 0, .28, l * .3, .12, .12, 'trailer', 'box', 'steel');
    for (const side of [-1, 1])
        list.add(`trailer-wheel-${side}`, 'wheel', -l * 1.15, side * w * .47, 0, .64, .2, .64, 'trailer', 'wheel', 'dark');
}
/** Raise the arm and drop the boom forward, then hang an open bucket from its tip. */
function addExcavatorBucket({ s, l, w }: Chassis, list: PartList): void {
    if (s.body !== 'excavator')
        return;
    const arm = list.find('arm'), boom = list.find('boom');
    Object.assign(arm, { x: l * .21, y: 0, z: 1.35, length: l * .55, height: .22, pitch: .7 });
    Object.assign(boom, { x: l * .61, y: 0, z: 1.2, length: l * .4, height: .18, pitch: -1.15, parent: 'arm' });
    const tip = boom.x + boom.length / 2, mouth = w * .32;
    list.add('coupler', 'equipment', tip, 0, .5, .22, .2, .22, 'boom', 'box', 'steel');
    list.add('bucket', 'equipment', tip + .12, 0, .26, .12, mouth, .4, 'coupler', 'box', 'steel');
    list.add('bucket-floor', 'equipment', tip + .28, 0, .2, .32, mouth, .07, 'bucket', 'box', 'steel').pitch = -.22;
    list.add('bucket-lip', 'equipment', tip + .46, 0, .2, .07, mouth + .04, .13, 'bucket', 'box', 'steel');
    for (const side of [-1, 1])
        list.add(`bucket-side-${side}`, 'equipment', tip + .28, side * (mouth / 2 - .02), .26, .3, .05, .22, 'bucket', 'box', 'steel');
}
/** Tractor fenders sit high over the big rear wheels. */
function raiseTractorFenders({ w, tractor }: Chassis, list: PartList): void {
    if (!tractor)
        return;
    for (const p of list.parts)
        if (p.id.startsWith('fender'))
            Object.assign(p, { z: .98, height: .1, y: Math.sign(p.y) * w * .425, width: w * .17 });
}
function addPassengerShell({ s, l, w }: Chassis, list: PartList): void {
    if(s.family!=='passenger')
        return;
    list.add('body-shell','panel',0,0,.24,l*.92,w*.76,.3);
    list.add('rear-deck','panel',-.34*l,0,.52,l*.25,w*.72,s.body==='hatchback'?.25:.13);
}
/** Wide and low: a flat hood, a squat cabin set back, a stepped slant-back and a roof hatch. */
function addHumvee({ s, l, w, h, cabX, cabL, cabW, cabH }: Chassis, list: PartList): void {
    if (s.body !== 'humvee')
        return;
    list.add('tub', 'panel', 0, 0, .3, l * .96, w * .92, .2);
    list.add('hood', 'panel', .31 * l, 0, .5, l * .36, w * .84, .3);
    list.add('grille', 'equipment', .49 * l, 0, .44, .06, w * .6, .3, 'hood', 'box', 'dark');
    list.add('slant-back', 'equipment', -.33 * l, 0, .5, l * .3, w * .84, cabH * .62);
    for (const side of [-1, 1])
        list.add(`windows-${side}`, 'glass', cabX, side * (cabW / 2 + .012), .48 + cabH * .46, cabL * .8, .02, cabH * .4, 'cab', 'box', 'glass').surface = side < 0 ? 'left' : 'right';
    list.add('hatch', 'equipment', cabX - .04, 0, h, .5, .5, .1, 'roof', 'box', 'dark');
}
function addLightbar({ s, cabX, cabW, h }: Chassis, list: PartList): void {
    if (!s.lightbar)
        return;
    for (const side of [-1, 1])
        list.add(`beacon-${side}`, 'equipment', cabX, side * cabW * .22, h, .22, cabW * .4, .12, 'roof', 'box', side < 0 ? 'beacon' : 'siren');
}
/** Body-plan attachments, in the order their parts are numbered. */
const BODY_ATTACHMENTS: ((c: Chassis, list: PartList) => void)[] = [
    addHood, addCargo, addSideSkins, addCombine, addForklift, addArm, addTrailer, addExcavatorBucket, raiseTractorFenders, addPassengerShell, addHumvee, addLightbar,
];
export function validateVehicle(d: VehicleDefinition): void {
    const fail = (reason: string): never => { throw new Error(`Vehicle ${d.id}: ${reason}`); };
    if (!d.id || !d.name || ![d.length, d.width, d.height, d.mass, d.drive.speed, d.drive.accel, d.drive.wheelbase].every(v => Number.isFinite(v) && v > 0))
        fail('invalid dimensions or movement');
    if (d.parts.length > (d.garage ? 36 : 16) || d.parts.length < 2)
        fail('expected 2–16 damage regions');
    if (new Set(d.parts.map(p => p.id)).size !== d.parts.length)
        fail('duplicate part');
    if (d.parts.filter(p => p.parent === null).length !== 1)
        fail('expected one root');
    for (const p of d.parts)
        validatePart(d, p, fail);
    if (Math.abs(d.parts.reduce((n, p) => n + p.mass, 0) - d.mass) > 1e-6)
        fail('mass mismatch');
    if (d.paints.length !== 2)
        fail('expected two paints');
}
const positive = (v: number) => Number.isFinite(v) && v > 0;
/** Finite, positive dimensions and strengths, and a parent chain that reaches the root without looping. */
function validatePart(d: VehicleDefinition, p: VehiclePart, fail: (reason: string) => never): void {
    if (![p.length, p.width, p.height, p.mass, p.strength, p.mount].every(positive) || ![p.x, p.y, p.z, p.deform].every(Number.isFinite))
        fail(`invalid part ${p.id}`);
    const seen = new Set([p.id]);
    let parent = p.parent;
    while (parent) {
        if (seen.has(parent))
            fail('attachment cycle');
        seen.add(parent);
        const q = d.parts.find(v => v.id === parent);
        if (!q)
            fail(`unknown parent ${parent}`);
        parent = q!.parent;
    }
}
export type VehicleFile = VehicleSource & { garage?: unknown };
export const vehicleFiles = import.meta.glob<VehicleFile>('../world/data/vehicles/**/*.vehicle.json', { eager: true, import: 'default' });
const files = Object.entries(vehicleFiles).sort(([a], [b]) => a.localeCompare(b));
const sources = new Map<string, VehicleFile>();
for (const [, file] of files) {
    if (sources.has(file.id)) throw Error('Duplicate vehicle definition ID: ' + file.id);
    sources.set(file.id, file);
}
export function stockVehicleSource(id: string) {
    return sources.get(id);
}

/** Preserve the chassis of a renamed package. Pre-modelId files can be
 * disambiguated by factory dimensions and the original lightbar option. */
export function chassisId(s: VehicleSource): string {
    const ids: string[] = bodies[s.body];
    if (!Array.isArray(ids)) throw Error('Unknown vehicle body');
    const matches = ids.map(stockVehicleSource).filter((v): v is VehicleFile =>
        !!v && v.body === s.body && v.family === s.family && v.steering === s.steering);
    const model = s.modelId !== undefined ? matches.find(v => v.id === s.modelId) :
        matches.find(v => v.id === s.id) ??
        matches.find(v => v.length === s.length && v.width === s.width && v.height === s.height && !!s.lightbar === !!v.lightbar) ??
        matches.find(v => !!v.lightbar === !!s.lightbar) ?? matches[0];
    if (!model) throw Error('incompatible vehicle model');
    return model.id;
}

// The title screen only needs standard chassis. Resolve authored packages
// when the gameplay art loads, before maps or the designer can open them.
type Workshop = (source: VehicleSource, design?: unknown) => VehicleDefinition;
let workshop: Workshop | undefined;
function needsWorkshop(s: VehicleFile) {
    return s.garage !== undefined || s.body === 'special';
}
export function buildVehicle(file: VehicleFile): VehicleDefinition {
    if (!needsWorkshop(file)) {
        const modelId = chassisId(file);
        return buildChassis(modelId === file.id ? file : { ...file, modelId });
    }
    if (!workshop) throw Error('Load vehicle artwork before opening ' + file.id);
    const { garage, ...source } = file;
    return workshop(source, garage);
}
function loadVehicle([path, source]: [string, VehicleFile]) {
    try { return buildVehicle(source); }
    catch (error) { throw Error(path + ': ' + String(error)); }
}
export const VEHICLES = files.filter(([, s]) => !needsWorkshop(s)).map(loadVehicle);
const byId = new Map(VEHICLES.map(d => [d.id, d]));
export function installWorkshop(assemble: Workshop) {
    if (workshop) return;
    workshop = assemble;
    const installed = files.filter(([, s]) => needsWorkshop(s)).map(loadVehicle);
    VEHICLES.push(...installed);
    refreshVehicleIndex();
}
/** Reindex the active Designer roster after installing or restoring draft packages. */
export function refreshVehicleIndex() {
    byId.clear();
    for (const definition of VEHICLES) byId.set(definition.id, definition);
}
// Mission equipment has no traffic or designer spawn entry. It still runs
// through the same suspension, towing, breakage and wreckage as road vehicles.
function siegeArmor(): VehicleDefinition {
    const { id, length, width, height, deck } = ARMOR;
    const list = new PartList();
    list.add('frame', 'frame', 0, 0, .23, length, width - .24, deck - .23, '', 'box', 'steel');
    list.add('engine', 'engine', -1.05, 0, .43, .94, 1.09, .45, 'frame', 'box', 'dark');
    for (const k of [-1, 1]) {
        list.add('track-' + k, 'track', 0, k * (width / 2 - .18), 0, length - .06, .36, .54, 'frame', 'track', 'dark');
        list.add('skirt-' + k, 'panel', -.04, k * (width / 2 - .08), .42, length - .12, .16, .34);
    }
    list.add('turret', 'cab', -.03, 0, deck, 1.68, 1.2, height - deck);
    list.add('mantlet', 'equipment', .81, 0, .98, .34, .48, .24, 'turret', 'box', 'steel');
    const mass = 9;
    const total = list.parts.reduce((sum, p) => sum + p.mass, 0);
    for (const p of list.parts) {
        p.mass *= mass / total;
        p.strength *= 2.15;
        p.mount *= 2.15;
    }
    const def: VehicleDefinition = {
        id, name: 'Tracked armor', family: 'machine', length, width, height, mass,
        cash: 300, paints: [0x747e56, 0x899372], crushable: true, parts: list.parts,
        drive: { steering: 'tracks', speed: 5, accel: 2, turn: 1.4, wheelbase: 2.1,
            traction: .9, clearance: .25, push: mass * .65 },
    };
    validateVehicle(def);
    return def;
}
let armor: VehicleDefinition | undefined;
export function vehicleDefinition(id: string): VehicleDefinition {
    if (id === ARMOR.id) return armor ??= siegeArmor();
    const d = byId.get(id);
    if (!d) throw new Error(`Unknown vehicle ${id}`);
    return d;
}
