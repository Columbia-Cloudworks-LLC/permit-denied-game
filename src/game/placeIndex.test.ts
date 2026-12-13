import { describe, expect, it } from 'vitest';
import { CountyProgress } from './countyProgress';
import { searchPlaces } from './placeIndex';
import { destinationFor } from '../world/destinations';

describe('road atlas', () => {
  it('ranks aliases and region abbreviations and accepts punctuation', () => {
    expect(searchPlaces('NYC')[0].name).toBe('New York City');
    expect(searchPlaces('Hamilton, OH')[0].regionId).toBe('US-OH');
    expect(searchPlaces('IL').slice(0, 7).every(d => d.regionId === 'US-IL')).toBe(true);
    expect(searchPlaces('British Columbia').length).toBeGreaterThanOrEqual(7);
    expect(searchPlaces('zzzzzz')).toEqual([]);
  });

  it('maps legacy clears to the original destinations, retaining unknown records and career', () => {
    const key = 'permit-denied.county-progress.v1';
    const data = new Map([
      [key, JSON.stringify({ cleared: ['US-IL#1','US-IL#2','US-IL#3','US-IL#4','US-IL#5','US-IL#6','future#8'] })],
      ['permit_denied_profile_v1', JSON.stringify({ wallet: 18300, upgrades: [1,2,3] })],
    ]);
    const store = { getItem: (k: string) => data.get(k) ?? null, setItem: (k: string, value: string) => data.set(k, value) };
    const profile = data.get('permit_denied_profile_v1');
    const record = new CountyProgress(store);
    expect(record.isUnlocked('challenge', 'US-IL', 7)).toBe(true);
    expect(record.visited(destinationFor('US-IL', 6)!.id)).toBe(true);
    record.markCleared('US-IL', 6, 'second-site');
    const loaded = new CountyProgress(store);
    expect(loaded.visited('second-site')).toBe(true);
    expect(loaded.clearedCount('US-IL')).toBe(6);
    expect(loaded.totalCleared()).toBe(7);
    expect(data.get('permit_denied_profile_v1')).toBe(profile);
  });
});
