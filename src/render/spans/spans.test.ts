import { Graphics } from "pixi.js";
import { expect, it } from "vitest";
import { ParticlePool } from "../../fx/particles";
import { createBuildingFromArchetype as make, applyCellDamage, startFall, stepStructures } from "../../structure/building";
import { floorIndex } from "../../structure/floorIndex";
import { facadeDetailSupports } from "../../structure/facadeDetails";
import { roofCoverage, displacedRoofVerts } from "../../structure/roof";
import { rooftopSupports } from "../../structure/rooftop";
import { getBuildingSurfaces } from "../buildingSurfaces";
import { interiorCmds, drawInteriorFixture, roofCommandDepth } from "../interiorDraw";
import { storeys } from "../storeys";
import "../installStoreys";
import * as art from "./art";
import { cold, freight, store, hub, recycle, steel, works } from "./style";
const halls = [cold, freight, store, hub, recycle, steel, works];

it.each(halls)("paints the real dimensions and every occupied floor of %s without changing play", (id) => {
  const b = make(id, "LOADING", 23, 12),
    g = new Graphics();
  const snapshot = () =>
    JSON.stringify([b.cells, b.floorTiles, b.roofs, b.fixtures, b.rooftop, b.facadeDetails, b.visualRevision]);
  const before = snapshot();
  expect(storeys(b)?.frame).toBe(art.frame);
  for (const s of getBuildingSurfaces(b).walls) {
    g.clear();
    expect(art.wall(g, b, s, 1, true)).toBe(true);
    expect(g.getLocalBounds().width).toBeGreaterThan(0);
  }
  for (let f = 0; f < b.floors; f++) {
    const cmds = interiorCmds(b, 1, { reveal: true, maxFloor: f });
    expect(cmds.every((c) => c.floor <= f)).toBe(true);
    const level = cmds.filter((c) => c.floor === f);
    expect(level.some((c) => c.kind === "floor")).toBe(true);
    expect(level.some((c) => c.kind === "fixture")).toBe(true);
    g.clear();
    for (const c of level) c.run(g);
    expect(g.getLocalBounds().height).toBeGreaterThan(0);
  }
  for (const q of b.fixtures) {
    g.clear();
    expect(art.fixture(g, b, q, 0.1, 1)).toBe(true);
    expect(g.getLocalBounds().width).toBeGreaterThan(0);
  }
  for (const r of b.roofs) {
    g.clear();
    art.frame(g, b, r, 0.8, true);
    expect(g.getLocalBounds().height).toBeGreaterThan(0);
    g.clear();
    expect(art.panel(g, b, r, 1, false, true)).toBe(true);
    art.panel(g, b, r, 0.5, true, false);
    expect(Number.isFinite(g.getLocalBounds().width)).toBe(true);
  }
  expect(snapshot()).toEqual(before);
  g.destroy();
});

it.each(halls)("releases one %s bearing without duplicating the adjacent joist", (id) => {
  const b = make(id, "BAY", 4, 7),
    g = new Graphics();
  const r = b.roofs.find((r) =>
    r.support.some((s) => roofCoverage(r).some((q) => q.gx === s.gx && q.gy === s.gy)),
  )!;
  const s = r.support.find((s) => roofCoverage(r).some((q) => q.gx === s.gx && q.gy === s.gy))!;
  const c = b.grid[r.floor][s.gx][s.gy];
  const draw = () => {
    g.clear();
    art.frame(g, b, r, 1, true);
    return g.context.instructions.length;
  };
  const before = draw();
  c.state = "gone";
  expect(draw()).toBeLessThan(before);
  expect(draw()).toBeGreaterThan(0);
  const top = g.getLocalBounds().y;
  r.state = "falling";
  r.fallT = 0.64;
  r.fallDx = 0.17;
  r.fallDy = 0.21;
  draw();
  expect(g.getLocalBounds().y).toBeGreaterThan(top);
  r.state = "gone";
  expect(draw()).toBe(0);
  art.panel(g, b, r, 1, false, true);
  expect(g.context.instructions).toHaveLength(0);
  art.frame(
    g,
    b,
    b.roofs.find((q) => q !== r)!,
    1,
    true,
  );
  expect(g.context.instructions.length).toBeGreaterThan(0);
  g.destroy();
});

it.each(halls)("removes %s stock and even its contact shadow after the last slab goes", (id) => {
  const b = make(id, "STOCK", 2, 5),
    q = b.fixtures.at(-1)!,
    g = new Graphics();
  drawInteriorFixture(g, b, q, 1, true);
  expect(g.context.instructions.length).toBeGreaterThan(0);
  g.clear();
  q.broken = true;
  drawInteriorFixture(g, b, q, 1, true);
  expect(g.context.instructions).toHaveLength(0);
  q.broken = false;
  for (const s of q.support) floorIndex(b).at(q.floor, s.gx, s.gy)!.state = "gone";
  drawInteriorFixture(g, b, q, 1, true);
  expect(g.context.instructions).toHaveLength(0);
  g.destroy();
});

