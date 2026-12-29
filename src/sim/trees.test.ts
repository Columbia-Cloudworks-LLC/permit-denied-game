import { describe, expect, it } from 'vitest';
import { ParticlePool } from '../fx/particles';
import { SIM_DT } from '../game/constants';
import type { Prop, WorldEvent } from '../structure/types';
import { ASSET_CATALOG, getAsset, spawnAsset, treeOf } from '../world/catalog';
import { PileField } from './pile';
import { emptyGrassGrid } from '../world/terrain';
import { emptyTerrain } from '../world/roads';
import { createTown, type Town } from '../world/town';
import { applyAssetHit, destroyProp } from './assets';
import { shakeTree, stepTrees, TREE, treeTilt } from './trees';

function stand(assetId: string): { town: Town; tree: Prop } {
  // A clear pad around the original impact coordinates, with real debris storage.
  const town = createTown({
    seed: 3,
    populate: base => ({
      ...base, maxX: 80, maxY: 80,
      surface: emptyGrassGrid(0, 0, 80, 80),
      terrain: emptyTerrain(0, 0, 82, 82),
      pile: new PileField(0, 0, 82, 82),
    }),
  });
  const tree = spawnAsset(assetId, 40, 40, 0, 0);
  town.props.push(tree);
  return { town, tree };
}

function run(town: Town, seconds: number): WorldEvent[] {
  const particles = new ParticlePool(), events: WorldEvent[] = [];
  for (let i = 0; i < Math.round(seconds / SIM_DT); i++) stepTrees(town, SIM_DT, particles, events);
  return events;
}

const TREES = ASSET_CATALOG.filter(def => treeOf(def));

describe('trees', () => {
  it('counts every woody plant that topples as a tree, and nothing else', () => {
    const ids = TREES.map(def => def.id);
    for (const id of ['mature-tree', 'oak', 'pine', 'coconut-palm', 'banyan', 'plumeria', 'sabal-palm', 'desert-palm', 'citrus-tree', 'mesquite', 'joshua-tree', 'saguaro-cactus']) expect(ids, id).toContain(id);
    for (const id of ['tiki-torch', 'hibiscus', 'shrub', 'basalt-crag', 'streetlight']) expect(ids, id).not.toContain(id);
    for (const def of TREES) {
      const spec = treeOf(def)!;
      // The log is the tree's own trunk: no longer than the tree was tall, and as thick as its foot.
      expect(spec.log.length, def.id).toBeGreaterThan(def.footprint.h * 0.4);
      expect(spec.log.length, def.id).toBeLessThanOrEqual(def.footprint.h);
      expect(spec.log.girth, def.id).toBe(Math.max(def.boxes[0]!.len, def.boxes[0]!.wid));
    }
    expect(treeOf(getAsset('coconut-palm'))!.fruit).toHaveLength(3);
    expect(treeOf(getAsset('banyan'))!.log.girth).toBeGreaterThan(treeOf(getAsset('coconut-palm'))!.log.girth * 2);
  });

  it.each(TREES.map(def => def.id))('fells %s as one log its own size, not as lumber', id => {
    const { town, tree } = stand(id), def = getAsset(id), spec = treeOf(def)!;
    const particles = new ParticlePool(), events: WorldEvent[] = [];
    const cash = destroyProp(town, tree, particles, events, 39, 40.5);
    expect(cash).toBe(def.cash);
    expect(tree.broken).toBe(true);
    // It is still going over: nothing on the ground yet.
    expect(town.rubble).toHaveLength(0);
    expect(tree.tree!.fall).toBe(0);
    run(town, (TREE.fall + def.footprint.h * TREE.fallPerHeight) / 2);
    expect(treeTilt(tree)).toBeGreaterThan(0.2);
    expect(treeTilt(tree)).toBeLessThan(Math.PI / 2);
    const landed = run(town, TREE.fall + def.footprint.h * TREE.fallPerHeight);
    expect(tree.tree!.fall).toBeUndefined();
    expect(landed.some(event => event.kind === 'impact')).toBe(true);
    const logs = town.rubble.filter(body => body.skin === 'log');
    expect(logs).toHaveLength(1);
    expect(logs[0]!.w).toBeCloseTo(spec.log.length);
    expect(logs[0]!.d).toBeCloseTo(spec.log.girth);
    expect(logs[0]!.tint).toBe(spec.log.tone);
    // It lies away from the push, foot at the stump.
    expect(logs[0]!.x).toBeGreaterThan(tree.x + tree.w / 2);
    expect(Math.cos(logs[0]!.heading)).toBeGreaterThan(0.9);
    expect(town.rubble.filter(body => body.skin === 'leaf')).toHaveLength(spec.crown.litter);
    expect(town.rubble.filter(body => body.skin === 'fruit')).toHaveLength(spec.fruit.length);
    expect(town.rubble.every(body => body.skin !== 'default')).toBe(true);
    expect(town.trees!.moving).toHaveLength(0);
  });

  it('sways a palm that takes a knock and drops its coconuts, once', () => {
    const { town, tree } = stand('coconut-palm');
    applyAssetHit(tree, 3, -1, 0);
    shakeTree(town, tree, 1.5, 1, 0);
    expect(tree.broken).toBe(false);
    expect(tree.tree!.shed).toBe(true);
    const nuts = town.rubble.filter(body => body.skin === 'fruit');
    expect(nuts).toHaveLength(3);
    // They start up in the crown and fall.
    expect(nuts.every(nut => nut.elev > 3.5)).toBe(true);
    const tilts: number[] = [];
    const particles = new ParticlePool();
    for (let i = 0; i < 90; i++) {
      stepTrees(town, SIM_DT, particles, []);
      tilts.push(treeTilt(tree));
    }
    // It swings both ways about its lean.
    expect(Math.max(...tilts)).toBeGreaterThan(0.03);
    expect(Math.min(...tilts)).toBeLessThan(Math.max(...tilts) - 0.05);
    run(town, 8);
    expect(tree.tree!.sway).toBe(0);
    expect(town.trees!.moving).toHaveLength(0);
    shakeTree(town, tree, 1.5, 1, 0);
    expect(town.rubble.filter(body => body.skin === 'fruit')).toHaveLength(3);
  });

  it('keeps the fruit on for a light brush, and leaves other props alone', () => {
    const { town, tree } = stand('coconut-palm');
    shakeTree(town, tree, TREE.shed / 3, 0, 1);
    expect(tree.tree!.sway).toBeGreaterThan(0);
    expect(tree.tree!.shed).toBeUndefined();
    expect(town.rubble).toHaveLength(0);
    const torch = spawnAsset('tiki-torch', 44, 40, 0, 0);
    town.props.push(torch);
    shakeTree(town, torch, 1, 1, 0);
    expect(torch.tree).toBeUndefined();
    destroyProp(town, torch, new ParticlePool(), [], 43, 40);
    expect(town.rubble.length).toBeGreaterThan(0);
    expect(town.rubble.every(body => body.skin === 'default')).toBe(true);
  });
});
