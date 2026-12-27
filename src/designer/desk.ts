import { addPackage, save } from './maps/storage';
import { captureThumbnail } from './thumbnail';
import { Commands, changeBlocks, editSource, readSubject, source, writeAsset, type Source } from './documents';
import { type DraftPackage } from './package';
import { defaultViewState, type Viewport } from './preview';
import { worldToScreen } from '../world/iso';
import { FLOOR_Z } from '../game/constants';
import { blocked, turn, pieces, type Piece, type Swatch } from './parts';
import { type Block, type BlockKind } from '../structure/blockPlan';
import type { FixtureKind, RooftopKind } from '../structure/types';

export const recoveryKey = 'asset-working-copy';
export type Tool = 'Select' | 'Build' | 'Paint' | 'Erase';
export type Drawer = '' | 'Components' | 'Preview' | 'Layers' | 'Checks' | 'Export' | 'Help' | 'File';
export const root = '@asset';

export class Desk {
  history!: Commands;
  wreck?: import('./wreck').WreckDesk;
  drawer: Drawer = '';
  tool: Tool = 'Select';
  kind: BlockKind = 'wall';
  swatch: Swatch = 'wood';
  color = 0x31a699;
  unit: RooftopKind = 'rtu';
  fixture: FixtureKind = 'table';
  turn = 0;
  repeat = false;
  filtered = true;
  supports = false;
  grid = true;
  floor = 0;
  active = false;
  saved = '';
  message = '';
  parts: Piece[] = [];
  private knownLot?: object;
  private timer = 0;
  private saving = false;
  refresh = () => {};
  redraw = () => {};
  toast = (_s: string) => {};
  status = () => {};
  constructor(readonly view: Viewport) {}
  get draft() {
    return this.history.now.draft;
  }
  get selected() {
    return this.history.now.selected;
  }
  set selected(selected: string) {
    this.history.now = { ...this.history.now, selected };
  }
  get part() {
    return this.parts.find((o) => o.p.id === this.selected);
  }
  get building() {
    return this.view.lot?.bay.building;
  }
  get dirty() {
    return !!this.history && this.saved !== writeAsset(this.draft);
  }
  get playing() {
    return this.view.mode === 'smash';
  }
  get issues() {
    const list: { id: string; label: string }[] = [];
    const b = this.building;
    if (this.draft.kind === 'vehicle') {
      const d = this.view.lot?.bay.asset.vehicle,
        a = d?.garage;
      if (d && a) {
        const warn = (label: string) => list.push({ id: root, label });
        if (a.road && !a.design.hardpoints.some((m) => m.socket === 'axles')) warn('No wheel set attached');
        const parts = d.parts.filter((p) => p.id.startsWith('mount-'));
        if (
          parts.some((p, i) =>
            parts
              .slice(i + 1)
              .some(
                (q) =>
                  Math.abs(p.x - q.x) * 2 < p.length + q.length &&
                  Math.abs(p.y - q.y) * 2 < p.width + q.width &&
                  p.z < q.z + q.height &&
                  q.z < p.z + p.height,
              ),
          )
        )
          warn('Overlapping equipment · inspect the mounts');
        const body = parseInt(a.design.panels.body.color.slice(1), 16);
        const gray = 0.213 * (body >> 16) + 0.715 * ((body >> 8) & 255) + 0.072 * (body & 255);
        if (Math.abs(gray - 72) < 11) warn('Low contrast on asphalt · check grayscale');
        const plan = source(this.draft).destruction as import('../wreck/plan').Plan | undefined;
        if (plan && plan.cues.length >= 7) warn('Dense FX · check timing in Wreck');
      }
    }
    if (!b && Number(source(this.draft).cash) === 0) list.push({ id: root, label: 'Zero salvage value' });
    if (b) {
      const origin = source(this.draft).blockPlan?.origin;
      if (source(this.draft).blockPlan && (!origin || origin.x < 0 || origin.y < 0 || origin.x > b.w || origin.y > b.d))
        list.push({ id: root, label: 'Check footprint origin' });
      if (!this.parts.length) list.push({ id: root, label: 'Empty lot · add a part' });
    }
    for (const { p, label, unsupported } of this.parts) {
      if (unsupported) list.push({ id: p.id, label: 'Unsupported ' + label.toLowerCase() + ' · F' + (p.floor + 1) });
      if (!p.cash && p.kind !== 'sign' && p.fixture !== 'partition')
        list.push({ id: p.id, label: 'Zero salvage · ' + label });
    }
    return list;
  }
  open(d: DraftPackage, saved = false, selected = '') {
    this.wreck?.dispose();
    const subject = readSubject(d);
    window.clearTimeout(this.timer);
    this.timer = 0;
    this.history = new Commands({ draft: d, selected });
    this.floor = 0;
    this.tool = 'Select';
    this.drawer = '';
    this.supports = false;
    this.repeat = false;
    this.turn = 0;
    this.swatch = 'wood';
    this.filtered = true;
    this.grid = true;
    this.saved = saved ? writeAsset(d) : '';
    this.active = true;
    this.message = saved ? 'Saved to catalog' : 'New draft';
    Object.assign(this.view.view, defaultViewState());
    this.view.setSubject(subject, true);
    this.index();
    if (this.building && !this.parts.length) {
      this.kind = 'wall';
      this.tool = 'Build';
    }
    if (!saved) this.autosave();
    this.refresh();
  }
  index() {
    if (this.knownLot === this.view.lot || this.playing) return;
    this.knownLot = this.view.lot;
    this.parts = this.building ? pieces(this.building) : [];
  }
  // Parse and build before recording a command. A bad edit never replaces a working preview.
  apply(draft: DraftPackage, selected = this.selected, continuous = false) {
    try {
      const next = readSubject(draft);
      this.view.setSubject(next, false);
      this.history.preview({ draft, selected });
      this.index();
      if (this.selected !== root && !this.part) this.selected = '';
      if (!continuous) this.commit();
      else this.redraw();
      return true;
    } catch (error) {
      this.restore();
      this.toast(error instanceof Error ? error.message : String(error));
      return false;
    }
  }
  edit(fn: (s: Source) => void, continuous = false) {
    try {
      return this.apply(editSource(this.draft, fn), this.selected, continuous);
    } catch (error) {
      this.toast(String(error));
      return false;
    }
  }
  change(p: Block, continuous = false) {
    if (!this.building) return;
    const old = this.part?.p;
    if (!old || ['x', 'y', 'w', 'd', 'floor'].some((k) => old[k as keyof Block] !== p[k as keyof Block])) {
      const why = blocked(this.building, this.parts, p);
      if (why) {
        this.toast(why);
        this.refresh();
        return;
      }
    }
    this.apply(changeBlocks(this.draft, [p]), p.id, continuous);
  }
  commit() {
    if (this.history.commit()) this.autosave();
    this.refresh();
  }
  restore() {
    this.view.setSubject(readSubject(this.draft), false);
    this.index();
    if (this.selected !== root && !this.part) this.selected = '';
    this.refresh();
  }
  undo(redo = false) {
    if (redo) this.history.redo();
    else this.history.undo();
    this.restore();
    this.autosave();
  }
  autosave() {
    this.message = 'Unsaved edits';
    this.status();
    if (!this.timer) this.timer = window.setTimeout(() => void this.flush(), 2000);
  }
  async flush() {
    window.clearTimeout(this.timer);
    this.timer = 0;
    if (!this.history) return;
    const d = this.draft;
    try {
      await save(recoveryKey, this.dirty ? { draft: d, selected: this.selected } : null);
      if (d === this.draft) this.message = this.dirty ? 'Draft saved' : 'Saved to catalog';
    } catch {
      this.message = 'Storage unavailable';
      this.toast('Export JSON to keep a copy. Browser storage is unavailable.');
    }
    this.status();
  }
  async publish() {
    if (this.saving) return false;
    this.saving = true;
    try {
      const d = this.draft;
      const pic = await captureThumbnail(readSubject(d));
      await addPackage(d, pic);
      if (this.draft !== d) return false;
      this.saved = writeAsset(d);
      await this.flush();
      this.toast('Saved to catalog · available in Map Editor');
      this.refresh();
      return true;
    } catch (error) {
      this.toast('Could not save. Export a JSON backup. ' + String(error));
      return false;
    } finally {
      this.saving = false;
    }
  }
  select(id: string, focus = false) {
    this.drawer = '';
    this.selected = id;
    this.tool = 'Select';
    const item = this.part;
    if (item) {
      const p = item.p;
      this.floor = p.floor;
      if (focus) {
        const v = this.view.view,
          roof = p.kind === 'roof' || p.kind === 'unit';
        Object.assign(v.layers, {
          walls: (p.kind !== 'prop' && p.kind !== 'slab') || p.fixture === 'partition',
          gear: true,
          floors: true,
          details: true,
          contents: true,
        });
        this.view.update({ roofs: roof, maxFloor: p.floor });
        const b = this.building!,
          c = this.view.camera;
        c.zoom = Math.max(c.zoom, Math.min(3, Math.max(1, this.view.size().width / (100 * (p.w + p.d)))));
        const x = b.x + (p.x + p.w / 2) * b.cellSize,
          y = b.y + (p.y + p.d / 2) * b.cellSize;
        const at = worldToScreen(x, y, p.floor * FLOOR_Z + (roof ? FLOOR_Z : (p.height ?? 1) / 2));
        c.x = at.x;
        c.y = at.y;
        this.view.render();
      }
    }
    this.refresh();
  }
  choose(t: Tool) {
    this.drawer = '';
    this.selected = '';
    this.tool = t;
    if (t === 'Build') {
      const v = this.view.view;
      v.layers.walls = v.layers.floors = v.layers.details = v.layers.contents = v.layers.gear = true;
      v.roofs = this.kind === 'roof' || this.kind === 'unit';
      this.view.render();
    }
    this.refresh();
  }
  toggle(d: Drawer) {
    this.drawer = this.drawer === d ? '' : d;
    this.refresh();
  }
  nextId() {
    const used = new Set(this.parts.map((o) => o.p.id));
    let n = 1;
    while (used.has('part-' + n)) n++;
    return 'part-' + n;
  }
  duplicate() {
    if (!this.part || !this.building) return;
    const { p } = this.part;
    for (let j = 0; j < this.building.d; j++)
      for (let i = 0; i < this.building.w; i++) {
        const copy = {
          ...p,
          id: this.nextId(),
          x: (Math.floor(p.x) + i + 1) % this.building.w,
          y: (Math.floor(p.y) + j) % this.building.d,
        };
        if (!blocked(this.building, this.parts, copy)) {
          this.change(copy);
          return;
        }
      }
    this.toast('Make room or expand the footprint first.');
  }
  remove() {
    if (this.part) this.apply(changeBlocks(this.draft, [], [this.selected]), '');
  }
  rotate() {
    if (this.part) this.change(turn(this.part.p));
    else if (this.draft.kind === 'prop') this.edit((s) => (s.turn = (Number(s.turn) + 1) % 4));
    else if (this.draft.kind === 'vehicle') this.view.update({ facing: (this.view.view.facing + 1) % 4 });
    else if (this.tool === 'Build') {
      this.turn = (this.turn + 1) % 4;
      this.refresh();
    } else this.toast('Select a part or choose Build first.');
  }
  cut(f: number) {
    const all = f < 0;
    this.floor = all ? 0 : Math.min(63, f);
    this.view.update({
      maxFloor: all ? 99 : this.floor,
      roofs: all || (this.tool === 'Build' && ['roof', 'unit'].includes(this.kind)),
    });
    if (this.part && this.part.p.floor > this.view.view.maxFloor) this.selected = '';
    this.refresh();
  }
  play() {
    this.view.startSmash();
    this.refresh();
  }
  stop() {
    this.view.stopSmash();
    this.index();
    this.refresh();
  }
}
