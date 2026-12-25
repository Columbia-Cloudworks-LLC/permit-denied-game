import { describe, expect, it } from 'vitest';
import { blank, openBundledMap, writeMap } from '../../maps/document';
import { resolveLayout } from '../../maps/layout';
import { compareMaps } from './compare';
import { History } from './history';

describe('visual map version comparison', () => {
  it('distinguishes additions, removals and edits by stable ID, independent of property order', async () => {
    const a = await openBundledMap('mill-creek');
    const b = structuredClone(a);
    b.objects.garage = { ...b.objects.garage, turn: 1 };
    b.objects.new = { ...b.objects.barn };
    delete b.objects.barn;
    b.objects.shop = Object.fromEntries(Object.entries(b.objects.shop).reverse()) as typeof b.objects.shop;
    b.pins.start.x += 2;
    b.pins.note2 = { kind: 'note', text: 'Reroute traffic', x: 2, y: 2 };
    const raw = writeMap(a);
    const result = compareMaps(a, b);
    expect(result.objects).toEqual({ added: 1, removed: 1, changed: 1 });
    expect(result.pins).toEqual({ added: 1, removed: 0, changed: 1 });
    expect(result.tiles).toBe(0);
    expect(writeMap(a)).toBe(raw);
  });
  it('counts a changed tile once across cover, height and route edits, ignoring explicit defaults', () => {
    const a = blank(32),
      b = structuredClone(a);
    a.tiles['5,5'] = { cover: 'water', road: true };
    b.tiles['5,5'] = { cover: 'concrete', height: 2, rail: true };
    b.tiles['0,1'] = { cover: 'grass', road: false, height: 0 };
    expect(compareMaps(a, b).tiles).toBe(1);
  });
  it('compares resolved procedural lots and supports hand overrides', () => {
    const a = blank(32);
    a.baseSeed = 23;
    const b = structuredClone(a);
    const id = Object.keys(resolveLayout(a).objects)[0];
    b.removed.push(id);
    b.tiles['8,0'] = { road: false };
    const delta = compareMaps(a, b);
    expect(delta.objects.removed).toBe(1);
    expect(delta.tiles).toBe(1);
    b.baseSeed = 267;
    expect(compareMaps(a, b).summary).toContain('Town seed changed');
  });
  it('explains changes invisible in a screenshot, including rules and embedded assets', () => {
    const a = blank(32),
      b = structuredClone(a);
    b.rules.seconds = 90;
    b.rules.cash = 100;
    b.rules.mode = 'challenge';
    b.rules.tier = 3;
    b.assets = { test: { kind: 'building', id: 'test', files: [] } };
    const delta = compareMaps(a, b);
    expect(delta.rules).toEqual(
      expect.arrayContaining([
        'Clock 180s → 90s',
        'Target $0 → $100',
        'Mode Sandbox → Time Challenge',
        'Dozer tier 1 → 3',
      ]),
    );
    expect(delta.assets.added).toBe(1);
    expect(compareMaps(a, a).summary).toEqual(['Identical maps']);
  });
  it('can undo a restore back to the working draft, then traverse earlier editing history', async () => {
    const h = new History();
    const initial = await openBundledMap('mill-creek');
    const draft = structuredClone(initial);
    draft.tiles['0,0'] = { cover: 'sand' };
    h.record('paint', initial, draft);
    const restored = blank(32, initial.name);
    h.record('restore V1', draft, restored);
    h.markSaved();
    const live = structuredClone(restored);
    h.step(live);
    expect(live).toEqual(draft);
    expect(h.changed).toBe(true);
    h.step(live);
    expect(live).toEqual(initial);
    h.step(live, true);
    h.step(live, true);
    expect(live).toEqual(restored);
    expect(h.changed).toBe(false);
  });
});
