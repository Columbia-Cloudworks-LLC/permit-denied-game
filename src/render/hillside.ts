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
    if (slope > 1.38 && rng.chance(.72)) {
      // Long discontinuous bedding on the exposed cut. Avoid stretching texture flecks.
      const size = rng.range(.5, 1.6), dir = rng.range(-.3, .24);
      const stratum = (u: number, v: number) => [c.x + u * size, c.y + (v + dir * u) * size];
      const tint = lit * rng.range(.88, 1.17), base = dry ? 0x986648 : coastal ? 0x706557 : 0x76716a;
      g.poly([...stratum(-14,0),...stratum(-8,-4),...stratum(12,-2),...stratum(16,1),
        ...stratum(6,3),...stratum(2,12),...stratum(-7,16),...stratum(-9,7)])
        .fill({ color:shade(base,.73*tint),alpha:.55 });
      g.poly([...stratum(-14,0),...stratum(-8,-4),...stratum(12,-2),...stratum(16,1),...stratum(-3,1)])
        .fill({color:shade(base,1.32*tint),alpha:.75});
    } else if (slope > .54 && cluster > .89 || coastal && z < 1.2 && rng.chance(.36)) {
      // Angular blocks with independent fracture directions and thin sunlit edges.
      const s = rng.range(.4, 1.32) * Math.min(1.45, .46 + slope);
      const w = s * rng.range(5, 21), h = s * rng.range(3, 11), u = c.x, v = c.y;
      const tint = lit * rng.range(.78, 1.2);
      const base = dry ? 0xa67551 : coastal ? 0x89735d : 0x79746d;
      const left = u - w, right = u + w * .58, split = u - w * .37;
      g.poly([left,v-h*.45,split,v-h*.12,right,v-h*.37,right-2,v+h*.24,u,v+h*.48,left+3,v+h*.31])
        .fill({ color: shade(base, .62*tint), alpha: .87 });
      g.poly([split,v-h*.12,right,v-h*.37,right-2,v+h*.24,u,v+h*.48,split,v+h*.29])
        .fill(shade(base, tint));
      g.poly([left,v-h*.45,u-w*.36,v-h,right-1,v-h*.76,right,v-h*.37,split,v-h*.12])
        .fill(shade(base, 1.19*tint));
    } else if (slope < 1.15 && cluster > (dry ? .62 : coastal ? .88 : 1.12) && (!coastal || z > 1)) {
      const s = rng.range(.38, 1.31) * (dry ? 1.15 : .81);
      const tint = lit * rng.range(.73, 1.16);
      const base = dry ? rng.pick([0x737038,0x686434,0x526039,0x887d43]) : 0x506e36;
      g.ellipse(c.x-2*s,c.y+1,10*s,3.4*s).fill({ color: 0x342320, alpha: .41 });
      for (let j = 0; j < 3; j++) {
        const u = c.x + (j-1) * 4.6*s, v = c.y - (j === 1 ? 2 : 0)*s;
        const w = s * rng.range(2.5,5.6), h = s * rng.range(3,8);
        g.poly([u-w,v-h*.76,u,v-h,u+w,v-h*.7,u+w*.74,v,u-w*.55,v+1]).fill(shade(base, tint*.72));
        g.poly([u-w,v-h*.76,u-w*.37,v-h*1.24,u+w*.69,v-h*1.1,u+w,v-h*.57,u,v-h*.36])
          .fill(shade(base, tint*1.34));
      }
    }
  }
}
