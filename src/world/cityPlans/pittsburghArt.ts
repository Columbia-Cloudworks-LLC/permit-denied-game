import type { Graphics } from 'pixi.js';
import type { DecorPiece } from '../../render/cityDecor';
import { drawFaceWindow, drawGroundPoly, drawOrientedGround, drawIsoBox, drawWorldPoly } from '../../render/drawIso';
import type { Building } from '../../structure/types';
import type { Town } from '../town';
import { heightAt } from '../elevation';
import { depthKey } from '../iso';
import { FLOOR_Z } from '../../game/constants';
import { crossings } from './pittsburgh';

const amber=0xf0aa14, gilt=0xffdf5c, steel=0x384b50, bronze=0x995916, limestone=0xd1bea3;
type End = {x:number;y:number;z:number};
type Crossing = typeof crossings[number];

// Extrude members between world-space nodes. Diagonal braces and hangers
// both retain a shaded edge, even when a rib goes almost vertical.
function member(g:Graphics, a:End,b:End,w:number,h:number,top:number,side:number,alpha:number) {
  const dx=b.x-a.x,dy=b.y-a.y,len=Math.hypot(dx,dy);
  if(len<.001) {
    drawIsoBox(g,a.x-w/2,a.y-w/2,w,w,Math.min(a.z,b.z),Math.abs(a.z-b.z),top,side,top,alpha);
    return;
  }
  const edge=(p:End,s:number,d=0)=>({x:p.x+s*.5*w*dy/len,y:p.y-s*.5*w*dx/len,z:p.z-d});
  const near=dy>=dx?1:-1;
  drawWorldPoly(g,[edge(a,near,h),edge(b,near,h),edge(b,near),edge(a,near)],side,alpha);
  drawWorldPoly(g,[edge(a,1),edge(b,1),edge(b,-1),edge(a,-1)],top,alpha);
}

function span(g:Graphics,b:Crossing,index:number,alpha:number) {
  const {x,from,to,z,name}=b, tie=name==='Clemente', lens=name==='Smithfield';
  const paint=lens?0x829fac:amber, top=lens?0xb8cdd1:gilt, side=lens?0x415969:bronze;
  const half=tie||lens?2.68:3.15;
  const v=(i:number)=>from+(to-from)*i/12;
  const rise=(i:number)=>{
    if(tie) return i<=2 || i>=10 ? 1.9+Math.min(i,12-i)*3.8 : 2.45+7.05*((i-6)/4)**2;
    return (lens?4.3:1.0)+(lens?3.05:9.4)*i*(12-i)/36;
  };
  const rib=(i:number,s:number,down=0)=>({x:x+half*s,y:v(i),z:z+rise(i)-down});
  const seat=(i:number,s:number,h:number)=>({x:x+half*s,y:v(i),z:z+h});
  const n=index+1, i=index;
  for(const s of [-1,1]) {
    const u=x+s*half;
    const arch=(k:number)=>rib(k,s), base=(k:number,h=0)=>seat(k,s,h);
    // Continuous tie beam, knee brackets and expansion pads at the seats.
    member(g,base(i,.33),base(n,.33),.51,.59,paint,side,alpha);
    member(g,base(i,1.08),base(n,1.08),.13,.13,top,side,alpha);
    member(g,base(i,.33),base(i,1.08),.105,.12,paint,side,alpha);
    if(!i || n===12) {
      const y=!i?from:to;
      drawIsoBox(g,u-.77,y-.86,1.54,1.72,0,1.33,limestone,0x847865,0xafa18d,alpha);
      drawIsoBox(g,u-.49,y-.48,.98,.96,1.33,.48,paint,side,paint,alpha);
    }
    member(g,base(i,.32),arch(i),tie?.135:.105,.2,paint,side,alpha);
    if(tie && (i===2 || i===10)) {
      drawIsoBox(g,u-.45,v(i)-.34,.9,.68,z,10.35,top,side,paint,alpha);
      drawIsoBox(g,u-.56,v(i)-.46,1.12,.92,z+10.35,.35,top,side,paint,alpha);
      member(g,base(i,9.3),seat(i,-s,9.3),.42,.52,paint,side,alpha);
    }
    if(lens) {
      const low=(k:number)=>base(k,4.3-3*k*(12-k)/36);
      member(g,low(i),low(n),.34,.41,top,side,alpha);
      member(g,i<6?low(i):arch(i),i<6?arch(n):low(n),.16,.23,paint,side,alpha);
    }
    const width=tie?.29:.55, h=tie?.36:.87;
    member(g,arch(i),arch(n),width,h,top,side,alpha);
    member(g,rib(i,s,.12),rib(n,s,.12),width+.035,h-.24,paint,paint,alpha);
    if(!lens && !tie) {
      member(g,rib(i,s,.72),rib(n,s,.72),width+.1,.135,top,side,alpha);
      drawIsoBox(g,u-.34,v(i)-.14,.68,.28,z+rise(i)-.94,.99,top,side,paint,alpha);
    }
  }
  if(!tie && i>=2 && i<=10) {
    member(g,rib(i,-1,.16),rib(i,1,.16),.33,.37,top,side,alpha);
    if(i<10) {
      member(g,rib(i,-1,.17),rib(n,1,.17),.18,.17,paint,side,alpha);
      member(g,rib(i,1,.17),rib(n,-1,.17),.18,.17,paint,side,alpha);
    }
  }
}

