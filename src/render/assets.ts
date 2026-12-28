import { farms } from "./farms/registry";
import type { Relief } from "../world/elevation";
import { drawRidgePanel } from "./ridgeSite";
import { Graphics } from "pixi.js";
import type { Prop } from "../structure/types";
import { getAsset, treeOf } from "../world/catalog";
import { drawResidentialTree } from "./residentialTrees";
import { treeTilt } from "../sim/trees";
import type { SeasonId } from "../world/season";
import { cityArt } from "./cityArt";
import { drawOrientedIsoBox, mixHex, PAL } from "./drawIso";
import { daylight } from "./lighting";
import { shade } from "./palette";
import { drawResidential } from "./residentialDraw";

interface PropPaint {
  version: number;
  season: SeasonId;
  tilt?: string;
  previous: Prop;
}

/** One paint revision for an object's body, silhouette and contact. Props can
 * be edited in place (including their nested pose), so an identity check on
 * its own would miss changes. Keep only value snapshots, owned by the renderer. */
export class PropPaintVersions {
  private readonly stamps = new WeakMap<Prop, PropPaint>();
  private revision = 0;

  version(p: Prop, season: SeasonId): number {
    const hit = this.stamps.get(p);
    const tilt = p.tree ? treeTilt(p).toFixed(3) : undefined;
    if (hit && hit.season === season && hit.tilt === tilt && samePaint(hit.previous, p)) return hit.version;
    const previous = { ...p, pose: { ...p.pose }, tree: p.tree && { ...p.tree }, crown: p.crown && { ...p.crown } };
    const version = ++this.revision;
    this.stamps.set(p, { version, season, tilt, previous });
    return version;
  }
}

function samePaint(a: Prop, b: Prop): boolean {
  const x = a.pose, y = b.pose, c = a.crown, d = b.crown;
  return a.scorched === b.scorched && a.expressPrice === b.expressPrice && a.drawSiteProp === b.drawSiteProp && a.ridgePanel === b.ridgePanel && a.x === b.x && a.y === b.y && a.w === b.w && a.d === b.d && a.elev === b.elev &&
    a.heading === b.heading && a.hp === b.hp && a.maxHp === b.maxHp && a.broken === b.broken && a.dark === b.dark &&
    a.assetId === b.assetId && a.variant === b.variant && a.gate === b.gate && a.worn === b.worn && a.parcelAligned === b.parcelAligned &&
    x.lean === y.lean && x.leanX === y.leanX && x.leanY === y.leanY && x.crush === y.crush && x.roll === y.roll &&
    a.tree?.dirX === b.tree?.dirX && a.tree?.dirY === b.tree?.dirY && a.tree?.shed === b.tree?.shed &&
    (c === d || !!c && !!d && c.seed === d.seed && c.stage === d.stage && c.form === d.form && c.sparse === d.sparse && c.drought === d.drought &&
      c.radius === d.radius && c.girth === d.girth && c.height === d.height && c.bark === d.bark);
}

export function vehiclePlacement(p: Prop, def: import("../world/catalog").AssetDef) {
  const art = def.vehicleArt;
  return art ? { ...p, assetId: art.base, heading: p.heading + art.turn * Math.PI / 2 } : p;
}

