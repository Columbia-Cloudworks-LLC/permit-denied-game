import type { Graphics } from "pixi.js";
import type { Building, InteriorFixture } from "../structure/types";
import { FLOOR_Z } from "../game/constants";
import { drawIsoBox, drawSlopedQuad, drawTopCap } from "./drawIso";
import { shade } from "./palette";

const bands = [0x167497, 0x239787, 0xcd692e, 0x24739b];
const paint = 0xf2e7c4, gold = 0xffbd38, steel = 0x394853, glass = 0x284253;
const hues = [0xa3372b, 0xe7e5d9, 0x307199, 0x56616b, 0xd19a39, 0x627c61];

function painter(g: Graphics, x: number, y: number, z: number, alpha: number) {
  return (u: number, v: number, w: number, d: number, base: number, height: number, color: number) =>
    drawIsoBox(g, x + u, y + v, w, d, z + base, height, color, shade(color, .63), shade(color, .81), alpha);
}

/** Clip paint to each surviving tile, including the two alternating ramp lanes. */
export function garageSurface(g: Graphics, b: Building, gx: number, gy: number, floor: number, z: number, alpha: number, covered: boolean) {
  const s = b.cellSize, x = b.x + gx*s, y = b.y + gy*s;
  const top = floor === b.floors - 1;
  const seed = (gx * 7 + gy * 13 + floor * 3) % 11;
  const color = shade(covered ? 0x596068 : 0x96958e, .97 + seed * .006);
  drawTopCap(g, x, y, s+.02, s+.02, z, color, alpha);
  const mark = (u: number, v: number, w: number, d: number, c = paint) => {
    const a = Math.max(gx,u), k = Math.max(gy,v);
    const width = Math.min(gx+1,u+w)-a, depth = Math.min(gy+1,v+d)-k;
    if (width>0 && depth>0) drawTopCap(g,b.x+a*s,b.y+k*s,width*s,depth*s,z,c,alpha*(covered ? .64 : .95));
  };
  if (!(gx%3)) mark(gx,gy,.022,1,shade(color,.78));
  if (!(gy%3)) mark(gx,gy,1,.022,shade(color,.78));
  if (gx >= 9) for (let i=0;i<=6;i++) mark(9.08,1+i*1.29,2.55,.055);
  if (top && gy < 3) for (let i=0;i<=3;i++) mark(4.6+i*1.4,.25,.052,2.45);
  if (top && gy >= 7) for (let i=0;i<=4;i++) mark(3.25+i*1.4,7.23,.052,2.53);
  if (top && gx >= 4 && gx <= 8) {
    mark(4.55,4.94,1.19,.13);
    for (let i=0;i<6;i++) mark(5.8-i*.08,4.93-i*.069,.11,.14+i*.138);
    mark(7.19,4.43,.13,1.12);
    for (let i=0;i<6;i++) mark(7.19-i*.07,5.62-i*.08,.13+i*.14,.11);
  }
  if (top && gx >= 4 && gx < 7 && gy < 3) {
    mark(4.68,.32,1.24,2.29,0x29668c);
    for(let i=0; i<5; i++) mark(4.81,.52+i*.45,.97,.09);
  }
  if (top && gx < 2 && gy < 6) {
    for(let i=0;i<6;i++) mark(.26,1.3+i*.85,1.31,.07,gold);
  }
  if (gx===1 || gx===4) mark(gx===1 ? 1.87 : 4.05,2,.07,6,gold);
  if (top && gx < 2 && gy > 5) mark(.15,6.4,1.7,3.3,0x636561);
}

export function garagePost(g: Graphics, x: number, y: number, floor: number, alpha: number) {
  const box = painter(g,x,y,floor*FLOOR_Z,alpha);
  box(-.08,-.08,.48,.48,.2,.24,steel);
  box(0,0,.32,.32,.42,FLOOR_Z-.42,0xc4bfb0);
  box(-.01,-.01,.34,.34,.44,.51,gold);
  box(-.01,-.01,.34,.34,.67,.1,steel);
  box(-.18,-.18,.68,.68,FLOOR_Z-.34,.34,0x7e847e);

}

/** Vertical piers sit on the outside of the edge beam, flush with each post.
 * The sign and level plaques are attached to the same destructible bay. */
export function garagePier(g: Graphics, x: number, y: number, z: number, east: boolean, level: number, sign: boolean, alpha: number) {
  const put = painter(g,x,y,z,alpha);
  const box: typeof put = east ? (u,v,a,b,k,h,c) => put(v,u,b,a,k,h,c) : put;
  box(-.32,-.12,.64,.26,-FLOOR_Z+.18,FLOOR_Z+.26,0xc0c0b3);
  box(-.22,.14,.44,.025,-FLOOR_Z+.25,FLOOR_Z-.41,0x92938b);
  box(-.32,.14,.64,.04,-.15,.4,bands[level]!);
  if (!sign) return;
  if (level === 1) {
    box(-.85,.2,1.7,.18,-2.07,1.87,0x14568b);
    for (const [a,h,w,d] of [[-.46,-1.83,.21,1.39],[-.25,-.65,.58,.21],[.26,-1.2,.22,.65],[-.25,-1.25,.6,.21]] as const)
      box(east ? -a-w : a,.38,w,.03,h,d,0xf6f4dd);
  } else {
    box(-.4,.2,.8,.11,-1.43,1.01,bands[level]!);
    for(let i=0;i<level;i++) box(-.24+i*.19,.31,.11,.025,-1.21,.51,paint);
  }
}

