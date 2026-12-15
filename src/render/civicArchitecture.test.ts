import { Graphics } from "pixi.js";
import { expect, it } from "vitest";
import { createBuildingFromArchetype } from "../structure/building";
import { roofCoverage } from "../structure/roof";
import { rooftopSupports } from "../structure/rooftop";
import { flatRoofDecks, getBuildingSurfaces } from "./buildingSurfaces";
import { civicEntry, civicWall } from "./civicFacade";
import { civicDeck, civicRidge } from "./civicRoof";
import { civic } from "./civicStyle";
import { drawWallSpan } from "./facadeDraw";
import { interiorCmds } from "./interiorDraw";
import { drawFlatDeck } from "./roofFinish";
import { drawRoofBay } from "./roofDraw";
import { drawRooftopFixture } from "./rooftopDraw";

const make = (id: string) => createBuildingFromArchetype(id, "PUBLIC", 10, 10);
const ids = [
  "county-sheriff-office",
  "district-police-station",
  "guard-fob",
  "incident-command-post",
  "police-headquarters",
  "sheriff-substation",
  "state-patrol-barracks",
  "city-hall",
  "clock-hall",
  "community-hall",
  "civic",
  "permit-office",
  "post-office",
  "township-hall",
  "village-hall",
  "civic-records-tower",
  "branch-library",
  "neighborhood-clinic",
  "school-classroom-wing",
];

it.each(ids)(
  "draws the full %s and exposed rooms without changing simulation state",
  (id) => {
    const b = make(id),
      g = new Graphics();
    const model = () =>
      JSON.stringify([b.cells, b.roofs, b.fixtures, b.floorTiles, b.rooftop]);
    const original = model();
    const render = () => {
      g.clear();
      for (const s of getBuildingSurfaces(b).walls)
        drawWallSpan(g, b, s, 1, true);
      const plan = flatRoofDecks(b);
      for (const d of plan.decks)
        drawFlatDeck(g, b, d, { alpha: 1, detail: true, snow: false });
      for (const r of plan.loose) drawRoofBay(g, b, r, 1);
      for (const f of b.rooftop) drawRooftopFixture(g, b, f, 1, true);
      civicEntry(b, b.floors - 1)!.draw(g, 1);
      for (const cmd of interiorCmds(b, 1, { maxFloor: 0, reveal: true }))
        cmd.run(g);
      const { x, y, width, height } = g.getLocalBounds();
      expect([x, y, width, height].every(Number.isFinite)).toBe(true);
      expect(width * height).toBeGreaterThan(0);
      return [x, y, width, height, g.context.instructions.length];
    };
    expect(render()).toEqual(render());
    expect(model()).toBe(original);
    g.destroy(true);
  },
);

it.each(ids)("only leaves the %s entrance on its original supports", (id) => {
  const b = make(id),
    style = civic(b)!;
  const entry = () => civicEntry(b, 10);
  const x = entry()!.x;
  b.grid[0]![0]![b.d - 1]!.state = "gone";
  expect(entry()!.x).toBe(x);
  for (let i = style.start; i < style.start + style.width; i++) {
    const c = b.grid[0]![i]![b.d - 1]!;
    c.state = "cracked";
    expect(entry()).toBeUndefined();
    c.state = "gone";
    expect(entry()).toBeUndefined();
    c.state = "intact";
  }
});

it("shortens the city portico on a cutaway or loss of its upper wall", () => {
  const b = make("city-hall");
  const low = civicEntry(b, 0)!;
  expect(civicEntry(b, 1)!.z1).toBeGreaterThan(low.z1);
  b.grid[1]![4]![b.d - 1]!.state = "falling";
  expect(civicEntry(b, 1)!.z1).toBe(low.z1);
});

it("does not repaint a breached arch or an unrelated building with a civic theme", () => {
  const other = make("ranch");
  other.theme = "civic";
  expect(civic(other)).toBeUndefined();
  const b = make("branch-library"),
    g = new Graphics();
  const span = getBuildingSurfaces(b).walls.find(
    (s) => s.dir === "south" && s.floor === 0,
  )!;
  const bay = { ...span, gx1: span.gx0 };
  civicWall(g, b, bay, 1);
  expect(g.context.instructions.length).toBeGreaterThan(0);
  g.clear();
  b.grid[0]![bay.gx0]![bay.gy0]!.state = "breached";
  civicWall(g, b, bay, 1);
  expect(g.context.instructions).toHaveLength(0);
  g.destroy(true);
});

it.each(["community-hall", "village-hall"])(
  "hinges the %s ridge detail with its original panel",
  (id) => {
    const b = make(id),
      g = new Graphics();
    const r = b.roofs.find(
      (r) =>
        r.ridge &&
        r.floor === b.floors - 1 &&
        roofCoverage(r).some((c) => c.gx === 4 && c.gy === 4),
    )!;
    const render = () => {
      g.clear();
      civicRidge(g, b, r, 1, false);
      return g.context.instructions.length;
    };
    const count = render();
    expect(count).toBeGreaterThan(0);
    const top = g.getLocalBounds().y;
    r.state = "falling";
    r.fallT = 0.65;
    expect(render()).toBe(count);
    expect(g.getLocalBounds().y).not.toBe(top);
    r.state = "gone";
    expect(render()).toBe(0);
    g.destroy(true);
  },
);

it("keeps a roof light on the loose panel beside a breach and drops it with that panel", () => {
  const b = make("branch-library"),
    g = new Graphics();
  const gx = 4,
    gy = 1;
  const deck = flatRoofDecks(b).decks.find(
    (d) =>
      d.floor === 1 && d.gx0 <= gx && d.gx1 >= gx && d.gy0 <= gy && d.gy1 >= gy,
  )!;
  civicDeck(g, b, { ...deck, gx0: gx, gx1: gx, gy0: gy, gy1: gy }, 1, false);
  const count = g.context.instructions.length;
  expect(count).toBeGreaterThan(0);
  const panel = (x: number) =>
    b.roofs.find(
      (r) =>
        r.floor === 1 && roofCoverage(r).some((c) => c.gx === x && c.gy === gy),
    )!;
  panel(3).state = "gone";
  const r = panel(4);
  const render = () => {
    g.clear();
    civicDeck(g, b, r, 1, false);
    return g.context.instructions.length;
  };
  expect(render()).toBe(count);
  const top = g.getLocalBounds().y;
  r.state = "falling";
  r.fallT = 0.63;
  expect(render()).toBe(count);
  expect(g.getLocalBounds().y).not.toBe(top);
  r.state = "gone";
  expect(render()).toBe(0);
  g.destroy(true);
});

it("loses the dome with the bulkhead and the reading desk with its fixture", () => {
  const b = make("city-hall"),
    g = new Graphics();
  const gear = b.rooftop.find((f) => f.kind === "bulkhead")!;
  drawRooftopFixture(g, b, gear, 1, true);
  expect(g.context.instructions.length).toBeGreaterThan(50);
  for (const panel of rooftopSupports(b, gear)) panel.state = "gone";
  g.clear();
  drawRooftopFixture(g, b, gear, 1, true);
  expect(g.context.instructions).toHaveLength(0);
  g.destroy(true);
  const library = make("branch-library");
  const fixtures = () =>
    interiorCmds(library, 1, { maxFloor: 0, reveal: true }).filter(
      (c) => c.kind === "fixture",
    );
  const count = fixtures().length;
  library.fixtures.find((f) => !f.floor && f.kind === "table")!.broken = true;
  expect(fixtures()).toHaveLength(count - 1);
});
