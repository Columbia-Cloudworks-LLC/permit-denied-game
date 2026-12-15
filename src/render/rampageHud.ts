import { CLEAR_BONUS, type Rampage } from '../game/rampage';
import type { Encore } from '../fx/encore';
import type { Survival } from '../sim/survival';
import { clockValue } from './instrumentValues';
import './rampage.css';

export type RampageState = {
  survival?: Survival;
  show?: Encore;
  rampage?: Rampage;
  cashHold?: number;
  secured?: number;
  canContinue?: boolean;
};

const money = (value: number) => '$' + value.toLocaleString('en-US');
const row = (id: string) =>
  `<label>${id}<span role="meter" aria-label="${id}" aria-valuemin="0"><i></i></span><output></output></label>`;

export class RampageHud {
  private readonly gauges: HTMLElement;
  private readonly status: HTMLElement;
  private readonly out: HTMLButtonElement;
  private readonly scene: HTMLElement;
  private readonly skip: HTMLButtonElement;
  private readonly stamp: HTMLElement;
  private readonly cue: HTMLElement;

  constructor(root: HTMLElement, actions: { skip(): void; cash(): void }) {
    root.insertAdjacentHTML(
      'beforeend',
      `
      <section class="condition" hidden>${row('Armor')}${row('Engine')}<small></small></section>
      <button type="button" id="cash-out" hidden></button>
      <div class="encore" hidden>
        <strong role="status" hidden></strong><span hidden></span>
        <button type="button" hidden>Skip ▸</button>
      </div>`
    );
    this.gauges = root.querySelector('.condition')!;
    this.status = this.gauges.querySelector('small')!;
    this.out = root.querySelector('#cash-out')!;
    this.out.onclick = actions.cash;
    this.scene = root.querySelector('.encore')!;
    this.skip = this.scene.querySelector('button')!;
    this.skip.onclick = actions.skip;
    this.stamp = this.scene.querySelector('strong')!;
    this.cue = this.scene.querySelector('span')!;
  }

  update(s: RampageState, playing: boolean) {
    const { survival: rig, show, rampage: run } = s;
    this.scene.hidden = !show;
    this.gauges.hidden = !playing || !rig;
    this.out.hidden = !playing || !run;
    if (show) {
      this.skip.hidden = !show.skippable;
      this.stamp.hidden = !show.stamp;
      this.cue.hidden = show.reduced || show.age < 1.5 || show.age > 4.5 || show.show !== 'Controlled Demolition';
      if (!this.cue.hidden) this.cue.textContent = String(Math.ceil(4.5 - show.age));
      if (show.stamp) {
        const text = show.failure ? 'ENGINE COOKED' : show.show === 'Full Clear' ? 'FULL CLEAR' : 'PERMIT DENIED';
        if (this.stamp.textContent !== text) this.stamp.textContent = text;
      }
    }
    if (!playing) return;
    if (run) {
      const progress = Math.min(100, Math.round((s.cashHold ?? 0) * 125));
      const text = `Cash out · ${money(run.gross)}`;
      if (this.out.textContent !== text) this.out.textContent = text;
      this.out.style.setProperty('--hold', progress + '%');
    }
    if (!rig) return;
    this.meter(0, rig.armor, rig.maxArmor);
    this.meter(1, rig.engine, rig.maxEngine);
    const delivery = rig.drones.reduce((n, d) => n + d.cargo, 0);
    const status = rig.repair
      ? '+' + rig.restored + ' armor'
      : delivery
        ? '+' + delivery + ' aboard'
        : rig.drones.some((d) => d.target)
          ? 'Collecting'
          : rig.armor < rig.maxArmor
            ? 'Find scrap'
            : 'Orbiting';
    const line = 'SCRAP' + (rig.drones.length > 1 ? ' ×' + rig.drones.length : '') + ' · ' + status;
    if (this.status.textContent !== line) this.status.textContent = line;
    this.gauges.classList.toggle('hit', rig.hit > 0);
    this.gauges.classList.toggle('weld', rig.repair > 0);
  }

  private meter(i: number, value: number, max: number) {
    const label = this.gauges.children[i],
      meter = label.children[0];
    if (meter.getAttribute('aria-valuenow') === String(value) && meter.getAttribute('aria-valuemax') === String(max))
      return;
    meter.setAttribute('aria-valuenow', String(value));
    meter.setAttribute('aria-valuemax', String(max));
    (meter.firstElementChild as HTMLElement).style.width = (value / max) * 100 + '%';
    label.lastElementChild!.textContent = String(value);
    label.classList.toggle('critical', value <= max * 0.25);
  }
}

export function ledger(s: RampageState) {
  const r = s.rampage,
    pay = s.secured;
  if (!r)
    return s.canContinue
      ? `<div class="overtime-offer"><b>${pay === undefined ? 'Practice' : money(pay) + ' secured'}</b>
    <span>Overtime starts at 1.25×. Cash out anytime. Engine failure costs ${50 - 3 * (s.survival?.kit.recovery ?? 0)}% of extra cash.</span>
    <span>Face a building at least three stories tall before cashing out for a rooftop bonus.</span></div>`
      : '';
  const loss = r.gross - r.payout;
  const headline =
    r.outcome === 'cooked'
      ? 'Warranty expires seconds before engine'
      : r.outcome === 'clear'
        ? 'City rezoned as one very large parking lot'
        : 'Local operator calls it a day after ' + money(r.gross) + ' in extra work';
  return `<div class="overtime-ledger">
    <em>${headline}</em>
    <span>Contract secured<b>${pay === undefined ? 'Practice' : money(pay)}</b></span>
    ${r.rooftop ? '<span>Rooftop bonus<b>+' + money(r.rooftop) + '</b></span>' : ''}
    <span>Overtime · ${clockValue(r.seconds, true).display} · ${r.rate}×<b>${money(r.gross - r.rooftop)}</b></span>
    ${r.outcome === 'clear' ? '<span>Full clear bonus<b>+' + money(CLEAR_BONUS) + '</b></span>' : ''}
    ${loss > 0 ? '<span>Recovery costs<b>−' + money(loss) + '</b></span>' : ''}
    <span>Total banked<b>${money(pay === undefined ? 0 : pay + r.payout)}</b></span>
  </div>`;
}
