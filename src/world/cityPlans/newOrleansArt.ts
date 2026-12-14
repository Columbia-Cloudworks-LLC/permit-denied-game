import { depthKey } from '../iso';
import { FLOOR_Z } from '../../game/constants';
import { drawFaceWindow, drawGroundPoly, drawIsoBox, drawOrientedGround, drawWorldPoly } from '../../render/drawIso';
import { shade } from '../../render/palette';
import type { Building } from '../../structure/types';
import type { Town } from '../town';

const LIME = 0xffeed4, IRON = 0x182624, SLATE = 0x404754, CYPRESS = 0x215146;
const stucco = [0xe5bb71,0xf1d5b9,0xde8a6d,0xd5a6a4,0x86b6b0,0xc78347,0x91a7b9,0xefbe87];
type Wall = NonNullable<Building['placeWall']>;

// The balcony, columns and lace are built just one bay at a time off
// surviving walls. A breach removes the corresponding bay immediately.
export const galleryFrontage: Wall = (g,b,s,alpha,detail) => {
  const id=b.archetypeId, south=s.dir==='south', cs=b.cellSize;
  const basilica=id==='st-louis-cathedral';
  const arcade=id==='cabildo-arcade' || id==='presbytere-hall';
  const pontalba=id==='pontalba-house';
  const court=id==='creole-court';
  const coffee=b.cityLandmark && id==='corner-shop';
  if (!arcade && !basilica && !court && (south ? s.gy0!==b.d-1 : s.gx0!==b.w-1)) return;

  const first=south?s.gx0:s.gy0, last=south?s.gx1:s.gy1;
  const x=b.x+cs*(s.gx0+ +!south), y=b.y+cs*(s.gy0+ +south), z=s.floor*FLOOR_Z;
  const length=cs*(last-first+1);
  const rect=(u:number,v:number,w:number,h:number,color:number,offset=0) =>
    drawFaceWindow(g,x+(south?0:offset),y+(south?offset:0),x+(south?length:offset),y+(south?offset:length),
      z,z+FLOOR_Z,u/length,(u+w)/length,v,v+h,color,alpha);
  const box=(u:number,w:number,d:number,h:number,a:number,top:number,face:number,offset=0) =>
    drawIsoBox(g,x+(south?u:offset),y+(south?offset:u),south?w:d,south?d:w,z+h,a,top,face,shade(face,.75),alpha);
  const point=(u:number,v:number,off=0) => ({x:x+(south?u:off),y:y+(south?off:u),z:z+v*FLOOR_Z});
  const salt=Math.abs(Math.floor(5*b.x+9*b.y));
  const paint=pontalba ? 0xb85640 : stucco[salt%stucco.length];
  const shutter=pontalba || salt%3 ? CYPRESS : 0x393249;
  const pale=!pontalba && salt%4===0;
  const post=pale ? 0xf1e2c0 : IRON;
  const cantilever=!pontalba && !court && salt%3===0;

  for (let i=first;i<=last;i++) {
    const u=(i-first)*cs, center=u+cs*.5;
    if (basilica || arcade) {
      const plaster=basilica?0xfff6df:0xead3a8;
      rect(u,0,cs,1,south?plaster:shade(plaster,.82));
      if (arcade && s.floor===2) {
        rect(u,0,cs,1,SLATE);
        continue;
      }
      const clock=basilica && s.floor===5 && i===(south?4:8);
      if (clock) {
        for (const r of [.57,.48,.38]) {
          const ring=Array.from({length:20},(_,k)=>point(center+r*Math.cos(k*Math.PI/10),.46+r*Math.sin(k*Math.PI/10)/FLOOR_Z));
          drawWorldPoly(g,ring,r>.5?0xb99b61:r>.4?IRON:0xf5eaca,alpha);
        }
        rect(center-.033,.46,.066,.13,IRON);
        rect(center-.29,.45,.32,.027,IRON);
      } else if (!basilica || (s.floor<3 ? i%2===1 || (south&&i===4) : s.floor===4 || i===4)) {
        // Deep impost, shaded vaulted opening and voussoir.
        const width=(basilica?.63:.82)*cs;
        const bottom=s.floor?.2:.02;
        for (const r of [width*.59,width*.5]) {
          const arc=[point(center-r,bottom),point(center+r,bottom)];
          for (let k=0;k<=10;k++) arc.push(point(center+r*Math.cos(k*Math.PI/10),.58+r*Math.sin(k*Math.PI/10)/FLOOR_Z));
          drawWorldPoly(g,arc,r>width*.51?0xc5ae89:0x27343b,alpha);
        }
        rect(center-width*.36,bottom,width*.72,.59-bottom,s.floor?0x557581:0x523a32);
        rect(center-.024,bottom,.048,.57-bottom,LIME);
        rect(center-width*.5,.56,width,.03,LIME);
        if (basilica && s.floor>=3) for(let j=0;j<5;j++) rect(center-width*.42,.23+j*.07,width*.84,.032,IRON);
        box(center-.09,.18,.1,1.85,.2,LIME,0xe3c9a2);
      }
      box(u,cs,.19,2.17,.18,LIME,0xceb690);
      if (!basilica || i===first || i===last || s.floor<3) {
        box(u,.13,.16,0,2.18,LIME,0xf5e8ce);
        box(u-.04,.21,.21,1.26,.14,LIME,0xd6bf9f);
      }
      continue;
    }

    const lit=!b.powerOut && (i+s.floor+salt)%5===0;
    rect(u,0,cs,1,south?paint:shade(paint,.8));
    if (!s.floor) rect(u,0,cs,.11,0x715345);
    rect(u+.23*cs,.07,.54*cs,.78,LIME);
    rect(u+.22*cs,.08,.56*cs,.74,IRON);
    rect(u+.26*cs,.14,.48*cs,.63,lit?0xffcd71:0x567781);
    rect(center-.025,.12,.05,.68,LIME);
    rect(u+.24*cs,.63,.52*cs,.026,LIME);
    for (const j of [.015,.825]) {
      rect(u+j*cs,.1,.16*cs,.68,shutter);
      if (detail) for(let k=0;k<4;k++) rect(u+j*cs,.23+.12*k,.16*cs,.017,IRON);
    }
    if (coffee) {
      box(u,cs,1.13,1.77,.18,LIME,CYPRESS);
      for(let k=0;k<4;k++) {
        const stripe=k%2?LIME:CYPRESS;
        const start=u+k*cs/4;
        const pitched=(dx:number,v:number)=>point(start+dx,v?.74:1,v?1.15:0);
        drawWorldPoly(g,[pitched(0,0),pitched(cs/4,0),pitched(cs/4,1),pitched(0,1)],stripe,alpha);
        rect(start,.635,cs/4,.11,stripe,1.15);
      }
      continue;
    }
    if (cantilever && !s.floor) {
      box(u,cs,.11,1.89,.16,LIME,0xdbc198);
      box(u,cs,.45,2.15,.21,SLATE,IRON);
      continue;
    }
    const depth=pontalba?1.08:court?.73:cantilever?.46:.82;
    if (s.floor) {
      box(u,cs,depth,-.08,.15,0xba9971,post);
      for (const v of [.07,.34]) rect(u,v,cs,.036,post,depth);
      const count=detail?5:3;
      for (let j=0;j<count;j++) rect(u+cs*j/count,.08,.038,.26,post,depth);
      if (detail) {
        for (const k of [.25,.75]) {
          const c=u+cs*k;
          for (const w of [.23,.16]) {
            drawWorldPoly(g,[point(c,.21-w*.48,depth),point(c+w,.21,depth),point(c,.21+w*.48,depth),point(c-w,.21,depth)],
              w>.2?post:0x52635a,alpha);
          }
        }
      }
      if ((salt+i+s.floor)%3===1) {
        box(u+.12,cs-.24,.24,.68,.19,0x80453a,0xad573c,depth-.09);
        box(u+.07,cs-.14,.26,.86,.19,0x689640,0x326440,depth-.08);
        for (let k=0;k<3;k++) rect(u+.14+.25*cs*k,.41-.04*(k%2),.16,.066,k%2?0xffb961:0xf45276,depth+.21);
      }
    }
    if (!cantilever) box(u,.076,.083,0,2.27,post,post,depth-.08);
    box(u-.055,.19,.14,1.85,.33,post,post,depth-.12);
    if (detail) for(let j=0;j<5;j++) {
      const c=u+cs*(j+.5)/5;
      drawWorldPoly(g,[point(c-.135,.94,depth),point(c+.135,.94,depth),point(c,.83,depth)],post,alpha);
    }
    if (s.floor===b.floors-1) box(u,cs,depth+.09,2.17,.18,pontalba?SLATE:salt%3?shade(paint,.76):CYPRESS,post);
    else rect(u,.92,cs,.05,post,depth);
  }
};

