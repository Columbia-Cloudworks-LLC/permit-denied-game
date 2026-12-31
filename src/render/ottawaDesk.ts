import {glyph} from './glyph';
import type { Beacon, CapitolSiege } from '../sim/capitolSiege';
import type { Input } from '../game/input';
import type { Point } from '../game/worksSites';
import { fieldOrders, type OttawaBattle } from '../sim/ottawaBattle';
import './ottawaDesk.css';

const orders: Beacon[] = ['pier', 'grid', 'radio', 'column', 'tail', 'target'];
const gold = '#ffd587',
  red = '#ff907c',
  green = '#78e6c3',
  faded = '#75969b';
const x = (p: Point) => Math.round(Math.max(19, Math.min(481, 250 + (p.x - 475) * 4.52)));
const y = (p: Point) => Math.round(Math.max(137, Math.min(402, 142 + (p.y - 667) * 3.27)));

// The river is an inset. Below the double line the units are plotted on the Hill.
function theatre(b: OttawaBattle, d: Point, pick: Beacon) {
  const s = b.s;
  let art =
    '<svg viewBox="0 0 500 435" role="img" aria-label="River crossings and positions on Parliament Hill">' +
    '<defs><pattern id="northGrid" width="22" height="22" patternUnits="userSpaceOnUse"><path d="M0 22V0H22" stroke="#527075" fill="none" opacity=".35"/></pattern><pattern id="northHatch" width="7" height="7" patternUnits="userSpaceOnUse" patternTransform="rotate(35)"><path d="M2 0V8" stroke="#7faba9" opacity=".28" stroke-width="2"/></pattern></defs>' +
    '<path fill="#234957" stroke="#4c8390" d="M0 48Q95 14 202 49T500 22V69Q332 112 200 84T0 96Z"/>' +
    '<path fill="none" stroke="#446c79" stroke-width="2" d="M0 68Q100 39 200 67T500 47M454 86L435 178L453 375"/>' +
    '<path fill="#273e40" stroke="#415b5c" stroke-width="2" d="M28 293L55 158L179 126L348 150L431 250L407 312L323 329L141 310Z"/>' +
    '<path fill="url(#northHatch)" stroke="#6b8a81" d="M104 206L96 264L137 270L149 201ZM144 176L142 198L237 206L239 183ZM260 203L320 225L337 207L264 178ZM326 282L369 294L392 245L348 232Z"/>' +
    '<path fill="none" stroke="#426060" stroke-width="15" d="M0 357L192 355L450 374L500 399M20 361L59 400M111 346L87 435M387 358L390 435"/>' +
    '<path fill="none" stroke="#84978b" stroke-dasharray="6 5" d="M0 357L192 355L450 374L500 399"/>' +
    '<rect width="500" height="435" fill="url(#northGrid)"/><path stroke="#83b1b2" stroke-dasharray="3 3" d="M0 110H500M0 114H500"/>';
  const label = (a: number, v: number, str: string, c = faded, size = 12) =>
    '<text x="' +
    a +
    '" y="' +
    v +
    '" font-size="' +
    size +
    '" fill="' +
    c +
    '" text-anchor="middle" stroke-width="4" stroke="#112629" paint-order="stroke">' +
    str +
    '</text>';
  const ring = (a: number, v: number, c: string, r: number) =>
    '<circle cx="' +
    a +
    '" cy="' +
    v +
    '" fill="none" stroke="' +
    c +
    '" r="' +
    r +
    '" stroke-dasharray="5 3" stroke-width="2"/>';
  const post = (a: number, v: number, dead: boolean, hot: boolean, title: string) => {
    const c = dead ? faded : red;
    return (
      (hot && !dead ? ring(a, v, gold, 18) : '') +
      '<g transform="translate(' +
      a +
      ' ' +
      v +
      ')" stroke="' +
      c +
      '" stroke-width="2" fill="#182e32">' +
      (dead ? '<path d="M-5 -5L5 5M-5 5L5 -5"/>' : '<path d="M0 -10L10 0L0 10L-10 0Z"/><path d="M-5 0H5M0 -5V5"/>') +
      '</g>' +
      label(a, v + 28, dead ? 'OUT' : title, c)
    );
  };
  art +=
    label(235, 28, 'OTTAWA RIVER', '#98bcc3') +
    label(
      235,
      56,
      b.isolated ? 'ISOLATED' : b.bridges === 1 ? '1 RESERVE LANE' : '2 RESERVE LANES',
      b.isolated ? green : gold,
      13
    );
  const next = b.aims()[0];
  for (const [i, p] of s.piers.entries()) {
    const a = i === 0 ? 397 : 84,
      c = p.broken ? green : '#ddd4ad',
      aa = b.batteries[i];
    art +=
      '<path stroke="' +
      c +
      '" stroke-width="17" opacity=".6" d="M' +
      a +
      ' 19v' +
      (p.broken ? '18m0 20v20' : '59') +
      '"/>' +
      label(a, 15, i === 0 ? 'ALEXANDRA' : 'WEST BANK', c) +
      post(
        a,
        59,
        aa.p.broken,
        (pick === 'pier' && s.piers.find((q) => !q.broken) === p) || (pick === 'grid' && next?.name === aa.name),
        p.broken ? 'CUT' : 'AA'
      );
    if (!p.broken && !b.isolated)
      art += '<path stroke="' + red + '" fill="none" stroke-width="2" d="M' + a + ' 94v34l-6 -7m6 7l6 -7"/>';
  }
  for (const k of [b.gun, b.batteries[2]])
    art += post(
      x(k),
      y(k),
      k.p.broken,
      (pick === 'target' && k === b.gun) || (pick === 'grid' && next?.name === k.name),
      k === b.gun ? 'CITADEL' : 'HILL AA'
    );
  art +=
    label(164, 142, 'PARLIAMENT HILL', '#c8dad4', 14) +
    label(310, 407, 'WELLINGTON', '#c8dad4') +
    label(456, 160, 'N ↑', '#e4ebde', 16) +
    label(460, 304, b.released ? 'OPEN' : 'LOCKS', pick === 'radio' ? gold : green);
  for (let i = 0; i < 8; i++)
    art +=
      '<path stroke="' + (b.released ? green : '#729fb4') + '" stroke-width="4" d="M444 ' + (198 + i * 11) + 'h23"/>';
  for (const g of s.gates)
    art +=
      '<path stroke="' +
      (g.broken ? faded : red) +
      '" stroke-width="7" stroke-dasharray="' +
      (g.broken ? '2 10' : '7 2') +
      '" d="M' +
      (x(g) - 35) +
      ' ' +
      y(g) +
      'h70"/>';
  for (const m of b.units) {
    if (m.lost) continue;
    const c = m.friendly ? green : m.v === b.resurface ? '#86d8ff' : red,
      a = x(m.v),
      v = y(m.v);
    art +=
      '<g transform="translate(' +
      a +
      ' ' +
      v +
      ') rotate(' +
      Math.round((m.v.heading * 180) / Math.PI) +
      ')"><path stroke="#102832" stroke-width="1.5" fill="' +
      c +
      '" d="M10 0L-7 -7L-4 0L-7 7Z"/>' +
      (m.heavy ? '<rect x="-11" y="-10" width="22" height="20" fill="none" stroke="' + c + '"/>' : '') +
      '</g>';
    if ((pick === 'column' && m.friendly) || (pick === 'target' && m.heavy && !m.friendly)) art += ring(a, v, gold, 18);
  }
  art += ring(x(b.pad), y(b.pad), green, 15) + label(x(b.pad), y(b.pad) - 20, 'BUNKER', green);
  if (d.x > 422 && d.x < 528 && d.y > 662 && d.y < 750)
    art +=
      '<circle cx="' +
      x(d) +
      '" cy="' +
      y(d) +
      '" r="6" fill="' +
      gold +
      '" stroke="#142128"/>' +
      label(x(d), y(d) + 21, 'YOU', gold);
  return art + '</svg>';
}

