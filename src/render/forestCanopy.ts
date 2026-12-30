import type { Graphics } from "pixi.js";
import type { BiomeProfile } from "../world/biomes";
import type { SeasonId } from "../world/season";
import { Rng } from "../game/rng";
import { forEachSurfaceCell, SURFACE_CHUNK, SURFACE_ID, type SurfaceGrid } from "../world/terrain";
import { drawOrientedIsoBox, headingOffset, mixHex } from "./drawIso";
import { daylight } from "./lighting";
import { shade } from "./palette";

export const FOREST_GARNISH_CHUNK_CAP = 140;

/** The island's jungle: nothing here grows off a tropical island, and no temperate species grows on one. */
export type JungleSpecies = "jungle-broadleaf" | "jungle-palm" | "tree-fern" | "banana" | "bamboo" | "jungle-fern";
export type ForestSpecies = "oak" | "pine" | "oak-sapling" | "pine-sapling" | "oak-shrub" | "pine-shrub" | "scrub" | JungleSpecies;
export type ForestForm = "interior" | "edge" | "understory";

export interface ForestGarnish {
  paint?: (g: Graphics, tree: ForestGarnish, alpha: number) => void;
  x: number;
  y: number;
  heading: number;
  species: ForestSpecies;
  form: ForestForm;
  scale: number;
  tint: number;
  seed: number;
  phenology: SeasonId;
}

const OAK_FOL = [
  { t: 0x54863a, l: 0x2a4c20, r: 0x3e6828 },
  { t: 0x4a7a32, l: 0x24441c, r: 0x365e22 },
  { t: 0x5e9244, l: 0x305624, r: 0x487630 },
] as const;
const OAK_CROWN = [
  { t: 0x5e9042, l: 0x305824, r: 0x46742c },
  { t: 0x6a9c4c, l: 0x386028, r: 0x528034 },
  { t: 0x54863a, l: 0x2a4c1e, r: 0x426828 },
] as const;
const OAK_TRUNK = { t: 0x9a6a38, l: 0x5a3818, r: 0x7a4e28 };
const PINE_FOL = [
  { t: 0x347850, l: 0x1a4230, r: 0x265c3c },
  { t: 0x2c6c48, l: 0x163828, r: 0x205234 },
  { t: 0x3e8660, l: 0x1e4a34, r: 0x2e6a46 },
] as const;
const PINE_NEEDLE = [
  { t: 0x428858, l: 0x204c34, r: 0x326a44 },
  { t: 0x4a9462, l: 0x265838, r: 0x387850 },
  { t: 0x3a7e52, l: 0x1a4430, r: 0x2a6240 },
] as const;
const PINE_TRUNK = { t: 0x6a4a32, l: 0x3a2818, r: 0x523828 };
const SHRUB_FOL = [
  { t: 0x4a7634, l: 0x26421c, r: 0x365c28 },
  { t: 0x3e6a38, l: 0x1e4028, r: 0x2e5430 },
  { t: 0x567c3c, l: 0x2c4c20, r: 0x406830 },
] as const;
const SPRING_FOL = [
  { t: 0x8cbc62, l: 0x4e7434, r: 0x6a9448 },
  { t: 0x98c86e, l: 0x567c3c, r: 0x74a050 },
  { t: 0x7eb056, l: 0x466830, r: 0x5e8c40 },
] as const;
const AUTUMN_FOL = [
  { t: 0xc45a28, l: 0x7a3018, r: 0xa04420 },
  { t: 0xd4a024, l: 0x8a6414, r: 0xb4841c },
  { t: 0x8a3c22, l: 0x4a2014, r: 0x6a3020 },
] as const;
const AUTUMN_CROWN = [
  { t: 0xe0b040, l: 0x8a6418, r: 0xc48c28 },
  { t: 0xc46830, l: 0x7a3818, r: 0xa45024 },
  { t: 0xa84828, l: 0x642818, r: 0x883820 },
] as const;
const BLOSSOM = { t: 0xf2d0dc, l: 0xc890a4, r: 0xe0b0c0 };

