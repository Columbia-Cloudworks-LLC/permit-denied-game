import { FLOOR_Z } from '../../game/constants';
import type { Graphics } from 'pixi.js';
import { DetailPen } from '../../render/facadeDetails';
import { wallPen } from '../../render/boulevards';
import { flatRoofDecks } from '../../render/buildingSurfaces';
import { drawGroundPoly, drawIsoBox, drawWorldPoly } from '../../render/drawIso';
import { shade } from '../../render/palette';
import type { DecorPiece } from '../../render/cityDecor';
import { ROAD_BRIDGE } from '../../sim/roadBridge';
import type { Building, Prop } from '../../structure/types';
import { heightAt } from '../elevation';
import { depthKey } from '../iso';
import type { Town } from '../town';
import { displays, fixtures, slabs } from './dubuque';

const steel = 0x37887a, iron = 0x174739, brick = 0xb15339, cream = 0xffedbb, gold = 0xf8be43;
const ink = 0x1e3038, glass = 0x497889, red = 0xcc252c, lamp = 0xfffaac, stone = 0xd2c6ad;
const signs: Record<string,string> = {
  arena:'FIVE FLAGS', theater:'THEATER', permit:'PERMITS', pauls:'PAULS', jule:'THE JULE',
  eagle:'EAGLE', lower:'4TH ST', upper:'FENELON', court:'COURTHOUSE', hall:'CITY HALL',
  mill:'MILLWORK', union:'CREDIT UNION', port:'ICE HARBOR',
};

function solid(g: Graphics, x:number, y:number, w:number, d:number, z:number, h:number, color:number, a=1) {
  drawIsoBox(g,x,y,w,d,z,h,color,shade(color,.75),shade(color,.57),a);
}

// The point basis always runs left to right on the screen.
function face(g: Graphics, x:number, y:number, z:number, width:number, south:boolean, a=1) {
  return new DetailPen(g,(u,v,o=0) => ({
    x:x+(south ? u : o), y:y+(south ? o : width-u), z:z+v,
  }),a,width);
}
function disk(p: DetailPen, x:number, y:number, r:number, c:number, o:number) {
  p.poly(Array.from({length:24},(_,i) => [x+r*Math.cos(i*Math.PI/12),y+r*Math.sin(i*Math.PI/12)]),c,o);
}
function stamp(p: DetailPen, v:number) {
  const r = p.w / 2;
  p.rect(0,v,p.w,1.03,ink);
  p.label('12 01',v+.13,.77,cream,.06,1);
  for (const y of [.33,.64]) p.rect(r-.07,v+y,.14,.14,red,.07);
}

