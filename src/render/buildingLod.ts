import type { Graphics } from "pixi.js";
import type { Building } from "../structure/types";
import type { DebugView } from "../debug/view";

export type BuildingLod = "near" | "street" | "overview";

export function debugViewSignature(view: DebugView): string {
  return [
    view.walls ? 1 : 0,
    view.roofs ? 1 : 0,
    view.floors ? 1 : 0,
    view.contents ? 1 : 0,
    view.details ? 1 : 0,
    view.gear ? 1 : 0,
    view.reveal ? 1 : 0,
    view.overview ? 1 : 0,
    view.maxFloor,
  ].join("");
}

/** A shallow reversal must not invalidate a whole scene. On zoom-in, detail
 * always catches up at the original street threshold. This only selects art,
 * never the camera position, simulation or input. */
export function detailZoom(zoom: number, previous: number, openingZoom?: number): number {
  // While the victory camera widens, hold the art chosen on the opening frame.
  // A change of distance band can erase an entire facade in one frame.
  if (openingZoom !== undefined) return openingZoom;
  return Math.max(zoom, Math.min(previous, zoom + .03));
}

/** Keep an already prepared street facade through a short zoom reversal.
 * The timer only ever adds detail. Idle, dropped frames and full overviews
 * still converge to the original per-building distance bands. */
export function facadeZoom(detail: number, previous: number, dt: number): number {
  if (detail >= .55) return .67;
  return Math.max(detail, previous - Math.max(0, dt) * .12);
}

/** Spread distant changes across the overview band, keeping every building
 * at least as detailed as it was before. The same lot and shadow switch together. */
export function distantBuilding(zoom: number, id: number): boolean {
  return zoom < .55 - (Math.abs(id * 13) % 17) * .004;
}

export function buildingLod(near: boolean, overview: boolean, zoom = 1): BuildingLod {
  if (near) return "near";
  if (overview || zoom < 0.55) return "overview";
  return "street";
}

export function buildingDamaged(building: Building): boolean {
  if (building.coreCollapse && building.coreCollapse.phase !== "standing") return true;
  if (building.cells.some((cell) => cell.state === "falling" || cell.state === "breached" || cell.state === "gone" || cell.cladding?.hp === 0)) {
    return true;
  }
  return building.roofs.some((roof) => roof.state !== "intact");
}

export function buildingNeedsInterior(building: Building, view: DebugView, lod: BuildingLod): boolean {
  if (building.openDecks || building.canopy) return true;
  if (building.construction.skin === "glass") return true;
  if (view.reveal || !view.roofs || !view.walls || view.maxFloor < building.floors - 1) return true;
  if (lod === "near" || buildingDamaged(building)) return true;
  return false;
}

export function buildingNeedsDetails(view: DebugView, lod: BuildingLod): boolean {
  return !!view.details && lod !== "overview";
}

/**
 * Motion the structure step advances without a visualRevision bump: falling cells,
 * sagging or falling roofs, and dropping deck slabs. A wreck holding still between
 * revisions (a core tower in its warning phase, a settled breach) can stay cached.
 */
export function buildingAnimating(building: Building): boolean {
  if (building.cells.some((cell) => cell.state === "falling")) return true;
  if (building.roofs.some((roof) => roof.state !== "gone" && (roof.state !== "intact" || roof.sag > 0))) return true;
  return building.floorTiles.some((tile) => tile.state === "falling");
}

export function buildingIsLive(lod: BuildingLod, animating: boolean): boolean {
  return lod === "near" || animating;
}

export interface ChunkCommand {
  chunk?: string;
  key?: string;
  version?: string | number;
  /** Moves through painter order frame to frame (debris, traffic, particles, dropping floors). */
  mobile?: boolean;
  retain?: boolean;
  depth: number;
  run: (g: Graphics) => void;
}

/** Longest merged run of one versioned chunk, so a split never repaints more than this. */
export const CHUNK_SEGMENT = 24;

/** Frames a run stays split after a mover last crossed it, so steady traffic does not flip it. */
export const SPLIT_HOLD_FRAMES = 120;

/** Runs a mover has crossed recently, by run key, with the frame of the last crossing. */
export class ChunkSplitMemory {
  frame = 0;
  // One run per immutable cached head. Dropping a command releases its run.
  readonly merged = new WeakMap<ChunkCommand, { members: ChunkCommand[]; draw: ChunkCommand }>();
  readonly lastSplit = new Map<string, number>();
  next(): void {
    this.frame++;
    if (this.frame % SPLIT_HOLD_FRAMES !== 0) return;
    for (const [key, at] of this.lastSplit) if (this.frame - at >= SPLIT_HOLD_FRAMES) this.lastSplit.delete(key);
  }
}

