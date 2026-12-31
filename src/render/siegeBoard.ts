import {glyph} from './glyph';
import type { Beacon, CapitolSiege } from '../sim/capitolSiege';
import type { Input } from '../game/input';
import { range, type Point } from '../game/worksSites';
import './siegeBoard.css';

const markings: Beacon[] = ['column', 'radio', 'grid', 'pier', 'target', 'tail'];
const instructions: Record<Beacon, string> = {
  column: 'Break the pilot. The drivers behind it will pile into the wreck.',
  radio: 'Knock out the antenna truck. The escorts will scatter.',
  grid: 'Drop the feeder and burst the adjacent main. This can clear a live battery.',
  pier: 'Drop the pier to close the reinforcement route. This also takes a battery offline.',
  target: 'Punch through the ground floor of the next marked building. Mind protected properties.',
  tail: 'Send the escort sideways through the next car in line.',
};
const clock = (n: number) => Math.floor(Math.ceil(n) / 60) + ':' + String(Math.ceil(n) % 60).padStart(2, '0');
const color = '#ffc65c';

// Side elevations on the dispatch card follow the real formation and
// reflect losses immediately, including cars lost before the first order.
function strip(s: CapitolSiege) {
  const cars = s.column.units;
  const vehicle = (i: number) => {
    const { role, lost, tank } = cars[i];
    const paint = lost ? '#78827c' : i === 0 ? color : '#e4e4bf',
      slots = cars.length;
    const wide = role === 'Spare' || role === 'Stagecoach';
    return (
      '<g transform="translate(' +
      ((slots - i - 0.5) * 104 - 42) +
      ' 17)" fill="' +
      paint +
      '">' +
      (tank
        ? '<path d="M3 32H78L85 43H5ZM22 17H56L64 29H14ZM54 19H91V23H54Z"/><rect x="4" y="44" width="76" height="12" rx="6"/>'
        : '<path d="M2 31L7 28H12L' +
          (wide
            ? '22 15H54L66'
            : role === 'Press' || role === 'Ice crew'
              ? '12 6H52L67'
              : role === 'Route' || role === 'Provost'
                ? '25 17H48L69'
                : '13 12H49L67') +
          ' 28L80 31L83 45H3Z"/><path fill="#203630" d="M22 18H35V27H17ZM39 18H50L60 27H39Z"/><path d="M0 45H86V48H0Z"/>') +
      [18, 65]
        .map(
          (x) =>
            '<circle cx="' +
            x +
            '" cy="48" r="8" fill="#17261f" stroke="' +
            paint +
            '" stroke-width="3"/><circle cx="' +
            x +
            '" cy="48" r="2.5"/>'
        )
        .join('') +
      (lost ? '<path d="M18 6L71 59M18 59L71 6" stroke="#e45f45" stroke-width="5"/>' : '') +
      '<text x="42" y="76" font-size="13" text-anchor="middle">' +
      role.toUpperCase() +
      '</text></g>'
    );
  };
  return (
    '<svg viewBox="0 0 ' +
    Math.max(104, cars.length * 104) +
    ' 104" role="img" aria-label="Live escort formation"><path stroke="#546459" stroke-dasharray="9 6" d="M0 76H650"/>' +
    cars.map((_, i) => vehicle(i)).join('') +
    '</svg>'
  );
}

