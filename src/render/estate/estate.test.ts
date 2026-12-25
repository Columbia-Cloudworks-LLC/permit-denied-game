import { Graphics, Container } from "pixi.js";
import { expect, it } from "vitest";
import { createBuildingFromArchetype } from "../../structure/building";
import { createTown } from "../../world/town";
import { getBuildingSurfaces, flatRoofDecks } from "../buildingSurfaces";
import { facadeDetailCommand } from "../facadeDetails";
import { drawWallSpan } from "../facadeDraw";
import { drawRoofBay } from "../roofDraw";
import { drawFlatDeck } from "../roofFinish";
import { interiorCmds } from "../interiorDraw";
import type { RenderFrame } from "../renderFrame";
import type { ForestGarnish } from "../forestCanopy";
import {
  bind,
  family,
  style,
  house,
  wing,
  coach,
  gate,
  utility,
  finishes,
} from "./style";
import { clearGarden, plant, borders } from "./grove";
import { entry } from "./front";
import { estateOrigin, grounds } from "./grounds";
import "./install";

const profiles = [
  ["US-WV", "temperate", "atlantic"],
  ["US-GA", "humid-south", "south"],
  ["US-IL", "great-plains", "prairie"],
  ["US-CO", "alpine", "alpine"],
  ["US-AZ", "sonoran-desert", "villa"],
] as const;
const make = (id: string) => createBuildingFromArchetype(id, "Test", 13, 42);
it.each(profiles)(
  "keeps %s consistent between wings, independent of county microclimate",
  (state, climate, expected) => {
    expect(family(state, "subarctic")).toBe(expected);
    expect(family(undefined, climate)).toBe(expected);
    const t = createTown({
      testMap: { kind: "asset", assetId: "site:governors-estate", variant: 0 },
      seed: 65,
    });
    t.estateRegion = state;
    bind(t);
    expect(new Set(t.buildings.map(style))).toEqual(new Set([expected]));
    const root = new Container();
    grounds(root, t, false);
    grounds(root, t, true);
    expect(root.children).toHaveLength(2);
    expect(root.getLocalBounds().width).toBeGreaterThan(0);
    root.destroy({ children: true });
  },
);

it.each([house, wing, coach, gate, utility])(
  "renders %s shells, snow and rooms within the same simulation footprint",
  (id) => {
    const b = make(id),
      g = new Graphics();
    const original = () =>
      JSON.stringify([
        b.cells,
        b.roofs,
        b.rooftop,
        b.fixtures,
        b.floorTiles,
        b.facadeDetails,
      ]);
    const saved = original();
    for (const [state] of profiles) {
      const t = createTown({
        testMap: { kind: "asset", assetId: "building:" + id, variant: 0 },
      });
      t.estateRegion = state;
      t.buildings = [b];
      bind(t);
      expect(estateOrigin(t)).toBeUndefined();
      for (const snow of [false, true]) {
        g.clear();
        for (const wall of getBuildingSurfaces(b).walls)
          drawWallSpan(g, b, wall, 1, true, true);
        const { decks, loose } = flatRoofDecks(b);
        for (const d of decks)
          drawFlatDeck(g, b, d, { alpha: 1, detail: true, snow });
        for (const r of loose) drawRoofBay(g, b, r, 1, snow);
        for (const c of interiorCmds(b, 1, { reveal: true, maxFloor: 1 }))
          c.run(g);
        entry(b, 2, style(b)!)?.draw(g, 1);
        const bounds = g.getLocalBounds();
        expect(bounds.height).toBeGreaterThan(0);
        expect(Number.isFinite(bounds.width)).toBe(true);
      }
    }
    expect(original()).toBe(saved);
    g.destroy(true);
  },
);
it.each(profiles)(
  "hinges the %s roof and loses each ornament with its panel",
  (state) => {
    const b = make(house),
      g = new Graphics();
    const t = createTown({
      testMap: { kind: "asset", assetId: "building:" + house, variant: 0 },
    });
    t.buildings = [b];
    t.estateRegion = state;
    bind(t);
    for (const r of b.roofs) {
      const paint = () => {
        g.clear();
        drawRoofBay(g, b, r, 1, false);
        return g.getLocalBounds().y;
      };
      const top = paint();
      r.state = "falling";
      r.fallT = 0.64;
      expect(paint()).not.toBe(top);
      r.state = "gone";
      paint();
      expect(g.context.instructions).toHaveLength(0);
    }
    g.destroy(true);
  },
);