function funicular(g:Graphics,x:number,y:number,z:number,alpha:number) {
  const box=(u:number,v:number,w:number,d:number,h:number,r:number,top:number,side:number)=>
    drawIsoBox(g,x+u,y+v,w,d,z+h,r,top,side,side,alpha);
  for(let i=0;i<5;i++) box(-.84,-1.8+i*.72,1.68,.72,-1.07+i*.21,1.1-i*.21,steel,0x25333a);
  box(-1.09,-2,2.18,4,0,2.11,0x873125,0xab3423);
  box(-1.13,-2.04,2.26,4.08,.74,.09,0xdeaf64,0xffcb75);
  for(let i=0;i<6;i++) box(1.09,-1.93+i*.65,.03,.51,.89,.94,limestone,0x243e49);
  for(let i=0;i<3;i++) box(-.94+i*.65,2,.54,.04,.89,.94,limestone,0x273940);
  box(-1.2,-2.13,2.4,4.26,2.11,.21,0xefdbb9,0x6d331f);
  box(-.72,-1.58,1.44,3.16,2.32,.24,0xba6237,0x63342d);
}

const structures:NonNullable<Town['placeDecor']>=(town,dozer,clock)=>{
  const pieces:DecorPiece[]=[];
  const add=(x:number,y:number,w:number,d:number,h:number,run:(g:Graphics)=>void)=>
    pieces.push({x,y,w,d,h,cmd:{depth:depthKey(x+w,y+d,h),run}});
  for(const b of crossings) for(let i=0;i<12;i++) {
    const d=(b.to-b.from)/12, y=b.from+i*d;
    const near=Math.abs(dozer.x-b.x)<5 && Math.abs(dozer.y-y)<6;
    add(b.x-4,y,8,d,13,g=>span(g,b,i,near?.27:1));
  }
  const phase=Math.max(-1,Math.min(1,1.14*Math.cos(clock*.23)));
  for(const s of [-1,1]) {
    const x=40+s*1.66,y=159+phase*s*13.25;
    const rise=heightAt(town.terrain,x,y+1.85);
    const near=Math.abs(dozer.x-x)<3 && Math.abs(dozer.y-y)<5;
    add(x-1.24,y-2.12,2.48,4.24,rise+3,g=>funicular(g,x,y,rise+.21,near?.3:1));
  }
  return pieces;
};

