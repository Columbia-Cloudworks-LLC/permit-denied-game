import { DOZER, FLOOR_Z, ISO_H, ISO_Z } from "../game/constants";
import type { Building } from "../structure/types";
import { depthKey, type ScreenAabb, screenBoundsOf, worldBoundsToScreen, worldToScreen } from "../world/iso";
import type { WallSpan } from "./buildingSurfaces";

export const WALL_OCCLUDE_ALPHA = 0.38;
/** World distance from the dozer to a camera-facing wall plane. */
export const WALL_OCCLUDE_NEAR = 2.55;
/** Extra reach past the wall segment so a blade or corner still counts. */
const WALL_OCCLUDE_ALONG_PAD = 0.9;
const PLANE_IN_FRONT = 0.16;
const SCREEN_PAD = 8;
const DOZER_Z1 = 1.48;

export interface OccludeDozer {
  bladeWidthMul?: number;
  elev?: number;
  x: number;
  y: number;
  heading: number;
}

/** Intersect a local viewing corridor with each upper story. The ray
 * advances southeast with height in this isometric projection. */
export function cutawayFade(d: OccludeDozer, b: Building, x: number, y: number, w: number, h: number, z: number, top: number): number {
  const normal = objectOcclusionFade(d, x, y, w, h, z, top);
  const base = d.elev ?? 0;
  if (z < base + 1.5 || d.x < b.x - .6 || d.y < b.y - .6 ||
      d.x > b.x + b.w * b.cellSize + .6 || d.y > b.y + b.d * b.cellSize + .6) return normal;
  const slope = ISO_Z / (2 * ISO_H);
  const entry = Math.max(x - d.x - 2, y - d.y - 2, (z - base - 1.5) * slope);
  const exit = Math.min(x + w - d.x + 2, y + h - d.y + 2, (top - base) * slope);
  return entry <= exit ? .035 : normal;
}

/** Local projected overlap, shared by roofs, slabs, partitions and tall contents. Pure rendering query. */
export function objectOcclusionFade(d: OccludeDozer, x: number, y: number, w: number, h: number, z: number, top: number): number {
  if (top < .65) return 1;
  const dx = Math.max(x - d.x, 0, d.x - x - w);
  const dy = Math.max(y - d.y, 0, d.y - y - h);
  if (dx * dx + dy * dy > 25) return 1;
  if (z < .7 && x + w + y + h < d.x + d.y) return 1;
  return aabbOverlap(worldBoundsToScreen(x, y, w, h, z, top), dozerScreenAabb(d), 12) ? .14 : 1;
}

/**
 * True when a piece is drawn in front of the dozer and covers it on screen.
 * Unlike fade, this has no world-distance cap — a mid-rise roof can hide the
 * vehicle from the street even when the fade radius does not reach it.
 */
export function pieceHidesDozer(d: OccludeDozer, x: number, y: number, w: number, h: number, z: number, top: number): boolean {
  if (top < .65) return false;
  if (depthKey(x + w, y + h, z) <= depthKey(d.x, d.y, (d.elev ?? 0) + 0.4)) return false;
  return aabbOverlap(worldBoundsToScreen(x, y, w, h, z, top), dozerScreenAabb(d), 12);
}

function standingHeight(b: Building): number {
  let top = 0;
  for (const cell of b.cells) {
    if (cell.state === "gone" || cell.state === "falling") continue;
    top = Math.max(top, (cell.floor + 1) * FLOOR_Z);
  }
  for (const roof of b.roofs) {
    if (roof.state === "gone") continue;
    top = Math.max(top, (roof.floor + 1) * FLOOR_Z);
  }
  return top;
}

function screenCenterIn(d: OccludeDozer, x: number, y: number, w: number, h: number, z: number, top: number): boolean {
  const box = worldBoundsToScreen(x, y, w, h, z, top);
  const p = worldToScreen(d.x, d.y, (d.elev ?? 0) + 0.55);
  return p.x >= box.minX - 6 && p.x <= box.maxX + 6 && p.y >= box.minY - 6 && p.y <= box.maxY + 6;
}

/** A tower southeast of an intersection can obscure the driver even when
 * neither frontage is on their street. Intersect the projected sight line
 * with the building envelope, using the player's pad-relative elevation. */
export function skylineHidesDozer(d: OccludeDozer, b: Building): boolean {
  if (b.fullyDown) return false;
  const entry = Math.max(b.x - d.x, b.y - d.y, 0);
  const exit = Math.min(b.x + b.w*b.cellSize - d.x, b.y + b.d*b.cellSize - d.y);
  if (exit < entry) return false;
  const rise = 2 * ISO_H / ISO_Z, base = (d.elev ?? 0) + .55;
  if (base + exit * rise < 0 || base + entry * rise > b.floors * FLOOR_Z) return false;
  return base + entry * rise <= standingHeight(b);
}

/** Anticipate a street occlusion at the blade, but a blade embedded in
 * the near facade must not make the entire building transparent. Local
 * wall cutaways handle that contact while the driver is still in front. */
