import { mosqueArt } from "./mosqueRegistry";
import { storeys } from "./storeys";
import { utilities } from "./utilities/registry";
import { farms } from "./farms/registry";
import { estate } from "./estate/registry";
import { civic } from "./civicStyle";
import { civicDeck, civicRidge } from "./civicRoof";
import { address,elevation } from "./homeStyles";
import { housePanel,brickFlue,flueOrigin } from "./homeRoofs";
import { roofLights } from "./industrial";
import { canopyPanel } from "./serviceBays";
import type { Graphics } from "pixi.js";
import { applyBrokenRoofEdge, displacedRoofVerts, roofHeightAt, sawtoothClosures, sectionOwnsRidge } from "../structure/roof";
import type { Building, RoofSection } from "../structure/types";
import { worldToScreen } from "../world/iso";
import { drawIsoBox, drawSlopedQuad, drawWorldPoly, PAL } from "./drawIso";
import { drawRoofFrame, roofShowsFrame } from "./interiorDraw";
import { daylight, illuminate, roofSlopeLight } from "./lighting";
import { blockColor } from "../structure/blockPlan";
import { shade } from "./palette";
import { flatRoofTone } from "./roofFinish";

type Vert = { x: number; y: number; z: number };
interface RoofColors { top: number; edge: number }

/** Roof slab thickness: the underside and the edges hang this far below the covering. */
const ROOF_THICK = 0.14;

export function chimneyWorld(b: Building): Vert | null {
  if (elevation(b) && b.roof === "gable") return flueOrigin(b);
  const live = b.roofs.some((r) => r.state === "intact" || r.state === "sagging");
  if (!live) return null;
  const cs = b.cellSize;
  const w = 0.32;
  const d = 0.32;
  const x = b.x + (b.w - 0.55) * cs;
  const y = b.y + 0.12;
  const samples = [
    roofHeightAt(b, x, y),
    roofHeightAt(b, x + w, y),
    roofHeightAt(b, x + w, y + d),
    roofHeightAt(b, x, y + d),
  ].filter((z): z is number => z != null);
  if (samples.length === 0) return null;
  return { x, y, z: Math.min(...samples) - 0.03 };
}

export function drawChimney(g: Graphics, ch: Vert, alpha: number, b?: Building): void {
  if (b) {
    // Short strips follow the actual pitched surface and stop at a hole or eave.
    const sun = daylight();
    const side = (x: number, y: number, k: number) => {
      const z = roofHeightAt(b, x, y);
      return z === null || z + k > ch.z + .85 || z < ch.z - 1 ? null : { x, y, z };
    };
    const edge = (k: number) => {
      const x = ch.x + .16 + sun.dx * k, y = ch.y + .16 + sun.dy * k;
      return [side(x + sun.y * .19, y - sun.x * .19, k), side(x - sun.y * .19, y + sun.x * .19, k)];
    };
    let [a, c] = edge(0);
    for (let k = .1; k <= 1.5; k += .1) {
      const [u, v] = edge(k);
      if (!a || !c || !u || !v) break;
      drawWorldPoly(g, [a, c, v, u], sun.shade, alpha * sun.opacity);
      a = u; c = v;
    }
  }
  if (b && elevation(b) && b.roof==="gable") return brickFlue(g,b,ch,alpha);
  drawIsoBox(g, ch.x, ch.y, 0.32, 0.32, ch.z, 0.85, PAL.brick, PAL.brickDark, PAL.brick, alpha);
}

/** Corrugated iron on an island: rust red, faded green, seafoam, bare galvanised or pale blue, by the building's own roll. */
const ISLAND_ROOFS: readonly number[] = [0xa8503a, 0x6f9672, 0x8fc0b4, 0xb7c2c4, 0x8eb4d0, 0xc46a4a];

function islandRoofTone(seed: number): [number, number] {
  const base = ISLAND_ROOFS[(seed >>> 3) % ISLAND_ROOFS.length]!;
  return [base, shade(base, 0.66)];
}

