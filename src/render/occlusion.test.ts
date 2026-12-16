import { describe, expect, it } from "vitest";
import { applyCellDamage, createBuildingFromArchetype } from "../structure/building";
import { ParticlePool } from "../fx/particles";
import { getBuildingSurfaces } from "./buildingSurfaces";
import {
  cutawayFade,
  WALL_OCCLUDE_ALPHA,
  WALL_OCCLUDE_NEAR,
  buildingHidesDozer,
  skylineHidesDozer,
  skylineBlocksDriver,
  pieceHidesDozer,
  wallCellOcclusionFade,
  wallSpanFadeRuns,
  type OccludeDozer,
} from "./occlusion";
import { FLOOR_Z } from "../game/constants";

function ranchAt(x = 20, y = 8) {
  return createBuildingFromArchetype("ranch", "RANCH", x, y);
}

function dozer(x: number, y: number, heading = -Math.PI / 2): OccludeDozer {
  return { x, y, heading };
}

function southFade(b: ReturnType<typeof ranchAt>, gx: number, d: OccludeDozer): number {
  return wallCellOcclusionFade(b, "south", gx, b.d - 1, 0, d);
}

function eastFade(b: ReturnType<typeof ranchAt>, gy: number, d: OccludeDozer): number {
  return wallCellOcclusionFade(b, "east", b.w - 1, gy, 0, d);
}

describe("wall cell occlusion fade", () => {
  it("keeps the intact ranch solid from the south lawn spawn", () => {
    const b = ranchAt();
    const lawn = dozer(b.x + b.w * b.cellSize * 0.5, b.y + b.d * b.cellSize + 3.5);
    for (let gx = 0; gx < b.w; gx++) expect(southFade(b, gx, lawn)).toBe(1);
    for (let gy = 0; gy < b.d; gy++) expect(eastFade(b, gy, lawn)).toBe(1);
  });

  it("does not ghost the distant south facade from north of the house", () => {
    const b = ranchAt();
    const behind = dozer(b.x + b.w * b.cellSize * 0.5, b.y - 1.2);
    for (let gx = 0; gx < b.w; gx++) expect(southFade(b, gx, behind)).toBe(1);
    for (let gy = 0; gy < b.d; gy++) expect(eastFade(b, gy, behind)).toBe(1);
  });

  it("ghosts only the south cell that covers a dozer just inside the wall", () => {
    const b = ranchAt();
    const cs = b.cellSize;
    const mid = dozer(b.x + 2.5 * cs, b.y + b.d * cs - 0.85, Math.PI / 2);
    expect(southFade(b, 2, mid)).toBe(WALL_OCCLUDE_ALPHA);
    expect(southFade(b, 0, mid)).toBe(1);
    expect(southFade(b, 4, mid)).toBe(1);
    expect(eastFade(b, 0, mid)).toBe(1);
  });

  it("ghosts an east cell the dozer is pressed against, not the far south wing", () => {
    const b = ranchAt();
    const cs = b.cellSize;
    const against = dozer(b.x + b.w * cs - 0.8, b.y + 1.5 * cs, 0);
    expect(eastFade(b, 1, against)).toBe(WALL_OCCLUDE_ALPHA);
    expect(southFade(b, 0, against)).toBe(1);
  });

  it("stays solid when the dozer is beside a wall but on the camera side of it", () => {
    const b = ranchAt();
    const cs = b.cellSize;
    const southOfSouth = dozer(b.x + 2.5 * cs, b.y + b.d * cs + 0.7, -Math.PI / 2);
    expect(southFade(b, 2, southOfSouth)).toBe(1);
    const eastOfEast = dozer(b.x + b.w * cs + 0.7, b.y + 1.5 * cs, Math.PI);
    expect(eastFade(b, 1, eastOfEast)).toBe(1);
  });

  it("leaves a south cell solid when the dozer is near but laterally clear", () => {
    const b = ranchAt();
    const cs = b.cellSize;
    const west = dozer(b.x - 1.6, b.y + b.d * cs - 0.7, 0);
    expect(southFade(b, 2, west)).toBe(1);
  });

  it("splits a merged south span so only the blocking run fades", () => {
    const b = ranchAt();
    const cs = b.cellSize;
    const mid = dozer(b.x + 2.5 * cs, b.y + b.d * cs - 0.85, Math.PI / 2);
    const south = getBuildingSurfaces(b).walls.find((w) => w.dir === "south" && w.gy0 === b.d - 1);
    expect(south).toBeTruthy();
    const runs = wallSpanFadeRuns(b, south!, mid);
    expect(runs.length).toBeGreaterThan(1);
    expect(runs.some((r) => r.fade === WALL_OCCLUDE_ALPHA)).toBe(true);
    expect(runs.some((r) => r.fade === 1 && r.span.gx0 === 0)).toBe(true);
    expect(runs.some((r) => r.fade === 1 && r.span.gx1 === b.w - 1)).toBe(true);
  });

  it("after a south breach, remaining wing walls stay solid unless they cover the dozer", () => {
    const b = ranchAt();
    applyCellDamage(b, b.grid[0]![2]![b.d - 1]!, 999, 0, 1, new ParticlePool(), []);
    const lawn = dozer(b.x + b.w * b.cellSize * 0.5, b.y + b.d * b.cellSize + 3.5);
    expect(southFade(b, 0, lawn)).toBe(1);
    expect(southFade(b, 4, lawn)).toBe(1);
    const hole = dozer(b.x + 2.5 * b.cellSize, b.y + (b.d - 0.4) * b.cellSize, -Math.PI / 2);
    expect(southFade(b, 0, hole)).toBe(1);
    expect(southFade(b, 4, hole)).toBe(1);
  });

  it("keeps the near radius tight enough that a house-depth gap does not fade", () => {
    const b = ranchAt();
    expect(b.d * b.cellSize).toBeGreaterThan(WALL_OCCLUDE_NEAR);
  });
});

