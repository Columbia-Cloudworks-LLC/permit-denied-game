import { glyph } from './glyph';
import { CommandDesk, type AimFrame } from './commandDesk';
import type { FireOrder } from '../sim/command';
import { OttawaDesk } from './ottawaDesk';
import { SiegeBoard } from './siegeBoard';
import type { Beacon } from '../sim/capitolSiege';
import type { CountyWorks, WorkOrder, Service } from '../game/countyWorks';
import { cross } from '../game/countyWorks';
import { offset, range, type Point } from '../game/worksSites';
import { streetSheet } from './worksSheet';
import { cameraFocus } from '../game/camera';
import { clamp } from '../game/math';
import type { Input } from '../game/input';
import './worksDesk.css';
import { badge, caseSheet, shieldIcon, assessment, status } from './caseFile';
import { CrossingMap, controls } from './wildlife';
import type { Flare } from '../sim/wildlife';
import { moves, ranks } from '../sim/countyRoster';

const services: Service[] = ['sweep', 'flush', 'trip'];
const icons = [
  '<path d="M2 14h12l3 5H3zM4 13V8h6l2 5m-3-6V4h4l2 8m2 1 4-4v10h-2"/>',
  '<path d="M8 5h8m-9 3h10l-1 12H8L7 8zm-4 3h4m10 0h4M3 9v4m18-4v4M6 20h12"/><circle cx="12" cy="13" r="1"/>',
  '<path d="m14 2-10 12h7l-1 8 10-13h-7z"/>',
].map(
  (d) =>
    '<svg viewBox="0 0 24 24" stroke-width="1.8" fill="none" stroke="currentColor" stroke-linejoin="round" stroke-linecap="round" aria-hidden="true">' +
    d +
    '</svg>'
);
const names = ['Sweep', 'Flush', 'Trip'];
const hints = [
  'The plow throws the first vehicle it catches. Line up the red wreck with both utilities for a wall breach.',
  'Burst the main. Its jet kicks loose cars and police toward the building. Draw a cruiser into range first.',
  'Cut local power. New waves and roadblocks wait 12 seconds. Units already on the road stay in play.',
];

export class WorksDesk {
  private readonly host = document.createElement('div');
  private readonly panel: HTMLDialogElement;
  private readonly call: HTMLButtonElement;
  private readonly confirm: HTMLButtonElement;
  private site = 0;
  private tool = 0;
  private trim = 0;
  private county = false;
  private wild = false;
  private crossing?: CrossingMap;
  private dossier = false;
  private onPatrol = false;
  private board?: SiegeBoard | OttawaDesk;
  private command?: CommandDesk;
  private watching = false;
  private last = '';
  private get selected() {
    return this.works.sites[this.site];
  }
  private get order() {
    return {
      site: this.site,
      service: services[this.tool],
      trim: this.trim,
      ...(this.tool === 1 && this.onPatrol ? { onPatrol: true } : {}),
    };
  }
  get open() {
    return this.panel.open || !!this.board?.open;
  }
  private find<T extends HTMLElement = HTMLElement>(q: string) {
    return this.host.querySelector<T>(q)!;
  }

