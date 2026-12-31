import type { Graphics } from 'pixi.js';
import type { Town } from '../town';
import { civicTree } from './civicTree';
import { riverApproach, cliffWalk } from './ottawaApproach';
import type { DecorPiece } from '../../render/cityDecor';
import { bed, seat, standard, plaza } from './civicFurniture';
import { drawGroundPoly, drawWorldPoly, drawOrientedGround as mark } from '../../render/drawIso';
import { Masonry, ivory, slate, stone } from './districtStone';
import { heightAt } from '../elevation';
import { depthKey } from '../iso';
import { LOCKS, gateY, lockLevel, type OttawaLocks } from '../../sim/ottawaLocks';
import { Rng } from '../../game/rng';
import { surfaceAt } from '../terrain';

const { x, width, length, count, winch } = LOCKS;
const left = x - width / 2;
const sand = 0xc1b697;
const zAt = (t: Town, a: number, b: number) => heightAt(t.network.grade!, a, b);
const ground: NonNullable<Town['placeGround']> = (g, t) => {
  const path = (x: number, y: number, u: number, v: number, w: number, c = sand) => {
    const k = w / Math.hypot(u - x, v - y) / 2,
      dx = (v - y) * k,
      dy = (x - u) * k;
    if (Math.hypot(u - x, v - y) < 5) {
      x += dy * 0.08;
      y -= dx * 0.08;
      u -= dy * 0.08;
      v += dx * 0.08;
    }
    drawWorldPoly(
      g,
      [
        [x - dx, y - dy],
        [u - dx, v - dy],
        [u + dx, v + dy],
        [x + dx, y + dy],
      ].map(([x, y]) => ({ x, y, z: 0.05 })),
      c,
    );
  };
  // The road mesh includes the dry shoulder of each crossing. Continue the
  // river to the outside of the steelwork and lay the pedestrian planking.
  for (const [at, y, end, r] of [
    [550, 198, 483, 4.55],
    [40, 312, 597, 5],
  ]) {
    for (const side of [-1, 1]) {
      const edge = at + side * r;
      path(edge + side * 2.3, y, edge + side * 2.3, end, 4.62, 0x2a566c);
      path(edge + side * 0.21, y, edge + side * 0.21, end, 0.42, 0x243841);
      path(edge - side * 0.67, y, edge - side * 0.67, end, 1.36, 0x988a77);
      for (let v = y; v < end - 1; v += 1.12) path(edge, v, edge - side * 1.22, v, 0.044, 0x6c675c);
    }
  }
  // Limestone pavements and service alleys, clipped at the water's edge.
  for (const s of t.network.segments) {
    if (s.roadClass === 'driveway') continue;
    const a = s.points[0],
      b = s.points[s.points.length - 1];
    const v = a.x === b.x;
    for (const sign of [-1, 1]) {
      const r = (s.width / 2 + 0.57) * sign,
        dx = v ? r : 0,
        dy = v ? 0 : r;
      path(a.x + dx, a.y + dy, b.x + dx, b.y + dy, 1.1, 0xb4afa1);
    }
  }
  for (const b of t.buildings) {
    if (!b.archetypeId.startsWith('ott-') || b.w * b.cellSize < 3) continue;
    drawGroundPoly(g, b.x - 0.5, b.y - 0.5, b.w * b.cellSize + 1, b.d * b.cellSize + 1, 0xa59e88);
  }
  const ring = (cx: number, cy: number, a: number, b: number, w: number, color: number) => {
    const point = (i: number) =>
      [cx + a * Math.cos((i * Math.PI) / 30), cy + b * Math.sin((i * Math.PI) / 30)] as const;
    for (let i = 0; i < 60; i++) {
      const [x, y] = point(i),
        [u, v] = point(i + 1);
      path(x, y, u, v, w, color);
    }
  };
  const snow=t.frozen;
  // Cleared north terrace and the Peace Tower approach. In the winter,
  // let the wind scour the lawn instead of painting mowing lines on snow.
  plaza(g,439,646,94,9,0x8c8375);
  drawGroundPoly(g,438,670,96,49,snow?0xdbe9ed:0x839b50);
  if(!snow) for(let i=0;i<12;i++) drawGroundPoly(g,438+8*i,670,4,49,0x7d934d);
  const terrain=new Rng(60829);
  for(let i=0;i<175;i++){
    const x=terrain.range(439,530),y=terrain.range(656,718),w=terrain.range(.36,6.8);
    const color=snow?(i%3?0xfcffff:0x84abc2):(i%3?0x507b45:0xc2bb62);
    drawWorldPoly(g,[[x,y],[x+w*.42,y-.71],[x+w,y-.54],[x+w*.66,y-.28],[x+w*.32,y+.19]]
      .map(([x,y])=>({x,y,z:.031})),color,snow?.31:.2);
    mark(g,x+.23,y+.38,-.32,w*.42,.13,color,.53);
  }
  for(const y of [670,716]) for(const v of [-1,1]){
    for(let x=439;x<533;x+=1.79) {
      const h=terrain.range(.27,1.3);
      mark(g,x,y+v*2.03,0,1.82,h,snow?0x90aaba:0x4d6932,.64);
      mark(g,x,y+v*2.17,-v*.1,1.88,h*.66,snow?0xfaffff:0x89ac59,.88);
    }
  }
  for (const [a, b, c, d, w] of [
    [437, 670, 535, 670, 4],
    [437, 716, 535, 716, 3],
    [437, 670, 437, 716, 3],
    [535, 670, 535, 716, 3],
    [437, 696, 468, 670, 2],
    [504, 670, 535, 696, 2],
    [486.7, 645, 486.7, 674, 5],
    [486.7, 650, 438, 650, 3],
    [486.7, 650, 532, 650, 3],
    [486.7, 709, 486.7, 728, 5],
    [441, 618, 441, 669, 2.7],
    [530, 618, 530, 670, 2.7],
    [450, 590, 517, 590, 3],
    [710, 607, 873, 607, 6],
    [801, 618, 801, 676, 3],
    [824, 618, 824, 676, 3],
    [320, 164, 320, 192, 3],
    [365, 243, 402, 230, 3],
    [402, 230, 453, 224, 3],
    [453, 224, 542, 180, 3],
  ])
    path(a, b, c, d, w);
  // Sandstone walk, continuous granite curbs and radial expansion joints.
  ring(486.7,692,39,21,3.91,0x897f72);
  ring(486.7,692,39,21,3.67,0xe4d9c0);
  ring(486.7,692,39,21,3.14,sand);
  for(let i=0;i<136;i++){
    const a=i*Math.PI/68;
    const x=486.7+39*Math.cos(a),y=692+21*Math.sin(a);
    const h=Math.atan2(39*Math.sin(a),21*Math.cos(a));
    mark(g,x,y,h,3.14,.068,0x72675f,.48);
    if(!(i%4)) {
      mark(g,x,y,h,.42,.42,0x826451,.88);
      mark(g,x,y,h,.19,.19,0xf8f0da);
    }
  }
  ring(486.7,716,6,5,5.36,0x8a695b);
  ring(486.7,716,6,5,4.84,0xdbccb3);
  for(let i=0;i<26;i++){
    const a=i*Math.PI/13;
    mark(g,486.7+6*Math.cos(a),716+5*Math.sin(a),a,4.74,.095,0x88776e,.78);
  }
  for(const y of [681,701]) for(const a of [443,529]){
    ring(a,y,2.27,2.1,1.78,0x8f7764);
    ring(a,y,2.16,1.92,1.53,0x416237);
    for(let i=0;i<25;i++){
      const h=i*Math.PI*2/25,x=a+2.16*Math.cos(h),v=y+1.92*Math.sin(h);
      mark(g,x,v,h,1+Math.sin(i*4.3)*.33,.44,snow?(i%3?0xeaf9fe:0xc6d8df):(i%3?0xcc403c:ivory),.97);
    }
  }
  // Vehicle impressions into the gun pit and diverging patrol footprints.
  const trail=(x:number,y:number,h:number,n:number,tank:boolean)=>{
    for(let j=0;j<n;j++){
      const dx=Math.cos(h)*j*.45,dy=Math.sin(h)*j*.45;
      const bow=Math.sin(j*.15)*.33;
      for(const side of [-1,1]){
        const offset=bow+side*(tank?.67:.17);
        const u=x+dx-Math.sin(h)*offset, v=y+dy+Math.cos(h)*offset;
        if(!tank&&((j+(side>0?1:0))%2)) continue;
        mark(g,u,v,h+side*.16,tank?.36:.25,tank?.42:.13,snow?0x61768c:0x473d35,tank?.24:.43);
        if(tank) mark(g,u,v,h+side*.16,.095,.42,snow?ivory:0xc8a97c,.6);
      }
    }
  };
  trail(446,694,-.59,83,true);
  trail(503,695,1.16,48,true);
  trail(463,682,.78,60,false);
  trail(509,716,-1.7,71,false);
  trail(458,711,-.76,66,false);
  trail(490,664,1.43,61,false);
  // Rideau Canal south of Plaza Bridge. The impounded canal and river are
  // separate water bodies. Two road crossings stay dry at all times.
  for (const [a, b] of [
    [737, 892],
    [902, 1000],
  ]) {
    for (const [w, c] of [
      [23, 0xb8ad97],
      [18, 0x676e67],
      [17, 0x397483],
      [13, 0x316478],
    ]) {
      path(612, a, 612, b, w, c);
    }
    for (let y = a + 0.5; y < b; y += 1.04)
      path(605 + Math.sin(y) * 0.81, y, 607.8 + ((y * 43) % 10), y, 0.087, 0x679598);
  }
  for (let i = 0; i < count; i++) {
    const y = gateY(i);
    path(x, y, x, y + length, 18, 0x8a905b);
    for (const a of [594.8, 605.2]) path(a, y, a, y + length, 4.1, 0xcabda4);
    path(x, y, x, y + length, width + 1.24, 0x656258);
    path(x, y, x, y + length, width, 0x266273);
  }
  // The lower approach passes below the road and fans out into the river.
  for (const [w, c] of [
    [width + 1.5, 0x938c73],
    [width, 0x336276],
  ]) {
    path(x, 505, x, 530, w, c);
    path(x, 497, 581, 474, w, c);
  }
  for (const side of [-1, 1]) path(x + side * 3, 505, x + side * 3, 530, 0.51, stone);
  for (const [a, b, u, v] of [
    [139, 612, 140, 724],
    [140, 724, 342, 724],
    [271, 631, 379, 631],
    [271, 631, 271, 724],
    [371, 627, 371, 724],
    [41, 628, 135, 628],
    [210, 686, 210, 724],
    [356, 620, 412, 594],
    [412, 594, 452, 594],
    [412, 594, 406, 587],
    [532, 609, 580, 609],
    [545, 609, 545, 642],
    [574, 637, 594, 648],
    [406, 587, 539, 564],
    [540, 565, 583, 593],
    [583, 593, 590, 593],
    [608, 557, 698, 557],
    [646, 508, 646, 644],
    [611, 564, 685, 634],
    [640, 640, 699, 606],
    [617, 609, 683, 537],
    [683, 537, 692, 516],
    [696, 510, 697, 716],
    [688, 589, 715, 589],
    [644, 622, 696, 622],
    [677, 461, 688, 474],
    [688, 474, 718, 474],
    [697, 388, 697, 499],
    [639, 465, 638, 495],
    [125, 250, 242, 252],
    [254, 245, 323, 257],
    [330, 257, 400, 233],
    [335, 260, 398, 239],
    [401, 239, 493, 218],
    [427, 163, 430, 224],
    [490, 163, 490, 217],
    [269, 160, 300, 186],
  ])
    path(a, b, u, v, 1.86);
  for (const [a, b, w, d] of [
    [581, 510, 6, 199],
    [610, 510, 4, 204],
    [245, 245, 51, 3],
    [709, 610, 177, 1],
  ])
    drawGroundPoly(g, a, b, w, d, 0x86915b);
  for (const a of [594, 606]) path(a, 506, a, 530, 4, sand);
  for (const a of [598, 602]) path(a, 730, a + 8, 739, 3, sand);
  riverApproach(g,t);
};

