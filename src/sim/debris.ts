import { preserveEffects } from '../fx/fidelity';
import { keepInside } from "../world/survey";
import { gradient, heightAt } from "../world/elevation";
import { deckBelow, terrainHeightAt } from "../world/roads";
import { vehicleDefinition } from '../vehicle/definitions';
import { MATERIALS } from '../structure/materials';
import { DEBRIS, DOZER } from "../game/constants";
import { clamp, len } from "../game/math";
import { Rng } from "../game/rng";
import { DUST_TINT, isVapor, type ParticlePool } from "../fx/particles";
import type {
  DebrisLayer,
  DebrisShape,
  DebrisSkin,
  GroundKind,
  GroundMark,
  Material,
  Rubble,
  VehicleProfile,
  WorldEvent,
} from "../structure/types";
import type { Dozer } from "../vehicle/dozer";
import { dozerForward, dozerSpeed } from "../vehicle/dozer";
import type { Town } from "../world/town";
import { pointOnRoad } from "../world/roads";
import { BodyGrid } from "./bodyGrid";
import { pileResistance, queryObstruction } from "./pile";
import { siteContaining, siteFeel } from "../structure/site";

let nextDebrisId = 1;
const playRng = new Rng(0xdeb415);
const nearbyBodies: Rubble[] = [];
/** Cells near a fragment's own size, so a query in a dense heap returns its real neighbours. */
const bodyHash = new BodyGrid<Rubble>(0.8);
const contacted = new Set<number>();

export interface DebrisStepStats {
  active: number;
  sleeping: number;
  contactPairs: number;
  conversions: number;
  distanceCleanups: number;
  emergencyCleanups: number;
  bodyMass: number;
  pileMass: number;
}

const emptyDebrisStats = (): DebrisStepStats => ({
  active: 0,
  sleeping: 0,
  contactPairs: 0,
  conversions: 0,
  distanceCleanups: 0,
  emergencyCleanups: 0,
  bodyMass: 0,
  pileMass: 0,
});

let debrisClock = 0;

let stepStats = emptyDebrisStats();

export function lastDebrisStats(): DebrisStepStats {
  return stepStats;
}

export interface CollapseSpawn {
  x: number;
  y: number;
  dx: number;
  dy: number;
  material: Material;
  floor: number;
  cellSize: number;
  source?: "wall" | "roof";
  heading?: number;
  elev?: number;
  panelW?: number;
  panelD?: number;
  preservePanelPose?: boolean;
  tint?: number;
}

export function resetDebrisSim(seed = 0xdeb415): void {
  nextDebrisId = 1;
  bodyHashTown = null; bodySnapshot = []; bodyHash.clear();
  remnantHash.clear(); remnantCount = -1;
  pairCount = nearbyBodies.length = guardCars.length = 0;
  unattendedSince = new WeakMap();
  playRng.reset(seed ^ 0xdeb415);
  contacted.clear();
  debrisClock = 0;
  stepStats = emptyDebrisStats();
}

/** Half-size of the square that bounds a body at any heading. */
function rubbleExtent(r: Rubble): number {
  return 0.5 * Math.hypot(r.w, r.d) + 0.06;
}

export function rubbleAabb(r: Rubble): { x: number; y: number; w: number; d: number } {
  const ext = rubbleExtent(r);
  return { x: r.x - ext, y: r.y - ext, w: ext * 2, d: ext * 2 };
}

export function totalDebrisMass(town: Town): number {
  let sum = town.pile.totalMass();
  for (const r of town.rubble) sum += r.mass;
  return sum;
}

function materialDensity(material: Material): number { return MATERIALS[material].density; }
function crushabilityOf(material: Material): number { return MATERIALS[material].crushability; }
function frictionOf(material: Material): number { return MATERIALS[material].friction; }

/** Bodies fall from where they broke off, up to this height; taller drops would float over the wreck. */
const MAX_AIR = 1.6;

/** Lighter material is thrown further: timber about 1.06, concrete about 0.78. */
function throwScale(material: Material): number {
  return 1.25 - materialDensity(material) * 0.35;
}

/** Height a piece of storey `floor` starts its drop from, above the heap it lands on. */
function dropHeight(floor: number, rng: Rng): number {
  return Math.min(MAX_AIR, 0.1 + (floor + rng.range(0.2, 1)) * 0.55);
}

function cellVolume(cellSize: number): number {
  return cellSize * cellSize * 1.85;
}

// A reservation holds unused records only. Released bodies never return
// here because collisions, ownership and cached geometry retain identity.
const unused = new WeakMap<Town, Rubble[]>();
function blankRubble(): Rubble {
  return {
    id:0, x:NaN, y:NaN, vx:NaN, vy:NaN, vz:NaN, heading:NaN, omega:NaN,
    w:NaN, d:NaN, elev:NaN, thickness:NaN, mass:NaN, material:'concrete',
    shape:'chunk', layer:'fragment', skin:'default', seed:0, hp:NaN,
    damage:0, crushability:NaN, friction:NaN, sleeping:false, sleepT:0,
    touchedAt:NaN, yardOwner:undefined,
  };
}

export function reserveRubble(town: Town, count: number) {
  const slots = Array.from({length:count},blankRubble);
  unused.set(town,slots);
  return slots;
}

function makeRubble(init: {
  yardOwner?: string;
  x: number;
  y: number;
  w: number;
  d: number;
  material: Material;
  layer: DebrisLayer;
  shape?: DebrisShape;
  skin?: DebrisSkin;
  tint?: number;
  heading?: number;
  elev?: number;
  thickness?: number;
  mass?: number;
  vx?: number;
  vy?: number;
  vz?: number;
  omega?: number;
  seed?: number;
}, id: number, slot?: Rubble): Rubble {
  const shape = init.shape ?? defaultShape(init.material, init.layer, init.w, init.d);
  const thickness = init.thickness ?? defaultThickness(init.material, shape, init.layer);
  const mass = init.mass ?? Math.max(0.08, init.w * init.d * thickness * materialDensity(init.material) * 3.4);
  const seed = init.seed ?? ((id * 1103515245 + Math.floor(init.x * 97) + Math.floor(init.y * 53)) >>> 0);
  const r = slot ?? blankRubble();
  r.id = id;
  r.x = init.x; r.y = init.y;
  r.vx = init.vx ?? 0; r.vy = init.vy ?? 0; r.vz = init.vz ?? 0;
  r.heading = init.heading ?? 0; r.omega = init.omega ?? 0;
  r.w = init.w; r.d = init.d; r.elev = init.elev ?? 0;
  r.thickness = thickness; r.mass = mass; r.material = init.material;
  r.shape = shape; r.layer = init.layer; r.skin = init.skin ?? "default";
  if (init.tint !== undefined) r.tint = init.tint;
  r.seed = seed; r.hp = 14 + mass * 8;
  r.crushability = crushabilityOf(init.material); r.friction = frictionOf(init.material);
  r.touchedAt = debrisClock;
  return r;
}

function defaultShape(material: Material, layer: DebrisLayer, w: number, d: number): DebrisShape {
  if (material === "wood") return w > d * 1.55 ? "beam" : "panel";
  if (material === "metal") return w > d * 1.4 ? "beam" : "panel";
  if (material === "glass") return "chunk";
  if (layer === "fragment") return "chunk";
  return "chunk";
}

function defaultThickness(material: Material, shape: DebrisShape, layer: DebrisLayer): number {
  if (material === "glass") return 0.05;
  if (shape === "panel") return layer === "remnant" ? 0.12 : 0.06;
  if (shape === "beam") return layer === "remnant" ? 0.18 : 0.09;
  if (material === "concrete") return layer === "remnant" ? 0.34 : 0.16;
  if (material === "brick") return layer === "remnant" ? 0.28 : 0.1;
  return layer === "remnant" ? 0.22 : 0.1;
}

export function addDebrisBody(town: Town, init: Parameters<typeof makeRubble>[0]): Rubble {
  const r = makeRubble(init, town.presentationDebrisId === undefined ? nextDebrisId++ : town.presentationDebrisId--, unused.get(town)?.pop());
  if (town.perimeter) keepInside(town, r, Math.hypot(r.w, r.d) / 2);
  r.yardOwner = init.yardOwner ?? town.debrisOwnerAt?.(init.x, init.y);
  const support = town.pile.heightAt(r.x, r.y);
  r.elev = Math.max(r.elev, support);
  town.rubble.push(r);
  return r;
}

function markSize(kind: GroundKind, rng: { range: (a: number, b: number) => number }): { w: number; d: number; alpha: number } {
  switch (kind) {
    case "scrape":
      return { w: rng.range(0.28, 0.7), d: rng.range(0.05, 0.1), alpha: 0.35 };
    case "tire":
      // Longer than the 0.87 m tread-cue spacing, so a run of marks reads as one continuous track.
      return { w: rng.range(0.94, 1.0), d: rng.range(0.32, 0.36), alpha: 0.34 };
    case "oil":
      return { w: rng.range(0.22, 0.48), d: rng.range(0.16, 0.32), alpha: 0.32 };
    case "crack":
      return { w: rng.range(0.45, 0.95), d: rng.range(0.04, 0.08), alpha: 0.4 };
    case "dust":
      return { w: rng.range(.42, 1.2), d: rng.range(.28, .84), alpha: .17 };
    case "chip":
    case "splinter":
    case "glass":
      return { w: rng.range(0.08, 0.22), d: rng.range(0.06, 0.16), alpha: 0.7 };
    case "season-track":
      return { w: rng.range(0.42, 0.7), d: rng.range(0.12, 0.2), alpha: 0.5 };
    case "scorch":
      return { w: rng.range(0.8, 1.6), d: rng.range(0.8, 1.6), alpha: 0.7 };
    default: {
      const _never: never = kind;
      return _never;
    }
  }
}

export function addSurfaceMark(
  town: Town,
  x: number,
  y: number,
  kind: GroundKind,
  material: Material,
  heading = 0,
  owner?: string,
): void {
  if (!preserveEffects && town.marks.length >= DEBRIS.cosmeticCap) {
    town.marks.splice(0, 24);
  }
  const rng = playRng;
  const size = markSize(kind, rng);
  const mark: GroundMark = {
    x,
    y,
    w: size.w,
    d: size.d,
    heading,
    kind,
    material,
    seed: rng.int(1, 1_000_000),
    alpha: size.alpha,
  };
  mark.yardOwner = owner ?? town.debrisOwnerAt?.(x, y);
  town.marks.push(mark);
  town.visualRevision++;
}

function addMark(
  town: Town,
  x: number,
  y: number,
  kind: GroundKind,
  material: Material,
  heading = 0,
  owner?: string,
): void {
  addSurfaceMark(town, x, y, kind, material, heading, owner);
}

