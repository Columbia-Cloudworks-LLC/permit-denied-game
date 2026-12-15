import { expect, it } from "vitest";
import { ParticlePool } from "../fx/particles";
import { applyCellDamage, createBuildingFromArchetype, stepStructures } from "../structure/building";
import { facadeDetailPose } from "../structure/facadeDetails";
import { applyFixtureDamage } from "../structure/interior";
import { facadeDetailCommand } from "./facadeDetails";
import { flatRoofDecks } from "./buildingSurfaces";
import { depthKey } from "../world/iso";

it.each([
  ["fire-station",3],
  ["vehicle-service-depot",5],
  ["auto-repair-shop",2],
] as const)("mounts numbered doors on matching loading cells at %s", (id,count) => {
  const b = createBuildingFromArchetype(id,id,0,0);
  const doors = b.facadeDetails.filter(d => d.kind === "roll-up-door");
  expect(doors.map(d => d.text)).toEqual(Array.from({length:count},(_,i)=>String(i+1)));
  for (const d of doors) {
    expect(facadeDetailPose(b,d)).toBeTruthy();
    for (let i=0;i<d.width;i++) expect(b.grid[0]![d.gx+i]![d.gy]!.loadingS).toBe(true);
  }
  const pool = new ParticlePool(), first = doors[0]!;
  applyCellDamage(b,b.grid[0]![first.gx]![first.gy]!,9999,1,0,pool,[]);
  for(let i=0;i<150;i++) stepStructures([b],1/60,pool,[]);
  expect(facadeDetailCommand(b,first)).toBeNull();
  expect(facadeDetailCommand(b,doors[count-1]!)).toBeTruthy();
});

it("orders the station escape ahead of the lower roof and breaks individual engines",()=>{
  const b = createBuildingFromArchetype("fire-station","FD",15,20);
  const escape = b.facadeDetails.find(d=>d.kind==="fire-escape")!;
  const cmd = facadeDetailCommand(b,escape)!;
  for (const deck of flatRoofDecks(b).decks.filter(d=>!d.floor))
    expect(cmd.depth).toBeGreaterThan(depthKey(deck.x1,deck.y1,deck.z)+12);
  const engines = b.fixtures.filter(f=>f.kind==="machine");
  expect(engines).toHaveLength(3);
  applyFixtureDamage(b,engines[0]!,9999,0,1,new ParticlePool(),[]);
  expect(engines.map(e=>e.broken)).toEqual([true,false,false]);
});
