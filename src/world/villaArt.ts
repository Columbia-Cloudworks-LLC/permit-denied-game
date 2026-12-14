import { hashSeed } from '../game/rng';
import type { CachedDraw } from "../render/drawCache";
import type { Graphics } from 'pixi.js';
import type { DecorPiece } from '../render/cityDecor';
import { drawGroundPoly, drawOrientedGround, drawWorldPoly, drawIsoBox } from '../render/drawIso';
import { DetailPen } from '../render/facadeDetails';
import { shade } from '../render/palette';
import { depthKey } from './iso';
import type { HomeZone, Town } from './town';
import { FLOOR_Z, ISO_Z } from '../game/constants';
import { cellPresent, type Building } from '../structure/types';
import { bays, shell, solid, standing } from './villaParts';
import { bronze, construction, foodTrailer, reopening, type Piece } from './villaWorks';
import type { Renewal } from '../game/renewal';

const brick = 0xb76343, cantera = 0xf4d5a7, iron = 0x263941, gold = 0xffbb31;
const cream = 0xfff2cc, green = 0x147060, lagoon = 0x42b9b4, plum = 0xab3864;
const red = 0xd44827, navy = 0x173965, turf = 0x5a964b;
const tile = [red, green, gold, plum, navy, cream];

function ring(x:number,y:number,r:number,z:number,n=24) {
  return Array.from({length:n}, (_,k)=>({x:x+r*Math.cos(2*k*Math.PI/n),y:y+r*Math.sin(2*k*Math.PI/n),z}));
}

function grounds(g:Graphics, stage:number) {
  const path=(x:number,y:number,w:number,d:number,c:number) => drawGroundPoly(g,x,y,w,d,c);
  const disk=(x:number,y:number,r:number,c:number) => drawWorldPoly(g,ring(x,y,r,.01,40),c);
  // Two alternating grades of grass in the ballpark, swept red clay infield.
  path(4,90,36,39,0x345d3e);
  for(let i=0;i<9;i++) path(4.4+i*3.9,90.5,3.9,38,i%2||stage<3?turf:0x639e4c);
  const home=121, base=8, soil=0xc97645;
  const foul=[{x:22,y:home,z:0}];
  for(let i=0;i<=24;i++) {
    const a=(i/24-.5)*Math.PI/2;
    foul.push({x:22+Math.sin(a)*19,y:home-Math.cos(a)*19,z:0});
  }
  drawWorldPoly(g,foul,soil);
  disk(22,home,3.2,soil);
  drawOrientedGround(g,22,home-base,Math.PI/4,8.7,8.7,turf);
  disk(22,home-base,1.65,soil);
  for (const s of [-1,1]) drawOrientedGround(g,22+s*8.5,home-8.5,-s*Math.PI/4,24,.14,cream);
  for(const [x,y] of [[22,home],[14,home-base],[22,home-2*base],[30,home-base]]) {
    disk(x,y,1.3,soil);
    drawOrientedGround(g,x,y,Math.PI/4,.75,.75,cream);
  }
  path(21.55,home-base-.15,.9,.3,cream);
  for(const x of [20.4,22.5]) {
    path(x,home-.8,1.1,2,cream);
    path(x+.12,home-.68,.86,1.76,soil);
  }
  // Colonnaded square on a geometric, tiled paseo. Measured against the
  // kiosk center so its spokes remain in place under both later extensions.
  path(73,88,41,46,brick);
  path(73.45,88.45,40.1,45.1,cantera);
  path(74,99,39,24,stage<4?0x89994d:0x5ca64b);
  for(const angle of [0,Math.PI/2,.535,-.535]) {
    const length=angle===0?40:angle>1?25:45;
    drawOrientedGround(g,93.5,111,angle,length,3.1,brick);
    drawOrientedGround(g,93.5,111,angle,length,2.65,cantera);
  }
  for(const [r,c] of [[10,brick],[9.6,cantera],[8.6,brick],[8.3,cantera],[6.6,brick],[6.3,cantera],[5.5,green],[5.2,cream]])
    disk(93.5,111,r,c);
  for(let i=0;i<32;i++){
    const a=i*Math.PI/16;
    const x=93.5+7.47*Math.cos(a), y=111+7.47*Math.sin(a);
    drawOrientedGround(g,x,y,a+Math.PI/4,.88,.88,i%2?green:brick);
    if(stage>=3) drawOrientedGround(g,x,y,a+Math.PI/4,.37,.37,cream);
  }
  for (const x of [75,104]) for(const y of [100,121]){
    path(x,y,8,.68,0x416231);
    for(let i=0;i<12;i++)path(x+i*.67,y+.12,.43,.43,i%3?0xd55a82:gold);
  }
  for(const [x,at] of [[81,4],[106,5]]) if(stage>=at) {
    disk(x,111,4,brick);
    disk(x,111,3.65,cantera);
  }
  // The auxiliary coach lane at Marisol's is wide enough for tracks.
  if(stage>=3){
    path(152,107,8,26,0x796e69);
    for (const x of [152,159.8]) path(x,107,.18,26,cream);
    for(let i=0;i<4;i++) {
      const y=109+i*6;
      for(const side of [-1,1]) drawOrientedGround(g,156+side*.55,y,side*.82,1.64,.28,gold);
    }
  }
  // Two walled impoundments, bunds and furrows mark irrigated cropland.
  for(const [x,y,w,d] of [[-58,-51,31,52],[-58,35,34,17],[-58,80,28,25],[235,-48,19,86]]) {
    for(let i=0;i<w;i+=1.65) path(x+i,y,.85,d,i%2>1?0x8c9b45:0x627c3a);
    path(x+w,y,2,d,0xb6aa8c);
    path(x+w+.24,y,1.52,d,0x4c8780);
    path(x+w+.43,y,.36,d,0x67b9af);
  }
  if(stage>=2) {
    path(145,145.8,10,15,0x6a7276);
    disk(150,159,10,cantera);
    disk(150,159,9.7,0x6a7276);
    disk(150,159,4.4,cream);
    disk(150,159,4,turf);
    if(stage>=3) for(let i=0;i<20;i++) {
      const a=i*Math.PI/10;
      drawOrientedGround(g,150+3.3*Math.cos(a),159+3.3*Math.sin(a),a,.53,.8,i%2?gold:plum);
    }
  }
  if(stage>=5) {
    path(-10,164,224,3.5,brick);
    path(-10,164.25,224,3,cantera);
    for (let i=0;i<56;i++) path(-10+i*4,164.25,.09,3,brick);
    path(90,146,7,25,cantera);
  }
  for (let i=0;i<9;i++) {
    const x=183+12*(i%3), y=[17,45,76][Math.floor(i/3)];
    if(i===1) for(let j=0;j<6;j++)path(x+j*1.21,y-4.8,1.21,4.8,j%2?turf:0x74b444);
    path(x,y-.3,7.5,.3,brick);
  }
  // Fresh lane markings, bus stops and expansion seams on the commercial strip.
  for(let x=-4;x<220;x+=6){
    if([67,120,177].some(turn=>Math.abs(turn-x)<8))continue;
    for(const y of [137,143]) path(x,y,3,.11,cream);
  }
  for (const [x,y,w] of [[4,-20,19],[51,-20,12],[186,103,21],[127,127,18],[44,101,14],[185,147,31]]) {
    for(let j=0;j<w;j+=3) path(x+j,y,.11,3,cream);
  }
}

