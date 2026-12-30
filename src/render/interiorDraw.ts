import { landingOpacity } from "./buildingLod";
import { roomAt } from '../structure/construction';
import { floorIndex } from '../structure/floorIndex';
import { blockColor } from '../structure/blockPlan';
import { cityArt } from './cityArt';
import type { FaceGraphics } from './solidFace';
import { beamFaces } from './beamFaces';
import { storeys } from "./storeys";
import { utilities } from "./utilities/registry";
import { farms } from "./farms/registry";
import { estate } from "./estate/registry";
import { civic } from "./civicStyle";
import { civicFloor, civicFixture, civicLining } from "./civicInterior";
import { elevation } from "./homeStyles";
import { homeFixture, roomSurface, lining } from "./homeInterior";
import { dockColor, dockFloor, industrialMachine } from "./industrial";
import { drawFloorDesigns } from './floorDesigns';
import { Graphics } from "pixi.js";
import { paintsFloorSlab } from "../structure/coreCollapse";
import { FLOOR_Z } from "../game/constants";
import {
  carDrop,
  fixtureCatalog,
  fixtureExposed,
  interiorFloorCoverage,
  type InteriorFloorSpan,
} from "../structure/interior";
import { industrialRoofOpen, neighborRoofBayOpen, roofCoverage, roofFrameBeams } from "../structure/roof";
import type { Building, Cell, InteriorFixture, RoofSection } from "../structure/types";
import { drawFaceCracks } from "./wallCracks";
import { cellPresent, cellWorldBox, impactWear } from "../structure/types";
import { depthKey, roofPainterDepth } from "../world/iso";
import { eaveWallFaceDepth } from "./buildingSurfaces";
import { drawWorldPoly, drawFaceWindow, drawIsoBox, drawOrientedIsoBox, drawSlopedQuad, drawTopCap } from "./drawIso";
import { daylight, illuminate, brokenEdgeColor, floorFinishColor, topFaceColor, wallFaceColor } from "./lighting";
import { PAL, matColors, shade } from "./palette";

const WALL_THICK = 0.16;
const FLOOR_H = 0.23;
/** Overlap into the south/east neighbor so iso seams do not open a gutter. */
const FLOOR_SEAM = 0.03;

function jag(gx: number, gy: number, k: number): number {
  return (((gx * 13 + gy * 7 + k * 5) % 7) - 3) * 0.018;
}

/** Framing is drawn behind covering, so it only reads at openings or undersides. */
export function roofShowsFrame(b: Building, roof: RoofSection): boolean {
  if (roof.state === "gone") return false;
  if (roof.state === "sagging" || roof.state === "falling") return true;
  if (roof.bay) return industrialRoofOpen(b, roof);
  return neighborRoofBayOpen(b, roof, -1) || neighborRoofBayOpen(b, roof, 1);
}

/** Ceiling height per occupied column. A breach in the roof lets light
 * through to the next surviving slab, without using any simulation flags. */
const ceilings = new WeakMap<Building, { revision: number; height: Uint16Array }>();
function overhead(b: Building): Uint16Array {
  const cached = ceilings.get(b);
  if (cached?.revision === b.visualRevision) return cached.height;
  const height = new Uint16Array(b.w * b.d);
  for (const t of b.floorTiles) if (!t.void && t.state === "intact") {
    const i = t.gy * b.w + t.gx;
    height[i] = Math.max(height[i]!, t.floor);
  }
  for (const r of b.roofs) if (r.state === "intact" || r.state === "sagging") {
    for (const t of roofCoverage(r)) {
      const i = t.gy * b.w + t.gx;
      height[i] = Math.max(height[i]!, r.floor + 1);
    }
  }
  ceilings.set(b, { revision: b.visualRevision, height });
  return height;
}

function floorOpen(
  b: Building,
  gx: number,
  gy: number,
  floor: number,
  hasFloor: (gx: number, gy: number, floor: number) => boolean,
): boolean {
  if (gx < 0 || gy < 0 || gx >= b.w || gy >= b.d) return true;
  return !hasFloor(gx, gy, floor);
}

/** Broken slab fascia, shadow lip and projecting joist or bar ends. */
function fracture(g: Graphics, b: Building, x: number, y: number, z: number, east: boolean, seed: number, alpha: number): void {
  const timber = b.construction.floor === "wood";
  const cs = b.cellSize;
  const face = matColors(b.construction.floor);
  const strip = (offset: number, length: number, depth: number, base: number, height: number, color: number) =>
    drawIsoBox(g, x + (east ? cs : offset), y + (east ? offset : cs),
      east ? depth : length, east ? length : depth, base, height, color, shade(color, .52), shade(color, .7), alpha);
  strip(0, cs, .055, z - .09, .13, face.dark);
  for (let k = 1; k <= 2; k++) {
    const j = jag(seed, k, k);
    strip(cs * k / 3 + j, timber ? .12 : .055, .19 + j * 2, z + j, timber ? .15 : .06, timber ? 0xd4a064 : 0x66514a);
  }
}

