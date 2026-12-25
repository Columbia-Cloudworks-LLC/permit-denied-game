import { Graphics } from "pixi.js";
import { expect, it } from "vitest";
import { createBuildingFromArchetype } from "../structure/building";
import { ARCHETYPES } from "../world/archetypes";
import { flatRoofDecks, getBuildingSurfaces } from "./buildingSurfaces";
import { civicEntry, civicWall } from "./civicFacade";
import { roofCoverage } from "../structure/roof";
import { raisedSanctuary } from "../structure/rooftop";
import { sanctuaryBounds } from "./civicStyle";
import { synagogueRoof } from "./synagogueRoof";

const roster = ARCHETYPES.filter((a) => a.traits?.use?.includes("synagogue"));
const make = (id: string) => createBuildingFromArchetype(id, "TEST", 0, 0);

it("offers ten synagogue designs in the campaign catalog", () => {
  expect(roster).toHaveLength(10);
  expect(new Set(roster.map((a) => a.traits!.form![0])).size).toBe(10);
  for (const a of roster)
    expect(a.campaign?.urbanBands?.length).toBeGreaterThan(0);
});

it.each(roster.map((a) => a.id))(
  "anchors the %s entrance to intact frontage",
  (id) => {
    const b = make(id),
      g = new Graphics();
    for (const wall of getBuildingSurfaces(b).walls) civicWall(g, b, wall, 1);
    const entry = () => civicEntry(b, b.floors - 1);
    entry()!.draw(g, 1);
    expect(g.getLocalBounds().width).toBeGreaterThan(0);
    const door = b.cells.find((c) => c.doorS && !c.floor)!;
    door.state = "breached";
    expect(entry()).toBeUndefined();
    g.destroy();
  },
);

it.each([
  ["campus", 1],
  ["moorish", 2],
  ["classical", 1],
  ["byzantine", 1],
  ["modern", 1],
] as const)(
  "draws %s raised roofs once across merged deck boundaries",
  (form, count) => {
    const b = make("synagogue-" + form),
      g = new Graphics();
    const drawn = flatRoofDecks(b).decks.filter((d) => {
      g.clear();
      synagogueRoof(g, b, d, 1, false);
      return g.getLocalBounds().width > 0;
    });
    expect(drawn).toHaveLength(count);
    g.destroy();
  },
);

it("retains one dome after an edge hit and removes it when its central support fails", () => {
  const b = make("synagogue-byzantine");
  const g = new Graphics();
  const count = () => flatRoofDecks(b).decks.filter(deck => {
    g.clear();
    synagogueRoof(g, b, deck, 1, false);
    return g.getLocalBounds().width > 0;
  }).length;
  const remove = (x: number, y: number) => {
    b.roofs.find(r => roofCoverage(r).some(c => c.gx === x && c.gy === y))!.state = "gone";
    b.visualRevision++;
  };
  remove(4, b.d - 1);
  expect(count()).toBe(1);
  remove(4, 4);
  expect(count()).toBe(0);
  g.destroy();
});

it("keeps the campus roof visible beyond its northern owner deck", () => {
  const b = createBuildingFromArchetype("synagogue-campus", "TEST", 12, 14);
  const g = new Graphics();
  const owner = flatRoofDecks(b).decks.find(deck => {
    g.clear();
    synagogueRoof(g, b, deck, 1, false);
    return g.getLocalBounds().width > 0;
  })!;
  expect(raisedSanctuary(b)).toBe(true);
  const bounds = sanctuaryBounds(b, owner.z);
  expect(owner.gy1).toBeLessThan(7);
  expect(bounds.y + bounds.d).toBeGreaterThanOrEqual(b.y + 8 * b.cellSize);
  expect(bounds.x + bounds.w).toBeGreaterThanOrEqual(owner.x1);
  expect(bounds.z1).toBeGreaterThanOrEqual(owner.z + 1.61);
  g.destroy();
});