function winchGear(m: Masonry, tripped: boolean, angle: number) {
  const yellow = tripped ? 0x468864 : 0xffbf1c;
  m.box(-0.65, -0.62, 1.3, 1.24, 0, 0.09, 0x252f31);
  m.box(-0.57, -0.56, 1.14, 1.12, 0.1, 0.19, yellow);
  m.cylinder(0, 0, 0.29, 0.33, 0.36, 0x293339, 9);
  m.cylinder(0, 0, 0.65, 0.4, 0.18, yellow, 10);
  const a = angle * Math.PI * 1.5;
  m.face(
    0x212729,
    [-0.06, 0, 0.86],
    [0.06, 0, 0.86],
    [0.6 * Math.cos(a) + 0.06, 0.6 * Math.sin(a), 0.86],
    [0.6 * Math.cos(a) - 0.06, 0.6 * Math.sin(a), 0.86],
  );
  m.cylinder(0.6 * Math.cos(a), 0.6 * Math.sin(a), 0.86, 0.087, 0.28, yellow, 7);
  for (const k of [-1, 1]) {
    const y = k * 1.06;
    m.face(
      yellow,
      [-0.72, y, 0.055],
      [0, y - k * 0.36, 0.055],
      [0.72, y, 0.055],
      [0.72, y + k * 0.25, 0.055],
      [0, y - k * 0.11, 0.055],
      [-0.72, y + k * 0.25, 0.055],
    );
  }
}

