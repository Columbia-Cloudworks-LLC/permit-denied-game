export const TITLE = "PERMIT DENIED";
export const TAGLINE = "The County Said No.";

export const SIM_DT = 1 / 60;
export const SIM_MAX_STEPS = 5;
/** Simulation time one frame may spend before it stops starting catch-up steps (about three quarters of a 60 Hz frame). */
export const SIM_STEP_BUDGET_MS = 12;

export const CELL = 1.15;
export const FLOOR_Z = 2.35;

export const ISO_W = 22;
export const ISO_H = 11;
export const ISO_Z = 14;

/** Police cruise speed: the fastest thing on the county's roads, and the yardstick for Drivetrain upgrades. */
export const POLICE_CRUISE = 16;
/** Cash for wrecking a Code Enforcement cruiser, paid into run escrow. */
export const CRUISER_BOUNTY = 150;

export const MATCH_SECONDS = 180;
export const CASH_TARGET = 1800;

export const DOZER = {
  mass: 8.5,
  radius: 0.92,
  length: 2.35,
  width: 1.55,
  accel: 14.8,
  reverseAccel: 11.2,
  maxSpeed: 8.6,
  maxReverse: 4.6,
  coast: 3.4,
  lateralGrip: 18,
  steer: 2.85,
  steerSpeedFalloff: 0.2,
  /** Track scrub: a hard pivot caps forward speed by up to this fraction and bleeds speed at scrubDecel. */
  scrubSlow: 0.3,
  scrubDecel: 6,
  impactLoss: 0.62,
  grindBody: 4,
  bladeReach: 1.42,
  bladeHalf: 1.08,
  bladeDepth: 0.38,
  grindDps: 22,
  ramScale: 7.4,
  pushForce: 18,
  pushSeconds: 0.72,
  pushCooldown: 2.15,
  pushGrind: 2.4,
  heatGrind: 16,
  heatImpact: 3.2,
  heatCool: 6.2,
  trackImpact: 8,
  trackPole: 34,
  trackCool: 9,
};

export const PARTICLE_CAP = 420;

export const DEBRIS = {
  retireRadius: 28,
  retireDelay: 8,
  /** Chunks on pavement wait this many retire delays, as evidence of the rampage. */
  roadLinger: 3,
  remnantCap: 96,
  fragmentCap: 140,
  hardOverflow: 24,
  protectRadius: 7.5,
  interactGrace: 0.85,
  cosmeticCap: 420,
  activeCap: 72,
  solverIters: 5,
  rest: 0.04,
  slop: 0.012,
  baumgarte: 0.32,
  maxCorrect: 0.065,
  gravity: 22,
  sleepSpeed: 0.12,
  sleepOmega: 0.22,
  sleepTime: 0.28,
  wakeImpulse: 0.09,
  maxPushSlow: 0.72,
  scrapeDust: 0.16,
} as const;

export const DRESSING = {
  perLotMax: 12,
  districtMax: { classic: 80, d10: 160, d30: 400, d100: 900 },
  roadsidePerSegment: 2,
} as const;

export const EXPLODE = {
  maxGeneration: 1,
  radius: 3.4,
  damage: 22,
  impulse: 5.2,
} as const;

/**
 * Fuel fireballs. A crushed fuel prop hisses on a fuse, then vents a fireball biased along the
 * way it was pushed. `power` scales wall damage; `pool` is the radius of the ground fire it leaves.
 */
export interface FireballSpec {
  radius: number;
  power: number;
  /** Radius of the burning fuel it leaves; 0 leaves none. */
  pool: number;
  /** Pressurised gas keeps feeding its fire: the pool burns the full fifteen seconds. */
  sustained?: boolean;
  /** A dust explosion: a concussion and a cloud, little flame, and it throws the roof. */
  dust?: boolean;
}

export const FIREBALL = {
  fuse: 1.5,
  /** A fuel prop cooked off by another fireball goes sooner, staggered by this much more at random. */
  chainFuse: 0.3,
  chainJitter: 0.35,
  /** Seconds after the first pump goes that a canopy's underground tank follows. */
  tankDelay: 0.9,
  /** How far a pump may stand from a canopy and still sit over its tank. */
  tankReach: 4.5,
  /** Extra reach along the push direction, and the same share lost behind it. */
  bias: 0.35,
  /** Share of a cell's health one full-strength blast takes, by what the cell is made of. */
  share: { wood: 3.2, glass: 4, brick: 2.3, metal: 1.8, concrete: 1.5 },
  propDamage: 60,
  impulse: 6.5,
  /** Engine heat for a dozer at the centre of a full-power blast. */
  dozerHeat: 26,
  /** Seconds between a grain bin losing its footing and its dust going up. */
  siloDelay: 0.5,
  kinds: {
    silo: { radius: 5.4, power: 1.15, pool: 0, dust: true },
    propane: { radius: 4.2, power: 1.1, pool: 2.5, sustained: true },
    cage: { radius: 3.2, power: 0.8, pool: 1.6, sustained: true },
    pump: { radius: 3.6, power: 1, pool: 1.5 },
    tank: { radius: 5.6, power: 1.5, pool: 2.6 },
    bladder: { radius: 4.4, power: 1.2, pool: 2.2 },
    bowser: { radius: 5.8, power: 1.7, pool: 2.4 },
  } satisfies Record<string, FireballSpec>,
} as const;
export type FireballKind = keyof typeof FIREBALL.kinds;

/** A blown transformer darkens streetlights and buildings this far out: two blocks for a street unit, one for a service pad. */
export const BLACKOUT = { radius: 26, padRadius: 13 } as const;

/** A water tower coming down floods this far round where the tank lands, putting out what burns there. */
export const DOUSE_RADIUS = 7;

/** Fire is local and short: a blaze lasts 8 to 15 seconds from ignition, spread included. */
export const FIRE = {
  minSeconds: 8,
  maxSeconds: 15,
  /** Health a burning cell loses each second, before the burning-cell weakness doubles it. */
  dps: 1.3,
  /** Any damage to a burning cell is multiplied by this: timber on fire has half its resistance. */
  weakness: 2,
  spreadSeconds: 1.3,
  maxCells: 96,
  /** Engine heat per second for a dozer in a ground fire or against a burning cell. */
  dozerHeat: 17,
  dozerReach: 1.25,
  /** Flame particles the whole town may emit per step. */
  flameBudget: 3,
} as const;

export const ROAD = {
  mass: 1.35,
  radius: 0.7,
  length: 1.72,
  width: 0.82,
  accel: 9.2,
  maxSpeed: 7.1,
  coast: 4.2,
  steer: 2.2,
  lateralGrip: 14,
  pushForce: 2.4,
  traction: 0.5,
  clearance: 0.13,
  resistanceMul: 2.55,
  spawnX: 3.4,
  spawnY: 17.6,
  spawnHeading: 0,
} as const;

export const COPY = {
  bladeUp: "BLADE UP",
  bladeDown: "BLADE DOWN",
  engineCooked: "ENGINE COOKED",
  trackThrown: "TRACK THROWN",
  countyClock: "COUNTY CLOCK",
  fieldCleared: "FIELD CLEARED",
} as const;
