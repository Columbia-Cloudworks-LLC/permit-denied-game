import { describe, expect, it } from "vitest";
import { pointInPoly } from "../game/math";
import { Rng } from "../game/rng";
import { completeLot } from "./parcels";
import { dressLot } from "./dressing";
import { createTown } from "./town";
import {
  countNatural, finalizeStampedSurface, generateSurfaceGrid, groundPatchContains, hashSurfaceBytes,
  lotFootprintContains, naturalCellTotal, SURFACE_ID,
} from "./terrain";
import { campaignLevelById } from "../game/campaign";
import { BIOME_PROFILES } from "./biomes";
import { CLIMATES } from "./climate";
import { pointOnRoad } from "./roads";
import type { Lot } from "../structure/types";

function aabbCorners(box: { x: number; y: number; w: number; d: number }): { x: number; y: number }[] {
  return [
    { x: box.x, y: box.y },
    { x: box.x + box.w, y: box.y },
    { x: box.x + box.w, y: box.y + box.d },
    { x: box.x, y: box.y + box.d },
  ];
}

/** A point in the lot's AABB but outside every parcel, road and driveway is never stamped developed. */
function expectCornerUndeveloped(town: ReturnType<typeof createTown>, x: number, y: number): void {
  if (town.lots.some((other) => lotFootprintContains(other, x, y))) return;
  if (pointOnRoad(town.network, x, y)) return;
  if (town.ground.some((pad) => pad.cover === "driveway" && groundPatchContains(pad, x, y))) return;
  const ix = Math.floor((x - town.surface.ox) / town.surface.cell);
  const iy = Math.floor((y - town.surface.oy) / town.surface.cell);
  if (ix < 0 || iy < 0 || ix >= town.surface.cols || iy >= town.surface.rows) return;
  expect(town.surface.surface[iy * town.surface.cols + ix], `cell ${x},${y}`).not.toBe(SURFACE_ID.developed);
}

describe("parcel-clipped lot covers", () => {
  it("keeps the frontage lot5 gravel patch inside its polygon", () => {
    const town = createTown({ district: "d10", seed: 19, topology: "frontage" });
    const lot = town.lots.find((entry) => entry.id === "lot5");
    expect(lot, "lot5").toBeTruthy();
    const patch = town.ground.find((g) =>
      g.cover !== "driveway" &&
      Math.abs(g.x - lot!.x) < 1e-6 &&
      Math.abs(g.y - lot!.y) < 1e-6 &&
      Math.abs(g.w - lot!.w) < 1e-6,
    );
    expect(patch?.poly?.length).toBeGreaterThanOrEqual(3);
    expect(patch!.heading).toBe(0);
    const outside = aabbCorners(lot!).filter((p) => !pointInPoly(p.x, p.y, lot!.boundary));
    expect(outside.length).toBeGreaterThan(0);
    for (const p of outside) {
      expect(groundPatchContains(patch!, p.x, p.y)).toBe(false);
      expect(lotFootprintContains(lot!, p.x, p.y)).toBe(false);
    }
    const inside = {
      x: lot!.x + lot!.w * 0.5,
      y: lot!.y + lot!.d * 0.5,
    };
    if (pointInPoly(inside.x, inside.y, lot!.boundary)) {
      expect(groundPatchContains(patch!, inside.x, inside.y)).toBe(true);
    }
  });

  it("does not stamp developed cells on AABB corners outside the parcel", () => {
    const town = createTown({ district: "d10", seed: 19, topology: "frontage" });
    const lot = town.lots.find((entry) => entry.id === "lot5")!;
    const x1 = lot.x + lot.w;
    const y1 = lot.y + lot.d;
    for (let y = lot.y + 0.5; y < y1; y += 1) {
      for (let x = lot.x + 0.5; x < x1; x += 1) expectCornerUndeveloped(town, x, y);
    }
  });

  it("clips speckles and axis-aligned pads to an explicit polygon", () => {
    const lot: Lot = completeLot({
      id: "aligned",
      x: 0,
      y: 0,
      w: 10,
      d: 10,
      heading: 0,
      zone: "residential",
      identity: "residence",
      accessId: "",
      templateId: "rural-residence",
    });
    const dressed = dressLot(lot, undefined, new Rng(3), { boxes: [] }, 4);
    const pad = dressed.patches[0]!;
    expect(pad.poly).toHaveLength(4);
    expect(groundPatchContains(pad, 5, 5)).toBe(true);
    expect(groundPatchContains(pad, -0.2, -0.2)).toBe(false);

    const tapered = completeLot({
      id: "tapered",
      x: 0,
      y: 0,
      w: 8,
      d: 10,
      heading: 0.4,
      zone: "residential",
      identity: "residence",
      accessId: "",
      templateId: "rural-residence",
      boundary: [
        { x: 0, y: 0 },
        { x: 8, y: 1 },
        { x: 6, y: 10 },
        { x: 1, y: 9 },
      ],
    });
    const again = dressLot(tapered, undefined, new Rng(3), { boxes: [] }, 2);
    const cover = again.patches[0]!;
    expect(cover.poly).toEqual(tapered.boundary);
    expect(groundPatchContains(cover, 0, 10)).toBe(false);
    expect(groundPatchContains(cover, 3.5, 5)).toBe(true);
  });
});

