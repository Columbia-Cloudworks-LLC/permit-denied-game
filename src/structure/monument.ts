import { FLOOR_Z, ISO_H, ISO_W, ISO_Z } from '../game/constants';
import type { ParticlePool } from '../fx/particles';
import { cellPresent, type Building, type WorldEvent } from './types';
import type { StructureStepResult } from './building';

/**
 * A monument is a drawn figure standing on an ordinary destructible plinth. The plinth is a normal
 * building of cells; the figure has no cells of its own. It stands while enough of every storey's
 * walls is whole, then leans toward the missing side and comes down the way its `fall` says:
 * it topples like a felled tree, crumbles where it stands, or breaks loose and rolls.
 */
export const MONUMENT_FIGURES = ['liberty', 'lattice-tower', 'wheel', 'sign', 'sphere', 'sphinx', 'sunshade-wings', 'fan-roof', 'cable-stay', 'space-needle', 'arches', 'moonlight-tower', 'smokestack', 'cooling-tower', 'clock-tower', 'wind-turbine', 'obelisk'] as const;
export type MonumentFigure = typeof MONUMENT_FIGURES[number];
/**
 * How the figure comes down. `topple`: over like a felled tree, striking the line it lands on.
 * `crumble`: sinks in place and breaks up around the plinth. `roll`: drops off the plinth and
 * rolls `reach` units toward the lost wall, crushing what it crosses, then bursts.
 */
export const MONUMENT_FALLS = ['topple', 'crumble', 'roll'] as const;
export type MonumentFall = typeof MONUMENT_FALLS[number];

/**
 * A bridge deck carried east from the figure, out over water: `reach` world units long, on river
 * piers at the given shares of that reach (ascending, each between 0 and 1). `mast` is the index
 * of a pier that is a second mast. Once the figure has come down, the span it held drops, and
 * then each pier in turn every `interval` seconds, taking the span beyond it into the water.
 */
export interface MonumentSpan {
  reach: number;
  piers: number[];
  mast?: number;
  interval: number;
}

export interface MonumentDef {
  figure: MonumentFigure;
  /** Absent topples. */
  fall?: MonumentFall;
  /** How far a rolling figure travels before it bursts, in world units; absent is twice its height. */
  reach?: number;
  /** Figure height above the plinth, in world units. A rolling figure is a ball of this diameter. */
  height: number;
  /** Share of a storey's wall cells that must stand; when any storey drops below it the statue goes over. */
  minimumSupport: number;
  warningDuration: number;
  fallDuration: number;
  /** One-time payout when the statue shatters. */
  bonus: number;
  /** Statue metal: its drawn colour and the tint of its wreckage. */
  color: number;
  /**
   * How wide a toppling figure is at its foot, as a share of its height; absent is 0.2 (a robed
   * statue). It sizes the plates the figure breaks into and the width of the line it strikes, so a
   * tall thin figure (a needle on legs) sets it low and comes down as struts, not as slabs.
   */
  girth?: number;
  /**
   * Damage a toppled figure does to every ground-floor wall cell of another building under the line
   * it lands on, where it also flattens the props; absent, only the dozer is struck.
   */
  crush?: number;
  /** A deck the figure carries; only the `cable-stay` figure draws one. */
  span?: MonumentSpan;
}

export interface MonumentState {
  definition: MonumentDef;
  /** `chain`: the figure is down and its span is dropping, pier by pier. */
  phase: 'standing' | 'warning' | 'falling' | 'chain' | 'gone';
  elapsed: number;
  progress: number;
  /** Unit direction of the fall. */
  dx: number;
  dy: number;
  /** Standing share of the weakest storey's walls, 0..1. */
  support: number;
  /** Every wall cell of the foundation: the statue rests on all of its storeys. */
  columns: { gx: number; gy: number; floor: number }[];
  /** Where a rolling figure was last step, and whether it has already run the dozer down. */
  rollX?: number;
  rollY?: number;
  struck?: boolean;
  /** A place-owned shell supplies the mesh, shadow and individual fragments. */
  shell?: { reach: number; pivot: number; radius: number };
}

/**
 * Where a figure struck: the line a toppled one lies along (feet to crown), the spot a crumbled or
 * burst one came down on (a zero-length line), or the stretch a rolling one covered this step.
 */
export interface MonumentImpact {
  building: Building;
  x0: number;
  y0: number;
  x1: number;
  y1: number;
  /** Half-width of the strike along that line. */
  radius: number;
  /** A figure still rolling: sent every step it is on the ground, and it hits the dozer once. */
  rolling?: boolean;
  /** Wall damage along the line, from the figure's `crush`. */
  crush?: number;
}

