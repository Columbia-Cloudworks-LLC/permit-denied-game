import { courier, foodCart } from '../../render/scenery/street';
import type { Building } from '../../structure/types';
import { glass, ivory, Masonry, slate, stone } from './districtStone';
import { wallPen } from '../../render/boulevards';
import { FLOOR_Z } from '../../game/constants';

const ink = 0x202a31,
  brick = 0x994c35,
  red = 0xa62027,
  amber = 0xf7a13b;
function artDeco(m: Masonry) {
  m.box(0, 0, 9, 7, 0, 5.46, 0xc7a170);
  m.box(0, 6.9, 9, 0.16, 2.05, 3.47, 0xe2d3ad);
  m.box(0.24, 0.22, 8.52, 6.49, 5.46, 0.09, 0x797c7b);
  m.box(1, 1.2, 2.14, 1.44, 5.55, 0.46, 0x82869a);
  for (let i = 0; i < 6; i++) m.box(1.07 + i * 0.32, 1.34, 0.12, 1.12, 6.01, 0.06, slate);
  m.windows(m.panel(9, 0, 0, 7, true), 6, 2.67, 2);
  const p = m.panel(0, 7.08, 0, 9);
  for (let i = 0; i < 6; i++) {
    p.rect(1.5 + i, 0, 0.99, 2.04, ink);
    p.rect(1.59 + i, 0.34, 0.78, 1.52, 0x3f5e6b);
    p.rect(1.66 + i, 0.82, 0.64, 0.09, stone);
  }
  for (const x of [0.1, 7.58]) {
    p.rect(x, 0.24, 1.32, 1.67, 0x2c3938);
    p.rect(x + 0.13, 0.4, 1.07, 1.33, red);
    p.rect(x + 0.34, 0.62, 0.67, 0.7, 0xf2cf62);
    for (let j = 0; j < 6; j++) p.rect(x + j * 0.24, 2.16, 0.12, 3.2, 0x99734b);
  }
  for (const h of [2.05, 2.18, 2.94, 3.08]) m.box(0.94, 7, 7.15, 1.99, h, 0.11, red);
  m.box(1, 7, 7, 1.9, 2.27, 0.7, 0xfff5da);
  const front = m.panel(1, 8.93, 2.27, 7);
  front.label('PERFORMING ARTS', 0.1, 0.46, 0x2c3034, 0.02, 1);
  for (let j = 0; j < 34; j++) front.rect(j * 0.207, 0, 0.08, 0.08, 0xffeab2);
  for (let j = 0; j < 3; j++)
    m.box(
      3.23 + j * 0.19,
      7.08,
      2.53 - j * 0.38,
      0.82 + j * 0.22,
      3 + j * 0.17,
      4.18 + j * 0.29,
      [0x126967, 0xd8cc9f, 0x8c2922][j],
    );
  const blade = m.panel(3.61, 8.38, 3.19, 1.76);
  for (const [i, ch] of [...'ATLAS'].entries()) blade.label(ch, 3.7 - 0.88 * i, 0.75, ivory, 0.05, 1);
}

function shop(m: Masonry, id: string) {
  const bens = id === 'bens',
    w = bens ? 6 : 7,
    d = bens ? 7 : 5;
  m.block(0, 0, w, d, 0, 4.9, 2, bens ? 0xc64435 : brick);
  const p = m.panel(0, d, 0, w);
  p.rect(0, 0, w, 2.53, ink);
  for (let i = 0; i < 6; i++) {
    p.rect(0.11 + (i * w) / 6, 0.19, w / 6 - 0.19, 1.58, 0x426371);
    p.rect(0.11 + (i * w) / 6, 1.26, w / 6 - 0.19, 0.47, 0x86a7af);
  }
  p.rect(0.34, 0.02, 0.94, 1.91, 0x354552);
  p.rect(0.42, 0.21, 0.75, 1.58, glass);
  p.rect(0, 1.8, w, 0.91, bens ? red : 0x242730);
  p.label(bens ? 'BENS CHILI BOWL' : 'CENTRAL COMMUNICATIONS', 1.96, 0.6, bens ? 0xffe370 : ivory, 0.08, 1);
  if (bens) {
    for (let i = 0; i < 18; i++) p.box((i * w) / 18, 0, 1.66, w / 18, 0.7, 0.15, i % 2 ? 0xdc3229 : 0xffec9e);
    m.box(0, 6.75, 0.98, 0.73, 2.17, 3.88, red);
    const sign = m.panel(0, 7.5, 2.33, 0.98);
    for (let i = 0; i < 4; i++) sign.label('BENS'[i], 2.46 - 0.71 * i, 0.63, 0xffdf78, 0.09, 1);
  } else {
    m.box(w, d - 2.8, 1.03, 2.69, 2.59, 0.13, ink);
    const s = m.panel(w, d - 2.8, 1.65, 2.69, true);
    s.rect(0, 0, 2.69, 0.98, ink);
    s.label('GO GO', 0.22, 0.56, ivory, 0.1, 1);
  }
}

