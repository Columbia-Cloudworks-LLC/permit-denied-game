import { facadeDetailSupports, type FacadeDetailDef } from '../structure/facadeDetails';
import { impactWear, type Building } from '../structure/types';
import type { DetailPen } from './facadeDetails';

const split = 0x49382e;
const stone = 0xffe7b4;

/** A spall across the nosing and a few pieces kicked out onto the pavement.
 * The mark belongs to the struck bay. Its host handles fading and detachment. */
function chip(p: DetailPen, x: number, edge: number, z: number, width: number, depth: number) {
  const q = (u: number, v: number) => p.point(x + u * width, z, edge - v * depth);
  p.world([q(-.46,0),q(-.37,.47),q(-.1,.58),q(-.19,.87),q(.02,1),
    q(.13,.56),q(.39,.68),q(.49,0)],split);
  p.world([q(-.46,0),q(-.37,.47),q(-.1,.58),q(-.28,.26)],stone);
  p.rect(x-.46*width,.018,.95*width,z-.018,0x302a27,edge);
  p.box(x-.3*width,edge+.05,.01,.24*width,.16,.09,stone);
  p.box(x+.2*width,edge+.21,.01,.28*width,.14,.06,0xb38862);
  p.box(x+.49*width,edge+.04,.01,.15*width,.085,.05,stone);
}

/** Glazed civic doors and their steps paint over the base wall. The wedge
 * on the tread remains visible when the lintel hides the pane. */
export function entranceDamage(p: DetailPen, b: Building, start: number, row: number,
  edge: number, height: number, glass?: { left: number; width: number; base: number }) {
  if (b.visualRevision <= 1) return;
  const cs = b.cellSize;
  for (let i = 0; i < Math.round(p.w / cs); i++) {
    const c = b.grid[0][start+i]?.[row];
    if (!c || !impactWear(c.hp, c.maxHp)) continue;
    const x = (i+.5)*cs;
    chip(p,x,edge,height,.72*cs,.43);
    if (!glass) continue;
    const {left,width,base} = glass;
    const u = Math.max(left+.21,Math.min(left+width-.21,x));
    if (Math.abs(u-x) > .35) continue;
    p.poly([[u-.19,base+.28],[u+.13,base+.62],[u+.07,base+.74],
      [u+.18,base+1.09],[u-.04,base+.84],[u-.13,base+.88]],0x1b2a30,.23);
    p.poly([[u-.19,base+.28],[u+.13,base+.62],[u+.07,base+.74],[u+.03,base+.61]],0xb4e0da,.24);
  }
}

/** Trim follows its own support and pose. A torn marquee lip exposes the
 * darker housing. Split boards follow the pitch of the projecting porch. */
export function mountDamage(p: DetailPen, b: Building, d: FacadeDetailDef,
  edge: number, top: number, covered = false) {
  if (b.visualRevision <= 1 || d.floor) return;
  facadeDetailSupports(b,d).forEach((c,i) => {
    const wear = impactWear(c.hp,c.maxHp);
    if (!wear) return;
    const x = (i+.5)*b.cellSize;
    const width = (wear === 2 ? .91 : c.state === 'intact' ? .46 : .74) * b.cellSize;
    if (d.kind === 'porch' && !covered) {
      chip(p,x,edge,top,width,.44);
      return;
    }
    const q = (u: number, v: number) => p.point(x+u*width,top+(covered ? v*.29/edge : 0),edge-v);
    const length = c.state === 'intact' ? .46 : .76;
    p.world([q(-.46,0),q(-.1,length),q(.01,length*.5),q(.28,length*.87),q(.46,0)],0x242526);
    p.world([q(-.45,0),q(-.1,length),q(-.19,.03)],0xd8b68a);
    if (covered) p.rect(x-width*.46,top-.1,width*.92,.1,split,edge);
    else {
      p.poly([[x-width*.46,top],[x-width*.22,top+.36],[x+.03,top+.25],
        [x+width*.37,top+(c.state==='intact' ? .14 : .55)],[x+width*.46,top]],0x402d25,edge+.03);
      p.rect(x-width*.45,top-.065,width*.52,.08,0xb69368,edge+.04);
    }
  });
}
