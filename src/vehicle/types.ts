import type { RoadVehicle } from '../structure/types';
export type PartRole = 'frame' | 'engine' | 'panel' | 'cab' | 'wheel' | 'track' | 'glass' | 'equipment' | 'trailer';
export interface VehiclePart {
    pitch?: number;
    /** Skin attachments follow the parent's compressed dimensions and shear. */
    surface?: 'front' | 'left' | 'right' | 'top';
    id: string;
    parent: string | null;
    role: PartRole;
    x: number;
    y: number;
    z: number;
    length: number;
    width: number;
    height: number;
    mass: number;
    strength: number;
    mount: number;
    deform: number;
    color: 'paint' | 'dark' | 'glass' | 'steel' | 'beacon' | 'siren';
    shape: 'box' | 'slope' | 'wheel' | 'track';
}
export interface VehicleDefinition {
    modelId?: string;
    garage?: import('../garage/assembly').Assembly;
    id: string;
    name: string;
    family: string;
    length: number;
    width: number;
    height: number;
    mass: number;
    cash: number;
    /** Smaller than the dozer: hits compact the body into a dense block instead of breaking it apart. */
    crushable: boolean;
    paints: [
        number,
        number
    ];
    parts: VehiclePart[];
    drive: {
        steering: 'front' | 'rear' | 'tracks';
        speed: number;
        accel: number;
        turn: number;
        wheelbase: number;
        traction: number;
        clearance: number;
        push: number;
    };
}
export interface PartState {
    resistance?: number;
    damage: number;
    mountDamage: number;
    bendX: number;
    bendY: number;
    crush: number;
    detached: boolean;
    x: number;
    y: number;
    z: number;
    heading: number;
    vx: number;
    vy: number;
    vz: number;
    omega: number;
    sleeping: boolean;
    rest: number;
}
/**
 * How far a crushable vehicle has been compacted. Hits raise `target` (0 to 1) and `amount` folds
 * toward it over a moment. The sides split the target by where the hits landed: the front, rear,
 * +Y side, -Y side and roof. `lx`, `ly` are the last push direction in vehicle space.
 */
export interface Compaction {
    amount: number;
    target: number;
    lx: number;
    ly: number;
    front: number;
    rear: number;
    sideP: number;
    sideN: number;
    top: number;
}
export interface VehicleState extends RoadVehicle {
    custom?: import('../garage/damage').Damage;
    scorched?: boolean;
    /** The sling owns the chassis pose until impact. Keep its identity for rendering and scoring. */
    suspended?: boolean;
    /** Downward speed after losing an independent road. Absent on ground vehicles. */
    dropSpeed?: number;
    deckId?: string;
    gradePitch?: number;
    grade?: { pitch: number; roll: number };
    compact: Compaction;
    scale: number;
    id: number;
    definitionId: string;
    variant: number;
    lotId: string | null;
    /** Off-street household car. It can be wrecked, but carries no bounty or equipment refund. */
    residential?: { paint: number; project: boolean; snow: boolean };
    yardOwner?: string;
    status: 'operational' | 'disabled' | 'wreck';
    paid: boolean;
    pendingCash: number;
    parts: PartState[];
    omega: number;
    pitch: number;
    roll: number;
    steer: number;
    waypoints: {
        x: number;
        y: number;
    }[];
    waypoint: number;
    autonomous: boolean;
    reverseRemaining: number;
    roadDemo?: boolean;
    loop?: boolean;
    routeStatus: 'parked' | 'driving' | 'waiting' | 'reversing' | 'blocked';
    delay: number;
    retries: number;
    sleeping: boolean;
    rest: number;
    revision: number;
    debugParts: boolean;
    /** Direct drive from an AI driver: signed target speed and front-wheel angle. Bypasses waypoints. */
    control?: VehicleControl;
    /** Heavy vehicles that wreck on a hit count instead of accumulated part damage. */
    wreckAfterHits?: number;
    hits?: number;
    /** The rail line a car stands on, and whether it has been shoved off it; absent for road vehicles. */
    rail?: RailSeat;
    /** The berth a ferry lies at, and whether it has been rammed loose; absent for everything on land. */
    afloat?: FloatSeat;
    /** A parked roadblock can resist a broadside or rotate on the axle away from the blade. */
    parkingBrake?: boolean;
    /** Freshly ejected loads skid on steel until they slow down. */
    skidding?: boolean;
    pivot?: { axle: number; rate: number; travel: number; x: number; y: number };
    /** Separation time filters chatter between blade samples and successive chassis parts. */
    bladeHold?: number;
    /** A supported wreck gets a short free slide when the operator lifts. */
    seated?: boolean;
    /** Traffic driver state; absent for parked and yard vehicles. */
    traffic?: TrafficAgent;
}
/**
 * A hull's hold on its berth. While `moored` it stays at (`x`, `y`) facing `heading`; cast loose it
 * drifts on the water and never comes ashore.
 */
