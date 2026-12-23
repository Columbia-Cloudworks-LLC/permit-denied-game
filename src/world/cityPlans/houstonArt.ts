import { FLOOR_Z } from '../../game/constants';
import { wallPen } from '../../render/boulevards';
import { flatRoofDecks } from '../../render/buildingSurfaces';
import { drawGroundPoly, drawIsoBox, drawOrientedGround, drawWorldPoly } from '../../render/drawIso';
import { DetailPen } from '../../render/facadeDetails';
import { shade } from '../../render/palette';
import type { Building, Prop } from '../../structure/types';
import { depthKey } from '../iso';
import type { Town } from '../town';

type Roof = NonNullable<Building['placeRoof']>;
type Wall = NonNullable<Building['placeWall']>;
const ivory = 0xfff1d4, orange = 0xee641c, steel = 0x404d54;

// All trim is relative to surviving wall spans. Keep the original column
// number for the window rhythm when the dozer cuts through a facade.
const facade: Wall = (g, b, s, alpha, detail) => {
  const pen = wallPen(g, b, s, alpha);
  const south = s.dir === 'south', first = south ? s.gx0 : s.gy0;
  const cs = b.cellSize, id = b.archetypeId, floor = s.floor;
  const full = first === 0 && pen.w >= (south ? b.w : b.d) * cs - .01;
  const light = (color: number) => south ? shade(color, .79) : color;

  // Increasing y runs right to left on the east facade.
  const sign = south ? pen : pen.plane((u,v,out) => pen.point(pen.w-u,v,out), pen.w);
  if (id === 'htx-bridge') {
    pen.rect(0, 0, pen.w, FLOOR_Z, light(0xb8ae99));
    for (let u = .15; u < pen.w; u += cs) pen.rect(u, .1, .13, 2.15, 0x817864);
    return;
  }
  if (id === 'htx-cans') {
    const colors = [0xa1aeb0,0xe6d8b9,0xab5642,0x6a9489,0xd3d4c7];
    for (let i = 0; i < pen.w / cs - .01; i++) {
      for (let j = 0; j < 8; j++) for (let k = 0; k < 4; k++) {
        const u = (i + k/4) * cs;
        pen.rect(u, j*.28, cs/4-.02, .26, colors[(i*7+j*3+k)%5]);
        if (detail) pen.rect(u+.04, j*.28, .024, .26, 0xffefcf);
      }
      if ((i+first)%2) pen.rect(i*cs+.1, .54, cs-.21, 1.15, 0x263638, .05);
    }
    return;
  }
  if (id === 'htx-yard' || id === 'htx-burger') {
    const diner = id === 'htx-burger';
    pen.rect(0, 0, pen.w, FLOOR_Z, light(diner ? ivory : 0x779398));
    for (let i = 0; i < pen.w / cs - .01; i++) {
      const u = i * cs;
      pen.rect(u+.075, .28, cs-.15, 1.53, diner ? 0x334c56 : 0x273336);
      if (diner) {
        pen.rect(u+.15, 1.56, cs-.29, .12, 0xffc069);
        pen.box(u, .02, 1.87, cs, .6, .19, (i+first)%2 ? ivory : orange);
      } else {
        for (let j = 0; j < 7; j++) pen.rect(u+.1, .36+j*.19, cs-.2, .088, 0x5e7074);
        pen.rect(u, .1, cs, .13, 0xf5aa29);
      }
    }
    return;
  }
  if (id === 'htx-astrodome' || id === 'htx-stadium') {
    const dome = id === 'htx-astrodome';
    pen.rect(0, 0, pen.w, FLOOR_Z, light(dome ? 0xb39878 : 0x586879));
    pen.rect(0, .22, pen.w, 1.69, light(dome ? 0x554c43 : 0x25475e));
    for (let u = 0; u < pen.w - .01; u += cs) {
      pen.box(u, 0, 0, dome ? .22 : .11, .14, FLOOR_Z, dome ? 0xe2cfac : 0xb5c4cc);
      if (detail) pen.rect(u+.28, 1.58, cs-.36, .08, dome ? 0xbe9169 : 0x86bccd);
    }
    const gate = dome && first === 4 && (south ? s.gy0 === b.d-1 : s.gx0 === b.w-1) && pen.w >= 4.99*cs;
    if (!floor && (gate || (!dome && full))) {
      const width = gate ? pen.w : 6*cs;
      pen.box((pen.w-width)/2, 0, 1.88, width, 1.12, .23, gate ? orange : 0xb03632);
    }
    if (!dome && floor > 0 && floor < b.floors-1) {
      for (let i = 0; (i+1)*cs <= pen.w+.01; i++) {
        const u = i * cs;
        if ((i+first)%4 > 1) continue;
        const v = (i+first+floor)%2 ? .12 : FLOOR_Z-.12;
        pen.poly([[u,v-.1],[u+cs,FLOOR_Z-v-.1],[u+cs,FLOOR_Z-v+.1],[u,v+.1]],0xb1bec5,.17);
      }
    }
    if (floor === b.floors-1) {
      pen.box(0, 0, 1.44, pen.w, .26, .73, dome ? 0xd5c2a5 : 0xb9c7d2);
      if (gate || (!dome && full)) {
        pen.rect(0, .15, pen.w, 1.9, 0x122f4f, .28);
        pen.rect(0, .15, pen.w, .22, gate ? orange : 0xc72e3b, .29);
        sign.label(gate ? 'ASTRODOME' : 'NRG STADIUM', gate ? .77 : .52, 1.42, ivory, .3, 1);
      }
    }
    return;
  }
  if (id === 'htx-magic') {
    pen.rect(0, 0, pen.w, FLOOR_Z, light(0xc99346));
    pen.rect(0, 1.84, pen.w, .23, 0x116172);
    for (let u = .22; u < pen.w; u += cs) pen.box(u, 0, 0, .26, .22, 1.82, 0xebbd70);
    if (full && floor === 1) sign.label('MAGIC', .45, .93, 0x332a30, .3);
    return;
  }
  const hotel = id === 'htx-hotel', black = id === 'htx-pennzoil', plaza = id === 'htx-heritage';
  const medical = id === 'htx-medical';
  const frame = light(hotel ? 0xb1a494 : black ? 0x1e292f : plaza ? 0x668086 : medical ? 0xc89379 : 0xc6c6bd);
  pen.rect(0, 0, pen.w, FLOOR_Z, frame);
  for (let i = 0; i < pen.w / cs - .01; i++) {
    const u = i * cs, n = i + first;
    const glass = hotel ? ((n+floor*3)%7 ? 0x292726 : 0x584939)
      : black ? 0x162730 : plaza ? 0x3d7484 : medical ? 0x445663 : 0x587783;
    const gap = hotel || black || plaza ? .045 : .15;
    pen.rect(u+gap, .18, cs-2*gap, hotel ? 1.98 : 1.79, light(glass));
    if (hotel && (n*3+floor)%8 === 0) pen.rect(u+.08, .22, .46, 1.25, 0x896346);
    if (detail && !hotel) pen.rect(u+gap, 1.65, cs-2*gap, .11, shade(glass, 1.33));
  }
  if (hotel && !floor && full) {
    pen.box(0, 0, 1.94, pen.w, 1.12, .27, 0x85756a);
    pen.rect(0, 1.38, pen.w, .8, 0x503931, 1.13);
    sign.label(south ? '801 ST JOSEPH' : '801', 1.45, .65, 0xe1c497, 1.14, 1);
  }
  if (medical && floor === b.floors-1 && full) {
    pen.rect(0, 0, pen.w, FLOOR_Z, 0x16475a);
    sign.label('TEXAS', .51, 1.17, ivory, .04);
  }
};

