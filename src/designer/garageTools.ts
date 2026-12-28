import { Matrix } from 'pixi.js';
import { hasAxles } from '../garage/specialAssembly';
import { panelFaces } from '../garage/bodywork';
import { partFaces } from '../render/modularVehicle';
import { position } from '../garage/paint';
import { worldToScreen } from '../world/iso';
import {
  fresh,
  layer,
  put,
  other,
  mount,
  parts,
  clamp,
  edges,
  type Panel,
  type Garage,
  type Morph,
  type Pair,
  type Socket,
  type Vinyl,
  type Mount,
} from '../garage/design';
import { simplify, visibleOn, panelPaint, drawLayer, flipShape, size } from '../garage/livery';
import type { VehicleSource } from '../vehicle/definitions';
import { source, editSource, stockCopy, type Source } from './documents';
import { pretty } from './parts';
import type { Desk } from './desk';
import type { DraftPackage } from './package';

const sessions = new WeakMap<Desk['history'], GarageTools>();
export function garage(e: Desk) {
  let session = sessions.get(e.history);
  if (!session) {
    session = new GarageTools(e);
    sessions.set(e.history, session);
  }
  return session;
}
export function design(s: Source) {
  return (s.garage ??= fresh(
    s as unknown as VehicleSource,
    hasAxles(s.modelId as string | undefined),
  )) as Garage;
}
export function enable(d: DraftPackage) {
  return editSource(d, design);
}
export function fleetCar(id: string, kit: Garage, unit: string, from?: string) {
  return editSource(stockCopy(id), (s) => {
    const g = design(s);
    Object.assign(
      g,
      structuredClone({
        fleet: kit.fleet,
        unit,
        panels: kit.panels,
        layers: kit.layers,
        groups: kit.groups,
        role: kit.role,
      }),
    );
    if (id === from) g.style = kit.style;
    else for (const key of Object.keys(g.panels)) if (key.startsWith('ink-')) delete g.panels[key];
    s.name = kit.fleet + ' ' + unit + ' · ' + s.name;
  });
}
export const uid = () => crypto.randomUUID().slice(0, 12);
type Pt = { x: number; y: number };
type Pin = Pt & { key: string; label: string };
type Surface = { key: Panel; map: Matrix; depth: number; polygon?: Pt[] };
function contains(s: Surface, p: Pt) {
  if (!s.polygon) return inside(hit(s.map, p));
  const path = s.polygon;
  let odd = false;
  for (let i = 0, j = path.length - 1; i < path.length; j = i++) {
    const a = path[i],
      b = path[j];
    if (a.y > p.y !== b.y > p.y && p.x < ((b.x - a.x) * (p.y - a.y)) / (b.y - a.y) + a.x) odd = !odd;
  }
  return odd;
}
function trace(c: CanvasRenderingContext2D, s: Surface) {
  c.beginPath();
  if (s.polygon) for (const q of s.polygon) c.lineTo(q.x, q.y);
  else
    for (const [x, y] of [
      [0, 0],
      [1, 0],
      [1, 1],
      [0, 1],
    ]) {
      const q = point(s.map, x, y);
      c.lineTo(q.x, q.y);
    }
  c.closePath();
}
type Grip = { center: Pt; corner: Pt; surface: Surface };
export const shapeTools = ['Sculpt', 'Mounts', 'Edges', 'Explode', 'Erase'] as const;
export const paintTools = ['Select', 'Fill', 'Brush', 'Stripe', 'Decal', 'Text', 'Wear', 'Erase'] as const;
type Tool = (typeof shapeTools)[number] | (typeof paintTools)[number];
const dist = (a: Pt, b: Pt) => Math.hypot(b.x - a.x, b.y - a.y);
const nice = (s: string) => s.replace(/([A-Z])/g, ' $1').replaceAll('-', ' ');
const point = (m: Matrix, x: number, y: number) => ({
  x: m.a * x + m.c * y + m.tx,
  y: m.b * x + m.d * y + m.ty,
});
const hit = (map: Matrix, p: Pt) => map.applyInverse(p);
const inside = (p: Pt) => p.x >= 0 && p.x <= 1 && p.y >= 0 && p.y <= 1;
export class GarageTools {
  constructor(readonly e: Desk) {}
  mode: 'Shape' | 'Paint' = 'Shape';
  tool: Tool = 'Sculpt';
  inspector = '';
  selected = '';
  flat?: Panel;
  pip = window.innerWidth > 900;
  gray = false;
  ink = '#f6bd48';
  width = 0.085;
  symmetry: Vinyl['symmetry'] = 'smart';
  stamp: Vinyl['stamp'] = 'star';
  wear: Vinyl['stamp'] = 'mud';
  word = 'UNIT {unit}';
  accessory = '';
  filter = 'all';
  private readonly erased = new Set<string>();
  hover?: Pt;
  pins: Pin[] = [];
  surfaces: Surface[] = [];
  grips: Grip[] = [];
  drag?: {
    start: Pt;
    pin?: Pin;
    surface?: Surface;
    stroke: Pair[];
    layer?: Vinyl;
    value: number;
    editing: boolean;
    mounted?: Mount;
    grip?: Grip;
  };
  get v() {
    return this.e.view.lot!.bay.vehicle!;
  }
  get d() {
    return this.e.view.lot!.bay.asset.vehicle!;
  }
  get g() {
    return this.d.garage?.design ?? design(source(this.e.draft));
  }
  get vinyl() {
    return this.g.layers.find((l) => l.id === this.selected);
  }
  edit(fn: (g: Garage) => void, live = false) {
    return this.e.edit((s) => fn(design(s)), live);
  }
  open(name = '', key = '') {
    this.inspector = name;
    this.selected = key;
    this.e.drawer = '';
    this.e.selected = '';
    this.e.refresh();
  }
  choose(t: Tool) {
    this.tool = t;
    this.accessory = '';
    this.open(t === 'Mounts' ? 'Parts' : t === 'Explode' ? 'Components' : '');
    this.explode();
  }
  explode() {
    const v = this.v;
    if (v.custom) {
      v.custom.exploded = this.mode === 'Shape' && this.tool === 'Explode';
      v.revision++;
      this.e.view.render();
    }
  }
  turn(delta: number) {
    this.flat = undefined;
    this.e.view.update({ facing: (this.e.view.view.facing + delta * 0.25 + 4) % 4 });
    this.e.refresh();
  }
  patch(changes: Partial<Vinyl>, live = false) {
    this.edit((g) => {
      const l = g.layers.find((l) => l.id === this.selected);
      if (l) Object.assign(l, changes);
    }, live);
  }
  add(l: Vinyl) {
    if (this.g.layers.length >= 64) {
      this.e.toast('64 layers · remove a layer to add another');
      return;
    }
    this.selected = l.id;
    this.inspector = 'Layer';
    if (l.kind !== 'brush' && l.kind !== 'stripe') this.tool = 'Select';
    this.edit((g) => g.layers.push(l));
  }
  remove() {
    const key = this.selected;
    this.inspector = '';
    this.selected = '';
    this.edit((g) => {
      if (this.mode === 'Shape') this.unbolt(g, key);
      else g.layers = g.layers.filter((l) => l.id !== key);
    });
  }
  unbolt(g: Garage, key: string) {
    const m = g.hardpoints.find((m) => m.socket === key);
    g.hardpoints = g.hardpoints.filter((x) => x.socket !== key && (!m?.pair || x.socket !== other(m.socket)));
  }
  bolt(m: Mount, live = false) {
    this.selected = m.socket;
    this.inspector = 'Mount';
    this.edit((g) => {
      this.unbolt(g, m.socket);
      put(g, m);
      const pair = other(m.socket);
      if (pair && m.pair) put(g, { ...m, socket: pair });
    }, live);
  }
  private lights = 0;
  startLights(host: HTMLElement) {
    clearInterval(this.lights);
    if (!this.g.hardpoints.some((m) => /led|rotators|beacon|rally/.test(m.part) && m.flash !== 'off')) return;
    const history = this.e.history;
    this.lights = window.setInterval(() => {
      if (!host.isConnected || history !== this.e.history || this.e.wreck || this.e.playing) {
        clearInterval(this.lights);
        return;
      }
      const v = this.v;
      if (document.hidden || this.drag || !v?.custom) return;
      v.custom.flash++;
      v.revision++;
      this.e.view.render();
    }, 150);
  }
  private near(p: Pt) {
    return this.pins.filter((a) => dist(p, a) < 22).sort((a, b) => dist(p, a) - dist(p, b))[0];
  }
  private surface(p: Pt) {
    return this.surfaces.find((s) => contains(s, p));
  }
  private pick(p: Pt, s: Surface) {
    const q = hit(s.map, p);
    return this.g.layers
      .slice()
      .reverse()
      .find((l) => {
        if (!visibleOn(l, s.key)) return false;
        const dx = q.x - (s.key === l.panel ? l.u : 1 - l.u),
          dy = q.y - l.v;
        if (this.tool === 'Erase' && this.filter !== 'all') {
          const category =
            l.kind === 'stripe' || l.kind === 'brush' ? 'strokes' : l.kind === 'logo' ? 'decal' : l.kind;
          if (this.filter !== category) return false;
        }
        if (l.points.length) {
          // A simplified straight stripe can have only two vertices. Hit the
          // segments in the unrotated panel instead of testing the end dots.
          const [, , w, h] = size[s.key];
          const rad = (l.angle * (s.key === l.panel ? 1 : -1) * Math.PI) / 180;
          const px =
            (Math.cos(rad) * dx * w + Math.sin(rad) * dy * h) * (flipShape(l, s.key) !== l.reverse ? -1 : 1);
          const py = Math.cos(rad) * dy * h - Math.sin(rad) * dx * w;
          let [ax, ay] = l.points[0];
          ax = (ax - 0.5) * w;
          ay = (ay - 0.5) * h;
          for (const [x, y] of l.points) {
            const bx = (x - 0.5) * w,
              by = (y - 0.5) * h,
              ex = bx - ax,
              ey = by - ay;
            const t = clamp(((px - ax) * ex + (py - ay) * ey) / (ex * ex + ey * ey || 1));
            if (Math.hypot(px - ax - ex * t, py - ay - ey * t) <= (Math.min(w, h) * l.scale) / 2 + 5)
              return true;
            ax = bx;
            ay = by;
          }
          return false;
        }
        return Math.abs(dx) < Math.max(0.06, l.scale * 0.53) && Math.abs(dy) < Math.max(0.09, l.scale);
      });
  }
  private eraseAt(p: Pt) {
    const surface = this.surface(p);
    const key = this.mode === 'Shape' ? this.near(p)?.key : surface && this.pick(p, surface)?.id;
    if (key) this.erased.add(key);
  }
  begin(p: Pt) {
    this.hover = p;
    this.erased.clear();
    if (this.tool === 'Erase') this.eraseAt(p);
    const pin = this.near(p),
      surface = this.surface(p);
    this.drag = {
      start: p,
      pin,
      surface,
      stroke: [],
      value: pin ? this.g.morphs[pin.key as Morph] : 0,
      editing: false,
    };
    if (this.mode === 'Shape') {
      if (this.tool === 'Mounts' && pin && !this.accessory)
        this.drag.mounted = this.g.hardpoints.find((m) => m.socket === pin.key);
      return !!pin;
    }
    const grip = this.grips.find((h) => dist(h.corner, p) < 18);
    if (grip && this.vinyl && this.tool === 'Select') {
      this.drag.grip = grip;
      this.drag.layer = this.vinyl;
      this.drag.surface = grip.surface;
      return true;
    }
    if (pin && (this.tool === 'Fill' || this.tool === 'Select')) return true;
    if (!surface) return false;
    const uv = hit(surface.map, p);
    this.drag.stroke.push([uv.x, uv.y]);
    if (this.tool === 'Select' || this.tool === 'Erase') this.drag.layer = this.pick(p, surface);
    return true;
  }
  move(p: Pt, shift = false) {
    this.hover = p;
    const d = this.drag;
    if (!d || dist(d.start, p) < 3) {
      this.e.redraw();
      return;
    }
    const dx = p.x - d.start.x,
      dy = p.y - d.start.y;
    if (this.tool === 'Erase') this.eraseAt(p);
    else if (d.pin && this.tool === 'Sculpt') {
      const k = d.pin.key as Morph;
      const delta =
        k === 'roofHeight' || k === 'rideHeight' || k === 'hoodSlope'
          ? -dy
          : dx * (k === 'trunkLength' ? -1 : 1) - dy * 0.35;
      this.edit((g) => (g.morphs[k] = clamp(d.value + delta / 240, 0.7, 1.35)), true);
      d.editing = true;
    } else if (d.mounted) {
      const m = d.mounted;
      this.bolt({ ...m, u: clamp(m.u + dx / 160), v: clamp(m.v - dy / 160) }, true);
      d.editing = true;
    } else if (d.surface) {
      const uv = hit(d.surface.map, p),
        u = clamp(uv.x),
        v = clamp(uv.y);
      if (d.grip && d.layer) {
        const q = d.grip.center;
        const angle = (p: Pt) => (Math.atan2(p.y - q.y, p.x - q.x) * 180) / Math.PI;
        const mirror = d.layer.panel === d.surface.key ? 1 : -1;
        this.selected = d.layer.id;
        this.patch(
          {
            scale: clamp((d.layer.scale * dist(q, p)) / Math.max(1, dist(q, d.start)), 0.005, 2),
            angle: ((d.layer.angle + (angle(p) - angle(d.start)) * mirror + 900) % 360) - 180,
          },
          true,
        );
        d.editing = true;
      } else if (d.layer && this.tool === 'Select') {
        this.selected = d.layer.id;
        const start = hit(d.surface.map, d.start);
        this.patch(
          {
            u: clamp(d.layer.u + (u - start.x) * (d.surface.key === d.layer.panel ? 1 : -1)),
            v: clamp(d.layer.v + v - start.y),
          },
          true,
        );
        d.editing = true;
      } else if (this.tool === 'Brush' || this.tool === 'Stripe') {
        if (shift || this.tool === 'Stripe') d.stroke.length = 1;
        if (d.stroke.length < 2048) d.stroke.push([u, v]);
      } else if (this.tool === 'Fill') {
        const current = this.surface(p);
        if (current && this.g.panels[current.key]?.color !== this.ink) {
          this.fill(current.key, true);
          d.editing = true;
        }
      }
    }
    this.e.redraw();
  }
  fill(key: string, live = false) {
    this.edit((g) => {
      g.panels[key] = { color: this.ink, finish: g.panels[key]?.finish ?? 'gloss' };
      if (this.symmetry !== 'single' && (key === 'left' || key === 'right'))
        g.panels[key === 'left' ? 'right' : 'left'] = { ...g.panels[key] };
    }, live);
  }
  cancel() {
    if (this.drag?.editing) this.e.commit();
    this.drag = undefined;
    this.erased.clear();
  }
  finish(p: Pt, pan = false) {
    const d = this.drag;
    this.drag = undefined;
    if (!d) return;
    if (this.tool === 'Erase') {
      if (this.erased.size)
        this.edit((g) => {
          if (this.mode === 'Shape') for (const key of this.erased) this.unbolt(g, key);
          else g.layers = g.layers.filter((l) => !this.erased.has(l.id));
        });
      this.erased.clear();
      this.e.redraw();
      return;
    }
    if (d.editing) {
      if (d.layer) this.inspector = 'Layer';
      this.e.commit();
      return;
    }
    if (pan) {
      if (dist(p, d.start) < 4) this.open();
      return;
    }
    if (d.pin) {
      const key = d.pin.key;
      if (this.mode === 'Paint') {
        if (this.tool === 'Fill') this.fill(key);
        else this.open('Panel', key);
        return;
      }
      if (this.tool === 'Sculpt') this.open('Contour', key);
      if (this.tool === 'Edges') {
        const name = key as keyof Garage['edges'];
        this.selected = name;
        this.inspector = 'Profile';
        this.edit((g) => (g.edges[name] = edges[(edges.indexOf(g.edges[name]) + 1) % edges.length]));
      }
      if (this.tool === 'Explode') this.open('Part', key);
      if (this.tool === 'Mounts') this.place(key as Socket);
      return;
    }
    if (!d.surface) return;
    const key = d.surface.key;
    if (this.tool === 'Select') {
      this.open(d.layer ? 'Layer' : 'Panel', d.layer?.id ?? key);
      return;
    }
    if (this.tool === 'Fill') {
      this.fill(key);
      return;
    }
    const l = this.mark(d.surface, d.start, p, d.stroke);
    l.id = uid();
    this.add(l);
  }
  private mark(surface: Surface, start: Pt, p: Pt, stroke: Pair[]) {
    const { x: u, y: v } = hit(surface.map, start),
      kind = this.tool.toLowerCase() as Vinyl['kind'];
    const l = layer(kind, surface.key, 'preview', { symmetry: this.symmetry, color: this.ink });
    if (kind === 'brush' || kind === 'stripe') {
      l.scale = this.width;
      l.points = simplify(stroke.length ? stroke : [[u, v]]);
    } else {
      Object.assign(l, { u, v, stamp: this.stamp, text: this.word });
      if (kind === 'wear')
        Object.assign(l, {
          stamp: this.wear,
          opacity: 0.7,
          color: this.wear === 'rust' ? '#944624' : '#8e7960',
          scale: 0.4,
        });
      if (dist(p, start) > 6) {
        const t = hit(surface.map, p);
        l.scale = clamp(Math.hypot(t.x - u, t.y - v) * 2, 0.03, 1.6);
        l.angle = (Math.atan2(t.y - v, t.x - u) * 180) / Math.PI;
      }
    }
    return l;
  }
  private ghost(c: CanvasRenderingContext2D, l: Vinyl, erase = false) {
    for (const s of this.surfaces) {
      if (!visibleOn(l, s.key)) continue;
      const m = s.map,
        [, , w, h] = size[s.key];
      c.save();
      if (s.polygon) {
        trace(c, s);
        c.clip();
      }
      c.transform(m.a / w, m.b / w, m.c / h, m.d / h, m.tx, m.ty);
      c.beginPath();
      c.rect(0, 0, w, h);
      c.clip();
      drawLayer(
        c,
        { ...l, cutout: false, color: erase ? '#ff534d' : l.color, opacity: erase ? 0.9 : l.opacity * 0.75 },
        s.key,
        this.g,
        w,
        h,
      );
      c.restore();
    }
  }
  place(socket: Socket) {
    const mounted = this.g.hardpoints.find((m) => m.socket === socket);
    if (mounted && !this.accessory) {
      this.open('Mount', socket);
      return;
    }
    if (this.accessory && !(parts[socket] as readonly string[]).includes(this.accessory)) {
      this.e.toast('Choose a green socket');
      return;
    }
    const m = mount(socket, this.accessory || undefined);
    m.pair = !!other(socket);
    this.accessory = '';
    this.bolt(m);
  }
  draw(c: CanvasRenderingContext2D, screen: (p: { x: number; y: number; z: number }) => Pt) {
    const e = this.e,
      v = this.v,
      d = this.d,
      g = this.g;
    if (!v) return;
    this.pins = [];
    this.surfaces = [];
    this.grips = [];
    const { width: w, height: h } = c.canvas;
    const at = (x: number, y: number, z: number) => {
      const cos = Math.cos(v.heading),
        sin = Math.sin(v.heading);
      return screen({ x: v.x + x * cos - y * sin, y: v.y + x * sin + y * cos, z });
    };
    const L = d.length / 2,
      W = d.width / 2,
      H = d.height;
    const pin = (key: string, x: number, y: number, z: number, label = nice(key)) =>
      this.pins.push({ ...at(x * L, y * W, z * H), key, label });
    const side = Math.cos(v.heading) - Math.sin(v.heading) > 0 ? 1 : -1;
    if (this.mode === 'Shape') {
      if (this.tool === 'Sculpt') {
        pin('noseLength', 1.07, 0, 0.47);
        pin('hoodSlope', 0.66, -0.87 * side, 0.61);
        pin('windshieldRake', 0.37, 0.7 * side, 0.84);
        pin('roofHeight', 0, 0, 1.07);
        pin('cabinLength', -0.45, -0.78 * side, 0.86);
        pin('trunkLength', -1, 0, 0.54);
        pin('bodyWidth', 0, 1.13 * side, 0.3);
        if (hasAxles(d.modelId)) pin('wheelbaseScale', 0.65, side, 0.08);
      } else if (this.tool === 'Edges') {
        pin('hood', 0.73, 0, 0.5);
        pin('rear', -0.78, 0, 0.47);
        pin('roof', 0, 0, 1);
        pin('arches', 0.58, side, 0.24);
      } else if (this.tool === 'Explode') {
        d.parts.forEach((part, i) => {
          const q = position(v, d, i);
          this.pins.push({ ...screen({ ...q, z: q.z + q.height }), key: part.id, label: pretty(part.id) });
        });
      } else {
        pin('roof', 0, 0, 1);
        pin('roof-front', 0.25, 0, 1);
        pin('roof-rear', -0.27, 0, 1);
        pin('front', 1.12, 0, 0.25);
        pin('grille', 0.99, 0, 0.56);
        pin('hood', 0.66, 0, 0.62);
        pin('deck', -0.72, 0, 0.6);
        pin('rear', -1.09, 0, 0.26);
        if (hasAxles(d.modelId)) pin('axles', 0.62, side, 0.13);
        for (const k of [-1, 1]) {
          const a = k > 0 ? 'right' : 'left';
          pin(a, 0, k, 0.6);
          pin('skirt-' + a, 0, k, 0.16);
          pin('bed-' + a, -0.84, k * 0.78, 0.53);
        }
      }
      if (this.tool === 'Erase')
        this.pins = this.pins.filter((a) => g.hardpoints.some((m) => m.socket === a.key));
      const near = this.hover && this.near(this.hover);
      for (const a of this.pins) {
        const key = a.key as Socket,
          ok = !this.accessory || (parts[key] as readonly string[]).includes(this.accessory);
        const selected = this.selected === key || near === a;
        const installed = this.tool === 'Mounts' && g.hardpoints.some((m) => m.socket === key);
        c.beginPath();
        c.arc(a.x, a.y, selected ? 10 : 7, 0, Math.PI * 2);
        c.fillStyle =
          this.tool === 'Erase'
            ? selected || this.erased.has(key)
              ? '#ff5959'
              : '#f99475'
            : this.accessory
              ? ok
                ? '#72ef96'
                : '#fa8271'
              : this.tool === 'Mounts'
                ? '#ffc367'
                : '#6af0ee';
        c.fill();
        c.strokeStyle = selected ? '#fff' : '#142e35';
        c.lineWidth = 2.4;
        c.stroke();
        if (installed) {
          c.fillStyle = '#152b26';
          c.beginPath();
          c.arc(a.x, a.y, 3.3, 0, Math.PI * 2);
          c.fill();
        }
      }
      if (near && this.accessory) {
        const ok = (parts[near.key as Socket] as readonly string[]).includes(this.accessory);
        c.beginPath();
        c.ellipse(near.x, near.y - 8, 39, 15, -0.4, 0, Math.PI * 2);
        c.fillStyle = ok ? '#76ff9885' : '#ff553a85';
        c.fill();
      }
      if (near) {
        c.font = 'bold 13px system-ui';
        c.textAlign = 'center';
        const width = c.measureText(near.label).width + 24;
        c.fillStyle = '#0d2629';
        c.fillRect(near.x - width / 2, near.y - 46, width, 26);
        c.fillStyle = '#fff';
        c.fillText(near.label, near.x, near.y - 28);
      }
    } else {
      if (this.flat) {
        const p = this.flat,
          [, , sw, sh] = size[p],
          k = (Math.max(0.14, Math.min((w - 40) / sw, (h - 225) / sh)) * e.view.camera.zoom) / 8;
        const center = worldToScreen(v.x, v.y, d.height * 0.42),
          camera = e.view.camera;
        const ww = sw * k,
          hh = sh * k,
          x = (w - ww) / 2 + (center.x - camera.x) * camera.zoom,
          y = (h - hh) / 2 + (center.y - camera.y) * camera.zoom;
        c.fillStyle = '#15332f';
        c.fillRect(0, 0, w, h);
        c.save();
        c.translate(x, y);
        c.scale(k, k);
        panelPaint(c, g, p, sw, sh);
        c.restore();
        this.surfaces.push({ key: p, map: new Matrix(ww, 0, 0, hh, x, y), depth: 1 });
      } else {
        d.parts.forEach((part, i) => {
          if (this.tool === 'Fill' || this.tool === 'Select') {
            const name =
              part.role === 'wheel'
                ? 'rims'
                : part.role === 'glass'
                  ? 'glass'
                  : part.id.startsWith('bumper-')
                    ? part.id
                    : '';
            if (name && (part.role !== 'wheel' || Math.sign(part.y) === side)) {
              const q = position(v, d, i);
              this.pins.push({ ...screen({ ...q, z: q.z + q.height / 2 }), key: name, label: nice(name) });
            }
          }
          const model = d.garage?.model;
          if (model) {
            if (
              part.role === 'wheel' ||
              part.role === 'track' ||
              part.role === 'glass' ||
              part.id.startsWith('mount-')
            )
              return;
            for (const f of partFaces(v, i, false, position(v, d, i))) {
              for (const patch of panelFaces(f, model, g, true)) {
                if (!patch.surface) continue;
                const { panel: key, matrix: m } = patch.surface,
                  cam = e.view.camera;
                m.translate(-cam.x, -cam.y)
                  .scale(cam.zoom, cam.zoom)
                  .translate(w / 2, h / 2);
                const polygon = patch.points.map(screen);
                const depth = patch.points.reduce((n, q) => n + q.x + q.y + q.z, 0) / polygon.length;
                this.surfaces.push({ key, map: m, polygon, depth });
              }
            }
          }
        });
        this.surfaces.sort((a, b) => b.depth - a.depth);
      }
      const d0 = this.drag,
        hover = this.hover && this.surface(this.hover),
        target = this.hover && this.near(this.hover);
      if (target) {
        c.beginPath();
        c.arc(target.x, target.y, 18, 0, 2 * Math.PI);
        c.strokeStyle = '#a9ffef';
        c.lineWidth = 2;
        c.stroke();
        c.fillStyle = '#12312e';
        c.fillRect(target.x - 48, target.y - 50, 96, 24);
        c.fillStyle = '#fff';
        c.font = 'bold 12px system-ui';
        c.textAlign = 'center';
        c.fillText(target.label, target.x, target.y - 33);
      }
      if (hover) {
        trace(c, hover);
        c.strokeStyle = '#b5fff9';
        c.lineWidth = 1.5;
        c.stroke();
        if (this.hover && this.tool !== 'Select') {
          c.beginPath();
          c.arc(this.hover.x, this.hover.y, this.tool === 'Brush' ? 7 : 13, 0, Math.PI * 2);
          c.fillStyle = this.tool === 'Erase' ? '#ff373790' : this.ink + '93';
          c.fill();
        }
      }
      if (this.tool === 'Erase') {
        const hovered = hover && this.hover && this.pick(this.hover, hover);
        for (const layer of g.layers)
          if (layer === hovered || this.erased.has(layer.id)) this.ghost(c, layer, true);
      } else if (this.hover && this.tool === 'Fill' && hover) {
        for (const s of this.surfaces)
          if (s.key === hover.key) {
            c.save();
            trace(c, s);
            c.fillStyle = this.ink + '80';
            c.fill();
            c.restore();
          }
      } else if (this.hover && this.tool !== 'Select' && this.tool !== 'Fill') {
        const panel = d0?.surface ?? hover;
        if (panel && (!d0 || d0.surface))
          this.ghost(c, this.mark(panel, d0?.start ?? this.hover, this.hover, d0?.stroke ?? []));
      }
      const l = this.vinyl;
      if (l)
        for (const s of this.surfaces)
          if (visibleOn(l, s.key)) {
            const q = point(s.map, l.panel === s.key ? l.u : 1 - l.u, l.v);
            if (s.polygon && !contains(s, q)) continue;
            if (this.tool === 'Select') {
              const mirror = l.panel === s.key ? 1 : -1;
              const angle = Math.atan2(s.map.b, s.map.a) + (mirror * l.angle * Math.PI) / 180;
              const radius = clamp((Math.hypot(s.map.a, s.map.b) * l.scale) / 2, 22, 180);
              const corner = { x: q.x + Math.cos(angle) * radius, y: q.y + Math.sin(angle) * radius };
              this.grips.push({ center: q, corner, surface: s });
              c.save();
              c.translate(q.x, q.y);
              c.rotate(angle);
              c.strokeStyle = '#7ff7de';
              c.lineWidth = 2;
              c.strokeRect(-radius, -15, 2 * radius, 30);
              c.beginPath();
              c.arc(radius, 0, 8, 0, Math.PI * 2);
              c.fillStyle = '#7ff7de';
              c.fill();
              c.strokeStyle = '#19372e';
              c.stroke();
              c.restore();
            }
          }
    }
    if (this.pip) {
      const mini = document.querySelector<HTMLCanvasElement>('.vg-mini canvas');
      const base = c.canvas.parentElement!.querySelector<HTMLCanvasElement>(
        'canvas[aria-label="Asset canvas"]',
      );
      if (mini && base) {
        const m = mini.getContext('2d')!,
          a = worldToScreen(v.x, v.y),
          cam = e.view.camera,
          k = Math.min(1, 115 / ((d.width + d.length) * 22));
        m.fillStyle = '#414b4d';
        m.fillRect(0, 0, 128, 128);
        m.strokeStyle = '#ffffff4a';
        m.strokeRect(23, 97, 82, 21);
        m.strokeRect(17, 93, 7, 29);
        m.drawImage(
          base,
          (a.x - cam.x - 64 / k) * cam.zoom + w / 2,
          (a.y - cam.y - 57 / k) * cam.zoom + h / 2,
          (128 * cam.zoom) / k,
          (128 * cam.zoom) / k,
          0,
          0,
          128,
          128,
        );
      }
    }
  }
}
