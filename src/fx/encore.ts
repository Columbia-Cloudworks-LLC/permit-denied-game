import type { AudioBus } from '../audio/synth';
import { Rng } from '../game/rng';
import type { Dozer } from '../vehicle/dozer';
import type { Town } from '../world/town';
import { heightAt } from '../world/elevation';
import { worldToScreen } from '../world/iso';
import { ParticlePool } from './particles';

const shows = [
  'Fireworks',
  'Chain Reaction',
  'Grand Finale',
  'Money Talks',
  'Storm Front',
  'Grid Down',
  'Victory Lap',
  'Aftermath',
  'American Dream',
  'Controlled Demolition',
  'Insurance Nightmare',
  'Wrong Address',
] as const;
export type Show = (typeof shows)[number] | 'Engine Cooked' | 'Full Clear';
type Camera = { camX: number; camY: number; zoom: number };
export type Burst = {
  x: number;
  y: number;
  at: number;
  size: number;
  hue: number;
  kind: 'star' | 'blast' | 'money' | 'arc' | 'dust' | 'claim';
};
const smooth = (v: number) => (v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v));
const weights = [15, 15, 10, 9, 8, 8, 7, 5, 8, 8, 5, 2];

export function pickShow(last?: Show, random = Math.random()): Show {
  const total = weights.reduce((n, w, i) => n + (shows[i] === last ? 0 : w), 0);
  let roll = random * total;
  for (let i = 0; i < shows.length; i++) {
    if (shows[i] !== last && (roll -= weights[i]) < 0) return shows[i];
  }
  return last === shows[0] ? shows[1] : shows[0];
}

/** The only moving things during a presentation are visual. Even the last impact's
 * particles run on a copy so a skip cannot change deposits, cash or replay state. */
export class Encore {
  readonly particles = new ParticlePool();
  readonly bursts: Burst[] = [];
  readonly origin: { x: number; y: number };
  readonly start: Camera;
  readonly duration: number;
  readonly failure: boolean;
  age = 0;
  private sounded = 0;
  private stamped = false;

  constructor(
    readonly show: Show,
    town: Town,
    dz: Dozer,
    camera: Camera,
    fx: ParticlePool,
    readonly reduced: boolean
  ) {
    this.start = { camX: camera.camX, camY: camera.camY, zoom: camera.zoom };
    this.origin = worldToScreen(dz.x, dz.y, dz.elev);
    this.failure = show === 'Engine Cooked';
    this.duration = reduced ? 3 : this.failure ? 4.5 : 11.5;
    fx.items.forEach((p, i) => {
      if (p.alive) Object.assign(this.particles.items[i], p);
    });
    const rng = new Rng(town.seed ^ 0xfaba77);
    const sites = town.buildings
      .map((b) => {
        const x = b.x + (b.w * b.cellSize) / 2,
          y = b.y + (b.d * b.cellSize) / 2;
        const p = worldToScreen(x, y, town.network.grade ? heightAt(town.network.grade, x, y) : 0);
        const distance = Math.hypot(p.x - this.origin.x, p.y - this.origin.y);
        return { ...p, distance, order: distance * (b.collapseBonusPaid || b.campaignLandmark ? 0.3 : 1) };
      })
      .sort((a, b) => a.order - b.order);
    const near = sites.filter((s) => s.distance < 550).slice(0, 14);
    const palette =
      show === 'American Dream' ? [0xff5050, 0xfff7dc, 0x51a4ff] : [0xffba32, 0x64eaff, 0xff597d, 0x75ffb8, 0xffed9e];
    const add = (at: number, kind: Burst['kind'], p = this.origin, size = 1) => {
      this.bursts.push({ x: p.x, y: p.y, kind, at, size, hue: rng.pick(palette) });
    };
    if (this.failure) {
      add(0.35, 'arc');
      add(1, 'arc');
      add(1.9, 'blast', this.origin, 1.1);
      add(2.1, 'dust');
      return;
    }
    for (let i = 0; i < 22; i++) {
      const site = (i % 4 === 3
        ? rng.pick(sites.length ? sites : [this.origin])
        : near[i % Math.max(1, near.length)]) ?? {
        x: this.origin.x + rng.range(-290, 290),
        y: this.origin.y + rng.range(-150, 150),
      };
      const at = 1.8 + 0.33 * i;
      switch (show) {
        case 'Chain Reaction':
          add(1.6 + Math.min(7, 0.009 * (sites[i]?.distance ?? i * 35)), 'blast', sites[i] ?? site, 1.35);
          break;
        case 'Grand Finale':
          add(at, 'dust', site, 1.7);
          add(at + 0.12, 'star', site, 1.25);
          break;
        case 'Money Talks':
          add(at, 'money', site, 1.5);
          break;
        case 'Storm Front':
          if (!(i % 3)) add(at, 'arc', site, 1.5);
          add(at, 'dust', site);
          break;
        case 'Grid Down':
          add(at, 'arc', site);
          break;
        case 'Victory Lap':
          if (!(i % 2)) add(at, 'star', site, 0.8);
          break;
        case 'Aftermath':
          if (i === 18) add(at, 'blast', near[0] ?? this.origin, 3.3);
          break;
        case 'Controlled Demolition':
          add(4.6 + Math.floor(i / 5) * 1.05, 'blast', site);
          break;
        case 'Insurance Nightmare':
          add(at, 'claim', site);
          break;
        case 'Wrong Address':
          if (i === 15) add(at, 'dust', this.origin, 0.75);
          break;
        case 'Full Clear':
          add(at, 'money', site);
          add(at, 'star', site, 1.65);
          break;
        default:
          add(at, 'star', site, rng.range(0.85, 1.45));
      }
    }
    if (!['Aftermath', 'Wrong Address', 'Grid Down'].includes(show)) {
      for (let i = -2; i <= 2; i++)
        add(9.1 + Math.abs(i) * 0.12, 'star', { x: this.origin.x + i * 155, y: this.origin.y + Math.abs(i) * 44 }, 1.4);
    }
    this.bursts.sort((a, b) => a.at - b.at);
  }

