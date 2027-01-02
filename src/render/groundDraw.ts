import { drawSchoolGround } from "./schoolGround";
import { DUST_TINT } from "../fx/particles";
import { pointInPoly } from "../game/math";
import type { Graphics } from "pixi.js";
import type { FieldCropId } from "../world/biomes";
import { CHURN_SWATH, CHURN_TRACK, fieldRunCenter, forEachFieldRun } from "../world/fields";
import { SOILS } from "../world/climate";
import { trackColor, type GroundCondition } from "../world/groundCondition";
import type { SeasonId } from "../world/season";
import { groundPatchContains } from "../world/terrain";
import type { FieldFeature, TerrainFeature } from "../world/terrainFeatures";
import type { Material } from "../structure/materials";
import type { CollapsedSite, GroundKind, GroundMark, GroundPatch, SiteMarkKind } from "../structure/types";
import { coverColor, coverDark, type GroundTone } from "./coverPalette";
import { drawGroundPoly, drawIsoBox, drawOrientedGround, drawOrientedIsoBox, drawWorldPoly, PAL } from "./drawIso";
import { ISO_H, ISO_W, ISO_Z } from '../game/constants';
import { currentGround, groundZ, groundPoint as worldToScreen } from "./groundProjection";
import { drawMesaShadow, drawWash } from "./landformDraw";
import { shade } from "./palette";
import { illuminate } from "./lighting";

const SITE_MARK_STYLE: Record<SiteMarkKind, { color: number; alpha: number }> = {
  dirt: { color: PAL.lotDark, alpha: 0.4 },
  slab: { color: PAL.concrete, alpha: 0.62 },
  crack: { color: PAL.crack, alpha: 0.55 },
  outline: { color: PAL.foundation, alpha: 0.7 },
  ridge: { color: PAL.concreteDark, alpha: 0.62 },
  remnant: { color: PAL.brickDark, alpha: 0.62 },
};

export function drawCollapsedSite(g: Graphics, site: CollapsedSite): void {
  drawGroundPoly(g, site.x + 0.04, site.y + 0.04, site.w - 0.08, site.d - 0.08, PAL.lotDark, 0.28);
  for (const mark of site.marks) {
    const { color, alpha } = SITE_MARK_STYLE[mark.kind];
    if (mark.kind === "ridge" || mark.kind === "remnant") {
      const timber = site.foundationMaterial === "wood";
      const cap = timber ? PAL.plankDark : color;
      drawGroundPoly(g, mark.x - .08, mark.y - .08, mark.w + .16, mark.d + .16, PAL.lotDark, .54);
      drawIsoBox(g, mark.x, mark.y, mark.w, mark.d, 0, mark.z, cap, shade(cap, .54), shade(cap, .77), alpha);
      if (mark.kind === "remnant") {
        drawIsoBox(g, mark.x, mark.y, mark.w, mark.d, mark.z, .045, shade(cap, 1.24), cap, cap, alpha);
      }
    } else {
      drawGroundPoly(g, mark.x, mark.y, mark.w, mark.d, color, alpha);
    }
  }
}

/** A household's enduring ground works. Furniture and loose items are drawn separately. */
function drawFinish(g: Graphics, p: GroundPatch, snow: boolean): void {
  const { x, y, w, d, finish } = p;
  const fill = (a: number, b: number, width: number, depth: number, color: number, alpha = 1) =>
    drawGroundPoly(g, x + a, y + b, width, depth, illuminate(color, .42), alpha, p.z);
  const timber = finish === "deck", mat = finish === "mat";
  fill(0, 0, w, d, snow ? 0xb2c6d4 : timber ? 0x694631 : mat ? 0x442e24 : 0x817668);
  if (mat) {
    fill(.05, .05, w - .1, d - .1, snow ? 0xdce9ed : 0xbc7849);
    fill(.14, .12, w - .28, .045, 0x693f34);
    return;
  }
  const n = Math.ceil(d / (timber ? .29 : 1.14)), m = timber ? 1 : Math.ceil(w / 1.1);
  const base = snow ? 0xe2eceb : timber ? 0xc58e5b : finish === "grit" ? 0xae9d84 : 0xc2b9a8;
  for (let i = 0; i < n; i++) for (let j = 0; j < m; j++) {
    fill(j * w / m + .02, i * d / n + .018, w / m - .04, d / n - .036,
      shade(base, .91 + ((i * 7 + j + p.seed) % 4) * .03));
  }
  if (finish === "oil" && !snow) for (let i = 0; i < 6; i++) {
    fill(w * .33 + .16 * Math.sin(i * 5), d * .41 + .24 * Math.cos(i), .35, .19, 0x3b342d, .43);
  }
}

