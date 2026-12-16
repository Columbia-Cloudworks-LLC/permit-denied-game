import { Container, Graphics } from "pixi.js";
import { expect, it } from "vitest";
import { defaultDebugView } from "../../debug/view";
import { ParticlePool } from "../../fx/particles";
import {
  applyCellDamage,
  createBuildingFromArchetype as make,
  stepStructures,
} from "../../structure/building";
import { floorIndex } from "../../structure/floorIndex";
import { applyFixtureDamage } from "../../structure/interior";
import { createTown } from "../../world/town";
import { getBuildingSurfaces, flatRoofDecks } from "../buildingSurfaces";
import { interiorCmds } from "../interiorDraw";
import { storeys } from "../storeys";
import "../installStoreys";
import * as art from "./art";
import { core, slab, twins, studio, court, archive, exchange } from "./style";
import { panePresent } from "./elevations";
import { hasLanding } from "./sections";
const ids = [twins, slab, archive, studio, exchange, court];

it.each(ids)(
  "draws %s returns, roof edges and every exposed storey without changing simulation state",
  (id) => {
    const b = make(id, "TEST", 3, 5),
      g = new Graphics();
    const snapshot = () =>
      JSON.stringify([
        b.cells,
        b.floorTiles,
        b.fixtures,
        b.roofs,
        b.rooftop,
        b.coreCollapse,
        b.visualRevision,
      ]);
    const before = snapshot();
    expect(storeys(b)?.has(b)).toBe(true);
    expect(flatRoofDecks(b).loose).toEqual(b.roofs);
    for (const s of getBuildingSurfaces(b).walls) {
      g.clear();
      expect(art.wall(g, b, s, 1, true)).toBe(true);
      expect(g.getLocalBounds().width).toBeGreaterThan(0);
    }
    for (const roof of b.roofs) {
      g.clear();
      expect(art.panel(g, b, roof, 1, false, true)).toBe(true);
      expect(art.panel(g, b, roof, 0.6, true, false)).toBe(true);
      expect(Number.isFinite(g.getLocalBounds().height)).toBe(true);
    }
    const coreFloors = b.coreCollapse!.floors;
    expect(coreFloors).toHaveLength(b.floors);
    for (let f = 0; f < b.floors; f++) {
      const view = { ...defaultDebugView(), roofs: false, reveal: true, maxFloor: f };
      const cmds = [...interiorCmds(b, 1, view), ...art.sections(b, view, () => 1, true)];
      expect(cmds.every((c) => c.floor <= f)).toBe(true);
      const selected = cmds.filter((c) => c.floor === f);
      for (const kind of ["floor", "fixture", "partition", "stub"])
        expect(selected.some((c) => c.kind === kind)).toBe(true);
      g.clear();
      for (const c of selected) c.run(g);
      expect(g.getLocalBounds().height).toBeGreaterThan(0);
      g.clear();
      expect(art.shell(g, b, coreFloors[f], -0.8, 0.2)).toBe(true);
      expect(g.getLocalBounds().width).toBeGreaterThan(0);
      g.clear();
      art.shell(g, b, coreFloors[f], -3, 0);
      expect(g.context.instructions).toHaveLength(0);
    }
    expect(snapshot()).toEqual(before);
    g.destroy();
  },
);
it.each(ids)("removes %s glass on cracking, then frame and canopy on breach", (id) => {
  const b = make(id, "DOOR", 2, 3),
    g = new Graphics(),
    fx = new ParticlePool();
  const gx = Math.floor(b.w / 2);
  const front = getBuildingSurfaces(b).walls.find(
    (s) => s.dir === "south" && s.floor === 0 && s.gx0 <= gx && s.gx1 >= gx,
  )!;
  const span = { ...front, gx0: gx, gx1: gx };
  const c = b.grid[0][gx][b.d - 1];
  const count = () => {
    g.clear();
    art.wall(g, b, span, 1, true);
    return g.context.instructions.length;
  };
  expect(panePresent(c)).toBe(true);
  const intact = count();
  applyCellDamage(b, c, c.maxHp * 0.48, 0, -1, fx, []);
  expect(panePresent(c)).toBe(false);
  expect(count()).toBeLessThan(intact);
  expect(count()).toBeGreaterThan(0);
  applyCellDamage(b, c, 999, 0, -1, fx, []);
  expect(count()).toBe(0);
  g.destroy();
});
it.each(ids)(
  "drops %s furnishings with their own tiles and retires the upper flight on loss of the next landing",
  (id) => {
    const b = make(id, "DESK", 5, 6),
      idx = floorIndex(b),
      { x, y } = core(b),
      f = 3;
    const view = { ...defaultDebugView(), maxFloor: f };
    const draw = () => art.sections(b, view, () => 1, true);
    expect(b.fixtures.some((q) => q.floor >= 3)).toBe(false);
    expect(draw().some((c) => c.kind === "fixture")).toBe(true);
    expect(hasLanding(b, x - 1, y, f)).toBe(true);
    idx.at(f + 1, x - 1, y)!.state = "gone";
    expect(hasLanding(b, x - 1, y, f)).toBe(false);
    const level = idx.byFloor[f];
    expect(draw().filter((c) => c.kind === "floor")).toHaveLength(level.length);
    for (const tile of level) tile.state = "gone";
    expect(draw()).toHaveLength(0);
  },
);
it("keeps equipment on the moving roof only and awards a desk once", () => {
  const b = make(slab, "CLOSE", 3, 4),
    fx = new ParticlePool(),
    g = new Graphics();
  const desk = b.fixtures.find((q) => q.kind === "office-desk")!;
  const hit = () => applyFixtureDamage(b, desk, 9999, 1, 0, fx, []);
  const first = hit();
  expect(first.cash).toBeGreaterThan(0);
  expect(first.frags.length).toBeGreaterThan(0);
  expect(hit()).toEqual({ cash: 0, frags: [] });
  art.fixture(g, b, desk, 0.23, 1);
  expect(g.context.instructions).toHaveLength(0);
  const roof = b.roofs[0];
  art.panel(g, b, roof, 1, false, true);
  const top = g.getLocalBounds().y;
  g.clear();
  roof.state = "falling";
  roof.fallT = 0.51;
  art.panel(g, b, roof, 1, false, true);
  expect(g.getLocalBounds().y).not.toBe(top);
  g.clear();
  roof.state = "gone";
  expect(art.panel(g, b, roof, 1, false, true)).toBe(false);
  expect(g.context.instructions).toHaveLength(0);
  g.destroy();
});
it("drops the standing office interior during terminal failure and keeps the lobby gone through settlement", () => {
  const b = make(twins, "TEST", 3, 4),
    fx = new ParticlePool(),
    view = { ...defaultDebugView(), maxFloor: 2 };
  const draw = () => art.sections(b, view, () => 1, true);
  for (const c of b.cells) if (!c.floor) applyCellDamage(b, c, 9999, 1, 0, fx, []);
  for (let i = 0; i < 95; i++) stepStructures([b], 1 / 60, fx, []);
  expect(b.coreCollapse?.phase).toBe("falling");
  expect(draw()).toHaveLength(0);
  for (let i = 0; i < 240; i++) stepStructures([b], 1 / 60, fx, []);
  expect(b.coreCollapse?.phase).toBe("settled");
  expect(draw()).toHaveLength(0);
});
it("leaves the garage, hotel and plaza collision inventory alone", () => {
  expect(storeys(make("parking-garage", "G", 1, 2))).toBeUndefined();
  const hotel = make("hotel-podium", "H", 3, 4);
  expect(storeys(hotel)?.has(hotel)).toBe(true);
  expect(art.has(hotel)).toBe(false);
  const town = createTown({
    seed: 65,
    testMap: { kind: "asset", assetId: "site:office-pair-plaza", variant: 0 },
  });
  const original = () => [town.buildings.length, town.props.length, town.vehicles.length, town.rubble.length];
  const before = original();
  expect(town.buildings.filter(art.has)).toHaveLength(3);
  for (const snow of [true, false]) {
    const root = new Container();
    art.grounds(root, town, snow);
    expect(root.getLocalBounds().width).toBeGreaterThan(0);
    expect(original()).toEqual(before);
    root.destroy({ children: true });
  }
});
