/**
 * Trees do not break into lumber: a hit that leaves one standing sets it swaying and shakes its fruit
 * loose, and one that kills it sends it over in the direction it was pushed, to lie as a log as long
 * and as thick as the trunk it had.
 */
import type { ParticlePool } from '../fx/particles';
import type { Prop, TreeMotion, WorldEvent } from '../structure/types';
import { getAsset, treeOf, type AssetDef, type TreeSpec } from '../world/catalog';
import type { Town } from '../world/town';
import { leafTone, stemLength } from '../world/residentialTrees';
import { addDebrisBody, addSurfaceMark } from './debris';

export const TREE = {
  /** Sway amplitude a hit adds per unit of impact, and the most a tree holds (1 is the full swing). */
  shake: 0.5,
  /** Radians of swing at full amplitude, and the swing's angular speed. */
  swing: 0.2,
  speed: 7.5,
  /** Fraction of the sway left after one second. */
  damping: 0.3,
  /** A hit at least this hard shakes the fruit off. */
  shed: 0.3,
  /** Seconds to fall: a base, plus this much per unit of height. */
  fall: 0.5,
  fallPerHeight: 0.13,
  /** Radians a worn tree leans before it goes, at zero health. */
  lean: 0.24,
  /** Share of the tree's mass left in the log. */
  logMass: 0.75,
} as const;

/** Trees in motion, so the step does not walk every prop. */
export interface TreeField { moving: Prop[] }

const motion = (prop: Prop): TreeMotion => prop.tree ??= { sway: 0, swayT: 0, dirX: 1, dirY: 0 };

function track(town: Town, prop: Prop): void {
  const field = town.trees ??= { moving: [] };
  if (!field.moving.includes(prop)) field.moving.push(prop);
}

/** Radians a tree is tilted from upright this instant, along its push direction. */
export function treeTilt(prop: Prop): number {
  const tree = prop.tree;
  if (!tree) return 0;
  if (tree.fall !== undefined) return (Math.PI / 2) * tree.fall * tree.fall;
  const worn = prop.maxHp > 0 ? 1 - Math.max(0, prop.hp) / prop.maxHp : 0;
  return worn * TREE.lean + tree.sway * TREE.swing * Math.sin(tree.swayT * TREE.speed);
}

/** A hit the tree survived: it swings away from the blow, and a hard one drops its fruit. */
export function shakeTree(town: Town, prop: Prop, impact: number, nx: number, ny: number): void {
  if (prop.broken || impact <= 0) return;
  const def = getAsset(prop.assetId), spec = treeOf(def);
  if (!spec) return;
  const tree = motion(prop), length = Math.hypot(nx, ny) || 1;
  tree.dirX = nx / length;
  tree.dirY = ny / length;
  // The static lean belongs to the swing now; the drawn tree tilts from its roots instead of sliding.
  prop.pose.lean = 0;
  if (tree.sway < 0.05) tree.swayT = 0;
  tree.sway = Math.min(1, tree.sway + impact * TREE.shake);
  track(town, prop);
  if (impact >= TREE.shed) shedFruit(town, prop, spec, tree, 0);
}

/** Fruit leaves the crown where it hung and drops; `tilt` carries it out along a falling tree. */
function shedFruit(town: Town, prop: Prop, spec: TreeSpec, tree: TreeMotion, tilt: number): void {
  if (tree.shed || !spec.fruit.length) return;
  tree.shed = true;
  const cx = prop.x + prop.w / 2, cy = prop.y + prop.d / 2, fx = Math.cos(prop.heading), fy = Math.sin(prop.heading);
  const sin = Math.sin(tilt), cos = Math.cos(tilt);
  spec.fruit.forEach((fruit, i) => {
    const z = prop.crown ? fruit.z * prop.crown.height / getAsset(prop.assetId).footprint.h : fruit.z;
    const out = z * sin, spin = i * 2.4 + prop.id;
    addDebrisBody(town, {
      x: cx + fx * fruit.along - fy * fruit.across + tree.dirX * out,
      y: cy + fy * fruit.along + fx * fruit.across + tree.dirY * out,
      w: Math.max(0.16, fruit.len), d: Math.max(0.16, fruit.wid), thickness: Math.max(0.14, fruit.h),
      material: 'wood', layer: 'fragment', shape: 'chunk', skin: 'fruit', tint: fruit.top, mass: 0.12,
      elev: (town.network.grade ? 0 : prop.elev) + Math.max(0.2, z * cos),
      vx: Math.cos(spin) * 0.7 + tree.dirX * 0.5, vy: Math.sin(spin) * 0.7 + tree.dirY * 0.5,
      heading: spin,
    });
  });
}