function gates(m: Masonry, angle: number, z: number, top: number) {
  const a = 0.27 + angle * 1.245;
  for (const sign of [-1, 1]) {
    const x = (-sign * width) / 2,
      u = x + sign * Math.cos(a) * 2.52,
      v = Math.sin(a) * 2.52;
    const leaf = (b: number, e: number, c: number) => {
      m.face(c, [x, 0, b], [u, v, b], [u, v, e], [x, 0, e]);
      m.face(c, [x, 0, e], [u, v, e], [u, v + 0.13, e], [x, 0.13, e]);
    };
    leaf(z, top, 0x594736);
    for (let j = 0; j < 12; j++) {
      const x0 = x + ((u - x) * j) / 12,
        y0 = (v * j) / 12;
      m.face(
        j % 2 ? 0x74533b : 0x916c48,
        [x0, y0 + 0.01, z],
        [x0 + (u - x) * 0.076, y0 + v * 0.076 + 0.01, z],
        [x0 + (u - x) * 0.076, y0 + v * 0.076 + 0.01, top],
        [x0, y0 + 0.01, top],
      );
    }
    for (const level of [z + 0.09, top - 0.18, top + 0.29]) leaf(level, level + 0.07, 0x2f3637);
    for (const r of [0, 0.5, 1]) m.cylinder(x + (u - x) * r, v * r, top, 0.028, 0.34, slate, 5);
    m.cylinder(x, 0, z, 0.105, top - z + 0.27, 0x262e34, 7);
    m.cylinder(x, 0, top + 0.27, 0.12, 0.15, ivory, 7);
  }
}