// A shallow spherical cap built in concentric panel courses, from the
// concrete compression ring to the centre skylight.
function domeRoof(b: Building): Roof {
  const radius = b.w * b.cellSize * .516;
  const cx = b.x + b.w*b.cellSize/2, cy = b.y + b.d*b.cellSize/2;
  return (g, deck, alpha) => {
    if (b.roofs.some(r => r.state !== 'intact')) return;
    const front = flatRoofDecks(b).decks.reduce((a,d) => a.x1+a.y1 > d.x1+d.y1 ? a : d);
    if (front !== deck) return;
    const vertex = (sector: number, r: number, raise = 0) => ({
      x: cx + radius*r*Math.cos(sector*Math.PI/24),
      y: cy + radius*r*Math.sin(sector*Math.PI/24),
      z: deck.z + .43 + 2.72*(1-r*r) + raise,
    });
    for (let i = 0; i < 48; i++) {
      const strip = (r: number, end: number, w: number, color: number, lift = 0) =>
        drawWorldPoly(g, [vertex(i,r,lift),vertex(i+w,r,lift),vertex(i+w,end,lift),vertex(i,end,lift)], color, alpha);
      drawWorldPoly(g, [vertex(i,1,-.48),vertex(i+1,1,-.48),vertex(i+1,1),vertex(i,1)], i%2 ? 0xb8a582 : 0xcbb992, alpha);
      for (let j = 0; j < 6; j++) {
        const r = 1-j/6;
        strip(r, r-1/6, 1, j === 5 ? 0x99adb3 : (i+j)%3 ? 0xe6dfc9 : 0xd5d5c7);
        strip(r, r-.013, 1, 0xa8a99f, .01);
        strip(r, r-1/6, .066, 0x969d99, .02);
      }
    }
  };
}

