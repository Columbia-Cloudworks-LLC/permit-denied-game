import { describe, expect, it } from "vitest";
import { FLOOR_Z, SIM_DT } from "../game/constants";
import { ParticlePool } from "../fx/particles";
import { createDozer } from "../vehicle/dozer";
import { createTown } from "../world/town";
import { stepWorld } from "../sim/worldSim";
import { applyCellDamage, createBuilding, createBuildingFromArchetype, stepStructures } from "./building";
import {
  applyBrokenRoofEdge,
  displacedRoofVerts,
  gableEndCaps,
  gablePlanesSloped,
  gableWallVerts,
  gableZAlong,
  generateRoofs,
  liveRoofCount,
  roofCoverage,
  roofFrameBeams,
  roofCoversOnlyOccupied,
  roofHandoffPose,
  roofHeightAt,
  roofTiltAngle,
  sectionOwnsRidge,
  shedWallVerts,
} from "./roof";
import { ARCHETYPES, fullMask, archetypeById } from "../world/archetypes";
import { depthKey, roofPainterDepth } from "../world/iso";
import { slopeFacingLight } from "../render/drawIso";

describe("structural roofs", () => {
  it("lowers a released upper deck during the hinge swing and shares the landing pose", () => {
    const roof = createBuildingFromArchetype("warehouse", "DROP", 0, 0).roofs[0]!;
    const at = (fallT:number, freeDrop:boolean) =>
      displacedRoofVerts({...roof, state:"falling", fallT, freeDrop});
    expect(at(0,true)).toEqual(at(0,false));
    expect(at(1,true)).toEqual(at(1,false));
    const center = (t:number, free:boolean) => at(t,free).reduce((sum,v)=>sum+v.z/roof.verts.length,0);
    expect(center(.4,true)).toBeLessThan(center(.4,false));
    expect(center(.6,true)).toBeLessThan(center(.4,true));
  });

  it("builds sloped gable bays with paired ridge segments", () => {
    const b = createBuildingFromArchetype("cottage", "TEST COTTAGE", 0, 0);
    expect(b.roofs.filter((r) => r.style === "gable").length).toBeGreaterThanOrEqual(b.w * 2);
    for (const roof of b.roofs) {
      const xs = roof.verts.map((v) => v.x);
      const ys = roof.verts.map((v) => v.y);
      expect(Math.max(...xs) - Math.min(...xs)).toBeLessThanOrEqual(b.cellSize + 0.32);
      expect(Math.max(...ys) - Math.min(...ys)).toBeLessThanOrEqual(b.cellSize + 0.32);
    }
    expect(gablePlanesSloped(b.roofs)).toBe(true);
    const zs = b.roofs.flatMap((r) => r.verts.map((v) => v.z));
    expect(Math.max(...zs) - Math.min(...zs)).toBeGreaterThan(0.5);
    const front = b.roofs.reduce((best, roof) => {
      const score = Math.max(...roof.verts.map((v) => v.x + v.y));
      const bestScore = Math.max(...best.verts.map((v) => v.x + v.y));
      return score > bestScore ? roof : best;
    });
    const ridgeZ = Math.max(...front.verts.map((v) => v.z));
    const eaveDepth = Math.max(
      ...front.verts.filter((v) => v.z < ridgeZ - 0.2).map((v) => depthKey(v.x, v.y, v.z)),
    );
    const ridgeDepth = Math.max(
      ...front.verts.filter((v) => v.z >= ridgeZ - 0.2).map((v) => depthKey(v.x, v.y, v.z)),
    );
    expect(eaveDepth).toBeGreaterThan(ridgeDepth);
    expect(roofPainterDepth(front.verts)).toBeGreaterThanOrEqual(eaveDepth);
    const frontCell = b.cells
      .filter((c) => c.floor === b.floors - 1)
      .reduce((best, c) => (c.gx + c.gy > best.gx + best.gy ? c : best));
    const wallDepth = depthKey(
      b.x + (frontCell.gx + 0.5) * b.cellSize,
      b.y + (frontCell.gy + 0.5) * b.cellSize,
      frontCell.floor * FLOOR_Z,
    );
    expect(roofPainterDepth(front.verts)).toBeGreaterThan(wallDepth);
    const eaveZ = Math.min(...b.roofs.flatMap((r) => r.verts.map((v) => v.z)));
    expect(eaveZ).toBeCloseTo(b.floors * FLOOR_Z, 5);
    const lights = b.roofs.filter((r) => r.style === "gable").map((r) => slopeFacingLight(r.verts));
    expect(Math.max(...lights)).toBeGreaterThan(0);
    expect(Math.min(...lights)).toBeLessThan(0);
  });

  it("places roof sections only over occupied top-floor cells", () => {
    const mask = fullMask(2, 4, 3);
    for (let gy = 0; gy < 3; gy++) mask[1]![0]![gy] = false;
    const a = archetypeById("cottage");
    const b = createBuilding({
      construction: a.construction, openings: a.openings,
      layout: { partitions: false, rooms: [0, 1].map(floor => ({ id: `room-${floor}`, kind: "living", floor, x: floor ? .25 : 0, y: 0, w: floor ? .75 : 1, d: 1, finish: "plank", contents: [] })) },
      kind: "house",
      name: "NOTCH",
      x: 0,
      y: 0,
      w: 4,
      d: 3,
      floors: 2,
      roof: "gable",
      mask,
    });
    expect(roofCoversOnlyOccupied(b)).toBe(true);
    for (const roof of b.roofs) {
      if (roof.floor === 1) expect(roof.support.some((s) => s.gx === 0)).toBe(false);
    }
  });

  it("collapses a roof section after its local top-floor support is removed", () => {
    const b = createBuildingFromArchetype("walkup", "LOCAL", 0, 0);
    const target = b.roofs[0]!;
    const particles = new ParticlePool();
    for (const s of target.support) {
      const cell = b.grid[b.floors - 1]![s.gx]![s.gy]!;
      applyCellDamage(b, cell, 999, 1, 0, particles, []);
    }
    const steps = Math.ceil(2 / SIM_DT);
    for (let i = 0; i < steps; i++) stepStructures([b], SIM_DT, particles, []);
    expect(target.state).toBe("gone");
    expect(b.roofs.some((r) => r.id !== target.id && r.state !== "gone")).toBe(true);
  });

  it("fails remaining roof sections together when most support is lost", () => {
    const b = createBuildingFromArchetype("ranch", "WIDE", 0, 0);
    const particles = new ParticlePool();
    const top = b.floors - 1;
    let n = 0;
    for (const cell of b.cells) {
      if (cell.floor !== top) continue;
      n++;
      if (n <= Math.ceil(b.cells.filter((c) => c.floor === top).length * 0.75)) {
        applyCellDamage(b, cell, 999, 0, 1, particles, []);
      }
    }
    for (let i = 0; i < Math.ceil(2.2 / SIM_DT); i++) stepStructures([b], SIM_DT, particles, []);
    expect(liveRoofCount(b)).toBe(0);
  });

  it("spawns roof debris and mass without a second building bonus", () => {
    const town = createTown();
    const house = town.buildings[0]!;
    const particles = new ParticlePool();
    for (const cell of house.cells) applyCellDamage(house, cell, 999, 0, 1, particles, []);
    const dozer = createDozer(town.maxX - 2, town.maxY - 2, 0);
    let cashEvents = 0;
    for (let i = 0; i < 360; i++) {
      const out = stepWorld(town, dozer, particles, SIM_DT);
      cashEvents += out.events.filter((e) => e.kind === "cash" && e.cash === 140).length;
    }
    expect(house.fullyDown).toBe(true);
    expect(house.roofs.every((r) => r.state === "gone")).toBe(true);
    expect(cashEvents).toBe(1);
    expect(town.rubble.length + town.pile.totalMass()).toBeGreaterThan(1);
  });

  it("samples roof-plane height below the ridge and fills the gable end", () => {
    const b = createBuildingFromArchetype("cottage", "FLUSH", 0, 0);
    const zs = b.roofs.flatMap((r) => r.verts.map((v) => v.z));
    const eaveZ = Math.min(...zs);
    const ridgeZ = Math.max(...zs);
    const cx = b.x + (b.w - 0.4) * b.cellSize;
    const cy = b.y + 0.28;
    const z = roofHeightAt(b, cx, cy);
    expect(z).not.toBeNull();
    expect(z!).toBeGreaterThan(eaveZ - 0.05);
    expect(z!).toBeLessThan(ridgeZ - 0.15);
    const caps = gableEndCaps(b);
    expect(caps).toHaveLength(1);
    expect(caps[0]!.face).toBe("east");
    expect(caps[0]!.peak.z).toBeGreaterThan(caps[0]!.a.z + 0.5);
    expect(caps[0]!.peak.x).toBeCloseTo(b.x + b.w * b.cellSize, 5);
    const walk = createBuildingFromArchetype("walkup", "END", 10, 10);
    expect(gableEndCaps(walk)[0]?.face).toBe("south");
  });

  it("raises shed walls to the sloped roof so the lot does not show through", () => {
    const b = createBuildingFromArchetype("warehouse", "SHED FILL", 0, 0);
    const story = b.floors * FLOOR_Z;
    const z0 = (b.floors - 1) * FLOOR_Z;
    const y1 = b.y + b.d * b.cellSize;
    const x1 = b.x + b.w * b.cellSize;
    const southZ = roofHeightAt(b, b.x + b.w * b.cellSize * 0.5, y1 - 0.04);
    expect(southZ).not.toBeNull();
    expect(southZ!).toBeGreaterThan(story + 0.4);
    const south = shedWallVerts(b, "south", b.x, x1, y1, z0);
    expect(south).not.toBeNull();
    expect(Math.max(...south!.map((v) => v.z))).toBeGreaterThan(story + 0.4);
    const east = shedWallVerts(b, "east", b.y, y1, x1, z0);
    expect(east).toHaveLength(4);
    const eastZs = east!.map((v) => v.z);
    expect(Math.max(...eastZs)).toBeGreaterThan(Math.min(...eastZs) + 0.3);
    expect(shedWallVerts(createBuildingFromArchetype("storefront", "FLAT", 4, 0), "south", 4, 8, 3, 0)).toBeNull();
  });

  it("sits flat roofs on the story top so the lot does not show through", () => {
    const shop = createBuildingFromArchetype("storefront", "FLAT LID", 0, 0);
    const zs = shop.roofs.flatMap((r) => r.verts.map((v) => v.z));
    expect(Math.min(...zs)).toBeCloseTo(shop.floors * FLOOR_Z, 5);
    expect(Math.max(...zs)).toBeCloseTo(shop.floors * FLOOR_Z, 5);
    const xs = shop.roofs.flatMap((r) => r.verts.map((v) => v.x));
    const ys = shop.roofs.flatMap((r) => r.verts.map((v) => v.y));
    expect(Math.min(...xs)).toBeLessThan(shop.x);
    expect(Math.max(...xs)).toBeGreaterThan(shop.x + shop.w * shop.cellSize);
    expect(Math.min(...ys)).toBeLessThan(shop.y);
    expect(Math.max(...ys)).toBeGreaterThan(shop.y + shop.d * shop.cellSize);
    const shed = createBuildingFromArchetype("warehouse", "SHED EAVE", 8, 0);
    const low = Math.min(...shed.roofs.flatMap((r) => r.verts.map((v) => v.z)));
    expect(low).toBeCloseTo(shed.floors * FLOOR_Z, 5);
  });

  it("joins the gable peak into one wall polygon instead of a floating triangle", () => {
    const b = createBuildingFromArchetype("cottage", "GABLE WALL", 0, 0);
    const cap = gableEndCaps(b)[0]!;
    const y0 = cap.a.y;
    const y1 = cap.b.y;
    const mid = (y0 + y1) * 0.5;
    expect(gableZAlong(cap, y0)).toBeCloseTo(cap.a.z, 5);
    expect(gableZAlong(cap, y1)).toBeCloseTo(cap.b.z, 5);
    expect(gableZAlong(cap, mid)).toBeCloseTo(cap.peak.z, 5);
    const z0 = (b.floors - 1) * FLOOR_Z;
    const full = gableWallVerts(cap, y0, y1, cap.a.x, z0);
    expect(full).toHaveLength(5);
    expect(Math.min(...full.map((v) => v.z))).toBe(z0);
    expect(Math.max(...full.map((v) => v.z))).toBeCloseTo(cap.peak.z, 5);
    const half = gableWallVerts(cap, y0, mid - 0.02, cap.a.x, z0);
    expect(half).toHaveLength(4);
    expect(gableZAlong(cap, (y0 + mid) * 0.5)).toBeGreaterThan(cap.a.z + 0.2);
    const walk = createBuildingFromArchetype("walkup", "SOUTH GABLE", 10, 10);
    const south = gableEndCaps(walk)[0]!;
    expect(south.face).toBe("south");
    const span = gableWallVerts(south, south.a.x, south.b.x, south.a.y, (walk.floors - 1) * FLOOR_Z);
    expect(span).toHaveLength(5);
  });

  it("clips each ranch bay ridge to the bay it owns", () => {
    const b = createBuildingFromArchetype("ranch", "RIDGE BAYS", 0, 0);
    const ridged = b.roofs.filter((r) => r.ridge);
    expect(ridged.length).toBeGreaterThan(0);
    const full = Math.max(...ridged.map((r) => r.ridge!.bx)) - Math.min(...ridged.map((r) => r.ridge!.ax));
    expect(full).toBeGreaterThan(b.w * b.cellSize);
    for (const roof of ridged) {
      const xs = roof.verts.map((v) => v.x);
      expect(roof.ridge!.ax).toBeCloseTo(Math.min(...xs), 5);
      expect(roof.ridge!.bx).toBeCloseTo(Math.max(...xs), 5);
      expect(roof.ridge!.bx - roof.ridge!.ax).toBeLessThan(b.cellSize + 0.32);
    }
    const col2 = b.roofs.filter((r) => r.support.every((s) => s.gx === 2));
    expect(col2.length).toBeGreaterThanOrEqual(2);
    const col2Ridge = col2.filter((r) => r.ridge);
    expect(col2Ridge.some((r) => sectionOwnsRidge(b, r))).toBe(true);
    if (col2Ridge.length > 1) {
      expect(sectionOwnsRidge(b, col2Ridge[0]!)).not.toBe(sectionOwnsRidge(b, col2Ridge[1]!));
    }
  });

  it("drops only the demolished bay's ridge segment", () => {
    const b = createBuildingFromArchetype("ranch", "RIDGE HOLE", 0, 0);
    const particles = new ParticlePool();
    const mid = 2;
    for (const cell of b.cells) {
      if (cell.gx === mid) applyCellDamage(b, cell, 999, 0, 1, particles, []);
    }
    for (let i = 0; i < Math.ceil(1.4 / SIM_DT); i++) stepStructures([b], SIM_DT, particles, []);
    const holeX0 = b.x + mid * b.cellSize;
    const holeX1 = b.x + (mid + 1) * b.cellSize;
    const live = b.roofs.filter((r) => r.state !== "gone" && r.state !== "falling" && r.ridge);
    expect(live.length).toBeGreaterThan(0);
    for (const roof of live) {
      const spansHole = roof.ridge!.ax < holeX0 + 0.02 && roof.ridge!.bx > holeX1 - 0.02;
      expect(spansHole).toBe(false);
    }
    const end = live.filter((r) => r.support.every((s) => s.gx === b.w - 1));
    expect(end.length).toBeGreaterThan(0);
    expect(end.every((r) => r.ridge!.ax >= holeX1 - 0.02)).toBe(true);
    const east = gableEndCaps(b);
    expect(east[0]?.face).toBe("east");
  });

  it("keeps a roof bay drawn after a local wall breach instead of cutting the column away", () => {
    const b = createBuildingFromArchetype("ranch", "NO CUTAWAY", 0, 0);
    const particles = new ParticlePool();
    const south = b.roofs.find((r) => roofCoverage(r).some((s) => s.gx === 2 && s.gy === b.d - 1))!;
    const north = b.roofs.find((r) => roofCoverage(r).some((s) => s.gx === 2 && s.gy === 0))!;
    applyCellDamage(b, b.grid[0]![2]![b.d - 1]!, 999, 0, 1, particles, []);
    for (let i = 0; i < 4; i++) stepStructures([b], SIM_DT, particles, []);
    expect(south.state).not.toBe("gone");
    expect(north.state).toBe("intact");
    expect(north.sag).toBeLessThan(0.05);
    expect(liveRoofCount(b)).toBe(b.roofs.length);
  });

  it("tips a failing ranch bay toward the lost support instead of sliding down flat", () => {
    const b = createBuildingFromArchetype("ranch", "TIP", 0, 0);
    const particles = new ParticlePool();
    const south = b.roofs.find((r) => roofCoverage(r).some((s) => s.gx === 1 && s.gy === b.d - 1))!;
    const rest = south.verts.map((v) => ({ ...v }));
    applyCellDamage(b, b.grid[0]![1]![b.d - 1]!, 999, 0, 1, particles, []);
    for (let i = 0; i < Math.ceil(0.28 / SIM_DT); i++) stepStructures([b], SIM_DT, particles, []);
    expect(south.state === "sagging" || south.state === "falling").toBe(true);
    expect(roofTiltAngle(south)).toBeGreaterThan(0.08);
    const moved = displacedRoofVerts(south);
    expect(moved.some((v, i) => Math.hypot(v.x - rest[i]!.x, v.y - rest[i]!.y, v.z - rest[i]!.z) > 0.08)).toBe(true);
  });

  it("staggers neighboring ranch bays so they do not fall as one slab", () => {
    const b = createBuildingFromArchetype("ranch", "STAGGER", 0, 0);
    const particles = new ParticlePool();
    for (const gx of [1, 2, 3]) {
      applyCellDamage(b, b.grid[0]![gx]![b.d - 1]!, 999, 0, 1, particles, []);
    }
    const south = [1, 2, 3].map((gx) => b.roofs.find((r) => roofCoverage(r).some((s) => s.gx === gx && s.gy === b.d - 1))!);
    let firstFall = -1;
    for (let i = 0; i < Math.ceil(1.2 / SIM_DT); i++) {
      stepStructures([b], SIM_DT, particles, []);
      const falling = south.filter((r) => r.state === "falling" || r.state === "gone").length;
      if (firstFall < 0 && falling > 0) firstFall = falling;
    }
    expect(firstFall).toBeGreaterThan(0);
    expect(firstFall).toBeLessThan(3);
  });

  it("hands a falling bay to debris at the displaced panel pose", () => {
    const b = createBuildingFromArchetype("ranch", "HANDOFF", 0, 0);
    const particles = new ParticlePool();
    const south = b.roofs.find((r) => roofCoverage(r).some((s) => s.gx === 0 && s.gy === b.d - 1))!;
    applyCellDamage(b, b.grid[0]![0]![b.d - 1]!, 999, 0, 1, particles, []);
    let spawn: { x: number; y: number; source?: string; elev?: number; panelW?: number; panelD?: number } | undefined;
    for (let i = 0; i < Math.ceil(1.6 / SIM_DT); i++) {
      const out = stepStructures([b], SIM_DT, particles, []);
      const roofSpawn = out.rubbleSpawns.find((s) => s.source === "roof");
      if (roofSpawn) spawn = roofSpawn;
    }
    expect(south.state).toBe("gone");
    expect(south.fallT).toBe(1);
    expect(spawn).toBeDefined();
    const land = roofHandoffPose(south);
    expect(roofTiltAngle(south)).toBeLessThan(0.1);
    expect(land.z).toBeLessThan(0.35);
    expect(Math.hypot(spawn!.x - land.x, spawn!.y - land.y)).toBeLessThan(0.35);
    expect(Math.abs((spawn!.elev ?? 0) - Math.max(0.05, land.z - 0.06))).toBeLessThan(0.08);
    expect(spawn!.panelW).toBeGreaterThan(0.7);
    expect(Math.abs((spawn!.panelW ?? 0) - land.panelW)).toBeLessThan(0.2);
    expect(Math.abs((spawn!.panelD ?? 0) - land.panelD)).toBeLessThan(0.2);
  });

  it("keeps sloped rafters attached to a ranch bay and jags only exposed edges", () => {
    const b = createBuildingFromArchetype("ranch", "FRAMING", 0, 0);
    const mid = b.roofs.find((r) => roofCoverage(r).some((s) => s.gx === 2 && s.gy === b.d - 1))!;
    const beams = roofFrameBeams(mid);
    const rafters = beams.filter((beam) => beam.kind === "rafter");
    expect(rafters.length).toBe(3);
    expect(rafters.every((beam) => Math.abs(beam.b.z - beam.a.z) > 0.35)).toBe(true);
    const particles = new ParticlePool();
    for (const cell of b.cells) {
      if (cell.gx === 1) applyCellDamage(b, cell, 999, 0, 1, particles, []);
    }
    for (let i = 0; i < Math.ceil(1.2 / SIM_DT); i++) stepStructures([b], SIM_DT, particles, []);
    const raw = displacedRoofVerts(mid);
    const broken = applyBrokenRoofEdge(b, mid, raw);
    expect(broken.some((v, i) => Math.hypot(v.x - raw[i]!.x, v.y - raw[i]!.y) > 0.01)).toBe(true);
    expect(applyBrokenRoofEdge(b, mid, raw)).toEqual(broken);
  });

  it("tears a tipping roof open on the sides it falls toward", () => {
    const b = createBuildingFromArchetype("ranch", "FRAMING", 0, 0);
    const roof = { ...b.roofs[0]!, neighbors: undefined, state: "falling" as const, fallT: 0 };
    const raw = displacedRoofVerts(roof);
    const [minX, maxX] = [Math.min(...raw.map((v) => v.x)), Math.max(...raw.map((v) => v.x))];
    const [minY, maxY] = [Math.min(...raw.map((v) => v.y)), Math.max(...raw.map((v) => v.y))];
    const pulled = (verts: typeof raw, onEdge: (v: (typeof raw)[number]) => boolean, inward: (v: (typeof raw)[number], r: (typeof raw)[number]) => boolean) =>
      verts.some((v, i) => onEdge(raw[i]!) && inward(v, raw[i]!));
    const southEast = applyBrokenRoofEdge(b, { ...roof, fallDx: 0.5, fallDy: 0.5 }, raw);
    expect(pulled(southEast, (r) => r.x >= maxX - 0.1, (v, r) => v.x < r.x)).toBe(true);
    expect(pulled(southEast, (r) => r.y >= maxY - 0.1, (v, r) => v.y < r.y)).toBe(true);
    const northWest = applyBrokenRoofEdge(b, { ...roof, fallDx: -0.5, fallDy: -0.5 }, raw);
    expect(pulled(northWest, (r) => r.x <= minX + 0.1, (v, r) => v.x > r.x)).toBe(true);
    expect(pulled(northWest, (r) => r.y <= minY + 0.1, (v, r) => v.y > r.y)).toBe(true);
  });

  it("regenerates the same gable geometry for the same footprint", () => {
    const a = createBuildingFromArchetype("cottage", "A", 4, 5);
    const b = createBuildingFromArchetype("cottage", "B", 4, 5);
    expect(generateRoofs(a).map((r) => r.verts.map((v) => `${v.x}:${v.y}:${v.z}`).join("/"))).toEqual(
      generateRoofs(b).map((r) => r.verts.map((v) => `${v.x}:${v.y}:${v.z}`).join("/")),
    );
  });

  it("tiles village-hall and other long canopies to cell-scale panels", () => {
    const hall = createBuildingFromArchetype("village-hall", "HALL", 0, 0);
    const exposed = hall.floorTiles.filter(
      (t) => !hall.floorTiles.some((u) => u.floor === t.floor + 1 && u.gx === t.gx && u.gy === t.gy),
    );
    const covered = new Set(hall.roofs.flatMap((r) => roofCoverage(r).map((c) => `${r.floor}:${c.gx}:${c.gy}`)));
    expect(covered.size).toBe(exposed.length);
    for (const roof of hall.roofs) {
      expect(roofCoverage(roof).length).toBe(1);
      const xs = roof.verts.map((v) => v.x);
      const ys = roof.verts.map((v) => v.y);
      expect(Math.max(...xs) - Math.min(...xs)).toBeLessThanOrEqual(hall.cellSize + 0.32);
      expect(Math.max(...ys) - Math.min(...ys)).toBeLessThanOrEqual(hall.cellSize + 0.32);
      expect(roof.support.length).toBeGreaterThan(0);
    }
    for (let i = 0; i < 120; i++) stepStructures([hall], SIM_DT, new ParticlePool(), []);
    expect(hall.roofs.every((r) => r.state === "intact")).toBe(true);
  });

  it("keeps every authored roof cell-scale, except industrial two-cell metal bays", () => {
    for (const def of ARCHETYPES) {
      if (def.elevatedTank || def.openDecks) continue;
      const b = createBuildingFromArchetype(def.id, def.id, 0, 0);
      const industrial =
        b.construction.walls === "frame" && b.construction.roof === "metal" && !b.coreCollapse;
      const limit = b.cellSize * (industrial ? 2 : 1) + 0.35;
      expect(roofCoversOnlyOccupied(b), def.id).toBe(true);
      for (const roof of b.roofs) {
        const xs = roof.verts.map((v) => v.x);
        const ys = roof.verts.map((v) => v.y);
        expect(Math.max(...xs) - Math.min(...xs), def.id).toBeLessThanOrEqual(limit);
        expect(Math.max(...ys) - Math.min(...ys), def.id).toBeLessThanOrEqual(limit);
        if (b.cells.some((c) => c.floor === roof.floor && c.isSupport)) {
          expect(roof.support.length, def.id).toBeGreaterThan(0);
        }
      }
    }
  });
});
