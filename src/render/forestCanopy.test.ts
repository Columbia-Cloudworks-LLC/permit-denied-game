import { describe, expect, it } from "vitest";
import { BIOME_PROFILES } from "../world/biomes";
import { createSurfaceGrid, SURFACE_CHUNK, SURFACE_ID, surfaceAt } from "../world/terrain";
import { createTown } from "../world/town";
import { campaignLevelById } from "../game/campaign";
import { CLIMATES } from "../world/climate";
import { drawForestGarnish, drawForestMass, FOREST_GARNISH_CHUNK_CAP, planForestGarnish, planForestMasses, type ForestGarnish } from "./forestCanopy";
import { SEASONS } from "../world/season";
import { Graphics } from "pixi.js";

describe("forest canopy garnish", () => {
  it("puts detailed trees on core edges and understory on the floor ring, not grass", () => {
    const grid = createSurfaceGrid(0, 0, 8, 8, "grass");
    for (const [ix, iy] of [[1, 1], [1, 2], [1, 3], [4, 1], [4, 2], [4, 3], [2, 1], [3, 1]] as const) {
      grid.surface[ix + iy * 8] = SURFACE_ID["forest-floor"];
    }
    grid.surface[2 + 2 * 8] = SURFACE_ID["forest-core"];
    grid.surface[3 + 2 * 8] = SURFACE_ID["forest-core"];
    const trees = planForestGarnish(grid, BIOME_PROFILES["temperate-broadleaf"], 11);
    expect(trees.length).toBeGreaterThanOrEqual(2);
    expect(trees.some((tree) => tree.form === "edge")).toBe(true);
    expect(trees.some((tree) => tree.form === "understory")).toBe(true);
    expect(trees.every((tree) => tree.x > 0.5 && tree.x < 5.5 && tree.y > 0.5 && tree.y < 4.5)).toBe(true);
    expect(trees.every((tree) => tree.species.startsWith("oak"))).toBe(true);
  });

  it("caps garnish per surface chunk", () => {
    const grid = createSurfaceGrid(0, 0, SURFACE_CHUNK, SURFACE_CHUNK, "forest-core");
    const trees = planForestGarnish(grid, BIOME_PROFILES["northern-conifer"], 3);
    expect(trees.length).toBeLessThanOrEqual(FOREST_GARNISH_CHUNK_CAP);
    expect(trees.length).toBeGreaterThan(40);
    expect(trees.every((tree) => tree.species.startsWith("pine"))).toBe(true);
    expect(trees.some((tree) => tree.form === "interior")).toBe(true);
    expect(trees.some((tree) => tree.form === "edge")).toBe(true);
  });

  it("mixes oak and pine on mixed-woodland and varies scale and tint", () => {
    const grid = createSurfaceGrid(0, 0, 8, 8, "forest-core");
    const trees = planForestGarnish(grid, BIOME_PROFILES["mixed-woodland"], 19);
    expect(trees.some((tree) => tree.species.startsWith("oak"))).toBe(true);
    expect(trees.some((tree) => tree.species.startsWith("pine"))).toBe(true);
    const scales = new Set(trees.map((tree) => tree.scale.toFixed(2)));
    const tints = new Set(trees.map((tree) => tree.tint));
    expect(scales.size).toBeGreaterThan(3);
    expect(tints.size).toBeGreaterThan(1);
  });

  it("is deterministic and does not spawn props", () => {
    const town = createTown({ district: "d10", seed: 1, topology: "tjunction" });
    const before = town.props.length;
    const a = planForestGarnish(town.surface, town.biome, town.seed);
    const b = planForestGarnish(town.surface, town.biome, town.seed);
    expect(a.length).toBeGreaterThan(8);
    expect(a).toEqual(b);
    expect(town.props.length).toBe(before);
    expect(town.biome.id).toBe("northern-conifer");
    expect(a.every((tree) => tree.species.startsWith("pine"))).toBe(true);
    expect(new Set(a.map((tree) => tree.form)).size).toBeGreaterThan(1);
  });

  it("keeps garnish on wooded cells and off lots", () => {
    const town = createTown({ district: "d10", seed: 1, topology: "tjunction" });
    const trees = planForestGarnish(town.surface, town.biome, town.seed);
    expect(trees.some((tree) => tree.form === "edge")).toBe(true);
    expect(trees.some((tree) => tree.form === "interior" || tree.form === "understory")).toBe(true);
    for (const tree of trees) {
      const cover = surfaceAt(town.surface, tree.x, tree.y);
      expect(cover === "forest-core" || cover === "forest-floor").toBe(true);
      if (tree.form === "understory") expect(cover).toBe("forest-floor");
      else expect(cover).toBe("forest-core");
      for (const lot of town.lots) {
        expect(tree.x < lot.x || tree.y < lot.y || tree.x > lot.x + lot.w || tree.y > lot.y + lot.d).toBe(true);
      }
    }
  });

  it("keeps a solid canopy mass where interior trees are culled at overview scale", () => {
    const grid = createSurfaceGrid(0, 0, 8, 8, "grass");
    for (let iy = 2; iy < 6; iy++) {
      for (let ix = 2; ix < 6; ix++) grid.surface[ix + iy * 8] = SURFACE_ID["forest-core"];
    }
    const masses = planForestMasses(grid);
    expect(masses.length).toBeGreaterThan(0);
    const area = masses.reduce((n, mass) => n + mass.w * mass.d, 0);
    expect(area).toBeGreaterThanOrEqual(12);
    expect(masses.every((mass) => mass.w >= 2)).toBe(true);
  });

  it("leaves gaps in large forest edges instead of filling every core-edge cell", () => {
    const grid = createSurfaceGrid(0, 0, SURFACE_CHUNK, SURFACE_CHUNK, "forest-core");
    const trees = planForestGarnish(grid, BIOME_PROFILES["northern-conifer"], 3);
    const edge = trees.filter((tree) => tree.form === "edge");
    expect(edge.length).toBeGreaterThan(8);
    expect(edge.length).toBeLessThan(SURFACE_CHUNK * 4);
  });
});