/** The figure's rigid pose: feet, lean from upright toward (`dx`, `dy`), and how far it has rolled or sunk. */
export interface MonumentPose {
  x: number;
  y: number;
  z: number;
  theta: number;
  dx: number;
  dy: number;
  height: number;
  /** Radians a rolling figure has turned about its own centre. */
  spin: number;
  /** 0 standing to 1 flattened, for a crumbling figure. */
  squash: number;
}

/**
 * A ball's radius on the ground as a share of half its height. Heights are drawn taller than
 * widths, so a figure that looks round stands narrower than it is tall by this much.
 */
export const MONUMENT_BALL_GIRTH = ISO_Z / (Math.SQRT2 * Math.sqrt(ISO_W * ISO_W - ISO_H * ISO_H));
/** Ground radius of a rolling figure. */
export const monumentBallRadius = (def: MonumentDef): number => def.height / 2 * MONUMENT_BALL_GIRTH;

export const monumentFall = (def: MonumentDef): MonumentFall => def.fall ?? 'topple';
export const monumentReach = (def: MonumentDef): number => def.reach ?? def.height * 2;
/** How far beyond its plinth a falling figure can be seen or come to rest. */
export const monumentSweep = (def: MonumentDef): number => Math.max(monumentFall(def) === 'roll' ? monumentReach(def) + def.height : def.height, def.span?.reach ?? 0) + 2;

/** Seconds a pier takes to go under, and a span to drop. */
export const SPAN_DROP = 0.9;
/** How far west of the figure the deck's landing runs, as a share of the reach. */
export const SPAN_LANDING = 0.2;
/** How long the chain runs after the figure lands. */
export const spanDuration = (span: MonumentSpan): number => span.piers.length * span.interval + SPAN_DROP;

/**
 * The deck's centre line at share `t` of the reach (negative on the landing), as an offset from
 * the figure's foot: it passes south of the mast and sweeps on in a shallow S.
 */
export function spanPoint(def: MonumentDef, t: number): { x: number; y: number } {
  const reach = def.span?.reach ?? 0;
  return { x: t * reach, y: def.height * 0.1 + Math.sin(t * Math.PI * 2) * reach * 0.055 };
}

/**
 * How far each part of the span has fallen, 0 standing to 1 under water: the landing, every pier,
 * and every stretch of deck. Stretch 0 runs from the figure to the first pier and goes as soon as
 * the figure lands; stretch `k` hangs beyond pier `k - 1` and goes with it.
 */
export function spanFall(s: MonumentState): { landing: number; piers: number[]; decks: number[] } | undefined {
  const span = s.definition.span;
  if (!span) return undefined;
  const at = s.phase === 'chain' ? s.elapsed : s.phase === 'gone' ? Infinity : -1;
  const share = (start: number) => at < 0 ? 0 : Math.min(1, Math.max(0, (at - start) / SPAN_DROP));
  return {
    landing: share(0),
    piers: span.piers.map((_, k) => share((k + 1) * span.interval)),
    decks: [share(0), ...span.piers.map((_, k) => share((k + 1) * span.interval))],
  };
}

/** A moonlight tower floods the ground this far round its foot while it stands. */
export const MOONLIGHT = { figure: 'moonlight-tower', radius: 9 } as const;

/** A moonlight tower whose lamps are still up: standing, or leaning before it goes. */
export function moonlightLit(b: Pick<Building, 'monument'>): boolean {
  const s = b.monument;
  return !!s && s.definition.figure === MOONLIGHT.figure && (s.phase === 'standing' || s.phase === 'warning');
}

export function initializeMonument(b: Building, definition: MonumentDef): void {
  const columns: MonumentState['columns'] = b.cells.filter(cellPresent).map(cell => ({ gx: cell.gx, gy: cell.gy, floor: cell.floor }));
  b.monument = { definition, phase: 'standing', elapsed: 0, progress: 0, dx: 0, dy: 1, support: 1, columns };
}

const columnStands = (b: Building, column: MonumentState['columns'][number]): boolean => {
  const cell = b.grid[column.floor]?.[column.gx]?.[column.gy];
  return !!cell && cellPresent(cell);
};

/**
 * The weakest storey governs: the share of its wall cells still standing, and which ones are lost.
 * The dozer reaches only the ground storey, so in play that is the star fort's outer wall.
 */