const wall: NonNullable<Building['placeWall']> = (g,b,s,alpha,detail) => {
  const id = b.archetypeId.slice(4), south = s.dir === 'south';
  const side = wallPen(g,b,s,alpha);
  const p = south ? side : side.plane((u,v,o)=>side.point(side.w-u,v,o),side.w);
  const {w} = p, cell = b.cellSize, theater = id === 'theater', arena = id === 'arena';
  const trim = arena || id === 'shot' ? stone : cream;
  const color = id === 'jule' || id === 'lower' || id === 'upper' ? steel
    : theater || id === 'permit' || id === 'eagle' ? red : id === 'pauls' ? iron : ink;
  const full = w >= cell*(south ? b.w : b.d)-.01;
  if (id === 'shot' || id === 'clock') {
    p.rect(0,0,w,FLOOR_Z,id === 'shot' ? 0xb08a67 : brick);
    for (let v=.2;v<2.35;v+=.26) p.rect(0,v,w,.027,0x915b42,.055);
    if (id === 'clock') for (let u=.14;u<w;u+=cell) p.rect(u,.25,.87,1.82,0x733d31,.06);
    p.box(0,0,2.17,w,.16,.18,trim);
    return;
  }
  for (let x=0;x<w-.01;x+=cell) {
    if (arena && s.floor) {
      p.rect(x,0,cell,FLOOR_Z,0xbdb8ad);
      p.box(x,0,0,.22,.23,FLOOR_Z,0xf5ebd8);
      if (s.floor===2) p.rect(x+.27,1.32,cell-.31,.72,ink);
      continue;
    }
    const tall = id === 'mill' || id === 'jule' || !s.floor;
    const left = x+(tall ? .09 : .23), width = cell-(tall ? .18 : .46);
    p.rect(left,.18,width,1.68,ink);
    p.rect(left+.055,.28,width-.11,1.46,glass,.06);
    p.rect(left+.055,1.11,width-.11,.46,0x96b8bb,.07);
    if (detail || id === 'mill') {
      p.rect(x+cell/2-.04,.2,.07,1.66,ink,.08);
      p.rect(left,1.08,width,.07,ink,.085);
    }
    if (id === 'parish' || theater || id === 'court') {
      p.poly([[left-.06,1.79],[left+width/2,2.14],[left+width+.06,1.79]],trim,.09);
      p.box(x,0,.02,.13,.16,2.09,trim);
    }
    p.rect(left-.06,.14,width+.12,.095,trim,.1);
  }
  p.box(0,0,2.17,w,.12,.18,trim);
  if (!full || s.floor || !signs[id]) return;
  const out = theater ? .98 : arena ? .54 : .29;
  p.box(0,0,2.13,w,out,.19,theater ? gold : trim);
  p.rect(0,1.27,w,.88,color,out+.01);
  p.label(signs[id],1.4,.61,cream,out+.025,1);
  if (theater) for (let u=.08;u<w-.1;u+=.24)
    for (const h of [1.27,2.05]) p.rect(u,h,.095,.09,lamp,out+.04);
  if (id === 'permit') {
    p.rect(0,0,w,1.31,red,.12);
    p.rect(.26,.4,w-.52,.69,glass,.14);
    p.rect(.24,.28,w-.48,.13,stone,.16);
  }
  if (id === 'pauls') {
    p.rect(.5,.28,w-1,.79,iron,.11);
    p.plane((u,v,o)=>p.point(u+.5,v,o),w-1).label('MUSTARD PICKLE ONION',.48,.42,cream,.15,1);
    for (const x of [.54,.98]) disk(p,x,1.03,.15,cream,.18);
    disk(p,.76,.79,.32,cream,.19);
    for (const x of [.62,.9]) disk(p,x,.84,.045,ink,.21);
    disk(p,.76,.65,.085,ink,.21);
  }
  if (id === 'jule' && south) {
    p.rect(.35,.15,4.5,1.05,0xf8ebcc,.12);
    const ad = p.plane((u,v,o)=>p.point(u+.35,v,o),4.5);
    ad.label('DBQ CHICAGO ENDS JAN 15',.77,.33,ink,.14,1);
    ad.label('PARKING CONTINUES',.31,.36,red,.14,1);
  }
};

// Stack elliptical courses from bottom to top, drawing the visible half
// from the left silhouette to the right. The same profile tapers the shot
// tower, the spire and the gilded courthouse dome.
function courses(g:Graphics, x:number, y:number, z:number, sections:number[][], a:number) {
  const pt = (i:number,r:number,h:number) => ({
    x:x+r*Math.cos(Math.PI*(.75-i/12)),y:y+r*Math.sin(Math.PI*(.75-i/12)),z:z+h,
  });
  for (let j=1;j<sections.length;j++) {
    const [h0,r0] = sections[j-1], [h1,r1,color] = sections[j];
    for (let i=0;i<12;i++) drawWorldPoly(g,
      [pt(i,r0,h0),pt(i+1,r0,h0),pt(i+1,r1,h1),pt(i,r1,h1)],
      shade(color,1.11-.046*i),a);
  }
}

function dial(p:DetailPen) {
  const r = p.w/2;
  disk(p,r,r,r-.04,gold,.04);
  disk(p,r,r,r-.13,ink,.05);
  disk(p,r,r,r-.21,cream,.06);
  for (let i=0;i<12;i++) {
    const t=i*Math.PI/6;
    disk(p,r+(r-.32)*Math.sin(t),r+(r-.32)*Math.cos(t),.065,ink,.07);
  }
  for (const [a,l] of [[-Math.PI/30,r-.38],[-Math.PI/360,r-.66]]) {
    const x=r+l*Math.sin(a), y=r+l*Math.cos(a);
    p.poly([[r-.06,r],[x-.045,y],[x+.045,y],[r+.06,r]],ink,.085);
  }
  disk(p,r,r,.116,red,.1);
}

