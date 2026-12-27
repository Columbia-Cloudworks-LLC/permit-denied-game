import {
  defaultAim,
  effects,
  emptyPlan,
  sides,
  type Action,
  type Aim,
  type Cue,
  type Plan,
  type Rule,
} from '../wreck/plan';
import type { Moment } from '../wreck/runtime';
import { whole } from '../wreck/targets';
import { worldToScreen } from '../world/iso';
import { stats } from './crashLab';
import { fresh } from '../garage/design';
import { registerVehicle } from './smash';
import { partPose } from '../vehicle/runtime';
import type { DriveInput } from '../vehicle/dozer';
import type { Desk } from './desk';
import { readSubject, source } from './documents';
import type { DraftPackage } from './package';
import { pretty } from './parts';
import { Replay, matchMoment, uniqueMoments } from './wreckReplay';
import { Brush } from './wreckBrush';

export const tools = ['Inspect', 'Fracture', 'Debris', 'Effects', 'Impact', 'Sequence', 'Erase'] as const;
export type Tool = (typeof tools)[number];

export const presetRules: Record<string, Partial<Rule>> = {
  Shatter: { seam: 'weak', debris: 'glass', size: 0.55, scatter: 1.65, stay: 'light' },
  Crumble: { seam: 'weak', debris: 'brick', size: 1.2, scatter: 0.55, finish: 'pile' },
  Splinter: { debris: 'wood', size: 0.65, scatter: 1.4 },
  Buckle: { seam: 'weld', debris: 'metal', scatter: 0.55, finish: 'scrap' },
  Topple: { seam: 'hinge', direction: 'south', debris: 'concrete', size: 1.6, stay: 'heavy' },
  Burst: { seam: 'weak', debris: 'metal', scatter: 2, finish: 'scorch' },
};
export type TestPhoto = { side: Aim['side']; url: string; broken: number; hit: boolean; frame: number };
export const newId = (p: Plan) => {
  let i = 1;
  while (p.cues.some((c) => c.id === 'cue-' + i)) i++;
  return 'cue-' + i;
};
export function makeCue(p: Plan, target: string, action: Action, delay = 0, after?: string): Cue {
  const c: Cue = {
    id: newId(p),
    target,
    source: target,
    action,
    delay,
    when: after ? 'after' : effects.some((k) => k === action) ? 'break' : 'impact',
  };
  if (after) c.after = after;
  p.cues.push(c);
  return c;
}

