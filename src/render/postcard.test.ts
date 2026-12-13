import { describe, expect, it } from 'vitest';
import { DESTINATIONS } from '../world/destinations';
import { postcard } from './postcard';

describe('atlas print lookup', () => {
  const chicago = DESTINATIONS.find(d => d.id === 'gn-4887398')!;
  const aurora = DESTINATIONS.find(d => d.id === 'gn-4883817')!;

  it('uses independent versioned files for every district peer', () => {
    const paths = new Set(DESTINATIONS.map(d => postcard(d).src.split('?')[0]));
    expect(paths.size).toBe(DESTINATIONS.length);
    expect(postcard(chicago).src).toMatch(/^\/atlas\/prints\/US-IL-6\.webp\?v=[a-f0-9]{12}$/);
    expect(postcard(aurora).src).toMatch(/^\/atlas\/photos\/gn-4883817\.webp\?v=[a-f0-9]{12}$/);
  });

  it('uses a district sample when a plate is missing or the site changes plan status', () => {
    for (const site of [
      { ...chicago, id: 'unpublished' }, { ...aurora, id: 'new' },
      { ...chicago, planId: undefined }, { ...aurora, planId: 'future-plan' },
    ]) {
      const fallback = '/atlas/prints/district-' + site.index + '.webp';
      expect(postcard(site)).toEqual({ fallback, src: fallback, version: undefined });
    }
  });
});
