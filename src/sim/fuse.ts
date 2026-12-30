import { burstAt, ignition, type BurnState } from './ignition';
import { FIRE, FIREBALL, type FireballKind } from '../game/constants';
import { Rng } from '../game/rng';
import type { Building, Cell } from '../structure/types';
import type { Town } from '../world/town';

/** A fuel prop that has been broken and is about to go up. */
export interface Fuse {
  x: number;
  y: number;
  /** Seconds left. */
  t: number;
  kind: FireballKind;
  /** The way the prop was pushed: the fireball vents this way. Zero for an even blast. */
  dirX: number;
  dirY: number;
  sparkT: number;
  /** Only scripted charges reserve neighboring buildings for a later cue. */
  reserved?: ReadonlySet<Building>;
  /** Radius of the vessel that is bursting, when it has one: its cloud leaves from the rim. */
  rim?: number;
}

/** One burning cell. `t` is what is left of the blaze that lit it; fire it spreads inherits that. */
export interface CellFire {
  age?: number;
  building: Building;
  cell: Cell;
  t: number;
  spreadT: number;
}

/** Burning fuel on the ground. */
export interface PoolFire {
  age?: number;
  kind?: FireballKind;
  path?: { x: number; y: number }[];
  x: number;
  y: number;
  r: number;
  t: number;
  igniteT: number;
}

/**
 * Lit fuses and fires on a town. Driven by simulation time and its own seeded generator, so a
 * recorded run replays the same chain reaction.
 */
export interface HazardState {
  burn: BurnState;
  rng: Rng;
  fuses: Fuse[];
  fires: CellFire[];
  pools: PoolFire[];
  /** Canopies whose underground tank has already gone. */
  tanks: Set<Building>;
  /** Brightness of the last fireball, 1 fading to 0; the renderer reads it and never writes it. */
  flash: number;
  /** What lit the view: orange fuel, or the blue-white of an arc. */
  flashTint: 'fire' | 'arc';
  /** Where the grid has gone down. */
  blackouts: { x: number; y: number; r: number }[];
  /** Which fire emits the next flame, so a big blaze shares the particle budget. */
  cursor: number;
}

export function hazardsOf(town: Town): HazardState {
  return (town.hazards ??= {
    burn: ignition(),
    rng: new Rng((town.seed ^ 0xf1ae5) >>> 0),
    fuses: [],
    fires: [],
    pools: [],
    tanks: new Set(),
    flash: 0,
    flashTint: 'fire',
    blackouts: [],
    cursor: 0,
  });
}

/** Light a fuse. A chained one (cooked off by another fireball) burns down much sooner. */
export function armFuse(
  town: Town,
  x: number,
  y: number,
  kind: FireballKind,
  dirX: number,
  dirY: number,
  chained: boolean,
): Fuse {
  const hazards = hazardsOf(town);
  const t = chained ? FIREBALL.chainFuse + hazards.rng.range(0, FIREBALL.chainJitter) : FIREBALL.fuse;
  const fuse: Fuse = { x, y, t, kind, dirX, dirY, sparkT: 0 };
  hazards.fuses.push(fuse);
  return fuse;
}

/** Burning fuel left on the ground at a point: a spilled torch, an ember fall. It lights timber it reaches and burns out like any short blaze. */
export function lightGroundFire(
  town: Town,
  x: number,
  y: number,
  radius: number,
  seconds: number = FIRE.minSeconds,
): void {
  hazardsOf(town).pools.push({ x, y, r: radius, t: seconds, igniteT: 0 });
}

/**
 * A transformer lets go: an arc flash, then every streetlight and building within `radius` loses
 * power. Returns how many went dark.
 */
export function blackout(town: Town, x: number, y: number, radius: number): number {
  const hazards = hazardsOf(town);
  burstAt(hazards, 'arc', x, y, 1, 1.45);
  hazards.blackouts.push({ x, y, r: radius });
  hazards.flash = 0.9;
  hazards.flashTint = 'arc';
  let dark = 0;
  for (const prop of town.props) {
    if (prop.dark || prop.assetId !== 'light' || Math.hypot(prop.x + prop.w / 2 - x, prop.y + prop.d / 2 - y) > radius)
      continue;
    prop.dark = true;
    dark++;
  }
  for (const b of town.buildings) {
    if (b.powerOut || Math.hypot(b.x + (b.w * b.cellSize) / 2 - x, b.y + (b.d * b.cellSize) / 2 - y) > radius) continue;
    b.powerOut = true;
    b.visualRevision++;
    dark++;
  }
  if (dark) town.visualRevision++;
  return dark;
}
