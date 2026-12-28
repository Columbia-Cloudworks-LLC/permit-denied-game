// @vitest-environment happy-dom
import { beforeAll, beforeEach, describe, expect, it, onTestFinished, vi } from 'vitest';
import '../render/domTestShims';
import { TERMS_KEY, TERMS_VERSION } from '../privacy/state';
import { CAMPAIGN_LEVELS } from './campaign';
import { ArcadeRun } from './arcade';
import { CLEAR_BONUS } from './rampage';
import { createBuildingFromArchetype } from '../structure/building';
import * as rural from '../world/rural';
import { createTown } from '../world/town';
import { countySeed, countyWeather } from './overworld';
import { COPY, MATCH_SECONDS, SIM_DT } from './constants';

// The game boots against a stand-in Pixi application: no GPU, no ticker. Frames are driven by hand.
vi.mock('pixi.js', async (orig) => {
  const pixi = await orig<typeof import('pixi.js')>();
  class Application {
    canvas = document.createElement('canvas');
    stage = new pixi.Container();
    renderer = { width: 1280, height: 720, background: { color: 0 },
      extract: { canvas: () => document.createElement('canvas') } };
    async init(): Promise<void> {}
    resize(): void {}
    render(): void {}
    destroy(): void {}
  }
  // No network in tests: the terrain atlas falls back to flat colours.
  const Assets = Object.assign(Object.create(pixi.Assets), { load: async () => { throw new Error('offline'); } });
  return { ...pixi, Application, Assets };
});
vi.mock('./runtime', () => ({ startRuntimeTicker: vi.fn() }));

/** Silent audio graph: every node accepts connections and schedules nothing. */
class SilentAudioContext {
  state = 'running';
  currentTime = 0;
  sampleRate = 8000;
  destination = {};
  private node(): Record<string, unknown> {
    const param = () => ({ value: 0, setTargetAtTime() {}, setValueAtTime() {}, exponentialRampToValueAtTime() {} });
    return { gain: param(), frequency: param(), Q: param(), connect() {}, disconnect() {}, start() {}, stop() {} };
  }
  createGain() { return this.node(); }
  createOscillator() { return this.node(); }
  createBiquadFilter() { return this.node(); }
  createBufferSource() { return this.node(); }
  createBuffer(_channels: number, length: number) { const data = new Float32Array(length); return { getChannelData: () => data }; }
  async resume(): Promise<void> {}
}
Object.assign(window, { AudioContext: SilentAudioContext });
HTMLDialogElement.prototype.showModal ??= function (this: HTMLDialogElement) { this.open = true; };

type GameModule = typeof import('./Game');
type Game = Awaited<ReturnType<GameModule['boot']>>;
/** Private game state the tests read and drive. */
interface GameInternals {
  frame(dt: number): void;
  checkCollapseView(): void;
  toggleOverview(): void;
  followZoom: number;
  lastMetrics: { buildingsStepped: number };
  step(dt: number): void;
  react(events: { kind: string; mag: number; material?: string }[]): void;
  mode: string;
  cash: number;
  timeLeft: number;
  death: string | null;
  survival?: import('../sim/survival').Survival;
  encore?: import('../fx/encore').Encore;
  rampage?: import('./rampage').Rampage;
  arcade?: ArcadeRun;
  earn(amount: number): number;
  career: import('./career').CareerStore;
  campaign: { complete: boolean; levelIndex: number; season?: string; county?: unknown } | null;
  dozer: { x: number; y: number; heading: number; heat: number; track: number; bladeDown: boolean };
  town: { buildings: unknown[]; yard?: unknown; roadCar: unknown; season: string; seed?: number; weather?: unknown; biome: { id: string } };
  renderer: { camX: number; zoom: number; debug: { freeze: boolean; perf: boolean; walls: boolean; maxFloor: number }; showNhood: boolean };
  hud: import('../render/hud').Hud;
}

let boot: GameModule['boot'];
beforeAll(async () => {
  localStorage.setItem(TERMS_KEY, TERMS_VERSION);
  ({ boot } = await import('./Game'));
});

