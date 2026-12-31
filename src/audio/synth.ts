import type { Stage } from './stage';
import type { AuthorityCue } from '../game/authority';
import type { WorldEvent } from '../structure/types';
import type { WeatherDetail, WeatherKind } from '../world/season';

/**
 * Lowpass corner for each weather bed: hiss for rain and snow, a lower rustle for leaves, a
 * low wind moan for a dust storm, a fuller roar for a downpour, a thin dry air for heat.
 */
const AMBIENT_FILTER: Record<Exclude<WeatherKind, 'clear'>, number> = {
  rain: 900,
  flurries: 1400,
  leaves: 600,
  dust: 340,
  downpour: 1300,
  shimmer: 2600,
};
/** Loudness of a bed against rain: wind and a downpour fill the mix, heat is nearly silent. */
const AMBIENT_LEVEL: Partial<Record<WeatherKind, number>> = { dust: 1.5, downpour: 1.8, shimmer: 0.15 };

/** Machine-break cues: how soon one may repeat, and how long its voice rings. */
const CUES = {
  hiss: { cooldown: 0.22, ring: 0.5 },
  crunch: { cooldown: 0.14, ring: 0.22 },
  snap: { cooldown: 0.1, ring: 0.12 },
  yard: { cooldown: 0.085, ring: 0.14 },
  splash: { cooldown: 0.32, ring: 0.74 },
} as const;
export type MachineCue = keyof typeof CUES;
/** Machine voices allowed to ring at once; a collapsing plant room asks for dozens in one step. */
export const MACHINE_VOICES = 3;

/**
 * Keeps a burst of machine-break events from stacking into clipping: each cue has a cooldown,
 * and only `MACHINE_VOICES` may ring together. Pure bookkeeping over the audio clock.
 */
export class CueGate {
  private readonly last = new Map<MachineCue, number>();
  private ringing: number[] = [];
  private clock = 0;

  /** True when the cue may sound at `now` (seconds); admitting it books a voice. */
  admit(cue: MachineCue, now: number): boolean {
    // A clock that ran backwards is a fresh audio context: nothing from the old one is still ringing.
    if (now < this.clock) {
      this.last.clear();
      this.ringing = [];
    }
    this.clock = now;
    this.ringing = this.ringing.filter((end) => end > now);
    const last = this.last.get(cue);
    if (last !== undefined && now - last < CUES[cue].cooldown) return false;
    if (this.ringing.length >= MACHINE_VOICES) return false;
    this.last.set(cue, now);
    this.ringing.push(now + CUES[cue].ring);
    return true;
  }
}

export type ShopCue = 'wrench' | 'spray' | 'latch' | 'construction';

export class AudioBus {
  constructor(private gameplay = true) {}

  /** Keep the context unlocked by the menu gesture, including its saved mix. */
  enterGame() {
    this.gameplay = true;
    this.stage?.stopPreview();
    void this.stage?.warm();
  }

  private loading?: Promise<Stage | undefined>;
  private stage?: Stage;
  private get audible() {
    return !this.muted && this.ctx?.state === 'running';
  }

  get live() {
    return this.audible ? this.stage : undefined;
  }

  // The machine bank also holds the desk and shop sounds.
  private get machineStage() {
    const stage = this.live;
    return stage?.ready('idle') ? stage : undefined;
  }

  /** Never hold a gesture or the simulation while loading effects. If the device
   * rejects a bank the existing synthesizer remains available for that group. */
  private loadStage() {
    const ctx = this.ctx,
      master = this.master;
    if (!ctx?.decodeAudioData || !ctx.createStereoPanner || !master) return;
    return (this.loading ??= import('./stage')
      .then(({ Stage }) => {
        const stage = (this.stage = new Stage(ctx, master));
        stage.connectSynth(this.engineGain, this.grindGain, this.ambientGain);
        if (this.gameplay) void stage.warm();
        return stage;
      })
      .catch(() => undefined));
  }

  async mixer(host: HTMLElement) {
    await this.unlock();
    const stage = await this.loadStage();
    if (!host.isConnected) return;
    if (stage) {
      try {
        const panel = await import('./panel');
        if (host.isConnected) panel.mount(host, stage, () => this.muted);
      } catch {
        host.textContent = 'Sound mixer unavailable';
      }
    } else host.textContent = 'Audio output unavailable';
  }

