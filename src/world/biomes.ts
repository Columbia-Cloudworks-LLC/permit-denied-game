import { Rng } from "../game/rng";
import type { DistrictId } from "../game/session";
import type { TopologyFamily } from "./rural";

export type BiomeId =
  | "temperate-broadleaf"
  | "northern-conifer"
  | "mixed-woodland"
  | "agricultural-plain"
  | "arid-scrub"
  | "subtropical-coast"
  | "tropical-island";

export type FieldCropId = "corn" | "wheat" | "soy" | "pineapple" | "sugarcane" | "taro";
/** Crops that only a tropical island grows: plantation pineapple and cane, and dryland kalo. They stand all year. */
export const TROPICAL_CROPS: readonly FieldCropId[] = ["pineapple", "sugarcane", "taro"];
export type FieldState = "tilled" | "short" | "mature" | "stubble";
export type BiomeGroundCover = "grass" | "scrub" | "dirt" | "prairie" | "duff" | "leaf-litter";

export interface BiomeProfile {
  id: BiomeId;
  trees: readonly string[];
  saplings: readonly string[];
  shrubs: readonly string[];
  /** Further native species the climate zone may scatter (`src/world/landforms.ts`); absent means none. */
  accents?: readonly string[];
  crops: readonly FieldCropId[];
  waterLikelihood: number;
  forestDensity: number;
  fieldDensity: number;
  groundCover: readonly BiomeGroundCover[];
  /**
   * Deep beach sand, 0 to 1: how hard `sand` off the pavement drags on tracks and tyres
   * (`groundDragAt` in `sim/planGimmick.ts`). Absent, sand drives like any other open ground.
   */
  softSand?: number;
}

export const BIOME_IDS: readonly BiomeId[] = [
  "temperate-broadleaf",
  "northern-conifer",
  "mixed-woodland",
  "agricultural-plain",
  "arid-scrub",
  "subtropical-coast",
  "tropical-island",
];

/** Seed-rolled biomes. Arid scrub, the subtropical coast and the tropical island are only ever assigned by climate, so legacy seeds keep their roll. */
const ROLLED_BIOMES = BIOME_IDS.slice(0, 4);

const BIOME_SALT = 0xb10be;
/** Campaign region roll. Separate from per-level layout and season streams. */
const CAMPAIGN_BIOME_SALT = 0xc0a91b;

export function selectCampaignBiome(campaignSeed: number): BiomeProfile {
  const rng = new Rng((campaignSeed ^ CAMPAIGN_BIOME_SALT) >>> 0);
  return BIOME_PROFILES[ROLLED_BIOMES[rng.int(0, ROLLED_BIOMES.length - 1)]!]!;
}

export function biomeById(id: string | undefined | null): BiomeProfile | undefined {
  if (!id || !(BIOME_IDS as readonly string[]).includes(id)) return undefined;
  return BIOME_PROFILES[id as BiomeId];
}