const point: NonNullable<Town['placeGround']>=g=>{
  // The peninsula is a wedge of formal paths with broad limestone stairs
  // descending on the Monongahela. Keep the walks on their own riverbank.
  const paving=(x:number,y:number,dx:number,dy:number,w:number,tint:number)=>{
    const n=Math.ceil(Math.hypot(dx,dy)/1.7);
    for(let i=0;i<n;i++) {
      const u=(i+.5)/n;
      drawOrientedGround(g,x+u*dx,y+u*dy,Math.atan2(dy,dx),Math.hypot(dx,dy)/n-.025,w,tint);
    }
  };
  for(const s of [-1,1]) {
    paving(51,80+s*6.8,24,s*8.8,1.9,0xb9aa8e);
    paving(56,80+s*3.5,21,s*5.2,1.5,0xe1cfac);
    paving(74,80+s*2.5,0,s*12.2,1.7,0xaca08e);
    paving(66,80+s*2,4,s*10.6,1.06,0xa59c87);
  }
  for(const y of [36,125]) {
    const north=y===36;
    paving(5,north?56:105,36,north?-2:3,1.7,0xbcb096);
    paving(41,north?54:108,32,north?-18:17,1.9,0xb9b29b);
  }
  for(let i=0;i<5;i++) {
    paving(89,95.5+.48*i,46,4.8,.44,i%2?0x9d947f:0xb6ac94);
    paving(90,63-.41*i,16,-5.55,.4,i%2?0x998e7d:0xb9ac92);
  }
  for(let i=0;i<18;i++) {
    const x=89+i*2.6;
    drawGroundPoly(g,x,94.3+.106*(x-89),1.93,.12,0xe4cd89);
  }
  for(const [x,y,w,d] of [[86,72,22,15.3],[91,59.3,17.4,6.7],[116,72.5,22.8,14.8],[116,56.7,19.5,9.4]]) {
    drawGroundPoly(g,x,y,w,d,0x877d6e);
    const n=Math.floor(w/1.73);
    for(let i=0;i<n;i++) drawGroundPoly(g,x+i*w/n,y+.08,w/n-.04,d-.16,i%2?0xbbae99:0xc8baa4);
  }
  for(const b of crossings) {
    // Same north and south shoes on every approach. Each slab follows the
    // actual road crossfall. Expansion seams end at the flare of the bank.
    for(const s of [-1,1]) {
      const x=b.x+(s<0?-4.72:2.75);
      for(let y=b.from-1;y<=b.to;y+=1) {
        drawGroundPoly(g,x,y,1.97,.97,0x827b6d);
        drawGroundPoly(g,x+.13,y+.03,1.71,.89,0xb2a895);
      }
    }
    for(const y of [b.from,b.to]) {
      drawGroundPoly(g,b.x-2.76,y-.11,5.52,.22,0x20262b);
      drawGroundPoly(g,b.x-2.76,y,5.52,.06,0x8c8b88);
    }
  }
  // Limestone around the circular basin and a fan of footpaths.
  for(let i=0;i<32;i++) {
    const p=(a:number,r:number)=>({x:50+r*Math.sin(a*Math.PI/16),y:80+r*Math.cos(a*Math.PI/16),z:0});
    drawWorldPoly(g,[p(i,4.5),p(i+.97,4.5),p(i+.97,6.95),p(i,6.95)],i%4?0xd5cbae:0xc6b796);
    drawWorldPoly(g,[p(i,4.52),p(i+.98,4.52),p(i+.98,4.85),p(i,4.85)],0x827865);
  }
  drawGroundPoly(g,56.8,79.2,3.2,1.6,limestone);
  // Cable beds and sleepers climb in profile from Carson to Grandview.
  drawGroundPoly(g,36.65,143,6.7,32,0x544c47);
  for(let i=0;i<40;i++) drawGroundPoly(g,36.8,143+i*.8,6.4,.33,0x8b7359);
  for(const x of [37.64,39.04,40.96,42.36]) {
    drawGroundPoly(g,x-.16,143,.32,32,0x30343d);
    drawGroundPoly(g,x-.07,143,.12,32,0xe7d9bf);
  }
  for(let i=0;i<45;i++) drawGroundPoly(g,43.89,143+i*.71,1.25,.66,i%3?0xb1a287:0xc4b697);
  // Stone pavement across Market Square and alternating platform ribs.
  for(let i=0;i<8;i++) for(let j=0;j<5;j++)
    drawGroundPoly(g,116+i,73+j,.965,.96,(i+j)%3?0xa77b5f:0x94624c);
  for(let i=0;i<18;i++) {
    drawGroundPoly(g,117+i,147,1,1.2,0x726c64);
    drawGroundPoly(g,117+i,147.9,.88,.15,0xd7a453);
  }
};

type Front = NonNullable<Building['placeWall']>;
function bay(...[g,b,s,alpha]:Parameters<Front>) {
  const south=s.dir==='south', c=b.cellSize;
  const x=b.x+(s.gx0+Number(!south))*c,y=b.y+(s.gy0+Number(south))*c;
  const length=c*(1+(south?s.gx1-s.gx0:s.gy1-s.gy0)),z=s.floor*FLOOR_Z;
  const strip=(u:number,w:number,h:number,t:number,color:number)=>
    drawFaceWindow(g,x,y,x+(south?length:0),y+(south?0:length),z,z+FLOOR_Z,
      u/length,(u+w)/length,h,h+t,color,alpha);
  const box=(u:number,w:number,h:number,t:number,d:number,top:number,side:number)=>
    drawIsoBox(g,x+(south?u:0),y+(south?0:u),south?w:d,south?d:w,z+h,t,top,side,side,alpha);
  return {south,length,strip,box,c};
}

/** Stock rowhouse window hoods, stone sills, recessed bays and a cornice.
 * The span is always a surviving part of the current floor. */
