import { describe, expect, it } from "vitest";
import { emptyGrassGrid, SURFACE_ID } from "../world/terrain";
import { SOILS } from "../world/climate";
import { landscapePixels } from "./landscape";

const tone = { key: "green", frozen: false, island: false, arid: false, soil: SOILS["dark-loam"] };

describe("cached landscape", () => {
  it("anchors grass to world coordinates independently of tile variants and crop bounds", () => {
    const big = emptyGrassGrid(-5, -5, 5, 5);
    const small = emptyGrassGrid(-2, -2, 2, 2);
    small.variant.fill(2);
    const a = landscapePixels(big, "clear", "summer", tone);
    const b = landscapePixels(small, "clear", "summer", tone);
    const offset = (a.width - b.width) / 2;
    for (let y = 0; y < b.height; y++) {
      const start = ((offset + y) * a.width + offset) * 4;
      expect(a.data.slice(start, start + b.width * 4)).toEqual(b.data.slice(y * b.width * 4, (y + 1) * b.width * 4));
    }
  });

  it("grades a bank to deep water without wrapping rows or modifying the surface", () => {
    const grid = emptyGrassGrid(0, 0, 8, 2);
    grid.surface.fill(SURFACE_ID.water);
    grid.surface[0] = SURFACE_ID.grass;
    const before = grid.surface.slice();
    const open = landscapePixels(grid, "clear", "summer", tone);
    expect([...open.depth]).toEqual([0,1,2,3,4,5,6,6,1,2,3,4,5,6,6,6]);
    expect(open.data[open.width / 8 * 4 + 1]).toBeGreaterThan(open.data[open.width * 4 - 3]!);
    const ice = landscapePixels(grid, "snow", "winter", { ...tone, frozen: true });
    expect(ice.data).not.toEqual(open.data);
    expect(grid.surface).toEqual(before);
  });

  it("keeps irrigated grass distinct from bare desert", () => {
    const grid = emptyGrassGrid(0, 0, 1, 1);
    const dry = { ...tone, arid: true };
    const bare = landscapePixels(grid, "clear", "summer", dry);
    grid.irrigated = new Uint8Array([1]);
    expect(landscapePixels(grid, "clear", "summer", dry).data).not.toEqual(bare.data);
  });
});
