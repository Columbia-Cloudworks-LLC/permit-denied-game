import { describe, expect, it } from "vitest";
import { COPY, CASH_TARGET, SIM_DT } from "../game/constants";
import { ParticlePool } from "../fx/particles";
import { bladePoints, createDozer } from "../vehicle/dozer";
import { stepWorld } from "../sim/worldSim";
import { pointOnRoad } from "./roads";
import { createTown } from "./town";
import {
  CHURN_SWATH,
  CHURN_TRACK,
  FIELD_CELL,
  FIELD_COMPLETE_RATIO,
  FIELD_COMPLETION_SHARE,
  FIELD_FARM_RANGE,
  FIELD_MIN_AREA,
  FIELD_SWATH_RADIUS,
  FIELD_TRACK_RADIUS,
  FIELD_TRACK_SEP,
  FIELD_VALUE_CAP,
  cropFragmentColor,
  cropLabel,
  fieldCellWorld,
  fieldChurnSpan,
  fieldProgress,
  fieldValidCount,
  fieldValue,
  fieldWorldBox,
  isPrimaryField,
  payFieldDamage,
  undevelopedFieldShare,
} from "./fields";
import { churnFieldAt, cropsFor, type FieldFeature } from "./terrainFeatures";
import { ISLAND_ORCHARD_TREES } from "./landforms";
import { SURFACE_ID, surfaceAt } from "./terrain";
import { campaignLevelById } from "../game/campaign";
import { BIOME_PROFILES, TROPICAL_CROPS } from "./biomes";
import { CLIMATES } from "./climate";
import type { TopologyFamily } from "./rural";
import type { Lot } from "../structure/types";
import { pumpVitestRpc } from "../sim/benchSupport";

const MATRIX: TopologyFamily[] = ["county", "curve-farm", "frontage"];
const SEEDS = [1, 7, 11, 19, 23, 29, 37, 41, 47, 53, 67, 71, 77, 83, 89, 97, 101, 107, 334353, 0x51a11];

function firstCropCell(feature: FieldFeature): { x: number; y: number } {
  for (let row = 0; row < feature.rows; row++) {
    for (let col = 0; col < feature.cols; col++) {
      if (feature.mask && !feature.mask[row * feature.cols + col]) continue;
      return fieldCellWorld(feature, col, row);
    }
  }
  return { x: feature.x + feature.w * 0.5, y: feature.y + feature.d * 0.5 };
}

function syntheticField(w = 28, d = 12): FieldFeature {
  const cell = FIELD_CELL;
  const cols = Math.ceil(w / cell);
  const rows = Math.ceil(d / cell);
  const feature: FieldFeature = {
    kind: "field",
    id: "field-test",
    x: 0,
    y: 0,
    w,
    d,
    heading: 0,
    crop: "corn",
    state: "mature",
    seed: 1,
    cell,
    cols,
    rows,
    churn: new Uint8Array(cols * rows),
    mask: new Uint8Array(cols * rows).fill(1),
    paid: 0,
    cleared: false,
  };
  feature.valid = fieldValidCount(feature);
  feature.value = fieldValue(feature.valid * cell * cell);
  feature.primary = isPrimaryField(feature);
  return feature;
}

describe("field value and payout", () => {
  it("keeps a field between 3% and 8% of the cash target, capped", () => {
    const lo = fieldValue(FIELD_MIN_AREA);
    const hi = fieldValue(FIELD_MIN_AREA * 8);
    expect(lo).toBeGreaterThanOrEqual(CASH_TARGET * 0.03);
    expect(hi).toBeLessThanOrEqual(Math.min(FIELD_VALUE_CAP, CASH_TARGET * 0.08));
    expect(hi).toBeGreaterThanOrEqual(CASH_TARGET * 0.03);
  });

  it("pays unique area then a 20% completion bonus at 90%", () => {
    const field = syntheticField();
    const valid = field.valid!;
    const value = field.value!;
    const first = payFieldDamage(field, 10);
    expect(first).toBeGreaterThan(0);
    expect(payFieldDamage(field, 0)).toBe(0);
    const already = field.churn.fill(1, 0, 10);
    void already;
    const need = Math.ceil(valid * FIELD_COMPLETE_RATIO);
    for (let i = 10; i < need; i++) field.churn[i] = 1;
    const before = field.paid ?? 0;
    const rest = payFieldDamage(field, need - 10);
    expect(field.cleared).toBe(true);
    expect(field.paid).toBe(value);
    expect(rest).toBe(value - Math.floor(before));
    expect((value - (value * (1 - FIELD_COMPLETION_SHARE)) * FIELD_COMPLETE_RATIO) / value).toBeGreaterThan(0.15);
    expect(COPY.fieldCleared).toBe("FIELD CLEARED");
    expect(cropLabel("corn")).toBe("CORN");
  });
});

