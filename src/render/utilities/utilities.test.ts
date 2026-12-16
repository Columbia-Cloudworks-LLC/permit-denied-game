import { Container, Graphics } from "pixi.js";
import { expect, it } from "vitest";
import { defaultDebugView } from "../../debug/view";
import { ParticlePool } from "../../fx/particles";
import {
  applyCellDamage,
  createBuildingFromArchetype as make,
  stepStructures,
} from "../../structure/building";
import { rooftopSupports } from "../../structure/rooftop";
import { roofPainterDepth } from "../../world/iso";
import { createTown } from "../../world/town";
import { getBuildingSurfaces, flatRoofDecks } from "../buildingSurfaces";
import { interiorCmds } from "../interiorDraw";
import * as art from "./art";
import "./install";

const sites = ["edge-campus", "factory-works", "roadside-motel", "storage-business"];
const buildings = [
  "campus-office",
  "public-works-office",
  "pump-house",
  "self-storage-row",
  "telephone-exchange",
  "data-hall",
];

it.each(buildings)("keeps the roof and cutaway attached to the original %s geometry", (id) => {
  const b = make(id, "TEST", 3, 7),
    g = new Graphics();
  const state = () => JSON.stringify([b.cells, b.roofs, b.rooftop, b.fixtures]);
  const original = state();
  expect(art.has(b)).toBe(true);
  expect(flatRoofDecks(b).loose).toEqual(b.roofs);
  const walls = getBuildingSurfaces(b).walls;
  expect(walls.length).toBeGreaterThan(0);
  for (const s of walls) expect(art.wall(g, b, s, 1, true)).toBe(true);
  for (const r of b.roofs) {
    expect(art.panel(g, b, r, 1, false, true)).toBe(true);
    expect(art.panel(g, b, r, 0.5, true, false)).toBe(true);
    const outline = art.shadow(b, r)!;
    expect(outline).toHaveLength(4);
    expect(outline.every((p) => Number.isFinite(p.x + p.y + p.z))).toBe(true);
  }
  for (let floor = 0; floor < b.floors; floor++) {
    g.clear();
    const cmds = interiorCmds(b, 1, { reveal: true, maxFloor: floor });
    expect(cmds.length).toBeGreaterThan(0);
    for (const cmd of cmds) {
      expect(cmd.floor).toBeLessThanOrEqual(floor);
      cmd.run(g);
    }
    expect(g.context.instructions.length).toBeGreaterThan(0);
    expect(Number.isFinite(g.getLocalBounds().width)).toBe(true);
  }
  expect(state()).toBe(original);
  const sheet = b.roofs[0]!,
    initial = art.shadow(b, sheet);
  sheet.state = "falling";
  sheet.fallT = 0.6;
  expect(art.shadow(b, sheet)).not.toEqual(initial);
  sheet.state = "gone";
  b.visualRevision++;
  expect(flatRoofDecks(b).loose).not.toContain(sheet);
  g.destroy();
});

it("paints rooftop fixtures after the full extent of their bearing panels and releases the sort override when detached", () => {
  let count = 0;
  for (const id of buildings) {
    const b = make(id, "TEST", 5, 4);
    for (const fixture of b.rooftop) {
      const sheets = rooftopSupports(b, fixture);
      expect(sheets.length).toBeGreaterThan(0);
      for (const r of sheets) expect(art.mountDepth(b, fixture)).toBeGreaterThan(roofPainterDepth(r.verts));
      fixture.fallen = 1;
      expect(art.mountDepth(b, fixture)).toBe(-Infinity);
      count++;
    }
  }
  expect(count).toBeGreaterThan(0);
  expect(art.has(make("parking-garage", "CONTROL", 1, 1))).toBe(false);
});

it("loses the failed leg's bracing and retires the tank with the simulation", () => {
  const b = make("elevated-water-tower", "TANK", 3, 4),
    fx = new ParticlePool(),
    g = new Graphics();
  const draw = () => {
    const cmds = art.tower(b, defaultDebugView());
    g.clear();
    for (const cmd of cmds) cmd.run(g);
    return cmds.length;
  };
  const tick = (n: number) => {
    for (let i = 0; i < n; i++) stepStructures([b], 1 / 60, fx, []);
  };
  const all = draw();
  applyCellDamage(b, b.grid[0]![0]![0]!, 10000, 1, 0, fx, []);
  tick(180);
  expect(draw()).toBeLessThan(all);
  expect(b.elevatedTank!.legs).toBe(3);
  applyCellDamage(b, b.grid[0]![4]![0]!, 10000, 1, 0, fx, []);
  tick(1);
  expect(b.elevatedTank!.phase).toBe("warning");
  for (let i = 0; i < 180 && b.elevatedTank!.phase !== "falling"; i++) tick(1);
  expect(b.elevatedTank!.phase).toBe("falling");
  expect(draw()).toBeGreaterThan(0);
  tick(300);
  expect(draw()).toBe(0);
  g.destroy();
});

it.each(sites)("paints %s traffic marks without spawning obstacles or rubble", (id) => {
  const t = createTown({ seed: 65, testMap: { kind: "asset", assetId: "site:" + id, variant: 0 } });
  const counts = () => [t.buildings.length, t.props.length, t.vehicles.length, t.rubble.length];
  const prior = counts();
  for (const snow of [true, false]) {
    const root = new Container();
    art.grounds(root, t, snow);
    expect(root.getLocalBounds().width).toBeGreaterThan(0);
    expect(counts()).toEqual(prior);
    root.destroy({ children: true });
  }
});