/** `season` is the paint season (`Town.look`); `tone` carries ice and soil, and absent means snow cover freezes water. */
export function drawCover(g: Graphics, patch: GroundPatch, condition: GroundCondition, season: SeasonId = "summer", tone?: GroundTone): void {
  if (patch.underDrive) return;
  if (patch.campus) return drawSchoolGround(g, patch, condition === "snow");
  if (patch.finish) return drawFinish(g, patch, condition === "snow");
  const base = coverColor(patch.cover, condition, season, tone);
  const lawn = patch.parcel && patch.cover === "grass" && condition !== "snow";
  // The terrain pass blends lawns into the verge. Keep hard covers and parcel details crisp.
  if (!lawn || !tone) drawCoverFill(g, patch, base);
  if (patch.cover.startsWith("field-")) {
    drawFieldRows(g, patch, condition, season);
    return;
  }
  if (patch.cover === "water") {
    if (tone ? tone.frozen : condition === "snow") drawIceCracks(g, patch);
    return;
  }
  if (patch.cover === "forest-floor") return;
  if (patch.parcel && condition !== "snow") drawParcel(g, patch, season);
  drawCoverSpeckle(g, patch, coverDark(patch.cover, condition, season, tone));
}

function drawCoverFill(g: Graphics, patch: GroundPatch, color: number): void {
  if (patch.poly && patch.poly.length >= 3) {
    drawWorldPoly(g, patch.poly.map((p) => ({ x: p.x, y: p.y, z: patch.z })), color, 1);
  } else if (Math.abs(patch.heading) > 0.05) {
    drawOrientedGround(g, patch.x + patch.w * 0.5, patch.y + patch.d * 0.5, patch.heading, patch.w, patch.d, color, 1, patch.z);
  } else {
    drawGroundPoly(g, patch.x, patch.y, patch.w, patch.d, color, 1, patch.z);
  }
}

function drawCoverSpeckle(g: Graphics, patch: GroundPatch, dark: number): void {
  const speckle = patch.z < 0 ? 1 : Math.min(40, Math.max(4, Math.floor((patch.w * patch.d) / 18)));
  for (let i = 0; i < speckle; i++) {
    const gx = patch.x + ((i * 17 + (patch.seed % 13)) % 97) * 0.12 * (patch.w / 8);
    const gy = patch.y + ((i * 29 + (patch.seed % 17)) % 89) * 0.1 * (patch.d / 8);
    if (gx > patch.x + patch.w || gy > patch.y + patch.d) continue;
    if (!groundPatchContains(patch, gx + 0.16, gy + 0.13)) continue;
    drawGroundPoly(g, gx, gy, 0.32, 0.26, dark, 0.2, patch.z);
  }
}

function drawIceCracks(g: Graphics, patch: GroundPatch): void {
  const cracks = 3 + (patch.seed % 3);
  for (let i = 0; i < cracks; i++) {
    const ox = ((patch.seed * (i + 3)) % 97) / 97;
    const oy = ((patch.seed * (i + 5)) % 89) / 89;
    drawGroundPoly(g, patch.x + ox * patch.w * 0.7, patch.y + oy * patch.d * 0.7, patch.w * 0.28, 0.06, 0x4a6274, 0.45, patch.z + 0.01);
  }
}

const FIELD_ROW_THICKNESS: Partial<Record<GroundPatch["cover"], number>> = { "field-tilled": 0.1, "field-stubble": 0.08, "field-mature": 0.12 };