/** Clay barrel tile, standing-seam metal or shingle for a pitched roof; the membrane family for a flat one. */
export function roofColors(b: Building, roof: RoofSection, verts: Vert[], snow: boolean): RoofColors {
  if (roof.material === 'glass') return { top: PAL.glassLit, edge: PAL.glass };
  if (roof.style === "flat" && !b.canopy && (!snow || roof.material !== "metal")) return flatRoofTone(b, snow);
  const slope = roofSlopeLight(verts);
  const plane = (color: number, response: number) => illuminate(color, Math.max(-1, Math.min(1, .24 + slope * 2.2)), response);
  if (snow && roof.material !== "metal" && b.roof !== "shed") return { top: plane(PAL.roofSnow, .65), edge: 0x9aa6b0 };
  const covering = roofCovering(b, roof);
  if (covering === "barrel-tile" || covering === "metal-seam") {
    const [base, dark] = covering === "barrel-tile" ? [PAL.roofTile, PAL.roofTileDark] : b.region?.roofs === "island" ? islandRoofTone(b.region.seed) : [PAL.roofSeamMetal, PAL.roofSeamMetalDark];
    return { top: plane(base, covering === "metal-seam" ? 1.45 : 1.2), edge: dark };
  }
  if (roof.material === "metal" || b.roof === "shed") return { top: plane(PAL.roofMetal, 1.55), edge: PAL.metalDark };
  if (b.roof === "flat") return { top: PAL.roofFelt, edge: PAL.metalDark };
  const hall = civic(b);
  if (hall) return { top: plane(hall.trim, 1.18), edge: shade(hall.trim, .58) };
  const home=elevation(b);
  if(home) {
    const slate=address(b,2);
    const tile=slate<.2 ? 0x535c64 : slate>.85 ? 0x805642 : home[1];
    return {top:plane(tile,1.18),edge:shade(tile,.58)};
  }
  return { top: plane(PAL.roofShingle, 1.35), edge: PAL.roofShingleDark };
}

function roofCovering(b: Building, roof: RoofSection) {
  const local = b.kind === "house" && roof.style === "gable" ? b.region?.roofs : undefined;
  return b.roofForm?.covering ?? (local === "southwest" ? "barrel-tile" :
    local === "subtropical" || local === "island" ? "metal-seam" : "shingle");
}

/** Tile courses or standing seams running from ridge to eave on a regional pitched roof. */
function drawCoveringRibs(g: Graphics, b: Building, roof: RoofSection, verts: Vert[], edge: number, alpha: number): void {
  const covering = roofCovering(b, roof);
  if (roof.material === "glass" || roof.style === "flat" || covering === "adobe" || verts.length !== 4) return;
  const ranked = verts.map((v, i) => ({ v, i })).sort((a, c) => c.v.z - a.v.z);
  if (ranked[0]!.v.z - ranked[3]!.v.z < 0.05) return;
  const [r0, r1] = [ranked[0]!, ranked[1]!], [e0, e1] = [ranked[2]!, ranked[3]!];
  // Pair each ridge corner with the eave corner on its own side of the plane.
  const near = (a: Vert, c: Vert) => Math.hypot(a.x - c.x, a.y - c.y);
  const straight = near(r0.v, e0.v) + near(r1.v, e1.v) <= near(r0.v, e1.v) + near(r1.v, e0.v);
  const [ea, eb] = straight ? [e0.v, e1.v] : [e1.v, e0.v];
  // Lap courses cross the slope, metal seams run down it.
  const lap = covering === "shingle" && roof.material !== "metal" && b.roof !== "shed";
  const ribs = Math.min(10, Math.ceil((lap ? near(r0.v, ea) : near(r0.v, r1.v)) / (covering === "metal-seam" ? 0.65 : 0.43)));
  const [a, b1, c, d] = lap ? [r0.v, ea, r1.v, eb] : [r0.v, r1.v, ea, eb];
  for (let n = 1; n <= ribs; n++) {
    const t = n / (ribs + 1);
    const point = (v: Vert, w: Vert) => worldToScreen(v.x + (w.x - v.x) * t, v.y + (w.y - v.y) * t, v.z + (w.z - v.z) * t);
    const p = point(a, b1), q = point(c, d);
    g.moveTo(p.x, p.y).lineTo(q.x, q.y);
  }
  g.stroke({ color: edge, width: 1, alpha: alpha * (lap ? 0.38 : 0.55) });
}

