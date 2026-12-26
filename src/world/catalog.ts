import { tankSizes } from "./waterAssets";
import { CONTENT_ASSETS } from "./contents";
import { SERVICE_YARD_ASSETS } from "./serviceYardAssets";
import { RESIDENTIAL_ASSETS } from "./residentialAssets";
import { CAMPAIGN_LEVEL_IDS, type CampaignLevelId } from "../game/campaign";
import { BLACKOUT, type FireballKind } from "../game/constants";
import type { CampaignPlacement } from "./campaignPlacement";
import type {
  AssetFamily,
  AssetTag,
  DebrisShape,
  DestructionProfile,
  LotZone,
  MachineFx,
  Material,
  Prop,
  PropPose,
  SalvageKind,
} from "../structure/types";

export type LotCompat = LotZone | "agricultural" | "roadside" | "yard" | "driveway" | "frontage" | "utility";

export interface RenderBox {
  slope?: boolean;
  /** Fruit hanging in a tree's crown: a hard knock drops it (`sim/trees.ts`). */
  fruit?: boolean;
  along: number;
  across: number;
  z: number;
  len: number;
  wid: number;
  h: number;
  top: number;
  left: number;
  right: number;
}

export interface DebrisRecipe {
  remnants: number;
  fragments: number;
  particles: number;
  remnantScale: number;
  pileMass: number;
  shape: DebrisShape;
}

export interface AssetDef {
  id: string;
  family: AssetFamily;
  tags: readonly AssetTag[];
  footprint: { w: number; d: number; h: number };
  collision: { w: number; d: number };
  material: Material;
  hp: number;
  mass: number;
  resistance: number;
  bladeMul: number;
  trackHazard: number;
  cash: number;
  destruction: DestructionProfile;
  debris: DebrisRecipe;
  variants: number;
  boxes: readonly RenderBox[];
  zones: readonly LotCompat[];
  roadsideOk: boolean;
  minClear: number;
  sparks: boolean;
  birdGag: boolean;
  explodeRadius: number;
  explodeImpulse: number;
  explodeDamage: number;
  yawResist: number;
  /** Scrap value class: destroying the asset pays its cash as a labelled copper or mechanical salvage popup. */
  salvage?: SalvageKind;
  /** Burst and sound when the asset breaks: venting refrigerant, exhaust soot, or an electrical arc. */
  breakFx?: MachineFx;
  /** A fuel prop: breaking it lights a fuse, then this fireball goes off (`sim/hazards.ts`). */
  fireball?: FireballKind;
  /** An open flame: breaking it leaves a ground fire of this radius that lights timber round it (`sim/assets.ts`). */
  torch?: number;
  /** A transformer: breaking it darkens streetlights and buildings within this radius. */
  blackout?: number;
  /** Fixed scenery such as a house-sized boulder: hits never wear it down, so it stays a solid obstacle. */
  immovable?: boolean;
  campaign?: CampaignPlacement;
}

/** What a tree leaves when it falls, read off its boxes: the first box is the trunk. */
export interface TreeSpec {
  /** The log: as long as the stem stood tall, as thick as the trunk, in its bark colour. */
  log: { length: number; girth: number; tone: number };
  /** The crown: how far up it sat, how wide it spread, its leaf colour, and how many boughs it litters. */
  crown: { z: number; spread: number; tone: number; litter: number };
  fruit: readonly RenderBox[];
}

const TREE_SPECS = new Map<string, TreeSpec | null>();

/** The tree an asset is, or undefined: woody vegetation that topples, standing on a trunk. */
export function treeOf(def: AssetDef): TreeSpec | undefined {
  let spec = TREE_SPECS.get(def.id);
  if (spec === undefined) TREE_SPECS.set(def.id, spec = deriveTree(def));
  return spec ?? undefined;
}

function deriveTree(def: AssetDef): TreeSpec | null {
  const trunk = def.boxes[0];
  if (!trunk || trunk.z !== 0 || def.material !== "wood" || def.destruction !== "topple" || !def.tags.includes("vegetation")) return null;
  const stem = def.boxes.filter(part => part.top === trunk.top);
  const leaves = def.boxes.filter(part => part.top !== trunk.top && !part.fruit);
  const widest = leaves.reduce<RenderBox | undefined>((best, part) => !best || part.len * part.wid > best.len * best.wid ? part : best, undefined);
  const length = Math.max(...stem.map(part => part.z + part.h), def.footprint.h * 0.7);
  const spread = widest ? Math.max(widest.len, widest.wid) : 0;
  return {
    log: { length, girth: Math.max(trunk.len, trunk.wid), tone: trunk.right },
    crown: { z: length, spread, tone: widest?.top ?? trunk.top, litter: widest ? Math.min(4, 2 + Math.floor(spread)) : 0 },
    fruit: def.boxes.filter(part => part.fruit),
  };
}

const emptyPose = (): PropPose => ({ lean: 0, leanX: 0, leanY: 0, crush: 0, roll: 0 });

function box(
  along: number,
  across: number,
  z: number,
  len: number,
  wid: number,
  h: number,
  top: number,
  left: number,
  right: number,
): RenderBox {
  return { along, across, z, len, wid, h, top, left, right };
}

function debris(
  remnants: number,
  fragments: number,
  particles: number,
  remnantScale: number,
  pileMass: number,
  shape: DebrisShape,
): DebrisRecipe {
  return { remnants, fragments, particles, remnantScale, pileMass, shape };
}

const ALL_CAMPAIGN_LEVELS = Object.fromEntries(CAMPAIGN_LEVEL_IDS.map(id => [id, 1])) as Record<CampaignLevelId, number>;
const RURAL_CAMPAIGN_LEVELS = { county: 2, village: 1, 'governors-mansion': 1 } satisfies Partial<Record<CampaignLevelId, number>>;

const PROP_CAMPAIGN: Record<string, CampaignPlacement> = {
  fence: { levels: ALL_CAMPAIGN_LEVELS },
  light: { levels: ALL_CAMPAIGN_LEVELS },
  mailbox: { levels: ALL_CAMPAIGN_LEVELS },
  'trash-can': { levels: ALL_CAMPAIGN_LEVELS },
  'picnic-table': { levels: ALL_CAMPAIGN_LEVELS },
  shrub: { levels: ALL_CAMPAIGN_LEVELS },
  sapling: { levels: ALL_CAMPAIGN_LEVELS },
  'mature-tree': { levels: ALL_CAMPAIGN_LEVELS },
  oak: { levels: ALL_CAMPAIGN_LEVELS },
  pine: { levels: ALL_CAMPAIGN_LEVELS },
  'oak-sapling': { levels: ALL_CAMPAIGN_LEVELS },
  'pine-sapling': { levels: ALL_CAMPAIGN_LEVELS },
  'oak-shrub': { levels: ALL_CAMPAIGN_LEVELS },
  'pine-shrub': { levels: ALL_CAMPAIGN_LEVELS },
  'saguaro-cactus': { levels: ALL_CAMPAIGN_LEVELS },
  'yucca-scrub': { levels: ALL_CAMPAIGN_LEVELS },
  'desert-palm': { levels: ALL_CAMPAIGN_LEVELS },
  'fire-hydrant': { levels: ALL_CAMPAIGN_LEVELS },
  'stop-sign': { levels: ALL_CAMPAIGN_LEVELS },
  'power-pole': { levels: ALL_CAMPAIGN_LEVELS },
  guardrail: { levels: ALL_CAMPAIGN_LEVELS },
  'traffic-barrel': { levels: ALL_CAMPAIGN_LEVELS },
  dumpster: { levels: ALL_CAMPAIGN_LEVELS },
  barricade: { levels: ALL_CAMPAIGN_LEVELS },
  car: { levels: ALL_CAMPAIGN_LEVELS },
  camera: { levels: ALL_CAMPAIGN_LEVELS },
  vending: { levels: ALL_CAMPAIGN_LEVELS },
  hvac: { levels: ALL_CAMPAIGN_LEVELS },
  'utility-cabinet': { levels: ALL_CAMPAIGN_LEVELS },
  'pallet-stack': { levels: ALL_CAMPAIGN_LEVELS },
  'crate-stack': { levels: ALL_CAMPAIGN_LEVELS },
  'hay-bale-square': { levels: RURAL_CAMPAIGN_LEVELS },
  'hay-bale-round': { levels: RURAL_CAMPAIGN_LEVELS },
  'water-trough': { levels: RURAL_CAMPAIGN_LEVELS },
  tractor: { levels: RURAL_CAMPAIGN_LEVELS },
  'farm-implement': { levels: RURAL_CAMPAIGN_LEVELS },
  'grain-bin': { levels: RURAL_CAMPAIGN_LEVELS },
  shed: { levels: RURAL_CAMPAIGN_LEVELS },
  woodpile: { levels: { county: 2, village: 1, township: 1, 'governors-mansion': 1 } },
  doghouse: { levels: { county: 1, village: 1, township: 1, suburb: 1 } },
  clothesline: { levels: { county: 1, village: 1, township: 1, suburb: 1 } },
  'swing-set': { levels: { village: 1, township: 1, suburb: 2 } },
  'propane-tank': { levels: { county: 1, village: 1, township: 1 } },
  'fuel-pump': { levels: { county: 1, village: 1, township: 1, suburb: 1 } },
  billboard: { levels: { township: 1, suburb: 1, 'city-borough': 1, 'city-downtown': 1 } },
  'loading-dock-bumpers': { levels: { township: 1, suburb: 1, 'city-borough': 1, 'city-downtown': 1 } },
  transformer: { levels: { township: 1, suburb: 1, 'city-borough': 1, 'city-downtown': 1 } },
};

function asset(partial: AssetDef): AssetDef {
  return { ...partial, campaign: partial.campaign ?? PROP_CAMPAIGN[partial.id] };
}

const MET = { t: 0x8b908c, l: 0x3e4240, r: 0x6d7270 };
const CONCRETE = { t: 0xd4d2ca, l: 0x77766f, r: 0xb0aea6 };
const WOOD = { t: 0xc98a4e, l: 0x7a4a24, r: 0xb8733a };
const HAY = { t: 0xd4b45a, l: 0x8a6a28, r: 0xc4a24a };
const GREEN = { t: 0x4a8844, l: 0x244a22, r: 0x3d6a32 };
const RED = { t: 0xc44a40, l: 0x5c241f, r: 0xa03028 };
const DARK = { t: 0x3a3a36, l: 0x1a1a18, r: 0x2a2a28 };
const SIGN = { t: 0xe8d8a0, l: 0x8a7a30, r: 0xd4c56a };
const CAM_HOUSING = { t: 0xf4f7fb, l: 0x5a6270, r: 0xc8d0d8 };
const CAM_LENS = { t: 0xd2f4ff, l: 0x163a52, r: 0x4aa8d0 };
const PUMP = { t: 0xb84840, l: 0x4a1818, r: 0x8a3030 };
const BARREL = { t: 0xe07a2a, l: 0x6a3010, r: 0xce6a22 };
const FOL = { t: 0x5a9a42, l: 0x244820, r: 0x3d6a32 };
const TRUNK = { t: 0x8a6238, l: 0x4a3018, r: 0x6a4428 };
const OAK_FOL = { t: 0x6aaa3a, l: 0x2e5a22, r: 0x4a7a28 };
const OAK_CROWN = { t: 0x7ab84a, l: 0x386828, r: 0x5a8a30 };
const OAK_TRUNK = { t: 0x9a6a38, l: 0x5a3818, r: 0x7a4e28 };
const PINE_FOL = { t: 0x3f8c58, l: 0x1c4a30, r: 0x2d6a40 };
const PINE_NEEDLE = { t: 0x52a468, l: 0x245838, r: 0x3a7a4c };
const PINE_TRUNK = { t: 0x6a4a32, l: 0x3a2818, r: 0x523828 };
const CACTUS = { t: 0x6f9a55, l: 0x35502c, r: 0x4f7540 };
const YUCCA = { t: 0xa9b06a, l: 0x5d6336, r: 0x80874c };

/** Arid-scrub vegetation: one compact definition for cactus, yucca and palm. */
function aridPlant(id: string, w: number, h: number, hp: number, mass: number, cash: number, destruction: "topple" | "crush", boxes: AssetDef["boxes"]): AssetDef {
  const tall = destruction === "topple";
  return asset({
    id, family: "vegetation", tags: tall ? ["vegetation", "tall"] : ["vegetation", "residential"],
    footprint: { w, d: w, h }, collision: { w: tall ? 0.4 : 0.6, d: tall ? 0.4 : 0.56 }, material: "wood", hp, mass,
    resistance: tall ? 0.6 : 0.12, bladeMul: tall ? 0.85 : 1.3, trackHazard: 0, cash, destruction,
    debris: tall ? debris(1, 2, 8, 1, 0.7, "beam") : debris(0, 1, 6, 0.4, 0.12, "chunk"),
    variants: 3, boxes, zones: ["residential", "yard", "agricultural"], roadsideOk: false, minClear: tall ? 0.5 : 0.25,
    sparks: false, birdGag: false, explodeRadius: 0, explodeImpulse: 0, explodeDamage: 0, yawResist: tall ? 0.15 : 0,
  });
}

const SANDSTONE = { t: 0xc98a5a, l: 0x7e4a2c, r: 0xa86a40 };
const GRANITE = { t: 0xa3a39c, l: 0x57585c, r: 0x7e7f7c };
const SAGE = { t: 0x9aa58a, l: 0x566050, r: 0x78836c };
const CREOSOTE = { t: 0x7a8a48, l: 0x414a26, r: 0x5e6c38 };
const PALM_FROND = { t: 0x5c9a4c, l: 0x2c5428, r: 0x447a3a };
const CITRUS = { t: 0x3f7f36, l: 0x1f451e, r: 0x2f6229 };
const GALV = { t: 0xb4bcc0, l: 0x687074, r: 0x8e989c };
const PANEL_GLASS = { t: 0x24406e, l: 0x16264a, r: 0x1c325c };
const EVERYWHERE: CampaignPlacement = { levels: ALL_CAMPAIGN_LEVELS };

/** Landscape flora beyond the base arid set: the same plant recipe, legal on every campaign level. */
function wildPlant(id: string, w: number, h: number, hp: number, mass: number, cash: number, destruction: "topple" | "crush", boxes: AssetDef["boxes"]): AssetDef {
  return { ...aridPlant(id, w, h, hp, mass, cash, destruction, boxes), campaign: EVERYWHERE };
}

/**
 * Weathered rock. A small one breaks loose on the first shove and rolls ahead of the blade as a
 * remnant; a large one is `immovable`, a solid the dozer and traffic deflect off.
 */
