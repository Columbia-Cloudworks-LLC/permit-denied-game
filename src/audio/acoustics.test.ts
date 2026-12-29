import { describe, expect, it } from 'vitest';
import type { Building, WorldEvent } from '../structure/types';
import { createDozer } from '../vehicle/dozer';
import { blocks, drive, groupEvents, listener, middle, space } from './acoustics';
import { defaults, priming, settings } from './mix';
import { cues } from './cues';

describe('audio perspective', () => {
  const ear = { x: 0, y: 0 },
    east = { x: 20, y: 0 };
  const shell = { x: 7, y: -3, w: 4, d: 4, cellSize: 2 } as Building;
  it('respects the isometric screen axis and camera zoom', () => {
    expect(space(ear, east, 1, []).pan).toBeCloseTo(-space(ear, { x: 0, y: 20 }, 1, []).pan);
    expect(space(ear, east, 1, []).level).toBeLessThan(space(ear, east, 0.3, []).level);
    const camera = { camX: 22, camY: 11, zoom: 1.5, preset: 'default' };
    const d = createDozer(4, 7, 0);
    expect(listener(d, camera)).toEqual({ x: 4, y: 7 });
    expect(listener(d, { ...camera, zoom: 0.25 }).y).toBeLessThan(7);
  });
  it('muffles only through a standing building, using metres for non-unit cell sizes', () => {
    expect(middle(shell)).toEqual({ x: 11, y: 1 });
    expect(blocks(ear, east, shell)).toBe(true);
    expect(blocks(east, ear, shell)).toBe(true);
    expect(blocks(ear, middle(shell), shell)).toBe(false);
    expect(blocks(ear, east, { ...shell, fullyDown: true })).toBe(false);
    expect(space(ear, east, 1, [shell]).cutoff).toBeLessThan(space(ear, east, 1, []).cutoff);
  });
  it('makes stationary track slip and load audible without changing the driver', () => {
    const d = createDozer(0, 0, 0);
    d.throttle = 1;
    const snapshot = { ...d };
    const light = drive(d, 0, 1),
      stuck = drive(d, 3, 1);
    expect(stuck.pull).toBeGreaterThan(light.pull);
    expect(stuck.rpm).toBeLessThan(light.rpm);
    expect(stuck.tracks).toBeGreaterThan(0);
    expect(d).toEqual(snapshot);
  });
  it('reduces a cascade by family and keeps the nearest hard contact', () => {
    const far: WorldEvent = { kind: 'collapse', x: 32, y: 32, z: 2, material: 'brick', mag: 3 };
    const near = { ...far, x: 2, y: 2, mag: 1.6 };
    const batch = groupEvents([...Array(200).fill(far), near, { ...near, kind: 'fireball' }], ear);
    expect(batch.size).toBe(2);
    expect(batch.get('collapse')).toMatchObject({ event: near, count: 201 });
  });
});

it('enables dispatch by default and preserves saved levels and opt-outs', () => {
  expect(settings({})).toMatchObject({ dispatch: true, voice: 86 });
  expect(settings({ voice: 42 })).toMatchObject({ dispatch: true, voice: 42 });
  expect(settings({ voice: 0 })).toMatchObject({ dispatch: false, voice: 0 });
  expect(settings({ dispatch: false, voice: 42 })).toMatchObject({ dispatch: false, voice: 42 });
  expect(settings({ dispatch: 'no', voice: NaN })).toEqual(defaults);
});

it('validates saved channels and clamps corrupt values', () => {
  expect(settings(null)).toEqual(defaults);
  expect(settings({ machine: 210, world: -1, small: 'yes', wreck: NaN })).toEqual({
    ...defaults,
    machine: 100,
    world: 0,
  });
});

it('locates the timing reference without exposing it in any sample', () => {
  const data = new Float32Array(1600);
  data[710] = 0.43;
  const source = { sampleRate: 10000, getChannelData: () => data } as unknown as AudioBuffer;
  expect(priming(source)).toBeCloseTo(0.021);
  data.fill(0);
  expect(() => priming(source)).toThrow();
  const end = new Map<string, number>();
  for (const [bank, start, duration] of Object.values(cues)) {
    expect(start).toBeGreaterThan(end.get(bank) ?? 0.15);
    expect(duration).toBeGreaterThan(0.04);
    end.set(bank, start + duration);
  }
});
