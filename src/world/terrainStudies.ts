import { Rng } from "../game/rng";
import { clamp } from "../game/math";
import { spawnAsset } from "./catalog";
import type { CityPlan, CityPlanStreet, PlanPoint } from "./cityPlan";
import { surfaceAt } from "./terrain";
import { gradeTown, smooth } from "./grading";
import { Grade, gradient, heightAt } from "./elevation";
import type { RegionalPlacement } from "./regionalPlacement";
import { pointOnRoad } from "./roads";
import type { Town } from "./town";
import type { ClimateId } from "./climate";
import type { BiomeId } from "./biomes";

const side = 144;
const whole: PlanPoint[] = [[0, 0], [side, 0], [side, side], [0, side]];
const street = (axis: "x" | "y", at: number, from = 0, to = side, offsets?: number[]): CityPlanStreet =>
  ({ axis, at, from, to, offsets, roadClass: offsets ? "rural" : "residential" });
const pin = (buildingId: string, label: string, x: number, y: number) => ({ buildingId, label, x, y });
const common = { width: side, depth: side, land: [whole], block: { w: 32, d: 30 },
  timeLimit: 240, dollarTarget: 4600, cores: [{ x: 80, y: 80, r: 40 }], parks: [] };
const coast = (x: number) => 89 + 4 * Math.sin(x * .108) + 2 * Math.sin(x * .31);
const shore: PlanPoint[] = Array.from({ length: side + 1 }, (_, x) => [x, Math.round(coast(x))]);

interface Study {
  biomeId: BiomeId;
  climateId: ClimateId;
  start: [number, number, number];
  plan: CityPlan;
  trail?: [number, number][];
  road: (x: number, y: number) => number;
  shape: (x: number, y: number, phase: number) => number;
}

const { sin, cos, exp, abs } = Math;
const bell = (t: number) => exp(-t * t);
// Flatten the junction and gradually join the grades on either approach.
const climb = (u: number, span: number, gain: number) =>
  gain * Math.sign(u) * smooth((abs(u) - 2) / span);
const farmRoad = (x: number, y: number) => 3 + 1.15 * cos((x - 75) / 16) + .95 * cos((y - 72) / 17);
const valleyRoad = (x: number, y: number) => 4 + climb(72 - y, 64, 3.8) + climb(71 - x, 58, 2.8);
const urbanRoad = (x: number, y: number) => 10 + climb(72 - y, 51, 4.67) + climb(72 - x, 59, 4.4);
const coastRoad = (x: number, y: number) => 10.5 + 1.2 * sin(x / 18) + .047 * (64 - y);
const leeRoad = (x: number, y: number) => 5.6 + climb(88 - y, 85, 6.5) + climb(77 - x, 68, 3.1);

