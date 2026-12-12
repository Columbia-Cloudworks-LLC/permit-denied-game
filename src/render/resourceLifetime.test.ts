import { Container, Graphics, Mesh, Texture } from "pixi.js";
import { expect, it } from "vitest";
import { ParticlePool } from "../fx/particles";
import { createDozer } from "../vehicle/dozer";
import { emptyGrassGrid } from "../world/terrain";
import { createTown } from "../world/town";
import { BowlingStrikes, STRIKE_DURATION } from "./bowlingStrikes";
import { buildTerrainChunks } from "./terrainTiles";
import { WorldRenderer } from "./WorldRenderer";

function ownedContexts(layer: Container) {
  const contexts = layer.children.flatMap(child => child instanceof Graphics ? [child.context] : []);
  expect(contexts.length).toBeGreaterThan(0);
  expect(contexts.every(context => !context.destroyed)).toBe(true);
  return contexts;
}

it("releases the replaced landscape and keeps the current one through ordinary redraws", () => {
  const renderer = new WorldRenderer();
  const town = createTown();
  const dozer = createDozer(town.spawnX, town.spawnY, town.spawnHeading);
  const particles = new ParticlePool();
  const terrain = renderer["terrainLayer"];
  const draw = () => renderer.draw(town, dozer, particles, []);
  renderer.layout(960, 540, 0, 0);
  draw();
  for (let i = 0; i < 2; i++) {
    const contexts = ownedContexts(terrain);
    const texture = terrain.children.find(child => child instanceof Mesh)!.texture;
    draw();
    expect(contexts.every(context => !context.destroyed)).toBe(true);
    expect(texture.destroyed).toBe(false);
    renderer.invalidate();
    draw();
    expect(contexts.every(context => context.destroyed)).toBe(true);
    expect(texture.destroyed).toBe(true);
    expect(Texture.WHITE.destroyed).toBe(false);
  }
  renderer.root.destroy({ children: true, context: true });
  renderer.hudOverlay.destroy({ children: true, context: true });
});

it("rebuilds atlas chunks without keeping old geometry or destroying shared sheet textures", () => {
  const layer = new Container();
  const grid = emptyGrassGrid(0, 0, 3, 3);
  buildTerrainChunks(layer, grid);
  const contexts = ownedContexts(layer);
  const { texture, geometry } = layer.children.find(child => child instanceof Mesh)!;
  let released = false;
  geometry.once("destroy", () => { released = true; });
  buildTerrainChunks(layer, grid);
  expect(contexts.every(context => context.destroyed)).toBe(true);
  expect(released).toBe(true);
  expect(texture.destroyed).toBe(false);
  layer.destroy({ children: true, context: true });
});

it("disposes strike card graphics at capacity, expiration and reset", () => {
  const strikes = new BowlingStrikes();
  strikes.add();
  const oldest = ownedContexts(strikes.root.children[0]!);
  for (let i = 0; i < 8; i++) strikes.add();
  expect(oldest.every(context => context.destroyed)).toBe(true);
  const live = strikes.root.children.flatMap(ownedContexts);
  strikes.draw(STRIKE_DURATION, 0, 0, 1);
  expect(live.every(context => context.destroyed)).toBe(true);
  strikes.add();
  const last = ownedContexts(strikes.root.children[0]!);
  strikes.clear();
  expect(last.every(context => context.destroyed)).toBe(true);
});
