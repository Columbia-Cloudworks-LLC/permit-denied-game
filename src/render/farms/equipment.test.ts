import { vehicleFaces } from "../modularVehicle";
import { createVehicle, hitVehicle, stepVehicle } from "../../vehicle/runtime";
import { Container, Graphics } from "pixi.js";
import { it, expect } from "vitest";
import { ParticlePool } from "../../fx/particles";
import { createDozer } from "../../vehicle/dozer";
import { createTown } from "../../world/town";
import { getAsset, spawnAsset } from "../../world/catalog";
import { applyAssetHit, destroyProp } from "../../sim/assets";
import { stepWorld, spawnFixtureFrags } from "../../sim/worldSim";
import { applyCellDamage, createBuildingFromArchetype, stepStructures } from "../../structure/building";
import { equipment, wreck } from "./equipment";
import { grounds } from "./grounds";
import { interiorCmds } from "../interiorDraw";
import "./install";

const yard = () =>
  createTown({ seed: 65, testMap: { kind: "asset", assetId: "site:farmstead", variant: 0 } });
const kit = [
  "windpump",
  "farm-implement",
  "grain-bin",
  "solar-panel",
  "hay-bale-round",
  "hay-bale-square",
  "stock-tank",
  "water-trough",
];
it.each(kit)("breaks %s without duplicating any body, mass or cash", (id) => {
  const t = yard(),
    p = spawnAsset(id, t.spawnX, t.spawnY, 0.59),
    fx = new ParticlePool(),
    def = getAsset(id);
  const g = new Graphics();
  const paint = () => {
    const prior = JSON.stringify(p);
    for (const shadow of [true, false]) {
      g.clear();
      expect(equipment(g, p, "summer", shadow)).toBe(true);
      expect(g.context.instructions.length).toBeGreaterThan(3);
      expect(Number.isFinite(g.getLocalBounds().width)).toBe(true);
    }
    expect(JSON.stringify(p)).toBe(prior);
  };
  const start = t.rubble.length;
  paint();
  applyAssetHit(p, p.maxHp * 0.73, 1, 0, t);
  paint();
  const n = kit.indexOf(id) < 4 ? 1 : 0;
  expect(t.rubble.length - start).toBe(n);
  applyAssetHit(p, 0.01, 1, 0, t);
  expect(t.rubble.length - start).toBe(n);
  expect(destroyProp(t, p, fx, [], p.x - 1, p.y)).toBe(def.cash);
  expect(destroyProp(t, p, fx, [], p.x - 1, p.y)).toBe(0);
  const bodies = t.rubble.slice(start);
  expect(bodies).toHaveLength(def.debris.fragments + def.debris.remnants);
  expect(
    bodies.reduce((a, r) => a + r.mass, 0) + (def.destruction === "crush" ? def.debris.pileMass : 0),
  ).toBeCloseTo(def.mass);
  g.clear();
  equipment(g, p, "summer");
  expect(g.context.instructions).toHaveLength(0);
  expect(bodies.some((r) => wreck(g, r))).toBe(true);
  g.destroy(true);
});

it("retains both galleries when only the sheets peel, then releases one loaded bay and clears every joist", () => {
  const b = createBuildingFromArchetype("gable-barn", "Test", 0, 0),
    fx = new ParticlePool(),
    t = yard();
  expect(b.loft).toHaveLength(20);
  const run = (frames: number) =>
    Array.from({ length: frames }, () => stepStructures([b], 1 / 60, fx, [])).flatMap(
      (s) => s.fixtureFrags,
    );
  const paint = (maxFloor: number) =>
    interiorCmds(b, 1, { maxFloor, reveal: true }).filter((c) => c.floor === 1 && c.kind === "floor")
      .length;
  expect(paint(1)).toBe(60);
  expect(paint(0)).toBe(0);
  for (const r of b.roofs) r.state = "gone";
  b.structureDirty = true;
  run(90);
  expect(b.loft!.every((t) => t.state === "intact")).toBe(true);
  const hit = (gx: number, gy: number) => applyCellDamage(b, b.grid[0][gx][gy]!, 9999, 0, 1, fx, []);
  hit(0, 4);
  const chunks = run(160);
  expect(b.loft!.filter((t) => t.state === "gone").map((t) => [t.gx, t.gy])).toEqual([[1, 4]]);
  expect(chunks.filter((f) => f.skin === "joist")).toHaveLength(2);
  expect(chunks.filter((f) => f.skin === "hay")).toHaveLength(1);
  spawnFixtureFrags(t, chunks);
  expect(t.rubble.some((r) => r.skin === "hay" && r.vx > 0)).toBe(true);
  expect(paint(1)).toBe(57);
  for (const c of b.cells) hit(c.gx, c.gy);
  run(250);
  expect(b.fullyDown).toBe(true);
  expect(paint(1)).toBe(0);
  expect(run(30)).toHaveLength(0);
});

it("keeps churn on the placed farmstead, upgrades a tracked bed without field rewards and resets on a new run", () => {
  const t = yard(),
    b = t.buildings.find((b) => b.gardens)!,
    f = b.gardens![1],
    fx = new ParticlePool();
  const root = new Container(),
    refresh = grounds(root, t, false)!;
  refresh();
  const dozer = createDozer(f.x + 2.1, f.y + 2.1, 0);
  dozer.bladeDown = false;
  const step = () => stepWorld(t, dozer, fx, 1 / 60);
  expect(step().cash).toBe(0);
  expect(f.churn.includes(1)).toBe(true);
  const before = f.churnRevision;
  step();
  expect(f.churnRevision).toBe(before);
  dozer.bladeDown = true;
  expect(step().cash).toBe(0);
  expect(f.churn.includes(2)).toBe(true);
  expect(f.paid).toBeUndefined();
  expect(t.features).not.toContain(f);
  const fresh = yard().buildings.find((b) => b.gardens)!.gardens![1];
  expect(fresh.churn.some(Boolean)).toBe(false);
  const path = b.gardens![3];
  dozer.x = path.x + 9;
  dozer.y = path.y + 2;
  step();
  expect(path.churn.some(Boolean)).toBe(true);
  refresh();
  root.destroy({ children: true });
});

it.each([
  ["combine", "header"],
  ["tractor", "hood"],
])("paints the %s in the damaged part frame", (id, part) => {
  const v = createVehicle(id!, 2, 3);
  const faces = () => {
    const before = JSON.stringify(v);
    const paint = vehicleFaces(v, [undefined, ...v.parts.map((_, i) => i)]);
    expect(JSON.stringify(v)).toBe(before);
    expect(paint.every((f) => f.points.every((p) => [p.x, p.y, p.z].every(Number.isFinite)))).toBe(true);
    return paint.filter((f) => f.part === part);
  };
  const fresh = faces();
  expect(fresh.some((f) => f.color === 0xe3ae3b)).toBe(true);
  hitVehicle(v, [{ x: 3, y: 3.65, z: 0.84, nx: -0.82, ny: -0.51, nz: 0.06, impulse: 47, source: "dozer" }]);
  for (let i = 0; i < 14; i++) stepVehicle(v, 1 / 60);
  expect(faces()).not.toEqual(fresh);
});
