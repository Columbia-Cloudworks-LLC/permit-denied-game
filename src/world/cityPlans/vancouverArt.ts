import type { Graphics } from 'pixi.js';
import { FLOOR_Z } from '../../game/constants';
import { drawFaceWindow, drawGroundPoly, drawIsoBox, drawOrientedIsoBox, drawWorldPoly, headingOffset } from '../../render/drawIso';
import type { DecorPiece } from '../../render/cityDecor';
import type { VehicleState } from '../../vehicle/types';
import type { Building } from '../../structure/types';
import type { Town } from '../town';
import { heightAt } from '../elevation';
import { depthKey, worldToScreen } from '../iso';

const porcelain=0xf6f4e9, zinc=0xc5dbe0, strait=0x295660, dark=0x1d353b;
type Front=NonNullable<Building['placeWall']>;

// Follow the actual lattice along each irregular snow line. A coarser sample
// is enough in the distant timber bands. Both are drawn only at map rebuild.
function northShore(g:Graphics,town:Town) {
  const h=(x:number,y:number)=>heightAt(town.terrain,x,y);
  const snow=town.groundCondition==='snow';
  const random=(i:number)=>{const r=Math.sin(i*1.0592)*49751;return r-Math.floor(r);};
  const blend=(a:number,b:number,t:number)=>{
    const mix=(k:number)=>Math.round(((a>>k)&255)*(1-t)+((b>>k)&255)*t);
    return mix(16)<<16 | mix(8)<<8 | mix(0);
  };
  // Irregular sampling breaks up the terrain lattice. Give adjacent faces
  // shared vertices and compute sunlight from the actual local slope.
  const vertex=(x:number,y:number)=>{
    const u=x+(x>0 && x<158?(random(x*43+y)-.5)*1.37:0);
    const v=y+(y>0 && y<34?(random(x+721*y)-.5)*1.4:0);
    const z=h(u,v);
    return {u,v,z,...worldToScreen(u,v,z)};
  };
  type Vertex=ReturnType<typeof vertex>;
  const face=(a:Vertex,b:Vertex,c:Vertex)=>{
    const x=(a.u+b.u+c.u)/3,y=(a.v+b.v+c.v)/3,z=(a.z+b.z+c.z)/3;
    const sat=(v:number)=>Math.max(0,Math.min(1,v));
    const sun=sat(.52+.49*(h(x-1,y)-h(x+1,y))+.18*Math.sin(x*.46+y*.71));
    const seam=Math.sin(.67*x-.43*y)+.66*Math.sin(1.78*x+.49*y)+random(x+11*y);
    const level=z+seam+(snow?5.65:0);
    const forest=blend(0x16403f,0x53805b,sun);
    const rock=blend(0x334758,0x849092,sun);
    const ice=blend(0x94b9cc,0xfffbe9,sun);
    const color=blend(blend(forest,rock,sat((level-7)/5)),ice,sat((level-14.65)/2.2));
    g.poly([a.x,a.y,b.x,b.y,c.x,c.y]).fill(color);
  };
  for(let y=0;y<34;y+=2) for(let x=0;x<158;x+=2) {
    const a=vertex(x,y),b=vertex(x+2,y),c=vertex(x+2,y+2),d=vertex(x,y+2);
    if(random(x*27+y)>.5){face(a,b,c);face(c,d,a);}
    else{face(b,c,d);face(d,a,b);}
  }
  // Group fir stands around the sheltered ravines below the rock line.
  for(let i=0;i<22;i++) for(let j=0;j<112;j++) {
    const seed=113*i+j,x=.5+j*1.395+random(seed),y=4+i*1.4+random(seed+99);
    const z=h(x,y),thicket=Math.sin(x*.29+y*.54)+Math.sin(y*.46-x*.7);
    if(z>10.25+2.3*thicket || z>8 && random(seed+17)<.6)continue;
    const a=worldToScreen(x,y,z),r=6.7+7*random(seed+304),t=(2.98+random(seed*73))*r;
    const lit=blend(0x204b42,0x47764f,random(seed*97));
    g.poly([a.x-r,a.y,a.x-.49*r,a.y-.4*t,a.x-.82*r,a.y-.4*t,a.x-.27*r,a.y-.69*t,
      a.x-.45*r,a.y-.69*t,a.x,a.y-t,a.x+.82*r,a.y-.4*t,a.x+.49*r,a.y-.4*t,a.x+r,a.y])
      .fill(seed%2?0x0e3235:0x153d38);
    g.poly([a.x,a.y-t,a.x+.82*r,a.y-.4*t,a.x+.49*r,a.y-.4*t,a.x+r,a.y,a.x-.2*r,a.y])
      .fill(snow?0xb9d2cb:lit);
  }
}

