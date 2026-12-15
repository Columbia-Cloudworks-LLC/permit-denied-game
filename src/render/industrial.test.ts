import { expect, it } from "vitest";
import { ParticlePool } from "../fx/particles";
import { createBuildingFromArchetype, applyCellDamage, stepStructures } from "../structure/building";
import { fixtureSupported, stepInteriors } from "../structure/interior";
import { facadeDetailCommand } from "./facadeDetails";
import { interiorCmds } from "./interiorDraw";
import { depthKey } from "../world/iso";
import { dockColor } from "./industrial";

const plants = [
  ["freight-transfer-depot", 4],
  ["logistics-hub", 6],
  ["steel-warehouse", 1],
  ["warehouse", 1],
  ["printing-works", 1],
  ["textile-mill", 1],
  ["cold-storage-depot", 3],
  ["contractor-workshop", 2],
  ["sawtooth-factory", 2],
  ["recycling-shed", 2],
] as const;

it.each(plants)("fits every %s freight shutter to the actual opening", (id, count) => {
  const b = createBuildingFromArchetype(id, id, 15, 30);
  expect(dockColor(b)).toBeDefined();
  const doors = b.facadeDetails.filter((d) => d.kind === "roll-up-door");
  expect(doors).toHaveLength(count);
  for (const d of doors) {
    expect(facadeDetailCommand(b, d)).toBeTruthy();
    for (let i = 0; i < d.width; i++) expect(b.grid[0]![d.gx + i]![d.gy]!.loadingS).toBe(true);
  }
});

it("removes a breached dock independently of the far freight bay", () => {
  const b = createBuildingFromArchetype("freight-transfer-depot", "DEPOT", 0, 0);
  const doors = b.facadeDetails.filter((d) => d.kind === "roll-up-door");
  const pool = new ParticlePool();
  applyCellDamage(b, b.grid[0]![1]![b.d - 1]!, 9999, 1, 0, pool, []);
  for (let i = 0; i < 150; i++) stepStructures([b], 1 / 60, pool, []);
  expect(facadeDetailCommand(b, doors[0]!)).toBeNull();
  expect(facadeDetailCommand(b, doors[3]!)).toBeTruthy();
});

it("drops a mill loom when its bay loses support without removing adjacent looms", () => {
  const b = createBuildingFromArchetype("textile-mill", "MILL", 0, 0);
  const looms = b.fixtures.filter((f) => f.floor === 1 && f.kind === "machine");
  const f = looms[0]!,
    cell = f.support[0]!;
  expect(fixtureSupported(b, f)).toBe(true);
  b.floorTiles.find((t) => t.floor === 1 && t.gx === cell.gx && t.gy === cell.gy)!.state = "gone";
  stepInteriors(b, new ParticlePool(), []);
  expect(f.broken).toBe(true);
  expect(looms.at(-1)!.broken).toBe(false);
});

it.each(["warehouse", "steel-warehouse"])("follows resized %s frontage", (id) => {
  const b = createBuildingFromArchetype(id, id, 0, 0, { w: 9, d: 8 });
  const door = b.facadeDetails.find((d) => d.kind === "roll-up-door")!;
  expect([door.gx, door.gy]).toEqual([3, 7]);
  expect(facadeDetailCommand(b, door)).toBeTruthy();
});

it("paints wide looms behind the south brickwork after a corner breach", () => {
  const b = createBuildingFromArchetype("textile-mill", "MILL", 0, 0);
  const pool = new ParticlePool();
  const ground = b.cells.filter((c) => c.floor === 0).sort((a, c) => c.gx + c.gy - a.gx - a.gy);
  for (const c of ground.slice(0, Math.round(ground.length * 0.23))) applyCellDamage(b, c, 9999, -1, -1, pool, []);
  for (let i = 0; i < 150; i++) stepStructures([b], 1 / 60, pool, []);
  const machines = interiorCmds(b, 1).filter((c) => c.kind === "fixture" && c.floor === 0);
  expect(machines.length).toBeGreaterThan(0);
  const loom = b.fixtures.find((f) => f.kind === "machine" && !f.floor && f.x > 7 && f.y > 4)!;
  expect(loom.broken).toBe(false);
  const firstBrick = depthKey(loom.x, b.y + b.d * b.cellSize);
  expect(Math.max(...machines.map((c) => c.depth))).toBeLessThan(firstBrick);
});
