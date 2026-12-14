// @vitest-environment happy-dom
import { describe, expect, it } from 'vitest';
import { emptyProfile } from './career';
import { CountyProgress } from './countyProgress';
import { PORVENIR_KEY, TownLedger, development, hometownHistory, visitPorvenir } from './porvenirProgress';
import { volumes } from './porvenirPress';

function memory(raw: string | null = null) {
  return {
    raw, read: true, write: true,
    getItem(key: string) {
      if (!this.read || key !== PORVENIR_KEY) throw Error('private');
      return this.raw;
    },
    setItem(key: string, next: string) {
      if (!this.write || key !== PORVENIR_KEY) throw Error('quota');
      this.raw = next;
    },
  };
}

function emptyProgress() {
  return new CountyProgress({ getItem: () => null, setItem() {} });
}

describe('Villa Porvenir', () => {
  it('uses established progress and banked lifetime earnings without changing a dollar', () => {
    const profile = emptyProfile(), progress = emptyProgress();
    const stage = () => development(hometownHistory(profile, progress));
    profile.walletBalance = 4000000;
    expect(stage()).toBe(1);
    profile.lifetimeEarnedCash = 4500000;
    progress.markCleared('US-IL', 1);
    expect(stage()).toBe(2);
    profile.walletBalance = 0;
    for (let n = 2; n <= 3; n++) progress.markCleared('US-IL', n);
    expect(stage()).toBe(3);
    for (let n = 4; n <= 7; n++) progress.markCleared('US-IL', n);
    expect(stage()).toBe(4);
    for (let n = 1; n <= 7; n++) progress.markCleared('CA-YT', n);
    const before = structuredClone(profile);
    expect(stage()).toBe(5);
    expect(profile).toEqual(before);
  });

  it('caps a windfall and recognizes expensive garages on old profiles without district IDs', () => {
    const profile = emptyProfile(), progress = emptyProgress();
    profile.lifetimeEarnedCash = 9999999;
    expect(development(hometownHistory(profile, progress))).toBe(2);
    profile.coreUpgrades.drivetrain = 10;
    expect(development(hometownHistory(profile, progress))).toBe(3);
    progress.markCleared('US-TX', 1);
    profile.cosmetics.yardTier = 3;
    expect(development(hometownHistory(profile, progress))).toBeLessThan(5);
  });

  it('credits siblings as separate stops with one plate and excludes unrecognized old progress', () => {
    const progress = new CountyProgress({ getItem: () => JSON.stringify({
      cleared: ['wrong', 'US-IL#6', 'US-IL#7', 'US-TX#1'], places: ['gn-4883817', 'gn-4898015'],
    }), setItem() {} });
    const history = hometownHistory(emptyProfile(), progress);
    expect(history.plates.map(r => r.id)).toEqual(['US-IL', 'US-TX']);
    expect(history.places.length).toBeGreaterThan(history.districts);
  });

  it('installs many rewards before the first presentation and never repeats them after interruption', () => {
    const store = memory(), profile = emptyProfile(), progress = emptyProgress();
    profile.coreUpgrades.hydraulics = 4;
    profile.brandTrophies = ['yard-brand'];
    progress.markCleared('US-IL', 3);
    const before = structuredClone(profile);
    expect(new TownLedger(() => store).arrive(profile, progress, ['fair', 'cow']).delivery).toBe('Pocket Holstein');
    expect(profile).toEqual(before);
    const reloaded = new TownLedger(() => store);
    expect(reloaded.arrive(profile, progress, ['fair', 'cow']).delivery).toBeUndefined();
    profile.coreUpgrades.hydraulics++;
    expect(reloaded.arrive(profile, progress, ['fair', 'cow']).delivery).toBe('Hydraulics kit · 5');
    expect(JSON.parse(store.raw!).received).toHaveLength(9);
  });

  it('merges valid history after blocked reads and retries quota failures, retaining discoveries', () => {
    const store = memory(), book = new TownLedger(() => store);
    const progress = emptyProgress(), profile = emptyProfile();
    for (let n = 1; n <= 7; n++) progress.markCleared('US-IL', n);
    profile.lifetimeEarnedCash = 35000;
    book.arrive(profile, progress, ['office']);
    expect(book.discover('card:bleachers')).toBe(true);
    const saved = store.raw;
    const page = new TownLedger(() => store);
    store.read = false;
    expect(page.arrive(emptyProfile(), emptyProgress(), ['cow']).stored).toBe(false);
    expect(store.raw).toBe(saved);
    store.read = true;
    store.write = false;
    expect(page.arrive(emptyProfile(), emptyProgress(), ['office', 'cow'])).toMatchObject({ stage: 4, stored: false, delivery: undefined });
    expect(store.raw).toBe(saved);
    store.write = true;
    expect(page.discover('card:clock')).toBe(true);
    const next = new TownLedger(() => store);
    expect(next.discovered('card:bleachers')).toBe(true);
    expect(next.discovered('card:clock')).toBe(true);
    expect(next.arrive(profile, progress, ['office', 'cow']).delivery).toBeUndefined();
    store.write = false;
    next.reset();
    expect(next.arrive(emptyProfile(), emptyProgress(), []).stage).toBe(1);
    expect(next.discovered('card:clock')).toBe(false);
    store.write = true;
    next.arrive(emptyProfile(), emptyProgress(), []);
    expect(JSON.parse(store.raw!).stage).toBe(1);
  });

  it.each(['{', '{"version":3}', '{"version":1}', '{"version":1,"stage":6,"visits":2,"received":[],"secrets":[]}'])(
    'preserves malformed, partial or future town history %s', raw => {
      const store = memory(raw), book = new TownLedger(() => store);
      expect(book.arrive(emptyProfile(), emptyProgress(), ['cow']).stored).toBe(false);
      book.reset();
      expect(store.raw).toEqual(raw);
    });

  it('has a bounded event rotation and no side effects from a review preset', () => {
    const store = memory(), page = new TownLedger(() => store);
    const days = Array.from({ length: 5 }, () => page.arrive(emptyProfile(), emptyProgress(), []).event);
    expect(new Set(days).size).toBe(4);
    expect(days[4]).toBe(days[0]);
    localStorage.setItem(PORVENIR_KEY, 'unchanged');
    expect(visitPorvenir({ stage: 5, event: 'sports', delivery: 'Viewing copy' })).toMatchObject({ stage: 5, preview: true, event: 'sports' });
    expect(localStorage.getItem(PORVENIR_KEY)).toBe('unchanged');
    expect(volumes).toHaveLength(5);
    expect(volumes.every(v => v.stories.length >= 6 && v.stories[1][0] === 'Los Bandidos')).toBe(true);
  });
});
