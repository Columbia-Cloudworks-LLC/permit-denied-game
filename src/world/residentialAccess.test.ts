import { describe, expect, it } from "vitest";
import { campaignLevelById } from "../game/campaign";
import { orientedRect, pointInPoly } from "../game/math";
import { boxBounds, vehicleBoxes } from "../vehicle/world";
import { overlaps } from "./parcelSpace";
import { aabbContainedInPoly } from "./parcels";
import { walkRects } from "./residentialAccess";
import { indexNetwork, meshQuadPolygon } from "./roads";
import { createTown } from "./town";

function suburb() {
  return createTown({ district: "d30", campaign: campaignLevelById("suburb"), seed: 7 });
}

describe("residential access", () => {
  it("connects authored doorways to clipped pavement without reserving blocked fragments", () => {
    const t = suburb();
    const parked = t.vehicles.filter(v => v.residential);
    const obstacles = [...t.props, ...parked.flatMap(v => vehicleBoxes(v).map(boxBounds))];
    const lots = t.lots.filter(l => l.household);
    expect(lots.some(l => l.access?.apron)).toBe(true);
    expect(lots.some(l => l.access?.paths.some(p => p.length >= 4))).toBe(true);
    expect(lots.map(l => l.access)).toEqual(suburb().lots.filter(l => l.household).map(l => l.access));
    for (const lot of lots) {
      const b = t.buildings.find(b => b.lotId === lot.id)!;
      const { paths, pathWidth, stoops, apron } = lot.access!;
      const mesh = t.network.mesh.filter(q => q.drivewayId === lot.drivewayId).map(meshQuadPolygon);
      const onDrive = (p: { x: number; y: number }) => mesh.some(poly => pointInPoly(p.x, p.y, poly));
      expect(mesh.length).toBeGreaterThan(0);
      for (const s of stoops) {
        expect(b.cells.some(c => !c.floor && c.doorS &&
          Math.abs(s.x + s.w / 2 - b.x - (c.gx + .5) * b.cellSize) < .01 &&
          Math.abs(s.y - b.y - (c.gy + 1) * b.cellSize) < .01)).toBe(true);
      }
      for (const path of paths) {
        const { x, y } = path[0];
        expect(stoops.some(s => x >= s.x && x <= s.x + s.w && y >= s.y && y <= s.y + s.d)).toBe(true);
        expect(onDrive(path.at(-1)!)).toBe(true);
        const legs = walkRects(path, pathWidth);
        expect(legs.every((r, i) => i === 0 || overlaps(r, legs[i - 1]))).toBe(true);
      }
      for (const r of [...stoops, ...paths.flatMap(p => walkRects(p, pathWidth)), ...(apron ? [apron] : [])]) {
        expect(aabbContainedInPoly(r, lot.boundary)).toBe(true);
        expect(obstacles.some(o => overlaps(o, r))).toBe(false);
      }
      for (const car of parked.filter(v => v.lotId === lot.id)) {
        const drive = indexNetwork(t.network).segmentById.get(lot.drivewayId)!;
        const [a, c] = drive.points;
        const error = Math.abs(Math.sin(car.heading - Math.atan2(c.y - a.y, c.x - a.x)));
        expect(error).toBeLessThan(.033);
        for (const box of vehicleBoxes(car)) {
          expect(orientedRect(box.x, box.y, box.heading, box.w, box.d).every(onDrive)).toBe(true);
        }
      }
    }
  });
});