export interface FloatSeat {
    x: number;
    y: number;
    heading: number;
    moored: boolean;
    /** The hardest grounding of a drifting hull this step, for the world to turn into damage: its direction and speed. */
    hit?: { nx: number; ny: number; impulse: number };
    /** Spray along the shore it last ran onto, and how long ago: drawn only. */
    splash?: { x0: number; y0: number; x1: number; y1: number; t: number };
}
/**
 * A rail car's hold on its track. `axis: 'x'` is a line running east-west along `y = at`, between
 * `from` and `to`. On the rails the car rolls along the line and nothing else; once `derailed` it
 * is an ordinary heavy body lying toward `side` (+1 south or east, -1 north or west).
 */
export interface RailSeat {
    axis: 'x' | 'y';
    at: number;
    from: number;
    to: number;
    /** The way the car faces along the line. */
    heading: number;
    derailed: boolean;
    side: number;
    /** The hardest wall strike of a derailed car this step, for the world to turn into damage. */
    hit?: { x: number; y: number; nx: number; ny: number; impulse: number };
}
export interface VehicleControl {
    speed: number;
    steer: number;
    /** Acceleration toward the target speed, world units/s². */
    accel: number;
}
export type TrafficRole = 'civilian' | 'police';
export type TrafficMode = 'cruise' | 'pass' | 'turn-forward' | 'turn-reverse' | 'pursue' | 'ram' | 'recoil' | 'post' | 'hold';
/**
 * A slot in a defensive line: where to park and which way to lie, on a ring of radius `r` round
 * the structure at (`cx`, `cy`), so a unit driving to it goes round the building, not through it.
 */
export interface TrafficPost { x: number; y: number; heading: number; cx: number; cy: number; r: number }
export interface TrafficAgent {
    /** Optional civilian finish, independent of the parked household flag. */
    paint?: number;
    /** One continuous wait at the stop line, including time spent yielding to a crossing movement. */
    junctionWait?: number;
    waitingAt?: string;
    /** Driver is at a standstill until the obstruction clears. */
    delayed?: boolean;
    role: TrafficRole;
    mode: TrafficMode;
    /** Lane ids of the current route and the sampled points along them. */
    lanes: string[];
    path: { x: number; y: number; lane: number }[];
    pathIndex: number;
    exitLane: string;
    cruise: number;
    modeT: number;
    turnStartHeading: number;
    /** When the current three-point turn began, in simulation seconds. */
    turnAt: number;
    /** Where and when the driver last met something blocking the road (police: the dozer), in simulation seconds. */
    sawX: number;
    sawY: number;
    sawAt: number;
    repathAt: number;
    stuckT: number;
    /** Seconds spent pressing on without moving. */
    jamT: number;
    hitCd: number;
    /** Strongest dozer contact speed since the driver last read it. */
    dozerContact: number;
    bladeContact: number;
    /** Police: closing speed of its own nose striking the dozer this step. */
    ramContact: number;
    /** Police: no direct charge before this time, after getting stuck on the way in. */
    ramAfter: number;
    ramFails: number;
    /** Police: seconds left of counting as wedged against the dozer's tracks. */
    pinT: number;
    /** Police: the line slot it is driving to or holding; absent, it hunts the dozer. */
    post?: TrafficPost;
    /** Police: parked on its post and set, so only a hard enough charge moves it. */
    braced: boolean;
    /** Police: knocked off a line once; it hunts from then on. */
    breached: boolean;
    /** Police: the side of the dozer it comes in on, radians off the dozer's heading; 0 is straight at it. */
    flank: number;
    /** Sideways offset from the lane the driver is steering at now; eases toward `pass`. */
    swerve: number;
    /** Civilians going around something: the offset wanted, what is being passed, where it is and its half length. */
    pass: number;
    passKey: string;
    passX: number;
    passY: number;
    passR: number;
    /** Seconds held up behind something that is not moving off. */
    waitT: number;
    /** What blocked the path last step (an obstacle key), so two cars can tell they block each other. */
    blockedBy: string;
    /** Seconds left of easing past `pushKey`, the car this one is locked up with, and how often it has backed off instead. */
    pushT: number;
    pushKey: string;
    backoffs: number;
}
export interface VehicleContact {
    x: number;
    y: number;
    z: number;
    nx: number;
    ny: number;
    nz: number;
    impulse: number;
    source: string;
    load?: number;
    dt?: number;
}
export interface PartPose {
    x: number;
    y: number;
    z: number;
    heading: number;
    length: number;
    width: number;
    height: number;
    shearX: number;
    shearY: number;
    pitch: number;
    roll: number;
}
