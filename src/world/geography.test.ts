import { describe, expect, it } from "vitest";
import { campaignLevelById } from "../game/campaign";
import { Rng } from "../game/rng";
import { groundTone } from "../render/coverPalette";
import { landscapeMaterials } from "../render/landscape";
import { terrainGeometry } from "../render/raisedLandscape";
import { BIOME_PROFILES } from "./biomes";
import { CLIMATES, climateForBiome } from "./climate";
import { Grade, heightAt, pickTerrain } from "./elevation";
import { bedHeight, survey, WATER_LEVEL } from "./geography";
import { geographyAt } from "./geographyQuery";
import { worldToScreen } from "./iso";
import { generateSurfaceGrid, intersectsWater, neighbors4, SURFACE_ID, type SurfaceGrid } from "./terrain";
import { createTown } from "./town";

const bounds = { minX: -27, minY: -23, maxX: 25, maxY: 21 };
const biome = BIOME_PROFILES["temperate-broadleaf"];

function checkGrid(g: SurfaceGrid) {
  const { relief: f, downstream, shore, seed } = g.geography!;
  const wet = (i: number) => g.surface[i] === SURFACE_ID.water;
  const fail = (i: number, reason: string) => { throw Error(`seed ${seed}, cell ${i}: ${reason}`); };
  let water = 0;
  const terminal = new Int32Array(downstream.length).fill(-1);
  for (let i = 0; i < g.surface.length; i++) {
    const x = g.ox + i % g.cols + .5, y = g.oy + Math.floor(i / g.cols) + .5;
    const p = geographyAt(g, x, y)!;
    if (!Number.isFinite(p.elevation + p.slope + p.depth) || p.elevation !== heightAt(f, x, y)) fail(i, "sample");
    if (wet(i) !== (bedHeight(f, i) < WATER_LEVEL) || p.water !== wet(i) || p.water !== (p.depth > 0)) fail(i, "mask");
    const adjacent = neighbors4(g, i);
    const bank = adjacent.some(j => wet(j) !== wet(i));
    if (bank !== (shore[i] === 1) || (shore[i] > 1 && !adjacent.some(j => shore[j] === shore[i] - 1))) fail(i, "bank");
    if (!wet(i)) {
      if (downstream[i] !== -1) fail(i, "dry receiver");
      continue;
    }
    water++;
    const k = i + Math.floor(i / g.cols);
    for (const j of [k, k+1, k+f.cols, k+f.cols+1]) {
      if (f.grade[j] !== Grade.Water || f.height[j] !== WATER_LEVEL) fail(i, "water level");
    }
    if (downstream[i] !== -1 && (!adjacent.includes(downstream[i]) || !wet(downstream[i]))) fail(i, "disconnected");
    let j = i, steps = 0;
    while (downstream[j] !== -1 && terminal[j] < 0) {
      j = downstream[j];
      if (++steps > downstream.length) fail(i, "cycle");
    }
    const sink = terminal[i] = terminal[j] < 0 ? j : terminal[j];
    if (adjacent.some(a => terminal[a] >= 0 && terminal[a] !== sink)) fail(i, "split basin");
    if (adjacent.length < 4 && neighbors4(g, sink).length === 4) fail(i, "missed outlet");
  }
  return water;
}

