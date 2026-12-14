import { drawFaceWindow, drawGroundPoly, drawIsoBox, drawWorldPoly } from '../../render/drawIso';
import { shade } from '../../render/palette';
import { FLOOR_Z } from '../../game/constants';
import type { Building } from '../../structure/types';
import type { Town } from '../town';
import { pitPoint } from './bisbeePit';

const STUCCO = 0xf6dfaf, TIMBER = 0x4b342b, TEAL = 0x125958, INK = 0x1f3038;
const HOUSES = [0xb94130, 0x2b8d93, 0xe1af59, 0x9e5a36, 0x6d8a62, 0xc5827f, 0xb3bca8];
const SHOP = [0x993a2c,0xc8804d,0x7a382d,0xc4ac6e];
const ORE = [0x7f6357,0x983f2b,0xae7841,0x9d5654,0x9b6839,0xb06742];
const ROCK = [0xc98253,0xce967a,0x855452,0xce7c3a,0x668284,0x6e4947,0xd4b18d];

const cuts: NonNullable<Town['placeGround']> = g => {
  // These are washes on the actual fitted mesh. Keep holes in the paint
  // for natural scree and brush, particularly at the top lip.
  for (let k=0; k<6; k++) {
    const foot = 8.2+4.25*k;
    for (let i=0; i<52; i++) {
      const t = i*Math.PI/26, u = (i+1)*Math.PI/26;
      const phase = 2.2*Math.cos(.27*i)+.51*k+2.8;
      const ore = ORE[k], rock = ROCK[Math.floor(phase)%ROCK.length];
      const strip = (inner:number, outer:number, colour:number, alpha:number) =>
        drawWorldPoly(g,[pitPoint(inner,t),pitPoint(outer,t),pitPoint(outer,u),pitPoint(inner,u)],colour,alpha);
      const light = .77+.29*Math.sin(t-.4);
      strip(foot,foot+3.26,shade(ore,light),.56);
      strip(foot,foot+.44,0x552f2d,.5);
      strip(foot+3.23,foot+4.25,0xd9b283,.79);
      strip(foot+3.05,foot+3.26,0xffdaa1,.8);
      const jitter = .32*Math.sin(13.42*phase+k);
      drawWorldPoly(g,[pitPoint(foot+.84+jitter,t),pitPoint(foot+2.7+jitter,t),
        pitPoint(foot+2.45-jitter,u),pitPoint(foot+1.13+jitter,u)],rock,.35);
    }
  }
  // Abandoned haul track on the west shoulder. Outer edge, twin ruts.
  for (let i=0; i<88; i++) {
    const station = (j:number, offset:number) => pitPoint(32.8-j*.212+offset,4.27-j*.095);
    for (const [a,b,paint,opacity] of [[-1,1,0xbca487,.85],[-.63,-.42,0x715141,.69],
      [.43,.66,0x735341,.6],[.95,1.15,0xecc690,.7]]) {
      drawWorldPoly(g,[station(i,a),station(i,b),station(i+1,b),station(i+1,a)],paint,opacity);
    }
  }

  // Short concrete flights flanked by dark stringers with breaks at landings.
  for (const [x,y,n] of [[62.65,52,59],[94.45,21,49]]) {
    for (let i=0; i<n; i++) {
      const at = y+i*.43, landing = i%13>=10;
      drawGroundPoly(g,x,at,1.78,.43,landing?0xc7a07b:0xd9c4a4);
      if (!landing) drawGroundPoly(g,x,at+.35,1.78,.08,0x715649);
      for (const edge of [x-.17,x+1.78]) {
        drawIsoBox(g,edge,at,.16,.42,0,.29,0xdbbd96,0x925d47,0x795342);
        if (!landing && i%3===0) drawIsoBox(g,edge+.05,at,.06,.08,.24,.6,0x59544c,INK,INK);
        if (!landing) drawWorldPoly(g,[{x:edge+.05,y:at,z:.79},{x:edge+.05,y:at+.43,z:.79},
          {x:edge+.05,y:at+.43,z:.87},{x:edge+.05,y:at,z:.87}],TEAL,1);
      }
    }
  }

  // Rolled curb and a pull-off overlooking the mouth of the cut.
  drawGroundPoly(g,112,87,33,4.7,0x9a795f,.91);
  for (let i=0; i<13; i++) {
    drawGroundPoly(g,112+i*2.5,88.2,.07,3.05,0xf0cd91);
    drawIsoBox(g,112.2+i*2.5,91.32,1.89,.28,0,.21,STUCCO,0x865c45,0x714536);
  }
  for (let i=0; i<5; i++) drawGroundPoly(g,85.4,76+i*.46,6.1,.415,0xe2bf93);
};