describe("forest canopy by climate", () => {
  const county = (biome: keyof typeof BIOME_PROFILES, climate: keyof typeof CLIMATES, seed = 19) =>
    createTown({ district: "d30", seed, campaign: campaignLevelById("county"), biome: BIOME_PROFILES[biome], climate: CLIMATES[climate] });

  it("draws no woodland at all on desert and canyon maps", () => {
    for (const climate of ["sonoran-desert", "mojave-desert", "canyonlands", "great-basin", "chihuahuan-desert"] as const) {
      const town = county("arid-scrub", climate);
      expect(planForestGarnish(town.surface, town.biome, town.seed, town.look), climate).toEqual([]);
      expect(planForestMasses(town.surface, town.biome, town.seed), climate).toEqual([]);
    }
  });

  it("thins the plains to single-file windbreak rows and keeps the full canopy in forest zones", () => {
    const plains = county("agricultural-plain", "great-plains");
    // A windbreak is one cell wide: every wooded cell is floor, so no interior trees and no deep masses.
    expect(planForestGarnish(plains.surface, plains.biome, plains.seed).every((tree) => tree.form !== "interior")).toBe(true);
    expect(planForestMasses(plains.surface, plains.biome, plains.seed).every((mass) => Math.min(mass.w, mass.d) <= 1)).toBe(true);
    const woods = county("temperate-broadleaf", "temperate", 5);
    expect(planForestGarnish(woods.surface, woods.biome, woods.seed).some((tree) => tree.form === "interior")).toBe(true);
    expect(planForestMasses(woods.surface, woods.biome, woods.seed).some((mass) => Math.min(mass.w, mass.d) >= 3)).toBe(true);
  });
});