describe("procedural geography", () => {
  it("preserves the survey through cover changes across 128 reproducible random seeds", () => {
    const rng = new Rng(0x7fac35), profiles = Object.values(BIOME_PROFILES);
    let waters = 0, dry = 0;
    for (let i = 0; i < 128; i++) {
      const seed = Math.floor(rng.next() * 2 ** 32), biome = profiles[i % profiles.length];
      const opts = { ...bounds, biome, climate: climateForBiome(biome), seed };
      const grid = generateSurfaceGrid(opts);
      const a = grid.geography!, b = generateSurfaceGrid({ ...opts, openFields: false }).geography!;
      if (!a.relief.natural.every((z, k) => Number.isFinite(z) && z === b.relief.natural[k] && a.relief.height[k] === b.relief.height[k]) ||
          !a.downstream.every((v, k) => v === b.downstream[k] && a.shore[k] === b.shore[k])) throw Error("unstable survey " + seed);
      if (checkGrid(grid)) waters++;
      else dry++;
    }
    expect(waters + dry).toBe(128);
    expect(waters).toBeGreaterThan(0);
    expect(dry).toBeGreaterThan(0);
  }, 30000);

  it("drains an offline valley to its lowest boundary and a closed lake to its deepest bed", () => {
    const wet: number[] = [];
    const g = survey({ ox: 0, oy: 0, cols: 22, rows: 15 }, 7, biome, CLIMATES.temperate,
      i => wet.push(i), (x, y) => Math.min(Math.abs(x - 4) - 1.7 - y / 30, Math.hypot(x - 15.5, y - 8.5) - 3));
    expect(wet.filter(i => g.downstream[i] === -1).sort((a, b) => a - b)).toEqual([8*22+15, 14*22+4]);
  });

  it("keeps survey boundaries half-open and detects a fractional sliver of water", () => {
    const g = generateSurfaceGrid({ ...bounds, biome, seed: 19 });
    expect(geographyAt(g, g.ox, g.oy)).toBeDefined();
    for (const [x, y] of [[25,0], [0,21], [-27.001,0], [0,-23.001], [NaN,0], [0,Infinity]]) {
      expect(geographyAt(g, x, y)).toBeUndefined();
    }
    const i = g.surface.findIndex((v, i) => i % g.cols > 0 && v === SURFACE_ID.water && g.surface[i-1] !== v);
    expect(i).toBeGreaterThan(0);
    const box = { x: g.ox + i % g.cols - 1, y: g.oy + Math.floor(i/g.cols), w: 1, d: 1 };
    expect(intersectsWater(g, box)).toBe(false);
    expect(intersectsWater(g, { ...box, w: 1.001 })).toBe(true);
    expect(intersectsWater(g, { ...box, x: 25 })).toBe(true);
    expect(geographyAt(g, box.x + 1.2, box.y)?.traversable).toBe(false);
    expect(geographyAt(g, box.x + 1.2, box.y, true)?.traversable).toBe(true);
  });

  it("recovers lost frontage without rerolling the district, biome or survey", () => {
    // This watercourse leaves only nine usable sites on the first street layout.
    const seed = 3541594516;
    const t = createTown({ district: "d10", seed });
    expect(t.seed).toBe(seed);
    expect(t.topology).toBe("loop");
    expect(t.biome.id).toBe("temperate-broadleaf");
    expect(t.lots).toHaveLength(10);
    const grid = t.surface;
    const original = survey(grid, seed, t.biome, t.climate, i => {
      if (grid.surface[i] !== SURFACE_ID.water) throw Error("shoreline moved on retry");
    });
    expect(grid.geography!.relief.natural.every((z, i) => z === original.relief.natural[i])).toBe(true);
    checkGrid(grid);
  });

  it.each([42, 600])("keeps roadside furniture on dry ground around crossings in seed %i", seed => {
    const t = createTown({ district: "d30", seed, campaign: campaignLevelById("county"), season: "summer" });
    const furniture = t.props.filter(p => ["guardrail", "stop-sign", "fire-hydrant", "power-pole", "traffic-barrel", "light", "billboard"].includes(p.assetId));
    expect(furniture.length).toBeGreaterThan(0);
    expect(furniture.filter(p => intersectsWater(t.surface, p)).map(p => p.assetId)).toEqual([]);
    expect(t.surface.surface).toContain(SURFACE_ID.water);
  });

  it.each([1, 19, 42, 600])("shares the graded mesh, liquid mask, road and pad samples in seed %i", seed => {
    const t = createTown({ district: "d10", seed, topology: "county" });
    const g = t.surface, f = g.geography!.relief;
    expect(t.terrain).toBe(f);
    expect(t.network.grade).toBe(f);
    expect(g.geography!.roads).toBe(t.network);
    checkGrid(g);
    expect(geographyAt(g, t.spawnX, t.spawnY)?.traversable).toBe(true);
    expect(t.lots).toHaveLength(10);
    for (const l of t.lots) expect(intersectsWater(g, l), l.id).toBe(false);
    for (const b of t.buildings) {
      const w = b.w*b.cellSize, d = b.d*b.cellSize;
      expect(intersectsWater(g, { x: b.x, y: b.y, w, d })).toBe(false);
      expect(heightAt(f, b.x + w/2, b.y + d/2)).toBeCloseTo(b.elev!, 5);
    }
    for (const s of t.network.segments) for (const p of s.points) {
      if (!s.layer) expect(p.elev).toBeCloseTo(heightAt(f, p.x, p.y), 5);
      // Edge roads terminate on the last vertex, outside the half-open cells.
      const at = geographyAt(g, p.x, p.y);
      if (!at) {
        expect(p.x === g.ox + g.cols || p.y === g.oy + g.rows).toBe(true);
        continue;
      }
      if (s.roadClass === "driveway") expect(at.water).toBe(false);
      if (at.water) expect(at.infrastructure && at.traversable).toBe(true);
    }
    const { depth } = landscapeMaterials(g, "clear", "summer", groundTone(t), []);
    expect(depth.every((v, i) => (v > 0) === (g.surface[i] === SURFACE_ID.water))).toBe(true);
    const tile = f.tiles[Math.floor(f.tiles.length / 2)];
    const mesh = terrainGeometry(f, tile, tile);
    const pos = mesh.getBuffer("aPosition").data, indices = mesh.getIndex().data;
    for (let i = 0; i < indices.length; i += 3) {
      let x = tile.x, y = tile.y, sx = 0, sy = 0;
      for (let j = 0; j < 3; j++) {
        const k = indices[i+j], weight = [.2, .3, .5][j];
        x += k % (tile.w+1) * weight;
        y += Math.floor(k / (tile.w+1)) * weight;
        sx += pos[k*2] * weight;
        sy += pos[k*2+1] * weight;
      }
      const rendered = worldToScreen(x, y, geographyAt(g, x, y)!.elevation);
      const hit = pickTerrain(f, sx, sy)!;
      if (Math.hypot(rendered.x-sx, rendered.y-sy, hit.x-x, hit.y-y) > .001) throw Error("mesh mismatch " + i);
    }
    mesh.destroy();
  });
});