  constructor(
    root: HTMLElement,
    private works: CountyWorks,
    private driver: Point,
    countyName: string,
    private release: () => void,
    tow: () => void,
    private issue: (order: WorkOrder) => boolean,
    private flare: (order: Flare) => boolean,
    divert?: (key: Beacon, mark?: Point) => boolean,
    issueCommand?: (order: FireOrder) => boolean,
    view?: () => AimFrame
  ) {
    if (works.wildlife?.herds.length) this.crossing = new CrossingMap(works.wildlife, driver);
    this.host.className = 'cw';
    this.host.hidden = true;
    this.host.innerHTML = `
      <button class="cw-call" type="button" aria-label="Public Works dispatch (C)">
        ${glyph('map')}<span>Public Works</span><b></b><kbd>C</kbd>
      </button>
      <button type="button" class="cw-tow" title="Hook a nearby vehicle. Steer to swing it and release to send it sliding.">${glyph('tow')}<kbd>E</kbd><span></span></button>
      <button type="button" class="wl-button" aria-label="Wildlife field guide (H)">${glyph('guide')}<span>Wildlife</span><kbd>H</kbd></button>
      <div class="cw-report" role="status"></div>
      <button type="button" class="cf-alert" hidden aria-label="Open county case file">${shieldIcon}<b></b><span></span><em></em><i class="cf-meter"></i></button>
      <button class="cw-back" type="button" aria-label="Back to dozer">${glyph('sweep')}<span>Back to dozer</span></button>
      <dialog aria-label="Public Works dispatch">
        <header><span class="cw-emblem">${icons[0]}</span><div><strong>Public Works</strong><small></small></div>
          <b>Clock held</b><button type="button" aria-label="Close dispatch">×</button></header>
        <main>
          <section class="cw-map"><div class="cw-tabs">
            <button data-tab="0">${glyph('sweep')}Street</button><button data-tab="1">${glyph('map')}County</button>${works.detail ? '<button data-tab="2">' + glyph('book') + 'Case file</button>' : ''}
            ${this.crossing ? '<button data-tab="3">' + glyph('herd') + 'Wildlife</button>' : ''}
            <span></span>
          </div><div class="cw-sheet"></div>
          <div class="cw-legend"></div></section>
          <section class="cw-order">
            <div class="cw-crews" aria-label="Crew number">${works.sites.map((s, i) => '<button data-site="' + i + '">' + s.number + '</button>').join('')}</div>
            <div class="cw-address"><small></small><strong></strong></div>
            <div class="cw-tools">${names.map((v, i) => '<button data-tool="' + i + '">' + icons[i] + v + '</button>').join('')}</div>
            <div class="cw-trim">${['Left', 'Square', 'Right'].map((v, i) => '<button data-trim="' + (i - 1) + '">' + v + '</button>').join('')}</div>
            <div class="cw-trigger cw-trim" hidden><button data-arm="0">Now</button><button data-arm="1">On patrol</button></div>
            <p></p>
            <div class="cw-chain"><b>FIELD TIP</b><span>Face a vehicle within 14 m. Tap the hook, turn to swing, then tap again to release.</span></div>
            <div class="cw-awards"></div>
            <button class="cw-send" type="button"></button>
          </section>
          ${this.crossing ? controls : ''}
        </main>
      </dialog>`;
    root.append(this.host);
    if (works.siege && divert)
      this.board = new (works.siege.battle ? OttawaDesk : SiegeBoard)(
        root,
        works.siege,
        driver,
        release,
        (wild) => this.toggle(false, wild),
        (key) => {
          if (!divert(key)) return false;
          this.watching = true;
          return true;
        }
      );
    if (view && issueCommand && divert)
      this.command = new CommandDesk(
        root,
        works,
        driver,
        view,
        (order) => {
          if (!issueCommand(order)) return false;
          this.watching = !!order.follow;
          return true;
        },
        (o) => {
          this.watching = false;
          return issue(o);
        },
        (p) => {
          this.watching = false;
          return flare(p);
        },
        divert
      );
    this.panel = this.find('dialog');
    this.call = this.find('.cw-call');
    this.confirm = this.find('.cw-send');
    this.find('header small').textContent = countyName;
    this.call.hidden = !works.sites.length;
    this.find('.wl-button').title = 'Wildlife map';
    this.call.title = 'Dispatch map';
    this.find('.wl-button').onclick = () => this.toggle(false, true);
    this.call.onclick = () => this.toggle();
    this.find('.cf-alert').onclick = () => this.toggle(true);
    const hook = this.find<HTMLButtonElement>('.cw-tow');
    hook.onclick = () => {
      hook.blur();
      tow();
    };
    this.find('.cw-back').onclick = () => this.leaveCamera();
    this.panel.oncancel = (e) => {
      e.preventDefault();
      this.close();
    };
    this.panel.onclick = (e) => {
      if (!(e.target instanceof Element)) return;
      const plot = e.target.closest<SVGSVGElement>('.wl-plot');
      if (plot && this.crossing) {
        this.crossing.click(e, plot);
        this.refresh();
        return;
      }
      const target = e.target.closest<HTMLElement>('button,[data-site]');
      if (!target) return;
      const { site, tool, tab, trim, arm } = target.dataset;
      target.blur();
      if (target === this.confirm || target.classList.contains('wl-send')) return this.send();
      const { herd, mark } = target.dataset;
      if (herd !== undefined) {
        this.crossing?.select(+herd);
        this.refresh();
        return;
      }
      if (mark === 'patrol' || mark === 'main' || mark === 'road') {
        this.crossing?.pick(mark);
        this.refresh();
        return;
      }
      if (site !== undefined) this.select(+site);
      else if (tab !== undefined) {
        this.wild = tab === '3';
        if (this.wild) this.crossing?.select();
        this.dossier = tab === '2';
        this.county = tab === '1';
      } else if (tool !== undefined) this.tool = +tool;
      else if (trim !== undefined) this.trim = +trim;
      else if (arm !== undefined) this.onPatrol = arm === '1';
      else return this.close();
      this.refresh();
    };
  }

