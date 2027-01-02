import { staticTrim } from '../../render/staticTrim';
import { FLOOR_Z } from '../../game/constants';
import type { Building } from '../../structure/types';
import { flatRoofDecks } from '../../render/buildingSurfaces';
import { depthKey } from '../iso';
import { wallPen } from '../../render/boulevards';
import { DetailPen, LETTERS } from '../../render/facadeDetails';
import { drawGroundPoly, drawIsoBox, drawWorldPoly } from '../../render/drawIso';
import { shade } from '../../render/palette';
import type { Town } from '../town';
import { brooklynBridge } from './brooklynBridge';

type Wall = NonNullable<Building['placeWall']>;
type Roof = NonNullable<Building['placeRoof']>;
const cream = 0xffedc3, iron = 0x293239, green = 0x176449;

// The camera can split even a healthy wall into individual spans. Clip the
// letters, keeping their origin on the whole storefront. East faces run left.
function sign(p: DetailPen, south: boolean, start: number, width: number,
  text: string, v: number, h: number, ink: number, out: number) {
  const unit = Math.min((width - .2) / (text.length * 4), h / 5);
  const left = (width - (text.length * 4 - 1) * unit) / 2;
  for (let i = 0; i < text.length; i++) {
    const glyph = LETTERS[text[i]];
    for (let k = 0; k < 15; k++) {
      if (glyph[k] !== '1') continue;
      const pos = left + (i*4 + k%3)*unit;
      const x = (south ? pos : width-pos-unit) - start;
      const u = Math.max(x, 0), end = Math.min(x + unit*.94, p.w);
      if (end > u) p.rect(u, v+(4-Math.floor(k/3))*unit, end-u, unit*.94, ink, out);
    }
  }
}

// Work in the surviving span's coordinates. A break removes the local bay,
// while the next intact bay keeps its original brace, lights and lettering.
function shed(p: DetailPen, cs: number, first: number, holiday: boolean, south: boolean) {
  p.rect(0, 0, p.w, FLOOR_Z, 0x132c28);
  for (let u = 0; u < p.w - .01; u += cs) {
    const n = first + Math.round(u / cs);
    p.rect(u + .07, .18, cs - .13, 1.31, 0x28433a);
    p.poly([[u,.1],[u+.07,.1],[u+cs,1.6],[u+cs-.06,1.6]], 0x899488);
    p.poly([[u+cs,.1],[u+cs-.07,.1],[u,1.6],[u+.06,1.6]], 0x64736f);
    p.box(u, .05, 0, .09, .13, 1.81, 0xb4b5a8);
    p.box(u, .03, 1.58, cs, .33, .74, n % 2 ? 0x228259 : 0x21724f);
    p.rect(u, 1.58, cs, .06, 0x0e372d, .38);
    p.rect(u, 2.24, cs, .06, 0x69af84, .38);
    if (holiday) for (let i = 0; i < 4; i++) {
      const v = 1.54 - .14 * Math.sin((i + .5) * Math.PI / 4);
      p.rect(u + (i + .3) * cs / 4, v, .093, .11, [0xffca4c,0xf87155,0x93dfff,0xfff6b1][i], .39);
    }
    if (n === 0 && south) {
      p.rect(u + .23, .6, .66, .77, 0xeee7d5, .19);
      p.rect(u + .23, 1.16, .66, .21, 0x175192, .2);
      for (let j = 0; j < 4; j++) p.rect(u + .29, .74 + j * .09, .47, .035, 0x6e7374, .2);
    }
  }
  if (south) sign(p, true, first*cs, 6*cs, holiday ? 'HERITAGE SHED 2005' : 'TEMPORARY', 1.72, .44, cream, .4);
}

