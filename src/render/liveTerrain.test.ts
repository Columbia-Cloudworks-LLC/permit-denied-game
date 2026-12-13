import { Mesh } from "pixi.js";
import { expect, it } from "vitest";
import { ParticlePool } from "../fx/particles";
import { bridgeCrossable, buildRoadBridge, ROAD_BRIDGE, roadBridgeProps, stepRoadBridges } from "../sim/roadBridge";
import { createDozer } from "../vehicle/dozer";
import { screenToWorld, worldToScreen } from "../world/iso";
import type { RoadMeshQuad } from "../world/roads";
import { createSurfaceGrid, surfaceAt, SURFACE_ID } from "../world/terrain";
import { churnFieldAt, type FieldFeature } from "../world/terrainFeatures";
import { createTown, type Town } from "../world/town";
import { groundTone } from "./coverPalette";
import { landscapePixels } from "./landscape";
import { landscapeCrop } from "./liveTerrain";
import { WorldRenderer } from "./WorldRenderer";

function crossing() {
  const town = createTown({ populate: t => t });
  const grid = town.surface = createSurfaceGrid(-12, -12, 66, 62);
  const bridge = { name: "Test", axis: "y" as const, at: 20, from: 10, to: 30, piers: [14, 18, 22, 26] };
  for (let y = 10; y < 30; y++) for (let col = 0; col < grid.cols; col++) {
    const x = grid.ox + col + 0.5;
    grid.surface[(y - grid.oy) * grid.cols + col] = Math.abs(x - bridge.at) < 3 ? SURFACE_ID.developed : SURFACE_ID.water;
  }
  const q = (x: number): RoadMeshQuad => ({
    x, y: 20, w: 30, d: 4, z: .02, heading: Math.PI / 2, color: 0x324054, kind: "pavement",
  });
  town.network.mesh = [q(4), q(8), q(20), q(32), { ...q(20), kind: "mark", d: .12 }, q(40)];
  const state = buildRoadBridge(bridge, town.network);
  town.roadBridges = [state];
  town.cityDecor = { bridges: [bridge], fountains: [], rails: [], canopies: [], monorails: [], ferries: [], props: [], gimmicks: [], landmarks: [] };
  town.props.push(...roadBridgeProps(town.roadBridges));
  const particles = new ParticlePool(), dozer = createDozer(20, 8, Math.PI / 2);
  const renderer = new WorldRenderer();
  const p = worldToScreen(20, 20);
  renderer.camX = p.x;
  renderer.camY = p.y;
  renderer.layout(1280, 900, 0, 0);
  const draw = () => {
    renderer.draw(town, dozer, particles, []);
    return renderer.stats;
  };
  const step = (dt: number) => stepRoadBridges(town, dozer, dt, particles, [], []);
  const meshes = () => renderer["terrainLayer"].children.filter((child): child is Mesh => child instanceof Mesh);
  const close = () => {
    renderer.root.destroy({ children: true, context: true });
    renderer.hudOverlay.destroy({ children: true, context: true });
  };
  return { town, state, grid, renderer, draw, step, meshes, close };
}

/** Composite the actual texture bytes using the submitted mesh extents and UVs. This
 * also checks every bank pixel outside the update, where the original map still shows. */
function expectFreshLandscape(town: Town, meshes: Mesh[]) {
  const full = landscapePixels(town.surface, town.groundCondition, town.look, groundTone(town), town.ground);
  const scale = full.width / town.surface.cols;
  const composed = new Uint8Array(full.data.length);
  for (const { geometry, texture } of meshes) {
    const xy = geometry.positions, uv = geometry.uvs;
    const a = screenToWorld(xy[0]!, xy[1]!), b = screenToWorld(xy[4]!, xy[5]!);
    const first = (a.x - town.surface.ox) * scale, top = (a.y - town.surface.oy) * scale;
    const sx = Math.round(uv[0]! * texture.width), sy = Math.round(uv[1]! * texture.height);
    const width = (b.x - a.x) * scale;
    expect(Math.round(uv[4]! * texture.width) - sx).toBe(width);
    for (let row = 0; row < (b.y - a.y) * scale; row++) {
      const src = ((sy + row) * texture.width + sx) * 4;
      composed.set(texture.source.resource.subarray(src, src + width * 4), ((top + row) * full.width + first) * 4);
    }
  }
  expect(composed.findIndex((value, i) => value !== full.data[i])).toBe(-1);
}

