import './installCityArt';
import './farms/install';
import { expect, it } from 'vitest';
import { VEHICLES, vehicleDefinition } from '../vehicle/definitions';
import { createVehicle, displayVehicle, hitVehicle, stepVehicle } from '../vehicle/runtime';
import { vehicleFaces } from './modularVehicle';

it.each(VEHICLES.map((d) => [d.id]))(
  'keeps both %s finishes inside the face budget and leaves simulation state alone',
  (id) => {
    const colors = ([0, 1] as const).map((i) => {
      const model = createVehicle(id, 0, 0, 0, i);
      const original = JSON.stringify(model);
      const faces = vehicleFaces(model);
      expect(faces.length).toBeLessThan(1500);
      expect(JSON.stringify(model)).toBe(original);
      return faces.map((f) => f.color);
    });
    expect(colors[0]).not.toEqual(colors[1]);
    const v = createVehicle(id, 0, 0, Math.PI);
    hitVehicle(v, [{ x: 0, y: 0.55, z: 0.75, nx: 0, ny: -1, nz: 0.05, impulse: 37, source: 'dozer' }]);
    for (let i = 0; i < 18; i++) stepVehicle(v, 1 / 60);
    const state = JSON.stringify(v);
    const all = vehicleFaces(v, [undefined, ...v.parts.map((_, i) => i)]);
    expect(all.length).toBeGreaterThan(0);
    expect(all.every((f) => f.points.every((p) => Number.isFinite(p.x + p.y + p.z) && p.z >= -1e-6))).toBe(
      true,
    );
    expect(JSON.stringify(v)).toBe(state);
  },
);

it.each([
  ['dot-dump-truck', 'cargo'],
  ['guard-troop-truck', 'cargo'],
  ['forklift', 'mast'],
  ['tractor-trailer', 'trailer'],
  ['tank-car', 'tank'],
  ['state-ferry', 'funnel'],
])('moves the %s artwork with its detached %s', (id, part) => {
  const v = createVehicle(id, 0, 0, 0);
  const i = vehicleDefinition(id).parts.findIndex((p) => p.id === part);
  const piece = v.parts[i];
  piece.detached = true;
  piece.z = 1;
  expect(vehicleFaces(v).some((f) => f.part === part)).toBe(false);
  const center = () => {
    const xs = vehicleFaces(v, i)
      .filter((f) => f.part === part)
      .flatMap((f) => f.points.map((p) => p.x));
    expect(xs.length).toBeGreaterThan(8);
    return (Math.min(...xs) + Math.max(...xs)) / 2;
  };
  const x = center();
  piece.x += 4;
  expect(center()).toBeCloseTo(x + 4, 5);
});

it('keeps display art out of traffic and residential numbering', () => {
  const a = createVehicle('car', 0, 0, 0);
  for (const id of ['monorail-car', 'bus', 'car', 'pickup', 'hatchback']) {
    const display = displayVehicle(id, 0);
    expect(display.id).toBe(0);
    expect(vehicleFaces(display).length).toBeGreaterThan(20);
  }
  expect(createVehicle('car', 0, 0, 0).id).toBe(a.id + 1);
});