export const studies: Record<string, Study> = {
  farmland: {
    biomeId: "agricultural-plain", climateId: "temperate", start: [43, 72, 0],
    plan: { ...common, id: "prairie", name: "Clover Run", fillCount: 6,
      streets: [street("x", 72), street("y", 75)],
      landmarks: [pin("farmhouse-rear-wing", "Bell Farm", 62, 57), pin("gable-barn", "Dairy Barn", 49, 56)],
      farms: [[6, 13], [30, 13], [54, 13], [6, 34], [30, 34], [54, 34], [83, 34], [22, 53],
        [6, 79], [30, 79], [54, 79], [83, 79], [109, 79], [30, 105], [54, 105]].map(([x, y], i) =>
        ({ name: "Section " + (i + 1), x, y, w: 20, d: 17, crop: i % 2 ? "wheat" : "corn" })),
      parks: [{ name: "Lower field", x: 22, y: 97, w: 50, d: 7 }] },
    road: farmRoad,
    shape: (x, y, p) => farmRoad(x, y) + .7 * sin(x / 9 + y / 24 + p) -
      1.5 * bell((y - 99 - 5 * sin(x / 9)) / 5),
  },
  valley: {
    biomeId: "mixed-woodland", climateId: "pacific-maritime", start: [71, 89, -Math.PI / 2],
    plan: { ...common, id: "granite", name: "Granite Narrows", fillCount: 5,
      streets: [street("y", 71, 0, 72, [10, -3, -7]), street("y", 71, 72), street("x", 72, 55, 89), street("x", 112, 50, 101)],
      parks: [{ name: "Pass", x: 0, y: 0, w: 144, d: 59 }],
      landmarks: [pin("cottage", "Trail Lodge", 60, 64)] },
    road: valleyRoad,
    shape: (x, y, p) => {
      const line = 71 + 5 * sin(y * .105 + p) + 3 * cos(y / 23);
      const across = abs(x - line);
      const spine = 41 + 6 * sin(y / 17 + p) + 2.1 * sin(x / 9);
      const erosion = 1.6 * abs(sin(y * .19 + x * .11)) + 1.1 * sin(x * .33 - y * .14 + p);
      return valleyRoad(x, y) + smooth((across - 12) / 30) * (12 + erosion +
        (15 + 5 * sin(y / 9 + x * .07)) * bell((across - spine) / 13)) + .7 * sin((y + x) / 7);
    },
  },
  urban: {
    biomeId: "temperate-broadleaf", climateId: "pacific-maritime", start: [72, 100, -Math.PI / 2],
    plan: { ...common, id: "steps", name: "Summit Terrace", fillCount: 34,
      streets: [street("x", 42, 32, 112), street("x", 72), street("x", 102, 32, 112),
        street("y", 42, 42, 102), street("y", 72), street("y", 102, 42, 102)],
      landmarks: [pin("rowhouse-unit", "Summit Row", 61, 61),
        pin("rowhouse-unit", "Juniper Place", 55, 61), pin("rowhouse-unit", "Ivy Steps", 49, 61),
        pin("campus-office", "West Exchange", 56, 49), pin("corner-taproom", "Switchback", 78, 64),
        pin("side-by-side-duplex", "Hill Court", 56, 78), pin("walkup", "Bank Street", 49, 78)] },
    road: urbanRoad,
    shape: (x, y, p) => urbanRoad(x, y) + 1.7 * sin(x / 15 + y / 9 + p) + .9 * sin(y / 4),
  },
  bluff: {
    biomeId: "subtropical-coast", climateId: "mediterranean-coast", start: [53, 68, 0],
    plan: { ...common, id: "bluff", name: "Salt Point", fillCount: 12,
      land: [[[0, 0], [side, 0], ...shore.slice().reverse()]],
      streets: [street("x", 68), street("y", 76, 0, 68)],
      landmarks: [pin("ranch", "Lookout House", 64, 72)] },
    road: coastRoad,
    shape: (x, y, p) => {
      const bank = coast(x) - y;
      const scarp = smooth((bank - 3.4 - .8 * sin(x / 2)) / 6.5);
      return .14 * Math.max(0, Math.min(bank, 7)) + scarp * (coastRoad(x, y) - .95 +
        .7 * sin(x / 4 + p) + .5 * sin(y / 3)) + 3 * smooth((54 - y) / 32) * (1.2 + sin(x / 9));
    },
  },
  hollywood: {
    biomeId: "subtropical-coast", climateId: "mediterranean-coast", start: [77, 97, -Math.PI / 2],
    trail: [[70,53],[66,52],[64,50],[63,46],[61,42],[57,40],[51,41],[47,44],[46,47],[47,49],[50,49],[51,48]],
    plan: { ...common, id: "lee", name: "Mount Lee", fillCount: 21,
      ground: ["scrub", "dirt", "grass", "scrub"],
      streets: [street("y", 77, 0, 88, [-6, 5, -7, 3]), street("y", 77, 88),
        street("x", 88), street("x", 115, 42), street("y", 106, 66, 130)],
      parks: [{ name: "Cahuenga ridge", x: 0, y: 0, w: 99, d: 70, cover: "scrub" }],
      landmarks: [pin("colonial", "Canyon House", 65, 76),
        pin("ranch", "Mulholland", 57, 77), pin("walkup", "Laurel Steps", 46, 78)] },
    road: leeRoad,
    shape: (x, y, p) => {
      const u = (x + y) / 2, v = (x - y) * Math.SQRT1_2;
      const ridge = 49 + smooth((abs(v) - 4) / 14) * (3 * sin(v / 12) + 2 * cos(v / 6 + p));
      // Branch the side gullies at different heights. Leave the panel
      // bench and the graded ascent readable between rock spurs.
      const fold = v + 4.6 * sin(u / 9) + 2.2 * sin(v / 3 + u / 6);
      const cross = sin(.19 * x + .7 * cos(.26 * y)) * cos(.24 * y + p);
      const seam = .21 * fold + p + .87 * cross;
      const gullies = 2.45 * abs(sin(seam)) + (1.14 + .66 * cross) *
        abs(sin(.49 * fold + .18 * u + 1.33 * cross)) + .56 * sin(.39 * x - .11 * y + cross);
      const crest = (13 + 2 * cos(v / 16 + p)) * bell((u - ridge) / 14);
      return leeRoad(x, y) + crest + (2.9 - gullies) * smooth((91 - u) / 25) * smooth(abs(u - 56) / 8) +
        3.4 * sin(.16 * fold) * bell((u - 66) / 12) * smooth(abs(u - 56) / 8) + .85 * sin(y / 6) * cos(x / 7);
    },
  },
};

