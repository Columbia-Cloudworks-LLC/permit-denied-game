import type { Graphics } from "pixi.js";
import { Rng } from "../game/rng";
import { Grade, gradient, heightAt, type Relief } from "../world/elevation";
import { worldToScreen } from "../world/iso";
import { surfaceAt } from "../world/terrain";
import type { Town } from "../world/town";
import { noise, type LandscapeRect } from "./landscape";
import { daylight } from "./lighting";
import { shade } from "./palette";
import type { ForestGarnish } from "./forestCanopy";

/** Patchy stands use the same cached canopy and moving shadow budget as the other
 * woods. Exclude developed ground and keep a gap along the pass. */
export function standOfPines(town: Town, f: Relief): ForestGarnish[] {
  const rng = new Rng(town.seed ^ 0x7198), out: ForestGarnish[] = [];
  for (let n = 0; n < 5400; n++) {
    const x = rng.range(f.ox + 1, f.ox + f.cols - 2), y = rng.range(f.oy + 1, f.oy + f.rows - 2);
    if (surfaceAt(town.surface!, x, y) !== "grass") continue;
    const z = heightAt(f, x, y);
    const { dx, dy } = gradient(f, x, y);
    if (z > 26 || dx * dx + dy * dy > .96 || noise(.1*x,.1*y) + noise(.26*x,.26*y) * .35 < .64 ||
      f.grade[Math.round(y - f.oy) * f.cols + Math.round(x - f.ox)]) continue;
    out.push({ x, y, heading: rng.range(-.8, .8), form: "edge", species: rng.chance(.86) ? "pine" : "pine-sapling",
      scale: rng.range(.72, 1.7), tint: rng.int(0, 2), seed: n, phenology: town.look });
  }
  return out;
}

/** A short, broken band of strata. The long axis follows the projected
 * contour, with a local dip shared by neighbouring fractures. The lower
 * facets disappear into scree instead of outlining each block. */
export function outcrop(g: Graphics, rng: Rng, u: number, v: number, dip: number, scale: number, base: number, tint: number) {
  const w = scale * rng.range(8, 19), h = scale * rng.range(10, 20);
  const left = rng.range(-.91, -.46), right = rng.range(.36, .96);
  const crown = rng.range(-.55, .5), foot = rng.range(-.35, .45);
  const p = (x: number, y: number) => [u + w*x - h*y*dip*.64, v + dip*w*x + h*y];
  const a = p(-1, .14), b = p(left, -.42), c = p(crown, -rng.range(.52, 1));
  const d = p(right, -.46), e = p(1, .07), f = p(foot, rng.range(-.35, -.04));
  const root = p(foot - .11, rng.range(.22, .71));
  g.poly([...p(-1.23,.19), ...b, ...d, ...p(1.1,.18), ...p(.4,.56), ...p(-.64,.59)])
    .fill({color:0x361f17,alpha:.25});
  g.poly([...a, ...b, ...c, ...d, ...e, ...p(right,.32), ...root, ...p(left,.37)])
    .fill({color:shade(base,.61*tint),alpha:.84});
  g.poly([...f, ...d, ...e, ...p(right,.32), ...root]).fill(shade(base,.99*tint));
  g.poly([...a, ...b, ...c, ...d, ...f]).fill(shade(base,1.27*tint));
  if (h > 8) {
    g.poly([...b, ...c, ...p(crown+.17,-.42), ...f]).fill({color:shade(base,1.54*tint),alpha:.51});
    g.poly([...p(.09,.07), ...p(.67,-.16), ...p(.54,.01)]).fill({color:0x422f21,alpha:.45});
  }
}

/** Small angular ledges break the soil silhouette. Low plants collect in sheltered
 * pockets. Ground detail is baked by tile and never participates in collision. */