/**
 * Merge same-chunk commands after painter sort. Order inside a run stays intact.
 * Versioned runs are found among the stationary commands only, so their boundaries do not move
 * when traffic or particles do. A run with nothing mobile drawn inside it becomes one command
 * keyed on its end members; a run something mobile is drawn inside falls back to its members'
 * own keys, so the mover costs one repaint entering and one leaving rather than one per frame.
 * With `memory`, a crossed run stays split for SPLIT_HOLD_FRAMES so traffic does not flip it.
 * Unversioned runs repaint every frame anyway, so they key on their ordinal within the chunk
 * and reuse the same Graphics frame to frame.
 */
export function coalesceStaticChunks<T extends ChunkCommand>(cmds: readonly T[], memory?: ChunkSplitMemory): T[] {
  const out: T[] = [];
  const ordinals = new Map<string, number>();
  const members = new Map<string, number>();
  let i = 0, scanned = -1;
  while (i < cmds.length) {
    const head = cmds[i]!;
    if (!head.chunk || head.mobile || head.version === undefined || i <= scanned) {
      if (head.chunk && head.version === undefined) i = emitUnversionedRun(cmds, i, out, ordinals);
      else out.push(cmds[i++]!);
      continue;
    }
    // Scan each stationary span once. An intervening mover can split the
    // span, but never shifts the segment boundary for the following run.
    const n = members.get(head.chunk) ?? 0;
    const room = CHUNK_SEGMENT - n % CHUNK_SEGMENT;
    let count = 1;
    scanned = i;
    for (let j = i + 1; j < cmds.length && count < room; j++) {
      const next = cmds[j]!;
      if (next.mobile) continue;
      if (next.chunk !== head.chunk || next.version === undefined) break;
      scanned = j;
      count++;
    }
    members.set(head.chunk, n + count);
    i = emitVersionedRun(cmds, i, scanned, count, out, memory);
  }
  return out;
}

/**
 * A mobile object can split a group and a camera edge can replace a middle
 * member without moving either end. The ends identify the reusable Graphics,
 * while every member and its baked paint determine whether to repaint it.
 * Most members share the same building version, stored only once here.
 */
export function chunkVersion(run: readonly ChunkCommand[]): string {
  const base = run[0]!.version;
  let version = String(base);
  for (const cmd of run) {
    version += "|" + (cmd.key ?? cmd.depth);
    if (cmd.version !== base) version += "=" + cmd.version;
  }
  return version;
}

function mergeRuns(run: readonly ChunkCommand[]): (g: Graphics) => void {
  return run.length === 1 ? run[0]!.run : (g: Graphics) => {
    for (const cmd of run) cmd.run(g);
  };
}

/** At a run's first member, emit the whole run as one command unless a mover holds it split. */
function emitVersionedRun<T extends ChunkCommand>(cmds: readonly T[], i: number, end: number, count: number, out: T[], memory?: ChunkSplitMemory): number {
  const head = cmds[i]!;
  if (count > 1) {
    const last = cmds[end]!;
    const previous = head.retain && memory?.merged.get(head);
    const sameEnds = previous && previous.members.length === count && previous.members[count - 1] === last;
    const key = sameEnds ? previous.draw.key! : `chunk:${head.chunk}:${head.key ?? head.depth}:${last.key ?? last.depth}:${count}`;
    const crossed = end - i + 1 !== count;
    if (crossed) memory?.lastSplit.set(key, memory.frame);
    const held = memory ? memory.frame - (memory.lastSplit.get(key) ?? -Infinity) < SPLIT_HOLD_FRAMES : crossed;
    if (!held) {
      if (sameEnds && previous.members.every((member, n) => member === cmds[i + n])) {
        out.push(previous.draw as T);
        return end + 1;
      }
      const members = cmds.slice(i, end + 1);
      const draw = { ...head, key, retain: members.every(cmd => cmd.retain), version: chunkVersion(members), run: mergeRuns(members) };
      if (draw.retain) memory?.merged.set(head, { members, draw });
      out.push(draw);
      return end + 1;
    }
  }
  out.push(head);
  return i + 1;
}

/** Adjacent unversioned commands of one chunk share a Graphics keyed by their ordinal. */
function emitUnversionedRun<T extends ChunkCommand>(cmds: readonly T[], i: number, out: T[], ordinals: Map<string, number>): number {
  const head = cmds[i]!;
  const chunk = head.chunk!;
  let j = i + 1;
  while (j < cmds.length && cmds[j]!.chunk === chunk && cmds[j]!.version === undefined) j++;
  const n = ordinals.get(chunk) ?? 0;
  ordinals.set(chunk, n + 1);
  out.push({ ...head, key: `${chunk}:${n}`, run: mergeRuns(cmds.slice(i, j)) });
  return j;
}

// A falling roof paints both sides of a slab plus its truss. Ease those
// layers out together, with a very small last step into the ground debris.
export function landingOpacity(progress: number): number {
  const t = Math.max(0, Math.min(1, (1 - progress) / .32));
  const eased = t*t*(3 - 2*t);
  return eased * eased;
}
