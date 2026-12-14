import type { Graphics } from 'pixi.js';
import { drawIsoBox, drawWorldPoly } from '../render/drawIso';
import { DetailPen } from '../render/facadeDetails';
import { shade } from '../render/palette';
import { cellPresent, type Building } from '../structure/types';
import { solid } from './villaParts';

export type Piece=(x:number,y:number,w:number,d:number,h:number,
  draw:(g:Graphics,alpha:number,time:number)=>void, animated?:boolean, host?:Building)=>void;
const gold=0xffbc32,steel=0x2c4853,cream=0xffedc3,red=0xbf4231,green=0x10635f;

function box(g:Graphics,x:number,y:number,z:number,w:number,d:number,h:number,color:number) {
  drawIsoBox(g,x,y,w,d,z,h,shade(color,1.16),color,shade(color,.74));
}

function banner(g:Graphics,x:number,y:number,z:number,w:number,color:number,lines:string[]) {
  const h=lines.length*.88+.25;
  box(g,x,y,z,w,.11,h,color);
  const pen=new DetailPen(g,(u,v)=>({x:x+u,y:y+.12,z:z+v}),1,w);
  lines.forEach((line,i)=>pen.label(line,h-.88-i*.88,.72,i?gold:cream,0,1));
}

function brace(g:Graphics,x:number,y:number,z:number,w:number,h:number,color:number) {
  drawWorldPoly(g,[{x,y,z},{x:x+w,y,z:z+h},{x:x+w,y,z:z+h+.125},{x,y,z:z+.125}],color);
}

/** Individual bays follow their surviving columns. A missing post releases
 * the corresponding girder and bracing. Block courses climb from the slab. */
export function construction(piece: Piece,b: Building,order:number) {
  const cs=b.cellSize, w=b.w*cs, d=b.d*cs;
  const timber=b.construction.structure==='wood';
  const paint=timber?0xc68849:0x984531;
  const h=timber?2.7:w>=7?4.15:3.22;
  const id=b.lotId!;
  const statue=id==='vp.statue';
  for(const row of b.d===1?[0]:[0,b.d-1]) {
    const columns=b.cells.filter(c=>c.gy===row);
    const y=b.y+cs*(row+.5);
    piece(b.x+w/2,y,w,.62,h+1.7,(g)=>{
      for(let k=0;k<columns.length;k++){
        const post=columns[k], next=columns[k+1], x=b.x+(post.gx+.5)*cs;
        if(!cellPresent(post))continue;
        box(g,x-.27,y-.27,0,.54,.54,.27,0x9c9c90);
        const height=statue?1.6:h;
        box(g,x-.11,y-.12,.27,.22,.24,height-.27,post.state==='cracked'?0x765343:paint);
        box(g,x-.18,y-.18,height-.3,.36,.36,.18,steel);
        if(!next||!cellPresent(next))continue;
        const span=(next.gx-post.gx)*cs;
        box(g,x,y-.09,height,span,.18,.18,statue?gold:paint);
        if(statue) {
          for(let j=1;j<7;j++)box(g,x+j*span/7,y,.15,.055,.08,1.45,steel);
          continue;
        }
        if(row===0&&!timber){
          for(let line=0;line<4+(order%3);line++){
            const n=Math.max(2,Math.floor(span/.71));
            for(let j=0;j<n;j++)box(g,x+.1+j*(span-.2)/n,y,.03+line*.28,(span-.2)/n-.02,.24,.26,
              [0xb4aa9c,0xa29486,0xc4bdb2][(line+j)%3]);
          }
        }
        brace(g,x,y+.04,.15,span,h-.23,steel);
        if(k%2===1)brace(g,x,y+.07,h-.12,span,.24-h,steel);
        if(!timber&&k===0){
          for(const z of [1.25,2.25])box(g,x,y-.31,z,span,.56,.1,cream);
          for(let j=0;j<6;j++)box(g,x+.18,y+.23,.35+j*.4,.42,.08,.065,gold);
        }
        if(timber){
          brace(g,x,y,h+.17,span/2,.8,paint);
          brace(g,x+span/2,y,h+.97,span/2,-.8,paint);
        }
      }
    },false,b);
  }
  if(b.d>=2) {
    for(const c of b.cells.filter(c=>c.gy===0)){
      const x=b.x+(c.gx+.5)*cs;
      piece(x,b.y+d/2,.23,d,h+.4,g=>{
        if(cellPresent(c)&&solid(b,c.gx,b.d-1))
          box(g,x-.09,b.y+cs*.5,statue?1.63:h+.12,.18,d-cs,.15,statue?gold:paint);
      },false,b);
    }
  }
  if(w>=3&&d>=2) {
    const message=statue?['MONUMENT RESTORATION PROJECT','RESTORING OUR HERITAGE']:id==='vp.department'?['REBUILDING','THE BUILDERS']:
      id==='vp.rafa'?['RAFA','BAY '+(1+order)]:id==='vp.stadium'?['TEMPORARY STANDS']:['OBRA '+order];
    const width=statue?8.5:Math.min(6,w-.25);
    piece(b.x+w/2,b.y+d,width,.45,3,g=>{
      if(!solid(b,0,b.d-1))return;
      banner(g,b.x+(w-width)/2,b.y+d-.26,.77,width,steel,message);
    },false,b);
  }
  if(statue) piece(87.1,127.6,3,1.5,1.2,g=>{
    if(!b.cells.some(cellPresent))return;
    box(g,85.6,126.85,0,3,1.5,.73,0x9e8e7b);
    box(g,85.5,126.75,.73,3.2,1.7,.2,cream);
    box(g,85.9,126.88,.93,2.5,1.25,.16,green);
  },false,b);
}

