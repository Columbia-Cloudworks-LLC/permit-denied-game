import { expect, it } from 'vitest';
import { screensCab, suspendedPose } from './cabVisibility';
import { flightTransform } from './freewayFlight';
import type { Dozer } from '../vehicle/dozer';

it('shows the heading only for a hull between the driver and the camera at street level', () => {
  const cab = {x:10, y:10, heading:1, elev:.5};
  expect(screensCab(cab,{x:11.7,y:11.8,elev:.5},true)).toBe(true);
  expect(screensCab(cab,{x:11.7,y:11.8,elev:.5},false)).toBe(false);
  for (const p of [{x:9,y:9,elev:.5},{x:14,y:10,elev:0},{x:11,y:11,elev:4},{x:16,y:16,elev:.5}])
    expect(screensCab(cab,p,true)).toBe(false);
});
it('tilts the load and the four winch anchors together, leaving the paid tractor alone',()=>{
  const d = {x:10,y:10,heading:0,elev:7} as Dozer;
  expect(suspendedPose(d,4.9)).toBe(d);
  const p = suspendedPose(d,5.51);
  const corner=flightTransform(p);
  expect(corner(10.75,10,.81).z).toBeLessThan(corner(9.25,10,.81).z);
  expect(corner(10.75,10,.81).z + corner(9.25,10,.81).z).toBeCloseTo(15.62,1);
  expect(d.fall).toBeUndefined();
  expect(d.elev).toBe(7);
});
