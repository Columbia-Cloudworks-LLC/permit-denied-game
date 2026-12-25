import type { Box, Point } from '../../maps/document';
import { screenToWorld, worldToScreen, type ScreenAabb } from '../../world/iso';

export const WIDTH = 576,
  HEIGHT = 324;
export function fitView(box: ScreenAabb) {
  const zoom = Math.min((WIDTH - 28) / (box.maxX - box.minX), (HEIGHT - 18) / (box.maxY - box.minY));
  return { zoom, camX: (zoom * (box.minX + box.maxX)) / 2, camY: (zoom * (box.minY + box.maxY)) / 2 };
}
export type View = ReturnType<typeof fitView>;
export function project(view: View, x: number, y: number, z = 0) {
  const p = worldToScreen(x, y, z);
  return { x: WIDTH / 2 - view.camX + p.x * view.zoom, y: HEIGHT / 2 - view.camY + p.y * view.zoom };
}
export function unproject(view: View, p: Point) {
  return screenToWorld((p.x - WIDTH / 2 + view.camX) / view.zoom, (p.y - HEIGHT / 2 + view.camY) / view.zoom);
}
export function outline(view: View, b: Box, z = 0) {
  const path = new Path2D();
  for (const [x, y] of [
    [b.x, b.y],
    [b.x + b.w, b.y],
    [b.x + b.w, b.y + b.d],
    [b.x, b.y + b.d],
  ]) {
    const p = project(view, x, y, z);
    path.lineTo(p.x, p.y);
  }
  path.closePath();
  return path;
}
export function sheet(cls: string) {
  const canvas = document.createElement('canvas');
  canvas.className = cls;
  canvas.width = WIDTH * 2;
  canvas.height = HEIGHT * 2;
  const ctx = canvas.getContext('2d')!;
  ctx.scale(2, 2);
  ctx.lineJoin = 'round';
  return { canvas, ctx };
}
