import { landmarkTop, officeWall, bransonGold as gold, linerPaint as cream, bransonGlass as glass, officeSign } from '../../render/scenery/landmarks';
import { DetailPen } from '../../render/facadeDetails';
import { FLOOR_Z } from '../../game/constants';
import { wallPen } from '../../render/boulevards';
import { flatRoofDecks } from '../../render/buildingSurfaces';
import { drawGroundPoly, drawIsoBox, drawWorldPoly } from '../../render/drawIso';
import { shade } from '../../render/palette';
import type { Building } from '../../structure/types';
import { depthKey } from '../iso';
import type { Town } from '../town';

const velvet = 0x8e153b, lamp = 0xfffaad;
const titles: Record<string,string> = {
  trailer: officeSign.text, booth: 'FREE', club: 'TRAVEL CLUB', palace: 'VELVET PALACE',
  porcelain: 'RESTROOMS', liner: 'OZARK QUEEN', inverted: 'TOPSY', guitar: 'TWANG',
  annex: 'CONVENTIONS', shop: 'LANDING', box: 'TICKETS', pump: 'FOUNTAIN', police: 'POLICE',
};

const wall: NonNullable<Building['placeWall']> = (g,b,s,alpha,detail) => {
  const p = wallPen(g,b,s,alpha), south = s.dir === 'south';
  const sign = south ? p : p.plane((u,v,out) => p.point(p.w-u,v,out),p.w);
  const id = b.archetypeId.slice(4), cs = b.cellSize, w = p.w;
  const full = w >= (south ? b.w : b.d)*cs-.01;
  const palace = id === 'palace', marble = id === 'porcelain', show = id === 'show' || palace;
  const accent = marble ? 0x006961 : show ? velvet : id === 'booth' ? 0xe72b29 : glass;
  if (id === 'trailer') {
    officeWall(p,w,full,south,()=>{
      const {x,width,text,z,height,offset}=officeSign;
      p.plane((u,v,o)=>p.point(u+x,v,o),width).label(text,z,height,cream,offset,1);
    });
    return;
  }
  for (let i=0; i<w-.01; i+=cs) {
    p.rect(i+.1,.11,cs-.2,1.67,marble ? 0x34807a : glass);
    p.rect(i+.12,1.21,cs-.24,.29,marble ? 0xa7e9ce : 0x467691);
    if (show || marble || id === 'police') {
      p.box(i,0,0,.17,.16,FLOOR_Z,marble || id === 'police' ? cream : gold);
      p.rect(i,.23,.21,.11,gold,.18);
      if (detail) for (let j=0; j<6; j++) p.rect(i+.04,.4+j*.31,.09,.09,lamp,.18);
    }
    if (s.floor && palace) {
      p.rect(i+.16,.2,cs-.32,1.88,velvet);
      p.rect(i+.38,.67,.21,.85,0xffc559);
      p.rect(i+.24,.98,.5,.24,lamp);
    }
  }
  p.rect(0,FLOOR_Z-.16,w,.15,show || marble ? gold : cream,.03);
  if (!full || s.floor) return;
  const out = show ? 1.04 : .32;
  p.box(0,0,2.1,w,out,.19,gold);
  p.rect(0,1.25,w,.88,accent,out+.02);
  sign.label(titles[id] ?? (b.x<50 ? 'OZARK OPRY' : 'FAMILY SHOW'),1.37,.62,cream,out+.04,1);
  if (detail && (show || marble || id === 'booth')) {
    for (let i=.08;i<w-.08;i+=.26) for (const h of [1.24,2.07]) p.rect(i,h,.1,.09,lamp,out+.06);
  }
};

function roof(b: Building): NonNullable<Building['placeRoof']> {
  return (g,deck,alpha) => {
    if (deck.floor !== b.floors-1 || b.roofs.some(r => r.state !== 'intact')) return;
    const front = flatRoofDecks(b).decks.reduce((a,d) => a.x1+a.y1 > d.x1+d.y1 ? a : d);
    if (front !== deck) return;
    drawTop(g,b,deck.z,alpha,0);
  };
}

type Graphics = Parameters<NonNullable<Building['placeRoof']>>[0];

