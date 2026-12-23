import type { Graphics } from 'pixi.js';
import type { Building, Prop } from '../structure/types';
import type { Town } from '../world/town';
import { depthKey } from '../world/iso';
import { binderHit } from '../game/boilNotice';
import { drawFaceWindow, drawIsoBox, drawWorldPoly } from './drawIso';
import { LETTERS } from './facadeDetails';
import { shade } from './palette';

function box(g:Graphics,x:number,y:number,z:number,w:number,d:number,h:number,c:number,a=1) {
  drawIsoBox(g,x,y,w,d,z,h,shade(c,1.15),c,shade(c,.76),a);
}

function lettering(g:Graphics,x:number,y:number,z:number,text:string,unit:number,c:number) {
  for (let i=0;i<text.length;i++) {
    const glyph=LETTERS[text[i]];
    for (let k=0;k<15;k++) if (glyph[k]==='1') {
      const u=x+(i*4+k%3)*unit, v=z+(4-Math.floor(k/3))*unit*1.45;
      drawFaceWindow(g,u,y,u+unit,y,v,v+unit*1.45,0,1,0,1,c,1);
    }
  }
}

function notice(g:Graphics,p:Prop) {
  const x=p.x+p.w/2,y=p.y+p.d/2,z=p.elev;
  box(g,x-.09,y-.09,z,.18,.18,2.58,0x65513e);
  box(g,x-.85,y,z+.86,1.7,.1,1.55,0x835933);
  box(g,x-.79,y+.1,z+.92,1.58,.03,1.43,0xffce54);
  box(g,x-.78,y+.14,z+2.14,1.56,.025,.19,0xa43726);
  lettering(g,x-.60,y+.16,z+1.56,'BOIL',.08,0x392f27);
  lettering(g,x-.65,y+.16,z+1.02,'1 MIN',.068,0x553b25);
  for (const u of [-.73,.68]) box(g,x+u,y+.14,z+2.19,.06,.04,.06,0xb9ae92);
}

// The tank rotates around its lower rim. Paint the visible half-cylinder
// from the rear panels forward, including the two steel retaining bands.
function tank(g:Graphics,p:Prop) {
  const fresh=p.waterFixture==='reserve', paint=fresh?0x248bb7:0xa04d2a;
  const x=p.x+p.w/2,y=p.y+p.d/2, r=1.29;
  const {x:dx,y:dy}=p.tipDirection ?? {x:1,y:0};
  const angle=(p.tipProgress??0)**2*Math.PI/2, cos=Math.cos(angle), sin=Math.sin(angle);
  const point=(i:number,h:number,radius=r)=>{
    const u=radius*Math.cos(i*Math.PI/8), v=radius*Math.sin(i*Math.PI/8);
    return {x:x+dx*(u*cos+h*sin)-dy*v,y:y+dy*(u*cos+h*sin)+dx*v,
      z:p.elev+.08+(r-u)*sin+h*cos};
  };
  const indices=Array.from({length:16},(_,i)=>i);
  const ring=(h:number,radius:number,c:number)=>drawWorldPoly(g,indices.map(i=>point(i,h,radius)),c);
  for (const i of indices) {
    const a=(i+.5)*Math.PI/8;
    const light=(dx+dy)*Math.cos(a)*cos+(dx-dy)*Math.sin(a)-Math.cos(a)*sin;
    if (light<0) continue;
    const strip=(lo:number,hi:number,c:number)=>drawWorldPoly(g,
      [point(i,lo),point(i+1,lo),point(i+1,hi),point(i,hi)],shade(c,.69+.32*light));
    strip(0,3.4,paint);
    if (!fresh && i%3===0) strip(1.9-i%4*.37,3.3,0x753b29);
    for (const h of [.2,1.36,3.05]) strip(h,h+.12,fresh?0xc5e3e8:0x504541);
  }
  ring(3.4,r,fresh?0xa6dce7:0x6e4835);
  ring(3.43,r-.12,fresh?0x459cc0:0xb8683d);
  ring(3.48,.47,0x3b464e);
  ring(3.55,.38,0x919d98);
  if (!p.broken) {
    box(g,x-.93,y+1.29,p.elev+1.57,1.86,.04,.93,0xf4e8bd);
    lettering(g,x-.81,y+1.34,p.elev+1.76,fresh?'1000 L':'EMPTY',.07,0x233644);
  }
}

