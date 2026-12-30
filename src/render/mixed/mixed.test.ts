import { Container, Graphics } from "pixi.js";
import { expect, it } from "vitest";
import { defaultDebugView } from "../../debug/view";
import { ParticlePool } from "../../fx/particles";
import {
  applyCellDamage,
  startFall,
  createBuildingFromArchetype as make,
  stepStructures,
} from "../../structure/building";
import { floorIndex } from "../../structure/floorIndex";
import { applyFixtureDamage, interiorFloorCoverage } from "../../structure/interior";
import { createTown } from "../../world/town";
import { getBuildingSurfaces, flatRoofDecks } from "../buildingSurfaces";
import { interiorCmds } from "../interiorDraw";
import * as art from "./art";
import { flight } from "./elevations";
import { style } from "./style";
import "../installStoreys";

const blocks = [
  "bakery-walkup",
  "brick-brewpub",
  "corner-shop",
  "corner-taproom",
  "hotel-podium",
  "laundry-lofts",
  "market-apartments",
  "rivertown",
  "storefront",
];

it.each(blocks)("paints every intact %s storey without installing new simulation objects", (id) => {
  const b = make(id, "TEST", 3, 5),
    g = new Graphics();
  const state = () =>
    JSON.stringify([b.cells, b.floorTiles, b.roofs, b.rooftop, b.fixtures, b.visualRevision]);
  const prior = state();
  expect(art.has(b)).toBe(true);
  expect(flatRoofDecks(b).loose).toEqual(b.roofs);
  for (const span of getBuildingSurfaces(b).walls) {
    g.clear();
    expect(art.wall(g, b, span, 1, true)).toBe(true);
    expect(g.getLocalBounds().height).toBeGreaterThan(0);
  }
  for (const r of b.roofs) {
    g.clear();
    expect(art.panel(g, b, r, 1, false, true)).toBe(true);
    expect(art.panel(g, b, r, 0.5, true, false)).toBe(true);
    expect(g.getLocalBounds().width).toBeGreaterThan(0);
    expect(Number.isFinite(g.getLocalBounds().height)).toBe(true);
  }
  for (let level = 0; level < b.floors; level++) {
    const view = { ...defaultDebugView(), roofs: false, reveal: true, maxFloor: level };
    const cmds = [...interiorCmds(b, 1, view), ...art.sections(b, view, () => 1, true)];
    expect(cmds.every((c) => c.floor <= level)).toBe(true);
    g.clear();
    for (const cmd of cmds) if (cmd.floor === level) cmd.run(g);
    // The tall brewing room has no occupied floor over the vessels.
    if (id !== "brick-brewpub" || !level) expect(g.getLocalBounds().width).toBeGreaterThan(0);
  }
  expect(state()).toEqual(prior);
  const r = b.roofs[0]!;
  g.clear();
  art.panel(g, b, r, 1, false, true);
  const initial = g.getLocalBounds().y;
  r.state = "falling";
  r.fallT = 0.63;
  g.clear();
  art.panel(g, b, r, 1, false, true);
  expect(g.getLocalBounds().y).not.toBe(initial);
  r.state = "gone";
  b.visualRevision++;
  g.clear();
  expect(art.panel(g, b, r, 1, false, true)).toBe(false);
  expect(g.context.instructions).toHaveLength(0);
  expect(flatRoofDecks(b).loose).not.toContain(r);
  g.destroy();
});

it.each([true, false])("keeps the released corner on both sills, glazed %s", glazed => {
  const b = make("bakery-walkup", "SHOP", 1, 2);
  b.victoryReplay = true;
  const g = new Graphics(), fx = new ParticlePool();
  const c = b.cells.find(v => !v.floor && v.exterior.east && v.exterior.south)!;
  if (!glazed) c.hp *= .8;
  for (const face of getBuildingSurfaces(b).walls) {
    if (face.floor || face.gx1 !== c.gx || face.gy1 !== c.gy) continue;
    art.wall(g, b, {...face, gx0:c.gx, gy0:c.gy}, 1, true);
  }
  const pose = () => {
    const { x, y, width, height } = g.getLocalBounds();
    return [x, y, width, height];
  };
  const held = pose();
  expect(held[2]).toBeGreaterThan(0);
  applyCellDamage(b, c, 1e5, 0, 1, fx, []);
  startFall(b, c, fx, []);
  expect(c.paneAtRelease).toBe(glazed);
  g.clear();
  art.fallingWall(g,b,c,1);
  expect(pose()).toEqual(held);
  c.fallT = .55;
  g.clear();
  art.fallingWall(g,b,c,1);
  expect(pose()).not.toEqual(held);
  g.destroy();
});

it("removes glass and the awning before the frame and retires the bay on a breach", () => {
  const b = make("bakery-walkup", "BAKERY", 1, 2),
    g = new Graphics();
  const face = getBuildingSurfaces(b).walls.find(
    (s) => !s.floor && s.dir === "south" && s.gx0 <= 1 && s.gx1 >= 1,
  )!;
  const bay = { ...face, gx0: 1, gx1: 1 };
  const c = b.grid[0]![1]![face.gy0]!;
  const paint = () => {
    g.clear();
    art.wall(g, b, bay, 1, true);
    return g.context.instructions.length;
  };
  const intact = paint();
  c.hp *= 0.82;
  const chipped = paint();
  expect(chipped).toBeLessThan(intact);
  expect(chipped).toBeGreaterThan(0);
  c.hp = .4 * c.maxHp;
  c.state = "cracked";
  expect(paint()).toBeGreaterThan(chipped);
  c.state = "breached";
  expect(paint()).toBe(0);
  g.destroy();
});

