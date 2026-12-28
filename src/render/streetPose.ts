import type { FaceGraphics } from './solidFace';
import { daylight } from './lighting';

export type Point = [number, number];
const tau = Math.PI * 2;

// Project forward, lateral and vertical offsets from the feet. Draw limbs
// on the far side first and swing each hoof through its own contact cycle.
export function pose(g: FaceGraphics, angle: number, k: number) {
  // A whole front rank of shamblers can be in view at once. Send their
  // rounded primitives directly to the street mesh when it is available.
  const mesh = g.overviewFaces;
  const c = Math.cos(angle + Math.PI / 4),
    s = Math.sin(angle + Math.PI / 4);
  function point(f: number, l: number, z: number): Point {
    return [(c * f - s * l) * k, ((s * f + c * l) * 0.5 - z) * k];
  }
  function oval(p: Point, rx: number, ry: number, color: number, alpha = 1) {
    if (mesh) return mesh.ellipse(p[0], p[1], rx * k, ry * k, color, alpha);
    g.ellipse(p[0], p[1], rx * k, ry * k).fill({ color, alpha });
  }
  function line(a: Point, b: Point, width: number, color: number) {
    if (mesh) return mesh.segment(a[0], a[1], b[0], b[1], width * k, color, 1, true);
    g.moveTo(...a)
      .lineTo(...b)
      .stroke({ width: width * k, color, cap: 'round' });
  }
  function poly(color: number, ...points: Point[]) {
    if (mesh) return mesh.polygon(points.flat(), color, 1);
    g.poly(points.flat()).fill(color);
  }
  function shadow(length: number, width: number, height: number) {
    const edge: number[] = [];
    for (let i = 0; i < 16; i++) {
      const t = (i * tau) / 16;
      edge.push(...point(length * Math.cos(t), width * Math.sin(t), 0));
    }
    if (mesh) mesh.polygon(edge, 0x1e1b28, 0.28);
    else g.poly(edge).fill({ color: 0x1e1b28, alpha: 0.28 });
    const sun = daylight();
    if (sun.direct <= 0.28) return;
    const x = (sun.dx - sun.dy) * height * k * 1.4,
      y = (sun.dx + sun.dy) * height * k * 0.7;
    const a = point(-length * 0.73, 0, 0),
      b = point(length * 0.86, 0, 0);
    if (mesh) {
      const w = Math.min(4, width * 0.92) * k, opacity = sun.opacity * 0.58;
      mesh.segment(a[0], a[1], a[0] + x, a[1] + y, w, sun.shade, opacity, true);
      mesh.segment(a[0] + x, a[1] + y, b[0] + x, b[1] + y, w, sun.shade, opacity, false);
      mesh.segment(b[0] + x, b[1] + y, b[0], b[1], w, sun.shade, opacity, true);
      return;
    }
    g.moveTo(...a)
      .lineTo(a[0] + x, a[1] + y)
      .lineTo(b[0] + x, b[1] + y)
      .lineTo(...b)
      .stroke({
        width: Math.min(4, width * 0.92) * k,
        color: sun.shade,
        alpha: sun.opacity * 0.58,
        cap: 'round',
        join: 'round',
      });
  }
  return { c, s, k, point, oval, line, poly, shadow, near: c >= 0 ? 1 : -1 };
}
export type Pose = ReturnType<typeof pose>;
