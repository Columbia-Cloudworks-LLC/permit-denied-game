import { describe, expect, it } from "vitest";
import { terrainGeometry } from "../render/raisedLandscape";
import { onGround, groundZ } from "../render/groundProjection";
import { parseSessionFromSearch } from "../game/session";
import { pieceHidesDozer } from "../render/occlusion";
import { contactPlane, createRelief, Grade, heightAt, pickTerrain, sculpt, terrainNormal } from "./elevation";
import { emptyTerrain, roadSurfaceAt, terrainHeightAt, type RoadNetwork, type RoadSegment } from "./roads";
import { worldToScreen } from "./iso";

describe("isometric elevation survey", () => {
  it("uses the mesh diagonal rather than a bilinear saddle", () => {
    const f = createRelief(-1, 4, 1, 1, (x, y) => x === 0 && y === 5 ? 4 : 0);
    expect(heightAt(f, -.5, 4.5)).toBe(2);
    expect(terrainHeightAt(f, -.2, 4.25)).toBe(1);
    expect(heightAt(f, 2, 7)).toBe(4);
    expect(heightAt(f, -1.1, 7)).toBe(0);
    const legacy = emptyTerrain(-1, 4, 1, 1, 1);
    legacy.height[legacy.cols + 1] = 4;
    expect(terrainHeightAt(legacy, -.5, 4.5)).toBe(1);
  });

  it("returns smooth normals and a heading-relative attitude", () => {
    const f = createRelief(-6, -6, 12, 12, (x, y) => x * .25 - y * .125);
    const n = terrainNormal(f, 0, 0);
    expect(Math.hypot(n.x, n.y, n.z)).toBeCloseTo(1);
    expect(n.slope).toBeCloseTo(Math.hypot(.25, .125));
    expect(-n.x / n.z).toBeCloseTo(.25);
    const pose = contactPlane(f, 0, 0, Math.PI / 2);
    expect(pose.pitch).toBeCloseTo(-.125);
    expect(pose.roll).toBeCloseTo(-.25);
    expect(f.low).toBe(-2.25);
    expect(f.high).toBe(2.25);
  });

  it("round trips edges, partial tiles and both halves of the cell", () => {
    const f = createRelief(-5, -2, 37, 22, (x,y) => .3 * Math.cos(y) + x * .1);
    for (const [x,y] of [[-5,-2],[32,20],[11,14],[24.5,11.9],[8.6,4.1],[-2.08,-1.22]]) {
      const z = heightAt(f,x,y), p = worldToScreen(x,y,z), q = pickTerrain(f,p.x,p.y)!;
      expect(q.x).toBeCloseTo(x,6);
      expect(q.y).toBeCloseTo(y,6);
      expect(q.z).toBeCloseTo(z,6);
    }
    expect(pickTerrain(f, 1e7, 1e7)).toBeUndefined();
    const a = terrainGeometry(f, f.tiles[0], f.tiles[0]);
    const b = terrainGeometry(f, f.tiles[1], f.tiles[1]);
    const left = a.getBuffer("aPosition").data, right = b.getBuffer("aPosition").data;
    for (let j = 0; j <= 16; j++) for (let k = 0; k < 2; k++)
      expect(left[j * 34 + 32 + k]).toBe(right[j * 34 + k]);
    expect(a.getIndex().data.length).toBe(16 * 16 * 6);
    a.destroy();
    b.destroy();
  });

  it("chooses the front face even for an artificial fold with three intersections", () => {
    const f = createRelief(0,0,8,8,x => x === 3 ? 8 : 0);
    const hit = pickTerrain(f,0,0)!;
    expect(hit.x).toBeGreaterThan(3);
    expect(hit.z).toBeCloseTo(heightAt(f,hit.x,hit.y));
    expect(worldToScreen(hit.x,hit.y,hit.z).y).toBeCloseTo(0);
  });

  it("dirties both seam copies and the normal halo, preserving protected vertices", () => {
    const f = createRelief(0,0,64,64,() => 1);
    const previous = f.revision;
    f.grade[16 + 8 * f.cols] = Grade.Road;
    expect(sculpt(f,16,8,2,3)).toBe(true);
    expect(heightAt(f,16,8)).toBe(1);
    expect(heightAt(f,15,8)).toBeGreaterThan(2);
    expect(f.tiles.filter(t => t.revision > previous).map(t => t.x)).toEqual([0,16]);
    expect(f.high).toBeCloseTo(2.6875);
    expect(f.natural[15 + 8*f.cols]).toBe(1);
    expect(sculpt(f,16,8,.25,5)).toBe(false);
    expect(f.revision).toBe(previous + 1);
    expect(() => onGround(f, () => { throw Error("paint"); })).toThrow("paint");
    expect(groundZ(5,5)).toBe(0);
  });

  it("keeps an independent deck over the same surveyed route", () => {
    const f = createRelief(0,0,12,12,(x) => x/8);
    const line = (layer: number): RoadSegment => ({
      id: "s"+layer, startId: "a", endId: "b", points: [0,12].map(x => ({ x,y:6,elev:layer*7 })),
      layer, width: 3, shoulder: .5, laneIds: [], surface: "asphalt", roadClass: "residential",
    });
    const net: RoadNetwork = { grade: f, segments:[line(0),line(1)], nodes:[], lanes:[], accesses:[],mesh:[] };
    expect(roadSurfaceAt(net,6,6,0).elev).toBe(.75);
    expect(roadSurfaceAt(net,6,6,1).elev).toBe(7);
    expect(roadSurfaceAt(net,6,6,2).on).toBe(false);
    const d = {x:6,y:6,heading:0,elev:7};
    expect(pieceHidesDozer(d,6,6,1,1,0,1)).toBe(false);
    expect(pieceHidesDozer(d,6,6,1,1,7,8)).toBe(true);
  });

  it("rejects malformed fields and bounds work on external inputs", () => {
    for (const n of [NaN,Infinity,-1,0,1.2,513]) expect(() => createRelief(0,0,n,20,()=>1)).toThrow(RangeError);
    for (const z of [NaN,Infinity,-5000]) expect(() => createRelief(0,0,2,2,()=>z)).toThrow(RangeError);
    const f = createRelief(0,0,6,6,()=>5);
    expect(sculpt(f,0,0,1e9,1)).toBe(false);
    expect(pickTerrain(f, NaN, 1)).toBeUndefined();
    expect(heightAt(f,Infinity,5)).toBe(0);
  });

  it("keeps campaign, county, and invalid links on the existing path", () => {
    for (const search of ["?mode=challenge&terrain=bluff","?mode=sandbox&terrain=__proto__",
      "?mode=sandbox&terrain=urban&region=US-WI&county=4","?mode=sandbox&terrain=urban&home=1"])
      expect(parseSessionFromSearch(search).terrainStudy).toBeUndefined();
    expect(parseSessionFromSearch("?mode=sandbox&terrain=valley").terrainStudy).toBe("valley");
  });
});
