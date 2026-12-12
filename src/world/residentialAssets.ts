import { CAMPAIGN_LEVEL_IDS } from "../game/campaign";
import type { AssetDef, RenderBox } from "./catalog";

const levels = Object.fromEntries(CAMPAIGN_LEVEL_IDS.map(id => [id, 1]));

/** Simple local-space casters. The painted mesh (slats, water, lettering, etc.)
 * is deliberately more detailed than either the shadow or the collision body. */
function block(len: number, wid: number, h: number, z = 0, along = 0, across = 0): RenderBox {
  return { len, wid, h, z, along, across, top: 0xa89674, left: 0x634c37, right: 0x806649 };
}

function item<I extends string>(id: I, w: number, d: number, h: number, hp: number, mass: number,
  material: AssetDef["material"], destruction: AssetDef["destruction"], variants = 1,
  boxes = [block(w, d, h)]): AssetDef & { id: I } {
  const panel = destruction === "panel-collapse";
  const pole = destruction === "bend-snap" || destruction === "topple";
  return {
    id, family: "residential", tags: h > 1.3 ? ["residential", "tall"] : ["residential"],
    zones: ["residential", "yard"], campaign: { levels }, roadsideOk: false,
    footprint: { w, d, h }, collision: { w, d }, variants, boxes,
    material, hp, mass, destruction, cash: 0, trackHazard: 0,
    resistance: Math.min(.8, .07 + mass * .2), yawResist: panel ? .38 : .08,
    bladeMul: mass < .6 ? 1.25 : 1, minClear: Math.min(.45, .1 + mass * .1),
    debris: {
      shape: panel ? "panel" : pole ? "beam" : "chunk", remnantScale: pole ? .7 : .53,
      remnants: mass >= .35 ? 1 : 0, fragments: mass >= 2 ? 2 : 1,
      pileMass: destruction === "crush" ? mass * .22 : 0, particles: mass >= 1 ? 6 : 3,
    },
    sparks: id === "smoker" || id === "boat-trailer", birdGag: false,
    explodeRadius: 0, explodeImpulse: 0, explodeDamage: 0,
  };
}

/** Cedar, dark stain, sun-faded wood and a white vinyl finish. */
export const privacyFinishes = [0xc99863, 0xaa6742, 0xd7ad7d, 0xe9e8dd];

