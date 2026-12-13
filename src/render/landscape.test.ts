import { describe, expect, it } from "vitest";
import { emptyGrassGrid, SURFACE_ID } from "../world/terrain";
import { SOILS } from "../world/climate";
import { createRelief } from "../world/elevation";
import { terrainGeometry } from "./raisedLandscape";
import { landscapeMesh, landscapePixels } from "./landscape";

const tone = { key: "green", frozen: false, island: false, arid: false, soil: SOILS["dark-loam"] };

describe("cached landscape", () => {
  it("releases a relief mesh from the renderer before removing its geometry listeners", () => {
    const pixels = landscapePixels(emptyGrassGrid(0, 0, 16, 16), "clear", "summer", tone);
    const tile = { x: 0, y: 0, w: 16, d: 16 };
    const geometry = terrainGeometry(createRelief(0, 0, 16, 16, () => 1), tile, pixels.rect);
    const mesh = landscapeMesh(pixels, tile, geometry);
    const texture = mesh.texture;
    let unloads = 0;
    geometry.on("unload", () => {
      expect(geometry.buffers.length).toBeGreaterThan(0);
      unloads++;
    });
    mesh.destroy();
    expect(unloads).toBe(1);
    expect(texture.destroyed).toBe(true);
  });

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

  it("tints clipped turf without replacing adjacent paving, water or snow", () => {
    const grid = emptyGrassGrid(0, 0, 8, 4);
    grid.surface.fill(SURFACE_ID.developed);
    grid.surface[0] = SURFACE_ID.water;
    const yard = {
      x: 0, y: 0, w: 8, d: 4, heading: 0, z: 0, seed: 8, cover: "grass",
      parcel: { heading: 0, family: false },
      poly: [{ x: 0, y: 0 }, { x: 4, y: 0 }, { x: 4, y: 4 }, { x: 0, y: 4 }],
    } as const;
    const patch = { ...yard, poly: [...yard.poly] };
    const base = landscapePixels(grid, "clear", "summer", tone);
    const lawn = landscapePixels(grid, "clear", "summer", tone, [patch]);
    const pixel = (image: typeof base, x: number) => {
      const i = Math.floor((x + 0.5) * image.width / grid.cols) * 4;
      return image.data.slice(i, i + 3);
    };
    expect(pixel(lawn, 0)).toEqual(pixel(base, 0));
    expect(pixel(lawn, 2)).not.toEqual(pixel(base, 2));
    expect(pixel(lawn, 6)).toEqual(pixel(base, 6));
    expect(landscapePixels(grid, "snow", "winter", tone, [patch]).data)
      .toEqual(landscapePixels(grid, "snow", "winter", tone).data);
  });

  it("reserves bright shallows for islands", () => {
    const grid = emptyGrassGrid(0, 0, 4, 1);
    grid.surface.fill(SURFACE_ID.water, 1);
    const inland = landscapePixels(grid, "clear", "summer", tone);
    const reef = landscapePixels(grid, "clear", "summer", { ...tone, island: true });
    const green = inland.width + 1;
    expect(reef.data[green]!).toBeGreaterThan(inland.data[green]! + 40);
    expect(reef.depth).toEqual(inland.depth);
  });
});
