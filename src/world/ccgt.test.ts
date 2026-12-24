import { expect, it } from "vitest";
import { ParticlePool } from "../fx/particles";
import { applyCellDamage, stepStructures } from "../structure/building";
import { facadeDetailPose } from "../structure/facadeDetails";
import { roofCoverage } from "../structure/roof";
import { ARCHETYPES, validateBuildingDefinition } from "./archetypes";
import { BUILDING_SITES, instantiateBuildingSite } from "./buildingSites";
import { discoverYardAssets } from "./yardCatalog";

const plant = BUILDING_SITES.find(s => s.id === "north-fork")!;

it("keeps North Fork's dry deck and switchyard live when the hall collapses", () => {
  expect(discoverYardAssets().some(a => a.site === plant)).toBe(true);
  const { buildings, props } = instantiateBuildingSite(plant, 12, 18);
  const [hall, deck] = buildings;
  const stacks = hall!.facadeDetails.filter(d => d.kind === "roof-duct");
  expect(stacks).toHaveLength(2);
  expect(hall!.fixtures.filter(f => f.kind === "machine")).toHaveLength(6);
  expect(deck!.facadeDetails).toHaveLength(10);
  expect(props.map(p => p.assetId)).toEqual(Array(4).fill("switchyard-bay"));
  const pool = new ParticlePool();
  for (const c of hall!.cells) if (!c.floor) applyCellDamage(hall!, c, 10000, 1, 0, pool, []);
  for (let i = 0; i < 240; i++) stepStructures(buildings, 1/60, pool, []);
  expect(hall!.fullyDown).toBe(true);
  expect(stacks.every(d => !facadeDetailPose(hall!,d))).toBe(true);
  expect(deck!.facadeDetails.every(d => facadeDetailPose(deck!,d))).toBe(true);
  expect(props.every(p => !p.broken)).toBe(true);
});

it("drops only the stack on a lost roof panel", () => {
  const hall = instantiateBuildingSite(plant,0,0).buildings[0]!;
  const stacks = hall.facadeDetails.filter(d => d.kind === "roof-duct");
  const first = stacks[0]!;
  expect(stacks.every(d => facadeDetailPose(hall,d))).toBe(true);
  hall.roofs.find(r => r.floor === first.floor && roofCoverage(r).some(c =>
    c.gx === first.gx && c.gy === first.gy))!.state = "gone";
  expect(facadeDetailPose(hall,first)).toBeNull();
  expect(facadeDetailPose(hall,stacks[1]!)).toBeTruthy();
});

it("accepts interior roof ducts but rejects missing panels and buried wall signs", () => {
  const def = structuredClone(ARCHETYPES.find(a => a.id === "ccgt-hall")!);
  expect(validateBuildingDefinition(def)).toEqual([]);
  const duct = def.facadeDetails!.find(d => d.kind === "roof-duct")!;
  duct.gx = def.w;
  expect(validateBuildingDefinition(def).join()).toContain("exposed mounting cells");
  duct.gx = 1;
  duct.kind = "signboard";
  expect(validateBuildingDefinition(def).join()).toContain("exposed mounting cells");
});
