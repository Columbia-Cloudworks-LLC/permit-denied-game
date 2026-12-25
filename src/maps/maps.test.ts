import { describe, expect, it } from 'vitest';
import { History } from '../designer/maps/history';
import { newFromTemplate } from '../designer/package';
import { checkMap } from './checks';
import { compileMap } from './compile';
import { blank, key, openBundledMap, readMap, writeMap, type MapFile } from './document';
import {
  brush,
  builtins,
  catalogFor,
  eraseObject,
  footprint,
  place,
  placement,
  resolveLayout,
  stamp,
  stroke,
  turned,
} from './layout';
import { makeRun } from './run';
import { tilePoint } from './document';
import { traversalAt } from '../world/terrain';
import { createBuildingFromDefinition } from '../structure/building';
import { rotateBuilding } from './rotate';

const ranch = builtins.get('building:ranch')!;
const at = { x: 26, y: 25 };
const targets = (doc: MapFile) => {
  doc.objects.home = stamp(ranch, at);
  doc.pins.demo = { kind: 'demolish', target: 'home', ...at, threshold: 80, amount: 100 };
  return doc;
};
describe('custom levels', () => {
  it('migrates legacy files and preserves extensions through canonical saves', () => {
    const original = targets(blank(32));
    const future = {
      ...original,
      extra: { tags: ['a', 2] },
      objects: { home: { ...original.objects.home, other: { flag: true } } },
    };
    const first = writeMap(future);
    expect(writeMap(readMap(first))).toBe(first);
    expect(readMap(first)).toEqual(future);
    const migrated = readMap(
      JSON.stringify({ ...original, schemaVersion: 0, rules: { ...original.rules, seconds: undefined, duration: 50 } }),
    );
    expect(migrated.rules.seconds).toBe(50);
    expect(migrated.schemaVersion).toBe(1);
    for (const bad of [
      { schemaVersion: 99 },
      { size: 2048 },
      { tiles: { '96,0': {} } },
      { pins: {} },
      { pins: { ...original.pins, dupe: original.pins.start } },
    ])
      expect(() => readMap(JSON.stringify({ ...original, ...bad }))).toThrow();
  });
  it('keeps seed overrides small and deleted generated lots deleted after reopening', () => {
    const doc = blank(32);
    doc.baseSeed = 8;
    const base = resolveLayout(doc),
      id = Object.keys(base.objects)[0];
    expect(id).toBeTruthy();
    expect(resolveLayout(doc)).toEqual(base);
    eraseObject(doc, id);
    doc.tiles['8,5'] = { road: false };
    const again = readMap(writeMap(doc));
    expect(resolveLayout(again).objects[id]).toBeUndefined();
    expect(resolveLayout(again).tiles['8,5'].road).toBe(false);
    expect(Object.keys(again.objects)).toHaveLength(0);
    expect(compileMap(again).town.network.lanes.length).toBeGreaterThan(0);
  });
  it('leaves history and redo untouched when a scene cannot be built', () => {
    const doc = blank(32),
      history = new History(),
      next = { ...doc, name: 'Downtown' };
    history.record('rename', doc, next);
    history.step(next);
    expect(() =>
      history.record('rejected', doc, { ...doc, name: 'Bad' }, () => {
        throw Error('too large');
      }),
    ).toThrow();
    expect(history.undoLabel).toBeUndefined();
    expect(history.redoLabel).toBe('rename');
  });
  it('turns every grid-snapped catalog footprint full circle without position drift', () => {
    for (const asset of builtins.values()) {
      const initial = stamp(asset, { x: 50, y: 50 });
      let rotated = initial;
      for (let i = 0; i < 4; i++) rotated = turned(rotated, asset);
      expect(rotated).toEqual(initial);
    }
  });
  it('treats strokes, flattening, deleting an attached pin and slider edits as atomic undoable actions', () => {
    const doc = blank(32),
      history = new History();
    const start = structuredClone(doc);
    for (const k of stroke(at, { x: 37, y: 41 })) doc.tiles[k] = { cover: 'dirt', height: 3 };
    history.record('stroke', start, doc);
    const landed = structuredClone(doc);
    const o = stamp(ranch, at);
    expect(placement(doc, o).flatten).toBe(true);
    place(doc, doc, 'home', o);
    targets(doc);
    history.record('lot', landed, doc);
    const full = structuredClone(doc);
    doc.objects.home.salvage = 2;
    history.record('slider', full, doc);
    const beforeDelete = structuredClone(doc);
    eraseObject(doc, 'home');
    history.record('remove', beforeDelete, doc);
    expect(doc.pins.demo).toBeUndefined();
    for (const prior of [beforeDelete, full, landed, start]) {
      history.step(doc);
      expect(doc).toEqual(prior);
    }
    for (const next of [landed, full, beforeDelete]) {
      history.step(doc, true);
      expect(doc).toEqual(next);
    }
  });
  it('bounds fills and paths and rejects blocked overlapping footprints', () => {
    const doc = targets(blank(32));
    for (let i = 0; i < 32; i++) doc.tiles[key(9, i)] = { cover: 'water' };
    expect(brush(doc, { x: 2, y: 2 }, 1, 'fill')).toHaveLength(9 * 32);
    expect(brush(doc, { x: 1, y: 1 }, 9, 'square')).toHaveLength(25);
    expect(stroke({ x: 1, y: 1 }, { x: 7, y: 5 }, true)).toEqual(['0,0', '1,0', '2,0', '3,0', '3,1', '3,2']);
    expect(placement(doc, stamp(ranch, at)).blocked).toContain('Overlaps');
    expect(placement(doc, stamp(ranch, { x: 19, y: 7 })).blocked).toContain('dry land');
  });
  it('checks real approaches, a water crossing, winter ice, costs and spawn clearance', () => {
    const doc = targets(blank(32));
    doc.pins.start = { kind: 'spawn', x: 7, y: 23 };
    for (let i = 0; i < 32; i++) doc.tiles[key(8, i)] = { cover: 'water' };
    const warnings = () => checkMap(doc, compileMap(doc)).issues;
    expect(warnings().some((i) => i.reach)).toBe(true);
    doc.rules.season = 'winter';
    expect(warnings().some((i) => i.reach)).toBe(false);
    doc.rules.season = 'summer';
    for (let i = 0; i < 32; i++) doc.tiles[key(i, 7)] = { ...doc.tiles[key(i, 7)], road: true };
    expect(warnings().some((i) => i.reach)).toBe(false);
    const town = compileMap(doc).town;
    expect(traversalAt(town.surface, 17, 15)).toBe('open');
    expect(traversalAt(town.surface, 17, 19)).toBe('water');
    doc.rules.cash = 1e8;
    Object.assign(doc.pins.start, at);
    expect(
      warnings()
        .map((i) => i.text)
        .join(' '),
    ).toMatch(/Cash target.*dozer/);
  });
  it('compiles live intersections, rail runs, elevation and traffic from the same painted map', async () => {
    const doc = await openBundledMap('mill-creek');
    for (let i = 3; i < 20; i++) doc.tiles[key(i, 3)] = { rail: true };
    doc.tiles['13,10'] = { height: 2 };
    const scene = compileMap(doc, builtins, true);
    expect(scene.town.network.nodes.some((n) => n.segmentIds.length === 4)).toBe(true);
    expect(scene.town.cityDecor?.rails).toHaveLength(1);
    expect(scene.town.traffic).toBeTruthy();
    expect(scene.buildings.get('mill')!.elev).toBe(2);
  });
  it('keeps all four orientations consistent with the simulation grid and roof supports', () => {
    for (const key of ['ranch', 'steel-warehouse', 'apartment-tower', 'porch-house']) {
      const a = builtins.get('building:' + key)!;
      for (const turn of [0, 1, 2, 3]) {
        const b = createBuildingFromDefinition(a.archetype!, a.name, 2, 2);
        rotateBuilding(b, turn);
        expect(footprint(a, turn)).toEqual({ w: b.w * b.cellSize, d: b.d * b.cellSize });
        for (const c of b.cells) expect(b.grid[c.floor][c.gx][c.gy]).toBe(c);
        for (const r of b.roofs) for (const c of r.support) expect(b.grid[r.floor][c.gx]?.[c.gy]).toBeDefined();
      }
    }
  });
  it('embeds independent custom packages and falls back to destructible boxes for unresolved references', () => {
    const doc = blank(32),
      draft = newFromTemplate('porch-house', 'new-home');
    const id = 'building:' + draft.id;
    doc.assets = { [id]: draft };
    const a = catalogFor(doc.assets).get(id)!;
    doc.objects.test = stamp(a, at);
    expect(compileMap(readMap(writeMap(doc))).buildings.get('test')?.archetypeId).toBe(draft.id);
    delete doc.assets;
    const fallback = compileMap(doc);
    expect(fallback.missing.has('test')).toBe(true);
    const box = fallback.buildings.get('test')!;
    expect(box.cells.length).toBeGreaterThan(0);
    expect(box.w * box.cellSize).toBeCloseTo(doc.objects.test.w);
    expect(box.d * box.cellSize).toBeCloseTo(doc.objects.test.d);
  });
  it('dispatches a pinned patrol even on a lot without public road exits', () => {
    const doc = blank(32);
    doc.pins.unit = { kind: 'hazard', unit: 'police', x: 1, y: 17 };
    const run = makeRun(doc, builtins);
    const car = run.scene.town.vehicles[0];
    expect(car.traffic?.role).toBe('police');
    expect(car.traffic?.mode).toBe('pursue');
    for (let i = 0; i < 120; i++) run.step();
    expect(run.status.ticks).toBe(120);
  });
  it('starts a clean 60 Hz run, pays each objective once and never mutates the source', async () => {
    const doc = await openBundledMap('mill-creek'),
      before = writeMap(doc);
    const run = makeRun(doc, builtins);
    run.input.down.add('w');
    run.input.down.add(' ');
    const x = run.scene.dozer.x;
    for (let i = 0; i < 45; i++) run.step();
    expect(run.scene.dozer.x).toBeGreaterThan(x);
    expect(run.scene.dozer.bladeDown).toBeTruthy();
    run.scene.buildings.get('shop')!.cells[0].hp--;
    run.step();
    const fined = run.status.cash;
    run.step();
    expect(run.status.cash).toBe(fined);
    for (const c of run.scene.buildings.get('mill')!.cells) c.state = 'gone';
    run.step();
    run.step();
    expect(run.status.done).toBe(1);
    expect(writeMap(doc)).toBe(before);
    expect(makeRun(doc, builtins).status.cash).toBe(0);
  });
  it('applies durability and the suggested salvage basis to real building cells', () => {
    const doc = targets(blank(32)),
      scene = compileMap(doc);
    doc.objects.home.strength = 2;
    doc.objects.home.salvage = 2;
    const next = compileMap(doc);
    expect(next.total).toBe(scene.total * 2);
    expect(next.buildings.get('home')!.cells[0].hp).toBe(scene.buildings.get('home')!.cells[0].hp * 2);
    expect(tilePoint('1,2')).toEqual({ x: 3, y: 5 });
  });
});