function candy(p: DetailPen, cs: number, first: number, south: boolean) {
  p.rect(0, 0, p.w, FLOOR_Z, 0x6e3031);
  for (let u = 0; u < p.w - .01; u += cs) {
    p.rect(u + .04, .12, cs - .08, 1.57, 0x15343a);
    for (let i = 0; i < 3; i++) for (let j = 0; j < 2; j++) {
      const x = u + .08 + i * .34, y = .53 + j * .45;
      p.rect(x, y, .29, .35, [0xffc655,0xda5a38,cream,0x74c0c4][(first + i + j) % 4]);
      p.rect(x + .04, y + .22, .21, .05, iron);
    }
    p.box(u, .04, .36, cs, .2, .1, 0xbab4a7);
    if (south && first + Math.round(u / cs) === 3) {
      // The overnight shift, settled on the display shelf.
      const orange = 0xffa244;
      p.rect(u+.17,.46,.65,.27,orange,.26);
      p.rect(u+.54,.66,.37,.3,orange,.27);
      p.poly([[u+.54,.92],[u+.54,1.1],[u+.69,.93],[u+.91,1.1],[u+.91,.92]],orange,.28);
      for (const x of [.61,.8]) p.rect(u+x,.83,.043,.049,iron,.29);
      p.rect(u+.12,.54,.1,.4,orange,.27);
    }
  }
  p.box(0, 0, 1.64, p.w, .38, .65, 0xe6442b);
  p.rect(0, 1.64, p.w, .06, cream, .41);
  sign(p, south, first*cs, 5*cs, south ? 'RAYS CANDY STORE' : 'EGG CREAMS', 1.76, .45, cream, .42);
}

