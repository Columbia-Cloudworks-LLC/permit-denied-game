import type { Graphics } from "pixi.js";
import { ISO_H, ISO_W, ISO_Z } from "../game/constants";
import { Rng } from "../game/rng";
import { treeTilt } from "../sim/trees";
import type { Prop } from "../structure/types";
import { getAsset, treeOf } from "../world/catalog";
import { worldToScreen } from "../world/iso";
import { leafTone, stemLength } from "../world/residentialTrees";
import type { SeasonId } from "../world/season";
import { drawOrientedIsoBox, drawWorldPoly, mixHex } from "./drawIso";
import { daylight, illuminate, roofSlopeLight, sideLight } from "./lighting";
import { PAL, shade } from "./palette";
import { cast, sweep } from "./shadowGeometry";

interface Point { x: number; y: number; z: number }
type Pass = "wood" | "leaves" | "shadow" | "complete";
const pi = Math.PI;
const pair = [-1, 1];
const radial = (a: number, r: number, z: number): Point => ({ x: Math.cos(a) * r, y: Math.sin(a) * r, z });

/** Rotate about the root along the impact direction. The branch endpoints,
 * canopy centres and ground shadows all read this same transform. */
function treeFrame(p: Prop) {
  const tilt = p.tree ? treeTilt(p) : p.pose.lean * .28;
  const dx = p.tree?.dirX ?? p.pose.leanX, dy = p.tree?.dirY ?? p.pose.leanY;
  const cos = Math.cos(tilt), sin = Math.sin(tilt);
  const x0 = p.x + p.w / 2, y0 = p.y + p.d / 2;
  return ({ x, y, z }: Point): Point => {
    const along = dx * x + dy * y;
    const reach = z * sin + along * (cos - 1);
    return { x: x0 + x + dx * reach, y: y0 + y + dy * reach, z: p.elev + Math.max(0, z * cos - along * sin) };
  };
}

/** Keep the stem rooted in painter order and let the spreading upper tier
 * overlap low pieces. Pin the second draw command to the moving crown. */
export function crownPlacement(p: Prop) {
  const { form, height, radius } = p.crown!;
  const z = height * (form === "palm" ? .86 : form === "pine" || form === "fir" ? .62 : .74);
  const tip = p.tree || p.pose.lean ? treeFrame(p)({ x: 0, y: 0, z }) :
    { x: p.x + p.w / 2, y: p.y + p.d / 2, z: z + p.elev };
  return { ...tip, front: tip.x + tip.y + radius * .52 };
}

/** Smooth local fade in projected coordinates. An approaching blade first
 * reveals the centre of the cab. Nearby trees behind it keep their opacity.
 * Alpha is applied to the cached graphics rather than rebuilding geometry. */
export function crownAlpha(p: Prop, at: ReturnType<typeof crownPlacement>, player: { x: number; y: number; elev?: number }): number {
  const { height, radius, form } = p.crown!;
  const depth = at.front - player.x - player.y;
  if (depth <= 0) return 1;
  const x = at.x - player.x, y = at.y - player.y;
  const u = (x - y) / (1.4 * radius + 1.28);
  const v = (x + y - (at.z - (player.elev ?? 0) - .66) * ISO_Z / ISO_H) /
    (radius * 1.24 + height * (form === "pine" || form === "fir" ? .42 : .23) + 1.26);
  const t = Math.min(1, Math.max(0, 1 - depth, (u * u + v * v - .51) / .98));
  return .078 + .922 * t * t * (3 - 2 * t);
}

/** Two tapered facets make a readable trunk right through the last frame
 * of a fall. At each fork a thinner shoot starts inside its parent limb. */
function limb(g: Graphics, a: Point, b: Point, width: number, paint: number, shadow: boolean, taper = .58) {
  if (shadow) {
    cast(g, sweep(a.x, a.y, width, width, 0, a.z, b.z, b.x - a.x, b.y - a.y));
    return;
  }
  const start = worldToScreen(a.x, a.y, a.z), end = worldToScreen(b.x, b.y, b.z);
  const dx = end.x - start.x, dy = end.y - start.y;
  const length = Math.hypot(dx, dy);
  if (length < .03) return;
  const x = -dy / length * width * ISO_W * .62, y = dx / length * width * ISO_W * .62;
  for (const sign of pair) {
    g.poly([start.x, start.y, start.x + sign * x, start.y + sign * y, end.x + sign * x * taper,
      end.y + sign * y * taper, end.x, end.y]);
    g.fill(illuminate(shade(paint, sign > 0 ? .94 : .72), sign > 0 ? sideLight(1, 0) : sideLight(0, 1)));
  }
}