function boulder(id: string, size: number, h: number, tone: typeof SANDSTONE, fixed: boolean): AssetDef {
  return {
    id, family: "roadside", tags: fixed ? ["tall"] : ["rollable"],
    footprint: { w: size, d: size * 0.9, h }, collision: { w: size, d: size * 0.9 }, material: "concrete",
    hp: fixed ? 400 : 5, mass: fixed ? 40 : 2.4, resistance: fixed ? 9 : 0.7, bladeMul: 1, trackHazard: 0,
    cash: fixed ? 0 : 4, destruction: fixed ? "crush" : "roll",
    debris: fixed ? debris(1, 2, 6, 0.8, 1.2, "chunk") : debris(1, 0, 3, 0.9, 0, "chunk"), variants: 3,
    boxes: [
      box(0, 0, 0, size * 0.94, size * 0.84, h * 0.62, tone.r, tone.l, tone.r),
      box(-size * 0.06, size * 0.04, h * 0.5, size * 0.7, size * 0.62, h * 0.34, tone.t, tone.l, tone.r),
      box(size * 0.1, -size * 0.06, h * 0.78, size * 0.4, size * 0.36, h * 0.22, tone.t, tone.l, tone.r),
    ],
    zones: ["agricultural", "yard"], roadsideOk: false, minClear: fixed ? 0.8 : 0.3,
    sparks: false, birdGag: false, explodeRadius: 0, explodeImpulse: 0, explodeDamage: 0, yawResist: fixed ? 1 : 0,
    immovable: fixed || undefined, campaign: EVERYWHERE,
  };
}

/** Rangeland and solar-farm equipment: metal or glass, standing on open rural ground. */
function ranchGear(id: string, footprint: AssetDef["footprint"], material: Material, hp: number, mass: number, cash: number, destruction: DestructionProfile, recipe: DebrisRecipe, boxes: AssetDef["boxes"]): AssetDef {
  return {
    id, family: "agricultural", tags: footprint.h > 2 ? ["agricultural", "utility", "tall"] : ["agricultural", "utility"],
    footprint, collision: { w: footprint.w, d: footprint.d }, material, hp, mass, resistance: 0.6, bladeMul: 1, trackHazard: 0,
    cash, destruction, debris: recipe, variants: 1, boxes, zones: ["agricultural", "utility"], roadsideOk: false, minClear: 0.4,
    sparks: material === "metal", birdGag: false, explodeRadius: 0, explodeImpulse: 0, explodeDamage: 0, yawResist: 0.2,
    campaign: EVERYWHERE,
  };
}

/** Desert, canyon, plains, alpine and coastal landscape props placed by `src/world/landforms.ts`. */
const LANDSCAPE_ASSETS: readonly AssetDef[] = [
  boulder("sandstone-rock", 0.62, 0.42, SANDSTONE, false),
  boulder("sandstone-boulder", 1.7, 1.35, SANDSTONE, true),
  boulder("granite-rock", 0.6, 0.4, GRANITE, false),
  boulder("granite-boulder", 1.6, 1.25, GRANITE, true),
  wildPlant("prickly-pear", 0.8, 0.6, 6, 0.3, 6, "crush", [
    box(0, 0, 0, 0.5, 0.24, 0.4, CACTUS.t, CACTUS.l, CACTUS.r),
    box(0.2, 0.12, 0.22, 0.3, 0.2, 0.36, CACTUS.t, CACTUS.l, CACTUS.r),
    box(-0.18, -0.1, 0.2, 0.26, 0.2, 0.3, CACTUS.t, CACTUS.l, CACTUS.r),
    box(0.22, 0.12, 0.56, 0.1, 0.1, 0.07, 0xc84a78, 0x7a2848, 0xa83a60),
  ]),
  wildPlant("agave", 0.9, 0.7, 7, 0.34, 7, "crush", [
    box(0, 0, 0, 0.84, 0.2, 0.3, YUCCA.t, YUCCA.l, YUCCA.r),
    box(0, 0, 0, 0.2, 0.84, 0.3, YUCCA.t, YUCCA.l, YUCCA.r),
    box(0, 0, 0.24, 0.34, 0.34, 0.42, SAGE.t, SAGE.l, SAGE.r),
  ]),
  wildPlant("creosote-bush", 0.9, 0.8, 5, 0.2, 4, "crush", [
    box(0, 0, 0, 0.8, 0.74, 0.4, CREOSOTE.t, CREOSOTE.l, CREOSOTE.r),
    box(0.08, -0.06, 0.34, 0.5, 0.46, 0.36, CREOSOTE.t, CREOSOTE.l, CREOSOTE.r),
  ]),
  wildPlant("sagebrush", 0.8, 0.55, 5, 0.18, 4, "crush", [
    box(0, 0, 0, 0.74, 0.68, 0.32, SAGE.t, SAGE.l, SAGE.r),
    box(-0.06, 0.05, 0.26, 0.44, 0.4, 0.24, SAGE.t, SAGE.l, SAGE.r),
  ]),
  wildPlant("joshua-tree", 0.9, 2.3, 18, 2, 16, "topple", [
    box(0, 0, 0, 0.26, 0.26, 1.3, OAK_TRUNK.t, OAK_TRUNK.l, OAK_TRUNK.r),
    box(0.26, 0, 1.1, 0.3, 0.2, 0.7, OAK_TRUNK.t, OAK_TRUNK.l, OAK_TRUNK.r),
    box(-0.24, 0.06, 1.2, 0.26, 0.2, 0.5, OAK_TRUNK.t, OAK_TRUNK.l, OAK_TRUNK.r),
    box(0.3, 0, 1.76, 0.44, 0.44, 0.4, YUCCA.t, YUCCA.l, YUCCA.r),
    box(-0.28, 0.06, 1.66, 0.4, 0.4, 0.36, YUCCA.t, YUCCA.l, YUCCA.r),
    box(0, 0, 1.3, 0.38, 0.38, 0.36, YUCCA.t, YUCCA.l, YUCCA.r),
  ]),
  wildPlant("mesquite", 1.5, 2.2, 20, 2.2, 14, "topple", [
    box(0, 0, 0, 0.24, 0.24, 1.1, PINE_TRUNK.t, PINE_TRUNK.l, PINE_TRUNK.r),
    box(0, 0, 1, 1.4, 1.3, 0.6, CREOSOTE.t, CREOSOTE.l, CREOSOTE.r),
    box(0.1, -0.08, 1.5, 0.9, 0.8, 0.5, CREOSOTE.t, CREOSOTE.l, CREOSOTE.r),
  ]),
  wildPlant("palmetto-scrub", 0.9, 0.8, 6, 0.26, 5, "crush", [
    box(0, 0, 0, 0.84, 0.3, 0.4, PALM_FROND.t, PALM_FROND.l, PALM_FROND.r),
    box(0, 0, 0.06, 0.3, 0.84, 0.44, PALM_FROND.t, PALM_FROND.l, PALM_FROND.r),
    box(0, 0, 0.36, 0.36, 0.36, 0.36, PALM_FROND.t, PALM_FROND.l, PALM_FROND.r),
  ]),
  wildPlant("sabal-palm", 1.3, 4, 28, 3.4, 22, "topple", [
    box(0, 0, 0, 0.34, 0.34, 3.3, OAK_TRUNK.t, OAK_TRUNK.l, OAK_TRUNK.r),
    box(0, 0, 3.2, 1.7, 0.5, 0.24, PALM_FROND.t, PALM_FROND.l, PALM_FROND.r),
    box(0, 0, 3.26, 0.5, 1.7, 0.24, PALM_FROND.t, PALM_FROND.l, PALM_FROND.r),
    box(0, 0, 3.4, 0.8, 0.8, 0.44, PALM_FROND.t, PALM_FROND.l, PALM_FROND.r),
  ]),
  wildPlant("citrus-tree", 1.3, 1.9, 16, 1.6, 20, "topple", [
    box(0, 0, 0, 0.2, 0.2, 0.8, OAK_TRUNK.t, OAK_TRUNK.l, OAK_TRUNK.r),
    box(0, 0, 0.7, 1.2, 1.2, 0.8, CITRUS.t, CITRUS.l, CITRUS.r),
    box(0, 0, 1.4, 0.8, 0.8, 0.4, CITRUS.t, CITRUS.l, CITRUS.r),
    { ...box(0.4, 0.3, 1.1, 0.12, 0.12, 0.12, 0xf0a020, 0xa86810, 0xd88818), fruit: true },
    { ...box(-0.36, -0.4, 0.96, 0.12, 0.12, 0.12, 0xf0a020, 0xa86810, 0xd88818), fruit: true },
  ]),
  ranchGear("windpump", { w: 1, d: 1, h: 4.6 }, "metal", 30, 3, 45, "bend-snap", debris(2, 4, 8, 1, 0.5, "beam"), [
    ...[[-0.36, -0.36], [0.36, -0.36], [-0.36, 0.36], [0.36, 0.36]].map(([along, across]) => box(along!, across!, 0, 0.07, 0.07, 3.5, MET.t, MET.l, MET.r)),
    ...[0.9, 1.9, 2.9].flatMap(z => [box(0, -0.36, z, 0.78, 0.05, 0.06, MET.t, MET.l, MET.r), box(0.36, 0, z, 0.05, 0.78, 0.06, MET.t, MET.l, MET.r)]),
    box(0, 0, 3.5, 0.3, 0.3, 0.2, GALV.t, GALV.l, GALV.r),
    box(0.22, 0, 3.1, 0.05, 1.3, 1.3, GALV.t, GALV.l, GALV.r),
    box(-0.5, 0, 3.6, 0.7, 0.04, 0.34, RED.t, RED.l, RED.r),
  ]),
  ranchGear("stock-tank", { w: 1.8, d: 1.8, h: 0.62 }, "metal", 22, 2.2, 24, "crush", debris(1, 2, 6, 0.7, 0.4, "panel"), [
    box(0, 0, 0, 1.76, 1.3, 0.6, GALV.t, GALV.l, GALV.r),
    box(0, 0, 0, 1.3, 1.76, 0.6, GALV.t, GALV.l, GALV.r),
    box(0, 0, 0.5, 1.5, 1.1, 0.06, 0x5a86a8, 0x3a5a78, 0x4a6a88),
    box(0, 0, 0.5, 1.1, 1.5, 0.06, 0x5a86a8, 0x3a5a78, 0x4a6a88),
  ]),
  ranchGear("solar-panel", { w: 2.3, d: 1.3, h: 1.1 }, "glass", 12, 1.6, 55, "panel-collapse", debris(1, 4, 10, 0.8, 0.3, "panel"), [
    box(-0.8, 0, 0, 0.08, 0.08, 0.7, MET.t, MET.l, MET.r),
    box(0.8, 0, 0, 0.08, 0.08, 0.7, MET.t, MET.l, MET.r),
    { ...box(0, 0, 0.42, 2.24, 1.24, 0.62, PANEL_GLASS.t, GALV.l, GALV.r), slope: true },
  ]),
];

const OLIVE = { t: 0x6b7448, l: 0x353a24, r: 0x525a36 };
const FUEL_BAND = { t: 0xd8a02c, l: 0x7a5a12, r: 0xb48420 };
const BLADDER = { t: 0x4c5238, l: 0x25281a, r: 0x3a3f2a };
const SANDBAG = { t: 0xc2ad84, l: 0x74654a, r: 0xa08c66 };
const MESH = { t: 0xaab2b4, l: 0x5a6264, r: 0x868e90 };
const DOT_ORANGE = { t: 0xe88a2a, l: 0x7a4210, r: 0xcc7420 };

/** A line obstacle the authority response sets across a road or around a compound; placed by `sim/authority.ts`, never by dressing. */
function barrier(id: string, w: number, d: number, h: number, material: Material, hp: number, mass: number, cash: number, destruction: DestructionProfile, boxes: AssetDef["boxes"], trackHazard = 0): AssetDef {
  return {
    id, family: "roadside", tags: ["roadside"], footprint: { w, d, h }, collision: { w, d }, material, hp, mass,
    resistance: mass * 0.5, bladeMul: 1, trackHazard, cash, destruction,
    debris: debris(1, material === "concrete" ? 3 : 1, 6, 0.75, material === "concrete" ? 0.9 : 0.25, material === "concrete" ? "chunk" : "beam"),
    variants: 1, boxes, zones: ["utility"], roadsideOk: true, minClear: 0.2, sparks: material === "metal",
    birdGag: false, explodeRadius: 0, explodeImpulse: 0, explodeDamage: 0, yawResist: material === "concrete" ? 0.8 : 0.1,
  };
}

/** Checkpoints, roadblocks, perimeters and the spotter's ground station. */
const AUTHORITY_ASSETS: readonly AssetDef[] = [
  barrier("sawhorse", 1.5, 0.3, 0.9, "wood", 10, 0.6, 8, "brittle", [
    box(0, 0, 0.55, 1.5, 0.1, 0.22, DOT_ORANGE.t, DOT_ORANGE.l, DOT_ORANGE.r),
    box(-0.6, 0, 0, 0.1, 0.3, 0.6, WOOD.t, WOOD.l, WOOD.r),
    box(0.6, 0, 0, 0.1, 0.3, 0.6, WOOD.t, WOOD.l, WOOD.r),
  ]),
  barrier("chain-link-gate", 2.4, 0.16, 1.5, "metal", 16, 0.9, 14, "bend-snap", [
    box(0, 0, 0.12, 2.3, 0.06, 1.2, MESH.t, MESH.l, MESH.r),
    box(-1.15, 0, 0, 0.12, 0.14, 1.5, MET.t, MET.l, MET.r),
    box(1.15, 0, 0, 0.12, 0.14, 1.5, MET.t, MET.l, MET.r),
  ]),
  barrier("sandbag-wall", 2, 0.6, 0.75, "concrete", 40, 2.6, 16, "crush", [
    box(0, 0, 0, 2, 0.6, 0.4, SANDBAG.r, SANDBAG.l, SANDBAG.r),
    box(0, 0, 0.4, 1.8, 0.46, 0.35, SANDBAG.t, SANDBAG.l, SANDBAG.r),
  ]),
  barrier("jersey-barrier", 2.2, 0.55, 0.85, "concrete", 90, 4.5, 24, "crush", [
    box(0, 0, 0, 2.2, 0.55, 0.3, CONCRETE.r, CONCRETE.l, CONCRETE.r),
    box(0, 0, 0.3, 2.2, 0.26, 0.55, CONCRETE.t, CONCRETE.l, CONCRETE.r),
  ], 0.12),
  {
    ...barrier("spotter-station", 3.2, 2.4, 3.4, "metal", 60, 3.5, 180, "crush", [
      box(0, 0, 0, 3.2, 2.4, 0.1, CONCRETE.t, CONCRETE.l, CONCRETE.r),
      box(-0.5, 0.1, 0.1, 1.9, 1.1, 1.15, OLIVE.t, OLIVE.l, OLIVE.r),
      box(1.1, -0.6, 0.1, 0.14, 0.14, 3.3, MET.t, MET.l, MET.r),
      box(1.1, -0.6, 2.7, 0.7, 0.5, 0.14, GALV.t, GALV.l, GALV.r),
      box(-0.9, 0.1, 1.25, 0.6, 0.6, 0.3, GALV.t, GALV.l, GALV.r),
    ]),
    tags: ["roadside", "tall"], breakFx: "arc",
  },
  // Motor-pool fuel: a towed tank trailer parked against the Command HQ.
  {
    ...barrier("fuel-bowser", 2.6, 1.1, 1.5, "metal", 34, 3.2, 140, "explosive", [
      box(0, 0, 0.32, 2.5, 0.16, 0.12, DARK.t, DARK.l, DARK.r),
      box(-0.75, 0, 0, 0.5, 1.05, 0.5, DARK.t, DARK.l, DARK.r),
      box(1.15, 0, 0.2, 0.5, 0.1, 0.1, MET.t, MET.l, MET.r),
      box(-0.1, 0, 0.44, 2.1, 0.9, 0.85, OLIVE.t, OLIVE.l, OLIVE.r),
      box(-0.1, 0, 1.29, 0.5, 0.4, 0.14, GALV.t, GALV.l, GALV.r),
      box(-0.1, 0, 0.78, 2.12, 0.92, 0.12, FUEL_BAND.t, FUEL_BAND.l, FUEL_BAND.r),
    ]),
    tags: ["roadside", "explosive"], fireball: "bowser", explodeRadius: 5.8, explodeImpulse: 6.5, explodeDamage: 60,
  },
  // Helipad fuel: a collapsible bladder in a sandbag berm.
  {
    ...barrier("fuel-bladder", 2.2, 1.6, 0.6, "metal", 22, 2.2, 90, "explosive", [
      box(0, 0, 0, 2.2, 1.6, 0.14, SANDBAG.t, SANDBAG.l, SANDBAG.r),
      box(0, 0, 0.14, 1.8, 1.2, 0.34, BLADDER.t, BLADDER.l, BLADDER.r),
      box(0, 0, 0.48, 1.2, 0.8, 0.1, BLADDER.t, BLADDER.l, BLADDER.r),
      box(0.7, 0.45, 0.48, 0.16, 0.16, 0.14, FUEL_BAND.t, FUEL_BAND.l, FUEL_BAND.r),
    ]),
    tags: ["roadside", "explosive"], fireball: "bladder", explodeRadius: 4.4, explodeImpulse: 6.5, explodeDamage: 60,
  },
];


