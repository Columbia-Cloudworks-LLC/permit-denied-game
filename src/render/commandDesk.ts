import type { CountyWorks, WorkOrder, Service } from '../game/countyWorks';
import { centre, range, type Point } from '../game/worksSites';
import type { Input } from '../game/input';
import type { Flare } from '../sim/wildlife';
import type { Beacon } from '../sim/capitolSiege';
import { recharge, type FireOrder } from '../sim/command';
import { canadian, canadaPowers, powers, service, type OrderKind } from '../game/raidPlan';
import { screenToWorld, worldToScreen } from '../world/iso';
import { insignia } from './insignia';
import { volleyEdge, type ImpactDisc } from './volleyEdge';
import { glyph } from './glyph';
import { firePins } from './firePins';
import './commandDesk.css';

export type AimFrame = {
  canvas: HTMLCanvasElement;
  width: number;
  height: number;
  left: number;
  top: number;
  zoom: number;
  ground: (x: number, y: number) => number;
};
type Weapon = OrderKind | Service | 'herd' | 'shell' | 'winch' | 'wings' | 'flood' | 'convoy' | 'cover';
const arsenal = [...powers, ...canadaPowers];
const army = (k: Weapon): k is OrderKind => arsenal.includes(k as OrderKind);
const names: Record<Weapon, string> = {
  ...service,
  sweep: 'Launch plow',
  flush: 'Burst water main',
  trip: 'Cut power',
  herd: 'Stampede flare',
  shell: 'Divert artillery',
  wings: 'All wings',
  flood: 'Open Rideau locks',
  convoy: 'Shift the relief column',
  cover: 'Cover the dozer',
  winch: 'Reel in to flag',
};
const works: Service[] = ['sweep', 'flush', 'trip'];
const utilities = (k: Weapon): k is Service => works.includes(k as Service);
const line = (k: Weapon) => ['marine', 'strafe', 'leopard', 'hornet', 'ice', 'aurora'].includes(k);
// Dark backing on both sides of the sight keeps the center open and visible
// against a roof, the yellow county flag, snow or an active fire.
const cross = 'M22 2v9m0 22v9M2 22h9m22 0h9M9 16a14 14 0 0 1 7-7m12 0a14 14 0 0 1 7 7m0 12a14 14 0 0 1-7 7m-12 0a14 14 0 0 1-7-7';
const mark =
  '<svg class="reticle" viewBox="0 0 44 44" aria-hidden="true" fill="none" stroke-linecap="round">' +
  '<circle cx="22" cy="22" r="21" fill="#08191b" fill-opacity=".72"/>' +
  '<path stroke="#08191b" stroke-width="5.5" d="' + cross + '"/>' +
  '<path stroke="currentColor" stroke-width="2.6" d="' + cross + '"/>' +
  '<circle cx="22" cy="22" r="3.1" fill="#fff9d8" stroke="#10191c" stroke-width="1.6"/></svg>';
/** All aiming happens against the live camera. Only the pointer that started a
 * world tap may finish it. Other fingers keep their own steering and blade capture. */