/** One collapse's spawn, its seeded stream and the mass still to place. */
interface CollapseBurst {
  town: Town;
  spawn: CollapseSpawn;
  rng: Rng;
  dx: number;
  dy: number;
  heap: number;
  roofing: boolean;
  created: Rubble[];
  remaining: number;
}

export function spawnCollapseDebris(town: Town, spawn: CollapseSpawn, bodyLimit = Infinity): Rubble[] {
  const rng = new Rng(
    (Math.floor(spawn.x * 1009) ^ Math.floor(spawn.y * 917) ^ (spawn.floor * 131) ^ materialSeed(spawn.material)) >>> 0,
  );
  const volume = spawn.preservePanelPose && spawn.panelW && spawn.panelD
    ? spawn.panelW * spawn.panelD * .14 : cellVolume(spawn.cellSize);
  const budget = volume * materialDensity(spawn.material);
  // A large collapse must not allocate thousands of bodies before the cleanup
  // pass. Keep the excess as owned, editable pile mass at the collapse location.
  if (!preserveEffects && town.rubble.length >= bodyLimit) {
    town.pile.addMass(spawn.x, spawn.y, budget, spawn.material);
    return [];
  }
  const dirL = len(spawn.dx, spawn.dy) || 1;
  const dx = spawn.dx / dirL;
  const dy = spawn.dy / dirL;
  const heap = town.pile.heightAt(spawn.x, spawn.y);

  const fines = spawn.material === "glass" ? budget * 0.72 : budget * 0.12;
  town.pile.addMass(spawn.x, spawn.y, fines, spawn.material);
  const burst: CollapseBurst = { town, spawn, rng, dx, dy, heap, roofing: spawn.source === "roof", created: [], remaining: budget - fines };

  spawnRemnants(burst);
  spawnFragments(burst);
  if (burst.remaining > 0.02) {
    town.pile.addMass(spawn.x + dx * 0.15, spawn.y + dy * 0.15, burst.remaining, spawn.material);
    burst.remaining = 0;
  }
  spawnCollapseMarks(burst);
  if (spawn.tint !== undefined) for (const body of burst.created) body.tint = spawn.tint;
  return burst.created;
}

/** Large pieces (wall sections or roof panels) take most of the mass, slid along the collapse direction. */
function spawnRemnants(burst: CollapseBurst): void {
  const { spawn, rng, dx, dy } = burst;
  const remnantPlans = burst.roofing ? roofRemnantPlan(spawn.material, rng, spawn) : remnantPlan(spawn.material, rng);
  const baseHeading = spawn.heading ?? Math.atan2(dy, dx);
  const startElev = spawn.elev ?? burst.heap + (burst.roofing ? rng.range(0, 0.08 + spawn.floor * 0.06) : dropHeight(spawn.floor, rng));
  for (const plan of remnantPlans) {
    if (burst.remaining < 0.08) break;
    const mass = Math.min(burst.remaining * plan.massShare, burst.remaining);
    burst.remaining -= mass;
    burst.created.push(addDebrisBody(burst.town, remnantBody(burst, plan, baseHeading, startElev, mass)));
  }
}

// addDebrisBody consumes the spawn parameters synchronously, copying
// them to a distinct body before any ownership callback. Separate scratch
// records keep remnant thickness and skins out of fragment defaults.
type SpawnInput = Parameters<typeof makeRubble>[0];
const remnantInput: SpawnInput = { x:NaN,y:NaN,w:NaN,d:NaN,layer:'remnant',material:'brick',
  heading:NaN,elev:NaN,thickness:NaN,mass:NaN,vx:NaN,vy:NaN,omega:NaN,seed:0 };
const fragmentInput: SpawnInput = { x:NaN,y:NaN,w:NaN,d:NaN,layer:'fragment',material:'brick',
  heading:NaN,elev:NaN,mass:NaN,vx:NaN,vy:NaN,vz:NaN,omega:NaN,seed:0 };

/** Roof panels slide off gently; wall sections are thrown and spun harder. */
const ROOF_REMNANT = { jitter: 0.08, turn: 0.28, minSpeed: 0.15, maxSpeed: 0.7, spin: 1.6 } as const;
const WALL_REMNANT = { jitter: 0.28, turn: 0.9, minSpeed: 0.4, maxSpeed: 1.8, spin: 4 } as const;

function remnantBody(
  burst: CollapseBurst,
  plan: ReturnType<typeof remnantPlan>[number],
  baseHeading: number,
  startElev: number,
  mass: number,
): Parameters<typeof makeRubble>[0] {
  const { spawn, rng, dx, dy, roofing } = burst;
  const tune = roofing ? ROOF_REMNANT : WALL_REMNANT;
  const exactPanel = spawn.preservePanelPose && plan.shape === "panel";
  const jitter = exactPanel ? 0 : tune.jitter;
  const scale = roofing ? 0.55 : spawn.cellSize;
  // A broad slab keeps less of the blast than chips from the same wall.
  const inertia = 1 / Math.sqrt(1 + .48 * mass);
  const fling = inertia * (roofing ? 1 : throwScale(spawn.material) * (1 + Math.min(4, spawn.floor) * .18));
  const ox = (rng.range(-jitter, jitter) + plan.along * dx) * scale;
  const oy = (rng.range(-jitter, jitter) + plan.along * dy) * scale;
  const init = remnantInput;
  init.x = spawn.x + ox;
  init.y = spawn.y + oy;
  init.w = plan.w;
  init.d = plan.d;
  init.material = spawn.material;
  init.shape = plan.shape;
  init.skin = plan.skin;
  init.heading = exactPanel ? baseHeading : baseHeading + rng.range(-tune.turn, tune.turn);
  init.elev = Math.max(burst.heap, startElev + (roofing ? plan.along * 0.04 : rng.range(0, 0.08)));
  init.thickness = plan.thickness;
  init.mass = mass;
  init.vx = dx * rng.range(tune.minSpeed, tune.maxSpeed) * fling + rng.range(-0.28, 0.28);
  init.vy = dy * rng.range(tune.minSpeed, tune.maxSpeed) * fling + rng.range(-0.28, 0.28);
  init.omega = exactPanel ? 0 : rng.range(-tune.spin, tune.spin) * inertia;
  init.seed = rng.int(1, 0x7fffffff);
  return init;
}

/** A few small flying fragments thrown outward. */
function spawnFragments(burst: CollapseBurst): void {
  const { spawn, rng } = burst;
  const fragCount = spawn.material === "glass" ? rng.int(1, 3) : burst.roofing ? rng.int(0, 1) : rng.int(1, 3);
  for (let i = 0; i < fragCount && burst.remaining > 0.04; i++) {
    const mass = Math.min(burst.remaining / Math.max(1, fragCount - i), burst.remaining * 0.55);
    burst.remaining -= mass;
    burst.created.push(addDebrisBody(burst.town, fragmentBody(burst, mass)));
  }
}

/** Fragment footprint per material as [length range, width range]: a single brick, a sliver of glass, a splinter, a bar. */
const FRAGMENT_SIZE: Record<Material, readonly [number, number, number, number]> = {
  wood: [0.28, 0.55, 0.06, 0.12],
  brick: [0.17, 0.24, 0.08, 0.12],
  concrete: [0.12, 0.32, 0.08, 0.2],
  metal: [0.26, 0.5, 0.04, 0.08],
  glass: [0.1, 0.26, 0.04, 0.1],
};

function fragmentBody(burst: CollapseBurst, mass: number): Parameters<typeof makeRubble>[0] {
  const { spawn, rng, dx, dy } = burst;
  const [w0, w1, d0, d1] = FRAGMENT_SIZE[spawn.material];
  const ang = rng.range(0, Math.PI * 2);
  const rad = rng.range(0.12, 0.55) * spawn.cellSize * (spawn.material==="glass"?1.36:1);
  const fling = throwScale(spawn.material) * (1 + spawn.floor * 0.18);
  const init = fragmentInput;
  init.x = spawn.x + Math.cos(ang) * rad + dx * 0.25;
  init.y = spawn.y + Math.sin(ang) * rad + dy * 0.25;
  init.w = rng.range(w0, w1);
  init.d = rng.range(d0, d1);
  init.material = spawn.material;
  init.shape = spawn.material === "wood" || spawn.material === "metal" ? "beam" : "chunk";
  init.heading = ang + rng.range(-0.4, 0.4);
  init.elev = burst.roofing ? burst.heap + rng.range(0.02, 0.16 + spawn.floor * 0.05) : burst.heap + dropHeight(spawn.floor, rng);
  init.mass = mass;
  init.vx = (dx * rng.range(0.8, 2.6) + Math.cos(ang) * rng.range(0.4, 1.8)) * fling;
  init.vy = (dy * rng.range(0.8, 2.6) + Math.sin(ang) * rng.range(0.4, 1.8)) * fling;
  // Small pieces are kicked up and out; they arc and land after the big ones.
  init.vz = rng.range(0.6, 2.4) * (spawn.material === "concrete" ? .55 : spawn.material === "wood" ? 1.25 : 1);
  init.omega = rng.range(-8, 8);
  init.seed = rng.int(1, 0x7fffffff);
  return init;
}

/** Ground marks: glass shards, wood splinters, or a dust patch and chips. */
function spawnCollapseMarks(burst: CollapseBurst): void {
  const { town, spawn, rng, dx, dy } = burst;
  const cosmeticN = spawn.material === "glass" ? 10 : burst.roofing ? 2 : 3;
  for (let i = 0; i < cosmeticN; i++) {
    const kind: GroundKind =
      spawn.material === "glass" ? "glass" : spawn.material === "wood" ? "splinter" : i === 0 ? "dust" : "chip";
    addMark(
      town,
      spawn.x + rng.range(-0.45, 0.45) + dx * 0.2,
      spawn.y + rng.range(-0.45, 0.45) + dy * 0.2,
      kind,
      spawn.material,
      Math.atan2(dy,dx)+rng.range(-.59,.59),
    );
  }
}

