import { afterEach, expect, it, vi } from 'vitest';

afterEach(() => { vi.unstubAllGlobals(); vi.resetModules(); });

it('retains historical bookmarks, keeps favorites independent of visits and reloads the journal', async () => {
  const data = new Map([['permit-denied.stops.v1', JSON.stringify([{ id:'gn-4887398', name:'Chicago', regionId:'US-IL', index:6 }])]]);
  vi.stubGlobal('localStorage', { getItem:(k:string) => data.get(k), setItem:(k:string, v:string) => data.set(k,v) });
  const book = await import('./journal');
  book.toggleFavorite('gn-4883817');
  book.logVisit('gn-4898015');
  expect(book.journal().visits.has('gn-4883817')).toBe(false);
  vi.resetModules();
  const fresh = await import('./journal');
  expect([...fresh.journal().visits]).toEqual(['gn-4887398','gn-4898015']);
  expect(fresh.journal().favorites.has('gn-4883817')).toBe(true);
  expect(fresh.toggleFavorite('gn-4883817')).toBe(false);
  fresh.clearJournal();
  expect(fresh.journal().visits.size).toBe(0);
});

it('keeps favorites available when site storage is disabled', async () => {
  vi.stubGlobal('localStorage', { getItem() { throw Error(); }, setItem() { throw Error(); } });
  const book = await import('./journal');
  book.toggleFavorite('gn-4887398');
  expect(book.journal().favorites.has('gn-4887398')).toBe(true);
});

it('preserves the unread journal when a storage read recovers', async () => {
  let blocked = true;
  let saved = JSON.stringify({ favorites: ['gn-4883817'] });
  vi.stubGlobal('localStorage', {
    getItem(key: string) {
      if (blocked) throw Error();
      return key.includes('journal') ? saved : null;
    },
    setItem(_key: string, value: string) { saved = value; },
  });
  const book = await import('./journal');
  book.toggleFavorite('gn-4887398');
  expect(JSON.parse(saved).favorites).toEqual(['gn-4883817']);
  blocked = false;
  book.logVisit('gn-4898015');
  expect(JSON.parse(saved).favorites.sort()).toEqual(['gn-4883817','gn-4887398']);
});

it('persists favorites and visits after a malformed journal is read', async () => {
  const data = new Map([['permit-denied.journal.v1', '{']]);
  vi.stubGlobal('localStorage', {
    getItem: (key: string) => data.get(key) ?? null,
    setItem: (key: string, value: string) => data.set(key, value),
  });
  const book = await import('./journal');
  book.toggleFavorite('gn-4883817');
  book.logVisit('gn-4898015');
  vi.resetModules();
  const restored = (await import('./journal')).journal();
  expect(restored.favorites.has('gn-4883817')).toBe(true);
  expect(restored.visits.has('gn-4898015')).toBe(true);
});
