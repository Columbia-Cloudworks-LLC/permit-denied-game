import { describe, expect, it } from "vitest";
import { SIM_DT } from "../game/constants";
import { ParticlePool } from "../fx/particles";
import { applyCellDamage, createBuildingFromArchetype, stepStructures } from "../structure/building";
import { fixtureCatalog } from "../structure/interior";
import { neighborRoofBayOpen, roofCoverage, roofFrameBeams } from "../structure/roof";
import { depthKey, roofPainterDepth } from "../world/iso";
import { eaveWallFaceDepth, getBuildingSurfaces } from "./buildingSurfaces";
import { landingOpacity } from './buildingLod';
import { interiorCmds, roofCommandDepth, roofShowsFrame } from "./interiorDraw";
import { wallSpanFadeRuns } from "./occlusion";
import { PAL } from "./palette";

function smash(b: ReturnType<typeof createBuildingFromArchetype>, gx: number, gy: number): void {
  applyCellDamage(b, b.grid[0]![gx]![gy]!, 999, 0, 1, new ParticlePool(), []);
}

describe("ranch interior draw order", () => {
  it("keeps unique slab and fixture identities when a falling tile changes the list", () => {
    const b = createBuildingFromArchetype("ranch", "POSE", 0, 0);
    const before = interiorCmds(b, 1, {reveal:true, trackPaint:true});
    const ids = before.flatMap(c => c.stationaryId ? [c.stationaryId] : []);
    expect(ids.some(k => k.startsWith("fixture:"))).toBe(true);
    expect(ids.some(k => k.startsWith("slab:"))).toBe(true);
    expect(new Set(ids).size).toBe(ids.length);
    b.floorTiles.push({...b.floorTiles[0]!, state:"falling", fallT:.3});
    const after = interiorCmds(b, 1, {reveal:true, trackPaint:true});
    expect(after).toHaveLength(before.length + 1);
    expect(after[0]!.stationaryId).toBeUndefined();
    expect(after.flatMap(c => c.stationaryId ? [c.stationaryId] : [])).toEqual(ids);
    const fixture = b.fixtures.find(f => ids.includes("fixture:"+f.id))!;
    const key = "fixture:"+fixture.id;
    const pose = before.find(c => c.stationaryId === key)!.interiorPaint;
    fixture.pose.crush += .1;
    b.visualRevision++;
    const next = interiorCmds(b, 1, {reveal:true, trackPaint:true});
    expect(next.find(c => c.stationaryId === key)!.interiorPaint).not.toEqual(pose);
  });

  it("orders rear linings between the floors when a rooftop is stripped", () => {
    const b = createBuildingFromArchetype("warehouse", "LINING", 2, 6);
    b.roofImpact = { x: b.x, y: b.y, dx: 1, dy: 0, floor: b.floors-1 };
    const commands = interiorCmds(b, 1, { reveal: true, replay: true });
    const first = (kind: string, floor: number) => Math.min(...commands
      .filter(c => c.kind === kind && c.floor === floor).map(c => c.depth));
    expect(first("stub",0)).toBeGreaterThan(first("floor",0));
    expect(first("stub",0)).toBeLessThan(first("floor",1));
    expect(first("stub",1)).toBeGreaterThan(first("floor",1));
    expect(Number.isFinite(first("stub",1))).toBe(true);
  });

  it("blends the falling finish into the rubble before its simulation handoff", () => {
    const b = createBuildingFromArchetype("ranch", "TILES", 0, 0);
    const piece = {...b.floorTiles[0]!, state: "falling" as const, fallT: .66};
    b.floorTiles.push(piece);
    const draw = (replay:boolean) => interiorCmds(b, 1, {replay, reveal:true})[0]!.paintAlpha;
    expect(draw(true)).toBe(1);
    piece.fallT = .84;
    expect(draw(true)).toBeCloseTo(.25);
    expect(draw(false)).toBe(1);
    piece.fallT = 32/33;
    expect(draw(true)).toBeLessThan(.002);
    const roof = Array.from({length:43}, (_,i) => 1 - (1 - landingOpacity(i/42))**3);
    for (let j=1;j<roof.length;j++) {
      expect(roof[j-1]! - roof[j]!).toBeGreaterThanOrEqual(0);
      expect(roof[j-1]! - roof[j]!).toBeLessThan(.24);
    }
    expect(roof.at(-1)).toBe(0);
  });

  it("compresses the counter under the falling sheet in a replay without changing its collision box", () => {
    const b = createBuildingFromArchetype("ranch", "CRUSH", 0, 0);
    const f = b.fixtures.find(f => f.kind === "counter")!;
    const h = f.h;
    const panel = b.roofs.find(r => roofCoverage(r).some(c => f.support.some(s => s.gx === c.gx && s.gy === c.gy)))!;
    const draw = (replay = true) => interiorCmds(b,1,{reveal:true,trackPaint:true,replay})
      .find(c => c.stationaryId === "fixture:" + f.id)!;
    const baseline = draw();
    panel.state = "falling";
    panel.fallT = .76;
    expect(draw().paintAlpha).toBe(1);
    panel.fallT = .88;
    expect(draw().paintAlpha).toBeCloseTo(.75);
    expect(draw().interiorPaint).not.toBe(baseline.interiorPaint);
    expect(draw(false).paintAlpha).toBe(1);
    panel.fallT = .999;
    expect(draw().paintAlpha).toBeLessThan(.01);
    expect(f.h).toBe(h);
  });

  it("paints the kitchen slab behind the back-wall counter", () => {
    const b = createBuildingFromArchetype("ranch", "ORDER", 0, 0);
    for (const gy of [1, 2]) {
      smash(b, 0, gy);
      smash(b, 1, gy);
    }
    const cmds = interiorCmds(b, 1);
    const kitchenFloors = cmds.filter((c) => c.kind === "floor");
    const fixtures = cmds.filter((c) => c.kind === "fixture");
    expect(kitchenFloors.length).toBeGreaterThan(0);
    expect(fixtures.length).toBeGreaterThan(0);
    expect(Math.min(...kitchenFloors.map((c) => c.depth))).toBeLessThan(Math.min(...fixtures.map((c) => c.depth)));
  });

  it("keeps a vehicle-sized marker in the back half of a slab above the floor", () => {
    const b = createBuildingFromArchetype("ranch", "CROSS", 0, 0);
    for (const gx of [1, 2, 3]) smash(b, gx, b.d - 1);
    const living = interiorCmds(b, 1).filter((c) => c.kind === "floor");
    expect(living.length).toBeGreaterThan(0);
    const floor = living[0]!;
    const cs = b.cellSize;
    const backX = b.x + 2.2 * cs;
    const backY = b.y + 0.35 * cs;
    expect(floor.depth).toBeLessThan(depthKey(backX, backY, 0.4));
  });

  it("draws exposed furniture and the surviving perimeter after a south breach", () => {
    const b = createBuildingFromArchetype("ranch", "STUB", 0, 0);
    smash(b, 2, b.d - 1);
    const cmds = interiorCmds(b, 1);
    const fixture = cmds.find((c) => c.kind === "fixture");
    const southStubs = cmds.filter((c) => c.kind === "stub");
    expect(fixture).toBeDefined();
    expect(southStubs.length).toBeGreaterThan(0);
  });
});