function roof(b: Building): Roof {
  return (g, deck, alpha) => {
    if (deck.floor !== b.floors-1 || b.roofs.some(r => r.state !== 'intact')) return;
    const front = flatRoofDecks(b).decks.reduce((a,d) => a.x1+a.y1 > d.x1+d.y1 ? a : d);
    if (front !== deck) return;
    const { x, y } = b, { z } = deck, w = b.w*b.cellSize, d = b.d*b.cellSize;
    const box = (u: number, v: number, a: number, c: number, h: number, rise: number, color: number) =>
      drawIsoBox(g, x+u, y+v, a, c, z+h, rise, color, shade(color,.64), shade(color,.85), alpha);
    const face = (color: number, ...points: number[][]) =>
      drawWorldPoly(g, points.map(([u,v,h]) => ({ x: x+u, y: y+v, z: z+h })), color, alpha);
    switch (b.archetypeId) {
      case 'htx-stadium':
        box(0,0,w,d,0,.44,0x9caab1);
        for (let i=0; i<12; i++) {
          box(.28,.25+i*(d-.5)/12,w-.56,(d-.5)/12-.08,.44,.19,i%2 ? 0xe4e7df : 0xced6d5);
        }
        for (const u of [.6,w-1.1]) {
          box(u,0,.55,d,.5,1.15,0x465670);
          box(u,0,.55,d,1.65,.15,0xe3e6e5);
          for (let j=0;j<10;j++) box(u+.54,j*d/10,.07,.13,.6,1.02,0xb7c4c6);
        }
        box(1.15,d/2-.06,w-2.25,.12,.64,.18,steel);
        break;
      case 'htx-magic':
        face(0xe3ba62,[0,0,0],[w,0,0],[w/2,d/2,4]);
        face(0xb48943,[0,0,0],[0,d,0],[w/2,d/2,4]);
        face(0x986334,[0,d,0],[w,d,0],[w/2,d/2,4]);
        face(0xe7b554,[w,0,0],[w,d,0],[w/2,d/2,4]);
        box(w/2-.15,d/2-.15,.3,.3,3.9,.28,0xffdd68);
        break;
      case 'htx-pennzoil': {
        const a = b.y < 105 ? 4 : .2, c = 4.2-a;
        face(0x1b252e,[w,0,0],[w,d,0],[w,d,c],[w,0,a]);
        face(0x111e25,[0,d,0],[w,d,0],[w,d,c],[0,d,c]);
        face(0x40535b,[0,0,a],[w,0,a],[w,d,c],[0,d,c]);
        for (let i=1; i<8; i++) {
          const u = w*i/8;
          face(0x263842,[u,0,a],[u+.05,0,a],[u+.05,d,c],[u,d,c]);
        }
        break;
      }
      case 'htx-heritage':
        for (let j=0; j<6; j++) {
          const k = .35+j*.51;
          box(k,k,w-2*k,d-2*k,j*.62,.66,0xd2baa0);
          box(k,k,w-2*k,d-2*k,j*.62+.53,.1,0x676161);
        }
        break;
      case 'htx-burger':
        for (let i=0;i<11;i++) {
          const u=w*i/11, v=w*(i+1)/11, color=i%2 ? ivory : orange;
          face(color,[u,0,.05],[v,0,.05],[v,d/2,2.45],[u,d/2,2.45]);
          face(shade(color,.83),[u,d/2,2.45],[v,d/2,2.45],[v,d,.05],[u,d,.05]);
        }
        face(orange,[w,0,0],[w,d,0],[w,d/2,2.45]);
        break;
      case 'htx-yard':
        for (let i=0; i<3; i++) {
          const u=.56+i*3.55;
          box(u,.44,3,5.95,0,.21,steel);
          box(u+.09,.62,2.82,5.56,.21,.62,0x96adb0);
          for (let j=0;j<8;j++) box(u+.41,1+j*.37,2.2,.19,.84,.045,0x33454a);
          box(u+.45,4.5,.47,.47,.82,.66,steel);
          box(u+.31,4.36,.75,.75,1.47,.1,0xeabe49);
        }
        break;
      case 'htx-flyover':
        box(0,0,w,d,0,.12,0x434b51);
        for (let v=0; v+1<d; v+=1.6) box(w/2,v,.12,1,.12,.025,ivory);
        for (const u of [0,w-.22]) box(u,0,.22,d,.12,.44,0xc1b9ad);
        break;
    }
  };
}

