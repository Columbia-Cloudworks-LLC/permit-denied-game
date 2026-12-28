import { expect, it, vi } from 'vitest';
import { playerPaint, readPaint, savePaint, type PlayerPaint } from './playerPaint';
import { createDozer } from './dozer';
import { lookKey } from '../render/vehicles';

it('keeps player finishes separate from progress and other liveries, and invalidates the draw cache', () => {
  const yellow = 'livery:county-yellow',
    chrome = 'livery:chrome';
  const data = new Map([['permit_denied_profile_v1', 'untouched']]);
  vi.stubGlobal('localStorage', {
    getItem: (k: string) => data.get(k) ?? null,
    setItem: (k: string, v: string) => data.set(k, v),
    removeItem: (k: string) => data.delete(k),
  });
  try {
    const d = createDozer(0, 0, 0),
      paint: PlayerPaint = { body: 0, roof: 0xffcc33, blade: 0x345678, accent: 0xffffff, pattern: 'Checker' };
    d.look = { livery: yellow, wear: 0 };
    const factory = lookKey(d);
    savePaint(yellow, paint);
    d.look.paint = playerPaint(yellow);
    expect(d.look.paint).toEqual(paint);
    expect(lookKey(d)).not.toBe(factory);
    expect(playerPaint(chrome)).toBeUndefined();
    savePaint(yellow);
    d.look.paint = playerPaint(yellow);
    expect(lookKey(d)).toBe(factory);
    expect([...data]).toEqual([['permit_denied_profile_v1', 'untouched']]);
    for (const raw of [
      '{',
      null,
      '{}',
      JSON.stringify({ ...paint, roof: -1 }),
      JSON.stringify({ ...paint, pattern: '??' }),
    ])
      expect(readPaint(raw)).toBeUndefined();
  } finally {
    vi.unstubAllGlobals();
  }
});