describe("blade swath versus tracks", () => {
  it("keeps blade-up tracks at or under 1.2 wu and blade-down at or over 1.9 wu", () => {
    const tracks = syntheticField();
    const cx = tracks.w * 0.5;
    const cy = tracks.d * 0.5;
    const t0 = performance.now();
    churnFieldAt(tracks, cx, cy - FIELD_TRACK_SEP, FIELD_TRACK_RADIUS, CHURN_TRACK);
    churnFieldAt(tracks, cx, cy + FIELD_TRACK_SEP, FIELD_TRACK_RADIUS, CHURN_TRACK);
    expect(performance.now() - t0).toBeLessThan(100);
    expect(fieldChurnSpan(tracks)).toBeLessThanOrEqual(1.2);

    const swath = syntheticField();
    const dozer = createDozer(cx, cy, 0);
    dozer.bladeDown = true;
    for (const p of bladePoints(dozer)) churnFieldAt(swath, p.x, p.y, FIELD_SWATH_RADIUS, CHURN_SWATH);
    expect(fieldChurnSpan(swath)).toBeGreaterThanOrEqual(1.9);
  });
});

function fieldNearFarm(field: FieldFeature, farms: readonly Lot[]): boolean {
  const box = fieldWorldBox(field);
  return farms.some((lot) => {
    const dx = Math.max(0, box.x - (lot.x + lot.w), lot.x - (box.x + box.w));
    const dy = Math.max(0, box.y - (lot.y + lot.d), lot.y - (box.y + box.d));
    return Math.hypot(dx, dy) <= FIELD_FARM_RANGE;
  }) || !!field.lotId;
}

/** A sampled crop cell sits off roads, water, developed ground, and every non-farm lot. */
function expectCropCellUndeveloped(town: ReturnType<typeof createTown>, field: FieldFeature, row: number, col: number): void {
  if (field.mask && !field.mask[row * field.cols + col]) return;
  const fx = Math.cos(field.heading);
  const fy = Math.sin(field.heading);
  const ox = field.x + field.w * 0.5;
  const oy = field.y + field.d * 0.5;
  const x = ox + fx * ((col + 0.5) * field.cell - field.w * 0.5) - fy * ((row + 0.5) * field.cell - field.d * 0.5);
  const y = oy + fy * ((col + 0.5) * field.cell - field.w * 0.5) + fx * ((row + 0.5) * field.cell - field.d * 0.5);
  expect(pointOnRoad(town.network, x, y)).toBe(false);
  expectSurfaceNotWaterOrDeveloped(town.surface, x, y);
  for (const lot of town.lots) {
    if (lot.identity !== "farm") expect(x >= lot.x && y >= lot.y && x <= lot.x + lot.w && y <= lot.y + lot.d).toBe(false);
  }
}

function expectSurfaceNotWaterOrDeveloped(surface: ReturnType<typeof createTown>["surface"], x: number, y: number): void {
  const ix = Math.floor(x - surface.ox);
  const iy = Math.floor(y - surface.oy);
  if (ix < 0 || iy < 0 || ix >= surface.cols || iy >= surface.rows) return;
  const id = surface.surface[iy * surface.cols + ix]!;
  expect(id).not.toBe(SURFACE_ID.water);
  expect(id).not.toBe(SURFACE_ID.developed);
}