const BASALT = { t: 0x4a4744, l: 0x1f1d1c, r: 0x363331 };
const LAVA_CRUST = { t: 0x2c2a2a, l: 0x121111, r: 0x1e1c1c };
const LAVA_GLOW = { t: 0xe8642a, l: 0x8a2a10, r: 0xc24818 };
const COCO_TRUNK = { t: 0xa8906a, l: 0x5e4c34, r: 0x86704e };
const COCO_FROND = { t: 0x4fa25a, l: 0x235230, r: 0x3a8046 };
const BANYAN = { t: 0x2f7a44, l: 0x163c22, r: 0x235c33 };
const BLOSSOM_RED = { t: 0xe2413c, l: 0x8a201e, r: 0xc0302c };
const BLOSSOM_WHITE = { t: 0xfaf2d0, l: 0xb0a070, r: 0xe6d8a0 };
const TI_LEAF = { t: 0x9a3a5a, l: 0x4c1a2c, r: 0x782c46 };
const BAMBOO = { t: 0xd2b46a, l: 0x7c6430, r: 0xb0924e };
const THATCH = { t: 0xc8a860, l: 0x70582a, r: 0xa48844 };
const CORAL_STONE = { t: 0xd9cfb8, l: 0x857c68, r: 0xb8ad94 };
const MOLASSES = { t: 0x5a3a22, l: 0x2a180c, r: 0x442a18 };
const BOARD = [{ t: 0xf2c84a, l: 0x8a6c1c, r: 0xd0a834 }, { t: 0x3aa6c8, l: 0x1a586c, r: 0x2c88a6 }, { t: 0xf07a8a, l: 0x8a3a46, r: 0xd0606e }] as const;

/** A fixed island prop: a solid thing with one way of breaking, legal on every campaign level and placed only by an island map. */
function islandProp(id: string, footprint: AssetDef["footprint"], material: Material, hp: number, mass: number, cash: number, destruction: DestructionProfile, recipe: DebrisRecipe, boxes: AssetDef["boxes"], extra: Partial<AssetDef> = {}): AssetDef {
  return {
    id, family: "roadside", tags: footprint.h > 2 ? ["roadside", "tall"] : ["roadside"],
    footprint, collision: { w: footprint.w, d: footprint.d }, material, hp, mass, resistance: Math.min(0.95, 0.3 + mass * 0.08), bladeMul: 1, trackHazard: 0,
    cash, destruction, debris: recipe, variants: 1, boxes, zones: ["roadside", "yard"], roadsideOk: true, minClear: 0.3,
    sparks: material === "metal", birdGag: false, explodeRadius: 0, explodeImpulse: 0, explodeDamage: 0, yawResist: mass > 4 ? 0.9 : 0.2,
    campaign: EVERYWHERE, ...extra,
  };
}

/**
 * Tropical-island flora, beach and roadside props, and the breakable pieces an island plan's
 * set pieces hang on (`sim/planGimmick.ts`): dike gates, canal wall, pool coping, lava crust, crags, tanks and bollards.
 */
