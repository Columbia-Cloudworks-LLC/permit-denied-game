import { FLOOR_Z } from "../game/constants";
import type { Graphics } from "pixi.js";
import type { Building, InteriorFixture, RoofSection } from "../structure/types";
import type { FlatDeck } from "./buildingSurfaces";
import { drawIsoBox, drawTopCap } from "./drawIso";
import { shade } from "./palette";

const steel = 0x253a44, cream = 0xf7e7bf, red = 0xc32e22, gold = 0xffba31;

export function serviceColor(id: string) {
  if (id === "fire-station") return 0xab2820;
  if (id === "auto-repair-shop") return 0x15576a;
  if (id === "vehicle-service-depot") return 0x244b6b;
  if (id === "service-station-canopy") return 0x138783;
}

function painter(g: Graphics, x: number, y: number, z: number, alpha: number) {
  return (u: number,v: number,w: number,d: number,h: number,t: number,c: number) =>
    drawIsoBox(g,x+u,y+v,w,d,z+h,t,c,shade(c,.67),shade(c,.86),alpha);
}

// The entire parked engine belongs to one breakable machine in the apparatus room.
export function fireEngine(g: Graphics, f: InteriorFixture, z: number, alpha: number) {
  const {x,y,w,d} = f, box = painter(g,x,y,z,alpha);
  drawTopCap(g,x-.12,y-.14,w+.26,d+.26,z,steel,alpha*.52);
  box(.09,.05,w-.18,d-.1,.12,.33,steel);
  box(0,0,w,d,.39,.82,red);
  box(0,0,w,d,.78,.1,cream);
  for (const v of [.22,d-1.02]) {
    box(w-.07,v,.11,.56,.04,.56,0x18212b);
    box(w+.04,v+.13,.03,.30,.17,.30,0xadb8b4);
  }
  for (let i=0;i<3;i++) box(w,.12+i*.8,.03,.72,.61,.53,0xabb5b2);
  box(.1,.1,w-.2,d-1.59,1.21,.035,steel);
  for (const u of [.27,w-.38]) box(u,.09,.1,d-1.6,1.21,.11,cream);
  for (let j=0;j<8;j++) box(.32,.18+.29*j,w-.64,.07,1.25,.05,0xbcc7c7);
  box(.05,d-1.39,w-.10,1.33,1,.54,0x395467);
  box(w*.49,d-.06,.05,.02,1,.54,steel);
  box(0,d-1.44,w,1.44,1.54,.1,cream);
  box(.23,d-.5,w-.46,.16,1.64,.12,red);
  box(.62,d-.50,w-1.24,.16,1.64,.12,0xffd998);
  box(.58,d,w-1.16,.04,.47,.48,steel);
  for(let i=0;i<3;i++) box(.62,d+.04,w-1.24,.025,.53+i*.14,.04,cream);
  for(const u of [.12,w-.41]) box(u,d,.29,.05,.63,.16,0xffec99);
  box(0,d,w,.08,.24,.16,0xb1bfbe);
}

