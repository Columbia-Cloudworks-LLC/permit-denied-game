import { describe, expect, it } from 'vitest';
import { source, editSource, stock, stockCopy, readSubject, writeAsset, readAsset } from '../designer/documents';
import { defaultViewState } from '../designer/preview';
import { Replay } from '../designer/wreckReplay';
import { stampHazard } from '../designer/crashLab';
import { emptyPlan, defaultAim } from '../wreck/plan';
import { design, enable, fleetCar } from '../designer/garageTools';
import { blank, readMap, writeMap, key } from '../maps/document';
import { catalogFor, bindVehicles, stamp, placement, place } from '../maps/layout';
import { makeRun } from '../maps/run';
import { compileMap } from '../maps/compile';
import { templates, validateGarage, put, mount, derby, livery, era, layer, type Garage } from './design';
import { flipShape, simplify } from './livery';
import { parseDraft } from '../world/assetPackage';
const original = () => enable(stockCopy('police-cruiser', 'custom-test'));
const car = (fn: (g: Garage) => void) => editSource(original(), (s) => fn(design(s)));
describe('Vehicle workshop', () => {
  it('opens all templates and every clone without mutating stock', () => {
    const vehicles = stock.filter((s) => s.group === 'vehicles');
    expect(vehicles.length).toBeGreaterThanOrEqual(23);
    for (const id of [...templates.map((t) => t[0]), ...vehicles.map((v) => v.id)]) {
      const before = stockCopy(id, 'original-car');
      const s = readSubject(enable(before));
      expect(s.kind).toBe('vehicle');
      expect(source(before).garage).toBeUndefined();
    }
  });
  it('round-trips normalized paint and derives the collision envelope including bumpers', () => {
    const draft = car((g) => {
      era(g, '1970s');
      derby(g);
      derby(g);
      put(g, mount('deck', 'barrel'));
    });
    const loaded = readAsset(writeAsset(draft));
    const s = readSubject(loaded);
    if (s.kind !== 'vehicle') throw Error('Expected a vehicle');
    expect(s.definition.length).toBeGreaterThan(s.source.length);
    for (const p of s.definition.parts)
      expect(Math.abs(p.x) * 2 + p.length).toBeLessThanOrEqual(s.definition.length + 1e-8);
    expect(s.definition.garage?.design.joints['door-left'].bolts).toBe('welded');
    expect(writeAsset(loaded)).toBe(writeAsset(draft));
  });
  it('keeps smart lettering legible and transfers paint between different bodies', () => {
    const g = design(source(car((g) => livery(g, 'County Sheriff'))));
    expect(flipShape(g.layers[0], 'right')).toBe(true);
    expect(flipShape(g.layers[2], 'right')).toBe(false);
    const truck = design(source(fleetCar('pickup', g, '17')));
    expect(truck.unit).toBe('17');
    expect(truck.layers).toEqual(g.layers);
    expect(
      simplify([
        [0, 0],
        [0.25, 0.25],
        [1, 1],
      ]),
    ).toHaveLength(2);
  });
  it('rejects impossible dimensions, sockets, duplicate layers and uploads', () => {
    const g = design(source(original()));
    expect(() => validateGarage({ ...g, hardpoints: [mount('hood', 'bad')] })).toThrow();
    expect(parseDraft(car((g) => (g.morphs.noseLength = 9))).ok).toBe(false);
    expect(
      parseDraft(car((g) => (g.layers = Array.from({ length: 65 }, (_, i) => layer('text', 'left', String(i))))))
        .ok,
    ).toBe(false);
    expect(
      parseDraft(car((g) => (g.layers = [layer('logo', 'left', '0', { image: 'data:image/svg+xml,<svg/>' })]))).ok,
    ).toBe(false);
  });
  it('keeps a saved unit parked while editing and deploys its existing road agent in play', () => {
    const draft = car((g) => (g.role = 'authority_pursuit')),
      doc = blank(32);
    const key = 'vehicle:' + draft.id;
    doc.assets = { [key]: draft };
    const catalog = catalogFor(doc.assets);
    const reset = bindVehicles(catalog);
    try {
      doc.objects.car = stamp(catalog.get(key)!, { x: 22, y: 22 });
      expect(compileMap(doc, catalog).town.vehicles[0].traffic).toBeFalsy();
      expect(compileMap(doc, catalog, true).town.vehicles[0].traffic?.mode).toBe('pursue');
      const run = makeRun(doc, catalog);
      const v = run.scene.town.vehicles[0],
        start = v.x;
      run.input.down.add('w');
      for (let frame = 0; frame < 120; frame++) run.step();
      expect(run.status.ticks).toBe(120);
      expect(v.x).not.toBe(start);
      doc.objects.car.role = 'heavy_blockade';
      const again = readMap(writeMap(doc));
      expect(compileMap(again, catalog, true).town.vehicles[0].traffic?.braced).toBe(true);
      delete doc.assets[key];
      expect(compileMap(doc).missing.has('car')).toBe(true);
    } finally {
      reset();
    }
  });
  it('uses existing lane paths for civilian and press vehicles on a connected map', () => {
    const doc = blank(32);
    for (let i = 0; i < 32; i++) doc.tiles[key(i, 9)] = { road: true };
    const draft = original(),
      assetId = 'vehicle:' + draft.id;
    doc.assets = { [assetId]: draft };
    const catalog = catalogFor(doc.assets);
    const reset = bindVehicles(catalog);
    try {
      const car = stamp(catalog.get(assetId)!, { x: 19, y: 19 });
      expect(placement(doc, { ...car, assetId: 'building:ranch' }).blocked).toContain('route');
      doc.tiles[key(9, 9)].rail = true;
      expect(placement(doc, car).blocked).toContain('route');
      delete doc.tiles[key(9, 9)].rail;
      for (const role of ['civilian_traffic', 'pr_van'] as const) {
        expect(place(doc, doc, 'unit', { ...car, role })).toBeUndefined();
        const { town } = compileMap(doc, catalog, true);
        const v = town.vehicles.find((v) => v.definitionId === draft.id)!;
        expect(v.traffic?.role).toBe('civilian');
        expect(v.traffic?.path.length).toBeGreaterThan(0);
      }
    } finally {
      reset();
    }
  });
  it('keeps wheel and FX budgets while letting ordinary legacy cars load', () => {
    const empty = car((g) => (g.hardpoints = []));
    const result = readSubject(empty);
    if (result.kind === 'vehicle') expect(result.definition.parts.some((p) => p.role === 'wheel')).toBe(false);
    const fx = editSource(original(), (s) => {
      s.destruction = {
        rules: [],
        cues: Array.from({ length: 9 }, (_, i) => ({
          id: 'cue-' + i,
          target: 'part:frame',
          source: 'part:frame',
          action: 'sparks',
          when: 'impact',
          delay: 0,
        })),
      };
    });
    expect(parseDraft(fx).ok).toBe(false);
  });
  it('retains custom extensions while enforcing normalized attachments', () => {
    const g = design(source(original()));
    expect(() => validateGarage({ ...g, hardpoints: [mount('roof'), mount('roof')] })).toThrow();
    const extended = editSource(original(), (s) => {
      s.extra = { owner: 'art' };
      Object.assign(design(s), { nextRelease: { color: 'mint' } });
    });
    const restored = source(readAsset(writeAsset(extended)));
    expect(restored.extra).toEqual({ owner: 'art' });
    expect(restored.garage).toHaveProperty('nextRelease.color', 'mint');
  });
  it('links a delayed engine sequence to one physical impact', () => {
    const draft = editSource(original(), (s) => {
      const p = emptyPlan();
      stampHazard(p, 'Engine block', 'part:engine');
      s.destruction = p;
    });
    const r = new Replay(readSubject(draft), defaultViewState(), { aim: { ...defaultAim, side: 'east' } });
    r.until(115);
    const cues = r.run.moments.filter((m) => m.kind === 'cue');
    expect(cues).toHaveLength(3);
    expect(cues[2].frame - cues[0].frame).toBe(28);
  });
  it('resumes a 15-frame checkpoint with the same contact history and loose parts', () => {
    const r = new Replay(readSubject(original()), defaultViewState(), { aim: { ...defaultAim, side: 'east' } });
    r.until(91);
    const poses = structuredClone(r.lot.bay.vehicle!.parts),
      moments = structuredClone(r.run.moments);
    expect(r.checkpoints.restore(r, 56)).toBe(true);
    expect(r.frame).toBe(45);
    expect(r.lot.bay.vehicle).toBe(r.lot.town.vehicles[0]);
    r.until(91);
    expect(r.run.moments).toEqual(moments);
    expect(r.lot.bay.vehicle!.parts).toEqual(poses);
  });
  it('replays the same side-specific damage from a fresh take', () => {
    const s = readSubject(original()),
      view = defaultViewState();
    const run = (side: 'east' | 'west' | 'south') => {
      const r = new Replay(s, view, { aim: { ...defaultAim, side } });
      r.until(88);
      const v = r.lot.bay.vehicle!;
      if (side === 'east') {
        const lost = r.run.moments.filter((x) => x.kind === 'fall').map((x) => x.part);
        expect(lost).toContain('part:hood');
        expect(lost).not.toContain('part:rear-deck');
      }
      return v.parts.map((p) => [p.damage, p.detached, p.x, p.y]);
    };
    const first = run('east');
    expect(run('east')).toEqual(first);
    expect(run('west')).not.toEqual(first);
    expect(run('south')).not.toEqual(first);
  });
});