const ISLAND_ASSETS: readonly AssetDef[] = [
  boulder("basalt-rock", 0.62, 0.42, BASALT, false),
  boulder("basalt-boulder", 1.7, 1.4, BASALT, true),
  wildPlant("coconut-palm", 1.4, 5.2, 30, 3.6, 24, "topple", [
    box(0, 0, 0, 0.3, 0.3, 1.6, COCO_TRUNK.t, COCO_TRUNK.l, COCO_TRUNK.r),
    box(0.1, 0.04, 1.5, 0.27, 0.27, 1.5, COCO_TRUNK.t, COCO_TRUNK.l, COCO_TRUNK.r),
    box(0.24, 0.08, 2.9, 0.24, 0.24, 1.5, COCO_TRUNK.t, COCO_TRUNK.l, COCO_TRUNK.r),
    box(0.3, 0.1, 4.3, 2.3, 0.4, 0.2, COCO_FROND.t, COCO_FROND.l, COCO_FROND.r),
    box(0.3, 0.1, 4.36, 0.4, 2.3, 0.2, COCO_FROND.t, COCO_FROND.l, COCO_FROND.r),
    box(0.3, 0.1, 4.5, 1.2, 1.2, 0.4, COCO_FROND.t, COCO_FROND.l, COCO_FROND.r),
    { ...box(0.42, 0.2, 4.12, 0.2, 0.2, 0.2, 0x7a5a30, 0x3e2c14, 0x5e4422), fruit: true },
    { ...box(0.18, -0.02, 4.1, 0.2, 0.2, 0.2, 0x7a5a30, 0x3e2c14, 0x5e4422), fruit: true },
    { ...box(0.34, 0.26, 4.08, 0.2, 0.2, 0.2, 0x6e5028, 0x382810, 0x543c1e), fruit: true },
  ]),
  wildPlant("banyan", 3.2, 4.4, 70, 9, 40, "topple", [
    box(0, 0, 0, 0.9, 0.8, 2.2, OAK_TRUNK.t, OAK_TRUNK.l, OAK_TRUNK.r),
    box(-0.9, 0.5, 0, 0.16, 0.16, 2.3, OAK_TRUNK.t, OAK_TRUNK.l, OAK_TRUNK.r),
    box(1, -0.4, 0, 0.16, 0.16, 2.3, OAK_TRUNK.t, OAK_TRUNK.l, OAK_TRUNK.r),
    box(0.7, 0.8, 0, 0.14, 0.14, 2.3, OAK_TRUNK.t, OAK_TRUNK.l, OAK_TRUNK.r),
    box(-0.7, -0.8, 0, 0.14, 0.14, 2.3, OAK_TRUNK.t, OAK_TRUNK.l, OAK_TRUNK.r),
    box(0, 0, 2.1, 3.2, 3, 1.1, BANYAN.t, BANYAN.l, BANYAN.r),
    box(0.1, -0.1, 3.1, 2.4, 2.2, 0.8, BANYAN.t, BANYAN.l, BANYAN.r),
    box(-0.1, 0.1, 3.8, 1.4, 1.3, 0.6, BANYAN.t, BANYAN.l, BANYAN.r),
  ]),
  wildPlant("plumeria", 1.2, 2.1, 14, 1.2, 12, "topple", [
    box(0, 0, 0, 0.18, 0.18, 1, COCO_TRUNK.t, COCO_TRUNK.l, COCO_TRUNK.r),
    box(0, 0, 0.9, 1.1, 1, 0.6, CITRUS.t, CITRUS.l, CITRUS.r),
    box(0.05, 0, 1.4, 0.7, 0.66, 0.4, CITRUS.t, CITRUS.l, CITRUS.r),
    box(0.36, 0.3, 1.34, 0.14, 0.14, 0.1, BLOSSOM_WHITE.t, BLOSSOM_WHITE.l, BLOSSOM_WHITE.r),
    box(-0.3, -0.26, 1.46, 0.14, 0.14, 0.1, BLOSSOM_WHITE.t, BLOSSOM_WHITE.l, BLOSSOM_WHITE.r),
    box(0.1, -0.3, 1.74, 0.14, 0.14, 0.1, BLOSSOM_WHITE.t, BLOSSOM_WHITE.l, BLOSSOM_WHITE.r),
  ]),
  wildPlant("hibiscus", 0.9, 0.9, 6, 0.26, 5, "crush", [
    box(0, 0, 0, 0.84, 0.78, 0.5, CITRUS.t, CITRUS.l, CITRUS.r),
    box(0.04, -0.04, 0.44, 0.54, 0.5, 0.36, CITRUS.t, CITRUS.l, CITRUS.r),
    box(0.26, 0.2, 0.5, 0.14, 0.14, 0.1, BLOSSOM_RED.t, BLOSSOM_RED.l, BLOSSOM_RED.r),
    box(-0.24, -0.2, 0.42, 0.14, 0.14, 0.1, BLOSSOM_RED.t, BLOSSOM_RED.l, BLOSSOM_RED.r),
    box(0, 0.06, 0.8, 0.14, 0.14, 0.1, BLOSSOM_RED.t, BLOSSOM_RED.l, BLOSSOM_RED.r),
  ]),
  wildPlant("ti-plant", 0.7, 1.1, 5, 0.2, 4, "crush", [
    box(0, 0, 0, 0.1, 0.1, 0.6, COCO_TRUNK.t, COCO_TRUNK.l, COCO_TRUNK.r),
    box(0, 0, 0.5, 0.64, 0.2, 0.4, TI_LEAF.t, TI_LEAF.l, TI_LEAF.r),
    box(0, 0, 0.56, 0.2, 0.64, 0.4, COCO_FROND.t, COCO_FROND.l, COCO_FROND.r),
    box(0, 0, 0.86, 0.26, 0.26, 0.24, TI_LEAF.t, TI_LEAF.l, TI_LEAF.r),
  ]),
  wildPlant("naupaka", 1, 0.5, 5, 0.2, 3, "crush", [
    box(0, 0, 0, 0.94, 0.86, 0.3, COCO_FROND.t, COCO_FROND.l, COCO_FROND.r),
    box(0.06, 0.04, 0.26, 0.6, 0.54, 0.2, COCO_FROND.t, COCO_FROND.l, COCO_FROND.r),
    box(0.2, -0.2, 0.44, 0.1, 0.1, 0.06, BLOSSOM_WHITE.t, BLOSSOM_WHITE.l, BLOSSOM_WHITE.r),
  ]),
  islandProp("surfboard-rack", { w: 1.8, d: 0.6, h: 2.1 }, "wood", 10, 0.8, 30, "brittle", debris(1, 3, 6, 0.8, 0.2, "panel"), [
    box(-0.8, 0, 0, 0.1, 0.5, 1.1, WOOD.t, WOOD.l, WOOD.r),
    box(0.8, 0, 0, 0.1, 0.5, 1.1, WOOD.t, WOOD.l, WOOD.r),
    box(0, 0, 1, 1.7, 0.1, 0.1, WOOD.t, WOOD.l, WOOD.r),
    ...BOARD.map((tone, i) => box(-0.5 + i * 0.5, 0, 0.1, 0.36, 0.1, 1.95, tone.t, tone.l, tone.r)),
  ]),
  islandProp("tiki-torch", { w: 0.3, d: 0.3, h: 1.9 }, "wood", 4, 0.3, 12, "topple", debris(1, 1, 4, 0.6, 0.05, "beam"), [
    box(0, 0, 0, 0.1, 0.1, 1.5, BAMBOO.t, BAMBOO.l, BAMBOO.r),
    box(0, 0, 1.44, 0.24, 0.24, 0.24, THATCH.t, THATCH.l, THATCH.r),
    box(0, 0, 1.68, 0.14, 0.14, 0.24, LAVA_GLOW.t, LAVA_GLOW.l, LAVA_GLOW.r),
  ], { torch: 1.3, minClear: 0.15 }),
  islandProp("outrigger-canoe", { w: 3.8, d: 1.3, h: 0.7 }, "wood", 16, 1.6, 60, "crush", debris(2, 3, 8, 0.8, 0.3, "beam"), [
    box(0, -0.2, 0.12, 3.8, 0.44, 0.42, 0xb04a34, 0x5e2218, 0x8e3828),
    box(0, -0.2, 0.5, 3.2, 0.3, 0.06, WOOD.t, WOOD.l, WOOD.r),
    box(0, 0.5, 0.1, 2.6, 0.16, 0.16, BAMBOO.t, BAMBOO.l, BAMBOO.r),
    box(-0.8, 0.14, 0.44, 0.1, 0.9, 0.08, BAMBOO.t, BAMBOO.l, BAMBOO.r),
    box(0.8, 0.14, 0.44, 0.1, 0.9, 0.08, BAMBOO.t, BAMBOO.l, BAMBOO.r),
  ]),
  islandProp("shave-ice-stand", { w: 2, d: 1.5, h: 2.5 }, "wood", 22, 2, 85, "panel-collapse", debris(2, 4, 10, 0.8, 0.5, "panel"), [
    box(0, 0, 0, 1.9, 1.4, 1, 0xf2ead0, 0x8e8668, 0xd4c8a4),
    box(0, 0.5, 1, 1.9, 0.3, 0.1, WOOD.t, WOOD.l, WOOD.r),
    box(-0.86, -0.6, 1, 0.08, 0.08, 1, WOOD.t, WOOD.l, WOOD.r),
    box(0.86, -0.6, 1, 0.08, 0.08, 1, WOOD.t, WOOD.l, WOOD.r),
    box(-0.86, 0.6, 1, 0.08, 0.08, 1, WOOD.t, WOOD.l, WOOD.r),
    box(0.86, 0.6, 1, 0.08, 0.08, 1, WOOD.t, WOOD.l, WOOD.r),
    { ...box(0, 0, 2, 2.1, 1.6, 0.44, 0x3aa6c8, 0x1a586c, 0x2c88a6), slope: true },
    box(-0.4, 0.1, 1.1, 0.24, 0.24, 0.3, 0xf07a8a, 0x8a3a46, 0xd0606e),
    box(0, 0.1, 1.1, 0.24, 0.24, 0.3, 0xf2c84a, 0x8a6c1c, 0xd0a834),
    box(0.4, 0.1, 1.1, 0.24, 0.24, 0.3, 0x5ab0e0, 0x2a5c7a, 0x4690bc),
  ]),
  islandProp("fruit-stand", { w: 2.2, d: 1.2, h: 2 }, "wood", 16, 1.4, 55, "panel-collapse", debris(2, 4, 10, 0.7, 0.4, "panel"), [
    box(0, 0, 0, 2.1, 0.9, 0.8, WOOD.t, WOOD.l, WOOD.r),
    box(-0.5, 0, 0.8, 0.8, 0.7, 0.2, 0xf0a020, 0xa86810, 0xd88818),
    box(0.5, 0, 0.8, 0.8, 0.7, 0.2, 0xd8d040, 0x7c7818, 0xb8b030),
    box(-1, -0.5, 0, 0.08, 0.08, 1.8, BAMBOO.t, BAMBOO.l, BAMBOO.r),
    box(1, -0.5, 0, 0.08, 0.08, 1.8, BAMBOO.t, BAMBOO.l, BAMBOO.r),
    box(-1, 0.5, 0, 0.08, 0.08, 1.8, BAMBOO.t, BAMBOO.l, BAMBOO.r),
    box(1, 0.5, 0, 0.08, 0.08, 1.8, BAMBOO.t, BAMBOO.l, BAMBOO.r),
    { ...box(0, 0, 1.7, 2.3, 1.3, 0.3, THATCH.t, THATCH.l, THATCH.r), slope: true },
  ]),
  // A loʻi bank's sluice: stone abutments and a timber board holding the terrace's water back.
  islandProp("loi-dike-gate", { w: 2.2, d: 0.7, h: 0.9 }, "wood", 40, 3, 90, "brittle", debris(2, 4, 10, 0.7, 0.5, "beam"), [
    box(-0.85, 0, 0, 0.5, 0.7, 0.8, BASALT.t, BASALT.l, BASALT.r),
    box(0.85, 0, 0, 0.5, 0.7, 0.8, BASALT.t, BASALT.l, BASALT.r),
    box(0, 0, 0, 1.3, 0.2, 0.7, WOOD.t, WOOD.l, WOOD.r),
    box(0, 0, 0.7, 2.1, 0.24, 0.14, WOOD.t, WOOD.l, WOOD.r),
  ]),
  islandProp("canal-wall", { w: 2.4, d: 0.6, h: 0.9 }, "concrete", 65, 6, 110, "brittle", debris(2, 5, 12, 0.6, 1.1, "chunk"), [
    box(0, 0, 0, 2.4, 0.6, 0.7, CORAL_STONE.t, CORAL_STONE.l, CORAL_STONE.r),
    box(0, 0, 0.7, 2.4, 0.74, 0.16, CONCRETE.t, CONCRETE.l, CONCRETE.r),
  ]),
  islandProp("pool-coping", { w: 2.4, d: 0.5, h: 0.5 }, "concrete", 50, 5, 100, "brittle", debris(2, 4, 10, 0.6, 0.9, "chunk"), [
    box(0, 0, 0, 2.4, 0.5, 0.36, CONCRETE.t, CONCRETE.l, CONCRETE.r),
    box(0, 0, 0.36, 2.4, 0.62, 0.12, 0xe4e2da, 0x86857e, 0xc2c0b8),
  ]),
  // A skin of cooled pāhoehoe over a hot fissure: breaking it vents steam and embers (`sim/island.ts`).
  islandProp("lava-crust", { w: 2.2, d: 2, h: 0.4 }, "concrete", 34, 5, 70, "brittle", debris(2, 5, 12, 0.6, 0.9, "chunk"), [
    box(0, 0, 0, 2.2, 2, 0.22, LAVA_CRUST.t, LAVA_CRUST.l, LAVA_CRUST.r),
    box(-0.3, 0.2, 0.2, 1.3, 1.1, 0.16, LAVA_CRUST.t, LAVA_CRUST.l, LAVA_CRUST.r),
    box(0.5, -0.4, 0.2, 0.7, 0.6, 0.12, BASALT.t, BASALT.l, BASALT.r),
    box(0.1, -0.1, 0.22, 1.5, 0.08, 0.03, LAVA_GLOW.t, LAVA_GLOW.l, LAVA_GLOW.r),
    box(-0.4, 0.3, 0.36, 0.08, 0.9, 0.03, LAVA_GLOW.t, LAVA_GLOW.l, LAVA_GLOW.r),
  ], { minClear: 0.5 }),
  // A column of a basalt bluff standing over the road: toppled, it lets the face behind it go.
  islandProp("basalt-crag", { w: 1.6, d: 1.5, h: 3.4 }, "concrete", 80, 12, 120, "topple", debris(3, 6, 14, 0.8, 1.6, "chunk"), [
    box(0, 0, 0, 1.6, 1.5, 1.3, BASALT.t, BASALT.l, BASALT.r),
    box(-0.1, 0.06, 1.3, 1.2, 1.1, 1.2, BASALT.t, BASALT.l, BASALT.r),
    box(0.1, -0.06, 2.5, 0.8, 0.7, 0.9, LAVA_CRUST.t, LAVA_CRUST.l, LAVA_CRUST.r),
  ], { minClear: 0.5 }),
  // Rock that has come down across a road: heavy to shove, but it grinds apart.
  islandProp("lava-boulder", { w: 1.5, d: 1.4, h: 1.2 }, "concrete", 60, 14, 45, "crush", debris(2, 4, 10, 0.7, 1.2, "chunk"), [
    box(0, 0, 0, 1.5, 1.4, 0.7, BASALT.t, BASALT.l, BASALT.r),
    box(-0.06, 0.04, 0.6, 1.1, 1, 0.4, BASALT.t, BASALT.l, BASALT.r),
    box(0.1, -0.06, 0.95, 0.6, 0.56, 0.25, LAVA_CRUST.t, LAVA_CRUST.l, LAVA_CRUST.r),
  ], { trackHazard: 0.3 }),
  // A sugar mill's molasses tank: ruptured, it spreads a slick that mires whatever drives into it.
  islandProp("molasses-tank", { w: 3, d: 3, h: 3.6 }, "metal", 85, 10, 220, "panel-collapse", debris(3, 6, 14, 0.9, 1, "panel"), [
    box(0, 0, 0, 3, 2.2, 3.2, 0x9a8468, 0x4e4230, 0x7c6a52),
    box(0, 0, 0, 2.2, 3, 3.2, 0x9a8468, 0x4e4230, 0x7c6a52),
    box(0, 0, 3.2, 2.4, 2.4, 0.3, 0xb09a7c, 0x5c4e3a, 0x8e7c62),
    box(0, 0, 1.4, 3.02, 2.22, 0.3, MOLASSES.t, MOLASSES.l, MOLASSES.r),
    box(1.2, 1.2, 0, 0.14, 0.14, 3.4, MET.t, MET.l, MET.r),
  ], { minClear: 0.6 }),
  // Bunker fuel for the mill boilers and the harbor: it goes up like the motor pool's bowser.
  islandProp("harbor-fuel-tank", { w: 2.6, d: 2.6, h: 2.6 }, "metal", 60, 8, 180, "explosive", debris(3, 6, 14, 0.9, 0.8, "panel"), [
    box(0, 0, 0, 2.6, 1.9, 2.3, 0xe8e4d8, 0x8a877c, 0xc8c4b6),
    box(0, 0, 0, 1.9, 2.6, 2.3, 0xe8e4d8, 0x8a877c, 0xc8c4b6),
    box(0, 0, 2.3, 2, 2, 0.2, 0xf2efe6, 0x92908a, 0xd2cfc4),
    box(0, 0, 1, 2.62, 1.92, 0.3, FUEL_BAND.t, FUEL_BAND.l, FUEL_BAND.r),
  ], { tags: ["roadside", "explosive", "tall"], fireball: "tank", explodeRadius: 5.6, explodeImpulse: 6.5, explodeDamage: 60, minClear: 0.6 }),
  islandProp("mooring-bollard", { w: 0.6, d: 0.6, h: 0.8 }, "metal", 45, 4, 70, "bend-snap", debris(1, 2, 6, 0.6, 0.4, "chunk"), [
    box(0, 0, 0, 0.6, 0.6, 0.14, DARK.t, DARK.l, DARK.r),
    box(0, 0, 0.14, 0.34, 0.34, 0.5, DARK.t, DARK.l, DARK.r),
    box(0, 0, 0.6, 0.56, 0.56, 0.18, FUEL_BAND.t, FUEL_BAND.l, FUEL_BAND.r),
  ]),
  islandProp("pier-crane", { w: 2.4, d: 1.8, h: 7.4 }, "metal", 110, 14, 320, "bend-snap", debris(4, 8, 16, 1, 1.4, "beam"), [
    ...[[-1, -0.7], [1, -0.7], [-1, 0.7], [1, 0.7]].map(([along, across]) => box(along!, across!, 0, 0.2, 0.2, 4.6, RED.t, RED.l, RED.r)),
    box(0, 0, 2.2, 2.2, 0.12, 0.14, RED.t, RED.l, RED.r),
    box(0, 0, 4.6, 2.4, 1.8, 0.5, RED.t, RED.l, RED.r),
    box(0.2, 0, 5.1, 1.2, 1.2, 1, 0xe8e4d8, 0x8a877c, 0xc8c4b6),
    box(1.6, 0, 5.6, 3.6, 0.3, 0.3, RED.t, RED.l, RED.r),
    box(0, 0, 6.1, 0.2, 0.2, 1.3, RED.t, RED.l, RED.r),
    box(3.1, 0, 4.4, 0.06, 0.06, 1.2, DARK.t, DARK.l, DARK.r),
  ], { minClear: 0.8 }),
  // Orchard trees, planted in rows by `plantOrchard` (`landforms.ts`). The trunk is the first box and the fruit comes last.
  wildPlant("banana-plant", 1.4, 2.5, 12, 1.2, 8, "topple", [
    box(0, 0, 0, 0.26, 0.26, 1.5, 0x9aa85a, 0x566030, 0x7c8a46),
    box(0, 0, 1.4, 1.5, 0.42, 0.2, 0x6fb84a, 0x33642a, 0x55963c),
    box(0, 0, 1.46, 0.42, 1.5, 0.2, 0x7cc452, 0x33642a, 0x55963c),
    box(0.04, -0.04, 1.6, 0.74, 0.7, 0.6, 0x6fb84a, 0x33642a, 0x55963c),
    box(0, 0, 2.2, 0.3, 0.3, 0.3, 0x86cc5a, 0x3a6c2e, 0x5ea242),
    { ...box(0.22, 0.16, 1.02, 0.2, 0.2, 0.38, 0xf0d23c, 0x9a8418, 0xd2b42c), fruit: true },
  ]),
  wildPlant("papaya-tree", 1.2, 3, 12, 1.1, 8, "topple", [
    box(0, 0, 0, 0.18, 0.18, 2.2, COCO_TRUNK.t, COCO_TRUNK.l, COCO_TRUNK.r),
    box(0, 0, 2.2, 1.3, 0.34, 0.2, 0x5aa648, 0x28562a, 0x44863a),
    box(0, 0, 2.26, 0.34, 1.3, 0.2, 0x66b250, 0x28562a, 0x44863a),
    box(0, 0, 2.4, 0.66, 0.66, 0.4, 0x5aa648, 0x28562a, 0x44863a),
    { ...box(0.14, 0.06, 1.86, 0.16, 0.16, 0.26, 0xe8a03c, 0x8e5c14, 0xc88428), fruit: true },
    { ...box(-0.12, 0.1, 1.76, 0.16, 0.16, 0.26, 0xa8c04a, 0x5a6c20, 0x8aa238), fruit: true },
    { ...box(0.02, -0.14, 1.9, 0.16, 0.16, 0.24, 0xe8a03c, 0x8e5c14, 0xc88428), fruit: true },
  ]),
  wildPlant("mango-tree", 2.2, 3.4, 26, 3, 14, "topple", [
    box(0, 0, 0, 0.34, 0.34, 1.3, OAK_TRUNK.t, OAK_TRUNK.l, OAK_TRUNK.r),
    box(0, 0, 1.2, 2.1, 2, 1.1, 0x2f7438, 0x163a1c, 0x23582a),
    box(0.08, -0.06, 2.2, 1.5, 1.4, 0.7, 0x38803f, 0x163a1c, 0x23582a),
    box(-0.06, 0.06, 2.8, 0.9, 0.8, 0.5, 0x418c46, 0x1a4220, 0x2a6430),
    { ...box(0.74, 0.62, 1.3, 0.15, 0.15, 0.22, 0xe8763a, 0x8e3c14, 0xc85c28), fruit: true },
    { ...box(-0.68, -0.7, 1.46, 0.15, 0.15, 0.22, 0xf0b03c, 0x946818, 0xd0922c), fruit: true },
    { ...box(0.5, -0.74, 1.9, 0.15, 0.15, 0.22, 0xe8763a, 0x8e3c14, 0xc85c28), fruit: true },
  ]),
  wildPlant("coffee-shrub", 1, 1.3, 7, 0.34, 5, "crush", [
    box(0, 0, 0, 0.92, 0.86, 0.7, 0x2c6a36, 0x14361c, 0x20522a),
    box(0.04, -0.04, 0.62, 0.62, 0.58, 0.5, 0x347840, 0x14361c, 0x20522a),
    box(0.3, 0.26, 0.5, 0.12, 0.12, 0.12, BLOSSOM_RED.t, BLOSSOM_RED.l, BLOSSOM_RED.r),
    box(-0.28, -0.24, 0.66, 0.12, 0.12, 0.12, BLOSSOM_RED.t, BLOSSOM_RED.l, BLOSSOM_RED.r),
    box(0.1, -0.3, 0.92, 0.12, 0.12, 0.12, BLOSSOM_RED.t, BLOSSOM_RED.l, BLOSSOM_RED.r),
  ]),
  wildPlant("macadamia-tree", 1.8, 3, 22, 2.4, 12, "topple", [
    box(0, 0, 0, 0.26, 0.26, 1.2, PINE_TRUNK.t, PINE_TRUNK.l, PINE_TRUNK.r),
    box(0, 0, 1.1, 1.7, 1.6, 1, 0x286a3c, 0x12341e, 0x1c502c),
    box(0.04, 0.04, 2, 1.2, 1.1, 0.7, 0x2f7644, 0x12341e, 0x1c502c),
    { ...box(0.6, 0.5, 1.16, 0.13, 0.13, 0.13, 0x8a7a4a, 0x4a4020, 0x6e6038), fruit: true },
    { ...box(-0.56, -0.6, 1.3, 0.13, 0.13, 0.13, 0x8a7a4a, 0x4a4020, 0x6e6038), fruit: true },
    { ...box(0.5, -0.6, 1.7, 0.13, 0.13, 0.13, 0x8a7a4a, 0x4a4020, 0x6e6038), fruit: true },
  ]),
];