function drawFieldRows(g: Graphics, patch: GroundPatch, condition: GroundCondition, season: SeasonId): void {
  if (patch.poly && patch.poly.length >= 3) return;
  const gap = patch.cover === "field-mature" ? 1.35 : 1.05;
  const rows = Math.min(7, Math.max(3, Math.floor(patch.d / gap)));
  const color = coverDark(patch.cover, condition, season);
  const thick = FIELD_ROW_THICKNESS[patch.cover] ?? 0.1;
  const z = patch.z + 0.006;
  for (let i = 0; i < rows; i++) {
    const t = (i + 0.5) / rows - 0.5;
    const fx = Math.cos(patch.heading);
    const fy = Math.sin(patch.heading);
    const cx = patch.x + patch.w * 0.5 - fy * t * patch.d;
    const cy = patch.y + patch.d * 0.5 + fx * t * patch.d;
    drawOrientedGround(g, cx, cy, patch.heading, patch.w * 0.9, thick, color, patch.cover === "field-tilled" ? 0.28 : 0.36, z);
  }
}

export function drawTerrainFeatures(g: Graphics, features: readonly TerrainFeature[], condition: GroundCondition, season: SeasonId): void {
  for (const feature of features) {
    switch (feature.kind) {
      case "forest":
        break;
      case "field":
        drawFieldCrops(g, feature, condition, season);
        drawFieldChurn(g, feature);
        break;
      case "pond":
      case "lake":
      case "river":
        break;
      case "mesa":
        drawMesaShadow(g, feature);
        break;
      case "wash":
        drawWash(g, feature, condition === "snow");
        break;
      default: {
        const _never: never = feature;
        return _never;
      }
    }
  }
}

interface CropRowStyle { top: number; left: number; right: number; h: number; thick: number; soil?: number; fruit?: CropPalette["fruit"] }
/** Growth stage as rows read on screen; autumn turns a mature crop to its harvest colour. */
type CropStage = "harvest" | "mature" | "short" | "bare";
/** Side colours and thickness come in [grown, young] pairs; a harvest crop counts as grown. */
interface CropPalette {
  top: Record<CropStage, number>; h: Record<CropStage, number>; left: [number, number]; right: [number, number]; thick: [number, number];
  /** Bare soil showing between the rows, laid under each one. */
  soil?: number;
  /** Fruit standing out of a grown row, one every `pitch` along it. */
  fruit?: { top: number; left: number; right: number; size: number; h: number; pitch: number };
}

const CROP_PALETTES: Record<FieldCropId, CropPalette> = {
  corn: {
    top: { harvest: 0xc4a024, mature: 0x6f9a38, short: 0x5a8a34, bare: 0x6a5a30 },
    h: { harvest: 0.36, mature: 0.28, short: 0.12, bare: 0.04 },
    left: [0x4a5a1c, 0x2e3c16], right: [0x627428, 0x3e4c1c], thick: [0.18, 0.14],
  },
  wheat: {
    top: { harvest: 0xe2c56a, mature: 0xa89448, short: 0x6e8a38, bare: 0x7a6840 },
    h: { harvest: 0.26, mature: 0.2, short: 0.1, bare: 0.04 },
    left: [0x6a5420, 0x3a3a18], right: [0x8a7030, 0x4a4a1e], thick: [0.16, 0.14],
  },
  soy: {
    top: { harvest: 0xc6a04a, mature: 0x3e7432, short: 0x4a8240, bare: 0x6a5030 },
    h: { harvest: 0.24, mature: 0.18, short: 0.1, bare: 0.04 },
    left: [0x1e401c, 0x303016], right: [0x2e5a28, 0x3e3c1c], thick: [0.18, 0.14],
  },
  // Low spiky grey-green rosettes in beds on red volcanic soil, a golden fruit on each grown plant.
  pineapple: {
    top: { harvest: 0x93a877, mature: 0x86a07c, short: 0x7c9a74, bare: 0x8a4a30 },
    h: { harvest: 0.16, mature: 0.15, short: 0.09, bare: 0.04 },
    left: [0x46584a, 0x3e4c3c], right: [0x627a62, 0x56684e], thick: [0.36, 0.26],
    soil: 0x8c3f26,
    fruit: { top: 0xe8b83a, left: 0x9a6a14, right: 0xc8922a, size: 0.17, h: 0.2, pitch: 1.1 },
  },
  // Dense cane, taller than corn, pale tassels over it when it is ready to cut.
  sugarcane: {
    top: { harvest: 0xbfc98a, mature: 0x7fbf4a, short: 0x6aa844, bare: 0x7a5430 },
    h: { harvest: 0.66, mature: 0.6, short: 0.26, bare: 0.04 },
    left: [0x3a6a24, 0x345a22], right: [0x57903a, 0x4a7a30], thick: [0.5, 0.3],
  },
  // Dryland kalo: broad heart-shaped leaves, low and deep green.
  taro: {
    top: { harvest: 0x4c9a56, mature: 0x3f8f4a, short: 0x4a9a52, bare: 0x5a4028 },
    h: { harvest: 0.22, mature: 0.22, short: 0.12, bare: 0.04 },
    left: [0x1c4a26, 0x224c28], right: [0x2c6c38, 0x306a38], thick: [0.46, 0.3],
    soil: 0x4e3826,
  },
};

