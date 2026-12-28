import '../render/installCityArt';
import '../render/farms/install';
import type { Graphics } from 'pixi.js';
import { expect, it } from 'vitest';
import {
  editSource,
  newProp,
  props,
  readAsset,
  readSubject,
  stock,
  stockCopy,
  writeAsset,
} from '../designer/documents';
import { design, enable } from '../designer/garageTools';
import { canonicalFiles } from '../designer/package';
import { compileMap } from '../maps/compile';
import { blank, readMap, writeMap } from '../maps/document';
import { bindVehicles, catalogFor, stamp } from '../maps/layout';
import { drawCatalogProp } from '../render/assets';
import { partFaces } from '../render/modularVehicle';
import { drawModel, Model } from '../render/scenery/model';
import { bayVehicle } from '../render/scenery/service';
import { createBuildingFromArchetype } from '../structure/building';
import type { VehicleFace } from '../render/vehiclePainter';
import type { Prop } from '../structure/types';
import { buildVehicle } from '../vehicle/definitions';
import { createVehicle } from '../vehicle/runtime';
import { getAsset } from '../world/catalog';
import { colorHex, mount, put } from './design';
import { factoryPaint, specialModels } from './specialModels';

const templates = stock.filter((s) => s.group === 'vehicles').map((s) => s.id);
it.each(templates)(
  'loads the author export of %s with the same model, paint and equipment as the editor',
  (id) => {
    const draft = editSource(enable(stockCopy(id, 'installed-' + id)), (s) => {
      const g = design(s);
      g.panels.body.color = '#e95036';
      g.morphs.bodyWidth = 1.04;
      put(g, mount('roof', 'single-beacon'));
    });
    const editor = readSubject(readAsset(writeAsset(draft)));
    if (editor.kind !== 'vehicle') throw Error(id);
    const file = JSON.parse(canonicalFiles(draft)[0].text);
    const installed = buildVehicle(file);
    expect(installed.garage!.model.id).toBe(id);
    expect(installed.garage!.design.panels.body.color).toBe('#e95036');
    expect(installed).toEqual(editor.definition);
  },
);

const scenery = [
  'bicycle',
  'wheelbarrow',
  'boat-trailer',
  'kayak-rack',
  'outrigger-canoe',
  'fuel-bowser',
  'pier-crane',
  'water-trailer',
  'farm-implement',
  'parked-school-bus',
];
function capture(draw: (g: Graphics) => void) {
  const calls: unknown[][] = [];
  const record = (...args: unknown[]) => calls.push(args);
  draw({ overviewFaces: { quad: record, polygon: record } } as unknown as Graphics);
  return calls;
}

const painted = (p: Prop) => capture((g) => drawCatalogProp(g, p));
it.each(scenery)('renders a saved %s prop with the live model after reloading its map', (id) => {
  expect(props.some((a) => a.id === id)).toBe(false);
  const original = getAsset(id);
  expect(original.boxes).toHaveLength(0);
  const draft = newProp(id, 'old-' + id);
  const map = blank(32);
  const key = 'prop:' + draft.id;
  const load = (copy: typeof draft) => {
    map.assets = { [key]: copy };
    map.objects.test = stamp(catalogFor(map.assets).get(key)!, { x: 26, y: 25 }, 1);
    const world = compileMap(readMap(writeMap(map)));
    return world.town.props.find((p) => p.assetId === draft.id)!;
  };
  const p = load(draft);
  const faces = painted(p);
  expect(faces.length).toBeGreaterThan(50);
  expect(faces).toEqual(painted({ ...p, assetId: id }));
  const spec = specialModels.get(id);
  if (spec) {
    const expected = capture((g) =>
      drawModel(g, 'test-' + id, p.x + p.w / 2, p.y + p.d / 2, p.elev, (m) => spec.build(m, p.variant), {
        angle: p.heading,
      }),
    );
    expect(expected.length).toBe(faces.length);
    expect(faces).toEqual(expected);
  }
  const changed = load(
    editSource(draft, (s) =>
      Object.assign(s, { turn: 1, width: original.footprint.w * 1.5, color: 0xe95036, cash: 42 }),
    ),
  );
  const def = getAsset(changed.assetId);
  expect(def.vehicleArt).toMatchObject({ base: id, turn: 1, color: 0xe95036 });
  expect(def.footprint.d).toBeCloseTo(original.footprint.w * 1.5);
  expect(def.cash).toBe(42);
  expect(def.destruction).toBe(original.destruction);
  expect(painted(changed).length).toBeGreaterThan(50);
  expect(painted(changed)).not.toEqual(faces);
});