function crown(b:Building):NonNullable<Building['placeRoof']> {
  const id = b.archetypeId.slice(4), w=b.w*b.cellSize, d=b.d*b.cellSize;
  const x=b.x+w/2, y=b.y+d/2;
  return (g,deck,a,snow) => {
    if (deck.floor!==b.floors-1 || b.roofs.some(r=>r.state!=='intact' || r.sag>0)) return;
    const front = flatRoofDecks(b).decks.reduce((p,q)=>p.x1+p.y1>q.x1+q.y1?p:q);
    if (deck!==front) return;
    const z=deck.z;
    const square = (size:number,base:number,h:number,c:number) =>
      solid(g,x-size/2,y-size/2,size,size,z+base,h,c,a);
    const cone = (...sections:number[][]) => courses(g,x,y,z,sections,a);
    if (id==='clock') {
      square(3.92,0,.31,stone);
      square(3.2,.31,1.2,brick);
      square(3.82,1.47,.23,cream);
      square(3.5,1.7,3.52,iron);
      for (const south of [true,false]) dial(face(g,x+(south?-1.75:1.75),y+(south?1.75:-1.75),z+1.7,3.5,south,a));
      square(3.91,5.22,.19,gold);
      square(3.67,5.41,.24,iron);
      cone([5.64,1.85],[6.18,1.24,steel],[6.54,.76,iron],[7.34,.67,steel],[7.74,.46,iron],[8.11,.13,steel],[8.49,.02,gold]);
      square(.14,8.28,.94,gold);
      return;
    }
    if (id==='shot') {
      cone([0,1.94],[2.7,1.72,0xb48662],[2.85,1.72,stone],[7.66,1.3,0x995639],[7.88,1.41,cream],[8.42,1.31,brick],[8.54,0,ink]);
      for (let i=0;i<4;i++) {
        const r=1.78-.15*i;
        solid(g,x-.17,y+r-.035,.34,.1,z+1.1+i*1.7,.62,ink,a);
      }
      return;
    }
    if (id==='court') {
      square(5.54,0,.54,ink);
      square(4.66,.54,1.7,brick);
      square(5.1,2.24,.31,cream);
      for (const south of [true,false]) {
        const p = face(g,x+(south?-2.33:2.33),y+(south?2.33:-2.33),z+.54,4.66,south,a);
        for (let u=.25;u<4.38;u+=1.1) {
          p.rect(u,.12,.72,1.44,stone);
          p.rect(u+.13,.17,.46,1.25,ink,.07);
        }
      }
      cone([2.54,2.51],[3.07,2.47,0xd39934],[3.95,2.25,gold],[4.77,1.75,0xffce52],
        [5.28,1.04,0xffdf61],[5.44,.68,gold],[6.39,.48,ink],[6.94,.18,gold],[7.62,0,cream]);
      return;
    }
    if (id==='parish' || id==='hall') {
      square(3.2,0,1.9,brick);
      square(3.45,1.9,.27,stone);
      const rise = id==='hall' ? 4.33 : 9.18;
      cone([2.17,2.1],[2.7,1.54,steel],[rise,.14,iron],[rise+.9,.035,gold]);
      return;
    }
    if (id==='arena') {
      for (let i=0;i<7;i++) solid(g,b.x+.28+i*1.42,b.y,.18,d,z,.27,stone,a);
      for (let i=0;i<5;i++) {
        const u=b.x+.58+i*1.82;
        solid(g,u,b.y+d-.48,.07,.07,z,2.26,stone,a);
        face(g,u,b.y+d-.48,z+1.28,1.35,true,a).poly([[0,0],[1.3,.12],[1.27,.88],[0,.94]],[red,steel,gold,0x445cb5,brick][i]);
      }
      return;
    }
    if (id==='theater') {
      for (const v of [0,d-1.27]) for (const u of [0,w-1.27]) {
        solid(g,b.x+u,b.y+v,1.27,1.27,z,1.04,brick,a);
        solid(g,b.x+u-.09,b.y+v-.09,1.45,1.45,z+1.04,.24,cream,a);
      }
      const p=face(g,b.x,b.y+d,z,w,true,a);
      p.poly([[0,0],[w/2,2.1],[w,0]],stone);
      p.poly([[.44,0],[w/2,1.72],[w-.44,0]],brick,.08);
      disk(p,w/2,.79,.44,cream,.1);
      disk(p,w/2,.79,.28,ink,.12);
      return;
    }
    if (id==='permit') {
      square(3.7,0,.34,red);
      square(2.81,.34,1.16,ink);
      for (const south of [true,false]) stamp(face(g,x+(south?-1.42:1.42),y+(south?1.42:-1.42),z+.4,2.84,south,a),0);
      square(2.94,1.5,.14,red);
      return;
    }
    if (id==='mill') {
      solid(g,b.x+.42,b.y+.51,1.24,1.24,z,3.3,brick,a);
      solid(g,b.x+.32,b.y+.41,1.44,1.44,z+3.3,.23,stone,a);
      for (let i=0;i<3;i++) solid(g,b.x+2.14,b.y+1+i*1.8,4,.86,z,.46,glass,a);
    } else if (id==='lower' || id==='upper') {
      square(3.95,0,.22,iron);
      cone([.22,2.3],[1.59,.34,steel],[1.77,0,iron]);
    } else {
      solid(g,b.x,b.y,w,d,z,.22,snow ? 0xe1eeeb : id==='jule' ? steel : stone,a);
      solid(g,b.x+.44,b.y+.43,1.13,.9,z+.22,.52,0x877c70,a);
    }
  };
}