const wall: NonNullable<Building['placeWall']> = (g,b,s,alpha) => {
  const clean=b.archetypeId==='uc-fill', south=s.dir==='south', cs=b.cellSize;
  const x=b.x+(s.gx0+Number(!south))*cs,y=b.y+(s.gy0+Number(south))*cs;
  const start=south?s.gx0:s.gy0, n=(south?s.gx1:s.gy1)+1-start;
  const panel=(u:number,v:number,w:number,h:number,c:number)=>
    drawFaceWindow(g,x,y,x+(south?n*cs:0),y+(south?0:n*cs),0,2.35,
      u/n,(u+w)/n,v,v+h,south?c:shade(c,.77),alpha);
  panel(0,0,n,1,clean?0xd7eef0:0x997f66);
  for (let i=0;i<n;i++) {
    const k=start+i;
    for (let j=0;j<5;j++) {
      panel(i+j*.2,0,.033,1,clean?0xabcad0:0x675b4b);
      if (!clean) panel(i+j*.2,.06,.08,((k*13+j*7)%11)*.036,0x80452c);
    }
    if (south && clean && k>=1 && k<=4) {
      panel(i+.04,.18,.92,.57,0x14607d);
      // Translucent jugs under four stainless taps, with a return shelf.
      const u=x+(i+.5)*cs;
      box(g,u-.54,y,.31,1.08,.57,.12,0x627f87,alpha);
      box(g,u-.27,y+.05,.43,.54,.45,.61,0x45a5ce,alpha);
      box(g,u-.19,y+.1,1.04,.38,.35,.1,0x86d2ec,alpha);
      box(g,u-.11,y+.16,1.14,.22,.2,.1,0x2d759a,alpha);
      box(g,u-.22,y+.51,.54,.06,.02,.4,0xbbe5f4,alpha);
      box(g,u-.08,y,1.46,.16,.39,.12,0x99b2b9,alpha);
      box(g,u-.05,y+.28,1.31,.1,.11,.17,0x566970,alpha);
      panel(i+.36,.54,.28,.07,0xfaf4da);
      panel(i+.46,.61,.08,.13,0xb1c4c6);
      panel(i+.05,.15,.9,.06,0xe8ffff);
    } else if (!clean && south && k>=3 && k<=5) {
      panel(i,0,1,.77,0x423f36);
      for(let j=0;j<7;j++) panel(i,.09+j*.091,1,.073,0x655d4e);
    } else if (k%3===1) {
      panel(i+.04,.42,.92,.34,0x3b4947);
      panel(i+.09,.46,.35,.26,clean?0x78c8d6:0x819597);
    }
  }
  panel(0,.91,n,.09,clean?0x087eab:0x863f29);
  if (clean && south) {
    box(g,x,y,2.09,n*cs,.87,.09,0x157799,alpha);
    box(g,x,y+.82,1.97,n*cs,.08,.16,0x75def4,alpha);
  }
  if (!clean && !south) {
    // Two flanged pipes return down the river-facing wall.
    for (const [v,c] of [[.55,0x556661],[1.37,0xbd692d]]) {
      box(g,x,y,v,.22,n*cs,.22,c,alpha);
      for (let i=0;i<n;i++) {
        box(g,x,y+(i+.5)*cs,v-.04,.29,.11,.3,0x414848,alpha);
        if (start+i===b.d-1) box(g,x,y+(i+.78)*cs,0,.22,.22,v+.22,c,alpha);
      }
    }
  }
};

export function dressWaterworks(town:Town) {
  for (const b of town.buildings) if (b.archetypeId==='uc-fill'||b.archetypeId==='uc-annex') {
    b.placeWall=wall;
    b.trimStoreys=true;
    const clean=b.archetypeId==='uc-fill';
    b.placeRoof=(g,deck,a,snow)=>{
      const {x0,y0,x1,y1,z}=deck;
      box(g,x0,y0,z,x1-x0,y1-y0,.09,snow?0xe7f2fa:clean?0x208eac:0x815240,a);
      for(let x=x0+.25;x<x1;x+=.57) box(g,x,y0,z+.1,.055,y1-y0,.06,clean?0x78c7dd:0xbb8461,a);
      if (!clean && deck.gx0<=2 && deck.gx1>=2 && deck.gy0<=2 && deck.gy1>=2) {
        const x=b.x+2.5*b.cellSize,y=b.y+2.5*b.cellSize;
        box(g,x,y,z+.1,.55,.55,2.2,0x714e3c,a);
        box(g,x-.15,y-.15,z+2.28,.85,.85,.17,0x48473e,a);
      }
    };
  }
  for (const p of town.props) if (p.waterFixture) p.drawSiteProp=p.waterFixture==='notice'?notice:tank;
  const shell=town.props.find(p=>p.waterFixture==='chlorine');
  if (!shell) return;
  town.placeDecor=()=>{
    const x=shell.x+shell.w/2+3.6,y=shell.y+shell.d/2,z=shell.elev;
    return [{x:x-8,y:y-5,w:10,d:10,h:z+4,cmd:{depth:depthKey(x+1,y+1,z),run:g=>{
      const crushed=shell.tipProgress===1 && binderHit(shell);
      box(g,x-1,y-.8,z,2,1.6,.14,0x735939);
      for (let i=0;i<3;i++) for (let j=0;j<(crushed?1:4+i);j++) {
        const u=x-.91+i*.61+j%2*.06,v=z+.15+j*.18;
        box(g,u,y-.64,v,.55,1.21,.16,0xd9cbb0);
        box(g,u,y+.54,v,.56,.08,.17,0xb22e24);
        box(g,u+.11,y+.63,v+.04,.28,.02,.08,0xffecd7);
      }
      if (shell.tipProgress!==undefined) tank(g,shell);
    }}}];
  };
}