type Tone = { t: number; l: number; r: number };
/** Jungle canopy, deep emerald; the crown and frond tones catch the light above it. */
const JUNGLE_FOL: readonly Tone[] = [
  { t: 0x2a8048, l: 0x14442a, r: 0x1e6038 },
  { t: 0x23743e, l: 0x103c24, r: 0x195632 },
  { t: 0x34904e, l: 0x185030, r: 0x26703c },
];
const JUNGLE_CROWN: readonly Tone[] = [
  { t: 0x4cb060, l: 0x226a3a, r: 0x348a4a },
  { t: 0x3fa256, l: 0x1c5c32, r: 0x2c7c42 },
  { t: 0x7cc45a, l: 0x3a7432, r: 0x569a42 },
];
const FROND: readonly Tone[] = [
  { t: 0x4aa84c, l: 0x1e5a2c, r: 0x2f7c3a },
  { t: 0x3e9a48, l: 0x1a5028, r: 0x287036 },
  { t: 0x64b850, l: 0x2c6a2e, r: 0x44903c },
];
const BANANA_LEAF: readonly Tone[] = [
  { t: 0x58b84e, l: 0x2a6c30, r: 0x3e9040 },
  { t: 0x4cac48, l: 0x24622c, r: 0x36843a },
  { t: 0x74c658, l: 0x347a34, r: 0x50a044 },
];
const BAMBOO_CANE: Tone = { t: 0xb4c45a, l: 0x6e8030, r: 0x92a444 };
const BAMBOO_LEAF: Tone = { t: 0x6cb44e, l: 0x30702e, r: 0x4a903c };
const JUNGLE_TRUNK: Tone = { t: 0x5a4630, l: 0x30241a, r: 0x463626 };
const PALM_TRUNK: Tone = { t: 0x9a8462, l: 0x5a4a34, r: 0x7a6848 };
const FERN_TRUNK: Tone = { t: 0x3a2c22, l: 0x1e1612, r: 0x2c211a };
const TI_LEAF: Tone = { t: 0x9a3454, l: 0x561a30, r: 0x782842 };
/** Hibiscus red, plumeria white, plumeria yellow, heliconia orange. */
const JUNGLE_FLOWER: readonly Tone[] = [
  { t: 0xe23a4a, l: 0x8e1e2c, r: 0xb82c3a },
  { t: 0xf6f0e0, l: 0xb8b09c, r: 0xd8d0bc },
  { t: 0xf2cf4a, l: 0xa48424, r: 0xcca634 },
  { t: 0xf08a24, l: 0xa25412, r: 0xc86e1a },
];

/** Biomes whose woods are jungle: evergreen, thicker underfoot, and drawn with the island species. */
const isJungle = (biome: BiomeProfile | undefined): boolean => biome?.id === "tropical-island";

export function planForestGarnish(grid: SurfaceGrid, biome: BiomeProfile, seed: number, season: SeasonId = "summer"): ForestGarnish[] {
  const buckets = new Map<number, { core: { ix: number; iy: number }[]; floor: { ix: number; iy: number }[] }>();
  forEachSurfaceCell(grid, (_i, ix, iy, id) => {
    if (id !== SURFACE_ID["forest-core"] && id !== SURFACE_ID["forest-floor"]) return;
    const cx = (ix / SURFACE_CHUNK) | 0;
    const cy = (iy / SURFACE_CHUNK) | 0;
    const key = cy * 1024 + cx;
    let bucket = buckets.get(key);
    if (!bucket) {
      bucket = { core: [], floor: [] };
      buckets.set(key, bucket);
    }
    if (id === SURFACE_ID["forest-core"]) bucket.core.push({ ix, iy });
    else bucket.floor.push({ ix, iy });
  });
  const out: ForestGarnish[] = [];
  const jungle = isJungle(biome);
  // Jungle is evergreen: no autumn colour, no bare winter, no spring blossom.
  const phenology = jungle ? "summer" : season;
  for (const cells of buckets.values()) {
    for (const picked of pickChunkCells(grid, cells.core, cells.floor, seed, jungle ? JUNGLE_FILL : WOODS_FILL)) {
      const salt = hashCell(picked.ix, picked.iy, seed);
      const rng = new Rng(salt);
      const species = speciesFor(biome, salt, picked.form);
      const jitter = picked.form === "interior" ? 0.22 : picked.form === "edge" ? 0.38 : 0.3;
      out.push({
        x: grid.ox + (picked.ix + 0.5) * grid.cell + rng.range(-jitter, jitter),
        y: grid.oy + (picked.iy + 0.5) * grid.cell + rng.range(-jitter, jitter),
        heading: rng.range(-0.45, 0.45),
        species,
        form: picked.form,
        scale: scaleFor(picked.form, species, rng),
        tint: salt % 3,
        seed: salt,
        phenology,
      });
    }
  }
  return out;
}

export function drawForestGarnish(g: Graphics, tree: ForestGarnish, alpha = 1): void {
  if (tree.paint) return tree.paint(g, tree, alpha);
  switch (tree.species) {
    case "oak":
      drawOak(g, tree, 1, alpha);
      return;
    case "oak-sapling":
      drawOak(g, tree, 0.62, alpha);
      return;
    case "oak-shrub":
      drawShrub(g, tree, false, alpha);
      return;
    case "pine":
      drawPine(g, tree, 1, alpha);
      return;
    case "pine-sapling":
      drawPine(g, tree, 0.58, alpha);
      return;
    case "pine-shrub":
      drawShrub(g, tree, true, alpha);
      return;
    case "scrub":
      drawShrub(g, tree, true, alpha, SCRUB_MASS);
      return;
    case "jungle-broadleaf":
      drawJungleBroadleaf(g, tree, alpha);
      return;
    case "jungle-palm":
      drawJunglePalm(g, tree, alpha);
      return;
    case "tree-fern":
      drawTreeFern(g, tree, alpha);
      return;
    case "banana":
      drawBanana(g, tree, alpha);
      return;
    case "bamboo":
      drawBamboo(g, tree, alpha);
      return;
    case "jungle-fern":
      drawJungleFern(g, tree, alpha);
      return;
    default: {
      const _never: never = tree.species;
      return _never;
    }
  }
}

// Open crown tips catch the key. The lower tier borrows cool sky from
// the gaps in the canopy, even on the bright side of a forest.
function leafTip(color: number, seed: number): number {
  const sun = daylight();
  return mixHex(color, sun.highlight, sun.direct * (.054 + .065 * sun.warmth + (seed & 7) * .006));
}

