import { vehiclePlacement } from "./assets";
import { farms } from "./farms/registry";
import type { Graphics } from "pixi.js";
import { orientedRect } from "../game/math";
import { flightTransform } from "./freewayFlight";
import { DOZER } from "../game/constants";
import { drawResidentialTree } from "./residentialTrees";
import { treeTilt } from "../sim/trees";
import type { Prop } from "../structure/types";
import { groundZ } from "./groundProjection";
import type { Dozer } from "../vehicle/dozer";
import { vehicleDefinition } from "../vehicle/definitions";
import { partPose } from "../vehicle/runtime";
import type { VehicleState } from "../vehicle/types";
import { getAsset } from "../world/catalog";
import type { SeasonId } from "../world/season";
import { headingOffset } from "./drawIso";
import type { ForestGarnish } from "./forestCanopy";
import { roundRadius } from "../sim/yardBreaks";
import { cast, castBox, contact, sweep, project } from "./shadowGeometry";

/** Lobes at different heights leave pools of light between trees. The pivot
 * tracks the same tilt as the trunk, including the last frame before removal. */
function treeShade(g: Graphics, x: number, y: number, h: number, size: number, angle: number,
  pine: boolean, bare: boolean, tilt = 0, dirX = 0, dirY = 0): void {
  const height = h * Math.cos(tilt), offset = h * Math.sin(tilt);
  const tx = dirX * offset, ty = dirY * offset;
  cast(g, sweep(x, y, .16, .16, angle, 0, height * .79, tx * .79, ty * .79));
  if (bare) {
    for (const sign of [-1, 1]) {
      const p = headingOffset(x + tx * .53, y + ty * .53, angle, .39 * sign, 0);
      cast(g, sweep(p.x, p.y, .92, .095, angle, .53 * height, .62 * height));
    }
    return;
  }
  for (let i = 0; i < 3; i++) {
    const t = (pine ? .39 : .56) + i * (pine ? .24 : .15);
    const radius = size * (pine ? 1 - i * .29 : .8 - i * .09);
    const p = headingOffset(x + tx * t, y + ty * t, angle, pine ? 0 : (i - 1) * size * .26, i === 1 ? size * .14 : 0);
    cast(g, sweep(p.x, p.y, radius, radius * .91, angle + i * .39, t * height, Math.min(1, t + .17) * height,
      tx * .14, ty * .14), pine ? .8 : .68);
  }
}

export function forestShade(g: Graphics, tree: ForestGarnish): void {
  const { species, x, y, heading, scale, phenology } = tree;
  const pine = species.startsWith("pine");
  if (species.endsWith("shrub") || species === "scrub" || species === "jungle-fern") {
    cast(g, sweep(x, y, scale, scale * .75, heading, 0, .68 * scale), .78);
    return;
  }
  const s = scale * (species.endsWith("sapling") ? .6 : 1) * (!pine && phenology === "spring" ? .72 : 1);
  treeShade(g, x, y, (pine ? 3.45 : 2.7) * s, 1.74 * s, heading, pine, !pine && phenology === "winter");
}

export function propShade(g: Graphics, p: Prop, season: SeasonId): void {
  if (p.crown) return drawResidentialTree(g, p, season, "shadow");
  const def = getAsset(p.assetId), heading = p.heading + p.pose.roll;
  const x = p.x + p.w / 2, y = p.y + p.d / 2;
  if (p.ridgePanel) {
    const mast = p.ridgePanel === "mast";
    cast(g, sweep(x, y, mast ? .32 : 1.12, .1, heading, mast ? 0 : .46, mast ? 9.2 : 3.7), .84);
    return;
  }
  if (farms?.equipment(g, vehiclePlacement(p, def), season, true, def.vehicleArt)) return;
  if (p.tree) {
    const bare = season === "winter" && (def.id.startsWith("oak") || def.id === "mature-tree");
    treeShade(g, x, y, def.footprint.h, def.footprint.w, heading, def.id.startsWith("pine"),
      bare, treeTilt(p), p.tree.dirX, p.tree.dirY);
    return;
  }
  const crush = 1 - p.pose.crush * .4;
  if (p.assetId === "foundation-bed") {
    const h = p.variant === 6 || p.variant === 7 ? .26 : .51;
    cast(g, sweep(x, y, p.w, p.d, 0, p.elev, p.elev + h * crush), .62);
    return;
  }
  if (p.assetId.endsWith("-fence") || p.assetId === "stone-wall") {
    const length = Math.max(p.w, p.d), width = Math.min(p.w, p.d);
    const height = def.footprint.h * crush;
    const wire = p.assetId === "chain-fence";
    const open = wire || p.assetId === "rail-fence";
    if (!open) cast(g, sweep(x, y, length, width, heading, p.elev, p.elev + height), p.assetId === "picket-fence" ? .76 : 1);
    else {
      for (const along of [-1, 1]) {
        const pos = headingOffset(x, y, heading, along * (length - .12) / 2, 0);
        cast(g, sweep(pos.x, pos.y, width, width, heading, p.elev, p.elev + height));
      }
      if (wire) {
        cast(g, sweep(x, y, length, .04, heading, p.elev, p.elev + height), .16);
        cast(g, sweep(x, y, length, .06, heading, p.elev + height - .14, p.elev + height - .08));
      } else for (const rail of [.22, .69]) cast(g, sweep(x, y, length, .1, heading, p.elev + rail, p.elev + rail + .1));
    }
    return;
  }
  const radius = roundRadius(p);
  if (radius) {
    // The mat casts from its frame. Pool walls sweep all the way to the ground.
    const h = def.footprint.h * crush;
    const bottom = p.assetId === "trampoline" ? h * .82 : 0;
    const tip = project(0, 0, 1);
    const a = Math.atan2(tip.y, tip.x) - Math.PI / 2;
    cast(g, Array.from({ length: 26 }, (_, i) => {
      const angle = a + (i > 12 ? i - 1 : i) * Math.PI / 12;
      return project(x + Math.cos(angle) * radius, y + Math.sin(angle) * radius, p.elev + (i > 12 ? bottom : h));
    }));
    return;
  }
  if (!def.boxes.length || def.id === "car") {
    cast(g, sweep(x, y, p.w, p.d, p.parcelAligned ? p.pose.roll : heading, p.elev, p.elev + def.footprint.h * crush));
    return;
  }
  const lean = p.pose.lean * .35;
  for (const box of def.boxes) {
    const pos = headingOffset(x + p.pose.leanX * lean, y + p.pose.leanY * lean, heading, box.along, box.across);
    const z = Math.max(0, p.elev + box.z - p.pose.crush * .18);
    if (season === "winter" && def.id === "patio-table" && box.z > 1.5)
      cast(g, sweep(pos.x, pos.y, .29, .29, heading, p.elev + .86, p.elev + 1.94 * crush));
    else cast(g, sweep(pos.x, pos.y, box.len, box.wid, heading, z, z + box.h * crush));
  }
}

