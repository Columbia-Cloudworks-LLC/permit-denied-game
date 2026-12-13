import { describe, expect, it } from "vitest";
import { createRelief, heightAt, pickTerrain } from "../world/elevation";
import { screenToWorld, worldToScreen } from "../world/iso";
import { drape, onGround } from "./groundProjection";

describe("closed terrain perimeter and camera ray", () => {
  it("clips rotated edges, corners and wholly external ground paint before projection", () => {
    const f = createRelief(-4,-3,24,18,()=>2);
    for (const x of [-4,8,20]) for (const y of [-3,6,15]) {
      const points = onGround(f,()=>drape([{x:x-2,y:y-1},{x:x+1,y:y-2},{x:x+2,y:y+1},{x:x-1,y:y+2}]));
      expect(points.length).toBeGreaterThanOrEqual(6);
      for (let i=0; i<points.length; i+=2) {
        const p=screenToWorld(points[i],points[i+1],2);
        expect(p.x).toBeGreaterThanOrEqual(-4.00001);
        expect(p.x).toBeLessThanOrEqual(20.00001);
        expect(p.y).toBeGreaterThanOrEqual(-3.00001);
        expect(p.y).toBeLessThanOrEqual(15.00001);
      }
    }
    expect(onGround(f,()=>drape([{x:21,y:1},{x:22,y:1},{x:22,y:2}]))).toEqual([]);
  });

  it("picks the nearest surface on a deliberately folded ridge and follows the full legal backslope", () => {
    const steep = createRelief(0,0,32,32,(x,y)=>Math.max(0,18-Math.abs(x+y-35)*1.8));
    const start = worldToScreen(11,11);
    const front = pickTerrain(steep,start.x,start.y)!;
    expect(front.x).toBeGreaterThan(17.5);
    expect(front.z).toBeCloseTo(heightAt(steep,front.x,front.y));
    for (const sampler of [(x:number,y:number)=>.59*(x+y), (x:number,y:number)=>Math.abs(x-y)*1.7,
      (x:number,y:number)=>Math.max(0,36-1.9*x-.5*y)]) {
      const f=createRelief(0,0,32,32,sampler);
      for (const x of [0,8.5,19,32]) for (const y of [0,11.3,25,32]) {
        const {x:sx,y:sy}=worldToScreen(x,y,heightAt(f,x,y));
        const p=pickTerrain(f,sx,sy)!;
        expect(p.x).toBeCloseTo(x,5);
        expect(p.y).toBeCloseTo(y,5);
      }
    }
  });
});