function drawOak(g: Graphics, tree: ForestGarnish, mul: number, alpha: number): void {
  if (tree.phenology === "winter") {
    drawBareOak(g, tree, mul, alpha);
    return;
  }
  const s = tree.scale * mul * (tree.phenology === "spring" ? 0.72 : 1);
  const fol = tree.phenology === "autumn" ? AUTUMN_FOL[tree.tint]! : tree.phenology === "spring" ? SPRING_FOL[tree.tint]! : OAK_FOL[tree.tint]!;
  const crown = tree.phenology === "autumn" ? AUTUMN_CROWN[tree.tint]! : tree.phenology === "spring" ? SPRING_FOL[tree.tint]! : OAK_CROWN[tree.tint]!;
  const trunk = tone(OAK_TRUNK, tree.tint);
  if (tree.form === "interior") {
    drawOrientedIsoBox(g, tree.x, tree.y, tree.heading, 1.72 * s, 1.55 * s, 0.85 * s, 1.15 * s, fol.t, mixHex(fol.l, 0x132437, .25), shade(fol.r, .88), alpha);
    const top = headingOffset(tree.x, tree.y, tree.heading, (tree.seed % 2 ? 0.32 : -0.24) * s, 0.15 * s);
    drawOrientedIsoBox(g, top.x, top.y, tree.heading + 0.2, 1.05 * s, 0.92 * s, 1.55 * s, (0.54 + (tree.seed >>> 0) % 7 * 0.06) * s, leafTip(crown.t, tree.seed), crown.l, crown.r, alpha);
    drawBlossom(g, tree, s, alpha);
    return;
  }
  drawOrientedIsoBox(g, tree.x, tree.y, tree.heading, 0.4 * s, 0.4 * s, 0, 1.45 * s, trunk.t, trunk.l, trunk.r, alpha);
  drawOrientedIsoBox(g, tree.x, tree.y, tree.heading, 1.48 * s, 1.32 * s, 1.12 * s, 1.15 * s, fol.t, mixHex(fol.l, 0x132437, .25), shade(fol.r, .88), alpha);
  const lean = tree.seed % 2 ? 1 : -1;
  const side = headingOffset(tree.x, tree.y, tree.heading, lean * 0.61 * s, 0.31 * s);
  const low = headingOffset(tree.x, tree.y, tree.heading, -lean * 0.64 * s, -0.32 * s);
  drawOrientedIsoBox(g, low.x, low.y, tree.heading + 0.28, 0.72 * s, 0.67 * s, 1.03 * s, 0.74 * s, shade(fol.t, 0.81), shade(fol.l, 0.72), fol.r, alpha);
  drawOrientedIsoBox(g, side.x, side.y, tree.heading - 0.35, 0.95 * s, 0.88 * s, 1.35 * s, 0.82 * s, shade(fol.t, 0.92), fol.l, fol.r, alpha);
  drawOrientedIsoBox(g, tree.x + lean * 0.18 * s, tree.y, tree.heading + 0.15, 0.88 * s, 0.78 * s, 1.95 * s, (0.52 + (tree.seed >>> 0) % 5 * 0.1) * s, leafTip(crown.t, tree.seed), crown.l, crown.r, alpha);
  drawBlossom(g, tree, s, alpha);
}

function drawBareOak(g: Graphics, tree: ForestGarnish, mul: number, alpha: number): void {
  const s = tree.scale * mul;
  const trunk = tone(OAK_TRUNK, tree.tint);
  drawOrientedIsoBox(g, tree.x, tree.y, tree.heading, 0.28 * s, 0.28 * s, 0, 1.7 * s, trunk.t, trunk.l, trunk.r, alpha);
  const arm = headingOffset(tree.x, tree.y, tree.heading, 0.22 * s, 0.05 * s);
  drawOrientedIsoBox(g, arm.x, arm.y, tree.heading + 0.7, 0.72 * s, 0.12 * s, 1.15 * s, 0.12 * s, trunk.t, trunk.l, trunk.r, alpha);
  const other = headingOffset(tree.x, tree.y, tree.heading, -0.16 * s, 0.1 * s);
  drawOrientedIsoBox(g, other.x, other.y, tree.heading - 0.55, 0.58 * s, 0.1 * s, 1.35 * s, 0.1 * s, trunk.r, trunk.l, trunk.t, alpha);
  drawOrientedIsoBox(g, tree.x, tree.y, tree.heading, 0.16 * s, 0.16 * s, 1.55 * s, 0.55 * s, trunk.t, trunk.l, trunk.r, alpha);
}

function drawBlossom(g: Graphics, tree: ForestGarnish, s: number, alpha: number): void {
  if (tree.phenology !== "spring" || tree.seed % 5 !== 0) return;
  const spot = headingOffset(tree.x, tree.y, tree.heading, 0.2 * s, -0.08 * s);
  drawOrientedIsoBox(g, spot.x, spot.y, tree.heading, 0.28 * s, 0.22 * s, 1.7 * s, 0.18 * s, BLOSSOM.t, BLOSSOM.l, BLOSSOM.r, alpha);
}

