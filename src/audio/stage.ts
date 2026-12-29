import type { WorldEvent, Material } from '../structure/types';
import type { Town } from '../world/town';
import type { Dozer } from '../vehicle/dozer';
import type { AuthorityCue } from '../game/authority';
import type { ShopCue } from './synth';
import { cues, type Cue } from './cues';
import { breaks, drive, groupEvents, listener, space, type View } from './acoustics';
import { County } from './county';
import { Mixer, unit } from './mix';

const vary = (amount = 0.11) => 1 + (Math.random() * 2 - 1) * amount;
const calls: Partial<Record<AuthorityCue, Cue>> = {
  roadblock: 'call3',
  'spotter-up': 'call4',
  'hq-hit': 'call5',
  offline: 'call6',
  degraded: 'call7',
  'line-breach': 'call8',
  'relief-arrived': 'call9',
};

// Surface sampling depends on the simulation. Only the game supplies it.
type TrackSurface = (town: Town, d: Dozer) => { road: boolean; surface: string };

export class Stage extends Mixer {
  private county?: County;
  private ignition?: Dozer;
  private running = false;
  private blade = false;
  private gear = 0;
  private lastSecond = 0;
  private nextMotor = 0;
  private nextCounty = 0;
  private lastCall = 0;
  private wave = 0;
  private lastBreak?: Cue;
  private lastFall = -10;
  private startTime = -10;

  /** Route the startup sounds through the mixer. Keep them if the bank fails. */
  connectSynth(engine: GainNode | null, grind: GainNode | null, ambient: GainNode | null) {
    for (const node of [engine, grind, ambient]) {
      if (!node) continue;
      node.disconnect();
      node.connect(node === ambient ? this.buses.world : this.buses.machine);
    }
    void this.load('machine').then((ready) => {
      if (!ready) return;
      engine?.gain.setTargetAtTime(0, this.now, 0.06);
      grind?.gain.setTargetAtTime(0, this.now, 0.06);
    });
  }

  async warm() {
    this.inGame = true;
    await this.load('machine');
    await this.load('demolition');
    await this.load('county');
    if (this.mix.dispatch && this.mix.voice) await this.load('dispatch');
  }

  hush(all = false) {
    if (this.running || all) {
      this.clear(all);
      this.running = false;
      this.nextMotor = this.nextCounty = 0;
    }
  }

  shutdown() {
    if (this.running) {
      this.hush();
      this.play('stop', 'machine', 0.96);
    }
  }

  step(town: Town, d: Dozer, view: View, load: number, remaining: number, city: string, campus: boolean, trackSurface: TrackSurface) {
    if (!this.county || this.county.town !== town || this.ignition !== d) {
      this.hush();
      this.stopPreview();
      this.county = new County(this, town, city, campus);
      this.ignition = d;
      this.startTime = this.now;
      this.gear = this.wave = this.lastSecond = 0;
      this.lastCall = -30;
      this.lastFall = -10;
      this.blade = d.bladeDown;
      this.play('start', 'machine', 1.08);
    }
    this.running = true;
    if (this.ready('idle') && this.now >= this.nextMotor) {
      this.nextMotor = this.now + 0.033;
      this.engine(town, d, view.zoom, load, trackSurface);
    }
    if (this.now >= this.nextCounty) {
      this.nextCounty = this.now + 0.095;
      this.county.step(listener(d, view), d, view.zoom, view.preset === 'night', view.spotter);
    }
    const second = Math.ceil(remaining);
    if (second > 0 && second <= 10 && second !== this.lastSecond && this.gate('clock', 0.38)) {
      this.play('key', 'desk', second <= 3 ? 1.55 : 0.93, second % 2 ? 0.66 : 0.84);
      if (second <= 3) this.play('button', 'desk', 0.78, 0.81, undefined, 0.45);
    }
    this.lastSecond = second;
  }