export function drawCatalogProp(g: Graphics, p: Prop, season: SeasonId = "summer", field?: Relief): void {
  if (p.ridgePanel) return drawRidgePanel(g, p, field);
  if (p.drawSiteProp) return p.drawSiteProp(g, p);
  if (p.crown) return drawResidentialTree(g, p, season);
  const def = getAsset(p.assetId);
  p = vehiclePlacement(p, def);
  if (cityArt && p.assetId === "interior-kart") return cityArt.bayVehicle(g, p, p.elev, 1, false);
  if (cityArt?.yardVehicle(g, p, season === "winter", def.vehicleArt)) return;
  if (farms?.equipment(g, p, season, false, def.vehicleArt)) return;
  if (def.family === "residential" && drawResidential(g, p, season)) return;
  const lean = p.pose.lean * 0.35;
  const pose: PropPose = {
    cx: p.x + p.w * 0.5 + p.pose.leanX * lean,
    cy: p.y + p.d * 0.5 + p.pose.leanY * lean,
    z0: p.elev + p.pose.crush * -0.18,
    heading: p.heading + p.pose.roll,
    crush: p.pose.crush,
    tint: p.scorched ? .31 : 1 - p.variant * 0.04,
    season,
    pine: def.id.startsWith("pine"),
  };
  if (cityArt && (p.assetId === "car" || p.assetId === "parked-school-bus" || p.assetId === "interior-show-car")) {
    cityArt.drawParkedProp(g, p, def.vehicleArt);
    return;
  }
  const deciduous = def.id.startsWith("oak") || def.id === "mature-tree" || def.id === "shrub";
  const tilt = p.tree && treeOf(def) ? treeTilt(p) : 0;
  if (p.tree && tilt !== 0) {
    // A leaning tree pivots at its roots, so it does not slide with the old lean offset.
    pose.cx = p.x + p.w * 0.5;
    pose.cy = p.y + p.d * 0.5;
  }
  // A bare winter crown is one pair of branches, however many canopy boxes the tree has.
  let bareDrawn = false;
  for (const box of propBoxes(def, p)) {
    const canopy = box.z > 0.45;
    if (deciduous && season === "winter" && canopy) {
      if (!bareDrawn) drawBareBranches(g, pose);
      bareDrawn = true;
      continue;
    }
    // A dead streetlight: the lamp head goes dark.
    if (box.fruit && p.tree?.shed) continue;
    if (tilt !== 0) drawTiltedBox(g, pose, box, deciduous && canopy, tilt, p.tree!.dirX, p.tree!.dirY);
    else drawPropBox(g, pose, p.dark && box.z >= 2.4 ? { ...box, top: 0x3a3d40, left: 0x1c1e20, right: 0x2a2c2e } : box, deciduous && canopy);
  }
  // Render-only boughs use the trunk pivot without changing the salvage boxes.
  if (def.id === "oak" || def.id === "mature-tree" || def.id === "pine") {
    const sign = Math.floor(p.x * 71 + p.y * 19) & 1 ? 1 : -1;
    for (let i = 0; i < 3; i++) {
      const side = i === 1 ? -sign : sign;
      const pine = pose.pine;
      const box = {
        along: side * (i === 2 ? 0.21 : 0.61), across: i === 1 ? 0.34 : -0.24,
        z: (pine ? 0.79 : 1.04) + i * (pine ? 0.92 : 0.67),
        len: i === 2 ? 0.43 : 0.69, wid: i === 2 ? 0.41 : 0.58, h: 0.49 + p.variant * 0.04,
        top: pine ? 0x40815b : i === 2 ? 0x9ac854 : 0x669a38,
        left: pine ? 0x163d31 : 0x284c1d, right: pine ? 0x286049 : 0x497229,
      };
      if (!pine && season === "winter") break;
      if (tilt) drawTiltedBox(g, pose, box, !pine, tilt, p.tree!.dirX, p.tree!.dirY);
      else drawPropBox(g, pose, box, !pine);
    }
  }
  // A low, irregular flowering crown stays with the crushable shrub.
  if ((def.id === "shrub" || def.id === "oak-shrub") && season !== "winter") {
    const bloom = season === "spring" ? 0xffcabd : season === "autumn" ? 0xda8b32 : 0xffe194;
    const z = 0.48 * (1 - pose.crush * 0.4);
    for (const i of [-1, 0, 1]) {
      const top = (p.variant + i) % 2 ? bloom : 0x91ad4b;
      drawPropBox(g, pose, { along: i * 0.2, across: i ? 0.12 : -0.16, z,
        len: 0.19, wid: 0.21, h: i ? 0.17 : 0.24, top, left: 0x42532a, right: 0x698436 }, false);
    }
  }
  if (pose.pine && season === "winter") {
    drawOrientedIsoBox(g, pose.cx, pose.cy, pose.heading, p.w * 0.35, p.d * 0.35, pose.z0 + 2.2, 0.12, 0xe4eef4, 0xb7c6d0, 0xd0dce6, 1);
  }
}

/** Where and how a prop stands this frame: leaned center, sunk base, and colour inputs. */
interface PropPose { cx: number; cy: number; z0: number; heading: number; crush: number; tint: number; season: SeasonId; pine: boolean }
type PropBox = ReturnType<typeof getAsset>["boxes"][number];