const apron:NonNullable<Town['placeGround']>=(g,town)=>{
  northShore(g,town);
  const tile=(x:number,y:number,w:number,d:number,tone:number)=>drawGroundPoly(g,x,y,w,d,tone);
  tile(44,49,26,2,0xbeb8ab);
  tile(51,51,19,25,0x968b7c);
  tile(17,71,20,10,0xb5afa0);
  tile(51,74.5,14,9,0x9d9488);
  for(let j=0;j<8;j++) {
    tile(51,74.5+j,14,.94,j%3?0xd9ccb7:0xb6aa99);
    for(const x of [52,64])tile(x,74.5+j,.22,.88,0xe5ad4c);
  }
  for(let j=0;j<27;j++) {
    for(const x of [44,65]) {
      tile(x,49+j,x===44?1.56:5,.96,j%4?0xd8cbb6:0xc4b49f);
      drawIsoBox(g,x===44?44:69.65,49+j,.35,.98,0,.47,zinc,0x616666,0x8d968f);
    }
  }
  for(let i=0;i<20;i++) {
    tile(17+i,71,.97,9.7,i%4?0x8a9888:0x728c7b);
    if(i%2===0)tile(17+i,71,.24,9.7,0xc0c1a5);
  }
  tile(88,65,7,11,0xa49d8c);
  for(let j=0;j<10;j++) tile(88.45,65+j,6.1,.9,j%4?0xcbbaa2:0x8b8176);
  for(let i=0;i<20;i++) {
    const x=71.4+i;
    tile(x,93, .97,2.9,0xb7af9e);
    for(let n=0;n<3;n++) drawIsoBox(g,x,93.13+n*.33,.99,.32,0,.44-.12*n,porcelain,0x846f57,0xad9576);
  }
  // Brick banding on Water Street. Tires stay on the original road surface.
  for(let x=96;x<158;x++) {
    for(const y of [95.35,101.38]) {
      tile(x,y,1,1.27,0x76473a);
      for(let j=0;j<3;j++)tile(x+.02,y+.43*j,.94,.37,(x+j)%3?0xb2785e:0x96543e);
    }
  }
  for(let i=0;i<21;i++) {
    tile(134+i,67,.975,8.7,0x8d867a);
    if(i%2)tile(134+i,67.1,.12,6.1,0xf3bd5c);
  }
};