  private engine(town: Town, d: Dozer, zoom: number, load: number, trackSurface: TrackSurface) {
    const { speed, pull, rpm, tracks, close, strain } = drive(d, load, zoom);
    const heat = unit((d.heat - 64) / 36),
      trouble = unit((d.track - 65) / 35);
    const weight = 1 - (d.resistanceCut ?? 0) * 0.25;
    const gear = (d.throttle ?? 0) < -0.05 ? -1 : speed > 0.63 ? 2 : speed > 0.09 ? 1 : 0;
    if (this.gear !== gear && gear && this.gate('gear', 0.62))
      this.play('clack', 'machine', 0.64 * close, 0.7 * vary());
    if (this.blade && !d.bladeDown) this.play('vent', 'machine', 0.38 * close, vary());
    this.blade = d.bladeDown;
    this.gear = gear;
    const warm = 0.15 + 0.85 * unit((this.now - this.startTime - 0.48) * 1.6 + speed * 2);
    const body = close * warm;
    const pitch = (0.79 + 0.38 * rpm - 0.11 * strain + heat * 0.04) * weight;
    this.bed(
      'idle',
      'idle',
      'machine',
      body * (0.77 - rpm * 0.58),
      0.93 + 0.2 * rpm + 0.012 * Math.sin(this.now * 1.73),
    );
    this.bed('run', 'run', 'machine', body * (0.88 * rpm + 0.18 * speed), pitch);
    this.bed('load', 'load', 'machine', body * pull * 0.96, pitch * (gear === 2 ? 0.88 : 0.96));
    this.bed('tracks', 'shoe', 'machine', close * (0.69 * tracks + 0.24 * trouble), 0.48 + tracks * 0.89);
    this.bed('cooling', 'fan', 'machine', close * heat * 0.59, 0.82 + heat * 0.46);
    const pressure = unit((d.bladeDown ? 0.24 : 0) + (d.pushT > 0 ? 0.46 : 0) + strain * 0.55);
    this.bed(
      'pump',
      'pump',
      'machine',
      close * (pressure * 0.24 + (gear < 0 ? 0.12 : 0)),
      0.52 + pressure * 0.23 + 0.18 * speed,
    );
    this.bed(
      'grind',
      'grind',
      'machine',
      d.bladeDown ? close * unit(strain * 0.74 + speed * 0.27) * 0.65 : 0,
      0.45 + 0.44 * speed,
    );
    if (trouble && this.gate('bind', 1.3 - trouble * 0.91))
      this.play('clack', 'machine', 0.32 + trouble * 0.63, 1.22 * vary());
    const aux = d.look?.auxActive && d.look.aux;
    this.bed('boost', 'fire', 'machine', aux === 'jato_thrusters' ? 1.45 : 0, 1.39);
    this.bed('ripper', 'ratchet', 'machine', aux === 'seismic_ripper' ? 0.6 : 0, 0.57);
    this.bed('winch', 'pump', 'machine', aux === 'wrecking_harpoon' ? 0.33 : 0, 0.43);
    const { road, surface } = trackSurface(town, d);
    const wet =
      surface === 'water' ||
      surface === 'wet-edge' ||
      (town.weatherDetail !== 'off' && /rain|downpour/.test(town.weather.kind));
    const gravel = /gravel|rock|talus|dirt/.test(surface);
    this.bed(
      'ground',
      wet ? 'pour' : road ? 'air' : gravel ? 'gravel' : 'grain',
      'machine',
      close * tracks * (wet ? 0.68 : road ? 0.23 : 0.42),
      (0.57 + tracks * 0.61) * (town.frozen ? 0.78 : 1),
    );
  }

  private fracture(material: Material): Cue {
    const pair = breaks[material];
    const pick = pair[Math.random() < 0.5 ? 0 : 1];
    return (this.lastBreak = pick === this.lastBreak ? pair[pick === pair[0] ? 1 : 0] : pick);
  }