export function garageRail(g: Graphics,x:number,y:number,w:number,d:number,z:number,floor:number,alpha:number) {
  const box = painter(g,x,y,z,alpha);
  box(0,0,w,d,-.49,.26,0x626766);
  box(0,0,w,d,-.23,.18,bands[floor%4]!);
  box(0,0,w,d,-.05,.41,0xc2beae);
  box(0,0,w,d,.36,.08,steel);
  box(0,0,w,d,.44,.04,0xe2decd);
}

export function garageFixture(g: Graphics, f: InteriorFixture, z: number, alpha: number) {
  const {x,y,placementId:id} = f;
  const vertical = id.startsWith("auto-") && f.d > f.w;
  const w = vertical ? f.d : f.w, d = vertical ? f.w : f.d;
  const put = painter(g,x,y,z,alpha);
  const box: typeof put = vertical ? (u,v,a,b,k,h,c) => put(v,u,b,a,k,h,c) : put;
  if (f.kind === "vehicle-ramp") {
    const slope = (u:number,v:number,wide:number,long:number,h:number,color:number) => {
      const verts = [[u,v],[u+wide,v],[u+wide,v+long],[u,v+long]].map(([a,c]) =>
        ({x:x+a!*w,y:y+c!*d,z:z+(1-c!)*FLOOR_Z+h}));
      drawSlopedQuad(g,verts,color,color,alpha);
    };
    for(const edge of [0,w]) drawSlopedQuad(g,[{x:x+edge,y,z},{x:x+edge,y:y+d,z},{x:x+edge,y,z:z+FLOOR_Z}],0x525961,steel,alpha);
    slope(0,0,1,1,0,0x858787);
    for(const u of [0,.94]) slope(u,0,.06,1,.07,gold);
    slope(.47,.42,.06,.22,.01,paint);
    for(let i=0;i<6;i++) slope(.48-i*.032,.33+i*.017,.04+i*.064,.02,.02,paint);
    return;
  }
  if(id.startsWith("auto-")) {
    const color = hues[(f.id+f.floor*2)%hues.length]!;
    drawTopCap(g,x-.16,y-.08,f.w+.25,f.d+.25,z,0x182632,alpha*.36);
    box(.04,.05,w-.08,d-.1,.06,.22,steel);
    box(0,0,w,d,.21,.26,color);
    box(.46,.06,w-.92,d-.12,.47,.3,glass);
    box(.59,.07,w-1.18,d-.14,.77,.08,color);
    box(.62,.14,w-1.23,d-.28,.85,.02,shade(color,1.14));
    box(.46,.06,.02,d-.12,.47,.24,0x608398);
    box(w*.5,d-.055,.07,.025,.47,.31,color);
    for(const u of [.27,w-.58]) {
      box(u,d-.04,.31,.07,.01,.32,0x1a2227);
      box(u+.07,d+.03,.17,.02,.09,.16,0x949c9c);
    }
    for(const v of [.08,d-.3]) box(w,v,.03,.22,.29,.13,f.id%2 ? 0xe23820 : 0xffefbc);
  } else if(id==="stairs") {
    box(0,0,w,d,0,1.77,0xc5bda7);
    box(0,0,w,d,1.28,.3,0x1c788a);
    box(.42,d,.87,.04,0,1.36,steel);
    box(.51,d+.04,.68,.03,.64,.58,0x82b6ba);
    box(w,.38,.03,d-.76,.72,.48,glass);
    box(-.09,-.09,w+.18,d+.18,1.75,.13,steel);
    box(.28,.44,w-.56,.75,1.88,.21,0xaeb4b1);
  } else if(id.startsWith("light-")) {
    box(0,0,w,d,0,.34,0xcbc1a8);
    box(.08,.08,.09,.09,.34,1.44,steel);
    box(-.25,.03,.76,.2,1.71,.06,0xffefba);
    box(-.26,.03,.78,.22,1.77,.09,steel);
  } else {
    box(0,0,w,d,0,1.18,gold);
    box(.04,d,w-.08,.04,.7,.36,glass);
    box(.13,d+.04,.22,.02,.8,.04,0xa4f9bc);
    box(-.06,-.06,w+.12,d+.12,1.18,.1,steel);
    box(.05,.2,.13,.14,1.28,.79,steel);
    box(.04,.18,1.92,.16,2.02,.19,gold);
    for (let i=0;i<5;i++) box(.18+i*.37,.34,.17,.015,2.02,.19,steel);
  }
}
