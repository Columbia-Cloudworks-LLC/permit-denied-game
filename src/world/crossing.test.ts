import { describe, expect, it } from "vitest";
import { ParticlePool } from "../fx/particles";
import { SIM_DT } from "../game/constants";
import { addDebrisBody, stepDebris } from "../sim/debris";
import { createDozer } from "../vehicle/dozer";
import { createVehicle } from "../vehicle/runtime";
import { boxContact, stepVehicleWorld, vehicleBoxes } from "../vehicle/world";
import { createRelief, heightAt } from "./elevation";
import { canTransitionBetweenSurfaces, deckBelow, projectPointToRoad, roadSurfaceAt, RoadBuilder } from "./roads";
import { gradeTown } from "./grading";
import { emptyGrassGrid } from "./terrain";
import { createTown } from "./town";

function crossing() {
  const t = createTown();
  t.props = []; t.buildings = []; t.features = []; t.vehicles = [];
  t.roadCar = null; t.surface = emptyGrassGrid(0,0,48,48);
  const b = new RoadBuilder();
  const road = (x: number, y: number, u: number, v: number, z: number, layer: number) => {
    const a = b.node(x,y,z), c = b.node(u,v,z);
    return b.segment(a,c,[a,c],{layer, width: 4, shoulder: 0});
  };
  const lower = road(2,16,30,16,0,0);
  const upper = road(16,2,16,30,8,1);
  t.network = b.finish();
  t.terrain = t.network.grade = createRelief(0,0,48,48,x=>2 + .125 * x);
  const d = createDozer(31,31,0), fx = new ParticlePool();
  return {t, d, fx, lower, upper};
}

describe("two roads occupying the same plan area", () => {
  it("keeps the upper nodes and ribbon at their authored height while grading the street", () => {
    const {t, upper} = crossing();
    gradeTown(t, () => 1, () => 3);
    expect(t.network.nodes.find(n => n.id === upper.startId)?.elev).toBe(8);
    expect(roadSurfaceAt(t.network,16,16,1).elev).toBe(8);
    expect(roadSurfaceAt(t.network,16,16,0).elev).toBe(3);
  });

  it("keeps support identity across repeated queries, then invalidates only the lost span", () => {
    const { t, lower, upper } = crossing(), n = t.network;
    expect(roadSurfaceAt(n,16,16,0)).toMatchObject({segmentId: lower.id, elev: 4});
    expect(roadSurfaceAt(n,16,16,1)).toMatchObject({segmentId: upper.id, elev: 8});
    expect(canTransitionBetweenSurfaces(n,0,1,16,16)).toBe(false);
    expect(deckBelow(n,16,16,7.9)).toBeUndefined();
    expect(deckBelow(n,16,16,11)?.segmentId).toBe(upper.id);
    upper.supportLost = true;
    expect(roadSurfaceAt(n,16,16,1).on).toBe(false);
    expect(projectPointToRoad(n,16,16,1).on).toBe(false);
    expect(deckBelow(n,16,16,10)).toBeUndefined();
    expect(roadSurfaceAt(n,16,16,0)).toMatchObject({segmentId: lower.id, elev: 4});
    expect(heightAt(t.network.grade!,16,16)).toBe(4);
  });

  it("resamples the final footprint after a contact pushes a car across the slope", () => {
    const {t,d,fx} = crossing();
    const a = createVehicle("car",15.9,16), b = createVehicle("car",16.95,16);
    for (const car of [a,b]) Object.assign(car,{sleeping:false,elev:heightAt(t.terrain,car.x,car.y)});
    t.vehicles = [a,b];
    stepVehicleWorld(t,d,fx,[],SIM_DT);
    expect(Math.abs(a.x-15.9) + Math.abs(b.x-16.95)).toBeGreaterThan(.001);
    for (const car of [a,b]) expect(car.elev).toBeCloseTo(heightAt(t.terrain,car.x,car.y),6);
  });

  it("runs two independent cars through a crossing without contact and repeats exactly", () => {
    function run() {
      const {t,d,fx} = crossing();
      const low = createVehicle("car",15,16), high = createVehicle("car",16,15,Math.PI/2);
      Object.assign(low,{elev:3.875,sleeping:false,vx:5});
      Object.assign(high,{layer:1,elev:8,sleeping:false,vy:5});
      t.vehicles = [low,high];
      for (let i=0; i<45; i++) {
        stepVehicleWorld(t,d,fx,[],SIM_DT);
        expect(high.elev).toBe(8);
        expect(low.elev).toBeCloseTo(heightAt(t.terrain,low.x,low.y));
        const lower = vehicleBoxes(low);
        expect(vehicleBoxes(high).some(a=>lower.some(b=>boxContact(a,b)))).toBe(false);
      }
      expect(low.x).toBeGreaterThan(16);
      expect(high.y).toBeGreaterThan(16);
      return [low.x, low.y, low.elev, high.x, high.y, high.elev, low.revision, high.revision];
    }
    expect(run()).toEqual(run());
  });

  it("wakes even a distant parked vehicle and lets it fall without reacquiring a deck from below", () => {
    const {t,d,fx,upper} = crossing();
    const v = createVehicle("car",16,16);
    Object.assign(v,{layer:1,elev:8});
    t.vehicles = [v];
    upper.supportLost = true;
    stepVehicleWorld(t,d,fx,[],SIM_DT);
    expect(v.elev).toBeGreaterThan(7.9);
    expect(v.elev).toBeLessThan(8);
    for (let i=0; i<12; i++) stepVehicleWorld(t,d,fx,[],SIM_DT);
    upper.supportLost = false;
    for (let i=0; i<90; i++) stepVehicleWorld(t,d,fx,[],SIM_DT);
    expect(v.layer).toBe(0);
    expect(v.dropSpeed).toBeUndefined();
    expect(v.elev).toBeCloseTo(4);
  });

  it("holds rubble at both heights and releases the upper sleeper without a pile edit", () => {
    const {t,d,fx,upper} = crossing();
    d.x = 12; d.y = 16;
    const body = (elev: number) => addDebrisBody(t,{x:16,y:16,w:.4,d:.4,material:"concrete",layer:"fragment",elev});
    const low = body(0), high = body(4.6);
    const advance = (steps: number) => {
      for (let i=0; i<steps; i++) stepDebris(t,d,fx,[],1,SIM_DT);
    };
    advance(150);
    expect(high.deckId).toBe(upper.id);
    expect(high.elev).toBeCloseTo(4);
    expect(high.sleeping).toBe(true);
    expect([low.x,low.y,low.elev]).toEqual([16,16,0]);
    upper.supportLost = true;
    advance(1);
    expect(high.sleeping).toBe(false);
    expect(high.elev).toBeGreaterThan(3.9);
    expect(high.deckId).toBeUndefined();
    advance(120);
    expect(high.elev).toBeLessThan(.04);
  });
});
