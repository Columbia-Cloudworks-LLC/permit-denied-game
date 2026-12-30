import { expect, it } from 'vitest';
import { explode, Plume, type Patch, FULL_PATCHES, REDUCED_PATCHES, RICH_BLASTS, SOURCE_LIMIT, victoryBlastBudget } from './blast';

function at(mode: Plume, age: number, seed = 9.21, lean = 0, reduced = false) {
  const parts: Parameters<Patch>[] = [];
  explode(mode, age, lean, seed, reduced, (...args) => parts.push(args));
  return parts;
}

const modes = [Plume.Flash, Plume.Tank, Plume.Motor, Plume.Powder, Plume.Meteor];
const clouds = (mode: Plume, t: number, seed?: number, lean?: number) =>
  at(mode, t, seed, lean).filter(([kind]) => kind === Plume.Billow || kind === Plume.Chaff);

it('reproduces the same blast after seeking, with different trajectories at a second site', () => {
  const first = at(Plume.Tank, 0.21);
  const other = at(Plume.Tank, 0.21, 17.4);
  at(Plume.Meteor, 1.75);
  expect(at(Plume.Tank, 0.21)).toEqual(first);
  expect(other.map((p) => p.slice(1, 4))).not.toEqual(first.map((p) => p.slice(1, 4)));
  const left = clouds(Plume.Flash, 0.35, 4, -0.32);
  const right = clouds(Plume.Flash, 0.35, 4, 0.32);
  expect(left.every(([, x], i) => x < right[i]![1])).toBe(true);
});

it('launches ejecta beyond the hot core and keeps the faster dust front close to the ground', () => {
  const parts = at(Plume.Flash, 0.24);
  const jets = parts.filter(([mode]) => mode === Plume.Jet);
  const dust = parts.filter(([mode]) => mode === Plume.Skirt);
  const core = clouds(Plume.Flash, 0.24)[0]!;
  expect(jets.some(([, x, y, r]) => Math.hypot(x, y) + r > Math.hypot(core[1], core[2]) + core[3])).toBe(true);
  expect(dust.some(([, x]) => Math.abs(x) > core[3])).toBe(true);
  expect(dust.every(([, , y]) => Math.abs(y) < 0.4)).toBe(true);
  const late = at(Plume.Flash, 1.24);
  expect(late.length).toBeGreaterThan(0);
  expect(late.every(([mode, , , , heat]) => mode === Plume.Billow && heat === 0)).toBe(true);
  expect(late[0]![2]).toBeGreaterThan(core[2]);
});

it('gives grain dust a broad short flash and vents an engine upwards without a ground sheet', () => {
  const powder = clouds(Plume.Powder, 0.53);
  const oil = clouds(Plume.Tank, 0.53);
  const motor = clouds(Plume.Motor, 0.53);
  expect(powder.every(([kind]) => kind === Plume.Chaff)).toBe(true);
  expect(powder[0]![4]).toBeLessThan(oil[0]![4]);
  expect(powder[0]![2]).toBeLessThan(motor[0]![2]);
  expect(at(Plume.Motor, 0.17).some(([kind]) => kind === Plume.Skirt)).toBe(false);
});

it('bounds the instance count at both detail levels and retires every patch', () => {
  for (const mode of modes) {
    expect(at(mode, 0)).toEqual([]);
    expect(at(mode, 2.4)).toEqual([]);
    for (const reduced of [true, false]) {
      for (let i = 0; i < 62; i++) {
        const parts = at(mode, (i % 21) * 0.04 + 0.015, i * 0.712, -0.25, reduced);
        expect(parts.length).toBeLessThanOrEqual(reduced ? REDUCED_PATCHES : FULL_PATCHES);
        expect(parts.every((p) => p.every(Number.isFinite) && p[3] > 0 && p[5] >= 0 && p[5] <= 1)).toBe(true);
      }
    }
  }
});

it('keeps overlapping victory plumes intact within the existing mesh', () => {
  const capacity = RICH_BLASTS * FULL_PATCHES + (SOURCE_LIMIT - RICH_BLASTS) * REDUCED_PATCHES;
  expect(victoryBlastBudget(7)).toBeGreaterThanOrEqual(7);
  for (let count = 1; count <= SOURCE_LIMIT; count++) {
    const rich = Math.min(count, victoryBlastBudget(count));
    expect(rich * FULL_PATCHES + (count - rich) * REDUCED_PATCHES).toBeLessThanOrEqual(capacity);
  }
});
