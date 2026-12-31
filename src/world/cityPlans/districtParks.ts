import type { Town } from '../town';
import type { Cmd } from '../../render/WorldRenderer';
import type { DecorPiece } from '../../render/cityDecor';
import type { Graphics } from 'pixi.js';
import { pointOnRoad } from '../roads';
import { surfaceAt } from '../terrain';
import { heightAt } from '../elevation';
import { depthKey } from '../iso';
import { drawGroundPoly, drawWorldPoly } from '../../render/drawIso';
import { Masonry, glass, ivory, slate, stone } from './districtStone';

import { streetscape, canopy } from './districtGreens';
import { transitStops, transitPavement } from './districtTransit';
import { bed, seat, standard, plaza } from './civicFurniture';
import { waterfront } from './districtWaterfront';
import { paintBasin } from './districtWater';
const sand = 0xd4c5aa;
export function paths(g: Graphics, t: Town) {
  streetscape(g, t);
  // A continuous brick forecourt below the Big Chair. Each storefront
  // opens onto its own landing with a path to the shared walk.
  const brick=0x955c48;
  plaza(g,1018.5,817.3,29.8,10.9,brick);
  for(const x of [1023,1031,1039]) {
    rectSteps(g,x+1.1,824.2,1.91,4.1,0xd8cbb5);
    rectSteps(g,x+1.1,828.4,1.91,7.4,0xbab5a1);
    for(let i=0;i<5;i++) drawGroundPoly(g,x+.34+i*.72,817.41,.59,.91,brick,.54);
  }
  plaza(g,1019,834.6,28.9,2.2,brick);
  // L'Enfant Plaza, visitor parking beside the annex.
  plaza(g,669.6,503.2,11.9,11.65,0x938970);
  drawGroundPoly(g,681.5,503.9,11.44,10.38,0x6c706f);
  for(let i=0;i<7;i++){
    const y=504.4+i*1.46;
    for(const x of [681.7,689.56]){
      drawGroundPoly(g,x,y,3.18,.09,ivory,.85);
      if(i<6) drawGroundPoly(g,x+(x<685?.32:2.68),y+.38,.12,.82,0xbba975);
    }
  }
  rectSteps(g,687.22,514.2,1.43,7.6,0xb5ab94);
  // The record motif recalls the go-go storefronts along U Street.
  plaza(g,687.2,48.9,16.9,4,brick);
  for(const x of [694.1,698.7]){
    const p = new Masonry(g,x,50.8,.036);
    for(const [r,c] of [[1.71,0x465258],[1.54,0x232e32],[1.17,0x424b50],[1.06,0x232e32],[.54,0xca7331],[.12,ivory]])
      p.cylinder(0,0,0,r,.001,c,18);
  }
  plaza(g,715.25,47.6,11.71,8.07,0x95543d);
  rectSteps(g,718.1,55.63,2.56,6.5,0xcdc0a5);
  function rectSteps(g:Graphics,x:number,y:number,w:number,d:number,c:number){
    drawGroundPoly(g,x-.09,y,w+.18,d,0x9b917d);
    for(let i=0;i<d-.25;i+=.89) drawGroundPoly(g,x,y+i,w,Math.min(d-i,.81),c);
  }
  const lawn = t.frozen ? 0xe0e5e1 : 0x83984d;
  const rect = (x: number, y: number, w: number, d: number, c: number) => drawGroundPoly(g, x, y, w, d, c);
  const path = (x: number, y: number, a: number, b: number, r = 0.32, c = sand) => {
    const dx = b - x,
      dy = b - y,
      k = r / Math.hypot(dx, dy),
      u = -dy * k,
      v = dx * k;
    drawWorldPoly(
      g,
      [
        [x - u, y - v],
        [a - u, b - v],
        [a + u, b + v],
        [x + u, y + v],
      ].map(([x, y]) => ({ x, y, z: 0.025 })),
      c,
    );
  };
  // The formal walks and terraces along the east/west axis.
  const oval = (x: number, y: number, w: number, d: number, thick: number, c = sand) => {
    const p = (i: number) => [x + w * Math.cos((Math.PI * i) / 32), y + d * Math.sin((Math.PI * i) / 32)];
    for (let i = 0; i < 64; i++) {
      const [a, b] = p(i),
        [u, v] = p(i + 1);
      path(a, b, u, v, thick, c);
    }
  };
  rect(60, 382, 30, 36, sand);
  paintBasin(g, t);
  for (const y of [383.6, 415.9]) path(101, y, 419, y, 0.9);
  for (const x of [103, 211, 327, 414]) {
    path(x, 365, x, 386, 0.9);
    path(x, 413, x, 427, 0.9);
  }
  oval(450.2, 399.7, 20, 20, 1.42);
  oval(450.2, 399.7, 14, 14, 0.72);
  rect(442, 391.5, 16.4, 16.4, sand);
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4;
    path(450.2, 399.7, 450.2 + 24 * Math.cos(a), 399.7 + 24 * Math.sin(a), 0.69);
  }
  rect(477, 382, 368, 34, sand);
  for (let i = 0; i < 8; i++) rect(479 + 46 * i, 384, 42, 30, lawn);
  for (let i = 0; i < 9; i++) path(478 + 46 * i, 378, 478 + 46 * i, 419, 0.91);
  rect(857, 341, 54, 118, 0xd9cdb5);
  for (const x of [857, 904]) for (const y of [339, 461]) path(x, y, 881, 400, 1.24);
  // President's Park. Paved carriage drives and the garden axis are centred
  // on the bow of the South Portico. Keep the lawn open in front of the West Wing.
  rect(367, 230, 125, 70, lawn);
  oval(430, 238, 23, 6.9, 1.12);
  path(407, 238, 372, 238, 1.15);
  path(453, 238, 488, 238, 1.15);
  rect(421, 244, 18, 6, sand);
  rect(394.5, 253.8, 71, 7.64, sand);
  oval(430, 277.6, 39, 19.9, 1.13);
  path(394, 270, 371, 270, 1.05);
  path(466, 270, 491, 270, 1.05);
  rect(417.15, 260, 25.7, 5.4, sand);
  for (const x of [396, 443.8]) {
    rect(x, 256.6, 20, 8.8, sand);
    rect(x + 0.61, 257.1, 18.78, 7.7, lawn);
    rect(x + 1.2, 258, 17.6, 1.2, 0x66833c);
    rect(x + 1.2, 262.8, 17.6, 1.2, 0x638040);
  }
  for (let j = 0; j < 16; j++)
    path(414, 269 + j * 1.41, 446, 269 + j * 1.41, 0.68, j % 2 ? lawn : t.frozen ? 0xdbe0db : 0x899e51);
  oval(430, 288.5, 5.5, 4.4, 0.56);
  // Inlaid H Street rails, crossings and the fish-market pier.
  for (const y of [168.16, 168.89]) {
    rect(991, y - 0.19, 104, 0.38, 0x746a5f);
    rect(991, y - 0.043, 104, 0.086, 0xb4b7b0);
  }
  for (const x of [993, 1095]) for (let j = 0; j < 8; j++) rect(x, 159 + j, 1.4, 0.36, ivory);
  for (let i = 0; i < 8; i++) rect(1019 + i * 3.46, 815, 0.076, 2.58, ivory);
  transitPavement(g);
  rect(620, 575, 26, 3.28, 0x866e56);
  for (let i = 0; i < 13; i++) rect(620, 575 + i * 0.25, 26, 0.035, 0x594b42);
}