interface FarmlandTally { agPrimary: number; agTowns: number; near: number; totalFields: number }

/** Count primary crops on agricultural plains and fields near farms, checking every field's cells on the way. */
function tallyFarmland(town: ReturnType<typeof createTown>, tally: FarmlandTally): void {
  const fields = town.features.filter((f): f is FieldFeature => f.kind === "field");
  if (town.biome.id === "agricultural-plain") {
    tally.agTowns++;
    if (fields.some((f) => isPrimaryField(f) && (f.state === "mature" || f.state === "short"))) tally.agPrimary++;
  }
  const farms = town.lots.filter((lot) => lot.identity === "farm");
  for (const field of fields) {
    tally.totalFields++;
    if (fieldNearFarm(field, farms) || farms.length === 0) tally.near++;
    expect(field.cell).toBeGreaterThanOrEqual(0.55);
    expect(field.cell).toBeLessThanOrEqual(0.8);
    for (let row = 0; row < field.rows; row += 3) {
      for (let col = 0; col < field.cols; col += 3) expectCropCellUndeveloped(town, field, row, col);
    }
  }
}

describe("rural farmland matrix", () => {
  it("keeps crop complexes property-scale, near farms, and off developed ground", async () => {
    const shares: number[] = [];
    const tally: FarmlandTally = { agPrimary: 0, agTowns: 0, near: 0, totalFields: 0 };
    for (const topology of MATRIX) {
      for (const seed of SEEDS) {
        await pumpVitestRpc();
        const town = createTown({ district: "d10", seed, topology });
        shares.push(undevelopedFieldShare(town.surface));
        tallyFarmland(town, tally);
      }
    }
    const { agPrimary, agTowns, near, totalFields } = tally;
    const mean = shares.reduce((s, n) => s + n, 0) / shares.length;
    expect(mean).toBeGreaterThanOrEqual(0.15);
    expect(mean).toBeLessThanOrEqual(0.3);
    expect(agTowns).toBeGreaterThan(0);
    expect(agPrimary / agTowns).toBeGreaterThanOrEqual(0.9);
    expect(totalFields).toBeGreaterThan(0);
    expect(near / totalFields).toBeGreaterThanOrEqual(0.9);
  });

  it("flattens a live field with crop fragments, cash, and no stalk props", () => {
    const town = createTown({ district: "d10", seed: 334353, topology: "curve-farm" });
    const live = town.features.find((f): f is FieldFeature => f.kind === "field" && (f.state === "mature" || f.state === "short"));
    expect(live).toBeDefined();
    expect(Math.min(live!.w, live!.d)).toBeGreaterThanOrEqual(3);
    const sample = firstCropCell(live!);
    const dozer = createDozer(sample.x, sample.y, live!.heading);
    dozer.bladeDown = true;
    const particles = new ParticlePool();
    const before = live!.churn.reduce((sum, cell) => sum + cell, 0);
    const t0 = performance.now();
    const out = stepWorld(town, dozer, particles, SIM_DT);
    expect(performance.now() - t0).toBeLessThan(100);
    expect(live!.churn.reduce((sum, cell) => sum + cell, 0)).toBeGreaterThan(before);
    expect(particles.items.some((p) => p.alive && p.kind === "crop")).toBe(true);
    expect(particles.items.some((p) => p.alive && p.kind === "wood")).toBe(false);
    expect(out.cash).toBeGreaterThanOrEqual(0);
    expect(fieldProgress(live!)).toBeGreaterThan(0);
    expect(town.props.every((p) => p.assetId !== "corn" && p.assetId !== "wheat")).toBe(true);
  });
});

