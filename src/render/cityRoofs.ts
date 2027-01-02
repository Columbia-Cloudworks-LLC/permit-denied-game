import { staticTrim } from './staticTrim';
import { rooftopCells } from '../structure/rooftop';
import type { Building } from '../structure/types';
import type { Town } from '../world/town';
import { drawIsoBox, drawWorldPoly } from './drawIso';

type District = 'county' | 'manhattan' | 'loop' | 'sound' | 'strip' | 'basin';

/** Reserve a small empty bay on selected towers. Never move it after a
 * breach or overlap the physical gear. The intact deck owns the relief. */
export function roofScreens(town: Town, district: District) {
  for (const b of town.buildings) {
    const choice = Math.floor(b.x * 7 + b.y * 11);
    if (b.placeRoof || b.cityLandmark || b.commandHq || b.monument || b.floors < (district === 'county' ? 4 : 7) || choice % 4 === 0) continue;
    const tank = (district === 'manhattan' || district === 'basin') && !b.archetypeId.includes('office') && choice % 3 !== 0;
    const width = tank ? 2 : Math.min(4, Math.ceil(b.w / 2));
    const occupied = b.rooftop.filter(r => r.floor === b.floors - 1).flatMap(rooftopCells);
    let best = Infinity;
    for (let i = 0; i <= b.w - width; i++) for (let j = 0; j <= b.d - 2; j++) {
      const cost = Math.abs(i + width / 2 - b.w / 2) + Math.abs(j + 1 - b.d / 2);
      if (cost >= best || occupied.some(p => p.gx >= i && p.gx < i + width && p.gy >= j && p.gy < j + 2)) continue;
      best = cost;
      b.placeRoof = staticTrim(screen(b, district, tank, i, j, width, choice));
    }
  }
}

function screen(b: Building, district: District, tank: boolean, i: number, j: number, width: number,
  choice: number): NonNullable<Building['placeRoof']> {
  const x = b.x + i * b.cellSize + .12, y = b.y + j * b.cellSize + .12;
  const w = b.cellSize * width - .24, d = b.cellSize * 2 - .24;
  return (g, deck, alpha, snow) => {
    if (deck.floor !== b.floors - 1 || deck.gx0 > i || deck.gx1 < i + width - 1 || deck.gy0 > j || deck.gy1 < j + 1) return;
    const box = (u: number, v: number, a: number, c: number, z: number, h: number, top: number, left: number, right: number) =>
      drawIsoBox(g, x+u, y+v, a, c, deck.z+z, h, top, left, right, alpha);
    if (tank) {
      for (const u of [.27, w-.42]) for (const v of [.27, d-.42])
        box(u,v,.15,.15,0,1.07,0xb69c76,0x3f3633,0x62524b);
      box(.16,.16,w-.32,d-.32,1,.13,0x7c604c,0x4a3931,0x674d3a);
      const ring = (n: number, z: number, r=.48) => ({
        x:x+w*(.5+r*Math.cos(n*Math.PI/6)), y:y+d*(.5+r*Math.sin(n*Math.PI/6)), z:deck.z+z,
      });
      for (let n=-1; n<5; n++) {
        const band = (a: number, c: number, tone: number) =>
          drawWorldPoly(g,[ring(n,a),ring(n+1,a),ring(n+1,c),ring(n,c)],tone,alpha);
        band(1.13,3.02,[0x895639,0xbf8956,0xd19c65,0x9b6945,0x794e38,0x603c2c][n+1]);
        for (const t of [1.32,1.59,2.03,2.76]) band(t,t+.055,0x443931);
      }
      for (let n=0; n<12; n++) drawWorldPoly(g,[ring(n,3,.51),ring(n+1,3,.51),ring(0,3.61,0)],
        snow ? 0xe3e7e0 : n<2 ? 0xb6b1a6 : n<6 ? 0x6c7272 : 0x96988b,alpha);
      return;
    }
    const cap = snow ? 0xe3e7e0 : district==='strip' ? 0xe6ba6a : district==='sound' ? 0x70a499 : 0xc2bcb2;
    const h = 1.2 + .48*(choice%3);
    box(0,0,w,d,0,h,cap,0x333a41,0x555f64);
    for (let z=.18; z<h; z+=.36) box(-.04,-.04,w+.08,d+.08,z,.085,cap,0x798184,0xa5aeac);
    box(-.09,-.09,w+.18,d+.18,h,.16,cap,0x8a8b89,cap);
    if (choice%2) box(.27,.23,w*.48,d*.51,h+.16,.53,cap,0x4b535e,0x63686c);
  };
}