function drawBrokenFloorEdge(
  g: Graphics,
  b: Building,
  gx: number,
  gy: number,
  floor: number,
  edge: number,
  alpha: number,
  hasFloor: (gx: number, gy: number, floor: number) => boolean,
): void {
  const cs = b.cellSize;
  const x = b.x + gx * cs;
  const y = b.y + gy * cs;
  const z0 = floor * FLOOR_Z;
  const z1 = z0 + FLOOR_H;
  if (floorOpen(b, gx, gy + 1, floor, hasFloor)) {
    drawFaceWindow(g, x, y + cs, x + cs, y + cs, z0, z1, 0, 1, 0, 1, edge, alpha);
    if (floor) fracture(g, b, x, y, z0, false, gx + gy, alpha);
    const j = jag(gx, gy, 1);
    const joist = matColors(b.construction.floor);
    drawIsoBox(g, x + 0.06, y + cs - 0.1 + j, cs * 0.88, 0.14, z0 - 0.05, FLOOR_H + 0.1, joist.top, joist.dark, edge, alpha);
    drawIsoBox(g, x + 0.06, y + cs - 0.07 + j, cs * 0.88, 0.1, z0, FLOOR_H + 0.04, edge, PAL.plankDark, edge, alpha);
  }
  if (floorOpen(b, gx + 1, gy, floor, hasFloor)) {
    drawFaceWindow(g, x + cs, y, x + cs, y + cs, z0, z1, 0, 1, 0, 1, shade(edge, 1.08), alpha);
    if (floor) fracture(g, b, x, y, z0, true, gx + gy, alpha);
    const j = jag(gx, gy, 2);
    const joist = matColors(b.construction.floor);
    drawIsoBox(g, x + cs - 0.1 + j, y + 0.06, 0.14, cs * 0.86, z0 - 0.05, FLOOR_H + 0.1, joist.top, joist.dark, edge, alpha);
    drawIsoBox(g, x + cs - 0.07 + j, y + 0.06, 0.1, cs * 0.86, z0, FLOOR_H + 0.04, edge, PAL.plankDark, edge, alpha);
  }
  if (floorOpen(b, gx - 1, gy, floor, hasFloor) || floorOpen(b, gx, gy - 1, floor, hasFloor)) {
    drawIsoBox(g, x + 0.03, y + 0.03, 0.18, 0.18, z0, 0.04, PAL.plasterShadow, PAL.plasterShadow, PAL.plasterShadow, alpha * 0.5);
  }
}

