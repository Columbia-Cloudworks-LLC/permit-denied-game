import { mixSeed, Rng } from "../game/rng";
import type { Prop } from "../structure/types";
import type { Household } from "./household";
import type { SeasonId } from "./season";
import type { Town } from "./town";

/** Crown dimensions live independently of the reserved stem on the ground.
 * No geometry or mutable simulation state is kept per branch. */
export interface ResidentialCrown {
  seed: number;
  stage: "new" | "young" | "established" | "mature" | "old";
  form: "oak" | "maple" | "birch" | "flowering" | "pine" | "fir" | "palm" | "banyan" | "mesquite" | "fruit";
  height: number;
  radius: number;
  girth: number;
  bark: number;
  sparse: boolean;
  drought?: 'dry' | 'bare';
}

const forms: Record<string, ResidentialCrown["form"]> = {
  "mature-tree": "oak", oak: "oak", sapling: "oak", "oak-sapling": "oak", "pine-sapling": "pine", pine: "pine",
  "coconut-palm": "palm", "sabal-palm": "palm", "desert-palm": "palm", banyan: "banyan",
  mesquite: "mesquite", plumeria: "flowering", "citrus-tree": "fruit",
};

/** Vary silhouettes inside the biome's own species, without advancing any
 * placement stream. A veteran can predate its house by several generations. */
export function dressCanopy(p: Prop, t: Town, profile: Pick<Household, "seed" | "community" | "age" | "interest" | "maintenance">, old: boolean): void {
  let form = forms[p.assetId];
  if (!form) return;
  const seed = mixSeed(profile.seed ^ Math.imul(Math.round(p.x * 64), 15731) ^ Math.round(p.y * 64));
  const rng = new Rng(seed);
  const sapling = p.assetId.endsWith("sapling");
  const stage = sapling ? profile.age === "new" ? "new" : "young" :
    old ? "old" : profile.age === "new" ? "young" : profile.age;
  const warm = t.biome.id === "subtropical-coast" || t.biome.id === "tropical-island";
  if (form === "oak" && !warm) {
    const showy = profile.community === "estate" || profile.interest === "gardener";
    const birch = profile.community === "lakeside" || t.biome.id === "mixed-woodland";
    if (!old && rng.chance(showy ? .38 : .105)) form = "flowering";
    else if (!old && rng.chance(birch ? .31 : .08)) form = "birch";
    else if (rng.chance(profile.community === "historic" ? .64 : .43)) form = "maple";
  } else if (form === "pine" && rng.chance(.42)) form = "fir";

  const conifer = form === "pine" || form === "fir";
  const h = { new: 1.96, young: 2.68, established: 4.22, mature: 5.55, old: 6.76 }[stage];
  const height = rng.range(.91, 1.11) * (form === "flowering" || form === "fruit" ? Math.min(h, 3.66) :
    form === "mesquite" ? h * .73 : conifer || form === "birch" ? h * 1.1 : h);
  const radius = height * rng.range(.92, 1.06) * {
    oak: .436, maple: .36, birch: .244, flowering: .41, pine: .258, fir: .203, palm: .318,
    banyan: .51, mesquite: .53, fruit: .42,
  }[form];
  const girth = Math.min(.94 * Math.min(p.w, p.d), height * (form === "birch" ? .041 :
    form === "palm" ? .063 : form === "banyan" ? .142 : conifer ? .069 : .083));
  const bark = form === "birch" ? 0xded8b9 : form === "palm" ? 0xb58b57 : rng.pick([0x815230, 0x775137, 0x674830]);
  const sparse = form !== "palm" && !sapling && rng.chance(profile.maintenance === "neglected" ? .45 :
    profile.maintenance === "weathered" ? .16 : .024);
  p.crown = { seed, form, stage, height, radius, girth, bark, sparse };
}

/** Retain the exact height of the main stem when it becomes a log. */
export function stemLength({ form, height }: ResidentialCrown): number {
  return height * (form === "palm" ? .89 : form === "pine" || form === "fir" ? .87 : .78);
}

/** Absent colour means bare wood. The same tint reaches the leaf fragments. */
export function leafTone(c: ResidentialCrown, look: SeasonId): number | undefined {
  const { form, seed } = c;
  if (c.drought === "bare") return;
  if (c.drought === "dry") return seed & 16 ? 0x9e8543 : 0x89813b;
  if (form === "pine" || form === "fir") return seed & 16 ? 0x458460 : 0x397769;
  if (form === "palm" || form === "banyan" || form === "fruit") return 0x51934a;
  if (form === "mesquite") return 0x909b56;
  if (look === "winter") return;
  if (look === "autumn") return form === "birch" ? 0xe6bc43 : form === "maple" ?
    [0xdd4a26, 0xe96622, 0xbc4229][seed % 3] : [0xd18d21, 0xb75e2d, 0xba8733, 0xd49c38][seed % 4];
  if (look === "spring") return form === "flowering" ? (seed & 1 ? 0xf2a6ae : 0xf6dbbe) : 0x8cb854;
  return form === "birch" ? 0x91b848 : [0x72a342, 0x608d38, 0x5b983f, 0x529444][seed % 4];
}