  private select(index: number) {
    this.site = index;
    this.trim = 0;
    const available = services.findIndex((t) => this.works.available(this.selected, t));
    this.tool = Math.max(0, available);
    this.county = false;
  }
  liveKeys(input: Input) {
    return this.command?.keys(input) ?? false;
  }
  orders() {
    this.command?.toggle();
  }
  brief() {
    this.board?.toggle();
  }

  private close() {
    if (this.board?.open) return this.board.close();
    if (this.open) this.panel.close();
    this.call.blur();
    this.release();
  }
  private send() {
    if (this.wild && this.crossing) {
      if (this.find<HTMLButtonElement>('.wl-send').disabled || !this.flare(this.crossing.order)) return;
      this.watching = true;
      return this.close();
    }
    if (this.confirm.disabled || !this.issue(this.order)) return;
    this.watching = !this.order.onPatrol;
    this.close();
  }
  toggle(dossier = false, wild = false) {
    if (this.open) return this.close();
    if (
      this.host.hidden ||
      (this.call.disabled && !(wild && this.works.wildlife?.watching)) ||
      (wild ? !this.crossing : this.call.hidden)
    )
      return;
    this.wild = wild;
    if (wild) this.crossing?.select();
    this.release();
    this.dossier = dossier;
    if (this.selected && !this.works.available(this.selected, 'sweep')) {
      const index = this.works.sites.findIndex((s) => this.works.available(s, 'sweep'));
      this.select(index < 0 ? this.site : index);
    }
    this.refresh();
    this.panel.showModal();
    this.panel.scrollTop = 0;
    (this.wild ? this.find('.wl-send') : this.dossier ? this.find('[data-tab="2"]') : this.confirm).focus({
      preventScroll: true,
    });
  }
  destroy() {
    this.command?.destroy();
    this.board?.destroy();
    if (this.open) this.panel.close();
    this.host.remove();
  }

  /** The board is a pause, so keyboard navigation stays outside the simulation. */
  keys(input: Input) {
    if (this.board?.open) return this.board.keys(input);
    if (input.consume('Escape') || input.consume('c')) return this.close();
    if (input.consume('Enter') && !(document.activeElement instanceof HTMLButtonElement)) return this.send();
    if (input.consume('h') && this.crossing) {
      if (this.wild) return this.close();
      this.wild = true;
      this.crossing.select();
      this.refresh();
      this.find('.wl-send').focus({ preventScroll: true });
      return;
    }
    if (this.wild && this.crossing) {
      const c = this.crossing;
      const n = c.wildlife.herds.length;
      if (input.consume('ArrowLeft')) c.select((c.index + n - 1) % n);
      else if (input.consume('ArrowRight')) c.select((c.index + 1) % n);
      else if (input.consume('1')) c.pick('patrol');
      else if (input.consume('2')) c.pick('main');
      else if (input.consume('3')) c.pick('road');
      else return;
      this.refresh();
      return;
    }
    if (this.works.busy) return;
    if (input.consume('ArrowLeft')) this.select((this.site + this.works.sites.length - 1) % this.works.sites.length);
    else if (input.consume('ArrowRight')) this.select((this.site + 1) % this.works.sites.length);
    else if (input.consume('g')) {
      this.dossier = false;
      this.county = !this.county;
    } else if (this.works.detail && input.consume('i')) this.dossier = !this.dossier;
    else {
      const key = services.findIndex((t, i) => input.consume(String(i + 1)) && this.works.available(this.selected, t));
      if (key < 0) return;
      this.tool = key;
    }
    this.refresh();
  }

