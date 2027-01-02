import { utilities } from "./utilities/registry";
import { farms } from "./farms/registry";
import { interiorFloorCoverage } from "../structure/interior";
import type { Graphics } from "pixi.js";
import type { DebugView } from "../debug/view";
import { FLOOR_Z } from "../game/constants";
import { orientedRect } from "../game/math";
import { tankPose } from "../structure/elevatedTank";
import { monumentPose } from "../structure/monument";
import { displacedRoofVerts } from "../structure/roof";
import { rooftopPose } from "../structure/rooftop";
import { siloPose } from "../structure/silos";
import { cellWorldBox, type Building } from "../structure/types";
import { landingOpacity } from "./buildingLod";
import { flatRoofDecks } from "./buildingSurfaces";
import { rooftopHeight, rooftopVisibleAt } from "./rooftopDraw";
import { daylight } from "./lighting";
import { cast, contact, outline, penumbra, project, spreadSweep, sweep, type Rect } from "./shadowGeometry";

interface Column extends Rect { lo: number; hi: number; exposure?: number }

/** Merge vertically contiguous floors, retaining gaps, setbacks and missing bays.
 * No physics flags are consumed. Core floors are already rectangular shells. */
export function shadowColumns(b: Building, maxFloor: number, drop = b.coreCollapse?.drop ?? 0): Column[] {
  const columns: Column[] = [];
  const below = new Map<number, Column>();
  const cs = b.cellSize;
  const add = (key: number, rect: Rect, lo: number, hi: number) => {
    if (hi <= 0) return;
    const prev = below.get(key);
    if (prev && prev.hi === lo && prev.x === rect.x && prev.y === rect.y && prev.w === rect.w && prev.d === rect.d) {
      prev.hi = hi;
    } else {
      const col = { ...rect, lo: Math.max(0, lo), hi };
      columns.push(col);
      below.set(key, col);
    }
  };
  const core = b.coreCollapse;
  if (core?.phase === "settled") return [];
  if (core?.phase === "falling") {
    for (const f of core.floors) if (f.floor <= maxFloor) {
      add(f.y * b.w + f.x, { x: b.x + f.x * cs, y: b.y + f.y * cs, w: f.w * cs, d: f.d * cs },
        f.floor * FLOOR_Z - drop, (f.floor + 1) * FLOOR_Z - drop);
    }
    // A nearly buried storey still spans its entire footprint. Fade
    // both its cast shadow and the contact patch as its height tends
    // to zero so settlement doesn't flash the whole lot at once.
    for (const col of columns) {
      const u = Math.min(1, col.hi / FLOOR_Z);
      col.exposure = u * u * (3 - 2 * u);
    }
    return columns;
  }
  for (const c of b.cells) {
    if (c.floor > maxFloor || c.state === "gone" || c.silo) continue;
    const box = cellWorldBox(b, c);
    if (c.state === "falling") {
      const t = c.fallT, lo = Math.max(.08, c.floor * FLOOR_Z * (1 - t));
      columns.push({ x: box.x + c.fallDx * t, y: box.y + c.fallDy * t, w: box.w + t * .5, d: box.d + t * .35,
        exposure: b.victoryReplay || b.crownMotion ? Math.min(1, (1-t)*6) : undefined,
        lo, hi: lo + FLOOR_Z * (c.role === "column" ? 1 : .8) * (1 - t * .85) });
    } else {
      add(c.gy * b.w + c.gx, box, c.floor * FLOOR_Z, (c.floor + 1) * FLOOR_Z);
    }
  }
  return columns;
}