describe("broken fixture remnants", () => {
  it("keeps ceramic, metal, and wood remnants on their catalog finishes", () => {
    expect(fixtureCatalog("toilet").finish).toBe("ceramic");
    expect(fixtureCatalog("radiator").finish).toBe("metal");
    expect(fixtureCatalog("cabinet").finish).toBe("wood");
    expect(PAL.ceramic).not.toBe(PAL.wood);
    expect(PAL.metal).not.toBe(PAL.wood);
    const b = createBuildingFromArchetype("ranch", "REMNANT", 0, 0);
    smash(b, 4, 0);
    const toilet = b.fixtures.find((f) => f.kind === "toilet")!;
    toilet.broken = true;
    const cmds = interiorCmds(b, 1);
    expect(cmds.some((c) => c.kind === "fixture")).toBe(true);
  });
});

describe("ranch roof framing", () => {
  it("does not hide an intact roof bay when a south wall opens", () => {
    const b = createBuildingFromArchetype("ranch", "ROOF STAYS", 0, 0);
    smash(b, 2, b.d - 1);
    const south = b.roofs.find((r) => roofCoverage(r).some((s) => s.gx === 2 && s.gy === b.d - 1))!;
    const north = b.roofs.find((r) => roofCoverage(r).some((s) => s.gx === 2 && s.gy === 0))!;
    expect(south.state).toBe("intact");
    expect(north.state).toBe("intact");
    expect(roofShowsFrame(b, south)).toBe(false);
    expect(roofShowsFrame(b, north)).toBe(false);
  });

  it("exposes framing on an intact bay only after the neighbor opening appears", () => {
    const b = createBuildingFromArchetype("ranch", "OPENING", 0, 0);
    const left = b.roofs.find((r) => roofCoverage(r).some((s) => s.gx === 1 && s.gy === b.d - 1))!;
    const mid = b.roofs.find((r) => roofCoverage(r).some((s) => s.gx === 2 && s.gy === b.d - 1))!;
    expect(roofShowsFrame(b, mid)).toBe(false);
    expect(neighborRoofBayOpen(b, mid, -1)).toBe(false);
    for (const cell of b.cells) {
      if (cell.gx === 1) smash(b, cell.gx, cell.gy);
    }
    for (let i = 0; i < Math.ceil(1.2 / SIM_DT); i++) stepStructures([b], SIM_DT, new ParticlePool(), []);
    expect(left.state === "gone" || left.state === "falling").toBe(true);
    expect(mid.state).toBe("intact");
    expect(neighborRoofBayOpen(b, mid, -1)).toBe(true);
    expect(roofShowsFrame(b, mid)).toBe(true);
  });

  it("draws rafters along the roof slope instead of a flat ladder", () => {
    const b = createBuildingFromArchetype("ranch", "RAFTERS", 0, 0);
    const south = b.roofs.find((r) => roofCoverage(r).some((s) => s.gy === b.d - 1))!;
    const rise = roofFrameBeams(south)
      .filter((beam) => beam.kind === "rafter")
      .map((beam) => Math.abs(beam.b.z - beam.a.z));
    expect(rise.length).toBe(3);
    expect(Math.min(...rise)).toBeGreaterThan(0.35);
  });
});