function schoolEquipment(id: string, w: number, d: number, h: number, boxes: RenderBox[]): AssetDef {
  const bus = id === "parked-school-bus";
  return asset({
    id, family: "commercial", tags: ["commercial"], zones: ["yard"], roadsideOk: false,
    footprint: { w, d, h }, collision: { w, d }, material: "metal", hp: bus ? 55 : 24,
    mass: bus ? 6 : 2, resistance: bus ? .8 : .45, bladeMul: 1, trackHazard: 0, cash: bus ? 50 : 16,
    destruction: bus ? "crush" : "bend-snap", debris: debris(2, 4, 8, .8, .5, "beam"),
    variants: 1, boxes, minClear: .12, sparks: true, birdGag: false, explodeRadius: 0,
    explodeImpulse: 0, explodeDamage: 0, yawResist: .5,
    campaign: { levels: { village: 1, township: 1, suburb: 1 } },
  });
}

const schoolEquipmentCatalog = [
  schoolEquipment("field-scoreboard", 3, .46, 2.45, [
    ...[-1, 1].map(x => box(x, 0, 0, .14, .18, 1.38, MET.t, MET.l, MET.r)),
    box(0, 0, 1.3, 3, .3, 1.15, 0x344154, 0x152336, 0x283449),
    ...[-1, 1].flatMap(side => [
      box(0, side * .16, 2.23, 2.94, .03, .11, 0xffdb65, 0xffbf37, 0xffca44),
      ...[-.83, .83].flatMap(x => [
        box(x, side * .16, 2.03, .82, .04, .08, 0xf2f4fa, 0xe2e7f1, 0xf2f4fa),
        ...[-.16, .16].flatMap(dx => [
          box(x + dx, side * .17, 1.5, .24, .05, .39, 0xffcd51, 0xff9a31, 0xffac38),
          box(x + dx, side * .21, 1.57, .1, .03, .25, 0x283449, 0x152336, 0x283449),
        ]),
      ]),
    ]),
  ]),
  schoolEquipment("field-bleachers", 4.6, 1.6, 1.7, [
    ...[-2, 0, 2].map(x => box(x, -.68, 0, .08, .08, 1.6, MET.t, MET.l, MET.r)),
    box(0, -.68, 1.6, 4.6, .08, .08, MET.t, MET.l, MET.r),
    ...[0, 1, 2, 3].flatMap(i => [
      ...[-1.8, 1.8].map(x => box(x, .6 - i * .38, 0, .1, .24, .23 + .29 * i, MET.t, MET.l, MET.r)),
      box(0, .6 - i * .38, .23 + .29 * i, 4.6, .35, .12, 0xd8dfe2, 0x647482, 0x8b9ba4),
      box(0, .47 - i * .38, .35 + .29 * i, 4.6, .12, .12, 0x4274a5, 0x223b62, 0x305380),
    ]),
  ]),
  schoolEquipment("football-upright", .32, 2.5, 3.1, [
    box(0, 0, 0, .24, .24, .85, 0x355987, 0x213858, 0x20364d),
    box(0, 0, .85, .09, .09, .65, 0xffdf36, 0xd68d11, 0xffc21c),
    box(0, 0, 1.5, .09, 2.5, .09, 0xffdf36, 0xd68d11, 0xffc21c),
    ...[-1.2, 1.2].map(y => box(0, y, 1.59, .09, .09, 1.51, 0xffdf36, 0xd68d11, 0xffc21c)),
  ]),
  schoolEquipment("play-tower", 3.6, 1.5, 2.3, [
    ...[-1.45, -.55].flatMap(x => [-.52, .52].map(y => box(x, y, 0, .1, .1, 2, 0x299eaa, 0x16657b, 0x1a8792))),
    box(-1, 0, 1, 1.12, 1.22, .13, 0xffba22, 0xd98317, 0xf99c14),
    box(-1, 0, 1.94, 1.5, 1.5, .19, 0xf24e43, 0xa02525, 0xc83632),
    box(-1, 0, 2.13, 1.05, 1.05, .17, 0xff6956, 0xa02525, 0xc83632),
    ...[0, 1, 2, 3, 4].map(i => box(-1.48, 0, .14 + .18 * i, .08, 1, .07, 0xffcc32, 0xaf7117, 0xd98317)),
    ...Array.from({ length: 12 }, (_, i) => [
      box(-.36 + .18 * i, 0, 1 - i * .084, .2, .77, .12, 0xffcb24, 0xdb7610, 0xfa9715),
      ...[-.36, .36].map(y => box(-.36 + .18 * i, y, 1.11 - i * .084, .2, .08, .14, 0xf26133, 0xc5471c, 0xdc4421)),
    ]).flat(),
  ]),
  schoolEquipment("parked-school-bus", 3.8, 1.18, 1.47, [
    ...[-1.25, 1.23].map(x => box(x, -.49, 0, .44, .2, .44, 0x313338, 0x16171b, 0x23242a)),
    box(0, 0, .28, 3.8, 1.08, .47, 0xffbf1f, 0xd58308, 0xffaa04),
    box(-.22, 0, .57, 3.36, 1.1, .08, 0x242527, 0x13151a, 0x1f2326),
    box(-.22, 0, .75, 3.34, 1.06, .53, 0x425663, 0x1e3749, 0x325369),
    ...Array.from({ length: 8 }, (_, i) => box(-1.85 + i * .464, 0, .75, .065, 1.1, .53, 0xffc321, 0xce800d, 0xffaf02)),
    box(-.22, 0, 1.28, 3.36, 1.12, .14, 0xffcf35, 0xd5890c, 0xffae0d),
    box(1.87, 0, .32, .06, .66, .32, 0x525965, 0x16171b, 0x303234),
    ...[-1.25, 1.23].flatMap(x => [
      box(x, .52, 0, .46, .12, .44, 0x313338, 0x16171b, 0x23242a),
      box(x, .58, .11, .22, .02, .22, 0x9a9c99, 0x80838a, 0x33343a),
    ]),
    ...[-.42, .42].map(y => box(1.88, y, .46, .04, .14, .13, 0xfff298, 0xf8dfa2, 0xfff9bf)),
    box(1.18, .55, .34, .4, .04, .93, 0x373d41, 0x212e39, 0x313d48),
    box(1.18, .58, .36, .04, .02, .9, 0xa0a5a9, 0x80838a, 0x63686d),
    ...[-1.24, .54].map(x => box(x, 0, 1.42, .39, .56, .045, 0xf1e6bf, 0x8a8270, 0x948a6c)),
  ]),
];

/** One fenced step-up bay. The portal and bushings fall with its transformer. */
function switchyardBay(): AssetDef {
  const frame = (x: number, y: number, z: number, w: number, d: number, h: number) =>
    box(x,y,z,w,d,h,MET.t,MET.l,MET.r);
  return {
    ...barrier("switchyard-bay", 2.9, 2.2, 3.8, "metal", 48, 5, 60, "brittle", [
      frame(0,0,0,2.9,2.2,.13),
      box(0,0,.13,1.8,1.2,1.34,0x748c88,0x304746,0x465e5f),
      ...[-1.28,1.28].flatMap(x => [
        frame(x,-.72,.13,.14,.14,3.49), frame(x,.99,.13,.09,.09,1.1),
      ]),
      frame(0,-.72,3.62,2.86,.16,.18),
      ...[-.66,0,.66].flatMap(x => [
        box(x,0,1.47,.17,.17,.94,DARK.t,DARK.l,DARK.r),
        ...[1.68,1.92,2.16].map(z => frame(x,0,z,.31,.31,.09)),
        box(x,-.72,2.85,.14,.14,.77,SIGN.t,SIGN.l,SIGN.r),
      ]),
      ...Array.from({length:8}, (_,i) => frame(i*.22-.77,.65,.27,.1,.18,1)),
      box(0,.99,.2,2.55,.06,.9,MESH.t,MESH.l,MESH.r),
    ]),
    roadsideOk: false, tags: ["utility"], campaign: { levels: { township: 1 } },
    breakFx: "arc", blackout: BLACKOUT.radius, salvage: "copper",
  };
}

