import type { Graphics } from 'pixi.js';
import type { HomeYardLayoutInputs } from '../game/session';
import type { HomeZone, Town } from '../world/town';
import { shell, standing } from '../world/villaParts';
import { cellPresent } from '../structure/types';
import { spawnAsset } from '../world/catalog';
import { createVehicle } from '../vehicle/runtime';
import { depthKey, worldToScreen } from '../world/iso';
import { drawGroundPoly as slab, drawOrientedGround as stripe, drawIsoBox as box } from './drawIso';
import { DetailPen } from './facadeDetails';
import { yardDisplays } from './yardDisplays';

const ink = 0x17262c, brass = 0xffbc37, light = 0xfff0bd, steel = 0x9eaeb0, teal = 0x19665f;
const red = 0xb9412c, dark = 0x344047;
const wall = (g: Graphics, x: number, y: number, width: number, scale=1) =>
  new DetailPen(g, (u, v, out = 0) => ({ x:x + u*scale, y:y + out, z:v }), 1, width);

/** Recessed loading bays. The middle shutter is always up for incoming rigs. */
export function shopFront(g: Graphics, x: number, y: number, stage: number, scale: number) {
  const face = wall(g, x, y, 15, scale);
  face.rect(0, 0, 15, 2.42, dark);
  for (let i=0; i<5; i++) {
    const u = i*3, bay = wall(g, x+u*scale, y, 3, scale);
    const open = i===2 || (i===4 && stage>=2) || (!i && stage>=4);
    const lift = open ? 1.88 : i===1 ? .47 : .12;
    bay.rect(.11, 0, 2.78, 2.22, 0x101b20);
    bay.rect(.2, .12, 2.6, .16, 0x745237);
    if (open) {
      for (const side of [.29,2.34]) {
        bay.rect(side, .22, .37, 1.4, 0x93422a);
        for (let n=0; n<4; n++) bay.rect(side+.03, .34+n*.29, .31, .065, steel);
      }
      bay.rect(.75, 1.62, 1.48, .08, 0xf7cb7b);
      bay.rect(1.06, .38, .89, .52, 0x3b5a62);
      bay.rect(1.16, .57, .69, .07, light);
    }
    for (let z=lift; z<2.08; z+=.19) bay.rect(.16, z, 2.68, .16, stage>=3 ? 0x398979 : 0x819994);
    bay.rect(.15,lift,2.7,.09,brass);
    if (!open) for (let n=0; n<4; n++) {
      bay.rect(.26+.64*n,1.1,.55,.37,ink);
      bay.rect(.29+.64*n,1.17,.48,.25,n===3 ? 0x809fa0 : 0x425b66);
    }
    bay.box(0,.03,0,.16,.17,2.28,brass);
    for (let n=0;n<3;n++) bay.rect(0,.21+n*.29,.16,.12,ink,.21);
    bay.box(.46,.07,2.1,2.1,.24,.19,dark);
    bay.rect(.57,2.14,1.87,.087,open ? 0xfff4cd : steel,.33);
    bay.rect(2.79,1.74,.15,.21,open ? 0x80ffd6 : 0xf15c36,.23);
  }
  face.box(-.16,.04,2.3,15.32,.47,.2,teal);
  face.rect(-.16,2.31,15.32,.08,brass,.52);
  // A rooftop porcelain sign gives the bay doors room to breathe.
  for (const u of [3.45,11.35]) face.box(u,-.22,2.31,.21,.31,1.58,dark);
  face.box(2.55,-.08,2.62,9.9,.24,1.49,ink);
  face.rect(2.6,2.68,9.8,1.37,teal,.18);
  face.rect(2.6,2.68,9.8,.09,brass,.2);
  face.label('HEAVY SHOP',2.92,.97,light,.21,.61);
  for (const u of [2.79,11.76]) {
    face.rect(u,3.04,.43,.57,brass,.23);
    face.rect(u+.08,3.16,.27,.29,ink,.24);
  }
  face.box(2.46,-.18,4.08,10.08,.54,.13,stage>=4 ? brass : steel);
}

/** The trigger is the whole outlined rectangle. Paint the lamps after the
 * baked roof shadow so the bay still reads at sunset and at night. */