export class SiegeBoard {
  private shell = document.createElement('div');
  private call: HTMLButtonElement;
  private panel = document.createElement('dialog');
  private pick: Beacon = 'column';
  private prev = '';
  private options: Beacon[] = [];
  constructor(
    root: HTMLElement,
    private s: CapitolSiege,
    private d: Point,
    private release: () => void,
    private openRadio: (wild: boolean) => void,
    private divert: (k: Beacon) => boolean
  ) {
    this.shell.className = 'sb';
    this.shell.hidden = true;
    this.shell.innerHTML =
      '<button type="button" class="sb-call" aria-label="Open siege board (B)"><span></span><b></b><em></em><i></i><kbd>'+glyph('radar')+'</kbd></button><div class="sb-caption"><b></b><span></span></div>';
    this.call = this.shell.querySelector('button')!;
    this.call.onclick = () => this.toggle();
    this.panel.setAttribute('aria-label', 'Capitol siege');
    this.panel.oncancel = (e) => {
      e.preventDefault();
      this.close();
    };
    this.panel.onclick = (e) => {
      const b = e.target instanceof Element ? e.target.closest('button') : null;
      if (!b) return;
      if (b.dataset.beacon) {
        this.pick = b.dataset.beacon as Beacon;
        this.update();
        return;
      }
      if (b.classList.contains('sb-fire')) {
        if (this.divert(this.pick)) this.close();
        return;
      }
      this.close();
      if (b.dataset.tool) this.openRadio(b.dataset.tool === 'H');
    };
    this.shell.append(this.panel);
    root.append(this.shell);
  }
  get open() {
    return this.panel.open;
  }
  close() {
    if (this.open) this.panel.close();
    this.call.blur();
    this.release();
  }
  destroy() {
    if (this.open) this.close();
    this.shell.remove();
  }
  toggle() {
    if (this.open) return this.close();
    if (this.shell.hidden || this.s.end) return;
    this.release();
    const s = this.s;
    this.options = markings.filter((k) => s.target(k));
    this.pick = s.locked && this.options.includes('target') ? 'target' : (this.options[0] ?? 'column');
    this.panel.showModal();
    this.update();
    this.panel.scrollTop = 0;
  }
  keys(input: Input) {
    if (input.consume('Escape') || input.consume('b')) return this.close();
    const h = input.consume('h');
    if ((h || input.consume('c')) && !this.s.w.busy) {
      this.close();
      this.openRadio(h);
      return;
    }
    const dir = input.consume('ArrowRight') ? 1 : input.consume('ArrowLeft') ? -1 : 0;
    const n = this.options.length;
    if (dir && n) {
      this.pick = this.options[(this.options.indexOf(this.pick) + dir + n) % n];
      this.update();
    }
  }
  private update() {
    const { s, options } = this;
    const q = s.target(this.pick);
    const disabled = !s.connected || s.w.busy || (!s.charges && !s.intercept) || !q;
    const title = s.allied ? 'Federal battery attached' : s.canada ? 'Provincial guard' : 'Executive motorcade';
    const goal = (label: string, done: boolean, method: string, key?: string) =>
      '<button type="button" ' +
      (key ? 'data-tool="' + key + '"' : 'disabled') +
      ' class="sb-goal ' +
      (done ? 'sb-done' : '') +
      '" ' +
      (s.w.busy ? 'disabled' : '') +
      '><strong>' +
      label +
      '</strong><kbd>' +
      (done ? '✓' : (key ?? 'B')) +
      '</kbd><span>' +
      method +
      '</span></button>';
    this.panel.innerHTML =
      '<div class="sb-title"><div><small>' +
      (s.rehearsal ? 'Rehearsal   /   No career credit' : 'Time challenge   /   Capitol siege') +
      '</small><strong>' +
      s.headline +
      '</strong></div><b>Clock held &nbsp; ' +
      clock(s.left) +
      '</b><button type="button" aria-label="Close">×</button></div>' +
      '<div class="sb-body"><div class="sb-rail"><b>01 &nbsp; Break three defenses</b>' +
      goal('Roadrunner', s.silent, 'Stampede a patrol or hook the radio truck with E.', 'H') +
      goal(
        (s.canada ? 'AA batteries' : 'Power grid') + '  ' + s.relays + '/' + s.quota,
        s.grid,
        'Sweep a wreck into a feeder or trip it directly.',
        'C'
      ) +
      goal(
        s.canada ? 'Leopard anchor' : 'Route car',
        s.columnDown,
        s.canada
          ? 'Avoid the nose. Hook and pull, ram the rear blade down or divert fire.'
          : 'Stop the pilot or disable three escorts. Divert fire to start a pileup.'
      ) +
      '<p>' +
      (s.drill
        ? 'Once the defenses fall, survive until extraction.'
        : 'Keep going after the breach. The city checklist still counts.') +
      '</p></div>' +
      '<div class="sb-field"><b>02 &nbsp; Redirect county fire</b><div class="sb-formation"><small>' +
      title +
      ' &nbsp; / &nbsp; ' +
      s.column.lost +
      ' down</small>' +
      strip(s) +
      '</div>' +
      '<div class="sb-targets">' +
      options
        .map((k) => {
          const a = s.target(k)!;
          return (
            '<button type="button" aria-pressed="' +
            (k === this.pick) +
            '" data-beacon="' +
            k +
            '">' +
            a.label +
            ' <small>' +
            Math.round(range(this.d, a)) +
            'm</small></button>'
          );
        })
        .join('') +
      '</div>' +
      '<p>' +
      (s.w.busy
        ? 'Live camera feed. Return to the street to finish this order.'
        : !s.connected
          ? 'Open the channel first. Disrupt the radio truck or cut power.'
          : s.intercept
            ? 'Live signal! Return this incoming shell for free. Your dozer can still be hit inside the gold ring.'
            : !s.charges
              ? 'Recharge with a full-service sweep, a tow through a wall or a barricade breach.'
              : q
                ? (s.canada && this.pick === 'column'
                    ? 'Mark the armored hull. The relief column enters when the cordon falls.'
                    : this.pick === 'target' && s.coordinated
                      ? 'Captured battery · ' +
                        s.salvos +
                        ' rolling salvos available. Each sweep costs one diversion. Watch for protected buildings.'
                      : instructions[this.pick]) + (range(this.d, q) < 9 ? ' Danger close! Move your dozer first.' : '')
                : 'No targets remain.') +
      '</p>' +
      '<button type="button" class="sb-fire" ' +
      (disabled ? 'disabled' : '') +
      '>' +
      (!s.connected
        ? 'Channel locked'
        : q
          ? (s.intercept ? 'Return fire to ' : 'Divert to ') + q.label
          : 'Channel clear') +
      '  ·  ' +
      s.charges +
      ' left</button></div></div>' +
      '<div class="sb-foot"><b>Dispatch ' +
      (s.phase + 1) +
      '/4</b><span>' +
      s.beat +
      '</span></div>';
    const primary = this.panel.querySelector<HTMLButtonElement>('.sb-fire')!;
    (primary.disabled
      ? (this.panel.querySelector<HTMLButtonElement>('.sb-goal:not(.sb-done):enabled') ??
        this.panel.querySelector<HTMLButtonElement>('.sb-title button')!)
      : primary
    ).focus({ preventScroll: true });
  }
  draw(visible: boolean) {
    this.shell.hidden = !visible;
    if (!visible) {
      if (this.open) this.close();
      return;
    }
    const { s, call } = this;
    const e = s.end;
    this.shell.classList.toggle('sb-film', !!e);
    if (e) {
      const caption = this.shell.querySelector<HTMLElement>('.sb-caption')!;
      const t = e.time;
      const msg = e.won
        ? t < 1.5
          ? (s.w.command?.base ? ['Transfer signed',s.w.command.base.name+'  /  Command secured'] : ['Chain of command severed', 'Final dispatch  /  All units stand down'])
          : t < 3.55
            ? ['Concrete shelter', 'Cab secured']
            : t < 4.95
              ? [s.canada ? 'Spruce Moose' : 'County Air Salvage', 'Eight engines  /  One tow hook']
              : t < 7
                ? ['Cable caught', 'Recovery authorized']
                : s.w.command?.base ? ['Operation '+s.w.command.base.call, s.w.command.practice?'Exercise complete':s.w.command.base.reward+' authorized'] : ['Permit Denied', 'Public Works  /  End of shift']
        : t < 2.1
          ? ['Mobilization complete', 'Airspace closed']
          : ['Relief has arrived', 'Heavy armor  /  No exit'];
      if (this.prev !== msg[0]) {
        caption.firstElementChild!.textContent = msg[0];
        caption.lastElementChild!.textContent = msg[1];
        this.prev = msg[0];
      }
      return;
    }
    const r = s.warning;
    const title = (s.drill ? 'Drill' : s.rehearsal ? 'Practice' : 'Siege') + '  /  ' + (s.locked ? 'Clear' : s.count + ' of 3');
    const line = r ? 'Return fire  ' + (r.duration - r.age).toFixed(1) + 's' : s.hint;
    const id = title + line + s.beat;
    if (id !== this.prev) {
      this.prev = id;
      call.querySelector('span')!.textContent = title;
      call.querySelector('b')!.textContent = line;
      call.querySelector('em')!.textContent = s.beat;
      call.classList.toggle('sb-hot', !!r || (s.phase === 3 && !s.locked));
      call.classList.toggle('sb-good', s.locked);
    }
    call.querySelector('i')!.style.transform = 'scaleX(' + Math.max(0, Math.min(1, s.left / s.limit)) + ')';
  }
}