function roofRemnantPlan(
  material: Material,
  rng: Rng,
  spawn: CollapseSpawn,
): { w: number; d: number; thickness: number; shape: DebrisShape; massShare: number; along: number; skin: DebrisSkin }[] {
  const panelW = spawn.panelW ?? rng.range(0.7, 1.05);
  const panelD = spawn.panelD ?? rng.range(0.32, 0.5);
  if (spawn.preservePanelPose) return [
    { w: panelW, d: panelD, thickness: .14, shape: "panel", massShare: .52, along: 0, skin: "roofing" },
    { w: Math.min(panelW, 1.1) * 0.72, d: .09, thickness: .08, shape: "beam", massShare: .18, along: .12, skin: "default" },
    { w: panelW * rng.range(0.32, 0.55), d: panelD * rng.range(0.35, 0.62), thickness: .1, shape: "chunk", massShare: .16, along: -.1, skin: "default" },
    { w: rng.range(0.38, 0.7), d: .07, thickness: .07, shape: "beam", massShare: .14, along: .22, skin: "default" },
  ];
  if (material === "wood") {
    return [
      { w: panelW * rng.range(0.55, 0.85), d: panelD * rng.range(0.45, 0.75), thickness: 0.14, shape: "panel", massShare: 0.38, along: 0.28, skin: "roofing" },
      { w: rng.range(0.7, 1.05), d: 0.1, thickness: 0.1, shape: "beam", massShare: 0.22, along: -0.12, skin: "default" },
      { w: rng.range(0.35, 0.62), d: rng.range(0.08, 0.14), thickness: 0.08, shape: "beam", massShare: 0.16, along: 0.08, skin: "default" },
      { w: rng.range(0.28, 0.5), d: rng.range(0.22, 0.4), thickness: 0.09, shape: "chunk", massShare: 0.12, along: -0.2, skin: "default" },
    ];
  }
  if (material === "metal") {
    return [
      { w: panelW * 0.72, d: panelD * 0.55, thickness: 0.1, shape: "panel", massShare: 0.32, along: 0, skin: "default" },
      { w: rng.range(0.7, 1.1), d: 0.09, thickness: 0.08, shape: "beam", massShare: 0.24, along: 0.12, skin: "default" },
      { w: rng.range(0.4, 0.7), d: rng.range(0.08, 0.16), thickness: 0.07, shape: "beam", massShare: 0.18, along: -0.16, skin: "default" },
      { w: rng.range(0.22, 0.42), d: rng.range(0.18, 0.34), thickness: 0.08, shape: "chunk", massShare: 0.12, along: 0.2, skin: "default" },
    ];
  }
  return remnantPlan(material, rng).map((plan) => ({ ...plan, skin: "default" as const }));
}

function remnantPlan(
  material: Material,
  rng: Rng,
): { w: number; d: number; thickness: number; shape: DebrisShape; massShare: number; along: number; skin: DebrisSkin }[] {
  switch (material) {
    case "wood":
      return [
        { w: rng.range(0.7, 1.15), d: rng.range(0.1, 0.16), thickness: 0.12, shape: "beam", massShare: 0.36, along: 0.15, skin: "default" },
        { w: rng.range(0.45, 0.8), d: rng.range(0.09, 0.14), thickness: 0.1, shape: "beam", massShare: 0.24, along: -0.1, skin: "default" },
        { w: rng.range(0.22, 0.4), d: rng.range(0.18, 0.32), thickness: 0.1, shape: "chunk", massShare: 0.14, along: 0.22, skin: "default" },
        ...(rng.chance(0.4)
          ? [{ w: rng.range(0.38, 0.62), d: rng.range(0.22, 0.4), thickness: 0.08, shape: "panel" as const, massShare: 0.14, along: 0.05, skin: "default" as const }]
          : []),
      ];
    case "brick":
      return [
        { w: rng.range(0.38, 0.62), d: rng.range(0.28, 0.48), thickness: rng.range(0.22, 0.34), shape: "chunk", massShare: 0.4, along: 0.08, skin: "default" },
        { w: rng.range(0.18, 0.32), d: rng.range(0.1, 0.18), thickness: 0.09, shape: "chunk", massShare: 0.16, along: 0.2, skin: "default" },
        { w: rng.range(0.22, 0.38), d: rng.range(0.08, 0.14), thickness: 0.08, shape: "beam", massShare: 0.12, along: -0.16, skin: "default" },
      ];
    case "concrete":
      return [
        { w: rng.range(0.42, 0.72), d: rng.range(0.3, 0.52), thickness: rng.range(0.24, 0.42), shape: "chunk", massShare: 0.42, along: 0.1, skin: "default" },
        { w: rng.range(0.22, 0.4), d: rng.range(0.16, 0.3), thickness: rng.range(0.14, 0.26), shape: "chunk", massShare: 0.22, along: -0.12, skin: "default" },
        { w: rng.range(0.28, 0.5), d: rng.range(0.08, 0.14), thickness: 0.1, shape: "beam", massShare: 0.14, along: 0.18, skin: "default" },
      ];
    case "metal":
      return [
        { w: rng.range(0.7, 1.2), d: rng.range(0.08, 0.14), thickness: 0.1, shape: "beam", massShare: 0.34, along: 0.12, skin: "default" },
        { w: rng.range(0.32, 0.55), d: rng.range(0.16, 0.3), thickness: 0.07, shape: "panel", massShare: 0.2, along: -0.08, skin: "default" },
        { w: rng.range(0.4, 0.7), d: rng.range(0.07, 0.12), thickness: 0.07, shape: "beam", massShare: 0.16, along: 0.2, skin: "default" },
      ];
    case "glass":
      return [];
    default: {
      const _never: never = material;
      return _never;
    }
  }
}

function materialSeed(material: Material): number {
  switch (material) {
    case "wood":
      return 11;
    case "brick":
      return 23;
    case "concrete":
      return 37;
    case "metal":
      return 53;
    case "glass":
      return 71;
    default: {
      const _never: never = material;
      return _never;
    }
  }
}

function absorbBody(town: Town, r: Rubble): void {
  absorbBodyAt(town, town.rubble.indexOf(r), r);
}

/** Absorb the body at a known index (or a body no longer listed, with i < 0). */
function absorbBodyAt(town: Town, i: number, r: Rubble = town.rubble[i]!): void {
  town.pile.addMass(r.x, r.y, r.mass, r.material, r.yardOwner);
  addMark(town, r.x, r.y, r.material === "wood" ? "splinter" : "chip", r.material, r.heading, r.yardOwner);
  if (i >= 0) town.rubble.splice(i, 1);
  stepStats.conversions++;
}

function heapScore(town: Town, r: Rubble): number {
  return town.pile.sample(r.x, r.y).mass + r.mass;
}

interface CleanupCandidate {
  body: Rubble;
  dist2: number;
  sleeping: boolean;
  nearby: boolean;
  recent: boolean;
}

function layerCap(layer: DebrisLayer): number {
  return layer === "remnant" ? DEBRIS.remnantCap : DEBRIS.fragmentCap;
}

function touchingDozer(r: Rubble, dozerX: number, dozerY: number, touching: ReadonlySet<number>): boolean {
  if (touching.has(r.id)) return true;
  const reach = DOZER.radius + Math.max(r.w, r.d) * 0.45;
  const dx = r.x - dozerX;
  const dy = r.y - dozerY;
  return dx * dx + dy * dy <= reach * reach;
}

function collectCleanupCandidates(
  bodies: readonly Rubble[],
  dozerX: number,
  dozerY: number,
  touching: ReadonlySet<number>,
  clock = debrisClock,
): CleanupCandidate[] {
  const protectR2 = DEBRIS.protectRadius * DEBRIS.protectRadius;
  const out: CleanupCandidate[] = [];
  for (const body of bodies) {
    if (touchingDozer(body, dozerX, dozerY, touching)) continue;
    const dx = body.x - dozerX;
    const dy = body.y - dozerY;
    const dist2 = dx * dx + dy * dy;
    out.push({
      body,
      dist2,
      sleeping: body.sleeping,
      nearby: dist2 <= protectR2,
      recent: clock - body.touchedAt < DEBRIS.interactGrace,
    });
  }
  out.sort((a, b) => {
    if (b.dist2 !== a.dist2) return b.dist2 - a.dist2;
    return b.body.id - a.body.id;
  });
  return out;
}

let unattendedSince = new WeakMap<Rubble, number>();

const CLEANUP_LAYERS = ["remnant", "fragment"] as const;

export function enforceDistanceCleanup(
  town: Town,
  dozerX: number,
  dozerY: number,
  touching: ReadonlySet<number> = contacted,
): { distance: number; emergency: number } {
  const result = { distance: retireUnattended(town, dozerX, dozerY, touching), emergency: 0 };
  for (const layer of CLEANUP_LAYERS) trimLayer(town, layer, dozerX, dozerY, touching, result);
  stepStats.distanceCleanups += result.distance;
  stepStats.emergencyCleanups += result.emergency;
  return result;
}

type RoadCar = Town["vehicles"][number];
/** Cars that protect the debris around them this step: alive, and autonomous or moving. */
const guardCars: RoadCar[] = [];

function collectGuardCars(town: Town): void {
  guardCars.length = 0;
  for (const car of town.vehicles) {
    if (car.alive && (car.autonomous || Math.hypot(car.vx, car.vy) > .05)) guardCars.push(car);
  }
}

/** Near the dozer, freshly touched, or near a moving or autonomous vehicle. */
function debrisProtected(r: Rubble, dozerX: number, dozerY: number, touching: ReadonlySet<number>): boolean {
  if (touchingDozer(r, dozerX, dozerY, touching) || Math.hypot(r.x - dozerX, r.y - dozerY) <= DEBRIS.retireRadius) return true;
  for (const car of guardCars) if (Math.hypot(r.x - car.x, r.y - car.y) <= DEBRIS.protectRadius) return true;
  return false;
}

/** Unattended chunks on pavement outlast the usual grace before joining the pile. */
function lingersOnRoad(town: Town, r: Rubble, since: number): boolean {
  const age = Math.min(debrisClock - since, debrisClock - r.touchedAt);
  return age < DEBRIS.retireDelay * DEBRIS.roadLinger && pointOnRoad(town.network, r.x, r.y);
}

/** Unattended destruction becomes the editable pile after a bounded grace; returns bodies absorbed. */
function retireUnattended(town: Town, dozerX: number, dozerY: number, touching: ReadonlySet<number>): number {
  let distance = 0;
  collectGuardCars(town);
  const bodies = town.rubble;
  // Contact jitter must not keep distant bodies in the solver indefinitely.
  // Absorbing removes bodies[i], so the index only advances past survivors.
  for (let i = 0; i < bodies.length;) {
    const r = bodies[i]!;
    if (debrisProtected(r, dozerX, dozerY, touching)) { unattendedSince.delete(r); i++; continue; }
    const since = unattendedSince.get(r);
    if (since === undefined) { unattendedSince.set(r, debrisClock); i++; continue; }
    const grace = DEBRIS.retireDelay * (r.wreckStay ?? 1);
    if (debrisClock - since < grace || debrisClock - r.touchedAt < grace || lingersOnRoad(town, r, since)) { i++; continue; }
    absorbBodyAt(town, i);
    unattendedSince.delete(r);
    distance++;
  }
  return distance;
}