// A broken tower loses its slate cap. The nave and Pontalba ridges
// are individual pitched facets, one panel per surviving deck strip.
function crown(b:Building): NonNullable<Building['placeRoof']> {
  return (g,d,alpha,snow) => {
    const cs=b.cellSize, z=d.z, slate=snow?0xdfe5e8:SLATE, lead=shade(slate,.72);
    const box=(x:number,y:number,w:number,depth:number,h:number,a:number,top:number,face:number) =>
      drawIsoBox(g,x,y,w,depth,z+h,a,top,face,shade(face,.76),alpha);
    const spire=(x:number,y:number,r:number,h:number) => {
      const p=(i:number,t:number,v:number)=>({
        x:x+r*t*Math.cos((i+.5)*Math.PI/4),y:y+r*t*Math.sin((i+.5)*Math.PI/4),z:z+v,
      });
      for(const i of [4,5,3,6,2,7,1,0]) {
        const color=shade(slate,1-.28*Math.cos(i*Math.PI/4));
        drawWorldPoly(g,[p(i,1.12,0),p(i+1,1.12,0),p(i+1,.83,.49),p(i,.83,.49)],color,alpha);
        drawWorldPoly(g,[p(i,.83,.49),p(i+1,.83,.49),p(0,0,h)],color,alpha);
      }
      box(x-.05,y-.05,.1,.1,h-.04,.89,0xfed278,0xaf8333);
      box(x-.29,y-.05,.58,.1,h+.46,.098,0xfed278,0xaf8333);
    };

    const basilica=b.archetypeId==='st-louis-cathedral';
    if (basilica && d.floor>=4) {
      if (d.floor===5 && d.gx0===3 && d.gx1===5 && d.gy0===7 && d.gy1===9)
        spire(b.x+4.5*cs,b.y+8.5*cs,1.86,5.24);
      if (d.floor===4 && (d.gx0===0 || d.gx0===7) && d.gx1===d.gx0+1 && d.gy1===9 &&
          b.grid[4][d.gx0][8]?.hp>0 && b.grid[4][d.gx1][8]?.hp>0)
        spire(b.x+(d.gx0+1)*cs,b.y+9*cs,1.27,3.95);
      return;
    }

    if (basilica || b.archetypeId==='pontalba-house') {
      const l=basilica?2:0;
      if (d.floor!==(basilica?3:2)) return;
      const height=(t:number)=>Math.max(0,1-Math.abs(t-l-2.5)/2.5)*(basilica?1.65:1.35);
      for(let i=d.gx0;i<=d.gx1;i+=.5) {
        const p=(t:number,front:boolean)=>({x:b.x+cs*t,y:front?d.y1:d.y0,z:z+height(t)});
        drawWorldPoly(g,[p(i,false),p(i+.5,false),p(i+.5,true),p(i,true)],i<l+2.5?slate:lead,alpha);
        if (d.gy1===(basilica?6:14))
          drawWorldPoly(g,[p(i,true),p(i+.5,true),{...p(i+.5,true),z},{...p(i,true),z}],basilica?LIME:0xb66249,alpha);
      }
      if (!basilica && d.gx0<=4 && d.gx1===4) for(let j=d.gy0;j<=d.gy1;j++) if(j%3===1) {
        const x=b.x+4*cs, y=b.y+cs*j;
        box(x,y,.69,.72,.13,1.32,LIME,0xb45740);
        box(x-.09,y-.06,.87,.85,1.45,.16,LIME,0xa35841);
      }
      return;
    }

    if (d.floor!==2 || d.gy1!==4) return;
    const y=b.y+5*cs;
    for (let i=d.gx0;i<=d.gx1;i++) {
      const x=b.x+i*cs;
      const roof=(u:number,v:number)=>({x:x+u,y:y+cs*v,z:z-FLOOR_Z*v});
      drawWorldPoly(g,[roof(0,0),roof(cs,0),roof(cs,1),roof(0,1)],slate,alpha);
      if (i%2===1) continue;
      box(x+.18,y,cs-.36,.95,-1.88,1.27,LIME,LIME);
      drawFaceWindow(g,x,y+.96,x+cs,y+.96,z-1.88,z-.61,.24,.76,.09,.87,IRON,alpha);
      drawWorldPoly(g,[roof(.03,.84),roof(cs-.03,.84),roof(cs/2,.84)].map((v,k)=>({...v,z:z-(k===2?.18:.71)})),LIME,alpha);
    }
    if (d.gx0>2 || d.gx1<4 || d.gy0>2) return;
    const x=b.x+3.5*cs, cy=b.y+3*cs;
    box(x-1,cy-1,2,2,0,.27,LIME,0xbd9d76);
    if (b.archetypeId==='cabildo-arcade') {
      for (const dx of [-.78,0,.78]) for(const dy of [-.78,.78])
        box(x+dx-.08,cy+dy-.08,.16,.16,.25,1.4,LIME,LIME);
      box(x-1,cy-1,2,2,1.62,.19,LIME,0xd2b48e);
      box(x-.81,cy-.81,1.62,1.62,1.81,.36,slate,lead);
      box(x-.56,cy-.56,1.12,1.12,2.17,.3,slate,lead);
      box(x,cy,.09,.09,2.47,.83,LIME,0xcea054);
    } else {
      box(x-.85,cy-.85,1.7,1.7,.26,.92,LIME,0xc29f79);
      box(x-.94,cy-.94,1.88,1.88,1.18,.33,slate,lead);
      box(x-.68,cy-.68,1.36,1.36,1.51,.24,slate,lead);
    }
  };
}