export const jobWall: NonNullable<Building['placeWall']> = (g, b, s, alpha) => {
  wall(wallPen(g, b, s, alpha), b, s.floor, s.dir === 'east');
};

function wall(p: ReturnType<typeof wallPen>, b: Building, floor: number, east: boolean) {
  const w = p.w;
  const sign = east ? p.plane((u, v, o) => p.point(w - u, v, o), w) : p;
  const id = b.archetypeId.slice(3);
  const concrete = id === 'annex' || id === 'hoover' || id === 'forrestal';
  const tower = id === 'yard' || id === 'wharf';
  if (concrete) {
    const tint = id === 'hoover' ? 0xad9c89 : 0xc1b7a8;
    p.rect(0, 0.02, w, 2.33, tint);
    p.rect(0, 0.57, w, 1, ink);
    for (let i = 0; i < w; i++) {
      p.rect(i + 0.1, 0.65, 0.77, 0.82, glass);
      p.box(i, 0.03, 0.01, 0.14, 0.16, 2.28, tint);
      p.rect(i + 0.12, 0.84, 0.69, 0.06, slate, 0.08);
    }
    p.box(0, 0.01, 1.73, w, 0.24, 0.56, stone);
    if (id === 'hoover' && floor === 0) {
      p.rect(0, 0.07, w, 0.46, 0x544f48, 0.31);
      for (let i = 0; i < w; i += 0.18) p.rect(i, 0, 0.034, 0.66, 0xc6a675, 0.32);
      if (w >= 6) sign.label('J EDGAR HOOVER', 0.15, 0.34, ivory, 0.35, 1);
    }
    if (id === 'annex' && w >= 5 && !east && floor === 0) {
      const dir = east ? -1 : floor ? 0 : 1;
      p.rect(0.4, 0.48, w - 0.8, 1.15, 0x234b62, 0.33);
      sign.label('YOU ARE HERE', 0.86, 0.52, ivory, 0.35, 1);
      const x = w * 0.5;
      p.poly(
        dir
          ? [
              [x - dir * 0.4, 0.5],
              [x - dir * 0.4, 0.8],
              [x + dir * 0.26, 0.65],
            ]
          : [
              [x - 0.24, 0.77],
              [x + 0.24, 0.77],
              [x, 0.44],
            ],
        amber,
        0.36,
      );
    }
    return;
  }
  if (id === 'popup') {
    p.rect(0, 0, w, FLOOR_Z, brick);
    for (let i = 0.21; i < w - 0.77; i += 1.29) {
      p.rect(i, 0.42, 0.88, 1.51, ivory);
      p.rect(i + 0.09, 0.5, 0.71, 1.34, glass);
    }
    return;
  }
  if (id === 'market') {
    p.rect(0, 0, w, FLOOR_Z, 0x497b82);
    p.rect(0, 0.5, w, 1.05, 0x1b3745);
    for (let j = 0; j < w; j += 0.4) p.box(j, 0.04, 1.48, 0.4, 0.71, 0.16, Math.floor(j * 2.5) % 2 ? ivory : red);
    if (w >= 6) sign.label('FISH MARKET', 1.71, 0.53, ivory, 0.08, 1);
    return;
  }
  // Floor-to-ceiling glazing, transom, fine mullions and the same folded bed.
  p.rect(0, 0, w, FLOOR_Z, 0x2d4351);
  for (let i = 0; i < w; i++) {
    p.rect(i + 0.043, 0.14, 0.89, 1.92, i % 2 ? 0x507487 : 0x658899);
    p.poly(
      [
        [i + 0.05, 1.69],
        [i + 0.93, 0.84],
        [i + 0.93, 1.2],
        [i + 0.05, 2.05],
      ],
      0x87a8b1,
    );
    p.rect(i + 0.04, 1.55, 0.89, 0.073, slate);
    p.rect(i, 0, 0.057, 2.19, stone);
  }
  p.box(0, 0, 2.13, w, 0.15, 0.21, tower ? brick : ivory);
  if (tower) {
    if (id === 'yard' && w >= 6 && floor === 2) {
      p.rect(0.2, 0.59, w - 0.4, 1.19, 0x123749, 0.17);
      sign.label('NOW LEASING', 0.88, 0.63, ivory, 0.19, 1);
    }
    return;
  }
  if (id === 'studio' && w >= 3) {
    for (const x of [0.54, 2.1]) p.rect(x, 0.14, 0.06, 0.41, ink, 0.13);
    p.rect(0.42, 0.42, 1.93, 0.25, ivory, 0.13);
    p.rect(0.53, 0.67, 0.54, 0.21, stone, 0.13);
  }
  if (w >= 3 && !east) {
    p.rect(0.05, 1.43, w - 0.1, 0.69, 0x213946, 0.15);
    sign.label(
      id === 'office' ? 'LEASING' : b.x < 1030 ? 'THE LOFT' : b.x < 1037 ? 'THE VIEW' : 'THE PARK',
      1.55,
      0.44,
      ivory,
      0.18,
      1,
    );
  }
}

