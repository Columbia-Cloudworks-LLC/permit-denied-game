import type { Graphics } from "pixi.js";
import { afterEach, describe, expect, it, vi } from "vitest";
import * as paint from "../render/drawIso";
import { crossingEdges, footways } from "../render/earthworks";
import { biomeById } from "./biomes";
import { climateById } from "./climate";
import { countyAt, countyEnvironment } from "./counties";
import { destinationFor } from "./destinations";
import { validateTown } from "./districts";
import { geographyAt } from "./geographyQuery";
import { attachDriveway, completeLot } from "./parcels";
import { applyProfile } from "./placeProfiles";
import { regionalPlacement } from "./regionalCatalog";
import { regionById } from "./regions";
import { linePoints, pt, RoadBuilder, validateRoadNetwork } from "./roads";
import { generateSurfaceGrid, intersectsWater, lotCostAt, surfaceAt, SURFACE_ID } from "./terrain";
import { createTown } from "./town";
import { pumpVitestRpc } from "../sim/benchSupport";

function county(id: string, index: number, season: "summer" | "winter" = "summer") {
  const site = destinationFor(id, index)!, reg = regionById(id)!;
  const { biomeId, climateId } = countyEnvironment(reg, index);
  return createTown({
    district: "d30", seed: site.seed, campaign: countyAt(id, index, site.id)!.level,
    regional: applyProfile(regionalPlacement(reg, index), site), season, weather: "clear",
    biome: biomeById(biomeId), climate: climateById(climateId),
  });
}

describe("surveyed counties", () => {
  // Back-to-back d30 generations can starve the worker message queue on Windows.
  afterEach(pumpVitestRpc);

  it.each([
    ["CA-NT", 1, "summer"], ["CA-NT", 1, "winter"],
    ["CA-PE", 1, "summer"], ["US-FL", 6, "summer"], ["CA-BC", 2, "summer"],
  ] as const)("fills %s %s in %s on the original survey", (id, index, season) => {
    const demand = applyProfile(regionalPlacement(regionById(id)!, index), destinationFor(id, index)!).growth?.total!;
    expect(demand).toBeGreaterThanOrEqual(200);
    const t = county(id, index, season);
    expect(t.surface.geography!.seed).toBe(destinationFor(id, index)!.seed);
    expect(t.buildings).toHaveLength(demand);
    expect(t.lots).toHaveLength(demand);
    expect(t.buildings.filter(b => b.campaignLandmark)).toHaveLength(1);
    expect(t.buildings.filter(b => b.commandHq)).toHaveLength(1);
    expect(t.lots.some(l => intersectsWater(t.surface, l))).toBe(false);
    expect(t.diagnostic.issues).toEqual([]);
    const report = validateTown(t);
    expect(report.issues).toEqual([]);
    expect(report.footprintIssues).toEqual([]);
  });

  it("fits the California roads and reports a grade fault between level endpoints", () => {
    const town = county("US-CA", 1);
    expect(validateRoadNetwork(town.network).issues).toEqual([]);
    expect(validateTown(town).issues).toEqual([]);
    const road = town.network.segments.find(s => !s.layer && s.points.length >= 6)!;
    const mid = road.points[Math.floor(road.points.length / 2)]!;
    const field = town.surface.geography!.relief;
    const k = Math.round(mid.y - field.oy) * field.cols + Math.round(mid.x - field.ox);
    field.height.fill(0);
    for (const p of road.points) p.elev = 0;
    field.height[k] = 4;
    for (const result of [validateRoadNetwork(town.network), validateTown(town)]) {
      expect(result.issues.some(i => i.code === "grade" && i.detail.startsWith(road.id + " "))).toBe(true);
    }
  });

  it("keeps late vegetation footprints clear of the Illinois shore", () => {
    const t = county("US-IL", 5);
    expect(t.props.length).toBeGreaterThan(0);
    expect(t.props.filter(p => intersectsWater(t.surface, p))).toEqual([]);
  });

  it("paints both sidewalk layers only on dry slabs and marks the actual crossing", () => {
    const t = county("US-AL", 4);
    const draw = vi.spyOn(paint, "drawOrientedGround").mockImplementation(() => {});
    try {
      footways({} as Graphics, t);
      expect(draw.mock.calls.length).toBeGreaterThan(0);
      const wet = draw.mock.calls.filter(([, cx, cy, angle, length, width]) => {
        const c = Math.abs(Math.cos(angle)), s = Math.abs(Math.sin(angle));
        const w = c * length + s * width, d = s * length + c * width;
        return intersectsWater(t.surface, { x: cx - w / 2, y: cy - d / 2, w, d });
      });
      expect(wet).toEqual([]);
      draw.mockClear();
      crossingEdges({} as Graphics, t);
      expect(draw.mock.calls.length).toBeGreaterThan(0);
      expect(draw.mock.calls.every(([, x, y]) => surfaceAt(t.surface, x, y) === "water")).toBe(true);
    } finally {
      draw.mockRestore();
    }
  });

  it("honors an explicit biome without campaign settings", () => {
    const profiles = ["arid-scrub", "tropical-island", "northern-conifer"];
    const cells = profiles.map(id => {
      const t = createTown({ district: "d10", topology: "county", seed: 19, biome: biomeById(id) });
      expect(t.biome.id).toBe(id);
      return t.surface.surface.filter(v => v === SURFACE_ID.water).length;
    });
    expect(new Set(cells).size).toBeGreaterThan(1);
  });
});