function ridgeKey(ridge: NonNullable<RoofSection["ridge"]>): string {
  return `${ridge.ax}:${ridge.ay}:${ridge.az}:${ridge.bx}:${ridge.by}:${ridge.bz}`;
}

/** One roof panel. `snow` caps it white: winter, in a climate that allows snow. `detail` adds tile courses and seams. */
export function drawRoofBay(g: Graphics, b: Building, roof: RoofSection, alpha: number, snow = false, detail = true, moved?: Vert[], prepared?: (g: Graphics) => boolean, mask?: number): void {
  if (storeys(b)?.panel(g, b, roof, alpha, snow, detail)) return;
  if (utilities?.panel(g,b,roof,alpha,snow,detail)) return;
  if (farms?.panel(g, b, roof, alpha, snow, detail)) return;
  if (estate?.panel(g,b,roof,alpha,snow,detail)) return;
  const pose = moved ?? displacedRoofVerts(roof);
  const drawn = new Set<string>();
  drawRoofSection(g, b, roof, alpha, drawn, snow, detail, pose, mask, () => {
    if (roof.material === 'glass' || roof.state === 'falling' || roof.state === 'sagging' ||
        (mask === undefined ? roofShowsFrame(b, roof) : mask)) {
      if (!prepared?.(g)) drawRoofFrame(g, b, roof, alpha * 0.92, pose);
    }
  });
}

function drawRoofSection(
  g: Graphics,
  b: Building,
  roof: RoofSection,
  alpha: number,
  drawnRidges: Set<string>,
  snow: boolean,
  detail: boolean,
  pose: Vert[],
  mask: number | undefined,
  beforeCover?: () => void,
): void {
  const verts = applyBrokenRoofEdge(b, roof, pose, mask);
  const cols = roofColors(b, roof, verts, snow);
  if (roof.block && !snow) {
    cols.top = blockColor(roof.block);
    cols.edge = shade(cols.top, .65);
  }
  // Let cracks open with separation. Avoid flashing the whole supporting
  // grid through the membrane the instant a row of tiles loses support.
  const separation = b.victoryReplay && roof.style === 'flat' ? Math.min(1, roof.fallT * 4) : 1;
  const faded = alpha * (roof.state === "falling" ? 1 - .1 * separation : 1) * (roof.material === 'glass' ? .28 : 1);
  // A brand fascia paints the eave band of a flat or canopy roof; the underside keeps the roof's own edge colour.
  const rim = roof.style === "flat" ? b.fasciaColor ?? cols.edge : cols.edge;
  drawSawtoothClosures(g, roof, cols.edge, faded);
  if (!roof.bay) {
    // A flat slab's underside draws slightly fainter than its edges.
    drawRoofSlab(g, verts, cols.edge, faded, faded * 0.95, rim, roof.block?.height);
    beforeCover?.();
    drawSlopedQuad(g, verts, cols.top, cols.edge, faded);
  } else if (verts.length === 4) {
    drawFoldedBay(g, b, roof, verts, cols, faded, beforeCover, rim);
  } else {
    drawSlopedQuad(g, verts, cols.top, cols.edge, faded);
  }
  if (detail && !snow && roof.state === "intact" && roof.sag === 0) drawCoveringRibs(g, b, roof, verts, cols.edge, faded);
  if (b.archetypeId === "service-station-canopy" && roof.state === "intact" && !roof.sag && !snow)
    canopyPanel(g,b,roof,faded);
  if (!snow && roof.style !== "flat" && !roof.hip) roofLights(g,b,roof,faded);
  drawRidgeCap(g, b, roof, cols.edge, faded, drawnRidges);
  if (detail && (b.kind === "house" || civic(b))) housePanel(g,b,roof,faded,snow,cols.top);
  mosqueArt?.mosqueRoof(g, b, roof, faded, snow);
  if (civic(b)) {
    if (roof.style === "flat") civicDeck(g, b, roof, faded, snow);
    else civicRidge(g, b, roof, faded, snow);
  }
}