it.each([
  ['fire-station', 'fire-engine', 'machine', ['engine-0', 'engine-1', 'engine-2']],
  ['mini-golf-karts', 'kart', 'kart', ['kart-3', 'kart-4']],
] as const)('matches every %s fixture to its picker configuration', (building, id, kind, placements) => {
  const site = createBuildingFromArchetype(building, 'bay', 0, 0);
  const spec = specialModels.get(id)!;
  const fire = id === 'fire-engine';
  const fixtures = site.fixtures.filter((f) => f.kind === kind);
  expect(fixtures.length).toBe(placements.length);
  placements.forEach((name, i) => {
    const f = fixtures.find((f) => f.placementId === name)!;
    const actual = capture((g) => bayVehicle(g, f, 0, 1, fire));
    const expected = capture((g) =>
      drawModel(g, 'check-' + name, f.x + f.w / 2, f.y + f.d / 2, 0, (m) => spec.build(m, i), {
        angle: f.heading + Math.PI / 2,
        sx: f.d / (fire ? 4.071 : 2.5),
        sy: f.w / (fire ? 2.185 : 1.4),
        sz: spec.heightScale ?? 1,
      }),
    );
    expect(actual.length).toBeGreaterThan(50);
    expect(actual.length).toEqual(expected.length);
    expect(actual).toEqual(expected);
  });
});

// Scenery is placed around its own pivot. The workshop centers its collision
// bounds on the origin. Compare visible geometry after only a translation.
function signature(faces: VehicleFace[]) {
  const min = [Infinity, Infinity, Infinity];
  for (const f of faces)
    for (const { x, y, z } of f.points) {
      min[0] = Math.min(min[0], x);
      min[1] = Math.min(min[1], y);
      min[2] = Math.min(min[2], z);
    }
  const result = faces.map((f) => [
    f.color,
    f.points.length,
    ...f.points.flatMap(({ x, y, z }) => [x - min[0], y - min[1], z - min[2]]),
  ]);
  // Vertices arrive in part order in the workshop. Sort the faces without
  // treating floating point noise from the pivot change as a new vertex.
  return result.sort((a, b) => {
    for (let i = 0; i < a.length; i++) if (Math.abs(a[i] - b[i]) > 1e-9) return a[i] - b[i];
    return 0;
  });
}

const styles = [...specialModels].flatMap(([id, m]) =>
  (m.styles ?? ['Standard']).map((_, i) => [id, i] as const),
);
it.each(styles)('matches the live surfaces of %s configuration %i in the workshop', (id, style) => {
  const spec = specialModels.get(id)!;
  const draft = editSource(enable(stockCopy(id, 'render-' + id)), (s) => {
    const g = design(s);
    g.style = style;
    g.panels.body.color = colorHex(factoryPaint(spec, style));
  });
  const release = bindVehicles(catalogFor({ ['vehicle:' + draft.id]: draft }));
  try {
    for (const angle of [0.317, 3.87]) {
      const k = spec.scale ?? 1;
      const m = new Model(angle, k, k, k * (spec.heightScale ?? 1));
      spec.build(m, style);
      const v = createVehicle(draft.id, 0, 0, angle);
      const actual = signature(v.parts.flatMap((_, i) => partFaces(v, i, false)));
      const expected = signature(m.faces);
      expect(actual.length).toBe(expected.length);
      for (const [i, face] of expected.entries()) {
        const other = actual[i];
        if (other.length !== face.length || face.some((x, j) => Math.abs(x - other[j]) > 1e-9))
          throw Error(
            'Geometry or paint differs at heading ' +
              angle +
              ' on face ' +
              i +
              ' (' +
              face +
              ' vs ' +
              other +
              ')',
          );
      }
    }
  } finally {
    release();
  }
});
