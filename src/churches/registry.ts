import type { Building } from '../structure/types';
import type { Graphics } from 'pixi.js';

type ChurchCommand = { key: string; depth: number; alpha: number; run: (g: Graphics) => void };
export const churchArt = new Map<string, (b: Building, alpha: number) => ChurchCommand[]>();

// Effective height above the back corner of the projected footprint.
// A tall tower on the street side needs less headroom than one at the rear.
export const churchHeadroom = new Map<string, () => number>();
