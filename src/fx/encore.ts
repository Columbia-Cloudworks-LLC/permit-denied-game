import { EncoreWorld } from './encoreWorld';
import { cellPresent, type Building } from '../structure/types';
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
  'Act of God',
  'Sinkhole',
  'Meteor Shower',
  'Gas Leak',
  'Domino Effect',
  'The Big One',
  'Hostile Takeover',
  'Final Notice',
  'Budget Cuts',
  'Permit Denied',
] as const;
export type Show = (typeof shows)[number] | 'Engine Cooked' | 'Full Clear' | 'Mile Zero';
type Camera = { camX: number; camY: number; zoom: number };
export type Burst = {
  x: number;
  y: number;
  at: number;
  size: number;
  hue: number;
  target?: Building;
  kind: 'star' | 'blast' | 'money' | 'arc' | 'dust' | 'claim';
};
const smooth = (v: number) => (v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v));
const weights = [15, 15, 10, 9, 8, 8, 7, 5, 8, 8, 5, 2, 4, 3, 5, 4, 4, 4, 3, 3, 4, 1];

export function pickShow(last?: Show, random = Math.random(), town?: Town): Show {
  if (town?.victoryFocus) return 'Mile Zero';
  const standing = town?.buildings.filter((b) => !b.retired && !b.ownShell && !b.fullyDown);
  const tall = standing?.some((b) => b.floors >= 4);
  const odds = weights.map((weight, i) => {
    const name = shows[i];
    if (name === last) return 0;
    if (!standing) return weight;
    if (!standing.length) return name === 'Fireworks' || name === 'American Dream' ? weight : 0;
    if (name === 'Domino Effect') return tall ? weight * 3 : 0;
    if (name === 'Storm Front' || name === 'Budget Cuts') return tall ? weight * 2 : weight;
    if (name === 'Act of God') return tall ? weight : weight * 3;
    return weight;
  });
  const total = odds.reduce((n, w) => n + w, 0);
  let roll = random * total;
  for (let i = 0; i < shows.length; i++) {
    if (shows[i] !== last && (roll -= odds[i]) < 0) return shows[i];
  }
  return last === shows[0] ? shows[1] : shows[0];
}