// A rolling box can expose any of its eight corners to the sun. Build
// the two sides of its outline from the projected corners before draping.
export function shadowHull(points: { x: number; y: number }[]) {
  points.sort((a, b) => a.x - b.x || a.y - b.y);
  const half = () => {
    const edge: typeof points = [];
    for (const p of points) {
      while (edge.length >= 2) {
        const a = edge[edge.length - 2]!, b = edge[edge.length - 1]!;
        if ((b.x - a.x) * (p.y - a.y) > (b.y - a.y) * (p.x - a.x)) break;
        edge.pop();
      }
      edge.push(p);
    }
    edge.pop();
    return edge;
  };
  const left = half();
  points.reverse();
  return left.concat(half());
}

export function dozerShade(g: Graphics, d: Dozer, recovery = false, strength = 1): void {
  const h = d.heading;
  if (d.fall && !recovery) {
    const lift = Math.max(0, d.elev! - groundZ(d.x, d.y));
    cast(g, sweep(d.x, d.y, 2.55, 1.68, h, lift, lift + 1.12), strength);
    return;
  }
  const cab = headingOffset(d.x, d.y, h, .02, -.16);
  const blade = headingOffset(d.x, d.y, h, DOZER.bladeReach - .08, 0);
  const engine = headingOffset(d.x, d.y, h, -.52, .04);
  const z = d.bladeDown ? .04 : .32;
  const map = recovery ? flightTransform(d) : undefined;
  const alpha = map ? Math.max(0, 1 - Math.max(0, (d.elev ?? 0) - groundZ(d.x, d.y)) / 26) : 1;
  if (!alpha) return;
  const part = (p: { x: number; y: number }, w: number, depth: number, lo: number, hi: number) => {
    if (!map) return cast(g, sweep(p.x, p.y, w, depth, h, lo, hi), strength);
    const corners = orientedRect(p.x, p.y, h, w, depth).flatMap(q => [lo, hi].map(height => {
      const v = map(q.x, q.y, height);
      return project(v.x, v.y, Math.max(0, v.z - groundZ(v.x, v.y)));
    }));
    cast(g, shadowHull(corners), alpha * strength);
  };
  part(d, 2.25, 1.66, 0, .42);
  part(engine, 1.05, 1.08, .4, .96);
  part(cab, .82, .78, .68, 1.48);
  part(blade, .2, DOZER.bladeHalf * 2, z, z + .6);
}

export function dozerContact(g: Graphics, d: Dozer, strength = 1): void {
  const h = d.heading;
  contact(g, d.x, d.y, 1.86, 1.21, h, .85 * strength);
  for (const side of [-.62, .62]) {
    const track = headingOffset(d.x, d.y, h, -.08, side);
    contact(g, track.x, track.y, 2.15, .4, h, 1.45 * strength);
  }
  const p = headingOffset(d.x, d.y, h, DOZER.bladeReach - .08, 0);
  contact(g, p.x, p.y, .21, DOZER.bladeHalf * 2, h, (d.bladeDown ? 1.1 : .44) * strength);
}

export function vehicleShade(g: Graphics, v: VehicleState, ao: boolean,
    poses?: ReturnType<typeof partPose>[], reuse = false): void {
  for (let i = 0; i < v.parts.length; i++) {
    const q = !poses ? partPose(v, i) : reuse && poses[i] ? poses[i] : (poses[i] = partPose(v, i, poses[i]));
    const z = Math.max(0, q.z - groundZ(q.x, q.y));
    if (v.parts[i]!.detached && vehicleDefinition(v.definitionId).parts[i]!.shape==="wheel") {
      const center = ao ? q : project(q.x,q.y,z+q.width*.75);
      if (!ao || z<.25) cast(g,Array.from({length:10},(_,j)=>({
        x:center.x+q.length*.52*Math.cos(j*Math.PI/5),
        y:center.y+q.length*.52*Math.sin(j*Math.PI/5),
      })),ao?.26:.76);
    } else if (ao) {
      if (z < .25) contact(g, q.x, q.y, q.length, q.width, q.heading, .88);
    } else if (q.width * q.length > .045) {
      castBox(g, q.x, q.y, q.length, q.width, q.heading, z, z + q.height);
    }
  }
}