export class CommandDesk {
  private host = document.createElement('div');
  private dock = document.createElement('div');
  private extra = document.createElement('div');
  private sight = document.createElement('div');
  private spread = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  private rim = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  private hits = document.createElementNS('http://www.w3.org/2000/svg', 'path');
  private buttons = new Map<Weapon, HTMLButtonElement>();
  private ready?: Weapon;
  private first?: FireOrder;
  private angle = 0;
  private index = 0;
  private pointer?: number;
  private cursor?: Point;
  private linked = false;
  private canvas: HTMLCanvasElement & { fireMark?: Point };
  private danger = document.createElement('div');
  private abort = new AbortController();
  private points: Point[] = [];
  private targets: HTMLButtonElement[] = [];
  private state = '';
  constructor(
    root: HTMLElement,
    private w: CountyWorks,
    private driver: Point,
    private view: () => AimFrame,
    private fire: (o: FireOrder) => boolean,
    private dispatch: (o: WorkOrder) => boolean,
    private flare: (o: Flare) => boolean,
    private divert: (key: Beacon, p?: Point) => boolean
  ) {
    this.host.className = 'fire-hud';
    this.host.hidden = true;
    this.dock.className = 'fire-dock';
    this.extra.className = 'fire-trim';
    this.sight.className = 'fire-sight';
    this.dock.setAttribute('role', 'toolbar');
    this.dock.setAttribute('aria-label', 'Field actions');
    this.sight.innerHTML = mark;
    const footprint = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
    footprint.classList.add('fire-area');
    this.rim.classList.add('fire-rim');
    this.hits.classList.add('fire-hits');
    footprint.append(this.spread, this.rim, this.hits);
    this.sight.prepend(footprint);
    this.danger.className = 'fire-risk';
    this.danger.innerHTML = '<svg viewBox="0 0 28 26" aria-hidden="true"><path d="M14 2 26 24H2Z" fill="#ff5839" stroke="#291311" stroke-width="3" stroke-linejoin="round"/><path d="M14 10v5m0 4v.3" stroke="#fffbed" stroke-width="3" stroke-linecap="round"/></svg>';
    this.sight.append(this.danger);
    this.sight.hidden = this.extra.hidden = true;
    // Keep geographic overlays below every HUD control, including the objective.
    this.host.append(this.dock, this.extra);
    root.append(this.sight, this.host);
    const c = w.command;
    const add = (k: Weapon) => {
      const b = document.createElement('button');
      b.type = 'button';
      b.dataset.weapon = k;
      b.title = names[k];
      b.setAttribute('aria-label', names[k]);
      b.className = 'fire-key ' + (army(k) ? (canadian(k) ? 'north' : 'south') : k === 'herd' ? 'wild' : 'local');
      b.innerHTML = '<span>' + (army(k) ? insignia(k) : glyph(k)) + '</span><b></b>';
      b.onclick = () => {
        b.blur();
        if (k === 'flood' || k === 'convoy' || k === 'cover') {
          this.cancel();
          this.divert(k === 'flood' ? 'radio' : k === 'cover' ? 'tail' : 'column');
        } else if (k === 'winch') this.reel();
        else if (k === this.ready) this.cancel();
        else this.select(k);
      };
      this.buttons.set(k, b);
      this.dock.append(b);
    };
    if (w.sites.length) works.forEach(add);
    if (w.wildlife?.herds.length) add('herd');
    if (w.siege && !c?.base) add('shell');
    if (c) {
      arsenal.filter((k) => c.authorized(k)).forEach(add);
      if (c.battle) {
        add('flood');
        add('convoy');
        add('cover');
        if (c.rank >= 5) add('wings');
      }
      if (c.base || c.battle) add('winch');
    }
    for (const [k, name, doIt] of [
      ['angle', 'Rotate', () => this.rotate()],
      ['link', 'Pair strikes', () => this.link()],
      ['next', 'Next target', () => this.cycle(1)],
    ] as const) {
      const b = document.createElement('button');
      b.type = 'button';
      b.className = 'fire-key';
      b.title = name;
      b.setAttribute('aria-label', name);
      b.dataset.adjust = k;
      b.innerHTML = '<span>' + glyph(k) + '</span>';
      b.onclick = () => {
        b.blur();
        doIt();
      };
      this.extra.append(b);
    }
    const canvas = (this.canvas = view().canvas);
    const opts = { signal: this.abort.signal };
    canvas.addEventListener(
      'pointerdown',
      (e) => {
        if (!this.ready || this.pointer !== undefined || e.button !== 0) return;
        this.pointer = e.pointerId;
        this.cursor = { x: e.clientX, y: e.clientY };
        if (e.isTrusted) canvas.setPointerCapture?.(e.pointerId);
        e.preventDefault();
      },
      opts
    );
    canvas.addEventListener(
      'pointermove',
      (e) => {
        if (!this.ready || (this.pointer !== undefined && this.pointer !== e.pointerId)) return;
        this.cursor = { x: e.clientX, y: e.clientY };
      },
      opts
    );
    canvas.addEventListener(
      'pointerup',
      (e) => {
        if (!this.ready || this.pointer !== e.pointerId) return;
        this.pointer = undefined;
        const q = this.pick({ x: e.clientX, y: e.clientY });
        if (q) this.launch(q, false);
      },
      opts
    );
    const lost = (e: PointerEvent) => {
      if (e.pointerId === this.pointer) {
        this.pointer = undefined;
        this.cursor = undefined;
      }
    };
    canvas.addEventListener('pointercancel', lost, opts);
    canvas.addEventListener('lostpointercapture', lost, opts);
    canvas.addEventListener(
      'contextmenu',
      (e) => {
        if (this.ready) {
          e.preventDefault();
          this.cancel();
        }
      },
      opts
    );
  }
  destroy() {
    this.cancel();
    this.abort.abort();
    this.host.remove();
    this.sight.remove();
  }
  private cancel() {
    this.ready = this.first = this.cursor = this.pointer = undefined;
    this.linked = false;
    this.canvas.classList.remove('aim-active');
    delete this.canvas.fireMark;
    this.extra.hidden = this.sight.hidden = true;
    this.targets.forEach((b) => (b.hidden = true));
    this.state = '';
    this.buttons.forEach((b) => b.setAttribute('aria-pressed', 'false'));
  }
  private status(k: Weapon) {
    const w = this.w,
      c = w.command,
      s = w.siege,
      h = w.wildlife;
    if (army(k)) return c?.liveBlock(k) ?? 'locked';
    if (k === 'wings')
      return !c?.battle?.arrival || c.battle.cleared ? 'locked' : c.battle.wingReload > 0 ? 'cooling' : '';
    if (k === 'flood' || k === 'convoy' || k === 'cover')
      return c?.battle?.reject(k === 'flood' ? 'radio' : k === 'cover' ? 'tail' : 'column') ?? 'locked';
    if (k === 'winch') return c?.transferReady && !c.winching && !c.captured ? '' : 'locked';
    if (k === 'shell')
      return s?.intercept ? '' : !(s?.connected || s?.battle) ? 'locked' : s.reload > 0 ? 'cooling' : '';
    if (k === 'herd') return h?.flares && (!w.busy || (h.watching?.drive?.age ?? -1) >= 0) ? '' : 'locked';
    return w.calls && !w.busy && w.sites.some((a) => w.available(a, k)) ? '' : 'locked';
  }
  private reel() {
    if (
      !this.status('winch') &&
      this.fire({ kind: 'marine', angle: 0, x: this.driver.x, y: this.driver.y, winch: true, live: true })
    )
      this.cancel();
  }
  private select(k: Weapon, reset = true) {
    if (this.status(k)) return;
    if (this.first && (!army(k) || canadian(this.first.kind) === canadian(k))) this.first = undefined;
    this.ready = k;
    this.cursor = this.pointer = undefined;
    if (reset) {
      this.index = 0;
      this.angle = 0;
    }
    this.canvas.classList.add('aim-active');
    this.state = '';
    this.draw(true);
  }
  toggle() {
    if (this.ready) return this.cancel();
    const c = this.w.command;
    if (!c) return;
    if (!this.status('winch')) return this.select('winch');
    const p = c.aims(this.driver)[0];
    const k = [c.suggestion(p), ...arsenal].find((q) => !this.status(q));
    if (k) this.select(k);
  }
  private cycle(d: number) {
    this.cursor = undefined;
    this.index = (this.index + d + this.points.length) % Math.max(1, this.points.length);
  }
  private rotate() {
    this.angle = (this.angle + Math.PI / 4) % (Math.PI * 2);
  }
  private other(k: OrderKind) {
    return (canadian(k) ? powers : canadaPowers).find((q) => !this.status(q));
  }
  private link() {
    const k = this.ready;
    if (!k || !army(k)) return;
    if (this.first) {
      const q = this.first;
      this.first = undefined;
      this.select(q.kind);
      this.angle = q.angle;
      return;
    }
    const next = this.other(k);
    if (!next) return;
    // A touch on the chain stages the next world tap instead of placing a hidden order.
    this.linked = !this.linked;
    this.state = '';
  }
  private pin() {
    return this.points[this.index] ?? this.points[0];
  }
  keys(input: Input) {
    if (this.host.hidden) return false;
    if (this.w.command)
      for (let i = 0; i < arsenal.length; i++)
        if (input.consume(String(i + 1))) {
          this.select(arsenal[i], !this.ready);
          return true;
        }
    const k = this.ready;
    if (!k) return false;
    if (input.consume('Escape')) this.cancel();
    else if (input.consume('r')) this.rotate();
    else if (input.consume('ArrowLeft')) this.cycle(-1);
    else if (input.consume('ArrowRight')) this.cycle(1);
    else if (input.consume('t') && army(k)) this.select(this.other(k) ?? k, false);
    else if (input.consume('j') && army(k)) {
      const second = !!this.first;
      this.link();
      if (!second && this.linked && this.pin()) this.launch(this.pin(), true);
    } else if (input.consume('Enter')) {
      if (k === 'winch') this.reel();
      else if (this.pin()) this.launch(this.pin(), true);
    } else return false;
    return true;
  }
  private pick(at: Point) {
    const f = this.view(),
      b = f.canvas.getBoundingClientRect();
    if (!b.width || !b.height || at.x < b.left || at.y < b.top || at.x > b.right || at.y > b.bottom) return;
    const x = (((at.x - b.left) * f.width) / b.width - f.left) / f.zoom,
      y = (((at.y - b.top) * f.height) / b.height - f.top) / f.zoom;
    let p = screenToWorld(x, y);
    for (let i = 0; i < 3; i++) p = screenToWorld(x, y, f.ground(p.x, p.y));
    const t = this.w.town;
    if (p.x < t.minX || p.x > t.maxX || p.y < t.minY || p.y > t.maxY) return;
    return p;
  }
  private launch(p: Point, follow: boolean) {
    const k = this.ready,
      w = this.w;
    if (!k || this.status(k)) return;
    const { x, y } = p;
    let ok = false;
    if (k === 'winch') return this.reel();
    if (army(k)) {
      const order = { kind: k, x, y, angle: this.angle };
      if (this.linked) {
        const other = this.other(k);
        if (!other) return;
        this.first = order;
        this.linked = false;
        this.select(other);
        this.index = Math.max(
          0,
          this.points.findIndex((q) => range(q, p) > 6)
        );
        return;
      }
      ok = this.fire({
        ...(this.first ?? order),
        live: true,
        ...(follow ? { follow: true } : {}),
        ...(this.first ? { partner: order } : {}),
      });
    } else if (k === 'shell' || k === 'wings') ok = this.divert(k === 'wings' ? 'column' : 'target', { x, y });
    else if (k === 'convoy' || k === 'flood' || k === 'cover') return;
    else if (k === 'herd') {
      const wild = w.wildlife!;
      const g = wild.herds
        .filter((g) => wild.can(g, p) && (!w.busy || wild.watching === g))
        .sort((a, b) => range(a.center, p) - range(b.center, p))[0];
      if (g) ok = this.flare({ x, y, herd: wild.herds.indexOf(g) });
    } else {
      const s = w.sites
        .filter((s) => w.available(s, k))
        .sort((a, b) => range(this.station(a, k), p) - range(this.station(b, k), p))[0];
      if (s) ok = this.dispatch({ service: k, site: w.sites.indexOf(s), trim: 0 });
    }
    if (ok) {
      this.cancel();
      this.draw(true);
    }
  }
  private station(s: CountyWorks['sites'][number], k: Service) {
    return k === 'sweep' ? s.plow : centre(k === 'trip' ? s.power : s.water);
  }
  private aim(k: Weapon) {
    const w = this.w;
    this.points = utilities(k)
      ? w.sites.filter((s) => w.available(s, k)).map((s) => this.station(s, k))
      : k === 'herd'
        ? w.wildlife!.herds.map((g) => w.wildlife!.patrol(g) ?? w.wildlife!.fixture(g) ?? this.driver)
        : k === 'shell' && w.siege && !w.siege.battle
          ? (['column', 'radio', 'grid', 'pier', 'target', 'tail'] as Beacon[]).flatMap((b) => {
              const q = w.siege?.target(b);
              return q ? [{ ...q, name: q.label }] : [];
            })
          : (w.command?.aims(this.driver) ?? []);
    if (this.index >= this.points.length) this.index = 0;
    const f = this.view(),
      b = f.canvas.getBoundingClientRect();
    const project = (p: Point) => {
      const q = worldToScreen(p.x, p.y, f.ground(p.x, p.y));
      return {
        x: b.left + ((q.x * f.zoom + f.left) * b.width) / f.width,
        y: b.top + ((q.y * f.zoom + f.top) * b.height) / f.height,
      };
    };
    const deck = this.dock.getBoundingClientRect();
    // Manual aim gets the entire map. A suggested target must never intercept
    // the user's precise tap, especially where a bearing was clamped to the HUD.
    const pins = utilities(k) ? this.points : !this.cursor && this.points.length ? [this.pin()] : [];
    const placed = firePins(pins.map(project), b, deck.top, project(this.driver));
    for (let i = 0; i < Math.max(this.targets.length, pins.length); i++) {
      if (!this.targets[i]) {
        const node = document.createElement('button');
        node.type = 'button';
        node.className = 'fire-pin';
        node.innerHTML = mark + '<small></small>';
        node.onclick = () => {
          node.blur();
          const p = this.ready && utilities(this.ready) ? this.points[i] : this.pin();
          if (p) this.launch(p, false);
        };
        this.targets.push(node);
        this.host.append(node);
      }
      const btn = this.targets[i],
        p = pins[i];
      const location = placed[i];
      btn.hidden = !p || !location || k === 'winch';
      if (btn.hidden || !location) continue;
      const {x,y,off,bearing} = location;
      btn.style.transform = 'translate(' + x + 'px,' + y + 'px)';
      btn.classList.toggle('off', off);
      const label = 'name' in p ? String(p.name) : names[k];
      btn.setAttribute('aria-label', label);
      btn.querySelector('small')!.textContent = off ? Math.round(range(p, this.driver)) + 'm' : '';
      btn.style.setProperty('--bearing',bearing + 'rad');
      if (!army(k)) btn.classList.remove('unsafe');
    }
    const suggested = placed.find(p => p);
    const display = k === 'winch' ? undefined : this.cursor ?? suggested;
    this.canvas.fireMark = display && { x: display.x, y: display.y };
    // A touch player sees the suggested order at arm time. Dragging on the
    // map replaces that preview immediately. Always project from real world
    // coordinates, never from an offscreen shortcut clamped to the glass.
    const candidate = !this.cursor && army(k) ? this.pin() : undefined;
    const center = candidate ?? (this.cursor && army(k) ? this.pick(this.cursor) : undefined);
    const aim = candidate ? project(candidate) : this.cursor;
    this.sight.hidden = !aim || k === 'winch';
    if (!this.sight.hidden && aim) {
      this.sight.classList.toggle('pinned',!!candidate);
      this.sight.style.transform = 'translate(' + aim.x + 'px,' + aim.y + 'px)';
      const pattern = center && army(k) && w.command ? w.command.impacts({ ...center, kind:k, angle:this.angle }) : [];
      let path = '', unsafe = false;
      const discs: ImpactDisc[] = [];
      for (const burst of pattern) {
        const h = burst.radius * Math.SQRT1_2;
        const q = worldToScreen(burst.x, burst.y, burst.z);
        const edge = worldToScreen(burst.x + h, burst.y - h, burst.z);
        const u = worldToScreen(burst.x + h, burst.y + h, burst.z);
        const x = Math.round(b.left + (q.x * f.zoom + f.left) * b.width / f.width - aim.x);
        const y = Math.round(b.top + (q.y * f.zoom + f.top) * b.height / f.height - aim.y);
        const rx = Math.round(Math.abs(edge.x - q.x) * f.zoom * b.width / f.width);
        const ry = Math.round(Math.abs(u.y - q.y) * f.zoom * b.height / f.height);
        if (rx && ry) {
          discs.push({x,y,rx,ry});
          path += `M${x-rx} ${y}a${rx} ${ry} 0 1 0 ${2*rx} 0a${rx} ${ry} 0 1 0 ${-2*rx} 0Z`;
        }
        if (range(this.driver, burst)<burst.radius && Math.abs(f.ground(this.driver.x,this.driver.y)-burst.z)<3) unsafe = true;
      }
      if (this.spread.getAttribute('d') !== path) {
        this.spread.setAttribute('d', path);
        this.rim.setAttribute('d',volleyEdge(discs));
        const hits = new Set(discs.filter(d=>Math.hypot(d.x,d.y)>23).map(d=>'M'+d.x+' '+d.y+'h.1'));
        this.hits.setAttribute('d',[...hits].join(''));
      }
      this.sight.classList.toggle('unsafe', unsafe);
      if (candidate) this.targets[0]?.classList.toggle('unsafe', unsafe);
      if (unsafe) {
        const driver = project(this.driver);
        this.danger.style.transform = 'translate(' + (driver.x - aim.x) + 'px,' + (driver.y - aim.y) + 'px)';
        this.danger.classList.toggle('close',Math.hypot(driver.x-aim.x,driver.y-aim.y)<47);
      }
    }
  }
  draw(visible: boolean) {
    this.host.hidden = !visible || !this.buttons.size;
    if (this.host.hidden) {
      if (this.ready) this.cancel();
      return;
    }
    const k = this.ready,
      c = this.w.command;
    if (k && this.status(k)) this.cancel();
    const active = this.ready;
    const sig: unknown[] = [active, this.first?.kind, this.linked, this.w.calls, this.w.wildlife?.flares];
    const states = Array.from(this.buttons, ([key, b]) => {
      const block = this.status(key);
      const left =
        block === 'cooling'
          ? army(key)
            ? c!.remaining(key)
            : key === 'wings'
              ? c!.battle!.wingReload
              : this.w.siege!.reload
          : 0;
      const total = army(key) ? recharge[key] : key === 'wings' ? 42 : 14;
      const pct = Math.ceil((left / total) * 100);
      sig.push(key, block, pct, Math.ceil(left));
      return { key, b, block, left, pct };
    });
    const state = sig.join('|');
    if (state !== this.state) {
      this.state = state;
      for (const { key, b, block, left, pct } of states) {
        b.hidden =
          (key === 'winch' && !!block) ||
          (key === 'flood' && !!c?.battle?.released) ||
          ((key === 'wings' || key === 'convoy' || key === 'cover') && (!c?.battle?.arrival || c.battle.cleared));
        b.disabled = !!block;
        b.classList.toggle('cooling', left > 0);
        b.classList.toggle('armed',key===active);
        b.setAttribute('aria-pressed', String(key === active || this.first?.kind === key));
        b.style.setProperty('--remaining', pct + '%');
        const label = left
          ? Math.ceil(left).toString()
          : key === 'herd'
            ? String(this.w.wildlife!.flares)
            : utilities(key)
              ? String(this.w.calls)
              : '';
        const badge = b.querySelector('b')!;
        badge.textContent = label;
        badge.hidden = !label;
        b.title = names[key] + (key===active ? ' · Tap again to cancel' : left ? ' · ' + label + 's' : block ? ' · ' + block : '');
        b.setAttribute('aria-label', b.title);
        if (army(key)) {
          const lock = block === 'AA' || block === 'radar',
            span = b.querySelector('span')!;
          if (lock !== b.classList.contains('jammed')) {
            b.classList.toggle('jammed', lock);
            span.innerHTML = insignia(key) + (lock ? glyph('lock') : '');
          }
        }
      }
      const count = states.filter(({ b }) => !b.hidden).length;
      this.dock.style.setProperty('--actions', String(Math.max(1,count)));
      this.dock.style.setProperty('--pair', String(Math.max(1,Math.ceil(count / 2))));
      this.dock.classList.toggle('expanded', count > 14);
      this.extra.hidden = !active;
      if (active) {
        const part = (id: string) => this.extra.querySelector<HTMLButtonElement>('[data-adjust="' + id + '"]')!;
        part('angle').hidden = !line(active);
        part('next').hidden = utilities(active) || active==='winch';
        part('link').hidden = !army(active) || (!this.first && !this.other(active));
        part('link').setAttribute('aria-pressed', String(this.linked || !!this.first));
        this.extra.hidden = !this.extra.querySelector('button:not([hidden])');
      }
    }
    if (active) this.aim(active);
  }
}
