import type { Bird } from '../structure/types';

/**
 * Bats of a bridge colony. They are garnish, like the birds a falling tree puts up: the
 * simulation only says where each one left the deck and its number in the colony. That number
 * spreads the swarm, so the same bridge always throws the same cloud.
 */
export const BAT = { life: 5.5, climb: 1.5, drift: 3.4, weave: 2.6 } as const;

/** A share in 0..1 from an animal's number: a cheap hash, no shared random stream. */
const share = (n: number, salt: number): number => {
  const v = Math.sin(n * 12.9898 + salt * 78.233) * 43758.5453;
  return v - Math.floor(v);
};

/** Bat number `n` leaving the deck at (`x`, `y`): out from under it low, then up and away east in a ragged column. */
export function batFromFlush(x: number, y: number, n: number): Bird {
  const fan = (share(n, 1) - 0.5) * 2.2;
  return {
    x, y, z: 0.3 + share(n, 2) * 0.5,
    vx: BAT.drift * (0.7 + share(n, 3) * 0.6),
    vy: -BAT.drift * 0.45 + fan,
    vz: BAT.climb * (0.6 + share(n, 4) * 0.9),
    // The colony streams out over a second or so, not all at once.
    life: BAT.life + share(n, 5) * 1.6,
    bat: true,
  };
}

/** One step of a bat's flight after its position has moved: it jinks side to side and keeps a steady climb. */
export function weaveBat(bat: Bird, dt: number): void {
  const phase = bat.life * 7 + bat.x * 0.9;
  bat.vx += Math.cos(phase) * BAT.weave * dt;
  bat.vy += Math.sin(phase * 1.3) * BAT.weave * dt;
  bat.vz += (BAT.climb - bat.vz) * Math.min(1, dt * 1.5);
}