const landmark: Wall = (g, b, span, alpha, detail) => {
  const p = wallPen(g, b, span, alpha);
  const id = b.archetypeId, f = span.floor, cs = b.cellSize;
  const south = span.dir === 'south', start = south ? span.gx0 : span.gy0;
  const width = (south ? b.w : b.d) * cs;
  const outside = south ? span.gy0 === b.d - 1 : span.gx0 === b.w - 1;
  if (!outside && id !== 'nyc-garden' && id !== 'nyc-grand-central') return;
  if (id === 'nyc-shed') {
    shed(p, cs, start, b.name === 'HERITAGE SHED', south);
  } else if (id === 'nyc-432-park') {
    const vent = f > 0 && f % 7 === 0;
    p.rect(0, 0, p.w, FLOOR_Z, south ? 0xc2c0b7 : 0xf4f3e9);
    for (let u = 0; u < p.w - .01; u += cs) {
      const n = start + Math.round(u / cs);
      p.rect(u + .09, .19, cs - .18, 1.98, 0x333d47);
      if (vent) p.rect(u + .1, .3, cs - .2, 1.77, 0x171f29);
      else for (const z of [.23, 1.25]) {
        const lit = (f * 11 + n * 5) % 79 === 0;
        p.rect(u+.13, z, cs-.26, .87, lit ? 0xf6d284 : south ? 0x273644 : 0x496071);
        if (detail) p.rect(u+.13, z+.72, cs-.26, .1, lit ? cream : 0x698091);
      }
      if (!vent) p.rect(u, 1.12, cs, .14, south ? 0xc2c0b7 : 0xf4f3e9);
    }
  } else if (id === 'nyc-garden') {
    p.rect(0, 0, p.w, FLOOR_Z, f ? 0x615851 : 0x203044);
    for (let u = 0; u < p.w - .01; u += cs / 2) {
      p.box(u, .01, 0, f ? .36 : .13, .18, FLOOR_Z, south ? 0xdccab5 : 0xf4e4c9);
    }
    if (!f || f === 4) p.box(0, .04, 2.03, p.w, .3, .32, 0xffe5bf);
    if (f === 1) {
      p.box(0, 0, .15, p.w, .38, 1.06, 0x194f95);
      p.rect(0, .15, p.w, .11, 0xff822d, .41);
      if (outside) sign(p, south, (start-4)*cs, 5*cs, south ? 'THE GARDEN' : 'SOLD OUT', .43, .58, 0xffefbb, .41);
    }
  } else if (id === 'nyc-penn') {
    p.rect(0, 0, p.w, FLOOR_Z, 0x142333);
    for (let u = 0; u < p.w - .01; u += cs) {
      p.rect(u, 0, .08, 1.6, 0xadb9bb);
      for (let i = 0; i < 5; i++) p.rect(u, .12+i*.12, cs, .043, 0x7d8f9b);
    }
    p.box(0, .02, 1.55, p.w, .82, .76, 0x284177);
    // Twin green subway globes on cast iron posts.
    if (south) for (const x of [.19, width-.36]) {
      const u = x - start*cs;
      if (u < 0 || u >= p.w) continue;
      p.box(u, .92, 0, .13, .13, 2.97, iron);
      p.box(u-.17, .76, 2.85, .48, .48, .32, cream);
      p.box(u-.15, .78, 3.17, .44, .44, .29, 0x009957);
    }
    if (south && outside) sign(p, true, start*cs, width, 'PENN STATION   LIRR   NJT', 1.73, .46, 0xffffff, .86);
  } else if (id === 'nyc-pearl') {
    const glass = f >= 12 && f < 18;
    p.rect(0, 0, p.w, FLOOR_Z, glass ? (south ? 0x3a6076 : 0x7d9db2) : 0x72685c);
    for (let u = 0; u < p.w - .01; u += cs) {
      if (glass) {
        p.rect(u, 0, .067, FLOOR_Z, 0xa3bfcc);
        p.rect(u, 0, cs, .16, 0x173653);
      } else p.box(u, .02, 0, cs-.17, .25, FLOOR_Z, south ? 0xbaa990 : 0xe1ceb1);
    }
    if (f === 18 && outside) {
      p.box(0, .15, .15, p.w, .37, 1.9, 0x342929);
      sign(p, south, start*cs, width, 'ZERO BARS', .46, 1.32, 0xff3d34, .55);
    }
  } else if (id === 'nyc-rays' && f === 0) {
    candy(p, cs, start, south);
  } else if (id === 'nyc-grand-central') {
    p.rect(0, 0, p.w, FLOOR_Z, south ? 0xc1a782 : 0xecd6b0);
    if (f === 3) p.rect(0, .15, p.w, 1.9, 0x567f75);
    for (let u = 0; u < p.w - .01; u += cs) {
      const n = (start + Math.round(u / cs)) % 3;
      if (n === 0) p.box(u, 0, 0, .5, .35, FLOOR_Z, cream);
      else if (f < 3) {
        p.rect(u, 0, cs, 1.92, iron);
        p.rect(u+.05, .08, cs-.1, 1.77, 0x426772);
        if (f === 2) p.poly(n === 1 ? [[u,.7],[u,2],[u+cs,2]] : [[u+cs,.7],[u+cs,2],[u,2]], 0xc1a782);
        if (detail) p.rect(u+.49, .03, .07, 1.77, 0x302f27);
      }
    }
    if (f === 2) p.box(0, 0, 1.93, p.w, .61, .36, 0xffe9be);
    if (south && f === 2 && span.gx0 <= 4 && span.gx1 >= 4) {
      const u = (4.5 - span.gx0)*cs;
      const disk = (radius: number, ink: number) =>
        p.poly(Array.from({ length: 24 }, (_, i) => [u + radius*Math.cos(i*Math.PI/12), 1.13 + radius*Math.sin(i*Math.PI/12)]), ink, .43);
      disk(1.01, 0xb78a36);
      disk(.84, cream);
      p.rect(u-.06, 1.07, .12, .8, iron, .47);
      p.rect(u-.54, 1.07, .6, .12, iron, .48);
    }
    if (south && f === 0 && outside) {
      p.box(0, 0, 1.68, p.w, .74, .65, 0x305551);
      sign(p, true, start*cs, width, 'GRAND CENTRAL TERMINAL', 1.81, .44, cream, .78);
    }
  } else if (id === 'nyc-promenade') {
    p.rect(0, 0, p.w, FLOOR_Z, 0x896c58);
    for (let u = 0; u < p.w - .01; u += cs) p.box(u, 0, 0, .17, .17, FLOOR_Z, 0x897568);
    p.box(0, 0, 2.06, p.w, .4, .29, 0xefd8ac);
  }
};