/** Roof furniture stays within surviving merged slabs. */
export function serviceRoof(g: Graphics, b: Building, deck: FlatDeck, alpha: number) {
  if (b.archetypeId !== "fire-station" && b.archetypeId !== "vehicle-service-depot") return;
  const {x0,y0,x1,y1,z} = deck;
  const box = painter(g,x0,y0,z,alpha);
  if (b.archetypeId === "fire-station" && !deck.floor && deck.gy1 >= b.d-1) {
    for (let i=0;i<3;i++) {
      const u = b.x + (2+3*i)*b.cellSize-x0, v=b.y+4.52*b.cellSize-y0;
      if (u<.1 || v<.1 || u+1.23>x1-x0 || v+.8>y1-y0) continue;
      box(u,v,1.12,.76,0,.15,steel);
      for(let j=0;j<5;j++) box(u+.06+j*.2,v+.06,.15,.64,.15,.045,0xada893);
    }
  }
  if (b.archetypeId === "fire-station" && deck.floor === 1 && deck.gx0 === 2 && deck.gy0 === 0 && x1-x0>1.6 && y1-y0>1.6) {
    // Communications mast and a louvered exhaust housing.
    if (x1-x0>5 && y1-y0>2.4) {
      box(2.2,.7,2,1.2,0,.13,steel);
      box(2.3,.8,1.8,1,.13,.46,0xa79f8a);
      for(let i=0;i<8;i++) box(2.45+i*.19,.9,.12,.8,.59,.02,steel);
      box(2.42,1.8,1.55,.02,.23,.24,steel);
    }
    box(.57,.57,.72,.72,0,.29,steel);
    box(.88,.88,.1,.1,.29,2.25,cream);
    for (const h of [.7,1.36,2.02]) box(.87,.87,.12,.12,h,.27,red);
    box(.55,.91,.75,.06,1.93,.06,steel);
    box(.82,.82,.22,.22,2.54,.16,red);
  }
  if (b.archetypeId !== "vehicle-service-depot" || deck.floor) return;
  // A strip of overhead glazing above each work lane.
  for(let i=0;i<5;i++) {
    const u = b.x + (i*3+.95)*b.cellSize-x0, v=b.y+5*b.cellSize-y0;
    if (u<.15 || v<.15 || u+1.34>x1-x0 || v+3.2>y1-y0) continue;
    box(u,v,1.25,3,0,.19,steel);
    for (let j=0;j<5;j++) box(u+.06,v+.06+j*.58,1.13,.53,.19,.04,0x80a4b0);
  }
}

export function canopyPost(g: Graphics,x: number,y: number,cut = 0) {
  const box=painter(g,x,y,0,1);
  box(0,0,.32,.32,cut,FLOOR_Z-cut,cream);
  if (cut < .52) box(-.05,-.05,.42,.42,cut,.52-cut,steel);
  if (cut < .64) box(-.05,-.05,.42,.42,Math.max(.52,cut),.64-Math.max(.52,cut),gold);
  if (cut < 2.1) box(-.13,-.13,.58,.58,Math.max(1.87,cut),2.1-Math.max(1.87,cut),0x138783);
}

/** Fascia segments live on individual canopy panels, never across a missing bay. */
export function canopyPanel(g: Graphics,b: Building,roof: RoofSection,alpha: number) {
  const x=Math.min(...roof.verts.map(v=>v.x)), y=Math.min(...roof.verts.map(v=>v.y));
  const w=Math.max(...roof.verts.map(v=>v.x))-x,d=Math.max(...roof.verts.map(v=>v.y))-y;
  const z=roof.verts[0]!.z,box=painter(g,x,y,z,alpha);
  const rim=b.fasciaColor ?? 0x138783;
  drawTopCap(g,x+.04,y+.04,w-.08,d-.08,z+.01,0xabb6b4,alpha);
  // Break the boardwalk at the same panel boundaries as the ordinary solar modules.
  if (b.exhibitDeck) {
    const boards = Math.max(1, Math.round(d/.38));
    const offset = Math.abs(Math.round((x-b.x+y-b.y)*10));
    for (let i=0;i<boards;i++) {
      const color = [0xb38356,0xb98d62,0xa97b54,0xc39466][(i+offset)%4];
      drawTopCap(g,x+.015,y+i*d/boards,w-.03,d/boards-.025,z+.03,color,alpha);
    }
  } else if (x+w < b.x+b.w*b.cellSize-.01 && y+d < b.y+b.d*b.cellSize-.01 && w>.8 && d>.8) {
    box(.14,.14,w-.28,d-.28,.01,.10,steel);
    for(let i=0;i<3;i++) for(let j=0;j<4;j++)
      drawTopCap(g,x+.18+i*(w-.32)/3,y+.18+j*(d-.32)/4,(w-.43)/3,(d-.46)/4,z+.12,(i+j)%3 ? 0x385876 : 0x476989,alpha);
  }
  for(const south of [true,false]) {
    if(south ? y+d<b.y+b.d*b.cellSize-.01 : x+w<b.x+b.w*b.cellSize-.01) continue;
    const strip=(h:number,t:number,c:number)=>box(south?0:w-.12,south?d-.12:0,south?w:.12,south ? .12 : d,h,t,c);
    strip(-.28,.33,rim);
    strip(.05,.075,gold);
    strip(.125,.10,cream);
  }
}
