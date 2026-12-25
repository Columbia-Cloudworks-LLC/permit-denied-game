import type { Graphics } from 'pixi.js';
import { SPLINTER_LIFETIME, type WallHit } from '../fx/wallHits';
import { FLOOR_Z } from '../game/constants';
import { cellPresent, cellWorldBox } from '../structure/types';
import { worldToScreen } from '../world/iso';

const ink = 0x211e1b;

function point({building: b, cell: c}: WallHit) {
  const box = cellWorldBox(b, c);
  return worldToScreen(box.x + box.w / 2, box.y + box.d / 2, b.elev + c.floor * FLOOR_Z + .78);
}

/** A few short, outlined splinters at each impact. These are screen cues
 * like the dozer locator, painted after the foreground roof and vehicle. */
function splinters(g: Graphics, h: WallHit, zoom: number) {
  const t = h.pulse / SPLINTER_LIFETIME;
  if (t >= 1) return;
  const {x,y} = point(h);
  const a = Math.min(1, (1 - t) * 2), scale = 1 / zoom;
  const steel = h.cell.material === 'metal';
  const color = steel ? 0xffed9e : h.cell.material === 'wood' ? 0xffcd7a : 0xffefcf;
  const broken = !cellPresent(h.cell);
  for (let j = 0; j < (broken ? 7 : 4); j++) {
    const angle = (j + .3) * Math.PI / (broken ? 6.6 : 3.6) + .09 * ((h.cell.gx + j) % 3);
    const dx = Math.cos(angle) * scale, dy = -Math.sin(angle) * scale;
    const r = 4 + t * ((j % 2 ? 24 : 17) + (broken ? 9 : 0));
    const py = y + t * t * 13 * scale;
    for (const back of [true, false]) {
      const extra = back ? 1 : 0, tail = r - Math.max(1.5, 7 * (1-t)) - extra;
      g.moveTo(x+dx*tail, py+dy*tail).lineTo(x+dx*(r+extra), py+dy*(r+extra))
        .stroke({ width:(back ? 4 : 2) * scale, color:back ? ink : color, alpha:a });
    }
  }
}

export function drawWallHits(g: Graphics, hits: readonly WallHit[], zoom: number) {
  for (const h of hits) splinters(g, h, zoom);
}
