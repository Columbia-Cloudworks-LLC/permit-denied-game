import { blockColor } from '../structure/blockPlan';
import { cityArt } from './cityArt';
import { mosqueArt } from "./mosqueRegistry";
import { storeys } from "./storeys";
import { utilities } from "./utilities/registry";
import { farms } from "./farms/registry";
import { estate } from "./estate/registry";
import { civic } from "./civicStyle";
import { civicArt } from "./civicArt";
import { drawHomeWall } from "./homeWalls";
import { elevation } from "./homeStyles";
import { dockColor, dockPiers } from "./industrial";
import { serviceColor } from "./serviceBays";
import { Graphics } from "pixi.js";
import { FLOOR_Z } from "../game/constants";
import { gableEndCaps, gableWallVerts, roofCoverage, shedWallVerts } from "../structure/roof";
import { awningStyled, facadeTrimPlan, southWindowed } from "../structure/facadeTrim";
import { cellWorldBox, impactWear, type Building, type Cell } from "../structure/types";
import type { WallSpan } from "./buildingSurfaces";
import { southFacadeCells } from "./buildingSurfaces";
import { drawFaceWindow, drawIsoBox, drawWorldPoly } from "./drawIso";
import { drawThickBrokenWall } from "./interiorDraw";
import { drawSpanTrim } from "./facadeTrimDraw";
import { hasShopBoard } from './scenery/landmarks';
import { glazing, windowPane } from "./glazing";
import { daylight, topFaceColor } from "./lighting";
import { PAL } from "./palette";
import { wallFinish, wallTone, type WallFinish } from "./wallPaint";
import { crackJitter, drawFaceCracks } from "./wallCracks";
export { drawFaceCracks } from "./wallCracks";

const STORY_H = FLOOR_Z;

/**
 * One merged wall run. `detail` adds the fine layer the overview LOD strips: regional surface
 * patterns and the procedural trim of `facadeTrimPlan`.
 */
export function drawWallSpan(g: Graphics, b: Building, span: WallSpan, alpha: number, detail = false, roofs = true, display?: number): void {
  finishWall(g, b, span, alpha, detail, roofs, display);
  if (!span.floor && span.visual !== 'broken-edge' && b.visualRevision > 1 && !storeys(b)?.openShop) drawBladeMarks(g, b, span, alpha);
}

// Draw over the finish, including door and window paint. The marks stay anchored when a run splits.
function drawBladeMarks(g: Graphics, b: Building, span: WallSpan, alpha: number): void {
  const south = span.dir === 'south', cs = b.cellSize;
  for (let gx = span.gx0; gx <= span.gx1; gx++) for (let gy = span.gy0; gy <= span.gy1; gy++) {
    const c = b.grid[0][gx][gy];
    if (cityArt?.courtSpall(g, b, c, south, alpha)) continue;
    const wear = impactWear(c.hp, c.maxHp);
    if (!wear || c.silo) continue;
    const x = b.x + (gx + +!south) * cs, y = b.y + (gy + +south) * cs;
    // Recessed entries sit up a flight of steps, with the far jamb behind the wing.
    const recessed = south && c.doorS && gy < b.d - 1;
    const k = gx * 13 + gy * 7, u = recessed ? .2 : .26 + crackJitter(k, 1) * .25;
    const point = (a: number, z: number) => ({ x: x + (south ? a * cs : 0), y: y + (south ? 0 : a * cs), z: recessed ? z + .61 : z });
    const w = wear === 2 ? .42 : .26;
    drawWorldPoly(g, [point(u-.12,.36),point(u,.55),point(u+w,.53),point(u+w-.09,.45),point(u+.08,.39)], PAL.crack, alpha*.78);
    drawWorldPoly(g, [point(u-.12,.36),point(u+w-.09,.42),point(u,.29)], 0xdbc7a4, alpha*.85);
    if (wear === 2 || (c.state === 'cracked' && c.doorS && south))
      drawFaceCracks(g, 1, k, x, y, x + (south ? cs : 0), y + (south ? 0 : cs), .26, wear === 2 ? 1.8 : 1.45, alpha);
  }
}

