import type { Application, Graphics } from 'pixi.js';
import type { AudioBus } from '../audio/synth';
import { ParticlePool } from '../fx/particles';
import type { WorldRenderer } from '../render/WorldRenderer';
import { chutes, ease, fraction, landing, recovery } from '../render/airliftDraw';
import { findRooftop, RoofStrike } from '../sim/recovery';
import type { Dozer } from '../vehicle/dozer';
import { heightAt } from '../world/elevation';
import { depthKey, worldToScreen } from '../world/iso';
import type { Town } from '../world/town';

const SNATCH = 2.21;
const STRIKE = 3.12;
const FOLD = 3.16;
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
type Position = { x: number; y: number; z: number };

/** Two short cutaways outside the simulation clock. A departure owns exactly
 * one continuation. Finishing or skipping runs the identical structural ticks. */
export class Airlift {
  private phase: 'waiting' | 'drop' | 'landed' | 'return' | 'gone' = 'waiting';
  private next?: () => void;
  private strike?: RoofStrike;
  private skip = false;
  private panel?: HTMLElement;
  private viewport?: HTMLElement;
  private fx?: ParticlePool;
  private readonly still = window.matchMedia?.('(prefers-reduced-motion: reduce)').matches ?? false;
  private time = 0;
  private paid = false;
  readonly heap: Position;
  private pose: Position;
  private tilt = 0;
  private zoom = 1;
  constructor(
    private town: Town,
    private dz: Dozer,
    private award: (strike: RoofStrike) => number
  ) {
    const x = dz.x - 2.35,
      y = dz.y + 2.35,
      field = town.network.grade;
    this.heap = { x, y, z: field ? heightAt(field, x, y) : 0 };
    this.pose = { x: dz.x, y: dz.y, z: dz.elev ?? 0 };
  }
  get active() {
    return this.phase === 'drop' || this.phase === 'return';
  }
  playing(mode: string, elapsed: number) {
    if (this.phase === 'waiting' && mode === 'play') this.phase = elapsed ? 'landed' : 'drop';
    return this.active;
  }
  get departed() {
    return this.phase === 'gone';
  }
  landForRecording() {
    this.phase = 'landed';
  }
  recover(dz: Dozer, next: () => void) {
    if (this.phase === 'return') return true;
    if (this.phase !== 'landed') return false;
    this.dz = dz;
    this.phase = 'return';
    this.time = 0;
    this.skip = false;
    this.next = next;
    const hit = findRooftop(this.town, this.dz);
    if (hit) this.strike = new RoofStrike(hit);
    return true;
  }
  discard() {
    this.panel?.remove();
    this.panel = undefined;
    this.viewport?.classList.remove('wide-shot');
    this.viewport = undefined;
  }
  private open(app: Application, hud: HTMLElement, renderer: WorldRenderer) {
    this.viewport = app.canvas.parentElement ?? undefined;
    this.viewport?.classList.add('wide-shot');
    app.resize();
    this.zoom = renderer.zoom;
    const panel = document.createElement('div');
    panel.className = 'airlift';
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
  frame(dt: number, skip: boolean, app: Application, hud: HTMLElement, r: WorldRenderer, audio: AudioBus) {
    if (!this.panel) this.open(app, hud, r);
    const fx = this.fx!,
      drop = this.phase === 'drop',
      d = this.dz;
    const duration = drop ? FOLD : this.strike ? 5.34 : 3.54;
    const old = this.time;
    const fast = skip || this.skip;
    const t = (this.time = fast ? duration : Math.min(duration, old + dt * (this.still ? 5 : 1)));
    const cue = (at: number) => !fast && old <= at && t > at;
    const { width, height } = app.renderer;
    const z = d.elev ?? 0;
    const home = worldToScreen(d.x, d.y, z);
    let focus = home;
    let shake = 0;
    if (drop) {
      const landing = ease((t - 1.82) / 1.26);
      r.zoom = this.still ? this.zoom : mix(Math.min(1.38, width / 348, height / 412), this.zoom, landing);
      focus = { x: home.x, y: home.y - (this.still ? 0 : (1 - landing) * (73 + 185 * (1 - fraction(t / 1.92)))) };
      if (cue(0)) audio.noiseBurst(1.5, 0.095, 590);
      if (cue(1.92)) {
        audio.impact(1.55);
        fx.radialDust(d.x, d.y, 2.5, 26);
      }
      if (cue(2.16)) audio.noiseBurst(0.64, 0.125, 390);
      if (t > 1.92) shake = 5 * Math.exp(-(t - 1.92) * 12);
    } else {
      const dx = Math.cos(d.heading),
        dy = Math.sin(d.heading);
      const target = this.strike?.hit;
      const launch = fraction((t - SNATCH) / (STRIKE - SNATCH));
      const fly = 1 - (1 - launch) ** 2;
      const scrape = fraction((t - STRIKE) / 0.48);
      const tail = fraction((t - (target ? STRIKE + 0.43 : SNATCH)) / 0.72);
      const jolt = Math.sin(launch * Math.PI);
      const pull = ease((t - 1.45) / 1.43);
      const endZoom = target
        ? Math.min(1.12, height / (target.top * 14 + 200), width / 430)
        : Math.min(width / 355, 1.2);
      r.zoom = this.still ? this.zoom : mix(Math.min(1.35, width / 380, height / 380), endZoom, pull);
      const rim = target ? Math.min(target.exit, target.enter + 1) : 0;
      const across = target ? Math.min(10, target.exit - rim) : 0;
      const dist = rim * fly + across * scrape;
      const top = (target?.top ?? z) + 0.25;
      const lag = Math.min(rim, 4) * jolt;
      const pan = worldToScreen(d.x + (dist - lag) * dx, d.y + (dist - lag) * dy, mix(z, top, fly));
      const fall = ease((t - STRIKE - 0.42) / 0.82);
      focus = { x: pan.x, y: pan.y - 54 * (1 - fly) + (top - z) * 7 * fall };
      const exit = (tail * tail * 2 * (width + height)) / (r.zoom * 22);
      this.pose = {
        x: d.x + (dist + exit) * dx,
        y: d.y + (dist + exit) * dy,
        z:
          mix(z, top, fly) +
          4 * jolt +
          0.45 * Math.abs(Math.sin(scrape * 9.42)) +
          exit * 0.27 +
          Math.min(5, exit * 0.3),
      };
      this.tilt =
        -1.06 * Math.sin(launch * Math.PI * 2) * (1 - launch) + 0.18 * Math.sin(scrape * Math.PI * 5) + tail * 5.9;
      if (cue(0.07)) {
        audio.blip(315, 0.2, 0.09, 'sine');
        audio.noiseBurst(0.83, 0.19, 2300);
      }
      if (cue(1.2)) {
        audio.noiseBurst(1.06, 0.29, 280);
        audio.blip(78, 0.89, 0.22, 'sawtooth');
      }
      if (cue(SNATCH)) {
        audio.clatter(1, 'metal');
        audio.blip(470, 0.27, 0.12, 'triangle');
        audio.noiseBurst(0.54, 0.19, 900);
      }
      if (t > SNATCH) shake = 10 * Math.exp(-(t - SNATCH) * 10);
      if (this.strike && t >= STRIKE) {
        if (cue(STRIKE)) {
          audio.collapse(2);
          audio.clatter(1, 'metal');
        }
        shake += 7 * Math.exp(-(t - STRIKE) * 4);
        if (scrape < 1) fx.burst('spark', this.pose.x, this.pose.y, top - z, 0.65);
        this.strike.advance(this.town, d, fx, ease((t - STRIKE - 0.33) / 1.06));
        if (!this.paid && this.strike.done) {
          this.paid = true;
          const amount = this.award(this.strike);
          if (amount) {
            this.panel!.querySelector('span')!.textContent = 'ROOFTOP BONUS  +$' + amount.toLocaleString('en-US');
            if (!fast) audio.cash();
          }
        }
      }
      if (this.still) {
        focus = home;
        this.pose = { x: d.x, y: d.y, z };
        this.tilt = 0;
      }
    }
    if (this.still) shake = 0;
    r.camX = focus.x * r.zoom;
    r.camY = focus.y * r.zoom;
    r.layout(width, height, Math.sin(87 * t) * shake, Math.cos(63 * t) * shake);
    fx.step(Math.min(dt, 0.075));
    r.draw(this.town, d, fx, [], dt);
    if (t < duration) return;
    this.discard();
    this.fx = undefined;
    app.resize();
    this.phase = drop ? 'landed' : 'gone';
    const next = this.next;
    this.next = undefined;
    next?.();
  }
  paint(g: Graphics) {
    g.clear();
    if (this.phase === 'drop') landing(g, this.dz, this.heap, this.time, this.still);
    else if (this.phase === 'return') recovery(g, this.dz, this.pose, this.time, this.tilt, this.still);
  }
  submitHeap(submit: (depth: number, run: (g: Graphics) => void) => void) {
    if (this.phase !== 'landed' && this.phase !== 'return') return;
    const p = this.heap;
    submit(depthKey(p.x, p.y, p.z) + 200, (g) => chutes(g, p));
  }
}