function drawPine(g: Graphics, tree: ForestGarnish, mul: number, alpha: number): void {
  const s = tree.scale * mul;
  const fol = PINE_FOL[tree.tint]!;
  const needle = PINE_NEEDLE[tree.tint]!;
  const trunk = tone(PINE_TRUNK, tree.tint);
  const height = 0.83 + (tree.seed >>> 0) % 11 * 0.035;
  const offset = headingOffset(tree.x, tree.y, tree.heading, (height - 1) * s, 0.1 * s);
  if (tree.form === "interior") {
    drawOrientedIsoBox(g, tree.x, tree.y, tree.heading + height, 1.43 * s, 1.17 * s, 0.7 * s, 0.95 * s, fol.t, mixHex(fol.l, 0x132437, .25), shade(fol.r, .88), alpha);
    drawOrientedIsoBox(g, offset.x, offset.y, tree.heading + height, 0.83 * s, 0.72 * s, 1.39 * s, height * s, leafTip(needle.t, tree.seed), needle.l, needle.r, alpha);
    if (height > 1) drawOrientedIsoBox(g, offset.x, offset.y, tree.heading, 0.39 * s, 0.36 * s, (1.22 + height) * s, 0.55 * s, needle.t, fol.l, fol.r, alpha);
    return;
  }
  drawOrientedIsoBox(g, tree.x, tree.y, tree.heading, 0.3 * s, 0.3 * s, 0, 1.7 * s, trunk.t, trunk.l, trunk.r, alpha);
  drawOrientedIsoBox(g, tree.x, tree.y, tree.heading + 0.48, 1.58 * s, 1.29 * s, 0.72 * s, 0.88 * s, fol.t, mixHex(fol.l, 0x132437, .25), shade(fol.r, .88), alpha);
  drawOrientedIsoBox(g, tree.x, tree.y, tree.heading, 1.02 * s, 1.02 * s, 1.42 * s, 0.82 * s, leafTip(needle.t, tree.seed), needle.l, needle.r, alpha);
  drawOrientedIsoBox(g, tree.x, tree.y, tree.heading - 0.35, 0.73 * s, 0.68 * s, 2.05 * s, 0.78 * s, fol.t, mixHex(fol.l, 0x132437, .25), shade(fol.r, .88), alpha);
  drawOrientedIsoBox(g, offset.x, offset.y, tree.heading, 0.4 * s, 0.4 * s, 2.55 * s, (height - 0.4) * s, leafTip(needle.t, tree.seed), needle.l, needle.r, alpha);
  if (tree.phenology === "winter") {
    drawOrientedIsoBox(g, offset.x, offset.y, tree.heading, 0.28 * s, 0.28 * s, (1.99 + height) * s, 0.16 * s, 0xe4eef4, 0xb7c6d0, 0xd0dce6, alpha);
  }
}

function drawShrub(g: Graphics, tree: ForestGarnish, pine: boolean, alpha: number, dry?: typeof SCRUB_MASS): void {
  const s = tree.scale;
  if (!pine && tree.phenology === "winter") {
    const trunk = tone(OAK_TRUNK, tree.tint);
    drawOrientedIsoBox(g, tree.x, tree.y, tree.heading, 0.16 * s, 0.16 * s, 0, 0.42 * s, trunk.t, trunk.l, trunk.r, alpha);
    return;
  }
  const fol = dry ?? (pine
    ? PINE_FOL[tree.tint]!
    : tree.phenology === "autumn"
      ? AUTUMN_FOL[tree.tint]!
      : tree.phenology === "spring"
        ? SPRING_FOL[tree.tint]!
        : SHRUB_FOL[tree.tint]!);
  drawOrientedIsoBox(g, tree.x, tree.y, tree.heading, 0.95 * s, 0.82 * s, 0, 0.55 * s, fol.t, mixHex(fol.l, 0x132437, .25), shade(fol.r, .88), alpha);
  const bump = headingOffset(tree.x, tree.y, tree.heading, 0.16 * s, -0.12 * s);
  drawOrientedIsoBox(g, bump.x, bump.y, tree.heading + 0.4, 0.62 * s, 0.55 * s, 0.28 * s, 0.42 * s, shade(fol.t, 1.08), fol.l, fol.r, alpha);
}

/** A tall trunk under a wide canopy stepped in three tones; one in three carries a lighter crown, and a few are in flower. */
function drawJungleBroadleaf(g: Graphics, tree: ForestGarnish, alpha: number): void {
  const s = tree.scale;
  const fol = JUNGLE_FOL[tree.tint]!;
  const crown = tree.seed % 3 === 0 ? JUNGLE_CROWN[tree.tint]! : JUNGLE_FOL[(tree.tint + 2) % 3]!;
  // Interior trees stand shoulder to shoulder: the trunk is hidden, so it is not drawn.
  if (tree.form !== "interior") {
    const trunk = tone(JUNGLE_TRUNK, tree.tint);
    drawOrientedIsoBox(g, tree.x, tree.y, tree.heading, 0.36 * s, 0.36 * s, 0, 1.7 * s, trunk.t, trunk.l, trunk.r, alpha);
  }
  drawOrientedIsoBox(g, tree.x, tree.y, tree.heading, 1.9 * s, 1.7 * s, 1.3 * s, 0.8 * s, fol.t, mixHex(fol.l, 0x132437, .25), shade(fol.r, .88), alpha);
  const mid = headingOffset(tree.x, tree.y, tree.heading, 0.14 * s, -0.1 * s);
  drawOrientedIsoBox(g, mid.x, mid.y, tree.heading + 0.3, 1.4 * s, 1.24 * s, 2.05 * s, 0.6 * s, shade(fol.t, 1.12), fol.l, fol.r, alpha);
  drawOrientedIsoBox(g, tree.x, tree.y, tree.heading - 0.2, 0.82 * s, 0.74 * s, 2.6 * s, 0.46 * s, leafTip(crown.t, tree.seed), crown.l, crown.r, alpha);
  if (tree.seed % 7 === 0) drawFlower(g, tree, 0.5 * s, 0.3 * s, 2.12 * s, s, alpha);
}