function weakestStorey(b: Building): { support: number; lost: MonumentState['columns'] } {
  let weakest = { support: 1, lost: [] as MonumentState['columns'] };
  for (let floor = 0; floor < b.floors; floor++) {
    const storey = b.monument!.columns.filter(column => column.floor === floor);
    if (!storey.length) continue;
    const lost = storey.filter(column => !columnStands(b, column));
    const support = 1 - lost.length / storey.length;
    if (support < weakest.support) weakest = { support, lost };
  }
  return weakest;
}

/** Centre of the plinth's top storey, where the statue stands, in world space. */
function plinthCentre(b: Building): { x: number; y: number; half: number } {
  const columns = b.monument!.columns.filter(column => column.floor === b.floors - 1);
  const xs = columns.map(c => c.gx), ys = columns.map(c => c.gy);
  const gx0 = Math.min(...xs), gx1 = Math.max(...xs) + 1, gy0 = Math.min(...ys), gy1 = Math.max(...ys) + 1;
  return {
    x: b.x + (gx0 + gx1) / 2 * b.cellSize,
    y: b.y + (gy0 + gy1) / 2 * b.cellSize,
    half: Math.max(gx1 - gx0, gy1 - gy0) * b.cellSize / 2,
  };
}

/** The figure standing upright on its plinth, whatever it is doing now: where the parts that do not fall with it stay. */
export function monumentSeat(b: Building): MonumentPose {
  const s = b.monument!, centre = plinthCentre(b);
  return { x: centre.x, y: centre.y, z: b.floors * FLOOR_Z, theta: 0, dx: s.dx, dy: s.dy, height: s.definition.height, spin: 0, squash: 0 };
}

/**
 * The statue's rigid pose: its feet (`x`, `y`, `z`) and how far it has rotated from upright
 * toward (`dx`, `dy`). While it falls the feet slide off the plinth and drop to the ground.
 */
export function monumentPose(b: Building): MonumentPose {
  const s = b.monument!, def = s.definition, upright = monumentSeat(b), centre = plinthCentre(b), top = upright.z;
  if (s.phase === 'standing') {
    const lean = b.directedLean;
    return lean ? { ...upright, theta: Math.hypot(lean.x, lean.y), dx: s.dx, dy: s.dy } : upright;
  }
  const fall = monumentFall(def);
  if (fall === 'crumble') {
    // A crumbling figure stays over its base. Follow the remaining storeys
    // down if the entire plinth falls away during the warning or collapse.
    upright.z = 0;
    for (const c of b.cells) if (c.state !== 'gone') {
      const remaining = c.state === 'falling' ? 1 - c.fallT : 1;
      upright.z = Math.max(upright.z, (c.floor + 1) * FLOOR_Z * remaining);
    }
  }
  if (s.phase === 'warning') {
    const lean = Math.min(1, s.elapsed / def.warningDuration);
    // A ball rocks on its seat and a crumbling figure only shudders; neither leans like a pole.
    const sway = fall === 'topple' ? lean * 0.07 : fall === 'roll' ? lean * 0.03 : 0;
    return { ...upright, theta: sway + Math.sin(s.elapsed * 17) * 0.018 * lean };
  }
  const p = s.progress, ease = p * p;
  if (fall === 'crumble') {
    const shake = Math.sin(s.elapsed * 31) * 0.09 * (1 - p);
    return { ...upright, x: centre.x + shake, y: centre.y - shake, squash: ease };
  }
  if (fall === 'roll') {
    // One long roll that runs out of speed: off the seat and down to the ground first, then its reach.
    const radius = monumentBallRadius(def), seat = centre.half + radius;
    const travel = (seat + monumentReach(def)) * (1 - (1 - p) * (1 - p)), off = Math.min(1, travel / seat);
    return { ...upright, x: centre.x + s.dx * travel, y: centre.y + s.dy * travel, z: top * (1 - off * off), spin: travel / radius };
  }
  const slide = (centre.half + 0.6) * Math.min(1, p * 1.6);
  return {
    ...upright,
    x: centre.x + s.dx * slide,
    y: centre.y + s.dy * slide,
    z: Math.max(0.1, top * (1 - ease)),
    theta: 0.07 + (Math.PI / 2 - 0.07) * ease,
  };
}

