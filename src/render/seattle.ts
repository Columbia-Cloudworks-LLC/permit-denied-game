import { FLOOR_Z } from '../game/constants';
import type { Building } from '../structure/types';
import type { Town } from '../world/town';
import { drawFaceWindow, drawGroundPoly, drawIsoBox, drawOrientedGround } from './drawIso';
import { surfaceAt } from '../world/terrain';

// Everything above the pavement is clipped to the surviving span. No second
// collision shell and no full-length balcony hanging over a breached bay.
export const soundWall: NonNullable<Building['placeWall']> = (g, b, s, alpha, detail) => {
  const id = b.archetypeId, south = s.dir === 'south', size = b.cellSize;
  const floor = s.floor, z = floor * FLOOR_Z;
  const x = b.x + (s.gx0 + +!south) * size, y = b.y + (s.gy0 + +south) * size;
  const length = size * (1 + (south ? s.gx1 - s.gx0 : s.gy1 - s.gy0));
  const endX = x + (south ? length : 0), endY = y + (south ? 0 : length);
  const pane = (u: number, w: number, v: number, h: number, color: number, opacity = 1) =>
    drawFaceWindow(g, x, y, endX, endY, z, z + FLOOR_Z, u / length, Math.min(1, (u+w) / length),
      v, v + h, color, alpha * opacity);
  const box = (u: number, width: number, base: number, height: number, depth: number, top: number, side: number) =>
    drawIsoBox(g, x + (south ? u : 0), y + (south ? 0 : u), south ? width : depth,
      south ? depth : width, z + base, height, top, side, side, alpha);
  const market = id === 'public-market-arcade' || id === 'market-hillclimb';
  const maritime = id.endsWith('pier-shed') || id === 'colman-ferry-terminal';
  const outer = south ? s.gy0 === b.d - 1 : s.gx0 === b.w - 1;
  if (market || maritime) {
    if (floor > 1) return;
    const trim = market ? 0x17423f : id === 'curiosity-pier-shed' ? 0x683a29 : 0x254450;
    const ferry = id === 'colman-ferry-terminal';
    pane(0, length, .8, .2, trim);
    for (let i = 0; i < length - .1; i += size) {
      const index = Math.round(i / size) + (south ? s.gx0 : s.gy0);
      const mullion = ferry ? 0xb87140 : trim;
      // Trusses, clerestories and deep timber posts around the freight doors.
      if (floor || !south || market) {
        pane(i+.055, size-.11, .14, .61, 0x17333e);
        pane(i+.09, size-.18, .29, .41, (index+floor)%4 ? 0x628493 : 0xcb9150);
        if (detail) pane(i+.09, size-.18, .60, .1, 0xb8dddc, .55);
        pane(i+.53, .07, .13, .63, mullion);
      }
      box(i, .10, 0, 2.30, .14, 0xe3c498, mullion);
      if (!floor && south && market) {
        // Produce stalls beneath a striped sheet-metal canopy.
        box(i+.03, size-.06, .13, .48, .50, 0xd69d52, 0x684332);
        for (let j=0; j<3; j++) box(i+.08+j*.33, .29, .61, .15, .40,
          [0xd34a2f,0xe5b134,0x91aa4e,0xdf7440][(index+j)%4], 0xa65c32);
        box(i, size, 1.85, .16, .82, 0xb8392a, 0x932f24);
        box(i+.18, .19, 2.01, .014, .82, 0xffddac, 0xffddac);
      }
    }
    box(0,length,2.18,.11,ferry ? .61 : .31,0xc5b492,trim);
    return;
  }
  if (!outer || b.monument || b.commandHq) return;
  const pioneer = (b.y > 171 && b.x < 107) || b.x < 79;
  if (pioneer && b.floors < 15) {
    const brick = [0x873f31,0x874b35,0xb06840,0x603832][Math.floor(b.x+b.y)%4];
    const cap = 0xd4b48b;
    pane(0,length,.0,.15,brick);
    pane(0,length,.82,.18,brick);
    for (let i=0; i<length-.1; i+=size) {
      pane(i,.24,.14,.69,brick);
      if (detail || floor===0) {
        box(i,.16,.01,2.28,.13,cap,brick);
        box(i+.18,size-.23,1.78,.14,.16,cap,0x906848);
      }
    }
    if (floor===0 || floor===b.floors-1) {
      box(0,length,2.07,.21,.25,cap,0x50362d);
      if (!floor && south) box(0,length,1.72,.16,.58,0x36605a,0x193431);
    }
  } else if (b.floors >= 7) {
    const copper = Math.floor(b.x) % 3 === 0;
    const frame = copper ? 0x508680 : 0x364959;
    if (floor===1 || floor===b.floors-1) box(0,length,2,.23,.28,0xcfccbc,frame);
    if (floor > 1 && !copper) pane(0,length,.02,.18,frame,.78);
    if (!detail && floor>1) return;
    for (let i=0; i < length-.1; i+=2*size)
      box(i,.12,0,FLOOR_Z,.15,0xb3c8bf,frame);
  }
};