// The office, studios, market and parking annex keep the same signs after
// a breach. The intact model uses the measured height, even for a low kiosk.
function storefront(m: Masonry, b: Building) {
  const w = b.w,
    d = b.d,
    floors = b.floors;
  m.box(0, 0, w, d, 0, floors * FLOOR_Z, slate);
  for (let f = 0; f < floors; f++) {
    wall(m.panel(0, d, f * FLOOR_Z, w), b, f, false);
    wall(m.panel(w, 0, f * FLOOR_Z, d, true), b, f, true);
  }
  m.box(-0.045, -0.045, w + 0.09, d + 0.09, floors * FLOOR_Z, 0.12, stone);
  const z=floors*FLOOR_Z+.155;
  m.box(.2,.2,w-.4,d-.4,z-.035,.035,slate);
  const id=b.archetypeId.slice(3), p=m.panel(0,d,0,w);
  if(id==='annex'){
    // Parking deck with lift core, ventilation bank, parapet and
    // arrow. The directional joke stays on one face of the annex.
    m.box(.39,.32,w*.32,d*.48,z,1.26,0xaaa18e);
    m.box(.28,.24,w*.32+.22,d*.48+.17,z+1.26,.12,stone);
    m.box(.69,.34+d*.48,.73,.04,z,.95,glass);
    for(let i=0;i<2;i++){
      const x=w*.54+i*w*.19;
      m.box(x,.46,w*.17,d*.38,z,.52,0x8d9897);
      m.cylinder(x+w*.085,.46+d*.19,z+.52,w*.067,.04,ink,9);
      m.cylinder(x+w*.085,.46+d*.19,z+.56,w*.023,.07,stone,6);
    }
    for(let i=0;i<5;i++) m.box(.51+i*(w-.94)/4,d-.24,.078,.081,z,.53,ink);
    m.box(.35,d-.26,w-.64,.09,z+.5,.067,0x8da1a2);
    const tower=m.frame(w-.96,d-.97,0,1);
    tower.box(0,0,.95,.99,0,z+.91,0x21638d);
    tower.box(-.09,-.02,1.13,1.1,z+.91,.19,amber);
    tower.panel(0,.99,0,.95).label('P',z-.42,.99,ivory,.04);
    return;
  }
  if(id!=='studio'&&id!=='office') return;
  const k=id==='office'?3:b.x<1030?0:b.x<1037?1:2;
  const tone=[brick,0x487777,0xdc9742,0x234765][k];
  p.box(.04,.04,2.09,w-.08,.43,.19,tone);
  for(const x of [.06,w-.29]) p.box(x,.06,.01,.23,.28,2.06,tone);
  p.box(w*.48,.05,.01,.83,.08,1.36,0x244054);
  p.rect(w*.48+.09,.24,.65,1.02,0x96b7be,.16);
  p.rect(w*.48+.12,.45,.066,.49,ivory,.19);
  for(const x of [.27,w-.91]) m.box(x,d+.12,.63,.27,.05,.29,0x876451);
  for(let j=0;j<6;j++)m.box(w-.9+j*.084,d+.14,.12,.19,.34,.17+.15*Math.sin(j),0x598849);
  if(k===0){
    // Wrapped clerestory over the loft.
    m.box(.44,.55,w-.88,d-1.49,z,.57,0x5496a4);
    for(let i=0;i<6;i++) m.box(.44+(w-.98)*i/5,d-.94,.09,.06,z,.57,ink);
    m.box(.32,.44,w-.64,d-1.24,z+.57,.105,tone);
  } else if(k===1){
    m.box(.26,.22,w-.52,.28,z,.83,tone);
    m.face(tone,[.16,.18,z+.89],[w-.16,.18,z+.89],[w-.16,d-.22,z+.09],[.16,d-.22,z+.09]);
    for(let i=0;i<7;i++){
      const x=.19+i*(w-.44)/6;
      m.face(0x84b1a4,[x,.18,z+.9],[x+.053,.18,z+.9],[x+.053,d-.22,z+.11],[x,d-.22,z+.11]);
    }
  } else if(k===2){
    m.box(.28,.23,w-.56,d-.5,z,.06,0x587646);
    for(let i=0;i<3;i++) for(let j=0;j<4;j++) m.box(.35+i*(w-.66)/3,.38+j*(d-.68)/4,(w-.94)/3,(d-1.31)/4,z+.06,.15+.15*Math.sin(i*3+j*4),[0x689856,0xa9b856,0x719d41][(i+j)%3]);
    for(let i=0;i<9;i++) p.box(i*w/9,.18,1.26,w/10,.53,.14,i%2?tone:ivory);
  } else {
    m.box(.43,.39,w-.86,d-.83,z,.27,tone);
    m.box(.59,.53,w-1.18,d-1.12,z+.27,.051,0x797e75);
    m.box(.86,.64,1.36,1.14,z+.32,.39,0xb6c0b8);
    m.cylinder(1.52,1.19,z+.71,.47,.07,ink,10);
    for(let i=0;i<5;i++)m.box(1.19+i*.16,.85,.057,.67,z+.78,.04,stone);
    const post=m.panel(w-1.21,d-.04,z+.22,.87);
    post.box(0,0,0,.87,.11,1.11,brick);
    post.rect(.14,.32,.59,.13,ivory,.13);
    post.rect(.14,.58,.59,.13,ivory,.13);
    for(let i=0;i<3;i++)post.rect(.15+.21*i,.82,.13,.12,ivory,.13);
  }
}
export const localBuildings: Record<string, (m: Masonry, b: Building) => void> = {
  atlas: artDeco,
  office: storefront,
  studio: storefront,
  annex: storefront,
  market: storefront,
  popup(m, b) {
    m.block(0, 0, b.w, b.d, 0, 4.34, 2, brick);
    m.block(0.08, 0.08, b.w - 0.16, b.d - 0.16, 4.7, 2.24, 1, 0x7c858c);
  },
  corner: (m) => shop(m, 'corner'),
  bens: (m) => shop(m, 'bens'),
  cart: foodCart,
  price(m) {
    for (const x of [0.2, 1.62]) m.box(x, 0.5, 0.14, 0.1, 0, 2.44, slate);
    m.box(-0.29, 0.5, 2.58, 0.14, 0.76, 1.79, 0x24201e);
    // A portable generator on the pavement, with a vented motor and a little red tank.
    m.box(0.18, 0.87, 1.56, 0.88, 0.06, 0.13, ink);
    m.box(0.3, 0.94, 1.32, 0.7, 0.19, 0.48, slate);
    m.box(0.24, 0.92, 1.43, 0.73, 0.67, 0.16, red);
    m.box(0.45, 1.24, 0.29, 0.24, 0.83, 0.06, ink);
    for (let i = 0; i < 6; i++) m.box(0.84 + i * 0.11, 1.642, 0.06, 0.04, 0.25, 0.33, ink);
    for (const x of [0.19, 1.62]) m.box(x, 1.64, 0.11, 0.1, 0.17, 0.71, ink);
    const p = m.panel(-0.29, 0.67, 0.81, 2.58);
    p.label('MARKET', 0.99, 0.57, ivory, 0.03, 1);
    p.label('PRICE', 0.27, 0.57, ivory, 0.03, 1);
  },
  plaza(m) {
    m.box(-0.28, -0.27, 2.56, 2.54, 0.02, 0.28, stone);
    m.box(-0.21, -0.2, 2.42, 2.4, 0.3, 0.2, 0x749449);
    m.cylinder(1, 1, 0.4, 0.11, 2.05, 0x674b36);
    m.turn(
      1,
      1,
      1.66,
      [
        [0, 0.22],
        [0.41, 0.93],
        [0.96, 1.11],
        [1.73, 0.68],
        [1.9, 0.19],
      ],
      0x5b8148,
      10,
    );
  },
};

export const van = courier;

export function speaker(m: Masonry, t: number) {
  m.box(0, 0, 1, 1, 0, 1.91, ink);
  const p = m.panel(0, 1, 0, 1);
  for (const y of [0.55, 1.4]) {
    const r = 0.31 + 0.045 * Math.sin(t * 9 + y);
    for (const [ratio, k] of [
      [1.11, 0x626364],
      [1, 0x090d11],
      [0.74, 0x2b333b],
      [0.34, 0x181e22],
    ])
      p.poly(
        Array.from({ length: 18 }, (_, j) => [
          0.5 + ratio * r * Math.cos(j * 0.349),
          y + ratio * r * Math.sin(j * 0.349),
        ]),
        k,
      );
  }
  const levels = 5 + Math.floor(3 * (1 + Math.sin(t * 8)));
  for (let i = 0; i < 11; i++)
    p.rect(0.07 + i * 0.08, 1.79, 0.061, 0.081, i > levels ? 0x333431 : i >= 8 ? 0xe93628 : 0x77ca54);
}