function apronLights(g: Graphics, area: HomeZone, occupied: boolean, time: number, distance: number) {
  const {x,y,w,d} = area;
  const mx = x + w/2;
  const color = occupied ? 0x91ffe0 : 0xffdf62;
  const pulse = .55 + .1*Math.cos(time*3.5);
  slab(g,x,y,w,d,color,occupied ? .22 : .075);
  for (const edge of [x+.64,x+w-.82]) {
    slab(g,edge,y,.18,d,color,.92);
    slab(g,edge-.1,y,.38,d,color,.17);
    for (let n=0;n<7;n++) {
      const lit = Math.floor(time*6+n)%7<2;
      slab(g,edge-.28,y+.23+n*.68,.73,.23,color,lit ? .84 : .24);
    }
  }
  for (const start of [x+.64,x+w-2.52]) {
    slab(g,start,y+d-.16,1.88,.16,color,.95);
    slab(g,start,y+d-.27,1.88,.38,color,.18);
  }
  for (const edge of [-1,1]) {
    for (let i=0;i<3;i++) {
      const bright = Math.floor(time*3.2+i)%3 === 0;
      stripe(g,mx+edge*.48,y+1.36+i*1.1,edge*.55,1.25,.23,color,bright ? 1 : pulse);
    }
  }
  if (occupied || distance>26) return;
  // A matching wrench on the apron and in the cab ties the walking-speed
  // arrival to the instant shop shortcut. Leave the door sign unobstructed.
  const p = worldToScreen(mx,y+2.08,.61+.09*Math.cos(time*3.5));
  const u = p.x, v = p.y-8;
  g.circle(u,v,18).fill({color:ink,alpha:.95}).stroke({width:2.3,color});
  g.poly([u-5,v+17,u,v+23,u+5,v+17]).fill(color);
  g.moveTo(u-8,v+8).lineTo(u+2,v-2).stroke({width:4.8,color,cap:'round'});
  g.circle(u-8,v+8,1.24).fill(ink);
  g.circle(u+4.4,v-4.4,6.4).fill(color);
  g.poly([u+5,v-13,u+4.1,v-7,u+7,v-4.1,u+13,v-5,u+12,v-12]).fill(ink);
}

function serviceGround(g: Graphics, apron: HomeZone, lot: HomeZone, cleared: number) {
  const {x,y,w,d}=apron;
  const mx=x+w/2;
  slab(g,x-3,y-.3,w+6,6.8,0x716c5f,.68);
  for (let i=-1;i<=4;i++) slab(g,x+i*3,y-.3,.03,6.8,ink,.56);
  slab(g,x,y,w,d,0x505c55,.77);
  for (const edge of [x+.7,x+w-.84]) slab(g,edge,y,.14,d,brass);
  for (const start of [x,x+w-.68]) {
    slab(g,start,y,.68,d,ink,.8);
    for (let i=0;i<8;i++) stripe(g,start+.34,y+.31+i*.62,-.57,.71,.27,brass,.97);
  }
  for (const a of [x+.68,x+w-2.29]) slab(g,a,y+d-.14,1.61,.14,brass);
  for (const side of [-1,1]) {
    const a = mx + side*1.22;
    slab(g,a-.24,y+.12,.48,4.41,dark);
    for (let j=0;j<13;j++) slab(g,a-.18,y+.3+j*.31,.36,.066,steel,.68);
    for (let j=0;j<3;j++) stripe(g,mx+side*.48,y+1.36+j*1.1,side*.55,1.25,.23,brass);
    // Paired track marks continue out over the joint in the concrete.
    for (let j=0;j<22;j++) slab(g,mx+side*.67-.18,y+4.5+j*.26,.4,.13,ink,.32-j*.012);
  }
  for (const a of [9.5,21.5]) {
    slab(g,a-1.22,y+2.22,2.44,.31,ink);
    for(let i=0;i<15;i++) slab(g,a-1.14+i*.16,y+2.25,.061,.25,steel,.82);
  }
  // Stock service bays become numbered impound stalls as the career grows.
  slab(g,lot.x-.4,lot.y-.4,lot.w+.8,lot.d+.8,0x6e6f64,.86);
  for (let i=0;i<6;i++) {
    const u=lot.x+.21+i%3*5, v=lot.y+.14+Math.floor(i/3)*4.4;
    slab(g,u,v,4.91,4.26,i%2 ? 0x50585a : 0x535652,.85);
    slab(g,u+.12,v+.14,4.65,.09,i<cleared ? brass : light,.75);
    for (const side of [0,1]) {
      slab(g,u+.12+side*4.59,v+.14,.07,.66,light,.76);
      slab(g,u+.12+side*4.59,v+3.49,.07,.66,light,.76);
    }
    for (let j=0;j<12;j++) {
      const a=(i+2)*j*1.37;
      stripe(g,u+2.43+Math.sin(a)*(j*.13),v+2.16+Math.cos(a)*j*.09,a,.91,.28,0x212326,.13);
    }
    for(let k=0;k<=i;k++) slab(g,u+.22+k*.23,v+3.69,.146,.46,i<cleared ? brass : steel,.78);
  }
}

