import { cues, type Bank, type Cue } from './cues';
import machine from './machine.mp3?url';
import demolition from './demolition.mp3?url';
import county from './county.mp3?url';
import dispatch from './dispatch.mp3?url';

const assets = { machine, demolition, county, dispatch };
export const channels = ['machine', 'wreck', 'world', 'traffic', 'desk', 'voice'] as const;
export type Channel = (typeof channels)[number];
export type Mix = Record<Channel, number> & { small: boolean; dispatch: boolean };
export const defaults: Mix = {
  machine: 80,
  wreck: 90,
  world: 75,
  traffic: 70,
  desk: 75,
  voice: 86,
  small: false,
  dispatch: true,
};
const key = 'permit_denied_audio_v1';
export const unit = (v: number) => Math.max(0, Math.min(1, v));

export function settings(input: unknown): Mix {
  const mix = { ...defaults };
  if (input && typeof input === 'object') {
    const data = input as Partial<Mix>;
    for (const k of channels) if (Number.isFinite(data[k])) mix[k] = Math.round(100 * unit(data[k]! / 100));
    mix.small = data.small === true;
    // Older mixes used a zero voice fader to opt out.
    mix.dispatch = typeof data.dispatch === 'boolean' ? data.dispatch : mix.voice > 0;
  }
  return mix;
}

function read(): Mix {
  try {
    return settings(JSON.parse(localStorage.getItem(key) || '{}'));
  } catch {
    return { ...defaults };
  }
}

// A 1 kHz pulse before the first usable cue locates frame zero even in decoders
// that retain MP3 priming samples. No playback source can reach the pulse.
export function priming(buffer: AudioBuffer): number {
  const data = buffer.getChannelData(0);
  for (let i = 0; i < buffer.sampleRate * 0.15; i++) {
    if (Math.abs(data[i]) > 0.25) return i / buffer.sampleRate - 0.05;
  }
  throw new Error('Invalid sound bank');
}

interface Voice {
  source: AudioBufferSourceNode;
  gain: GainNode;
  pan: StereoPannerNode;
  filter: BiquadFilterNode;
  channel: Channel;
  last: number;
  end: number;
}

export interface Space {
  pan: number;
  level: number;
  cutoff: number;
}
const centre: Space = { pan: 0, level: 1, cutoff: 16000 };
const limits: Record<Channel, number> = { machine: 5, wreck: 14, world: 5, traffic: 4, desk: 6, voice: 1 };

export class Mixer {
  readonly buses = {} as Record<Channel, GainNode>;
  readonly mix = read();
  private readonly highpass: BiquadFilterNode;
  private readonly presence: BiquadFilterNode;
  private readonly compressor: DynamicsCompressorNode;
  private readonly banks = new Map<Bank, Promise<boolean>>();
  private readonly buffers = new Map<Cue, AudioBuffer>();
  private readonly beds = new Map<string, Voice>();
  private readonly shots = new Set<Voice>();
  private readonly last = new Map<string, number>();
  private readonly duck: GainNode;
  private preview?: Voice;
  protected inGame = false;

  constructor(
    readonly ctx: AudioContext,
    master: GainNode,
  ) {
    this.highpass = ctx.createBiquadFilter();
    this.highpass.type = 'highpass';
    this.presence = ctx.createBiquadFilter();
    this.presence.type = 'peaking';
    this.presence.frequency.value = 1650;
    this.presence.Q.value = 0.65;
    this.compressor = ctx.createDynamicsCompressor();
    this.compressor.threshold.value = -12;
    this.compressor.knee.value = 9;
    this.compressor.ratio.value = 8;
    this.compressor.attack.value = 0.003;
    this.compressor.release.value = 0.19;
    this.duck = ctx.createGain();
    this.duck.connect(master);
    for (const k of channels) {
      const bus = (this.buses[k] = ctx.createGain());
      bus.connect(k === 'world' || k === 'machine' || k === 'traffic' ? this.duck : master);
    }
    master.disconnect();
    master.connect(this.highpass).connect(this.presence).connect(this.compressor).connect(ctx.destination);
    this.apply();
  }

  get now() {
    return this.ctx.currentTime;
  }
  apply(save = false) {
    for (const k of channels) {
      const level = k === 'voice' && !this.mix.dispatch ? 0 : this.mix[k];
      this.buses[k].gain.setTargetAtTime(level / 100, this.now, 0.012);
    }
    this.highpass.frequency.setTargetAtTime(this.mix.small ? 115 : 28, this.now, 0.025);
    this.presence.gain.setTargetAtTime(this.mix.small ? 3 : 0, this.now, 0.025);
    this.compressor.threshold.setTargetAtTime(this.mix.small ? -20 : -12, this.now, 0.025);
    if (save) {
      try {
        localStorage.setItem(key, JSON.stringify(this.mix));
      } catch {
        /* Session only. */
      }
      if (this.inGame && this.mix.dispatch && this.mix.voice) void this.load('dispatch');
    }
  }

  load(bank: Bank): Promise<boolean> {
    const pending = this.banks.get(bank);
    if (pending) return pending;
    const task = this.decode(bank).catch(() => false);
    this.banks.set(bank, task);
    return task;
  }