export function stepMonument(b: Building, dt: number, result: StructureStepResult, particles: ParticlePool, events: WorldEvent[]): void {
  const s = b.monument!, def = s.definition;
  if (s.phase === 'gone') return;
  if (s.phase === 'standing') {
    const { support, lost } = weakestStorey(b);
    s.support = support;
    if (support < def.minimumSupport) warn(b, lost, events);
    return;
  }
  s.elapsed += dt;
  b.visualRevision++;
  b.structureDirty = true;
  if (s.phase === 'chain') {
    stepSpan(b, dt, particles, events);
    return;
  }
  if (s.phase === 'warning') {
    if (s.elapsed < def.warningDuration) return;
    s.phase = 'falling';
    s.elapsed = 0;
    const pose = monumentPose(b);
    events.push({ kind: 'snap', x: pose.x, y: pose.y, z: pose.z, mag: 1.8, material: 'metal' });
    return;
  }
  s.progress = Math.min(1, s.elapsed / def.fallDuration);
  if (monumentFall(def) === 'roll') roll(b, result, particles);
  if (s.progress < 1) return;
  if (monumentFall(def) === 'topple') land(b, result, particles, events);
  else breakUp(b, result, particles, events);
}

/** Start the span's chain once the figure is down: the landing and the first stretch of deck go at once. */
function releaseSpan(b: Building, result: StructureStepResult, events: WorldEvent[]): void {
  const s = b.monument!, def = s.definition, centre = plinthCentre(b);
  s.phase = 'chain';
  s.elapsed = 0;
  const west = spanPoint(def, -SPAN_LANDING), foot = spanPoint(def, 0);
  // The landing comes down on the bank: anything under it is struck.
  result.monumentImpacts.push({ building: b, x0: centre.x + west.x, y0: centre.y + west.y, x1: centre.x + foot.x, y1: centre.y + foot.y, radius: 1.4 });
  events.push({ kind: 'snap', x: centre.x, y: centre.y + foot.y, z: 1, mag: 1.6, material: 'metal' });
}

/** Each pier goes under in its turn, with a splash and a jolt, and the chain ends when the last has gone. */
function stepSpan(b: Building, dt: number, particles: ParticlePool, events: WorldEvent[]): void {
  const s = b.monument!, def = s.definition, span = def.span!, centre = plinthCentre(b);
  span.piers.forEach((t, k) => {
    const due = (k + 1) * span.interval;
    if (s.elapsed < due || s.elapsed - dt >= due) return;
    const at = spanPoint(def, t), x = centre.x + at.x, y = centre.y + at.y;
    particles.radialDust(x, y, 1.6, 10);
    events.push({ kind: 'collapse', x, y, z: 0, mag: k === span.mast ? 1.8 : 1.2 });
    events.push({ kind: 'snap', x, y, z: 0, mag: 1.4, material: 'metal' });
  });
  if (s.elapsed >= spanDuration(span)) s.phase = 'gone';
}

/** A rolling figure sweeps the ground between where it was and where it is, once it is down off the plinth. */
function roll(b: Building, result: StructureStepResult, particles: ParticlePool): void {
  const s = b.monument!, pose = monumentPose(b), radius = monumentBallRadius(s.definition);
  const fromX = s.rollX ?? pose.x, fromY = s.rollY ?? pose.y;
  s.rollX = pose.x;
  s.rollY = pose.y;
  if (pose.z > 0) return;
  result.monumentImpacts.push({ building: b, x0: fromX, y0: fromY, x1: pose.x, y1: pose.y, radius, rolling: true });
  if (Math.hypot(pose.x - fromX, pose.y - fromY) > 0.02) particles.radialDust(pose.x, pose.y, radius * 0.6, 2);
}

/** A crumbled or burst figure comes apart where it is: plates thrown in a ring, and a round strike. */
function breakUp(b: Building, result: StructureStepResult, particles: ParticlePool, events: WorldEvent[]): void {
  const s = b.monument!, def = s.definition, pose = monumentPose(b);
  s.phase = 'gone';
  const rolled = monumentFall(def) === 'roll';
  // A crumbled figure lies around its plinth; a burst ball covers its own shadow.
  const inner = rolled ? 0 : plinthCentre(b).half, spread = inner + def.height * (rolled ? 0.3 : 0.4);
  for (let i = 0; i < PIECES; i++) {
    const angle = i * 2.399963229728653, r = inner + (spread - inner) * Math.sqrt((i + 0.5) / PIECES);
    const ux = Math.cos(angle), uy = Math.sin(angle), x = pose.x + ux * r, y = pose.y + uy * r;
    const size = Math.max(0.8, def.height * (0.16 - 0.06 * (i / PIECES)));
    result.rubbleSpawns.push({
      x, y, dx: ux, dy: uy,
      material: 'metal', floor: 0, cellSize: b.cellSize, tint: def.color,
      source: 'roof', panelW: size * 1.4, panelD: size, heading: angle,
    });
    particles.radialDust(x, y, size + 0.6, 6);
  }
  events.push({ kind: 'collapse', x: pose.x, y: pose.y, z: 0, mag: 2.4 });
  events.push({ kind: 'snap', x: pose.x, y: pose.y, z: 0, mag: 2.2, material: 'metal' });
  result.cash += def.bonus;
  events.push({ kind: 'cash', x: pose.x, y: pose.y, z: 2, mag: 2.6, cash: def.bonus });
  result.monumentImpacts.push({ building: b, x0: pose.x, y0: pose.y, x1: pose.x, y1: pose.y, radius: spread + 0.8 });
}

