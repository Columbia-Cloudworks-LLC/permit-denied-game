import { describe, it, expect } from 'vitest';
import { ParticlePool } from '../fx/particles';
import { SIM_DT } from '../game/constants';
import { createTown } from '../world/town';
import { populatePublicWorks } from '../game/publicWorks';
import { createVehicle, wreckFromAbove } from './runtime';
import { createDozer, stepDozer } from './dozer';
import { boxContact, stepVehicleWorld, vehicleBoxes } from './world';
import { axleResistance, lever, pry, sweepAxle } from './bladeDynamics';

function testRig() {
  const town = createTown({ seed: 91, populate: populatePublicWorks });
  const v = town.works!.truck;
  town.vehicles = [v];
  const d = createDozer(v.x, v.y+3, -Math.PI/2);
  const pool = new ParticlePool();
  const tick = (throttle: number, blade: boolean) => {
    stepDozer(d,{ throttle, blade, steer:0 }, SIM_DT);
    stepVehicleWorld(town,d,pool,[],SIM_DT);
  };
  return { town, v, d, tick };
}

describe('blade and axle contact', () => {
  it('stalls a short approach without slowly inching through the brake, then allows reverse', () => {
    const { v, d, tick } = testRig();
    for (let i=0; i<30; i++) tick(1,true);
    const stopped = d.y;
    expect(stopped).toBeGreaterThan(v.y + 2.5);
    for (let i=0; i<60; i++) tick(1,true);
    // A single blade sample may settle the last fraction of a tick.
    expect(Math.abs(d.y-stopped)).toBeLessThan(.02);
    const settled = d.y;
    for (let i=0; i<50; i++) tick(1,true);
    expect(d.y).toBeCloseTo(settled, 5);
    expect(d.track).toBeGreaterThan(0);
    expect(v.parkingBrake).toBe(true);
    expect(v.y).toBe(33.6);
    for (let i=0; i<40; i++) tick(-1,false);
    expect(d.y).toBeGreaterThan(v.y + 4);
  });
  it('pulses heat once on a high bumper, even with multiple touching parts', () => {
    const { v, d, tick } = testRig();
    d.vy = -5;
    for (let i=0; i<4; i++) tick(1,false);
    expect(v.parkingBrake).toBe(true);
    const heat = d.heat;
    expect(heat).toBeGreaterThan(1);
    for (let i=0; i<15; i++) tick(1,false);
    expect(d.heat).toBeLessThan(heat);
  });
  it('keeps the far axle planted on an oblique bearing, then drops the constraint if displaced', () => {
    const { v } = testRig();
    v.heading = .62;
    const c=Math.cos(v.heading), s=Math.sin(v.heading);
    const patch=lever(v,7,v.x+2.6*c,v.y+2.6*s,-s,c);
    expect(pry(v,7,patch,6,1)).toBe(true);
    const p = v.pivot!;
    for (let i=0; i<18; i++) sweepAxle(v,SIM_DT,()=>false);
    expect(v.x+p.axle*Math.cos(v.heading)).toBeCloseTo(p.x,8);
    expect(v.y+p.axle*Math.sin(v.heading)).toBeCloseTo(p.y,8);
    v.x += .1;
    sweepAxle(v,SIM_DT,()=>false);
    expect(v.pivot).toBeUndefined();
  });
  it('stops the rotating body before it overlaps a parked car', () => {
    const { town, v, d, tick } = testRig();
    const parked = createVehicle('car', v.x+1.9, v.y-4);
    town.vehicles.push(parked);
    d.x += 2.5;
    d.vy = -8.6;
    tick(1,true);
    expect(v.pivot).toBeDefined();
    // Stop at the end of the constrained arc. Continuing the powered
    // stroke will push the whole truck and the parked car together.
    for(let i=0; i<90 && v.pivot; i++) tick(0,false);
    expect(v.pivot).toBeUndefined();
    expect(v.heading).toBeGreaterThan(2.1);
    expect(vehicleBoxes(parked).some(a=>vehicleBoxes(v).some(b=>boxContact(a,b)))).toBe(false);
    expect(parked.y).toBeCloseTo(29.6);
    for (let i=0; i<30; i++) tick(1,true);
    expect(parked.y).toBeLessThan(29.1);
  });
  it('pays different breakaway costs for snow and piled masonry at the loose axle', () => {
    const { town, v } = testRig();
    const dry=axleResistance(town,v,7,.4);
    town.groundCondition='snow';
    expect(axleResistance(town,v,7,.4)).toBeLessThan(dry);
    town.pile.heightAt = (x: number) => x < v.x ? .9 : 0;
    expect(axleResistance(town,v,7,.4)).toBeGreaterThan(dry);
    expect(axleResistance(town,v,7,-.4)).toBeLessThan(dry);
  });
  it('releases a seated wreck into a free skid exactly when the blade comes up', () => {
    const { town, d, tick } = testRig();
    const car=createVehicle('car',32,32,Math.PI/2);
    wreckFromAbove(car,8);
    town.vehicles=[car];
    d.y=45;
    for(let i=0; i<154; i++) tick(1,true);
    expect(car.seated).toBe(true);
    const y=car.y;
    tick(0,false);
    expect(d.bladeDown).toBe(false);
    expect(car.seated).toBe(false);
    expect(car.skidding).toBe(true);
    for(let i=0; i<30; i++) tick(-1,false);
    expect(car.y).toBeLessThan(y-.5);
  });
});