  events(events: WorldEvent[], d: Dozer, view: View) {
    const ear = listener(d, view);
    const groups = groupEvents(events, ear);
    for (const [key, { event: e, count }] of groups) {
      const mat = e.yardCue && e.yardCue !== 'splash' ? e.yardCue : (e.material ?? 'wood');
      const where = space(
        ear,
        e,
        view.zoom,
        this.county?.walls ?? [],
        e.kind === 'collapse' || e.kind === 'fireball' ? 30 : 14,
      );
      if (where.level < 0.024) continue;
      // Core impact magnitude measures the impulse on the dozer. A tower
      // still weighs the same when watched from outside the debris radius.
      const mass = e.coreCue === 'release' ? 1 : unit(e.mag * 0.33 + 0.09 * Math.log2(count));
      const level = 0.6 + mass * 1.12;
      const hit = (id: Cue, gain = 1, rate = 1, delay = 0) =>
        this.play(id, 'wreck', gain * level, rate * vary(), where, delay);
      switch (e.kind) {
        case 'touchdown':
          this.play('blade', 'machine', 1.85, 0.54);
          hit('boom', 0.78, 1.34);
          break;
        case 'blade-drop':
          this.bladeSound();
          break;
        case 'track-bind':
          if (this.gate(key, 0.56)) this.play('pump', 'machine', 0.29, 0.44);
          break;
        case 'impact':
          if (this.gate(key, 0.14)) {
            hit('stamp', 1.27, 0.64);
            if (e.heft && e.heft > 1) hit('clack', 0.64, 0.76, 0.045);
          }
          break;
        case 'chip':
          if (e.mag > 0.5 && this.gate(key, 0.19) && !groups.has('impact')) hit('chunk', 0.51, 0.87);
          break;
        case 'breach':
        case 'snap':
          if (e.coreCue === 'warning') {
            if (this.gate(key, 1.2)) hit(mat === 'wood' ? 'creak' : 'girder', 1.18, 0.86);
            break;
          }
          if (!this.gate(key, 0.115)) break;
          if (e.yardCue === 'splash') {
            hit('pour', 0.82, 1.52);
            hit('stamp', 0.8, 0.55);
          } else hit(this.fracture(mat), e.kind === 'snap' ? 0.76 : 1, 0.91);
          break;
        case 'collapse': {
          if (e.coreCue === 'debris') {
            if (this.gate(key, 0.68)) {
              if (this.gate('floor', 1.32)) hit('boom', 0.58, 0.54 + 0.17 * Math.random());
              hit(breaks[mat][2], 0.74, 0.71 + 0.4 * Math.random());
              hit(
                mat === 'metal' || mat === 'wood' ? 'clack' : 'chunk',
                0.62,
                0.8,
                0.12 + Math.random() * 0.32,
              );
            }
            break;
          }
          const release = e.coreCue === 'release';
          const big = release || e.mag >= 1.6 || count >= 4;
          if (!this.gate(key, big ? 1.2 : 0.57)) break;
          // A single sagging roof can release whole rows of bays over several
          // seconds. Later drops extend the debris tail rather than replaying it.
          if (
            !release &&
            (this.now - this.lastFall < (big ? 1.77 : 3.2) || (!big && e.mag < 0.5 && count < 2))
          ) {
            hit(
              mat === 'wood' ? (Math.random() < 0.5 ? 'settle' : 'knock') : breaks[mat][2],
              0.82,
              0.72 + 0.3 * Math.random(),
            );
            break;
          }
          this.lastFall = this.now;
          const main: Cue = release
            ? 'tower'
            : mat === 'wood'
              ? 'roof'
              : mat === 'metal'
                ? 'crash'
                : mat === 'glass'
                  ? 'glass'
                  : 'tower';
          hit(main, big ? 1.39 : 0.81, big ? 0.85 : 1.06);
          if (big) {
            if (where.level > 0.31) this.dip(0.54, 0.53);
            hit('boom', 0.68, 0.89, 0.05);
          }
          // The floor impacts supply a core collapse's debris tail.
          if (release) break;
          hit(breaks[mat][2], 0.58, 0.83, 0.83 + mass * 0.58);
          hit(mat === 'wood' || mat === 'metal' ? 'clack' : 'chunk', 0.49, 0.89, 1.87 + Math.random() * 0.78);
          break;
        }
        case 'rubble-hit':
        case 'scrape':
        case 'spark':
          if (this.gate('pieces', 0.21))
            hit(mat === 'metal' || e.kind === 'spark' ? 'clack' : mat === 'wood' ? 'key' : 'chunk', 0.44);
          break;
        case 'crush':
          if (this.gate(key, 0.22)) hit(e.material === 'metal' ? 'tin' : 'brick2', 0.76, 0.71);
          break;
        case 'machine-break':
          if (this.gate(key, 0.22))
            hit(e.fx === 'refrigerant' ? 'vent' : e.fx === 'soot' ? 'tin' : 'squelch', 0.96);
          break;
        case 'blast':
        case 'fireball':
          if (!this.gate('blast', 0.25)) break;
          if (where.level > 0.31) this.dip(0.28, 0.38);
          hit('boom', 1.91, 0.92);
          hit('thunder', 1.04, 1.2, 0.04);
          hit('rocks', 0.64, 1.08, 0.4);
          break;
        case 'blackout':
          if (this.gate(key, 0.65)) {
            hit('squelch', 1.3, 0.66);
            hit('clack', 1.1, 0.52, 0.1);
            this.dip(0.33, 0.48);
          }
          break;
        case 'fuse':
          if (this.gate(key, 0.27)) hit('vent', 0.59, 0.57);
          break;
        case 'bird':
          if (this.gate(key, 5)) this.play('bird', 'world', 0.26, 1.31, where);
          break;
      }
    }
  }

  bladeSound() {
    if (!this.gate('blade', 0.19)) return;
    this.play('blade', 'machine', 1.22, 0.82);
    this.play('stamp', 'machine', 0.98, 0.62);
  }

  radio(kind: 'dispatch' | 'alert' | 'clear', cue?: AuthorityCue) {
    if (!this.gate('radio', 0.48)) return;
    this.play(kind === 'clear' ? 'click' : 'squelch', 'traffic', 0.94, kind === 'alert' ? 1.35 : 1);
    if (!cue || !this.mix.voice || !this.ready('call0') || this.now - this.lastCall < 9) return;
    const line = cue === 'wave' ? (['call0', 'call1', 'call2'] as const)[this.wave++ % 3] : calls[cue];
    // Leave room for the opening squelch. Each burst has its own cadence.
    const lead = 0.3;
    if (!line || !this.play(line, 'voice', 2, 1, undefined, lead)) return;
    this.lastCall = this.now;
    const end = lead + cues[line][2];
    this.dip(0.52, end);
    this.play('click', 'traffic', 0.59, 1.2, undefined, end);
  }

  desk(id: Cue, level = 1, rate = 1, delay = 0) {
    this.play(id, 'desk', level, rate * vary(0.055), undefined, delay);
  }

  install(kind: ShopCue) {
    if (kind === 'construction') for (const t of [0, 0.21, 0.42]) this.desk('stamp', 0.97, 0.72, t);
    else this.desk(kind === 'wrench' ? 'ratchet' : kind === 'spray' ? 'vent' : 'clack', 0.88, 1.32);
    this.desk('blade', 0.86, 1.15, kind === 'latch' ? 0.14 : 0.52);
  }
}
