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
import { bindVehicles, catalogFor, stamp } from '../maps/layout';
import { blank, readMap, writeMap } from '../maps/document';
import { compileMap } from '../maps/compile';
import { createVehicle } from '../vehicle/runtime';
import { vehicleDefinition } from '../vehicle/definitions';
import { partFaces } from '../render/modularVehicle';
import { panelFaces } from './bodywork';
import { layer, panels, colorHex, mount, put } from './design';
import { detailColors } from './specialAssembly';
import { specialModels, factoryPaint } from './specialModels';

const versions = [...specialModels].flatMap(([id, m]) =>
  (m.styles ?? ['Standard']).map((_, style) => [id, style] as const),
);

it('includes every specialty vehicle exactly once with a distinct package id', () => {
  expect(specialModels.size).toBe(35);
  for (const id of specialModels.keys()) {
    const templates = stock.filter((s) => s.id === id);
    expect(templates).toHaveLength(1);
    expect(templates[0].group).toBe('vehicles');
  }
});

it.each(versions)(
  'saves %s configuration %i through the editor, portable file and map catalog',
  (id, style) => {
    const spec = specialModels.get(id)!;
    const template = stockCopy(id, 'test-' + id);
    const [detail] = detailColors(spec, style);
    expect(detail).toBeTruthy();
    const ink = 'ink-' + detail.slice(1);
    const edit = editSource(enable(template), (s) => {
      const g = design(s);
      g.style = style;
      g.morphs.bodyWidth = 1.04;
      g.morphs.windshieldRake = 1.12;
      g.panels.body.color = '#44ddac';
      g.panels[ink] = { color: '#f940a3', finish: 'gloss' };
      put(g, mount('roof', 'single-beacon'));
      g.sectors.rear.softness = 'stiff';
      g.layers.push(layer('text', 'right', 'number', { text: '23' }));
      g.unit = '23';
    });
    expect(source(template).garage).toBeUndefined();
    const saved = readAsset(writeAsset(edit));
    const replay = structuredClone(readSubject(saved));
    if (replay.kind !== 'vehicle') throw Error('Expected a vehicle for Wreck');
    expect(replay.definition.garage?.design.morphs.windshieldRake).toBe(1.12);
    const doc = blank(32);
    const key = 'vehicle:' + saved.id;
    doc.assets = { [key]: saved };
    doc.objects.test = stamp(catalogFor(doc.assets).get(key)!, { x: 26, y: 25 }, 1);
    const loaded = readMap(writeMap(doc));
    const catalog = catalogFor(loaded.assets);
    const release = bindVehicles(catalog);
    try {
      const scene = compileMap(loaded, catalog, true);
      expect(scene.missing.size).toBe(0);
      const vehicle = scene.town.vehicles.find((v) => v.definitionId === saved.id)!;
      expect(vehicle.custom).toBeTruthy();
      const d = vehicleDefinition(vehicle.definitionId);
      const a = d.garage!;
      expect(a.model?.id).toBe(id);
      expect(a.design.style).toBe(style);
      expect(a.design.panels[ink].color).toBe('#f940a3');
      expect(a.design.panels.body.color).toBe('#44ddac');
      expect(a.design.morphs.bodyWidth).toBe(1.04);
      expect(a.design.layers[0].text).toBe('23');
      expect(d.parts.some((p) => p.id === 'mount-roof')).toBe(true);
      expect(a.design.sectors.rear.softness).toBe('stiff');
      expect(source(fleetCar(id, a.design, '24', id)).garage).toMatchObject({ style, unit: '24' });
      const areas = new Set<string>();
      let painted = false;
      let detailed = false;
      for (const heading of [0, Math.PI, Math.PI * 0.5, -Math.PI * 0.5]) {
        const v = createVehicle(saved.id, 0, 0, heading, 0);
        const render = () => d.parts.flatMap((_, i) => partFaces(v, i, false));
        const faces = render();
        expect(faces.length).toBeGreaterThan(1);
        expect(faces.every((f) => f.points.every((p) => Number.isFinite(p.x + p.y + p.z)))).toBe(true);
        if (!painted) {
          a.design.panels.body.color = colorHex(factoryPaint(spec, style));
          painted = render().some((f, i) => f.color !== faces[i].color);
          a.design.panels.body.color = '#44ddac';
        }
        if (!detailed) {
          a.design.panels[ink].color = detail;
          detailed = render().some((f, i) => f.color !== faces[i].color);
          a.design.panels[ink].color = '#f940a3';
        }
        for (const face of faces) {
          if (face.part.startsWith('wheel-')) continue;
          for (const patch of panelFaces(face, a.model!, a.design, true)) {
            if (patch.surface) areas.add(patch.surface.panel);
          }
        }
      }
      expect(painted, 'body color').toBe(true);
      expect(detailed, 'detail color').toBe(true);
      expect([...areas].sort()).toEqual([...panels].sort());
      if (id === 'fire-engine' || id === 'kart') {
        expect(d.parts.filter((p) => p.role === 'wheel').length).toBeGreaterThanOrEqual(4);
      }
    } finally {
      release();
    }
  },
);

it('keeps the kit separate from the chassis and drops incompatible versions on fleet copies', () => {
  const kart = enable(stockCopy('kart', 'no-11'));
  const kit = design(source(kart));
  kit.style = 1;
  kit.panels['ink-1649a3'] = { color: '#ff2255', finish: 'gloss' };
  const other = readSubject(fleetCar('austin-scooter', kit, '12', 'kart'));
  if (other.kind !== 'vehicle') throw Error('expected vehicle');
  const applied = other.definition.garage!.design;
  expect(applied.style).toBeUndefined();
  expect(applied.panels['ink-1649a3']).toBeUndefined();
  expect(kit.style).toBe(1);
});

it('rejects unknown models and configurations without falling back to another body', () => {
  const draft = enable(stockCopy('kart', 'bad-kart'));
  expect(() => readSubject(editSource(draft, (s) => delete s.modelId))).toThrow(/missing vehicle model/);
  expect(() => readSubject(editSource(draft, (s) => (s.modelId = 'fire-engine')))).toThrow(
    /incompatible vehicle model/,
  );
  expect(() => readSubject(editSource(draft, (s) => (design(s).style = 2)))).toThrow(/version/);
});