export function skylineBlocksDriver(d: OccludeDozer, b: Building): boolean {
  if (skylineHidesDozer(d, b)) return true;
  const x = d.x + Math.cos(d.heading) * 2, y = d.y + Math.sin(d.heading) * 2;
  // Only a point beyond the north or west side can be behind this tower.
  return (x < b.x || y < b.y) && skylineHidesDozer({ ...d, x, y }, b);
}

/** South and east faces are the camera-facing walls that can cover a street dozer. */
export function buildingHidesDozer(d: OccludeDozer, b: Building): boolean {
  const bw = b.w * b.cellSize;
  const bd = b.d * b.cellSize;
  const southY = b.y + bd;
  const eastX = b.x + bw;
  const along = 1.1;
  // Most buildings have neither face in the dozer's path. Reject them before scanning their cells.
  if ((d.x < b.x - along || d.x > eastX + along) && (d.y < b.y - along || d.y > southY + along)) return false;
  const top = standingHeight(b);
  if (top < .65) return false;
  const south = d.y < southY - 0.2
    && d.x >= b.x - along
    && d.x <= eastX + along
    && pieceHidesDozer(d, b.x, southY - 0.1, bw, 0.2, 0, top)
    && screenCenterIn(d, b.x, southY - 0.1, bw, 0.2, 0, top);
  const east = d.x < eastX - 0.2
    && d.y >= b.y - along
    && d.y <= southY + along
    && pieceHidesDozer(d, eastX - 0.1, b.y, 0.2, bd, 0, top)
    && screenCenterIn(d, eastX - 0.1, b.y, 0.2, bd, 0, top);
  return south || east;
}

/** Only touched visible objects remain cached. No simulation state is stored or mutated. */
/** Under the 1/1000 rounding fade versions already use, so snapping never shows. */
const SETTLED_FADE = 1e-3;

export class VisibilityFades {
  private values = new Map<string, number>();
  private touched = new Set<string>();
  begin(): void { this.touched.clear(); }
  /** Eases toward `target` and lands on it exactly once within a thousandth, so callers can tell a settled fade. */
  sample(key: string, target: number, dt: number): number {
    const previous = this.values.get(key);
    if (previous === undefined && target === 1) return 1;
    const old = previous ?? 1;
    const eased = old + (target - old) * (1 - Math.exp(-12 * Math.min(.1, dt)));
    const value = Math.abs(target - eased) < SETTLED_FADE ? target : eased;
    if (value === 1) this.values.delete(key);
    else {
      this.touched.add(key);
      this.values.set(key, value);
    }
    return value;
  }
  /** Holds fades a cached draw reused this frame without sampling them. */
  keep(keys: Iterable<string>): void { for (const key of keys) this.touched.add(key); }
  end(): void { for (const key of this.values.keys()) if (!this.touched.has(key)) this.values.delete(key); }
}

function aabbOverlap(a: ScreenAabb, b: ScreenAabb, pad: number): boolean {
  return a.minX <= b.maxX + pad && a.maxX >= b.minX - pad && a.minY <= b.maxY + pad && a.maxY >= b.minY - pad;
}

// A near tower can test hundreds of pieces against exactly the same pose.
// Key on values too because the simulation updates its dozer in place.
const projections = new WeakMap<OccludeDozer, OccludeDozer & { bounds: ScreenAabb }>();
function dozerScreenAabb(d: OccludeDozer): ScreenAabb {
  const cached = projections.get(d);
  if (cached && cached.x === d.x && cached.y === d.y && cached.heading === d.heading && cached.elev === d.elev && cached.bladeWidthMul === d.bladeWidthMul) return cached.bounds;
  const fx = Math.cos(d.heading);
  const fy = Math.sin(d.heading);
  const hl = DOZER.length * 0.5;
  const hw = DOZER.width * 0.5;
  const pts: [number, number, number][] = [];
  for (const along of [-hl, hl]) {
    for (const across of [-hw, hw]) {
      pts.push([d.x + fx * along - fy * across, d.y + fy * along + fx * across, 0]);
      pts.push([d.x + fx * along - fy * across, d.y + fy * along + fx * across, DOZER_Z1]);
    }
  }
  const reach = DOZER.bladeReach + DOZER.bladeDepth;
  const half = DOZER.bladeHalf * (d.bladeWidthMul ?? 1);
  for (const across of [-half, half]) {
    pts.push([d.x + fx * reach - fy * across, d.y + fy * reach + fx * across, 0]);
    pts.push([d.x + fx * reach - fy * across, d.y + fy * reach + fx * across, 0.7]);
  }
  if (d.elev) for (const p of pts) p[2] += d.elev;
  const bounds = screenBoundsOf(pts);
  projections.set(d, { x: d.x, y: d.y, heading: d.heading, elev: d.elev, bladeWidthMul: d.bladeWidthMul, bounds });
  return bounds;
}