const frontage:Front=(g,b,s,alpha,detail)=>{
  const side=s.dir==='south',c=b.cellSize,id=b.archetypeId;
  const first=side?s.gx0:s.gy0,last=side?s.gx1:s.gy1;
  const x=b.x+c*(s.gx0+Number(!side)),y=b.y+c*(s.gy0+Number(side));
  const length=c*(last-first+1),z=FLOOR_Z*s.floor;
  const rect=(u:number,w:number,h:number,t:number,color:number)=>
    drawFaceWindow(g,x,y,x+(side?length:0),y+(side?0:length),z,z+FLOOR_Z,
      u/length,(u+w)/length,h,h+t,color,alpha);
  const box=(u:number,w:number,h:number,t:number,d:number,top:number,face:number)=>
    drawIsoBox(g,x+(side?u:0),y+(side?0:u),side?w:d,side?d:w,z+h,t,top,face,face,alpha);
  const station=id==='vancouver-station',sails=id==='vancouver-sails';
  const old=b.x>95 && b.floors<9;
  const look=id==='vancouver-lookout';
  if(b.commandHq || b.monument)return;
  const trim=[0x14584d,0x803729,0x143952,0xb3823d][Math.floor(b.x*3)%4];
  if(old || station) {
    const brick=station?0x993f2c:[0x713d2a,0xa04b31,0xbe765a,0x88372b,0xa07857][Math.floor(b.x*1.13+b.y)%5];
    rect(0,length,0,1,brick);
    for(let i=first;i<=last;i++) {
      const u=(i-first)*c;
      rect(u+.11,c-.22,.13,.61,dark);
      rect(u+.19,c-.38,.22,.46,(i+s.floor)%6?0x587175:0xcc9a5c);
      rect(u+.11,c-.22,.53,.038,0x1f3636);
      if(detail || station) {
        rect(u+c*.5,.042,.12,.62,dark);
        box(u+.09,c-.18,.23,.11,.13,porcelain,0x99785a);
      }
      if(station && side && i>=3 && i<=12 && s.floor<2) {
        // Ten giant order columns, each bay attached to its own floor.
        rect(u,c,0,1,0x442924);
        rect(u+.04,c-.08,.02,.93,0x203339);
        for(let n=0;n<3;n++)rect(u+.07+n*.35,.29,.12,.76,!s.floor && i>=6 && i<=9?0xe4b36b:0x3d5558);
        const shaft=(w:number,h:number,t:number,face:number)=>drawIsoBox(g,x+u+(c-w)*.5,y+.65-w*.5,
          w,w,z+h,t,porcelain,face,0xd8cbb4,alpha);
        shaft(.33,0,FLOOR_Z,0xf7ebd4);
        shaft(.41,s.floor?1.68:.34,.18,0xb39b7c);
        shaft(.53,s.floor?1.86:0,.34,0xe2d0b7);
        if(s.floor) {
          box(u,c,2.12,.21,1.02,porcelain,0xad8561);
          box(u,c,2.23,.12,1.13,porcelain,0xebe3d5);
          for(let k=0;k<3;k++)box(u+k*.37,.15,1.99,.13,.95,porcelain,0xf3d9b8);
        }
      } else if(!s.floor) {
        box(u,.12,0,2.2,.15,porcelain,trim);
        box(u,c,1.89,.17,.62,trim,dark);
      } else {
        const ornate=station || Math.round(b.x)%3!==0;
        if(ornate) {
          box(u,.1,0,FLOOR_Z,.17,0xc69167,brick);
          box(u+.13,c-.26,1.7,.16,.16,porcelain,0xaa7456);
          box(u+.23,c-.46,1.86,.11,.14,porcelain,0xb28357);
          box(u+.47,.21,1.91,.13,.2,porcelain,0xe8cea5);
        } else box(u+.08,c-.17,1.74,.11,.19,porcelain,0x795442);
      }
    }
    if(s.floor===b.floors-1) {
      box(0,length,2.04,.29,.36,porcelain,0x9c8465);
      box(0,length,2.27,.13,.51,porcelain,station?0xead8bb:brick);
    }
    return;
  }
  const rail=id==='residence-tower' || id==='apartment-tower';
  const band=sails?porcelain:look?0xd9cebf:rail?0xc2dbd7:0x82b6bc;
  if(!sails && !look && b.floors<6)return;
  const tones=look?[0x354d57,0x40535e,0x324349]:side?[0x295866,0x397989,0x477684]:[0x639c9b,0x80aba7,0x4e8585];
  for(let i=first;i<=last;i++) {
    const u=(i-first)*c;
    rect(u,c,0,1,tones[(i+Math.floor(s.floor/4))%3]);
    rect(u,c,.78,.05,band);
    if(look || sails || detail) box(u,look?.32:.085,0,FLOOR_Z,.14,band,look?0xb4a994:strait);
    if(rail && (i<2 || i>4)) {
      box(u,c,.04,.13,.46,porcelain,band);
      box(u,c,.75,.08,.46,band,strait);
    }
  }
  if(sails || rail || s.floor===0 || s.floor===b.floors-1)
    box(0,length,2.17,.16,sails?.37:.18,porcelain,band);
};

