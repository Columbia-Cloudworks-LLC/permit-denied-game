// @vitest-environment happy-dom
import { frames, game, hud, internal, key, setupGame, useSmallCountyLayouts } from './gameTestHarness';
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { CAMPAIGN_LEVELS } from './campaign';
import { countySeed } from './overworld';
import { SIM_DT } from './constants';

describe('sandbox play', () => {
  setupGame('showcase');
  beforeEach(() => internal.frame(5)); // complete the playable county drop
  it('enters The Cloud only from the title and keeps it out of links and subsequent games', async () => {
    await internal.hud.onCloud!('off');
    expect(internal.town.seed).toBe(7);
    internal.hud.onTitle!();
    internal.frame(5);
    expect(internal.mode).toBe('title');
    await internal.hud.onCloud!('off');
    internal.frame(5);
    frames(2);
    expect(location.search).toBe('');
    expect(internal.mode).toBe('play');
    expect(hud('#hud-level-name').textContent).toBe('THE CLOUD');
    expect(hud('#hud-landmark').textContent).toBe('Slop output 100%');
    game.reset('new');
    expect(internal.town.seed).toBe(0xc10d);
    useSmallCountyLayouts();
    game.setSession('sandbox');
    internal.frame(5);
    frames(2);
    expect(hud('#hud-campaign').hidden).toBe(true);
  });

  it('restricts hidden HUD and debug hotkeys to the test map', async () => {
    const toggle = () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'F8' }));
      frames(2);
    };
    const root = document.querySelector<HTMLElement>('#hud-root')!;
    toggle();
    expect(root.inert).toBe(false);
    expect(root.querySelector('#debug-toggle,#mobile-debug')).toBeNull();
    vi.spyOn(window,'confirm').mockReturnValueOnce(false).mockReturnValueOnce(true);
    await internal.hud.onDebugStart!();
    expect(internal.town.yard).toBeFalsy();
    await internal.hud.onDebugStart!();
    frames(2);
    expect(internal.town.yard).toBeTruthy();
    expect(internal.hud.binder.open).toBe(true);
    internal.hud.closeDebug();
    key('v');frames(1);key('v','keyup');
    expect(internal.town.roadCar).toBeTruthy();
    key('`');frames(1);key('`','keyup');
    expect(internal.renderer.debug.perf).toBe(true);
    toggle();
    expect(root.inert).toBe(true);
    expect(root.classList.contains('no-hud')).toBe(true);
    expect(document.querySelector('#game-root.full-map')).not.toBeNull();
    toggle();
    expect(root.inert).toBe(false);
    expect(document.querySelector('#game-root.full-map')).toBeNull();
  });

  it('drives the dozer, runs an elapsed clock, and paints the HUD', () => {
    const start = { ...internal.dozer };
    key('w');
    frames(60);
    key('w', 'keyup');
    expect(Math.hypot(internal.dozer.x - start.x, internal.dozer.y - start.y)).toBeGreaterThan(0.5);
    expect(hud('#hud-clock-label').textContent).toBe('Elapsed');
    expect(document.querySelector('#game-root canvas')).not.toBeNull();
  });

  it('holds the consent backdrop until a resize, context restore or resumption', async () => {
    const { initPrivacy } = await import('../privacy/privacy');
    initPrivacy();
    const link = document.createElement('button');
    link.dataset.privacySettings = '';
    document.body.append(link);
    link.click();
    expect(document.querySelector('.privacy-dialog')).not.toBeNull();
    const { app, renderer } = internal as unknown as {
      app: { renderer: { width: number }; canvas: HTMLCanvasElement };
      renderer: import('../render/WorldRenderer').WorldRenderer;
    };
    const originalDraw = renderer.draw.bind(renderer);
    const draw = vi.spyOn(renderer, 'draw');
    const before = game.snapshot();
    try {
      // An upload on the first pass must get another tick before holding.
      draw.mockImplementationOnce((...args) => {
        originalDraw(...args);
        renderer.stats.terrainChunksRebuilt = 1;
      });
      frames(1);
      key('w');
      key('r');
      frames(5);
      expect(draw).toHaveBeenCalledTimes(2);
      expect(game.snapshot().elapsed).toBe(before.elapsed);
      expect(game.snapshot().dozer).toEqual(before.dozer);
      app.renderer.width -= 10;
      frames(3);
      expect(draw).toHaveBeenCalledTimes(3);
      app.canvas.dispatchEvent(new Event('webglcontextrestored'));
      frames(3);
      expect(draw).toHaveBeenCalledTimes(4);
      document.querySelector<HTMLButtonElement>('#privacy-close')!.click();
      frames(2);
      expect(draw).toHaveBeenCalledTimes(6);
      expect(game.snapshot().elapsed).toBeGreaterThan(before.elapsed);
    } finally {
      key('w', 'keyup');
      key('r', 'keyup');
      document.querySelector<HTMLButtonElement>('#privacy-close')?.click();
      link.remove();
      draw.mockRestore();
    }
  });

  it('pauses on interruption, clears held inputs and waits for explicit resume', () => {
    key('w');
    const before = game.snapshot();
    window.dispatchEvent(new Event('blur'));
    window.dispatchEvent(new Event('focus'));
    frames(4);
    expect(internal.mode).toBe('pause');
    expect(game.snapshot().elapsed).toBe(before.elapsed);
    expect(document.documentElement.classList.contains('game-playing')).toBe(false);
    key('Escape');
    frames(5);
    expect(internal.mode).toBe('play');
    expect(game.snapshot().dozer.x).toBe(before.dozer.x);
    expect(document.documentElement.classList.contains('game-playing')).toBe(true);
  });

  it('pauses when the document is hidden without a blur event', () => {
    const visibility = vi.spyOn(document, 'hidden', 'get');
    try {
      visibility.mockReturnValue(true);
      document.dispatchEvent(new Event('visibilitychange'));
      expect(internal.mode).toBe('pause');
      visibility.mockReturnValue(false);
      document.dispatchEvent(new Event('visibilitychange'));
      frames(2);
      expect(internal.mode).toBe('pause');
    } finally { visibility.mockRestore(); }
  });

  it('pauses on Escape, holds the simulation, and resumes', () => {
    key('Escape');
    frames(1);
    expect(internal.mode).toBe('pause');
    const parked = { ...internal.dozer };
    key('w');
    frames(10);
    expect(internal.dozer.x).toBe(parked.x);
    key('w', 'keyup');
    key('Escape');
    frames(1);
    expect(internal.mode).toBe('play');
  });

  it('retains driving shortcuts and ignores spawns and performance keys outside the test map', () => {
    useSmallCountyLayouts();
    const seed = (game.snapshot() as { seed: number }).seed;
    key('m'); frames(1);
    key('n'); frames(1); internal.frame(5);
    expect(game.snapshot().seed).not.toBe(seed);
    key('r'); frames(1); internal.frame(5);
    const spawn=vi.spyOn(game, 'spawnPolice');
    key('v');key('p');frames(1);
    expect(internal.town.roadCar).toBeFalsy();
    expect(spawn).not.toHaveBeenCalled();
    key('g'); frames(1);
    expect(internal.renderer.showNhood).toBe(true);
    key('`'); frames(1);
    expect(internal.renderer.debug.perf).toBe(false);
  });

  it('temporarily follows the dozer through town-wide failure and respects a manual view change', () => {
    game.frameDozer(.8);
    game.lookAtTown('overview');
    const cells = Array.from({ length: 200 }, () => ({ hp: 1 }));
    const buildings = internal.town.buildings;
    internal.town.buildings = cells.map(cell => ({ cells: [cell] }));
    const step = (count: number) => {
      internal.lastMetrics.buildingsStepped = count;
      internal.checkCollapseView();
      return internal.renderer.showNhood;
    };
    try {
      expect(step(200)).toBe(true); // Initial settlement.
      for (const cell of cells) cell.hp = 0;
      expect(step(30)).toBe(true);
      expect(step(200)).toBe(false);
      expect(internal.renderer.zoom).toBeGreaterThan(2);
      expect(step(21)).toBe(false);
      expect(step(10)).toBe(true);
      expect(internal.followZoom).toBe(.8);
      expect(step(200)).toBe(false);
      internal.toggleOverview();
      expect(step(200)).toBe(true);
      internal.toggleOverview();
      expect(step(200)).toBe(false);
      expect(step(0)).toBe(false);
      expect(internal.followZoom).toBe(.8);
    } finally {
      internal.town.buildings = buildings;
    }
  });

  it('shakes and plays sound for each kind of world event', () => {
    for (const kind of ['bowling-strike', 'impact', 'breach', 'collapse', 'cash', 'chip', 'crush', 'blast', 'fuse', 'fireball', 'blackout', 'spark'])
      expect(() => internal.react([{ kind, mag: 1.2 }])).not.toThrow();
    internal.react([{ kind: 'scrape', mag: 1, material: 'metal' }, { kind: 'scrape', mag: 1, material: 'concrete' }]);
  });

  it('frames the town, a street, and open ground on request', () => {
    game.lookAtTown('overview');
    frames(1);
    expect(internal.renderer.showNhood).toBe(true);
    game.lookAtTown('street');
    game.lookAtTown('open');
    game.frameDozer(0.8);
    frames(1);
    expect(internal.renderer.zoom).toBe(0.8);
    game.lookAtWorld(10, 10, 0, 1);
    expect(internal.dozer.x).toBe(10);
  });

  it('charges a permit resubmission fee while playing or paused, never from results', () => {
    internal.cash = 5000;
    const fee = internal.hud.onResubmit!();
    expect(fee).toBeGreaterThan(0);
    expect(internal.cash).toBe(5000 - fee!);
    internal.mode = 'results';
    expect(internal.hud.onResubmit!()).toBeNull();
  });

  it('deploys a map county with its locked season, county weather, and regional biome', async () => {
    await internal.hud.onStart!({ kind: 'sandbox', season: 'winter', regionId: 'US-IA', countyIndex: 2, weather: 'storm', effects: 'reduced', mapSeed: 7 });
    expect(internal.town.season).toBe('winter');
    expect(internal.town.weather).toMatchObject({ condition: 'storm', kind: 'flurries' });
    expect(internal.town.biome.id).toBe('agricultural-plain');
    expect(internal.town.seed).toBe(countySeed('US-IA', 2));
    expect(internal.campaign).toBeNull();
    for (const part of ['effects=reduced', 'weather=storm', 'region=US-IA', 'county=2', 'level=village']) expect(location.search).toContain(part);
    // The winter sandbox above exercises real regional geometry and weather.
    // The second launch checks the campaign link and selected level.
    useSmallCountyLayouts();
    await internal.hud.onStart!({ kind: 'challenge', season: 'summer', regionId: 'US-IA', countyIndex: 4, weather: 'clear', effects: 'on', mapSeed: 7 });
    expect(internal.campaign?.levelIndex).toBe(CAMPAIGN_LEVELS.findIndex(level => level.id === 'suburb'));
    expect(internal.campaign?.county).toEqual({ regionId: 'US-IA', index: 4, destinationId: 'gn-4862034', weather: 'clear', mapSeed: 7 });
    expect(internal.campaign?.season).toBe('summer');
  });

  it('preserves the county on cancel and exits to the state map on confirmed abort', async () => {
    useSmallCountyLayouts();
    await internal.hud.onStart!({ kind: 'challenge', season: 'autumn', regionId: 'US-WI', countyIndex: 2, weather: 'fog', effects: 'on', mapSeed: 11 });
    internal.frame(5);
    frames(5);
    const town = internal.town, campaign = internal.campaign, elapsed = (game.snapshot() as { elapsed: number }).elapsed;
    key('Escape');
    frames(1);
    expect(internal.mode).toBe('pause');
    const menu = document.querySelector('.operator-menu')!;
    const click = (selector: string) => menu.querySelector<HTMLElement>(selector)!.click();
    vi.stubGlobal('fetch', vi.fn(() => Promise.reject(new Error('offline'))));
    click('[data-menu-action=abort-state]');
    click('[data-menu-action=stay]');
    frames(10);
    expect(internal.town).toBe(town);
    expect(internal.campaign).toBe(campaign);
    expect(game.snapshot().elapsed).toBe(elapsed);
    expect(internal.mode).toBe('pause');
    click('[data-menu-action=abort-state]');
    click('[data-menu-action=leave]');
    internal.frame(5);
    // A cold map bundle can take longer than waitFor's polling window on shared runners.
    await vi.dynamicImportSettled();
    await vi.waitFor(() => expect(menu.querySelector('#operator-heading')!.textContent).toBe('Wisconsin'));
    expect(internal.campaign).toBeNull();
    expect(internal.mode).toBe('title');
    vi.unstubAllGlobals();
  });

  it('applies debug binder switches to the renderer and steps a frozen world on request', () => {
    internal.hud.onDebugToggle!('walls', false);
    expect(internal.renderer.debug.walls).toBe(false);
    internal.hud.onDebugFloor!(1);
    expect(internal.renderer.debug.maxFloor).toBe(1);
    internal.hud.onDebugReset!();
    expect(internal.renderer.debug.walls).toBe(true);
    internal.hud.onDebugToggle!('freeze', true);
    const elapsed = (game.snapshot() as { elapsed: number }).elapsed;
    frames(5);
    expect(game.snapshot().elapsed).toBe(elapsed);
    internal.hud.onDebugStep!();
    expect(game.snapshot().elapsed).toBeCloseTo(elapsed + SIM_DT);
  });

  it('opens the all-assets yard once the player confirms leaving the run', async () => {
    internal.cash = 100;
    window.confirm = () => false;
    internal.hud.onTestYard!();
    expect(internal.town.yard).toBeUndefined();
    window.confirm = () => true;
    internal.hud.onTestYard!();
    await vi.waitFor(() => expect(internal.town.yard).toBeTruthy());
    expect(document.querySelector('.yard-panel')).not.toBeNull();
    frames(2);
  });
});