/** A thin trunk with a cross of fronds and a tuft where they meet. */
function drawJunglePalm(g: Graphics, tree: ForestGarnish, alpha: number): void {
  const s = tree.scale;
  const frond = FROND[tree.tint]!;
  const trunk = tone(PALM_TRUNK, tree.tint);
  const top = (tree.form === "understory" ? 1.9 : 2.7) * s;
  drawOrientedIsoBox(g, tree.x, tree.y, tree.heading, 0.2 * s, 0.2 * s, 0, top, trunk.t, trunk.l, trunk.r, alpha);
  drawOrientedIsoBox(g, tree.x, tree.y, tree.heading, 2 * s, 0.34 * s, top - 0.06 * s, 0.14 * s, frond.t, frond.l, frond.r, alpha);
  drawOrientedIsoBox(g, tree.x, tree.y, tree.heading + Math.PI / 2, 1.8 * s, 0.34 * s, top - 0.02 * s, 0.14 * s, shade(frond.t, 1.1), frond.l, frond.r, alpha);
  drawOrientedIsoBox(g, tree.x, tree.y, tree.heading + Math.PI / 4, 0.46 * s, 0.46 * s, top + 0.08 * s, 0.24 * s, shade(frond.t, 0.86), frond.l, frond.r, alpha);
}

/** A short dark trunk under a wide flat rosette. */
function drawTreeFern(g: Graphics, tree: ForestGarnish, alpha: number): void {
  const s = tree.scale;
  const frond = FROND[tree.tint]!;
  const trunk = tone(FERN_TRUNK, tree.tint);
  const top = 0.95 * s;
  drawOrientedIsoBox(g, tree.x, tree.y, tree.heading, 0.26 * s, 0.26 * s, 0, top, trunk.t, trunk.l, trunk.r, alpha);
  drawOrientedIsoBox(g, tree.x, tree.y, tree.heading, 1.8 * s, 0.6 * s, top, 0.14 * s, frond.t, frond.l, frond.r, alpha);
  drawOrientedIsoBox(g, tree.x, tree.y, tree.heading + Math.PI / 2, 1.7 * s, 0.6 * s, top + 0.03 * s, 0.14 * s, shade(frond.t, 0.9), frond.l, frond.r, alpha);
  drawOrientedIsoBox(g, tree.x, tree.y, tree.heading + Math.PI / 4, 0.8 * s, 0.8 * s, top + 0.12 * s, 0.14 * s, shade(frond.t, 1.16), frond.l, frond.r, alpha);
}

/** A banana or heliconia clump: upright paddle leaves round a low base, one in four with a flower spike. */
function drawBanana(g: Graphics, tree: ForestGarnish, alpha: number): void {
  const s = tree.scale;
  const leaf = BANANA_LEAF[tree.tint]!;
  drawOrientedIsoBox(g, tree.x, tree.y, tree.heading, 0.72 * s, 0.62 * s, 0, 0.4 * s, shade(leaf.t, 0.8), leaf.l, leaf.r, alpha);
  const a = headingOffset(tree.x, tree.y, tree.heading, -0.2 * s, -0.1 * s);
  drawOrientedIsoBox(g, a.x, a.y, tree.heading + 0.5, 0.58 * s, 0.14 * s, 0.3 * s, 1.35 * s, leaf.t, leaf.l, leaf.r, alpha);
  const b = headingOffset(tree.x, tree.y, tree.heading, 0.2 * s, 0.12 * s);
  drawOrientedIsoBox(g, b.x, b.y, tree.heading - 0.6, 0.54 * s, 0.14 * s, 0.3 * s, 1.05 * s, shade(leaf.t, 1.1), leaf.l, leaf.r, alpha);
  const c = headingOffset(tree.x, tree.y, tree.heading, 0.02 * s, -0.24 * s);
  drawOrientedIsoBox(g, c.x, c.y, tree.heading + 1.5, 0.5 * s, 0.14 * s, 0.3 * s, 0.8 * s, shade(leaf.t, 0.92), leaf.l, leaf.r, alpha);
  if (tree.seed % 4 === 0) {
    const flower = JUNGLE_FLOWER[tree.seed % 8 < 4 ? 0 : 3]!;
    drawOrientedIsoBox(g, tree.x, tree.y, tree.heading, 0.16 * s, 0.16 * s, 0.4 * s, 0.6 * s, flower.t, flower.l, flower.r, alpha);
  }
}