export function reopening(piece:Piece,b:Building,count:number) {
  const w=b.w*b.cellSize, mid=b.x+w/2, y=b.y+b.d*b.cellSize;
  // Keep the bronze and low basins visible over the ceremonial ribbon.
  if (b.lotId==='vp.statue' || b.lotId?.startsWith('vp.fountain')) {
    piece(mid,y+.2,w,.3,1.15,g=>{
      if(!b.cells.every(cellPresent)) return;
      for(const x of [mid-w*.47,mid+w*.47]) {
        box(g,x,y+.13,0,.1,.1,1.02,steel);
        box(g,x-.04,y+.09,1.02,.18,.18,.13,gold);
      }
      box(g,mid-w*.47,y+.2,.32,w*.94,.05,.13,red);
    },false,b);
    return;
  }
  piece(mid,y+.33,w+1,.5,5,g=>{
    const front=b.cells.filter(c=>!c.floor&&c.gy===b.d-1);
    if(front.filter(cellPresent).length<front.length*.7)return;
    const width=Math.min(8,w+.55);
    for(const x of [mid-width/2,mid+width/2])box(g,x-.055,y+.14,0,.11,.11,3.74,steel);
    banner(g,mid-width/2,y+.08,2.55,width,green,['REAPERTURA '+count]);
    box(g,mid-width/2,y+.3,1.31,width,.05,.18,red);
    for(let i=0;i<12;i++){
      const x=mid-width/2+i*width/12;
      drawWorldPoly(g,[{x,y:y+.24,z:2.53},{x:x+width/12,y:y+.24,z:2.53},
        {x:x+width/24,y:y+.24,z:2.01}],[red,cream,gold][i%3]);
    }
  },false,b);
}

export function foodTrailer(piece:Piece,body:Building) {
  const {x,y}=body;
  piece(x+3,y+1,7.1,2.5,5,g=>{
    for(let i=0;i<body.w;i++){
      if(!solid(body,i,0)&&!solid(body,i,1))continue;
      const u=x+i;
      box(g,u,y,.58,1,2,.25,steel);
      box(g,u,y,.83,1,1.96,.83,0xb52e56);
      if(i===1||i===4){
        box(g,u+.08,y+1.95,.04,.84,.25,.84,steel);
        box(g,u+.27,y+2.21,.23,.46,.06,.46,0xb9b9b6);
      }
      box(g,u,y,1.66,1,.17,1.25,0x895645);
      box(g,u,y+1.75,1.66,1,.51,.12,cream);
      box(g,u+.23,y+1.87,1.78,.24,.24,.31,i%2?red:green);
      box(g,u,y,2.9,1,2.62,.23,i%2?red:cream);
      if(i===0||i===5)box(g,u+.05,y+1.74,1.66,.14,.21,1.24,steel);
    }
    if (body.cells.filter(cellPresent).length>=body.cells.length*.65)
      banner(g,x-.57,y+1.84,3.12,7.14,0x912f56,['SAME GREAT TACOS','TEMPORARILY DIFFERENT BUILDING']);
  },false,body);
}