const WINTER_ROW_HEIGHT: Record<FieldFeature["state"], number> = { mature: 0.12, stubble: 0.12, short: 0.08, tilled: 0.04 };

function cropRowStyle(feature: FieldFeature, condition: GroundCondition, season: SeasonId): CropRowStyle {
  if (condition === "snow") {
    return { top: 0xd0d8de, left: 0x8a9094, right: 0xa0a8ac, h: WINTER_ROW_HEIGHT[feature.state], thick: 0.2 };
  }
  const stage = cropStage(feature, season);
  const palette = CROP_PALETTES[feature.crop];
  const grown = stage === "harvest" || stage === "mature" ? 0 : 1;
  return {
    top: palette.top[stage], left: palette.left[grown], right: palette.right[grown], h: palette.h[stage], thick: palette.thick[grown],
    soil: palette.soil, fruit: grown === 0 ? palette.fruit : undefined,
  };
}

function cropStage(feature: FieldFeature, season: SeasonId): CropStage {
  if (feature.state === "mature") return season === "autumn" ? "harvest" : "mature";
  return feature.state === "short" ? "short" : "bare";
}

function drawFieldCrops(g: Graphics, feature: FieldFeature, condition: GroundCondition, season: SeasonId): void {
  if (feature.state === "tilled") return;
  const style = cropRowStyle(feature, condition, season);
  const gap = Math.max(0.9, Math.min(1.2, feature.cell * 1.4));
  const stride = feature.rows > 7 ? 2 : 1;
  const live = (i: number): boolean => (!feature.mask || !!feature.mask[i]) && !feature.churn[i];
  const width = Math.min(style.thick, gap * 0.72);
  const fx = Math.cos(feature.heading), fy = Math.sin(feature.heading);
  const soil = style.soil;
  // Every bed first, so no bed is painted over the row standing in front of it.
  if (soil !== undefined) forEachFieldRun(feature, stride, live, (_run, _row, span, center) => drawOrientedGround(g, center.x, center.y, feature.heading, span, feature.cell * stride, soil, 0.9, 0.015));
  forEachFieldRun(feature, stride, live, (_run, _row, span, center) => {
    // Keep long rows on the slope instead of bridging a hollow corner to corner.
    const pieces = currentGround() ? Math.ceil(span / 1.2) : 1;
    for (let j = 0; j < pieces; j++) {
      const u = ((j + .5) / pieces - .5) * span;
      drawOrientedIsoBox(
      g,
      center.x + fx * u,
      center.y + fy * u,
      feature.heading,
      span / pieces,
      width,
      0.012,
      style.h,
      style.top,
      style.left,
      style.right,
      feature.state === "stubble" ? 0.7 : 1,
    );
    }
    const fruit = style.fruit;
    if (!fruit) return;
    const count = Math.floor(span / fruit.pitch);
    for (let k = 0; k < count; k++) {
      const along = (k + 0.5 - count * 0.5) * fruit.pitch;
      drawOrientedIsoBox(g, center.x + fx * along, center.y + fy * along, feature.heading, fruit.size, fruit.size, 0.012 + style.h, fruit.h, fruit.top, fruit.left, fruit.right);
    }
  });
}

/** Churn mark at a field cell; a masked-out cell or the column past the end reads as none. */
function churnMark(feature: FieldFeature, row: number, col: number): number {
  const i = row * feature.cols + col;
  return col < feature.cols && (!feature.mask || feature.mask[i]) ? feature.churn[i]! : 0;
}

function drawFieldChurn(g: Graphics, feature: FieldFeature): void {
  for (let row = 0; row < feature.rows; row++) {
    let run = -1;
    let mark = 0;
    for (let col = 0; col <= feature.cols; col++) {
      const cur = churnMark(feature, row, col);
      if (run >= 0 && cur === mark) continue;
      if (run >= 0) drawChurnRun(g, feature, row, run, col - 1, mark);
      run = cur ? col : -1;
      mark = cur;
    }
  }
}