function drawInteriorFloorSpan(
  g: Graphics,
  b: Building,
  span: InteriorFloorSpan,
  alpha: number,
  hasFloor: (gx: number, gy: number, floor: number) => boolean,
): void {
  const cs = b.cellSize;
  const x = b.x + span.gx0 * cs;
  const y = b.y + span.gy0 * cs;
  const w = (span.gx1 - span.gx0 + 1) * cs;
  const d = (span.gy1 - span.gy0 + 1) * cs;
  const z0 = span.floor * FLOOR_Z;
  const sun = daylight();
  const cover = overhead(b);
  let shaded = 0, walls = 0;
  const layer = b.grid[span.floor]!;
  for (let gy = span.gy0; gy <= span.gy1; gy++) for (let gx = span.gx0; gx <= span.gx1; gx++) {
    if (cover[gy * b.w + gx]! > span.floor) shaded++;
    const cell = layer[gx]?.[gy];
    if (cell && cellPresent(cell)) walls++;
  }
  const area = (span.gx1 - span.gx0 + 1) * (span.gy1 - span.gy0 + 1);
  const exposure = .66 - (shaded + .4 * walls) / area;
  const top = illuminate(floorFinishColor(span.finish), exposure);
  const edge = floorFinishColor(span.finish, true);
  let breached = false;
  for (let gy = span.gy0; gy <= span.gy1 && !breached; gy++) {
    for (let gx = span.gx0; gx <= span.gx1; gx++) {
      if (
        floorOpen(b, gx + 1, gy, span.floor, hasFloor) ||
        floorOpen(b, gx - 1, gy, span.floor, hasFloor) ||
        floorOpen(b, gx, gy + 1, span.floor, hasFloor) ||
        floorOpen(b, gx, gy - 1, span.floor, hasFloor)
      ) {
        breached = true;
        break;
      }
    }
  }
  if (breached) {
    const joist = matColors(b.construction.floor);
    const n = Math.max(2, span.gx1 - span.gx0 + 1);
    for (let i = 0; i < n; i++) {
      const t = (i + 0.5) / n;
      drawOrientedIsoBox(
        g,
        x + w * t,
        y + d * 0.5,
        0,
        0.1,
        d * 0.92,
        z0,
        FLOOR_H * 0.55,
        joist.top,
        joist.dark,
        joist.side,
        alpha * 0.85,
      );
    }
  }
  drawTopCap(g, x, y, w + FLOOR_SEAM, d + FLOOR_SEAM, z0 + FLOOR_H, top, alpha);
  // Shade the receiving tiles individually even when a room is batched.
  // Offset a second sample toward the sun for directional light at breaches.
  const z = z0 + FLOOR_H;
  const docks = !span.floor && dockColor(b);
  const art = storeys(b);
  for (let gy = span.gy0; gy <= span.gy1; gy++) for (let gx = span.gx0; gx <= span.gx1; gx++) {
    const tx = b.x + gx * cs, ty = b.y + gy * cs;
    if (art) art.floor(g,b,gx,gy,span.floor,z,alpha,span.finish);
    else if (utilities?.has(b)) utilities.floor(g,b,gx,gy,z,alpha);
    else if (farms?.farm(b)) farms.floor(g, b, gx, gy, z, alpha, span.floor);
    else if (estate?.style(b)) estate.floor(g,b,gx,gy,z,alpha,span.floor);
    else if (civic(b)) civicFloor(g,b,gx,gy,z,alpha,span.floor);
    else if (elevation(b)) roomSurface(g,span.finish,tx,ty,cs,z,alpha);
    if (docks) dockFloor(g,b,gx,gy,z,alpha);
    if (b.archetypeId === "parking-garage") {
      cityArt?.garageSurface(g, b, gx, gy, span.floor, z, alpha, cover[gy * b.w + gx]! > span.floor);
    }
    if (!span.floor && gy > 0 && (b.archetypeId === "fire-station" ||
        b.archetypeId === "vehicle-service-depot" || (b.archetypeId === "auto-repair-shop" && gx < 6))) {
      const lane = gx - Number(b.archetypeId === "fire-station");
      if (lane >= 0 && lane % 3 !== 1)
        drawTopCap(g, tx + (lane % 3 ? .83 : .1)*cs, ty, .07*cs, cs, z, 0xffcc42, alpha);
      if (lane >= 0 && gy === b.d-1)
        drawTopCap(g, tx, ty+.68*cs, cs, .09*cs, z, 0xe3ddbc, alpha);
    }
    const sx = gx - Math.round(sun.dx * FLOOR_Z / cs);
    const sy = gy - Math.round(sun.dy * FLOOR_Z / cs);
    const below = cover[gy * b.w + gx]! > span.floor;
    const blocked = sx >= 0 && sy >= 0 && sx < b.w && sy < b.d && cover[sy * b.w + sx]! > span.floor;
    const darkness = (below ? .20 : 0) + (blocked ? .18 * sun.direct : 0);
    if (darkness) drawTopCap(g, tx, ty, cs, cs, z, sun.shade, alpha * darkness);
    const cell = layer[gx]?.[gy];
    if (!cell || !cellPresent(cell)) continue;
    const foot = cellWorldBox(b, cell);
    for (const pad of [.24, .09]) {
      drawTopCap(g, foot.x - pad, foot.y - pad, foot.w + 2 * pad, foot.d + 2 * pad,
        z, sun.shade, alpha * (pad > .1 ? .21 : .48));
    }
  }
  for (let gy = span.gy0; gy <= span.gy1; gy++) {
    for (let gx = span.gx0; gx <= span.gx1; gx++) {
      drawBrokenFloorEdge(g, b, gx, gy, span.floor, edge, alpha, hasFloor);
    }
  }
}

/** Farthest-from-camera corner so the slab paints before objects standing on it. */
function interiorFloorPainterDepth(b: Building, span: InteriorFloorSpan): number {
  const cs = b.cellSize;
  const x0 = b.x + span.gx0 * cs;
  const y0 = b.y + span.gy0 * cs;
  const x1 = x0 + (span.gx1 - span.gx0 + 1) * cs + FLOOR_SEAM;
  const y1 = y0 + (span.gy1 - span.gy0 + 1) * cs + FLOOR_SEAM;
  const z = span.floor * FLOOR_Z + FLOOR_H;
  let best = Infinity;
  for (const [x, y] of [
    [x0, y0],
    [x1, y0],
    [x0, y1],
    [x1, y1],
  ] as const) {
    const d = depthKey(x, y, z);
    if (d < best) best = d;
  }
  return best;
}

export function drawThickBrokenWall(
  g: Graphics,
  _b: Building,
  dir: "south" | "east",
  x0: number,
  y0: number,
  along: number,
  z0: number,
  mat: Cell["material"],
  alpha: number,
): void {
  const h = FLOOR_Z * 0.88;
  if (dir === "south") {
    drawIsoBox(
      g,
      x0,
      y0 - WALL_THICK,
      along,
      WALL_THICK,
      z0,
      h,
      topFaceColor(mat, true),
      wallFaceColor(mat, "south", true),
      brokenEdgeColor(mat),
      alpha,
    );
    return;
  }
  drawIsoBox(
    g,
    x0 - WALL_THICK,
    y0,
    WALL_THICK,
    along,
    z0,
    h,
    topFaceColor(mat, true),
    brokenEdgeColor(mat),
    wallFaceColor(mat, "east", true),
    alpha,
  );
}