// Submit the whole spoke ring with the frontmost overlapping deck. The
// stepped footprint splits the roof across several independent draw calls.
function gardenRoof(b: Building): Roof {
  const cx = b.x + b.cellSize * b.w / 2, cy = b.y + b.cellSize * b.d / 2;
  return (g, deck, alpha, snow) => {
    if (deck.floor !== b.floors - 1 || b.roofs.some(r => r.state !== 'intact')) return;
    const front = flatRoofDecks(b).decks.reduce((a, d) => d.x1 + d.y1 > a.x1 + a.y1 ? d : a);
    if (deck !== front) return;
    const radius = 6.62 * b.cellSize;
    const point = (i: number, r: number, z: number) => ({
      x: cx + r * Math.cos(i * Math.PI / 24), y: cy + r * Math.sin(i * Math.PI / 24), z: deck.z + z,
    });
    for (let i = 0; i < 48; i++) {
      const ring = (r: number, v: number, r2: number, v2: number, color: number) =>
        drawWorldPoly(g, [point(i,r,v), point(i+1,r,v), point(i+1,r2,v2), point(i,r2,v2)], color, alpha);
      ring(radius, 0, radius, .56, i % 2 ? 0xab9b85 : 0xcaba9f);
      ring(radius, .56, radius-.4, .7, 0xf4e9ce);
      ring(radius-.4, .7, 1.58, .34, snow ? 0xeff5f5 : i % 2 ? 0xb6bcbb : 0xa1aaa9);
      ring(1.58, .34, 1.46, .65, 0x505d61);
      ring(1.46, .65, 0, .65, 0x768187);
      drawWorldPoly(g, [point(i,radius-.4,.73),point(i+.12,radius-.4,.73),point(i,1.58,.37)], 0x677579, alpha);
    }
  };
}

const promenade: Roof = (g, deck, alpha, snow) => {
  const { x0, x1, y0, y1, z } = deck;
  const box = (x: number, y: number, w: number, d: number, dz: number, h: number, c: number) =>
    drawIsoBox(g, x, y, w, d, z+dz, h, c, shade(c,.66), shade(c,.83), alpha);
  box(x0, y0, x1-x0, y1-y0, 0, .13, snow ? 0xdee7e8 : 0xe1c596);
  box(x0, y0, .07, y1-y0, .85, .11, iron);
  for (let y = y0; y < y1; y += .53) box(x0, y, .06, .06, .13, .75, iron);
  if (x1-x0 > 1.5) for (let y = y0+.4; y+1.5 < y1; y+=3) {
    box(x1-.95, y, .6, 1.48, .13, .33, green);
    box(x1-.42, y, .07, 1.48, .46, .42, green);
  }
};

// Open decks are physical floor tiles, with no roof. Keep the painted
// roadway on the top slab only as long as the deck is still continuous.
function highway(b: Building, dozer: { x: number; y: number }) {
  const floor = b.floors - 1;
  if (b.floorTiles.some(t => t.floor === floor && t.state !== 'intact')) return;
  const { x, y, cellSize } = b, w = b.w * cellSize, d = b.d * cellSize;
  const z = b.elev + floor * FLOOR_Z + .24;
  const alpha = dozer.x > x - 3 && dozer.x < x + w && dozer.y > y - 3 && dozer.y < y + d ? .22 : 1;
  const run = (g: import('pixi.js').Graphics) => {
    const box = (u: number, v: number, width: number, depth: number, dz: number, h: number, c: number) =>
      drawIsoBox(g, x+u, y+v, width, depth, z+dz, h, c, shade(c,.66), shade(c,.83), alpha);
    box(0, 0, w, d, 0, .12, 0x464e54);
    for (const u of [0, w-.18]) box(u, 0, .18, d, .11, .5, 0xbcb9af);
    for (let v=0; v+.94<d; v+=1.72) box(w/2, v, .095, .94, .14, .01, cream);
    for (const v of [2, 8.5]) {
      box(.51, v, 2.43, 1.86, .16, .08, 0x856d57);
      for (const u of [.58,2.76]) for (const dv of [.1,1.67]) box(u, v+dv, .095, .095, .24, .05, 0xc6c7c9);
    }
    for (let v=1; v<d-1; v+=2.4) {
      box(w-.93,v,.43,.43,.12,.64,0xf47724);
      box(w-.94,v,.45,.44,.39,.17,cream);
    }
    for (const u of [.35,w-.49]) box(u,.4,.14,.18,.12,3,0xa5a8a3);
    box(.2,.33,w-.4,.31,2.08,1.65,0x187457);
    const p = new DetailPen(g, (u,v) => ({ x: x+.2+u, y: y+.65, z: z+v }), alpha, w-.4);
    p.label('BQE  2040', 2.56, .69, 0xffffff, 0);
  };
  return { x, y, w, d, h: z+4, cmd: { depth: depthKey(x+w, y+d, z+4), run } };
}

