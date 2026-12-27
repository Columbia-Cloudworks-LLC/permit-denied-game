import type { AudioBus } from '../../audio/synth';
import type { Dozer } from '../../vehicle/dozer';
import type { Campus } from './systems';

type Output = NonNullable<AudioBus['siteOutput']>;
/** All emitters share the game's mute, pause and device recovery. No separate AudioContext. */
function plant({ ctx, master, noise }: Output) {
  const main = ctx.createGain();
  main.connect(master);
  const sources: AudioScheduledSourceNode[] = [];
  function emitter(x: number, y: number, frequency: number, air: boolean) {
    const gain = ctx.createGain();
    gain.gain.value = 0;
    const pan = ctx.createStereoPanner?.();
    if (pan) {
      gain.connect(pan);
      pan.connect(main);
    } else gain.connect(main);
    const tone = air ? ctx.createBiquadFilter() : ctx.createOscillator();
    tone.frequency.value = frequency;
    if ('Q' in tone) {
      const src = ctx.createBufferSource();
      tone.type = 'bandpass';
      tone.Q.value = 1.23;
      src.buffer = noise;
      src.loop = true;
      src.connect(tone);
      src.start();
      sources.push(src);
    } else {
      tone.type = 'sine';
      tone.start();
      sources.push(tone);
    }
    tone.connect(gain);
    return (d: Dozer, level: number, pitch = 1) => {
      const dx = x - d.x,
        dy = y - d.y,
        r = Math.hypot(dx, dy);
      gain.gain.setTargetAtTime(level / (1 + (r * r) / 484), ctx.currentTime, 0.16);
      tone.frequency.setTargetAtTime(frequency * pitch, ctx.currentTime, 0.29);
      pan?.pan.setTargetAtTime((0.68 * (dx - dy)) / (r + 4), ctx.currentTime, 0.14);
    };
  }
  const motors = emitter(75, 67, 118, false),
    engine = emitter(74, 62, 67, false);
  const water = emitter(48, 10, 540, true);
  const air = [
    [75, 86],
    [43, 60],
    [108, 60],
    [75, 33],
  ].map(([x, y]) => emitter(x, y, 870, true));
  return {
    update(site: Campus, d: Dozer) {
      let load = 0;
      site.halls.forEach((h, i) => {
        const speed = h.coast * (h.heat > 0 ? 1.48 : 1);
        load += h.coast;
        air[i](d, 0.31 * speed, 0.32 + 0.68 * speed);
      });
      motors(d, load * 0.023, 0.65 + load * 0.087);
      engine(
        d,
        site.generators.some((p) => !p.broken) ? (site.emergency ? 0.16 : site.output() > 25 ? 0.05 : 0) : 0,
        0.99 + Math.sin(site.clock * 17) * 0.025,
      );
      water(d, 0.24 * site.water.level * (1 + 0.27 * Math.sin(site.clock * 1.62)));
    },
    stop() {
      for (const src of sources) src.stop();
      main.disconnect();
    },
  };
}

export class Soundscape {
  private mix?: ReturnType<typeof plant>;
  private nextUpdate = 0;
  private press = -1;
  private birds = 2.4;
  private quiet = false;
  private kiosk = false;
  private answered = false;
  stop = () => {
    this.mix?.stop();
    this.mix = undefined;
  };
  update(bus: AudioBus, site: Campus, d: Dozer) {
    const t = site.clock;
    if (t < this.nextUpdate) return;
    this.nextUpdate = t + 0.067;
    if (bus.muted) {
      this.stop();
      return;
    }
    const port = bus.siteOutput;
    if (!port || port.ctx.state !== 'running') return;
    if (!this.mix) {
      this.mix = plant(port);
      bus.onHush = this.stop;
    }
    this.mix.update(site, d);
    const press = site.station.permit;
    const impact = Math.floor(t + 0.03);
    if (
      impact !== this.press &&
      site.silence < 0 &&
      press.age < 0 &&
      !press.host.powerOut &&
      Math.hypot(d.x - press.x, d.y - press.y) < 16
    )
      bus.permitStamp();
    this.press = impact;
    if (site.silence >= 0 && !this.quiet) {
      this.quiet = true;
      bus.gridDown();
    }
    if (site.survey && !this.kiosk) {
      this.kiosk = true;
      bus.blip(1040, 0.19, 0.094, 'sine');
    }
    if (site.answer >= 0 && !this.answered) {
      this.answered = true;
      bus.permitStamp();
    }
    if (site.output() <= 50 && t > this.birds && site.town.weatherDetail !== 'off') {
      this.birds = t + 4.1 + Math.cos(t) * 1.5;
      // The town becomes audible again: short irregular trills above the idling dozer.
      const { ctx, master } = port;
      for (let i = 0; i < 3; i++) {
        const osc = ctx.createOscillator(),
          g = ctx.createGain();
        const start = ctx.currentTime + [0, 0.14, 0.37][i],
          f = 2240 + Math.sin(t * 1.4 + i) * 390;
        osc.frequency.setValueAtTime(f, start);
        osc.frequency.exponentialRampToValueAtTime(f * 1.42, start + 0.055);
        osc.frequency.exponentialRampToValueAtTime(f * 0.84, start + 0.092);
        g.gain.setValueAtTime(0, start);
        g.gain.linearRampToValueAtTime(0.029, start + 0.024);
        g.gain.exponentialRampToValueAtTime(0.0001, start + 0.103);
        osc.connect(g);
        g.connect(master);
        osc.start(start);
        osc.stop(start + 0.105);
      }
    }
  }
}