interface Tuft extends Point { size: number; thick: number; angle: number; paint: number }

/** Clipped corners, a bevel and a lit top. Upper clusters catch the sun,
 * lower ones have a cooler underside. Spruce whorls taper almost to a point. */
function foliage(g: Graphics, t: Tuft, pine: boolean, snow: boolean) {
  const { x, y, z, size, thick, angle, paint } = t;
  const lid = pine ? .29 : .72 + angle * .31;
  const base = Math.max(0, z - thick / 2);
  const cap: Point[] = [];
  for (let k = 0; k < 6; k++) {
    const a = k * pi / 3 - pi / 4 + angle;
    const r = k % 2 ? size * (1 + angle * .46) : size * (.83 - angle * .22);
    const ox = Math.cos(a) * r, oy = Math.sin(a) * r;
    cap.push({ x: x + ox * lid, y: y + oy * lid, z: base + thick });
    if (k === 0 || k > 3) continue;
    const prev = cap[k - 1]!, next = cap[k]!;
    const mid = a - pi / 6;
    const exposure = sideLight(Math.cos(mid), Math.sin(mid));
    const tint = mixHex(paint, 0x102c35, pine ? .11 : .28);
    const lower = (q: Point) => ({ x: x + (q.x - x) / lid, y: y + (q.y - y) / lid, z: base });
    const side = [prev, next, lower(next), lower(prev)];
    drawWorldPoly(g, side, illuminate(shade(tint, k === 1 ? 1 : k === 2 ? .88 : .77), exposure));
    if (snow) drawWorldPoly(g, [prev, next, ...side.slice(2).map(q => ({
      x: x + (q.x - x) * .67, y: y + (q.y - y) * .67, z: base + thick * .51,
    }))], illuminate(0xc2d2d7, exposure));
  }
  const crest = { x: x + size * angle, y: y - size * angle * .83, z: base + thick * (pine ? 1.28 : 1.21) };
  const light = snow ? PAL.roofSnow : paint;
  for (let k = 0; k < 6; k += 2) {
    const face = [crest, cap[k], cap[k + 1], cap[(k + 2) % 6]];
    const slope = roofSlopeLight(face);
    drawWorldPoly(g, face, illuminate(shade(light, .99 + slope * .23), .42 + slope * .66));
  }
}

/** A two-segment folded frond, including its narrow ground silhouette. */
function frond(g: Graphics, tip: Point, angle: number, length: number, paint: number,
  pose: (pt: Point) => Point, shadow: boolean) {
  const v = radial(angle, length, 0), w = radial(angle + pi / 2, length * .161, 0);
  const at = (along: number, side: number, up: number) => pose({
    x: tip.x + v.x * along + w.x * side, y: tip.y + v.y * along + w.y * side, z: tip.z + up * length,
  });
  const origin = at(0, 0, 0), peak = at(.55, 0, .24), end = at(1, 0, -.215 + .12 * Math.sin(angle * 4));
  for (const i of pair) {
    const verts = [origin, peak, end, at(.51, i, .116)];
    if (shadow) cast(g, verts.map(q => ({ x: q.x + daylight().dx * q.z, y: q.y + daylight().dy * q.z })));
    else drawWorldPoly(g, verts, illuminate(shade(paint, i > 0 ? 1 : .76), roofSlopeLight([origin, verts[3], end])));
  }
}

/** Re-evaluate this small seed only on a cache miss or a moving tree. No leaf
 * bodies, offscreen tickers or geometry retained after a town is released. */
