import type { Application } from 'pixi.js';
import type { SessionRules } from '../game/session';
import type { OverworldModule } from '../game/overworldLoader';
import type { Town } from '../world/town';
import type { WorldRenderer } from '../render/WorldRenderer';
import type { Hud } from '../render/hud';
import { lastDebrisStats } from '../sim/debris';
import { version } from '../../package.json';
import { analyticsEvent, reportingEpoch, reportingGroup } from './privacy';

type Fields = Record<string, string | number>;
const timing = [4, 8, 12, 16.67, 20, 25, 33.34, 50, 75, 100, 150, 250, 500, 1000];
const counts = [0, 1, 2, 5, 10, 25, 50, 100, 250, 500, 1000, 5000];
function band(value: number, limits = counts) {
  return limits.find(max => value <= max) ?? 'higher';
}

// Constant storage. Report upper bounds, including for the worst frame.
class Distribution {
  private bins = new Uint32Array(timing.length + 1);
  private n = 0;
  add(ms: number) {
    let i = 0;
    while (i < timing.length && ms > timing[i]) i++;
    this.bins[i]++;
    this.n++;
  }
  percentile(p: number) {
    let left = Math.ceil(this.n * p);
    for (let i = 0; i < timing.length; i++) if ((left -= this.bins[i]) <= 0) return timing[i];
    return 'higher';
  }
}

class Sample {
  gaps = new Distribution();
  cpu = new Distribution();
  sim = new Distribution();
  prep = new Distribution();
  elapsed = 0;
  frames = 0;
  over25 = 0;
  over33 = 0;
  over50 = 0;
  over100 = 0;
  slowMs = 0;
  dropped = 0;
  capped = 0;
  zero = 0;
  catchup = 0;
  fire = 0;
  water = 0;
  loose = 0;
  overlap = false;
  visible = 0;
  debris = 0;
  contacts = 0;
  rebuilds = 0;
  cleanups = 0;
}

export class PerformanceReports {
  private epoch = -1;
  private group: string | null = null;
  private last = -1;
  private sample = new Sample();
  private windows = 0;
  private started = false;
  private stress = 0;
  private sentStress = false;
  private failures = new Set<string>();
  private setup?: number;
  private site?: Fields;

  constructor(private context: () => Fields,
    private emit = analyticsEvent, private permission = reportingGroup, private revision = reportingEpoch) {}

  bind(canvas: HTMLCanvasElement, signal: AbortSignal) {
    window.addEventListener('pagehide', () => this.finish(), { signal });
    window.addEventListener('error', () => this.failure('script'), { signal });
    window.addEventListener('unhandledrejection', () => this.failure('rejection'), { signal });
    canvas.addEventListener('webglcontextlost', () => this.failure('context_lost'), { signal });
    canvas.addEventListener('webglcontextrestored', () => this.failure('context_restored'), { signal });
  }

  observe(now: number, sim: number, prep: number, steps: number, dropped: number, town: Town, renderer: WorldRenderer) {
    if (this.epoch !== this.revision()) this.reset();
    if (!this.group || this.windows >= 11) return;
    const h = town.hazards;
    const debris = lastDebrisStats();
    this.frame(now, performance.now() - now, sim, prep, steps, dropped,
      h ? h.fires.length + h.burn.hot.length + h.burn.fronts.length : 0,
      town.water?.cells.size ?? 0, town.loose?.cells.size ?? 0, renderer.stats.visible,
      debris.active, debris.contactPairs, renderer.stats.rebuilt, debris.emergencyCleanups);
  }

  reset(setup?: number) {
    this.epoch = this.revision();
    this.group = this.permission();
    this.site = undefined;
    this.setup = this.group ? setup : undefined;
    this.sample = new Sample();
    this.last = -1;
    this.windows = this.stress = 0;
    this.sentStress = this.started = false;
    this.failures.clear();
  }

  pause() { this.last = -1; this.stress = 0; }

