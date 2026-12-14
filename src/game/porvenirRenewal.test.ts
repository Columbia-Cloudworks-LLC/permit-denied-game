import { describe, expect, it, vi } from 'vitest';
import { RENEWAL_KEY, RenewalBook, renewalLevel, renewalTotal } from './renewal';
import { worksStories } from './porvenirWorks';

function memory(raw: string | null = null) {
  return {
    raw, readable: true, writable: true, writes: 0,
    getItem(key: string) {
      if (key !== RENEWAL_KEY || !this.readable) throw Error('blocked');
      return this.raw;
    },
    setItem(key: string, value: string) {
      if (key !== RENEWAL_KEY || !this.writable) throw Error('quota');
      this.writes++;
      this.raw = value;
    },
  };
}

describe('Villa Porvenir reconstruction', () => {
  it('coalesces hits, promotes minor damage, and settles the envelope exactly once on reload', () => {
    vi.useFakeTimers();
    try {
      const store = memory(), page = new RenewalBook(() => store);
      const home = page.arrive(true);
      const baseline = store.writes;
      for (let i = 0; i < 400; i++) page.record(home, 'vp.rafa', i === 200);
      page.record(home, 'vp.marisol', false);
      page.record(home, 'campaign', true);
      expect(store.writes).toBe(baseline);
      expect(home.lots).toEqual({});
      vi.advanceTimersByTime(380);
      expect(store.writes).toBe(baseline + 1);
      const reloaded = new RenewalBook(() => store);
      const work = reloaded.arrive(false);
      expect(work.lots).toEqual({
        'vp.rafa': { count: 1, major: true, phase: 'work' },
        'vp.marisol': { count: 1, major: false, phase: 'open' },
      });
      expect(reloaded.arrive(false)).toEqual(work);
      expect(reloaded.arrive(true).lots['vp.rafa'].phase).toBe('open');
      expect(reloaded.arrive(true).lots['vp.rafa'].phase).toBe('ready');
      expect(reloaded.arrive(false).openings).toBe(2);
    } finally { vi.useRealTimers(); }
  });

  it('can rebuild the rebuilding company and its replacement, with bounded work and no restore farming', () => {
    const store = memory(), page = new RenewalBook(() => store);
    const home = page.arrive(true);
    page.record(home, 'vp.department', true);
    const site = page.arrive(true);
    expect(worksStories(site).flat().join(' ')).toContain('rebuild itself');
    page.record(site, 'vp.department', true);
    const open = page.restore(site);
    expect(open.lots['vp.department']).toMatchObject({ count: 2, phase: 'open' });
    page.record(open, 'vp.department', true);
    const restored = page.restore(open);
    expect(restored.majorProjects).toBe(2);
    expect(restored.visits).toBe(site.visits);
    expect(restored.openings).toBe(1);
    expect(page.arrive(true).lots['vp.department'].phase).toBe('ready');
    for (let i = 0; i < 4; i++) page.arrive(true);
    expect(worksStories(page.arrive(false))[0][1]).toContain('slowdown');
  });

  it('stores a permanent key before presentation and rejects a duplicate or replay ceremony', () => {
    const store = memory(), page = new RenewalBook(() => store);
    const home = page.arrive(true);
    for (let i = 0; i < 28; i++) page.record(home, 'vp.lot-' + i, true);
    page.flush();
    const first = page.arrive(true);
    expect(first).toMatchObject({ key: true, ceremony: true, level: 5, majorProjects: 28, peak: 28 });
    expect(Object.values(first.lots).filter(l => l.phase === 'work')).toHaveLength(12);
    const restarted = new RenewalBook(() => store);
    const next = restarted.arrive(false);
    expect(restarted.accept(structuredClone(next))).toBe(false);
    expect(restarted.accept(next)).toBe(true);
    expect(restarted.accept(next)).toBe(false);
    restarted.record(next, 'vp.key', true);
    restarted.record(next, 'vp.archive', true);
    const hall = restarted.restore(next);
    expect(hall.key).toBe(true);
    expect(renewalTotal(hall)).toBe(30);
    expect(new RenewalBook(() => store).arrive(true)).toMatchObject({ key: true, ceremony: false });
    restarted.reset();
    expect(new RenewalBook(() => store).arrive(false)).toMatchObject({ key: false, level: 1, lots: {} });
    expect([0,3,8,16,28].map(renewalLevel)).toEqual([1,2,3,4,5]);
  });

  it('keeps satire grounded in actual addresses and repeat counts', () => {
    const store = memory(), page = new RenewalBook(() => store);
    let state = page.arrive(true);
    expect(worksStories(state)).toEqual([]);
    for (let i = 0; i < 5; i++) {
      for (const id of ['vp.rafa','vp.sol-sign','vp.otra','vp.marisol']) page.record(state, id, true);
      state = page.arrive(true);
    }
    const issue = worksStories(state).flat().join(' ');
    expect(issue).toContain('volume discount');
    expect(issue).toContain('temporary tie');
    expect(issue).toContain('trailer');
    expect(state.key).toBe(false);
  });

  it('retains a failed deposit in memory, protecting the last saved copy until a successful retry', () => {
    const store = memory(), page = new RenewalBook(() => store);
    const home = page.arrive(true), saved = store.raw;
    store.writable = false;
    page.record(home, 'vp.statue', true);
    expect(page.arrive(true).stored).toBe(false);
    expect(store.raw).toBe(saved);
    store.writable = true;
    page.flush();
    expect(new RenewalBook(() => store).arrive(false).lots['vp.statue'].count).toBe(1);
  });

  it.each(['{', '{"version":1}', '{"version":2,"key":true}', '{"version":1,"lots":{"__proto__":1},"key":true,"level":5}'])(
    'does not overwrite unusable or future records %s', raw => {
      const store = memory(raw), page = new RenewalBook(() => store);
      const first = page.arrive(true);
      page.record(first, 'vp.shop', true);
      expect(page.arrive(true).lots['vp.shop'].count).toBe(1);
      page.reset();
      expect(store.raw).toBe(raw);
    });

  it('protects unread and concurrently replaced saves', () => {
    const store = memory(), source = new RenewalBook(() => store);
    source.record(source.arrive(true), 'vp.rafa', true);
    source.flush();
    const previous = store.raw;
    store.readable = false;
    const blocked = new RenewalBook(() => store);
    blocked.arrive(true);
    store.readable = true;
    blocked.flush();
    expect(store.raw).toBe(previous);
    store.raw = '{"version":2}';
    source.arrive(true);
    expect(store.raw).toBe('{"version":2}');
  });
});

it('retains in-page history after a transient read error and instantly replaces replicas', () => {
  const store = memory(), page = new RenewalBook(() => store);
  const home = page.arrive(true);
  page.record(home, 'vp.rafa', true);
  page.record(home, 'vp.rack', true);
  const state = page.arrive(true);
  expect(state.lots['vp.rack'].phase).toBe('open');
  store.readable = false;
  expect(page.arrive(false).lots).toEqual(state.lots);
  store.readable = true;
  page.flush();
  expect(new RenewalBook(() => store).arrive(false).lots).toEqual(state.lots);
});

it('keeps the frame budget for buildings and actually replaces damaged street fixtures', () => {
  const page = new RenewalBook(() => memoryStore);
  const memoryStore = memory();
  const start = page.arrive(true);
  for (const id of ['vp.drive','vp.wall-3','vp.trailer','vp.gate-1','vp.sign-1-4','vp.sol-sign','vp.statue'])
    page.record(start,id,true);
  const next=page.arrive(true);
  expect(next.openings).toBe(5);
  expect(next.lots['vp.statue'].phase).toBe('work');
  expect(next.lots['vp.sol-sign'].phase).toBe('work');
  expect(next.lots['vp.drive'].phase).toBe('open');
});
