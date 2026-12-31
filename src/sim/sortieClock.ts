import { SIM_DT } from '../game/constants';

/** A single 60 Hz world tick can arrive as several high-speed collision sweeps.
 * Keep the fraction here so every integer launch, impact and release cue runs once. */
export class SortieClock {
  private fraction = 0;

  advance(dt: number): number {
    const elapsed = this.fraction + dt / SIM_DT;
    // Six slices of a tick can sum to just below one in floating point.
    const ticks = Math.floor(elapsed + 1e-9);
    this.fraction = Math.max(0, elapsed - ticks);
    return ticks;
  }
}