/** A familiar footprint supports four local interpretations of the brief. */
export function bronze(g:Graphics,b:Building,count:number) {
  const metal=0x927043, dark=0x473e30, trim=0xc2975e;
  const cx=b.x+2.5, cy=b.y+1.5;
  const model=count===0?0:1+(count-1)%4;
  const part=(u:number,v:number,z:number,w:number,d:number,h:number,c:number)=>
    box(g,cx+(model===4?-u-w:u),cy+v,z,w,d,h,c);
  let n=0;
  for(const c of b.cells){
    if(!cellPresent(c)) continue;
    n++;
    const x=b.x+c.gx,y=b.y+c.gy;
    box(g,x,y,0,1,1,.28,0xb76343);
    box(g,x+.02,y+.02,.28,.96,.96,1,c.state==='cracked'?0xa29486:cream);
    box(g,x-.02,y-.02,1.28,1.04,1.04,.14,steel);
  }
  if(n<b.cells.length*.65)return;
  box(g,cx-2.5,cy-1.5,1.29,5,3,.13,steel);
  if(solid(b,2,2)) {
    box(g,cx-1.3,cy+1.5,.53,2.6,.05,.51,metal);
    const plaque=new DetailPen(g,(u,v)=>({x:cx-1.3+u,y:cy+1.57,z:v}),1,2.6);
    plaque.label('PROGRESO',.58,.43,cream,0,1);
  }
  if(model===0||model===4){
    for(const y of [-1,.6]) {
      part(-1.7,y,1.42,2.9,.48,.62,metal);
      for(let i=0;i<8;i++)part(-1.67+i*.36,y+.49,1.46,.15,.06,.52,dark);
    }
    part(-1.55,-.56,1.76,2.9,1.2,.98,metal);
    part(-1.38,-.47,2.74,1.08,1.1,.92,dark);
    part(-1.52,-.6,3.66,1.36,1.36,.13,metal);
    part(.3,-.32,2.74,.17,.17,.91,metal);
    part(1.5,-1.4,1.48,.24,2.8,1.17,metal);
    part(1.76,-1.5,1.42,.25,3,.18,trim);
    return;
  }
  const scale=model===1?.77:model===2?.69:1;
  const casting=(u:number,v:number,z:number,w:number,d:number,h:number,c:number)=>
    part(u*scale,v*scale,1.42+z*scale,w*scale,d*scale,h*scale,c);
  const wheels=(side:number)=>{
    for(const end of [-1,1]){
      const r=model===2?.38:end===1&&model===1?.39:.65;
      const x=cx+end*1.13*scale, y=cy+side*.78*scale;
      for(const [size,color] of [[1,dark],[.56,trim],[.26,metal]])
        drawWorldPoly(g,Array.from({length:12},(_,i)=>({
          x:x+size*r*scale*Math.cos(i*Math.PI/6),y:y+side*size*.07,z:1.42+r*scale*(1+size*Math.sin(i*Math.PI/6)),
        })),color);
    }
  };
  wheels(-1);
  if(model===2) casting(-.78,-1.31,.13,1.6,2.62,.3,trim);
  casting(-1.24,-.61,.64,2.83,1.22,.71,metal);
  casting(-1.12,-.48,1.37,.7,.96,.19,dark);
  casting(-1.18,-.48,1.42,.18,.96,.64,dark);
  casting(.45,-.43,1.36,1.24,.86,.33,trim);
  if(model===1)casting(1.15,-.36,1.57,.14,.14,1.1,metal);
  if(model===2) {
    casting(-.18,-.06,1.33,.11,.12,.76,dark);
    casting(-.28,-.43,2.06,.15,.86,.09,trim);
    casting(-.38,-.43,2.06,.1,.86,.09,dark);
    for(let j=0;j<4;j++)casting(.65+j*.22,.43,1.42,.075,.035,.18,dark);
  }
  if(model===3) {
    casting(-1.3,-.58,1.36,1.12,1.16,1.2,dark);
    casting(-1.42,-.68,2.56,1.34,1.36,.2,metal);
    casting(1.66,-1.12,.08,.85,2.24,.14,trim);
    casting(1.62,-1.12,.19,.25,2.24,.97,metal);
  }
  wheels(1);
}
