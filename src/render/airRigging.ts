import type { Graphics } from 'pixi.js';
import type { Point } from '../game/worksSites';
import { worldToScreen } from '../world/iso';
import { headingOffset } from './drawIso';

const steel = 0x20323a,
  cable = 0xecdfb9,
  brass = 0xffaa35;

/** On payout the hook swings free. Under load both cable ends follow
 * physical attachment points, including the rotation of a stolen car. */
export function sling(
  g: Graphics,
  winch: Point,
  load: Point,
  heading: number,
  z: number,
  halfLength: number,
  halfWidth: number,
  payout = 1,
  clearance = 1.74,
  prepared = 0,
  projectEye?: (x:number,y:number,z:number)=>Point
) {
  const block = worldToScreen(load.x, load.y, z + clearance);
  const slack = Math.sin(payout * Math.PI);
  const hook = {
    x: winch.x + (block.x - winch.x) * payout + slack * 11,
    y: winch.y + (block.y - winch.y) * payout,
  };
  const tension = payout >= 1 ? 1 : prepared;
  if (tension > 0) {
    const eye = worldToScreen(load.x, load.y, z + clearance * tension);
    for (const u of [-1, 1])
      for (const v of [-1, 1]) {
        const corner = headingOffset(load.x, load.y, heading, halfLength * u, halfWidth * v);
        const near = corner.x + corner.y >= load.x + load.y;
        const p = (projectEye ?? worldToScreen)(corner.x, corner.y, z + (near ? 0 : 0.24));
        g.moveTo(p.x, p.y)
          .lineTo(eye.x, eye.y)
          .stroke({ color: steel, width: near ? 3 : 2.2 });
        g.moveTo(p.x, p.y)
          .lineTo(eye.x, eye.y)
          .stroke({ color: near ? brass : cable, width: near ? 1.46 : 0.93 });
        g.circle(p.x, p.y, near ? 2.45 : 1.65).fill(steel);
      }
    // The clevis is visible above the cab before the hook catches it.
    if (payout < 1) g.circle(eye.x, eye.y, 4.42).fill(steel).circle(eye.x, eye.y, 2.76).fill(cable);
  }
  for (const width of [4.2, 1.65])
    g.moveTo(winch.x, winch.y)
      .quadraticCurveTo(
        (winch.x + hook.x) * 0.5 + slack * 12,
        (winch.y + hook.y) * 0.5 + slack * 14,
        hook.x,
        hook.y
      )
      .stroke({ color: width > 2 ? steel : cable, width });
  // Reflective warning bands on the live end of the cable. Sample the
  // actual slack curve instead of sliding them along the straight chord.
  const length = Math.hypot(winch.x - hook.x, winch.y - hook.y);
  if (length > 24)
    for (const d of [8, 13, 18]) {
      const u = d / length;
      const x = hook.x + (winch.x - hook.x) * u + slack * 24 * u * (1 - u);
      const y = hook.y + (winch.y - hook.y) * u + slack * 28 * u * (1 - u);
      g.circle(x, y, 1.97).fill(brass);
    }
  g.circle(hook.x, hook.y, 5.1)
    .fill(steel)
    .circle(hook.x, hook.y, 3.43)
    .fill(brass)
    .circle(hook.x, hook.y, 1.73)
    .fill(steel);
}