it.each(blocks)("shows the shop floor through broken %s glass before the post fails", id => {
  const b = make(id, "SHOP", 2, 4);
  const c = b.cells.find(c => !c.floor && c.exterior.south && !c.cladding)!;
  const floors = () => interiorCmds(b, 1).filter(x => x.kind === "floor").map(x => x.floor);
  const before = floors();
  const solid = () => interiorFloorCoverage(b).hasFloor(c.gx, c.gy, 0);
  const gameplay = solid();
  applyCellDamage(b, c, c.maxHp * .25, 0, -1, new ParticlePool(), []);
  expect(c.state).toBe("intact");
  expect(art.openShop(b)).toBe(true);
  const after = floors();
  expect(after).toContain(0);
  expect(after.filter(Boolean)).toEqual(before.filter(Boolean));
  // Looking through the opening must never expose new collision surfaces.
  expect(solid()).toBe(gameplay);
});

it.each(["laundry-lofts", "market-apartments", "bakery-walkup"])(
  "detaches %s stair flights on loss of either landing",
  (id) => {
    for (const floor of [1, 2]) {
      const b = make(id, "TENANT", 4, 5),
        fx = new ParticlePool();
      const c = b.grid[2]![b.w - 1]![2]!,
        mount = b.grid[floor]![b.w - 1]![1]!;
      expect(flight(b, c)).toBe(true);
      applyCellDamage(b, mount, 9999, -1, -1, fx, []);
      for (let i = 0; i < 40; i++) stepStructures([b], 1 / 60, fx, []);
      expect(flight(b, c)).toBe(false);
    }
  },
);

it("tracks missing hotel tiles even after an upper room plan is cached", () => {
  const b = make("hotel-podium", "HOTEL", 4, 5),
    maxFloor = 4;
  const view = { ...defaultDebugView(), maxFloor };
  const draw = () => art.sections(b, view, () => 1, true);
  const level = floorIndex(b).byFloor[maxFloor]!;
  expect(draw().filter((c) => c.kind === "floor")).toHaveLength(level.length);
  expect(draw().some((c) => c.kind === "fixture")).toBe(true);
  expect(b.fixtures.some((q) => q.floor === maxFloor)).toBe(false);
  level[0]!.state = "gone";
  expect(draw().filter((c) => c.kind === "floor")).toHaveLength(level.length - 1);
  for (const tile of level) tile.state = "gone";
  expect(draw()).toHaveLength(0);
});

it("breaks a copper kettle once, with its ordinary fragments and salvage", () => {
  const b = make("brick-brewpub", "PUB", 3, 7),
    fx = new ParticlePool(),
    g = new Graphics();
  const tank = b.fixtures.find((f) => f.kind === "dairy-vat")!;
  expect(art.fixture(g, b, tank, 0.23, 1)).toBe(true);
  expect(g.context.instructions.length).toBeGreaterThan(0);
  const hit = () => applyFixtureDamage(b, tank, 9999, 1, 0, fx, []);
  const first = hit();
  expect(first.frags.length).toBeGreaterThan(0);
  expect(first.cash).toBeGreaterThan(0);
  expect(hit()).toEqual({ cash: 0, frags: [] });
  g.clear();
  art.fixture(g, b, tank, 0.23, 1);
  expect(g.context.instructions).toHaveLength(0);
  g.destroy();
});

it("selects repeatable tenants and keeps the garage on its own renderer", () => {
  const row = () => Array.from({ length: 24 }, (_, x) => style(make("storefront", "LOT", x * 9, 5)).sign);
  expect(row()).toEqual(row());
  expect(new Set(row()).size).toBe(4);
  expect(style(make("storefront", "STATION", 3, 5)).sign).toBe("MART");
  expect(art.has(make("parking-garage", "GARAGE", 3, 5))).toBe(false);
});

it.each(["main-street", "service-station"])(
  "paints the %s approach without adding collision objects",
  (id) => {
    const t = createTown({ seed: 65, testMap: { kind: "asset", assetId: "site:" + id, variant: 0 } });
    const counts = () => [t.buildings.length, t.props.length, t.vehicles.length, t.rubble.length];
    const before = counts();
    for (const snow of [true, false]) {
      const root = new Container();
      art.grounds(root, t, snow);
      expect(root.getLocalBounds().width).toBeGreaterThan(0);
      expect(counts()).toEqual(before);
      root.destroy({ children: true });
    }
  },
);
it.each(["brick-brewpub", "rivertown"])("retires the %s posts even when the foundation remains", (id) => {
  const b = make(id, "BLOCK", 3, 7),
    view = { ...defaultDebugView(), maxFloor: 0 };
  const posts = () => art.sections(b, view, () => 1, true).filter((c) => c.kind === "stub");
  expect(posts().length).toBeGreaterThan(0);
  for (const q of b.roofs) q.state = "gone";
  for (const tile of b.floorTiles) if (tile.floor) tile.state = "gone";
  expect(posts()).toHaveLength(0);
  b.fullyDown = true;
  expect(art.sections(b, view, () => 1, true)).toHaveLength(0);
});
