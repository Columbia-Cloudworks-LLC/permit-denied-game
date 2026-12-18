import { afterEach, expect, it, vi } from 'vitest';
import { displayMode, Haptics, ScreenAwake } from './device';

afterEach(() => vi.unstubAllGlobals());

it('returns a late wake lock, reacquires on resume and releases on pause', async () => {
  const release = vi.fn(async () => {});
  const request = vi.fn(async () => ({ release }));
  vi.stubGlobal('navigator', { wakeLock: { request } });
  const awake = new ScreenAwake();
  awake.set(true);
  awake.set(true);
  awake.set(false);
  await Promise.resolve();
  expect(release).toHaveBeenCalledTimes(1);
  await Promise.resolve();
  awake.set(true);
  await Promise.resolve();
  expect(request).toHaveBeenCalledTimes(2);
  expect(request).toHaveBeenCalledWith('screen');
  awake.set(false);
  expect(release).toHaveBeenCalledTimes(2);
});

it('does not poll a denied wake lock every frame', async () => {
  const request = vi.fn().mockRejectedValue(new Error('Denied'));
  vi.stubGlobal('navigator', { wakeLock: { request } });
  const awake = new ScreenAwake();
  awake.set(true);
  await Promise.resolve();
  awake.set(true);
  expect(request).toHaveBeenCalledTimes(1);
});

it('limits repeated impacts and skips vibration while hidden', () => {
  const vibrate = vi.fn();
  let time = 0;
  vi.stubGlobal('performance', { now: () => time });
  vi.stubGlobal('navigator', { vibrate });
  vi.stubGlobal('document', { hidden: false });
  const feedback = new Haptics();
  feedback.pulse('blade');
  feedback.pulse('impact');
  time = 200;
  feedback.pulse('impact');
  time = 500;
  vi.stubGlobal('document', { hidden: true });
  feedback.pulse('impact');
  expect(vibrate.mock.calls).toEqual([[14], [32]]);
});

it('falls back to standard graphics for stale settings', () => {
  expect(displayMode('saver')).toBe('saver');
  expect(displayMode('constructor')).toBe('standard');
  expect(displayMode(null)).toBe('standard');
});