function chamber(g: Graphics, locks: OttawaLocks, i: number) {
  const c = locks.chambers[i],
    y = c.y;
  const sill = lockLevel(i - 1),
    z = sill + c.head,
    time = locks.time,
    h = lockLevel(i);
  const m = new Masonry(g, x, y, 0);
  const a = -width / 2,
    b = width / 2;
  m.face(0x234f59, [a, 0, sill - 0.29], [a, length, sill - 0.29], [a, length, h + 0.16], [a, 0, h + 0.16]);
  for (let j = 0; j < length; j += 1.25) {
    m.face(
      j % 2 ? 0x877e66 : 0x978d77,
      [a, j, sill - 0.1],
      [a, j + 1.23, sill - 0.1],
      [a, j + 1.23, h + 0.1],
      [a, j, h + 0.1],
    );
  }
  for (const edge of [a - 0.4, b]) m.box(edge, 0, 0.4, length, sill - 0.08, h - sill + 0.22, 0xc5bba4);
  for (const edge of [a - 0.4, b]) {
    for (let j = 0; j < length - 0.15; j += 1.18) {
      m.box(edge, j, 0.4, Math.min(length - j, 1.15), h + 0.14, 0.04, j % 2 ? 0xd5c8ad : 0xb3a78c);
    }
  }
  // Recessed sluice channel and wet masonry exposed as the pool falls.
  for (let j = 0; j < length - 0.39; j += 0.83) {
    for (let k = 0; k < 4; k++) {
      const base = sill + 0.371 * k;
      m.face(
        (Math.floor(j) + k) % 2 ? 0x847f6f : 0x736e5e,
        [a, j, base],
        [a, j + 0.79, base],
        [a, j + 0.79, base + 0.33],
        [a, j, base + 0.33],
      );
    }
  }
  m.face(0x225564, [a, 0, z], [b, 0, z], [b, length, z], [a, length, z]);
  m.face(0x38828b, [a + 0.28, 0, z], [b - 0.32, 0, z], [b - 0.32, length, z], [a + 0.28, length, z]);
  m.face(0x306f7c, [a + 1.21, 0, z], [b - 0.32, 0, z], [b - 0.32, length, z], [a + 1.21, length, z]);
  for (let j = 0; j < 49; j++) {
    const x0 = a + 0.16 + ((j * 2.873 + i * 0.276) % 3.6),
      v = (j * 1.691 + 24.95 * 40 - ((time * (0.22 + c.flow * 3)) % length)) % length;
    const l = 0.32 + 0.24 * (1 + Math.sin(time * 2 + j));
    m.face(
      j % 6 ? 0x529198 : 0x91b9b6,
      [x0, v, z + 0.014],
      [x0 + l, v, z + 0.014],
      [x0 + l - 0.1, v + 0.066, z + 0.014],
      [x0 - 0.05, v + 0.066, z + 0.014],
    );
  }
  for (let j = 1; j < length; j += 3) {
    for (const u of [a - 0.19, b + 0.19]) {
      m.cylinder(u, j, h + 0.14, 0.09, 0.17, 0x31343a, 6);
      m.cylinder(u, j, h + 0.31, 0.12, 0.06, ivory, 6);
    }
  }
  if (i === 7) gates(new Masonry(g, x, y + length, 0), 0, sill - 0.1, h + 0.27);
}