  get stamp() {
    return this.age >= this.duration - (this.reduced ? 1 : 1.45);
  }
  get done() {
    return this.age >= this.duration;
  }
  get skippable() {
    return this.age > (this.failure ? 0.8 : 1.65);
  }

  skip() {
    this.age = this.duration;
    this.sounded = this.bursts.length;
    this.stamped = true;
  }

  step(dt: number, audio: AudioBus) {
    this.age += dt;
    this.particles.step(this.age < 1.65 ? dt * 0.28 : dt);
    let played = false;
    while (this.sounded < this.bursts.length && this.bursts[this.sounded].at <= this.age) {
      const b = this.bursts[this.sounded++];
      if (played || this.reduced) continue;
      if (b.kind === 'blast') audio.fireball(b.size);
      else if (b.kind === 'arc') audio.electricSnap(1);
      else if (b.kind === 'star') {
        audio.noiseBurst(0.22, 0.14, 600);
        audio.blip(95, 0.12, 0.14, 'sine');
      } else if (b.kind === 'dust') audio.collapse(0.65);
      else audio.cash();
      played = true;
    }
    if (this.stamp && !this.stamped) {
      audio.permitStamp();
      this.stamped = true;
    }
  }

  /** Preserve the isometric axes. Dolly out and arc around the machine in projected space. */
  frame(camera: Camera, width: number, height: number) {
    if (this.reduced) return;
    const t = this.age,
      s = this.start;
    const pull = smooth((t - 0.65) / (this.failure ? 2.5 : 3.6));
    const wide = this.failure ? 0.95 : Math.max(0.38, Math.min(0.76, width / 1600, height / 920));
    const arc = this.show === 'Victory Lap' ? 1.9 : 1;
    const zoom = s.zoom + (wide - s.zoom) * pull + 0.08 * Math.sin(t * 1.2) * smooth(t) * (1 - pull);
    const focus = smooth(t / 2.4);
    camera.camX =
      ((s.camX / s.zoom) * (1 - focus) + this.origin.x * focus) * zoom + width * 0.085 * pull * Math.sin(t * 0.7 * arc);
    camera.camY =
      ((s.camY / s.zoom) * (1 - focus) + this.origin.y * focus) * zoom -
      height * pull * (0.1 + 0.046 * Math.cos(t * 0.7 * arc));
    camera.zoom = zoom;
  }
}
