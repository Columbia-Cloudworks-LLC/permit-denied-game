import { compileMap } from '../../maps/compile';
import { checkMap } from '../../maps/checks';
import { bindVehicles, builtins, catalogFor, eraseObject, place, turned, type Zone } from '../../maps/layout';
import { centre, TILE, type MapFile, type Pin, type PinKind, type Point, type Tile } from '../../maps/document';
import type { MapView } from '../../maps/view';
import type { DraftPackage } from '../package';
import { History } from './history';
import { saveDraft, type SaveLink, type Recovery } from './storage';
import { anchor, capture, orient, paste, plan, type Neighborhood } from './neighborhood';
import type { Box } from '../../maps/document';

export const TOOLS = ['Select', 'Terrain', 'Height', 'Routes', 'Zone', 'Assets', 'Pins', 'Erase'] as const;
export type Tool = (typeof TOOLS)[number] | 'Capture' | 'Stamp';
export type Drawer =
  | 'catalog'
  | 'objects'
  | 'rules'
  | 'inspector'
  | 'file'
  | 'issues'
  | 'recover'
  | 'view'
  | 'help'
  | 'export'
  | 'new'
  | '';
export class Editor {
  history = new History();
  catalog = builtins;
  tool: Tool = 'Select';
  drawer: Drawer = '';
  selected = '';
  turn = 0;
  asset = 'building:ranch';
  surface: NonNullable<Tile['cover']> = 'grass';
  shape: 'round' | 'square' | 'fill' = 'round';
  size = 3;
  sculpt: 'Raise' | 'Lower' | 'Flatten' = 'Raise';
  route: 'road' | 'rail' = 'road';
  filter = 'All';
  zone: Zone = 'suburban';
  pin: PinKind = 'demolish';
  lock = false;
  snap = true;
  paths = false;
  grid = false;
  reach = false;
  playing = false;
  diagnostic!: ReturnType<typeof checkMap>;
  recovery?: Recovery;
  link?: SaveLink;
  get changed() {
    return this.history.changed;
  }
  inLibrary = false;
  importFile = async (_file: File) => {};
  requestOpen = (_doc: MapFile, _link?: SaveLink, _changed = false) => {};
  showLibrary = (_page: 'map' | 'neighborhood' = 'map') => {};
  saveMap = (_copy = false) => {};
  showVersions = (_id: string) => {};
  showCapture = (_block: Neighborhood) => {};
  selection?: Box;
  private original?: Neighborhood;
  block?: Neighborhood;
  aim?: Point;
  repeat = false;
  private installedAssets?: MapFile['assets'];
  refresh = () => {};
  message = (_text: string) => {};
  saved = (_text: string) => {};
  private restoreVehicles?: () => void;
  private timer = 0;
  private revision = 0;
  private dirty = false;
  private serial = 0;
  constructor(
    readonly view: MapView,
    public doc: MapFile,
    public local: Record<string, DraftPackage>,
  ) {
    this.install(doc);
    window.addEventListener('pagehide', () => this.flush());
    document.addEventListener('visibilitychange', () => {
      if (document.hidden) this.flush();
    });
  }
  get scene() {
    return this.view.scene;
  }
  get layout() {
    return this.scene.layout;
  }
  get piece() {
    return this.layout.objects[this.selected];
  }
  get mark() {
    return this.doc.pins[this.selected];
  }
  label(id: string) {
    const o = this.layout.objects[id];
    if (o) return this.catalog.get(o.assetId)?.name ?? 'Missing ' + o.assetId;
    const p = this.doc.pins[id];
    return p
      ? { spawn: 'Dozer start', demolish: 'Demolish', protect: 'Protect', note: 'Contract note', hazard: 'Hazard' }[
          p.kind
        ]
      : '';
  }
  private install(doc: MapFile) {
    this.restoreVehicles?.();
    const catalog = catalogFor({ ...this.local, ...doc.assets });
    this.restoreVehicles = bindVehicles(catalog);
    try {
      const scene = compileMap(doc, catalog);
      this.catalog = catalog;
      this.doc = doc;
      this.installedAssets = doc.assets;
      this.view.setScene(scene);
      this.diagnostic = checkMap(doc, scene);
    } catch (e) {
      this.restoreVehicles();
      this.restoreVehicles = bindVehicles(this.catalog);
      throw e;
    }
  }
  resume(library: Record<string, DraftPackage>) {
    this.local = library;
    this.install(this.doc);
    this.refresh();
    this.view.draw();
  }
  suspend() {
    this.flush();
    this.restoreVehicles?.();
    this.restoreVehicles = undefined;
  }
  open(doc: MapFile, link?: SaveLink, changed = false) {
    this.install(doc);
    this.selected = '';
    this.drawer = '';
    this.tool = 'Select';
    this.history = new History();
    this.reach = false;
    this.recovery = undefined;
    this.link = link;
    this.history.markSaved(changed);
    this.message('');
    this.block = this.original = this.aim = this.selection = undefined;
    this.schedule();
    this.refresh();
    this.view.fit();
  }
  /** A restore is one undoable gesture on the open canvas. Preserve its existing undo stack. */
  applyVersion(doc: MapFile, link: SaveLink, source: number, partial = false) {
    const before = this.doc;
    this.install(doc);
    this.history.record((partial ? 'restore neighborhood from V' : 'restore V') + source, before, doc);
    this.selected = '';
    this.drawer = '';
    this.tool = 'Select';
    this.reach = false;
    this.block = this.original = this.aim = this.selection = undefined;
    this.track(link);
    if (before.size !== doc.size) this.view.fit();
    else this.view.draw();
  }
  track(link?: SaveLink, changed = false) {
    this.link = link;
    this.history.markSaved(changed);
    this.schedule();
    this.refresh();
  }
  private schedule() {
    this.dirty = true;
    this.revision++;
    clearTimeout(this.timer);
    this.saved('Saving draft…');
    this.timer = window.setTimeout(() => this.flush(), 2000);
  }
  flush() {
    if (!this.dirty) return;
    clearTimeout(this.timer);
    const v = this.revision;
    void saveDraft(this.doc, this.link, this.changed)
      .then(() => {
        if (v !== this.revision) return;
        this.dirty = false;
        this.saved(this.link && !this.changed ? 'Saved to library' : 'Draft saved');
      })
      .catch(() => this.saved('Save failed · Export a copy'));
  }
  id(prefix: string) {
    let id: string;
    do {
      id = prefix + '-' + ++this.serial;
    } while (this.layout.objects[id] || this.doc.pins[id]);
    return id;
  }
  private rebuild() {
    // Undoing a paste can remove embedded definitions as well as their instances.
    if (this.installedAssets !== this.doc.assets) {
      this.install(this.doc);
      return;
    }
    const scene = compileMap(this.doc, this.catalog);
    this.diagnostic = checkMap(this.doc, scene);
    this.view.setScene(scene);
  }
  private sync() {
    if (this.selected && !this.piece && !this.mark) {
      this.selected = '';
      if (this.drawer === 'inspector') this.drawer = '';
    }
    this.schedule();
    this.refresh();
    this.view.draw();
  }
  change(label: string, mutate: (doc: MapFile) => void) {
    if (this.playing) return false;
    const before = structuredClone(this.doc);
    try {
      mutate(this.doc);
      if (!this.history.record(label, before, this.doc, () => this.rebuild())) return false;
      this.sync();
      return true;
    } catch (e) {
      this.doc = before;
      this.refresh();
      this.message(e instanceof Error ? e.message : 'Could not apply this change.');
      return false;
    }
  }
  undo(redo = false) {
    if (this.playing) return;
    const label = this.history.step(this.doc, redo);
    if (label) {
      this.rebuild();
      this.sync();
      this.message((redo ? 'Redid ' : 'Undid ') + label);
    }
  }
  select(id = '', focus = false) {
    this.selected = id;
    this.tool = 'Select';
    this.drawer = id ? 'inspector' : '';
    this.refresh();
    if (focus && (this.piece || this.mark))
      this.view.focus(this.piece ? centre(this.piece) : this.mark, this.view.width > 760 ? 110 : 0);
    this.view.redrawOverlay();
  }
  startCapture() {
    this.selection = undefined;
    this.mode('Capture');
  }
  keepSelection(rect: Box) {
    this.selection = rect;
    this.view.redrawOverlay();
    this.showCapture(capture(this.doc, this.layout, rect, this.local));
  }
  startStamp(block: Neighborhood) {
    this.message('');
    this.original = this.block = block;
    this.turn = 0;
    this.repeat = false;
    this.aim = { x: (this.doc.size * TILE) / 2, y: (this.doc.size * TILE) / 2 };
    this.mode('Stamp');
  }
  stampAt(at = this.aim) {
    const b = this.block;
    if (!b || !at || this.tool !== 'Stamp') return;
    const rect = anchor(b, at);
    const { blocked } = plan(this.doc, this.layout, this.local, b, rect);
    if (blocked) {
      this.message(blocked);
      return;
    }
    const ok = this.change('place ' + b.name, (doc) =>
      paste(doc, this.layout, this.local, b, rect, (prefix) => this.id(prefix)),
    );
    if (ok) {
      if (!this.repeat) this.select();
      this.message(b.name + ' placed · Undo removes the whole block');
    }
  }
  mode(tool: Tool) {
    this.tool = tool;
    this.drawer = tool === 'Assets' ? 'catalog' : '';
    this.selected = '';
    this.reach = false;
    if (tool === 'Height' && this.shape === 'fill') this.shape = 'round';
    this.refresh();
    this.view.redrawOverlay();
  }
  choose(id: string) {
    this.tool = 'Assets';
    this.selected = '';
    this.drawer = '';
    this.asset = id;
    this.turn = 0;
    this.refresh();
    this.view.redrawOverlay();
  }
  rotate() {
    if (this.tool === 'Stamp' && this.original) {
      this.turn = (this.turn + 1) % 4;
      this.block = orient(this.original, this.turn);
      this.refresh();
      this.view.redrawOverlay();
      return;
    }
    if (this.mark && ['spawn', 'hazard'].includes(this.mark.kind)) {
      this.change('turn pin', () => {
        this.mark.turn = ((this.mark.turn ?? 0) + 1) % 4;
      });
    } else if (this.piece) {
      const o = this.piece,
        a = this.catalog.get(o.assetId);
      if (!a) return;
      const next = turned(o, a, !this.snap);
      const id = this.selected;
      this.change('rotate', (doc) => {
        const reason = place(doc, this.layout, id, next);
        if (reason) this.message(reason);
      });
    } else {
      this.turn = (this.turn + 1) % 4;
      this.refresh();
      this.view.redrawOverlay();
    }
  }
  remove() {
    const id = this.selected;
    if (!id) return;
    if (this.mark?.kind === 'spawn') {
      this.message('Drag the dozer to move its start.');
      return;
    }
    this.change('delete', (d) => {
      if (d.pins[id]) delete d.pins[id];
      else eraseObject(d, id);
    });
  }
  pinAt(at: Point, hit = '') {
    const kind = this.pin;
    if ((kind === 'demolish' || kind === 'protect') && !this.scene.buildings.has(hit)) {
      this.message('Drop this pin on a building.');
      return;
    }
    const o = this.layout.objects[hit],
      attach = o && kind !== 'spawn' && kind !== 'hazard';
    const id =
      Object.keys(this.doc.pins).find(
        (k) => this.doc.pins[k].kind === kind && (kind === 'spawn' || (attach && this.doc.pins[k].target === hit)),
      ) ?? this.id('pin');
    const mark: Pin = { kind, ...(attach ? centre(o) : at) };
    if (attach) mark.target = hit;
    if (kind === 'spawn' || kind === 'hazard') mark.turn = this.turn;
    if (kind === 'demolish') Object.assign(mark, { threshold: 90, amount: 500 });
    if (kind === 'protect') mark.amount = 250;
    if (kind === 'note') mark.text = 'The county said no.';
    this.change('pin', (d) => {
      d.pins[id] = {
        ...mark,
        ...d.pins[id],
        x: mark.x,
        y: mark.y,
        ...(mark.turn !== undefined ? { turn: mark.turn } : {}),
      };
    });
    this.select(id);
  }
  play() {
    if (this.playing) return;
    this.flush();
    this.playing = true;
    try {
      this.view.play(this.doc, this.catalog, () => {
        this.playing = false;
        this.refresh();
        this.view.draw();
        this.view.overlay.focus();
      });
      this.refresh();
    } catch (e) {
      this.playing = false;
      this.message(String(e));
    }
  }
}