// Individual leaves, bubbles and winches have their own sort depth. A dozer
// on the towpath can pass behind the near rail without disappearing in a pool.
function operatingPieces(t: Town, items: DecorPiece[]) {
  const locks = t.ottawaLocks!;
  for (const c of locks.chambers) {
    const y = c.y,
      i = c.i,
      sill = lockLevel(i - 1),
      h = lockLevel(i);
    items.push({
      x: left - 1,
      y,
      w: width + 2,
      d: length + 2,
      h: h + 2,
      cmd: { depth: depthKey(left - 3, y - 2), run: (g) => chamber(g, locks, i) },
    });
    items.push({
      x: winch - 1,
      y: y - 1.4,
      w: 2,
      d: 3,
      h: sill + 2,
      cmd: {
        depth: depthKey(winch, y),
        run: (g) => winchGear(new Masonry(g, winch, y, zAt(t, winch, y)), c.tripped, c.angle),
      },
    });
    items.push({
      x: left - 1,
      y: y - 5,
      w: width + 2,
      d: 9,
      h: h + 4,
      cmd: {
        depth: depthKey(x, y + 0.2),
        run: (g) => {
          const m = new Masonry(g, x, y, 0);
          gates(m, c.angle, sill - 0.3, h + 0.29);
          const strength = Math.max(c.flow * 0.78, c.spray * 0.8, i === 0 ? locks.pulse : 0);
          if (strength <= 0.002) return;
          const receiver = i === 0 ? sill : sill - LOCKS.rise + locks.chambers[i - 1].head;
          for (let k = 0; k < 36; k++) {
            const u = (locks.time * 1.55 + k * 0.347) % 1,
              dir = k % 2 ? 1 : -1,
              px = dir * (0.42 + ((k * 2.31) % 1.59));
            const reach = (0.42 + 2.86 * u) * strength,
              v = receiver + (1 - u) * 0.78 + Math.sin(u * Math.PI) * strength * (0.74 + (k % 5) * 0.29);
            const r = (0.042 + 0.08 * u) * strength;
            m.face(
              k % 4 ? 0xe3f4ed : 0x93e2eb,
              [px - r, -reach, v],
              [px, -reach, v + r * 1.69],
              [px + r, -reach, v],
              [px, -reach + 0.05, v - r * 0.91],
            );
            const a = receiver + 0.052,
              j = reach * 1.6;
            m.face(
              k % 3 ? 0xc3ece8 : 0x90cecd,
              [px, -j, a],
              [px + 4 * r, -j - 0.08, a],
              [px + 3 * r, -j + 0.14, a],
              [px, -j + 0.13, a],
            );
          }
        },
      },
    });
  }
}