function finishWall(g: Graphics, b: Building, span: WallSpan, alpha: number, detail: boolean, roofs: boolean, display?: number): void {
  if (storeys(b)?.wall(g, b, span, alpha, detail) || utilities?.wall(g, b, span, alpha, detail)) {
    if (b.trimStoreys && span.visual === 'intact') b.placeWall?.(g, b, span, alpha, detail, display);
    return;
  }
  if (farms?.wall(g, b, span, alpha, detail)) return;
  paintWall(g, b, span, alpha, detail, roofs);
  const stripe = serviceColor(b.archetypeId) ?? dockColor(b);
  if (stripe && span.visual !== "broken-edge") {
    const cs=b.cellSize, south=span.dir==="south", z=span.floor*FLOOR_Z;
    const band=(lo:number,hi:number,c:number)=>drawFaceWindow(g,
      b.x+(span.gx0 + +!south)*cs,b.y+(span.gy0 + +south)*cs,
      b.x+(span.gx1+1)*cs,b.y+(span.gy1+1)*cs,z,z+FLOOR_Z,0,1,lo,hi,c,alpha);
    band(.83,.97,stripe);
    band(.81,.83,0xffe6b1);
    band(0,.11,0x3d484d);
    if (detail && !south && !span.floor && span.gx0===b.w-1 && dockColor(b))
      dockPiers(g,b,span.gy0,span.gy1,alpha);
  }
  // Keep the cladding while the cracked bay still carries its own weight.
  const panel = hasShopBoard(b.archetypeId) ||
    (b.crownMotion && b.archetypeId === 'bmo-palace' && span.floor > 0);
  if (span.visual === "intact" || (panel && span.visual === "cracked")) b.placeWall?.(g, b, span, alpha, detail, display);
}

function paintWall(g: Graphics, b: Building, span: WallSpan, alpha: number, detail: boolean, roofs: boolean) {
  if (mosqueArt?.mosqueWall(g, b, span, alpha, detail)) return;
  if (estate?.wall(g,b,span,alpha,detail)) return;
  if (b.construction.skin === 'glass') {
    drawGlassWallSpan(g, b, span, alpha);
    return;
  }
  const mat = span.dir === "south" && span.floor === 0 ? span.facadeMaterial : span.material;
  const paint=b.grid[span.floor][span.gx0][span.gy0].finish;
  const color = paint?blockColor(paint):wallTone(b, mat, span.dir, span.visual !== "intact");
  if (span.dir === "south") drawSouthWall(g, b, span, mat, color, alpha, detail);
  else drawEastWall(g, b, span, mat, color, alpha, detail);
  if (detail && !civicArt?.civicWall(g,b,span,alpha) && !drawHomeWall(g,b,span,alpha)) drawSpanTrim(g, b, span, mat, alpha);
  if (span.floor === 0 || span.floor === b.floors - 1) {
    const south = span.dir === "south", cs = b.cellSize;
    const x = b.x + (span.gx0 + +!south) * cs, y = b.y + (span.gy0 + +south) * cs;
    const x1 = b.x + (span.gx1 + 1) * cs, y1 = b.y + (span.gy1 + 1) * cs;
    const z = span.floor * FLOOR_Z;
    const band = (lo: number, hi: number, opacity: number, u0 = 0, u1 = 1) =>
      drawFaceWindow(g, x, y, x1, y1, z, z + FLOOR_Z, u0, u1, lo, hi, 0x18202e, alpha * opacity);
    if (span.floor === 0) {
      band(0, .065, .34);
      // Shade concave returns only where the adjacent wall is still standing.
      const returns = (gx: number, gy: number) => {
        const cell = b.grid[0]?.[gx]?.[gy];
        return cell?.state === "intact" || cell?.state === "cracked";
      };
      const length = (south ? span.gx1 - span.gx0 : span.gy1 - span.gy0) + 1;
      for (const start of [true, false]) {
        const gx = south ? (start ? span.gx0 - 1 : span.gx1 + 1) : span.gx0 + 1;
        const gy = south ? span.gy0 + 1 : (start ? span.gy0 - 1 : span.gy1 + 1);
        if (!returns(gx, gy)) continue;
        const u = .21 / length;
        band(0, 1, .12, start ? 0 : 1 - u, start ? u : 1);
        band(0, 1, .17, start ? 0 : 1 - u * .4, start ? u * .4 : 1);
      }
    }
    if (roofs && span.floor === b.floors - 1) {
      // Keep the cornice shadow only below surviving bays of the roof.
      const n = (south ? span.gx1 - span.gx0 : span.gy1 - span.gy0) + 1;
      let start = -1;
      for (let i = 0; i <= n; i++) {
        const gx = span.gx0 + (south ? i : 0), gy = span.gy0 + (south ? 0 : i);
        const covered = i < n && b.roofs.some(r => r.floor === span.floor && r.state === "intact" &&
          roofCoverage(r).some(t => t.gx === gx && t.gy === gy));
        if (covered && start < 0) start = i;
        if (!covered && start >= 0) {
          band(.90, 1, .12, start / n, i / n);
          band(.955, 1, .26, start / n, i / n);
          start = -1;
        }
      }
    }
  }
}

