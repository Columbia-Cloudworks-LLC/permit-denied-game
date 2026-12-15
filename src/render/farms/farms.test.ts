import { Container, Graphics } from "pixi.js";
import { expect, it } from "vitest";
import { defaultDebugView } from "../../debug/view";
import { ParticlePool } from "../../fx/particles";
import { applyCellDamage, createBuildingFromArchetype, stepStructures } from "../../structure/building";
import { createTown } from "../../world/town";
import { getBuildingSurfaces } from "../buildingSurfaces";
import { drawWallSpan } from "../facadeDraw";
import { interiorCmds } from "../interiorDraw";
import { drawRoofBay } from "../roofDraw";
import { siloCommands } from "../silos";
import { plant, borders } from "../estate/grove";
import type { RenderFrame } from "../renderFrame";
import { ensemble, grounds, windbreak } from "./grounds";
import { panel, shadow, vent } from "./roof";
import { farm, finish } from "./style";
import { fixture } from "./rooms";
import "./install";

const ids = [
  "dairy-building",
  "farm-equipment-shed",
  "feed-store",
  "gable-barn",
  "garden-center-shop",
  "grain-elevator",
  "greenhouse",
  "orchard-packing-shed",
  "poultry-house",
  "stable-block",
];
const make = (id: string) => createBuildingFromArchetype(id, "Test", 13, 42);

it.each(ids)("renders %s through a breach without changing the simulation", (id) => {
  const b = make(id),
    g = new Graphics();
  expect(farm(b)).toBeDefined();
  const palette = finish(b);
  const render = () => {
    const original = JSON.stringify([b.grid, b.roofs, b.rooftop, b.fixtures, b.floorTiles, b.silos]);
    for (const detail of [true, false]) {
      g.clear();
      for (const w of getBuildingSurfaces(b).walls) drawWallSpan(g, b, w, 1, detail, true);
      for (const r of b.roofs) if (r.state !== "gone") drawRoofBay(g, b, r, 1, !detail, detail);
      for (const c of interiorCmds(b, 1, { reveal: true })) c.run(g);
      const bounds = g.getLocalBounds();
      expect(Number.isFinite(bounds.height) && bounds.width > 0).toBe(true);
    }
    expect(JSON.stringify([b.grid, b.roofs, b.rooftop, b.fixtures, b.floorTiles, b.silos])).toBe(original);
  };
  render();
  const particles = new ParticlePool(),
    cells = b.cells.filter((c) => !c.floor).sort((a, c) => c.gx + c.gy - a.gx - a.gy);
  for (const cell of cells.slice(0, Math.ceil(0.22 * cells.length)))
    applyCellDamage(b, cell, 9999, -1, -1, particles, []);
  for (let i = 0; i < 150; i++) stepStructures([b], 1 / 60, particles, []);
  expect(cells.some((c) => c.state !== "intact")).toBe(true);
  expect(finish(b)).toEqual(palette);
  render();
  g.destroy(true);
});

it.each(ids)("removes the installed equipment from %s when its fixture breaks", (id) => {
  const b = make(id),
    g = new Graphics();
  const f = b.fixtures.find((f) => f.kind !== "partition" && fixture(g, b, f, 0.23, 1))!;
  expect(f).toBeDefined();
  expect(g.context.instructions.length).toBeGreaterThan(3);
  const items = () => interiorCmds(b, 1, { reveal: true }).filter((c) => c.kind === "fixture").length;
  const count = items();
  f.broken = true;
  g.clear();
  expect(fixture(g, b, f, 0.23, 1)).toBe(false);
  expect(g.context.instructions).toHaveLength(0);
  expect(items()).toBe(count - 1);
  g.destroy(true);
});

it.each([
  ["gable-barn", 2],
  ["feed-store", 1],
  ["stable-block", 1],
] as const)("keeps %s ventilators on individual moving sheets", (id, n) => {
  const b = make(id),
    g = new Graphics();
  const hosts = () => b.roofs.filter((r) => vent(b, r, 1, true, false));
  expect(hosts()).toHaveLength(n);
  const r = hosts()[0]!;
  const render = () => {
    g.clear();
    vent(b, r, 1, true, false)?.(g);
    return g.getLocalBounds().y;
  };
  const y = render(),
    shade = shadow(b, r);
  r.state = "falling";
  r.fallT = 0.64;
  expect(render()).not.toBe(y);
  expect(shadow(b, r)).not.toEqual(shade);
  r.state = "gone";
  render();
  expect(hosts()).toHaveLength(n - 1);
  expect(g.context.instructions).toHaveLength(0);
  panel(g, b, r, 1, false, true, true);
  expect(g.context.instructions).toHaveLength(0);
  g.destroy(true);
});

it("removes only the chute whose bin or shared headhouse bearing is gone", () => {
  const b = make("grain-elevator"),
    view = defaultDebugView();
  const count = () => siloCommands(b, view).length;
  expect(count()).toBe(4);
  b.silos![1]!.phase = "gone";
  expect(count()).toBe(2);
  const { floor, gx, gy } = b.silos![0]!.definition.feed;
  b.grid[floor][gx][gy]!.state = "gone";
  expect(count()).toBe(1);
});

it("keeps the translated farmstead together and flattens a visited windbreak tree", () => {
  const town = createTown({ seed: 65, testMap: { kind: "asset", assetId: "site:farmstead", variant: 0 } });
  const b = town.buildings.find((b) => b.archetypeId === "gable-barn")!;
  expect(ensemble(town.buildings, b)).toBe(true);
  expect(ensemble([b], b)).toBe(false);
  expect(farm(make("farmhouse-rear-wing"))).toBeUndefined();
  const trees = windbreak(town);
  expect(trees.length).toBeGreaterThan(20);
  expect(windbreak(town)).toEqual(trees);
  const root = new Container();
  grounds(root, town, false);
  expect(root.getLocalBounds().width).toBeGreaterThan(0);
  plant(town, trees);
  const first = trees[0]!;
  const seen: number[] = [];
  borders({ town, dozer: { x: first.x, y: first.y }, showPlayer: true } as RenderFrame, (t) =>
    seen.push(t.seed),
  );
  expect(seen.length).toBeGreaterThan(0);
  expect(seen).not.toContain(first.seed);
  root.destroy({ children: true });
});

it("shows the truss directly behind a missing barn sheet", () => {
  const b = make("gable-barn"),
    g = new Graphics();
  const sheet = (x: number, y: number) =>
    b.roofs.find((r) => r.coverage?.some((c) => c.gx === x && c.gy === y))!;
  const count = () => {
    g.clear();
    panel(g, b, sheet(2, 3), 1, false, true);
    return g.context.instructions.length;
  };
  const covered = count();
  sheet(2, 4).state = "gone";
  expect(count()).toBeGreaterThan(covered);
  g.destroy(true);
});