export function hillsideDetail(g: Graphics, f: Relief, tile: LandscapeRect, town: Town) {
  const rng = new Rng(town.seed ^ tile.x * 1871 ^ tile.y * 3323);
  const sun = daylight();
  const dry = f.dry, coastal = town.biome.id === "subtropical-coast" && !dry;
  if (town.look === "winter" || town.biome.id === "agricultural-plain") return;
  const n = tile.w * tile.d * (dry ? 1.3 : .62);
  for (let i = 0; i < n; i++) {
    const x = tile.x + rng.next() * tile.w, y = tile.y + rng.next() * tile.d;
    const kind = surfaceAt(town.surface!, x, y);
    if (kind === "developed" || kind === "water" || kind === "field" ||
      f.grade[Math.round(y - f.oy) * f.cols + Math.round(x - f.ox)] !== Grade.Natural) continue;
    const { dx, dy } = gradient(f, x, y);
    const slope = Math.hypot(dx, dy), z = heightAt(f, x, y);
    const a = noise(x * .51 + z * .09, y * .47), cluster = a + .6 * noise(x * .15, y * .15);
    const c = worldToScreen(x, y, z);
    const lit = 1 - .34 * (dx * sun.x + dy * sun.y) * sun.direct / Math.hypot(1, slope);
    // Clusters expose one shared seam. Keep soil pockets between bands,
    // and keep the sea, graded trail and the sign's footings clear.
    if (x < f.ox+.9 || y < f.oy+.9 || x > f.ox+f.cols-1.9 || y > f.oy+f.rows-1.9) continue;
    if (dry && Math.abs(x+y-114) < 1.6 && Math.abs(x-y) < 10) continue;
    const steep = slope > 1.24;
    if ((steep && cluster > .64 || slope > .48 && cluster > .91 || coastal && z < 1.2)
        && rng.chance(steep ? .33 : .28)) {
      const seam = noise(x*.11, y*.16) - .5;
      const dip = Math.atan((dy-dx)*.48 / (dx+dy || .01))*.39 + seam*.58;
      const s = rng.range(.39,1.16) * Math.min(1.37,.49+slope);
      const tint = lit * rng.range(.85, 1.13);
      const base = dry ? rng.pick([0x976347,0xb1815a,0x966446]) : coastal ? 0x81705e : 0x777570;
      const span = steep ? rng.int(2,4) : rng.int(1,3);
      for (let j=0; j<span; j++) {
        const step = (j-(span-1)*.5)*s;
        const u = c.x + step*13, v = c.y + step*13*dip + Math.abs(step)*rng.range(5,13);
        outcrop(g,rng,u,v,dip,s*rng.range(.77,1.12)/(1+Math.abs(step)*.45),base,tint);
      }
    } else if (slope < 1.15 && cluster > (dry ? .62 : coastal ? .88 : 1.12) && (!coastal || z > 1)) {
      const s = rng.range(.35,1.32) * (dry ? 1.15 : .81);
      const tint = lit * rng.range(.73,1.16);
      const base = dry ? rng.pick([0x737038,0x686434,0x526039,0x887d43]) : 0x506e36;
      const u = c.x, v = c.y, w = rng.range(5,9)*s, h = rng.range(6,11)*s;
      const a = u + w*rng.range(-.5,.39);
      // A single angular contact patch and connected branching crown.
      g.poly([u-w-s*3,v+1, u,v-h*.5, u+w,v, u+w*.36,v+3*s, u-w*.54,v+2*s])
        .fill({color:0x342320,alpha:.37});
      g.poly([u-w,v-h*.47, a,v-h, u+w,v-h*.51, u+w*.76,v, a,v+s, u-w*.64,v])
        .fill(shade(base,tint*.72));
      g.poly([u-w,v-h*.47, u-w*.59,v-h*.83, a,v-h*.72, a+w*.29,v-h*.31, u-w*.46,v-h*.27])
        .fill(shade(base,tint*1.03));
      g.poly([a-w*.32,v-h*.86, a,v-h*1.15, u+w*.72,v-h*.97, u+w,v-h*.51, a+w*.21,v-h*.48])
        .fill(shade(base,tint*1.34));
      if (w > 6 && a > u-w*.3) {
        g.poly([u-w*1.2,v-h*.26,u-w*.82,v-h*.85,u-w*.15,v-h*.63,u-w*.18,v,u-w*.9,v+s])
          .fill(shade(base,tint*.88));
        g.poly([u-w*1.2,v-h*.26,u-w*.82,v-h*.85,u-w*.15,v-h*.63,u-w*.51,v-h*.35])
          .fill(shade(base,tint*1.18));
      }
    }
  }
}