/** A broken edge pulls the face in a little to show the wall's cut thickness. */
const brokenInset = (span: WallSpan) => span.visual === "broken-edge" ? 0.06 : 0;

function drawSouthWall(g: Graphics, b: Building, span: WallSpan, mat: Cell["material"], color: number, alpha: number, detail: boolean): void {
  const cs = b.cellSize;
  const z0 = span.floor * FLOOR_Z;
  const z1 = z0 + STORY_H;
  const x0 = b.x + span.gx0 * cs;
  const y1 = b.y + (span.gy0 + 1) * cs - brokenInset(span);
  const w = (span.gx1 - span.gx0 + 1) * cs;
  if (!drawPitchedWall(g, b, span, color, alpha, z0, x0, x0 + w, y1)) {
    drawFaceWindow(g, x0, y1, x0 + w, y1, z0, z1, 0, 1, 0, 1, color, alpha);
  }
  drawSurfacePattern(g, wallFinish(b, mat), detail, x0, y1, x0 + w, y1, z0, z1, alpha);
  if (span.floor === 0) {
    drawFaceWindow(g, x0, y1, x0 + w, y1, z0, z1, 0, 1, 0, 0.1, PAL.foundation, alpha * 0.65);
  }
  if (span.visual === "cracked") drawFaceCracks(g, span.gx1 - span.gx0 + 1, b.id * 31 + span.gx0 * 7 + span.floor, x0, y1, x0 + w, y1, z0, z1, alpha);
  if (span.visual === "broken-edge") {
    drawThickBrokenWall(g, b, "south", x0, y1, w, z0, mat, alpha);
  }
  if (!detail || span.visual !== "intact" || (!elevation(b) && !(civicArt && civic(b)))) drawSouthFacadeDecor(g, b, span, alpha, detail);
}

