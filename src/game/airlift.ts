import type { Application, Graphics } from 'pixi.js';
import type { AudioBus } from '../audio/synth';
import { ParticlePool } from '../fx/particles';
import type { WorldRenderer } from '../render/WorldRenderer';
import { chutes, ease, fraction, landing } from '../render/airliftDraw';
import type { Survival } from '../sim/survival';
import { findRooftop, RoofStrike } from '../sim/recovery';
import type { Dozer } from '../vehicle/dozer';
import { heightAt } from '../world/elevation';
import { depthKey, worldToScreen } from '../world/iso';
import type { Town } from '../world/town';

const RELEASE = 0.94;
const TOUCHDOWN = RELEASE + 1.92;
const HUD_START = TOUCHDOWN + 0.32;
export const DROP_SECONDS = HUD_START + 1.04;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
type Position = { x: number; y: number; z: number };

/** The arrival drop. Victory extraction belongs exclusively to Encore. */
export class Airlift {
  private phase: 'waiting' | 'drop' | 'landed' = 'waiting';
  private skip = false;
  private panel?: HTMLElement;
  private viewport?: HTMLElement;
  private fx?: ParticlePool;
  private readonly still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  private time = 0;
  readonly heap: Position;
  private skyHeight = 0;
  private shadowRun = 0;
  constructor(
    private town: Town,
    private dz: Dozer
  ) {
    const x = dz.x - 2.35,
      y = dz.y + 2.35,
      field = town.network.grade;
    this.heap = { x, y, z: field ? heightAt(field, x, y) : 0 };
  }
  get active() {
    return this.phase === 'drop';
  }
  get arriving() {
    return this.phase === 'drop';
  }
  get hudProgress() {
    if (!this.arriving) return 1;
    return this.still ? ease(this.time / DROP_SECONDS) : ease((this.time - HUD_START) / (DROP_SECONDS - HUD_START));
  }
  get carrying() {
    return this.active && !this.still && this.time < RELEASE + 3;
  }
  playing(mode: string, elapsed: number) {
    if (this.phase === 'waiting' && mode === 'play') this.phase = elapsed ? 'landed' : 'drop';
    return this.active;
  }
  landForRecording() {
    this.phase = 'landed';
  }
  /** The original flight ran between fixed steps. Replay its collapse without banking again. */
  static replayStrike(town: Town, dz: Dozer) {
    const hit = findRooftop(town, dz);
    if (hit) new RoofStrike(hit).advance(town, dz, new ParticlePool(), 1);
  }
  discard() {
    this.panel?.parentElement?.style.removeProperty('--arrival');
    this.panel?.remove();
    this.panel = undefined;
    this.viewport?.classList.remove('wide-shot');
    this.viewport = undefined;
  }
  private open(app: Application, hud: HTMLElement, renderer: WorldRenderer) {
    this.viewport = app.canvas.parentElement ?? undefined;
    this.viewport?.classList.toggle('wide-shot', !this.still);
    app.resize();
    const panel = document.createElement('div');
    panel.className = 'airlift arrival';
    panel.innerHTML = '<span role="status"></span><button type="button">Skip ▸</button>';
    panel.querySelector('button')!.onclick = () => {
      this.skip = true;
    };
    this.panel = panel;
    hud.appendChild(panel);
    this.fx = new ParticlePool();
    renderer.cashPopups.clear();
    renderer.encore = undefined;
    renderer.survival = undefined;
  }
  frame(
    dt: number,
    skip: boolean,
    app: Application,
    hud: HTMLElement,
    r: WorldRenderer,
    audio: AudioBus,
    followZoom: number,
    survival?: Survival
  ) {
    if (!this.panel) this.open(app, hud, r);
    const fx = this.fx!,
      d = this.dz;
    const duration = DROP_SECONDS;
    const old = this.time;
    const fast = skip || this.skip;
    const t = (this.time = fast ? duration : Math.min(duration, old + dt * (this.still ? 5 : 1)));
    const cue = (at: number) => !fast && old <= at && t > at;
    // Keep the full canvas until the deck covers its reserved space. Resize
    // before the final layout, so Pixi never stretches a wide shot into play.
    if (t >= duration) {
      this.discard();
      app.resize();
    }
    const { width, height } = app.renderer;
    let viewHeight = height;
    const z = d.elev ?? 0;
    const home = worldToScreen(d.x, d.y, z);
    let focus = home;
    let shake = 0;
    {
      const reveal = this.hudProgress;
      if (this.panel) {
        // A touch HUD floats above the map and has no reserved deck height.
        const deck =
          this.still || r.noHud ? 0 : (hud.querySelector<HTMLElement>('.instrument-deck')?.offsetHeight ?? 0);
        viewHeight -= reveal * deck;
        hud.style.setProperty('--arrival', String(reveal));
      }
      if (reveal > 0) r.survival = survival;
      const passZoom = Math.min(1, width / 740, height / 490);
      const fallZoom = Math.min(1.38, width / 348, height / 412);
      const lift = ease((t - 0.58) / 1.18);
      const settle = ease((t - TOUCHDOWN + 0.14) / (DROP_SECONDS - TOUCHDOWN + 0.14));
      r.zoom = this.still ? followZoom : mix(mix(passZoom, fallZoom, lift), followZoom, settle);
      const aim = worldToScreen(d.x, d.y, z + 0.4);
      const rise = 73 + 185 * (1 - fraction((t - RELEASE) / (TOUCHDOWN - RELEASE)));
      focus = this.still ? aim : { x: home.x, y: mix(home.y - lift * rise, aim.y, settle) };
      this.skyHeight = height / r.zoom;
      // Traverse the projected viewport in the same time for any heading.
      const dir = worldToScreen(Math.cos(d.heading), Math.sin(d.heading));
      this.shadowRun = Math.min(
        (width / passZoom / 2 + 440) / Math.abs(dir.x),
        (height / passZoom / 2 + 230) / Math.abs(dir.y)
      );
      if (!this.still && cue(0)) this.flyby(audio);
      if (cue(RELEASE)) audio.noiseBurst(1.5, 0.095, 590);
      if (cue(TOUCHDOWN)) {
        audio.impact(1.55);
        fx.radialDust(d.x, d.y, 2.5, 26);
      }
      if (cue(TOUCHDOWN + 0.24)) audio.noiseBurst(0.64, 0.125, 390);
      if (t > TOUCHDOWN) shake = 5 * Math.exp(-(t - TOUCHDOWN) * 12);
    }
    if (this.still) shake = 0;
    r.camX = focus.x * r.zoom;
    r.camY = focus.y * r.zoom;
    r.layout(width, viewHeight, Math.sin(87 * t) * shake, Math.cos(63 * t) * shake);
    fx.step(Math.min(dt, 0.075));
    r.draw(this.town, d, fx, [], dt);
    if (t < duration) return;
    this.fx = undefined;
    this.phase = 'landed';
  }
  private flyby(audio: AudioBus) {
    audio.noiseBurst(1.06, 0.29, 280);
    audio.blip(78, 0.89, 0.22, 'sawtooth');
  }
  paint(g: Graphics) {
    g.clear();
    if (this.arriving) landing(g, this.dz, this.heap, this.time - RELEASE, this.skyHeight, this.shadowRun);
  }
  submitHeap(submit: (depth: number, run: (g: Graphics) => void) => void) {
    if (this.phase !== 'landed' && !(this.arriving && !this.carrying)) return;
    const p = this.heap;
    submit(depthKey(p.x, p.y, p.z) + 200, (g) => (this.town.wreckage?.silk ?? chutes)(g, p));
  }
}