function drawFixtureSolid(
  g: Graphics,
  fixture: InteriorFixture,
  z0: number,
  alpha: number,
): void {
  const def = fixtureCatalog(fixture.kind);
  const swapped = Math.abs(Math.sin(fixture.heading)) > .5;
  const w = (swapped ? fixture.d : fixture.w) / def.footprint.w, d = (swapped ? fixture.w : fixture.d) / def.footprint.d;
  const height = fixture.h / def.footprint.h;
  const cos = Math.cos(fixture.heading), sin = Math.sin(fixture.heading);
  const boxes = fixture.kind === 'staircase' ? [...def.boxes].sort((a,b)=>(cos+sin)*(a.along-b.along)*w+(cos-sin)*(a.across-b.across)*d) : def.boxes;
  for (const box of boxes) {
    drawOrientedIsoBox(g,
      fixture.x + fixture.w / 2 + cos * box.along * w - sin * box.across * d,
      fixture.y + fixture.d / 2 + sin * box.along * w + cos * box.across * d,
      fixture.heading, box.len * w, box.wid * d, z0 + box.z * height, box.h * height * (1 - fixture.pose.crush * .4),
      box.top, box.left, box.right, alpha, box.slope);
  }
}

export function drawInteriorFixture(g: Graphics, b: Building, fixture: InteriorFixture, alpha: number, reveal = false): void {
  if (fixture.broken || (!reveal && !fixtureExposed(b, fixture))) return;
  const art = storeys(b);
  // Skip the contact shadow as well as the stock after a floor disappears.
  if (art?.fixtureSupported?.(b, fixture) === false) return;
  const z0 = fixture.floor * FLOOR_Z * (1 - carDrop(b, fixture) ** 2) + FLOOR_H;

  drawTopCap(g, fixture.x - .08, fixture.y - .08, fixture.w + .16, fixture.d + .16, z0, 0x131c29, alpha * .24);
  if (b.placeFixture) return b.placeFixture(g, b, fixture, z0, alpha);
  if (art?.fixture(g,b,fixture,z0,alpha)) return;
  if (utilities?.fixture(g, b, fixture, z0, alpha)) return;
  if (farms?.fixture(g, b, fixture, z0, alpha)) return;
  if (fixture.kind === "show-car" && cityArt) return cityArt.drawParkedFixture(g, fixture, z0, alpha);
  if (b.archetypeId === "parking-garage") cityArt?.garageFixture(g, fixture, z0, alpha);
  else if (cityArt && (fixture.kind === "kart" || (b.archetypeId === "fire-station" && fixture.kind === "machine")))
    cityArt.bayVehicle(g, fixture, z0, alpha, fixture.kind === "machine");
  else if (fixture.kind === "machine" && dockColor(b)) industrialMachine(g,b,fixture,z0,alpha);
  else {
    const painted = estate?.style(b) ? estate.fixture(g,b,fixture,z0,alpha) : civic(b) ? civicFixture(g, b, fixture, z0, alpha) : elevation(b) && homeFixture(g, b, fixture, z0, alpha);
    if (!painted) drawFixtureSolid(g, fixture, z0, alpha);
  }
}

function fixtureDepth(fixture: InteriorFixture): number {
  return depthKey(fixture.x + fixture.w * 0.5, fixture.y + fixture.d * 0.5, fixture.floor * FLOOR_Z + fixture.h * 0.45);
}

/** Long racks/partitions can sort ahead of a small panel above their rear end. */
export function roofInteriorPainterDepth(b: Building, roof: RoofSection, verts: RoofSection["verts"]): number {
  let depth = roofPainterDepth(verts);
  if (!roof.bay || roof.state === "falling") return depth;
  const x0 = Math.min(...verts.map(v => v.x)), x1 = Math.max(...verts.map(v => v.x));
  const y0 = Math.min(...verts.map(v => v.y)), y1 = Math.max(...verts.map(v => v.y));
  for (const fixture of b.fixtures) {
    if (fixture.broken || fixture.floor > roof.floor) continue;
    if (fixture.x < x1 && fixture.x + fixture.w > x0 && fixture.y < y1 && fixture.y + fixture.d > y0) {
      depth = Math.max(depth, fixtureDepth(fixture) + 1);
    }
  }
  return depth;
}

/**
 * Per-bay gable/shed panels at the far end of a long south/east wall have a lower front-vertex
 * depth than the wall, so the wall would paint over the eave and gable edge. Keep each sloped
 * panel after the eave walls it sits on, and only those: a lower roof ringing a tower must not
 * jump ahead of the tower's faces.
 */
export function roofCommandDepth(b: Building, roof: RoofSection, verts: RoofSection["verts"]): number {
  const depth = roofInteriorPainterDepth(b, roof, verts);
  if (roof.style !== "gable" && roof.style !== "shed") return depth;
  const walls = eaveWallFaceDepth(b, roof.floor, roofCoverage(roof));
  return Number.isFinite(walls) ? Math.max(depth, walls + 1) : depth;
}