/** Over a layer's cap, absorb quiet distant sleepers first, then anything past the hard cap. */
function trimLayer(
  town: Town,
  layer: (typeof CLEANUP_LAYERS)[number],
  dozerX: number,
  dozerY: number,
  touching: ReadonlySet<number>,
  result: { distance: number; emergency: number },
): void {
  const cap = layerCap(layer);
  let inLayer = 0;
  for (const r of town.rubble) if (r.layer === layer) inLayer++;
  if (inLayer <= cap) return;
  const layerBodies = town.rubble.filter((r) => r.layer === layer);
  const candidates = collectCleanupCandidates(layerBodies, dozerX, dozerY, touching);
  const absorbed = new Set<number>();
  let count = layerBodies.length;
  for (const c of candidates) {
    if (count <= cap) break;
    if (!c.sleeping || c.nearby || c.recent) continue;
    absorbBody(town, c.body);
    absorbed.add(c.body.id);
    count--;
    result.distance++;
  }
  const hardCap = cap + DEBRIS.hardOverflow;
  for (const c of candidates) {
    if (count <= hardCap) break;
    if (absorbed.has(c.body.id)) continue;
    absorbBody(town, c.body);
    absorbed.add(c.body.id);
    count--;
    result.emergency++;
  }
}

export function crushBody(town: Town, r: Rubble, particles: ParticlePool, landing = false): void {
  const budget = r.mass;
  const idx = town.rubble.indexOf(r);
  if (idx >= 0) town.rubble.splice(idx, 1);
  let used = 0;
  const rng = new Rng(r.seed ^ 0x51a11);
  if (r.layer === "remnant" && budget > 0.55 && r.material !== "glass") {
    const n = r.material === "concrete" || r.material === "brick" ? 3 : 2;
    const shares = splitMass(budget * 0.72, n, rng);
    for (const share of shares) {
      used += share;
      addDebrisBody(town, {
        yardOwner: r.yardOwner,
        x: r.x + rng.range(-0.16, 0.16),
        y: r.y + rng.range(-0.16, 0.16),
        w: Math.max(0.12, r.w * rng.range(0.32, 0.5)),
        d: Math.max(0.08, r.d * rng.range(0.35, 0.55)),
        material: r.material,
        layer: "fragment",
        heading: r.heading + rng.range(-0.8, 0.8),
        elev: r.elev,
        mass: share,
        vx: r.vx + rng.range(-0.8, 0.8),
        vy: r.vy + rng.range(-0.8, 0.8),
        omega: r.omega + rng.range(-5, 5),
        seed: rng.int(1, 0x7fffffff),
      });
    }
  }
  town.pile.addMass(r.x, r.y, Math.max(0, budget - used), r.material, r.yardOwner);
  if (!landing) particles.burst(r.material === "wood" ? "wood" : r.material === "brick" ? "brick" : r.material === "metal" ? "metal" : "concrete", r.x, r.y, r.elev + 0.1, 0.45, r.yardOwner);
  addMark(town, r.x, r.y, r.material === "wood" ? "splinter" : "chip", r.material, r.heading, r.yardOwner);
  addMark(town, r.x + 0.08, r.y, "dust", r.material, r.heading, r.yardOwner);
}

function splitMass(total: number, n: number, rng: Rng): number[] {
  const raw = Array.from({ length: n }, () => 0.7 + rng.range(0, 0.6));
  const sum = raw.reduce((s, v) => s + v, 0);
  return raw.map((v) => (total * v) / sum);
}

function invMass(r: Rubble): number {
  return r.sleeping ? 0 : 1 / Math.max(0.08, r.mass);
}

function invInertia(r: Rubble): number {
  if (r.sleeping) return 0;
  const i = (r.mass * (r.w * r.w + r.d * r.d)) / 12;
  return 1 / Math.max(0.02, i);
}

function wake(r: Rubble, interacted = false): void {
  r.sleeping = false;
  r.sleepT = 0;
  if (interacted) r.touchedAt = debrisClock;
}

interface Obb {
  x: number;
  y: number;
  heading: number;
  hl: number;
  hw: number;
}

function asObb(r: Rubble): Obb {
  return { x: r.x, y: r.y, heading: r.heading, hl: r.w * 0.5, hw: r.d * 0.5 };
}

/** Result of the last obbOverlap call; read it before the next call. */
const overlap = new Float64Array(5); // nx, ny, depth, px, py

/**
 * Separating-axis test of two oriented boxes. On a hit, fills `overlap` with the
 * minimum-depth axis (pointing from a to b) and the midpoint, and returns true.
 */
function obbOverlap(data:Float64Array, a:number, b:number): boolean {
  const ax = data[a+X], ay = data[a+Y], afx = data[a+COS], afy = data[a+SIN];
  const bx = data[b+X], by = data[b+Y], bfx = data[b+COS], bfy = data[b+SIN];
  const ahl = data[a+HALF_W], ahw = data[a+HALF_D];
  const bhl = data[b+HALF_W], bhw = data[b+HALF_D];
  // Perpendicular axes share the same two absolute projections. Retain
  // the computed squared lengths (not exactly 1) and axis order so that
  // bit-level tie breaks and grazing contacts resolve as before.
  const aa = afx*afx + afy*afy, bb = bfx*bfx + bfy*bfy;
  const along = Math.abs(afx*bfx + afy*bfy), across = Math.abs(afx*bfy - afy*bfx);
  // The four face normals: a's forward and side, then b's.
  SAT_X[0] = afx; SAT_Y[0] = afy; SAT_X[1] = -afy; SAT_Y[1] = afx;
  SAT_X[2] = bfx; SAT_Y[2] = bfy; SAT_X[3] = -bfy; SAT_Y[3] = bfx;
  let minDepth = Infinity;
  let best = 0;
  for (let k = 0; k < 4; k++) {
    const x = SAT_X[k]!, y = SAT_Y[k]!;
    const ca = ax * x + ay * y;
    const ea = k < 2 ? (k === 0 ? ahl : ahw)*aa
      : k === 2 ? ahl*along + ahw*across : ahl*across + ahw*along;
    const cb = bx * x + by * y;
    const eb = k >= 2 ? (k === 2 ? bhl : bhw)*bb
      : k === 0 ? bhl*along + bhw*across : bhl*across + bhw*along;
    const o = Math.min(ca + ea, cb + eb) - Math.max(ca - ea, cb - eb);
    if (o <= 0) return false;
    if (o < minDepth) {
      minDepth = o;
      best = k;
    }
  }
  const flip = (bx - ax) * SAT_X[best]! + (by - ay) * SAT_Y[best]! < 0 ? -1 : 1;
  overlap[0] = SAT_X[best]! * flip;
  overlap[1] = SAT_Y[best]! * flip;
  overlap[2] = minDepth;
  overlap[3] = (ax + bx) * 0.5;
  overlap[4] = (ay + by) * 0.5;
  return true;
}

const SAT_X = new Float64Array(4);
const SAT_Y = new Float64Array(4);

function closestOnObb(px: number, py: number, o: Obb): { x: number; y: number; along: number; across: number } {
  const fx = Math.cos(o.heading);
  const fy = Math.sin(o.heading);
  const rx = -fy;
  const ry = fx;
  const dx = px - o.x;
  const dy = py - o.y;
  let along = dx * fx + dy * fy;
  let across = dx * rx + dy * ry;
  const inside = Math.abs(along) <= o.hl && Math.abs(across) <= o.hw;
  if (inside) {
    const gapA = o.hl - Math.abs(along);
    const gapC = o.hw - Math.abs(across);
    if (gapA < gapC) along = Math.sign(along || 1) * o.hl;
    else across = Math.sign(across || 1) * o.hw;
  } else {
    along = clamp(along, -o.hl, o.hl);
    across = clamp(across, -o.hw, o.hw);
  }
  return { x: o.x + fx * along + rx * across, y: o.y + fy * along + ry * across, along, across };
}

function circleObb(
  cx: number,
  cy: number,
  radius: number,
  o: Obb,
): { hit: boolean; nx: number; ny: number; depth: number; px: number; py: number; across: number } {
  const c = closestOnObb(cx, cy, o);
  const dx = cx - c.x;
  const dy = cy - c.y;
  const dist = Math.hypot(dx, dy);
  if (dist >= radius) return { hit: false, nx: 0, ny: 0, depth: 0, px: 0, py: 0, across: c.across };
  if (dist < 1e-5) {
    const fx = Math.cos(o.heading);
    const fy = Math.sin(o.heading);
    return { hit: true, nx: fx, ny: fy, depth: radius, px: c.x, py: c.y, across: c.across };
  }
  return { hit: true, nx: dx / dist, ny: dy / dist, depth: radius - dist, px: c.x, py: c.y, across: c.across };
}

function applyImpulse(
  r: Rubble,
  nx: number,
  ny: number,
  px: number,
  py: number,
  jn: number,
  jt: number,
): void {
  if (r.sleeping) return;
  const im = invMass(r);
  const ii = invInertia(r);
  const ix = nx * jn - ny * jt;
  const iy = ny * jn + nx * jt;
  r.vx += ix * im;
  r.vy += iy * im;
  const rx = px - r.x;
  const ry = py - r.y;
  r.omega += (rx * iy - ry * ix) * ii;
}

// Scratch for the sequential impulse solver. The hash snapshot must keep
// its original positions until the next rebuild. Work on a separate set
// of doubles and commit only touched slots after the last pass. This keeps
// every intermediate correction out of the JS object graph.
const STATE = 12;
const X = 0, Y = 1, VX = 2, VY = 3, SPIN = 4, IM = 5, II = 6, GRIP = 7;
const COS = 8, SIN = 9, HALF_W = 10, HALF_D = 11;
const bladePair = new Float64Array(2*STATE);
let state = new Float64Array(0);
let touched = new Uint8Array(0);

function beginSolver() {
  const n = bodySnapshot.length;
  if (n > touched.length) {
    const cap = Math.max(n, touched.length*2, 256);
    touched = new Uint8Array(cap);
    state = new Float64Array(cap*STATE);
  }
  touched.fill(0,0,n);
  for (let i=0,k=0; i<n; i++,k+=STATE) {
    const r = bodySnapshot[i];
    state[k+X] = r.x; state[k+Y] = r.y;
    state[k+VX] = r.vx; state[k+VY] = r.vy;
    state[k+SPIN] = r.omega;
    state[k+IM] = invMass(r);
    state[k+II] = invInertia(r);
    state[k+GRIP] = r.friction;
    const p = i*POSE;
    state[k+COS] = poseSnapshot[p+7]; state[k+SIN] = poseSnapshot[p+8];
    state[k+HALF_W] = poseSnapshot[p+2]*.5; state[k+HALF_D] = poseSnapshot[p+3]*.5;
  }
}