/** A clump of thin yellow-green canes with leafy tops. */
function drawBamboo(g: Graphics, tree: ForestGarnish, alpha: number): void {
  const s = tree.scale;
  const cane = tone(BAMBOO_CANE, tree.tint);
  const leaf = tone(BAMBOO_LEAF, tree.tint);
  const tall = 2.3 * s;
  for (const [along, across, h] of [[-0.24, -0.1, 1], [0.2, -0.18, 0.86], [0.04, 0.2, 0.94], [-0.14, 0.24, 0.78]] as const) {
    const at = headingOffset(tree.x, tree.y, tree.heading, along * s, across * s);
    drawOrientedIsoBox(g, at.x, at.y, tree.heading, 0.1 * s, 0.1 * s, 0, tall * h, cane.t, cane.l, cane.r, alpha);
  }
  drawOrientedIsoBox(g, tree.x, tree.y, tree.heading, 0.95 * s, 0.8 * s, tall * 0.74, 0.34 * s, leaf.t, leaf.l, leaf.r, alpha);
  const tip = headingOffset(tree.x, tree.y, tree.heading, -0.16 * s, -0.06 * s);
  drawOrientedIsoBox(g, tip.x, tip.y, tree.heading + 0.5, 0.56 * s, 0.48 * s, tall * 0.94, 0.26 * s, shade(leaf.t, 1.12), leaf.l, leaf.r, alpha);
}

/** Low fern and ti: a dark mound, a lighter or red-leaved tuft, and now and then a flower. */
function drawJungleFern(g: Graphics, tree: ForestGarnish, alpha: number): void {
  const s = tree.scale;
  const fol = JUNGLE_FOL[tree.tint]!;
  const tuft = tree.seed % 5 === 1 ? TI_LEAF : FROND[tree.tint]!;
  drawOrientedIsoBox(g, tree.x, tree.y, tree.heading, 1.05 * s, 0.9 * s, 0, 0.42 * s, fol.t, mixHex(fol.l, 0x132437, .25), shade(fol.r, .88), alpha);
  const bump = headingOffset(tree.x, tree.y, tree.heading, 0.14 * s, -0.12 * s);
  drawOrientedIsoBox(g, bump.x, bump.y, tree.heading + 0.4, 0.6 * s, 0.5 * s, 0.3 * s, 0.4 * s, tuft.t, tuft.l, tuft.r, alpha);
  if (tree.seed % 4 === 0) drawFlower(g, tree, -0.24 * s, 0.2 * s, 0.42 * s, s, alpha);
}

/** One bright flower dot; the kind follows the plant's seed. */
function drawFlower(g: Graphics, tree: ForestGarnish, along: number, across: number, z: number, s: number, alpha: number): void {
  const flower = JUNGLE_FLOWER[(tree.seed >>> 3) % 3]!;
  const spot = headingOffset(tree.x, tree.y, tree.heading, along, across);
  drawOrientedIsoBox(g, spot.x, spot.y, tree.heading, 0.22 * s, 0.2 * s, z, 0.12 * s, flower.t, flower.l, flower.r, alpha);
}

function tone(color: { t: number; l: number; r: number }, tint: number): { t: number; l: number; r: number } {
  const mul = 1 - tint * 0.04;
  return { t: shade(color.t, mul), l: shade(color.l, mul), r: shade(color.r, mul) };
}

/** Out of 100: how many cells of a long edge stay open, and how many floor cells carry understory. */
const WOODS_FILL = { edgeGap: 34, understory: 58 } as const;
/** Jungle closes its treeline and fills its floor. */
const JUNGLE_FILL = { edgeGap: 12, understory: 88 } as const;

function pickChunkCells(
  grid: SurfaceGrid,
  core: { ix: number; iy: number }[],
  floor: { ix: number; iy: number }[],
  seed: number,
  fill: { edgeGap: number; understory: number },
): { ix: number; iy: number; form: ForestForm }[] {
  const edge: { ix: number; iy: number; form: ForestForm }[] = [];
  const interior: { ix: number; iy: number; form: ForestForm }[] = [];
  for (const cell of core) {
    if (coreIsEdge(grid, cell.ix, cell.iy)) edge.push({ ...cell, form: "edge" });
    else interior.push({ ...cell, form: "interior" });
  }
  hashOrder(edge, seed);
  hashOrder(interior, seed);
  // A long edge leaves about a third of its cells open, so the treeline reads ragged.
  const gapEdges = edge.length > 6;
  const under = hashOrder(floor
    .filter((cell) => hashCell(cell.ix, cell.iy, seed) % 100 < fill.understory)
    .map((cell) => ({ ...cell, form: "understory" as const })), seed);
  // Edge trees first, then interior, then understory, until the chunk cap.
  return [
    ...edge.filter((cell) => !gapEdges || hashCell(cell.ix, cell.iy, seed) % 100 >= fill.edgeGap),
    ...interior,
    ...under,
  ].slice(0, FOREST_GARNISH_CHUNK_CAP);
}

/** Sort cells in place into a stable pseudo-random order for this seed. */
function hashOrder<T extends { ix: number; iy: number }>(cells: T[], seed: number): T[] {
  return cells.sort((a, b) => hashCell(a.ix, a.iy, seed) - hashCell(b.ix, b.iy, seed) || a.ix - b.ix || a.iy - b.iy);
}