function drawEastWall(g: Graphics, b: Building, span: WallSpan, mat: Cell["material"], color: number, alpha: number, detail: boolean): void {
  const cs = b.cellSize;
  const z0 = span.floor * FLOOR_Z;
  const z1 = z0 + STORY_H;
  const x1 = b.x + (span.gx0 + 1) * cs - brokenInset(span);
  const y0 = b.y + span.gy0 * cs;
  const d = (span.gy1 - span.gy0 + 1) * cs;
  if (!drawPitchedWall(g, b, span, color, alpha, z0, y0, y0 + d, x1)) {
    drawFaceWindow(g, x1, y0, x1, y0 + d, z0, z1, 0, 1, 0, 1, color, alpha);
  }
  drawSurfacePattern(g, wallFinish(b, mat), detail, x1, y0, x1, y0 + d, z0, z1, alpha);
  if (span.floor === 0) {
    drawFaceWindow(g, x1, y0, x1, y0 + d, z0, z1, 0, 1, 0, 0.1, PAL.foundation, alpha * 0.5);
  }
  if (span.visual === "cracked") drawFaceCracks(g, span.gy1 - span.gy0 + 1, b.id * 37 + span.gy0 * 11 + span.floor, x1, y0, x1, y0 + d, z0, z1, alpha);
  if (span.visual === "broken-edge") {
    drawThickBrokenWall(g, b, "east", x1, y0, d, z0, mat, alpha);
  }
  if (!detail || span.visual !== "intact" || (!elevation(b) && !(civicArt && civic(b)))) drawEastWindows(g, b, span, alpha, z0, z1);
}

function drawGlassWallSpan(g: Graphics, b: Building, span: WallSpan, alpha: number): void {
  const cs = b.cellSize, z0 = span.floor * STORY_H, z1 = z0 + STORY_H;
  const south = span.dir === 'south';
  const a = south ? b.x + span.gx0 * cs : b.y + span.gy0 * cs;
  const end = south ? b.x + (span.gx1 + 1) * cs : b.y + (span.gy1 + 1) * cs;
  const plane = south ? b.y + (span.gy0 + 1) * cs : b.x + (span.gx0 + 1) * cs;
  const ax = south ? a : plane, ay = south ? plane : a;
  const bx = south ? end : plane, by = south ? plane : end;
  const pane = glazing(b, span.dir, span.floor, south ? span.gx0 : span.gy0, span.visual !== "intact");
  if (!drawPitchedWall(g, b, span, pane.base, alpha * .35, z0, a, end, plane)) {
    drawFaceWindow(g, ax, ay, bx, by, z0, z1, 0, 1, 0, 1, pane.base, alpha * .35);
    if (pane.glint) drawFaceWindow(g, ax, ay, bx, by, z0, z1, 0, 1, .61, .94, pane.glint, alpha * .19);
  }
  const count = south ? span.gx1 - span.gx0 + 1 : span.gy1 - span.gy0 + 1;
  for (let i = 0; i <= count; i++) {
    const u = i / count, half = .035 / Math.max(cs, end - a);
    drawFaceWindow(g, ax, ay, bx, by, z0, z1, Math.max(0, u - half), Math.min(1, u + half), 0, 1, PAL.metal, alpha);
  }
  for (const v of [.03, .5, .97]) drawFaceWindow(g, ax, ay, bx, by, z0, z1, 0, 1, v, Math.min(1, v + .025), PAL.metal, alpha);
}

/** Horizontal courses a finish shows at close range: count, line weight and strength. */
const COURSES: Partial<Record<WallFinish, readonly [rows: number, weight: number, alpha: number]>> = {
  clapboard: [9, .01, .16], shingle: [7, .014, .2], timber: [5, .02, .3], cmu: [5, .01, .2], sandstone: [3, .012, .16], limestone: [3, .01, .12],
};
/** Vertical joint spacing in world units, for the finishes laid in blocks or panels. */
const JOINTS: Partial<Record<WallFinish, number>> = { cmu: .58, sandstone: 1.15, limestone: 1.15, tiltup: 2.3 };