export class OttawaDesk {
  private shell = document.createElement('div');
  private panel = document.createElement('dialog');
  private call: HTMLButtonElement;
  private caption: HTMLElement;
  private pick: Beacon = 'pier';
  private prev = '';
  private last = '';
  constructor(
    root: HTMLElement,
    private s: CapitolSiege,
    private d: Point,
    private release: () => void,
    private openRadio: (wild: boolean) => void,
    private divert: (k: Beacon) => boolean
  ) {
    this.shell.className = 'sb north';
    this.shell.hidden = true;
    this.shell.innerHTML =
      '<div class="no-sky"></div><button type="button" class="sb-call" aria-label="Ottawa battle map (B)"><span></span><b></b><em></em><i></i><kbd>'+glyph('radar')+'</kbd></button><div class="no-film" hidden></div>';
    this.call = this.shell.querySelector('button')!;
    this.caption = this.shell.querySelector('.no-film')!;
    this.call.onclick = () => this.toggle();
    this.panel.className = 'no-desk';
    this.panel.setAttribute('aria-label', 'Battle of Ottawa');
    this.panel.oncancel = (e) => {
      e.preventDefault();
      this.close();
    };
    this.panel.onclick = (e) => {
      const btn = e.target instanceof Element ? e.target.closest('button') : null;
      if (!btn) return;
      if (btn.dataset.choice) {
        this.pick = btn.dataset.choice as Beacon;
        this.update();
        return;
      }
      if (btn.hasAttribute('data-send')) {
        if (this.divert(this.pick)) this.close();
        return;
      }
      this.close();
      if (btn.dataset.radio) this.openRadio(btn.dataset.radio === 'H');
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
    const b = this.s.battle!;
    this.pick = (['target', ...orders] as Beacon[]).find((k) => !b.reject(k)) ?? 'grid';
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
    const dir =
      input.consume('ArrowRight') || input.consume('ArrowDown')
        ? 1
        : input.consume('ArrowLeft') || input.consume('ArrowUp')
          ? -1
          : 0;
    const key = orders.find((_, i) => input.consume(String(i + 1)));
    if (dir || key) {
      this.pick = key ?? orders[(orders.indexOf(this.pick) + dir + orders.length) % orders.length];
      this.update();
    }
  }
  private update() {
    const { s, pick } = this,
      b = s.battle!,
      order = b.order;
    const stop = b.reject(pick),
      [name, details] = fieldOrders[pick];
    const price = (k: Beacon) =>
      k === 'pier' || k === 'grid'
        ? s.intercept
          ? 'Intercept'
          : '1 shell'
        : k === 'target'
          ? '2 orders'
          : k === 'radio'
            ? 'Once'
            : 'Free';
    const target =
      pick === 'grid'
        ? b.aims()[0]?.name
        : pick === 'pier'
          ? s.piers[0].broken
            ? 'West bank'
            : 'Alexandra'
          : pick === 'column'
            ? b.concentration === 'west'
              ? 'East flank'
              : 'West flank'
            : undefined;
    const left = Math.ceil(s.left);
    this.panel.innerHTML =
      '<header><div><small>ACT III &nbsp; / &nbsp; ' +
      (order.practice ? 'EXERCISE' : 'NORTHERN COMMAND') +
      '</small><h2>Battle of Ottawa</h2></div><div class="no-time">' +
      Math.floor(left / 60) +
      ':' +
      String(left % 60).padStart(2, '0') +
      '<small>PAUSED</small></div><button aria-label="Resume">×</button></header>' +
      '<div class="no-brief"><span>' +
      b.phase +
      '</span><b>AA ' +
      b.aa +
      '/3</b><b>Timber ' +
      b.traps +
      '/2</b><b>Heavy ' +
      b.broken +
      '/3</b><b>U.S. ' +
      b.survivors.length +
      '</b></div>' +
      '<div class="no-cols"><section><div class="no-plot">' +
      theatre(b, this.d, pick) +
      '</div>' +
      '<div class="no-status"><span style="color:' +
      red +
      '">◆ Canada</span><span style="color:' +
      green +
      '">▲ U.S. · ' +
      b.concentration +
      '</span><span style="color:' +
      gold +
      '">● Dozer</span></div></section>' +
      '<section class="no-orders"><div class="no-status"><small>FIELD ORDERS</small><b>' +
      s.charges +
      ' shells &nbsp; ' +
      order.charges +
      ' orders</b></div><div class="no-choices">' +
      orders
        .map(
          (k, i) =>
            '<button data-choice="' +
            k +
            '" aria-pressed="' +
            (k === pick) +
            '"><small>' +
            (i + 1) +
            ' &nbsp; ' +
            (b.reject(k) ? '—' : price(k)) +
            '</small>' +
            fieldOrders[k][0] +
            '</button>'
        )
        .join('') +
      '</div>' +
      '<div class="no-target"><small>' +
      name +
      (target ? ' &nbsp; / &nbsp; ' + target : '') +
      '</small><p>' +
      details +
      '</p></div>' +
      '<button data-send ' +
      (stop ? 'disabled' : '') +
      '>' +
      (stop || name + ' &nbsp; ↗') +
      '</button></section></div>' +
      '<footer><div><small>' +
      (b.preserved ? 'Tower safe' : 'Tower damaged') +
      ' &nbsp; / &nbsp; ' +
      (b.isolated ? 'Reserves cut' : b.reinforcements + ' reserves arrived') +
      '</small><div>' +
      b.hint +
      '</div></div>' +
      '<button data-radio="C">C · Works</button><button data-radio="H">H · Herds</button></footer>';
    this.panel
      .querySelector<HTMLButtonElement>(stop ? '[aria-pressed="true"]' : '[data-send]')!
      .focus({ preventScroll: true });
  }
  draw(visible: boolean) {
    this.shell.hidden = !visible;
    if (!visible) {
      if (this.open) this.close();
      return;
    }
    const { s, call } = this,
      b = s.battle!,
      e = s.end;
    this.shell.classList.toggle('sb-film', !!e);
    call.hidden = !!e;
    const wave = b.arrival > 0 && b.arrival < 4.8;
    this.shell.classList.toggle('no-storm', wave || b.salvo > 0 || !!e);
    const t = e?.time ?? 0;
    const film = e
      ? e.won
        ? t < 1.55
          ? ['01  /  PARLIAMENT HILL', 'Final volley', 'The Hill has fallen']
          : t < 3.75
            ? ['02  /  THE BUNKER', 'Under concrete', 'Cab sealed  ·  No damage']
            : t < 5.15
              ? ['03  /  AIR SALVAGE', 'Timberwing VIII', 'Eight engines  ·  One hook']
              : t < 7.35
                ? ['04  /  OTTAWA RIVER', 'Northbound', 'Cab secured  ·  Clearing the Hill']
                : t < 9.8
                  ? ['PUBLIC WORKS   /   ACT III', 'Permit Denied', 'Columbia Cloudworks LLC']
                  : [
                      'FIELD CREW   /   ' + b.medals + ' OF 3 MEDALS',
                      'Commander-in-Chief',
                      'You and ' + b.survivors.length + ' surviving vehicles  ·  ' + b.order.orders + ' orders',
                    ]
        : ['AIRSPACE CLOSED', 'Ottawa holds', 'Canadian reserves on the Hill']
      : wave
        ? [
            'SOUTH WELLINGTON   /   AIRSPACE OPEN',
            'U.S. relief',
            'Abrams  ·  Marines' + (b.order.rank >= 2 ? '  ·  A-10' : ''),
          ]
        : b.salvo > 0
          ? ['COMMANDER-IN-CHIEF', 'All wings', 'Two strafing runs  ·  One heavy drop']
          : null;
    const title = film?.[1] ?? '';
    if (title !== this.last) {
      this.last = title;
      this.caption.hidden = !film;
      this.caption.classList.toggle('no-landing', !e);
      this.caption.innerHTML = film
        ? '<small>' + film[0] + '</small><strong>' + title + '</strong><span>' + film[2] + '</span>'
        : '';
    }
    if (e) return;
    const r = s.warning;
    const hint = r
      ? 'Return fire  ·  ' + Math.max(0, r.duration - r.age).toFixed(1) + 's'
      : b.cleared
        ? 'Bunker open'
        : b.arrival
          ? b.survivors.length + ' allies  /  ' + b.broken + ' of 3 heavy'
          : 'AA ' + b.aa + '/3   ·   Timber ' + b.traps + '/2';
    const line = b.cleared
      ? 'Hold blade inside green ring'
      : b.arrival
        ? 'Direct armor' + (b.order.rank === 5 && !b.waves ? '  ·  All wings' : '')
        : 'Cut crossings  ·  Open locks';
    if (this.prev !== hint + line + b.phase) {
      this.prev = hint + line + b.phase;
      call.querySelector('span')!.textContent = 'Ottawa  /  ' + b.phase;
      call.querySelector('b')!.textContent = hint;
      call.querySelector('em')!.textContent = line;
      call.classList.toggle('sb-hot', !!r);
      call.classList.toggle('sb-good', b.cleared);
    }
    call.querySelector('i')!.style.transform = 'scaleX(' + Math.max(0, Math.min(1, s.left / s.limit)) + ')';
  }
}