function finishSolver() {
  for (let i=0,k=0; i<bodySnapshot.length; i++,k+=STATE) {
    if (!touched[i]) continue;
    const r = bodySnapshot[i];
    r.x = state[k+X]; r.y = state[k+Y];
    r.vx = state[k+VX]; r.vy = state[k+VY];
    r.omega = state[k+SPIN];
  }
}

// Pass indices through the hot calls. Crossing JS function boundaries
// with twelve doubles per test can box them even with typed storage.
function resolveBodies(pair:number): boolean {
  const i = pairSlots[pair*2], j = pairSlots[pair*2+1], reach = pairReach[pair];
  const a = i*STATE, b = j*STATE;
  const ax = state[a+X], ay = state[a+Y], bx = state[b+X], by = state[b+Y];
  const dx = bx - ax, dy = by - ay;
  if (dx * dx + dy * dy > reach * reach) return false;
  if (!obbOverlap(state,a,b)) return false;
  const nx = overlap[0], ny = overlap[1], depth = overlap[2], px = overlap[3], py = overlap[4];
  const imA = state[a+IM];
  if (!state[b+IM] && bodySnapshot[j].sleeping) {
    const closing = (state[a+VX] - state[a+SPIN] * (py - ay)) * nx + (state[a+VY] + state[a+SPIN] * (px - ax)) * ny;
    if (closing > DEBRIS.sleepSpeed && closing / Math.max(1e-5, imA) > DEBRIS.wakeImpulse) {
      const r = bodySnapshot[j];
      wake(r);
      state[b+IM] = invMass(r);
      state[b+II] = invInertia(r);
    }
  }
  const imB = state[b+IM], invSum = imA + imB;
  if (invSum <= 1e-8) return false;
  touched[i] = touched[j] = 1;
  const corr = Math.min(DEBRIS.maxCorrect, Math.max(0, depth - DEBRIS.slop) * DEBRIS.baumgarte);
  state[a+X] -= nx * corr * (imA / invSum);
  state[a+Y] -= ny * corr * (imA / invSum);
  state[b+X] += nx * corr * (imB / invSum);
  state[b+Y] += ny * corr * (imB / invSum);

  const rax = px - state[a+X], ray = py - state[a+Y];
  const rbx = px - state[b+X], rby = py - state[b+Y];
  const rvx = state[a+VX] - state[a+SPIN] * ray - (state[b+VX] - state[b+SPIN] * rby);
  const rvy = state[a+VY] + state[a+SPIN] * rax - (state[b+VY] + state[b+SPIN] * rbx);
  const vn = rvx * nx + rvy * ny;
  if (vn <= 0) return true;
  const rnA = rax * ny - ray * nx, rnB = rbx * ny - rby * nx;
  const denom = Math.max(1e-5, invSum + rnA * rnA * state[a+II] + rnB * rnB * state[b+II]);
  const jn = Math.min(4.5,((1 + DEBRIS.rest) * vn) / denom);
  const slide = ny * rvx - nx * rvy;
  const mu = Math.min(state[a+GRIP], state[b+GRIP]);
  const jt = -Math.max(-jn * mu, Math.min(jn * mu,slide / denom));
  const ix = nx * jn - ny * jt, iy = ny * jn + nx * jt;
  const axImpulse = -nx * jn - -ny * jt, ayImpulse = -ny * jn + -nx * jt;
  state[a+VX] += axImpulse * imA;
  state[a+VY] += ayImpulse * imA;
  state[a+SPIN] += (rax * ayImpulse - ray * axImpulse) * state[a+II];
  if (imB) {
    state[b+VX] += ix * imB;
    state[b+VY] += iy * imB;
    state[b+SPIN] += (rbx * iy - rby * ix) * state[b+II];
  }
  return jn > 0;
}

interface VehicleContact {
  x: number;
  y: number;
  vx: number;
  vy: number;
  heading: number;
  radius: number;
  profile: VehicleProfile;
  blade?: { cx: number; cy: number; heading: number; hl: number; hw: number; z0: number };
  /** The blade is being driven into the pile: throttle forward, or still rolling forward. */
  digging?: boolean;
  /** Standing still: not rolling, turning or pushing. Bodies asleep against it stay asleep. */
  parked?: boolean;
}

function bladeOf(dozer: Dozer): VehicleContact["blade"] {
  const f = dozerForward(dozer);
  const reach = DOZER.bladeReach + (dozer.bladeDown ? 0.1 : 0);
  return {
    cx: dozer.x + f.x * reach,
    cy: dozer.y + f.y * reach,
    heading: dozer.heading,
    hl: (DOZER.bladeDepth + 0.14) * 0.5,
    hw: DOZER.bladeHalf,
    z0: dozer.bladeDown ? 0.02 : 0.28,
  };
}

function resolveVehicleBody(
  town: Town,
  v: VehicleContact,
  r: Rubble,
  useBlade: boolean,
  events: WorldEvent[],
  particles: ParticlePool,
): number {
  const top = r.elev + r.thickness;
  if (useBlade && v.blade) {
    if (top < v.blade.z0 + 0.04) return 0;
    const blade = v.blade;
    const fx = Math.cos(blade.heading), fy = Math.sin(blade.heading);
    bladePair[X] = blade.cx; bladePair[Y] = blade.cy;
    bladePair[COS] = fx; bladePair[SIN] = fy;
    bladePair[HALF_W] = blade.hl; bladePair[HALF_D] = blade.hw;
    bladePair[STATE+X] = r.x; bladePair[STATE+Y] = r.y;
    bladePair[STATE+COS] = Math.cos(r.heading); bladePair[STATE+SIN] = Math.sin(r.heading);
    bladePair[STATE+HALF_W] = r.w*.5; bladePair[STATE+HALF_D] = r.d*.5;
    if (!obbOverlap(bladePair,0,STATE)) return 0;
    const depth = overlap[2];
    const rx = -fy;
    const ry = fx;
    const across = clamp((r.x - blade.cx) * rx + (r.y - blade.cy) * ry, -blade.hw, blade.hw);
    const front = {
      x: blade.cx + fx * blade.hl + rx * across,
      y: blade.cy + fy * blade.hl + ry * across,
    };
    const onDebris = closestOnObb(front.x, front.y, asObb(r));
    const nx = r.x - onDebris.x || fx;
    const ny = r.y - onDebris.y || fy;
    const nl = Math.hypot(nx, ny);
    const nnx = nl > 1e-5 ? nx / nl : fx;
    const nny = nl > 1e-5 ? ny / nl : fy;
    return finishVehicleHit(town, v, r, nnx, nny, onDebris.x, onDebris.y, depth, across, v.blade.hw, events, particles);
  }
  if (top < v.profile.clearance && r.layer === "fragment") return 0;
  const hit = circleObb(v.x, v.y, v.radius, asObb(r));
  if (!hit.hit) return 0;
  return finishVehicleHit(town, v, r, -hit.nx, -hit.ny, hit.px, hit.py, hit.depth, 0, 1, events, particles);
}

function finishVehicleHit(
  town: Town,
  v: VehicleContact,
  r: Rubble,
  nx: number,
  ny: number,
  px: number,
  py: number,
  depth: number,
  across: number,
  halfW: number,
  events: WorldEvent[],
  particles: ParticlePool,
): number {
  // Contact with a moving vehicle counts as handling; a parked one must not hold a heap awake.
  // An awake body is still pushed clear of a parked one, without resetting its way to sleep.
  if (!v.parked) wake(r, true);
  else if (r.sleeping) return 0;
  const imB = invMass(r);
  const imV = 1 / Math.max(0.4, v.profile.mass * 2.1);
  const invSum = imB + imV;
  const corr = Math.min(DEBRIS.maxCorrect, Math.max(0, depth - DEBRIS.slop) * 0.4);
  r.x += nx * corr * (imB / invSum);
  r.y += ny * corr * (imB / invSum);

  const rx = px - r.x;
  const ry = py - r.y;
  const bvx = r.vx - r.omega * ry;
  const bvy = r.vy + r.omega * rx;
  const rvx = bvx - v.vx;
  const rvy = bvy - v.vy;
  const vn = rvx * nx + rvy * ny;
  if (vn > 0.02) return 0;
  const rn = rx * ny - ry * nx;
  const denom = imB + imV + rn * rn * invInertia(r);
  let j = (-(1 + DEBRIS.rest) * vn) / Math.max(1e-5, denom);
  const end = Math.abs(across) > halfW * 0.78;
  if (end) j *= 0.38;
  const jn = clamp(j, 0, 3.8);
  const tx = -ny;
  const ty = nx;
  const vt = rvx * tx + rvy * ty;
  const jt = clamp(-vt / Math.max(1e-5, denom), -jn * r.friction, jn * r.friction);
  applyImpulse(r, nx, ny, px, py, jn, jt);

  const slip = Math.abs(vt);
  if (slip > 0.9 && playRng.chance(0.12)) {
    if (r.material === "metal") particles.sparks(px,py,-v.vx,-v.vy,3,.6);
    else particles.spawn("dust", px, py, .08, 2, .7, .45, r.yardOwner, DUST_TINT[r.material]);
    addMark(town, px, py, "scrape", r.material, v.heading, r.yardOwner);
    events.push({ kind: "scrape", x: px, y: py, z: 0.1, mag: Math.min(1.1, slip * 0.18), material: r.material });
  } else if (jn > 0.55 && playRng.chance(0.08)) {
    events.push({ kind: "scrape", x: px, y: py, z: 0.12, mag: Math.min(0.8, jn * 0.25), material: r.material });
  }
  return jn * v.profile.resistanceMul;
}

function integrateBody(town: Town, r: Rubble, particles: ParticlePool, events: WorldEvent[], dt: number): void {
  const support = supportHeight(town, r);
  if (r.sleeping && staysAsleep(r, support, dt)) return;
  const airborne = r.elev > support + 0.015 || r.vz > 0;
  const impact = settleVertically(r, support, dt, !!town.network.hasDecks);
  if (airborne && !impact) {
    const spin = r.binSheet ? .95 + .13 * (r.seed % 7)
      : (r.seed % 2 ? 1 : -1) * Math.min(13, 6 / Math.sqrt(.15 + r.mass));
    r.pitch = (r.pitch ?? 0) + spin * dt;
  } else if (r.pitch) {
    // Rock back onto the nearest broad face after contact.
    r.pitch = Math.atan(Math.tan(r.pitch)) * Math.max(0, 1 - 16 * dt);
    if (Math.abs(r.pitch) < .01) r.pitch = 0;
  }
  if (impact > 0) land(town, r, impact, particles);
  if (r.binSheet && impact > 4) {
    r.damage = Math.min(.94, r.damage + impact * .068);
    // Grain cushions a wall. An exposed toe can tear through a weakened fold.
    if (impact > 7 && support < .42 && r.seed % 3 === 1) shattered.push(r);
  }
  if (impact > 3 && r.layer === "remnant" && !r.deckId && r.elev < .75) {
    const mag = Math.min(3, impact * r.mass / 6);
    if (mag > .48) events.push({kind:"rubble-hit", x:r.x, y:r.y, z:r.elev, mag, material:r.material});
    if (impact > 8 && mag > 1.8 && r.skin === "default" && (r.material === "brick" || r.material === "concrete")) shattered.push(r);
  }
  // While travelling on or falling from a deck, do not inherit the
  // slope of a valley moving underneath the airborne body.
  const from = town.network.hasDecks && (r.deckId || airborne)
    ? terrainHeightAt(town.terrain, r.x, r.y) : undefined;
  slideBody(town, r, airborne && impact === 0, dt);
  if (from !== undefined) r.elev = Math.max(0, r.elev + from - terrainHeightAt(town.terrain, r.x, r.y));
  updateSleep(r, support, dt);
}