/** Merge straight runs on a floor so a long foundation gets continuous contact. */
export function mergeColumns(columns: Column[]): Column[] {
  columns.sort((a,b) => a.lo - b.lo || a.hi - b.hi || a.y - b.y || a.x - b.x);
  const out: Column[] = [];
  for (const c of columns) {
    const prev = out[out.length - 1];
    if (prev && prev.lo === c.lo && prev.hi === c.hi && prev.y === c.y && prev.d === c.d && prev.exposure === c.exposure && Math.abs(prev.x + prev.w - c.x) < .001) {
      prev.w += c.w;
    } else out.push(c);
  }
  // A solid footprint needs just one sweep. Avoid drawing the same light
  // ray once per occupied row of a tall building, particularly at low sun.
  const merged: Column[] = [];
  const last = new Map<number, Column>();
  for (const c of out) {
    const prev = last.get(c.x);
    if (prev && prev.w === c.w && prev.lo === c.lo && prev.hi === c.hi && prev.exposure === c.exposure && Math.abs(prev.y + prev.d - c.y) < .001) {
      prev.d += c.d;
    } else {
      merged.push(c);
      last.set(c.x, c);
    }
  }
  return merged;
}

// A falling stack changes its footprint only at a floor boundary. Cache
// merged runs at that boundary and derive both endpoints from their origins.
const stacks = new WeakMap<Building, {
  floor: number; limit: number; runs: Column[]; heights: number[]; core: Building['coreCollapse'];
}>();
export function fallingColumns(b: Building, maxFloor: number): Column[] {
  const core = b.coreCollapse!, drop = core.drop, floor = Math.floor(drop / FLOOR_Z);
  let stack = stacks.get(b);
  if (!stack || stack.core !== core || stack.floor !== floor || stack.limit !== maxFloor) {
    const base = floor * FLOOR_Z;
    const runs = mergeColumns(shadowColumns(b, maxFloor, base)), heights: number[] = [];
    for (const c of runs) heights.push(c.lo + base, c.hi + base);
    stacks.set(b, stack = { floor, limit: maxFloor, runs, heights, core });
  }
  let i = 0;
  for (const c of stack.runs) {
    c.lo = Math.max(0, stack.heights[i++] - drop);
    c.hi = stack.heights[i++] - drop;
    const u = Math.min(1, c.hi / FLOOR_Z);
    c.exposure = u * u * (3 - 2 * u);
  }
  return stack.runs;
}

// Each cast finishes projecting the plan before the next band starts.
// Keep its input separate from the base sweep and from retained screen art.
const columnSweep = outline(6), band = outline(6);

export const openingCasts = new WeakMap<Building, (g: Graphics, detail: boolean, live: Column[]) => boolean>();