describe("climate-gated farmland", () => {
  it("grows no row crops in the desert and still pays for a solar field", () => {
    for (const climate of ["sonoran-desert", "mojave-desert", "canyonlands"] as const) {
      for (const seed of [3, 19, 42]) {
        const town = createTown({ district: "d30", seed, campaign: campaignLevelById("county"), biome: BIOME_PROFILES["arid-scrub"], climate: CLIMATES[climate] });
        expect(town.features.filter((f) => f.kind === "field")).toEqual([]);
        expect(undevelopedFieldShare(town.surface)).toBe(0);
        expect(town.ground.filter((patch) => patch.cover === "field-mature" || patch.cover === "field-short" || patch.cover === "field-stubble")).toEqual([]);
        // Orchard furrows are the only tilled strips, and each runs beside a row of citrus.
        const furrows = town.ground.filter((patch) => patch.cover === "field-tilled");
        const citrus = town.props.filter((p) => p.assetId === "citrus-tree");
        if (furrows.length) expect(citrus.length).toBeGreaterThanOrEqual(furrows.length * 2);
        for (const panel of town.props.filter((p) => p.assetId === "solar-panel")) expect(surfaceAt(town.surface, panel.x + panel.w * 0.5, panel.y + panel.d * 0.5)).toBe("gravel");
      }
    }
  });

  it("grows pineapple, cane and taro only under the tropical-island climate, and nothing temperate there", () => {
    for (const biome of Object.values(BIOME_PROFILES)) {
      for (const climate of Object.values(CLIMATES)) {
        const crops = cropsFor(biome, climate);
        expect(crops.length).toBeGreaterThan(0);
        expect(crops.every((crop) => TROPICAL_CROPS.includes(crop)), `${biome.id} in ${climate.label}`).toBe(climate.landscape === "tropical-island");
      }
    }
    expect(Object.values(CLIMATES).filter((climate) => climate.landscape === "tropical-island").map((climate) => climate.biome)).toEqual(["tropical-island"]);
    expect([...TROPICAL_CROPS]).toEqual(["pineapple", "sugarcane", "taro"]);
    expect(TROPICAL_CROPS.map(cropLabel)).toEqual(["PINEAPPLE", "SUGARCANE", "TARO"]);
    expect(new Set(TROPICAL_CROPS.map(cropFragmentColor)).size).toBe(3);

    const seen = new Set<string>();
    let trees = 0;
    for (const seed of [3, 19, 42, 77]) {
      for (const season of ["summer", "winter"] as const) {
        const town = createTown({ district: "d30", seed, season, campaign: campaignLevelById("county"), biome: BIOME_PROFILES["tropical-island"], climate: CLIMATES["tropical-island"] });
        for (const field of town.features.filter((f): f is FieldFeature => f.kind === "field")) {
          expect(TROPICAL_CROPS).toContain(field.crop);
          // No winter on the island: every field stands, and standing crop pays.
          expect(["short", "mature"]).toContain(field.state);
          expect(field.value).toBeGreaterThan(0);
          seen.add(field.crop);
          const cell = firstCropCell(field);
          const mown = churnFieldAt(field, cell.x, cell.y, 1.2, CHURN_SWATH);
          expect(mown).toBeGreaterThan(0);
          payFieldDamage(field, mown);
          expect(field.paid).toBeGreaterThan(0);
        }
        trees += town.props.filter((p) => ISLAND_ORCHARD_TREES.includes(p.assetId)).length;
        expect(town.props.some((p) => p.assetId === "citrus-tree" || p.assetId === "solar-panel" || p.assetId === "windpump")).toBe(false);
      }
    }
    expect(seen.size).toBeGreaterThan(0);
    expect(trees).toBeGreaterThan(0);
  });

  it("keeps corn, wheat and soy on the plains", () => {
    const town = createTown({ district: "d30", seed: 19, campaign: campaignLevelById("county"), biome: BIOME_PROFILES["agricultural-plain"] });
    const fields = town.features.filter((f): f is FieldFeature => f.kind === "field");
    expect(fields.length).toBeGreaterThan(0);
    for (const field of fields) expect(["corn", "wheat", "soy"]).toContain(field.crop);
    expect(town.props.some((p) => p.assetId === "solar-panel" || p.assetId === "windpump" || p.assetId === "citrus-tree" || ISLAND_ORCHARD_TREES.includes(p.assetId))).toBe(false);
  });
});