export const soundFront: NonNullable<Town['placeGround']> = (g, town) => {
  const strip = (x: number, y: number, w: number, d: number, color: number, alpha = 1) =>
    drawGroundPoly(g,x,y,w,d,color,alpha);
  // Continuous promenade and granite coping on the land side of Elliott Bay.
  for (let y=14; y<216; y+=2) {
    if (surfaceAt(town.surface!,25.8,y+.5) !== 'water') continue;
    strip(26,y,2.8,2,0x7e776b);
    strip(26.4,y+.03,2.35,1.94,y%8 ? 0xb7ac95 : 0xa79f90);
    drawIsoBox(g,26,y,.32,1.98,0,.37,0xe4d6bd,0x45433f,0x867967);
  }
  for (const y of [104,134,164,194]) {
    for (const north of [true,false]) {
      const edge = y+(north ? -10 : 3.04);
      strip(6,edge,20,.96,0x574439);
      for (let i=0; i<60; i++) strip(6+i/3,edge,.31,.91,i%4 ? 0xa68764 : 0x8e7053);
      for (let i=0; i<10; i++) {
        drawIsoBox(g,6+i*2,edge+.21,.28,.32,0,.41,0xceaf83,0x333437,0x493c32);
        if (i%2===0) strip(6.27+i*2,edge+.29,1.1,.12,0xf2bd59);
      }
    }
    strip(6,y-9,1.7,12,0x88664c);
    for (let i=0; i<24; i++) strip(6,y-9+i*.5,1.65,.44,0xc79e72);
    // Aprons remain flush so the north rail of every ferry stays within blade reach.
    for (let i=0; i<8; i++) {
      const at = 8+i*2.2;
      strip(at,y+1.74,1.7,.08,0xeed190);
      if (y===194) drawOrientedGround(g,at,y+.74,-.64,1.38,.14,0xebbc59);
    }
  }
  // Pike Street Hillclimb. Thread steps between two independent foundations
  // and connect the upper court to the park by a second, wider stair.
  strip(36,121,18,5,0x907662);
  for (let i=0; i<36; i++) {
    const x=36+i*.5;
    for (const y of [121.15,124.1]) {
      strip(x,y,.465,1.64,0xb49a75);
      strip(x,y,.06,1.64,0xe1cda5);
    }
  }
  for(let i=0;i<17;i++) {
    strip(42.56,126+i*.35,2,.33,0xb79c80);
    strip(42.56,126+i*.35,2,.055,0x62483b);
  }
  // Service hatches and yellow loading restrictions along the freight approach.
  for (const y of [79,88,140,149,171,180,200,209]) {
    strip(34.18,y,.12,5.2,0xdeb763);
    for(let i=0;i<6;i++) strip(34.38,y+i*.13,.42,.08,0x35353a);
  }
};