function drawChurnRun(g: Graphics, feature: FieldFeature, row: number, start: number, end: number, mark: number): void {
  const span = (end - start + 1) * feature.cell;
  const { x: cx, y: cy } = fieldRunCenter(feature, start, end, row);
  const width = mark === CHURN_SWATH ? feature.cell * 1.02 : feature.cell * 0.62;
  drawOrientedGround(
    g,
    cx,
    cy,
    feature.heading,
    span + feature.cell * 0.08,
    width,
    mark === CHURN_TRACK ? 0x8a6a38 : PAL.fieldStubble,
    0.92,
    0.016,
  );
}

const MARK_COLORS: Record<Exclude<GroundKind, "chip" | "splinter" | "season-track">, number> = {
  scrape: 0x2a2418,
  tire: 0x2c281c,
  oil: 0x1a1814,
  crack: PAL.crack,
  dust: PAL.lotDark,
  glass: 0x8aa4b0,
  scorch: 0x15110d,
};
const CHIP_MARK_COLORS: Partial<Record<Material, number>> = { wood: PAL.woodDark, brick: PAL.brickDark, metal: PAL.metalDark };

/** Tracks carry their soil tint from the sim; an untinted one falls back to loam, or packed snow in a winter look. */
function markColor(mark: GroundMark, season: SeasonId = "summer"): number {
  if (mark.tint !== undefined) return mark.tint;
  if (mark.kind === "season-track") return trackColor(season === "winter" ? "snow" : "dry", SOILS["dark-loam"]);
  if (mark.kind === "chip" || mark.kind === "splinter") return CHIP_MARK_COLORS[mark.material] ?? PAL.concreteDark;
  return MARK_COLORS[mark.kind];
}

/** A burn: a ragged soot stain, `w` across, with a blacker heart. The ragged edge comes from the mark's seed. */
const scorchLayers = [[1.42,.11],[1.21,.19],[.92,.34],[.64,.46],[.37,.32]] as const;
const dustLayers = [[1,.5],[.58,.75]] as const;
type StainMesh = Pick<import('./overviewMesh').OverviewMesh, 'polygon'>;
const scorchPath = new Array<number>(86), dustPath = new Array<number>(24);
function drawStain(g: Graphics, mark: GroundMark, color: number, mesh?: StainMesh): void {
  const burnt=mark.kind==='scorch';
  const count=burnt?43:12;
  const layers = burnt ? scorchLayers : dustLayers;
  const fx=Math.cos(mark.heading),fy=Math.sin(mark.heading);
  for (const [scale,alpha] of layers) {
    // The mesh ingests points immediately. Pixi Graphics retains the path.
    const pts = mesh ? (burnt ? scorchPath : dustPath) : new Array<number>(count * 2);
    for (let i = 0; i < count; i++) {
      const a = mark.heading + (i / count) * Math.PI * 2;
      const jag = 0.78 + (((mark.seed * (i + 3) * 2654435761) >>> 0) % 1000) / 1000 * 0.38;
      const r = .5 * scale * jag * (burnt ? 1+.16*Math.sin(5*a)+.09*Math.sin(13*a+scale*5)+.13*Math.cos(i*17+mark.seed*22) : 1);
      const along = Math.cos(a-mark.heading)*r*mark.w, across = Math.sin(a-mark.heading)*r*mark.d;
      const x = mark.x+fx*along-fy*across, y = mark.y+fy*along+fx*across;
      pts[2*i] = (x-y)*ISO_W;
      pts[2*i+1] = (x+y)*ISO_H - groundZ(x,y)*ISO_Z;
    }
    if (mesh) mesh.polygon(pts, color, mark.alpha * alpha);
    else g.poly(pts).fill({ color, alpha: mark.alpha * alpha });
  }
}