export function districtDecor(t: Town) {
  const pieces: DecorPiece[] = [];
  const add = (x: number, y: number, w: number, d: number, h: number, paint: (m: Masonry) => void, offset = 0) => {
    const z = heightAt(t.terrain, x + w / 2, y + d / 2);
    const cmd: Cmd = {
      depth: depthKey(x + w / 2, y + d / 2, z) + offset,
      key: 'dc:site:' + pieces.length,
      version: t.seed,
      retain: true,
      run: (g) => paint(new Masonry(g, x, y, z)),
    };
    pieces.push({ x, y, w, d, h: h + z, cmd });
  };
  waterfront(add);
  canopy(t, add);
  transitStops(add,t.frozen);
  for(const [x,y] of [[716.12,47.33],[726.42,55],[686.5,49.22],[704.4,49.54],[670.19,514.26],[681.03,504.36],[1019.16,817.97],[1047.53,817.97],[1035.75,832.76]]) standard(add,x,y,false,true);
  for(const [x,y,w] of [[721,55,4.22],[716,46.93,5.27],[670,504,4.3],[675,504,4.8],[670,514,2.77],[678,514,2.78],[1020,826.29,3.24],[1027,826.29,3.52],[1035,826.29,3.63],[1043,826.29,4.29]]) {
    bed(add,x,y,w,t.frozen, x%2?0xe69738:0xcd5043);
    if(w>3.4) seat(add,x+.69,y+1.16,t.frozen);
  }
  // Three tied through arches, diminishing at the outer spans. Leave a clear sightline along the deck.
  for (const x of [884.44, 891.56])
    for (const [y, d, h] of [
      [709, 20, 8.1],
      [729, 28, 12.2],
      [757, 20, 8.1],
    ]) {
      add(
        x,
        y,
        0.24,
        d,
        h + 1,
        (m) => {
          const z = (s: number) => 0.51 + h * 4 * s * (1 - s);
          for (let i = 0; i < 22; i++) {
            const a = i / 22,
              b = (i + 1) / 22,
              p = a * d,
              q = b * d;
            m.face(0xeae7df, [0.28, p, z(a)], [0.28, q, z(b)], [0.28, q, z(b) + 0.42], [0.28, p, z(a) + 0.42]);
            m.face(ivory, [0, p, z(a) + 0.42], [0, q, z(b) + 0.42], [0.28, q, z(b) + 0.42], [0.28, p, z(a) + 0.42]);
            if (i % 3 === 1) m.box(0.105, p, 0.047, 0.047, 0.29, z(a) - 0.29, 0xb4bec3);
          }
          m.box(-0.06, 0, 0.36, d, 0.12, 0.33, 0xf6f2e6);
          m.box(-0.15, -0.16, 0.52, 0.49, -0.29, 1.26, 0xb8bbb9);
        },
        x > 888 ? 900 : -900,
      );
    }
  for (const x of [1032.55, 1039.4])
    for (let j = 0; j < 17; j++)
      add(x, 658 + 4 * j, 0.19, 4, 2, (m) => {
        m.box(0, 0, 0.22, 4, -0.25, 0.71, 0xaeb4ad);
        m.box(0, 0, 0.1, 4, 0.69, 0.1, 0x6d7d7e);
        for (let i = 0; i < 5; i++) m.box(0.03, i * 0.8, 0.07, 0.08, 0.43, 0.31, slate);
      });
  for (let i = 0; i < 50; i++) {
    const a = (i * Math.PI) / 25;
    add(450.2 + Math.cos(a) * 16, 399.7 + Math.sin(a) * 16, 0.24, 0.1, 4.4, (m) => {
      m = m.frame(0, 0, 0, 1.78);
      m.box(0, 0, 0.048, 0.048, 0, 1.97, slate);
      for (let j = 0; j < 7; j++) m.box(0.04, 0, 0.7, 0.022, 1.49 + j * 0.065, 0.07, j % 2 ? ivory : 0xb72934);
      m.box(0.03, 0.03, 0.3, 0.02, 1.71, 0.23, 0x213963);
    });
  }
  // Cherry trees on the basin edge, paired rows of elms and the Capitol grounds.
  // Keep low canopy clear of paths, river crossings and the Mall's central vista.
  const tree = (x: number, y: number, k: number, bloom = false) => {
    if (surfaceAt(t.surface, x, y) === 'water' || pointOnRoad(t.network, x, y)) return;
    if (
      t.buildings.some(
        (b) =>
          x > b.x - 0.56 && x < b.x + b.w * b.cellSize + 0.56 && y > b.y - 0.56 && y < b.y + b.d * b.cellSize + 0.56,
      )
    )
      return;
    const pink = bloom && t.season === 'spring',
      r = 1.09 + 0.29 * Math.sin(k * 7.1);
    add(x - 0.2, y - 0.2, 0.4, 0.4, 8, (m) => {
      m = m.frame(0, 0, 0, bloom ? 1.41 : 1.89);
      m.cylinder(0.18, 0.18, 0, 0.112, 1.98, 0x684e37, 6);
      const color = pink
        ? [0xf1caca, 0xffe1dd, 0xefafb9]
        : t.frozen
          ? [0x97a195, 0xb9c2bc, 0xa6b3a7]
          : t.season === 'autumn'
            ? [0xbd762e, 0xd7a341, 0xa85433]
            : [0x52733c, 0x708c43, 0x446a3b];
      for (const [j, u, v] of [
        [0, -0.42, 0.14],
        [1, 0.21, -0.4],
        [2, 0.47, 0.28],
      ]) {
        m.turn(
          u,
          v,
          1.24 + (j === 1 ? 0.47 : 0),
          [
            [0, 0.25],
            [0.58, r],
            [1.47, r * 0.85],
            [2.09, r * 0.39],
            [2.17, 0.12],
          ],
          color[(j + k) % 3],
          7,
        );
      }
    });
  };
  for (let j = 0; j < 38; j++) for (const y of [380.4, 419.1]) tree(105 + j * 8.26, y, j);
  for (let j = 0; j < 46; j++) for (const y of [380.4, 417.4]) tree(479 + j * 8, y, j);
  const basin = [
    [344, 461],
    [381, 429],
    [446, 433],
    [495, 474],
    [489, 508],
    [462, 529],
    [382, 509],
    [348, 487],
  ];
  for (const [i, [x, y]] of basin.entries()) {
    const [a, b] = basin[(i + 1) % basin.length],
      n = Math.ceil(Math.hypot(a - x, b - y) / 4.3);
    for (let j = 0; j < n; j++) tree(x + ((a - x) * j) / n, y + ((b - y) * j) / n, j, true);
  }
  for (const [x, y, count, dx, dy] of [
    [369, 231, 15, 8.28, 0],
    [370, 244, 10, 0, 5.9],
    [489, 244, 10, 0, 5.92],
    [376, 277, 6, 3.7, 3.1],
    [487, 276, 6, -3.8, 3.15],
    [406, 297, 7, 8, 0],
    [856, 323, 8, 7.3, 0],
    [628, 500, 4, 0, 5.2],
    [800, 572, 11, 7.43, 0],
    [998, 157, 11, 5.8, 0],
    [901, 579, 18, 0, 6.72],
    [994, 790, 11, 6.5, 0],
    [1018,832,6,5.87,0],
    [693.53,505,3,0,4.68],
    [673,518,4,3.75,0],
    [717.8,60.13,4,4.9,0],
    [935, 822, 12, 6.75, 0],
    [680, 26, 7, 0, 4],
    [725, 43, 7, 5, 0],
    [722, 153, 7, 5, 0],
    [810, 216, 14, 8, 0],
    [861, 60, 12, 5, 0],
    [543, 448, 9, 6.7, 0],
    [49, 376, 8, 6.06, 0],
    [598, 299, 14, 6, 0],
  ])
    for (let i = 0; i < count; i++) tree(x + dx * i, y + dy * i, i);
  // Two long borders of roses and the sunken lawns on either side of the residence.
  for (const x of [397.2, 445])
    for (const y of [258, 262.8]) {
      add(x, y, 17.6, 1.2, 1, (m) => {
        m.box(0, 0, 17.6, 1.2, 0, 0.35, 0x415f2d);
        for (let i = 0; i < 32; i++) {
          const rose = t.frozen ? ivory : [0xefe5d7, 0xb85b58, 0xefabb0, 0xf8dbbd][Math.floor(i / 8)];
          m.box(0.04 + i * 0.54, 0.12, 0.48, 0.92, 0.35, 0.23, 0x507135);
          for (let j = 0; j < 3; j++)
            m.box(0.08 + i * 0.54 + (j % 2) * 0.18, 0.23 + j * 0.25, 0.15, 0.17, 0.59, 0.1, rose);
        }
      });
    }
  for (const [x, y, r] of [
    [430, 288.5, 3.85],
    [430, 238, 2.65],
  ]) {
    add(x - r, y - r, r * 2, r * 2, 3, (m) => {
      m.cylinder(r, r, 0, r, 0.53, stone, 32);
      m.cylinder(r, r, 0.53, r - 0.25, 0.03, 0x599398, 32);
      if (!t.frozen)
        for (let i = 0; i < 8; i++) {
          const a = (i * Math.PI) / 4;
          for (let j = 0; j < 9; j++) {
            const v = j / 9;
            m.box(
              r + v * 1.75 * Math.cos(a),
              r + v * 1.75 * Math.sin(a),
              0.092,
              0.092,
              0.52 + v * (1 - v) * 5,
              0.28,
              0xdaedf1,
            );
          }
        }
    });
  }
  // Friendship Archway, spanning H Street at 7th NW. Seven tiled roofs over painted beams.
  add(714.4, 157, 1.75, 12, 10, (m) => {
    m = m.frame(0, 0, 0, 1.4, 1.48, 1.04);
    for (const y of [0, 7.8]) {
      m.box(0.32, y, 0.53, 0.47, 0, 0.72, stone);
      m.cylinder(0.57, y + 0.23, 0.182, 0.18, 5.93, 0xb22520);
    }
    for (let i = 0; i < 6; i++)
      m.box(
        0.36,
        0,
        0.37,
        8.24,
        4.33 + 0.175 * i,
        0.18,
        [0xb3241a, 0x137672, 0xf4c242, 0x1c5064, 0x12634d, 0x802723][i],
      );
    for (const [x, y, w, z] of [
      [0, 2.12, 4, 6.37],
      [0, 0.29, 2.08, 5.69],
      [0, 5.85, 2.08, 5.69],
      [0, -0.45, 1.38, 5.18],
      [0, 7.13, 1.38, 5.18],
      [0, 1.46, 1.44, 5.27],
      [0, 5.28, 1.44, 5.27],
    ]) {
      m.box(x + 0.21, y, 0.74, w, z - 0.62, 0.68, 0x175860);
      m.face(
        0xd49925,
        [x + 0.5, y, z + 0.6],
        [x + 0.5, y + w, z + 0.6],
        [x + 1.46, y + w + 0.3, z],
        [x + 1.46, y - 0.3, z],
      );
      m.box(x + 1.43, y - 0.3, 0.07, w + 0.6, z, 0.08, 0xffdb55);
      for (const v of [y - 0.38, y + w + 0.26]) m.box(x + 1.36, v, 0.17, 0.15, z, 0.27, 0xe5b72d);
    }
    m.box(0.98, 3.26, 0.06, 1.92, 5.22, 0.75, 0x173b67);
    for (let i = 0; i < 3; i++) m.box(1.05, 3.51 + i * 0.57, 0.04, 0.23, 5.41, 0.32, 0xffd880);
  });
  // Fish floats along the Washington Channel.
  for (let i = 0; i < 3; i++)
    add(622 + i * 6.3, 579 + i * 0.73, 5.8, 4.84, 4.1, (m) => {
      m = m.frame(0, 0, 0, 2, 2, 1.7);
      m.box(0, 0, 2.9, 2.3, 0.09, 0.48, slate);
      m.box(0.14, 0.2, 2.58, 1.58, 0.57, 0.94, ivory);
      m.box(0.02, 0, 2.86, 1.93, 1.51, 0.19, i === 1 ? 0x366877 : 0xac3734);
      for (let j = 0; j < 5; j++) m.box(0.21 + j * 0.51, 1.79, 0.39, 0.04, 0.94, 0.42, glass);
    });
  return pieces;
}