export const brickFrontage:Front=(...args)=>{
  const [,b,s,,detail]=args;
  const {south,length,strip,box,c}=bay(...args);
  if(b.commandHq || b.monument || (south?s.gy0!==b.d-1:s.gx0!==b.w-1)) return;
  const freight=b.archetypeId==='pittsburgh-freight';
  const brick=freight?0x953a2b:[0x93452b,0x77362c,0xa25538,0x985e47,0x935038][Math.floor(b.x+b.y*3)%5];
  const dark=south?0x3f3832:0x5b5044;
  strip(0,length,.78,.22,brick);
  strip(0,length,0,.12,brick);
  for(let u=0;u<length-.02;u+=c) {
    const i=Math.round(u/c)+(south?s.gx0:s.gy0);
    if(s.floor || freight) {
      strip(u,c,.11,.69,brick);
      strip(u+.17,c-.29,.14,.58,0x182832);
      strip(u+.22,c-.39,.19,.47,(i+s.floor)%4?0x577181:0xc59964);
      strip(u+.15,c-.24,.48,.043,dark);
      if(detail || freight) box(u+.12,c-.2,.27,.11,.12,limestone,dark);
      box(u+.13,c-.2,1.69,.13,.13,limestone,0x6e5145);
      if(detail) box(u+.33,c-.59,1.82,.09,.12,limestone,0x8d6a50);
    }
    if(freight) {
      box(u,.15,.01,2.3,.22,limestone,brick);
      if(!s.floor) {
        box(u,c,1.93,.16,.86,0x32635c,0x1d4239);
        box(u,.115,.02,1.91,.12,steel,dark);
      }
    }
    if(s.floor===b.floors-1 && detail) box(u+.13,.21,2,.25,.16,limestone,dark);
  }
  if(s.floor===b.floors-1) box(0,length,2.15,.19,.24,limestone,dark);
};

const crystal:Front=(...args)=>{
  const [,b,s,,detail]=args;
  const {south,length,strip,box,c}=bay(...args);
  const ppg=b.archetypeId==='pittsburgh-glass';
  const gulf=b.archetypeId==='setback-office-tower';
  const bank=b.archetypeId==='plaza-office-tower';
  const pent=b.archetypeId==='needle-office';
  const line=ppg?0xb4c8ca:gulf?0xe2c08c:bank?0x649190:pent?0xacc4cd:0x839091;
  strip(0,length,0,1,south?0x314852:0x586e72);
  for(let u=0;u<length-.01;u+=c) {
    const i=Math.round(u/c)+(south?s.gx0:s.gy0);
    const color=ppg ? (south?[0x396177,0x517991,0x486c7d]:[0x72a1ab,0x6b949c,0x8cb3ba])
      : gulf ? [0x937359,0x8c7464,0xa2896e] : bank ? [0x1b4c54,0x255760,0x426b75]
      : pent ? [0x395169,0x4a6075,0x3d5061] : [0x35393d,0x444849,0x4b4644];
    strip(u+.015,c-.03,.06,.89,color[(i+Math.floor(s.floor/4))%3]);
    if(gulf) {
      strip(u,.24,.01,.99,line);
      strip(u+.22,c-.28,.21,.61,0x33434c);
      strip(u+.56,.1,.08,.81,line);
    } else if(bank || pent) strip(u+.08,pent?.21:.09,0,1,line);
    else strip(u+.04,c-.08,.62,.06,line);
    if(detail) strip(u+.5*c,.048,.03,.91,steel);
    if(i===0 || i===b.w-1 || !s.floor || (ppg && s.floor>12)) box(u,.135,0,FLOOR_Z,.18,line,south?steel:0x6c8c96);
    else strip(u,.07,.01,.99,line);
  }
  if(s.floor===1 || s.floor===b.floors-1 || (gulf && s.floor%6===0) || (ppg && s.floor===13)) box(0,length,2.12,.21,.24,line,steel);
};

function pinnacles(b:Building):NonNullable<Building['placeRoof']> {
  return (g,d,alpha,snow)=>{
    if(d.floor!==15 && d.floor!==13) return;
    const high=d.floor===15;
    const count=high?2:1;
    for(let i=d.gx0;i+count-1<=d.gx1;i+=count) for(let j=d.gy0;j+count-1<=d.gy1;j+=count) {
      if(!high && i!==6 && j!==6 && i!==0 && j!==0) continue;
      const p=(u:number,v:number,h:number)=>({x:b.x+(i+u*count)*b.cellSize,
        y:b.y+(j+v*count)*b.cellSize,z:d.z+h});
      const crown=p(.5,.5,high?3.68:1.96);
      drawWorldPoly(g,[p(0,1,0),p(1,1,0),crown],snow?0xc6d7dc:0x28596d,alpha);
      drawWorldPoly(g,[p(1,0,0),p(1,1,0),crown],snow?0xeff8fd:0x91bdc0,alpha);
      member(g,p(1,1,.06),crown,.085,.08,0xe7fbfc,steel,alpha);
    }
  };
}

export function dress(town:Town) {
  town.placeGround=point;
  town.placeDecor=structures;
  for(const b of town.buildings) {
    if(b.commandHq || b.monument) continue;
    b.placeWall=b.floors>=8?crystal:brickFrontage;
    if(b.archetypeId==='pittsburgh-glass') b.placeRoof=pinnacles(b);
  }
}
