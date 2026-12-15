import { expect, it } from "vitest";
import { ParticlePool } from "../fx/particles";
import { settle } from "../sim/harness";
import { applyCellDamage, createBuildingFromArchetype } from "./building";
import { cellPresent } from "./types";

for (const id of ["cottage", "warehouse", "parking-garage"] as const) {
  it(id + " cannot balance its decks on one ground support", () => {
    const b = createBuildingFromArchetype(id, id, 0, 0);
    const particles = new ParticlePool();
    const ground = b.cells.filter(c => c.floor === 0);
    const last = ground.find(c => c.isSupport)!;
    for (const c of ground) if (c !== last) applyCellDamage(b, c, 999, 1, 0, particles, []);
    settle(b, 6);
    expect(b.floorTiles.some(t => !t.void && t.floor > 0 && t.state === "intact")).toBe(false);
    expect(b.cells.filter(cellPresent)).toHaveLength(0);
  });
}

it("sheds the unsupported side while preserving the opposite bearing line", () => {
  const b = createBuildingFromArchetype("cottage", "COTTAGE", 0, 0);
  const particles = new ParticlePool();
  for (const c of b.cells) {
    if (!c.floor && c.gy >= b.d - 2) applyCellDamage(b, c, 999, 0, 1, particles, []);
  }
  settle(b, 5);
  const edge = b.floorTiles.filter(t => t.floor === 1 && t.gy === b.d - 1);
  expect(edge.length).toBeGreaterThan(0);
  expect(edge.every(t => t.state === "gone")).toBe(true);
  expect(b.floorTiles.some(t => t.floor === 1 && t.gy === 0 && t.state === "intact")).toBe(true);
});

it("two adjacent posts cannot carry the hall, even through transfer floors", () => {
  const b = createBuildingFromArchetype("village-hall", "HALL", 0, 0);
  const particles = new ParticlePool();
  for (const c of b.cells.filter(c => c.floor === 0).slice(2)) {
    applyCellDamage(b, c, 999, 1, 0, particles, []);
  }
  settle(b, 6);
  expect(b.fullyDown).toBe(true);
});