describe('test maps', () => {
  setupGame('showcase');
  it('loads a focused asset map and frames its bay', () => {
    game.setDemo('ranch');
    frames(2);
    expect(internal.town.yard).toBeTruthy();
    expect(hud('#debug-reset-test').hidden).toBe(false);
  });

  it('inspects a test yard and times its vehicle fleet', async () => {
    game.setDemo('ranch');
    expect(window.__pd!.yardInspect()).toBeTruthy();
    const report = await window.__pd!.runVehiclePerfHarness();
    expect(report.vehicles).toBeGreaterThan(0);
    expect(report.simP95Ms).toBeGreaterThanOrEqual(0);
  });
});

describe('debug bridge', () => {
  setupGame('county');
  it('poses the dozer and reports the town, the scene and the camera', () => {
    const pd = window.__pd!;
    pd.setDozerPose({ x: 5, y: 6, heading: 1, bladeDown: true, vx: 2, motionStartX: 5, motionStartY: 6 });
    expect(pd.dozerSnapshot()).toMatchObject({ x: 5, y: 6, heading: 1, bladeDown: true, vx: 2, motionStartX: 5, motionStartY: 6 });
    const town = pd.townSnapshot() as { features: { kind: string }[] };
    expect(town.features.length).toBeGreaterThan(0);
    expect(pd.inspect()).toMatchObject({ mode: 'play' });
    expect(pd.cameraSnapshot().zoom).toBeGreaterThan(0);
  });
});
