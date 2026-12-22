import type { Graphics } from 'pixi.js';
import type { DecorPiece } from '../../render/cityDecor';
import { drawIsoBox, drawWorldPoly } from '../../render/drawIso';
import { depthKey } from '../iso';
import type { Town } from '../town';

// A pair of pointed arches over the road. The dressed stone and suspension
// wires fade where the dozer passes under them, leaving the road mesh intact.
function portal(g: Graphics, x: number, alpha: number) {
  const stone = (y: number, z: number, w: number, d: number, h: number, light: boolean) =>
    drawIsoBox(g, x - w / 2, y - d / 2, w, d, z, h, 0xf0dab0,
      light ? 0x9c8064 : 0x886c55, light ? 0xcfb18c : 0xbe9e77, alpha);
  for (const y of [216.7, 220, 223.3]) {
    for (let i = 0; i < 13; i++) stone(y, i * .61, 1.45, .9, .61, i % 3 !== 0);
    for (const direction of [-1, 1]) {
      if ((y < 220 && direction < 0) || (y > 220 && direction > 0)) continue;
      for (let i = 0; i < 6; i++) {
        const d = .1 + i * i * .046;
        stone(y + direction * (.43 + d / 2), 5.17 + i * .46, 1.44, d, .46, i % 2 === 0);
      }
    }
    stone(y, 8.66, 1.69, 1.03, .49, true);
  }
  stone(220, 7.92, 1.52, 7.62, .8, true);
  stone(220, 8.54, 1.68, 7.82, .18, false);
  for (let i = 0; i < 8; i++) stone(216.85 + i * .9, 8.62, 1.38, .48, .23, true);
}

export const brooklynBridge: NonNullable<Town['placeDecor']> = (_, dozer) => {
  const pieces: DecorPiece[] = [];
  const add = (x: number, y: number, w: number, d: number, h: number, run: (g: Graphics) => void) =>
    pieces.push({ x, y, w, d, h, cmd: { depth: depthKey(x + w, y + d, h), run } });
  const opacity = (x: number) => Math.abs(x - dozer.x) < 6 && Math.abs(dozer.y - 220) < 5 ? .28 : 1;
  for (const x of [143, 161]) add(x - 1, 216, 2, 8, 10, g => portal(g, x, opacity(x)));
  for (const y of [217.25, 222.75]) {
    for (let i = 0; i < 3; i++) {
      const x = 125 + 18 * i;
      const left = i === 0 ? .35 : 1, right = i === 2 ? .35 : 1;
      add(x, y - .1, 18, .2, 9, g => {
        const z = (t: number) => 8.85 * (left * (1 - t) + right * t) - (i === 1 ? 18 : 8) * t * (1 - t);
        for (let j = 0; j < 18; j++) {
          const a = z(j / 18), b = z((j + 1) / 18), u = x + j, alpha = opacity(u);
          const line = (p: number, q: number, r: number, s: number, w: number, color: number) =>
            drawWorldPoly(g, [{x:p,y,z:q},{x:r,y,z:s},{x:r+w,y,z:s+w},{x:p+w,y,z:q+w}], color, alpha);
          drawIsoBox(g, u, y-.1, 1, .2, 0, .41, 0xc2b69e, 0x51493e, 0x7d7161, alpha);
          line(u, .4, u, a, .054, 0x554e45);
          line(u, a, u+1, b, .11, 0x403d36);
          if (j % 2 === 0 && i === 1) line(j < 9 ? 143 : 161, 8.23, u, .45, .043, 0x716655);
        }
      });
    }
  }
  return pieces;
};
