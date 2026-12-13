import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

it('merges visits after a blocked read without overwriting earlier stops', async () => {
  const visit = (id: number) => ({ id: 'gn-' + id, name: 'Test', index: 1, regionId: 'US-IL' });
  let saved = JSON.stringify([visit(1)]);
  let blocked = true;
  vi.stubGlobal('localStorage', {
    getItem() { if (blocked) throw Error(); return saved; },
    setItem(_key: string, next: string) { saved = next; },
  });
  const { rememberStop, stops } = await import('./lastStop');
  rememberStop(visit(2));
  expect(stops()).toEqual([visit(2)]);
  expect(JSON.parse(saved)).toEqual([visit(1)]);
  blocked = false;
  rememberStop(visit(3));
  expect(JSON.parse(saved)).toEqual([visit(3), visit(2), visit(1)]);
  for (let i = 4; i <= 12; ++i) rememberStop(visit(i));
  expect(stops()).toHaveLength(8);
  rememberStop();
  expect(JSON.parse(saved)).toEqual([]);
});

it('replaces a malformed bookmark record on the next real visit', async () => {
  let saved = '{';
  vi.stubGlobal('localStorage', {
    getItem: () => saved,
    setItem(_key: string, next: string) { saved = next; },
  });
  const visit = { id: 'gn-4887398', name: 'Chicago', regionId: 'US-IL', index: 6 };
  (await import('./lastStop')).rememberStop(visit);
  vi.resetModules();
  expect((await import('./lastStop')).lastStop()).toEqual(visit);
});
