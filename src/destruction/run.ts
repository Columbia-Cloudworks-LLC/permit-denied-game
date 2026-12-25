import { createIsolateLot } from '../debug/isolateLot';
import { CATALOG_CAPTURE_DOZER } from '../debug/catalogCaptureDozer';
import { stepSmash, type SmashSession } from '../designer/smash';
import { lotStatus } from '../designer/damage';
import { ParticlePool } from '../fx/particles';
import { SIM_DT } from '../game/constants';
import { applyAssetHit, destroyProp } from '../sim/assets';
import { invalidateWorldCollision, spawnFixtureFrags, stepWorld } from '../sim/worldSim';
import { applyContactDamage } from '../structure/building';
import { applyFixtureDamage, fixtureCatalog } from '../structure/interior';
import { cellPresent } from '../structure/types';
import { stampRegionalExterior } from '../structure/regionalExterior';
import { createDozer } from '../vehicle/dozer';
import { hitVehicle, partPose } from '../vehicle/runtime';
import { getAsset } from '../world/catalog';
import { climateById } from '../world/climate';
import { townSeasonState } from '../world/groundCondition';
import type { SeasonId } from '../world/season';
import type { YardAsset } from '../world/yardCatalog';
import { anchor, directions, health, targets, type Side, type Target } from './targets';

export interface Setting { variant: number; climate: string; season: SeasonId }
export const original: Setting = { variant: 0, climate: '', season: 'summer' };

export type Step = { frames: number } & (
  | { kind: 'hit'; indices: number[]; side: Side; force: number | 'skin' }
  | { kind: 'pass'; index: number; side: Side; offset: number; blade: boolean }
  | { kind: 'drive'; throttle: number; steer: number; blade: boolean }
  | { kind: 'wait' }
);

export const duration = (steps: Step[]) => steps.reduce((n, s) => n + s.frames, 0);

export function truncate(steps: Step[], time: number): Step[] {
  const result: Step[] = [];
  for (const s of steps) {
    if (time <= 0) break;
    result.push({ ...s, frames: Math.min(time, s.frames) });
    time -= s.frames;
  }
  return result;
}

/** Controlled loads are fractions of original total strength. Never assign an HP value or a state. */
function strike(session: SmashSession, t: Target, force: number | 'skin', side: Side, fx: ParticlePool) {
  const { town } = session.lot;
  const [nx, ny] = directions[side];
  const { hp, max, skinMax, skin } = health(t);
  const load = force === 'skin' ? skin : (max + skinMax) * force / 100;
  // Four quarter-loads must not strand a fractional-HP panel on floating-point residue.
  const final = force !== 'skin' && t.kind !== 'part' && Math.abs(hp + skin - load) < 1e-9;
  const amount = final ? hp + skin + 1e-10 : load;
  if (!amount) return;
  if (t.kind === 'cell') {
    if (cellPresent(t.c)) applyContactDamage(t.b, t.c, amount, nx, ny, fx, []);
  } else if (t.kind === 'fixture') {
    const mul = fixtureCatalog(t.f.kind).bladeMul;
    if (mul > 0) spawnFixtureFrags(town, applyFixtureDamage(t.b, t.f, amount / mul, nx, ny, fx, [], true).frags);
  } else if (t.kind === 'prop') {
    const p = t.p, mul = getAsset(p.assetId).bladeMul;
    if (mul > 0) applyAssetHit(p, amount / mul, nx, ny, town);
    if (!p.broken && p.hp <= 0) destroyProp(town, p, fx, [], p.x + p.w / 2 - nx, p.y + p.d / 2 - ny);
  } else {
    // Contact strength in impulse units. The vehicle decides which overlapping part takes the load.
    const p = partPose(t.v, t.part);
    hitVehicle(t.v, [{ x: p.x, y: p.y, z: p.z + p.height / 2, nx, ny, nz: 0, impulse: amount * .25, source: 'yard-impact' }]);
  }
}