  private nextWash = 0;
  private nextCrackle = 0;
  private nextSlide = 0;
  private readonly machineGate = new CueGate();
  private ctx: AudioContext | null = null;
  private master: GainNode | null = null;
  private engine: OscillatorNode | null = null;
  private engineGain: GainNode | null = null;
  private grindGain: GainNode | null = null;
  private noiseBuf: AudioBuffer | null = null;
  muted = false;
  private started = false;
  private ambientGain: GainNode | null = null;
  private ambientFilter: BiquadFilterNode | null = null;
  private ambientKind: WeatherKind | 'off' = 'off';
  private ambientDetail: WeatherDetail = 'off';

  /** Safari also reports "interrupted" after calls. Retry denied resumes on user gestures. */
  async recover(): Promise<void> {
    const ctx = this.ctx;
    if (!ctx || ctx.state === 'running' || ctx.state === 'closed') return;
    try {
      await ctx.resume();
    } catch {
      /* Try again on the next gesture. */
    }
  }

  async unlock(): Promise<void> {
    if (this.started) return this.recover();
    this.started = true;
    try {
      await this.startAudio();
    } catch {
      // WebKit may expose AudioContext even without an available output
      // device. Keep menu input usable and avoid allocating a graph per tap.
      const context = this.ctx;
      this.ctx = null;
      if (context && context.state !== 'closed') await context.close().catch(() => {});
    }
  }

  private async startAudio(): Promise<void> {
    const Ctx =
      window.AudioContext || (window as unknown as { webkitAudioContext: typeof AudioContext }).webkitAudioContext;
    const ctx = (this.ctx = new Ctx());
    const master = (this.master = ctx.createGain());
    master.gain.value = this.muted ? 0 : 0.22;
    master.connect(ctx.destination);
    this.noiseBuf = this.makeNoise(ctx);

    // The three fallback beds start silent and share the same signal path.
    const bed = (source: AudioScheduledSourceNode, type: BiquadFilterType, frequency: number) => {
      const filter = ctx.createBiquadFilter();
      filter.type = type;
      filter.frequency.value = frequency;
      if (type === 'bandpass') filter.Q.value = 0.7;
      const gain = ctx.createGain();
      gain.gain.value = 0;
      source.connect(filter);
      filter.connect(gain);
      gain.connect(master);
      source.start();
      return { filter, gain };
    };
    const loop = () => {
      const source = ctx.createBufferSource();
      source.buffer = this.noiseBuf;
      source.loop = true;
      return source;
    };
    this.engine = ctx.createOscillator();
    this.engine.type = 'sawtooth';
    this.engine.frequency.value = 42;
    this.engineGain = bed(this.engine, 'lowpass', 280).gain;
    this.grindGain = bed(loop(), 'bandpass', 900).gain;
    const ambient = bed(loop(), 'lowpass', 500);
    this.ambientGain = ambient.gain;
    this.ambientFilter = ambient.filter;
    if (ctx.state === 'suspended') await ctx.resume();
    void this.loadStage();
  }

  setMuted(muted: boolean): void {
    this.muted = muted;
    if (muted) this.hush(true);
    if (this.master) this.master.gain.value = muted ? 0 : 0.22;
  }

  toggleMute(): boolean {
    this.setMuted(!this.muted);
    return this.muted;
  }

  engineLevel(speed: number, heat: number, load = 0): void {
    if (this.stage?.ready('idle')) return;
    if (!this.engine || !this.engineGain || !this.ctx) return;
    const now = this.ctx.currentTime;
    this.engine.frequency.setTargetAtTime(38 + speed * 9 + heat * 0.2 - load * 6, now, 0.08);
    this.engineGain.gain.setTargetAtTime(0.04 + Math.min(0.12, speed * 0.012 + load * 0.06), now, 0.08);
  }

  grindLevel(amount: number): void {
    if (!this.grindGain || !this.ctx) return;
    if (this.stage?.ready('idle')) return;
    this.grindGain.gain.setTargetAtTime(Math.min(0.16, amount), this.ctx.currentTime, 0.05);
  }

  onHush?: () => void;
  get siteOutput() {
    return this.ctx && this.master && this.noiseBuf
      ? { ctx: this.ctx, master: this.stage?.buses.world ?? this.master, noise: this.noiseBuf }
      : undefined;
  }