const plans=new WeakMap<Town,{event:string; frames:HomeZone[]}>();

export function dressVilla(t:Town, stage:number, event:string,frames:HomeZone[]) {
  for(const b of t.buildings) if(b.lotId?.startsWith('vp.')) b.placeWall=porvenirWall;
  t.placeGround=g=>grounds(g,stage);
  plans.set(t,{event,frames});
}

/** Bind paint after fitting the shop and converting each individual work
 * order. A discarded building is never retained as a second collision body. */
export function finishVilla(t:Town,stage:number,state:Renewal,works:Building[],open:Building[]) {
  const {event,frames}=plans.get(t)??{event:'',frames:[]};
  plans.delete(t);
  const lots=state.lots;
  const host=(id:string)=>t.buildings.find(b=>b.lotId===id&&!works.includes(b));
  const pieces:(DecorPiece & {cmd:CachedDraw; host?:Building; animated:boolean})[]=[];
  const live:DecorPiece[]=[];
  let time=0;
  t.placeDecor=(_t,dozer,clock)=>{
    time=clock;
    live.length=0;
    for(const p of pieces){
      if(p.host) {
        if(!standing(p.host)) continue;
        if(!p.animated) p.cmd.version=p.host.visualRevision;
      }
      const rx=p.x+p.w/2-dozer.x, ry=p.y+p.d/2-dozer.y;
      const over=rx+ry>-3 && rx+ry<p.h*.78+4 && Math.abs(rx-ry)<(p.w+p.d)*.55+2;
      p.cmd.alpha=over?.28:1;
      live.push(p);
    }
    return live;
  };
  const edition=hashSeed(state.level+':'+Object.entries(lots).map(([id,o])=>id+o.phase+o.count).join('.'));
  const piece:Piece=(x,y,w,d,h,draw,animated=false,b)=>{
    const cmd={
      key:'villa:'+stage+':'+event+':'+edition+':'+pieces.length+':'+(b?.lotId??''),
      version:animated?undefined:1, retain:!animated, depth:depthKey(x,y,h),
      get offsetY(){return b?-b.elev*ISO_Z:0;},
      run:(g:Graphics)=>draw(g,1,time),
    };
    pieces.push({x:x-w/2,y:y-d/2,w,d,h,cmd,host:b,animated});
  };
  const box=(g:Graphics,a:number,x:number,y:number,w:number,d:number,z:number,h:number,color:number)=>
    drawIsoBox(g,x,y,w,d,z,h,shade(color,1.21),color,shade(color,.72),a);

  // Pre-opening structures share the reusable frame, but their site ID is
  // separate from the eventual enterprise. Never pre-credit a future store.
  for (const [i,{x,y,w,d}] of frames.entries()) {
    const cs=1.15, cols=Math.round(w/cs), rows=Math.round(d/cs);
    const frame=shell(t,{x,y,id:'vp.site-'+Math.round(x*10)+'-'+Math.round((y+60)*10),
      label:'Obra nueva',w:cols,d:rows,cs,posts:bays(cols,rows)});
    t.buildings.push(frame);
    construction(piece,frame,i+1);
  }
  for(const b of works) construction(piece,b,lots[b.lotId!].count);
  for(const b of open) reopening(piece,b,lots[b.lotId!].count);
  function sign(x:number,y:number,w:number,h:number,c:number,lines:string[],id='vp.sign-'+Math.floor(x)+'-'+Math.floor(y+60),existing?:Building) {
    const span=lines.length*1.1+.4;
    const cols=Math.max(2,Math.round(w*.69));
    const b=existing??shell(t,{id,label:lines[0],x:x-cols/2,y:y-.5,w:cols,d:1,posts:bays(cols,1)});
    if(!existing)t.buildings.push(b);
    piece(x,y,w,.4,h+span,(g,a)=>{
      let n=0;
      const wheels=id==='vp.scoreboard'&&Math.max(lots[id]?.count??0,lots['vp.stadium']?.count??0)>=2;
      for(const post of b.cells) if(cellPresent(post)){
        const u=b.x+(post.gx+.5)*b.cellSize;
        box(g,a,u-.09,y-.1,.18,.2,0,h+.3,post.state==='cracked'?brick:iron);
        if(wheels) {
          box(g,a,u-.42,y-.34,.84,.68,.08,.76,iron);
          box(g,a,u-.18,y+.34,.29,.36,.08,.36,cream);
        }
        n++;
      }
      if(n<Math.max(2,b.cells.length*.6))return;
      if(wheels) box(g,a,x-w*.4,y-.36,w*.8,.72,.72,.24,gold);
      box(g,a,x-w/2,y-.16,w,.32,h,span,c);
      const pen=new DetailPen(g,(u,v)=>({x:x-w/2+u,y:y+.18,z:h+v}),a,w);
      for(const v of [.07,span-.15]) pen.rect(.1,v,w-.2,.08,gold);
      lines.forEach((str,i)=>pen.label(str,span-1.14-i*1.1,.85,i===0?cream:gold,0,1));
    },false,b);
    return b;
  }
  const working=(id:string)=>lots[id]?.phase==='work';
  const tireSigns=['vp.sol-sign','vp.otra-sign'];
  for (const [i,id] of tireSigns.entries()){
    const temporary=working(id);
    const largest=working(tireSigns[1-i]);
    const width=temporary?5:4+stage*(i?1.35:1.2)+Math.min(lots[id]?.count??0,3)*.67;
    const slogan=temporary?'MISMO AIRE':largest?'EL MAS GRANDE':i?stage<3?'LLUVIA O SOL':'EL OTRO LETRERO':stage<3?'MAS SURTIDO':'LAS MAS GRANDES';
    sign(i?80:57,-17,width,temporary?.6:2+stage*(i?.72:.65),i?plum:navy,
      [i?'OTRA VEZ':'LLANTAS SOL',slogan],id);
  }
  sign(13,-17,9,3.6,red,working('vp.rafa')?['RAFA','SIN CITA']:stage<2?['RAFA']:['TALLER RAFA','SI SE PUEDE']);
  if(stage===5) sign(69,-18,12,6.2,green,['AVISO MUNICIPAL','LETREROS CHICOS']);
  if(stage>=3) {
    sign(149,131,9,3.3,plum,working('vp.marisol')?['SAME GREAT TACOS','TEMPORARILY DIFFERENT BUILDING']:['PANADERIA','LEVANTE CUCHILLA']);
    sign(204,106,7,5,navy,['HOTEL','LA VUELTA']);
    sign(190,-17,10,4,red,['MUCHO TORQUE']);
  }
  if(working('vp.marisol')||(lots['vp.marisol']?.count??0)>=2) {
    const trailer=shell(t,{id:'vp.trailer',label:'Marisol · Ventanilla móvil',x:144.75,y:113,w:6,d:2});
    t.buildings.push(trailer);
    foodTrailer(piece,trailer);
  }
  if(state.level>=2) {
    const hours=['','','LUN A VIE','LUN A SAB','24 HORAS','24 HORAS'][state.level];
    sign(78,161.5,10,3.7,green,working('vp.department')?['REBUILDING','OURSELVES']:
      [state.level===5?'INSTITUTO':'RECONSTRUCCION',hours]);
  }
  if(state.level>=3) {
    for(let i=0;i<3;i++) {
      const x=69.8,y=149.5+i*3;
      const spare=shell(t,{id:'vp.spare-basin-'+i,label:'Fuente de reserva',x:x-1,y:y-1,w:2,d:2,material:'block'});
      t.buildings.push(spare);
      piece(x,y,2,2,1.5,g=>{
        for(const cell of spare.cells) if(cellPresent(cell))
          box(g,1,x-1+cell.gx,y-1+cell.gy,1,1,0,.65,cantera);
        if(spare.cells.every(cellPresent)) {
          drawWorldPoly(g,ring(x,y,.88,.66),lagoon);
          box(g,1,x-.2,y-.2,.4,.4,.66,.75,green);
        }
      },false,spare);
    }
  }
  sign(193,131,8,3,red,['EL BUEN CORTE']);
  if(stage>=2) sign(150,159,6,1.2,green,['SEMAFORO 2']);
  sign(50,132,9,4,plum,['CINE IRIS','HOY DOBLE']);
  sign(2,4,7,2.9,green,['VILLA','PORVENIR']);
  const fountains=[81,106].flatMap((x,i)=>{
    const id=i?'vp.fountain-2':'vp.fountain', b=host(id);
    if(!b)return [];
    const intact=()=>standing(b)&&b.cells.every(cellPresent);
    const tiers=Math.min(3,1+(lots[id]?.count??0));
    piece(x,111,7,7,3,g=>{
      if(intact()) {
        for(const [r,c] of [[3.25,green],[3,lagoon],[2.6,0x6cded0],[1.1,cantera],[.7,0x558e91]])
          drawWorldPoly(g,ring(x,111,r,.08),c);
        for(let k=0;k<tiers;k++){
          box(g,1,x-.23,110.77,.46,.46,k*.7,.73,cantera);
          drawWorldPoly(g,ring(x,111,1-.17*k,.72+k*.7),gold);
        }
      }
      for (const cell of b.cells) if(cellPresent(cell)) {
        const theta=Math.atan2(cell.gy-2.5,cell.gx-2.5);
        box(g,1,x+Math.cos(theta)*3.15-.42,111+Math.sin(theta)*3.15-.42,.84,.84,0,.55,cell.state==='cracked'?brick:cantera);
      }
    },false,b);
    return [{intact,jet:{x0:x-1.9,x1:x+1.9,y0:111,y1:111,jets:7,height:(i?3.6:4.7)+tiers*.15}}];
  });
  t.cityDecor={canopies:[],rails:[],monorails:[],ferries:[],bridges:[],props:[],gimmicks:[],landmarks:[],
    get fountains(){return fountains.filter(f=>f.intact()).map(f=>f.jet);}};
  // Elaborate hierro and copper kiosk. Eight individual roof facets catch the
  // light differently. The little upper lantern is deliberately off-white.
  function kiosk(x:number,y:number,ceremony=false) {
    const b=host(ceremony?'vp.pavilion':'vp.kiosk');
    if(!b)return;
    piece(x,y,9,9,8,(g,a)=>{
      const columns=b.cells.filter(cellPresent);
      if(columns.length<8) {
        for(const c of columns) {
          const u=b.x+c.gx,v=b.y+c.gy;
          box(g,a,u,v,1,1,0,.68,brick);
          box(g,a,u+.38,v+.38,.24,.24,.68,3.45,green);
          if(columns.length>=6){
            const p={x:u+.5,y:v+.5,z:4.2};
            drawWorldPoly(g,[p,{...p,x:p.x+1.2,y:p.y+.5},{x,y,z:5.8}],ceremony?red:green);
          }
        }
        return;
      }
      const tier=(r:number,z:number,R:number,Z:number,c:number)=>{
        const lower=ring(x,y,r,z,8), upper=ring(x,y,R,Z,8);
        for (let i=-1;i<3;i++) {
          const p=(i+8)%8,q=(i+9)%8;
          drawWorldPoly(g,[lower[p],lower[q],upper[q],upper[p]],shade(c,1-i*.14),a);
        }
        drawWorldPoly(g,upper,shade(c,1.09),a);
      };
      tier(4.1,0,4.1,.21,brick);
      tier(3.8,.21,3.8,.46,cantera);
      tier(3.54,.46,3.54,.82,brick);
      tier(3.6,.82,3.6,.96,cream);
      for(const p of ring(x,y,3.1,1,8)) {
        box(g,a,p.x-.18,p.y-.18,.36,.36,.96,.48,cantera);
        box(g,a,p.x-.085,p.y-.085,.17,.17,1.44,2.8,green);
        for(const z of [1.46,3.68,4.05]) box(g,a,p.x-.15,p.y-.15,.3,.3,z,.13,gold);
      }
      for(const z of [1.25,1.85,3.74]) {
        const arc=ring(x,y,3.1,z,8);
        for(let i=-1;i<3;i++) {
          if(i===1 && z<2) continue;
          const p=arc[(i+8)%8],q=arc[(i+9)%8];
          const rail=ceremony&&z===1.85;
          drawWorldPoly(g,[p,q,{...q,z:z+.085},{...p,z:z+.085}],rail?red:iron,a);
          if(z===1.25) for(let j=1;j<8;j++) {
            const u=p.x+(q.x-p.x)*j/8,v=p.y+(q.y-p.y)*j/8;
            box(g,a,u,v,.05,.05,z,.6,green);
          }
        }
      }
      tier(4.2,4.17,4.21,4.43,ceremony?red:green);
      tier(4.25,4.43,4.25,4.54,gold);
      const eave=ring(x,y,4.25,4.54,8),crown=ring(x,y,.82,5.9,8);
      for(let i=0;i<8;i++){
        const j=(i+1)%8;
        drawWorldPoly(g,[eave[i],eave[j],crown[j],crown[i]],shade(ceremony?red:green,[1.14,.92,.84,.98,1.12,1.5,1.48,1.26][i]),a);
        const e=eave[i],p=crown[i];
        drawWorldPoly(g,[e,{...e,x:e.x+.11},p],gold,a);
      }
      tier(.82,5.9,.82,6.54,cream);
      tier(.98,6.54,.16,7.22,green);
      box(g,a,x-.09,y-.09,.18,.18,7.2,.46,gold);
      if (ceremony) box(g,a,x-2.12,y+3.12,4.24,.11,1.85,.22,red);
    },false,b);
  }
  kiosk(93.5,111);
  if(stage>=5) kiosk(94,128,true);

  const statue=host('vp.statue');
  if(statue)piece(87.1,127.6,5.4,4,4,g=>bronze(g,statue,lots['vp.statue']?.count??0),false,statue);

  function flags(x:number,y:number,width:number,h:number) {
    piece(x,y,width,.3,h+.4,(g,a,tick)=>{
      for (const u of [x-width/2,x+width/2]) box(g,a,u,y,.095,.095,0,h+.2,iron);
      const pt=(k:number)=>({x:x-width/2+width*k/18,y,z:h-.87*Math.sin(k*Math.PI/18)});
      for(let i=0;i<18;i++) {
        const p=pt(i),q=pt(i+1);
        drawWorldPoly(g,[p,q,{...q,z:q.z+.04},{...p,z:p.z+.04}],iron,a);
        drawWorldPoly(g,[p,q,{x:(p.x+q.x)/2,y:y+.22*Math.sin(tick*2+i),z:p.z-.78}],tile[i%tile.length],a);
      }
    },true);
  }
  if(event==='music'||stage>=4) {
    flags(93.5,102,29,5.3);
    flags(93.5,121,29,5.3);
  }
  if(stage>=2) flags(14,-23,20,4.4);
  if(event==='barbecue') flags(199,114,30,5.3);

  function canopy(x:number,y:number,w:number,d:number,z:number,c:number,striped=true,b?:Building) {
    if(!b) {
      const cols=Math.floor(w),rows=Math.floor(d);
      b=shell(t,{id:'vp.canopy-'+Math.floor(x)+'-'+Math.floor(y+60),label:'Toldo',x:x-cols/2,y:y-rows/2,
        w:cols,d:rows,posts:[{x:0,y:0},{x:0,y:rows-1},{x:cols-1,y:0},{x:cols-1,y:rows-1}]});
      t.buildings.push(b);
    }
    piece(x,y,w,d,z+1.1,(g,a)=>{
      for(const c of b.cells) if(cellPresent(c))
        box(g,a,b.x+c.gx+.43,b.y+c.gy+.43,.14,.14,0,z,iron);
      if(!b.cells.every(cellPresent))return;
      const n=striped?10:1;
      for(let i=0;i<n;i++) {
        const u=x-w/2+w*i/n,color=i%2?cream:c;
        const p={x:u,y:y-d/2,z:z+.67},q={x:u,y:y+d/2,z};
        drawWorldPoly(g,[p,{...p,x:u+w/n},{...q,x:u+w/n},q],color,a);
        box(g,a,u,y+d/2,w/n,.08,z-.3,.3,color);
      }
    },false,b);
    return b;
  }
  if(stage>=3) {
    const drive=shell(t,{id:'vp.drive',label:'Ventanilla · Marisol',x:152,y:118.5,w:8,d:5,
      posts:[{x:0,y:0},{x:0,y:4},{x:7,y:0},{x:7,y:4}]});
    t.buildings.push(drive);
    const lifts=Math.min(3,lots['vp.marisol']?.count??0);
    canopy(156,121,8.1,5.5,4.2+lifts*.7,plum,true,drive);
    if(lifts)piece(156,123.5,8,1,5+lifts*.7,(g,a)=>{
      if(!drive.cells.every(cellPresent))return;
      for(let i=0;i<16;i++)box(g,a,152+i/2,123.65,.5,.21,3.46+lifts*.7,.38,i%2?gold:iron);
    },false,drive);
  }
  if(stage>=4) canopy(25.8,-27,5.2,7,3.6,red,false);
  for(let i=0;i<(event==='market'?6:3);i++){
    const x=128+i*5;
    const stall=canopy(x,103,4.7,3.2,2.45,tile[i]);
    piece(x,104,3.9,1,1.4,(g,a)=>{
      box(g,a,x-1.9,103.5,3.8,.9,.06,.79,brick);
      for(let j=0;j<6;j++) box(g,a,x-1.84+j*.61,103.58,.53,.72,.86,.3,[gold,0xb53b26,0x8aa233][(i+j)%3]);
    },false,stall);
  }
  for(const i of [1,3,7]) {
    if(i===7&&stage<2) continue;
    canopy(192.4+12*(i%3),[14,42,73][Math.floor(i/3)],4.3,5.1,2.8,[green,brick,cream][i%3],false);
  }

  // The Bandidos field has watched more audits than the town hall.
  const board=host('vp.scoreboard'), stands=host('vp.stadium'), kioskStand=host('vp.concessions');
  if(board)sign(22,92,stage>=4?14:stage===1?6:10,stage===1?1.4:3,stage===1?0x465947:navy,
    stage===1?['BANDIDOS','3   2']:stage===3?['LOS BANDIDOS','REVISION']:['LOS BANDIDOS','8   6','RECIBOS'],
    'vp.scoreboard',board);
  if(stage>=2) {
    sign(37,103,7,1.8,navy,stands?['PATROCINA','HEAVY SHOP']:['JUEGO','EN OBRA']);
    if(stands){
      canopy(34.7,118,5,3.3,2.7,navy,false,stands);
      canopy(9.3,118,5,3.3,2.7,navy,false,stands);
    }
  }
  if(kioskStand) {
    canopy(36,128,7,4,3,red,true,kioskStand);
    sign(36,130.2,7,3.8,red,['ELOTES']);
    piece(36,127.5,5,3,2.6,g=>{
      for(const cell of kioskStand.cells) if(cellPresent(cell)){
        const x=kioskStand.x+cell.gx,y=kioskStand.y+cell.gy;
        const low=cell.gy===2&&cell.gx!==0&&cell.gx!==4;
        box(g,1,x,y,.99,.99,0,low?1:2.72,low?navy:brick);
        if(low){
          box(g,1,x,y+.8,1,.4,1,.11,cream);
          box(g,1,x+.21,y+.92,.18,.19,1.11,.41,cell.gx%2?gold:red);
        }
      }
    },false,kioskStand);
  }
  const rows=[0,1,2,3,5,7][stage];
  if(stands) {
    for(const [offset,count] of [[0,8],[8,10],[18,8]]) {
      piece(7+offset+count/2,127,count,rows*.81,rows*.58+1,(g,a)=>{
        for(let i=0;i<rows;i++) {
          const y=125+i*.81,z=.45+i*.55;
          const line=i<rows/2?0:stands.d-1;
          let start=-1;
          for(let j=offset;j<=offset+count;j++){
            const present=j<offset+count&&solid(stands,j,line);
            if(present&&start===-1)start=j;
            if(!present&&start!==-1){
              box(g,a,7+start,y,j-start,.81,0,z,0xadac9f);
              box(g,a,7+start,y+.24,j-start,.44,z,.19,i%3===2?gold:navy);
              if(stage>=4)for(let k=start;k<j;k++)
                box(g,a,7.08+k,y+.58,.81,.12,z+.18,.45,i%3===2?gold:navy);
              start=-1;
            }
          }
        }
      },false,stands);
    }
    if(stage>=5) canopy(21,128,22,5.8,6.2,navy,false,stands);
    if(event==='sports'||stage===5) flags(22,121.5,33,6.3);
  }
  for(const [x,y] of [[7,94],[36,94],[6,124],[36,124]].slice(0,stage>=4?4:stage>=2?2:1)){
    const lamp=t.props.find(p=>p.assetId==='light'&&Math.abs(p.x+p.w/2-x)<.01&&Math.abs(p.y+p.d/2-y)<.01);
    piece(x,y,4,.8,11,(g,a)=>{
      if(lamp?.broken)return;
      const h=stage>=4?9:5.5;
      box(g,a,x-.14,y-.14,.28,.28,0,h,iron);
      box(g,a,x-1.8,y-.26,3.6,.5,h,1.35,iron);
      for(let j=0;j<2;j++) for(let i=0;i<5;i++)
        box(g,a,x-1.65+.69*i,y+.24,.51,.12,h+.12+j*.6,.43,0xffefa2);
    },true);
  }

  if(stage>=4) {
    const caseSign=sign(25.6,-21,6.6,2.1,navy,['MISTERIO','DE INGENIERIA']);
    piece(25.6,-21,4,2,2.2,(g,a)=>{
      box(g,a,24,-21.7,3.2,1.5,0,.72,iron);
      for(const [x,z] of [[24.45,.74],[25.17,1.1],[26,.92]]) {
        box(g,a,x,-21.3,.7,.9,z,.52,0xb99454);
        box(g,a,x+.13,-21.4,.14,.8,z+.42,.36,0x61422a);
      }
      box(g,.34*a,24,-21.7,3.2,1.5,.72,1.35,0x93cfcf);
      box(g,a,24,-21.7,3.2,1.5,2.07,.08,iron);
    },false,caseSign);
    const replay=host('vp.replay');
    if(replay)piece(31.6,93,4,2,4,(g,a)=>{
      if(!replay.cells.every(cellPresent)){
        for(const c of replay.cells) if(cellPresent(c))box(g,a,30+c.gx,92+c.gy,1,1,0,2,navy);
        return;
      }
      box(g,a,30,92,3.2,2,0,2.6,navy);
      box(g,a,30.25,94,2.7,.1,1.37,.97,lagoon);
      box(g,a,29.7,91.7,3.8,2.6,2.6,.18,gold);
      box(g,a,31.4,92.7,.16,.16,2.78,.93,iron);
      box(g,a,31.17,92.55,.6,.83,3.58,.39,iron);
    },false,replay);
  }
  for(let i=0;i<9;i++) {
    if(!t.buildings.some(b=>b.lotId==='vp.jacaranda-'+i)) continue;
    const x=183+12*(i%3),y=[17,45,76][Math.floor(i/3)];
    const c=[cantera,brick,0xa6b9ac,0xe9ad76][i%4];
    const side=shell(t,{id:'vp.wall-'+i,label:'Tapia',x,y:y-19,w:1,d:18,material:'block'});
    const gate=shell(t,{id:'vp.gate-'+i,label:'Reja',x,y:y-1,w:7,d:1,material:'block'});
    t.buildings.push(side,gate);
    piece(x,y-10,.3,19,1.4,(g,a)=>{
      for(const panel of side.cells) if(cellPresent(panel)) {
        const v=y-19+panel.gy;
        box(g,a,x,v,.18,1,0,.87,c);
        box(g,a,x-.03,v,.24,1,.87,.12,cream);
        if(panel.gy%4===0)box(g,a,x-.1,v,.38,.4,0,1.24,c);
      }
    },false,side);
    piece(x+3.5,y-.52,7,.46,1.56,(g,a)=>{
      for(const u of [0,2.8,4.1,6.76]) if(solid(gate,Math.floor(u),0)) {
        box(g,a,x+u,y-.75,.37,.38,0,1.34,c);
        box(g,a,x+u-.04,y-.81,.46,.48,1.34,.13,cream);
      }
      for(const u of [.32,4.44]){
        if(!solid(gate,Math.floor(u)+1,0))continue;
        box(g,a,x+u,y-.66,2.47,.25,0,.63,c);
        for(const z of [.67,1.13]) box(g,a,x+u,y-.59,2.47,.07,z,.067,iron);
        for(let j=0;j<8;j++)box(g,a,x+u+.31*j,y-.59,.06,.065,.66,.58,iron);
      }
      if(!solid(gate,4,0))return;
      const plate=new DetailPen(g,(u,v)=>({x:x+4.6+u,y:y-.393,z:v}),a,1.6);
      plate.rect(0,.07,1.6,.52,navy);
      plate.label(String(121+i*2),.12,.43,cream,0,1);
    },false,gate);
  }
  if(stage>=4){
    const pit=shell(t,{id:'vp.smoker',label:'Asador',x:199.6,y:123.5,w:11,d:3});
    t.buildings.push(pit);
    piece(205,125,11,4,6,(g,a,tick)=>{
    if(!pit.cells.every(cellPresent)){
      for(const tile of pit.cells) if(cellPresent(tile))
        box(g,a,pit.x+tile.gx,pit.y+tile.gy,1,1,.02,.7,iron);
      return;
    }
    // El Buen Corte's trailer has triple axles and a split horizontal steel pit.
    box(g,a,199.6,123.5,11,3,.66,.46,gold);
    for(const x of [200.7,201.9,203.1,209.4]){
      box(g,a,x-.48,126.35,.96,.33,.03,.95,iron);
      box(g,a,x-.22,126.68,.44,.05,.3,.43,0x97978a);
    }
    for(let i=0;i<2;i++) {
      const x=200+i*4.8;
      const p=(u:number,n:number)=>({x:x+u,y:125+1.24*Math.cos(n*Math.PI/6),z:2.38+1.24*Math.sin(n*Math.PI/6)});
      for(let j=-3;j<9;j++)
        drawWorldPoly(g,[p(0,j),p(4.76,j),p(4.76,j+1),p(0,j+1)],shade(iron,1+.62*Math.sin(j*.51)),a);
      drawWorldPoly(g,Array.from({length:12},(_,k)=>p(4.76,k)),0x202629,a);
      box(g,a,x+.63,126.21,3.42,.16,2.7,.15,0x985236);
      box(g,a,x+.43,124.8,.4,.4,3.53,1.83,iron);
      for(let k=0;k<4;k++) {
        const u=(tick*.46+k*.25)%1;
        drawWorldPoly(g,ring(x+.62+1.7*u,125+.34*Math.sin(5*u),.21+.65*u,5.32+2*u,9),0xd7d0c5,a*.5*(1-u));
      }
    }
    },true,pit);
  }

  // On the paseo a narrow timber lattice frames the namesake of the resaca.
  if(stage>=5) {
    sign(93,169,12,2.8,green,['PASEO DE LA','RESACA']);
    for (const x of [77,109]) canopy(x,169,7.2,3.6,2.6,green,false);
  }
  // Fan palms mark the irrigated promenade and boulevard, not the dry fringe.
  for(const x of [12,44,59,78,104,131,145,168,188,216]){
    for(const y of stage>=3?[149,166]:[149]){
      if(y===149 && [59,78,145].includes(x)) continue;
      piece(x,y,5,5,9,(g,a)=>{
        const h=5.2+(x%4)*.86;
        box(g,a,x-.17,y-.17,.34,.34,0,h,0x825737);
        for(let j=0;j<6;j++) box(g,a,x-.24,y-.24,.48,.48,h-1.39+j*.23,.12,0xbf824d);
        for(let k=0;k<12;k++){
          const angle=k*Math.PI/6;
          const p=(r:number,u:number,z:number)=>({x:x+Math.cos(angle+u)*r,y:y+Math.sin(angle+u)*r,z:h+z});
          const fall=.09*Math.sin(k+x);
          drawWorldPoly(g,[p(0,0,.1),p(1.4,-.27,.6),p(k%2?2.6:2.2,0,fall-(k%2?.47:1.1)),p(1.4,.27,.6)],k%3?0x477d39:0x8d9e37,a);
          drawWorldPoly(g,[p(0,0,.1),p(1.4,0,.74),p(1.4,.23,.6)],0x96bb4f,a);
        }
      });
    }
  }
}