it("lowers the gallery at a cutaway or missing lintel and loses it with the jamb", () => {
  const b = make(house);
  const portico = (f = 2) => entry(b, f, "south");
  expect(portico()!.z1).toBeGreaterThan(portico(1)!.z1);
  b.grid[2]![3]![6]!.state = "gone";
  expect(portico()!.z1).toBe(portico(1)!.z1);
  b.grid[0]![4]![6]!.state = "gone";
  expect(portico()).toBeUndefined();
  expect(Object.keys(finishes)).toHaveLength(5);
});
it.each([house, wing, gate])("chips the %s steps before the entry loses its support", id => {
  const b = make(id);
  const c = b.grid[0]![id === gate ? 2 : 4]![b.d-1]!;
  const g = new Graphics();
  const draw = () => {
    g.clear();
    entry(b, 0, "atlantic")!.draw(g, 1);
    return g.context.instructions.length;
  };
  const intact = draw();
  c.hp *= .75;
  expect(draw()).toBeGreaterThan(intact);
  c.state = "cracked";
  expect(entry(b, 0, "atlantic")).toBeUndefined();
  g.destroy();
});
it("keeps the remaining pair of coach doors on its own supports", () => {
  const b = make(coach);
  const doors = b.facadeDetails.filter((d) => d.kind === "roll-up-door");
  expect(doors).toHaveLength(2);
  const g = new Graphics();
  for (const d of doors) facadeDetailCommand(b, d)!.run(g);
  expect(g.context.instructions.length).toBeGreaterThan(30);
  const d = doors[0]!;
  for (let i = 0; i < d.width; i++) b.grid[0]![d.gx + i]![d.gy]!.state = "gone";
  expect(facadeDetailCommand(b, d)).toBeNull();
  expect(facadeDetailCommand(b, doors[1]!)).not.toBeNull();
  g.destroy(true);
});
it("opens the garden at both forest zoom levels without discarding the neighbouring canopy", () => {
  const t = createTown({
    testMap: { kind: "asset", assetId: "site:governors-estate", variant: 0 },
  });
  const { x, y } = estateOrigin(t)!;
  const trees: ForestGarnish[] = [];
  plant(t);
  const submit = (p: ForestGarnish) => trees.push(p);
  const frame = {
    town: t,
    dozer: { x: 0, y: 0 },
    showPlayer: false,
  } as RenderFrame;
  borders(frame, submit);
  const first = trees.slice();
  expect(first.length).toBeGreaterThan(50);
  trees.length = 0;
  plant(t);
  borders(frame, submit);
  expect(trees).toEqual(first);
  const visitor = { ...trees[0]!, x: x - 5 };
  trees.push(visitor);
  const strips = [{ x: x - 2, y: y + 5, w: 80, d: 2 }];
  clearGarden(t, trees, strips);
  expect(trees).toEqual([visitor]);
  expect(strips).toEqual([
    { x: x - 2, y: y + 5, w: 3, d: 2 },
    { x: x + 70, y: y + 5, w: 8, d: 2 },
  ]);
  frame.showPlayer = true;
  frame.dozer.x = first[0]!.x;
  frame.dozer.y = first[0]!.y;
  trees.length = 0;
  borders(frame, submit);
  expect(trees).not.toContainEqual(first[0]);
});