  hush(all = false): void {
    this.stage?.hush(all);
    this.onHush?.();
    this.onHush = undefined;
    if (!this.ctx) return;
    const now = this.ctx.currentTime;
    this.engineGain?.gain.setTargetAtTime(0, now, 0.04);
    this.grindGain?.gain.setTargetAtTime(0, now, 0.04);
    this.ambientGain?.gain.setTargetAtTime(0, now, 0.08);
    this.ambientKind = 'off';
  }

  /** Season bed. Mute, Off, and Reduced stay quieter. It does not change the simulation. */
  syncAmbient(kind: WeatherKind, detail: WeatherDetail): void {
    if (!this.ctx || !this.ambientGain || !this.ambientFilter || this.muted) return;
    const active = this.stage?.ready('rain') || detail === 'off' || kind === 'clear' ? 'off' : kind;
    if (active === this.ambientKind && detail === this.ambientDetail) return;
    this.ambientDetail = detail;
    this.ambientKind = active;
    const now = this.ctx.currentTime;
    if (active === 'off') {
      this.ambientGain.gain.setTargetAtTime(0, now, 0.2);
      return;
    }
    const gain = (detail === 'reduced' ? 0.012 : 0.028) * (AMBIENT_LEVEL[active] ?? 1);
    this.ambientFilter.frequency.setTargetAtTime(AMBIENT_FILTER[active], now, 0.2);
    this.ambientGain.gain.setTargetAtTime(gain, now, 0.3);
  }

  events(
    events: WorldEvent[],
    d: import('../vehicle/dozer').Dozer,
    view: import('./acoustics').View,
    fuse: number,
  ) {
    if (!events.length || !this.ctx || this.muted) return;
    const stage = this.live;
    if (stage?.ready('tower') && stage.ready('idle')) return stage.events(events, d, view);
    const kinds = new Set<string>();
    for (const e of events) {
      if (kinds.has(e.kind)) continue;
      kinds.add(e.kind);
      switch (e.kind) {
        case 'impact':
          this.impact(e.mag);
          break;
        case 'chip':
          if (e.mag > 0.5) this.impact(0.3);
          break;
        case 'rubble-hit':
        case 'spark':
          this.clatter(e.mag, e.material);
          break;
        case 'scrape':
          this.scrape(e.mag, e.material);
          break;
        case 'breach':
          this.breakMat(e.mag, e.material);
          break;
        case 'collapse':
        case 'blast':
          this.collapse(e.mag);
          break;
        case 'touchdown':
          this.trackSlam(e.mag);
          break;
        case 'blade-drop':
          this.bladeThud(e.mag);
          break;
        case 'track-bind':
          this.trackBind(e.mag);
          break;
        case 'crush':
          this.crunch(e.mag);
          break;
        case 'fuse':
          this.fuseHiss(fuse);
          break;
        case 'fireball':
          this.fireball(e.mag);
          break;
        case 'blackout':
          this.gridDown();
          break;
        case 'snap':
          this.yardBreak(e.yardCue);
          break;
        case 'machine-break':
          if (e.fx === 'refrigerant') this.refrigerantHiss(e.mag);
          else if (e.fx === 'soot') this.ductCrunch(e.mag);
          else this.electricSnap(e.mag);
          break;
      }
    }
  }

  /** Both tracks hit together, followed by the low chassis resonance and short steel rattle. */
  trackSlam(mag: number): void {
    this.blip(49, 0.38, 0.12 + mag * 0.075, 'sine');
    this.blip(94, 0.106, mag * 0.068, 'triangle');
    this.noiseBurst(0.18, 0.14 + mag * 0.05, 255);
    this.noiseBurst(0.072, mag * 0.045, 1420);
  }

  impact(mag: number): void {
    const s = this.machineStage;
    if (s) {
      s.play('clack', 'wreck', 0.75 + 0.35 * mag, 0.6);
      return;
    }
    this.blip(80, 0.09, mag * 0.18, 'square');
    this.noiseBurst(0.08, mag * 0.2, 400);
  }

  breakMat(mag: number, material?: string): void {
    const s = this.live;
    if (s?.ready('tower')) {
      s.play(material === 'metal' ? 'tin' : 'split', 'wreck', 0.74 + mag * 0.36);
      return;
    }
    const masonry = material === 'brick' || material === 'concrete';
    this.noiseBurst(masonry ? 0.48 : 0.14, 0.16 + mag * 0.08, masonry ? 760 : 1200);
    if (masonry) {
      for (let i = 1; i <= 5; i++) this.blip(270 + i * 83, 0.065, 0.06 / i, 'triangle', i * i * 0.022);
    }
    this.blip(140, 0.07, 0.08, 'triangle');
  }

