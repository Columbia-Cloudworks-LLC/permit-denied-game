import { addDebrisBody } from "../sim/debris";
import { spawnAsset } from "../world/catalog";
import { expect, it } from "vitest";
import { ParticlePool } from "./particles";
import { SIM_DT } from "../game/constants";
import { stepWorld } from "../sim/worldSim";
import { createDozer, stepDozer } from "../vehicle/dozer";
import { createTown } from "../world/town";

it("keeps dust and flying chips separate from gameplay particles and reproducible", () => {
  const fx = new ParticlePool();
  function emit(wet: boolean) {
    fx.reseed(19);
    fx.wet = wet;
    fx.plume("brick",1,2,.8,0,-1,1,15);
    return fx.ejecta.filter(p=>p.plume);
  }
  const dry = emit(false);
  expect(emit(true).length).toBeLessThan(dry.length);
  expect(emit(false)).toEqual(dry);
  for (let i=0; i<50; i++) fx.collapseCloud(0,0,1,1,0,"concrete");
  expect(fx.ejecta.length).toBeLessThanOrEqual(160);
  for (let i=0; i<300; i++) fx.step(SIM_DT);
  expect(fx.ejecta.some(p=>p.alive)).toBe(false);
  fx.clear();
  expect(fx.ejecta).toHaveLength(0);
});

it("drives through the two-story Colonial and releases masonry dust at the first breach", () => {
  const town = createTown({seed:19,testMap:{kind:"asset",assetId:"building:colonial",variant:0}});
  const d = createDozer(town.spawnX,town.spawnY,town.spawnHeading);
  const fx = new ParticlePool();
  const house = town.buildings[0]!;
  expect(house.floors).toBe(2);
  let breached = false, peak = 0;
  const start = performance.now();
  for (let i=0;i<360;i++) {
    stepDozer(d,{throttle:1,steer:0,blade:true},SIM_DT);
    const frame = stepWorld(town,d,fx,SIM_DT);
    if (!breached && frame.events.some(e=>e.kind==="breach" && e.material==="brick")) {
      expect(fx.ejecta.some(p=>p.alive && p.plume)).toBe(true);
      breached = true;
    }
    peak = Math.max(peak,town.rubble.length);
  }
  console.info("Colonial, 360 simulation steps (ms)", performance.now()-start, "peak bodies", peak);
  expect(breached).toBe(true);
  expect(peak).toBeGreaterThan(10);
  expect(d.y).toBeLessThan(house.y);
});

it("breaks a prop under a falling slab and leaves its neighbour standing", () => {
  const town = createTown({seed:19,testMap:{kind:"asset",assetId:"building:colonial",variant:0}});
  const target = spawnAsset("mailbox", 7, 18);
  const neighbour = spawnAsset("mailbox", 9, 18);
  town.props.push(target, neighbour);
  const d = createDozer(town.spawnX,town.spawnY,town.spawnHeading);
  const fx = new ParticlePool();
  addDebrisBody(town, {
    x:target.x+target.w/2, y:target.y+target.d/2, w:.6, d:.5,
    layer:"remnant", material:"concrete", elev:1.5, vz:-3, mass:3,
  });
  for (let i=0; i<30; i++) stepWorld(town,d,fx,SIM_DT);
  expect(target.broken).toBe(true);
  expect(neighbour.broken).toBe(false);
});
