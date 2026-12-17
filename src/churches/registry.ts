import type { Building } from '../structure/types';
import type { Graphics } from 'pixi.js';

type ChurchCommand = { key: string; depth: number; alpha: number; run: (g: Graphics) => void };
export const churchArt = new Map<string, (b: Building, alpha: number) => ChurchCommand[]>();

// Effective height above the back corner of the projected footprint.
// A tall tower on the street side needs less headroom than one at the rear.
export const churchHeadroom = new Map<string, () => number>();

// Populated by the play and capture entry points. Keep the package compiler
// and church data out of the initial town chunk.
type Catalog = typeof import('./catalog');
export let churchCatalog: Pick<Catalog, 'churches' | 'churchBuildings'> | undefined;
export function installChurchCatalog(catalog: NonNullable<typeof churchCatalog>) {
  churchCatalog = catalog;
}