describe("ranch interior depth vs facades", () => {
  it("keeps floor painter depth behind a south-edge wall at the same cells", () => {
    const b = createBuildingFromArchetype("ranch", "FACADE", 0, 0);
    smash(b, 2, 2);
    const floor = interiorCmds(b, 1).find((c) => c.kind === "floor");
    expect(floor).toBeDefined();
    const wallD = depthKey(b.x + 2.5 * b.cellSize, b.y + 2.9 * b.cellSize, 1.1);
    expect(floor!.depth).toBeLessThan(wallD);
  });
});

describe("gable roof sort vs eave walls", () => {
  const far = { x: -100, y: -100, heading: 0 };
  type B = ReturnType<typeof createBuildingFromArchetype>;
  const sloped = (b: B) => b.roofs.filter((r) => (r.style === "gable" || r.style === "shed") && r.state !== "gone");
  /** Wall runs on the panel's floor that a covered cell sits on. */
  const eaveSpans = (b: B, roof: B["roofs"][number]) => getBuildingSurfaces(b).walls.filter((s) => s.floor === roof.floor &&
    roofCoverage(roof).some((c) => c.gx >= s.gx0 && c.gx <= s.gx1 && c.gy >= s.gy0 && c.gy <= s.gy1));

  it.each(["cottage", "dairy-building", "gable-barn", "village-hall"] as const)(
    "paints every %s eave panel after the south/east wall runs under it",
    (id) => {
      const b = createBuildingFromArchetype(id, id.toUpperCase(), 0, 0);
      const live = sloped(b);
      expect(live.length).toBeGreaterThan(1);
      let checked = 0;
      for (const roof of live) {
        const command = roofCommandDepth(b, roof, roof.verts);
        expect(command).toBeGreaterThanOrEqual(roofPainterDepth(roof.verts));
        for (const span of eaveSpans(b, roof)) {
          for (const run of wallSpanFadeRuns(b, span, far)) {
            expect(command).toBeGreaterThan(run.span.depth);
            checked++;
          }
        }
      }
      expect(checked).toBeGreaterThan(0);
    },
  );

  it("boosts far dairy bays that raw eave depth would leave behind the south wall", () => {
    const b = createBuildingFromArchetype("dairy-building", "DAIRY", 0, 0);
    const behind = sloped(b).filter((r) => roofPainterDepth(r.verts) <= eaveWallFaceDepth(b, r.floor, roofCoverage(r)));
    expect(behind.length).toBeGreaterThan(0);
    for (const roof of behind) {
      expect(roofCommandDepth(b, roof, roof.verts)).toBeGreaterThan(eaveWallFaceDepth(b, roof.floor, roofCoverage(roof)));
    }
  });

  it("keeps the village hall's lower roof behind the clock tower it rings", () => {
    const b = createBuildingFromArchetype("village-hall", "HALL", 0, 0);
    const towerWalls = getBuildingSurfaces(b).walls.filter((s) => s.floor >= 1).flatMap((s) => wallSpanFadeRuns(b, s, far));
    expect(towerWalls.length).toBeGreaterThan(0);
    // Ground-floor panels north and west of the tower (cells 3-5 x 2-5) are farther from the camera than its faces.
    const behindTower = sloped(b).filter((r) => r.floor === 0 && roofCoverage(r).every((c) =>
      (c.gx <= 2 && c.gy <= 5) || (c.gy <= 1 && c.gx <= 5)));
    expect(behindTower.length).toBeGreaterThan(10);
    for (const roof of behindTower) {
      for (const run of towerWalls) expect(roofCommandDepth(b, roof, roof.verts)).toBeLessThan(run.span.depth);
    }
  });
});