export function terrainPlacement(study: Study): RegionalPlacement {
  const flavor = { boosts: {}, signatures: [] };
  return { cityPlan: study.plan, flavor, archetype: flavor };
}

function plant(t: Town, x: number, y: number, asset: string, rng: Rng) {
  if (pointOnRoad(t.network, x, y) || t.lots.some(l => x > l.x - 1 && x < l.x + l.w + 1 && y > l.y - 1 && y < l.y + l.d + 1)
    || t.props.some(p => Math.abs(p.x + p.w / 2 - x) < 1 && Math.abs(p.y + p.d / 2 - y) < 1)) return;
  const p = spawnAsset(asset, x, y, rng.next() * 6.28, rng.int(0, 4));
  p.x -= p.w / 2;
  p.y -= p.d / 2;
  p.elev = heightAt(t.network.grade!, x, y);
  t.props.push(p);
}

function site(t: Town) {
  // Each letter has its own footing, collision, HP and panel-collapse debris.
  function stand(x: number, y: number, glyph: string) {
    const p = spawnAsset(glyph === "mast" ? "power-pole" : "billboard", x - .43, y - .43, -Math.PI / 4, 0, { w: .86, d: .86 });
    p.ridgePanel = glyph;
    p.elev = heightAt(t.network.grade!, x, y);
    t.props.push(p);
  }
  for (const [i, letter] of [..."HOLLYWOOD"].entries()) {
    const v = (i - 4) * 1.03;
    const u = 57 + .14 * sin(i * 1.7);
    stand(u + v, u - v, letter);
  }
  stand(51, 48, "mast");
}

export function fitStudy(t: Town, study: Study, road = study.road, shape = study.shape) {
  const rng = new Rng(t.seed ^ 0x06a), phase = rng.next() * Math.PI * 2;
  const dry = study === studies.hollywood;
  const f = gradeTown(t, (x, y) => Math.max(.06, shape(x, y, phase)), road, dry, study.trail);
  [t.spawnX, t.spawnY, t.spawnHeading] = study.start;
  if (dry) site(t);
  const valley = study === studies.valley;
  const attempts = valley ? 2100 : dry ? 1100 : study === studies.bluff ? 500 : 160;
  const limit = study === studies.farmland ? 150 : 378;
  for (let i = 0; i < attempts && t.props.length < limit; i++) {
    const x = rng.range(1, side - 1), y = rng.range(1, side - 1);
    if (f.grade[Math.round(y-f.oy)*f.cols+Math.round(x-f.ox)] === Grade.Trail) continue;
    const kind = surfaceAt(t.surface!, x, y);
    if (kind !== "grass" && kind !== "scrub" && kind !== "dirt") continue;
    const { dx, dy } = gradient(f, x, y), grade = Math.hypot(dx, dy);
    const patch = sin(x / 4 + cos(y / 3)) * cos(y / 6);
    if (grade > 1.15 || rng.next() > clamp(.8 - grade * .5 + patch * .47, .05, 1)) continue;
    const tree = valley ? rng.pick(["pine", "pine", "pine-sapling", "oak"]) :
      dry ? rng.pick(["palmetto-scrub", "oak-shrub", "yucca-scrub", "oak-shrub"]) :
      study === studies.bluff ? rng.pick(["sabal-palm", "palmetto-scrub", "oak-shrub"]) : "mature-tree";
    plant(t, x, y, grade > .75 ? valley ? "granite-rock" : "sandstone-rock" : tree, rng);
  }
  if (study === studies.farmland) {
    for (let i = 0; i < 17; i++) plant(t, 24 + i * 2.6, 53 + rng.next(), "mature-tree", rng);
  }
}