export const BIOME_PROFILES: Record<BiomeId, BiomeProfile> = {
  "temperate-broadleaf": {
    id: "temperate-broadleaf",
    trees: ["oak"],
    saplings: ["oak-sapling"],
    shrubs: ["oak-shrub"],
    crops: ["corn", "wheat"],
    waterLikelihood: 0.72,
    forestDensity: 0.7,
    fieldDensity: 0.35,
    groundCover: ["grass", "leaf-litter", "dirt"],
  },
  "northern-conifer": {
    id: "northern-conifer",
    trees: ["pine"],
    saplings: ["pine-sapling"],
    shrubs: ["pine-shrub"],
    crops: ["wheat"],
    waterLikelihood: 0.8,
    forestDensity: 0.85,
    fieldDensity: 0.15,
    groundCover: ["duff", "scrub", "grass"],
  },
  "mixed-woodland": {
    id: "mixed-woodland",
    trees: ["oak", "pine"],
    saplings: ["oak-sapling", "pine-sapling"],
    shrubs: ["oak-shrub", "pine-shrub"],
    crops: ["corn", "wheat", "soy"],
    waterLikelihood: 0.78,
    forestDensity: 0.75,
    fieldDensity: 0.3,
    groundCover: ["grass", "scrub", "leaf-litter"],
  },
  "agricultural-plain": {
    id: "agricultural-plain",
    trees: ["oak"],
    saplings: ["oak-sapling"],
    shrubs: ["oak-shrub"],
    crops: ["corn", "wheat", "soy"],
    waterLikelihood: 0.45,
    forestDensity: 0.22,
    fieldDensity: 0.95,
    groundCover: ["prairie", "grass", "dirt"],
  },
  "arid-scrub": {
    id: "arid-scrub",
    trees: ["saguaro-cactus", "desert-palm"],
    saplings: ["yucca-scrub"],
    shrubs: ["yucca-scrub"],
    accents: ["prickly-pear", "agave", "creosote-bush", "sagebrush", "joshua-tree", "mesquite"],
    crops: ["wheat"],
    waterLikelihood: 0.12,
    forestDensity: 0.1,
    fieldDensity: 0.08,
    groundCover: ["dirt", "scrub", "prairie"],
  },
  "subtropical-coast": {
    id: "subtropical-coast",
    trees: ["sabal-palm", "oak"],
    saplings: ["oak-sapling", "palmetto-scrub"],
    shrubs: ["palmetto-scrub", "oak-shrub"],
    accents: ["desert-palm", "yucca-scrub"],
    crops: ["soy", "corn"],
    waterLikelihood: 0.85,
    forestDensity: 0.3,
    fieldDensity: 0.25,
    groundCover: ["grass", "scrub", "dirt"],
  },
  // A volcanic island: coconut palms and banyans over emerald ground cover, red soil where it is bare, coral sand at the water.
  "tropical-island": {
    id: "tropical-island",
    trees: ["coconut-palm", "banyan"],
    saplings: ["ti-plant", "plumeria"],
    shrubs: ["hibiscus", "ti-plant"],
    accents: ["plumeria", "naupaka", "sabal-palm"],
    crops: TROPICAL_CROPS,
    waterLikelihood: 0.9,
    forestDensity: 0.35,
    fieldDensity: 0.12,
    groundCover: ["grass", "scrub", "dirt"],
    softSand: 0.62,
  },
};

const SPECIES = new Set([
  "oak", "pine", "oak-sapling", "pine-sapling", "oak-shrub", "pine-shrub", "saguaro-cactus", "yucca-scrub", "desert-palm",
  "prickly-pear", "agave", "creosote-bush", "sagebrush", "joshua-tree", "mesquite", "palmetto-scrub", "sabal-palm",
  "coconut-palm", "banyan", "ti-plant", "plumeria", "hibiscus", "naupaka",
]);

export function speciesCompatible(biome: BiomeProfile, assetId: string): boolean {
  if (!SPECIES.has(assetId)) return true;
  return biome.trees.includes(assetId) || biome.saplings.includes(assetId) || biome.shrubs.includes(assetId) || !!biome.accents?.includes(assetId);
}

export function selectBiome(district: Exclude<DistrictId, "classic">, seed: number, topology: TopologyFamily): BiomeProfile {
  const rng = new Rng(seed ^ BIOME_SALT);
  const weights = biomeWeights(district, topology);
  return BIOME_PROFILES[pickWeighted(ROLLED_BIOMES, (id) => Math.max(0, weights[id]), rng)];
}

export function defaultBiome(): BiomeProfile {
  return BIOME_PROFILES["temperate-broadleaf"];
}

function biomeWeights(district: Exclude<DistrictId, "classic">, topology: TopologyFamily): Record<BiomeId, number> {
  const weights: Record<BiomeId, number> = {
    "temperate-broadleaf": 3,
    "northern-conifer": 2,
    "mixed-woodland": 3,
    "agricultural-plain": 2,
    "arid-scrub": 0,
    "subtropical-coast": 0,
    "tropical-island": 0,
  };
  switch (topology) {
    case "curve-farm":
    case "frontage":
      weights["agricultural-plain"] += 10;
      break;
    case "county":
      weights["temperate-broadleaf"] += 4;
      break;
    case "tjunction":
      weights["northern-conifer"] += 5;
      break;
    case "loop":
    case "crossroads":
      weights["mixed-woodland"] += 4;
      break;
    default: {
      const _never: never = topology;
      return _never;
    }
  }
  if (district === "d10") weights["agricultural-plain"] += 2;
  if (district === "d100") {
    weights["mixed-woodland"] += 2;
    weights["agricultural-plain"] -= 1;
  }
  return weights;
}

function pickWeighted<T>(items: readonly T[], weight: (item: T) => number, rng: Rng): T {
  const total = items.reduce((sum, item) => sum + weight(item), 0);
  let roll = rng.range(0, Math.max(1e-6, total));
  for (const item of items) {
    roll -= weight(item);
    if (roll <= 0) return item;
  }
  return items[items.length - 1]!;
}