function display(g:Graphics,p:Prop) {
  const {x,y,elev:z,w,d}=p;
  if (p.assetId==='sawhorse') {
    solid(g,x,y,w,d,z,.55,0xaa7043);
    for (const u of [x+.16,x+w-.24]) solid(g,u,y+.19,.08,.08,z+.55,1.33,gold);
    const ribbon=face(g,x,y+.23,z,w,true);
    ribbon.rect(.15,1.28,w-.3,.21,red);
    ribbon.poly([[w/2,1.38],[w/2-.53,1.7],[w/2-.53,1.05]],red);
    ribbon.poly([[w/2,1.38],[w/2+.53,1.7],[w/2+.53,1.05]],red);
    solid(g,x+w/2-.36,y+.52,.72,.55,z+.55,.98,ink);
    face(g,x,y+d,z,w,true).label('RIBBON CUTTING',.06,.42,cream,.03,1);
  } else {
    for (const u of [x+.35,x+w-.47]) solid(g,u,y+.18,.12,.12,z,1.74,ink);
    solid(g,x,y,w,d,z,0.21,gold);
    solid(g,x,y,w,d,z+1.06,2.25,ink);
    const board=face(g,x,y+d,z,w,true);
    board.rect(0,3.16,w,.15,gold);
    board.label('CHICAGO',2.22,.74,cream,.07,1);
    board.label('ANY DAY NOW',1.38,.56,gold,.07,1);
    board.rect(.2,2.06,w-.4,.055,steel);
  }
}

// Rotate around the long edge. Once flat, the broken panel stays beside
// its own bed of permeable brick, out of the second pass.
function slab(g:Graphics,p:Prop,t=0) {
  const {x,y,w,d,elev:z}=p;
  const angle=t*t*Math.PI, sn=Math.sin(angle), cs=Math.cos(angle);
  const at=(u:number,v:number,h:number)=>({x:x+u,y:y+d-(d-v)*cs+h*sn,z:z+.14+(d-v)*sn+h*cs});
  const tile = (u:number,v:number,width:number,h:number,c:number) =>
    drawWorldPoly(g,[at(u,v,.12),at(u+width,v,.12),at(u+width,v+h,.12),at(u,v+h,.12)],c);
  tile(0,0,w,d,0xb8b9ae);
  for (const u of [.15,w-.29]) tile(u,.07,.14,d-.14,0xffcf3b);
  for (const v of [.22,d-.28]) tile(.41,v,w-.82,.06,0x726c5b);
  drawWorldPoly(g,[at(0,d,.12),at(w,d,.12),at(w,d,-.12),at(0,d,-.12)],0x787970);
  drawWorldPoly(g,[at(w,0,.12),at(w,d,.12),at(w,d,-.12),at(w,0,-.12)],0x5e655c);
  if (t>.5) drawWorldPoly(g,[at(0,0,-.12),at(w,0,-.12),at(w,d,-.12),at(0,d,-.12)],0x86877d);
}

function arches(pieces:DecorPiece[], town:Town) {
  const {bridge,half,spans}=town.roadBridges![0];
  for (const span of spans) {
    if (span.phase==='down') continue;
    const w=span.to-span.from;
    const lift=1-Math.pow(span.t/ROAD_BRIDGE.fall,2);
    const height=(w>17?6.7:4.05)*lift;
    for (const side of [-1,1]) {
      const y=bridge.at+side*half;
      // Short runs let the cab pass behind one truss and in front of the other.
      const count=w>17?12:6;
      const rise=(i:number)=>.7+height*4*i/count*(1-i/count);
      for (let i=0;i<count;i++) {
        const x=span.from+i*w/count, len=w/count, h=rise(i), end=rise(i+1);
        pieces.push({x,y,w:len,d:.32,h:height+1.6,cmd:{depth:depthKey(x+len*.5,y,0),run(g) {
          const p=face(g,x,y,.14,len,true,Math.max(.1,lift));
          const band=(v:number,u:number,d:number,c:number) =>
            p.poly([[0,v],[len,u],[len,u+d],[0,v+d]],c);
          band(h,end,.49,iron);
          band(h+.32,end+.32,.18,steel);
          band(.39,.39,.22,steel);
          p.rect(0,.52,.108,h-.4,steel);
          band(i%2?h:.5,i%2?.5:end,.125,iron);
          if (side<0 && i>0 && i%2===0)
            solid(g,x,y,.19,half*2,.14+h,.19,steel,lift);
        }}});
      }
    }
  }
}