/** Each pass starts a stock machine outside the lot's contents. No forced contact or clearing of obstacles. */
function lineUp(session: SmashSession, t: Target, step: Extract<Step, { kind: 'pass' }>) {
  const { lot } = session;
  const pt = anchor(t);
  const [nx, ny] = directions[step.side];
  const x = nx ? nx > 0 ? lot.pad - 5 : lot.town.maxX - lot.pad + 5 : pt.x - ny * step.offset;
  const y = ny ? ny > 0 ? lot.pad - 5 : lot.town.maxY - lot.pad + 5 : pt.y + nx * step.offset;
  lot.dozer = createDozer(x, y, Math.atan2(ny, nx));
}

export class Run {
  readonly fx = new ParticlePool();
  session!: SmashSession;
  all!: Target[];
  driving = false;
  steps: Step[] = [];
  get lot() { return this.session.lot; }
  get time() { return this.session.ticks; }
  get end() { return duration(this.steps); }

  constructor(readonly asset: YardAsset, readonly setting: Setting = original) {
    this.rebuild();
  }

  private rebuild() {
    const { variant, climate: id, season } = this.setting;
    if (!Number.isInteger(variant) || variant < 0 || variant >= this.asset.variants) throw Error('Unknown variant');
    const lot = createIsolateLot(this.asset, variant);
    const climate = climateById(id);
    if (climate) {
      Object.assign(lot.town, { climate, ...townSeasonState(season, climate) });
      stampRegionalExterior(lot.town.buildings, climate, lot.town.seed);
      lot.town.visualRevision++;
    }
    this.session = { lot, ticks: 0, cash: 0 };
    this.all = targets(lot);
    this.fx.ownerAt = lot.town.debrisOwnerAt;
    this.fx.reseed(lot.town.seed);
    this.driving = false;
    invalidateWorldCollision();
  }

  // Rewind by reconstructing the lot. Simulation state includes shared references, cache keys and RNG streams.
  seek(frame: number) {
    if (!Number.isInteger(frame) || frame < 0 || frame > this.end) throw Error('Frame outside the replay');
    if (frame < this.time) this.rebuild();
    let start = 0;
    for (const s of this.steps) {
      if (frame === this.time) break;
      const until = Math.min(frame, start + s.frames);
      if (start === this.time) {
        if (s.kind === 'hit') {
          this.driving = false;
          this.lot.dozer = createDozer(-100, -100, 0);
          for (const i of new Set(s.indices)) strike(this.session, this.all[i], s.force, s.side, this.fx);
          invalidateWorldCollision();
        } else if (s.kind === 'pass') {
          this.driving = true;
          lineUp(this.session, this.all[s.index], s);
        }
      }
      while (this.time < until) {
        if (this.driving) {
          const input = s.kind === 'drive' ? s : { throttle: s.kind === 'pass' ? 1 : 0, steer: 0, blade: s.kind === 'pass' && s.blade };
          stepSmash(this.session, input, this.fx);
        } else {
          stepWorld(this.lot.town, this.lot.dozer, this.fx, SIM_DT);
          Object.assign(this.lot.dozer, CATALOG_CAPTURE_DOZER);
          this.session.ticks++;
        }
      }
      start += s.frames;
    }
  }

  /** Making a new hit at an earlier frame branches the replay from exactly that frame. */
  append(...steps: Step[]) {
    this.steps = [...truncate(this.steps, this.time), ...steps];
    this.seek(this.end);
  }

  snapshot() {
    const { town, dozer } = this.lot;
    return {
      asset: this.asset.id, ...this.setting, frame: this.time, ...lotStatus(this.lot),
      rubble: town.rubble.length, player: this.driving ? { x: dozer.x, y: dozer.y, heat: dozer.heat, track: dozer.track } : null,
      targets: this.all.map(t => ({
        index: t.index, kind: t.kind, label: t.label, ...health(t),
        ...(t.kind === 'cell' && { building: t.b.id, x: t.c.gx, y: t.c.gy, faces: t.c.exterior,
          material: t.c.material, support: t.c.isSupport, fall: t.c.fallT, sag: t.c.sag }),
      })),
    };
  }
}