export function drawRoofFrame(g: Graphics, b: Building, roof: RoofSection, alpha: number, pose?: RoofSection["verts"]): void {
  const beams = roofFrameBeams(roof, pose);
  if (beams.length === 0) return;
  const steel = roof.bay || b.construction.structure === 'metal';
  const top = steel ? PAL.roofMetal : PAL.woodTop;
  const side = steel ? PAL.metalDark : PAL.woodDark;
  for (const beam of beams) {
    const half = beam.kind === "plate" ? 0.055 : 0.045;
    if ((g as FaceGraphics).overviewFaces?.beam(beam.a, beam.b, half, top, side, alpha)) continue;
    beamFaces((face, color, opacity) => drawSlopedQuad(g, face, color, color, opacity), beam.a, beam.b, half, top, side, alpha);
  }
}

type InteriorDrawKind = "floor" | "stub" | "fixture" | "partition";
export type InteriorCmd = {
  stationaryId?: string;
  interiorPaint?: string;
  paintAlpha?: number;
  floor: number;
  depth: number;
  kind: InteriorDrawKind;
  run: (g: Graphics) => void;
};
export type LocalFade = (key: string, x: number, y: number, w: number, d: number, z: number, top: number) => number;

/** One building's interior pass: where commands go, how pieces fade, and how high to draw. */
interface InteriorPass {
  b: Building;
  cmds: InteriorCmd[];
  fade: number;
  localFade: LocalFade;
  maxFloor: number;
  reveal?: boolean;
  trackPaint: boolean;
  coverage: ReturnType<typeof interiorFloorCoverage>;
}

export function interiorCmds(
  b: Building,
  fade: number,
  options: { reveal?: boolean; maxFloor?: number; trackPaint?: boolean; replay?: boolean;
    fadeBox?: LocalFade } = {},
): InteriorCmd[] {
  const pass: InteriorPass = {
    b, fade, cmds: [], reveal: options.reveal,
    localFade: (key, x, y, w, d, z, top) => fade * (options.fadeBox?.(key, x, y, w, d, z, top) ?? 1),
    maxFloor: options.maxFloor ?? Infinity,
    // Specialized interiors can ride moving supports or supply their own
    // animated decorations. Keep those on the per-frame paint path.
    trackPaint: !b.openDecks && !b.elevatedTank && !storeys(b) && !utilities?.has(b) && !estate?.style(b) && !dockColor(b) &&
      (b.silos ? !!farms?.farm(b) : !!options.trackPaint && !farms?.farm(b)),
    // The frame still blocks the blade. Reveal the shop floor only in the drawing.
    coverage: interiorFloorCoverage(b, options.reveal || (storeys(b)?.openShop?.(b) && "ground")),
  };
  if (b.loft && pass.maxFloor > 0) farms?.loft(b, pass.cmds, pass.localFade, !!pass.reveal);
  for (const tile of b.floorTiles) pushFallingTile(pass, tile, options.replay);
  // Open-frame columns use their actual collision boxes.
  if (!b.canopy && !b.openDecks) for (const cell of b.cells) pushCellStub(pass, cell);
  for (const span of floorSpans(pass.coverage.spans)) pushFloorSpan(pass, span);
  for (const fixture of b.fixtures) pushFixture(pass, fixture, options.replay);
  return pass.cmds;
}

function pushFallingTile({ b, cmds, fade, maxFloor }: InteriorPass, tile: Building["floorTiles"][number], replay = false): void {
  if (tile.state !== "falling" || tile.floor > maxFloor || (!b.openDecks && !paintsFloorSlab(tile.floor))) return;
  const cs = b.cellSize, x = b.x + tile.gx * cs, y = b.y + tile.gy * cs;
  // Ease through a short initial deflection, then accelerate into the debris.
  const z = tile.floor * FLOOR_Z * (1 - tile.fallT ** 2);
  const mat = b.construction.floor, art = storeys(b);
  // Losing support splits the slab. Its finish stays on the upper face.
  const finish = b.roofImpact && roomAt(b, tile.gx, tile.gy, tile.floor)?.finish;
  const surface = finish ? illuminate(floorFinishColor(finish), 0.66) : undefined;
  if (replay) fade *= landingOpacity(tile.fallT);
  cmds.push({ paintAlpha: fade, floor:tile.floor, kind: "floor", depth: depthKey(x + cs / 2, y + cs / 2, z), run: g =>
    art ? art.fallingFloor(g,b,tile.gx,tile.gy,z,fade) :
    cityArt ? cityArt.fallingSlab(g,x,y,z,cs,tile.fallT,mat,fade,surface) :
    drawIsoBox(g, x, y, cs, cs, z, FLOOR_H, topFaceColor(mat), wallFaceColor(mat, "south"), wallFaceColor(mat, "east"), fade) });
}

/** A stripped steel column, or the cut end of an exterior wall seen through an open cell. */
function pushCellStub(pass: InteriorPass, cell: Cell): void {
  if (!cellPresent(cell) || cell.floor > pass.maxFloor) return;
  if (cell.cladding?.hp === 0) pushBareColumn(pass, cell);
  else if (cell.exterior.north || cell.exterior.west) pushWallStub(pass, cell);
}

