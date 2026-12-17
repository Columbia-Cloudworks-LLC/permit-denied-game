import { orientedRect, pointBounds } from "../game/math";
import type { SurfaceGrid } from "./terrain";

type Point = { x: number; y: number };
type Rect = Point & { w: number; d: number };
export type Footprint = Rect | readonly Point[];

/** Clip a simple parcel (possibly concave) to a cell. Opposite connecting
 * edges between disconnected pieces cancel in the signed area sum. */
export function occupies(shape: Footprint, cell: Rect) {
  if ("w" in shape)
    return (
      shape.x < cell.x + cell.w &&
      shape.y < cell.y + cell.d &&
      shape.x + shape.w > cell.x &&
      shape.y + shape.d > cell.y &&
      shape.w > 0 &&
      shape.d > 0
    );
  let ring = shape;
  for (const axis of ["x", "y"] as const)
    for (const sign of [1, -1]) {
      const edge = cell[axis] + (sign > 0 ? 0 : axis === "x" ? cell.w : cell.d);
      const next: Point[] = [];
      let a = ring[ring.length - 1]!;
      for (const b of ring) {
        const inside = (b[axis] - edge) * sign >= 0;
        if (inside !== (a[axis] - edge) * sign >= 0) {
          const t = (edge - a[axis]) / (b[axis] - a[axis]);
          next.push({ x: a.x + t * (b.x - a.x), y: a.y + t * (b.y - a.y) });
        }
        if (inside) next.push(b);
        a = b;
      }
      if (next.length < 3) return false;
      ring = next;
    }
  const o = ring[0]!;
  let area = 0;
  for (let i = 2; i < ring.length; i++) {
    const a = ring[i - 1]!,
      b = ring[i]!;
    area += (a.x - o.x) * (b.y - o.y) - (a.y - o.y) * (b.x - o.x);
  }
  return Math.abs(area) > 1e-14;
}

/** The surface lattice is the spatial index. Only clip candidate material. */
export function firstCell(grid: SurfaceGrid, shape: Footprint, material: number) {
  const bounds =
    "w" in shape
      ? { minX: shape.x, minY: shape.y, maxX: shape.x + shape.w, maxY: shape.y + shape.d }
      : pointBounds(shape);
  const { ox, oy, cell, rows, cols } = grid;
  for (let j = Math.max(0, Math.floor((bounds.minY - oy) / cell)); j < rows && oy + j * cell < bounds.maxY; j++) {
    for (
      let i = Math.max(0, Math.floor((bounds.minX - ox) / cell));
      i < cols && ox + i * cell < bounds.maxX;
      i++
    ) {
      if (grid.surface[j * cols + i] !== material) continue;
      const box = { x: ox + i * cell, y: oy + j * cell, w: cell, d: cell };
      if (occupies(shape, box)) return box;
    }
  }
}

/** Pavement and shoulders, including the round caps used by roadSurfaceAt. */
export function wetEdge(grid: SurfaceGrid, a: Point, b: Point, radius: number, water: number) {
  const ribbon = orientedRect(
    (a.x + b.x) / 2,
    (a.y + b.y) / 2,
    Math.atan2(b.y - a.y, b.x - a.x),
    Math.hypot(b.x - a.x, b.y - a.y),
    radius * 2,
  );
  const hit = firstCell(grid, ribbon, water);
  if (hit) return hit;
  for (const p of [a, b]) {
    const { ox, oy, cell, cols, rows } = grid;
    for (
      let j = Math.max(0, Math.floor((p.y - radius - oy) / cell));
      j < rows && oy + j * cell < p.y + radius;
      j++
    )
      for (
        let i = Math.max(0, Math.floor((p.x - radius - ox) / cell));
        i < cols && ox + i * cell < p.x + radius;
        i++
      ) {
        if (grid.surface[j * cols + i] !== water) continue;
        const x = ox + i * cell,
          y = oy + j * cell;
        if (Math.hypot(Math.max(x - p.x, 0, p.x - x - cell), Math.max(y - p.y, 0, p.y - y - cell)) < radius)
          return { x, y };
      }
  }
}