function plot() {
  const grid = generateSurfaceGrid({ seed: 19, minX: 0, minY: 0, maxX: 40, maxY: 40, biome: biomeById("arid-scrub")! });
  grid.surface.fill(SURFACE_ID.grass);
  grid.geography!.relief.height.fill(1);
  return grid;
}

it("separates provisional land use from traversal and respects material costs", () => {
  const g = plot(), x = 10.5, y = 10.5, i = 10 * g.cols + 10;
  for (const material of ["talus", "field", "wet-edge", "grass"] as const) {
    g.surface[i] = SURFACE_ID[material];
    for (const use of ["residence", "farm"] as const) {
      expect(geographyAt(g, x, y, false, use)?.suitable, material + " " + use)
        .toBe(Number.isFinite(lotCostAt(g, x, y, use)));
    }
  }
  const field = g.geography!.relief;
  for (let k = 0; k < field.height.length; k++) field.height[k] = k % field.cols;
  expect(geographyAt(g, x, y)).toMatchObject({ suitable: false, restriction: "steep" });
  field.height.fill(1);
  g.surface[i] = SURFACE_ID.developed;
  expect(geographyAt(g, x, y)).toMatchObject({ status: "reserved", suitable: false });
  g.surface[i] = SURFACE_ID.water;
  expect(geographyAt(g, x, y, true)).toMatchObject({ traversable: true, suitable: false });
  const roads = new RoadBuilder(), left = roads.node(2, y), right = roads.node(25, y);
  roads.segment(left, right, linePoints(pt(left), pt(right)), { roadClass: "rural" });
  g.geography!.roads = roads.finish();
  expect(geographyAt(g, x, y)).toMatchObject({
    water: true, infrastructure: true, traversable: true, suitable: false, status: "reserved",
  });
});

it("rejects a wet or obstructed approach before splitting, remapping or consuming IDs", () => {
  const grid = plot(), b = new RoadBuilder();
  const a = b.node(1, 5), z = b.node(39, 5);
  const s = b.segment(a, z, linePoints(pt(a), pt(z)), { roadClass: "rural" });
  const lot = completeLot({
    id: "home", x: 15, y: 8, w: 10, d: 12, heading: Math.PI / 2, zone: "residential",
    identity: "residence", accessId: "", templateId: "",
    frontage: { segmentId: s.id, side: 1, t0: .35, t1: .65 },
  });
  const neighbor = { ...structuredClone(lot), id: "neighbor", boundary: [
    { x: 18, y: 8 }, { x: 22, y: 8 }, { x: 22, y: 10 }, { x: 18, y: 10 },
  ] };
  const building = { ...createTown({ district: "d10", seed: 19 }).buildings[0]!, x: 18, y: 13, w: 4, d: 4, cellSize: 1 };
  const snapshot = () => JSON.stringify([b, lot, neighbor]);
  // The unadjusted endpoint is dry (y = 11.85), its snapped node is wet.
  b.node(20, 12.15);
  const before = snapshot();
  grid.surface[12 * grid.cols + 20] = SURFACE_ID.water;
  expect(attachDriveway(b, lot, { ...building, y: 12.4 }, [], grid)?.reject?.reason).toBe("water");
  expect(snapshot()).toBe(before);
  grid.surface.fill(SURFACE_ID.grass);
  grid.surface[7 * grid.cols + 20] = SURFACE_ID.water;
  expect(attachDriveway(b, lot, building, [neighbor], grid)?.reject?.reason).toBe("water");
  expect(snapshot()).toBe(before);
  grid.surface.fill(SURFACE_ID.grass);
  expect(attachDriveway(b, lot, building, [neighbor], grid)?.reject?.reason).toBe("cross-lot");
  expect(snapshot()).toBe(before);
  expect(attachDriveway(b, lot, building, [], grid)?.reject).toBeUndefined();
  expect(b.segments).toHaveLength(3);
  expect(lot.accessId).not.toBe("");
});