/** A dead tree starts over, away from what killed it. False for anything that is not a tree. */
export function fellTree(town: Town, prop: Prop, def: AssetDef, nx: number, ny: number): boolean {
  if (!treeOf(def)) return false;
  const tree = motion(prop), length = Math.hypot(nx, ny);
  if (length > 1e-6) {
    tree.dirX = nx / length;
    tree.dirY = ny / length;
  }
  tree.sway = 0;
  tree.fall = 0;
  track(town, prop);
  return true;
}

/** The trunk on the ground, the crown's litter where it landed, and whatever fruit was still up. */
function landTree(town: Town, prop: Prop, def: AssetDef, spec: TreeSpec, tree: TreeMotion, particles: ParticlePool, events: WorldEvent[]): void {
  const cx = prop.x + prop.w / 2, cy = prop.y + prop.d / 2, heading = Math.atan2(tree.dirY, tree.dirX);
  // Use the actual branching height and stem girth. Litter is capped even
  // for a veteran with a crown many times the width of the base asset.
  if (prop.crown) {
    const c = prop.crown, foliage = leafTone(c, town.look);
    const length = stemLength(c);
    spec = {
      log: { length, girth: c.girth, tone: c.bark }, fruit: spec.fruit,
      crown: { z: length, tone: foliage ?? c.bark, spread: Math.min(2.25, c.radius), litter: foliage ? (c.sparse ? 2 : 4) : 0 },
    };
    addSurfaceMark(town, cx, cy, "scrape", "wood", heading);
  }
  const { length, girth, tone } = spec.log;
  addDebrisBody(town, {
    x: cx + tree.dirX * length / 2, y: cy + tree.dirY * length / 2,
    w: length, d: girth, thickness: girth, material: 'wood', layer: 'remnant', shape: 'beam', skin: 'log', tint: tone,
    mass: Math.max(0.4, def.mass * TREE.logMass), elev: (town.network.grade ? 0 : prop.elev), heading, vx: tree.dirX * 0.6, vy: tree.dirY * 0.6,
  });
  const tipX = cx + tree.dirX * spec.crown.z, tipY = cy + tree.dirY * spec.crown.z;
  for (let i = 0; i < spec.crown.litter; i++) {
    const turn = heading + (i - (spec.crown.litter - 1) / 2) * 0.9, reach = spec.crown.spread * (0.25 + 0.2 * (i % 2));
    addDebrisBody(town, {
      x: tipX + Math.cos(turn) * reach, y: tipY + Math.sin(turn) * reach,
      w: Math.max(0.3, spec.crown.spread * 0.55), d: Math.max(0.2, spec.crown.spread * 0.3), thickness: 0.12,
      material: 'wood', layer: 'fragment', shape: 'panel', skin: 'leaf', tint: spec.crown.tone, mass: 0.1,
      elev: (town.network.grade ? 0 : prop.elev), heading: turn, vx: Math.cos(turn) * 0.8, vy: Math.sin(turn) * 0.8,
    });
  }
  shedFruit(town, prop, spec, tree, Math.PI / 2);
  particles.burst('wood', tipX, tipY, 0.3, 0.6 + spec.crown.spread * 0.3);
  particles.burst('dust', cx + tree.dirX * length / 2, cy + tree.dirY * length / 2, 0.2, 0.5 + length * 0.12);
  events.push({ kind: 'impact', x: tipX, y: tipY, z: 0.2, mag: Math.min(1.2, 0.3 + def.mass * 0.08), material: 'wood' });
}

/** Swings die away; falling trees go over and land. */
export function stepTrees(town: Town, dt: number, particles: ParticlePool, events: WorldEvent[]): void {
  const field = town.trees;
  if (!field?.moving.length) return;
  field.moving = field.moving.filter(prop => {
    const tree = prop.tree!;
    if (tree.fall === undefined) {
      if (prop.broken) return false;
      tree.swayT += dt;
      tree.sway *= Math.pow(TREE.damping, dt);
      if (tree.sway >= 0.02) return true;
      tree.sway = 0;
      return false;
    }
    const def = getAsset(prop.assetId), spec = treeOf(def)!;
    tree.fall = Math.min(1, tree.fall + dt / (TREE.fall + (prop.crown?.height ?? def.footprint.h) * TREE.fallPerHeight));
    if (tree.fall < 1) return true;
    landTree(town, prop, def, spec, tree, particles, events);
    tree.fall = undefined;
    return false;
  });
}
