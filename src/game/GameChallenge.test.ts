// @vitest-environment happy-dom
import { frames, game, hud, internal, key, lastRoof, setupGame, useSmallCountyLayouts } from './gameTestHarness';
import { beforeEach, describe, expect, it } from 'vitest';
import { CAMPAIGN_LEVELS } from './campaign';
import { CLEAR_BONUS } from './rampage';
import { countySeed, countyWeather } from './overworld';
import { COPY, MATCH_SECONDS, SIM_DT } from './constants';

describe('time challenge', () => {
  // Start at the requested level. Booting a sandbox and immediately
  // replacing its world doubled setup in every clock and ledger test.
  setupGame('challenge');
  let restoreCounty: () => void;
  beforeEach(() => {
    restoreCounty = useSmallCountyLayouts();
  });

  it('starts a campaign immediately with the list on pause', () => {
    expect(internal.campaign?.levelIndex).toBe(0);
    game.setSession('sandbox');
    expect(internal.campaign).toBeNull();
    game.setSession('challenge');
    expect(internal.mode).toBe('play');
    expect(internal.campaign?.levelIndex).toBe(0);
    frames(1);
    expect(hud('#work-order')).toBeNull();
    expect(internal.timeLeft).toBeLessThanOrEqual(CAMPAIGN_LEVELS[0]!.timeLimit);
    expect(internal.timeLeft).toBeGreaterThan(CAMPAIGN_LEVELS[0]!.timeLimit - 1);
  });

  it('keeps directional markers hidden through arrival and restores them on F8', () => {
    const renderer = internal.renderer as import('../render/WorldRenderer').WorldRenderer;
    const toggle = () => window.dispatchEvent(new KeyboardEvent('keydown', { key: 'F8', code: 'F8' }));
    toggle();
    try {
      internal.frame(1.2);
      expect(hud('.airlift')).not.toBeNull();
      expect(renderer.hudOverlay.visible).toBe(false);
      hud('.airlift button').click();
      frames(1);
      expect(renderer.hudOverlay.visible).toBe(false);
      frames(2);
      expect(renderer.hudOverlay.visible).toBe(false);
    } finally {
      toggle();
      frames(1);
    }
    expect(renderer.hudOverlay.visible).toBe(true);
  });

  it('holds the clock and dozer during the drop and leaves immediately without a bailout pickup', () => {
    const { timeLeft, dozer } = internal;
    const position = [dozer.x, dozer.y];
    key('w');
    internal.frame(1.2);
    key('w', 'keyup');
    expect(internal.timeLeft).toBe(timeLeft);
    expect([dozer.x, dozer.y]).toEqual(position);
    hud('.airlift button').click();
    frames(3);
    expect(hud('.airlift')).toBeNull();
    expect(internal.timeLeft).toBeLessThan(timeLeft);
    internal.hud.onMenu!();
    const wallet = internal.career.profile.walletBalance;
    internal.earn(400);
    internal.hud.onTitle!();
    frames(2);
    expect(internal.career.profile.walletBalance).toBe(wallet);
    expect(internal.mode).toBe('title');
    expect(hud('.airlift')).toBeNull();
  });

  it('ends the level when the engine cooks', () => {
    internal.mode = 'play';
    internal.dozer.heat = 120;
    internal.step(SIM_DT);
    expect(internal.mode).toBe('results');
    expect(internal.death).toBe(COPY.engineCooked);
    frames(1);
    expect(internal.encore?.failure).toBe(true);
    expect(hud('#hud-overlay').classList.contains('show')).toBe(false);
    internal.frame(5);
    expect(hud('#result-heading').textContent).toBe(COPY.engineCooked);
    hud('#hud-panel [data-act="retry"]').click();
    expect(internal.mode).toBe('play');
  });

  it.each([true, false])('banks the contract once before extraction, including a direct full clear (%s)', clear => {
    internal.frame(5);
    const wallet = () => internal.career.profile.walletBalance;
    const initial = wallet();
    const roof = lastRoof();
    if (clear) roof.fullyDown = true;
    internal.earn(400);
    internal.survival!.damage(44);
    internal.campaign!.complete = true;
    internal.step(SIM_DT);
    const secured = wallet();
    expect(secured).toBeGreaterThan(initial);
    const { town, dozer, timeLeft } = internal;
    const position = [dozer.x, dozer.y];
    key('w');
    internal.frame(.5);
    internal.hud.onSkip!();
    expect(internal.encore!.done).toBe(false);
    expect(hud('#hud-overlay').classList.contains('show')).toBe(false);
    internal.frame(2);
    expect([dozer.x,dozer.y]).toEqual(position);
    expect(internal.timeLeft).toBe(timeLeft);
    expect(internal.survival!.armor).toBe(56);
    hud('.encore button').click();
    frames(1);
    expect(hud('[data-act=rampage]')).toBeNull();
    expect(hud('#cash-out')).toBeNull();
    expect(internal.mode).toBe('results');
    expect(internal.town).toBe(town);
    expect(internal.encore!.show === 'Full Clear').toBe(clear);
    if (clear) expect(secured - initial).toBeGreaterThanOrEqual(CLEAR_BONUS);
    expect(roof.fullyDown).toBe(clear);
    internal.hud.onTitle!();
    frames(1);
    expect(hud('.airlift')).toBeNull();
    expect(wallet()).toBe(secured);
    key('w', 'keyup');
  });

  it('moves to the next level only after this one is complete', () => {
    internal.hud.onNextLevel!();
    expect(internal.campaign?.levelIndex).toBe(0);
    internal.campaign!.complete = true;
    internal.hud.onNextLevel!();
    expect(internal.campaign?.levelIndex).toBe(1);

  });

  it('moves an overworld run to the matching county when the debug bar jumps levels', async () => {
    await internal.hud.onStart!({ kind: 'challenge', season: 'spring', regionId: 'US-IA', countyIndex: 2, weather: 'storm', effects: 'on', mapSeed: 9 });
    game.jumpCampaignLevel('city-downtown');
    expect(internal.campaign?.levelIndex).toBe(5);
    expect(internal.campaign?.county).toEqual({ regionId: 'US-IA', index: 6, destinationId: 'gn-4852832', weather: countyWeather(9, 'spring', 'US-IA', 6), mapSeed: 9 });
    expect(internal.town.seed).toBe(countySeed('US-IA', 6));
    expect(location.search).toContain('county=6');
    // Winning the jumped-to level clears County 6, never the county the run started on.
    const progress = (internal as unknown as { countyProgress: { isCleared(region: string, index: number): boolean } }).countyProgress;
    internal.campaign!.complete = true;
    (internal as unknown as { judgeCampaign(run: unknown): void }).judgeCampaign(internal.campaign);
    expect(progress.isCleared('US-IA', 6)).toBe(true);
    expect(progress.isCleared('US-IA', 2)).toBe(false);
    await internal.hud.onStart!({ kind: 'sandbox', season: 'spring', regionId: 'US-IA', countyIndex: 2, weather: 'storm', effects: 'on', mapSeed: 9 });
    game.jumpCampaignLevel('suburb');
    expect(location.search).toContain('county=4');
    expect(internal.town.seed).toBe(countySeed('US-IA', 4));
  });

  it('keeps an overworld county when Debug switches Sandbox to Time Challenge', async () => {
    await internal.hud.onStart!({ kind: 'sandbox', season: 'winter', regionId: 'US-OR', countyIndex: 3, weather: 'fog', effects: 'on', mapSeed: 21 });
    internal.frame(5);
    const township = { regionId: 'US-OR', campaignLevel: 'township', seed: countySeed('US-OR', 3) };
    expect(internal.town).toMatchObject(township);
    expect((await import('./lastStop')).lastStop()).toMatchObject({ regionId: 'US-OR', index: 3 });
    key('n'); frames(1);
    expect(internal.town.seed).not.toBe(township.seed);
    game.setSession('challenge');
    expect(internal.campaign?.levelIndex).toBe(2);
    expect(internal.campaign?.county).toEqual({ regionId: 'US-OR', index: 3, destinationId: 'gn-5747882', weather: 'fog', mapSeed: 21 });
    expect(internal.campaign?.season).toBe('winter');
    expect(internal.town).toMatchObject(township);
    expect(internal.town.weather).toMatchObject({ condition: 'fog' });
    const progress = (internal as unknown as { countyProgress: { isCleared(region: string, index: number): boolean } }).countyProgress;
    internal.campaign!.complete = true;
    (internal as unknown as { judgeCampaign(run: unknown): void }).judgeCampaign(internal.campaign);
    expect(progress.isCleared('US-OR', 3)).toBe(true);
    game.setSession('sandbox');
    expect(internal.campaign).toBeNull();
    expect(internal.town).toMatchObject(township);
    expect(location.search).toContain('region=US-OR');
    expect(location.search).toContain('county=3');
  });

  it('jumps between levels from the debug session bar', () => {
    restoreCounty(); // urbanSnapshot needs the generated village.
    game.jumpCampaignLevel('village');
    expect(internal.campaign?.levelIndex).toBe(CAMPAIGN_LEVELS.findIndex(level => level.id === 'village'));
    expect(game.urbanSnapshot()).toMatchObject({ level: 'village' });
  });
});

describe('arcade challenge rules', () => {
  setupGame('showcase');
  it('runs the county clock out', () => {
    history.replaceState(null, '', '/?mode=challenge&district=classic&seed=7');
    game.startJob();
    expect(internal.town.buildings.length).toBeGreaterThan(0);
    game.setDistrict('classic');
    internal.mode = 'play';
    internal.timeLeft = SIM_DT / 2;
    internal.step(SIM_DT);
    expect(internal.mode === 'results' || internal.timeLeft < MATCH_SECONDS).toBe(true);
  });
});
