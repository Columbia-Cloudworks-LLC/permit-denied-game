import { expect, it } from "vitest";
import { orientedRect } from "../game/math";
import { createBuildingFromArchetype } from "../structure/building";
import { biomeById } from "../world/biomes";
import { spawnAsset } from "../world/catalog";
import { drySetback, firstCell, occupies, wetEdge } from "../world/footprint";
import { crossingKind, linePoints, pt, RoadBuilder } from "../world/roads";
import { generateSurfaceGrid, SURFACE_ID, traversalAt } from "../world/terrain";
import { validateFeatureLayout } from "../world/terrainFeatures";
import { createTown } from "../world/town";
import { assess, scanAccess } from "./access";

function site() {
  const t = createTown({ populate: (town) => town });
  t.surface = generateSurfaceGrid({
    seed: 19,
    minX: 0,
    minY: 0,
    maxX: 32,
    maxY: 32,
    biome: biomeById("arid-scrub")!,
  });
  t.surface.surface.fill(SURFACE_ID.grass);
  t.spawnX = 5;
  t.spawnY = 15.5;
  t.spawnHeading = 0;
  const roads = new RoadBuilder(),
    a = roads.node(1, 15.5),
    b = roads.node(30, 15.5);
  roads.segment(a, b, linePoints(pt(a), pt(b)), { roadClass: "rural" });
  t.network = t.surface.geography!.roads = roads.finish();
  t.buildings.push(createBuildingFromArchetype("porch-house", "Test landmark", 21, 14));
  return t;
}

it("clips slivers, a concave notch and a rotated parcel without claiming tangent edges", () => {
  const c = { x: 1, y: 1, w: 1, d: 1 };
  expect(occupies({ x: 0, y: 0, w: 1, d: 2 }, c)).toBe(false);
  expect(occupies({ x: 0, y: 0, w: 1.000001, d: 2 }, c)).toBe(true);
  expect(occupies(orientedRect(0, 0, Math.PI / 4, 3, 0.02), c)).toBe(true);
  expect(occupies(orientedRect(0, 0, -Math.PI / 4, 4, 0.1), c)).toBe(false);
  expect(
    occupies(
      [
        [0, 0],
        [3, 0],
        [3, 1],
        [1, 1],
        [1, 3],
        [0, 3],
      ].map(([x, y]) => ({ x, y })),
      c,
    ),
  ).toBe(false);
});

it("tests the full diagonal, shoulder and endpoint cap against the survey", () => {
  const g = site().surface;
  g.surface[8 * g.cols + 8] = SURFACE_ID.water;
  expect(wetEdge(g, { x: 1, y: 1 }, { x: 15, y: 15 }, 0.2, SURFACE_ID.water)).toBeTruthy();
  expect(wetEdge(g, { x: 1, y: 1 }, { x: 7.9, y: 7.9 }, 0.2, SURFACE_ID.water)).toBeTruthy();
  expect(wetEdge(g, { x: 1, y: 1 }, { x: 7, y: 7 }, 0.2, SURFACE_ID.water)).toBeFalsy();
  expect(firstCell(g, { x: 7.8, y: 7, w: 0.3, d: 1.1 }, SURFACE_ID.water)).toBeTruthy();
});

it("distinguishes temporary support, driveways, ice, overhead decks and lost spans", () => {
  const t = site(),
    g = t.surface,
    s = t.network.segments[0]!;
  g.surface[15 * g.cols + 12] = SURFACE_ID.water;
  const problems = () => validateFeatureLayout([], t.network, [], 5, 15, 6, 15, g);
  expect(traversalAt(g, 12, 15)).toBe("open");
  expect(problems()).toEqual([]);
  s.roadClass = "driveway";
  expect(problems().join()).toContain("driveway");
  expect(traversalAt(g, 12, 15)).toBe("water");
  s.roadClass = "rural";
  s.layer = 1;
  expect(crossingKind(s, 0)).toBe("deck");
  expect(traversalAt(g, 12, 15)).toBe("water");
  s.layer = 0;
  s.cuts = [{ first: 3, end: 7 }];
  expect(traversalAt(g, 12, 15)).toBe("water");
  expect(problems().join()).toContain("water overlaps");
  for (let y = 0; y < g.rows; y++) g.surface[y * g.cols + 12] = SURFACE_ID.water;
  expect(assess(scanAccess(t), t.buildings).missing).toEqual(["Test landmark"]);
  t.frozen = true;
  expect(assess(scanAccess(t), t.buildings).status).toBe("approached");
  expect(problems().join()).toContain("water overlaps");
});

it("admits a tight approach, then records late breakable barriers without deleting them", () => {
  const t = site();
  const wall = (x: number, y: number, w: number, d: number) => spawnAsset("barricade", x, y, 0, 0, { w, d });
  t.props.push(wall(10, 0, 1, 14.3), wall(10, 16.7, 1, 16));
  const clear = scanAccess(t);
  expect(assess(clear, t.buildings).status).toBe("approached");
  expect(assess(clear, t.buildings, 1e8).status).toBe("inconclusive");
  const gate = wall(10, 14, 1, 3);
  t.props.push(gate);
  expect(assess(scanAccess(t), t.buildings).status).toBe("inconclusive");
  expect(gate.broken).toBeFalsy();
  gate.broken = true;
  expect(assess(scanAccess(t), t.buildings).status).toBe("approached");
  t.props.push(wall(5, 15, 1, 1));
  expect(scanAccess(t).spawn).toBe("barricade");
});