  private refresh() {
    const w = this.works,
      s = this.selected;
    const wildlife = !!this.crossing && (this.wild || !s);
    this.find('.cw-order').hidden = wildlife;
    if (this.crossing) {
      this.find('.wl-order').hidden = !wildlife;
      if (wildlife) {
        for (const btn of this.panel.querySelectorAll<HTMLButtonElement>('[data-tab]')) {
          btn.setAttribute('aria-pressed', String(btn.dataset.tab === '3'));
          btn.disabled = (!s || w.busy) && btn.dataset.tab !== '3';
        }
        this.find('.cw-legend').classList.remove('cf-legend');
        this.crossing.draw(this.host);
        return;
      }
    }
    const moved = range(s.load, s) > 1.5;
    const a = w.detail;
    const file = this.dossier ? a : undefined;
    this.find('.cw-sheet').innerHTML = file ? caseSheet(file) : streetSheet(w, this.order, this.driver, this.county);
    this.find('.cw-legend').classList.toggle('cf-legend', !!file);
    this.find('.cw-legend').innerHTML = file
      ? badge(file) +
        '<b>' +
        ranks[file.rank] +
        '</b><span>' +
        file.file.incidents +
        (file.file.incidents === 1 ? ' report' : ' reports') +
        '</span><span>' +
        file.turned +
        (file.turned === 1 ? ' reversal' : ' reversals') +
        '</span>'
      : this.county
        ? '<span><i>D</i> Dozer</span><span>● Crews</span><span>■ Patrol</span>'
        : '<span><i>W</i> Main</span><span><i>ϟ</i> Grid</span><span>■ Wreck</span>';
    this.find('.cw-tabs span').textContent = file
      ? 'Alert ' + file.rank + ' / 4'
      : this.county
        ? 'Select a crew'
        : s.reach.toFixed(1) + ' m to wall';
    this.find('.cw-address small').textContent =
      'Crew ' +
      s.number +
      '   /   ' +
      (s.armed
        ? 'Armed'
        : s.plow.status !== 'operational'
          ? 'Down'
          : s.phase === 'ready' && moved
            ? 'Wreck moved'
            : s.phase);
    this.find('.cw-address strong').textContent = s.label;
    for (const b of this.panel.querySelectorAll('button')) {
      const { site, tool, tab, trim, arm } = b.dataset;
      let yes = false;
      if (site !== undefined) {
        yes = this.site === +site;
        b.classList.toggle('cf-tag', !!a?.tag && a.tag === w.sites[+site]);
      } else if (tab !== undefined) {
        b.disabled = false;
        yes = (file ? 2 : Number(this.county)) === +tab;
      } else if (tool !== undefined) {
        b.disabled = !w.available(s, services[+tool]);
        yes = +tool === this.tool;
      } else if (trim !== undefined) yes = +trim === this.trim;
      else if (arm !== undefined) yes = +arm === Number(this.onPatrol);
      else continue;
      b.setAttribute('aria-pressed', String(yes));
    }
    this.find('.cw-trim').hidden = this.tool !== 0;
    this.find('.cw-trigger').hidden = this.tool !== 1;
    this.find('.cw-chain span').textContent =
      this.tool === 1
        ? 'Open a marked hydrant with your own blade to save a radio order. The jet can move your dozer, too.'
        : !w.calls || this.site !== 0
          ? 'Save an order. Tap the back of a ready plow with your blade down to start a free square pass.'
          : document.querySelector('.touch-ui')
            ? 'Face a vehicle within 14 m. Tap Tow, turn to swing it, then tap Release.'
            : 'Face a vehicle within 14 m. Tap the hook, turn to swing, then tap again to release.';
    this.find('.cw-chain b').textContent = file ? 'COUNTER' : 'FIELD TIP';
    if (file) this.find('.cw-chain span').textContent = assessment(file, false);
    const available = w.available(s, services[this.tool]);
    this.find('.cw-order p').textContent = !available
      ? 'Equipment spent. Pick another site or drive to a live utility.'
      : this.order.onPatrol
        ? 'Arm a pressure switch. The first police vehicle on the blue stripe opens the main. You keep driving.'
        : a?.tag === s && this.tool === 0
          ? assessment(a)
          : moved && this.tool === 0
            ? 'The wreck has moved. Push it back into the striped lane, or line up another vehicle.'
            : hints[this.tool];
    this.find('.cw-awards').textContent =
      a?.turned && w.allowance <= 3
        ? '✓ Return to sender   /   +$750 escrow'
        : w.cascade
          ? '✓ Full service   /   ' + w.breached + ' wall sections down'
          : w.breached
            ? '✓ County Expense   /   ' + w.breached + ' wall sections down'
            : w.allowance <= 3
              ? 'Breach +$900   /   Tow +$600   /   Full service ' + (w.siege?.dc ? '+$1200' : '+12s')
              : 'Sandbox   /   One use per fixture';
    this.confirm.disabled = !w.calls || w.busy || !available;
    this.confirm.textContent = !w.calls
      ? 'Out of orders'
      : !available
        ? 'Unavailable'
        : (this.order.onPatrol ? 'Arm pressure switch' : 'Dispatch ' + services[this.tool]) +
          '   ·   ' +
          w.calls +
          ' left';
  }