export class Encore {
  readonly world?: EncoreWorld;
  private thunder = Infinity;
  private shake = 0;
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
    readonly reduced: boolean,
  ) {
    this.start = { camX: camera.camX, camY: camera.camY, zoom: camera.zoom };
    this.origin = worldToScreen(dz.x, dz.y, dz.elev);
    this.failure = show === 'Engine Cooked';
    this.duration = reduced ? 3 : this.failure ? 4.5 : 11.5;
    fx.items.forEach((p, i) => {
      if (p.alive) Object.assign(this.particles.items[i], p);
    });
    if (show === 'Mile Zero' && town.victoryFocus) {
      const { x, y, z } = town.victoryFocus;
      this.origin = worldToScreen(x, y, z);
      this.duration = reduced ? 3 : 5.5;
      return;
    }
    const rng = new Rng(town.seed ^ 0xfaba77);
    const sites = town.buildings
      .filter((b) => !b.retired && !b.ownShell && b.cells.some(cellPresent))
      .map((b) => {
        const x = b.x + (b.w * b.cellSize) / 2,
          y = b.y + (b.d * b.cellSize) / 2;
        const p = worldToScreen(x, y, town.network.grade ? heightAt(town.network.grade, x, y) : 0);
        const distance = Math.hypot(p.x - this.origin.x, p.y - this.origin.y);
        return { ...p, b, distance, order: distance };
      })
      .sort((a, b) => a.order - b.order);
    const near = sites.filter((s) => s.distance <= Math.max(690, sites[0]?.distance ?? 0)).slice(0, 12);
    if (show === 'Storm Front' || show === 'Domino Effect') near.sort((a, b) => b.b.floors - a.b.floors);
    if (show === 'Chain Reaction' || show === 'Victory Lap' || show === 'Domino Effect') {
      for (let i = 1; i < near.length; i++) {
        const prev = near[i - 1]!;
        const distance = (s: typeof prev) => Math.hypot(s.b.x - prev.b.x, s.b.y - prev.b.y);
        near.splice(i, near.length - i, ...near.slice(i).sort((a, b) => distance(a) - distance(b)));
      }
    }
    if (!this.failure && !reduced) {
      this.world = new EncoreWorld(
        town,
        dz,
        near.map((s) => s.b),
        this.particles,
      );
      near.forEach((site, i) => (site.b = this.world!.sim.buildings[i]!));
    }
    const palette =
      show === 'American Dream' ? [0xff5050, 0xfff7dc, 0x51a4ff] : [0xffba32, 0x64eaff, 0xff597d, 0x75ffb8, 0xffed9e];
    const add = (
      at: number,
      kind: Burst['kind'],
      p: { x: number; y: number; b?: Building } = this.origin,
      size = 1,
      hit = kind === 'blast' || kind === 'arc',
    ) => {
      this.bursts.push({
        x: p.x,
        y: p.y,
        kind,
        at,
        size,
        target: hit && this.world ? p.b : undefined,
        hue: rng.pick(palette),
      });
    };
    if (this.failure) {
      add(0.35, 'arc');
      add(1, 'arc');
      add(1.9, 'blast', this.origin, 1.1);
      add(2.1, 'dust');
      return;
    }
    for (let i = 0; i < 22; i++) {
      const site = near[i % near.length] ?? this.origin;
      const at = 1.8 + 0.33 * i;
      switch (show) {
        case 'Chain Reaction':
          if (i < near.length) add(1.6 + i * 0.52, 'blast', site, 1.35);
          break;
        case 'Grand Finale':
          add(at, i % 3 ? 'dust' : 'blast', site, 1.7);
          add(at + 0.12, 'star', site, 1.25);
          break;
        case 'Money Talks':
          add(at, 'money', site, 1.5, true);
          break;
        case 'Storm Front':
          if (!(i % 3)) add(at, 'arc', i < 15 || i === 21 ? (near[0] ?? site) : site, 1.5);
          break;
        case 'Grid Down':
          if (!(i % 2)) add(at, 'arc', near[i / 2] ?? site);
          break;
        case 'Meteor Shower':
        case 'Gas Leak':
          if (!(i % 2)) add(at, 'blast', site, 1.45);
          break;
        case 'Permit Denied':
          if (!(i % 2)) add(at, i % 4 ? 'blast' : 'arc', site, 1.6);
          break;
        case 'Final Notice':
          if (i === 13) add(at, 'dust', near[0] ?? site, 2.8, true);
          break;
        case 'Act of God':
        case 'Budget Cuts':
        case 'Sinkhole':
          add(at, 'dust', near[Math.floor(i / 6)] ?? site, 1.1, true);
          break;
        case 'The Big One':
        case 'Domino Effect':
        case 'Hostile Takeover':
          if (!(i % 2)) add(at, 'dust', near[i / 2] ?? site, 1.4, true);
          break;
        case 'Victory Lap':
          if (!(i % 2)) add(at, 'star', near[i / 2] ?? site, 0.8, true);
          break;
        case 'Aftermath':
          if (i === 18) add(at, 'blast', near[0] ?? this.origin, 3.3);
          break;
        case 'Controlled Demolition':
          add(4.6 + Math.floor(i / 5) * 1.05, 'blast', site);
          break;
        case 'Insurance Nightmare':
          add(at, 'claim', site, 1, true);
          break;
        case 'Wrong Address':
          if (i === 15) add(at, 'blast', near.find((s) => s.b.cells.every((c) => c.hp === c.maxHp)) ?? site, 1.5);
          break;
        case 'Full Clear':
          add(at, 'money', site);
          add(at, 'star', site, 1.65);
          break;
        default:
          add(at, 'star', site, rng.range(0.85, 1.45));
          if (i % 6 === 3) add(at + 0.2, 'blast', site, 1.1);
      }
    }
    if (!['Aftermath', 'Wrong Address', 'Grid Down'].includes(show)) {
      for (let i = -2; i <= 2; i++)
        add(9.1 + Math.abs(i) * 0.12, 'star', { x: this.origin.x + i * 155, y: this.origin.y + Math.abs(i) * 44 }, 1.4);
    }
    if (show === 'Permit Denied') add(9, 'dust', near[0] ?? this.origin, 2.8, true);
    if (show === 'Storm Front') add(9.02, 'arc', near[0] ?? this.origin, 2);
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
    if (this.world && this.show === 'Victory Lap') {
      const driver = this.world.driver;
      const target = this.bursts[this.sounded];
      const b = target?.target;
      if (b) {
        const dx = b.x + (b.w * b.cellSize) / 2 - driver.x,
          dy = b.y + (b.d * b.cellSize) / 2 - driver.y;
        const fraction = Math.min(1, dt / Math.max(0.001, target.at - this.age + dt));
        driver.heading = Math.atan2(dy, dx);
        driver.x += dx * fraction;
        driver.y += dy * fraction;
        driver.motorTime += dt;
        driver.odo += Math.hypot(dx, dy) * fraction;
        driver.elev = (driver.elev ?? 0) * (1 - fraction) + b.elev * fraction;
      }
    }
    const elapsed = this.age < 1.65 ? dt * 0.28 : dt;
    if (this.world) this.world.step(elapsed);
    else this.particles.step(elapsed);
    this.shake = Math.max(0, this.shake - dt * 4);
    if (this.age >= this.thunder) {
      audio.noiseBurst(0.85, 0.32, 105);
      this.thunder = Infinity;
    }
    let played = false;
    while (this.sounded < this.bursts.length && this.bursts[this.sounded].at <= this.age) {
      const b = this.bursts[this.sounded++];
      if (b.target && !b.target.cells.some(cellPresent) && (b.kind === 'arc' || b.kind === 'blast')) {
        b.target = this.world?.sim.buildings.find((building) => building.cells.some(cellPresent));
      }
      this.world?.strike(b, this.show);
      if (b.target) this.shake = b.size;
      if (b.kind === 'arc' && !this.reduced) this.thunder = Math.min(this.thunder, this.age + 0.24);
      if (played || this.reduced) continue;
      if (b.kind === 'blast') audio.fireball(b.size);
      else if (b.kind === 'dust' && b.size > 2) audio.permitStamp();
      else if (b.kind === 'arc') audio.electricSnap(1);
      else if (b.kind === 'star') {
        audio.noiseBurst(0.22, 0.14, 600);
        audio.blip(95, 0.12, 0.14, 'sine');
      } else if (b.kind === 'dust') audio.collapse(0.65);
      else audio.cash();
      played = true;
    }
    if (this.stamp && !this.stamped) {
      if (this.world && !this.reduced && !this.failure) {
        this.shake = 1.1;
        audio.noiseBurst(0.28, 0.18, 90);
        this.particles.radialDust(this.world.driver.x, this.world.driver.y, 5, 24);
      }
      audio.permitStamp();
      this.stamped = true;
    }
  }

  /** Preserve the isometric axes. Dolly out and arc around the machine in projected space. */
  frame(camera: Camera, width: number, height: number) {
    if (this.reduced) return;
    const t = this.age,
      s = this.start;
    if (this.show === 'Mile Zero') {
      const pan = smooth(t / 1.65);
      const zoom = Math.min(1.6, width / 690, height / 440);
      camera.zoom = s.zoom + (zoom - s.zoom) * pan;
      camera.camX = (s.camX / s.zoom * (1 - pan) + this.origin.x * pan) * camera.zoom;
      camera.camY = (s.camY / s.zoom * (1 - pan) + this.origin.y * pan) * camera.zoom;
      return;
    }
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
    const hero = this.world?.sim.buildings[0];
    if (hero && ['Storm Front', 'Final Notice', 'Budget Cuts', 'Aftermath'].includes(this.show)) {
      const centre = worldToScreen(
        hero.x + (hero.w * hero.cellSize) / 2,
        hero.y + (hero.d * hero.cellSize) / 2,
        hero.elev + hero.floors,
      );
      camera.camX += (centre.x * zoom - camera.camX) * focus;
      camera.camY += (centre.y * zoom - camera.camY) * focus;
    }
    if (this.show === 'Victory Lap' && this.world) {
      const d = this.world.driver,
        p = worldToScreen(d.x, d.y, d.elev);
      camera.camX += (p.x * zoom - camera.camX) * focus * 0.8;
      camera.camY += (p.y * zoom - camera.camY) * focus * 0.8;
    }
    camera.camX += Math.sin(t * 73) * this.shake * 5;
    camera.camY += Math.cos(t * 95) * this.shake * 4;
    camera.zoom = zoom;
  }
}