  private send(kind: 'startup' | 'initial' | 'summary' | 'stress' | 'end' | 'failure', fields: Fields, workload?: Fields) {
    if (!this.group || this.epoch !== this.revision() || this.group !== this.permission()) return;
    try {
      const context = this.context();
      // Reset can follow a change of county. Attribute the outgoing window to its original site.
      this.site ??= { destination: context.destination, mode: context.mode, district: context.district,
        weather: context.weather, season: context.season, traffic: context.traffic };
      const base = { version, group: this.group, device: context.device, ...this.site };
      if (!workload) {
        this.emit(`performance_${kind}`, { ...context, ...base, ...fields });
        return;
      }
      // Live Vercel queries returned only the first 32 properties. Repeat key
      // dimensions so each aggregate can be queried without linking players.
      const { cores, ramGb, heapMb, ...graphics } = context;
      const common = { ...base, window: fields.window, seconds: fields.seconds,
        fps: fields.fps, p95: fields.p95, display: context.display, overview: context.overview };
      this.emit(`performance_${kind}`, { ...graphics, ...base, ...fields });
      this.emit('performance_workload', { ...common, phase: kind, ...workload,
        cores, ramGb, heapMb });
    } catch { /* Optional reporting must never interrupt a drive. */ }
  }

  failure(code: 'context_lost' | 'context_restored' | 'script' | 'rejection') {
    if (!this.started || this.failures.has(code)) return;
    this.failures.add(code);
    this.send('failure', { code });
  }

  frame(now: number, cpu: number, sim: number, prep: number, steps: number, dropped: number,
    fire: number, water: number, loose: number, visible: number, debris: number, contacts: number,
    rebuilds: number, cleanups: number) {
    if (this.epoch !== this.revision()) this.reset();
    if (!this.group || this.windows >= 11) return;
    const s = this.sample;
    if (this.last >= 0 && now > this.last) {
      const gap = now - this.last;
      s.gaps.add(gap);
      s.frames++;
      s.elapsed += gap;
      if (gap >= 25) s.over25++;
      if (gap > 1000 / 30) { s.over33++; s.slowMs += gap; }
      if (gap >= 50) s.over50++;
      if (gap >= 100) s.over100++;
      s.capped += Math.max(0, gap - 50);
      this.stress = gap >= 25 || (fire && water && loose) ? this.stress + Math.min(gap, 250) : 0;
    }
    this.last = now;
    s.cpu.add(cpu);
    s.dropped += dropped * 1000;
    s.fire = Math.max(fire, s.fire);
    s.water = Math.max(water, s.water);
    s.loose = Math.max(loose, s.loose);
    if (fire && water && loose) s.overlap = true;
    s.sim.add(sim);
    s.prep.add(prep);
    if (!steps) s.zero++;
    if (steps > 1) s.catchup++;
    s.visible = Math.max(visible, s.visible);
    s.debris = Math.max(debris, s.debris);
    s.contacts = Math.max(contacts, s.contacts);
    s.rebuilds = Math.max(rebuilds, s.rebuilds);
    s.cleanups = Math.max(cleanups, s.cleanups);
    if (!this.started) {
      this.started = true;
      this.send('startup', { firstCpu: band(cpu, timing), setupMs: this.setup === undefined ? 'unknown' : band(this.setup) });
    }
    if (!this.sentStress && this.stress >= 2000 && s.frames >= 3) {
      this.sentStress = true;
      this.report('stress');
    }
    if (s.elapsed >= (this.windows ? 60000 : 10000)) {
      this.report(this.windows ? 'summary' : 'initial');
      this.windows++;
      this.sample = new Sample();
    }
  }

  finish() {
    if (this.sample.frames) this.report('end');
    this.started = false;
    this.sample = new Sample();
    this.pause();
  }