// Carry the novelty signs through the actual roof failure. The guitar pivots
// at its foot, the liner goes down bow first and the house drops vertically.
function drawTop(g: Graphics,b: Building,z: number,alpha: number,fall: number) {
  const w=b.w*b.cellSize, d=b.d*b.cellSize, m=w/2, n=d/2;
  const angle = fall*fall*(b.archetypeId === 'bmo-guitar' ? 1.42 : b.archetypeId === 'bmo-liner' ? -.66 : 0);
  const cos = Math.cos(angle), sin = Math.sin(angle);
  const point = ([u,v,h]: number[]) => ({
    x: b.x+m+(u-m)*cos+h*sin, y:b.y+v,
    z: Math.max(b.elev,z+h*cos-(u-m)*sin-fall*fall*(z-b.elev+4)),
  });
  const face = (color:number,...pts:number[][]) => drawWorldPoly(g,pts.map(point),color,alpha);
  const box = (u:number,v:number,a:number,c:number,h:number,rise:number,color:number) => {
    if (!fall) return drawIsoBox(g,b.x+u,b.y+v,a,c,z+h,rise,color,shade(color,.65),shade(color,.86),alpha);
    const r=u+a, f=v+c, t=h+rise;
    face(shade(color,.65),[u,f,h],[r,f,h],[r,f,t],[u,f,t]);
    face(shade(color,.86),[r,v,h],[r,f,h],[r,f,t],[r,v,t]);
    face(color,[u,v,t],[r,v,t],[r,f,t],[u,f,t]);
  };
  switch (b.archetypeId.slice(4)) {
    case 'palace': {
      box(0,0,w,d,0,.3,velvet);
      for (let i=0;i<4;i++) {
        box(1+i,1+i,w-2-2*i,d-2-2*i,.3+i*.55,.44,velvet);
        box(1+i,1+i,w-2-2*i,d-2-2*i,.74+i*.55,.11,gold);
        box(1.2+i,1.2+i,w-2.4-2*i,d-2.4-2*i,.85+i*.55,.02,0x641438);
      }
      for (const u of [.7,w-1.6]) {
        box(u,d-1.3,.9,.9,.3,2.1,velvet);
        box(u-.08,d-1.38,1.06,1.06,2.4,.21,gold);
        box(u+.21,d-1.09,.48,.48,2.61,.85,lamp);
      }
      for (let i=-3;i<=3;i++) {
        const tall = 4-Math.abs(i)*.91;
        box(m+i*.52-.21,d-.68,.42,.52,.3,tall,gold);
        box(m+i*.52-.09,d-.14,.18,.07,.55,tall-.32,lamp);
      }
      box(.65,d-1.3,w-1.3,.36,1.02,2.7,gold);
      const board = new DetailPen(g,(u,v)=>({x:b.x+.8+u,y:b.y+d-.91,z:z+1.2+v}),alpha,w-1.6);
      board.rect(0,0,w-1.6,2.31,0x430f2c);
      board.label('VELVET',.98,1.15,lamp,0,1);
      board.label('PALACE',.16,.67,cream,0,1);
      for (let i=.1;i<w-1.7;i+=.33) for (const h of [.03,2.19]) board.rect(i,h,.1,.1,gold);
      break;
    }
    case 'porcelain':
      // Open cutaway into the billiard lounge, on its own foundation.
      for (let i=0;i<8;i++) for (let j=0;j<7;j++)
        box(i*w/8,j*d/7,w/8,d/7,0,.09,(i+j)%2 ? 0xe7cfaf : 0xfff7e8);
      box(0,0,w,.2,.09,1.8,0x13685e);
      box(0,0,.2,d,.09,1.8,0x13685e);
      for (let i=1;i<7;i++) {
        box(i,.2,.68,.12,.52,1.08,gold);
        box(i+.07,.33,.54,.04,.62,.88,0x98ced8);
        box(i,.42,.72,.53,.1,.48,cream);
      }
      box(m-1.8,n-.7,3.6,1.84,.1,.73,0x6a3621);
      box(m-1.62,n-.54,3.24,1.52,.83,.08,0x088951);
      for (let i=0;i<6;i++) box(m+.54+(i%3)*.16,n+.04+Math.floor(i/3)*.17,.12,.12,.92,.12,i%2 ? gold : velvet);
      box(m-.97,n+.18,.15,.15,.92,.13,cream);
      for (const u of [1.25,w-1.25]) {
        box(u,n,.09,.09,.1,3.08,gold);
        for (let i=-2;i<=2;i++) box(u+i*.23,n,.2,.21,2.42+Math.abs(i)*.16,.42,lamp);
        box(u-.51,n-.04,1.14,.25,3.14,.09,gold);
      }
      break;
    case 'trailer': case 'liner':
      landmarkTop(b.archetypeId==='bmo-liner'?'liner':'trailer',w,d,box,face);
      break;
    case 'inverted':
      face(0x963934,[m,n,0],[0,0,3],[w,0,3],[w,d,3]);
      face(0xd35738,[m,n,0],[w,d,3],[0,d,3]);
      box(0,0,w,d,3,3.4,cream);
      for (let i=1;i<w-1;i+=2) {
        box(i,d,1,.1,4,1.36,glass);
        box(i-.1,d,1.2,.2,3.87,.15,0x54978e);
      }
      box(0,0,w,d,6.4,.39,0x6e9c50);
      break;
    case 'guitar':
      for (const [h,r] of [[0,2],[1,2.55],[2,2.35],[3,1.45],[4,1.98],[5,1.52]]) {
        box(m-r,n-.56,r*2,1.12,h,1,0xf08c29);
      }
      box(m-.8,n+.55,1.6,.1,2.7,1.72,0x432237);
      box(m-.4,n-.36,.8,.8,6,6,0x572c24);
      box(m-.65,n-.45,1.3,.9,12,1.72,gold);
      for (let j=0;j<4;j++) box(m-.28+j*.18,n+.66,.04,.04,1.3,11,cream);
      for (let j=0;j<6;j++) box(m-.48,n+.45,.96,.12,6.2+j,.09,gold);
      break;
    case 'booth':
      for (let i=0;i<6;i++) box(i*w/6,0,w/6,d,0,.33,i%2 ? cream : 0xff4531);
      break;
    case 'police':
      box(m-1,n-1,2,2,0,1.5,cream);
      box(m-.8,n-.8,1.6,1.6,1.5,.55,glass);
      box(m-.5,n-.5,1,1,2,.46,cream);
      break;
    default:
      box(.12,.12,w-.24,d-.24,0,.19,cream);
      box(.6,.6,1.3,1,.19,.5,0x7d8683);
  }
}