// The equestrian silhouette sits on a breakable masonry prop in the
// centre of the walk. Keep its command on the prop's world-space base.
const sculpture:NonNullable<Town['placeDecor']>=(town,dozer)=>{
  const base=town.props.find(p=>p.assetId==='fire-pit' && !p.broken &&
    Math.abs(p.x+p.w/2-55)<.1 && Math.abs(p.y+p.d/2-53)<.1);
  if (!base) return [];
  const z=base.elev??0;
  const alpha=Math.hypot(dozer.x-55,dozer.y-53)<3?.37:1;
  return [{x:53,y:51,w:4,d:4,h:z+6.5,cmd:{depth:depthKey(56,54,z+2),run:g=>{
    const plinth=(r:number,v:number,h:number,c:number)=>
      drawIsoBox(g,55-r,53-r,r*2,r*2,z+v,h,shade(c,1.22),c,shade(c,.76),alpha);
    plinth(1.42,0,.29,0x927c64);
    plinth(1.19,.29,.31,0xbcab95);
    plinth(.87,.6,1.54,0xb39878);
    plinth(1,2.14,.24,0xe0c793);
    plinth(.78,2.38,.14,0x31423a);
    drawIsoBox(g,54.5,53.88,1,.045,z+1,.75,0xbe984c,0x3b4736,IRON,alpha);

    // Bronze casting in a diagonal frame. Facets turn from green into
    // black at the undersides of the hooves, chest, mane and saddle.
    const p=(x:number,y:number,v:number)=>({x:55+.707*(x+y),y:53+.707*(y-x),z:z+2.52+v});
    const casting=(side:number,w:number,points:number[][],paint:number)=>{
      const a=points.map(([x,v])=>p(x,side-w,v));
      const b=points.map(([x,v])=>p(x,side+w,v));
      for(let i=0;i<a.length;i++) {
        const j=(i+1)%a.length;
        drawWorldPoly(g,[a[i],a[j],b[j],b[i]],shade(paint,1.42),alpha);
      }
      drawWorldPoly(g,b,paint,alpha);
    };
    const bronze=0x253d37;
    casting(0,.14,[[-.52,1.44],[-1.16,1.04],[-1.5,.23],[-1.15,.48],[-.97,.94],[-.48,1.12]],bronze);
    for(const s of [-1,1]) {
      const t=.18*s;
      casting(t,.09,[[-.92+t,0],[-.7+t,0],[-.54+t,.45],[-.14+t,.95],[-.68+t,1.27],[-.77+t,.59]],bronze);
      casting(t,.09,[[.24,1.4],[.76,1.05+t],[1.21,1.38+t],[1.16,1.63+t],[.79,1.32+t],[.56,1.76]],bronze);
    }
    casting(0,.31,[[-.86,1.18],[-.46,.94],[.2,1.17],[.75,1.57],[.95,2.14],[1.3,1.98],[1.44,2.12],
      [1.11,2.48],[1.09,2.76],[.91,2.54],[.59,2.42],[.36,1.98],[-.64,1.62]],0x334d42);
    casting(.13,.21,[[-.67,1.73],[-.03,1.62],[.18,1.15],[.39,1.15],[.28,1.91],[-.09,2.07],
      [.02,2.66],[-.39,2.72],[-.47,2.11]],0x253633);
    casting(.14,.15,[[-.31,2.62],[-.01,2.64],[.06,2.95],[-.1,3.12],[-.34,3.02]],bronze);
    casting(.12,.07,[[-.35,2.43],[-.84,2.78],[-1.04,3.17],[-.85,3.22],[-.66,2.89],[-.23,2.69]],bronze);
  }}}];
};