export class WreckDesk {
  tool: Tool = 'Inspect';
  pane: Tool | 'Review' | 'Layers' | 'Parts' | 'Checks' | '' = '';
  selected = '';
  cueId = '';
  brush = new Brush(this);
  seam: NonNullable<Rule['seam']> = 'weak';
  swatch: NonNullable<Rule['debris']> = 'glass';
  effect: Action = 'dust';
  erase: 'all' | 'fracture' | 'debris' | 'effects' = 'all';
  perCell = false;
  plan = emptyPlan();
  aim: Aim = { ...defaultAim };
  inputs?: DriveInput[];
  parked = false;
  private previewing = false;
  private previewPlan?: Plan;
  private observed = 0;
  readonly index = new Map<string, Desk['parts'][number]>();
  private resize = () => {
    if (this.active) this.e.view.fit();
  };
  rate = 1;
  limit = 300;
  follow = false;
  trackVehicle = false;
  private camera?: Desk['view']['camera'];
  baseline = false;
  reference?: Plan;
  private comparison?: DraftPackage;
  softness: import('../garage/design').Sector['softness'] = 'standard';
  playing = false;
  recording = false;
  busy = false;
  frame = 0;
  photos: TestPhoto[] = [];
  testing = false;
  events: Moment[] = [];
  pin?: { event: Moment; delta: number };
  replay!: Replay;
  private loaded?: DraftPackage;
  private useCleanCheckpoint = false;
  private livePaint = false;
  private generation = 0;
  private pending = 0;
  private detach?: () => void;
  private aimKey = '';
  private observer = () => {
    if (document.hidden) this.pause();
  };
  update = () => {};
  refreshEvents = () => {};
  constructor(readonly e: Desk) {
    this.selected = e.part?.p.id ?? '';
    if (e.view.lot?.bay.vehicle?.custom) {
      this.trackVehicle = true;
      this.camera = { ...e.view.camera };
    }
    this.pane = this.selected ? 'Inspect' : '';
    e.drawer = '';
    e.wreck = this;
    document.addEventListener('visibilitychange', this.observer);
    window.addEventListener('resize', this.resize);
    e.refresh();
  }
  get active() {
    return this.e.wreck === this;
  }
  get rule() {
    return this.plan.rules.find((r) => r.target === this.selected);
  }
  get cue() {
    return this.plan.cues.find((c) => c.id === this.cueId);
  }
  get subject() {
    return readSubject(this.e.draft);
  }
  get parts() {
    return this.replay.run.parts;
  }
  name(id: string): string {
    if (id === whole) return this.e.building ? 'Whole building' : pretty(this.e.draft.kind);
    if (id.startsWith('@floor-')) return 'Floor ' + (1 + Number(id.slice(7)));
    if (id === '@monument') return 'Landmark figure';
    if (id.startsWith('part:')) return pretty(id.slice(5));
    const n = this.parts.get(id)?.[0],
      part = this.index.get(n?.group ?? id);
    if (!part) return id;
    const cell = n?.cell;
    const suffix = cell && id !== n.group ? ' · ' + (cell.gx + 1) + ',' + (cell.gy + 1) : '';
    return part.label + ' · ' + pretty(part.p.material) + ' · ' + part.p.id + suffix;
  }
  get chosen() {
    if (this.selected && this.parts.has(this.selected)) return this.selected;
    return whole;
  }
  get ids() {
    const linked = new Set(this.plan.cues.flatMap((c) => [c.source, c.target]));
    const out = [...this.parts.keys()].filter((k) => !k.includes('/') || k === this.selected || linked.has(k));
    return out.sort((a, b) => Number(b.startsWith('@')) - Number(a.startsWith('@')));
  }
  private build() {
    const subject = this.baseline && this.comparison ? readSubject(this.comparison) : this.subject;
    if (this.baseline && !this.reference && subject.kind === 'vehicle' && subject.definition.garage) {
      const g = subject.definition.garage.design;
      g.sectors = fresh(subject.source).sectors;
      g.joints = {};
    }
    if (this.baseline && this.reference) subject.wreck = this.reference;
    else if (this.previewPlan) subject.wreck = this.previewPlan;
    this.replay = new Replay(subject, this.e.view.view, {
      aim: this.aim,
      inputs: this.inputs,
      baseline: this.baseline && !this.reference,
      parked: this.parked,
    });
    this.observed = 0;
    this.e.view.replay = this.replay;
  }
  /** Rebuild after history edits, preserving playhead, camera, cutaway and drive inputs. */
  sync() {
    if (this.loaded === this.e.draft) return;
    const first = !this.loaded;
    if (this.loaded && this.replay?.lot.bay.vehicle?.custom && !this.baseline && !this.follow) {
      const before = source(this.loaded),
        after = source(this.e.draft);
      const physics = (s: typeof before) => {
        const g = s.garage as import('../garage/design').Garage | undefined;
        return JSON.stringify({ ...s, garage: g && { ...g, sectors: null, joints: null } });
      };
      this.useCleanCheckpoint = physics(before) === physics(after);
    }
    this.loaded = this.e.draft;
    this.index.clear();
    for (const item of this.e.parts) this.index.set(item.p.id, item);
    this.plan = (source(this.loaded).destruction as Plan | undefined) ?? emptyPlan();
    const key = JSON.stringify(this.plan.preview ?? defaultAim);
    if (this.aimKey !== key) this.aim = { ...(this.plan.preview ?? defaultAim) };
    this.aimKey = key;
    this.baseline = false;
    this.photos = [];
    if (!this.cue) this.cueId = '';
    if (this.livePaint && !first) {
      this.livePaint = false;
      this.replay.run.plan.cues = structuredClone(this.plan.cues);
      this.replay.checkpoints.clear();
      this.show();
    } else this.seek(first ? 0 : this.frame, true, !!this.pin && this.follow, true);
    if (!this.parts.has(this.selected)) this.selected = this.parts.size === 1 ? whole : '';
    if (first && innerWidth < 781) this.e.view.fit();
  }
  /** Slider drags audition a disposable copy. Only change commits an undo step. */
  audition(fn: () => void) {
    if (!this.active || this.testing || this.recording) return;
    this.previewing = true;
    try {
      fn();
    } finally {
      this.previewing = false;
      this.previewPlan = undefined;
    }
  }
  edit(change: (p: Plan) => void) {
    if (this.playing || this.testing) this.pause(false);
    if (this.previewing) {
      this.previewPlan = structuredClone(this.plan);
      change(this.previewPlan);
      this.baseline = false;
      this.seek(this.frame, true, !!this.pin && this.follow, true);
      return;
    }
    this.e.edit((s) => {
      const plan = (s.destruction ??= emptyPlan()) as Plan;
      change(plan);
    });
  }
  patch(values: Partial<Rule>, ids = [this.chosen]) {
    this.edit((p) => {
      for (const target of ids) {
        const r = p.rules.find((r) => r.target === target);
        if (r) Object.assign(r, values);
        else p.rules.push({ ...values, target });
      }
    });
  }
  setCue(values: Partial<Cue>) {
    if (values.target) this.selected = values.target;
    const current = this.cue;
    if (
      current &&
      this.replay.lot.bay.vehicle?.custom &&
      !this.playing &&
      !this.busy &&
      !this.baseline &&
      ['dust', 'smoke', 'sparks'].includes(current.action) &&
      Object.keys(values).every((k) => k === 'tint' || k === 'scale')
    ) {
      const c = this.replay.run.plan.cues.find((c) => c.id === this.cueId)!;
      const scale = (values.scale ?? c.scale ?? 1) / (c.scale ?? 1);
      for (const particle of this.replay.fx.items)
        if (particle.alive && particle.wreckSource?.cue === c.id) {
          particle.size *= scale;
          if ('tint' in values) particle.tint = values.tint ? parseInt(values.tint.slice(1), 16) : undefined;
        }
      Object.assign(c, values);
      if (this.previewing) {
        this.show();
        return;
      }
      this.livePaint = true;
    }
    this.edit((p) => {
      const c = p.cues.find((c) => c.id === this.cueId);
      if (c) Object.assign(c, values);
    });
  }
  addCue(action: Action, after?: string, atFrame = false, offset?: Cue['offset'], onImpact = false) {
    this.edit((p) => {
      const c = makeCue(p, this.chosen, action, atFrame ? Math.max(1, this.frame) : after ? 12 : 0, after);
      this.cueId = c.id;
      if (atFrame) c.when = 'start';
      if (onImpact) c.when = 'impact';
      if (offset) c.offset = offset;
    });
  }
  choose(tool: Tool) {
    this.pause(false);
    this.e.drawer = '';
    this.tool = tool;
    this.pane = tool === 'Inspect' && !this.selected ? '' : tool;
    this.cueId = '';
    this.brush.clear();
    this.e.refresh();
  }
  select(id: string) {
    this.selected = id;
    this.cueId = '';
    this.pane = id ? this.tool : '';
    if (id && this.tool === 'Inspect') this.pane = 'Inspect';
    this.e.refresh();
  }
  openCue(c: Cue) {
    this.pause(false);
    this.selected = c.target;
    this.cueId = c.id;
    this.tool = this.pane = 'Sequence';
    this.e.refresh();
  }
  panel(p: typeof this.pane) {
    this.e.drawer = '';
    this.pane = this.pane === p ? '' : p;
    this.e.refresh();
  }
  eraseTargets(ids: string[]) {
    const keys = new Set(ids);
    this.edit((p) => {
      if (this.erase === 'effects' || this.erase === 'all')
        p.cues = p.cues.filter((c) => !keys.has(c.target) || !effects.some((a) => a === c.action));
      if (this.erase === 'all') p.rules = p.rules.filter((r) => !keys.has(r.target));
      else
        for (const r of p.rules)
          if (keys.has(r.target)) {
            if (this.erase === 'fracture') {
              delete r.seam;
              delete r.strength;
              delete r.direction;
            }
            if (this.erase === 'debris') {
              delete r.debris;
              delete r.size;
              delete r.scatter;
              delete r.stay;
              delete r.tint;
              delete r.finish;
            }
          }
      p.rules = p.rules.filter((r) => Object.keys(r).length > 1);
    });
  }
  park() {
    this.parked = !this.parked;
    this.baseline = false;
    this.pin = undefined;
    this.seek(0, true);
    this.e.refresh();
  }
  setAim(change: Partial<Aim>) {
    this.parked = false;
    this.photos = [];
    this.aim = { ...this.aim, ...change };
    this.inputs = undefined;
    this.pin = undefined;
    this.seek(0, true);
    this.e.refresh();
  }
  private cancel() {
    this.generation++;
    cancelAnimationFrame(this.pending);
    this.playing = this.busy = this.testing = this.recording = false;
    this.detach?.();
    this.detach = undefined;
    this.e.view.input.reset();
  }
  private remember() {
    if (this.observed === this.replay.run.moments.length) return;
    this.observed = this.replay.run.moments.length;
    const moments = uniqueMoments(this.replay.run.moments);
    if (moments.length > this.events.length) this.events = moments;
  }
  private show() {
    this.frame = this.replay.frame;
    const car = this.replay.lot.bay.vehicle;
    if (car && this.trackVehicle && this.camera) {
      if (!this.frame) this.e.view.camera = { ...this.camera };
      else {
        const centre = worldToScreen(car.x, car.y, car.elev + 0.44);
        const size = this.e.view.size(),
          d = this.replay.lot.bay.asset.vehicle!;
        const zoom = Math.max(
          1,
          Math.min(
            this.camera.zoom,
            (size.width - 70) / (24 * (d.length + d.width + 2)),
            (size.height - 215) / (14 * (d.length + d.width + d.height + 1)),
          ),
        );
        this.e.view.camera = { ...centre, zoom };
      }
    }
    const results = document.querySelector('.vg-results'),
      v = this.replay.lot.bay.vehicle;
    if (results && v) results.textContent = (this.baseline ? 'Reference · ' : 'Current · ') + stats(v);
    this.e.view.replay = this.replay;
    this.e.view.render();
    this.update();
  }
  pause(refresh = true) {
    if (!this.playing && !this.busy && !this.testing) return;
    const review = this.testing;
    this.cancel();
    if (review) this.seek(this.frame, true);
    else {
      this.remember();
      this.show();
      this.anchor();
    }
    if (refresh && this.active) this.e.refresh();
  }
  private anchor() {
    const candidates = this.events.filter((m) => m.frame <= this.frame);
    const chosen = candidates.filter((m) => (this.cueId ? m.cue === this.cueId : m.target === this.selected));
    const event = chosen.at(-1) ?? candidates.at(-1);
    this.pin = event ? { event, delta: this.frame - event.frame } : undefined;
  }
  lock(follow: boolean) {
    this.follow = follow;
    if (follow && this.pin) this.seek(this.frame, true, true);
    this.e.refresh();
  }
  seek(target: number, rebuild = false, follow = false, keepPin = false) {
    this.cancel();
    const epoch = this.generation,
      pin = follow ? this.pin : undefined;
    if (rebuild) this.events = [];
    let goal = Math.max(0, Math.min(this.limit, Math.round(target)));
    const reuse = this.useCleanCheckpoint;
    this.useCleanCheckpoint = false;
    if (rebuild || !this.replay || goal < this.replay.frame) {
      if ((!rebuild || reuse) && this.replay?.checkpoints.restore(this.replay, goal, reuse)) {
        this.observed = 0;
        if (reuse) {
          const body = this.e.view.lot!.bay.asset.vehicle!;
          this.replay.lot.bay.asset = { ...this.replay.lot.bay.asset, vehicle: body };
          registerVehicle(body);
        }
      } else this.build();
    }
    const run = this.replay;
    this.busy = true;
    const advance = () => {
      if (!this.active || this.generation !== epoch) return;
      const until = performance.now() + 9;
      if (pin) {
        let found = run.run.moments.find((m) => matchMoment(m, pin.event));
        while (!found && run.frame < this.limit && performance.now() < until) {
          const count = run.run.moments.length;
          run.step();
          if (run.run.moments.length !== count) found = run.run.moments.find((m) => matchMoment(m, pin.event));
        }
        if (found) goal = Math.min(this.limit, found.frame + pin.delta);
        else if (run.frame >= this.limit) {
          if (!this.previewing) this.e.toast('This event no longer occurs in the take. Kept the original frame.');
          this.pin = undefined;
          this.seek(goal, true);
          return;
        } else {
          this.pending = requestAnimationFrame(advance);
          return;
        }
      }
      if (!run.until(goal, until)) {
        this.pending = requestAnimationFrame(advance);
        return;
      }
      this.busy = false;
      this.remember();
      this.show();
      if (!pin && (!keepPin || !this.pin)) this.anchor();
      if (this.pane === 'Inspect' || this.pane === 'Review') this.refreshEvents();
    };
    advance();
    this.update();
  }
  jump(m: Moment) {
    this.selected = m.target;
    this.cueId = m.cue ?? '';
    this.pin = { event: m, delta: 0 };
    this.tool = this.pane = m.cue ? 'Sequence' : 'Inspect';
    this.seek(m.frame, false, false, true);
    this.e.refresh();
  }
  toggleReference() {
    this.pause(false);
    this.reference = this.reference ? undefined : structuredClone(this.plan);
    this.comparison = this.reference ? structuredClone(this.e.draft) : undefined;
    if (this.baseline) this.compare();
    else this.e.refresh();
  }
  compare() {
    this.baseline = !this.baseline;
    this.seek(this.frame, true, false, true);
    this.e.refresh();
  }
  play(record = false) {
    if (this.playing) {
      this.pause();
      return;
    }
    this.cancel();
    if (record) {
      this.inputs = [];
      this.parked = false;
      this.baseline = false;
      this.pane = '';
      this.recording = true;
      this.detach = this.e.view.input.attach(window);
    }
    if (record || this.replay.frame >= this.limit) {
      this.build();
      this.events = [];
      this.frame = 0;
    }
    this.playing = true;
    const epoch = this.generation;
    this.e.refresh();
    let previous = performance.now(),
      owed = 0;
    const next = (now: number) => {
      if (!this.active || epoch !== this.generation) return;
      owed = Math.min(6, owed + (now - previous) * 0.06 * (record ? 1 : this.rate));
      previous = now;
      const deadline = performance.now() + 9;
      while (owed >= 1 && this.replay.frame < this.limit) {
        let input: DriveInput | undefined;
        if (record) {
          input = { ...this.e.view.input.axis(), blade: this.e.view.input.blade() };
          this.inputs!.push(input);
        }
        this.replay.step(input);
        owed--;
        if (performance.now() >= deadline) break;
      }
      if (this.frame !== this.replay.frame) {
        const v = this.replay.lot.bay.vehicle;
        if (v?.custom) {
          const cue = this.replay.lastCue(this.frame);
          const card = cue && this.plan.cues.find((c) => c.id === cue.cue);
          if (card?.punch) {
            previous += card.punch * (1000 / 60);
            owed = 0;
          }
        }
        this.remember();
        this.show();
      }
      if (this.frame >= this.limit) {
        this.pause();
        return;
      }
      this.pending = requestAnimationFrame(next);
    };
    this.pending = requestAnimationFrame(next);
  }
  stress() {
    this.cancel();
    this.photos = [];
    this.testing = true;
    const epoch = this.generation,
      frame = Math.max(150, this.frame);
    let trial: Replay | undefined;
    const next = () => {
      if (!this.active || epoch !== this.generation) return;
      const side = sides[this.photos.length];
      if (!side) {
        this.testing = false;
        this.seek(this.frame, true);
        this.e.refresh();
        return;
      }
      trial ??= new Replay(this.subject, this.e.view.view, { aim: { ...this.aim, side } });
      if (trial.until(frame, performance.now() + 10)) {
        this.e.view.replay = trial;
        this.e.view.render();
        this.photos.push({
          side,
          url: this.e.view.testPicture(),
          frame,
          hit: trial.run.moments.some((m) => m.kind === 'hit'),
          broken: trial.run.nodes.filter((n) => n.broken).length,
        });
        trial = undefined;
        this.e.refresh();
      }
      this.pending = requestAnimationFrame(next);
    };
    this.e.refresh();
    this.pending = requestAnimationFrame(next);
  }
  restorePhoto(p: TestPhoto) {
    this.aim = { ...this.aim, side: p.side };
    this.inputs = undefined;
    this.parked = false;
    this.baseline = false;
    this.seek(p.frame, true);
    this.e.refresh();
  }
  dispose() {
    this.cancel();
    this.e.wreck = undefined;
    this.e.view.replay = undefined;
    if (this.camera) this.e.view.camera = this.camera;
    const body = this.e.view.lot?.bay.asset.vehicle;
    if (body) registerVehicle(body);
    document.removeEventListener('visibilitychange', this.observer);
    window.removeEventListener('resize', this.resize);
  }
  exit() {
    this.dispose();
    this.e.drawer = '';
    this.e.view.render();
    this.e.refresh();
  }
  key(ev: KeyboardEvent) {
    const k = ev.key.toLowerCase();
    if (
      this.e.draft.kind === 'vehicle' &&
      !this.recording &&
      !ev.ctrlKey &&
      !ev.metaKey &&
      (k === 'q' || k === 'e') &&
      !(ev.target instanceof Element && ev.target.closest('input,textarea,select'))
    ) {
      this.e.view.view.facing = (this.e.view.view.facing + (k === 'q' ? 3.75 : 0.25)) % 4;
      this.seek(this.frame, true);
      this.e.refresh();
      ev.preventDefault();
      return;
    }
    if (k === 'escape') {
      if (this.playing || this.busy || this.testing) this.pause();
      else if (this.pane) {
        this.pane = '';
        this.e.refresh();
      } else this.exit();
    } else if (ev.target instanceof Element && ev.target.closest('input,textarea,select,[contenteditable]')) return;
    else if (this.recording) {
      if (k === 'p') this.pause();
      else return;
    } else if (ev.ctrlKey || ev.metaKey) {
      if (k === 'z' || k === 'y') this.e.undo(k === 'y' || ev.shiftKey);
      else if (k === 's') void this.e.publish();
      else return;
    } else if (k === ' ' && !ev.repeat) this.play();
    else if (k === 'arrowright' || k === 'arrowleft') this.seek(this.frame + (k === 'arrowright' ? 1 : -1));
    else if (k === 'r') this.seek(0, true);
    else if (k === 'g') this.e.view.fit();
    else return;
    ev.preventDefault();
  }
  position(id: string) {
    const list = this.parts.get(id);
    if (!list) return;
    const b = { x: 0, y: 0, z: 0 };
    for (const n of list) {
      const q = n.part === undefined ? n : partPose(this.replay.lot.bay.vehicle!, n.part);
      b.x += q.x / list.length;
      b.y += q.y / list.length;
      b.z += q.z / list.length;
    }
    return b;
  }
}
