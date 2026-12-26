import type { Graphics } from 'pixi.js';
import { TROPHIES, type Trophy } from '../game/recordBook';
import { depthKey, worldToScreen } from '../world/iso';
import type { HomeYardLayout } from '../world/town';
import { DetailPen } from './facadeDetails';
import { drawCow } from './cow';
import { drawGroundPoly, drawIsoBox } from './drawIso';
import { yardDisplays } from './yardDisplays';

function cabinet(g: Graphics, x: number, y: number) {
  drawIsoBox(g, x - .9, y - .8, 1.8, 1.6, .6, 3.4, 0xffe282, 0x654010, 0xba6b0e);
  for (let i = 0; i < 4; i++) {
    const z = .68 + i * .82, extension = i === 3 ? .42 : 0;
    drawIsoBox(g, x - .82, y + .8, 1.64, .08 + extension, z, .72, 0xfff3bb, 0xeeb32a, 0x906414);
    drawIsoBox(g, x - .37, y + .9 + extension, .74, .05, z + .35, .23, 0xffdb71, 0xfff5c4, 0xd8a83d);
    drawIsoBox(g, x - .28, y + .9 + extension, .56, .13, z + .11, .13, 0xffed9a, 0x714a18, 0x69421c);
  }
  drawIsoBox(g, x - 1, y - .9, 2, 1.8, 4, .14, 0xffe998, 0xffcf4c, 0xbd7411);
  const p = worldToScreen(x + .98, y + .86, 4.14);
  g.poly([p.x, p.y - 10, p.x + 2, p.y - 2, p.x + 10, p.y, p.x + 2, p.y + 2,
    p.x, p.y + 10, p.x - 2, p.y + 2, p.x - 10, p.y, p.x - 2, p.y - 2]).fill(0xfff8d8);
}

function ribbon(g: Graphics, x: number, y: number) {
  drawIsoBox(g, x - .09, y - .09, .18, .18, .6, 2.6, 0xd5a84d, 0x564226, 0x654b2a);
  const p = worldToScreen(x, y, 3.2);
  g.save().translateTransform(p.x, p.y);
  for (const sign of [-1, 1]) {
    g.poly([0, 4, 9 * sign, 6, 16 * sign, 33, 9 * sign, 28, 4 * sign, 34]).fill(0x214d9b);
  }
  for (let i = 0; i < 14; i++) g.circle(Math.sin(i * .449) * 14, Math.cos(i * .449) * 14, 5).fill(0x245cbe);
  g.circle(0, 0, 12).fill(0xffd665).circle(0, 0, 9).fill(0x173f93);
  g.moveTo(-3, -2).lineTo(0, -5).lineTo(0, 5).moveTo(-4, 5).lineTo(4, 5).stroke({ width: 3, color: 0xffe696 });
  g.restore();
}

/** Rotate in the last three deliveries. Villa Porvenir binds these replicas to breakable plinths. */
export function installSouvenirs(home: HomeYardLayout, owned: Trophy[]): void {
  const items = owned.slice(-3);
  if (!items.length) return;
  const x0 = home.trophy.x + home.trophy.w + 2.5, y = home.trophy.y - 4;
  yardDisplays.set(home, items.map((item, i) => {
    const x = x0 + i * 4.5;
    home.pads.push({ x: x - 1.95, y: y + 1.6, w: 3.9, d: 1.4, color: 0x8e632d, label: TROPHIES[item].toUpperCase() });
    return {
      key: 'souvenir:' + item, depth: depthKey(x, y, 0),
      run(g) {
        drawGroundPoly(g, x - 1.25, y - 1, 3.2, 2.5, 0x21190d, .4);
        drawIsoBox(g, x - 1.4, y - 1.1, 2.8, 2.2, .03, .45, 0x605f56, 0x333d3a, 0x222825);
        drawIsoBox(g, x - 1.45, y - 1.15, 2.9, 2.3, .48, .12, 0xc89d58, 0xaa782b, 0x755314);
        if (item === 'street') {
          drawIsoBox(g,x-.06,y-.06,.12,.12,.6,3.4,0xcccac7,0x53616a,0x737e84);
          const sign = new DetailPen(g,(u,v,o=.02)=>({x:x-1.85+u,y:y+.08+o,z:2.62+v}),1,3.7);
          sign.rect(0,0,3.7,1.25,0xfff6e0);
          sign.rect(.06,.06,3.58,1.13,0x105136);
          sign.label('J ST NW',.28,.75,0xffffff,.06,1);
        } else if (item === 'office') cabinet(g, x, y);
        else if (item === 'fair') ribbon(g, x, y);
        else {
          const p = worldToScreen(x, y, .6);
          drawCow(g, p.x, p.y, .39);
        }
      },
    };
  }));
}