// Two cars on one cable. Losing either station stops the service.
function incline(pieces:DecorPiece[], time:number, upper:Building, lower:Building, town:Town) {
  const x=upper.x+upper.w*upper.cellSize, y=upper.y+1.7;
  const dx=lower.x-x, dy=lower.y+1.72-y;
  const live=!upper.retired && !lower.retired && !upper.fullyDown && !lower.fullyDown;
  const ride=live ? .5-.45*Math.cos(time*.37) : .06;
  const pt=(u:number,v:number,h:number)=>({x:x+dx*u,y:y+dy*u+v,z:upper.elev+(lower.elev-upper.elev)*u+h});
  for (let i=0;i<18;i++) {
    const start=i/18, end=(i+1)/18, p=pt(start,0,0);
    pieces.push({x:p.x,y:p.y-2,w:dx/18,d:4,h:p.z+1,cmd:{depth:depthKey(p.x,p.y,p.z),run(g) {
      const strip=(v:number,w:number,z:number,c:number)=>drawWorldPoly(g,[
        pt(start,v,z),pt(end,v,z),pt(end,v+w,z),pt(start,v+w,z)],c);
      const bed = heightAt(town.terrain,p.x,p.y);
      if (p.z>bed) for (const v of [-1,.83]) solid(g,p.x,p.y+v,.19,.19,bed,p.z-bed+.09,0x574637);
      strip(-1.26,2.52,.06,0x654931);
      strip(-1.26,2.52,.13,0x966c41);
      drawWorldPoly(g,[pt(start,-1.27,.163),pt(start+.009,-1.27,.163),pt(start+.009,1.27,.163),pt(start,1.27,.163)],0x60412c);
      for (const v of [-1.15,-.31,.24,1.08]) strip(v,.085,.19,0xbec5bd);
    }}});
  }
  for (const side of [-1,1]) {
    const p=pt(side<0?ride:1-ride,side*.68,.24);
    pieces.push({x:p.x-1,y:p.y-.6,w:2,d:1.2,h:p.z+1.8,cmd:{depth:depthKey(p.x+1,p.y+.6,p.z+1.5),run(g) {
      solid(g,p.x-.92,p.y-.54,1.84,1.08,p.z,1.4,iron);
      for (let j=0;j<3;j++) solid(g,p.x-.83+j*.57,p.y+.54,.46,.03,p.z+.61,.58,cream);
      solid(g,p.x+.92,p.y-.4,.04,.8,p.z+.61,.58,glass);
      solid(g,p.x-1,p.y-.62,2,1.24,p.z+1.4,.16,red);
    }}});
  }
}

