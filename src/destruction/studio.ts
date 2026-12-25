import { defaultDebugView, type DebugView } from '../debug/view';
import { version } from '../../package.json';
import { Run, original, duration, truncate, type Setting, type Step } from './run';
import { initialTarget, sides, approach, cutSide, section, auditCatalog, type Side } from './targets';
import { View, type Camera } from './view';

export const catalog = auditCatalog();
export type Scope = Parameters<typeof section>[3] | 'custom';
type Mark = { frame: number; title: string; image: string };
export interface Replay {
  version: string; id: string; setting: Setting; steps: Step[]; time: number;
  selection: number[]; index: number; side: Side; scope: Scope;
  layers: DebugView; camera: Camera; player: boolean; markers: boolean;
}

function validate(r: Replay, run: Run) {
  const valid = (i: number) => Number.isInteger(i) && !!run.all[i];
  const group = (ids: number[]) => ids.length && ids.length <= run.all.length && ids.every(valid);
  if (!valid(r.index) || !group(r.selection) || !sides.includes(r.side) ||
      !Object.values(r.camera).every(Number.isFinite) || !(r.camera.scale >= .33 && r.camera.scale <= 12) ||
      !Number.isInteger(r.time) || r.time < 0 || r.time > duration(r.steps) || duration(r.steps) > 36000)
    throw Error('Invalid replay');
  for (const s of r.steps) {
    if (!(Number.isInteger(s.frames) && s.frames >= 1)) throw Error('Invalid duration');
    if (s.kind === 'hit' && group(s.indices) && sides.includes(s.side) &&
        (s.force === 'skin' || (Number.isFinite(s.force) && s.force > 0 && s.force <= 100))) continue;
    if (s.kind === 'pass' && valid(s.index) && sides.includes(s.side) && Math.abs(s.offset) <= 4) continue;
    if (s.kind === 'drive' && Math.abs(s.steer) <= 1 && Math.abs(s.throttle) <= 1) continue;
    if (s.kind !== 'wait') throw Error('Invalid replay action');
  }
}

export class Studio {
  constructor(readonly view = new View()) {}
  run!: Run;
  index = 0;
  selection: number[] = [];
  scope: Scope = 'piece';
  side: Side = 'south';
  markers = false;
  strip: Mark[] = [];
  get target() { return this.run.all[this.index]; }

  load(id: string, setting = original) {
    const asset = catalog.find(a => a.id === id);
    if (!asset) throw Error('Unknown asset ' + id);
    this.run = new Run(asset, setting);
    this.view.layers = { ...defaultDebugView(), effects: false, ...(asset.fixture && { walls: false, roofs: false, maxFloor: 0 }) };
    this.view.player = true;
    this.markers = false;
    this.view.fit(this.run);
    this.select(initialTarget(this.run.all));
    this.strip = [];
  }

  select(index: number, scope: Scope = 'piece', side = approach(this.run.all[index])) {
    const target = this.run.all[index];
    this.index = index;
    this.side = side;
    this.scope = scope;
    this.selection = scope === 'custom' ? [...new Set([index, ...this.selection])] : section(this.run.all, target, side, scope);
  }

  selectCut(indices: number[], side?: Side) {
    this.select(indices[0], 'piece', side ?? cutSide(this.run.all, indices));
    this.selection = [...indices];
    if (indices.length > 1) this.scope = 'custom';
  }

  draw(cold = false) { this.view.draw(this.run, cold); }

  image(width = 320, format = 'image/webp') {
    const source = this.view.app.canvas;
    const thumb = document.createElement('canvas');
    thumb.width = width;
    thumb.height = Math.max(1, Math.round(source.height / source.width * width));
    const ctx = thumb.getContext('2d')!;
    ctx.imageSmoothingQuality = 'high';
    ctx.drawImage(source, 0, 0, width, thumb.height);
    return thumb.toDataURL(format, .92);
  }

  bookmark(title: string) {
    this.strip.push({ frame: this.run.time, title, image: this.image() });
  }

  // Only keyframes are cached as images. Every intervening frame can be independently reconstructed.
  record(steps: Step[], from = this.run.time) {
    const run = this.run;
    run.seek(from);
    run.steps = truncate(run.steps, from);
    this.strip = this.strip.filter(m => m.frame <= from && from !== 0);
    if (!this.strip.length) {
      this.draw(true);
      this.bookmark('Intact');
    }
    let count = run.steps.filter(s => s.kind === 'pass' || s.kind === 'hit').length;
    for (const step of steps) {
      run.append(step);
      this.draw();
      if (step.kind === 'pass' || step.kind === 'hit') count++;
      const title = step.kind === 'pass' ? `Pass ${count}` : step.kind === 'hit' ?
        step.force === 'skin' ? 'Cladding' : `Hit ${count}` :
        step.kind === 'drive' ? (step.steer ? 'Turn' : step.throttle > 0 ? 'Push' : 'Reverse') : `+${step.frames}f`;
      this.bookmark(title);
    }
  }

  hit(force: number | 'skin'): Step {
    return { kind: 'hit', indices: [...this.selection], side: this.side, force, frames: 12 };
  }

  series(hit: Step, from = this.run.time) {
    this.record([hit, hit, hit, hit, { kind: 'wait', frames: 52 }, { kind: 'wait', frames: 120 }], from);
  }

  replay(): Replay {
    const { index, selection, scope, side, markers, run } = this;
    const { camera, layers, player } = this.view;
    return structuredClone({ version, id: run.asset.id, setting: run.setting, steps: run.steps, time: run.time,
      index, selection, scope, side, camera, layers, player, markers });
  }

  restore(replay: Replay) {
    this.load(replay.id, replay.setting);
    validate(replay, this.run);
    const { index, selection, side, scope, markers, camera, layers, player } = replay;
    Object.assign(this, { index, selection: [...selection], side, scope, markers });
    this.view.camera = { ...camera };
    this.view.layers = { ...defaultDebugView(), ...layers };
    this.view.player = player;
    this.record(replay.steps, 0);
    this.run.seek(replay.time);
    this.draw(true);
  }
}
