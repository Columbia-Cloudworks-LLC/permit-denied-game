import type { Graphics } from 'pixi.js';
import { drawGroundPoly, drawOrientedGround } from '../../render/drawIso';
import type { Town } from '../town';

const lime = 0xd9c69d, dark = 0x56504a, ochre = 0xd59742;

/** A trail of short slabs follows the same triangles as vehicles. */
function walk(g: Graphics, x: number, y: number, x1: number, y1: number, w: number, color = lime) {
  const distance = Math.hypot(x1-x,y1-y), heading = Math.atan2(y1-y,x1-x);
  const n = Math.ceil(distance / 2.4);
  for (let i = 0; i < n; i++) {
    const t = (i+.5)/n;
    drawOrientedGround(g,x+t*(x1-x),y+t*(y1-y),heading,distance/n-.034,w,color,.88);
  }
}

function terraces(g: Graphics) {
  for (const y of [128,148]) for (const x of [34,54,74]) {
    // Sluice channel between the berms. Don't paint over the drivable lane
    // or the river crossing, whose surface is replaced on a span failure.
    for (const u of [x-.7,x+16]) drawGroundPoly(g,u,y-.7,.7,15.4,0x88754d);
    for (const v of [y-.7,y+14]) drawGroundPoly(g,x,v,16,.7,0x978256);
    drawGroundPoly(g,x,y,16,14,0x55794b,.5);
    for (let i = 0; i < 7; i++) {
      const row = y + 1 + i * 1.86;
      drawGroundPoly(g,x+.66,row,14.7,.72,0x365c39,.68);
      drawGroundPoly(g,x+.72,row,14.55,.29,i%3 ? 0x8eaf4c : 0x719647,.82);
    }
  }
  walk(g,28,145,97,145,1.86,0xb59767);
  for (const x of [32,52,72,92]) walk(g,x,127,x,163,1.08,0x977e58);
  // Timber loading apron beside the river mill.
  for (let i = 0; i < 11; i++) drawGroundPoly(g,136.8,74.1+i*.32,12,.31,i%3 ? 0x896342 : 0xa37a54);
  walk(g,142,78,149,81,2.1,0xa0885b);
  walk(g,149,81,157,81,2.1,0xa0885b);
}

function lava(g: Graphics) {
  // Two abandoned paved fingers. Fragment the paint as the dark flow laps
  // across their ends. No continuation in the traffic or bridge graph.
  for (const y of [14,44]) {
    const count = y === 14 ? 8 : 12;
    for (let i = 0; i < count; i++) {
      const t = i / count;
      const x = 153 + i*1.6, v = y + t * Math.sin(i*1.9);
      drawOrientedGround(g,x,v,t*.21,1.6-.56*t,3.7-1.8*t,dark,1-.58*t);
      if (i%2 === 0) drawOrientedGround(g,x,v,t*.21,.78,.09,lime,.72-t*.55);
    }
  }
  // Overflow fans from the buried street towards the coast.
  for (let i = 0; i < 8; i++) {
    const x = 163 + 4*i;
    for (let j = 0; j < 13; j++) {
      const y = 10 + j*5;
      drawOrientedGround(g,x+1.85*Math.cos(y/8+i),y,Math.PI/2+.31*Math.sin(y/9+i),
        5.4,.36+.18*Math.cos(x+y),0x222128,.49);
    }
  }
  walk(g,88.9,60.35,88.9,64,2.5);
  walk(g,88.9,64,83.5,64,2.5);
}

function quay(g: Graphics, x: number, y: number, w: number, d: number, drive: number) {
  const north = y < 100;
  const turn = north ? y === 18 ? 3 : 2 : d === 32 || d === 28 ? 3 : 4;
  drawGroundPoly(g,drive-2.6,north ? y : y+d-turn,5.2,turn,0x99948a);
  for (const [start,end] of [[x,drive-2.6],[drive+2.6,x+w]]) {
    drawGroundPoly(g,start,y,end-start,d,0x99948a);
    for (let v = y+2.5; v < y+d; v+=2.6) drawGroundPoly(g,start,v,end-start,.06,0x71695e);
    for (const at of [start,end-.12]) drawGroundPoly(g,at,y,.12,d,0xdcb24c);
  }
  for (const u of [x,x+w-.44]) {
    drawGroundPoly(g,u,y,.44,d,dark);
    for (let i = .3; i < d-.6; i+=1.12) drawGroundPoly(g,u,y+i,.44,.57,ochre);
  }
}