/** Brick and ribbed steel always read; the finer regional finishes only draw at `detail` range. */
function drawSurfacePattern(g: Graphics, finish: WallFinish, detail: boolean, ax: number, ay: number, bx: number, by: number, z0: number, z1: number, alpha: number): void {
  const length = Math.hypot(bx - ax, by - ay);
  if (detail) drawFinishCourses(g, finish, length, ax, ay, bx, by, z0, z1, alpha);
  if (finish === "brick") {
    for (let row = 1; row < 8; row++) {
      const v = row / 8;
      drawFaceWindow(g, ax, ay, bx, by, z0, z1, 0, 1, v, v + .008, PAL.frame, alpha * .15);
      for (let along = (row % 2) * .32; along < length; along += .64) {
        const u = along / length;
        drawFaceWindow(g, ax, ay, bx, by, z0, z1, u, Math.min(1, u + .012 / length), v, v + .12, PAL.frame, alpha * .13);
      }
    }
  } else if (finish === "ribbed") {
    for (let along = .35; along < length; along += .35) {
      const u = along / length;
      drawFaceWindow(g, ax, ay, bx, by, z0, z1, u, Math.min(1, u + .018 / length), 0, 1, PAL.metalTop, alpha * .22);
    }
  }
}

function drawFinishCourses(g: Graphics, finish: WallFinish, length: number, ax: number, ay: number, bx: number, by: number, z0: number, z1: number, alpha: number): void {
  const courses = COURSES[finish], spacing = JOINTS[finish];
  if (courses) for (let row = 1; row < courses[0]; row++) {
    const v = row / courses[0];
    drawFaceWindow(g, ax, ay, bx, by, z0, z1, 0, 1, v, v + courses[1], PAL.frame, alpha * courses[2]);
  }
  if (spacing) for (let along = spacing; along < length; along += spacing) {
    const u = along / length;
    drawFaceWindow(g, ax, ay, bx, by, z0, z1, u, Math.min(1, u + .014 / length), 0, 1, PAL.frame, alpha * .18);
  }
  if (finish !== "tiltup") return;
  // Rain streaks under the parapet and splash-back at the slab.
  drawFaceWindow(g, ax, ay, bx, by, z0, z1, 0, 1, .9, 1, PAL.frame, alpha * .14);
  drawFaceWindow(g, ax, ay, bx, by, z0, z1, 0, 1, 0, .1, PAL.frame, alpha * .1);
}

function drawPitchedWall(
  g: Graphics,
  b: Building,
  span: WallSpan,
  color: number,
  alpha: number,
  z0: number,
  along0: number,
  along1: number,
  plane: number,
): boolean {
  // Most tower panels have no pitch. Avoid filtering the entire roof and
  // copying the building for each individual window run in a cutaway.
  if (!b.roofs.some(r => r.floor === span.floor && (r.style === "gable" || r.style === "shed"))) return false;
  const cap = gableEndCaps(b, span.floor).find((c) => c.face === span.dir &&
    Math.abs((span.dir === 'south' ? c.a.y : c.a.x) - plane) < .2 &&
    along0 >= (span.dir === 'south' ? c.a.x : c.a.y) - .01 &&
    along1 <= (span.dir === 'south' ? c.b.x : c.b.y) + .01);
  if (cap) {
    drawWorldPoly(g, gableWallVerts(cap, along0, along1, plane, z0), color, alpha);
    return true;
  }
  const shed = shedWallVerts({ ...b, floors: span.floor + 1, roofs: b.roofs.filter(r => r.floor === span.floor) }, span.dir, along0, along1, plane, z0);
  if (!shed) return false;
  drawWorldPoly(g, shed, color, alpha);
  return true;
}

function drawEastWindows(
  g: Graphics,
  b: Building,
  span: WallSpan,
  alpha: number,
  z0: number,
  z1: number,
): void {
  const cs = b.cellSize;
  const x1 = b.x + (span.gx0 + 1) * cs;
  for (let gy = span.gy0; gy <= span.gy1; gy++) {
    const cell = b.grid[span.floor]![span.gx0]![gy]!;
    if (!cell.windowE) continue;
    const y0 = b.y + gy * cs;
    const tone = windowPane(b, cell, "east").base;
    drawFaceWindow(g, x1, y0, x1, y0 + cs, z0, z1, 0.28, 0.72, 0.28, 0.72, tone, alpha);
  }
}

/** One story-high cell bay on a south facade. */
interface SouthBay { g: Graphics; x0: number; y1: number; cs: number; z0: number; alpha: number; detail: boolean }