/** A sleeper wakes once lifted off its support; otherwise it stays frozen. */
function staysAsleep(r: Rubble, support: number, dt: number): boolean {
  if (r.elev > support + 0.035 || (r.binSheet && r.elev < support - .035)) {
    wake(r);
    return false;
  }
  r.sleepT += dt;
  r.vx = 0;
  r.vy = 0;
  r.omega = 0;
  r.vz = 0;
  return true;
}

/** Fall under gravity onto the support, or ride it within a small clearance. Returns the landing speed on touchdown. */
function settleVertically(r: Rubble, support: number, dt: number, decks: boolean): number {
  const maxRide = r.layer === "fragment" ? 0.4 : 0.12;
  if (!decks && !r.binSheet && r.elev > MAX_AIR) {
    r.elev = MAX_AIR;
    if (r.elev > support + 0.04) wake(r);
  }
  if (r.elev > support + 0.015 || r.vz > 0) {
    r.vz -= DEBRIS.gravity * dt;
    r.elev += r.vz * dt;
    if (r.elev >= support) return 0;
    const impact = -r.vz;
    r.elev = support;
    const heavy = r.layer === "remnant" && (r.material === "brick" || r.material === "concrete");
    r.vz *= -BOUNCE[r.material] / (heavy ? Math.sqrt(1 + r.mass) : 1);
    if (r.skin==="cushion" || r.skin==="mattress") r.vz=impact*.32;
    if (Math.abs(r.vz) < 0.6) r.vz = 0;
    return impact;
  }
  r.vz *= Math.max(0, 1 - 8 * dt);
  if (r.elev < support) r.elev = approachElev(r.elev, support, 2.8 * dt);
  if (r.elev > support + maxRide) r.elev = support + maxRide;
  return 0;
}

/** How much of its landing speed a piece keeps on the bounce: steel rings and hops, masonry thuds. */
const BOUNCE: Record<Material, number> = { wood: 0.22, brick: 0.12, concrete: 0.08, metal: 0.32, glass: 0.05 };

/** Dust puffs from hard landings this step, so a whole wall coming down is a few puffs, not hundreds. */
let landingPuffs = 0;
const shattered: Rubble[] = [];

/** Touchdown: the ground grips the piece by its friction and scrubs its spin; a hard hit throws dust. */
function land(town: Town, r: Rubble, impact: number, particles: ParticlePool): void {
  const grip = Math.min(0.85, r.friction * clamp(impact / 4, 0.3, 1))*(r.skin==="reel" || r.skin==="fruit" ? .28 : 1);
  r.vx *= 1 - grip;
  r.vy *= 1 - grip;
  r.omega *= r.layer === "remnant" ? .5 / (1 + r.mass * .4) : .5;
  if (impact>2.75 && r.skin==="reel") particles.scatter(r.x,r.y,r.elev+.2,"strip",10,2.3,2,[0xd99b37,0xe6bd57]);
  if (impact < 2.4 || r.layer !== "remnant" || (!preserveEffects && landingPuffs >= 3)) return;
  landingPuffs++;
  const force = clamp(impact * Math.sqrt(r.mass) / 9, .3, 1.6);
  // Two low jets at opposite edges and a slower plume through the fracture.
  const dx = Math.cos(r.heading) * r.w * .38, dy = Math.sin(r.heading) * r.w * .38;
  for (const side of [-1, 0, 1]) {
    particles.spawn("dust", r.x + dx * side, r.y + dy * side, r.elev + .05,
      1, side ? 2 * force : .5, side ? .55 : 1 + force, r.yardOwner, DUST_TINT[r.material]);
  }
  particles.plume(r.material, r.x, r.y, r.elev + .12, Math.cos(r.heading), Math.sin(r.heading), force * .72, 3);
  town.pile.compactPoint(r.x, r.y, Math.min(0.12, impact * r.mass * 0.004));
}

/**
 * In the air a piece keeps its throw. On the ground it drags by its material's friction, loose
 * fragments slide down soft pile slopes, and a piece nearly stopped is held by static friction.
 */
const slopeSample = {dx:0,dy:0};
function slideBody(town: Town, r: Rubble, airborne: boolean, dt: number): void {
  if (airborne) {
    r.vx *= 1 - 0.3 * dt;
    r.vy *= 1 - 0.3 * dt;
    r.omega *= 1 - 0.6 * dt;
  } else {
    if (!r.deckId && r.layer === "fragment" && town.pile.compactAt(r.x, r.y) < 0.72) {
      // Only awake, unconsolidated fragments creep. Cap the force on scarps.
      if (town.network.grade) {
        const { dx, dy } = gradient(town.network.grade, r.x, r.y, .75, slopeSample);
        const slope = Math.hypot(dx, dy);
        if (slope > .23) {
          const impulse = Math.min(3.6, (slope - .23) * 7) * dt / slope;
          r.vx -= dx * impulse;
          r.vy -= dy * impulse;
        }
      }
      // Below the angle of repose a fragment stays where it lies.
      const sx = town.pile.slopeX(r.x, r.y), sy = town.pile.slopeY(r.x, r.y);
      if (sx * sx + sy * sy > 0.05) {
        r.vx -= sx * 2.4 * dt;
        r.vy -= sy * 2.4 * dt;
      }
    }
    if (r.binSheet && !r.deckId && town.loose) {
      const bed=town.loose;
      const terrain=town.network.grade && gradient(town.network.grade,r.x,r.y,.75,slopeSample);
      const dx=bed.surface(r.x+.5,r.y)-bed.surface(r.x-.5,r.y)+(terrain?.dx??0);
      const dy=bed.surface(r.x,r.y+.5)-bed.surface(r.x,r.y-.5)+(terrain?.dy??0);
      const slope=Math.hypot(dx,dy);
      if(slope>.15) {
        const slide=Math.min(5.8,(slope-.15)*11)*dt/slope;
        r.vx-=dx*slide;
        r.vy-=dy*slide;
      }
    }
    const grip = 0.55 + r.friction;
    let drag = (r.layer === "fragment" ? 2.2 : 1.8) * grip;
    if (r.vx * r.vx + r.vy * r.vy < 0.09) drag += 5;
    const keep = Math.max(0, 1 - drag * dt);
    r.vx *= keep;
    r.vy *= keep;
    r.omega *= Math.max(0, 1 - 2.9 * grip * dt);
  }
  r.x += r.vx * dt;
  r.y += r.vy * dt;
  r.heading += r.omega * dt;
  keepInside(town, r, town.perimeter ? Math.hypot(r.w, r.d) / 2 : .2);
}

/** Bodies resting slowly on their support long enough fall asleep. */
function updateSleep(r: Rubble, support: number, dt: number): void {
  const speed = Math.hypot(r.vx, r.vy);
  if (!(speed < DEBRIS.sleepSpeed && Math.abs(r.omega) < DEBRIS.sleepOmega && Math.abs(r.vz) < 0.15 && Math.abs(r.elev - support) < 0.04)) {
    r.sleepT = 0;
    return;
  }
  r.sleepT += dt;
  if (r.sleepT > DEBRIS.sleepTime) {
    r.sleeping = true;
    r.vx = 0;
    r.vy = 0;
    r.omega = 0;
    r.vz = 0;
  }
}

function approachElev(current: number, target: number, maxDelta: number): number {
  const d = target - current;
  if (Math.abs(d) <= maxDelta) return target;
  return current + Math.sign(d) * maxDelta;
}

interface SupportMemo { pile: Town['pile']; tile: number; remnants: number; x: number; y: number; elev: number; height: number }
const supportCache = new WeakMap<Rubble, SupportMemo>();

/**
 * Height a body rests on. A sleeper reuses its last answer until the pile tile under it, the
 * remnants around it, or its own pose change; fragments churning nearby do not disturb it.
 */
function supportHeight(town: Town, r: Rubble): number {
  // Decks can fail without changing the pile or the underlying survey.
  // Revalidate sleepers here, before the usual ground-only memo.
  if (town.network.hasDecks) {
    const base = terrainHeightAt(town.terrain, r.x, r.y);
    const deck = deckBelow(town.network, r.x, r.y, base + r.elev);
    r.deckId = deck && deck.elev > base ? deck.segmentId : undefined;
    if (r.deckId && deck) return deck.elev - base;
  }
  if(r.binSheet && town.loose) return Math.max(town.loose.surface(r.x,r.y), Math.min(.7,town.pile.heightAt(r.x,r.y)));
  const old = supportCache.get(r);
  const tile = town.pile.tileRevisionAt(r.x, r.y);
  if (r.sleeping && old && old.pile === town.pile && old.tile === tile && old.remnants === remnantRevision && old.x === r.x && old.y === r.y && old.elev === r.elev) return old.height;
  const height = calculateSupportHeight(town, r);
  const memo = old ?? ({} as SupportMemo);
  memo.pile = town.pile; memo.tile = tile; memo.remnants = remnantRevision; memo.x = r.x; memo.y = r.y; memo.elev = r.elev; memo.height = height;
  if (!old) supportCache.set(r, memo);
  return height;
}
function calculateSupportHeight(town: Town, r: Rubble): number {
  let support = Math.min(0.7, town.pile.heightAt(r.x, r.y));
  if (r.layer === "remnant") return support;
  const ext = rubbleExtent(r);
  const n = remnantHash.scan(r.x - ext, r.y - ext, ext * 2, ext * 2);
  for (let i=0; i<n; i++) {
    const other = remnantHash.hit(i);
    if (other.deckId || other.elev > r.elev + 0.02) continue;
    const dx = other.x - r.x;
    const dy = other.y - r.y;
    const reach = (Math.max(r.w, r.d) + Math.max(other.w, other.d)) * 0.42;
    if (dx * dx + dy * dy > reach * reach) continue;
    const top = other.elev + other.thickness * 0.45;
    if (top > support) support = top;
  }
  return Math.min(0.85, support);
}