export function drawStructureShade(g: Graphics, b: Building, view: DebugView, detail: boolean, columns: Column[]): void {
  if (b.coreCollapse?.phase === 'falling' && openingCasts.get(b)?.(g,detail,columns)) return;
  const sun = daylight();
  for (const c of columns) {
    const shape = sweep(c.x + c.w / 2, c.y + c.d / 2, c.w, c.d, 0, c.lo, c.hi, 0, 0, columnSweep);
    // A distant gap between separate towers transmits only part of the
    // sun. Feather both long sides as well as the end in the same mask.
    const high = penumbra(c.hi);
    const width = c.hi > 3 && c.hi - c.lo > 1 && (detail || c.hi > 8)
      ? Math.min(.38, c.hi * .009 * (1 + .4 * (1 - sun.direct)) / Math.sin(sun.elevation)) : 0;
    if (high > 0) {
      const low = penumbra(c.lo);
      const tip = Math.max(width, high * sun.slope);
      // Start at the existing short-shadow profile as a falling tower
      // crosses the threshold. Only long projections need a third band.
      cast(g, spreadSweep(shape, low, high, tip, band), .22);
      cast(g, spreadSweep(shape, low * .48, high * .48, tip * .48, band), .44);
      if (high > .15) {
        cast(g, spreadSweep(shape, low * .24, high * .24, tip * .24, band), Math.min(.6, high - .15));
      }
    } else if (width) {
      for (let j = 0; j < 2; j++) {
        const scale = j ? .48 : 1;
        for (let i = 0; i < 3; i++) {
          const p = shape[2+i];
          band[i].x = p.x;
          band[i].y = p.y;
          band[5-i].x = p.x - sun.x * width * scale;
          band[5-i].y = p.y - sun.y * width * scale;
        }
        cast(g, band, j ? .44 : .22);
      }
    }
    cast(g, shape, c.exposure ?? 1);
  }
  if (b.coreCollapse?.phase === "falling") return;
  if (b.openDecks && view.floors) {
    const cs = b.cellSize;
    for (const span of interiorFloorCoverage(b, true).spans) {
      if (!span.floor || span.floor > view.maxFloor) continue;
      const p = project(b.x + (span.gx0 + span.gx1 + 1) * cs / 2,
        b.y + (span.gy0 + span.gy1 + 1) * cs / 2, span.floor * FLOOR_Z + .23);
      cast(g, orientedRect(p.x, p.y, 0, (span.gx1-span.gx0+1)*cs, (span.gy1-span.gy0+1)*cs));
    }
  }
  if (view.walls) drawLandmarkShade(g, b, view.maxFloor);
  if (!view.roofs || !b.roofs.length) return;
  const plan = flatRoofDecks(b);
  for (const d of plan.decks) if (d.floor <= view.maxFloor) {
    const p = project((d.x0 + d.x1) / 2, (d.y0 + d.y1) / 2, d.z);
    cast(g, orientedRect(p.x, p.y, 0, d.x1 - d.x0, d.y1 - d.y0));
  }
  for (const r of plan.loose) if (r.floor <= view.maxFloor && r.state !== "gone") {
    const shade = r.material === "glass" ? .36 : 1;
    const finish = b.victoryReplay && r.state === "falling" ? landingOpacity(r.fallT) : 1;
    cast(g, (utilities?.shadow(b,r) ?? farms?.shadow(b,r) ?? displacedRoofVerts(r)).map(v => project(v.x, v.y, v.z)), shade * finish);
  }
  if (view.gear) for (const f of b.rooftop) {
    if (f.floor > view.maxFloor || f.state !== "mounted" || !rooftopVisibleAt(f.kind, detail)) continue;
    const pose = rooftopPose(b, f);
    if (!pose || pose.riding) continue;
    const { x, y, w, d } = pose.box;
    cast(g, sweep(x + w / 2, y + d / 2, w, d, 0, pose.z, pose.z + rooftopHeight(f.kind)));
  }
}

export function drawFootings(g: Graphics, columns: Column[], strength: number): void {
  for (const c of columns) if (c.lo < 1) {
    contact(g, c.x + c.w / 2, c.y + c.d / 2, c.w, c.d, 0, strength * (1 - c.lo) * 1.13 * (c.exposure ?? 1));
  }
}

function drawLandmarkShade(g: Graphics, b: Building, maxFloor: number): void {
  for (const s of b.silos ?? []) if (s.phase !== "gone") {
    const p = siloPose(b, s);
    cast(g, sweep(p.x, p.y, p.radius * 1.8, p.radius * 1.8, 0, 0, Math.min(p.height, (maxFloor + 1) * FLOOR_Z)));
  }
  if (maxFloor < b.floors - 1) return;
  if (b.elevatedTank && b.elevatedTank.phase !== "gone") {
    const p = tankPose(b);
    cast(g, sweep(p.x, p.y, p.radius * 1.85, p.radius * 1.85, 0, p.z, p.z + p.height));
  }
  if (b.monument && !b.monument.shell && b.monument.phase !== "gone") {
    const p = monumentPose(b);
    const h = p.height * (1 - .88 * p.squash), reach = Math.sin(p.theta) * h;
    const figure = b.monument.definition.figure;
    const width = figure === "sphere" ? h * .65 : figure === "wind-turbine" ? h * .021 : Math.max(.28, h * .16);
    cast(g, sweep(p.x, p.y, width, width, 0, p.z, p.z + h * Math.cos(p.theta), p.dx * reach, p.dy * reach));
  }
}