function fallingSigns(sites: Building[]): import('../../render/cityDecor').DecorPiece[] {
  return sites.flatMap(b => {
    if (b.retired || b.fullyDown || !b.roofs.length) return [];
    const fall = b.roofs.reduce((t,r) => Math.max(t,r.state === 'gone' ? 1 : r.fallT),0);
    if (fall>=1 || !b.roofs.some(r=>r.state!=='intact')) return [];
    const {x,y}=b, w=b.w*b.cellSize,d=b.d*b.cellSize,z=b.elev+b.floors*FLOOR_Z;
    return [{x,y,w,d,h:z+14,cmd:{depth:depthKey(x+w,y+d,z),run(g) {
      drawTop(g,b,z,1-fall*fall,fall);
    }}}];
  });
}

export function dress(town: Town) {
  for (const b of town.buildings) if (b.archetypeId.startsWith('bmo-')) {
    b.placeWall = wall;
    b.placeRoof = roof(b);
    b.placeRoofHeight = b.archetypeId === 'bmo-guitar' ? 14 : 7;
  }
  town.placeGround = g => {
    for (const [y,end,color] of [[21,181,0xcd4242],[45,148,0x337dc5],[114,181,0xf2cb38]]) {
      for (let x=43;x<end;x+=6) drawGroundPoly(g,x,y+.94,3,.34,color);
    }
    for (let i=0;i<12;i++) drawGroundPoly(g,12+i*2,75,.26,2,0xff9924);
    for (const [x,y,w,d] of [[14,63,24,9],[46,63,32,9],[88,56,29,16.5],[124,62,16,11],
      [153,71,11,11],[202,93,15,17],[223,68,9,14],[223,90,9,20]]) {
      drawGroundPoly(g,x,y,w,d,0x64636a);
      for (let i=1;i<w;i+=2) drawGroundPoly(g,x+i,y+d-2.9,.065,2.8,cream);
    }
    drawGroundPoly(g,93.5,69.4,3.6,3.2,velvet);
    for (const x of [93.5,97]) drawGroundPoly(g,x,69.4,.1,3.2,gold);
  };
  const pump = town.buildings.find(b=>b.archetypeId === 'bmo-pump')!;
  const signs = town.buildings.filter(b=>['bmo-liner','bmo-inverted','bmo-guitar'].includes(b.archetypeId));
  town.placeDecor = (_,__,time) => {
    const pieces = fallingSigns(signs);
    if (town.frozen || pump.retired || pump.fullyDown) return pieces;
    return pieces.concat(
    [80,86,92].map(y => {
      const x=239, h=1+4*Math.max(0,Math.sin(time*3+y*.5));
      return {x,y,w:1,d:1,h,cmd:{depth:depthKey(x,y,h),run(g) {
        for (const [r,c] of [[.56,0xfc6115],[.29,0xffef89]])
          drawWorldPoly(g,[{x:x-r,y:y+r,z:0},{x:x+r,y:y-r,z:0},{x,y,z:h*r*1.8}],c,.93);
      }}};
    }));
  };
}