  leaveCamera() {
    this.watching = false;
  }
  replayCamera(order?: WorkOrder) {
    this.watching = !order?.onPatrol;
  }

  follow(camera: { zoom: number; camX: number; camY: number }, width: number, height: number) {
    const w = this.works,
      s = w.active;
    const end = w.siege?.end;
    if (end) {
      const d = this.driver as import('../vehicle/dozer').Dozer;
      const u = clamp((end.time - 1) / 2.4, 0, 1);
      const wing = end.north && end.won ? clamp((end.time - 5.7) / 1.85, 0, 1) : 0;
      camera.zoom = clamp(
        Math.min(width / (655 + 645 * u + 425 * wing), height / (465 + 412 * u + 186 * wing)),
        0.32,
        1.7
      );
      // Settle the whole sling load into the space beside (or above) the result card.
      const t = end.won ? clamp((end.time - end.duration + 1.15) / 1.15, 0, 1) : 0;
      const blend = t * t * (3 - 2 * t);
      const medals = !!(w.siege?.battle || w.command?.base);
      const beside = medals && width >= 780 && width < 1180;
      const portrait = medals && width < 780 && height >= 530;
      const side = width >= 1180 || beside;
      // Match the 560px debrief and its inset in cockpit.css.
      const margin = beside ? width * 0.95 - 560 : (width - 560) / 2;
      const framed = side ? Math.min(margin / 790, height / 915) : Math.min(width / 945, height / 1740);
      camera.zoom += (clamp(framed, 0.22, 1) - camera.zoom) * blend;
      const p = cameraFocus(d.x, d.y, (d.elev ?? 0) + 1.2 + (end.won ? 10.7 : 8.5) * u, camera.zoom);
      const space = portrait ? clamp((height - 395) * 0.4, height * 0.14, height * 0.23) : height * 0.175;
      camera.camX = p.x + blend * ((end.north ? 90 * camera.zoom : 0) + (side ? (width - margin) / 2 : 0));
      camera.camY = p.y + blend * (side ? height * 0.06 : height / 2 - space);
      return true;
    }
    const flight = w.command?.feed;
    const target = w.command?.focus;
    if (this.watching && flight && target && w.watch) {
      const wide = ['strafe', 'stealth', 'leopard', 'hornet', 'aurora', 'hook'].includes(flight.kind);
      const crossing = flight.kind === 'aurora' || flight.kind === 'hornet';
      const sling = flight.kind === 'hook';
      const span = crossing ? 1680 : sling ? 1430 : wide ? 1240 : 910;
      camera.zoom = clamp(
        Math.min(width / span, height / (crossing ? 995 : sling ? 915 : wide ? 755 : 635)),
        0.29,
        1.34
      );
      // Divide the frame between the impact footprint and the new flight levels.
      // The normal driver camera stays under player control during dispatch.
      const jet = flight.kind === 'strafe' || flight.kind === 'stealth';
      const altitude = sling ? 8.7 : crossing ? 8.5 : jet ? 7.4 : wide ? 3.75 : 2.8;
      const p = cameraFocus(target.x, target.y, flight.z + altitude, camera.zoom);
      camera.camX = p.x;
      camera.camY = p.y;
      return true;
    }
    const north = w.siege?.battle;
    if (north) {
      const at = this.watching && w.watch ? north.focus : undefined;
      const relief = north.arrival > 0 && north.arrival < 4.8;
      if (at || relief) {
        const u = clamp(north.arrival / 4.8, 0, 1);
        const wide = !!north.salvo;
        const q = wide ? { x: 475, y: 690, z: 11 } : (at ?? { x: 451 + 31 * u, y: 734 - 19 * u, z: 12 });
        const scale = wide ? 2600 : at ? (north.river ? 1600 : 1000) : 1630;
        camera.zoom = clamp(Math.min(width / scale, height / (scale * 0.61)), 0.24, 1.25);
        const p = cameraFocus(q.x, q.y, q.z + 3, camera.zoom);
        // The western gate sits near the edge of the Ottawa salvo.
        // Keep a driver at that gate in shot without chasing distant units.
        const driver = this.driver as import('../vehicle/dozer').Dozer;
        const cab = cameraFocus(driver.x,driver.y,(driver.elev ?? 0)+1,camera.zoom);
        const edge = width*.39;
        const delta = cab.x-p.x;
        const shift = Math.sign(delta)*clamp(Math.abs(delta)-edge,0,width*.075);
        camera.camX = p.x + (wide ? shift : 0);
        camera.camY = p.y;
        return true;
      }
    }
    const mark = w.siege?.focus;
    if (mark && this.watching && w.watch) {
      camera.zoom = clamp(Math.min(width / 898, height / 556), 0.42, 1.48);
      const h = mark.v?.heading ?? 0;
      const a = offset(mark, h, mark.v ? -3.2 : 0);
      const p = cameraFocus(a.x, a.y, mark.z + 1.1, camera.zoom);
      camera.camX = p.x;
      camera.camY = p.y;
      return true;
    }
    if (!w.busy || w.detail?.lock || w.detail?.tether || w.detail?.charge) this.watching = false;
    const herd = w.wildlife?.watching,
      run = herd?.drive;
    if (!this.watching || !w.watch) return false;
    if (herd && run) {
      const u = clamp((run.age + 0.1) / (run.duration - 1.7), 0, 1),
        t = 0.32 + 0.66 * u;
      const x = run.origin.x + (run.target.x - run.origin.x) * t,
        y = run.origin.y + (run.target.y - run.origin.y) * t;
      const size = range(run.origin, run.target);
      camera.zoom = clamp(Math.min(width / (425 + size * 24), height / (389 + size * 11)) * (1 + u * 0.26), 0.4, 1.95);
      const p = cameraFocus(x, y, herd.center.z + 1.8, camera.zoom);
      camera.camX = p.x;
      camera.camY = p.y;
      return true;
    }
    if (!s) return false;
    const aim = offset(offset(s, cross(s), s.reach * 0.4), s.heading, -Math.max(0, 3.6 - w.age * 1.6));
    camera.zoom = clamp(Math.min(width / (450 + s.reach * 22), height / (334 + s.reach * 11)), 0.43, 1.52);
    const p = cameraFocus(aim.x, aim.y, s.water.elev + 1.6, camera.zoom);
    camera.camX = p.x;
    camera.camY = p.y;
    return true;
  }