function overpass(supports: Building[]): NonNullable<Town['placeDecor']> {
  const [north, south] = supports.sort((a,b) => a.y-b.y);
  const { x, y } = north, w = north.w*north.cellSize, d = south.y+south.d*south.cellSize-y;
  const z = north.elev + FLOOR_Z;
  return (_, dozer) => {
    if (supports.some(b => b.retired || b.roofs.some(r => r.state !== 'intact'))) return [];
    const alpha = Math.abs(dozer.x-x-w/2)<6 && Math.abs(dozer.y-y-d/2)<8 ? .25 : 1;
    return [{ x,y,w,d,h:z+2.2,cmd: { depth: depthKey(x+w,y+d,z+2.2), run(g) {
      const box = (u: number, v: number, a: number, c: number, h: number, rise: number, color: number) =>
        drawIsoBox(g,x+u,y+v,a,c,z+h,rise,color,shade(color,.71),shade(color,.83),alpha);
      box(0,0,w,d,0,.46,0x575c5b);
      for (let v=0; v<d-1; v+=1.7) box(w/2,v,.09,.86,.46,.02,ivory);
      for (const u of [0,w-.2]) box(u,0,.2,d,.46,.56,0xbfbaa7);
      const fascia = (width: number) =>
        new DetailPen(g, (u,v) => ({x:x+w+.1,y:y+d/2+width/2-u,z:z+v}), alpha,width);
      box(w-.06,d/2-4,.14,8,-.15,1.12,0xffc32c);
      const warning = fascia(8);
      warning.label('LOW',0,.88,0x332b23,0,1);
      for (const side of [-1,1]) {
        for (let i=0; i<3; i++) {
          const u = 4+side*(1.52+i*.77);
          warning.poly([[u,-.13],[u+side*.35,-.13],[u+side*.83,.94],[u+side*.48,.94]],0x352b23);
        }
        box(w-.2,d/2+side*3.71-.11,.23,.22,1.02,.3,0xdf4222);
      }
      const street = fascia(6.8);
      street.rect(0,.97,6.8,1.21,ivory);
      street.rect(.07,1.04,6.66,1.07,0x116351);
      street.label('HOUSTON AVE',1.2,.75,ivory,0,1);
    } } }];
  };
}