  collapse(mag: number): void {
    const s = this.live;
    if (s?.ready('tower')) {
      s.play('tower', 'wreck', 0.75 + mag * 0.4);
      return;
    }
    this.blip(48, 0.35, 0.2 + mag * 0.04, 'sine');
    this.noiseBurst(0.32, 0.22, 180);
  }

  scrape(mag: number, material?: string): void {
    const freq = material === 'metal' ? 1400 : material === 'wood' ? 700 : 420;
    this.noiseBurst(0.07, Math.min(0.12, 0.04 + mag * 0.08), freq);
  }

  clatter(mag: number, material?: string): void {
    const s = this.machineStage;
    if (s) {
      s.play(material === 'wood' ? 'knock' : 'clack', 'wreck', 0.54 + 0.45 * mag);
      return;
    }
    const freq = material === 'metal' ? 900 : material === 'wood' ? 260 : 180;
    this.blip(freq, 0.05, Math.min(0.1, 0.03 + mag * 0.05), 'triangle');
    this.noiseBurst(0.06, Math.min(0.1, mag * 0.07), freq * 0.6);
  }

  /** The blade's cutting edge landing: a dull low thump with a short grit tail. */
  bladeThud(mag: number): void {
    const s = this.machineStage;
    if (s) {
      s.bladeSound();
      return;
    }
    this.blip(58, 0.12, Math.min(0.12, 0.05 + mag * 0.06), 'sine');
    this.noiseBurst(0.05, Math.min(0.08, mag * 0.08), 260);
  }

  trackBind(mag: number): void {
    const s = this.machineStage;
    if (s) {
      s.play('pump', 'machine', 0.25, 0.55);
      return;
    }
    this.blip(82 + mag * 16, 0.32, 0.07, 'sawtooth');
    this.noiseBurst(0.15, 0.045, 1100);
  }

  private machineCue(cue: MachineCue): boolean {
    return !!this.ctx && !!this.master && !this.muted && this.machineGate.admit(cue, this.ctx.currentTime);
  }

  /** Limit a whole run of breaking boards to a short rattle. The pool starts
   * with a hollow thump, then a brighter spray over a low breaking wave. */
  yardBreak(cue: WorldEvent['yardCue']): void {
    if (!cue || !this.machineCue(cue === 'splash' ? 'splash' : 'yard')) return;
    if (cue === 'splash') {
      this.blip(112, 0.16, 0.12, 'sine');
      this.noiseBurst(0.72, 0.24, 580);
      this.noiseBurst(0.38, 0.13, 3450);
    } else if (cue === 'glass') {
      this.blip(2290, 0.12, 0.054, 'triangle');
      this.noiseBurst(0.12, 0.12, 7900);
    } else if (cue === 'wood') this.breakMat(0.48);
    else this.clatter(0.76, cue);
  }

  refrigerantHiss(mag: number): void {
    if (this.machineCue('hiss')) this.noiseBurst(0.5, 0.07 + 0.018 * mag, 5200);
  }

  /** Hollow sheet-metal ductwork folding: a boxy knock with a short tinny rattle. */
  ductCrunch(mag: number): void {
    if (!this.machineCue('crunch')) return;
    this.blip(190, 0.09, Math.min(0.09, 0.04 + mag * 0.04), 'square');
    this.blip(312, 0.06, Math.min(0.05, 0.02 + mag * 0.02), 'triangle');
    this.noiseBurst(0.13, Math.min(0.1, 0.05 + mag * 0.04), 640);
  }

  /** A conductor shorting: one sharp crack and a brief mains buzz. */
  electricSnap(mag: number): void {
    if (!this.machineCue('snap')) return;
    this.noiseBurst(0.03, Math.min(0.12, 0.07 + mag * 0.04), 6000);
    this.blip(120, 0.07, Math.min(0.06, 0.03 + mag * 0.02), 'sawtooth');
  }

  gridDown(): void {
    this.electricSnap(1.3);
    this.blip(120, 0.42, 0.08, 'sawtooth');
    this.blip(65, 0.53, 0.055, 'sine', 0.22);
  }