function pushBareColumn({ b, cmds, localFade }: InteriorPass, cell: Cell): void {
  const box = cellWorldBox(b, cell);
  const alpha = localFade(`column:${cell.floor}:${cell.gx}:${cell.gy}`, box.x, box.y, box.w, box.d,
    cell.floor * FLOOR_Z, (cell.floor + 1) * FLOOR_Z);
  // A storefront has a wall-wide collision box. Only its frame survives loss of the glass.
  const alongX = box.w > box.d;
  const z = cell.floor * FLOOR_Z;
  cmds.push({ paintAlpha: alpha, floor:cell.floor, kind: "stub", depth: depthKey(box.x + box.w / 2, box.y + box.d / 2, z), run: g => {
    const bent = cell.state === 'cracked';
    const steel = (x: number, y: number, w: number, d: number, base: number, h: number) =>
      drawIsoBox(g, x, y, w, d, base, h, PAL.metalTop, bent ? PAL.crack : PAL.metalDark, bent ? PAL.metalDark : PAL.metal, alpha);
    if (cell.role === 'column' || cell.cladding?.material !== 'glass') {
      steel(box.x, box.y, box.w, box.d, z, FLOOR_Z);
      return;
    }
    steel(box.x, box.y, box.w, box.d, z, .16);
    const w = alongX ? .09 : box.w, d = alongX ? box.d : .09;
    // After the glass is gone the hit bends the upright, leaving a short torn edge.
    if (bent) {
      steel(box.x, box.y, w, d, z + .85, FLOOR_Z - .85);
      steel(box.x, box.y, w, d, z, .43);
      steel(box.x, box.y, alongX ? .38 : w, alongX ? d : .38, z + .4, .09);
    } else steel(box.x, box.y, w, d, z, FLOOR_Z);
    steel(box.x + box.w - w, box.y + box.d - d, w, d, z, FLOOR_Z);
    steel(box.x, box.y, box.w, box.d, z + FLOOR_Z - .22, .22);
  } });
}

// Losing the roof exposes the porcelain wing's reverse side. Retain
// some of the glazed dado below a chipped, sooty edge of brickwork.
function porcelainRemnant(g: Graphics, b: Building, c: Cell, alpha: number) {
  const n = c.exterior.north, size = b.cellSize;
  const x = b.x + c.gx * size, y = b.y + c.gy * size;
  const at = (u: number, h: number, depth = WALL_THICK) => ({
    x: x + (n ? u*size : depth), y: y + (n ? depth : u*size), z: h,
  });
  const i = n ? c.gx : c.gy;
  const course = (j: number) => Math.max(.92, 2.17 - .27*j + .18*Math.sin(5*j + (n ? 3 : 0)));
  const high = course(i), low = course(i+1);
  const split = .27 + ((i*7 + (n ? 3 : 1)) % 11) * .043;
  const chip = .11 + .16 * Math.abs(Math.cos(8*i));
  const strip = (u: number, v: number, h: number, k: number, color: number) =>
    drawWorldPoly(g, [at(u,h), at(v,h), at(v,k), at(u,k)], color, alpha);
  for (const [u,v,h,k] of [[0,split,high,high-chip],[split,split+.17,high-chip,low],[split+.17,1,low,low]]) {
    drawWorldPoly(g, [at(u,0),at(v,0),at(v,k),at(u,h)], n ? 0x603d35 : 0x885245, alpha);
    drawWorldPoly(g, [at(u,h,0),at(v,k,0),at(v,k),at(u,h)], 0xc69c76, alpha);
  }
  drawWorldPoly(g, [at(1,0,0), at(1,0), at(1,low), at(1,low,0)], 0x503a38, alpha);
  strip(0,1,.15,.83,n ? 0x2f5253 : 0x39706b);
  strip(0,1,.16,.29,0x283b3b);
  strip(0,1,.78,.87,n ? 0xb1aa92 : 0xe1cea4);
  strip(.45,.49,.28,.78,0x264749);
  if (low > 1.32 && high > 1.32) strip(.03,.86,1.05,1.125,0x492f2d);
  drawWorldPoly(g, [at(split,high-chip),at(split+.15,.68),at(split-.05,.42),at(split+.05,.71)], 0x282528,alpha);
}