function port(g: Graphics) {
  quay(g,60,12,16,18,68);
  quay(g,122,8,18,22,131);
  quay(g,174,18,18,12,183);
  // Transverse crane rails, marked staging pockets and the tank bund.
  for (const u of [62,65,71,74,124,127,135,138]) drawGroundPoly(g,u,12,.12,18,0x5d5752);
  for (let i = 0; i < 8; i++) drawGroundPoly(g,101+2*i,31,.14,7,lime);
  drawGroundPoly(g,81,33,16,6,0x917764);
  for (const y of [33,38.8]) drawGroundPoly(g,81,y,16,.22,lime);
  for (const x of [81,96.8]) drawGroundPoly(g,x,33,.22,6,lime);
  drawGroundPoly(g,104.6,142.7,21.6,6.1,0xa1937d);
  for (let i = 0; i < 8; i++) drawGroundPoly(g,105+i*2.89,143,.11,5.5,0xf6c662);
}

function beach(g: Graphics) {
  for (const y of [43.8,91.3,126.3]) {
    walk(g,133.1,y,137.9,y,2.15);
    walk(g,145,y,149,y,1.64);
    for (let i = 0; i < 6; i++) drawGroundPoly(g,149+i*.39,y-.75,.32,1.5,0x9d734f);
  }
  // Through the courtyard to the station steps.
  walk(g,103.3,94.2,103.3,97,2.4);
  walk(g,95.2,97,108.8,97,1.62);
}

function resort(g: Graphics) {
  for (const y of [27.35,36]) {
    for (const [a,b] of [[0,52],[60,123],[133,150]]) drawGroundPoly(g,a,y,b-a,.65,0xb89e7b);
  }
  walk(g,4,114.1,115,114.1,1.55);
  for (const x of [20,56,92,120]) walk(g,x,100,x,118,1.52);
  walk(g,135,100,144,111,1.53);
  walk(g,144,111,136,124,1.53);
  walk(g,144,111,152,111,1.53);
  // Hotel pool inside the existing rupturable coping.
  drawGroundPoly(g,83,101,4.55,8.5,lime);
  drawGroundPoly(g,83.6,101.6,3.35,7.3,0x469fa7);
  for (let i = 0; i < 4; i++) drawGroundPoly(g,83.6,101.7+i*.23,3.35,.13,0x93d4c8);
}

function downtown(g: Graphics) {
  quay(g,84,150,22,32,89);
  for (const [x,w,d] of [[24,18,22],[134,18,28]]) {
    const drive = x === 24 ? 36 : 140;
    quay(g,x,150,w,d,drive);
    for (const u of [x,x+w-.55]) drawGroundPoly(g,u,150,.55,d,dark);
  }
  walk(g,93,154,103,154,2);
  walk(g,103,154,103,178,2);
  walk(g,103,178,93,178,2);
  walk(g,97,162,97,178,2.4);
  // Brick walk at the edge of the produce district.
  for (const y of [54.6,61.4]) for (const x of [18,52]) {
    walk(g,x,y,x+26,y,1.36,0x9b5f42);
    for (let j = 0; j < 6; j++) drawGroundPoly(g,x+.2+j*4.84,y-.65,.28,1.3,0xe5c395);
  }
}

function grounds(g: Graphics) {
  // Curved carriage approaches through the iron fence. Leave the canopy
  // and lawn visible on both sides, and the mall clear for the flood.
  for (const side of [-1,1]) {
    walk(g,82.6,116,82.6+side*10,118,2);
    walk(g,82.6+side*10,118,82.6+side*19,113,2);
    walk(g,82.6+side*19,113,82.6+side*19,104,2);
    walk(g,82.6+side*19,104,82.6+side*11,100.3,2);
    walk(g,82.6+side*11,100.3,82.6,100.3,2);
    walk(g,77.5,41,77.5+side*9,41,1.74);
    walk(g,77.5+side*9,41,77.5+side*12,45,1.74);
  }
  walk(g,77.5,39.4,77.5,45,3.3);
  walk(g,82.6,114.35,82.6,126.75,3.7);
  walk(g,82.6,75,82.6,104,2.3,0xb59b76);
  for (const [x,y,width] of [[77.5,39.3,4],[82.6,114.35,5.5]]) {
    for (let i = 0; i < 6; i++) drawGroundPoly(g,x-width/2-i*.08,y+i*.33,width+i*.16,.285,0xe7d7bc);
  }
}

const details: Record<string, (g: Graphics) => void> = {
  hanalei: terraces, kalapana: lava, kahului: port, kailua: beach,
  waikiki: resort, honolulu: downtown, capitol: grounds,
};

export function islandGround(id: string): Town['placeGround'] {
  return details[id];
}
