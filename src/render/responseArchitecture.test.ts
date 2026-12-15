import { Graphics } from "pixi.js";
import { expect, it } from "vitest";
import { createBuildingFromArchetype } from "../structure/building";
import { roofCoverage } from "../structure/roof";
import { rooftopPose } from "../structure/rooftop";
import { FLOOR_Z } from "../game/constants";
import { depthKey } from "../world/iso";
import { flatRoofDecks } from "./buildingSurfaces";
import { civicDeck } from "./civicRoof";
import { responseBay } from "./responseFacade";
import { DetailPen, facadeDetailCommand } from "./facadeDetails";
import { interiorCmds } from "./interiorDraw";
import { gearPose, stationRoof } from "./responseRoof";

const make = (id: string) => createBuildingFromArchetype(id, "TEST", 10, 10);
const wings = [
  "county-sheriff-office",
  "district-police-station",
  "guard-fob",
  "incident-command-post",
  "sheriff-substation",
  "state-patrol-barracks",
];

it.each(wings)(
  "keeps the %s section on its own grid when a merged deck splits",
  (id) => {
    const b = make(id),
      g = new Graphics();
    expect(stationRoof(b, 0)).toBeUndefined();
    expect(stationRoof(b, 1)).toBeDefined();
    const panel = b.roofs.find((r) => r.floor === 1)!;
    // The command post has 2 × 2 physical panels, while the other
    // wings use single cells. Compare the full footprint in either mode.
    const { decks } = flatRoofDecks(b);
    for (const { gx, gy } of roofCoverage(panel)) {
      const deck = decks.find(
        (d) =>
          d.floor === 1 &&
          d.gx0 <= gx &&
          d.gx1 >= gx &&
          d.gy0 <= gy &&
          d.gy1 >= gy,
      )!;
      expect(deck).toBeDefined();
      civicDeck(
        g,
        b,
        { ...deck, gx0: gx, gx1: gx, gy0: gy, gy1: gy },
        1,
        false,
      );
    }
    const bounds = () => {
      const { x, y, width, height } = g.getLocalBounds();
      return [x, y, width, height];
    };
    const base = bounds();
    expect(base[3]).toBeGreaterThan(0);
    const draw = () => {
      g.clear();
      civicDeck(g, b, panel, 1, false);
      return bounds();
    };
    expect(draw()).toEqual(base);
    b.roofs.find((r) => r !== panel && r.floor === 1)!.state = "gone";
    expect(draw()).toEqual(base);
    panel.state = "falling";
    panel.fallT = 0.69;
    expect(draw()).not.toEqual(base);
    panel.state = "gone";
    draw();
    expect(g.context.instructions).toHaveLength(0);
    g.destroy(true);
  },
);

it.each(wings)(
  "retains the %s door number and removes the shutter when its mounts fail",
  (id) => {
    const b = make(id),
      g = new Graphics();
    const doors = b.facadeDetails.filter((d) => d.kind === "roll-up-door");
    expect(doors.length).toBeGreaterThan(0);
    for (const d of doors) {
      g.clear();
      facadeDetailCommand(b, d)!.run(g);
      expect(g.context.instructions.length).toBeGreaterThan(30);
      for (let i = 0; i < d.width; i++)
        b.grid[d.floor]![d.gx + i]![d.gy]!.state = "gone";
      expect(facadeDetailCommand(b, d)).toBeNull();
    }
    g.destroy(true);
  },
);

it.each(["county-sheriff-office", "district-police-station"])(
  "releases %s vents without snapping to the old slab elevation",
  (id) => {
    const b = make(id),
      f = b.rooftop.find((f) => f.floor === 1)!;
    const z = gearPose(b, f)!.z;
    const lift = z - rooftopPose(b, f)!.z;
    expect(lift).toBeGreaterThan(0);
    f.state = "falling";
    f.fallFloor = f.floor;
    f.fallT = 0;
    expect(gearPose(b, f)!.z).toBeCloseTo(z);
    f.fallT = 0.5;
    expect(gearPose(b, f)!.z - rooftopPose(b, f)!.z).toBeCloseTo(0.75 * lift);
    f.fallen = 1;
    f.fallT = 0;
    f.fallFloor = 0;
    expect(gearPose(b, f)).toEqual(rooftopPose(b, f));
    f.state = "gone";
    expect(gearPose(b, f)).toBeNull();
  },
);

it.each(["district-police-station", "police-headquarters"])(
  "sorts long racks at the correct end of their supports in %s",
  (id) => {
    const b = make(id),
      rack = b.fixtures.find((f) => f.kind === "rack")!;
    const depth = rack.support.map(({ gx, gy }) =>
      depthKey(
        b.x + gx * b.cellSize,
        b.y + gy * b.cellSize,
        rack.floor * FLOOR_Z + 0.5,
      ),
    );
    const drawers = () =>
      interiorCmds(b, 1, { maxFloor: 1, reveal: true })
        .filter((c) => c.kind === "fixture" && c.floor === rack.floor)
        .map((c) => c.depth);
    const all = drawers();
    rack.broken = true;
    const remaining = drawers();
    expect(remaining.length).toBe(all.length - 1);
    expect(all.filter((d) => !remaining.includes(d))).toEqual([
      rack.floor ? Math.max(...depth) : Math.min(...depth),
    ]);
  },
);

it("draws one service vehicle per machine and loses it on breakage", () => {
  const b = make("incident-command-post");
  const vehicle = b.fixtures.find((f) => f.kind === "machine")!;
  const commands = () =>
    interiorCmds(b, 1, { maxFloor: 0, reveal: true }).filter(
      (c) => c.kind === "fixture",
    );
  const before = commands();
  const g = new Graphics();
  for (const c of before) c.run(g);
  expect(g.context.instructions.length).toBeGreaterThan(90);
  vehicle.broken = true;
  expect(commands()).toHaveLength(before.length - 1);
  g.destroy(true);
});

it("skips generic windows only for bays with a complete station elevation", () => {
  const g = new Graphics();
  const pen = new DetailPen(g, (x, z, y = 0) => ({ x, y, z }), 1, 1);
  const tower = make("police-headquarters");
  const station = make("district-police-station");
  const door = station.facadeDetails.find((d) => d.kind === "roll-up-door")!;
  expect(responseBay(pen, tower, 4, 2, true, 0)).toBe(true);
  expect(responseBay(pen, tower, 0, 2, false, 0)).toBe(true);
  expect(responseBay(pen, station, door.gx, 0, true, 0)).toBe(true);
  expect(responseBay(pen, station, door.gx, 1, true, 0)).toBe(false);
  g.destroy(true);
});