function coreIsEdge(grid: SurfaceGrid, ix: number, iy: number): boolean {
  for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
    const nx = ix + dx;
    const ny = iy + dy;
    if (nx < 0 || ny < 0 || nx >= grid.cols || ny >= grid.rows) return true;
    if (grid.surface[ny * grid.cols + nx] !== SURFACE_ID["forest-core"]) return true;
  }
  return false;
}

function speciesFor(biome: BiomeProfile, salt: number, form: ForestForm): ForestSpecies {
  // Arid scrub has no woods: its thickets are dry brush.
  if (biome.id === "arid-scrub") return "scrub";
  if (isJungle(biome)) return jungleSpecies(form, (salt >>> 4) % 100);
  const tree = forestTree(biome, salt);
  const growth = undergrowth(form, salt % 10);
  return growth ? `${tree}-${growth}` : tree;
}

/**
 * Jungle by layer. The interior is mostly broadleaf canopy broken by palms and bamboo; the edge
 * mixes every kind; the floor is fern and ti under banana, tree fern and young palms.
 */
const JUNGLE_MIX: Record<ForestForm, readonly (readonly [upTo: number, species: JungleSpecies])[]> = {
  interior: [[52, "jungle-broadleaf"], [68, "jungle-palm"], [82, "tree-fern"], [92, "bamboo"], [100, "banana"]],
  edge: [[30, "jungle-broadleaf"], [50, "jungle-palm"], [70, "banana"], [85, "tree-fern"], [100, "bamboo"]],
  understory: [[44, "jungle-fern"], [64, "banana"], [82, "tree-fern"], [93, "bamboo"], [100, "jungle-palm"]],
};

function jungleSpecies(form: ForestForm, roll: number): JungleSpecies {
  for (const [upTo, species] of JUNGLE_MIX[form]) if (roll < upTo) return species;
  return "jungle-broadleaf";
}

/** A biome with one tree kind uses it; a mixed biome alternates by salt. */
function forestTree(biome: BiomeProfile, salt: number): "oak" | "pine" {
  const oak = biome.trees.includes("oak");
  const pine = biome.trees.includes("pine");
  if (pine !== oak) return pine ? "pine" : "oak";
  return (salt & 1) === 0 ? "oak" : "pine";
}

/** Understory is mostly shrubs and saplings; an edge is mostly full trees; the interior is all trees. */
function undergrowth(form: ForestForm, roll: number): "shrub" | "sapling" | undefined {
  if (form === "interior") return undefined;
  if (form === "understory") return roll < 5 ? "shrub" : roll < 8 ? "sapling" : undefined;
  return roll < 2 ? "sapling" : roll < 3 ? "shrub" : undefined;
}

function scaleFor(form: ForestForm, species: ForestSpecies, rng: Rng): number {
  if (species === "jungle-fern") return rng.range(0.66, 1.14);
  if (species === "banana" || species === "tree-fern" || species === "bamboo") return rng.range(0.74, form === "understory" ? 1.1 : 1.3);
  if (form === "interior") return rng.range(0.72, 1.38);
  if (species.endsWith("shrub")) return rng.range(0.62, 1.08);
  if (species.endsWith("sapling")) return rng.range(0.58, 0.98);
  return rng.range(0.72, 1.22);
}

function hashCell(ix: number, iy: number, seed: number): number {
  return (Math.imul(ix, 73856093) ^ Math.imul(iy, 19349663) ^ seed) >>> 0;
}

export interface ForestMass {
  species?: "oak" | "pine" | "scrub" | "jungle";
  x: number;
  y: number;
  w: number;
  d: number;
}

/** Cheap canopy slabs for overview and low zoom. Merged runs keep interior mass without a tree per cell. */
export function planForestMasses(grid: SurfaceGrid, biome?: BiomeProfile, seed = 0): ForestMass[] {
  const runs: ForestMass[] = [];
  const cell = grid.cell;
  for (let iy = 0; iy < grid.rows; iy++) forEachWoodRun(grid, iy, (run, span) => {
    if (span < 2) return;
    const kind = biome && !isJungle(biome) ? speciesFor(biome, hashCell(Math.floor(run / SURFACE_CHUNK), Math.floor(iy / SURFACE_CHUNK), seed), "interior") : undefined;
    const species = isJungle(biome) ? "jungle" as const : kind === "scrub" ? kind : kind?.startsWith("pine") ? "pine" as const : "oak" as const;
    addMassRow(runs, { species, x: grid.ox + run * cell, y: grid.oy + iy * cell, w: span * cell, d: cell });
  });
  return runs;
}

/** Each run of forest cells along one grid row, as its first column and length. */
function forEachWoodRun(grid: SurfaceGrid, iy: number, visit: (run: number, span: number) => void): void {
  let run = -1;
  for (let ix = 0; ix <= grid.cols; ix++) {
    const id = ix < grid.cols ? grid.surface[iy * grid.cols + ix] : -1;
    const wood = id === SURFACE_ID["forest-core"] || id === SURFACE_ID["forest-floor"];
    if (wood && run < 0) run = ix;
    if (wood && ix < grid.cols) continue;
    if (run >= 0) visit(run, ix - run);
    run = -1;
  }
}