// A saddle surface rises from the low eaves to five glazed mast heads.
// Keep the fabric on the exact supporting deck for each four-bay module.
function sails(b:Building):NonNullable<Building['placeRoof']> {
  return (g,d,alpha)=>{
    if(d.floor!==2 || d.gx0!==0 || d.gx1!==9)return;
    const length=4*b.cellSize, width=10*b.cellSize;
    for(let n=0;n<5;n++) {
      if(d.gy0>4*n || d.gy1<4*n+3)continue;
      const y=b.y+n*length;
      const p=(u:number,v:number,h:number)=>({x:b.x+width*u,y:y+length*v,z:d.z+h});
      const tip=p(.19,.39,4.96);
      drawIsoBox(g,tip.x-.09,tip.y-.09,.18,.18,d.z,5.15,porcelain,dark,strait,alpha);
      // Tensioned fabric sags between the mast and long outside edge.
      // A sharply lit standing seam leads down each opposing panel.
      const ridge=(u:number)=>p(.19+.81*u,.39+.33*u*u,.43+4.53*(1-u)**2);
      const far=(u:number)=>p(.19+.81*u,0,.18+.3*u*u);
      const near=(u:number)=>p(.19+.81*u,1,.18+.12*(1-u)**2);
      drawWorldPoly(g,[p(0,0,.16),far(0),tip,p(0,.52,.61)],0xb1c9d3,alpha);
      drawWorldPoly(g,[p(0,.52,.61),tip,near(0),p(0,1,.14)],0xfbfdfb,alpha);
      for(let i=0;i<7;i++) {
        const u=i/7,v=(i+1)/7,a=ridge(u),e=ridge(v);
        drawWorldPoly(g,[far(u),far(v),e,a],i<2?0xc5d9df:0xdce8e9,alpha);
        drawWorldPoly(g,[a,e,near(v),near(u)],i<2?0x90b0c1:i<4?0xa9c8d6:0xc2d6dd,alpha);
        drawWorldPoly(g,[a,e,{...e,y:e.y+.14},{...a,y:a.y+.14}],0xffffff,alpha);
      }
      drawWorldPoly(g,[tip,near(0),p(.19,1,.59),ridge(.43)],0xf9faf7,alpha);
      drawWorldPoly(g,[tip,near(0),p(.20,1,.33)],dark,alpha);
      drawWorldPoly(g,[tip,p(.19,0,.18),p(.205,0,.18)],0x517484,alpha);
    }
  };
}

function lookout(b:Building):NonNullable<Building['placeRoof']> {
  return (g,d,alpha)=>{
    if(d.floor!==14 || d.gx0!==3 || d.gx1!==4 || d.gy0!==3 || d.gy1!==4)return;
    const x=b.x+4*b.cellSize,y=b.y+4*b.cellSize;
    const ring=(n:number,r:number,h:number)=>({x:x+r*Math.cos(n*Math.PI/12),y:y+r*Math.sin(n*Math.PI/12),z:d.z+h});
    const skirt=(z:number,h:number,r:number,R:number,color:number,shadow:number)=>{
      for(let i=-3;i<9;i++)drawWorldPoly(g,[ring(i,r,z),ring(i+1,r,z),ring(i+1,R,z+h),ring(i,R,z+h)],i<3?color:shadow,alpha);
    };
    skirt(-.47,.72,1.6,3.5,0xaa9d8a,0x725e52);
    skirt(.25,.36,3.5,3.89,porcelain,0xe3d6c5);
    skirt(.61,1.81,3.89,4,0x265a6c,0x1e394b);
    for(let i=-3;i<9;i++) {
      drawWorldPoly(g,[ring(i+.11,3.94,1.1),ring(i+.96,3.94,1.1),ring(i+.96,4,2.23),ring(i+.11,4,2.23)],
        i===0 || i===8?0xffcf7d:i<3?0x80b7c4:0x397793,alpha);
      drawWorldPoly(g,[ring(i,3.91,.61),ring(i+.11,3.91,.61),
        ring(i+.11,4,2.42),ring(i,4,2.42)],0xc0d6d6,alpha);
    }
    skirt(2.42,.19,4,4.13,dark,0x151d25);
    skirt(2.61,.41,4.13,4.13,porcelain,0xc5bcae);
    const lid=(r:number,z:number,R:number,Z:number,a:number,c:number)=>{
      for(let i=0;i<24;i++)drawWorldPoly(g,[ring(i,r,z),ring(i+1,r,z),
        ring(i+1,R,Z),ring(i,R,Z)],i<4||i>18?a:c,alpha);
    };
    lid(4.13,3.02,3.62,3.17,0xe7dbc7,0xada99f);
    lid(3.62,3.17,1.68,3.21,0xafa694,0xa09889);
    skirt(3.21,.32,1.68,1.68,0x435054,0x374040);
    lid(1.68,3.53,0,3.58,0xf0e9d4,0xe0d4c0);
    drawIsoBox(g,x-.13,y-.13,.26,.26,d.z+3.58,1.24,porcelain,strait,zinc,alpha);
    drawIsoBox(g,x-.17,y-.17,.34,.34,d.z+4.82,.23,0xfba889,0x942a21,0xc75443,alpha);
  };
}