describe("natural parcel cover by climate", () => {
  // Version 3 reference surfaces captured before changing field ordering,
  // forest boundaries, patch replacement and shoreline traversal.
  it.each([
    ["temperate-broadleaf", "3d8566dd", "221201a6"],
    ["northern-conifer", "a446d0e7", "8e8926fc"],
    ["mixed-woodland", "91315eeb", "e06230e3"],
    ["agricultural-plain", "492c6b21", "aa661628"],
    ["arid-scrub", "63475a7c", "e56da9fb"],
    ["subtropical-coast", "e9d4c5d3", "b301cebd"],
    ["tropical-island", "9ea34b65", "c70662ee"],
  ] as const)("preserves %s terrain before and after development", (id, before, after) => {
    const biome = BIOME_PROFILES[id];
    const grid = generateSurfaceGrid({ biome, seed: 19, minX: -10, minY: 1, maxX: 54, maxY: 49 });
    expect(hashSurfaceBytes(grid.surface)).toBe(before);
    for (let i = 0; i < grid.surface.length; i += 31) grid.surface[i] = SURFACE_ID.developed;
    finalizeStampedSurface(grid, biome, 19);
    expect(hashSurfaceBytes(grid.surface)).toBe(after);
  });

  const arid = (seed: number) => createTown({ district: "d30", seed, campaign: campaignLevelById("county"), biome: BIOME_PROFILES["arid-scrub"], climate: CLIMATES.canyonlands });

  it("covers undeveloped desert parcels in dry ground, rock and wash, never turf or woods", () => {
    for (const seed of [3, 19]) {
      const town = arid(seed);
      const natural = countNatural(town.surface);
      expect(natural.grass + natural["leaf-litter"] + natural.duff + natural["forest-floor"] + natural["forest-core"] + natural.field).toBe(0);
      expect(natural.dirt + natural.scrub + natural.prairie).toBeGreaterThan(naturalCellTotal(town.surface) * 0.6);
      expect(natural.rock).toBeGreaterThan(0);
      expect(natural.talus).toBeGreaterThan(0);
    }
  });

  it("keeps rock, talus and boulders off every lot, road and driveway", () => {
    for (const seed of [3, 19]) {
      const town = arid(seed);
      const grid = town.surface;
      for (let i = 0; i < grid.surface.length; i++) {
        if (grid.surface[i] !== SURFACE_ID.rock && grid.surface[i] !== SURFACE_ID.talus) continue;
        const x = grid.ox + (i % grid.cols) + 0.5, y = grid.oy + ((i / grid.cols) | 0) + 0.5;
        expect(pointOnRoad(town.network, x, y)).toBe(false);
        expect(town.lots.some((lot) => lotFootprintContains(lot, x, y))).toBe(false);
      }
      for (const prop of town.props.filter((p) => /boulder|-rock$/.test(p.assetId))) {
        const x = prop.x + prop.w * 0.5, y = prop.y + prop.d * 0.5;
        expect(pointOnRoad(town.network, x, y)).toBe(false);
        expect(town.lots.some((lot) => lotFootprintContains(lot, x, y))).toBe(false);
        expect(prop.lotId).toBeNull();
      }
    }
  });
});
