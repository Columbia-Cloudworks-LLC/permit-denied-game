// Geometry for designs whose live instances are animated, clipped to a window,
// or built into a larger structure. Their gallery copies stand on a level pad.
import { type Model, type Point, sides } from '../render/scenery/model';
import { helicopter, spotterRotors } from '../render/scenery/air';
import { landmarkTop, officeWall, trailerPaint, linerPaint, officeSign } from '../render/scenery/landmarks';
import { labelPixels } from '../render/facadeDetails';
import { mooseGeometry, porthole } from '../render/spruceMoose';
import { quadGeometry } from '../render/quadcopter';

export function spotter(m: Model) {
  helicopter(m);
  spotterRotors(
    -0.18,
    (color, v) => m.sheet(color, ...v),
    () => {},
  );
}
export function drone(m: Model, style: number) {
  quadGeometry((v, c) => m.face(c, v), style === 0);
}

export function moose(m: Model) {
  const pt = ([x, y, z]: Point): Point => [-y, x, z];
  mooseGeometry(
    (c, ps, alpha = 1) => {
      if (alpha > 0.32) m.sheet(c, ...ps.map(pt));
    },
    (c, w, ...ps) => m.line(ps.map(pt), Math.max(0.014, w / 52), c, 4),
    (y) => {
      for (const s of sides)
        for (const [r, c] of [
          [0.259, porthole.frame],
          [0.158, porthole.glass],
        ])
          m.rod(
            [-y, s * porthole.x, porthole.z],
            [-y, s * (porthole.x + (r > 0.2 ? 0.028 : 0.05)), porthole.z],
            r,
            c,
            10,
          );
    },
  );
}

export function landmark(m: Model, liner: boolean) {
  const w = liner ? 12 : 5,
    d = liner ? 5 : 3,
    z = liner ? 0 : 2.31;
  const top = ([x, y, h]: number[]): Point => [x - w / 2, y - d / 2, z + h];
  landmarkTop(
    liner ? 'liner' : 'trailer',
    w,
    d,
    (x, y, a, b, h, r, c) => m.box(x + a / 2 - w / 2, y + b / 2 - d / 2, z + h, a, b, r, c),
    (c, ...pts) => m.sheet(c, ...pts.map(top)),
    true,
  );
  if (liner) return;
  m.box(0, 0, 0.31, w - 0.043, d - 0.043, 2, trailerPaint);
  for (const s of sides)
    for (const side of [true, false]) {
      const wide = side ? w : d;
      const pt = (u: number, h: number, out = 0.045): Point =>
        side ? [s * (u - wide / 2), s * (d / 2 + out), h] : [s * (w / 2 + out), s * (u - wide / 2), h];
      const rect = (u: number, h: number, a: number, b: number, c: number, o = 0.045) =>
        m.sheet(c, pt(u, h, o), pt(u + a, h, o), pt(u + a, h + b, o), pt(u, h + b, o));
      officeWall(
        {
          rect,
          poly: (coords, c, o) => m.sheet(c, ...coords.map(([u, h]) => pt(u, h, o))),
          box: (u, o, h, a, b, r, c) => {
            const [x, y] = pt(u + a / 2, h, o + b / 2);
            m.box(x, y, h, side ? a : b, side ? b : a, r, c);
          },
        },
        wide,
        side || s > 0,
        side,
        () => {
          const { width, text, z, height, x, offset } = officeSign;
          labelPixels(width, text, z, height, 1, (u, y, k) => rect(u + x, y, k, k, linerPaint, offset));
        },
      );
    }
}