function pushWallStub({ b, cmds, localFade }: InteriorPass, cell: Cell): void {
  const cs = b.cellSize, x = b.x + cell.gx * cs, y = b.y + cell.gy * cs;
  const north = cell.exterior.north;
  const w = north ? cs : WALL_THICK, d = north ? WALL_THICK : cs;
  const alpha = localFade(`stub:${cell.floor}:${cell.gx}:${cell.gy}`, x, y, w, d,
    cell.floor * FLOOR_Z, (cell.floor + 1) * FLOOR_Z);
  const mat = cell.material;
  const stable = b.silos ? cityArt?.siloLiningPaint(b, cell) : undefined;
  cmds.push({ paintAlpha: alpha, floor:cell.floor, kind: "stub", stationaryId: stable?.stationaryId, interiorPaint: stable?.interiorPaint,
    // At the rear of a stripped storey the next slab starts at the far
    // corner of this tile. A midpoint sort cuts a triangle out of every
    // slab above it. Place the lining between its floor and its ceiling.
    depth: b.roofImpact
      ? depthKey(x, y, cell.floor * FLOOR_Z + FLOOR_H) + 1
      : depthKey(x + w / 2, y + d / 2, cell.floor * FLOOR_Z), run: g => {
    if (b.victoryReplay && b.archetypeId === 'bmo-porcelain' && b.roofs.some(r => r.state === 'gone')) {
      porcelainRemnant(g, b, cell, alpha);
      return;
    }
    drawIsoBox(g, x, y, w, d, cell.floor * FLOOR_Z, FLOOR_Z - cell.sag * .38,
      topFaceColor(mat), wallFaceColor(mat, "south"), wallFaceColor(mat, "east"), mat === 'glass' ? alpha * .28 : alpha);
    const art = storeys(b);
    if (art) art.lining(g,b,cell,alpha);
    else if (utilities?.has(b)) utilities.lining(g,b,cell,alpha);
    else if (farms?.farm(b)) farms.lining(g, b, cell, alpha);
    else if (civic(b)) civicLining(g,b,cell,alpha);
    else if (elevation(b) || estate?.style(b)) lining(g, b, cell, alpha);
    // On a rear wall this lining is the only visible face. Corner cells
    // already carry the impact on their south or east facade.
    if (!cell.floor && !cell.silo && !cell.exterior.south && !cell.exterior.east) {
      const wear = impactWear(cell.hp, cell.maxHp);
      if (wear) drawFaceCracks(g, 1, cell.gx * 13 + cell.gy * 7,
        north ? x : x + w, north ? y + d : y, x + w, y + d, .26,
        wear === 2 ? 2.25 : cell.state === 'cracked' ? 1.7 : 1.1, alpha);
    }
  } });
}

/** Upper floors must sort locally: a room-sized polygon sorts behind near ground objects. */
type Spans = ReturnType<typeof interiorFloorCoverage>["spans"];
const floorSplits = new WeakMap<Spans, Spans>();
function floorSpans(spans: Spans): Spans {
  const hit = floorSplits.get(spans);
  if (hit) return hit;
  const split = spans.flatMap(span => span.floor === 0 ? [span] :
    Array.from({ length: span.gy1 - span.gy0 + 1 }, (_, iy) =>
      Array.from({ length: span.gx1 - span.gx0 + 1 }, (_, ix) => ({ ...span,
        gx0: span.gx0 + ix, gx1: span.gx0 + ix, gy0: span.gy0 + iy, gy1: span.gy0 + iy }))).flat());
  floorSplits.set(spans, split);
  return split;
}

// A structural step increments the whole building revision even when only
// the roof moved. Encode the actual inputs to the slab paint per tile, with
// no hash collisions: broken edges, overhead light, wall and column contacts.
function slabPaint(b: Building, span: InteriorFloorSpan, coverage: InteriorPass["coverage"]): string {
  const cover = overhead(b), sun = daylight(), f = span.floor;
  const dx = Math.round(sun.dx * FLOOR_Z / b.cellSize), dy = Math.round(sun.dy * FLOOR_Z / b.cellSize);
  const {hasFloor} = coverage;
  const hit = b.roofImpact;
  let paint = hit?.floor === f ? [hit.x, hit.y, hit.dx, hit.dy].join(",") + "|" : "";
  for (let gy = span.gy0; gy <= span.gy1; gy++) for (let gx = span.gx0; gx <= span.gx1; gx++) {
    const cell = b.grid[f]![gx]?.[gy], sx = gx - dx, sy = gy - dy;
    let bits = (hasFloor(gx-1,gy,f) ? 1 : 0) | (hasFloor(gx+1,gy,f) ? 2 : 0) |
      (hasFloor(gx,gy-1,f) ? 4 : 0) | (hasFloor(gx,gy+1,f) ? 8 : 0);
    if (cover[gy*b.w+gx]! > f) bits |= 16;
    if (sx >= 0 && sy >= 0 && sx < b.w && sy < b.d && cover[sy*b.w+sx]! > f) bits |= 32;
    if (cell && cellPresent(cell)) bits |= cell.cladding?.hp === 0 ? 128 : 64;
    paint += String.fromCharCode(bits);
  }
  return paint;
}

