import { garage } from './garageTools';
import { Graphics } from 'pixi.js';
import { FLOOR_Z } from '../game/constants';
import { worldToScreen, screenToWorld } from '../world/iso';
import { blockColor, gridId, type Block } from '../structure/blockPlan';
import { Desk, root } from './desk';
import { source, changeBlocks } from './documents';
import {
  blocked,
  extend,
  faces,
  paintable,
  painted,
  primitive,
  turn,
  visible,
  type Point,
  type Piece,
  type Vertex,
} from './parts';

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);
const middle = (a: Point, b: Point) => ({ x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 });
const hex = (n: number) => '#' + n.toString(16).padStart(6, '0');
const path = (points: Point[]) => {
  const line = new Path2D();
  points.forEach((p, i) => (i ? line.lineTo(p.x, p.y) : line.moveTo(p.x, p.y)));
  if (points.length > 2) line.closePath();
  return line;
};

interface Stroke {
  start: Point;
  from: Point;
  last: Point;
  pan: boolean;
  drag: boolean;
  item?: Piece;
  brush?: Block;
  batch: Map<string, Block>;
}

export class LotCanvas {
  private back = document.createElement('canvas');
  private top = document.createElement('canvas');
  private under = this.back.getContext('2d')!;
  private pen = this.top.getContext('2d')!;
  private tooltip = document.createElement('output');
  private spin = document.createElement('button');
  private hover?: Piece;
  private mouse?: Point;
  private ghost?: Block;
  private reason = '';
  private stroke?: Stroke;
  private pointers = new Map<number, Point>();
  private multi = false;
  private pulse = 0;
  private background = '';
  space = false;
  constructor(
    private desk: Desk,
    private host: HTMLElement,
  ) {
    const c = this.top;
    this.back.className = 'ad-grid';
    c.className = 'ad-overlay';
    c.tabIndex = 0;
    c.setAttribute('aria-label', 'Build on the lot');
    this.tooltip.className = 'ad-tip';
    this.spin.className = 'ad-spin';
    this.spin.textContent = '↻';
    this.spin.title = 'Rotate 90° (R)';
    this.spin.onclick = () => desk.rotate();
    host.prepend(this.back);
    host.append(c, this.tooltip, this.spin);
    c.onpointerdown = (e) => this.down(e);
    c.onpointermove = (e) => this.move(e);
    c.onpointerup = (e) => this.up(e);
    c.onlostpointercapture = (e) => {
      if (this.pointers.has(e.pointerId)) this.cancel();
    };
    c.onpointercancel = () => this.cancel();
    c.onpointerleave = () => {
      if (!this.stroke) this.clear();
    };
    c.oncontextmenu = (e) => e.preventDefault();
    c.onwheel = (e) => {
      e.preventDefault();
      const p = this.at(e);
      desk.view.zoomBy(Math.exp(-e.deltaY * 0.0015), p.x - c.clientWidth / 2, p.y - c.clientHeight / 2);
      if (desk.draft.kind === 'vehicle' && !desk.wreck) garage(desk).move(p);
      else this.preview(p);
    };
    window.addEventListener('blur', () => {
      this.space = false;
      this.cancel();
    });
  }
  private at(e: MouseEvent) {
    const rect = this.top.getBoundingClientRect();
    return { x: e.clientX - rect.left, y: e.clientY - rect.top };
  }
  private screen = ({ x, y, z }: Vertex) => {
    const { camera: c } = this.desk.view,
      p = worldToScreen(x, y, z);
    return { x: (p.x - c.x) * c.zoom + this.top.width / 2, y: (p.y - c.y) * c.zoom + this.top.height / 2 };
  };
  private local(p: Point) {
    const c = this.desk.view.camera;
    return { x: (p.x - this.top.width / 2) / c.zoom + c.x, y: (p.y - this.top.height / 2) / c.zoom + c.y };
  }
  private square(p: Point, floor = this.desk.floor) {
    const b = this.desk.building!,
      a = this.local(p),
      q = screenToWorld(a.x, a.y, floor * FLOOR_Z);
    return { x: Math.floor((q.x - b.x) / b.cellSize), y: Math.floor((q.y - b.y) / b.cellSize) };
  }
  private pick(p: Point) {
    const e = this.desk,
      local = this.local(p),
      children = e.view.renderer.paintedObjects.children;
    const items = e.parts.filter(
      (o) => visible(e.view.view, o) && (!(e.tool === 'Erase' && e.filtered && !e.wreck) || o.p.floor === e.floor),
    );
    const hits = items.filter((o) =>
      o.faces.some((face) => this.pen.isPointInPath(path(face.map(this.screen)), p.x, p.y)),
    );
    if (e.supports) {
      const red = hits.find((i) => i.unsupported);
      if (red) return red;
    }
    // Exact hit on the visible Pixi drawing first. A merged drawing can span several cells.
    for (let i = children.length - 1; i >= 0; i--) {
      const g = children[i];
      if (!(g instanceof Graphics) || !g.visible || !g.alpha) continue;
      const q = { x: local.x - g.x, y: local.y - g.y };
      if (!g.context.bounds.containsPoint(q.x, q.y) || !g.containsPoint(q)) continue;
      const key = g.label;
      if (!e.building && /^(vehicle|prop|crown):/.test(key)) return root;
      const direct = items.find((o) => o.key && key.endsWith(':' + o.key));
      if (direct) return direct;
      const wall = /:wall:(south|east):(\d+):(\d+):(\d+):(\d+):(\d+)/.exec(key);
      if (wall) {
        // A single drawing may span an entire facade. Resolve its individual grid faces.
        const section = hits.find(
          ({ p }) =>
            p.floor === +wall[2] &&
            p.x >= +wall[3] &&
            p.y >= +wall[4] &&
            p.x <= +wall[5] &&
            p.y <= +wall[6] &&
            p.id === gridId('cell', p.floor, p.x, p.y),
        );
        if (section) return section;
        const id = gridId('cell', +wall[2], +wall[3], +wall[4]);
        const item = items.find((o) => o.p.id === id);
        if (item) return item;
      }
      const block = items.find((o) => key.includes(':block:' + o.p.id + ':'));
      if (block) return block;
      if (key.includes(':deck:') || key.includes(':roof:')) {
        const r = hits.find((o) => o.p.kind === 'roof');
        if (r) return r;
      }
      if (!key.includes('building:') && !/^b\d+/.test(key)) continue;
      if (hits.length) break;
      return root;
    }
    if (!e.building) return;
    const depth = (o: Piece) =>
      o.p.x +
      o.p.y +
      o.p.w +
      o.p.d +
      o.p.floor * 1.6 +
      (o.p.kind === 'unit' ? 2.3 : o.p.kind === 'roof' ? 2 : o.p.kind === 'prop' ? 1 : o.p.kind === 'slab' ? -1 : 0.2);
    return hits.sort((a, b) => depth(b) - depth(a))[0];
  }
  private build(pos: Point) {
    const e = this.desk;
    const level = e.floor + Number(['roof', 'unit'].includes(e.kind));
    const { x, y } = this.square(pos, level);
    let p = primitive(e.kind, x, y, e.floor, e.nextId(), e.fixture, e.unit);
    if (paintable(p) && e.kind !== 'sign' && e.swatch !== 'wood') p = painted(p, e.swatch, e.color);
    for (let i = 0; i < e.turn; i++) p = turn(p);
    return p;
  }
  private preview(p: Point) {
    const e = this.desk;
    if (e.wreck) {
      e.wreck.brush.sample(p, this.local(p), this.pick(p), this.screen, !!this.stroke && !this.stroke.pan);
      this.draw();
      return;
    }
    this.mouse = p;
    this.ghost = undefined;
    this.hover = undefined;
    this.reason = '';
    if (e.tool === 'Build' && e.building) {
      const start = this.stroke?.brush,
        current = this.build(p);
      const stamp = start && this.stroke?.drag ? extend(start, current) : current;
      this.ghost = stamp;
      this.reason = blocked(e.building, e.parts, stamp);
    } else {
      const item = this.pick(p);
      if (item && item !== root) this.hover = item;
      if (this.hover && e.tool === 'Paint' && !paintable(this.hover.p)) this.hover = undefined;
    }
    this.draw();
  }
  private sample(p: Point) {
    const st = this.stroke!,
      e = this.desk;
    const item = this.pick(p);
    if (!item || item === root) return;
    if (e.tool === 'Paint' && !paintable(item.p)) return;
    st.batch.set(item.p.id, e.tool === 'Paint' ? painted(item.p, e.swatch, e.color) : item.p);
    this.hover = item;
  }
  private down(ev: PointerEvent) {
    if (ev.button > 1) return;
    const e = this.desk,
      p = this.at(ev),
      c = this.top;
    c.focus({ preventScroll: true });
    c.setPointerCapture(ev.pointerId);
    this.pointers.set(ev.pointerId, p);
    if (this.pointers.size > 1) {
      if (e.draft.kind === 'vehicle') garage(e).cancel();
      this.multi = true;
      this.stroke = undefined;
      this.clear();
      return;
    }
    const pan = ev.button === 1 || this.space;
    if (e.drawer && !pan) {
      e.drawer = '';
      e.refresh();
      this.cancel();
      return;
    }
    const item = pan ? undefined : this.pick(p);
    const from = e.building ? this.square(p, item && item !== root ? item.p.floor : e.floor) : p;
    this.stroke = {
      start: p,
      from,
      last: p,
      pan,
      drag: false,
      item: item !== root ? item : undefined,
      batch: new Map(),
    };
    if (pan) return;
    if (e.wreck) {
      this.preview(p);
      return;
    }
    if (e.draft.kind === 'vehicle') {
      this.stroke.pan = !garage(e).begin(p);
      this.draw();
      return;
    }
    if (e.tool === 'Build' && e.building) this.stroke.brush = this.build(p);
    if (e.tool === 'Paint' || e.tool === 'Erase') this.sample(p);
    this.preview(p);
  }
  private move(ev: PointerEvent) {
    const p = this.at(ev),
      e = this.desk,
      view = e.view,
      s = this.stroke;
    if (this.multi) {
      const [a, b] = this.pointers.values();
      if (!this.pointers.has(ev.pointerId) || !a || !b) return;
      const m = middle(a, b);
      this.pointers.set(ev.pointerId, p);
      const [u, v] = this.pointers.values(),
        n = middle(u, v);
      view.camera.x += (m.x - n.x) / view.camera.zoom;
      view.camera.y += (m.y - n.y) / view.camera.zoom;
      view.zoomBy(distance(u, v) / Math.max(1, distance(a, b)), n.x - this.top.width / 2, n.y - this.top.height / 2);
      return;
    }
    if (!s) {
      if (e.draft.kind === 'vehicle' && !e.wreck) return garage(e).move(p);
      this.preview(p);
      return;
    }
    if (!this.pointers.has(ev.pointerId)) return;
    if (distance(p, s.start) > 5) s.drag = true;
    if (s.pan) {
      view.camera.x += (s.last.x - p.x) / view.camera.zoom;
      view.camera.y += (s.last.y - p.y) / view.camera.zoom;
      view.render();
    } else if (e.wreck) {
      const samples = Math.min(48, Math.max(1, Math.ceil(distance(p, s.last) / 9)));
      for (let i = 1; i <= samples; i++) {
        const at = { x: s.last.x + ((p.x - s.last.x) * i) / samples, y: s.last.y + ((p.y - s.last.y) * i) / samples };
        e.wreck.brush.sample(at, this.local(at), this.pick(at), this.screen, true);
      }
      this.draw();
    } else if (e.draft.kind === 'vehicle') garage(e).move(p, ev.shiftKey);
    else if (e.tool === 'Select' && s.drag && s.item && e.building) {
      const old = s.item.p,
        now = this.square(p, old.floor);
      this.ghost = { ...old, x: Math.round(old.x + now.x - s.from.x), y: Math.round(old.y + now.y - s.from.y) };
      this.mouse = p;
      this.reason = blocked(e.building, e.parts, this.ghost);
      this.draw();
    } else if (e.tool === 'Paint' || e.tool === 'Erase') {
      const count = Math.min(64, Math.ceil(distance(p, s.last) / Math.max(4, view.camera.zoom * 5)));
      for (let i = 1; i <= count; i++)
        this.sample({ x: s.last.x + ((p.x - s.last.x) * i) / count, y: s.last.y + ((p.y - s.last.y) * i) / count });
      this.mouse = p;
      this.draw();
    } else this.preview(p);
    s.last = p;
  }
  private up(ev: PointerEvent) {
    const e = this.desk,
      s = this.stroke,
      p = this.at(ev);
    this.pointers.delete(ev.pointerId);
    if (this.multi) {
      if (!this.pointers.size) this.multi = false;
      return;
    }
    if (!s) return;
    this.stroke = undefined;
    if (e.wreck) {
      if (!s.pan) e.wreck.brush.finish(p, this.screen);
      return;
    }
    if (e.draft.kind === 'vehicle') return garage(e).finish(p, s.pan);
    const ghost = this.ghost,
      reason = this.reason;
    this.clear();
    if (s.pan) return;
    if (e.tool === 'Erase' || e.tool === 'Paint') {
      if (s.batch.size)
        e.apply(
          changeBlocks(
            e.draft,
            e.tool === 'Paint' ? [...s.batch.values()] : [],
            e.tool === 'Erase' ? [...s.batch.keys()] : [],
          ),
          '',
        );
    } else if (ghost && e.building) {
      if (reason) {
        e.toast(reason);
        return;
      }
      const stamp = e.tool === 'Build',
        repeat = stamp && (ev.shiftKey || e.repeat);
      if (e.apply(changeBlocks(e.draft, [ghost]), repeat ? '' : ghost.id) && !repeat) e.select(ghost.id);
    } else if (e.tool === 'Select') {
      const item = this.pick(p);
      e.select(item === root ? root : (item?.p.id ?? ''));
    }
  }
  clear() {
    this.desk.wreck?.brush.clear();
    if (this.desk.history && this.desk.draft.kind === 'vehicle') garage(this.desk).hover = undefined;
    this.ghost = this.mouse = this.hover = undefined;
    this.reason = '';
    this.draw();
  }
  cancel() {
    if (this.desk.history && this.desk.draft.kind === 'vehicle') garage(this.desk).cancel();
    this.stroke = undefined;
    this.pointers.clear();
    this.multi = false;
    this.clear();
  }
  private pad() {
    const e = this.desk,
      b = e.building,
      lot = e.view.lot;
    if (!lot) return;
    const { x, y, zoom } = e.view.camera;
    const cache = [
      x,
      y,
      zoom,
      this.top.width,
      this.top.height,
      e.grid,
      !!e.wreck,
      e.floor,
      e.view.view.facing,
      e.draft.id,
      lot.bay.asset.w,
      lot.bay.asset.d,
      b?.w,
      b?.d,
      b?.cellSize,
    ].join('/');
    if (this.background === cache && b === this.lastBuilding) return;
    this.lastBuilding = b;
    this.background = cache;
    const c = this.under;
    c.clearRect(0, 0, this.back.width, this.back.height);
    const car = lot.bay.vehicle;
    const body = lot.bay.asset.vehicle,
      prop = lot.bay.prop;
    const cos = car ? Math.abs(Math.cos(car.heading)) : 1,
      sin = car ? Math.abs(Math.sin(car.heading)) : 0;
    const w = b?.w ?? (body ? body.length * cos + body.width * sin : lot.bay.asset.w);
    const d = b?.d ?? (body ? body.width * cos + body.length * sin : lot.bay.asset.d);
    const cs = b?.cellSize ?? 1;
    const bx = b?.x ?? (car ? car.x - w / 2 : (prop?.x ?? lot.pad)),
      by = b?.y ?? (car ? car.y - d / 2 : (prop?.y ?? lot.pad));
    const at = (i: number, j: number, z = 0) => this.screen({ x: bx + i * cs, y: by + j * cs, z });
    const polygon = (margin: number) =>
      path([at(-margin, -margin), at(w + margin, -margin), at(w + margin, d + margin), at(-margin, d + margin)]);
    c.shadowColor = '#061d1e99';
    c.shadowOffsetY = 14;
    c.shadowBlur = 32;
    c.fillStyle = '#456859';
    c.fill(polygon(0.32));
    c.shadowBlur = c.shadowOffsetY = 0;
    c.fillStyle = '#547867';
    c.fill(polygon(0));
    if (!e.grid) return;
    c.strokeStyle = '#c8f1d751';
    c.lineWidth = 1;
    for (let i = 0; i < w; i++) c.stroke(path([at(i, 0), at(i, d)]));
    for (let j = 0; j < d; j++) c.stroke(path([at(0, j), at(w, j)]));
    c.strokeStyle = '#e3f6daae';
    c.lineWidth = 1.5;
    c.stroke(polygon(0));
    const o = source(e.draft).blockPlan?.origin ?? { x: 0, y: 0 },
      a = at(o.x, o.y);
    this.origin = { point: a, label: o.x + ', ' + o.y };
    if (e.wreck || car) return;
    c.font = 'bold 12px system-ui';
    c.textAlign = 'center';
    const i = at(w / 2, d + 0.63),
      j = at(w + 0.63, d / 2);
    c.fillStyle = '#c8e2d8';
    c.fillText(w + ' wide', i.x, i.y + 13);
    c.fillText(d + ' deep', j.x, j.y + 13);
    for (const cell of b?.cells ?? [])
      if (cell.floor === 0 && (cell.doorS || cell.loadingS)) {
        const x = cell.gx + 0.5,
          y = cell.gy + 1;
        c.fillStyle = '#ffcc64';
        c.fill(path([at(x, y), at(x - 0.28, y + 0.45), at(x + 0.28, y + 0.45)]));
      }
  }
  private origin?: { point: Point; label: string };
  private lastBuilding?: Desk['building'];
  draw() {
    const e = this.desk,
      c = this.pen,
      t = this.top;
    cancelAnimationFrame(this.pulse);
    if (!e.active || e.playing || !this.host.isConnected) return;
    const size = e.view.size();
    for (const canvas of [this.back, t])
      if (canvas.width !== size.width || canvas.height !== size.height) {
        canvas.width = size.width;
        canvas.height = size.height;
        this.background = '';
      }
    this.pad();
    c.clearRect(0, 0, t.width, t.height);
    c.lineJoin = 'round';
    t.style.cursor = this.space ? 'grab' : e.tool === 'Select' ? 'default' : 'crosshair';
    const rim = (polys: Vertex[][], color: string, opacity: number, line = 2) => {
      c.lineWidth = line;
      c.strokeStyle = c.fillStyle = color;
      for (const face of polys) {
        const shape = path(face.map(this.screen));
        c.globalAlpha = opacity;
        c.fill(shape);
        c.globalAlpha = 0.93;
        c.stroke(shape);
      }
    };
    const b = e.building;
    if (e.wreck) {
      this.spin.hidden = this.tooltip.hidden = true;
      t.style.cursor = this.space ? 'grab' : e.wreck.tool === 'Inspect' ? 'default' : 'crosshair';
      e.wreck.brush.draw(c, this.screen, rim);
      return;
    }
    if (e.draft.kind === 'vehicle') {
      this.spin.hidden = this.tooltip.hidden = true;
      garage(e).draw(c, this.screen);
      return;
    }
    if (b && e.grid && e.tool === 'Build' && (e.floor || e.kind === 'roof' || e.kind === 'unit')) {
      const z = (e.floor + Number(e.kind === 'roof' || e.kind === 'unit')) * FLOOR_Z,
        xy = (i: number, j: number) => this.screen({ x: b.x + i * b.cellSize, y: b.y + j * b.cellSize, z });
      c.lineWidth = 1;
      c.strokeStyle = '#e8f9ff50';
      for (let x = 0; x <= b.w; x++) c.stroke(path([xy(x, 0), xy(x, b.d)]));
      for (let y = 0; y <= b.d; y++) c.stroke(path([xy(0, y), xy(b.w, y)]));
    }
    if (e.supports) {
      const alpha = 0.29 + Math.sin(performance.now() * 0.005) * 0.16;
      let warning = false;
      for (const o of e.parts)
        if (visible(e.view.view, o)) {
          if (o.unsupported) {
            rim(o.faces, '#ff4840', alpha);
            warning = true;
          } else if (['wall', 'pillar', 'room', 'slab'].includes(o.p.kind))
            rim(o.faces, o.p.bearing ? '#72ffd2' : '#ffda83', 0.09, 1);
        }
      if (warning) this.pulse = requestAnimationFrame(() => this.draw());
    }
    if (e.grid && this.origin) {
      const { point: a, label } = this.origin;
      c.save();
      c.fillStyle = '#ffc55a';
      c.strokeStyle = '#112421';
      c.lineWidth = 2;
      c.globalAlpha = 1;
      c.beginPath();
      c.arc(a.x, a.y, 4, 0, Math.PI * 2);
      c.stroke();
      c.fill();
      if (!e.parts.length || e.selected === root || e.tool === 'Build') {
        c.font = 'bold 12px system-ui';
        c.textAlign = 'center';
        c.strokeText(label, a.x, a.y - 10);
        c.fillText(label, a.x, a.y - 10);
      }
      c.restore();
    }
    const batch = this.stroke?.batch;
    if (batch)
      for (const o of e.parts) {
        const p = batch.get(o.p.id);
        if (p) rim(o.faces, e.tool === 'Erase' ? '#ff6058' : hex(blockColor(p)), 0.59);
      }
    const a = e.part;
    this.spin.hidden = true;
    if (a && visible(e.view.view, a)) {
      rim(a.faces, '#ffcf56', 0.12, 2.4);
      const bounds = a.faces.flat().map(this.screen);
      this.spin.hidden = false;
      this.spin.style.left = Math.min(t.width - 42, Math.max(2, Math.max(...bounds.map((p) => p.x)) + 4)) + 'px';
      this.spin.style.top = Math.min(t.height - 42, Math.max(5, Math.min(...bounds.map((p) => p.y)) - 22)) + 'px';
    }
    const h = this.hover;
    if (h && !this.ghost)
      rim(
        h.faces,
        e.tool === 'Erase'
          ? '#ff615c'
          : e.tool === 'Paint'
            ? hex(blockColor(painted(h.p, e.swatch, e.color)))
            : '#ffffff',
        e.tool === 'Select' ? 0.11 : 0.55,
      );
    if (b && this.ghost) rim(faces(b, this.ghost), this.reason ? '#ff655e' : '#82ffc0', 0.29);
    this.tooltip.hidden = true;
    if (this.mouse && (this.ghost || h) && !this.multi) {
      const p = this.ghost;
      this.tooltip.textContent = p
        ? this.reason || p.w + ' × ' + p.d + ' · F' + (p.floor + 1)
        : h!.label + ' · ' + h!.p.material + ' · $' + h!.p.cash;
      this.tooltip.hidden = false;
      this.tooltip.style.left = Math.max(5, Math.min(t.width - this.tooltip.offsetWidth - 6, this.mouse.x + 16)) + 'px';
      this.tooltip.style.top = Math.max(6, this.mouse.y - 45) + 'px';
    }
  }
}