  fuseHiss(seconds: number): void {
    this.noiseBurst(0.57, 0.065, 3900);
    this.noiseBurst(0.37, 0.095, 5800, seconds * 0.65);
  }

  fireball(mag: number): void {
    const s = this.live;
    if (s?.ready('boom')) {
      s.play('boom', 'wreck', 1.42 + mag * 0.25);
      s.play('thunder', 'wreck', 1.26, 1.05);
      return;
    }
    this.blip(52, 0.57, 0.31, 'sine');
    this.noiseBurst(0.7 + mag * 0.15, 0.25, 520);
    this.noiseBurst(0.06, 0.2, 5200);
  }

  /** Short overlapping sounds keep dying away when the scene is skipped, paused or muted.
   * Use the audio clock, never consume the simulation's random stream. */
  debrisBed(town: import('../world/town').Town, ear: { x: number; y: number }): void {
    if (!this.ctx || this.muted) return;
    const now = this.ctx.currentTime;
    const near = (p: { x: number; y: number }) => Math.max(0, 1 - Math.hypot(p.x - ear.x, p.y - ear.y) / 24);
    const h = town.hazards;
    if (now >= this.nextCrackle && h) {
      const heat =
        h.pools.reduce((n, p) => n + near(p) * p.r, 0) +
        h.burn.hot.reduce((n, p) => n + (p.fuel === 'wet' ? 0 : near(p) * p.r), 0) +
        h.fires.reduce((n, f) => n + near(f.building) * 0.45, 0);
      const flicker = 0.5 + 0.5 * Math.sin(now * 40 + Math.sin(now * 74));
      this.nextCrackle = now + 0.085 + 0.146 * flicker;
      if (heat > 0.04) {
        const gain = Math.min(0.12, 0.027 * heat);
        this.noiseBurst(0.49, gain, 240 + flicker * 221);
        this.noiseBurst(0.024 + flicker * 0.039, gain * 0.39, 1600 + flicker * 4300);
      }
    }
    const water = town.water;
    if (water && now >= this.nextWash) {
      this.nextWash = now + 0.128;
      const wash = water.surge * water.sources.reduce((v, s) => Math.max(v, near(s)), 0);
      const gain = 0.132 * wash + 0.046 * water.wake;
      if (gain > 0.004) {
        this.noiseBurst(0.67, gain, 460 + 260 * wash);
        this.noiseBurst(0.39, gain * 0.78, 2300 + 850 * Math.sin(now * 18));
      }
      if (h?.burn.fronts.some((p) => p.kind === 'steam' && p.age < 0.55 && near(p) > 0.12))
        this.noiseBurst(0.48, 0.07, 6300);
    }
    if (now >= this.nextSlide && town.loose) {
      this.nextSlide = now + 0.126;
      const flow = town.loose.sources.reduce((n, p) => n + near(p), 0);
      if (flow > 0.1) this.noiseBurst(0.46, Math.min(0.074, flow * 0.023), 1150 + 270 * Math.sin(now * 11));
    }
  }

  crunch(mag: number): void {
    this.noiseBurst(0.12, 0.1 + mag * 0.06, 220);
    this.blip(70, 0.08, 0.06, 'sine');
  }

  bowlingPins(): void {
    if (!this.ctx || !this.master || this.muted) return;
    for (let i = 0; i < 10; i++)
      this.blip(420 + ((i * 137) % 510), 0.13, 0.13 * (1 - i * 0.055), 'triangle', i * 0.022 + (i % 3) * 0.009);
    this.noiseBurst(0.12, 0.12, 1800);
  }

  /** Two resonant steel notes. Higher tiers open the upper harmonic. */
  milestone(tier: number): void {
    const s = this.machineStage;
    if (s) {
      if (s.gate('milestone', 0.36)) {
        s.desk('cash', 0.68);
        s.desk('bell', 0.89, tier > 8 ? 1.14 : 1, 0.19);
      }
      return;
    }
    if (!this.audible) return;
    const note = tier === 1 ? 116 : tier < 5 ? 294 : tier < 12 ? 392 : tier < 20 ? 494 : 587;
    this.blip(note, 0.18, 0.11, 'triangle');
    this.blip(note * 1.5, 0.26, 0.075, 'sine');
    if (tier >= 8) this.blip(note * 2, 0.42, 0.045, 'sine');
  }

