import { wallPlaneDepth } from "./facadeDetails";
import { Graphics } from "pixi.js";
import { expect, it } from "vitest";
import { createBuildingFromArchetype } from "../structure/building";
import { getBuildingSurfaces } from "./buildingSurfaces";
import { drawHomeWall, stairMounted } from "./homeWalls";
import { address, elevation } from "./homeStyles";
import { fluePanel, housePanel } from "./homeRoofs";
import { chimneyWorld } from "./roofDraw";
import { interiorCmds } from "./interiorDraw";

const make = (id: string, x = 10) =>
  createBuildingFromArchetype(id, "HOUSE", x, 10);
const ids =
  "ranch cottage colonial porch-house side-by-side-duplex manufactured-home farmhouse-rear-wing boarding-house detached-garage walkup stepped-house rowhouse-unit fourplex walkup-block motel-room-block avenue-apartments corner-apartments courtyard-apartment courtyard-midrise garden-apartment-block terrace-apartments stepped-apartments apartment-tower residence-tower crown-apartments twin-residence".split(
    " ",
  );

it.each(ids)(
  "renders %s at its authored width without changing the structure",
  (id) => {
    const b = make(id),
      style = elevation(b)!;
    expect(style[2]).toHaveLength(b.w);
    if (style[3]) expect(style[3]).toHaveLength(b.d);
    const before = JSON.stringify([b.cells, b.roofs, b.fixtures]);
    const g = new Graphics();
    const spans = getBuildingSurfaces(b).walls;
    for (const s of spans.filter((s) => s.floor < 2))
      expect(drawHomeWall(g, b, s, 1)).toBe(true);
    for (const r of b.roofs) housePanel(g, b, r, 1, false, 0x67899a);
    for (const cmd of interiorCmds(b, 1, { maxFloor: 0, reveal: true }))
      cmd.run(g);
    const { x, y, width, height } = g.getLocalBounds();
    expect([x, y, width, height].every(Number.isFinite)).toBe(true);
    expect(width * height).toBeGreaterThan(0);
    expect(JSON.stringify([b.cells, b.roofs, b.fixtures])).toBe(before);
    g.destroy(true);
  },
);

it.each([
  "ranch",
  "cottage",
  "colonial",
  "porch-house",
  "farmhouse-rear-wing",
  "side-by-side-duplex",
])("removes the %s stack only with its own panel", (id) => {
  const b = make(id);
  const host = fluePanel(b)!;
  const other = b.roofs.find((r) => r !== host)!;
  const pose = chimneyWorld(b);
  expect(pose).not.toBeNull();
  other.state = "gone";
  expect(chimneyWorld(b)).toEqual(pose);
  host.state = "falling";
  expect(chimneyWorld(b)).toBeNull();
  host.state = "gone";
  expect(chimneyWorld(b)).toBeNull();
});

it("keeps the dormer on its moving panel and removes it on landing", () => {
  const b = make("cottage"),
    g = new Graphics();
  const panel = b.roofs.find((r) =>
    r.coverage?.some((c) => c.gx === 1 && c.gy === 2),
  )!;
  const render = () => {
    g.clear();
    housePanel(g, b, panel, 1, false, 0x668888);
    return g.context.instructions.length;
  };
  expect(render()).toBeGreaterThan(10);
  const y = g.getLocalBounds().y;
  panel.state = "falling";
  panel.fallT = 0.67;
  expect(render()).toBeGreaterThan(10);
  expect(g.getLocalBounds().y).not.toBe(y);
  panel.state = "gone";
  expect(render()).toBe(0);
  g.destroy(true);
});

it("releases a stair flight if its backing bay is breached", () => {
  const b = make("walkup");
  expect(stairMounted(b)).toBe(true);
  b.grid[0]![b.w - 1]![1]!.state = "breached";
  expect(stairMounted(b)).toBe(false);
});

it("keeps one balcony after its neighbor disappears, even for cached geometry", () => {
  const b = make("fourplex"),
    g = new Graphics();
  const span = getBuildingSurfaces(b).walls.find(
    (s) => s.dir === "south" && s.floor === 1 && s.gx0 <= 1 && s.gx1 >= 2,
  )!;
  const render = (i: number) => {
    g.clear();
    drawHomeWall(g, b, { ...span, gx0: i, gx1: i }, 1);
    return g.context.instructions.length;
  };
  const count = render(2);
  expect(count).toBeGreaterThan(15);
  b.grid[1]![1]![b.d - 1]!.state = "gone";
  expect(render(1)).toBe(0);
  expect(render(2)).toBe(count);
  g.destroy(true);
});

it("uses the address, independent of creation order or subsequent damage", () => {
  const b = make("ranch");
  const seed = address(b);
  b.cells[2]!.state = "gone";
  expect(address(make("ranch", 11))).not.toBe(seed);
  expect(address(b)).toBe(seed);
  expect(address(make("ranch"))).toBe(seed);
  expect(elevation(make("bakery"))).toBeUndefined();
});

it("keeps the walkup stair behind a surviving single-bay front wall", () => {
  const b = make("walkup-block");
  const stair = b.fixtures.find(f => f.kind === "staircase" && !f.floor)!;
  const front = getBuildingSurfaces(b).walls.find(s =>
    s.dir === "south" && s.gy0 === b.d - 1 && !s.floor && !s.gx0
  )!;
  const visible = () => interiorCmds(b, 1, { reveal: true, maxFloor: 0 })
    .filter(c => c.kind === "fixture");
  const before = visible();
  stair.broken = true;
  const remaining = new Set(visible().map(c => c.depth));
  const removed = before.filter(c => !remaining.has(c.depth));
  expect(removed).toHaveLength(1);
  expect(removed[0]!.depth).toBeLessThan(wallPlaneDepth(b, { ...front, gx1: 0 }));
});