describe("dozer hidden by in-front geometry", () => {
  it("marks a mid-rise roof that stands between the dozer and the camera", () => {
    const b = createBuildingFromArchetype("walkup-block", "WALKUP", 20, 20);
    const bw = b.w * b.cellSize;
    const bd = b.d * b.cellSize;
    const roofTop = b.floors * FLOOR_Z;
    const behind = dozer(b.x + bw * 0.5, b.y - 1.4, Math.PI / 2);
    expect(pieceHidesDozer(behind, b.x, b.y, bw, bd, roofTop - FLOOR_Z, roofTop)).toBe(true);
  });

  it("stays off when the dozer is on the camera side of the same mid-rise", () => {
    const b = createBuildingFromArchetype("walkup-block", "WALKUP", 20, 20);
    const bw = b.w * b.cellSize;
    const bd = b.d * b.cellSize;
    const roofTop = b.floors * FLOOR_Z;
    const lawn = dozer(b.x + bw * 0.5, b.y + bd + 3.2, -Math.PI / 2);
    expect(pieceHidesDozer(lawn, b.x, b.y, bw, bd, roofTop - FLOOR_Z, roofTop)).toBe(false);
    expect(buildingHidesDozer(lawn, b)).toBe(false);
  });

  it("does not treat a distant block as hiding the dozer", () => {
    const d = dozer(4, 4);
    expect(pieceHidesDozer(d, 80, 80, 8, 8, 10, 16)).toBe(false);
  });

  it("marks a street-side dozer tucked behind a deep mid-rise", () => {
    const b = createBuildingFromArchetype("walkup-block", "WALKUP", 20, 20);
    const street = dozer(b.x + b.w * b.cellSize * 0.55, b.y + 1.1, Math.PI / 2);
    expect(buildingHidesDozer(street, b)).toBe(true);
    const compact = createBuildingFromArchetype("office-compact-twelve", "SLAB", 40, 20);
    expect(buildingHidesDozer(dozer(compact.x + compact.w * compact.cellSize * 0.55, compact.y + 1.1, Math.PI / 2), compact)).toBe(true);
    const beside = dozer(b.x + b.w * b.cellSize + 4, b.y + b.d * b.cellSize * 0.5, Math.PI);
    expect(buildingHidesDozer(beside, b)).toBe(false);
  });
});

it("finds the tower across a second street only along the projected line of sight", () => {
  const tower = createBuildingFromArchetype("residence-tower", "TOWER", 28, 28);
  const driver = dozer(18, 18);
  expect(buildingHidesDozer(driver, tower)).toBe(false);
  expect(skylineHidesDozer(driver, tower)).toBe(true);
  expect(skylineHidesDozer(dozer(1, 18), tower)).toBe(false);
  expect(skylineHidesDozer({ ...driver, elev: tower.floors * FLOOR_Z }, tower)).toBe(false);
  expect(skylineHidesDozer(driver, ranchAt(28, 28))).toBe(false);
});

it("keeps the office visible when only the blade enters its front corner", () => {
  const b = createBuildingFromArchetype("office-slab-eight", "SLAB", 28, 28);
  const east = b.x + b.w * b.cellSize, south = b.y + b.d * b.cellSize;
  expect(skylineHidesDozer(dozer(east - .4, south - .4), b)).toBe(true);
  expect(skylineBlocksDriver(dozer(east + 1, south + 1, -Math.PI * .75), b)).toBe(false);
  expect(skylineBlocksDriver(dozer(east + 1, south - 3, Math.PI), b)).toBe(false);
  expect(skylineBlocksDriver(dozer(east - 3, south + 1), b)).toBe(false);
  expect(skylineBlocksDriver(dozer(b.x - 3, b.y - 3), b)).toBe(true);
});

it("still detects the blade passing behind the corner of a tower", () => {
  const b = createBuildingFromArchetype("twin-office-building", "OFFICES", 28, 28);
  const d = dozer(b.x + b.w * b.cellSize - 1, b.y - 2, Math.PI);
  expect(skylineHidesDozer(d, b)).toBe(false);
  expect(skylineBlocksDriver(d, b)).toBe(true);
});

it("cuts a local corridor through upper stories while retaining the driving surface", () => {
  const b = createBuildingFromArchetype("village-hall", "HALL", 0, 0);
  const d = dozer(2, 2);
  expect(cutawayFade(d, b, 2, 2, 1, 1, 0, .23)).toBe(1);
  expect(cutawayFade(d, b, 5, 5, 1, 1, 2 * FLOOR_Z, 3 * FLOOR_Z)).toBeLessThan(.1);
  expect(cutawayFade(d, b, 9, 0, 1, 1, 2 * FLOOR_Z, 3 * FLOOR_Z)).toBe(1);
});