it("keeps a mounted chiller in front of the sheet sorted over a long cold case", () => {
  const b = make(cold, "ICE", 6, 4);
  for (const q of b.rooftop) {
    const list = rooftopSupports(b, q);
    expect(list.length).toBeGreaterThan(0);
    for (const r of list)
      expect(art.mountDepth(b, q)).toBeGreaterThan(roofCommandDepth(b, r, displacedRoofVerts(r)));
    q.state = "falling";
    expect(art.mountDepth(b, q)).toBe(-Infinity);
  }
});
it("takes down a roof sign when only the far end loses its sheet", () => {
  const b = make(cold, "SIGN", 2, 1),
    d = b.facadeDetails.find((q) => q.kind === "rooftop-sign")!;
  expect(art.retain(b, d, true)).toBe(true);
  expect(art.retain(b, d, false)).toBe(false);
  const end = b.roofs.find((r) => roofCoverage(r).some((c) => c.gx === d.gx + d.width - 1 && c.gy === d.gy))!;
  end.state = "sagging";
  expect(art.retain(b, d, true)).toBe(false);
});
it("loses the recycling lettering with a single damaged mounting point", () => {
  const b = make(recycle, "YARD", 7, 3),
    fx = new ParticlePool();
  const d = b.facadeDetails.find((q) => q.kind === "signboard")!;
  expect(art.retain(b, d, true)).toBe(true);
  const cell = facadeDetailSupports(b, d)[1];
  applyCellDamage(b, cell, 9999, 0, -1, fx, []);
  for (let j = 0; j < 90; j++) stepStructures([b], 1 / 60, fx, []);
  expect(art.retain(b, d, true)).toBe(false);
});
it.each(["parking-garage", "sawtooth-factory", "office-compact-twelve", "needle-office"])(
  "leaves %s with its own renderer",
  (id) => {
    expect(art.has(make(id, "CONTROL", 12, 15))).toBe(false);
  },
);
it.each(halls)("drops the fractured %s corner with its cell, keeping the adjacent face", (id) => {
  const b = make(id, "DAMAGE", 2, 6),
    g = new Graphics();
  const span = getBuildingSurfaces(b).walls.find((s) => s.floor === 0 && s.dir === "south" && s.gx1 === b.w - 1)!;
  const c = b.grid[0][span.gx1][span.gy0];
  const draw = () => {
    g.clear();
    art.wall(g, b, { ...span, gx0: c.gx }, 1, true);
    return g.context.instructions.length;
  };
  expect(draw()).toBeGreaterThan(0);
  c.state = "cracked";
  expect(draw()).toBeGreaterThan(0);
  c.state = "falling";
  expect(draw()).toBe(0);
  c.fallT = 0.45;
  art.fallingWall(g, b, c, 0.8);
  expect(g.getLocalBounds().height).toBeGreaterThan(0);
  c.state = "gone";
  expect(draw()).toBe(0);
  art.wall(g, b, { ...span, gx0: c.gx - 1, gx1: c.gx - 1 }, 1, true);
  expect(g.getLocalBounds().height).toBeGreaterThan(0);
  g.destroy();
});

it.each(["intact", "cracked"] as const)("keeps both %s loft faces in place as the replay starts the drop", (state) => {
  const b = make(works, "LOFT", 2, 6);
  const c = b.grid[1][b.w-1][b.d-1];
  const g = new Graphics();
  b.victoryReplay = true;
  c.state = state;
  c.sag = state === "cracked" ? 1 : 0;
  for (const dir of ["east", "south"] as const) {
    const s = getBuildingSurfaces(b).walls.find(w =>
      w.floor === c.floor && w.dir === dir && w.gx1 === c.gx && w.gy1 === c.gy)!;
    art.wall(g,b,{...s,gx0:c.gx,gy0:c.gy},1,true);
  }
  const count = g.context.instructions.length;
  const y = g.getLocalBounds().y;
  expect(count).toBeGreaterThan(20);
  startFall(b, c, new ParticlePool(), []);
  g.clear();
  art.fallingWall(g,b,c,1);
  expect(g.context.instructions.length).toBe(count);
  expect(g.getLocalBounds().y).toBeCloseTo(y);
  c.fallT = .8;
  g.clear();
  art.fallingWall(g,b,c,1);
  expect(g.getLocalBounds().y).toBeGreaterThan(y);
  g.destroy();
});

it("retires the dispatch board with its own wall or floor without erasing the adjacent console", () => {
  const b = make(hub, "DISPATCH", 7, 5),
    g = new Graphics();
  const board = b.grid[1][b.w - 5][b.d - 4],
    desk = b.grid[1][b.w - 6][b.d - 4];
  const paint = (cell: typeof board) => {
    g.clear();
    art.lining(g, b, cell, 1);
    return g.context.instructions.length;
  };
  const full = paint(board),
    neighbor = paint(desk);
  expect(full).toBeGreaterThan(0);
  expect(neighbor).toBeGreaterThan(0);
  floorIndex(b).at(1, board.gx, board.gy)!.state = "gone";
  expect(paint(board)).toBeLessThan(full);
  board.state = "gone";
  expect(paint(board)).toBe(0);
  expect(paint(desk)).toEqual(neighbor);
  g.destroy();
});