it("cuts only the missing ribbons, clears pier shadows and lands into water without a global pass", () => {
  const { town, grid, state, draw, step, renderer, meshes, close } = crossing();
  const cold = draw();
  const base = meshes()[0]!;
  const roads = renderer["groundDetails"]["roads"];
  const fixed = roads[0]!.graphics.context.instructions[0];
  const shadows = renderer["shadows"]["direct"];
  const lost = state.piers[1]![0], intact = state.piers[3]![0];
  const shadow = shadows["entries"].get("p" + intact.id)!.graphic;
  expect(shadows.keys()).toContain("p" + lost.id);
  expectFreshLandscape(town, meshes());
  lost.broken = true;
  step(.04);
  expect(bridgeCrossable(state)).toBe(false);
  expect(surfaceAt(grid, 20, 18)).toBe("developed");
  const cut = draw();
  expect(cut).toMatchObject({ terrainUploadBytes: 0, terrainChunksRebuilt: 0, groundRebuilds: 0, roadQuadsRebuilt: 4 });
  expect(roads[0]!.graphics.context.instructions[0]).toBe(fixed);
  expect(roads.flatMap(r => r.quads)).toEqual(town.network.mesh);
  expect(shadows.keys()).not.toContain("p" + lost.id);
  expect(renderer["shadows"]["ao"].keys()).not.toContain("p" + lost.id);
  step(ROAD_BRIDGE.fall);
  expect(surfaceAt(grid, 20, 18)).toBe("water");
  expect(surfaceAt(grid, 20, 24)).toBe("developed");
  const landing = draw();
  expect(landing).toMatchObject({ groundRebuilds: 0, roadQuadsRebuilt: 0, fieldsRebuilt: 0 });
  expect(landing.terrainChunksRebuilt).toBeGreaterThan(0);
  expect(landing.terrainChunksRebuilt).toBeLessThan(cold.terrainChunksRebuilt);
  expect(landing.terrainUploadBytes).toBeLessThan(cold.terrainUploadBytes);
  expect(shadows["entries"].get("p" + intact.id)!.graphic).toBe(shadow);
  expect(meshes()[0]).toBe(base);
  const patch = meshes()[1]!;
  expect(landing.terrainUploadBytes).toBe(patch.texture.source.resource.byteLength);
  expect(Math.round(patch.geometry.uvs[0]! * patch.texture.width)).toBe(1);
  expect(Math.round(patch.geometry.uvs[1]! * patch.texture.height)).toBe(1);
  expectFreshLandscape(town, meshes());
  expect(draw()).toMatchObject({ terrainUploadBytes: 0, terrainChunksRebuilt: 0, roadQuadsRebuilt: 0 });
  // Two subsequent breaks between paints should reuse the patch, including a shared boundary.
  state.piers[2]![0].broken = state.piers[3]![0].broken = true;
  step(1);
  expect(draw().groundRebuilds).toBe(0);
  expect(meshes()).toHaveLength(2);
  expect(meshes()[1]).toBe(patch);
  expect(roads.flatMap(r => r.quads)).toEqual(town.network.mesh);
  expectFreshLandscape(town, meshes());
  const contexts = roads.map(r => r.graphics.context);
  const textures = [base.texture, patch.texture];
  renderer.invalidate();
  draw();
  expect(contexts.every(c => c.destroyed)).toBe(true);
  expect(textures.every(t => t.destroyed)).toBe(true);
  expect(meshes()).toHaveLength(1);
  expectFreshLandscape(town, meshes());
  close();
});

it("isolates crop churn from landforms, demolition sites and re-authored roads, with a full fallback for unrelated stamps", () => {
  const { town, grid, renderer, draw, meshes, close } = crossing();
  const field = (x: number): FieldFeature => ({
    kind: "field", x, y: 0, w: 6, d: 6, id: "crop" + x, heading: 0, crop: "corn", state: "mature",
    seed: 5, cell: 1, cols: 6, rows: 6, churn: new Uint8Array(36),
  });
  const first = field(0);
  town.features.push(first, { kind: "wash", id: "dry", path: [{ x: 9, y: 0 }, { x: 11, y: 9 }], halfWidth: 2, seed: 91 }, field(12));
  expect(draw().fieldsRebuilt).toBe(2);
  const other = renderer["groundDetails"]["fields"][1]!.graphics.context.instructions[0];
  expect(churnFieldAt(first, 3, 3, 1)).toBeGreaterThan(0);
  town.featureRevision++;
  expect(draw()).toMatchObject({ groundRebuilds: 0, terrainUploadBytes: 0, fieldsRebuilt: 1, roadQuadsRebuilt: 0 });
  expect(churnFieldAt(first, 3, 3, 1, 2)).toBe(0);
  expect(draw().fieldsRebuilt).toBe(1);
  expect(renderer["groundDetails"]["fields"][1]!.graphics.context.instructions[0]).toBe(other);
  town.collapsedSites.push({ buildingId: 7, x: 0, y: 3, w: 24, d: 18, seed: 4, foundationMaterial: "concrete",
    collapseDirectionX: 1, collapseDirectionY: 0, channels: [], marks: [] });
  town.siteRevision++;
  expect(draw()).toMatchObject({ groundRebuilds: 0, terrainUploadBytes: 0, fieldsRebuilt: 0, roadQuadsRebuilt: 0 });
  expect(renderer["sites"].context.instructions.length).toBeGreaterThan(0);
  town.network.mesh = town.network.mesh.map(q => ({ ...q, color: 0x707070 }));
  expect(draw().roadQuadsRebuilt).toBe(town.network.mesh.length);
  const previous = meshes()[0]!.texture;
  grid.surface[0] = SURFACE_ID.water;
  grid.stampRevision++;
  expect(draw().terrainChunksRebuilt).toBe(renderer.stats.terrainChunks);
  expect(previous.destroyed).toBe(true);
  expectFreshLandscape(town, meshes());
  close();
});

it("keeps exactly one filter texel where available, including a map edge at reduced raster scale", () => {
  const town = createTown({ populate: t => t }), tone = groundTone(town);
  const grid = createSurfaceGrid(-18, -22, 330, 23, "water");
  for (let i = 0; i < grid.surface.length; i += 29) grid.surface[i] = SURFACE_ID["wet-edge"];
  const box = { x: 274, y: -22, w: 26, d: 11 };
  const full = landscapePixels(grid, "clear", "summer", tone);
  const scale = full.width / grid.cols;
  const patch = landscapePixels(landscapeCrop(grid, box), "clear", "summer", tone, [], scale, box);
  expect(patch.width).toBe(box.w * scale + 2);
  expect(patch.height).toBe(box.d * scale + 1);
  const offset = (box.x - grid.ox) * scale - 1;
  for (let row = 0; row < patch.height; row++) {
    const start = (row * full.width + offset) * 4;
    const next = row * patch.width * 4;
    const data = patch.data.subarray(next, next + patch.width * 4);
    expect(data.findIndex((channel, i) => channel !== full.data[start + i])).toBe(-1);
  }
});