function truss(g: Graphics, x: number, y: number, stage: number) {
  const pen=wall(g,x,y,6.5);
  for(const u of [0,6]) {
    pen.box(u,-.15,0,.5,.81,.24,dark);
    pen.box(u+.07,0,.24,.36,.46,3.9,brass);
    for(let i=0;i<4;i++) pen.rect(u+.07,.36+i*.3,.36,.14,ink,.47);
    pen.rect(u+.11,1.7,.07,2.18,light,.47);
  }
  pen.box(-.21,-.12,4,6.92,.73,.58,brass);
  pen.rect(-.21,4.09,6.92,.34,stage>=3 ? teal : red,.62);
  for (let i=0;i<9;i++) pen.rect(.17+i*.73,4.09,.057,.34,dark,.63);
  for (const u of [.06,6.06]) {
    pen.box(u,0,4.58,.36,.36,.13,dark);
    pen.box(u+.06,.06,4.71,.24,.24,.19,0xff702e);
  }
}

function board(g: Graphics, x: number, y: number, count: number) {
  const pen=wall(g,x,y,6);
  for(const u of [.07,5.65]) pen.box(u,0,0,.26,.43,3.02,dark);
  pen.box(-.05,0,1.06,6.1,.51,2.01,ink);
  pen.rect(.07,1.18,5.86,1.76,teal,.52);
  pen.label('COUNTY '+String(Math.min(999,count)).padStart(3,'0'),2.03,.71,light,.54);
  // A complete set of seven lights for each county ladder.
  for(let i=0;i<7;i++) {
    const lit=count>0 && i<=((count-1)%7);
    pen.rect(.47+i*.75,1.32,.57,.45,ink,.53);
    pen.rect(.52+i*.75,1.39,.47,.31,lit ? brass : 0x46695f,.55);
  }
  pen.box(-.22,-.17,3.06,6.44,.98,.12,brass);
}

function tools(g: Graphics, x: number, y: number, stage:number) {
  const pen=wall(g,x,y,3);
  pen.box(0,0,0,3,.95,.12,dark);
  pen.box(.02,.02,.12,1.12,.87,1.16,red);
  for(let i=0;i<5;i++) {
    pen.rect(.1,.23+i*.19,.97,.15,0x9b332b,.91);
    pen.rect(.26,.31+i*.19,.63,.048,steel,.93);
  }
  pen.box(.04,.08,1.27,1.08,.87,.11,steel);
  pen.box(1.27,.02,.12,1.72,.23,1.8,stage>=3 ? teal : dark);
  for(let i=0;i<4;i++) {
    pen.rect(1.41+i*.38,.97,.065,.66-(i%2)*.14,steel,.28);
    pen.rect(1.33+i*.38,1.5-(i%2)*.14,.22,.19,brass,.28);
  }
  pen.box(1.25,.08,.83,1.74,.88,.14,steel);
  for(const u of [1.3,2.84]) pen.box(u,.69,.12,.12,.16,.71,dark);
  pen.box(1.85,.38,.97,.83,.35,.19,ink);
  pen.box(1.85,.38,1.16,.23,.35,.18,steel);
}

/** The old parts rack is now the covered service hatch. Its counter, clerk
 * and canopy share a single breakable footprint beside the working bays. */