/** Sizes in the unrotated parcel frame. The long edge of a run is X. */
export const RESIDENTIAL_ASSETS = [
  item("foundation-bed", 2.4, .76, .65, 4, .34, "wood", "crush", 9),
  item("rain-barrel", .66, .7, .87, 7, .48, "wood", "crush"),
  item("garden-bench", 1.48, .58, .94, 10, .72, "wood", "crush", 3),
  item("condenser", .82, .72, .75, 15, .88, "metal", "crush"),
  item("yard-sale", 1.92, .82, 1.4, 7, .62, "wood", "crush", 3, [block(1.9, .82, .14, .67)]),
  item("model-town", 1.92, 1.42, 1.5, 6, .56, "wood", "crush", 1, [block(1.9, 1.42, .14, .67)]),
  item("yard-pool", 3.5, 3.5, 1.02, 20, 1.8, "metal", "panel-collapse", 4, [block(2.7, 2.7, 1.02)]),
  item("paddling-pool", 1.55, 1.55, .4, 5, .16, "wood", "crush"),
  item("hot-tub", 1.9, 1.9, .76, 23, 2, "wood", "panel-collapse"),
  item("trampoline", 2.65, 2.65, .73, 14, 1, "metal", "bend-snap", 1, [block(2.32, 2.32, .14, .59)]),
  item("playhouse", 1.5, 1.25, 1.45, 13, .9, "wood", "panel-collapse", 3),
  item("sandbox", 1.45, 1.15, .25, 8, .5, "wood", "crush"),
  item("hoop", 1.1, .72, 2.5, 13, .66, "metal", "bend-snap", 1,
    [block(.11, .11, 2.1, 0, 0, -.22), block(1.1, .08, .68, 1.82)]),
  item("goal", 1.55, .7, 1, 10, .5, "metal", "bend-snap", 1,
    [block(1.55, .06, .06, .94, 0, .3), ...[-.74, .74].map(a => block(.06, .06, .96, 0, a, .3))]),
  item("bicycle", 1.1, .39, .68, 7, .29, "metal", "bend-snap", 3,
    [block(1.08, .084, .4), block(.51, .093, .14, .4), block(.07, .37, .065, .61, .19)]),
  item("patio-table", 1.55, 1.55, 1.94, 10, .61, "metal", "bend-snap", 3,
    [block(.07, .07, 1.85), block(.92, .92, .08, .57), block(1.4, 1.4, .22, 1.72)]),
  item("patio-chair", .58, .6, .87, 6, .22, "wood", "crush", 3,
    [block(.58, .6, .12, .3), block(.58, .06, .5, .37, 0, -.26)]),
  item("lounger", 1.55, .64, .72, 7, .34, "wood", "crush", 3,
    [block(1.55, .64, .15, .18), block(.34, .64, .4, .32, -.57)]),
  item("grill", .95, .55, .96, 12, .75, "metal", "topple", 3, [block(.88, .52, .51, .4)]),
  item("smoker", .75, .75, 1.32, 16, 1.16, "metal", "topple"),
  item("fire-pit", 1.1, 1.1, .32, 19, 1.3, "brick", "brittle"),
  item("pergola", 2.85, 2.25, 2.25, 22, 2.5, "wood", "panel-collapse", 3, [
    ...[-1.24, 1.24].flatMap(a => [-.96, .96].map(b => block(.12, .12, 2.1, 0, a, b))),
    ...[-1.2, -.6, 0, .6, 1.2].map(a => block(.19, 2.25, .14, 2.11, a)),
  ]),
  item("garden-shed", 2.35, 1.8, 2.05, 27, 3.3, "wood", "panel-collapse", 3,
    [block(2.18, 1.7, 1.55), block(1.1, 1.8, .5, 1.55)]),
  item("greenhouse", 2.3, 1.6, 1.98, 14, 1.7, "glass", "brittle", 1, [
    block(2.26, 1.54, .26), ...[-1, 0, 1].map(a => block(.09, 1.55, 1.75, 0, a)),
  ]),
  item("raised-bed", 1.75, .87, .58, 10, .62, "wood", "crush", 3),
  item("flower-border", 1.45, .46, .39, 4, .15, "wood", "crush", 3),
  item("birdbath", .62, .62, .83, 10, .62, "concrete", "brittle", 1,
    [block(.16, .16, .72), block(.57, .57, .12, .71)]),
  item("planter", .46, .46, .61, 5, .16, "brick", "brittle", 3),
  item("topiary", .62, .62, 1.18, 8, .38, "wood", "crush"),
  item("flamingo", .42, .3, .9, 3, .08, "metal", "bend-snap", 1, [block(.38, .2, .35, .43)]),
  item("gnome", .3, .3, .63, 4, .13, "brick", "brittle", 3),
  item("yard-sign", 1.4, .16, 1.47, 6, .25, "wood", "topple", 10,
    [block(1.4, .08, 1.11, .36), block(.1, .12, .36)]),
  item("tool-chest", .85, .5, .9, 15, .84, "metal", "topple", 3),
  item("tires", .65, .65, .78, 9, .54, "metal", "roll"),
  item("workbench", 1.4, .62, .89, 14, .86, "wood", "crush"),
  item("boat-trailer", 3.75, 1.45, 1.18, 24, 2.64, "metal", "panel-collapse", 3,
    [block(3.08, 1.26, .68, .38, -.19), block(.88, .11, .09, .19, 1.42)]),
  item("kayak-rack", 2.65, .94, 1.2, 14, .96, "wood", "panel-collapse", 3),
  item("cooler", .62, .42, .42, 6, .18, "metal", "crush", 3),
  item("lumber", 1.9, .62, .51, 13, 1.2, "wood", "crush"),
  item("ladder", 1.85, .44, .1, 7, .23, "metal", "bend-snap"),
  item("boxes", .9, .74, .87, 4, .14, "wood", "crush"),
  item("sofa", 1.56, .68, .83, 10, .73, "wood", "crush", 3),
  item("wheelbarrow", 1.1, .54, .62, 8, .36, "metal", "topple", 3),
  item("recycling-bin", .5, .5, .87, 6, .21, "metal", "topple", 3),
  item("hedge", 1.65, .56, .85, 7, .38, "wood", "crush", 3),
  item("chain-fence", 2.4, .15, 1.27, 10, .64, "metal", "panel-collapse", 3),
  item("privacy-fence", 2.4, .18, 1.43, 13, .82, "wood", "panel-collapse", 4),
  item("picket-fence", 2.4, .18, .94, 8, .47, "wood", "panel-collapse", 3),
  item("rail-fence", 2.4, .18, 1.03, 9, .63, "wood", "panel-collapse", 3),
  item("stone-wall", 2.4, .28, .8, 25, 2.32, "concrete", "brittle", 3),
  item("weathered-fence", 2.4, .18, 1.3, 8, .55, "wood", "panel-collapse", 3),
] as const;

export type ResidentialId = (typeof RESIDENTIAL_ASSETS)[number]["id"];