it("checks pivot pins and uphill motion independently of open center cells", () => {
  const t = site(),
    g = t.surface;
  for (let y = 0; y < g.rows; y++)
    for (let x = 0; x < g.cols; x++) if (y !== 15 || x < 4 || x > 6) g.surface[y * g.cols + x] = SURFACE_ID.rock;
  expect(scanAccess(t).escaped).toBe(false);
  g.surface.fill(SURFACE_ID.grass);
  const f = (t.network.grade = g.geography!.relief);
  for (let i = 0; i < f.height.length; i++) f.height[i] = i % f.cols > 10 ? 5 : 0;
  const scan = scanAccess(t);
  expect(scan.blocked.some((p) => p.reason === "scarp")).toBe(true);
  expect(scan.approaches.size).toBe(0);
});

it("preserves fractional building evidence when a late stamp masks the natural bed", () => {
  const t = site(),
    g = t.surface,
    b = t.buildings[0]!;
  const f = g.geography!.relief;
  f.natural.fill(1);
  f.natural[13 * f.cols + 21] = -10;
  b.x = 21.99999;
  b.y = 13.99999;
  const before = g.surface.slice();
  const issues = validateFeatureLayout([], t.network, [b], 5, 15, 5, 15, g);
  expect(issues.join()).toContain("survey water lost");
  expect(issues.join()).toContain("water overlaps Test landmark");
  expect(g.surface).toEqual(before);
});

it("validates a blade witness against an actual fixed simulation step", async () => {
  const { createDozer } = await import("../vehicle/dozer");
  const { ParticlePool } = await import("../fx/particles");
  const { stepWorld } = await import("../sim/worldSim");
  const t = site(),
    b = t.buildings[0]!;
  const hit = scanAccess(t).approaches.get(b)!;
  const d = createDozer(hit.x, hit.y, hit.heading);
  d.bladeDown = true;
  const before = b.cells.map((c) => c.hp);
  stepWorld(t, d, new ParticlePool(), 1 / 60);
  expect(b.cells.some((c, i) => c.hp < before[i]!)).toBe(true);
});

it("requires both banks even when a junction splits the crossing", () => {
  const t = site(),
    g = t.surface;
  const roads = new RoadBuilder();
  const a = roads.node(1, 15),
    b = roads.node(13, 15),
    c = roads.node(30, 15);
  roads.segment(a, b, linePoints(pt(a), pt(b)), { roadClass: "rural" });
  roads.segment(b, c, linePoints(pt(b), pt(c)), { roadClass: "rural" });
  t.network = g.geography!.roads = roads.finish();
  for (let x = 8; x < 20; x++) g.surface[g.cols * 15 + x] = SURFACE_ID.water;
  expect(traversalAt(g, 10, 15)).toBe("open");
  const exit = t.network.segments[1];
  exit.supportLost = true;
  expect(traversalAt(g, 10, 15)).toBe("water");
  exit.supportLost = false;
  exit.roadClass = "driveway";
  expect(traversalAt(g, 10, 15)).toBe("water");
  expect(validateFeatureLayout([], t.network, [], 5, 15, 5, 15, g).join()).toContain("rural");
});

it("clips only the vacant setback, preserving wet construction as a finding", () => {
  const g = site().surface;
  const box = { x: 10.1, y: 10, w: 6, d: 6 };
  g.surface[10 * g.cols + 10] = SURFACE_ID.water;
  const dry = drySetback(g, box, { x: 12, y: 10, w: 3, d: 4 }, SURFACE_ID.water);
  expect(dry.x).toBe(11);
  expect(firstCell(g, dry, SURFACE_ID.water)).toBeUndefined();
  expect(drySetback(g, box, box, SURFACE_ID.water)).toEqual(box);
});

it("reports a blocked route separately from any claim of payout", () => {
  const t = site();
  t.props.push(spawnAsset("barricade", 10, 0, 0, 0, { w: 1, d: 32 }));
  const result = assess(scanAccess(t), t.buildings);
  expect(result.completion).toBe("unverified");
  expect(result.frontier?.objectId).toBe(t.props[0].id);
  expect(result.frontier?.path[0]).toMatchObject({ x: t.spawnX, y: t.spawnY });
  expect(result.contactBreachValue).toBe(0);
});

it.each([false, true])("rejects a shortcut inside the blade margin (graded %s)", (graded) => {
  const t = site();
  if (graded) {
    t.network.grade = t.surface.geography!.relief;
    t.network.grade.height.fill(0);
  }
  t.maxY = graded ? 28 : 32;
  t.props.push(spawnAsset("barricade", 10, 0, 0, 0, { w: 1, d: t.maxY - 1.5 }));
  const result = assess(scanAccess(t), t.buildings);
  expect(result.escaped).toBe(true);
  expect(result.missing).toEqual(["Test landmark"]);
});