export function drawGroundMark(g: Graphics, mark: GroundMark, season: SeasonId = "summer", mesh?: StainMesh): void {
  const color = markColor(mark, season);
  if (mark.kind === "crack" && mark.w >= .48 && mark.d >= .48) {
    drawFracture(g,mark,color,season==="winter");
    return;
  }
  if (mark.kind === "scorch" || mark.kind === "dust" || mark.kind === "oil") {
    drawStain(g, mark, mark.kind === "dust" ? DUST_TINT[mark.material] ?? color : color, mesh);
    return;
  }
  const quad=groundQuad(mark.x, mark.y, mark.heading, mark.w, mark.d);
  if (mark.kind==="glass" || mark.kind==="splinter" || mark.kind==="chip") {
    quad[0]=(quad[0]+quad[2])*.5;
    quad[1]=(quad[1]+quad[3])*.5;
    if (mark.kind!=="chip" || mark.seed%2) quad.splice(2,2);
  }
  if (mesh) mesh.polygon(quad, color, mark.alpha);
  else g.poly(quad).fill({ color, alpha: mark.alpha });
  if (mark.kind === "tire" || mark.kind === "season-track") drawTreadGrooves(g, mark, color);
}

/** Grouser bars pressed across a tread impression, darker than the compacted band. */
const GROUSER_PITCH = 0.2;

function drawTreadGrooves(g: Graphics, mark: GroundMark, color: number): void {
  const fx = Math.cos(mark.heading), fy = Math.sin(mark.heading);
  const bars = Math.max(2, Math.round(mark.w / GROUSER_PITCH));
  for (let i = 0; i < bars; i++) {
    const along = ((i + 0.5) / bars - 0.5) * mark.w;
    g.poly(groundQuad(mark.x + fx * along, mark.y + fy * along, mark.heading, 0.06, mark.d * 0.92));
  }
  g.fill({ color: shade(color, 0.62), alpha: mark.alpha * 0.85 });
}

/** Screen polygon of a w (along heading) by d ground rectangle centred on (x, y). */
function groundQuad(x: number, y: number, heading: number, w: number, d: number): number[] {
  const fx = Math.cos(heading), fy = Math.sin(heading), hx = w * 0.5, hy = d * 0.5;
  const points = new Array<number>(8);
  for (let i = 0; i < 4; i++) {
    const a = i < 2 ? hx : -hx, b = i === 0 || i === 3 ? hy : -hy;
    const wx = x + fx * a - fy * b, wy = y + fy * a + fx * b;
    points[2*i] = (wx-wy)*ISO_W;
    points[2*i+1] = (wx+wy)*ISO_H - groundZ(wx,wy)*ISO_Z;
  }
  return points;
}


/** Paint inside uncut ribbons, before lane paint. No spatial queries or new road nodes. */
export function drawRoadFinish(g: Graphics, q: import("../world/roads").RoadMeshQuad): void {
  const { x, y, heading, w, d, z, kind } = q;
  if (w < 1.35 || kind === "mark" || kind === "deck" || (q.poly && kind === "pavement")) return;
  const c = Math.cos(heading), s = Math.sin(heading);
  const key = Math.abs(Math.round(x * 37 + y * 83));
  const ink = 0x191c20;
  const paint = (u: number, v: number, a: number, b: number, color: number, alpha: number) =>
    drawOrientedGround(g, x + c * u - s * v, y + s * u + c * v, heading, a, b, color, alpha, z);

  if (kind === "shoulder") {
    if (d < 0.25) return;
    // Clipped shoulders retain the original ribbon dimensions. Test both ends of the joint.
    if (!q.poly || [-0.46, 0.46].every(t => pointInPoly(x - s * d * t, y + c * d * t, q.poly!))) {
      paint(0, 0, 0.055, d * 0.92, ink, 0.54);
    }
    return;
  }
  if (d < 3) return;
  // One band per lane, even on short curve samples. Keep the centre stripe clear.
  for (const side of [-1, 1]) paint(0, side * d / 4, w, d * 0.21, 0xb6b6af, 0.092);
  const u = 0;
  const v = (key % 2 ? 1 : -1) * d / 4;
  if (key % 23 === 0) {
    paint(u, v, 1.16, 0.88, ink, 0.78);
    paint(u, v, 1.06, 0.78, 0x666568, 0.55);
    for (let i = -2; i <= 2; i++) paint(u + i * 0.18, v, 0.085, 0.56, ink, 0.9);
  } else if (key % 13 === 1 && w > 1.8) {
    paint(u, v, 1.76, 1.25, ink, 0.6);
    paint(u, v, 1.62, 1.12, 0x535359, 0.44);
    paint(u + 0.31, v + 0.34, 0.92, 0.12, ink, 0.32);
  }
}