/** Paint a rectangle in bay-relative (u across, v up) coordinates. */
function bayRect(bay: SouthBay, u0: number, u1: number, v0: number, v1: number, color: number, alpha: number): void {
  drawFaceWindow(bay.g, bay.x0, bay.y1, bay.x0 + bay.cs, bay.y1, bay.z0, bay.z0 + STORY_H, u0, u1, v0, v1, color, alpha);
}

function bayFrame(bay: SouthBay, fill: number, u0: number, u1: number): void {
  drawFramedBay(bay.g, bay.x0, bay.y1, bay.cs, bay.z0, STORY_H, fill, PAL.frame, bay.alpha, u0, u1);
}

function drawSouthFacadeDecor(g: Graphics, b: Building, span: WallSpan, alpha: number, detail: boolean): void {
  const cs = b.cellSize;
  const z0 = span.floor * FLOOR_Z;
  const y1 = b.y + (span.gy0 + 1) * cs;
  for (const cell of southFacadeCells(b, span)) drawSouthCell({ g, x0: b.x + cell.gx * cs, y1, cs, z0, alpha, detail }, b, span, cell);
}

/** A loading bay or door fills its cell; otherwise a window, then a mid-height belt course on masonry looks. */
function drawSouthCell(bay: SouthBay, b: Building, span: WallSpan, cell: Cell): void {
  if (cell.loadingS) {
    bayFrame(bay, PAL.metalDark, 0.04, 0.9);
    bayRect(bay, 0.12, 0.88, 0.08, 0.78, PAL.metal, bay.alpha * 0.85);
    bayRect(bay, .12, .88, .66, .78, daylight().shade, bay.alpha * .43);
    return;
  }
  if (cell.doorS) {
    drawDoorBay(bay, b, cell);
    return;
  }
  if (southWindowed(b, cell)) {
    drawSouthWindow(bay, b, span.floor, windowPane(b, cell, "south").base);
  }
  if (span.material === "brick" || b.theme === "colonial" || b.theme === "corner") {
    bayRect(bay, 0, 1, 0.46, 0.54, wallTone(b, span.facadeMaterial, "south"), bay.alpha * 0.22);
  }
}

/** Door bay by building: garage door, glazed shopfront, civic entry, or a plain house door. */
function drawDoorBay(bay: SouthBay, b: Building, cell: Cell): void {
  const { alpha } = bay;
  if (b.features.garage && cell.gx >= b.w - 2) {
    bayFrame(bay, PAL.woodDark, 0.05, 0.92);
    bayRect(bay, 0.1, 0.9, 0.1, 0.82, PAL.woodDark, alpha);
  } else if (b.theme === "storefront" || b.theme === "corner") {
    bayFrame(bay, PAL.glass, 0.08, 0.88);
    bayRect(bay, 0.12, 0.88, 0.05, 0.72, windowPane(b, cell, "south").base, alpha * 0.9);
  } else if (b.theme === "civic") {
    bayFrame(bay, PAL.concreteDark, 0.1, 0.85);
    bayRect(bay, 0.15, 0.85, 0.05, 0.7, PAL.concrete, alpha);
  } else {
    bayFrame(bay, PAL.woodDark, 0.28, 0.68);
    bayRect(bay, 0.32, 0.68, 0.02, 0.58, PAL.woodDark, alpha);
  }
  const wide = b.features.garage || b.theme === "civic" || b.theme === "storefront" || b.theme === "corner";
  const head = wide ? .7 : .58;
  bayRect(bay, wide ? .12 : .32, wide ? .85 : .68, head - .12, head, 0x14202b, alpha * .42);
  const { g, x0, y1, cs, z0 } = bay;
  // A styled awning from the trim plan replaces the stock box at detail range.
  if (b.features.awning && !(bay.detail && awningStyled(b, facadeTrimPlan(b), cell))) {
    drawIsoBox(g, x0 - 0.04, y1 - cs * 0.28, cs + 0.08, 0.38, z0 + STORY_H * 0.62, 0.1, b.fasciaColor ?? PAL.awning, PAL.brickDark, b.fasciaColor ?? PAL.awning, alpha);
  }
  if (b.features.porch) {
    drawIsoBox(g, x0 + cs * 0.15, y1 - cs * 0.18, cs * 0.7, 0.55, 0, 0.12, PAL.woodTop, PAL.woodDark, PAL.wood, alpha);
  }
}

