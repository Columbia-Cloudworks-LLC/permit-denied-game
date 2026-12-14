import type { Graphics } from 'pixi.js';
import type { HomeYardLayout } from '../world/town';

// The lazy Home Yard registers its display geometry once per layout.
export const yardDisplays = new WeakMap<HomeYardLayout, { key: string; depth: number; visible?(): boolean; version?: number; run(g: Graphics): void }[]>();