let bodyHashTown: Town | null = null;
/** Remnants only: what loose fragments can ride on. Rebuilt when a remnant moves, joins or leaves. */
const remnantHash = new BodyGrid<Rubble>(1.6);
let remnantRevision = 0;
let remnantCount = -1;
/** Bodies and poses the hash was built from: the first six values determine whether the grid is current. */
let bodySnapshot: Rubble[] = [];
let poseSnapshot = new Float64Array(0);
const POSE = 10; // x, y, w, d, heading, elevation, diagonal, cos, sin, hash extent

function poseMatches(r: Rubble, i: number): boolean {
  const j = i * POSE;
  return bodySnapshot[i] === r && poseSnapshot[j] === r.x && poseSnapshot[j + 1] === r.y && poseSnapshot[j + 2] === r.w && poseSnapshot[j + 3] === r.d
    && poseSnapshot[j + 4] === r.heading && poseSnapshot[j + 5] === r.elev;
}

function hashMatchesBodies(town: Town): boolean {
  const bodies = town.rubble;
  if (bodyHashTown !== town || bodySnapshot.length !== bodies.length) return false;
  for (let i = 0; i < bodies.length; i++) if (!poseMatches(bodies[i]!, i)) return false;
  return true;
}

function rebuildBodyHash(town: Town): void {
  if (hashMatchesBodies(town)) return;
  const bodies = town.rubble;
  let remnants = 0;
  let remnantsMoved = bodyHashTown !== town;
  bodyHashTown = town;
  if (poseSnapshot.length < bodies.length * POSE) {
    poseSnapshot = new Float64Array(Math.max(256, bodies.length * 2) * POSE);
    // The new buffer has no valid trig or radius samples, even for zero angles.
    bodySnapshot.length = 0;
  }
  const known = bodySnapshot.length;
  bodySnapshot.length = bodies.length;
  bodyHash.clear();
  for (let i = 0, j = 0; i < bodies.length; i++, j += POSE) {
    const r = bodies[i]!;
    if (r.layer === "remnant") {
      remnants++;
      if (i >= known || !poseMatches(r, i)) remnantsMoved = true;
    }
    if (i >= known || poseSnapshot[j+2] !== r.w || poseSnapshot[j+3] !== r.d) {
      poseSnapshot[j+6] = Math.hypot(r.w, r.d);
      poseSnapshot[j+9] = .5 * poseSnapshot[j+6] + .06;
    }
    if (i >= known || poseSnapshot[j+4] !== r.heading) {
      poseSnapshot[j+7] = Math.cos(r.heading);
      poseSnapshot[j+8] = Math.sin(r.heading);
    }
    bodySnapshot[i] = r;
    poseSnapshot[j] = r.x; poseSnapshot[j + 1] = r.y; poseSnapshot[j + 2] = r.w; poseSnapshot[j + 3] = r.d;
    poseSnapshot[j + 4] = r.heading; poseSnapshot[j + 5] = r.elev;
    bodyHash.insertSquare(r,r,poseSnapshot,j+9);
  }
  if (!remnantsMoved && remnants === remnantCount) return;
  remnantCount = remnants;
  remnantRevision++;
  remnantHash.clear();
  for (let i=0; i<bodies.length; i++) {
    const r = bodies[i];
    if (r.layer !== "remnant") continue;
    remnantHash.insertSquare(r,r,poseSnapshot,i*POSE+9);
  }
}

function applyVehicleResistance(vx: { vx: number; vy: number }, heading: number, load: number, profile: VehicleProfile): void {
  const fx = Math.cos(heading);
  const fy = Math.sin(heading);
  const along = vx.vx * fx + vx.vy * fy;
  const capacity = profile.pushForce * (0.65 + profile.traction);
  const slow = clamp((load * profile.resistanceMul) / (capacity + 3.5), 0, DEBRIS.maxPushSlow);
  const next = along * (1 - slow * 0.82);
  const latX = vx.vx - along * fx;
  const latY = vx.vy - along * fy;
  vx.vx = next * fx + latX;
  vx.vy = next * fy + latY;
}

function reactivatePileMass(
  town: Town,
  x: number,
  y: number,
  mass: number,
  material: Material,
  heading: number,
  vx: number,
  vy: number,
  owner?: string,
): void {
  if (mass <= 1e-6) return;
  if (mass < 0.05) {
    town.pile.addMass(x, y, mass, material, owner);
    return;
  }
  const n = mass > 0.38 ? 2 : 1;
  let left = mass;
  for (let i = 0; i < n; i++) {
    const share = i === n - 1 ? left : mass / n;
    left -= share;
    addDebrisBody(town, {
      yardOwner: owner,
      x: x + playRng.range(-0.14, 0.14),
      y: y + playRng.range(-0.14, 0.14),
      w: material === "wood" ? playRng.range(0.28, 0.5) : playRng.range(0.16, 0.34),
      d: material === "wood" ? playRng.range(0.08, 0.14) : playRng.range(0.1, 0.2),
      material,
      layer: "fragment",
      heading: heading + playRng.range(-0.5, 0.5),
      mass: share,
      // Scooped pieces leave with most of the blade's speed, so they roll ahead of it rather than under it.
      vz: Math.min(2.6, Math.hypot(vx,vy) * .55),
      vx: vx * 0.6 + Math.cos(heading) * playRng.range(0.35, 1.4),
      vy: vy * 0.6 + Math.sin(heading) * playRng.range(0.35, 1.4),
      omega: playRng.range(-4, 4),
    });
  }
}

function interactWithPile(
  town: Town,
  v: VehicleContact,
  bladeDown: boolean,
  events: WorldEvent[],
  particles: ParticlePool,
  dt: number,
): number {
  // A lowered blade that is not being pushed forward only rests on the pile; it must not keep
  // lifting mass into live debris around a parked dozer.
  const scooping = bladeDown && !!v.blade && !!v.digging;
  const px = scooping ? v.blade!.cx : v.x;
  const py = scooping ? v.blade!.cy : v.y;
  const sample = town.pile.sample(px, py);
  const under = town.pile.sample(v.x, v.y);
  const use = sample.mass + sample.height >= under.mass + under.height ? sample : under;
  if (use.height < 0.035 && use.mass < 0.06) return 0;
  let load = pileResistance(use.height, use.compact, use.mass) * 0.3 * v.profile.resistanceMul;
  if (scooping && (use.mass > 0.08 || use.height > 0.05)) {
    load += bladeScoop(town, v, px, py, use.mass, events, particles, dt);
  } else {
    town.pile.compactPoint(v.x, v.y, 0.18 * dt);
  }
  const site = siteContaining(town, v.x, v.y);
  if (site) load += siteFeel(site, v.x, v.y) * 0.35 * v.profile.resistanceMul;
  return load;
}

/** Berm height ahead of the blade above which pushed material starts rolling off its ends. */
const SPILL_HEIGHT = 0.3;

/**
 * The blade lifts pile mass: about half is pushed ahead as a berm and the rest becomes live
 * debris. Once the berm stands tall, a growing share rolls off the blade ends into windrows,
 * and the mound itself pushes back. Returns the added load.
 */
function bladeScoop(town: Town, v: VehicleContact, px: number, py: number, available: number, events: WorldEvent[], particles: ParticlePool, dt: number): number {
  const take = Math.min(available, (0.62 + v.profile.pushForce * 0.035) * dt * 7.2);
  if (take <= 0.012) return 0;
  const extracted = town.pile.extractDisk(px, py, 0.78, take);
  if (extracted.mass <= 0.012) return 0;
  const fx = Math.cos(v.heading);
  const fy = Math.sin(v.heading);
  const pushed = extracted.mass * 0.52;
  const spawned = extracted.mass - pushed;
  const berm = town.pile.heightAt(px + fx * 0.9, py + fy * 0.9);
  if (pushed > 0.008) {
    const spill = pushed * clamp((berm - SPILL_HEIGHT) / 0.5, 0, 0.6);
    town.pile.addMass(px + fx * 0.9, py + fy * 0.9, pushed - spill, extracted.material, extracted.owners);
    const reach = v.blade!.hw + 0.3;
    for (const side of BLADE_ENDS) {
      town.pile.addMass(px + fx * 0.15 - fy * reach * side, py + fy * 0.15 + fx * reach * side, spill * 0.5, extracted.material, extracted.owners);
    }
  }
  reactivateScooped(town, v, px + fx * .32, py + fy * .32, spawned, extracted);
  town.pile.compactPoint(px, py, 0.28 * dt);
  if (playRng.chance(0.14 + Math.min(0.2, berm * 0.4))) {
    // The cut throws dust and chips of whatever the heap is made of, more as the berm builds.
    particles.plume(extracted.material, px, py, berm + .12, fx, fy, .48, 2);
    particles.spawn(extracted.material, px + fx * 0.5, py + fy * 0.5, 0.2 + berm, 1, 1.6, 2.2);
    events.push({ kind: "scrape", x: px, y: py, z: 0.08, mag: 0.35 + Math.min(0.3, berm * 0.4), material: extracted.material });
  }
  return (extracted.mass * 1.05 + berm * 0.9) * v.profile.resistanceMul;
}

const BLADE_ENDS = [-1, 1] as const;

/** Scooped mass returns as bodies, split by its yard owners and any unowned share. */
function reactivateScooped(town: Town, v: VehicleContact, x: number, y: number, spawned: number, extracted: ReturnType<Town['pile']['extractDisk']>): void {
  let owned = 0;
  for (const [owner, fraction] of Object.entries(extracted.owners ?? {})) {
    owned += fraction;
    reactivatePileMass(town, x, y, spawned * fraction, extracted.material, v.heading, v.vx, v.vy, owner);
  }
  if (owned < 1 - 1e-6) reactivatePileMass(town, x, y, spawned * (1 - owned), extracted.material, v.heading, v.vx, v.vy);
}

function trimActive(town: Town, focusX: number, focusY: number): void {
  let awakeCount = 0;
  for (const r of town.rubble) if (!r.sleeping) awakeCount++;
  if (awakeCount <= DEBRIS.activeCap) return;
  const awake = town.rubble.filter((r) => !r.sleeping);
  const ranked = awake
    .map((r) => ({
      r,
      dist: Math.hypot(r.x - focusX, r.y - focusY),
      speed: Math.hypot(r.vx, r.vy) + Math.abs(r.omega) * 0.15,
    }))
    .sort((a, b) => {
      const aSlow = a.speed < DEBRIS.sleepSpeed * 2.5 ? 0 : 1;
      const bSlow = b.speed < DEBRIS.sleepSpeed * 2.5 ? 0 : 1;
      if (aSlow !== bSlow) return aSlow - bSlow;
      return b.dist - a.dist;
    });
  let over = awake.length - DEBRIS.activeCap;
  for (const item of ranked) {
    if (over <= 0) break;
    if (item.speed > 1.15 && item.dist < 8) continue;
    if (heapScore(town, item.r) > 2.4) continue;
    absorbBody(town, item.r);
    over--;
  }
}