function reception(g: Graphics, x: number, y: number, stage: number) {
  const face=wall(g,x,y,3);
  face.box(0,0,0,3,.91,.86,dark);
  face.box(.05,0,.86,2.9,.09,1.34,teal);
  face.rect(.17,.98,2.66,1.08,ink,.11);
  for (let i=0;i<4;i++) {
    face.rect(.32+i*.32,1.54,.25,.32,i%2 ? steel : light,.16);
    face.rect(.35+i*.32,1.69,.18,.04,dark,.17);
  }
  for(const side of [.05,2.82]) face.box(side,.07,.86,.12,.78,1.99,steel);
  // Coveralls, work shirt, ear defenders and cap, behind a half-height door.
  face.box(1.83,.18,.87,.52,.32,.55,0x316480);
  face.rect(1.93,.98,.32,.37,0x2b464f,.52);
  for(const side of [1.91,2.19]) face.rect(side,.98,.065,.42,brass,.53);
  face.box(1.94,.22,1.41,.3,.3,.32,0xbc7457);
  face.rect(1.94,1.58,.3,.06,ink,.53);
  face.box(1.88,.15,1.73,.43,.42,.12,brass);
  face.box(1.89,.46,1.71,.42,.22,.04,brass);
  for(const side of [1.78,2.32]) {
    face.box(side,.25,1.03,.13,.34,.2,0x316480);
    face.box(side,.58,1.03,.13,.16,.13,0xbc7457);
  }
  face.box(-.08,.55,.89,3.16,.61,.13,steel);
  face.box(.3,.65,1.02,.55,.32,.31,red);
  face.box(.35,.68,1.32,.44,.23,.03,ink);
  face.box(1.03,.64,1.02,.45,.35,.02,light);
  for(const side of [.2,2.52]) face.rect(side,.13,.26,.61,brass,.94);
  face.rect(.59,.14,1.82,.6,teal,.95);
  face.box(-.17,-.12,2.79,3.34,.92,.18,stage>3 ? teal : red);
  for(let i=0;i<6;i++) face.rect(-.12+i*.56,2.74,.28,.21,light,.83);
  face.rect(.51,2.69,1.87,.06,0xffefb4,.82);
}

/** Moving parts stay separate from the cached shop front. All hard scenery
 * has a matching breakable frame in the same solver as the test lanes. */
