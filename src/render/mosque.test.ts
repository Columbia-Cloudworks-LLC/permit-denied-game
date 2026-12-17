import { Graphics } from "pixi.js";
import { expect, it } from "vitest";
import { createBuildingFromArchetype } from "../structure/building";
import { ARCHETYPES } from "../world/archetypes";
import { flatRoofDecks, getBuildingSurfaces } from "./buildingSurfaces";
import { drawWallSpan } from "./facadeDraw";
import "./installMosques";
import { mosqueArt } from "./mosqueRegistry";

const { mosqueRoof } = mosqueArt!;

const mosques = ARCHETYPES.filter((a) => a.traits?.use?.includes("mosque"));

it("groups ten mosque plans in one low-weight family", () => {
  expect(mosques).toHaveLength(10);
  for (const a of mosques) {
    expect(a.campaign?.family).toBe("mosque");
    expect(a.campaign?.maxRepeats).toBe(1);
    expect(Math.max(...Object.values(a.campaign!.levels))).toBeLessThan(1);
  }
});

it.each(mosques)("draws $id on merged and individual supports", ({ id }) => {
  const b = createBuildingFromArchetype(id, "MOSQUE", 10, 10);
  const g = new Graphics();
  const snapshot = JSON.stringify([b.cells, b.roofs]);
  for (const s of getBuildingSurfaces(b).walls) drawWallSpan(g, b, s, 1, true);
  expect(g.getLocalBounds().width).toBeGreaterThan(0);
  expect(b.cells.some((c) => c.doorS)).toBe(true);
  const plan = flatRoofDecks(b);
  const count = (panels: Parameters<typeof mosqueRoof>[2][]) => {
    g.clear();
    for (const panel of panels) mosqueRoof(g, b, panel, 1, false);
    return g.context.instructions.length;
  };
  const full = count([...plan.decks, ...plan.loose]);
  expect(count(b.roofs)).toBe(full);
  expect(full > 0).toBe(id !== "mosque-storefront");
  expect(count(b.roofs.map((r) => ({ ...r, state: "gone" as const })))).toBe(0);
  expect(JSON.stringify([b.cells, b.roofs])).toBe(snapshot);
  g.destroy(true);
});
