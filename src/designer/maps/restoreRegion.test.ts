import { describe, expect, it } from 'vitest';
import { blank, canonicalJSON, centre, openBundledMap, writeMap, type MapFile, type Box } from '../../maps/document';
import { baseLayout, resolveLayout } from '../../maps/layout';
import { compileMap } from '../../maps/compile';
import { worldBoundsToScreen } from '../../world/iso';
import { fitView, project, unproject } from './historyView';
import { compareMaps } from './compare';
import { regionalRestore } from './restoreRegion';
import { History } from './history';

const lot = { x: 22, y: 16, w: 10, d: 10 };
function restore(src: MapFile, current: MapFile, box: Box) {
  const result = regionalRestore(src, current).propose(box);
  if (!result.ok) throw Error(result.reason);
  return result.item;
}
const corner = { x: 0, y: 0, w: 10, d: 10 };
describe('change overlay geometry', () => {
  it('uses the exact same camera in both directions even when tall buildings push the horizon up', () => {
    const bounds = worldBoundsToScreen(0, 0, 192, 192, 0, 1);
    bounds.minY -= 300;
    const view = fitView(bounds);
    for (const p of [
      { x: 0, y: 0 },
      { x: 39, y: 60 },
      { x: 192, y: 192 },
    ]) {
      const world = unproject(view, project(view, p.x, p.y));
      expect(world.x).toBeCloseTo(p.x);
      expect(world.y).toBeCloseTo(p.y);
    }
  });
  it('locates changed tiles, both ends of a move, pin removals and additions and reverses direction', async () => {
    const a = await openBundledMap('mill-creek'),
      b = structuredClone(a);
    b.tiles['0,0'] = { road: true };
    b.tiles['1,0'] = { height: 3 };
    b.objects.mill.x += 4;
    delete b.pins.target;
    b.pins.sign = { x: 4, y: 6, kind: 'note', text: 'Side street' };
    const { marks } = compareMaps(a, b);
    expect(marks.find((m) => m.id === '0,0')).toMatchObject({
      layer: 'terrain',
      action: 'added',
      after: { x: 0, y: 0, w: 2, d: 2 },
    });
    expect(marks.find((m) => m.id === '1,0')).toMatchObject({ action: 'changed', after: { z: 3 } });
    expect(marks.find((m) => m.id === 'mill')).toMatchObject({
      layer: 'objects',
      action: 'changed',
      before: { x: 24 },
      after: { x: 28 },
    });
    expect(marks.find((m) => m.id === 'target')).toMatchObject({
      layer: 'pins',
      action: 'removed',
      before: centre(a.objects.mill),
    });
    expect(marks.find((m) => m.id === 'sign')?.before).toBeUndefined();
    for (const m of compareMaps(b, a).marks) {
      const f = marks.find((q) => q.id === m.id)!;
      expect(m.before).toEqual(f.after);
      expect(m.after).toEqual(f.before);
      expect(m.action).toBe(({ added: 'removed', removed: 'added', changed: 'changed' } as const)[f.action]);
    }
  });
});
describe('selective version restoration', () => {
  it('recovers the entire mill with its objective, while retaining the draft, rules, name, spawn and outside work', async () => {
    const a = await openBundledMap('mill-creek'),
      b = structuredClone(a);
    delete b.objects.mill;
    delete b.pins.target;
    b.rules.cash = 4500;
    b.name = 'New contract';
    b.pins.start.turn = 2;
    b.objects.barn.salvage = 2;
    b.tiles['12,10'] = { cover: 'sand' };
    b.tiles['0,0'] = { cover: 'water' };
    b.pins.here = { x: 26, y: 19, kind: 'note', text: 'Draft note' };
    b.pins.away = { x: 32, y: 21, kind: 'note', text: 'Keep this note' };
    const before = [writeMap(a), writeMap(b)];
    const result = restore(a, b, lot);
    expect(result.objects.mill).toEqual(a.objects.mill);
    expect(result.pins.target).toEqual(a.pins.target);
    expect(result.pins.here).toBeUndefined();
    expect(result.pins.away).toEqual(b.pins.away);
    expect(result.pins.start).toEqual(b.pins.start);
    expect(result.rules).toEqual(b.rules);
    expect(result.name).toEqual(b.name);
    expect(result.tiles['0,0']).toEqual(b.tiles['0,0']);
    expect(result.tiles['12,10']).toEqual(a.tiles['12,10']);
    expect(result.objects.barn).toEqual(b.objects.barn);
    expect(compileMap(result).buildings.has('mill')).toBe(true);
    expect([writeMap(a), writeMap(b)]).toEqual(before);
    const history = new History();
    history.record('area', b, result);
    const raw = writeMap(result);
    history.step(result);
    expect(writeMap(result)).toBe(before[1]);
    history.step(result, true);
    expect(writeMap(result)).toBe(raw);
  });
  it('removes later construction and pins, including when the old neighborhood was empty', async () => {
    const current = await openBundledMap('mill-creek');
    const result = restore(blank(32), current, lot);
    expect(result.objects.mill).toBeUndefined();
    expect(result.pins.target).toBeUndefined();
    expect(result.pins.protect).toEqual(current.pins.protect);
    expect(result.rules).toEqual(current.rules);
  });
  it('requires explicit expansion across changed footprints, attached pins and both ends of a move', async () => {
    const a = await openBundledMap('mill-creek'),
      b = structuredClone(a);
    b.objects.mill.x += 7;
    Object.assign(b.pins.target, centre(b.objects.mill));
    const session = regionalRestore(a, b);
    const bad = session.propose({ x: 24, y: 20, w: 2, d: 2 });
    expect(bad.ok).toBe(false);
    if (bad.ok || !bad.fit) throw Error('Expected a proposed boundary');
    expect(bad.fit.x + bad.fit.w).toBeGreaterThanOrEqual(38);
    expect(session.propose(bad.fit).ok).toBe(true);
    expect(b.objects.mill.x).toBe(31);
    const pins = structuredClone(a);
    pins.pins.target.amount = 70;
    expect(regionalRestore(a, pins).propose({ x: 26, y: 20, w: 2, d: 2 })).toMatchObject({
      ok: false,
      fit: expect.any(Object),
    });
  });
  it('keeps an existing foundation intact when only its ground level changed', async () => {
    const a = await openBundledMap('mill-creek'),
      b = structuredClone(a);
    b.tiles['13,10'] = { height: 3 };
    const session = regionalRestore(a, b);
    const plan = session.propose({ x: 26, y: 20, w: 2, d: 2 });
    expect(plan).toMatchObject({ ok: false, fit: { x: 24, y: 18, w: 8, d: 6 } });
    if (!plan.ok && plan.fit) expect(session.propose(plan.fit).ok).toBe(true);
  });
  it('groups nearby terrain edits together for the next change control', () => {
    const a = blank(32),
      b = blank(32);
    for (let i = 0; i < 8; i++) a.tiles[i + ',0'] = { road: true };
    const session = regionalRestore(a, b);
    expect(session.spots).toBe(2);
    expect(session.suggest(0)).toEqual({ x: 0, y: 0, w: 8, d: 8 });
    expect(session.suggest(1)).toEqual({ x: 8, y: 0, w: 8, d: 8 });
  });
  it('restores generated lots and road tombstones without changing the destination seed', () => {
    const generated = blank(32);
    generated.baseSeed = 23;
    const town = baseLayout(generated);
    const id = Object.keys(town.objects)[0];
    const draft = structuredClone(generated);
    draft.removed = [id];
    draft.tiles['8,1'] = { road: false };
    const box = { x: 0, y: 0, w: 20, d: 16 };
    const result = restore(generated, draft, box);
    expect(result.removed).not.toContain(id);
    expect(result.objects[id]).toBeUndefined();
    expect(resolveLayout(result).objects[id]).toEqual(town.objects[id]);
    expect(result.tiles['8,1']).toBeUndefined();
    const cleared = restore(blank(32), generated, box);
    expect(cleared.baseSeed).toBe(23);
    expect(cleared.removed).toContain(id);
    expect(resolveLayout(cleared).objects[id]).toBeUndefined();
    expect(resolveLayout(cleared).tiles['8,1'].road).toBe(false);
    expect(resolveLayout(cleared).tiles['8,12'].road).toBe(true);
  });
  it('rejects an empty change, invalid boundaries and obstructions at the live dozer start', () => {
    const a = blank(32),
      b = structuredClone(a);
    a.rules.tier = 3;
    a.pins.start.x = 13;
    expect(regionalRestore(a, b).propose(corner).ok).toBe(false);
    a.tiles['16,20'] = { cover: 'water' };
    expect(regionalRestore(a, b).propose({ x: 32, y: 40, w: 2, d: 2 })).toMatchObject({
      ok: false,
      reason: expect.stringContaining('dozer'),
    });
    for (const box of [
      { ...corner, x: -2 },
      { ...corner, w: 9 },
      { ...corner, d: 0 },
      { ...corner, x: 60 },
    ]) {
      expect(regionalRestore(a, b).propose(box).ok).toBe(false);
    }
  });
  it('brings custom packages with objects, without altering other uses of a shared definition', () => {
    const a = blank(32),
      b = blank(32);
    const id = 'building:loft';
    a.assets = { [id]: { kind: 'building', id: 'loft', files: [] } };
    a.objects.loft = { x: 2, y: 2, d: 2, w: 2, assetId: id, turn: 0 };
    const item = restore(a, b, corner);
    expect(item.assets).toEqual(a.assets);
    const withLocal = regionalRestore(a, b, a.assets).propose(corner);
    expect(withLocal.ok && withLocal.item.assets).toEqual(a.assets);
    b.assets = structuredClone(a.assets);
    b.assets[id].files.push({ path: 'a', name: 'a', text: 'alternate' });
    b.objects.loft = { ...a.objects.loft };
    b.objects.outside = { ...a.objects.loft, x: 30 };
    const unchanged = canonicalJSON(b);
    expect(regionalRestore(a, b).propose(corner)).toMatchObject({
      ok: false,
      reason: expect.stringContaining('outside'),
    });
    expect(canonicalJSON(b)).toBe(unchanged);
    delete b.objects.outside;
    expect(restore(a, b, corner).assets).toEqual(a.assets);
  });
});
