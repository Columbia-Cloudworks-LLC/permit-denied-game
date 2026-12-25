import { describe, expect, it } from 'vitest';
import { blank, canonicalJSON, centre, indexAt, openBundledMap, writeMap, intersects } from '../../maps/document';
import { compileMap } from '../../maps/compile';
import { resolveLayout } from '../../maps/layout';
import { History } from './history';
import { newFromTemplate } from '../package';
import {
  anchor,
  capture,
  orient,
  paste,
  plan,
  previewMap,
  readNeighborhood,
  selection,
  starterBlocks,
} from './neighborhood';
import { portable } from './storage';
import { serialize } from './shelf';

describe('neighborhood templates', () => {
  it('tracks the saved revision through undo, redo, and branching edits at the same depth', () => {
    const history = new History(),
      doc = blank(32);
    const edit = (name: string) => {
      const old = structuredClone(doc);
      doc.name = name;
      history.record('rename', old, doc);
    };
    edit('Harbor');
    history.markSaved();
    expect(history.changed).toBe(false);
    history.step(doc);
    expect(history.changed).toBe(true);
    history.step(doc, true);
    expect(history.changed).toBe(false);
    history.step(doc);
    edit('Crossing');
    expect(history.changed).toBe(true);
    history.markSaved(true);
    expect(history.changed).toBe(true);
  });
  it('selects the same contained tiles either way and clamps to the town', () => {
    const a = { x: 13, y: 14 },
      b = { x: 3, y: 5 };
    expect(selection(a, b, 32)).toEqual({ x: 2, y: 4, w: 12, d: 12 });
    expect(selection(a, b, 32)).toEqual(selection(b, a, 32));
    expect(selection({ x: -3, y: -2 }, { x: 65, y: 66 }, 32)).toEqual({ x: 0, y: 0, w: 64, d: 64 });
  });
  it('copies only whole buildings, notes, matching pins and dependencies and never a dozer', async () => {
    const doc = await openBundledMap('mill-creek');
    const at = centre(doc.objects.mill);
    doc.pins.start = { kind: 'spawn', ...at };
    doc.pins.memo = { kind: 'note', ...at, text: 'Check the paperwork' };
    const rect = { x: 22, y: 16, w: 10, d: 10 };
    const block = capture(doc, resolveLayout(doc), rect, {});
    expect(block.objects.mill.x).toBe(2);
    expect(block.pins.memo.text).toContain('paperwork');
    expect(Object.values(block.pins).some((p) => p.kind === 'spawn' || p.target === 'shop')).toBe(false);
    expect(Object.values(block.pins).find((p) => p.kind === 'demolish')?.target).toBe('mill');
    const cropped = capture(doc, resolveLayout(doc), { ...rect, w: 8 }, {});
    expect(cropped.objects.mill).toBeUndefined();
    expect(Object.values(cropped.pins).some((p) => p.target === 'mill')).toBe(false);
    expect(serialize(readNeighborhood(serialize(block)))).toBe(serialize(block));
  });
  it('keeps generated lots and explicit overrides independent of the source seed', () => {
    const doc = blank(32);
    doc.baseSeed = 118;
    doc.tiles['8,2'] = { road: false, cover: 'dirt', height: 2 };
    const block = capture(doc, resolveLayout(doc), { x: 0, y: 0, w: 64, d: 64 }, {});
    expect(Object.keys(block.objects).length).toBeGreaterThan(2);
    expect(block.tiles['8,1'].road).toBe(true);
    expect(block.tiles['8,2']).toEqual(doc.tiles['8,2']);
    expect(previewMap(block).baseSeed).toBeUndefined();
    doc.tiles['8,2'].height = 6;
    expect(block.tiles['8,2'].height).toBe(2);
  });
  it('validates portable blocks and rejects broken references and out-of-bounds imports', () => {
    const b = starterBlocks()[0];
    for (const bad of [
      { kind: 'other' },
      { schemaVersion: 23 },
      { cols: 0 },
      { rows: 97 },
      { tiles: { '15,0': { road: true } } },
      { pins: { start: { kind: 'spawn', x: 3, y: 1 } } },
      { pins: { bad: { kind: 'demolish', target: 'absent', x: 2, y: 2 } } },
      { objects: { ...b.objects, one: { ...b.objects.lot0, x: 21 } } },
    ])
      expect(() => readNeighborhood(JSON.stringify({ ...b, ...bad }))).toThrow();
    const extended = {
      ...b,
      designer: 'studio',
      objects: { ...b.objects, lot0: { ...b.objects.lot0, extra: 'keep me' } },
    };
    expect(readNeighborhood(canonicalJSON(extended))).toEqual(extended);
  });
  it('builds every starter block in all orientations, including its bridge', () => {
    for (const block of starterBlocks()) {
      for (let r = 0; r < 4; r++) {
        const b = readNeighborhood(serialize(orient(block, r)));
        const scene = compileMap(previewMap(b));
        expect(scene.missing.size).toBe(0);
        expect(scene.town.network.segments.length).toBeGreaterThan(0);
        const objects = Object.values(b.objects);
        for (let i = 0; i < objects.length; i++)
          expect(
            objects.slice(i + 1).filter((o) => intersects(objects[i], o)),
            b.name + ' ' + r + ' ' + objects[i].assetId,
          ).toHaveLength(0);
      }
    }
    const bridge = orient(starterBlocks()[2], 1);
    expect(bridge.tiles['3,5']).toEqual({ cover: 'water', road: true });
  });
  it('rotates non-square stamps and remaps the pin targets of each copy independently', () => {
    const original = starterBlocks()[0];
    original.pins.job = {
      ...centre(original.objects.lot0),
      kind: 'demolish',
      target: 'lot0',
      threshold: 75,
      amount: 600,
    };
    original.pins.car = { kind: 'hazard', x: 3, y: 9, unit: 'police', turn: 2 };
    const block = orient(original, 1);
    expect([block.cols, block.rows]).toEqual([original.rows, original.cols]);
    expect(block.pins.car.turn).toBe(3);
    expect(block.tiles[indexAt(block.pins.car)].road).toBe(true);
    const doc = blank(64);
    const before = structuredClone(doc);
    const history = new History();
    let n = 0;
    for (const x of [18, 40]) {
      const old = structuredClone(doc);
      paste(doc, resolveLayout(doc), {}, block, anchor(block, { x, y: 22 }), (k) => k + ++n);
      history.record('block', old, doc);
    }
    const jobs = Object.values(doc.pins).filter((p) => p.kind === 'demolish');
    expect(new Set(jobs.map((p) => p.target)).size).toBe(2);
    for (const p of jobs) {
      expect(p).toMatchObject(centre(doc.objects[p.target!]));
      expect(p.threshold).toBe(75);
    }
    const full = writeMap(doc);
    history.step(doc);
    history.step(doc);
    expect(doc).toEqual(before);
    history.step(doc, true);
    history.step(doc, true);
    expect(writeMap(doc)).toBe(full);
  });
  it('rejects overlaps, off-grid drops and blocked starts without partially modifying a town', () => {
    const block = starterBlocks()[0],
      doc = blank(32);
    const rect = anchor(block, { x: 24, y: 22 });
    doc.pins.start = { kind: 'spawn', x: rect.x + 2, y: rect.y + 2 };
    expect(plan(doc, doc, {}, block, rect).blocked).toMatch(/dozer/);
    expect(plan(doc, doc, {}, block, anchor(block, { x: 0, y: 0 })).blocked).toMatch(/limits/);
    doc.objects.store = { ...block.objects.lot0, x: rect.x, y: rect.y };
    const before = writeMap(doc);
    expect(() => paste(doc, doc, {}, block, rect, () => 'id')).toThrow(/open land/);
    expect(writeMap(doc)).toBe(before);
  });
  it('embeds just the referenced custom package and blocks ID conflicts', () => {
    const doc = blank(32),
      draft = newFromTemplate('porch-house', 'cabin'),
      id = 'building:cabin';
    doc.objects.mine = { assetId: id, turn: 0, x: 1, y: 1, w: 4.6, d: 3.45 };
    const local = { [id]: draft, 'building:extra': newFromTemplate('porch-house', 'extra') };
    expect(Object.keys(portable(doc, true, local).assets!)).toEqual([id]);
    const b = capture(doc, doc, { x: 0, y: 0, w: 8, d: 8 }, local);
    expect(Object.keys(b.assets!)).toEqual([id]);
    const fresh = blank(32);
    const rect = anchor(b, { x: 12, y: 12 });
    expect(plan(fresh, fresh, { [id]: local['building:extra'] }, b, rect).blocked).toMatch(/asset/);
    paste(fresh, fresh, {}, b, rect, () => 'item');
    expect(compileMap(fresh).buildings.get('item')?.archetypeId).toBe('cabin');
  });
});