// The boom faces the channel on each bank. Keep each crane on the
// destructible prop so a broken pier never leaves a floating load.
const crane: NonNullable<Prop['drawSiteProp']> = (g,p) => {
  const x = p.x+p.w/2, y = p.y+p.d/2, direction = x < 285 ? 1 : -1;
  const red = 0xcf4825;
  const box = (u: number, v: number, z: number, w: number, d: number, h: number, c: number) =>
    drawIsoBox(g,x+direction*u-w/2,y+v-d/2,w,d,p.elev+z,h,c,shade(c,.63),shade(c,.84));
  for (const v of [-.72,.72]) {
    box(0,v,0,2.4,.34,.32,steel);
    for (const u of [-1,1]) box(u,v,.32,.31,.31,4.36,red);
    box(0,v,2.5,2.15,.17,.15,red);
  }
  box(0,0,4.62,2.52,1.9,.38,red);
  box(0,0,5,.39,.4,2.4,red);
  box(-1.6,0,5,1.6,1.22,1.04,ivory);
  box(2.4,0,5.12,10,.56,.2,red);
  box(2.4,0,5.76,10,.56,.18,red);
  const truss = new DetailPen(g,(u,v) => ({x:x+direction*u,y:y+.29,z:p.elev+v}),1,10);
  for (let i=0; i<12; i++) {
    const u = -2.6 + i*10/12, v = i%2 ? 5.25 : 5.81;
    truss.poly([[u,v],[u+.84,11.06-v],[u+.84,11.2-v],[u,v+.14]],red);
  }
  for (const end of [-2.5,3,7.35]) truss.poly([[0,7.4],[end,5.93],[end,5.8],[0,7.27]],steel);
  box(.93,.45,5,1.08,.93,1.12,0xfbb339);
  box(.93,.45,5.43,1.1,.95,.5,0x2f5059);
  for (const u of [5.6,6.4]) box(u,0,2.1,.08,.08,3.05,steel);
  box(6,0,1.94,1.48,.43,.23,0xfbb339);
};

const tank: NonNullable<Prop['drawSiteProp']> = (g,p) => {
  const edge = (i: number, z: number) => ({
    x: p.x+p.w/2+1.3*Math.cos(i*Math.PI/8), y: p.y+p.d/2+1.3*Math.sin(i*Math.PI/8), z:p.elev+z,
  });
  for (let i=-2; i<6; i++) {
    const light = 1-(i+2)*.055;
    const band = (a: number,b: number,c: number) =>
      drawWorldPoly(g,[edge(i,a),edge(i+1,a),edge(i+1,b),edge(i,b)],shade(c,light));
    band(0,2.32,0xe2dfcd);
    band(.86,1.14,0xc24825);
  }
  drawWorldPoly(g,Array.from({length:16},(_,i)=>edge(i,2.32)),0xfff6de);
  drawIsoBox(g,p.x+1,p.y+1,.6,.6,p.elev+2.32,.28,0xcac9c1,steel,0x878780);
};

