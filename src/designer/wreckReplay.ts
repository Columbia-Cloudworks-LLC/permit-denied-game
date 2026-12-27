import { Checkpoints } from './checkpoints';
import { ParticlePool } from '../fx/particles';
import { createDozer, type DriveInput } from '../vehicle/dozer';
import { bindWreck, type Moment } from '../wreck/runtime';
import { emptyPlan, sides, type Aim } from '../wreck/plan';
import type { IsolateLot } from '../debug/isolateLot';
import { createSubjectLot, stepSmash, type SmashSession } from './smash';
import { dressIsolateLot, type ViewState } from './preview';
import type { Subject } from './package';

export function approach(lot: IsolateLot, a: Aim) {
  const b = lot.bay.building,
    v = lot.bay.vehicle,
    p = lot.bay.prop,
    vehicle = lot.bay.asset.vehicle;
  if (v && vehicle?.garage) {
    // Vehicle aims are relative to its nose at all sixteen turntable stops.
    const a0 = (sides.indexOf(a.side) * Math.PI) / 4,
      dx = -Math.sin(a0),
      dy = Math.cos(a0);
    const l = vehicle.length / 2,
      b = vehicle.width / 2;
    const offset = a.offset * Math.min(l / Math.max(1e-7, Math.abs(dy)), b / Math.max(1e-7, Math.abs(dx)));
    const u = dy * offset,
      z = -dx * offset;
    const t = Math.min(
      Math.abs(dx) < 1e-6 ? Infinity : (l - u * Math.sign(dx)) / Math.abs(dx),
      Math.abs(dy) < 1e-6 ? Infinity : (b - z * Math.sign(dy)) / Math.abs(dy),
    );
    const c = Math.cos(v.heading),
      s = Math.sin(v.heading),
      x = dx * c - dy * s,
      y = dx * s + dy * c;
    const end = { x: v.x + u * c - z * s + x * t, y: v.y + u * s + z * c + y * t, z: 0 };
    return { x: end.x + x * 5.2, y: end.y + y * 5.2, heading: Math.atan2(-y, -x), end };
  }
  const flip = v && Math.abs(Math.sin(v.heading)) > 0.7;
  const w = b ? b.w * b.cellSize : (p?.w ?? (flip ? vehicle!.width : vehicle!.length));
  const d = b ? b.d * b.cellSize : (p?.d ?? (flip ? vehicle!.length : vehicle!.width));
  const x = v ? v.x : (b?.x ?? p!.x) + w / 2,
    y = v ? v.y : (b?.y ?? p!.y) + d / 2;
  const angle = (sides.indexOf(a.side) * Math.PI) / 4,
    dx = -Math.sin(angle),
    dy = Math.cos(angle);
  const target = { x: x + dy * a.offset * w * 0.5, y: y - dx * a.offset * d * 0.5 };
  // A ray through the chosen contact point exits the nearest side of the lot.
  const edge = (delta: number, extent: number, bias: number) =>
    Math.abs(delta) < 1e-5 ? Infinity : (extent / 2 - Math.sign(delta) * bias) / Math.abs(delta);
  const t = Math.min(edge(dx, w, target.x - x), edge(dy, d, target.y - y));
  return {
    x: target.x + dx * (t + 5.2),
    y: target.y + dy * (t + 5.2),
    heading: Math.atan2(-dy, -dx),
    end: { x: target.x + dx * t, y: target.y + dy * t, z: 0 },
  };
}

const idle: DriveInput = { throttle: 0, steer: 0, blade: false };
export type Trial = { aim: Aim; inputs?: DriveInput[]; baseline?: boolean; parked?: boolean };
export function autoInput(aim: Aim, frame: number): DriveInput {
  if (frame >= 145) return idle;
  return {
    throttle: 1,
    steer: 0,
    blade: aim.blade,
    topSpeed: aim.speed === 'crawl' ? 2.8 : aim.speed === 'cruise' ? 5.8 : undefined,
    boost: aim.speed === 'boost' && frame < 45 ? { speed: 21, turn: 1 } : undefined,
  };
}

/** A fresh, seeded production lot per take. Replay the input stream, never serialized Pixi objects. */
export class Replay {
  readonly checkpoints = new Checkpoints();
  readonly session: SmashSession;
  readonly fx = new ParticlePool();
  readonly run;
  readonly start;
  readonly lot: IsolateLot;
  constructor(
    subject: Subject,
    view: ViewState,
    readonly trial: Trial,
  ) {
    const copy = structuredClone(subject);
    if (trial.baseline) delete copy.wreck;
    const lot = (this.lot = createSubjectLot(copy, { variant: view.variant }));
    dressIsolateLot(lot, view);
    if (lot.bay.vehicle) lot.bay.vehicle.heading = (view.facing * Math.PI) / 2;
    this.run = lot.town.wrecks?.[0] ?? bindWreck(lot.town, lot.bay, emptyPlan());
    this.run.record = true;
    this.start = approach(lot, trial.aim);
    lot.dozer = createDozer(this.start.x, this.start.y, this.start.heading);
    this.fx.ownerAt = lot.town.debrisOwnerAt;
    this.fx.reseed(lot.town.seed);
    this.session = { lot, cash: 0, ticks: 0 };
  }
  lastCue(since = -1) {
    const list = this.run.moments;
    for (let i = list.length - 1; i >= 0 && list[i].frame > since; i--) if (list[i].kind === 'cue') return list[i];
  }
  get frame() {
    return this.session.ticks;
  }
  step(input?: DriveInput) {
    const t = this.trial;
    stepSmash(
      this.session,
      t.parked ? idle : (input ?? (t.inputs ? (t.inputs[this.frame] ?? idle) : autoInput(t.aim, this.frame))),
      this.fx,
    );
    this.checkpoints.save(this);
  }
  until(frame: number, deadline = Infinity) {
    while (this.frame < frame) {
      this.step();
      if (performance.now() >= deadline) break;
    }
    return this.frame === frame;
  }
}
export function uniqueMoments(list: Moment[]) {
  const seen = new Set<string>();
  return list.filter((m) => {
    if (m.cue) return true;
    const key = m.kind === 'hit' ? 'hit' : m.kind + ':' + m.frame + ':' + m.target;
    if (seen.has(key)) return false;
    seen.add(key);
    return true;
  });
}
export const matchMoment = (a: Moment, b: Moment) =>
  a.kind === b.kind && a.target === b.target && a.part === b.part && a.cue === b.cue;