/** Sawtooth end closures, with mullions across the glazed ones. */
function drawSawtoothClosures(g: Graphics, roof: RoofSection, edge: number, faded: number): void {
  for (const closure of sawtoothClosures(roof)) {
    drawWorldPoly(g, closure.verts, closure.glass ? PAL.glassLit : edge, faded);
    if (!closure.glass) continue;
    const [a, b0, c, d] = closure.verts;
    for (const t of [.25, .5, .75]) {
      const p = worldToScreen(a!.x + (b0!.x - a!.x) * t, a!.y + (b0!.y - a!.y) * t, a!.z + (b0!.z - a!.z) * t);
      const q = worldToScreen(d!.x + (c!.x - d!.x) * t, d!.y + (c!.y - d!.y) * t, d!.z + (c!.z - d!.z) * t);
      g.moveTo(p.x, p.y).lineTo(q.x, q.y).stroke({ color: PAL.frame, width: 1, alpha: faded });
    }
  }
}

/** Underside and edge faces of a roof face, so it reads as a slab rather than a sheet. */
function drawRoofSlab(g: Graphics, face: Vert[], edge: number, alpha: number, underAlpha = alpha, rim = edge, thickness = ROOF_THICK): void {
  const under = face.map((v) => ({ ...v, z: v.z - thickness }));
  drawSlopedQuad(g, under.slice().reverse(), edge, edge, underAlpha);
  for (let i = 0; i < face.length; i++) {
    const n = (i + 1) % face.length;
    drawSlopedQuad(g, [face[i]!, face[n]!, under[n]!, under[i]!], rim, rim, alpha);
  }
}

/** A falling bay buckles along its middle into two folded halves. */
function drawFoldedBay(g: Graphics, b: Building, roof: RoofSection, verts: Vert[], cols: RoofColors, faded: number, beforeCover?: () => void, rim = cols.edge): void {
  // Shrinking the torn covering slightly reveals the short steel members underneath.
  const cx = verts.reduce((s, v) => s + v.x, 0) / 4;
  const cy = verts.reduce((s, v) => s + v.y, 0) / 4;
  const exposed = roofShowsFrame(b, roof);
  const inset = exposed ? .055 * (1 - roof.fallT) : 0;
  const cover = verts.map(v => ({ ...v, x: v.x + (cx - v.x) * inset, y: v.y + (cy - v.y) * inset }));
  const [a, b0, c, d] = cover as [Vert, Vert, Vert, Vert];
  const buckle = (roof.sag * .22 + Math.sin(roof.fallT * Math.PI) * .18) * (1 - roof.fallT);
  const mid = (p: Vert, q: Vert) => ({ x: (p.x + q.x) / 2, y: (p.y + q.y) / 2, z: Math.max(.16, (p.z + q.z) / 2 - buckle) });
  const ab = mid(a, b0), dc = mid(d, c);
  // Give each folded half its own underside, rather than a rigid slab across the crease.
  for (const face of [[a, ab, dc, d], [ab, b0, c, dc]]) drawRoofSlab(g, face, cols.edge, faded, faded, rim);
  beforeCover?.();
  drawSlopedQuad(g, [a, ab, dc, d], cols.top, cols.top, faded);
  drawSlopedQuad(g, [ab, b0, c, dc], shade(cols.top, 1 - buckle * .2), cols.top, faded);
  const p = worldToScreen(ab.x, ab.y, ab.z), q = worldToScreen(dc.x, dc.y, dc.z);
  g.moveTo(p.x, p.y).lineTo(q.x, q.y).stroke({ color: cols.edge, width: .6, alpha: faded * .25 });
}

/** A shared ridge is capped once, by the section that owns it. */
function drawRidgeCap(g: Graphics, b: Building, roof: RoofSection, edge: number, faded: number, drawnRidges: Set<string>): void {
  const r = roof.ridge;
  if (!r || roof.state === "falling" || !sectionOwnsRidge(b, roof)) return;
  const key = ridgeKey(r);
  if (drawnRidges.has(key)) return;
  drawnRidges.add(key);
  const sag = roof.sag * 0.35;
  drawSlopedQuad(
    g,
    [
      { x: r.ax, y: r.ay, z: r.az + 0.05 - sag },
      { x: r.bx, y: r.by, z: r.bz + 0.05 - sag },
      { x: r.bx, y: r.by, z: r.bz - 0.02 - sag },
      { x: r.ax, y: r.ay, z: r.az - 0.02 - sag },
    ],
    illuminate(shade(edge, 1.42), .8),
    edge,
    faded,
  );
}