export const ASSET_CATALOG: readonly AssetDef[] = [
  ...CONTENT_ASSETS,
  ...schoolEquipmentCatalog,
  ...SERVICE_YARD_ASSETS,
  ...RESIDENTIAL_ASSETS,
  ...tankSizes.map(([id, w, d, h, volume]) => asset({
    id, family: "agricultural", tags: ["agricultural", "utility"],
    footprint: { w, d, h }, collision: { w, d }, material: "metal",
    hp: volume > 8 ? 28 : 17, mass: 1.1 + volume * .19, resistance: .64, bladeMul: 1, trackHazard: 0,
    cash: Math.round(14 + volume), destruction: "crush", debris: debris(2, 2, 6, .72, .4, "panel"),
    variants: 3, boxes: [box(0, 0, 0, w, d, h, MET.t, MET.l, 0x4a6a88)],
    zones: id === "process-reservoir" ? ["utility", "yard"] : ["agricultural", "yard"],
    roadsideOk: false, minClear: .35, sparks: false, birdGag: false, explodeRadius: 0, explodeImpulse: 0,
    explodeDamage: 0, yawResist: .3,
  })),
  asset({
    id: 'loading-dock-bumpers', family: 'commercial', tags: ['commercial', 'utility'],
    footprint: { w: 1.8, d: .28, h: .62 }, collision: { w: 1.8, d: .28 },
    material: 'metal', hp: 18, mass: 1.4, resistance: .6, bladeMul: 1, trackHazard: 0, cash: 8,
    destruction: 'crush', debris: debris(2, 2, 5, .55, .3, 'panel'), variants: 1,
    boxes: [-.65, .65].flatMap(along => [
      box(along, 0, 0, .45, .13, .6, MET.t, MET.l, MET.r),
      box(along, .09, .06, .32, .18, .46, DARK.t, DARK.l, DARK.r),
      box(along, .19, .24, .28, .025, .035, MET.t, MET.l, MET.r),
    ]),
    zones: ['yard'], roadsideOk: false, minClear: .05, sparks: true, birdGag: false,
    explodeRadius: 0, explodeImpulse: 0, explodeDamage: 0, yawResist: .8,
  }),
  asset({
    id: "fence",
    family: "residential",
    tags: ["residential"],
    footprint: { w: 1, d: 0.16, h: 0.85 },
    collision: { w: 1, d: 0.16 },
    material: "wood",
    hp: 9,
    mass: 0.4,
    resistance: 0.2,
    bladeMul: 1.1,
    trackHazard: 0,
    cash: 8,
    destruction: "brittle",
    debris: debris(1, 1, 4, 0.7, 0.15, "beam"),
    variants: 1,
    boxes: [box(0, 0, 0, 1, 0.16, 0.85, WOOD.t, WOOD.l, WOOD.r)],
    zones: ["residential", "yard"],
    roadsideOk: false,
    minClear: 0.2,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0,
  }),
  asset({
    id: "light",
    family: "roadside",
    tags: ["roadside", "tall"],
    footprint: { w: 0.28, d: 0.28, h: 2.7 },
    collision: { w: 0.28, d: 0.28 },
    material: "metal",
    hp: 14,
    mass: 1.1,
    resistance: 0.45,
    bladeMul: 0.9,
    trackHazard: 0.25,
    cash: 12,
    destruction: "bend-snap",
    debris: debris(1, 2, 6, 0.55, 0.2, "beam"),
    variants: 1,
    boxes: [
      box(0, 0, 0, 0.22, 0.22, 2.5, MET.t, MET.l, MET.r),
      box(0, 0, 2.5, 0.5, 0.5, 0.2, SIGN.t, SIGN.l, SIGN.r),
    ],
    zones: ["roadside", "commercial"],
    roadsideOk: true,
    minClear: 0.3,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0,
  }),
  asset({
    id: "camera",
    family: "roadside",
    tags: ["roadside", "tall"],
    footprint: { w: 0.26, d: 0.26, h: 2.2 },
    collision: { w: 0.26, d: 0.26 },
    material: "metal",
    hp: 8,
    mass: 0.5,
    resistance: 0.2,
    bladeMul: 1.2,
    trackHazard: 0,
    cash: 40,
    destruction: "brittle",
    debris: debris(1, 1, 5, 0.45, 0.1, "chunk"),
    variants: 1,
    boxes: [
      box(0, 0, 0, 0.18, 0.18, 1.78, MET.t, MET.l, MET.r),
      box(0.18, 0, 1.72, 0.28, 0.1, 0.1, MET.t, MET.l, MET.r),
      box(0.42, 0, 1.64, 0.36, 0.24, 0.26, CAM_HOUSING.t, CAM_HOUSING.l, CAM_HOUSING.r),
      box(0.62, 0, 1.70, 0.1, 0.16, 0.16, CAM_LENS.t, CAM_LENS.l, CAM_LENS.r),
    ],
    zones: ["roadside", "commercial"],
    roadsideOk: true,
    minClear: 0.25,
    sparks: false,
    birdGag: true,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0,
  }),
  asset({
    id: "car",
    family: "roadside",
    tags: ["commercial"],
    footprint: { w: 1.7, d: 0.85, h: 0.9 },
    collision: { w: 1.7, d: 0.85 },
    material: "metal",
    hp: 28,
    mass: 3.2,
    resistance: 0.7,
    bladeMul: 0.85,
    trackHazard: 0,
    cash: 28,
    destruction: "crush",
    debris: debris(1, 2, 8, 0.85, 0.8, "panel"),
    variants: 4,
    boxes: [],
    zones: ["commercial", "frontage", "driveway"],
    roadsideOk: true,
    minClear: 0.6,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0.4,
  }),
  asset({
    id: "dumpster",
    family: "commercial",
    tags: ["commercial"],
    footprint: { w: 0.9, d: 0.7, h: 0.7 },
    collision: { w: 0.9, d: 0.7 },
    material: "metal",
    hp: 22,
    mass: 2.4,
    resistance: 0.8,
    bladeMul: 0.8,
    trackHazard: 0,
    cash: 16,
    destruction: "crush",
    debris: debris(1, 2, 6, 0.8, 0.6, "panel"),
    variants: 1,
    boxes: [
      box(0, 0, 0, 0.9, 0.7, 0.7, 0x4a8844, 0x244a22, 0x3d6a3a),
      box(-0.23, 0, 0.68, 0.44, 0.74, 0.08, MET.r, MET.l, MET.l),
      box(0.23, 0, 0.68, 0.44, 0.74, 0.08, MET.r, MET.l, MET.l),
      box(0, 0.355, 0.34, 0.36, 0.02, 0.18, 0xffde86, 0xe5bb59, MET.l),
    ],
    zones: ["commercial", "industrial", "yard"],
    roadsideOk: false,
    minClear: 0.4,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0.2,
  }),
  asset({
    id: "barricade",
    family: "roadside",
    tags: ["roadside"],
    footprint: { w: 1.4, d: 0.28, h: 0.85 },
    collision: { w: 1.4, d: 0.28 },
    material: "wood",
    hp: 12,
    mass: 0.7,
    resistance: 0.35,
    bladeMul: 1,
    trackHazard: 0,
    cash: 8,
    destruction: "brittle",
    debris: debris(1, 1, 5, 0.75, 0.2, "beam"),
    variants: 1,
    boxes: [box(0, 0, 0, 1.4, 0.28, 0.85, WOOD.t, WOOD.l, WOOD.r)],
    zones: ["roadside", "frontage"],
    roadsideOk: true,
    minClear: 0.3,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0.15,
  }),
  asset({
    id: "mailbox",
    family: "residential",
    tags: ["residential", "roadside"],
    footprint: { w: 0.28, d: 0.22, h: 1.15 },
    collision: { w: 0.28, d: 0.22 },
    material: "metal",
    hp: 7,
    mass: 0.25,
    resistance: 0.15,
    bladeMul: 1.3,
    trackHazard: 0,
    cash: 10,
    destruction: "bend-snap",
    debris: debris(1, 1, 4, 0.4, 0.08, "chunk"),
    variants: 3,
    boxes: [
      box(0, 0, 0, 0.1, 0.1, 0.95, MET.t, MET.l, MET.r),
      box(0.06, 0, 0.92, 0.32, 0.2, 0.18, 0x4a5a8a, 0x243050, 0x3d5c8a),
      box(0.03, 0.11, 1, 0.04, 0.04, 0.25, RED.t, RED.l, RED.r),
      box(0.09, 0.11, 1.18, 0.14, 0.04, 0.08, RED.t, RED.l, RED.r),
    ],
    zones: ["residential", "yard", "frontage"],
    roadsideOk: true,
    minClear: 0.2,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0,
  }),
  asset({
    id: "trash-can",
    family: "residential",
    tags: ["residential"],
    footprint: { w: 0.38, d: 0.38, h: 0.62 },
    collision: { w: 0.38, d: 0.38 },
    material: "metal",
    hp: 6,
    mass: 0.2,
    resistance: 0.08,
    bladeMul: 1.4,
    trackHazard: 0,
    cash: 6,
    destruction: "brittle",
    debris: debris(0, 2, 8, 0.35, 0.05, "chunk"),
    variants: 2,
    boxes: [
      box(0, 0, 0, 0.34, 0.34, 0.58, MET.t, MET.l, 0x4a6a48),
      box(0, 0, 0.56, 0.38, 0.38, 0.06, 0x475350, MET.l, MET.r),
    ],
    zones: ["residential", "yard", "commercial"],
    roadsideOk: false,
    minClear: 0.2,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0,
  }),
  asset({
    id: "picnic-table",
    family: "residential",
    tags: ["residential"],
    footprint: { w: 1.35, d: 0.85, h: 0.55 },
    collision: { w: 1.35, d: 0.85 },
    material: "wood",
    hp: 14,
    mass: 1.1,
    resistance: 0.35,
    bladeMul: 1,
    trackHazard: 0,
    cash: 12,
    destruction: "crush",
    debris: debris(1, 2, 6, 0.7, 0.35, "panel"),
    variants: 2,
    boxes: [
      box(0, 0, 0.28, 1.3, 0.72, 0.08, WOOD.t, WOOD.l, WOOD.r),
      box(-0.4, 0.28, 0, 0.12, 0.72, 0.28, WOOD.t, WOOD.l, WOOD.r),
      box(0.4, -0.28, 0, 0.12, 0.72, 0.28, WOOD.t, WOOD.l, WOOD.r),
      box(0, 0, 0.36, 0.44, 0.74, 0.025, 0xd95542, RED.l, RED.r),
      box(0.36, 0, 0.36, 0.14, 0.14, 0.18, 0xffe9ad, 0xe7a94c, 0xf5c251),
    ],
    zones: ["residential", "yard"],
    roadsideOk: false,
    minClear: 0.4,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0.1,
  }),
  asset({
    id: "doghouse",
    family: "residential",
    tags: ["residential"],
    footprint: { w: 0.72, d: 0.62, h: 0.7 },
    collision: { w: 0.72, d: 0.62 },
    material: "wood",
    hp: 11,
    mass: 0.7,
    resistance: 0.25,
    bladeMul: 1.1,
    trackHazard: 0,
    cash: 9,
    destruction: "crush",
    debris: debris(1, 1, 5, 0.6, 0.2, "panel"),
    variants: 2,
    boxes: [
      box(0, 0, 0, 0.68, 0.58, 0.42, WOOD.t, WOOD.l, WOOD.r),
      box(0, 0, 0.4, 0.74, 0.64, 0.22, 0x6e3a30, 0x4a241e, 0x8a4a40),
    ],
    zones: ["residential", "yard"],
    roadsideOk: false,
    minClear: 0.3,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0,
  }),
  asset({
    id: "clothesline",
    family: "residential",
    tags: ["residential", "tall"],
    footprint: { w: 1.8, d: 0.22, h: 1.45 },
    collision: { w: 1.8, d: 0.22 },
    material: "metal",
    hp: 8,
    mass: 0.35,
    resistance: 0.12,
    bladeMul: 1.25,
    trackHazard: 0,
    cash: 8,
    destruction: "bend-snap",
    debris: debris(1, 1, 4, 0.5, 0.1, "beam"),
    variants: 2,
    boxes: [
      box(-0.78, 0, 0, 0.1, 0.1, 1.4, MET.t, MET.l, MET.r),
      box(0.78, 0, 0, 0.1, 0.1, 1.4, MET.t, MET.l, MET.r),
      box(0, 0, 1.28, 1.7, 0.06, 0.05, 0xd8d0b8, 0x8a8270, 0xc4bba4),
    ],
    zones: ["residential", "yard"],
    roadsideOk: false,
    minClear: 0.35,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0,
  }),
  asset({
    id: "swing-set",
    family: "residential",
    tags: ["residential", "tall"],
    footprint: { w: 1.6, d: 0.7, h: 1.55 },
    collision: { w: 1.6, d: 0.7 },
    material: "metal",
    hp: 13,
    mass: 0.9,
    resistance: 0.28,
    bladeMul: 1.1,
    trackHazard: 0,
    cash: 14,
    destruction: "bend-snap",
    debris: debris(1, 2, 6, 0.65, 0.25, "beam"),
    variants: 2,
    boxes: [
      box(-0.7, -0.22, 0, 0.1, 0.1, 1.5, MET.t, MET.l, MET.r),
      box(-0.7, 0.22, 0, 0.1, 0.1, 1.5, MET.t, MET.l, MET.r),
      box(0.7, -0.22, 0, 0.1, 0.1, 1.5, MET.t, MET.l, MET.r),
      box(0.7, 0.22, 0, 0.1, 0.1, 1.5, MET.t, MET.l, MET.r),
      box(0, 0, 1.42, 1.55, 0.12, 0.1, MET.t, MET.l, MET.r),
      box(-0.2, 0, 0.55, 0.28, 0.16, 0.08, WOOD.t, WOOD.l, WOOD.r),
    ],
    zones: ["residential", "yard"],
    roadsideOk: false,
    minClear: 0.45,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0.1,
  }),
  asset({
    id: "woodpile",
    family: "residential",
    tags: ["residential", "agricultural"],
    footprint: { w: 1.05, d: 0.55, h: 0.55 },
    collision: { w: 1.05, d: 0.55 },
    material: "wood",
    hp: 10,
    mass: 0.9,
    resistance: 0.3,
    bladeMul: 1.15,
    trackHazard: 0,
    cash: 8,
    destruction: "crush",
    debris: debris(1, 2, 7, 0.7, 0.45, "beam"),
    variants: 2,
    boxes: [
      box(0, 0, 0, 1, 0.5, 0.22, WOOD.t, WOOD.l, WOOD.r),
      box(0.05, 0.02, 0.2, 0.9, 0.42, 0.2, WOOD.t, WOOD.l, WOOD.r),
    ],
    zones: ["residential", "agricultural", "yard"],
    roadsideOk: false,
    minClear: 0.3,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0,
  }),
  asset({
    id: "shed",
    family: "residential",
    tags: ["residential", "agricultural"],
    footprint: { w: 1.7, d: 1.25, h: 1.35 },
    collision: { w: 1.7, d: 1.25 },
    material: "wood",
    hp: 26,
    mass: 3.4,
    resistance: 0.75,
    bladeMul: 0.85,
    trackHazard: 0,
    cash: 22,
    destruction: "panel-collapse",
    debris: debris(2, 2, 8, 0.9, 0.9, "panel"),
    variants: 3,
    boxes: [
      box(0, 0, 0, 1.65, 1.2, 1.05, WOOD.t, WOOD.l, WOOD.r),
      box(0, 0, 1.02, 1.78, 1.3, 0.22, 0x6e3a30, 0x4a241e, 0x8a4a40),
      box(0.72, 0, 0.15, 0.08, 0.42, 0.72, DARK.t, DARK.l, DARK.r),
    ],
    zones: ["residential", "agricultural", "yard"],
    roadsideOk: false,
    minClear: 0.55,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0.25,
  }),
  asset({
    id: "hay-bale-square",
    family: "agricultural",
    tags: ["agricultural"],
    footprint: { w: 0.85, d: 0.7, h: 0.7 },
    collision: { w: 0.85, d: 0.7 },
    material: "wood",
    hp: 12,
    mass: 1.6,
    resistance: 0.55,
    bladeMul: 0.95,
    trackHazard: 0,
    cash: 11,
    destruction: "crush",
    debris: debris(1, 1, 6, 0.75, 0.7, "chunk"),
    variants: 2,
    boxes: [box(0, 0, 0, 0.82, 0.66, 0.66, HAY.t, HAY.l, HAY.r)],
    zones: ["agricultural"],
    roadsideOk: false,
    minClear: 0.35,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0.05,
  }),
  asset({
    id: "hay-bale-round",
    family: "agricultural",
    tags: ["agricultural", "rollable"],
    footprint: { w: 0.95, d: 0.95, h: 0.9 },
    collision: { w: 0.95, d: 0.95 },
    material: "wood",
    hp: 14,
    mass: 2.1,
    resistance: 0.5,
    bladeMul: 0.9,
    trackHazard: 0,
    cash: 13,
    destruction: "roll",
    debris: debris(1, 1, 5, 0.85, 0.55, "chunk"),
    variants: 2,
    boxes: [box(0, 0, 0, 0.9, 0.9, 0.88, HAY.t, HAY.l, HAY.r)],
    zones: ["agricultural"],
    roadsideOk: false,
    minClear: 0.4,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0,
  }),
  asset({
    id: "water-trough",
    family: "agricultural",
    tags: ["agricultural"],
    footprint: { w: 1.4, d: 0.48, h: 0.42 },
    collision: { w: 1.4, d: 0.48 },
    material: "metal",
    hp: 16,
    mass: 1.4,
    resistance: 0.45,
    bladeMul: 0.95,
    trackHazard: 0,
    cash: 10,
    destruction: "crush",
    debris: debris(1, 1, 5, 0.65, 0.3, "panel"),
    variants: 1,
    boxes: [box(0, 0, 0, 1.35, 0.44, 0.4, MET.t, MET.l, 0x4a6a88)],
    zones: ["agricultural"],
    roadsideOk: false,
    minClear: 0.35,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0.2,
  }),
  asset({
    id: "tractor",
    family: "agricultural",
    tags: ["agricultural"],
    footprint: { w: 2.05, d: 1.15, h: 1.25 },
    collision: { w: 2.05, d: 1.15 },
    material: "metal",
    hp: 36,
    mass: 5.5,
    resistance: 1.15,
    bladeMul: 0.7,
    trackHazard: 0,
    cash: 32,
    destruction: "crush",
    debris: debris(2, 2, 8, 0.95, 1.4, "panel"),
    variants: 2,
    boxes: [
      box(-0.15, 0, 0.28, 1.55, 0.85, 0.55, GREEN.t, GREEN.l, GREEN.r),
      box(0.55, 0, 0.7, 0.7, 0.72, 0.48, 0x2c4050, 0x1a2830, 0x3a5568),
      box(-0.7, 0.42, 0, 0.55, 0.22, 0.55, DARK.t, DARK.l, DARK.r),
      box(-0.7, -0.42, 0, 0.55, 0.22, 0.55, DARK.t, DARK.l, DARK.r),
      box(0.7, 0.38, 0, 0.38, 0.18, 0.38, DARK.t, DARK.l, DARK.r),
      box(0.7, -0.38, 0, 0.38, 0.18, 0.38, DARK.t, DARK.l, DARK.r),
    ],
    zones: ["agricultural"],
    roadsideOk: false,
    minClear: 0.7,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0.85,
  }),
  asset({
    id: "farm-implement",
    family: "agricultural",
    tags: ["agricultural"],
    footprint: { w: 1.85, d: 0.95, h: 0.85 },
    collision: { w: 1.85, d: 0.95 },
    material: "metal",
    hp: 24,
    mass: 3.6,
    resistance: 1.05,
    bladeMul: 0.75,
    trackHazard: 0,
    cash: 20,
    destruction: "crush",
    debris: debris(1, 2, 6, 0.85, 0.9, "beam"),
    variants: 2,
    boxes: [
      box(0, 0, 0.22, 1.7, 0.7, 0.28, MET.t, MET.l, MET.r),
      box(-0.6, 0.38, 0, 0.35, 0.16, 0.32, DARK.t, DARK.l, DARK.r),
      box(-0.6, -0.38, 0, 0.35, 0.16, 0.32, DARK.t, DARK.l, DARK.r),
      box(0.55, 0, 0.18, 0.16, 0.88, 0.42, 0x6a5410, 0x3a3010, 0x8a6a18),
    ],
    zones: ["agricultural"],
    roadsideOk: false,
    minClear: 0.55,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 1.1,
  }),
  asset({
    id: "grain-bin",
    family: "agricultural",
    tags: ["agricultural", "tall"],
    footprint: { w: 1.35, d: 1.35, h: 2.4 },
    collision: { w: 1.35, d: 1.35 },
    material: "metal",
    hp: 34,
    mass: 4.8,
    resistance: 0.95,
    bladeMul: 0.72,
    trackHazard: 0,
    cash: 28,
    destruction: "panel-collapse",
    debris: debris(2, 2, 8, 0.9, 1.1, "panel"),
    variants: 2,
    boxes: [
      box(0, 0, 0, 1.25, 1.25, 1.9, MET.t, MET.l, MET.r),
      box(0, 0, 1.85, 1.05, 1.05, 0.45, MET.t, MET.l, 0x8b908c),
    ],
    zones: ["agricultural", "industrial"],
    roadsideOk: false,
    minClear: 0.6,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0.4,
  }),
  asset({
    id: "pallet-stack",
    family: "commercial",
    tags: ["commercial"],
    footprint: { w: 0.95, d: 0.85, h: 0.7 },
    collision: { w: 0.95, d: 0.85 },
    material: "wood",
    hp: 12,
    mass: 1.2,
    resistance: 0.4,
    bladeMul: 1.05,
    trackHazard: 0,
    cash: 10,
    destruction: "crush",
    debris: debris(1, 2, 6, 0.7, 0.4, "panel"),
    variants: 2,
    boxes: [
      box(0, 0, 0, 0.9, 0.8, 0.16, WOOD.t, WOOD.l, WOOD.r),
      box(0, 0, 0.16, 0.88, 0.78, 0.16, WOOD.t, WOOD.l, WOOD.r),
      box(0, 0, 0.32, 0.86, 0.76, 0.16, WOOD.t, WOOD.l, WOOD.r),
    ],
    zones: ["commercial", "industrial", "yard"],
    roadsideOk: false,
    minClear: 0.35,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0.15,
  }),
  asset({
    id: "crate-stack",
    family: "commercial",
    tags: ["commercial"],
    footprint: { w: 0.8, d: 0.7, h: 0.85 },
    collision: { w: 0.8, d: 0.7 },
    material: "wood",
    hp: 10,
    mass: 0.9,
    resistance: 0.3,
    bladeMul: 1.15,
    trackHazard: 0,
    cash: 9,
    destruction: "brittle",
    debris: debris(1, 2, 7, 0.6, 0.25, "chunk"),
    variants: 2,
    boxes: [
      box(-0.12, 0, 0, 0.5, 0.48, 0.38, WOOD.t, WOOD.l, WOOD.r),
      box(0.16, 0.04, 0.36, 0.48, 0.46, 0.4, 0xc4bba4, 0x8a8270, 0xa88850),
    ],
    zones: ["commercial", "industrial", "yard"],
    roadsideOk: false,
    minClear: 0.3,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0,
  }),
  asset({
    id: "fuel-pump",
    family: "commercial",
    tags: ["commercial", "explosive"],
    footprint: { w: 0.55, d: 0.45, h: 1.45 },
    collision: { w: 0.55, d: 0.45 },
    material: "metal",
    hp: 18,
    mass: 1.5,
    resistance: 0.5,
    bladeMul: 1,
    trackHazard: 0,
    cash: 24,
    destruction: "explosive",
    debris: debris(1, 2, 10, 0.55, 0.35, "chunk"),
    variants: 2,
    boxes: [
      box(0, 0, 0, 0.5, 0.4, 1.15, PUMP.t, PUMP.l, PUMP.r),
      box(0, 0, 1.12, 0.42, 0.34, 0.22, MET.t, MET.l, MET.r),
    ],
    zones: ["commercial", "frontage"],
    roadsideOk: false,
    minClear: 0.4,
    sparks: false,
    birdGag: false,
    fireball: "pump",
    explodeRadius: 3.2,
    explodeImpulse: 5.4,
    explodeDamage: 20,
    yawResist: 0.2,
  }),
  asset({
    id: "vending",
    family: "commercial",
    tags: ["commercial"],
    footprint: { w: 0.55, d: 0.42, h: 1.25 },
    collision: { w: 0.55, d: 0.42 },
    material: "metal",
    hp: 16,
    mass: 1.3,
    resistance: 0.55,
    bladeMul: 0.95,
    trackHazard: 0,
    cash: 14,
    destruction: "crush",
    debris: debris(1, 1, 6, 0.6, 0.3, "panel"),
    variants: 3,
    boxes: [
      box(0, 0, 0, 0.5, 0.38, 1.2, RED.t, RED.l, RED.r),
      box(0.02, 0, 0.55, 0.36, 0.08, 0.42, 0x2a3a48, 0x1a1410, 0x3e5868),
    ],
    zones: ["commercial", "frontage"],
    roadsideOk: false,
    minClear: 0.3,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0.15,
  }),
  asset({
    id: "hvac",
    family: "commercial",
    tags: ["commercial", "utility"],
    footprint: { w: 0.95, d: 0.8, h: 0.7 },
    collision: { w: 0.95, d: 0.8 },
    material: "metal",
    hp: 18,
    mass: 1.8,
    resistance: 0.6,
    bladeMul: 0.9,
    trackHazard: 0,
    cash: 15,
    destruction: "crush",
    debris: debris(1, 2, 6, 0.7, 0.45, "panel"),
    variants: 1,
    boxes: [
      box(0, 0, 0, 0.9, 0.75, 0.55, MET.t, MET.l, MET.r),
      box(0, 0, 0.52, 0.7, 0.55, 0.12, MET.t, MET.l, 0x8b908c),
    ],
    zones: ["commercial", "industrial", "yard"],
    roadsideOk: false,
    minClear: 0.35,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0.25,
    salvage: "mechanical",
    breakFx: "refrigerant",
  }),
  asset({
    id: "utility-cabinet",
    family: "commercial",
    tags: ["utility", "commercial"],
    footprint: { w: 0.7, d: 0.4, h: 1.05 },
    collision: { w: 0.7, d: 0.4 },
    material: "metal",
    hp: 17,
    mass: 1.2,
    resistance: 0.5,
    bladeMul: 1,
    trackHazard: 0,
    cash: 13,
    destruction: "brittle",
    debris: debris(1, 1, 6, 0.55, 0.25, "panel"),
    variants: 2,
    boxes: [
      box(0, 0, 0, 0.65, 0.36, 1, 0x6a7a48, 0x3a4428, 0x5a6a3a),
      box(0, 0, 0.97, 0.7, 0.4, 0.06, MET.t, MET.l, MET.r),
      box(0, 0.18, 0.16, 0.03, 0.02, 0.8, MET.l, MET.l, MET.l),
      box(0.15, 0.19, 0.56, 0.17, 0.02, 0.19, 0xffe383, 0xeabc48, MET.r),
    ],
    zones: ["commercial", "industrial", "utility", "frontage"],
    roadsideOk: true,
    minClear: 0.3,
    sparks: true,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0.15,
  }),
  asset({
    id: "propane-tank",
    family: "commercial",
    tags: ["commercial", "explosive"],
    footprint: { w: 0.7, d: 0.55, h: 0.85 },
    collision: { w: 0.7, d: 0.55 },
    material: "metal",
    hp: 15,
    mass: 1.4,
    resistance: 0.4,
    bladeMul: 1.05,
    trackHazard: 0,
    cash: 20,
    destruction: "explosive",
    debris: debris(1, 2, 10, 0.5, 0.3, "chunk"),
    variants: 2,
    boxes: [
      box(0, 0, 0, 0.62, 0.48, 0.72, 0xc8c0a8, 0x6a6458, 0xa3a08e),
      box(0, 0, 0.7, 0.18, 0.18, 0.12, MET.t, MET.l, MET.r),
    ],
    zones: ["commercial", "agricultural", "yard"],
    roadsideOk: false,
    minClear: 0.35,
    sparks: false,
    birdGag: false,
    fireball: "propane",
    explodeRadius: 3.5,
    explodeImpulse: 5.8,
    explodeDamage: 24,
    yawResist: 0.1,
  }),
  asset({
    id: "stop-sign",
    family: "roadside",
    tags: ["roadside", "tall"],
    footprint: { w: 0.22, d: 0.22, h: 2.05 },
    collision: { w: 0.22, d: 0.22 },
    material: "metal",
    hp: 9,
    mass: 0.35,
    resistance: 0.18,
    bladeMul: 1.2,
    trackHazard: 0,
    cash: 11,
    destruction: "bend-snap",
    debris: debris(1, 1, 4, 0.4, 0.08, "panel"),
    variants: 1,
    boxes: [
      box(0, 0, 0, 0.1, 0.1, 1.65, MET.t, MET.l, MET.r),
      box(0, 0, 1.55, 0.48, 0.08, 0.48, RED.t, RED.l, RED.r),
    ],
    zones: ["roadside", "frontage"],
    roadsideOk: true,
    minClear: 0.25,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0,
  }),
  asset({
    id: "fire-hydrant",
    family: "roadside",
    tags: ["roadside", "utility"],
    footprint: { w: 0.32, d: 0.32, h: 0.72 },
    collision: { w: 0.32, d: 0.32 },
    material: "metal",
    hp: 20,
    mass: 1.6,
    resistance: 0.9,
    bladeMul: 0.8,
    trackHazard: 0,
    cash: 12,
    destruction: "crush",
    debris: debris(1, 1, 5, 0.45, 0.35, "chunk"),
    variants: 1,
    boxes: [
      box(0, 0, 0, 0.28, 0.28, 0.68, RED.t, RED.l, RED.r),
      box(0, 0, 0.42, 0.42, 0.17, 0.16, RED.t, RED.l, RED.r),
      box(0, 0, 0.58, 0.32, 0.32, 0.07, 0xffd263, 0xb9622d, 0xe59735),
      box(0, 0, 0.67, 0.14, 0.14, 0.06, MET.t, MET.l, MET.r),
    ],
    zones: ["roadside", "commercial", "residential"],
    roadsideOk: true,
    minClear: 0.25,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0.3,
  }),
  asset({
    id: "power-pole",
    family: "roadside",
    tags: ["roadside", "tall", "utility"],
    footprint: { w: 0.32, d: 0.32, h: 3.2 },
    collision: { w: 0.32, d: 0.32 },
    material: "wood",
    hp: 18,
    mass: 1.8,
    resistance: 0.55,
    bladeMul: 0.85,
    trackHazard: 0.55,
    cash: 14,
    destruction: "bend-snap",
    debris: debris(1, 2, 6, 0.7, 0.4, "beam"),
    variants: 1,
    boxes: [
      box(0, 0, 0, 0.26, 0.26, 3.05, TRUNK.t, TRUNK.l, TRUNK.r),
      box(0, 0, 2.85, 1.15, 0.1, 0.1, WOOD.t, WOOD.l, WOOD.r),
    ],
    zones: ["roadside"],
    roadsideOk: true,
    minClear: 0.35,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0,
  }),
  asset({
    id: "transformer",
    family: "roadside",
    tags: ["roadside", "utility"],
    footprint: { w: 0.55, d: 0.45, h: 0.85 },
    collision: { w: 0.55, d: 0.45 },
    material: "metal",
    hp: 16,
    mass: 1.5,
    resistance: 0.6,
    bladeMul: 0.95,
    trackHazard: 0,
    cash: 16,
    destruction: "brittle",
    debris: debris(1, 1, 7, 0.55, 0.3, "chunk"),
    variants: 1,
    boxes: [box(0, 0, 0, 0.5, 0.4, 0.8, 0x6a7a38, 0x3a4420, 0x5a6a30)],
    zones: ["roadside", "utility", "industrial"],
    roadsideOk: true,
    minClear: 0.3,
    sparks: true,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0.2,
    salvage: "copper",
    breakFx: "arc",
    blackout: BLACKOUT.radius,
  }),
  asset({
    id: "guardrail",
    family: "roadside",
    tags: ["roadside"],
    footprint: { w: 1.7, d: 0.18, h: 0.55 },
    collision: { w: 1.7, d: 0.18 },
    material: "metal",
    hp: 14,
    mass: 0.8,
    resistance: 0.4,
    bladeMul: 1,
    trackHazard: 0,
    cash: 8,
    destruction: "bend-snap",
    debris: debris(1, 1, 4, 0.7, 0.2, "beam"),
    variants: 1,
    boxes: [box(0, 0, 0.18, 1.65, 0.12, 0.28, MET.t, MET.l, MET.r)],
    zones: ["roadside"],
    roadsideOk: true,
    minClear: 0.2,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0.05,
  }),
  asset({
    id: "traffic-barrel",
    family: "roadside",
    tags: ["roadside", "rollable"],
    footprint: { w: 0.42, d: 0.42, h: 0.7 },
    collision: { w: 0.42, d: 0.42 },
    material: "metal",
    hp: 8,
    mass: 0.35,
    resistance: 0.12,
    bladeMul: 1.3,
    trackHazard: 0,
    cash: 7,
    destruction: "roll",
    debris: debris(1, 1, 5, 0.5, 0.1, "chunk"),
    variants: 2,
    boxes: [box(0, 0, 0, 0.38, 0.38, 0.66, BARREL.t, BARREL.l, BARREL.r)],
    zones: ["roadside", "frontage", "commercial"],
    roadsideOk: true,
    minClear: 0.25,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0,
  }),
  asset({
    id: "monorail-pylon",
    family: "roadside",
    tags: ["roadside", "tall"],
    footprint: { w: 0.7, d: 0.55, h: 3.6 },
    collision: { w: 0.7, d: 0.55 },
    material: "concrete",
    hp: 70,
    mass: 9,
    resistance: 0.95,
    bladeMul: 1,
    trackHazard: 0.2,
    cash: 80,
    destruction: "topple",
    debris: debris(2, 4, 12, 0.5, 1.4, "beam"),
    variants: 1,
    boxes: [
      box(0, 0, 0, 0.9, 0.7, 0.3, CONCRETE.t, CONCRETE.l, CONCRETE.r),
      box(0, 0, 0.3, 0.55, 0.45, 2.75, CONCRETE.t, CONCRETE.l, CONCRETE.r),
      box(0, 0, 3.05, 0.45, 1.1, 0.55, CONCRETE.t, CONCRETE.l, CONCRETE.r),
    ],
    zones: ["roadside"],
    roadsideOk: true,
    minClear: 0.6,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 1,
  }),
  asset({
    id: "bridge-pier",
    family: "roadside",
    tags: ["roadside"],
    footprint: { w: 0.8, d: 0.8, h: 1.5 },
    collision: { w: 0.8, d: 0.8 },
    material: "concrete",
    hp: 90,
    mass: 10,
    resistance: 0.95,
    bladeMul: 1,
    trackHazard: 0.2,
    cash: 60,
    destruction: "topple",
    debris: debris(2, 4, 12, 0.5, 1.2, "beam"),
    variants: 1,
    boxes: [
      box(0, 0, 0, 0.95, 0.95, 0.25, CONCRETE.t, CONCRETE.l, CONCRETE.r),
      box(0, 0, 0.25, 0.7, 0.7, 0.95, CONCRETE.t, CONCRETE.l, CONCRETE.r),
      box(0, 0, 1.2, 0.9, 0.9, 0.3, CONCRETE.t, CONCRETE.l, CONCRETE.r),
    ],
    zones: ["roadside"],
    roadsideOk: true,
    minClear: 0.6,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 1,
  }),
  asset({
    id: "billboard",
    family: "roadside",
    tags: ["roadside", "commercial", "tall"],
    footprint: { w: 2.4, d: 0.35, h: 2.6 },
    collision: { w: 2.4, d: 0.35 },
    material: "metal",
    hp: 22,
    mass: 2.8,
    resistance: 0.55,
    bladeMul: 0.9,
    trackHazard: 0,
    cash: 26,
    destruction: "panel-collapse",
    debris: debris(2, 1, 7, 1.1, 0.7, "panel"),
    variants: 3,
    boxes: [
      box(-0.85, 0, 0, 0.16, 0.16, 2.05, MET.t, MET.l, MET.r),
      box(0.85, 0, 0, 0.16, 0.16, 2.05, MET.t, MET.l, MET.r),
      box(0, 0, 1.85, 2.3, 0.12, 0.7, SIGN.t, 0x3a5a38, 0x4a74a4),
    ],
    zones: ["roadside", "commercial"],
    roadsideOk: true,
    minClear: 0.6,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0.2,
  }),
  asset({
    id: "shrub",
    family: "vegetation",
    tags: ["vegetation", "residential"],
    footprint: { w: 0.7, d: 0.7, h: 0.65 },
    collision: { w: 0.55, d: 0.55 },
    material: "wood",
    hp: 6,
    mass: 0.25,
    resistance: 0.1,
    bladeMul: 1.35,
    trackHazard: 0,
    cash: 5,
    destruction: "crush",
    debris: debris(0, 1, 6, 0.4, 0.12, "chunk"),
    variants: 3,
    boxes: [box(0, 0, 0, 0.62, 0.62, 0.58, FOL.t, FOL.l, FOL.r)],
    zones: ["residential", "yard", "agricultural"],
    roadsideOk: false,
    minClear: 0.25,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0,
  }),
  asset({
    id: "sapling",
    family: "vegetation",
    tags: ["vegetation", "tall"],
    footprint: { w: 0.45, d: 0.45, h: 1.55 },
    collision: { w: 0.28, d: 0.28 },
    material: "wood",
    hp: 8,
    mass: 0.3,
    resistance: 0.15,
    bladeMul: 1.2,
    trackHazard: 0,
    cash: 6,
    destruction: "bend-snap",
    debris: debris(1, 1, 5, 0.45, 0.1, "beam"),
    variants: 2,
    boxes: [
      box(0, 0, 0, 0.14, 0.14, 0.95, TRUNK.t, TRUNK.l, TRUNK.r),
      box(0, 0, 0.75, 0.5, 0.5, 0.7, FOL.t, FOL.l, FOL.r),
    ],
    zones: ["residential", "yard", "agricultural"],
    roadsideOk: false,
    minClear: 0.3,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0,
  }),
  asset({
    id: "mature-tree",
    family: "vegetation",
    tags: ["vegetation", "tall"],
    footprint: { w: 1.15, d: 1.15, h: 2.9 },
    collision: { w: 0.45, d: 0.45 },
    material: "wood",
    hp: 28,
    mass: 3.8,
    resistance: 0.7,
    bladeMul: 0.8,
    trackHazard: 0,
    cash: 18,
    destruction: "topple",
    debris: debris(1, 2, 8, 1.15, 0.8, "beam"),
    variants: 3,
    boxes: [
      box(0, 0, 0, 0.38, 0.38, 1.55, TRUNK.t, TRUNK.l, TRUNK.r),
      box(0, 0, 1.35, 1.16, 1.12, 0.92, FOL.t, FOL.l, FOL.r),
      box(-0.22, 0.16, 2.04, 0.78, 0.72, 0.66, OAK_CROWN.t, FOL.l, FOL.r),
      box(0.41, -0.14, 1.86, 0.66, 0.8, 0.58, FOL.t, FOL.l, FOL.r),
    ],
    zones: ["residential", "yard", "agricultural"],
    roadsideOk: false,
    minClear: 0.55,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0.15,
  }),
  asset({
    id: "oak",
    family: "vegetation",
    tags: ["vegetation", "tall"],
    footprint: { w: 1.25, d: 1.2, h: 3.05 },
    collision: { w: 0.48, d: 0.48 },
    material: "wood",
    hp: 30,
    mass: 4.1,
    resistance: 0.72,
    bladeMul: 0.78,
    trackHazard: 0,
    cash: 20,
    destruction: "topple",
    debris: debris(1, 2, 8, 1.2, 0.85, "beam"),
    variants: 3,
    boxes: [
      box(0, 0, 0, 0.42, 0.42, 1.5, OAK_TRUNK.t, OAK_TRUNK.l, OAK_TRUNK.r),
      box(0, 0, 1.2, 1.5, 1.35, 1.2, OAK_FOL.t, OAK_FOL.l, OAK_FOL.r),
      box(0.12, 0.08, 2.0, 0.9, 0.82, 0.75, OAK_CROWN.t, OAK_CROWN.l, OAK_CROWN.r),
      box(-0.54, 0.36, 1.78, 0.68, 0.81, 0.76, OAK_FOL.t, OAK_FOL.l, OAK_FOL.r),
      box(0.34, -0.24, 2.52, 0.63, 0.64, 0.49, OAK_CROWN.t, OAK_CROWN.l, OAK_CROWN.r),
    ],
    zones: ["residential", "yard", "agricultural"],
    roadsideOk: false,
    minClear: 0.55,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0.16,
  }),
  asset({
    id: "pine",
    family: "vegetation",
    tags: ["vegetation", "tall"],
    footprint: { w: 1.05, d: 1.05, h: 3.25 },
    collision: { w: 0.4, d: 0.4 },
    material: "wood",
    hp: 26,
    mass: 3.4,
    resistance: 0.68,
    bladeMul: 0.82,
    trackHazard: 0,
    cash: 17,
    destruction: "topple",
    debris: debris(1, 2, 7, 1.05, 0.7, "beam"),
    variants: 3,
    boxes: [
      box(0, 0, 0, 0.32, 0.32, 1.85, PINE_TRUNK.t, PINE_TRUNK.l, PINE_TRUNK.r),
      box(0, 0, 0.9, 1.42, 1.42, 0.95, PINE_FOL.t, PINE_FOL.l, PINE_FOL.r),
      box(0, 0, 1.55, 1.02, 1.02, 0.78, PINE_NEEDLE.t, PINE_NEEDLE.l, PINE_NEEDLE.r),
      box(0, 0, 2.15, 0.62, 0.62, 0.88, PINE_FOL.t, PINE_FOL.l, PINE_FOL.r),
    ],
    zones: ["residential", "yard", "agricultural"],
    roadsideOk: false,
    minClear: 0.5,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0.14,
  }),
  asset({
    id: "oak-sapling",
    family: "vegetation",
    tags: ["vegetation", "tall"],
    footprint: { w: 0.5, d: 0.5, h: 1.65 },
    collision: { w: 0.28, d: 0.28 },
    material: "wood",
    hp: 9,
    mass: 0.32,
    resistance: 0.16,
    bladeMul: 1.18,
    trackHazard: 0,
    cash: 6,
    destruction: "bend-snap",
    debris: debris(1, 1, 5, 0.48, 0.1, "beam"),
    variants: 2,
    boxes: [
      box(0, 0, 0, 0.14, 0.14, 0.95, OAK_TRUNK.t, OAK_TRUNK.l, OAK_TRUNK.r),
      box(0, 0, 0.78, 0.58, 0.52, 0.72, OAK_FOL.t, OAK_FOL.l, OAK_FOL.r),
    ],
    zones: ["residential", "yard", "agricultural"],
    roadsideOk: false,
    minClear: 0.3,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0,
  }),
  asset({
    id: "pine-sapling",
    family: "vegetation",
    tags: ["vegetation", "tall"],
    footprint: { w: 0.42, d: 0.42, h: 1.75 },
    collision: { w: 0.24, d: 0.24 },
    material: "wood",
    hp: 8,
    mass: 0.28,
    resistance: 0.14,
    bladeMul: 1.22,
    trackHazard: 0,
    cash: 6,
    destruction: "bend-snap",
    debris: debris(1, 1, 5, 0.42, 0.09, "beam"),
    variants: 2,
    boxes: [
      box(0, 0, 0, 0.12, 0.12, 1.05, PINE_TRUNK.t, PINE_TRUNK.l, PINE_TRUNK.r),
      box(0, 0, 0.7, 0.48, 0.48, 0.5, PINE_FOL.t, PINE_FOL.l, PINE_FOL.r),
      box(0, 0, 1.1, 0.3, 0.3, 0.48, PINE_NEEDLE.t, PINE_NEEDLE.l, PINE_NEEDLE.r),
    ],
    zones: ["residential", "yard", "agricultural"],
    roadsideOk: false,
    minClear: 0.28,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0,
  }),
  asset({
    id: "oak-shrub",
    family: "vegetation",
    tags: ["vegetation", "residential"],
    footprint: { w: 0.82, d: 0.78, h: 0.72 },
    collision: { w: 0.62, d: 0.58 },
    material: "wood",
    hp: 7,
    mass: 0.28,
    resistance: 0.12,
    bladeMul: 1.32,
    trackHazard: 0,
    cash: 5,
    destruction: "crush",
    debris: debris(0, 1, 6, 0.42, 0.13, "chunk"),
    variants: 3,
    boxes: [
      box(0, 0, 0, 0.72, 0.68, 0.52, OAK_FOL.t, OAK_FOL.l, OAK_FOL.r),
      box(0.12, -0.08, 0.28, 0.42, 0.38, 0.38, OAK_CROWN.t, OAK_CROWN.l, OAK_CROWN.r),
    ],
    zones: ["residential", "yard", "agricultural"],
    roadsideOk: false,
    minClear: 0.25,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0,
  }),
  aridPlant("saguaro-cactus", 0.7, 2.6, 22, 2.6, 18, "topple", [
    box(0, 0, 0, 0.34, 0.34, 2.5, CACTUS.t, CACTUS.l, CACTUS.r),
    box(0.3, 0, 0.9, 0.3, 0.22, 0.2, CACTUS.t, CACTUS.l, CACTUS.r),
    box(0.4, 0, 1.0, 0.2, 0.2, 0.8, CACTUS.t, CACTUS.l, CACTUS.r),
    box(-0.3, 0, 1.3, 0.3, 0.22, 0.2, CACTUS.t, CACTUS.l, CACTUS.r),
    box(-0.4, 0, 1.4, 0.2, 0.2, 0.6, CACTUS.t, CACTUS.l, CACTUS.r),
  ]),
  aridPlant("yucca-scrub", 0.8, 0.7, 6, 0.24, 5, "crush", [
    box(0, 0, 0, 0.7, 0.66, 0.34, YUCCA.t, YUCCA.l, YUCCA.r),
    box(0.06, -0.04, 0.3, 0.3, 0.3, 0.4, CACTUS.t, CACTUS.l, CACTUS.r),
  ]),
  aridPlant("desert-palm", 1.2, 3.4, 26, 3.2, 20, "topple", [
    box(0, 0, 0, 0.3, 0.3, 2.9, OAK_TRUNK.t, OAK_TRUNK.l, OAK_TRUNK.r),
    box(0, 0, 2.8, 1.5, 0.4, 0.22, CACTUS.t, CACTUS.l, CACTUS.r),
    box(0, 0, 2.86, 0.4, 1.5, 0.22, YUCCA.t, CACTUS.l, CACTUS.r),
    box(0, 0, 3.0, 0.5, 0.5, 0.3, CACTUS.t, CACTUS.l, CACTUS.r),
  ]),
  asset({
    id: "pine-shrub",
    family: "vegetation",
    tags: ["vegetation", "residential"],
    footprint: { w: 0.7, d: 0.7, h: 0.85 },
    collision: { w: 0.5, d: 0.5 },
    material: "wood",
    hp: 7,
    mass: 0.26,
    resistance: 0.12,
    bladeMul: 1.3,
    trackHazard: 0,
    cash: 5,
    destruction: "crush",
    debris: debris(0, 1, 6, 0.38, 0.12, "chunk"),
    variants: 3,
    boxes: [
      box(0, 0, 0, 0.62, 0.62, 0.42, PINE_FOL.t, PINE_FOL.l, PINE_FOL.r),
      box(0, 0, 0.32, 0.4, 0.4, 0.42, PINE_NEEDLE.t, PINE_NEEDLE.l, PINE_NEEDLE.r),
    ],
    zones: ["residential", "yard", "agricultural"],
    roadsideOk: false,
    minClear: 0.24,
    sparks: false,
    birdGag: false,
    explodeRadius: 0,
    explodeImpulse: 0,
    explodeDamage: 0,
    yawResist: 0,
  }),
  ...LANDSCAPE_ASSETS,
  ...ISLAND_ASSETS,
  ...AUTHORITY_ASSETS,
  switchyardBay(),
];