// Iron fire escapes and corner awnings on the generated walk-ups, plus
// stoops in the Heights. Leave the underlying regional shop signs readable.
const walkup: Wall = (g,b,s,alpha,detail) => {
  if (s.dir !== 'south' || s.gy0 !== b.d - 1) return;
  const p = wallPen(g,b,s,alpha), cs = b.cellSize;
  const heights = b.x > 175 && b.y > 190;
  const fabric = [green,0x923130,0x28588a,0xd57937][b.id % 4];
  if (s.floor === 0) {
    if (heights && b.archetypeId === 'rowhouse-unit') {
      if (s.gx0 === 0) for (let i = 0; i < 5; i++) {
        p.box(.1, i*.28, 0, 1.63, .31, .85-i*.16, 0xb78869);
        for (const x of [.13,1.6]) p.box(x, i*.28, .82-i*.16, .07, .06, .68, iron);
      }
    } else {
      p.box(0, .06, 1.75, p.w, .76, .54, fabric);
      p.rect(0, 1.76, p.w, .065, cream, .84);
      sign(p, true, s.gx0*cs, b.w*cs, ['DELI 24 HRS','TWO BROS PLUS','WASH AND FOLD','EGG AND CHEESE'][b.id % 4], 1.89, .31, cream, .86);
    }
    return;
  }
  if (s.floor === b.floors-1) p.box(0, 0, 2.03, p.w, .37, .32, 0x643e32);
  if (s.gx0 > 1 || s.gx1 < 3) return;
  const x = (1-s.gx0)*cs;
  p.box(x, 0, 0, 2.95, .81, .095, iron);
  p.box(x, .77, .81, 2.95, .06, .072, iron);
  if (detail) for (let j=0; j<13; j++) p.rect(x+j*.24, .09, .037, .76, iron, .8);
  if (s.floor < b.floors - 1) {
    for (const u of [x+.18,x+.68]) p.poly([[u,.1],[u+.087,.1],[u+2.09,2.35],[u+2,2.35]], iron, .6);
    if (detail) for (let j=0; j<9; j++) p.rect(x+.26+j*.222, .19+j*.25, .51, .054, iron, .65);
  }
};

// Leave the driveable space below the sheds clear. Mark the inspection
// corridor and add the taxi rank and the waterfront bicycle lane to the pavement.
function paving(town: Town) {
  const base = town.placeGround;
  town.placeGround = (g, ...args) => {
    base?.(g, ...args);
    for (const [x,y,w,d] of [[65,174.5,26,5.6],[112,182.8,10,3.4],[36,155.8,20,1.36]]) {
      drawGroundPoly(g, x, y, w, d, 0xb8b1a5);
      for (let u = x; u < x+w; u += 1.72) drawGroundPoly(g, u, y, .031, d, 0x7d736a);
      for (let v = y; v < y+d; v += 1.53) drawGroundPoly(g, x, v, w, .031, 0x7d736a);
    }
    for (let i = 0; i < 5; i++) drawGroundPoly(g, 36+4*i, 156.9, 3.92, .2, 0xf6b32c);
    drawGroundPoly(g, 168, 225, 1.64, 21, 0x407867);
    for (let i = 0; i < 8; i++) drawGroundPoly(g, 168.77, 225.5+2.55*i, .084, .9, cream);
  };
}

export function dress(town: Town) {
  paving(town);
  const bqe = town.buildings.find(b => b.archetypeId === 'nyc-bqe');
  town.placeDecor = (t, dozer, clock) => {
    const pieces = brooklynBridge(t, dozer, clock);
    if (bqe && !bqe.retired) {
      const piece = highway(bqe, dozer);
      if (piece) pieces.push(piece);
    }
    return pieces;
  };
  for (const b of town.buildings) {
    const id = b.archetypeId;
    if (id.startsWith('nyc-')) {
      b.placeWall = staticTrim(landmark);
      b.trimStoreys = true;
      if (id === 'nyc-garden') b.placeRoof = gardenRoof(b);
      if (id === 'nyc-promenade') b.placeRoof = promenade;
    } else if (['bakery-walkup','walkup-block','rowhouse-unit','laundry-lofts','corner-shop'].includes(id)) {
      b.trimStoreys = true;
      b.placeWall = staticTrim(walkup);
    }
  }
}