  /** Schedule on the audio clock so the last impact lands with the turntable. */
  install(kind: ShopCue): void {
    const s = this.machineStage;
    if (s) {
      s.install(kind);
      return;
    }
    if (!this.audible) return;
    if (kind === 'spray') {
      for (const t of [0, 0.24]) {
        this.noiseBurst(0.32, 0.13, 7400, t);
        this.blip(1240, 0.032, 0.035, 'triangle', t);
      }
    } else if (kind === 'wrench') {
      this.noiseBurst(0.39, 0.12, 2700);
      for (const t of [0.07, 0.115, 0.16, 0.21, 0.27, 0.34]) {
        this.noiseBurst(0.044, 0.16, 3900, t);
        this.blip(188 - t * 165, 0.055, 0.13, 'triangle', t);
      }
    } else if (kind === 'construction') {
      for (const t of [0, 0.21, 0.42]) {
        this.noiseBurst(0.14, 0.26, 950, t);
        this.blip(83, 0.19, 0.22, 'sine', t);
      }
    } else {
      this.noiseBurst(0.095, 0.14, 3100);
      this.blip(410, 0.075, 0.09, 'triangle');
    }
    const end = kind === 'latch' ? 0.14 : kind === 'construction' ? 0.58 : 0.46;
    this.noiseBurst(0.086, 0.2, 1150, end);
    this.blip(104, 0.16, 0.18, 'sine', end);
    this.blip(785, 0.22, 0.075, 'triangle', end);
    this.blip(1175, 0.22, 0.045, 'sine', end + 0.052);
  }

  cash(): void {
    const s = this.machineStage;
    if (s) {
      if (s.gate('counter', 0.27)) s.desk('cash', 0.53, 1.32);
      return;
    }
    this.blip(660, 0.08, 0.09, 'square');
    this.blip(880, 0.1, 0.07, 'square');
  }

  page(): void {
    if (this.live?.ready('file')) this.live.desk('file', 0.72, 1.24);
    else this.switchClick();
  }

  switchClick(): void {
    const s = this.machineStage;
    if (s) {
      s.desk('button', 0.96);
      return;
    }
    this.blip(210, 0.035, 0.07, 'triangle');
    this.noiseBurst(0.018, 0.035, 1600);
  }

  /** Dispatch on the radio: a squelch of static and a two-tone chirp. `clear` is the falling pair of a channel going quiet. */
  radio(kind: 'dispatch' | 'alert' | 'clear', cue?: AuthorityCue): void {
    // The untagged alert is also used for vehicle damage warnings.
    if ((cue || kind === 'dispatch') && this.stage?.mix.dispatch === false) return;
    if (this.live?.ready('squelch')) {
      this.live.radio(kind, cue);
      return;
    }
    if (!this.audible) return;
    const [a, b] = kind === 'dispatch' ? [980, 1320] : kind === 'alert' ? [620, 930] : [520, 390];
    this.noiseBurst(kind === 'clear' ? 0.16 : 0.09, 0.1, 2600);
    this.blip(a, 0.07, 0.06, 'square');
    this.blip(b, kind === 'clear' ? 0.22 : 0.12, 0.045, 'square');
  }

  wildlife(cue: 'break' | 'hooves' | 'flare' | 'hiss'): void {
    if (!this.audible) return;
    if (cue === 'hooves') {
      this.noiseBurst(.084, .097, 315);
      this.blip(72, .098, .078, 'sine');
      this.blip(98, .061, .047, 'triangle', .052);
    } else if (cue === 'flare') {
      this.noiseBurst(.49, .12, 3300);
      this.blip(155, .09, .1, 'triangle');
    } else if (cue === 'hiss') this.noiseBurst(.18, .09, 1700);
    else {
      this.noiseBurst(.42, .12, 485);
      this.blip(111, .54, .073, 'sawtooth');
      this.blip(114, .39, .052, 'triangle', .12);
    }
  }