const BY_ID = new Map(ASSET_CATALOG.map((a) => [a.id, a]));

export const ASSET_IDS = ASSET_CATALOG.map((a) => a.id);

/** Local packages can register a derived prop without overwriting a stock definition. */
export function registerDraftProp(def: AssetDef) {
  if (ASSET_CATALOG.some(a=>a.id===def.id)) throw Error('Choose a unique prop id');
  BY_ID.set(def.id,def);
}

export function getAsset(id: string): AssetDef {
  const found = BY_ID.get(id);
  if (!found) throw new Error(`Unknown asset ${id}`);
  return found;
}

export function assetsByFamily(family: AssetFamily): AssetDef[] {
  return ASSET_CATALOG.filter((a) => a.family === family);
}

export interface CatalogIssue {
  code: string;
  detail: string;
}

/** Per-asset authoring rules, reported in this order after the duplicate-id check. */
const ASSET_RULES: readonly { code: string; broken: (d: AssetDef) => boolean; detail: (d: AssetDef) => string }[] = [
  { code: "id", broken: d => !d.id.trim(), detail: () => "empty asset id" },
  { code: "footprint", broken: d => d.footprint.w <= 0 || d.footprint.d <= 0 || d.footprint.h <= 0, detail: d => `${d.id} has a non-positive footprint` },
  { code: "stats", broken: d => d.hp <= 0 || d.mass <= 0, detail: d => `${d.id} needs positive hp and mass` },
  { code: "variant", broken: d => d.variants < 1, detail: d => `${d.id} needs at least one variant` },
  { code: "zone", broken: d => d.zones.length === 0, detail: d => `${d.id} has no compatible zones` },
  { code: "cash", broken: d => d.cash < 0, detail: d => `${d.id} cash is negative` },
  { code: "explode", broken: d => d.destruction === "explosive" && d.explodeRadius <= 0, detail: d => `${d.id} explosive profile missing radius` },
];

