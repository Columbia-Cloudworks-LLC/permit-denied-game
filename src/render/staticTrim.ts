import type { Building } from '../structure/types';

type Painter = NonNullable<Building['placeWall'] | Building['placeRoof']>;
const fixed = new WeakSet<Painter>();

// Explicit opt-in for upper-storey details determined by layout, facing,
// snow and light alone. Animated or damage-sensitive callbacks stay live.
export function staticTrim<T extends Painter>(paint: T): T {
  fixed.add(paint);
  return paint;
}

export function hasStaticTrim(b: Building): boolean {
  return (!b.placeWall || fixed.has(b.placeWall)) && (!b.placeRoof || fixed.has(b.placeRoof));
}