/** Fade a single south/east cell face if it sits in front of the dozer and covers it. */
export function wallCellOcclusionFade(
  b: Building,
  dir: "south" | "east",
  gx: number,
  gy: number,
  floor: number,
  dozer: OccludeDozer,
): number {
  const cs = b.cellSize;
  const z0 = floor * FLOOR_Z;
  const z1 = z0 + FLOOR_Z;
  let planeDist: number;
  let alongHit: boolean;
  let aabb: ScreenAabb;
  if (dir === "south") {
    const x0 = b.x + gx * cs;
    const x1 = x0 + cs;
    const yPlane = b.y + (gy + 1) * cs;
    planeDist = yPlane - dozer.y;
    alongHit = dozer.x >= x0 - WALL_OCCLUDE_ALONG_PAD && dozer.x <= x1 + WALL_OCCLUDE_ALONG_PAD;
    aabb = worldBoundsToScreen(x0, yPlane - 0.04, cs, 0.08, z0, z1);
  } else {
    const xPlane = b.x + (gx + 1) * cs;
    const y0 = b.y + gy * cs;
    const y1 = y0 + cs;
    planeDist = xPlane - dozer.x;
    alongHit = dozer.y >= y0 - WALL_OCCLUDE_ALONG_PAD && dozer.y <= y1 + WALL_OCCLUDE_ALONG_PAD;
    aabb = worldBoundsToScreen(xPlane - 0.04, y0, 0.08, cs, z0, z1);
  }
  if (planeDist < PLANE_IN_FRONT || planeDist > WALL_OCCLUDE_NEAR) return 1;
  if (!alongHit) return 1;
  if (!aabbOverlap(aabb, dozerScreenAabb(dozer), SCREEN_PAD)) return 1;
  return WALL_OCCLUDE_ALPHA;
}

function sliceWallSpan(span: WallSpan, a: number, b: number, depth: number): WallSpan {
  if (span.dir === "south") return { ...span, gx0: a, gx1: b, depth };
  return { ...span, gy0: a, gy1: b, depth };
}

function wallWithinReach(b: Building, span: WallSpan, dozer: OccludeDozer): boolean {
  const south = span.dir === "south";
  const along0 = south ? span.gx0 : span.gy0;
  const along1 = south ? span.gx1 : span.gy1;
  // The plane is shared by the entire run. Reject it before projecting
  // each cell, preserving the live midpoint depth even for a whole wall.
  const dist = south ? b.y + (span.gy0 + 1) * b.cellSize - dozer.y
    : b.x + (span.gx0 + 1) * b.cellSize - dozer.x;
  const pos = south ? dozer.x : dozer.y, origin = south ? b.x : b.y;
  return dist >= PLANE_IN_FRONT && dist <= WALL_OCCLUDE_NEAR &&
    pos >= origin + along0 * b.cellSize - WALL_OCCLUDE_ALONG_PAD &&
    pos <= origin + along1 * b.cellSize + b.cellSize + WALL_OCCLUDE_ALONG_PAD;
}

/** Same eligibility as the normal split, without allocating runs. */
export function wallCanFade(b: Building, span: WallSpan, d: OccludeDozer): boolean {
  if (!wallWithinReach(b, span, d)) return false;
  const south = span.dir === "south";
  const end = south ? span.gx1 : span.gy1;
  for (let i=south ? span.gx0 : span.gy0; i<=end; i++) {
    if (wallCellOcclusionFade(b, span.dir, south ? i : span.gx0, south ? span.gy0 : i, span.floor, d) !== 1) return true;
  }
  return false;
}

/** Consecutive same-fade cells so a merged facade only ghosts the blocking run. */
export function wallSpanFadeRuns(
  b: Building,
  span: WallSpan,
  dozer: OccludeDozer,
): { span: WallSpan; fade: number }[] {
  const south = span.dir === "south";
  const along0 = south ? span.gx0 : span.gy0;
  const along1 = south ? span.gx1 : span.gy1;
  if (!wallWithinReach(b, span, dozer))
    return [{ span: wallRun(b, span, along0, along1), fade: 1 }];
  const fadeAt = (i: number) => i > along1 ? Number.NaN
    : wallCellOcclusionFade(b, span.dir, south ? i : span.gx0, south ? span.gy0 : i, span.floor, dozer);
  const runs: { span: WallSpan; fade: number }[] = [];
  let run0 = along0;
  let runFade = fadeAt(along0);
  for (let i = along0 + 1; i <= along1 + 1; i++) {
    const fade = fadeAt(i);
    if (fade === runFade) continue;
    runs.push({ span: wallRun(b, span, run0, i - 1), fade: runFade });
    run0 = i;
    runFade = fade;
  }
  return runs;
}

/** Cells a..b of a wall span as their own span, sorted at the run's middle. */
function wallRun(b: Building, span: WallSpan, a: number, end: number): WallSpan {
  const south = span.dir === "south";
  const gx0 = south ? a : span.gx0;
  const gx1 = south ? end : span.gx0;
  const gy0 = south ? span.gy0 : a;
  const gy1 = south ? span.gy0 : end;
  const depth = depthKey(
    b.x + (span.dir === "east" ? gx0 + 1 : (gx0 + gx1 + 1) * 0.5) * b.cellSize,
    b.y + (south ? gy0 + 1 : (gy0 + gy1 + 1) * 0.5) * b.cellSize,
    span.floor * FLOOR_Z,
  );
  return sliceWallSpan(span, a, end, depth);
}