  draw(visible: boolean) {
    this.board?.draw(visible && (!this.works.command?.base || !!this.works.siege?.end));
    this.command?.draw(visible && !this.open && !this.works.siege?.end);
    this.host.hidden = !visible;
    if (!visible) {
      if (this.open) this.close();
      return;
    }
    const w = this.works;
    if (!w.busy) this.watching = false;
    const a = w.detail;
    const alert = this.find<HTMLButtonElement>('.cf-alert');
    const lock = a?.lock ?? a?.charge;
    const urgent = !!lock || !!a?.tether;
    const move = a?.threat;
    const interrupt = a?.notices && (!w.notices || w.notices < 2.5 || !!a.disabled);
    const text =
      urgent && move
        ? a?.lock && w.line.target === a.lead && !w.line.cooldown
          ? (document.querySelector('.touch-ui') ? 'Tow' : 'E') + ' to interrupt  /  ' + moves[move].tip
          : moves[move].tip
        : interrupt
          ? a.note
          : w.notices > 0
            ? w.notice
            : a?.terrain.touching
              ? moves[a.terrain.touching].tip
              : '';
    alert.hidden = !a?.active || this.watching || (a.down && !a.notices);
    const state = a ? status(a) : '';
    const seconds = lock?.left ?? a?.tether ?? 0;
    const caption = !a
      ? ''
      : a.down
        ? 'Case closed'
        : a.disabled
          ? 'Unit disabled'
          : a.terrain.touching && !urgent
            ? moves[a.terrain.touching].name
            : !a.lead
              ? 'Awaiting patrol'
              : (lock?.regional && !a.charge ? a.file.signature.name : moves[a.threat].name) +
                (seconds > 0 ? '  ' + (Math.ceil(seconds * 10) / 10).toFixed(1) + 's' : '');
    if (lock) this.find('.cf-meter').style.transform = 'scaleX(' + Math.max(0, lock.left / lock.duration) + ')';
    const grid = w.blackout > 0 ? 'Grid down ' + Math.ceil(w.blackout) + 's' : '';
    const cable = w.line.link;
    const target = w.line.target;
    const tow = cable
      ? 'Release  ' + Math.round(100 * cable.tension) + '%'
      : w.line.cooldown
        ? 'Reel  ' + Math.ceil(w.line.cooldown) + 's'
        : target
          ? 'Tow ' +
            (a?.lead === target
              ? 'unit'
              : target.traffic?.role === 'police'
                ? 'patrol'
                : target.status === 'wreck'
                  ? 'wreck'
                  : 'vehicle')
          : 'Tow  ·  14 m';
    const tract = this.find<HTMLButtonElement>('.wl-button');
    const herd = w.wildlife?.watching;
    const redirect = !!(herd?.drive && herd.drive.age >= 0 && w.wildlife?.flares);
    tract.hidden = !this.crossing || (this.watching && !redirect);
    tract.disabled = w.busy && !redirect;
    const captionNode = tract.querySelector('span')!;
    const label = redirect ? 'Redirect' : 'Wildlife';
    if (captionNode.textContent !== label) captionNode.textContent = label;
    tract.classList.toggle('wl-hot', !!w.wildlife?.herds.some((g) => g.drive && g.drive.age < 0));
    const key = [w.calls, w.busy, this.watching, text, grid, tow, state, caption, a?.rank, urgent, !!lock].join('|');
    if (this.last === key) return;
    this.last = key;
    this.call.disabled = w.busy;
    alert.disabled = w.busy || !w.sites.length;
    if (a && !alert.hidden) {
      alert.title = state + ' · ' + caption;
      alert.setAttribute('aria-label', 'County case file · ' + alert.title);
      alert.classList.toggle('urgent', urgent);
      alert.querySelector('b')!.textContent = state;
      alert.querySelector('span')!.innerHTML = badge(a);
      alert.querySelector('em')!.textContent = caption;
      this.find('.cf-meter').hidden = !lock;
    }
    this.find('.cw-report').classList.toggle('cf-urgent', urgent);
    const hook = this.find<HTMLButtonElement>('.cw-tow');
    hook.setAttribute('aria-label', tow);
    hook.title = tow;
    hook.hidden = this.watching;
    hook.disabled = !!w.line.cooldown;
    hook.classList.toggle('cw-hooked', !!cable);
    hook.classList.toggle('cw-lit', !!target);
    hook.querySelector('span')!.textContent = tow;
    this.find('.cw-call b').textContent = grid || (w.busy ? 'Live' : String(w.calls));
    this.find('.cw-back').hidden = !this.watching;
    this.find('.cw-report').hidden = !text;
    // Keep tactical instructions for imminent threats. Routine dispatches
    // get just their action, with full copy still available on the board.
    this.find('.cw-report').textContent = urgent ? text.split(/\s+\/\s+/)[0] : text.split(/\s+[•/]\s+/)[0];
  }
}