describe("tropical island jungle", () => {
  const island = BIOME_PROFILES["tropical-island"];
  const JUNGLE = ["jungle-broadleaf", "jungle-palm", "tree-fern", "banana", "bamboo", "jungle-fern"];
  const TEMPERATE = ["oak", "pine", "oak-sapling", "pine-sapling", "oak-shrub", "pine-shrub", "scrub"];
  /** A core block with a one-cell floor ring, inside one surface chunk. */
  const stand = (size = 24) => {
    const grid = createSurfaceGrid(0, 0, size, size, "grass");
    for (let iy = 2; iy < size - 2; iy++) {
      for (let ix = 2; ix < size - 2; ix++) {
        const rim = ix === 2 || iy === 2 || ix === size - 3 || iy === size - 3;
        grid.surface[ix + iy * size] = SURFACE_ID[rim ? "forest-floor" : "forest-core"];
      }
    }
    return grid;
  };
  /** Record the projected geometry, tint and opacity of each actual face. */
  const faces = (paint: (g: Graphics) => void) => {
    const g = new Graphics();
    try {
      paint(g);
      return g.context.instructions.map(ins => {
        if (ins.action === "texture") {
          const { a, b, c, d, tx, ty } = ins.data.transform;
          return [ins.action, a, b, c, d, tx, ty, ins.data.style, ins.data.alpha];
        }
        const { path, style } = ins.data;
        return [ins.action, JSON.stringify(path.instructions), style.color, style.alpha];
      });
    } finally {
      g.destroy({ context: true });
    }
  };
  const drawn = (trees: readonly ForestGarnish[]) => faces(g => {
    for (const tree of trees) drawForestGarnish(g, tree);
  });

  it("grows only jungle species on the island, in every layer", () => {
    const trees = planForestGarnish(stand(), island, 23);
    expect(trees.length).toBeGreaterThan(60);
    expect(trees.every((tree) => JUNGLE.includes(tree.species))).toBe(true);
    expect(trees.some((tree) => TEMPERATE.includes(tree.species))).toBe(false);
    expect(new Set(trees.map((tree) => tree.species))).toEqual(new Set(JUNGLE));
    for (const form of ["interior", "edge", "understory"] as const) expect(trees.some((tree) => tree.form === form), form).toBe(true);
    expect(trees.filter((tree) => tree.form === "interior" && tree.species === "jungle-broadleaf").length).toBeGreaterThan(20);
    expect(trees.filter((tree) => tree.species === "jungle-fern").every((tree) => tree.form === "understory")).toBe(true);
    expect(new Set(trees.map((tree) => tree.scale.toFixed(2))).size).toBeGreaterThan(8);
    expect(new Set(trees.map((tree) => tree.tint)).size).toBe(3);
    expect(planForestGarnish(stand(), island, 23)).toEqual(trees);
  });

  it("keeps every other biome on its temperate species", () => {
    for (const biome of Object.values(BIOME_PROFILES)) {
      if (biome === island) continue;
      for (const season of SEASONS) {
        const trees = planForestGarnish(stand(), biome, 23, season);
        expect(trees.every((tree) => TEMPERATE.includes(tree.species) && tree.phenology === season), `${biome.id} ${season}`).toBe(true);
        expect(planForestMasses(stand(), biome, 23).every((mass) => mass.species !== "jungle"), biome.id).toBe(true);
      }
    }
  });

  it("is evergreen: the same plan and the same drawing in every season", () => {
    const summer = planForestGarnish(stand(), island, 23, "summer");
    const masses = planForestMasses(stand(), island, 23);
    expect(masses.length).toBeGreaterThan(0);
    expect(masses.every((mass) => mass.species === "jungle")).toBe(true);
    const massDraw = (season: (typeof SEASONS)[number]) => faces(g => {
      for (const mass of masses) drawForestMass(g, mass, season);
    });
    expect(massDraw("summer").length).toBeGreaterThan(0);
    for (const season of SEASONS) {
      const trees = planForestGarnish(stand(), island, 23, season);
      expect(trees.every((tree) => tree.phenology === "summer"), season).toBe(true);
      expect(trees, season).toEqual(summer);
      expect(drawn(trees), season).toEqual(drawn(summer));
      expect(massDraw(season), season).toEqual(massDraw("summer"));
    }
    // A temperate stand does change with the calendar.
    const oak = BIOME_PROFILES["temperate-broadleaf"];
    expect(drawn(planForestGarnish(stand(), oak, 23, "winter"))).not.toEqual(drawn(planForestGarnish(stand(), oak, 23, "summer")));
  });

  it("grows thicker than temperate woods, inside the same chunk cap", () => {
    const count = (biome: typeof island, form: string) => planForestGarnish(stand(), biome, 23).filter((tree) => tree.form === form).length;
    const oak = BIOME_PROFILES["temperate-broadleaf"];
    expect(count(island, "understory")).toBeGreaterThan(count(oak, "understory"));
    expect(count(island, "edge")).toBeGreaterThan(count(oak, "edge"));
    const full = createSurfaceGrid(0, 0, SURFACE_CHUNK, SURFACE_CHUNK, "forest-floor");
    expect(planForestGarnish(full, island, 3).length).toBeLessThanOrEqual(FOREST_GARNISH_CHUNK_CAP);
  });

  it("draws each plant in a handful of boxes", () => {
    for (const tree of planForestGarnish(stand(), island, 23)) {
      // Two to seven boxes, each with a lid and one or two visible sides.
      const count = drawn([tree]).length;
      expect(count, tree.species).toBeGreaterThanOrEqual(2 * 2);
      expect(count, tree.species).toBeLessThanOrEqual(7 * 3);
    }
  });
});
