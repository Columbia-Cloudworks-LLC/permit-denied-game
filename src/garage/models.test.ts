import '../render/installCityArt';
import '../render/farms/install';
import { expect, it } from 'vitest';
import {
  stockCopy,
  source,
  stock,
  editSource,
  readAsset,
  writeAsset,
  readSubject,
} from '../designer/documents';
import { design, enable, fleetCar } from '../designer/garageTools';
import { bindVehicles, catalogFor } from '../maps/layout';
import { createVehicle } from '../vehicle/runtime';
import { stockVehicleSource, vehicleDefinition, buildVehicle } from '../vehicle/definitions';
import { partFaces } from '../render/modularVehicle';
import { panelFaces } from './bodywork';
import { panels } from './design';

const ids = stock.filter((s) => s.group === 'vehicles' && stockVehicleSource(s.id)).map((s) => s.id);

it.each(ids)('retains the %s body in the picker, editor, reloaded map and paint tools', (id) => {
  const pristine = stockCopy(id, 'preview-' + id);
  const saved = readAsset(writeAsset(enable(stockCopy(id, 'unit-' + id))));
  const catalog = catalogFor({ ['vehicle:' + pristine.id]: pristine, ['vehicle:' + saved.id]: saved });
  const release = bindVehicles(catalog);
  try {
    const def = vehicleDefinition(saved.id),
      garage = def.garage!;
    expect(garage.model?.id).toBe(id);
    expect(def.parts.map((p) => [p.id, p.parent])).toEqual(
      vehicleDefinition(id).parts.map((p) => [p.id, p.parent]),
    );
    const surfaces = new Set<string>();
    for (const [heading, variant] of [
      [0, 0],
      [Math.PI, 0],
      [Math.PI / 4, 1],
    ]) {
      const [original, preview, clone] = [id, pristine.id, saved.id].map((k) =>
        createVehicle(k, 0, 0, heading, variant),
      );
      for (let i = 0; i < def.parts.length; i++) {
        const signature = (v: typeof clone) =>
          JSON.stringify(partFaces(v, i, false).map((f) => [f.part, f.color, f.points]));
        const before = signature(original);
        expect(signature(preview) === before, 'picker ' + def.parts[i].id).toBe(true);
        expect(signature(clone) === before, 'clone ' + def.parts[i].id).toBe(true);
        if (variant || ['wheel', 'track', 'glass'].includes(def.parts[i].role)) continue;
        for (const face of partFaces(clone, i, false))
          for (const patch of panelFaces(face, garage.model!, garage.design, true))
            if (patch.surface) {
              const { matrix: m, panel } = patch.surface;
              expect(Number.isFinite(m.a + m.b + m.c + m.d + m.tx + m.ty)).toBe(true);
              surfaces.add(panel);
            }
      }
    }
    expect([...surfaces].sort()).toEqual([...panels].sort());
    const edited = editSource(saved, (s) => {
      const g = design(s);
      g.morphs.bodyWidth = 1.06;
      g.morphs.windshieldRake = 1.1;
      g.panels.roof = { color: '#009f87', finish: 'gloss' };
      g.unit = '72';
    });
    const reread = readSubject(readAsset(writeAsset(edited)));
    if (reread.kind !== 'vehicle') throw Error('expected vehicle');
    const ref = structuredClone(reread).definition.garage!;
    expect(ref.design.morphs.windshieldRake).toBe(1.1);
    expect(ref.model?.id).toBe(id);
    expect(ref.model?.width).toBeCloseTo(vehicleDefinition(id).width * 1.06);
    expect(ref.design.panels.roof.color).toBe('#009f87');
    expect(source(fleetCar(id, ref.design, '38')).modelId).toBe(id);
  } finally {
    release();
  }
});

it.each(ids)('resolves %s on older renamed files with or without workshop data', (id) => {
  const file = { ...stockVehicleSource(id)!, id: 'untagged-' + id };
  delete file.modelId;
  expect(buildVehicle(file).modelId).toBe(id);
  const copy = editSource(enable(stockCopy(id, 'legacy-' + id)), (s) => {
    delete s.modelId;
    design(s).panels.body.color = '#733550';
  });
  const reopened = readSubject(readAsset(writeAsset(copy)));
  if (reopened.kind !== 'vehicle') throw Error(id);
  const a = reopened.definition.garage!;
  expect(a.model.id).toBe(id);
  expect(a.design.panels.body.color).toBe('#733550');
});

it('preserves old untagged garage files and rejects incompatible tagged models', () => {
  const car = enable(stockCopy('car', 'unit-1'));
  const old = editSource(car, (s) => delete s.modelId);
  const subject = readSubject(readAsset(writeAsset(old)));
  if (subject.kind !== 'vehicle') throw Error('expected vehicle');
  expect(subject.definition.garage?.model?.id).toBe('car');
  expect(subject.definition.parts.map((p) => p.id)).toEqual(vehicleDefinition('car').parts.map((p) => p.id));
  for (const modelId of ['state-ferry', 'unknown'])
    expect(() => readSubject(editSource(car, (s) => (s.modelId = modelId)))).toThrow(
      /incompatible vehicle model/,
    );
});

it('can display a commercial chassis with the axles removed', () => {
  const draft = editSource(enable(stockCopy('guard-humvee', 'stripped-unit')), (s) => {
    design(s).hardpoints = [];
  });
  const release = bindVehicles(catalogFor({ ['vehicle:' + draft.id]: draft }));
  try {
    const v = createVehicle(draft.id, 0, 0, 0);
    expect(vehicleDefinition(draft.id).parts.some((p) => p.role === 'wheel')).toBe(false);
    expect(partFaces(v, 0, false).length).toBeGreaterThan(0);
  } finally {
    release();
  }
});