let game: Game;
let internal: GameInternals;
const key = (k: string, type: 'keydown' | 'keyup' = 'keydown') => window.dispatchEvent(new KeyboardEvent(type, { key: k }));
const frames = (n: number, dt = SIM_DT) => { for (let i = 0; i < n; i++) internal.frame(dt); };
const hud = (selector: string) => document.querySelector<HTMLElement>(`#hud-root ${selector}`)!;

beforeEach(async () => {
  history.replaceState(null, '', '/?mode=sandbox&level=county&seed=7');
  document.body.innerHTML = '<div id="game-root"></div><div id="hud-root"></div>';
  game?.destroy();
  // Long runs of synchronous frames can starve Vitest's worker messages on Windows.
  // Yield between boots, outside the fixed-step simulation.
  await new Promise<void>(resolve => setTimeout(resolve, 0));
  game = await boot();
  internal = game as unknown as GameInternals;
});

describe('sandbox play', () => {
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
    game.setSession('sandbox');
    internal.frame(5);
    frames(2);
    expect(hud('#hud-campaign').hidden).toBe(true);
  });

  it('gives the map the whole viewport and disables hidden controls until the HUD returns', () => {
    const toggle = () => {
      window.dispatchEvent(new KeyboardEvent('keydown', { code: 'F8' }));
      frames(2);
    };
    const root = document.querySelector<HTMLElement>('#hud-root')!;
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

  it('answers the play keys: mute, restart, new layout, road car, overview, and perf', () => {
    const seed = (game.snapshot() as { seed: number }).seed;
    key('m'); frames(1);
    key('n'); frames(1); internal.frame(5);
    expect(game.snapshot().seed).not.toBe(seed);
    key('r'); frames(1); internal.frame(5);
    key('v'); frames(1);
    expect(internal.town.roadCar).toBeTruthy();
    key('g'); frames(1);
    expect(internal.renderer.showNhood).toBe(true);
    key('`'); frames(1);
    expect(internal.renderer.debug.perf).toBe(true);
    expect(document.querySelector('#perf-root')).not.toBeNull();
    key('`'); frames(1);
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
    await internal.hud.onStart!({ kind: 'challenge', season: 'summer', regionId: 'US-IA', countyIndex: 4, weather: 'clear', effects: 'on', mapSeed: 7 });
    expect(internal.campaign?.levelIndex).toBe(CAMPAIGN_LEVELS.findIndex(level => level.id === 'suburb'));
    expect(internal.campaign?.county).toEqual({ regionId: 'US-IA', index: 4, destinationId: 'gn-4862034', weather: 'clear', mapSeed: 7 });
    expect(internal.campaign?.season).toBe('summer');
  });

  it('preserves the county on cancel and exits to the state map on confirmed abort', async () => {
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

/** Put one final three-story property directly along the recovery flight path. */
function lastRoof() {
  const { x, y, heading } = internal.dozer;
  const roof = createBuildingFromArchetype('rowhouse-unit', 'LAST', x + Math.cos(heading) * 12 - 1, y + Math.sin(heading) * 12 - 1);
  internal.town.buildings = [roof];
  internal.arcade = new ArcadeRun(internal.town as import('../world/town').Town);
  return roof;
}

// Each debug flow builds four towns. Use the three-building showcase for the
// layout only. The game still resolves the county, seed, level and weather on
// each reset. Real neighborhood generation runs in destinationGeometry.test.ts.
function useSmallCountyLayouts() {
  const layout = vi.spyOn(rural, 'generateRuralLayout').mockImplementation(
    (district, seed, topology = 'county', campaign, environment) => {
      const town = createTown({ district: 'classic', seed, showcase: true, season: environment?.season });
      return { ...town, district, topology, campaignLevel: campaign?.id, biome: environment?.biome ?? town.biome };
    },
  );
  const restore = () => { layout.mockRestore(); };
  onTestFinished(restore);
  return restore;
}

describe('time challenge', () => {
  beforeEach(() => {
    game.setSession('challenge');
  });

  it('starts a campaign immediately with the list on pause', () => {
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

  it('holds the clock and dozer during the drop and runs one pickup before leaving', () => {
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
    internal.hud.onTitle!();
    internal.hud.onTitle!();
    internal.frame(2.4);
    expect(internal.mode).toBe('pause');
    expect(hud('.airlift')).not.toBeNull();
    key('Escape');
    frames(2);
    key('Escape', 'keyup');
    expect(internal.mode).toBe('title');
    expect(hud('.airlift')).toBeNull();
  });

  it('keeps the celebration scene on the first pickup frame', () => {
    internal.frame(5);
    internal.campaign!.complete = true;
    internal.step(SIM_DT);
    internal.frame(2);
    internal.hud.onSkip!();
    frames(1);
    const scene = internal.encore!.world!;
    expect(scene.view).not.toBe(internal.town);
    const draw = vi.spyOn(internal.renderer as import('../render/WorldRenderer').WorldRenderer, 'draw');
    try {
      internal.hud.onTitle!();
      frames(1);
      expect(hud('.airlift')).not.toBeNull();
      expect(draw.mock.lastCall?.[0]).toBe(scene.view);
      expect(draw.mock.lastCall?.[1]).toBe(scene.driver);
    } finally {
      draw.mockRestore();
    }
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

  it.each(['cash','cooked','leave','roof'] as const)('holds the town, then pays the separate overtime ledger once (%s)', outcome => {
    internal.frame(5);
    const wallet = () => internal.career.profile.walletBalance;
    const initial = wallet();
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
    hud('[data-act=rampage]').click();
    frames(1);
    expect(internal.mode).toBe('play');
    expect(internal.town).toBe(town);
    expect(internal.dozer).toBe(dozer);
    expect(internal.survival!.armor).toBe(56);
    expect(internal.timeLeft).toBe(timeLeft);
    expect(internal.earn(800)).toBe(1000);
    expect(wallet()).toBe(secured);
    if (outcome === 'roof') {
      lastRoof();
      expect(internal.arcade!.remaining).toBe(1);
    }
    if (outcome === 'cash' || outcome === 'roof') hud('#cash-out').click();
    if (outcome === 'leave') internal.hud.onTitle!();
    if (outcome === 'cooked') {
      internal.survival!.damage(999);
      internal.step(SIM_DT);
      internal.frame(5);
      expect(hud('#result-heading').textContent).toBe(COPY.engineCooked);
      expect(hud('.choices .primary')?.dataset.act).toBe('next');
    }
    if (outcome !== 'cooked') {
      internal.frame(1);
      expect(hud('.airlift')).not.toBeNull();
      expect(wallet()).toBe(secured);
      internal.frame(5);
    }
    let paid = secured + (outcome === 'cooked' ? 500 : 1000);
    if (outcome === 'roof') {
      const run = internal.rampage!;
      expect(run).toMatchObject({ remaining: 0, outcome: 'clear' });
      expect(run.rooftop).toBeGreaterThan(0);
      paid += run.rooftop + CLEAR_BONUS;
      frames(1);
      expect(hud('#result-heading').textContent).toBe('FULL CLEAR');
    }
    expect(wallet()).toBe(paid);
    internal.hud.onCashOut!();
    internal.hud.onRestart!();
    expect(wallet()).toBe(paid);
    expect(internal.rampage).toBeUndefined();
  });

  it('moves to the next level only after this one is complete', () => {
    internal.hud.onNextLevel!();
    expect(internal.campaign?.levelIndex).toBe(0);
    internal.campaign!.complete = true;
    internal.hud.onNextLevel!();
    expect(internal.campaign?.levelIndex).toBe(1);

  });

  it('moves an overworld run to the matching county when the debug bar jumps levels', async () => {
    useSmallCountyLayouts();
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
    useSmallCountyLayouts();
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
    game.jumpCampaignLevel('village');
    expect(internal.campaign?.levelIndex).toBe(CAMPAIGN_LEVELS.findIndex(level => level.id === 'village'));
    expect(game.urbanSnapshot()).toMatchObject({ level: 'village' });
  });
});

describe('arcade challenge rules', () => {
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

describe('test maps', () => {
  it('loads a focused asset map and frames its bay', () => {
    game.setDemo('ranch');
    frames(2);
    expect(internal.town.yard).toBeTruthy();
    expect(hud('#debug-reset-test').hidden).toBe(false);
  });
});

describe('debug bridge', () => {
  it('poses the dozer and reports the town, the scene and the camera', () => {
    const pd = window.__pd!;
    pd.setDozerPose({ x: 5, y: 6, heading: 1, bladeDown: true, vx: 2, motionStartX: 5, motionStartY: 6 });
    expect(pd.dozerSnapshot()).toMatchObject({ x: 5, y: 6, heading: 1, bladeDown: true, vx: 2, motionStartX: 5, motionStartY: 6 });
    const town = pd.townSnapshot() as { features: { kind: string }[] };
    expect(town.features.length).toBeGreaterThan(0);
    expect(pd.inspect()).toMatchObject({ mode: 'play' });
    expect(pd.cameraSnapshot().zoom).toBeGreaterThan(0);
  });

  it('inspects a test yard and times its vehicle fleet', async () => {
    game.setDemo('ranch');
    expect(window.__pd!.yardInspect()).toBeTruthy();
    const report = await window.__pd!.runVehiclePerfHarness();
    expect(report.vehicles).toBeGreaterThan(0);
    expect(report.simP95Ms).toBeGreaterThanOrEqual(0);
  });
});

describe('playthrough record and replay', () => {
  type Status = ReturnType<NonNullable<typeof window.__pd>['playthroughStatus']>;
  const pd = () => window.__pd!;
  const status = (): Status => pd().playthroughStatus();
  /** Run frames until the replay has run every recorded step. */
  const finishReplay = () => { for (let i = 0; i < 2000 && !status().done; i++) internal.frame(SIM_DT); };

  beforeEach(async () => {
    localStorage.removeItem('pd.playthrough.last');
    history.replaceState(null, '', '/?sandbox=1&ranch=1');
    document.body.innerHTML = '<div id="game-root"></div><div id="hud-root"></div>';
    game.destroy();
    game = await boot();
    internal = game as unknown as GameInternals;
  });

  type CareerHost = { career: import('./career').CareerStore; goHome(): Promise<void>; town: { home?: unknown } };
  const careerHost = () => internal as unknown as CareerHost;
  /** Record a short drive into whatever is ahead, then stop the recording. */
  const recordDrive = () => {
    internal.hud.openDebug();
    hud('.debug-playthrough [data-pt=record]').click();
    frames(1);
    key('w'); key(' '); frames(150); key(' ', 'keyup'); key('w', 'keyup'); frames(10);
    hud('#playthrough-badge [data-pt=stop]').click();
    return pd().lastPlaythrough()!;
  };

  it('never banks a replay run, even after playback is exited mid-run', async () => {
    // A real Sandbox county (the ranch link is a test map, which never pays anyway).
    history.replaceState(null, '', '/?mode=sandbox&level=county&seed=7');
    game.destroy();
    game = await boot();
    internal = game as unknown as GameInternals;
    const recorded = recordDrive();
    pd().replayPlaythrough(recorded);
    await vi.waitFor(() => expect(status().state).toBe('replaying'));
    // Starting the replay settled the live run it replaced; nothing after that may pay.
    const wallet = careerHost().career.profile.walletBalance;
    finishReplay();
    (internal as unknown as { earn(amount: number): number }).earn(400);
    pd().playthroughControl('exit');
    await careerHost().goHome();
    expect(careerHost().career.profile.walletBalance).toBe(wallet);
  });

  it('records a T range reset as an action and replays it once, ignoring live T during playback', async () => {
    await careerHost().goHome();
    internal.hud.openDebug();
    hud('.debug-playthrough [data-pt=record]').click();
    frames(1);
    key('w'); frames(30); key('w', 'keyup');
    key('t'); frames(5);
    hud('#playthrough-badge [data-pt=stop]').click();
    const recorded = pd().lastPlaythrough()!;
    expect(recorded.actions).toEqual([expect.objectContaining({ kind: 'range-reset' })]);
    const yard = (internal as unknown as { homeYard: { resetRange(): void } }).homeYard;
    const resets = vi.spyOn(yard, 'resetRange');
    pd().replayPlaythrough(recorded);
    await vi.waitFor(() => expect(status().state).toBe('replaying'));
    key('t');
    finishReplay();
    expect(resets).toHaveBeenCalledTimes(1);
    expect(status()).toMatchObject({ done: true, drift: [] });
  });

  it('replays a Home Yard recording in a fresh game that never loaded the yard', async () => {
    await careerHost().goHome();
    const recorded = recordDrive();
    expect(recorded.rules.home).toBe(true);
    history.replaceState(null, '', '/?sandbox=1');
    document.body.innerHTML = '<div id="game-root"></div><div id="hud-root"></div>';
    game.destroy();
    game = await boot();
    internal = game as unknown as GameInternals;
    // A range upgrade bought since the recording must not change the replayed lot.
    careerHost().career.profile.cosmetics.yardTier = 2;
    pd().replayPlaythrough(recorded);
    await vi.waitFor(() => expect(status().state).toBe('replaying'));
    expect(careerHost().town.home).toBeDefined();
    expect((careerHost().town.home as { lanes: unknown[] }).lanes).toHaveLength(4);
    finishReplay();
    expect(status()).toMatchObject({ done: true, drift: [] });
  });

  it('records from the debug binder, then replays the demolition to the same end state without live input', () => {
    // Exercise every simulation step and the actual binder and badge. The
    // headless Pixi application discards all 600+ world draws in this replay.
    const draw = vi.spyOn(internal.renderer as import('../render/WorldRenderer').WorldRenderer, 'draw')
      .mockImplementation(() => {});
    onTestFinished(() => { draw.mockRestore(); });
    internal.hud.openDebug();
    expect(hud('#debug-panel').hidden).toBe(false);
    hud('.debug-playthrough [data-pt=record]').click();
    expect(hud('#debug-panel').hidden).toBe(true);
    frames(1);
    expect(hud('#playthrough-badge').hidden).toBe(false);
    expect(hud('#playthrough-badge').textContent).toContain('REC');
    key('w'); frames(150);
    key(' '); frames(20); key(' ', 'keyup');
    key('a'); frames(40); key('a', 'keyup');
    frames(60); key('w', 'keyup'); frames(30);
    expect(internal.cash).toBeGreaterThan(0);
    const fee = internal.hud.onResubmit!();
    frames(5);
    hud('#playthrough-badge [data-pt=stop]').click();
    const recorded = pd().lastPlaythrough()!;
    expect(recorded.steps).toBeGreaterThan(250);
    expect(recorded.final.steps).toBe(recorded.steps);
    expect(recorded.actions).toEqual([expect.objectContaining({ kind: 'resubmit', fee })]);
    expect(recorded.final.cells.intact).toBeLessThan(Object.values(recorded.final.cells).reduce((a, b) => a + b, 0));
    expect(JSON.parse(localStorage.getItem('pd.playthrough.last')!).steps).toBe(recorded.steps);
    frames(1);
    expect(hud('#playthrough-badge').hidden).toBe(true);

    internal.hud.openDebug();
    hud('.debug-playthrough [data-pt=replay]').click();
    expect(hud('#debug-panel').hidden).toBe(true);
    // Held keys and ability presses during a replay never reach the run.
    key('s'); key('q');
    finishReplay();
    key('s', 'keyup');
    expect(status()).toMatchObject({ state: 'replaying', done: true, drift: [], step: recorded.steps });
    expect(hud('#playthrough-badge').textContent).toContain('MATCH');
    expect(internal.cash).toBe(recorded.final.cash);
    expect(pd().dozerSnapshot()).toMatchObject({ x: recorded.final.dozer.x, y: recorded.final.dozer.y, heading: recorded.final.dozer.heading });
    // A finished replay holds the simulation until it is left.
    const held = pd().snapshot().elapsed;
    frames(10);
    expect(pd().snapshot().elapsed).toBe(held);
    pd().playthroughControl('exit');
    expect(status().state).toBe('idle');
  });

  it('pauses, resumes and restarts a replay from the badge', () => {
    pd().startRecording();
    key('w'); frames(40); key('w', 'keyup');
    pd().stopRecording();
    pd().replayPlaythrough();
    frames(10);
    hud('#playthrough-badge [data-pt=toggle]').click();
    const paused = status().step;
    frames(10);
    expect(status()).toMatchObject({ paused: true, step: paused });
    expect(hud('#playthrough-badge').textContent).toContain('PAUSED');
    pd().playthroughControl('play');
    frames(5);
    expect(status().step).toBeGreaterThan(paused);
    // A frozen replay steps one recorded frame at a time, never past its end.
    internal.hud.onDebugToggle!('freeze', true);
    const frozen = status().step;
    internal.hud.onDebugStep!();
    expect(status().step).toBe(frozen + 1);
    internal.hud.onDebugToggle!('freeze', false);
    hud('#playthrough-badge [data-pt=restart]').click();
    expect(status()).toMatchObject({ state: 'replaying', step: 0 });
    finishReplay();
    expect(status().drift).toEqual([]);
    internal.hud.onDebugToggle!('freeze', true);
    internal.hud.onDebugStep!();
    expect(status().step).toBe(status().steps);
  });

  it('replays the final recovery strike after the last control without paying again', () => {
    game.setSession('challenge');
    pd().startRecording();
    frames(1);
    const roof = lastRoof();
    internal.hud.onTitle!();
    internal.frame(6);
    expect(roof.fullyDown).toBe(true);
    const recorded = pd().stopRecording()!;
    expect(recorded.actions).toContainEqual({ kind: 'rooftop', at: recorded.steps });
    pd().replayPlaythrough(JSON.stringify(recorded));
    const wallet = internal.career.profile.walletBalance;
    frames(1);
    const replayRoof = lastRoof();
    finishReplay();
    expect(replayRoof.fullyDown).toBe(true);
    expect(status().drift).toEqual([]);
    expect(internal.career.profile.walletBalance).toBe(wallet);
  });

  it('records a Time Challenge level from active play and replays it on that level', () => {
    game.setSession('challenge');
    expect(internal.mode).toBe('play');
    pd().startRecording();
    expect(internal.mode).toBe('play');
    key('w'); frames(30); key('w', 'keyup');
    const recorded = pd().stopRecording()!;
    expect(recorded.campaign).toMatchObject({ briefing: false, levelIndex: 0 });
    game.setSession('sandbox');
    pd().replayPlaythrough(JSON.stringify(recorded));
    expect(internal.campaign?.levelIndex).toBe(0);
    expect(internal.mode).toBe('play');
    finishReplay();
    expect(status().drift).toEqual([]);
  });

  it('rebuilds a county recording with its regional flavor in a fresh game on a legacy level link', async () => {
    // Recording and replay both rebuild the town. Only the two throwaway
    // layouts before these resets can use the showcase.
    const restoreForRecording = useSmallCountyLayouts();
    await internal.hud.onStart!({ kind: 'sandbox', season: 'summer', regionId: 'US-IA', countyIndex: 1, weather: 'clear', effects: 'on', mapSeed: 5 });
    restoreForRecording();
    pd().startRecording();
    frames(1);
    const recorded = pd().stopRecording()!;
    expect(recorded.rules).toMatchObject({ regionId: 'US-IA', countyIndex: 1 });
    const signatures = internal.town.buildings.filter(building => (building as { regionalSignature?: string }).regionalSignature).length;
    expect(signatures).toBeGreaterThan(0);
    // A new page on an old link: the overworld chunk has not been loaded by this game.
    history.replaceState(null, '', '/?mode=challenge&level=county');
    document.body.innerHTML = '<div id="game-root"></div><div id="hud-root"></div>';
    game.destroy();
    const restoreForReplay = useSmallCountyLayouts();
    game = await boot();
    restoreForReplay();
    internal = game as unknown as GameInternals;
    expect((internal as unknown as { overworld?: unknown }).overworld).toBeUndefined();
    pd().replayPlaythrough(JSON.stringify(recorded));
    await vi.waitFor(() => expect(status().state).toBe('replaying'));
    expect(internal.town.buildings.filter(building => (building as { regionalSignature?: string }).regionalSignature)).toHaveLength(signatures);
    finishReplay();
    expect(status().drift).toEqual([]);
  });

  it('saves a recording when the site is restarted, and reports a malformed replay file', async () => {
    pd().startRecording();
    key('w'); frames(20); key('w', 'keyup');
    key('r'); frames(1);
    expect(status().state).toBe('idle');
    expect(pd().lastPlaythrough()?.steps).toBeGreaterThan(0);
    expect(() => pd().replayPlaythrough('{"format":"other"}')).toThrow('Not a PERMIT DENIED playthrough file.');
    const file = hud('.debug-playthrough input[type=file]') as HTMLInputElement;
    Object.defineProperty(file, 'files', { configurable: true, value: [new File(['not json'], 'bad.json')] });
    file.dispatchEvent(new Event('change'));
    await vi.waitFor(() => expect(status().note).toMatch(/^Could not load replay/));
    frames(1);
    expect(hud('.debug-playthrough [data-pt-note]').textContent).toMatch(/^Could not load replay/);
  });
});

describe('career: escrow settlement and the Home Yard', () => {
  type Career = import('./career').CareerStore;
  interface CareerInternals {
    earn(amount: number): number;
    goHome(): Promise<void>;
    career: Career;
    escrow: number;
    loadout: { topSpeed: number };
    town: { home?: import('../world/town').HomeYardLayout };
  }
  const career = () => (internal as unknown as CareerInternals).career;
  const inner = () => internal as unknown as CareerInternals;
  const park = (zone: { x: number; y: number; w: number; d: number }) => {
    Object.assign(internal.dozer, { x: zone.x + zone.w / 2, y: zone.y + zone.d / 2, vx: 0, vy: 0 });
  };

  it('applies repeat pay when a previously unreadable district recovers before settlement', async () => {
    const { CountyProgress } = await import('./countyProgress');
    let blocked = true;
    let saved = JSON.stringify({ cleared: ['US-IL#6'] });
    const store = {
      getItem() { if (blocked) throw Error('reading blocked'); return saved; },
      setItem(_key: string, value: string) { saved = value; },
    };
    const host = internal as unknown as {
      countyProgress: InstanceType<typeof CountyProgress>;
      judgeCampaign(run: unknown): void;
      settlement: import('./career').Settlement;
    };
    host.countyProgress = new CountyProgress(store);
    await internal.hud.onStart!({ kind: 'challenge', season: 'summer', regionId: 'US-IL', countyIndex: 6, destinationId: 'gn-4883817',
      weather: 'clear', effects: 'on', mapSeed: 9 });
    expect(host.countyProgress.isCleared('US-IL', 6)).toBe(false);
    const before = career().profile.walletBalance;
    inner().earn(1000);
    blocked = false;
    internal.campaign!.complete = true;
    host.judgeCampaign(internal.campaign);
    expect(host.settlement.replayMul).toBe(0.5);
    expect(career().profile.walletBalance - before).toBe(host.settlement.payout);
    const restored = new CountyProgress(store);
    expect(restored.visited('gn-4883817')).toBe(true);
    expect(restored.totalCleared()).toBe(1);
    expect(restored.visited('gn-4887398')).toBe(true);
  });

  it('banks 20% of escrow when a Time Challenge run fails', async () => {
    game.setSession('challenge');
    internal.mode = 'play';
    const before = career().profile.walletBalance;
    expect(inner().earn(300)).toBe(300);
    internal.dozer.heat = 120;
    internal.step(SIM_DT);
    expect(internal.mode).toBe('results');
    expect(career().profile.walletBalance - before).toBe(60);
    internal.frame(5);
    // The career strip loads beside the boot.
    await vi.waitFor(() => {
      frames(1);
      expect(document.querySelector('.career-banked')?.textContent).toContain('+$60');
    });
  });

  it('never banks test-map, demo or brick-job escrow when the player switches to a real session', async () => {
    const before = career().profile.walletBalance;
    game.loadTestMap({ kind: 'asset', assetId: 'building:ranch', variant: 0 });
    inner().earn(800);
    game.setSession('sandbox');
    game.startJob();
    inner().earn(800);
    game.setSession('challenge');
    expect(career().profile.walletBalance).toBe(before);
    // The fresh real run that follows still pays.
    internal.mode = 'play';
    inner().earn(300);
    await inner().goHome();
    expect(career().profile.walletBalance - before).toBe(60);
  });

  it('banks 25% of a Sandbox run when the player bails out to the yard', async () => {
    const before = career().profile.walletBalance;
    inner().earn(800);
    await inner().goHome();
    expect(career().profile.walletBalance - before).toBe(200);
    expect(inner().town.home).toBeDefined();
    expect(location.search).toContain('home=1');
    // Proving-ground wrecks pay nothing.
    expect(inner().earn(500)).toBe(0);
    expect(inner().escrow).toBe(0);
  });

  it('opens the Heavy Shop on the apron, installs a purchase, and rolls out upgraded', async () => {
    await inner().goHome();
    career().bank(1_000_000, 0, 0.5);
    const stock = inner().loadout.topSpeed;
    park(inner().town.home!.apron);
    internal.step(SIM_DT);
    expect(internal.mode).toBe('shop');
    expect(career().profile.wearLevel).toBe(0);
    const shop = document.querySelector<HTMLElement>('.heavy-shop')!;
    expect(shop.hidden).toBe(false);
    shop.querySelector<HTMLButtonElement>('[data-buy-core="drivetrain"]')!.click();
    shop.querySelector<HTMLButtonElement>('[data-buy-core="drivetrain"]')!.click();
    expect(career().profile.coreUpgrades.drivetrain).toBe(2);
    shop.querySelector<HTMLButtonElement>('[data-shop-close]')!.click();
    expect(internal.mode).toBe('play');
    expect(inner().loadout.topSpeed).toBeGreaterThan(stock);
    // Rolled out clear of the apron: the shop does not reopen.
    internal.step(SIM_DT);
    expect(internal.mode).toBe('play');
  });

  it('demolishes a shop with the blade, files once, and restores without paying or losing the work order', async () => {
    const { RENEWAL_KEY, resetRenewal } = await import('./renewal');
    const host = internal as unknown as {
      town: import('../world/town').Town;
      rules: { homeYard: import('./session').HomeYardLayoutInputs };
      homeYard: import('./homeController').HomeYardController;
    };
    resetRenewal();
    await inner().goHome();
    const balance = career().profile.walletBalance;
    const front = host.town.buildings.find(b => b.lotId === 'vp.marisol')!;
    game.lookAtWorld(front.x + front.w * front.cellSize / 2, 137, -Math.PI / 2);
    key(' '); key('w');
    for (let i=0; i<380; i++) internal.step(SIM_DT);
    key('w','keyup'); key(' ','keyup');
    expect(front.cells.some(c=>c.hp < c.maxHp) || front.retired).toBe(true);
    expect(host.rules.homeYard.renewal!.pending).toHaveProperty(['vp.marisol']);
    expect(inner().escrow).toBe(0);
    expect(career().profile.walletBalance).toBe(balance);
    window.dispatchEvent(new Event('pagehide'));
    expect(JSON.parse(localStorage.getItem(RENEWAL_KEY)!).pending).toHaveProperty(['vp.marisol']);
    const stage = host.rules.homeYard.stage;
    await inner().goHome();
    expect(host.rules.homeYard.renewal!.lots['vp.marisol'].count).toBe(1);
    host.homeYard.read();
    document.querySelector<HTMLButtonElement>('#villa-map [data-go=restore]')!.click();
    expect(internal.mode).toBe('play');
    expect(host.rules.homeYard.stage).toBe(stage);
    expect(host.rules.homeYard.renewal!.lots['vp.marisol']).toMatchObject({count:1,phase:'open'});
    expect(career().profile.walletBalance).toBe(balance);
    expect(host.town.buildings.every(b => !b.fullyDown)).toBe(true);
    resetRenewal();
  }, 20000);

  it('unfolds the atlas from the Spruce Moose ramp', async () => {
    await inner().goHome();
    park(inner().town.home!.lowboy);
    internal.step(SIM_DT);
    expect(internal.mode).toBe('pause');
    // Dispatch is the atlas itself now: no setup page in between.
    await vi.waitFor(() => expect(document.querySelector('.atlas-macro')).not.toBeNull());
  });
});

describe('county checklist', () => {
  it('starts the local attraction directly and restores it on retry', { timeout: 120_000 }, async () => {
    await internal.hud.onStart!({ kind: 'challenge', season: 'summer', regionId: 'US-IL', countyIndex: 1,
      destinationId: 'gn-4243951', weather: 'clear', effects: 'on', mapSeed: 17 });
    frames(1);
    expect(internal.mode).toBe('play');
    expect(internal.town).toHaveProperty('exhibit.kind', 'cow');
    const seed = internal.town.seed;
    internal.frame(5);
    internal.hud.onMenu!();
    frames(1);
    expect(hud('.my-list').textContent).toContain('Gladys');
    expect(hud('.my-list').textContent).toContain('Optional');
    internal.hud.onRestart!();
    frames(1);
    expect(internal.town).toHaveProperty('exhibit.kind', 'cow');
    expect(internal.town.seed).toBe(seed);
    expect(internal.mode).toBe('play');
  });
});
