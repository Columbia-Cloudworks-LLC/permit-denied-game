import type { Graphics } from 'pixi.js';
import type { Prop } from '../structure/types';
import { drawWorldPoly } from './drawIso';
import { box, lettering } from './uraniumSigns';

const steel = 0x344049, rust = 0x9a4527, pine = 0x28524b, ivory = 0xffedba;

// Vertical discs on the near face of an axle or washer.
function disc(g: Graphics, x: number, y: number, z: number, radius: number, colour: number) {
  drawWorldPoly(g, Array.from({ length: 20 }, (_, i) => ({
    x: x + radius * Math.cos(i * Math.PI / 10), y, z: z + radius * Math.sin(i * Math.PI / 10),
  })), colour);
}

export function drawTownProp(g: Graphics, p: Prop) {
  const x = p.x + p.w / 2, y = p.y + p.d / 2, z = p.elev;
  const put = (dx: number, dy: number, dz: number, w: number, d: number, h: number, colour: number) =>
    box(g, x + dx, y + dy, z + dz, w, d, h, colour);
  switch (p.townFixture) {
    case 'washer':
      // Eldorado was in the laundry business for a minute. Unit No. 4, 1962.
      put(-.55,-.5,0,1.1,1,1.35,0xabc5b6);
      put(-.55,-.5,1.35,1.1,1,.07,ivory);
      put(-.51,.5,1.04,1.02,.05,.23,steel);
      for (const dx of [-.36,-.15]) disc(g,x+dx,y+.56,z+1.16,.075,ivory);
      for (const [r,c] of [[.42,rust],[.35,ivory],[.29,steel]]) disc(g,x,y+.52,z+.57,r,c);
      put(-.55,.51,.09,.18,.02,.21,rust);
      lettering(g,x+.12,y+.56,z+1.07,'04',.024,ivory);
      break;
    case 'skip':
      for (const dx of [-.55,.52]) {
        put(dx,-.36,.14,.13,.72,.1,steel);
        for (const [r,c] of [[.22,steel],[.1,rust]]) disc(g,x+dx,y+.43,z+.22,r,c);
      }
      put(-.72,-.41,.39,1.44,.82,.24,steel);
      put(-.82,-.45,.63,1.64,.9,.4,rust);
      put(-.9,-.51,1.03,1.8,1.02,.24,0xc78b34);
      put(-.82,-.43,1.27,1.64,.86,.035,steel);
      for (const dx of [-.68,-.08,.56]) put(dx,.46,.61,.09,.095,.59,0x703627);
      break;
    case 'reel':
      disc(g,x,y-.52,z+.83,.83,rust);
      for (let i=0;i<10;i++) disc(g,x,y-.43+i*.1,z+.83,.64,i%2 ? steel : 0x646c6c);
      disc(g,x,y+.54,z+.83,.83,0x80482f);
      disc(g,x,y+.56,z+.83,.74,0xbd8353);
      for (let i=0;i<6;i++) {
        const a = i * Math.PI / 3;
        disc(g,x+.55*Math.cos(a),y+.57,z+.83+.55*Math.sin(a),.049,steel);
      }
      disc(g,x,y+.57,z+.83,.27,steel);
      disc(g,x,y+.58,z+.83,.13,0x171e23);
      break;
    case 'wood':
      for (let i=0;i<3;i++) for (let j=0;j<4-i;j++) {
        const dx = -.6 + .4*j + i*.2, h = i*.32;
        put(dx-.17,-.53,h,.34,1.06,.34,(i+j)%2 ? 0x78533b : 0x995931);
        disc(g,x+dx,y+.54,z+h+.17,.145,0xe7b874);
      }
      put(-.65,-.6,1,1.3,1.2,.1,pine);
      break;
    case 'hours':
      put(-1.18,-.58,0,.12,.16,2.89,0x644d35);
      put(.83,-.58,0,.12,.16,2.89,0x644d35);
      put(-1.53,-.55,1.48,2.86,.14,1.52,ivory);
      put(-1.46,-.41,1.54,2.72,.05,1.4,pine);
      lettering(g,x-1.23,y-.35,z+2.24,'PARKES',.096,ivory);
      lettering(g,x-1.15,y-.35,z+1.68,'TIL 530',.074,ivory);
      put(-.69,-.34,0,1.38,.68,.12,0x70503b);
      for (const dx of [-.54,-.18,.18]) {
        put(dx,-.15,.12,.29,.31,.51,0xf8f6e5);
        put(dx+.07,-.07,.63,.15,.15,.11,0x257384);
      }
      break;
    case 'groceries':
      // Bread trays and milk crates on the shop stoop.
      for (const dx of [-.65,.04]) for (let i=0; i<(dx<0 ? 3 : 2); i++) {
        const c = dx<0 ? 0x23747c : 0xb3402b;
        put(dx,-.34,i*.4,.62,.68,.39,c);
        for (let j=0;j<4;j++) put(dx+.06+j*.14,.34,i*.4+.1,.08,.015,.22,steel);
        put(dx,-.36,i*.4+.33,.65,.73,.05,ivory);
      }
      for (let i=0;i<3;i++) put(.08+i*.18,-.2,.8,.15,.44,.11,0xdb9c4b);
      break;
    case 'end':
      for (const dx of [-1.04,.93]) put(dx,-.1,0,.12,.16,2.55,0x644d35);
      put(-1.43,0,1.02,2.86,.14,1.52,ivory);
      put(-1.36,.14,1.08,2.72,.05,1.4,rust);
      lettering(g,x-1.22,y+.2,z+1.79,'ELDORADO',.077,ivory);
      lettering(g,x-1.18,y+.2,z+1.2,'END OF 962',.06,ivory);
  }
}