function steamClock(g:Graphics,x:number,y:number,z:number,time:number) {
  const box=(r:number,base:number,h:number,color:number)=>
    drawIsoBox(g,x-r,y-r,2*r,2*r,z+base,h,0xe2ae55,color,color);
  box(.49,0,.49,dark);
  box(.36,.49,1.75,0x8b4d25);
  box(.51,2.24,.16,0x4e2b19);
  box(.44,2.4,1.09,0x543323);
  for(const side of [true,false]) {
    const p=worldToScreen(x+(side?0:.45),y+(side?.45:0),z+2.95);
    g.circle(p.x,p.y,6).fill(0xffe098);
    g.poly([p.x-1,p.y-4,p.x+1,p.y,p.x+3,p.y+1,p.x,p.y+1]).fill(dark);
  }
  box(.54,3.49,.21,0x552e22);
  for(let n=0;n<5;n++) {
    const dx=.22*Math.cos(n*1.25),dy=.22*Math.sin(n*1.25);
    drawIsoBox(g,x+dx,y+dy,.09,.09,z+3.7,.69+.18*Math.sin(n),porcelain,0x8d6036,0xc1843a);
  }
  for(let i=0;i<5;i++) {
    const t=((time+i*.53)%3)/3,p=worldToScreen(x+t*t,y+.07*Math.sin(6*i+t),z+4.34+2.05*t);
    g.circle(p.x,p.y,2+t*7).fill({color:porcelain,alpha:.43*(1-t)});
  }
}

// Dress the original sun deck, twin pilot houses and funnel, following
// the live hull when the lines part. Leave damaged parts to the simulation.
function harbourFerry(g:Graphics,v:VehicleState) {
  const box=(u:number,w:number,l:number,d:number,z:number,h:number,top:number,side:number)=>{
    const p=headingOffset(v.x,v.y,v.heading,u,w);
    drawOrientedIsoBox(g,p.x,p.y,v.heading,l,d,v.elev+z,h,top,side,side);
  };
  const blue=0x155882;
  for(const sign of [-1,1]) {
    const w=sign*1.49;
    box(0,w,8.09,.09,1.81,.19,porcelain,blue);
    for(let i=-4;i<=4;i++)box(i,w,.045,.05,2,.32,zinc,porcelain);
    box(0,w,8.09,.055,2.32,.047,porcelain,zinc);
    for(let i=0;i<3;i++)box(sign*(1.06+i*.38),.48,.27,.92,1.94,.21,0xec9a3a,0xa84723);
  }
  for(const sign of [-1,1]) {
    const u=sign*2.75;
    box(u,0,1.14,1.59,2.31,.18,porcelain,blue);
    box(u,0,1.1,1.54,2.49,.49,0x468798,0x153c50);
    for(const side of [-1,1])box(u,side*.78,.065,.05,2.49,.49,zinc,zinc);
    box(u,0,1.29,1.81,2.98,.12,porcelain,blue);
    box(u,0,.07,.07,3.1,.57,porcelain,dark);
    box(u,0,.09,.52,3.62,.07,porcelain,zinc);
  }
  box(0,0,.82,.96,2.27,.52,blue,blue);
  box(0,0,.82,.96,2.79,.19,porcelain,porcelain);
  box(0,0,.84,.98,2.98,.19,dark,blue);
}

export function dress(town:Town) {
  town.placeGround=apron;
  town.placeDecor=(site,_dozer,t)=>{
    const x=120.6,y=102.35,z=heightAt(site.terrain,x,y);
    const pieces:DecorPiece[]=[{x:x-1,y:y-1,w:2,d:2,h:z+7,cmd:{depth:depthKey(x+.45,y+.45,z+4),run:g=>steamClock(g,x,y,z,t)}}];
    for(const v of site.vehicles) {
      if(!v.afloat || v.status!=='operational' || v.parts.some(p=>p.detached || p.damage>.05))continue;
      pieces.push({x:v.x-6,y:v.y-6,w:12,d:12,h:4,cmd:{
        depth:depthKey(v.x,v.y,v.elev+.25)+.001,run:g=>harbourFerry(g,v),
      }});
    }
    return pieces;
  };
  for(const b of town.buildings) {
    b.placeWall=frontage;
    if(b.archetypeId==='vancouver-sails')b.placeRoof=sails(b);
    if(b.archetypeId==='vancouver-lookout')b.placeRoof=lookout(b);
  }
}