/** Framed upper sash, colonial pair, shop glazing, civic or plain ground-floor window. */
function drawSouthWindow(bay: SouthBay, b: Building, floor: number, glass: number): void {
  const { alpha } = bay;
  if (floor > 0) {
    bayRect(bay, .22, .78, .25, .78, PAL.frame, alpha);
    bayRect(bay, .27, .73, .3, .73, glass, alpha);
  } else if (b.theme === "colonial") {
    bayRect(bay, 0.18, 0.46, 0.32, 0.7, glass, alpha);
    bayRect(bay, 0.54, 0.82, 0.32, 0.7, glass, alpha);
  } else if (b.theme === "storefront" || b.theme === "corner") {
    drawFramedBay(bay.g, bay.x0, bay.y1, bay.cs, bay.z0, STORY_H, glass, PAL.frame, alpha, 0.06, 0.88);
    bayRect(bay, 0.1, 0.9, 0.2, 0.78, glass, alpha * 0.92);
    if (glass !== PAL.glass && glass !== PAL.glassDead) {
      bayRect(bay, .1, .9, .55, .72, daylight().highlight, alpha * .26);
      bayRect(bay, .48, .52, .2, .78, PAL.frame, alpha);
    }
  } else if (b.theme === "civic") {
    bayRect(bay, 0.2, 0.8, 0.25, 0.72, glass, alpha);
  } else {
    bayRect(bay, 0.28, 0.72, 0.28, 0.72, glass, alpha);
  }
}

function drawFramedBay(
  g: Graphics,
  x0: number,
  y1: number,
  w: number,
  z0: number,
  h: number,
  fill: number,
  frame: number,
  alpha: number,
  u0: number,
  u1: number,
): void {
  drawFaceWindow(g, x0, y1, x0 + w, y1, z0, z0 + h, u0, u1, 0, 0.08, frame, alpha);
  drawFaceWindow(g, x0, y1, x0 + w, y1, z0, z0 + h, u0, u1, 0.92, 1, frame, alpha);
  drawFaceWindow(g, x0, y1, x0 + w, y1, z0, z0 + h, u0, u0 + 0.04, 0, 1, frame, alpha);
  drawFaceWindow(g, x0, y1, x0 + w, y1, z0, z0 + h, u1 - 0.04, u1, 0, 1, frame, alpha);
  drawFaceWindow(g, x0, y1, x0 + w, y1, z0, z0 + h, u0 + 0.04, u1 - 0.04, 0.08, 0.88, fill, alpha * 0.75);
}

export function drawFallingCell(g: Graphics, b: Building, cell: Cell, alpha: number): void {
  const art = storeys(b);
  if (art) return art.fallingWall(g,b,cell,alpha);
  if (cityArt && !cell.silo && cell.role!=="column") return cityArt.hingedWall(g,b,cell,alpha);
  {
    const box = cellWorldBox(b, cell);
    const t = cell.fallT;
    const h = cell.role === "column" ? FLOOR_Z : FLOOR_Z * .8;
    drawIsoBox(g, box.x + cell.fallDx * t, box.y + cell.fallDy * t, box.w + t * .5, box.d + t * .35,
      Math.max(.08, cell.floor * FLOOR_Z * (1 - t)), h * (1 - t * .85),
      topFaceColor(cell.material, true), wallTone(b, cell.material, "south", true), wallTone(b, cell.material, "east", true), alpha);
  }
}
