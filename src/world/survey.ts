import { clamp } from '../game/math';
import type { EdgeBounds } from './edgeRoads';

type Point = { x: number; y: number };

export function distanceInside(b: EdgeBounds, p: Point): number {
  return Math.min(p.x - b.minX, b.maxX - p.x, p.y - b.minY, b.maxY - p.y);
}

/** Constrain a centre and its swept radius to the physical survey. */
export function keepInside(b: EdgeBounds, p: Point, radius = 0): void {
  p.x = clamp(p.x, b.minX + radius, b.maxX - radius);
  p.y = clamp(p.y, b.minY + radius, b.maxY - radius);
}