/** The old square has continuous arcades. Their bays, the enamel storefront
 * valances and the Jacaranda security grilles follow the normal lens fade. */
const porvenirWall: NonNullable<Building['placeWall']>=(g,b,s,alpha,detail)=>{
  const id=b.lotId!.slice(3), south=s.dir==='south', size=b.cellSize;
  if (south?s.gy0!==b.d-1:s.gx0!==b.w-1) return;
  const x=b.x+size*(s.gx0+ +!south),y=b.y+size*(s.gy0+ +south),z=s.floor*FLOOR_Z;
  const n=1+(south?s.gx1-s.gx0:s.gy1-s.gy0);
  const pen=new DetailPen(g,(u,v,o=0)=>({x:x+(south?u:o),y:y+(south?o:u),z:z+v}),alpha,n*size);
  const civic=id==='presidencia'||id==='correo'||id==='archivo'||id==='auditorio';
  if(civic){
    pen.rect(0,0,n*size,FLOOR_Z,south?0xe2ae74:0xc4794b);
    for(let i=0;i<n;i++) {
      const center=(i+.5)*size;
      for(const radius of [.48,.395]){
        const base=s.floor?.44:.06;
        const arch=[[center-radius,base],[center+radius,base]];
        for(let j=0;j<=10;j++){
          const a=j*Math.PI/10;
          arch.push([center+radius*Math.cos(a),1.44+radius*Math.sin(a)]);
        }
        pen.poly(arch,radius>.4?cream:iron);
      }
      pen.rect(center-.32,s.floor?.49:.1,.64,s.floor?.88:1.27,s.floor?0x466e70:0x55402f);
      pen.rect(center-.022,.45,.044,.9,cantera);
      if(detail) {
        pen.rect(center-.36,1.35,.72,.055,cantera);
        pen.box(center-.08,.06,1.8,.16,.12,.23,cream);
      }
      pen.box(i*size,0,0,.116,.14,2.14,cream);
      pen.box(i*size-.03,.02,1.36,.18,.18,.12,cantera);
    }
    pen.box(0,0,2.06,n*size,.23,.19,cream);
    if(s.floor===1&&south) {
      pen.box(0,0,.05,n*size,.53,.16,green);
      pen.rect(0,.81,n*size,.06,iron,.48);
      if(detail) for(let i=0;i<n*4;i++)pen.rect(i*size/4,.2,.04,.63,iron,.48);
    }
    return;
  }
  if(!south||s.floor) return;
  if(['marisol','tortillas','tacos','mercado','raspas','flores','farmacia','foto','libreria','neveria'].includes(id)){
    const c=b.fasciaColor??green;
    for(let i=0;i<n*3;i++){
      const u=i*size/3,w=size/3,ink=i%2?cream:c;
      const corner=(v:number,o:number)=>({x:x+v,y:y+o,z:2.15-.35*o});
      drawWorldPoly(g,[corner(u,0),corner(u+w,0),corner(u+w,1.04),corner(u,1.04)],ink,alpha);
      pen.rect(u,1.64,w,.16,ink,1.04);
    }
    pen.rect(0,.07,n*size,.16,c);
  } else if(id.startsWith('jacaranda-')) {
    pen.rect(0,.02,n*size,.17,brick);
    pen.box(0,0,2.11,n*size,.23,.11,cream);
    if(detail) for(let i=0;i<n;i++) {
      const u=i*size;
      if((s.gx0+i)%2) continue;
      pen.rect(u+.15,.6,.85,.063,iron);
      pen.rect(u+.15,1.62,.85,.063,iron);
      for(let k=0;k<5;k++)pen.rect(u+.15+k*.2,.6,.03,1.02,iron);
    }
  } else if(['rafa','sol','otra','soldadura','torque'].includes(id)){
    pen.rect(0,.06,n*size,.23,b.fasciaColor??red);
    pen.box(0,0,2.05,n*size,.75,.14,b.fasciaColor??red);
    if(detail) for(let i=0;i<n;i++)pen.rect(i*size,.3,.045,1.73,0x846448);
  }
};
