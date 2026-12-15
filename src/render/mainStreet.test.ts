import { expect, it } from "vitest";
import { createBuildingFromArchetype } from "../structure/building";
import { facadeDetailSupports } from "../structure/facadeDetails";
import { facadeDetailCommand } from "./facadeDetails";
import { Graphics } from "pixi.js";

it.each([
  "bakery",
  "roadside-diner",
  "small-grocery",
  "neighborhood-theater",
  "bowling-alley",
  "laundromat",
  "hardware-store",
  "furniture-showroom",
  "department-store",
  "strip-retail-block",
])(
  "keeps %s displays clear of entries and releases each bank locally",
  (id) => {
    const b = createBuildingFromArchetype(id, "SHOP", 10, 10);
    const windows = b.facadeDetails.filter((d) => d.kind === "display-glazing");
    expect(windows.length).toBeGreaterThanOrEqual(2);
    for (const d of windows) {
      const hosts = facadeDetailSupports(b, d);
      expect(hosts.length).toBe(d.width);
      for (const c of hosts) {
        expect(c.cladding).toBeDefined();
        if (d.side === "south") expect(c.doorS || c.loadingS).toBe(false);
      }
      const draw = () => {
        const g = new Graphics();
        facadeDetailCommand(b, d)!.run(g);
        const n = g.context.instructions.length;
        g.destroy(true);
        return n;
      };
      const before = draw();
      const wall = hosts[0]!;
      wall.cladding!.hp = 0;
      expect(draw()).toBeLessThan(before);
      wall.state = "gone";
      expect(facadeDetailCommand(b, d)).toBeNull();
      wall.state = "intact";
    }
  },
);

it.each([
  "bowling-alley",
  "laundromat",
  "department-store",
  "neighborhood-theater",
  "furniture-showroom",
])("drops the %s crest when its roof is gone", (id) => {
  const b = createBuildingFromArchetype(id, "SHOP", 10, 10);
  const sign = b.facadeDetails.find((d) => d.kind === "rooftop-sign")!;
  const g = new Graphics();
  facadeDetailCommand(b, sign)!.run(g);
  expect(g.context.instructions.length).toBeGreaterThan(20);
  g.destroy(true);
  for (const r of b.roofs) r.state = "gone";
  expect(facadeDetailCommand(b, sign)).toBeNull();
  expect(
    facadeDetailCommand(
      b,
      b.facadeDetails.find((d) => d.kind === "display-glazing")!,
    ),
  ).toBeTruthy();
});