/** Authored boxes, or one metal block of the footprint that squashes as it is crushed. */
function propBoxes(def: ReturnType<typeof getAsset>, p: Prop): readonly PropBox[] {
  if (def.boxes.length) return def.boxes;
  return [{
    along: 0,
    across: 0,
    z: 0,
    len: p.w,
    wid: p.d,
    h: Math.max(0.4, def.footprint.h * (1 - p.pose.crush * 0.45)),
    top: PAL.metalTop,
    left: PAL.metalDark,
    right: PAL.metal,
  }];
}

function drawBareBranches(g: Graphics, { cx, cy, heading }: PropPose): void {
  drawOrientedIsoBox(g, cx, cy, heading, 0.55, 0.1, 1.15, 0.1, 0x7a4e28, 0x5a3818, 0x6a4424, 1);
  drawOrientedIsoBox(g, cx, cy, heading + 0.8, 0.42, 0.08, 1.35, 0.08, 0x6a4424, 0x4a3018, 0x7a4e28, 1);
}

function drawPropBox(g: Graphics, pose: PropPose, box: PropBox, leafy: boolean): void {
  const { cx, cy, heading, season, tint } = pose;
  const fx = Math.cos(heading);
  const fy = Math.sin(heading);
  const x = cx + fx * box.along - fy * box.across;
  const y = cy + fy * box.along + fx * box.across;
  const h = box.h * (1 - pose.crush * 0.4);
  const colors = foliageTint(box.top, box.left, box.right, season, pose.pine, leafy);
  // Spring leaves are still filling out, so a broadleaf crown sits lower.
  const grown = season === "spring" && leafy ? 0.7 : 1;
  drawOrientedIsoBox(
    g,
    x,
    y,
    heading,
    box.len,
    box.wid,
    pose.z0 + box.z,
    Math.max(0.05, h * grown),
    shade(leafy ? mixHex(colors.top, daylight().highlight, .08 * daylight().direct) : colors.top, tint),
    shade(leafy ? mixHex(colors.left, 0x142233, .18) : colors.left, tint),
    shade(colors.right, tint),
    1,
    'slope' in box && box.slope === true,
  );
}

/**
 * One box of a tree tilted `tilt` radians about its roots, toward (dirX, dirY). The box is cut into
 * short slices that each ride the tilted stem, so a trunk bends over as a line of blocks, not a slab.
 */
function drawTiltedBox(g: Graphics, pose: PropPose, box: PropBox, leafy: boolean, tilt: number, dirX: number, dirY: number): void {
  const fx = Math.cos(pose.heading), fy = Math.sin(pose.heading);
  const ox = fx * box.along - fy * box.across, oy = fy * box.along + fx * box.across;
  const along = ox * dirX + oy * dirY, sideX = ox - dirX * along, sideY = oy - dirY * along;
  const sin = Math.sin(tilt), cos = Math.cos(tilt), thin = Math.min(box.len, box.wid);
  const slices = Math.max(1, Math.min(16, Math.ceil(box.h / Math.max(0.3, thin * 1.1))));
  const step = box.h / slices;
  for (let i = 0; i < slices; i++) {
    const z = box.z + i * step, out = along * cos + z * sin, up = z * cos - along * sin;
    drawPropBox(g, { ...pose, cx: pose.cx + sideX + dirX * out - ox, cy: pose.cy + sideY + dirY * out - oy, z0: pose.z0 + Math.max(0, up) - box.z },
      { ...box, h: Math.max(0.06, step * Math.abs(cos) + thin * Math.abs(sin) * 0.8) }, leafy);
  }
}

function foliageTint(top: number, left: number, right: number, season: SeasonId, pine: boolean, canopy: boolean): { top: number; left: number; right: number } {
  if (!canopy || pine) return { top, left, right };
  switch (season) {
    case "spring":
      return { top: 0x8cbc62, left: 0x4e7434, right: 0x6a9448 };
    case "autumn":
      return { top: 0xc45a28, left: 0x7a3018, right: 0xa04420 };
    case "summer":
    case "winter":
      return { top, left, right };
    default: {
      const _never: never = season;
      return _never;
    }
  }
}