export function drawResidentialTree(g: Graphics, p: Prop, look: SeasonId, pass: Pass = "complete", detail = true) {
  const crown = p.crown!;
  const { seed, height: h, radius: r, girth, form, stage, bark, sparse } = crown;
  const rng = new Rng(seed), pose = treeFrame(p);
  const shadow = pass === "shadow", wood = pass !== "leaves", leaves = pass !== "wood";
  const pine = form === "pine" || form === "fir", palm = form === "palm";
  const small = stage === "new" || stage === "young";
  const tone = leafTone(crown, look), snow = look === "winter" && pine;
  const spin = rng.range(0, 2 * pi);
  const root = { x: 0, y: 0, z: 0 };
  const fork = radial(spin, girth * .24, h * (pine ? .25 : .273));
  const tip = radial(spin + .84, girth * (palm ? .86 : pine ? .18 : .6), stemLength(crown));
  function branch(a: Point, b: Point, size: number, tint = bark, taper?: number) {
    if (wood) limb(g, pose(a), pose(b), size, tint, shadow, taper);
  }
  if (wood) {
    if (stage === "new") {
      const centre = pose(root);
      if (!shadow) {
        const s = worldToScreen(centre.x, centre.y, p.elev);
        g.ellipse(s.x, s.y, .44 * ISO_W, .44 * ISO_H).fill(illuminate(0x704832, .15));
      }
      for (const x of [-.21, .21]) {
        branch({ x, y: 0, z: 0 }, { x, y: 0, z: .9 }, .048, 0xc19359, 1);
        branch({ x, y: 0, z: .79 }, fork, .042, 0x3f5a49, 1);
      }
    }
    if (!small && detail && !shadow && !p.broken) {
      for (let i = 0; i < 4; i++) branch({ x: 0, y: 0, z: .24 },
        radial(spin + 1.61 * i, girth * (i % 2 ? 1.07 : .84), .021), girth * .51, bark, .24);
    }
    branch(root, fork, girth, bark, .81);
    branch(fork, tip, girth * .815, bark, palm ? .81 : .42);
    if (form === "birch" && detail && !shadow) {
      for (let i = 0; i < 6; i++) {
        const z = h * (.064 + i * .056);
        branch({ x: 0, y: 0, z }, { x: girth * .44, y: 0, z }, .041, 0x534d44);
      }
    }
  }

  const tufts: Tuft[] = [];
  function tuft(at: Point, size: number, thick: number, light: number, angle: number) {
    if (!leaves || !tone) return;
    const { x, y, z } = pose(at);
    const width = size * (look === "spring" && !pine && form !== "flowering" ? .84 : 1);
    if (shadow) {
      const w = width * (pine ? 1.18 : 1.45);
      cast(g, sweep(x, y, w, w * .93, angle, Math.max(0, z - thick * .45), z + thick * .42), pine ? .82 : .76);
      return;
    }
    tufts.push({ x, y, z, size: width, thick, angle: Math.sin(angle) * .24, paint: shade(tone, light) });
  }
  if (palm) {
    if (!leaves) return;
    for (let i = 0; i < 12; i++) {
      const a = spin + i * 2.4;
      frond(g, tip, a, r * rng.range(.69, 1.06) * (i < 8 ? 1 : .62), shade(tone!, .84 + i * .026), pose, shadow);
    }
  } else if (pine) {
    // Offset the skirt and tip of each whorl to break up the cone.
    const tiers = small ? 4 : 6;
    for (let i = 0; i < tiers; i++) {
      const u = i / (tiers - 1);
      const a = spin + i * 2.4, size = r * (1 - .82 * u);
      const centre = radial(a, size * .071, h * (.462 + u * .411));
      const thick = h * (.225 - u * .058);
      if (sparse && i === 1) continue;
      tuft(centre, size, thick, .8 + .25 * u, a);
      if (i < tiers - 2 && !small) for (const j of pair) {
        tuft(radial(a + j * 1.51, size * .68, centre.z - thick * .19), size * .49, thick * .55, .72 + u * .19, a + j);
      }
    }
  } else {
    const count = small ? 4 : form === "birch" ? 5 : 7;
    for (let i = 0; i < count; i++) {
      const a = spin + i * 2 * pi / count + rng.range(-.24, .24);
      const near = Math.max(0, Math.cos(a - pi / 4));
      const limbLength = r * rng.range(.49, .714) * (1 - near * .28);
      // The near edge opens up above the main fork. A little high-low
      // variation in the branches keeps the winter scaffold irregular.
      const z = h * (rng.range(.562, .717) + near * .19);
      const bend = radial(a + .22, limbLength * .49, z * .71);
      const end = radial(a, limbLength, z);
      const size = r * rng.range(.36, .53) * (1 - near * .2);
      const thick = h * rng.range(.157, .222);
      const dry = sparse && (i === 0 || i === 2 || i === 5);
      const joint = .19 * (i % 3);
      branch({ x: fork.x + (tip.x - fork.x) * joint, y: fork.y + (tip.y - fork.y) * joint,
        z: fork.z + (tip.z - fork.z) * joint }, bend, girth * .45);
      branch(bend, end, girth * .28);
      if (form === "banyan" && i % 2 === 1 && !p.broken)
        branch(radial(a, .44 * Math.min(p.w, p.d), 0), bend, .141);
      const shoot = radial(a + .46, limbLength * .89, z + h * .12);
      if (!tone || dry || detail) branch(bend, shoot, girth * .17);
      if (!tone || dry) {
        const bareEnd = radial(a - .21, limbLength * (dry ? 1.74 : 1.35), z + h * .13);
        branch(end, bareEnd, girth * .16);
        branch(shoot, radial(a + .78, limbLength * .96, z + h * .197), girth * .127);
        if (detail && !shadow) {
          branch(bareEnd, radial(a - .39, limbLength * (dry ? 1.94 : 1.51), z + h * .167), girth * .094);
          branch(bareEnd, radial(a - .18, limbLength * 1.39, z + h * .222), girth * .09);
          if (!dry) branch({ ...bend, z: bend.z + .039 }, { ...end, z: end.z + .039 }, girth * .09, 0xc3c6bc);
        }
        continue;
      }
      tuft(end, size, thick, .77 + i * .026, a);
      tuft(shoot, size * .86, thick * .86, .98 + i * .012, a + .5);
      if (!small && detail && !shadow) {
        tuft(radial(a - .19, limbLength + size * .57, z + thick * .32), size * .43, thick * .49, .97, a);
      }
    }
    for (let i = 0; i < 3; i++) {
      const a = spin + i * 2.2;
      const point = radial(a, r * (i === 2 ? .095 : .23), h * (.795 + i * .055));
      branch(tip, point, girth * .21);
      tuft(point, r * (.56 - i * .093), h * .19, 1.07 + i * .045, a);
    }
  }
  if (!leaves || shadow) return;
  const order = (q: Point) => q.x + q.y + q.z * 1.51;
  tufts.sort((a, b) => order(a) - order(b));
  for (const t of tufts) {
    foliage(g, t, pine, snow);
    if (detail && !pine && t.size > .31) {
      const bloom = form === "flowering" && (look === "spring" || p.assetId === "plumeria");
      const light = mixHex(t.paint, bloom ? 0xffeada : daylight().highlight, bloom ? .73 : .19);
      if (bloom || t.angle > .035) {
        const x = t.x + t.size * t.angle, y = t.y - t.size * .33;
        drawOrientedIsoBox(g, x, y, t.angle, t.size * .31, t.size * .21, t.z + t.thick * .579,
          t.thick * .103, light, t.paint, t.paint);
        drawOrientedIsoBox(g, x - t.size * .22, y + t.size * .17, t.angle, t.size * .18, t.size * .22,
          t.z + t.thick * .54, t.thick * .11, light, t.paint, t.paint);
      }
    }
  }
  if ((palm || form === "fruit") && !p.tree?.shed) {
    const def = getAsset(p.assetId);
    for (const fruit of treeOf(def)?.fruit ?? []) {
      const x = Math.cos(p.heading), y = Math.sin(p.heading);
      const q = pose({ x: fruit.along * x - fruit.across * y, y: fruit.along * y + fruit.across * x,
        z: fruit.z * h / def.footprint.h });
      if (palm) limb(g, pose(tip), q, .045, bark, false);
      drawOrientedIsoBox(g, q.x, q.y, p.heading, fruit.len, fruit.wid, q.z, fruit.h, fruit.top, fruit.left, fruit.right);
    }
  }
}