export function waterfront(t: Town) {
  const pieces: DecorPiece[] = [];
  const add = (
    x: number,
    y: number,
    w: number,
    d: number,
    h: number,
    paint: (m: Masonry) => void,
    level = zAt(t, x + w / 2, y + d / 2),
    sort = x + y + (w + d) * 0.5,
  ) => {
    const cmd = {
      key: 'ottawa-site:' + pieces.length,
      version: t.seed,
      retain: true,
      depth: depthKey(sort, 0),
      run: (g: Graphics) => paint(new Masonry(g, x, y, level)),
    };
    pieces.push({ x, y, w, d, h: h + level, cmd });
  };
  const rng = new Rng(6094817);
  // Mature maples frame the escarpment and the paths at Jacques-Cartier Park.
  function grove(x: number, y: number, w: number, d: number, n: number) {
    for (let i = 0; i < n; i++) {
      const a = x + rng.range(0, w),
        b = y + rng.range(0, d),
        h = rng.range(3.8, 8.4),
        r = h * 0.33;
      if (surfaceAt(t.surface, a, b) === 'water' || (a > 537 && a < 612 && b > 478 && b < 531)) continue;
      const color = t.frozen
        ? 0xb5c7c6
        : t.season === 'autumn'
          ? i % 2
            ? 0xb96535
            : 0xb89a3e
          : [0x4f7144, 0x78944e, 0x486a36, 0x5d7c49][i % 4];
      add(a - r, b - r, r * 2, r * 2, h, (m) => {
        civicTree(m, r, h, color, !!t.frozen);
      });
    }
  }
  grove(586, 547, 3, 49, 22);
  grove(586, 648, 3, 58, 18);
  grove(611, 540, 4, 89, 24);
  grove(469, 531, 56, 20, 24);
  grove(65, 586, 284, 16, 98);
  grove(322, 563, 126, 28, 65);
  grove(433, 555, 108, 15, 41);
  grove(268, 601, 106, 24, 52);
  grove(239, 698, 122, 12, 40);
  grove(362, 632, 18, 80, 45);
  grove(523, 542, 53, 72, 87);
  grove(608, 513, 57, 106, 78);
  grove(685, 517, 16, 155, 28);
  grove(422, 4, 104, 136, 72);
  grove(390, 169, 107, 59, 43);
  grove(219, 260, 97, 21, 22);
  grove(58, 265, 121, 34, 31);
  grove(737, 152, 65, 83, 54);
  grove(631, 925, 70, 67, 36);
  cliffWalk(add,t.frozen);
  // Alexandra Bridge. The two parallel trusses leave the road surface free.
  for (const at of [40, 550]) {
    const steel = at === 550 ? 0x455963 : 0x8b938f;
    const start = at === 550 ? 196 : 305,
      run = at === 550 ? 281.5 : 295;
    const n = at === 550 ? 36 : 24,
      s = run / n;
    for (let i = 0; i < n; i++)
      for (const side of [-1, 1]) {
        const a = at + side * (at === 550 ? 4.55 : 5),
          y = start + i * s;
        const top = (i: number) => (at === 550 ? 4.8 + Math.abs(Math.cos(((i - 10) * Math.PI) / 16)) * 7.6 : 1.04);
        add(a - 0.13, y, 0.26, s, 14, (m) => {
          const rail = (u: number, z: number, v: number, b: number, r: number, c: number) => {
            m.face(c, [0, u, z - r], [0, v, b - r], [0, v, b + r], [0, u, z + r]);
            m.face(c, [0, u, z + r], [0, v, b + r], [0.24, v, b + r], [0.24, u, z + r]);
          };
          if (i % 4 === 0) {
            m.box(-0.82, -0.46, 1.91, 1.4, 0, 0.32, 0xc0bdad);
            m.box(-0.52, -0.32, 1.32, 1.14, 0.32, 0.54, 0x797e74);
          }
          rail(0, 0.42, s, 0.42, 0.27, steel);
          rail(0, top(i), s, top(i + 1), 0.18, steel);
          m.box(0, 0, 0.23, 0.29, 0, top(i) + 0.16, steel);
          if (at === 550) {
            rail(0, i % 2 ? top(i) : 0.5, s, i % 2 ? 0.5 : top(i + 1), 0.24, steel);
            rail(0, i % 2 ? 0.5 : top(i), s, i % 2 ? top(i + 1) : 0.5, 0.114, 0x435756);
            if (side < 0) {
              m.box(0, 0, 9.2, 0.29, top(i), 0.32, 0x667a82);
              const p = top(i),
                q = top(i + 1);
              m.face(steel, [0, 0, p], [0.29, 0, p], [9.2, s, q], [8.91, s, q]);
              m.face(steel, [9.2, 0, p], [8.91, 0, p], [0, s, q], [0.29, s, q]);
            }
          }
          if (i % 2 === 0) {
            m.box(-0.05, 0.04, 0.12, 0.13, 0.77, 2.33, slate);
            m.box(-0.18, -0.13, 0.36, 0.4, 3, 0.4, ivory);
          }
        });
      }
  }
  // Keep the open middle playable and the lamp standards outside the
  // vehicle and trap lanes. The banners follow the ceremonial axis.
  for(const y of [669,717]) for(const x of [440,455,470,503,518,532]){
    standard(add,x,y,true,y===717||x%2===0);
    if(y===669) seat(add,x-2.56,y-.36,t.frozen);
  }
  for(const y of [681,701]) for(const x of [443,529]){
    add(x-1.37,y-1.37,2.74,2.74,4.6,m=>{
      civicTree(m,1.37,4.6,0x396754,t.frozen,true);
    });
  }
  for(const x of [453,468,500,515]){
    bed(add,x,653.8,7.2,t.frozen);
    seat(add,x+2.6,654.83,t.frozen);
    standard(add,x-.47,652,true,true);
  }
  for(const x of [478.6,494.8]) standard(add,x,716,true,true);
  // Centennial Flame, with the thirteen plaques and a shallow fountain.
  add(484.45, 713.75, 4.5, 4.5, 2, (m) => {
    m.cylinder(2.25, 2.25, 0, 2.22, 0.33, 0xaa8670, 13);
    m.cylinder(2.25, 2.25, 0.33, 1.86, 0.01, 0x528795, 13);
    for (let i = 0; i < 13; i++)
      m.cylinder(
        2.25 + 2.04 * Math.cos((i * 2 * Math.PI) / 13),
        2.25 + 2.04 * Math.sin((i * 2 * Math.PI) / 13),
        0.33,
        0.13,
        0.04,
        0xcbad63,
        6,
      );
  });
  // Maman, the bronze spider outside the National Gallery.
  add(690, 467, 6, 6, 5.1, (m) => {
    for (let j = 0; j < 8; j++) {
      const x = Math.cos((j * Math.PI) / 4),
        y = Math.sin((j * Math.PI) / 4);
      const a = 3 + 1.84 * x,
        b = 3 + 1.84 * y;
      m.face(0x363532, [3, 3, 3.35], [a, b, 4.7], [a + 0.13, b, 4.62], [3, 3, 3.18]);
      m.face(0x363532, [a, b, 4.7], [3 + x * 2.98, 3 + y * 2.89, 0], [a + 0.19, b, 4.64]);
    }
    m.turn(
      3,
      3,
      2.6,
      [
        [0, 0.1],
        [0.45, 0.62],
        [1.14, 0.37],
        [1.3, 0.08],
      ],
      0x443a32,
      9,
    );
  });
  // Railings flanking Plaza Bridge and the lower approach. The west towpath
  // is continuous so a stock blade can reach all eight winches in one pass.
  for (const [x, y, n] of [
    [597, 497, 5],
    [597, 505, 5],
    [596, 729, 12],
    [596, 737, 12],
    [600, 893, 13],
    [600, 901, 13],
  ]) {
    add(x, y, n * 2, 0.48, 1.1, (m) => {
      m.box(0, 0, n * 2, 0.45, 0, 0.21, 0x9d9485);
      m.box(0, 0.1, n * 2, 0.12, 0.66, 0.07, 0x333939);
      for (let i = 0; i < n; i++) {
        m.box(i * 2, 0.06, 0.12, 0.15, 0.15, 0.52, 0x444a44);
        for (let k = 1; k < 7; k++) m.box(i * 2 + k * 0.29, 0.12, 0.036, 0.052, 0.15, 0.49, 0x515146);
      }
    });
  }
  // Interpretive boards along the flight.
  for (let i = 0; i < 8; i++) {
    const y = gateY(i);
    add(602.95, y + 0.82, 1.9, 1.1, 1.6, (m) => {
      m.box(0.08, 0.22, 0.08, 0.09, 0, 1.27, slate);
      m.box(1.73, 0.22, 0.08, 0.09, 0, 1.27, slate);
      m.box(0, 0.18, 1.88, 0.15, 0.6, 0.92, 0x154834);
      const p = m.panel(0, 0.33, 0.6, 1.88);
      p.label('RIDEAU', 0.54, 0.27, ivory, 0.06);
      for (let n = 0; n <= i; n++) p.rect(0.12 + n * 0.216, 0.19, 0.134, 0.24, stone);
    });
  }
  // ByWard fruit and flower stands, separated from the York Street work lane.
  for (const x of [800, 824])
    for (let j = 0; j < 12; j++) {
      const c = [0x9c3132, 0xe7d8b2, 0x237262][j % 3];
      add(x, 624 + j * 4.1, 2.1, 2.85, 1.83, (m) => {
        m.box(0.09, 0.13, 1.8, 2.6, 0, 0.48, 0x997549);
        for (let k = 0; k < 4; k++)
          m.box(1.32, 0.2 + k * 0.61, 0.54, 0.55, 0.48, 0.12, [0xc74c25, 0xe8bf55, 0x829a3c, 0xcf8142][k]);
        m.box(0.09, 0.15, 0.07, 0.06, 0.46, 1, slate);
        m.box(0.09, 2.61, 0.07, 0.06, 0.46, 1, slate);
        m.turn(
          1.05,
          1.43,
          1.39,
          [
            [0, 1.3],
            [0.48, 0.17],
          ],
          c,
          8,
          1.18,
        );
      });
    }
  t.placeGround = ground;
  t.placeDecor = (town, dozer, time) => {
    const out = pieces.slice();
    operatingPieces(town, out);
    out.push({
      x: 486,
      y: 715,
      w: 2,
      d: 2,
      h: 15,
      cmd: {
        depth: depthKey(487, 717),
        run: (g) => {
          const m = new Masonry(g, 486.7, 716, zAt(town, 486.7, 716));
          for (let i = 0; i < 5; i++)
            m.turn(
              0.19 * Math.cos(3.1 * i),
              0.16 * Math.sin(3 * i),
              0.35,
              [
                [0, 0.14],
                [0.21, 0.102],
                [0.49 + 0.19 * Math.sin(time * 7 + i), 0],
              ],
              i % 2 ? 0xff802b : 0xffcc38,
              5,
            );
        },
      },
    });
    if (town.ottawaLocks?.contains(dozer.x, dozer.y))
      out.push({
        x: dozer.x - 1,
        y: dozer.y - 1,
        w: 2,
        d: 2,
        h: 15,
        cmd: {
          depth: depthKey(dozer.x, dozer.y) - 1,
          run: (g) => {
            const m = new Masonry(g, dozer.x, dozer.y, zAt(town, dozer.x, dozer.y) + 0.04);
            for (const s of [-1, 1])
              m.face(0xe3efef, [s * 0.5, -0.6, 0], [s * 0.81, -0.6, 0], [s, 0.8, 0], [s * 1.2, 1.37, 0]);
          },
        },
      });
    return out;
  };
}