/** Local x runs inward from the street. Keep each stamp inside even clipped lots. */
function drawParcel(g: Graphics, p: GroundPatch, season: SeasonId): void {
  const { heading, family, care } = p.parcel!;
  const { seed, cover } = p;
  const c = Math.cos(heading), s = Math.sin(heading);
  const x = p.x + p.w / 2, y = p.y + p.d / 2;
  const w = Math.abs(c) * p.w + Math.abs(s) * p.d;
  const d = Math.abs(s) * p.w + Math.abs(c) * p.d;
  const paint = (u: number, v: number, a: number, b: number, color: number, alpha: number) => {
    const cx = x + c * u - s * v, cy = y + s * u + c * v;
    for (const i of [-a / 2, a / 2]) for (const j of [-b / 2, b / 2]) {
      if (!groundPatchContains(p, cx + c * i - s * j, cy + s * i + c * j)) return;
    }
    drawOrientedGround(g, cx, cy, heading, a, b, color, alpha, p.z);
  };
  const edge = -w / 2, side = (seed % 2 ? 1 : -1) * d * 0.31;
  const earth = 0x533a2c;
  if (cover === "grass" || cover === "xeriscape") {
    const turf = cover === "grass";
    const style = care === "tidy" ? seed % 12 : care === "rough" ? 26 : Math.imul(seed, 2654435761) >>> 27;
    if (turf && style < 13) {
      const n = 8 + (style % 4) * 2;
      for (let i = 1; i < n; i += 2) {
        const offset = i / n - 0.5, alpha = 0.032 + (style % 3) * 0.014;
        if (style % 2) paint(offset * w, 0, w / n, d * 0.88, 0xe5e69c, alpha);
        else paint(0, offset * d, w * 0.88, d / n, 0xe5e69c, alpha);
      }
    } else if (turf && style > 21) {
      for (let i = 0; i < 9; i++) {
        const a = edge + 0.8 + (style * 7 + i * 13) % 17 * 0.19;
        const b = side + Math.sin(style + i * 5) * 0.85;
        paint(a, b, 0.8, 0.46, 0xc99e58, 0.17);
        paint(a, b, 0.31, 0.21, 0x354e20, 0.62);
      }
    }
    if (care) {
      // Keep the authored path and activity areas clear of the old painted furniture.
      if (care === "rough") for (let i = 1; i <= 14; i++) {
        const a = edge + w * .64 + Math.sin(i * 13) * w * .18, b = side + Math.cos(i * 5) * .69;
        paint(a, b, .37, .26, 0x394916, .52);
        paint(a, b, .11, .2, 0xd4b55e, .71);
      }
      return;
    }
    // Chalk squares on a family patio, or a timber-edged border with seasonal blooms.
    const u = edge + w * 0.21;
    if (family && seed % 3 === 0) {
      paint(u, side, 2.9, 1.46, 0xc6b997, 0.86);
      for (let i = 0; i < 5; i++) {
        const a = u - 1 + i * 0.5;
        for (const b of i % 2 ? [-0.24, 0.24] : [0]) {
          paint(a, side + b, 0.47, 0.47, 0xfff1ca, 0.9);
          paint(a, side + b, 0.35, 0.35, i % 2 ? 0xcd7971 : 0x639caa, 0.88);
        }
      }
    } else if (family) {
      // A pair of wheel-worn strips for the second car.
      for (const offset of [-0.56, 0.56]) paint(u, side + offset, w * 0.39, 0.36, earth, 0.29);
    } else if (style % 3 === 0) {
      for (let i = -2; i <= 2; i++) {
        const a = u + i * 0.54, b = side + i * i * 0.15;
        paint(a, b, 0.81, 0.86, turf ? earth : 0xb8a27d, 0.84);
        paint(a, b, 0.56, 0.59, turf ? 0x334f25 : 0x857960, 1);
        paint(a - 0.06, b, 0.35, 0.32, !turf ? 0xd5c398 : season === "winter" ? 0x887b4a :
          season === "autumn" ? 0xe69136 : seed % 3 === 0 ? 0xeb8990 : style % 2 ? 0x92aa49 : 0xdb927d, 1);
      }
    } else if (style < 17) {
      paint(u, side, 3.4, 1.18, 0xe1c593, 0.9);
      paint(u, side, 3.22, 1, earth, 0.87);
      for (let i = -2; i <= 2; i++) {
        const a = u + i * 0.59, b = side + i % 2 * 0.12;
        paint(a, b, 0.5, 0.54, turf ? 0x405329 : 0x94816a, 0.96);
        paint(a - 0.06, b, 0.27, 0.26, !turf || season === "winter" ? 0xc9b595 :
          season === "autumn" ? 0xe69136 : seed % 3 ? 0xffdb78 : 0xeb8990, 1);
      }
    }
    if (seed % 3 !== 1) {
      const steps = Math.min(10, Math.floor(w * 0.43 / 0.78));
      for (let i = 0; i < steps; i++) paint(edge + 0.6 + i * 0.78, -side * 0.72, 0.61, 0.84, 0xc4ba9f, 0.82);
    }
  } else if (cover === "parking" || cover === "concrete") {
    for (let i = 1; i < 5; i++) {
      paint(0, (i / 5 - 0.5) * d, w * 0.99, 0.045, earth, 0.44);
      paint((i / 5 - 0.5) * w, 0, 0.045, d * 0.99, earth, 0.44);
    }
    if (cover === "parking") {
      for (let i = 0; i < 4; i++) paint(edge + 2.2, Math.sign(side) * (1.6 + i * 2.15), 3.8, 0.105, 0xffedbb, 0.83);
    }
  } else if (cover === "gravel" || cover === "dirt" || cover === "caliche") {
    for (const offset of [-0.6, 0.6]) {
      paint(0, side + offset, w * 0.96, 0.44, earth, 0.18);
      paint(0, side + offset, w * 0.92, 0.2, earth, 0.15);
    }
  }
}