export function fitRepairYard(t:Town, options: HomeYardLayoutInputs) {
  const home=t.home!, items=yardDisplays.get(home)!;
  const {apron,trophy}=home, stage=options.stage ?? 1;
  const cleared = t.vehicles.filter(v=>v.yardOwner==='trophy').length;
  // Both zones have a permanent floor painting. Retain the actual trigger boxes.
  home.pads=home.pads.filter(p=>!(p.x===apron.x && p.y===apron.y || p.x===trophy.x && p.y===trophy.y));
  const previous=t.placeGround;
  t.placeGround=(g,town)=>{
    previous?.(g,town);
    serviceGround(g,apron,trophy,cleared);
    for (const x of [4.5,25.8]) slab(g,x-.3,13.1,3.4,3.15,0x292625,.37);
    slab(g,5.4,27.7,6.53,.77,ink,.45);
  };
  const fixtures = [
    {id:'hoist', label:'Bridge hoist', x:5.45, y:27.7, w:13, d:1, cs:.5, posts:[{x:0,y:0},{x:12,y:0}], run:truss},
    {id:'tally', label:'County tally', x:15.3, y:34.85, w:6, d:1, posts:[{x:0,y:0},{x:5,y:0}], run:board},
    {id:'bench', label:'Welding table', x:25.8, y:14, w:3, d:1, run:tools},
    {id:'parts', label:'Service counter', x:4, y:14, w:3, d:1, run:reception}
  ].map(spec=>{
    const b=shell(t,{...spec,id:'vp.service-'+spec.id});
    t.buildings.push(b);
    const alive=()=>standing(b) && b.cells.every(cellPresent);
    items.push({key:'service:'+spec.id+':'+stage+':'+options.countiesCleared,
      depth:depthKey(spec.x+spec.w*b.cellSize/2,spec.y+b.cellSize,1), visible:alive,
      run:g=>spec.run(g,spec.x,spec.y,spec.id==='tally' ? options.countiesCleared : stage)});
    return {spec, b, alive};
  });
  // Only put equipment in unclaimed stalls. The original six crushed cruisers,
  // regional signs, and incoming souvenirs keep their established addresses.
  for(const [i,id] of ['pickup','', 'skid-steer','', 'forklift',''].entries()) {
    if(i<cleared || !id) continue;
    const v=createVehicle(id,trophy.x+2.6+(i%3)*5,trophy.y+2.2+Math.floor(i/3)*4.4,i===2 ? Math.PI : 0,1);
    v.yardOwner='service';
    t.vehicles.push(v);
  }
  for (const [x,y] of [[6.4,18.9],[24.6,17.7],[23.3,18.25],[4.1,30.9],[4.2,32.2],[22,33.6]]) {
    t.props.push(spawnAsset('traffic-barrel',x,y));
  }
  for (const [i,id] of ['pallet-stack','tires','crate-stack'].entries()) {
    t.props.push(spawnAsset(id,1.65,10.35+i*2.15));
    if (cleared<4) t.props.push(spawnAsset(id,6.75+i*1.61,32.3));
  }
  const oldDecor=t.placeDecor;
  const motion=typeof matchMedia==='function' ? matchMedia('(prefers-reduced-motion: reduce)') : undefined;
  t.placeDecor=(town,d,clock)=>{
    const pieces=oldDecor?.(town,d,clock) ?? [];
    if (motion?.matches) clock=0;
    const {x:ax,y:ay,w:aw,d:ad}=apron;
    const occupied=d.x>=ax && d.x<=ax+aw && d.y>=ay && d.y<=ay+ad;
    const distance=Math.hypot(d.x-ax-aw/2,d.y-ay-ad/2);
    pieces.push({...apron,h:3,cmd:{
      depth:depthKey(ax,ay-1),
      run:g=>apronLights(g,apron,occupied,clock,distance),
    }});
    for(const {b,spec,alive} of fixtures) {
      const {x,y,id}=spec;
      if(!alive()) {
        // A severed post takes down its crossbar, never its surviving footing.
        if(standing(b)) pieces.push({x,y,w:spec.w,d:1,h:1,cmd:{depth:depthKey(x+1,y+1),run:g=>{
          for (const c of b.cells) if(cellPresent(c)) {
            box(g,x+c.gx*b.cellSize,y+c.gy*b.cellSize,b.cellSize,b.cellSize,0,.59,steel,dark,ink);
          }
        }}});
      } else if(id==='hoist') {
        pieces.push({x,y,w:7,d:1,h:5,cmd:{depth:depthKey(x+3.3,y+.65,3),run:g=>{
          const u=x+3.12+Math.sin(clock*.54)*1.24, z=2.82+.24*Math.sin(clock*1.88);
          box(g,u-.41,y-.05,.82,.76,3.65,.35,steel,red,dark);
          box(g,u-.34,y+.64,.68,.16,3.8,.72,brass,0xd67723,ink);
          for(const a of [-.12,.12]) box(g,u+a,y+.48,.039,.043,z,3.65-z,steel,ink,dark);
          box(g,u-.18,y+.31,.36,.36,z-.19,.21,brass,red,dark);
          const p=worldToScreen(u,y+.54,z-.19);
          g.moveTo(p.x,p.y).lineTo(p.x,p.y+4).bezierCurveTo(p.x+9,p.y+12,p.x-8,p.y+13,p.x-5,p.y+6)
            .stroke({width:2.5,color:ink});
        }}});
      } else if(id==='bench' && !motion?.matches && clock%3.6<1.37) {
        pieces.push({x,y,w:3,d:2,h:3,cmd:{depth:depthKey(x+2,y+1.05,2),run:g=>{
          const p=worldToScreen(x+2.12,y+.71,1.19);
          g.circle(p.x,p.y,9+2*Math.sin(clock*22)).fill({color:0x7cecff,alpha:.21});
          g.circle(p.x,p.y,2.5).fill(0xeeffff);
          for(let i=0;i<9;i++) {
            const a=i*2.4, t=(clock*2.9+i*.43)%1;
            const px=p.x+Math.cos(a)*t*21, py=p.y-Math.sin(a)*t*14+16*t*t;
            g.moveTo(px,py).lineTo(px+Math.cos(a)*3,py+2*t)
              .stroke({width:1.38,color:i%2 ? 0xffce54 : light,alpha:1-t});
          }
        }}});
      }
    }
    return pieces;
  };
}