function dozerProfile(dozer: Dozer, engineMul: number): VehicleProfile {
  return {
    mass: DOZER.mass,
    radius: DOZER.radius,
    pushForce: DOZER.pushForce * engineMul,
    traction: 1,
    clearance: dozer.bladeDown ? 0.05 : 0.26,
    resistanceMul: 1,
  };
}

export function stepDebris(
  town: Town,
  dozer: Dozer,
  particles: ParticlePool,
  events: WorldEvent[],
  engineMul: number,
  dt: number,
): { load: number } {
  stepStats = emptyDebrisStats();
  debrisClock += dt;
  rebuildBodyHash(town);
  contacted.clear();
  const contactPairs = solveBodyContacts(town);

  const profile = dozerProfile(dozer, engineMul);
  const v: VehicleContact = {
    x: dozer.x,
    y: dozer.y,
    vx: dozer.vx,
    vy: dozer.vy,
    heading: dozer.heading,
    radius: DOZER.radius,
    profile,
    blade: bladeOf(dozer),
    digging: (dozer.throttle ?? 0) > 0 || dozer.vx * Math.cos(dozer.heading) + dozer.vy * Math.sin(dozer.heading) > 0.1,
    parked: !dozer.throttle && Math.hypot(dozer.vx, dozer.vy) < 0.05 && Math.abs(dozer.yaw) < 0.05,
  };

  let load = 0;
  if (!dozer.fall && !dozer.deckId) {
    load = dozerBodyLoad(town, dozer, v, events, particles, dt);
    load += interactWithPile(town, v, dozer.bladeDown, events, particles, dt);
    applyVehicleResistance(dozer, dozer.heading, load, profile);
  }
  if (load > 0.35) dozer.lastImpact = Math.max(dozer.lastImpact, 0.05);
  rebuildBodyHash(town);

  for (const car of town.vehicles) if (car.alive && (car.autonomous || Math.hypot(car.vx, car.vy) > .01)) carDebrisContact(town, car, events, particles, dt);

  landingPuffs = 0;
  for (const r of town.rubble) integrateBody(town, r, particles, events, dt);
  // Do not splice the active list while walking it.
  for (const r of shattered) if (town.rubble.includes(r)) crushBody(town, r, particles, true);
  shattered.length = 0;
  if (!preserveEffects) {
    enforceDistanceCleanup(town, dozer.x, dozer.y, contacted);
    trimActive(town, dozer.x, dozer.y);
  }
  recordDebrisStats(town, contactPairs);
  return { load };
}

// Slots in the collision snapshot remain valid through every relaxation
// pass. Reuse the high-water capacity, even after the heap settles.
let pairSlots = new Uint32Array(1024);
let pairReach = new Float64Array(512);
let pairCount = 0;
/** Bodies shift a few centimetres per solver pass; pairs within this gap are kept for the later passes. */
const PAIR_MARGIN = 0.3;

/**
 * Pairwise body contacts. The broad phase runs once from the awake bodies (sleepers stay in the
 * hash as targets), then a few solver passes relax that pair list. Returns the pairs collected.
 */
function solveBodyContacts(town: Town): number {
  // No solver runs until collection is complete, so sleep flags are stable.
  pairCount = 0;
  for (let i=0; i<bodySnapshot.length; i++) if (!bodySnapshot[i].sleeping) collectPairs(town, i);
  if (!pairCount) return 0;
  beginSolver();
  for (let iter = 0; iter < DEBRIS.solverIters; iter++) {
    let touching = false;
    for (let i = 0; i < pairCount; i++) {
      if (resolveBodies(i)) touching = true;
    }
    if (!touching) break;
  }
  finishSolver();
  return pairCount;
}

/** Queue each neighbour close enough to touch `r` this step; a pair of awake bodies is queued once, by the lower id. */
function collectPairs(town: Town, index: number): void {
  const r = bodySnapshot[index];
  const diameter = poseSnapshot[index * POSE+6];
  const ext = .5 * diameter + .06 + PAIR_MARGIN * 0.5;
  const n = bodyHash.scan(r.x - ext, r.y - ext, ext * 2, ext * 2);
  const radius = diameter * 0.5 + PAIR_MARGIN;
  for (let i = 0; i < n; i++) {
    const slot = bodyHash.hits[i], other = bodySnapshot[slot];
    if (other.id === r.id || (other.id < r.id && !other.sleeping)) continue;
    const otherDiameter = poseSnapshot[slot*POSE+6];
    const dx = other.x - r.x, dy = other.y - r.y, reach = radius + otherDiameter * 0.5;
    if (dx * dx + dy * dy > reach * reach) continue;
    if (town.network.hasDecks) {
      const a = terrainHeightAt(town.terrain, r.x, r.y) + r.elev;
      const b = terrainHeightAt(town.terrain, other.x, other.y) + other.elev;
      if (a > b + other.thickness || b > a + r.thickness) continue;
    }
    if (pairCount === pairReach.length) {
      const ids = new Uint32Array(pairSlots.length*2), reach = new Float64Array(pairCount*2);
      ids.set(pairSlots); reach.set(pairReach);
      pairSlots = ids; pairReach = reach;
    }
    pairReach[pairCount] = (diameter + otherDiameter) * .5;
    pairSlots[2*pairCount] = index;
    pairSlots[2*pairCount+1] = slot;
    pairCount++;
  }
}

/** Blade, then hull contact with nearby bodies, plus crushing small pieces under the tracks. */
function dozerBodyLoad(town: Town, dozer: Dozer, v: VehicleContact, events: WorldEvent[], particles: ParticlePool, dt: number): number {
  let load = 0;
  bodyHash.query(dozer.x - 3.2, dozer.y - 3.2, 6.4, 6.4, nearbyBodies);
  for (const r of nearbyBodies) {
    if (town.network.hasDecks || town.network.grade) {
      const base = town.network.grade ? heightAt(town.network.grade, r.x, r.y) : terrainHeightAt(town.terrain, r.x, r.y);
      const z = base + r.elev - (dozer.elev ?? terrainHeightAt(town.terrain, dozer.x, dozer.y));
      if (z > 1.15 || z + r.thickness < -.22) continue;
    }
    let j = 0;
    if (dozer.bladeDown) {
      j = resolveVehicleBody(town, v, r, true, events, particles);
      if (j > 0) contacted.add(r.id);
    }
    if (!contacted.has(r.id)) {
      j += resolveVehicleBody(town, v, r, false, events, particles);
    }
    load += j;
    crushUnderTracks(town, dozer, r, events, particles, dt);
  }
  return load;
}

function crushUnderTracks(town: Town, dozer: Dozer, r: Rubble, events: WorldEvent[], particles: ParticlePool, dt: number): void {
  const dist = Math.hypot(r.x - dozer.x, r.y - dozer.y);
  if (!(dist < DOZER.radius * 0.78 && r.elev + r.thickness * 0.5 < 0.4)) return;
  r.damage += r.crushability * (0.55 + dozerSpeed(dozer) * 0.12) * dt;
  town.pile.compactPoint(r.x, r.y, 0.7 * dt);
  if (r.damage >= 1 && r.crushability > 0.2) {
    events.push({ kind: "crush", x: r.x, y: r.y, z: r.elev, mag: 0.55 + r.mass * 0.2, material: r.material });
    crushBody(town, r, particles);
  }
}

/** A moving road vehicle shoves bodies and drags through pile like a heavy, low-power pusher. */
function carDebrisContact(town: Town, car: Town['vehicles'][number], events: WorldEvent[], particles: ParticlePool, dt: number): void {
  const def=vehicleDefinition(car.definitionId);
  const rp: VehicleProfile = {mass:def.mass,radius:def.width*.5,pushForce:def.drive.push,traction:def.drive.traction,clearance:def.drive.clearance,resistanceMul:2.55};
  const cv: VehicleContact = {
    x: car.x,
    y: car.y,
    vx: car.vx,
    vy: car.vy,
    heading: car.heading,
    radius: rp.radius,
    profile: rp,
  };
  let carLoad = 0;
  bodyHash.query(car.x - 2.4, car.y - 2.4, 4.8, 4.8, nearbyBodies);
  for (const r of nearbyBodies) {
    if (town.network.hasDecks || town.network.grade) {
      const z = terrainHeightAt(town.terrain, r.x, r.y) + r.elev - car.elev;
      if (z > def.height || z + r.thickness < -.22) continue;
    }
    carLoad += resolveVehicleBody(town, cv, r, false, events, particles);
  }
  if (!car.layer && car.dropSpeed === undefined) carLoad += interactWithPile(town, cv, false, events, particles, dt);
  applyVehicleResistance(car, car.heading, carLoad, rp);
}

function recordDebrisStats(town: Town, contactPairs: number): void {
  let active = 0;
  let bodyMass = 0;
  for (const r of town.rubble) {
    bodyMass += r.mass;
    if (r.sleeping) continue;
    active++;
  }
  stepStats.active = active;
  stepStats.sleeping = town.rubble.length - active;
  stepStats.contactPairs = contactPairs;
  stepStats.bodyMass = bodyMass;
  stepStats.pileMass = town.pile.massEstimate();
}

export function depositSettledParticles(town: Town, particles: ParticlePool): void {
  const {items,liveItems} = particles;
  for (let n=0, end=liveItems?.count ?? items.length; n<end; n++) {
    const p = items[liveItems ? liveItems.slots[n] : n];
    if (!p.alive || !p.settled || p.kind === "dust" || p.kind === "crop" || p.kind === "spark" || p.kind === "arc" || p.kind === "flame" || isVapor(p.kind)) continue;
    if (p.life > 0.4) continue;
    const kind: GroundKind = p.kind === "glass" ? "glass" : p.kind === "wood" ? "splinter" : "chip";
    const material: Material = p.kind;
    addMark(town, p.x, p.y, kind, material, p.rot);
    town.marks[town.marks.length - 1]!.yardOwner = p.yardOwner;
    p.alive = false;
  }
}

export function obstructionAt(town: Town, x: number, y: number, radius = 0.7) {
  const base = queryObstruction(town.pile, town.rubble, x, y, radius);
  const site = siteContaining(town, x, y);
  if (!site) return base;
  const feel = siteFeel(site, x, y);
  return {
    ...base,
    resistance: base.resistance + feel * 0.32,
  };
}
