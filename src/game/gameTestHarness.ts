import { afterEach, beforeAll, beforeEach, onTestFinished, vi } from 'vitest';
import '../render/domTestShims';
import { TERMS_KEY, TERMS_VERSION } from '../privacy/state';
import { createBuildingFromArchetype } from '../structure/building';
import { ArcadeRun } from './arcade';
import * as rural from '../world/rural';
import { createTown } from '../world/town';
import { SIM_DT } from './constants';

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
  readonly acc: number;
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

export let game: Game;
export let internal: GameInternals;
export const key = (k: string, type: 'keydown' | 'keyup' = 'keydown') => window.dispatchEvent(new KeyboardEvent(type, { key: k }));
export const frames = (n: number, dt = SIM_DT) => { for (let i = 0; i < n; i++) internal.frame(dt); };
export const hud = (selector: string) => document.querySelector<HTMLElement>(`#hud-root ${selector}`)!;

/** Put one final three-story property directly along the recovery flight path. */
export function lastRoof() {
  const { x, y, heading } = internal.dozer;
  const roof = createBuildingFromArchetype('rowhouse-unit', 'LAST', x + Math.cos(heading) * 12 - 1, y + Math.sin(heading) * 12 - 1);
  internal.town.buildings = [roof];
  internal.arcade = new ArcadeRun(internal.town as import('../world/town').Town);
  return roof;
}

export async function bootGame() {
  game = await boot();
  internal = game as unknown as GameInternals;
}

// Replay and career drive Game and the HUD on every frame. Their headless
// application never presents the Pixi world layer, even after a restart.
export function skipWorldPaint() {
  beforeEach(async () => {
    const { WorldRenderer } = await import('../render/WorldRenderer');
    const draw = vi.spyOn(WorldRenderer.prototype, 'draw').mockImplementation(() => {});
    onTestFinished(() => { draw.mockRestore(); });
  });
}

// These suites drive the real game, input and HUD. Build a fresh three-property
// layout for control flows. Restore the generator for tests of regional
// geometry and recorded map generation. No mutable town or game survives a test.
type Layout = 'county' | 'showcase' | 'ranch' | 'challenge' | 'home';

export async function startTestGame(layout: Layout) {
  const mode = layout === 'challenge' ? 'challenge' : 'sandbox';
  const url = layout === 'home' ? '/?home=1' : layout === 'ranch' ? '/?sandbox=1&ranch=1'
    : '/?mode=' + mode + '&level=county&seed=7';
  history.replaceState(null, '', url);
  document.body.innerHTML = '<div id="game-root"></div><div id="hud-root"></div>';
  // Yield outside the simulation so Windows workers can acknowledge results.
  await new Promise<void>(resolve => setTimeout(resolve, 0));
  const restore = layout === 'showcase' || layout === 'challenge' ? useSmallCountyLayouts() : undefined;
  try { await bootGame(); } finally { restore?.(); }
}

export function setupGame(layout: Layout) {
  beforeEach(() => startTestGame(layout));
  afterEach(() => game?.destroy());
}

export function useSmallCountyLayouts(host?: 'landmark') {
  const layout = vi.spyOn(rural, 'generateRuralLayout').mockImplementation(
    (district, seed, topology = 'county', campaign, environment) => {
      const town = createTown({ district: 'classic', seed, showcase: true, season: environment?.season });
      if (host === 'landmark') {
        // Let the real exhibit installer refit a fresh commercial lot.
        const shop = town.buildings[1]!;
        shop.lotId = town.lots[1]!.id;
        shop.campaignLandmark = true;
      }
      return { ...town, district, topology, campaignLevel: campaign?.id, biome: environment?.biome ?? town.biome };
    },
  );
  let active = true;
  const restore = () => {
    if (active) layout.mockRestore();
    active = false;
  };
  onTestFinished(restore);
  return restore;
}
