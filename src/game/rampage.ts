import type { ArcadeRun } from './arcade';
import { price } from './career';

export type Checkout = 'cash' | 'cooked' | 'clear';
export const CLEAR_BONUS = price(50000);
export function overtimeRate(seconds: number) {
  return seconds >= 300
    ? 5
    : seconds >= 180
      ? 3
      : seconds >= 120
        ? 2.5
        : seconds >= 60
          ? 2
          : seconds >= 30
            ? 1.5
            : 1.25;
}

/** The contract is already in the wallet. Keep the overtime ledger entirely separate. */
export class Rampage {
  ticks = 0;
  gross = 0;
  rooftop = 0;
  payout = 0;
  outcome?: Checkout;
  constructor(
    readonly cells: number,
    readonly wrecks: number,
    readonly insurance: number,
    public remaining: number
  ) {}
  get seconds() {
    return this.ticks / 60;
  }
  get rate() {
    return overtimeRate(this.seconds);
  }
  get keep() {
    return 50 + 3 * this.insurance;
  }

  cleared(site?: ArcadeRun) {
    if (!site?.properties.length) return false;
    this.remaining = site.remaining;
    return this.remaining === 0;
  }

  close(outcome: Checkout, site?: ArcadeRun) {
    if (this.outcome) return false;
    // Recovery can flatten the last property while the simulation clock is stopped.
    if (outcome === 'cash' && this.cleared(site)) outcome = 'clear';
    this.outcome = outcome;
    this.payout =
      outcome === 'cooked'
        ? Math.floor((this.gross * this.keep) / 100)
        : this.gross + (outcome === 'clear' ? CLEAR_BONUS : 0);
    return true;
  }
}
