import './install';
import { unitIndex } from './roof';
import { Graphics } from 'pixi.js';
import { expect, it } from 'vitest';
import { ParticlePool } from '../fx/particles';
import { applyCellDamage, stepStructures } from '../structure/building';
import { createTown } from '../world/town';
import { restoreBay } from '../world/testYard';
import { ARCHETYPES, validateBuildingDefinition } from '../world/archetypes';
import { discoverYardAssets } from '../world/yardCatalog';
import { flatRoofDecks, getBuildingSurfaces } from '../render/buildingSurfaces';
import { civicEntry } from '../render/civicFacade';
import { drawWallSpan } from '../render/facadeDraw';
import { interiorCmds } from '../render/interiorDraw';
import { drawFlatDeck } from '../render/roofFinish';
import { drawRoofBay } from '../render/roofDraw';
import { grocers, grocerBuildings } from './catalog';

it('offers every grocer once while preserving the campaign catalog', () => {
  const ids = discoverYardAssets()
    .filter((a) => a.id.startsWith('building:grocer-'))
    .map((a) => a.id);
  expect(ids).toHaveLength(20);
  expect(new Set(ids).size).toBe(20);
  expect(ARCHETYPES.some((a) => a.id.startsWith('grocer-'))).toBe(false);
  expect(ARCHETYPES.some((a) => a.id === 'small-grocery')).toBe(true);
});

it.each(grocers)('validates and renders $name, including exposed rooms', (c) => {
  const a = grocerBuildings.find((a) => a.id === c.id)!;
  expect(validateBuildingDefinition(a)).toEqual([]);
  expect(a.openings).toHaveLength(c.doors.length);
  expect(a.traits?.style).toContain(c.regions);
  const units = Array.from({ length: c.w * c.d }, (_, i) => unitIndex(c, i % c.w, Math.floor(i / c.w))).filter(
    (n) => n >= 0,
  );
  expect(units).toEqual(Array.from({ length: c.units }, (_, i) => i));
  const town = createTown({ testMap: { kind: 'asset', assetId: 'building:' + c.id, variant: 0 } });
  expect(town.yard!.issues).toEqual([]);
  const b = town.yard!.bays[0].building!;
  expect(b.fixtures.some((f) => f.kind === 'shelf')).toBe(true);
  expect(b.cells.some((cell) => cell.doorS && cell.gy === b.d - 1)).toBe(true);
  const model = () => JSON.stringify([b.cells, b.roofs, b.fixtures, b.floorTiles]);
  const original = model();
  const g = new Graphics();
  for (const span of getBuildingSurfaces(b).walls) drawWallSpan(g, b, span, 1, true);
  civicEntry(b, b.floors - 1)!.draw(g, 1);
  for (const cmd of interiorCmds(b, 1, { maxFloor: 0, reveal: true })) cmd.run(g);
  const { x, y, width, height } = g.getLocalBounds();
  expect([x, y, width, height].every(Number.isFinite)).toBe(true);
  expect(width * height).toBeGreaterThan(0);
  expect(model()).toBe(original);
  g.destroy(true);
});

it.each(grocers)('loses the storefront sign, collapses and restores $name', (c) => {
  const town = createTown({ testMap: { kind: 'asset', assetId: 'building:' + c.id, variant: 0 } });
  const bay = town.yard!.bays[0],
    b = bay.building!,
    pool = new ParticlePool();
  function roof(snow = false) {
    const building = bay.building!,
      plan = flatRoofDecks(building),
      g = new Graphics();
    for (const deck of plan.decks) drawFlatDeck(g, building, deck, { alpha: 1, detail: true, snow });
    for (const r of plan.loose) drawRoofBay(g, building, r, 1);
    const { x, y, width, height } = g.getLocalBounds();
    expect([x, y, width, height].every(Number.isFinite)).toBe(true);
    const count = g.context.instructions.length;
    g.destroy(true);
    return [count, width, height];
  }
  const original = roof();
  expect(roof(true)[0]).toBeGreaterThan(0);
  const door = b.grid[0]![c.entry]![b.d - 1]!;
  expect(civicEntry(b, 0)).toBeDefined();
  applyCellDamage(b, door, (door.cladding?.hp ?? 0) + door.maxHp * 0.6, 0, -1, pool, []);
  expect(door.state).toBe('cracked');
  expect(civicEntry(b, 0)).toBeUndefined();
  for (const cell of b.cells) applyCellDamage(b, cell, 10000, 0, -1, pool, []);
  expect(door.state).toBe('breached');
  for (let i = 0; i < 240; i++) {
    stepStructures([b], 1 / 60, pool, []);
    if (i === 54) roof();
  }
  expect(b.cells.every((cell) => cell.state === 'gone')).toBe(true);
  expect(b.roofs.every((r) => r.state === 'gone')).toBe(true);
  restoreBay(town, bay, pool);
  expect(bay.building).not.toBe(b);
  expect(roof()).toEqual(original);
  expect(civicEntry(bay.building!, 0)).toBeDefined();
});