const square:NonNullable<Town['placeGround']>=(g,town)=>{
  const path=(x:number,y:number,w:number,d:number,c:number)=>drawGroundPoly(g,x,y,w,d,c);
  const disk=(x:number,y:number,r:number,c:number)=>{
    drawWorldPoly(g,Array.from({length:40},(_,k)=>({x:x+r*Math.cos(k*Math.PI/20),y:y+r*Math.sin(k*Math.PI/20),z:0})),c);
  };
  const brick=0xb47154, sand=0xe8c89c;
  // Low capped brick borders retain the flower beds at each opening.
  const wall=(x:number,y:number,n:number,along:boolean)=>{
    const point=(u:number,v:number,z:number)=>({x:x+(along?u:v),y:y+(along?v:u),z});
    for(let k=0;k<n;k++) {
      const h=k===0||k===n-1?.57:.36;
      drawWorldPoly(g,[point(k,.35,0),point(k+1,.35,0),point(k+1,.35,h),point(k,.35,h)],k%2?0xad503a:0x8c4636);
      drawWorldPoly(g,[point(k+1,0,0),point(k+1,.35,0),point(k+1,.35,h),point(k+1,0,h)],0x703c35);
      drawWorldPoly(g,[point(k,0,h),point(k,.35,h),point(k+1,.35,h),point(k+1,0,h)],0xd6ad84);
    }
  };
  path(39,18,32,10,0x568346);
  for(let i=0;i<16;i++) {
    path(39+i*2,22.3,1.95,1.28,sand);
    if(i%5!==1) path(39+i*2,18.8,1.93,.85,0x405c35);
  }
  for(const x of [39,56]) wall(x,18,15,true);
  for(const x of [39,70.6]) wall(x,19,8,false);
  for(const x of [48.4,60.25]) path(x,18,1.2,19.23,brick);
  for (const b of town.buildings) if(!b.commandHq && !b.campaignLandmark) {
    const w=b.w*b.cellSize,d=b.d*b.cellSize;
    path(b.x-.74,b.y-.73,w+1.48,d+1.47,0xc29374);
    for(let k=0;k<b.w;k++) path(b.x+k*b.cellSize,b.y+d,b.cellSize-.044,.71,0xd6b48e);
  }
  path(39,43,32,20,0x698a40);
  for(const angle of [0,Math.PI/2,.556,-.556]) {
    const len=angle===0?32:angle>1?20:36;
    drawOrientedGround(g,55,53,angle,len,1.71,brick);
    drawOrientedGround(g,55,53,angle,len,1.33,sand);
  }
  for(const [r,c] of [[8.4,brick],[8.23,sand],[6.8,brick],[6.6,0x557942],[4.3,0x739a4a],[2.6,sand],[1.9,brick],[1.51,0x5f817a]])
    disk(55,53,r,c);
  for(let i=0;i<24;i++) {
    const a=i*Math.PI/12,x=55+Math.cos(a)*5.71,y=53+Math.sin(a)*5.71;
    drawOrientedGround(g,x,y,a,.77,1.32,0x37603c);
    drawOrientedGround(g,x,y,a,.4,1.08,i%3?0xd57b6c:0xf9bb4f);
  }
  for(const y of [43,62.51]) for(const x of [40,56]) path(x,y,14,.49,brick);
  for(const x of [39,70.51]) for(const y of [44,54]) path(x,y,.49,8,brick);
  for(const y of [43.2,62.45]) for(const x of [40,56]) wall(x,y,14,true);
  for(const x of [39.1,70.4]) for(const y of [44,54]) wall(x,y,8,false);
  for(const b of town.buildings) if(b.archetypeId==='creole-court') {
    const cs=b.cellSize,x=b.x+2*cs,y=b.y+2*cs;
    path(x,y,4*cs,5*cs,brick);
    for(let j=0;j<5;j++) for(let i=0;i<4;i++) path(x+i*cs,y+j*cs,cs-.06,cs-.06,(i+j)%2?0xd99870:0xeda97c);
    for(const k of [0,3]) path(x+k*cs,y,cs,2.3*cs,0x3a6949);
    disk(x+2*cs,y+2.4*cs,.86,sand);
    disk(x+2*cs,y+2.4*cs,.68,0x51928d);
  }
  for(const [y,d] of [[0,13],[18,20],[43,20]]) {
    path(97.5,y,4,d,0x66844a);
    path(97.5,y,.2,d,sand);
    path(101.3,y,.2,d,sand);
  }
  // The fan of shallow stone steps leads to the river overlook.
  for(let j=0;j<15;j++) {
    path(49+j*.16,69+j*.44,12-j*.32,.43,j%5?0xd3b697:0xe5cfaa);
    path(49+j*.16,69+j*.44,12-j*.32,.06,0x76584a);
  }
  path(2,74,74,1.46,sand);
  path(18,80,89,2.7,brick);
  for(let j=0;j<40;j++) path(18+j*2.22,80.15,2.16,2.4,0xd0a786);
};

export function dress(town: Town) {
  town.placeGround=square;
  town.placeDecor=sculpture;
  for (const b of town.buildings) {
    if (b.commandHq) continue;
    b.placeWall=galleryFrontage;
    if (b.archetypeId==='st-louis-cathedral' || b.archetypeId==='cabildo-arcade' ||
        b.archetypeId==='presbytere-hall' || b.archetypeId==='pontalba-house') b.placeRoof=crown(b);
  }
}
