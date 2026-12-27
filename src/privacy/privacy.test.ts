import { describe, expect, it, vi } from 'vitest';
import { analyticsPage, parseChoice, safeReferrer, sendableEvent, speedInsightsPage, withoutQueuedEvents } from './state';
import { RunAnalytics } from './privacy';

describe('analytics privacy boundary', () => {
  it('requires the explicit adult choice, rejecting stale and malformed values', () => {
    for (const value of [null, '', 'true', 'allowed', '13', '{}', 'adult-allowed', 'adult-v2', 'adult-v3', 'test-v2-iPad', 'test-v2-Personal name']) expect(parseChoice(value)).toBeNull();
    expect(parseChoice('adult-v4')).toBe('adult-v4');
    expect(parseChoice('declined')).toBe('declined');
  });
  it('excludes debug and verification sessions from Speed Insights, and removes game parameters', () => {
    for (const flag of ['performanceTest', 'debug', 'diagnostics', 'map', 'lab', 'replay', 'terrainStudy', 'testAsset', 'capture', 'perf']) {
      expect(speedInsightsPage('https://permitdenied.app/?' + flag + '=1')).toBeNull();
    }
    expect(speedInsightsPage('not a URL')).toBeNull();
    expect(speedInsightsPage('https://preview.vercel.app/')).toBeNull();
    expect(speedInsightsPage('https://permitdenied.app/?seed=123#hidden')).toBe('https://permitdenied.app/');
  });
  it('reports only authored paths and never query strings or fragments', () => {
    expect(analyticsPage('https://permitdenied.app/catalog/?q=email@example.com&asset=x#secret')).toBeNull();
    expect(analyticsPage('https://permitdenied.app/designer/?id=porch-house#draft')).toBe('https://permitdenied.app/designer/');
    expect(analyticsPage('https://permitdenied.app/?mode=challenge&district=d30&seed=120')).toBe('https://permitdenied.app/');
    expect(analyticsPage('https://www.permitdenied.app/privacy/')).toBe('https://permitdenied.app/privacy');
    for (const url of ['http://localhost:5178/', 'https://preview.vercel.app/', 'https://permitdenied.app/user@example.com', 'http://permitdenied.app/']) expect(analyticsPage(url)).toBeNull();
  });
  it('excludes diagnostic worlds even when a flag is malformed', () => {
    for (const flag of ['capture', 'yard', 'testAsset', 'demo', 'tower', 'ranch', 'perf', 'nhood']) expect(analyticsPage('https://permitdenied.app/?' + flag + '=0')).toBeNull();
  });
  it('guards the separate external referrer field', () => {
    const origin = 'https://permitdenied.app';
    expect(safeReferrer('', origin)).toBe(true);
    expect(safeReferrer('https://example.com/', origin)).toBe(true);
    for (const url of ['https://example.com/private', 'https://example.com/?secret=x', 'https://example.com/#secret', 'bad']) expect(safeReferrer(url, origin)).toBe(false);
  });
});
describe('what the analytics vendor may send', () => {
  it('sends the authored path only, never a query string, fragment, or unauthored page', () => {
    const event = { type: 'event' as const, url: 'https://permitdenied.app/?mode=challenge&seed=9#private' };
    expect(sendableEvent(event, true)).toEqual({ type: 'event', url: 'https://permitdenied.app/' });
    expect(event.url).toContain('?mode=');
    for (const url of ['https://permitdenied.app/?yard=1', 'https://permitdenied.app/user@example.com', 'http://localhost:5173/']) {
      expect(sendableEvent({ url }, true)).toBeNull();
    }
  });

  it('sends nothing once consent is gone, even for an event queued while it was allowed', () => {
    expect(sendableEvent({ url: 'https://permitdenied.app/' }, false)).toBeNull();
  });

  it('drops events still waiting for the vendor script on a consent change, keeping its beforeSend hook', () => {
    const hook = () => null;
    const queue: [string, unknown?][] = [['beforeSend', hook], ['event', { name: 'game_started' }], ['pageview', { path: '/' }]];
    expect(withoutQueuedEvents(queue)).toEqual([['beforeSend', hook]]);
    expect(withoutQueuedEvents([])).toEqual([]);
  });
});

describe('run events', () => {
  it('starts on active play, engages once at 60 active seconds, and finishes once', () => {
    const emit = vi.fn(), run = new RunAnalytics(emit, () => true);
    expect(emit).not.toHaveBeenCalled();
    for (let i = 0; i < 61; i++) run.step(1, 'challenge', 'd10');
    run.finish(true); run.finish(true);
    expect(emit.mock.calls).toEqual([
      ['game_started', { mode: 'challenge', district: 'd10' }],
      ['game_engaged', { mode: 'challenge', district: 'd10' }],
      ['game_finished', { outcome: 'won', duration_seconds: 61 }],
    ]);
  });
  it('does not backfill inactive time and restarts only a begun run', () => {
    const emit = vi.fn(); let enabled = false;
    const run = new RunAnalytics(emit, () => enabled);
    run.reset(true); run.step(100, 'sandbox', 'd10'); expect(emit).not.toHaveBeenCalled();
    enabled = true; run.step(30, 'sandbox', 'd10');
    enabled = false; run.step(500, 'sandbox', 'd10');
    enabled = true; run.step(29, 'sandbox', 'd10');
    expect(emit).toHaveBeenCalledTimes(1);
    run.reset(true); run.step(1, 'sandbox', 'd10');
    expect(emit.mock.calls.map(c => c[0])).toEqual(['game_started', 'game_restarted', 'game_started']);
  });
});