/** A shock front cracks a slab radially. Preserve long, thin scrape marks
 * on the existing quad path. Project each cut through the terrain sampler. */
function drawFracture(g: Graphics, m:GroundMark, color:number, snow:boolean) {
  const seed = m.seed*.076 + m.x*12.74 - m.y*7.13;
  const rand=(i:number)=>{const t=Math.sin(seed+i*7.763)*23764; return t-Math.floor(t);};
  const dx=Math.cos(m.heading),dy=Math.sin(m.heading);
  function at(angle:number,r:number) {
    const u=Math.cos(angle)*m.w*r, v=Math.sin(angle)*m.d*r;
    return worldToScreen(m.x+dx*u-dy*v,m.y+dy*u+dx*v,0);
  }
  function fracture(a:{x:number;y:number},b:{x:number;y:number},width:number) {
    const vx=b.x-a.x,vy=b.y-a.y;
    const length=Math.hypot(vx,vy);
    if (length<.25) return;
    const qx=-vy*width/length, qy=vx*width/length;
    g.poly([a.x-qx,a.y-qy,a.x+qx,a.y+qy,b.x+.23*qx,b.y+.23*qy,b.x-.23*qx,b.y-.23*qy])
      .fill({color,alpha:m.alpha*.92});
    if (length>5 && width>.74)
      g.poly([a.x+qx,a.y+qy,a.x+qx+.5,a.y+qy+1,b.x,b.y])
        .fill({color:snow ? 0xdbf4fe : 0xb9a18b,alpha:m.alpha*.55});
  }
  const n=m.w<1.1 ? 3 : 6;
  for (let j=0;j<n;j++) {
    const v=(j+.62*rand(j))*Math.PI*2/n;
    const a=at(v,.09), b=at(v+.42*(rand(j+9)-.5),.21+.1*rand(j+7));
    const c=at(v-.33*(rand(j+19)-.5),.39+.08*rand(j+32));
    const e=at(v+.22*(rand(j+26)-.5),.51+.18*rand(j+41));
    fracture(a,b,1.25); fracture(b,c,1.01); fracture(c,e,.74);
    if (rand(j+12)>.37) fracture(b,at(v-.37,.41),.58);
    if (j%2) {
      const q=at(v-.28,.33);
      g.poly([c.x,c.y,c.x+1.7,c.y-1.8,q.x,q.y])
        .fill({color:snow?0xc8e6f2:0x967c64,alpha:m.alpha*.64});
    }
  }
}