export function dress(town: Town) {
  for (const p of town.props) {
    if (p.assetId === 'pier-crane') p.drawSiteProp = crane;
    if (p.assetId === 'harbor-fuel-tank') p.drawSiteProp = tank;
  }
  const supports: Building[] = [];
  for (const b of town.buildings) {
    if (!b.archetypeId.startsWith('htx-')) continue;
    if (b.archetypeId === 'htx-bridge') supports.push(b);
    if (b.archetypeId !== 'htx-flyover') {
      b.trimStoreys = true;
      b.placeWall = facade;
    }
    if (b.archetypeId === 'htx-astrodome') b.placeRoof = domeRoof(b);
    else if (['htx-stadium','htx-yard','htx-magic','htx-pennzoil','htx-heritage','htx-burger','htx-flyover'].includes(b.archetypeId)) {
      b.placeRoofHeight = 4.3;
      b.placeRoof = roof(b);
    }
  }
  if (supports.length === 2) town.placeDecor = overpass(supports);
  town.placeGround = g => {
    // The paired glass towers share a paved plaza west of Main.
    for (const [x,y,w,d] of [[142,101,19,19],[167,98,12,13],[166,134,20,10],[84,240,40,19]]) {
      drawGroundPoly(g,x,y,w,d,0xaaa397);
      for (let u=1;u<w;u+=2) drawGroundPoly(g,x+u,y,.042,d,0x80796f);
      for (let v=1;v<d;v+=2) drawGroundPoly(g,x,y+v,w,.042,0x90887e);
    }
    // Pavement and service aprons on the feeder and the port side of the channel.
    drawGroundPoly(g,3,37,16,11,0x888a83);
    drawGroundPoly(g,4,55,14,12,0x787975);
    for (let i=0; i<6; i++) drawGroundPoly(g,5+i*1.65,64.5,.06,2.3,ivory);
    for (let i=0; i<8; i++) drawGroundPoly(g,3+i*2,37,.06,11,0x767872);
    // Striped keep-clear zones at the entrance to the generator yard.
    for (const x of [4,13]) {
      drawGroundPoly(g,x,46.6,3.8,1.16,steel);
      for (let i=0;i<5;i++) drawOrientedGround(g,x+.49+i*.7,47.17,-1,1.28,.29,0xfabc3e);
    }
    for (let i=0; i<5; i++) drawGroundPoly(g,14.65,56+i*1.67,2.82,.06,ivory);
    // Close the triangular gap where the divided freeway meets the diagonal.
    const angle = Math.atan2(7,12);
    drawOrientedGround(g,140.7,53,angle,4.3,6.5,0x393739);
    drawOrientedGround(g,140.7,53,angle,1.54,.11,0xe2b759);
    // East End loading strip alongside the freight cars.
    drawGroundPoly(g,221,154.2,51,4.2,0x8d8b80);
    drawGroundPoly(g,221,154.52,51,.13,0xe7b358);
    for (let i=0; i<17; i++) drawGroundPoly(g,221+i*3,154.72,.07,3.68,0x746f64);
    drawGroundPoly(g,291,114,10,27,0x989890);
    drawGroundPoly(g,295,141,6,10,0x989890);
    drawGroundPoly(g,278,150,5,20,0x8d908d);
    for (let i=0; i<18; i++) drawGroundPoly(g,282.68,150.4+i,.3,.6,0xeeaf36);
    for (let i=0; i<8; i++) drawGroundPoly(g,292,116+i*3,8,.1,0xcab173);
    // Short lengths of paved trail follow both banks east of Waugh.
    for (const bank of [
      [[111.5,92],[115,93],[119,89.5],[122,89],[128,94.5],[131,95],[135.5,95]],
      [[111.5,105],[117.5,107],[120.5,106.5],[122,105],[124.5,106],[129,107],[135.5,109]],
    ]) {
      for (let i=1; i<bank.length; i++) {
        const [x,y] = bank[i-1], [u,v] = bank[i];
        const length = Math.hypot(u-x,v-y), heading = Math.atan2(v-y,u-x);
        drawOrientedGround(g,(x+u)/2,(y+v)/2,heading,length+.26,.86,0xbcb09a);
        drawOrientedGround(g,(x+u)/2,(y+v)/2,heading,length+.2,.64,0x887e71);
      }
    }
    // Stall stripes along the south apron face the two stadiums.
    drawGroundPoly(g,84,259,50,4,0x737879);
    for (let i=0; i<30; i++) drawGroundPoly(g,85+i*1.64,259.5,.06,3,0xe9e0c3);
  };
}