export function validateCatalog(defs: readonly AssetDef[] = ASSET_CATALOG): { ok: boolean; issues: CatalogIssue[] } {
  const issues: CatalogIssue[] = [];
  const seen = new Set<string>();
  for (const d of defs) {
    if (seen.has(d.id)) issues.push({ code: "dup", detail: `duplicate id ${d.id}` });
    seen.add(d.id);
    for (const rule of ASSET_RULES) if (rule.broken(d)) issues.push({ code: rule.code, detail: rule.detail(d) });
  }
  return { ok: issues.length === 0, issues };
}

let propSeq = 1;

export function resetPropIds(): void {
  propSeq = 1;
}

export function spawnAsset(
  assetId: string,
  x: number,
  y: number,
  heading = 0,
  variant = 0,
  size?: { w: number; d: number },
): Prop {
  return spawnAssetDefinition(getAsset(assetId), x, y, heading, variant, size);
}

export function spawnAssetDefinition(def: AssetDef, x: number, y: number, heading = 0, variant = 0, size?: { w: number; d: number }): Prop {
  const w = size?.w ?? def.footprint.w;
  const d = size?.d ?? def.footprint.d;
  return {
    id: propSeq++,
    lotId: null,
    assetId: def.id,
    kind: def.id,
    variant: ((variant % def.variants) + def.variants) % def.variants,
    x,
    y,
    w,
    d,
    hp: def.hp,
    maxHp: def.hp,
    heading,
    elev: 0,
    broken: false,
    material: def.material,
    pose: emptyPose(),
    vx: 0,
    vy: 0,
    omega: 0,
  };
}
