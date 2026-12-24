import type { Graphics } from 'pixi.js';
import type { Prop } from '../structure/types';
import { drawOrientedIsoBox, headingOffset, PAL } from './drawIso';

// The prop catalogue is available at startup. Keep it independent of
// the playable dozer, its attachments and the airlift painter.
const CAR_BODY = [0x3d5c8a, 0x7a3a32, 0xc4bba4, 0x3a5a38] as const;
const CAR_DARK = [0x243850, 0x4a221c, 0x8a8270, 0x243824] as const;
const CAR_TOP = [0x4a74a4, 0x9a4a42, 0xd8d0b8, 0x4a7848] as const;

export function drawCar(g: Graphics, p: Prop): void {
  const cx = p.x + p.w * 0.5;
  const cy = p.y + p.d * 0.5;
  const h = p.heading;
  const len = Math.max(p.w, p.d);
  const wid = Math.min(p.w, p.d);
  const idx = Math.abs(p.id) % CAR_BODY.length;
  const body = CAR_BODY[idx]!;
  const dark = CAR_DARK[idx]!;
  const top = CAR_TOP[idx]!;

  for (const along of [-len * 0.32, len * 0.3]) {
    for (const across of [-wid * 0.42, wid * 0.42]) {
      const w = headingOffset(cx, cy, h, along, across);
      drawOrientedIsoBox(g, w.x, w.y, h, 0.32, 0.16, 0.0, 0.22, 0x1a1a1c, 0x0c0c0e, 0x2a2a2e, 1);
    }
  }

  const hull = headingOffset(cx, cy, h, -0.02, 0);
  drawOrientedIsoBox(g, hull.x, hull.y, h, len * 0.92, wid * 0.78, 0.16, 0.28, top, dark, body, 1);
  const hood = headingOffset(cx, cy, h, len * 0.28, 0);
  drawOrientedIsoBox(g, hood.x, hood.y, h, len * 0.28, wid * 0.7, 0.4, 0.1, top, dark, body, 1);
  const cabin = headingOffset(cx, cy, h, -0.06, 0);
  drawOrientedIsoBox(g, cabin.x, cabin.y, h, len * 0.42, wid * 0.68, 0.42, 0.38, PAL.cabGlass, 0x1a2830, 0x3a5060, 1);
  const roof = headingOffset(cx, cy, h, -0.08, 0);
  drawOrientedIsoBox(g, roof.x, roof.y, h, len * 0.36, wid * 0.62, 0.78, 0.08, dark, 0x141820, body, 1);
  const bumper = headingOffset(cx, cy, h, len * 0.46, 0);
  drawOrientedIsoBox(g, bumper.x, bumper.y, h, 0.1, wid * 0.72, 0.18, 0.16, PAL.blade, 0x3a3c40, 0x8a9094, 1);
}