export function dress(town:Town) {
  const get=(key:string)=>town.buildings.find(b=>b.archetypeId==='dbq-'+key)!;
  const upper=get('upper'), lower=get('lower'), booth=get('permit');
  const arena=get('arena'), theater=get('theater');
  for (const b of town.buildings) if (b.archetypeId.startsWith('dbq-')) {
    b.placeWall=wall;
    b.placeRoof=crown(b);
    b.placeRoofHeight=10.5;
  }
  for (const p of fixtures(town,displays)) p.drawSiteProp=display;
  const panels=fixtures(town,slabs);
  for (const p of panels) p.drawSiteProp=(g,part)=>slab(g,part);
  for (const p of town.roadBridges![0].piers.flat()) p.drawSiteProp=(g,head)=>{
    const {x,y,w,d,elev:z}=head;
    solid(g,x,y,w,d,z,1.8,gold);
    for (const h of [.36,1.05]) solid(g,x-.03,y-.03,w+.06,d+.06,z+h,.29,ink);
    solid(g,x-.1,y-.1,w+.2,d+.2,z+1.76,.2,lamp);
  };
  town.placeGround=g=>{
    const pad=(x:number,y:number,w:number,d:number,c:number)=>drawGroundPoly(g,x,y,w,d,c);
    pad(262,282,12,5,0x605d50);
    pad(262,295,12,5,0x605d50);
    for (let x=262;x<274;x+=1.3) for (const y of [282,295]) pad(x,y,.25,5,gold);
    // Plaza paving stays inside the angled kerbs, even at the narrow ends.
    const pave=(x:number,y:number,w:number,d:number)=>{
      pad(x-.14,y-.14,w+.28,d+.28,0x825645);
      pad(x,y,w,d,0xbd8d74);
      for (let i=0;i<w;i+=.84) pad(x+i,y,.03,d,0x946858);
      for (let j=0;j<d;j+=.64) pad(x,y+j,w,.03,0x946858);
    };
    pave(197,191,9,13);
    pave(216,196,5,5.8);
    pad(196,225,12,17,0x908778);
    for (let i=0;i<6;i++) pad(197+i*1.7,240,.1,2,cream);
    pave(208,229,9.7,10.7);
    pad(283,136,12,14,0x5b6261);
    pad(294.6,136,.27,14,gold);
    pad(283,136,12,.22,gold);
    for (let y=137;y<150;y+=3.95) pad(288,y,6,.1,cream);
    for (const p of panels) {
      pad(p.x,p.y,p.w,p.d,0x555348);
      for (let i=0;i<4;i++) for (let j=0;j<5;j++)
        pad(p.x+i*.55,p.y+j*.4,.49,.34,(i+j)%3===0?0xc67343:0x994734);
    }
    for (let i=0;i<7;i++) pad(195.8+i*.78,261.15-i*.23,.34,1.65,cream);
    pad(221,43.2,15,4.2,0x666761);
    for (let u=221;u<235;u+=2.34) pad(u,44,.074,3.25,cream);
  };
  town.placeDecor=(view,_,time)=>{
    const pieces:DecorPiece[]=[];
    arches(pieces,town);
    incline(pieces,time,upper,lower,town);
    for (const p of panels) if (p.broken) pieces.push({
      x:p.x,y:p.y,w:p.w,d:p.d*2,h:p.elev+2.5,
      cmd:{depth:depthKey(p.x+p.w,p.y+p.d,p.elev),run:g=>slab(g,p,p.tipProgress??0)},
    });
    if (view===town && !theater.retired && !theater.fullyDown && !arena.fullyDown && !arena.retired) {
      const x=arena.x+arena.w*arena.cellSize, w=theater.x-x;
      pieces.push({x,y:230,w,d:7,h:3,cmd:{depth:depthKey(x+w,237,3),run(g) {
        solid(g,x,230,w,7,arena.elev+2.12,.18,stone);
        for (let u=.15;u<w;u+=.42) solid(g,x+u,230,.16,7,arena.elev+2.3,.08,glass);
      }}});
    }
    if (!theater.retired && !theater.fullyDown && (arena.fullyDown || arena.retired)) {
      const x=theater.x, y=theater.y, w=theater.w*theater.cellSize, d=theater.d*theater.cellSize;
      pieces.push({x,y,w:w+1,d:d+1,h:theater.elev+2.4,cmd:{depth:depthKey(x+w+1,y+d+1,2.3),run(g) {
        for (const south of [true,false]) {
          const p=face(g,x+(south?0:w+1.02),y+(south?d+1.02:0),theater.elev,south?w:d,south);
          for (let u=.1;u<p.w;u+=.32) for (const h of [1.27,2.05]) disk(p,u,h,.087,lamp,.06);
        }
      }}});
    }
    const gone=booth.retired || booth.fullyDown;
    const t=gone?1:Math.max(0,...booth.roofs.map(r=>r.state==='gone'?1:r.state==='falling'?r.fallT:0));
    if (t>0) {
      const x=booth.x+1.6,y=booth.y+2.1+t*2.4,z=booth.elev+2.8*(1-t*t);
      pieces.push({x:x-1.5,y,w:3,d:1.6,h:z+2,cmd:{depth:depthKey(x+1.5,y+1,z+.9),run(g) {
        const angle=Math.PI*2*t, c=Math.cos(angle), s=Math.sin(angle);
        const p=new DetailPen(g,(u,v,o=0)=>({x:x+u-1.5,y:y+o*c+v*s,z:z+.14+v*c-o*s}),1,3);
        p.box(0,-.45,0,3,.4,1.16,red);
        stamp(p,.06);
      }}});
    }
    return pieces;
  };
}