  flypast(kind: import('../game/raidPlan').OrderKind):void {
    if(!this.audible)return;
    if(kind==='ice'){
      this.noiseBurst(.96,.13,3440);
      for(let i=0;i<10;i++)this.blip(82+i*2,.1,.038,'sawtooth',i*.082);
    } else if(kind==='leopard'){
      for(let i=0;i<3;i++)this.blip(63,.32,.11,'triangle',.28+i*.416);
    } else if(kind==='hornet'||kind==='aurora'){
      this.noiseBurst(1.32,.19,1020);
      for(let i=0;i<13;i++) {
        this.blip(175-i*6,.17,.04,'sawtooth',i*.065);
        this.blip(114-i*4,.17,.035,'triangle',i*.065+.28);
      }
      if(kind==='aurora')this.blip(51,1.44,.085,'triangle',.43);
    } else if(kind==='marine'||kind==='hook'){
      for(let i=0;i<12;i++) this.blip(55+i*.8,.065,.06,'triangle',i*.081);
      this.noiseBurst(.8,.1,470);
    } else if(kind==='strafe'){
      this.noiseBurst(.94,.17,1670);
      for(let i=0;i<14;i++)this.blip(75-i*1.8,.078,.062,'sawtooth',i*.056);
    } else if(kind==='stealth'){
      this.noiseBurst(.92,.16,330);
      this.blip(140,.64,.047,'triangle');
      this.blip(82,.62,.065,'triangle',.17);
    } else this.radio('clear');
  }
  siege(cue: import('../sim/capitolSiege').SiegeCue): void {
    if (!this.audible) return;
    if (cue === 'alarm') {
      this.noiseBurst(.19,.074,2100);
      this.blip(437,.25,.056,'sawtooth');
      this.blip(384,.25,.05,'sawtooth',.28);
    } else if (cue === 'boom') {
      this.noiseBurst(.68,.21,215);
      this.blip(54,.4,.13,'sine');
      this.blip(36,.5,.11,'triangle',.08);
    } else if (cue === 'rotor') {
      this.noiseBurst(.38,.10,310);
      for (let i=0;i<4;i++) this.blip(68+i,.065,.047,'triangle',i*.078);
    } else {
      this.noiseBurst(.24,.15,3800);
      this.blip(140,.22,.065,'triangle');
      this.blip(173,.41,.055,'triangle',.08);
    }
  }

  permitStamp(): void {
    const s = this.machineStage;
    if (s) {
      s.desk('stamp', 2.1, 0.82);
      s.desk('clack', 0.7, 1.15, 0.066);
      s.desk('page', 0.42, 0.95, 0.12);
      return;
    }
    if (!this.audible) return;
    this.blip(85, 0.11, 0.25, 'sine');
    this.noiseBurst(0.075, 0.25, 850);
  }

  typewriterKey(index: number): void {
    const s = this.machineStage;
    if (s) {
      s.desk('key', 0.92, 0.83 + (index % 4) * 0.093);
      return;
    }
    if (!this.audible) return;
    this.noiseBurst(0.026, 0.12, 2200 + (index % 3) * 240);
    this.blip(1250 + (index % 4) * 110, 0.018, 0.06, 'triangle');
    this.blip(165, 0.035, 0.07, 'square');
  }

  blip(freq: number, dur: number, gain: number, type: OscillatorType, delay = 0): void {
    if (this.muted || !this.ctx || !this.master) return;
    const osc = this.ctx.createOscillator();
    osc.type = type;
    osc.frequency.value = freq;
    this.burst(osc, dur, gain, delay);
  }

  noiseBurst(dur: number, gain: number, freq: number, delay = 0): void {
    if (this.muted || !this.ctx || !this.master || !this.noiseBuf) return;
    const src = this.ctx.createBufferSource();
    src.buffer = this.noiseBuf;
    const filter = this.ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.frequency.value = freq;
    src.connect(filter);
    this.burst(src, dur, gain, delay, filter);
  }

  private burst(source: AudioScheduledSourceNode, dur: number, gain: number, delay: number, output: AudioNode = source) {
    if (!this.ctx || !this.master) return;
    const g = this.ctx.createGain();
    const start = this.ctx.currentTime + delay;
    g.gain.setValueAtTime(gain, start);
    g.gain.exponentialRampToValueAtTime(0.001, start + dur);
    output.connect(g);
    g.connect(this.stage?.buses.wreck ?? this.master);
    source.start(start);
    source.stop(start + dur + 0.02);
  }

  private makeNoise(ctx: AudioContext): AudioBuffer {
    const buf = ctx.createBuffer(1, ctx.sampleRate * 1.2, ctx.sampleRate);
    const data = buf.getChannelData(0);
    for (let i = 0; i < data.length; i++) data[i] = Math.random() * 2 - 1;
    return buf;
  }
}