/** A row run directly below a matching run deepens that mass instead of starting another. */
function addMassRow(runs: ForestMass[], mass: ForestMass): void {
  const prev = runs[runs.length - 1];
  if (prev && prev.species === mass.species && prev.x === mass.x && prev.w === mass.w && Math.abs(prev.y + prev.d - mass.y) < 0.01) prev.d += mass.d;
  else runs.push(mass);
}

export function drawForestMass(g: Graphics, mass: ForestMass, season: SeasonId = "summer"): void {
  const pine = mass.species === "pine";
  if (mass.species === "scrub") {
    drawOrientedIsoBox(g, mass.x + mass.w * 0.5, mass.y + mass.d * 0.5, 0, mass.w, mass.d, 0.1, 0.42, SCRUB_MASS.t, SCRUB_MASS.l, SCRUB_MASS.r, 0.9);
    return;
  }
  if (mass.species === "jungle") {
    drawJungleMass(g, mass);
    return;
  }
  if (season === "winter" && !pine) {
    drawBareThicket(g, mass);
    return;
  }
  const color = pine ? (season === "winter" ? SNOWY_PINE_MASS : PINE_MASS) : BROADLEAF_MASS[season];
  // Spring broadleaf canopy is still thin, so the slab sits lower.
  const top = season === "spring" && !pine ? .72 : 1.15;
  drawOrientedIsoBox(g, mass.x + mass.w * 0.5, mass.y + mass.d * 0.5, 0, mass.w, mass.d, 0.35, top, color.t, color.l, color.r, 0.92);
}

/**
 * A dense low thicket preserves the blocked forest footprint; upright forks
 * identify bare broadleaf woods without a recolored summer canopy.
 */
function drawBareThicket(g: Graphics, mass: ForestMass): void {
  drawOrientedIsoBox(g, mass.x + mass.w / 2, mass.y + mass.d / 2, 0, mass.w, mass.d, 0.04, 0.18, 0x736757, 0x554b40, 0x65594a, .85);
  const count = Math.min(6, Math.max(2, Math.ceil(mass.w / 2)));
  for (let i = 0; i < count; i++) {
    const x = mass.x + (i + .5) * mass.w / count, y = mass.y + mass.d * .5;
    drawOrientedIsoBox(g, x, y, 0, .12, .12, .1, 1.25, 0x806c52, 0x4c4033, 0x62523f, 1);
    drawOrientedIsoBox(g, x, y, .55, .9, .1, .85, .96, 0x806c52, 0x4c4033, 0x62523f, 1);
    drawOrientedIsoBox(g, x, y, -.55, .65, .1, 1.08, 1.18, 0x806c52, 0x4c4033, 0x62523f, 1);
  }
}

/**
 * Jungle canopy in three stepped tones, deepest at the skirt. It takes no season: never bare,
 * never snowy, never in autumn colour. A mass too narrow to step keeps only its lower tiers.
 */
function drawJungleMass(g: Graphics, mass: ForestMass): void {
  const cx = mass.x + mass.w * 0.5, cy = mass.y + mass.d * 0.5;
  drawOrientedIsoBox(g, cx, cy, 0, mass.w, mass.d, 0.35, 0.95, JUNGLE_MASS[0].t, JUNGLE_MASS[0].l, JUNGLE_MASS[0].r, 0.94);
  const w1 = mass.w - 0.7, d1 = Math.max(mass.d * 0.62, mass.d - 0.7);
  if (w1 < 0.8) return;
  drawOrientedIsoBox(g, cx, cy, 0, w1, d1, 1.3, 0.42, JUNGLE_MASS[1].t, JUNGLE_MASS[1].l, JUNGLE_MASS[1].r, 0.94);
  const w2 = mass.w - 2, d2 = Math.max(mass.d * 0.34, mass.d - 2);
  if (w2 < 0.8) return;
  drawOrientedIsoBox(g, cx, cy, 0, w2, d2, 1.72, 0.34, JUNGLE_MASS[2].t, JUNGLE_MASS[2].l, JUNGLE_MASS[2].r, 0.94);
}

const JUNGLE_MASS: readonly Tone[] = [
  { t: 0x1f6a3a, l: 0x0e3a22, r: 0x175030 },
  { t: 0x2a8448, l: 0x14462a, r: 0x1e6238 },
  { t: 0x3fa256, l: 0x1c5c32, r: 0x2c7c42 },
];
const PINE_MASS = { t: 0x347850, l: 0x1a4230, r: 0x265c3c };
const SCRUB_MASS = { t: 0x9a9a62, l: 0x5a5a38, r: 0x7a7a4c };
const SNOWY_PINE_MASS = { ...PINE_MASS, t: 0xb9c8c7 };
const BROADLEAF_MASS: Record<SeasonId, { t: number; l: number; r: number }> = {
  spring: { t: 0x6a9a44, l: 0x3a5c28, r: 0x4e7a34 },
  summer: { t: 0x3e6828, l: 0x24441c, r: 0x2a4c20 },
  autumn: { t: 0xa85a28, l: 0x6a3418, r: 0x8a4420 },
  winter: { t: 0x8a94a0, l: 0x5a646c, r: 0x6e7880 },
};