/** Too little left underneath: lean toward the side that was eaten away. */
function warn(b: Building, lost: MonumentState['columns'], events: WorldEvent[]): void {
  const s = b.monument!, centre = plinthCentre(b);
  s.phase = 'warning';
  s.elapsed = 0;
  let dx = 0, dy = 0;
  for (const column of lost) {
    dx += b.x + (column.gx + 0.5) * b.cellSize - centre.x;
    dy += b.y + (column.gy + 0.5) * b.cellSize - centre.y;
  }
  const length = Math.hypot(dx, dy);
  s.dx = length > 1e-6 ? dx / length : 0;
  s.dy = length > 1e-6 ? dy / length : 1;
  events.push({ kind: 'snap', x: centre.x, y: centre.y, z: b.floors * FLOOR_Z, mag: 1.2, material: 'metal' });
}

const PIECES = 14;
/** A toppled figure's width at its foot, in world units. */
export const monumentGirth = (def: MonumentDef): number => def.height * (def.girth ?? 0.2);
/** Plates a toppled figure breaks into: one every couple of units along it, within limits. */
const topplePieces = (def: MonumentDef): number => Math.min(24, Math.max(PIECES, Math.round(def.height / 2.2)));

/** The statue hits the ground along its length and breaks into copper plate. */
function land(b: Building, result: StructureStepResult, particles: ParticlePool, events: WorldEvent[]): void {
  const s = b.monument!, def = s.definition, pose = monumentPose(b);
  s.phase = 'gone';
  if (def.span) releaseSpan(b, result, events);
  const reach = s.shell?.reach ?? def.height;
  if (s.shell) {
    const seat = monumentSeat(b);
    pose.x = seat.x + s.dx * s.shell.pivot;
    pose.y = seat.y + s.dy * s.shell.pivot;
  }
  const tipX = pose.x + s.dx * reach, tipY = pose.y + s.dy * reach;
  const pieces = s.shell ? 0 : topplePieces(def), foot = monumentGirth(def);
  for (let i = 0; i < pieces; i++) {
    const t = (i + 0.5) / pieces;
    // Robe plates low on the figure are the widest; the arm and torch break small.
    const girth = foot * (1 - 0.55 * t);
    const side = i % 2 ? 1 : -1;
    const x = pose.x + s.dx * def.height * t - s.dy * side * girth * 0.35;
    const y = pose.y + s.dy * def.height * t + s.dx * side * girth * 0.35;
    result.rubbleSpawns.push({
      x, y, dx: s.dx * 0.6 - s.dy * side, dy: s.dy * 0.6 + s.dx * side,
      material: def.figure === 'obelisk' ? 'concrete' : 'metal', floor: 0, cellSize: b.cellSize, tint: def.color,
      source: def.figure === 'obelisk' ? 'wall' : 'roof', panelW: Math.max(0.9, girth * 1.5), panelD: Math.max(0.7, girth * 1.05), heading: Math.atan2(s.dy, s.dx) + (i * 2.4) % Math.PI,
      // A bridge mast that falls across the river goes into it.
      sinks: !!def.span,
    });
    particles.radialDust(x, y, girth + 0.6, 6);
  }
  events.push({ kind: 'collapse', x: (pose.x + tipX) / 2, y: (pose.y + tipY) / 2, z: 0, mag: 2.4 });
  events.push({ kind: 'snap', x: tipX, y: tipY, z: 0, mag: 2.2, material: 'metal' });
  result.cash += def.bonus;
  events.push({ kind: 'cash', x: (pose.x + tipX) / 2, y: (pose.y + tipY) / 2, z: 2, mag: 2.6, cash: def.bonus });
  result.monumentImpacts.push({ building: b, x0: pose.x, y0: pose.y, x1: tipX, y1: tipY, radius: s.shell?.radius ?? (foot * 0.8 + 0.8), crush: def.crush });
}