const faces: NonNullable<Building['placeWall']> = (g,b,s,alpha,detail) => {
  if (b.commandHq) return;
  const hotel=b.archetypeId==='copper-queen-hotel', library=b.archetypeId==='bisbee-library';
  const office=b.archetypeId==='muheim-block' && b.y>80;
  const mercantile=b.kind==='shop' && !hotel && !library && !office;
  const south=s.dir==='south', cs=b.cellSize, z=s.floor*FLOOR_Z;
  if (!hotel && !library && (south ? s.gy0!==b.d-1 : s.gx0!==b.w-1)) return;
  const x=b.x+(s.gx0+ +!south)*cs, y=b.y+(s.gy0+ +south)*cs;
  const start=south?s.gx0:s.gy0, count=1+(south?s.gx1:s.gy1)-start, len=count*cs;
  const seed=Math.floor(b.x*5+b.y*3);
  const paint=office?0x9f4f30 : hotel ? 0xe8ad80 : library ? 0xf1d8a9 :
    mercantile ? SHOP[seed%SHOP.length] : HOUSES[seed%HOUSES.length];
  const wood=hotel || library ? TEAL : [0x863d2f,0x156260,0x604432,0x4f593b][seed%4];
  const pane=(u:number,w:number,v:number,h:number,c:number,opacity=1)=>
    drawFaceWindow(g,x,y,x+(south?len:0),y+(south?0:len),z,z+FLOOR_Z,u/len,(u+w)/len,v,v+h,c,alpha*opacity);
  const pt=(u:number,offset:number,v:number)=>({
    x:x+(south?u:offset), y:y+(south?offset:u), z:z+v,
  });
  const box=(u:number,w:number,base:number,h:number,depth:number,c:number,off=0)=>
    drawIsoBox(g,x+(south?u:off),y+(south?off:u),south?w:depth,south?depth:w,z+base,h,
      shade(c,1.21),c,shade(c,.84),alpha);
  const arc=(u:number,w:number,spring:number,rise:number,paint:number)=>{
    const points=Array.from({length:10},(_,j)=>{
      const t=Math.PI*j/9;
      return pt(u+w*(1+Math.cos(t))/2,0,spring+rise*Math.sin(t));
    });
    drawWorldPoly(g,points,paint,alpha);
  };
  pane(0,len,0,1,south ? paint : shade(paint,.77));
  if (detail) for(let k=1;k<10;k++) pane(0,len,.1*k,.013,0x553128,.29);
  const recessed = hotel && south && s.gy0===5;
  const gallery = (office && !s.floor) || recessed || (library && s.floor===1);
  const porch = b.kind==='house' && south && !s.floor;
  const retail = mercantile && !s.floor && south;
  if (!s.floor) pane(0,len,0,.16,0x685649);
  for(let k=0;k<count;k++){
    const u=k*cs, index=start+k;
    const entry=south && !s.floor && index===Math.floor(b.w/2);
    const lamp=(index+seed+3*s.floor)%5===0;
    const width=retail?.99:.71, pad=(cs-width)/2, sill=entry?.07:.24;
    pane(u+pad-.067,width+.134,sill-.032,.765-sill,STUCCO);
    pane(u+pad,width,sill,.705-sill,INK);
    pane(u+pad+.06,width-.12,sill+.03,.645-sill,lamp?0xf2b354:0x466777);
    if (entry) pane(u+pad+.04,width-.08,.08,.31,wood);
    pane(u+pad,width,.48,.04,wood);
    if (retail || detail) pane(u+cs*.5-.02,.04,sill,.69-sill,STUCCO);
    if (hotel || library || mercantile || office) {
      arc(u+pad-.067,width+.134,1.69,.41,STUCCO);
      arc(u+pad,width,1.64,.36,INK);
      if (detail) arc(u+pad+.08,width-.16,1.68,.25,lamp?0xe69e4c:0x699397);
      box(u+.04,cs-.08,.41,.1,.15,STUCCO);
      if (!gallery) box(u+.02,.105,.03,2.18,.1,shade(paint,.8));
    }
    if (gallery || porch) {
      const deep=gallery?1.12:.59;
      box(u,cs,.08,.13,deep,TIMBER);
      box(u,.097,.16,2.12,.11,wood,deep-.1);
      box(u-.045,.19,1.98,.17,.22,STUCCO,deep-.2);
      if (!entry) {
        box(u,cs,.92,.09,.105,wood,deep-.1);
        for(let j=1;j<6;j++) box(u+cs*j/6,.039,.18,.75,.063,wood,deep-.08);
      }
      box(u,cs,2.14,.16,deep,wood);
      if (!k) box(len-.09,.09,.16,2.11,.11,wood,deep-.1);
    }
    if (retail) {
      const cloth=index%2?STUCCO:wood;
      drawWorldPoly(g,[pt(u,0,2.08),pt(u+cs,0,2.08),pt(u+cs,.91,1.69),pt(u,.91,1.69)],cloth,alpha);
      box(u,cs,1.54,.16,.08,cloth,.84);
    }
  }
  if (s.floor===b.floors-1 || hotel || library) {
    box(0,len,2.22,.12,.21,STUCCO);
    if (mercantile || hotel) for(let i=0;i<count;i++) box(i*cs+.04,.18,2,.19,.2,wood);
  }
};

export function dress(town: Town) {
  town.placeGround=cuts;
  for(const b of town.buildings) b.placeWall=faces;
}