  private report(kind: 'initial' | 'summary' | 'stress' | 'end') {
    const s = this.sample;
    this.send(kind, {
      window: this.windows, seconds: Math.round(s.elapsed / 1000),
      fps: band(s.frames * 1000 / s.elapsed, [10, 15, 20, 25, 30, 40, 50, 55, 59, 61, 75, 90, 120, 144]),
      p50: s.gaps.percentile(.5), p95: s.gaps.percentile(.95), p99: s.gaps.percentile(.99),
      worst: s.gaps.percentile(1), cpu95: s.cpu.percentile(.95),
      gap25: band(s.over25), gap33: band(s.over33), gap50: band(s.over50), gap100: band(s.over100),
      slowPct: band(100 * s.slowMs / s.elapsed), droppedMs: band(s.dropped), excessMs: band(s.capped),
    }, {
      fire: band(s.fire), water: band(s.water), loose: band(s.loose), overlap: Number(s.overlap),
      sim95: s.sim.percentile(.95), prep95: s.prep.percentile(.95), zero: band(s.zero), catchup: band(s.catchup),
      visible: band(s.visible), debris: band(s.debris), contacts: band(s.contacts),
      rebuilt: band(s.rebuilds), emergency: band(s.cleanups),
    });
  }
}

// Coarse hints only. Touch alone cannot distinguish a tablet from a touchscreen laptop.
export function deviceClass(agent: string, touches: number, mobile?: boolean) {
  if (/iPad/i.test(agent) || (/Macintosh/i.test(agent) && touches > 1)) return 'tablet';
  if (/iPhone|iPod|Windows Phone/i.test(agent)) return 'phone';
  if (/Tablet|Kindle|Silk\//i.test(agent)) return 'tablet';
  if (/Android/i.test(agent)) return /Mobile/i.test(agent) || mobile ? 'phone' : 'tablet';
  if (mobile || /Mobile/i.test(agent)) return 'mobile';
  if (/Windows NT|Macintosh|X11|CrOS/i.test(agent)) return 'desktop';
  return 'unknown';
}

function deviceFields(canvas: HTMLCanvasElement): Fields {
  const pixels = band(canvas.width * canvas.height / 1e6, [0.5, 1, 2, 3, 4, 6, 8]);
  const hints = (navigator as Navigator & { userAgentData?: { mobile?: boolean } }).userAgentData;
  const device = deviceClass(navigator.userAgent, navigator.maxTouchPoints, hints?.mobile);
  const memory = (navigator as Navigator & { deviceMemory?: number }).deviceMemory;
  const heap = (performance as Performance & { memory?: { usedJSHeapSize: number } }).memory;
  return { pixels, device, cores: navigator.hardwareConcurrency ? band(navigator.hardwareConcurrency, [2, 4, 8, 16]) : 'unknown',
    ramGb: memory ? band(memory, [2, 4, 8]) : 'unknown',
    heapMb: heap ? band(heap.usedJSHeapSize / 1048576) : 'unknown',
    dpr: band(window.devicePixelRatio, [1, 1.5, 2, 3]), touch: Number(navigator.maxTouchPoints > 0) };
}

export function createReports(app: Application, renderer: WorldRenderer, hud: Hud, signal: AbortSignal,
  rulesForRun: () => SessionRules, town: () => Town, atlas: () => OverworldModule | undefined) {
  const reports = new PerformanceReports(() => {
    const rules = rulesForRun();
    return {
      ...deviceFields(app.canvas),
      display: hud.menu.display, backend: 'gl' in app.renderer ? 'webgl' : 'other',
      overview: Number(renderer.showNhood), daylight: renderer.preset, traffic: rules.traffic ?? 'default',
      weather: town().weather.condition, season: rules.season ?? 'default',
      district: rules.district, mode: rules.job === 'public-works' ? rules.job : rules.job ? 'brick-job' : rules.kind,
      destination: (rules.destinationId && atlas()?.destinationById(rules.destinationId)?.id) || 'regional',
    };
  });
  reports.bind(app.canvas, signal);
  return reports;
}