  private async decode(bank: Bank) {
    const response = await fetch(assets[bank]);
    if (!response.ok) return false;
    const data = await this.ctx.decodeAudioData(await response.arrayBuffer());
    const shift = priming(data),
      rate = data.sampleRate;
    const clips = new Map<Cue, AudioBuffer>();
    for (const id of Object.keys(cues) as Cue[]) {
      const [file, offset, seconds] = cues[id];
      if (file !== bank) continue;
      const start = Math.round((offset + shift) * rate);
      const length = Math.round(seconds * rate);
      if (start < 0 || start + length > data.length) return false;
      const clip = this.ctx.createBuffer(1, length, rate);
      data.copyFromChannel(clip.getChannelData(0), 0, start);
      clips.set(id, clip);
    }
    for (const [id, buffer] of clips) this.buffers.set(id, buffer);
    return true;
  }

  ready(cue: Cue) {
    return this.buffers.has(cue);
  }

  gate(id: string, seconds: number) {
    const now = this.now;
    if ((this.last.get(id) ?? -Infinity) > now) return false;
    this.last.set(id, now + seconds);
    return true;
  }

  dip(amount: number, seconds: number) {
    const gain = this.duck.gain;
    gain.cancelScheduledValues(this.now);
    gain.setTargetAtTime(amount, this.now, 0.018);
    gain.setTargetAtTime(1, this.now + seconds, 0.24);
  }

  private make(channel: Channel, buffer: AudioBuffer, loop: boolean): Voice {
    const ctx = this.ctx,
      source = ctx.createBufferSource(),
      gain = ctx.createGain();
    const pan = ctx.createStereoPanner(),
      filter = ctx.createBiquadFilter();
    filter.type = 'lowpass';
    filter.Q.value = -0.5;
    source.buffer = buffer;
    source.loop = loop;
    gain.gain.value = 0;
    source.connect(filter).connect(gain).connect(pan).connect(this.buses[channel]);
    const voice = { source, gain, pan, filter, channel, last: this.now, end: Infinity };
    source.onended = () => {
      this.shots.delete(voice);
      source.disconnect();
      filter.disconnect();
      gain.disconnect();
      pan.disconnect();
      if (this.preview === voice) this.preview = undefined;
    };
    return voice;
  }

  private release(v: Voice) {
    v.gain.gain.cancelScheduledValues(this.now);
    v.gain.gain.setTargetAtTime(0, this.now, 0.008);
    v.source.stop(this.now + 0.042);
  }

  play(id: Cue, channel: Channel, volume: number, rate = 1, where = centre, delay = 0, preview = false) {
    const buffer = this.buffers.get(id);
    if (!buffer || volume * where.level < 0.004 || this.mix[channel] === 0) return false;
    let count = 0;
    // Offline rendering defers onended until the entire capture has run.
    // Prune by the audio clock too so recordings and live play have the same cap.
    for (const v of this.shots) {
      if (v.end <= this.now) this.shots.delete(v);
      else if (v.channel === channel) count++;
    }
    if (!preview && count >= limits[channel]) return false;
    const v = this.make(channel, buffer, false);
    v.end = this.now + delay + buffer.duration / rate;
    this.shots.add(v);
    if (preview) this.preview = v;
    v.source.playbackRate.value = rate;
    v.gain.gain.value = volume * where.level;
    v.pan.pan.value = where.pan;
    v.filter.frequency.value = where.cutoff;
    v.source.start(this.now + delay);
    return true;
  }

  bed(key: string, id: Cue, channel: Channel, level: number, rate = 1, where = centre) {
    let v = this.beds.get(key);
    const target = this.mix[channel] ? level * where.level : 0;
    if (target < 0.003) {
      if (v && this.now - v.last > 0.4) {
        this.release(v);
        this.beds.delete(key);
      } else if (v) v.gain.gain.setTargetAtTime(0, this.now, 0.085);
      return;
    }
    const clip = this.buffers.get(id);
    if (!clip) return;
    if (v && v.source.buffer !== clip) {
      this.release(v);
      this.beds.delete(key);
      v = undefined;
    }
    if (!v) {
      v = this.make(channel, clip, true);
      this.beds.set(key, v);
      v.source.playbackRate.value = rate;
      v.pan.pan.value = where.pan;
      v.filter.frequency.value = where.cutoff;
      v.source.start(this.now, this.now % clip.duration);
    }
    v.last = this.now;
    v.gain.gain.setTargetAtTime(target, this.now, channel === 'machine' ? 0.046 : 0.15);
    v.source.playbackRate.setTargetAtTime(rate, this.now, 0.065);
    v.pan.pan.setTargetAtTime(where.pan, this.now, 0.09);
    v.filter.frequency.setTargetAtTime(where.cutoff, this.now, 0.1);
  }

  stopPreview() {
    if (this.preview) {
      this.release(this.preview);
      this.shots.delete(this.preview);
    }
    this.preview = undefined;
  }

  clear(all = false) {
    if (all) this.stopPreview();
    for (const v of this.beds.values()) this.release(v);
    this.beds.clear();
    for (const v of this.shots) {
      if (!all && (v.channel === 'desk' || v === this.preview)) continue;
      this.release(v);
      this.shots.delete(v);
    }
    this.last.clear();
    this.duck.gain.cancelScheduledValues(this.now);
    this.duck.gain.setTargetAtTime(1, this.now, 0.02);
  }
}