function pushFloorSpan({ b, cmds, localFade, maxFloor, coverage, trackPaint }: InteriorPass, span: ReturnType<typeof interiorFloorCoverage>["spans"][number]): void {
  if (span.floor > maxFloor || (!b.openDecks && !paintsFloorSlab(span.floor))) return;
  const cs = b.cellSize;
  const alpha = localFade(`floor:${span.floor}:${span.gx0}:${span.gy0}`, b.x + span.gx0 * cs,
    b.y + span.gy0 * cs, (span.gx1 - span.gx0 + 1) * cs, (span.gy1 - span.gy0 + 1) * cs,
    span.floor * FLOOR_Z, span.floor * FLOOR_Z + FLOOR_H);
  cmds.push({
    paintAlpha: alpha, floor:span.floor, kind: "floor",
    interiorPaint: trackPaint ? slabPaint(b, span, coverage) : undefined,
    stationaryId: trackPaint ? `slab:${span.floor}:${span.gx0}:${span.gy0}:${span.gx1}:${span.gy1}:${span.finish}` : undefined,
    depth: interiorFloorPainterDepth(b, span) - (b.openDecks ? 100 : 0),
    run: (g) => {
      drawInteriorFloorSpan(g,b,span,alpha,coverage.hasFloor);
      if (b.authoredBlocks) {
        const tiles = floorIndex(b);
        for (let y = span.gy0; y <= span.gy1; y++) for (let x = span.gx0; x <= span.gx1; x++) {
          const p = tiles.at(span.floor,x,y)?.block;
          if (!p || p.kind === 'prop') continue;
          const top = blockColor(p), h = p.kind === 'slab' ? p.height ?? FLOOR_H : FLOOR_H;
          drawIsoBox(g, b.x + x*cs, b.y + y*cs, cs, cs, span.floor*FLOOR_Z, h,
            top, shade(top,.65), shade(top,.82), alpha);
        }
      }
      drawFloorDesigns(g,b,span,alpha);
      // Upper spans are split per tile. Damage therefore disappears with
      // its supporting tile and stays behind the walls and falling signs.
      if (span.floor > 0 && b.roofImpact?.floor === span.floor)
        cityArt?.roofScars(g, b, span.gx0, span.gy0, alpha);
      if (!span.floor && cityArt && b.visualRevision>0) {
        for(let y=span.gy0;y<=span.gy1;y++) for(let x=span.gx0;x<=span.gx1;x++)
          if (!b.authoredBlocks || !floorIndex(b).at(span.floor,x,y)?.block) cityArt.floorScars(g,b,x,y,alpha);
      }
    },
  });
}

/** Fixtures show on an exposed floor, or anywhere when the interior is revealed. */
function pushFixture({ b, cmds, localFade, maxFloor, coverage, reveal, trackPaint }: InteriorPass, fixture: InteriorFixture, replay = false): void {
  if (fixture.broken || fixture.floor > maxFloor) return;
  const exposed = fixture.support.some(s => coverage.hasFloor(s.gx, s.gy, fixture.floor));
  if (!reveal && !exposed) return;
  // In the replay the roof starts to press down on the counter before
  // stepInteriors breaks it. Only compress a counter under a falling bay.
  let opacity = 1;
  if (replay && fixture.kind === "counter" && !b.loft) {
    let contact = 0;
    for (const roof of b.roofs) {
      if (roof.state !== "falling" || roof.floor !== fixture.floor || roof.fallT <= .76) continue;
      if (roofCoverage(roof).some(c => fixture.support.some(s => s.gx === c.gx && s.gy === c.gy)))
        contact = Math.max(contact, (roof.fallT - .76) / .24);
    }
    if (contact > 0) {
      contact = Math.min(1,contact);
      const crush = contact * contact * (3 - 2 * contact);
      fixture = { ...fixture, h: fixture.h * (1 - .91 * crush) };
      opacity = 1 - crush * crush;
    }
  }
  const alpha = opacity * localFade(`fixture:${fixture.id}`, fixture.x, fixture.y, fixture.w, fixture.d,
    fixture.floor * FLOOR_Z, fixture.floor * FLOOR_Z + fixture.h);
  let depth = fixtureDepth(fixture);
  if ((storeys(b) || civic(b)?.station || utilities?.has(b) || farms?.farm(b)) && reveal && maxFloor > 0 && fixture.support.length) {
    // Place long benches before the overlying wing. On the visible floor
    // place long shelves after all their supporting tiles, even across a split.
    const corner = fixture.floor === Math.min(maxFloor, b.floors - 1) ? Math.max : Math.min;
    depth = corner(...fixture.support.map(({ gx, gy }) =>
      depthKey(b.x + gx*b.cellSize, b.y + gy*b.cellSize, fixture.floor*FLOOR_Z + .5)));
  } else if ((elevation(b) && (fixture.kind === "partition" || (fixture.kind === "staircase" && fixture.w > fixture.d))) ||
      (b.archetypeId === "textile-mill" && fixture.kind === "machine")) {
    // Keep stair and partition ends behind the surviving brickwork.
    depth = depthKey(fixture.x,fixture.y,fixture.floor*FLOOR_Z+.5);
  }
  cmds.push({
    paintAlpha: alpha, floor:fixture.floor, kind: fixture.kind === "partition" ? "partition" : "fixture", depth,
    stationaryId: trackPaint ? "fixture:" + fixture.id : undefined,
    interiorPaint: trackPaint ? [fixture.x, fixture.y, fixture.w, fixture.d, fixture.h,
      fixture.floor, fixture.heading, fixture.hp, fixture.pose.crush].join(":") : undefined,
    run: (g) => drawInteriorFixture(g, b, fixture, alpha, true),
  });
}
