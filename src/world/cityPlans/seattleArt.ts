import { FLOOR_Z } from '../../game/constants';
import { wallPen } from '../../render/boulevards';
import { flatRoofDecks } from '../../render/buildingSurfaces';
import { drawIsoBox, drawGroundPoly, drawOrientedGround, drawWorldPoly } from '../../render/drawIso';
import { shade } from '../../render/palette';
import type { Building } from '../../structure/types';
import type { Town } from '../town';

const cream = 0xffefcb, ink = 0x182b35;
const names: Record<string, string> = {
  box: 'SAFECO PLAZA', court: 'COURTHOUSE', county: 'KING COUNTY', office: 'DAY ONE',
  store: 'COFFEE', tee: 'RAINIER', bow: 'PARK', mid: 'PARK', stern: 'PARK',
};

const facade: NonNullable<Building['placeWall']> = (g, b, span, alpha, detail) => {
  const p = wallPen(g,b,span,alpha), south = span.dir === 'south', f = span.floor;
  const sign = south ? p : p.plane((u,v,out) => p.point(p.w-u,v,out), p.w);
  const id = b.archetypeId.slice(4), step = b.cellSize;
  const full = p.w >= (south ? b.w : b.d)*step-.01;
  const lit = (c: number) => south ? shade(c,.78) : c;
  if (id === 'signal' || id === 'barrier') {
    const signal = id === 'signal';
    p.rect(0,0,p.w,FLOOR_Z,lit(signal ? 0x495655 : 0xf37223));
    for (let u=0; u+.57<p.w; u+=.57) {
      p.poly([[u,.18],[u+.27,.18],[u+.55,.8],[u+.28,.8]],signal ? 0xfdb72b : cream);
    }
    if (!full) return;
    sign.rect(0,1,p.w,1.25,signal ? 0x136055 : ink);
    sign.label(signal ? 'MERCER' : 'DETOUR',1.29,.6,cream,.09);
    return;
  }
  const garage = ['bow','mid','stern'].includes(id);
  const stone = id === 'court' || id === 'county';
  const color = stone ? 0xd2c7af : garage ? 0xaba28f : id === 'store' ? 0xa04d32 : id === 'box' ? 0x273338 : 0x91a6ac;
  p.rect(0,0,p.w,FLOOR_Z,lit(color));
  for (let u=0; u+step<=p.w+.01; u+=step) {
    if (id === 'county') {
      p.poly([[u,.53],[u+.56,.1],[u+step,.53],[u+step,1.8],[u+.56,2.2],[u,1.8]],lit(0x968873));
      p.poly([[u+.13,.65],[u+.56,.34],[u+1,.65],[u+1,1.65],[u+.56,1.94],[u+.13,1.65]],lit(0x344247));
    } else if (garage) {
      p.rect(u+.1,.49,step-.1,1.54,ink);
      p.rect(u,.62,step,.08,cream);
      p.poly([[u,.89],[u+step,1.36],[u+step,1.6],[u,1.13]],lit(0x746d63));
    } else {
      const gap = stone ? .23 : id === 'box' ? .055 : .09;
      const pane = id === 'sphere' ? 0x176560 : id === 'box' ? 0x415760 : id === 'office' ? 0x4387a4 : 0x465358;
      p.rect(u+gap,.16,step-2*gap,1.89,lit(pane));
      if (detail) p.rect(u+gap,1.82,step-2*gap,.09,lit(0xaacbcc));
      if (id === 'court') p.box(u,0,0,.25,.24,FLOOR_Z,cream);
    }
  }
  if (!f && full && names[id]) {
    sign.rect(0,1.24,p.w,.92,ink,.29);
    sign.label(names[id],1.44,.52,cream,.31);
  }
};

// Stagger triangular glazing courses and overlap the eaves. The shell
// belongs to one roof only and goes with it when that foundation breaks.
function glasshouse(b: Building): NonNullable<Building['placeRoof']> {
  return (g,deck,alpha) => {
    if (b.roofs.some(r => r.state !== 'intact')) return;
    if (flatRoofDecks(b).decks.reduce((a,d) => a.x1+a.y1 > d.x1+d.y1 ? a : d) !== deck) return;
    const radius = b.x === 120.5 ? 3.55 : 2.83;
    const point = (i: number, j: number) => {
      const a = (i+(j%2)*.5)*Math.PI/10, v = j*Math.PI/12;
      return {x:b.x+2*b.cellSize+radius*Math.cos(v)*Math.cos(a),
        y:b.y+2*b.cellSize+radius*Math.cos(v)*Math.sin(a), z:deck.z+.14+radius*1.26*Math.sin(v)};
    };
    for (let j=0; j<6; j++) for (let i=0; i<20; i++) {
      const a=point(i,j), c=point(i+1,j), d=point(i,j+1), e=point(i+1,j+1);
      const light = .89+.21*Math.cos(i*.314)+j*.052;
      for (const triangle of j%2 ? [[a,c,e],[a,e,d]] : [[a,c,d],[c,e,d]]) {
        drawWorldPoly(g,triangle,0xd2ede3,alpha);
        const inset = triangle.map((v,k) => {
          const l=triangle[(k+1)%3], r=triangle[(k+2)%3];
          return {x:v.x*.94+.03*(l.x+r.x),y:v.y*.94+.03*(l.y+r.y),z:v.z*.94+.03*(l.z+r.z)};
        });
        drawWorldPoly(g,inset,shade([0x498e88,0x48756f,0x69afb1,0x306f6b][(i+j*3)%4],light),alpha);
      }
    }
  };
}

export function dress(town: Town) {
  for (const b of town.buildings) {
    // Surviving shop bays carry the jokes, so taking out a bay also
    // removes its flowers, gum or departures board.
    if (['market-hillclimb','public-market-arcade','colman-ferry-terminal'].includes(b.archetypeId)) {
      const original = b.placeWall!;
      b.placeWall = (g,building,span,alpha,detail) => {
        original(g,building,span,alpha,detail);
        if (span.floor || !detail) return;
        const p = wallPen(g,building,span,alpha);
        if (building.archetypeId === 'market-hillclimb' && span.dir === 'east') {
          for (let i=0; i<Math.floor(p.w*24); i++) {
            const u = .06+(i*.314)%(p.w-.15), v = .22+(i*.283)%1.43;
            p.rect(u,v,.093,.08,[0xf67784,0xbc405d,0x90c9aa,0xffc04e][i%4],.19);
          }
        }
        if (span.dir !== 'south') return;
        if (building.archetypeId === 'public-market-arcade') {
          for (let i=0; i+.9<p.w; i+=2*building.cellSize) {
            for (let j=0; j<6; j++) {
              p.rect(i+.11+j*.14,.75,.045,.42,0x367444,.42);
              p.rect(i+.05+j*.14,1.07+(j%3)*.075,.16,.19,[0xfdc344,0xff8293,0xd33a45][j%3],.44);
            }
          }
        } else if (building.archetypeId === 'colman-ferry-terminal' && p.w>9) {
          p.rect(0,1.1,p.w,1,ink,.2);
          p.label('NEXT FERRY CANCELLED',1.3,.58,0xffad48,.24);
        }
      };
    }
    if (!b.archetypeId.startsWith('sea-')) continue;
    b.trimStoreys = true;
    b.placeWall = facade;
    if (b.archetypeId === 'sea-sphere') {
      b.placeRoof = glasshouse(b);
      b.placeRoofHeight = 4.7;
    }
    if (b.archetypeId === 'sea-signal') {
      b.placeRoofHeight = 3.4;
      b.placeRoof = (g,deck,alpha) => {
        if (b.roofs.some(r => r.state !== 'intact') || deck.gx0 || deck.gy0) return;
        const box = (u: number,v: number,z: number,w: number,d: number,h: number,c: number) =>
          drawIsoBox(g,b.x+u,b.y+v,w,d,deck.z+z,h,c,shade(c,.78),c,alpha);
        box(.25,2.6,0,.2,.2,3,0x656765);
        box(.25,2.6,2.8,3.6,.2,.2,0x999b8e);
        for (const x of [1,2.9]) {
          box(x,2.6,1.16,.74,.42,1.64,0x1d2928);
          [0xff3724,0x9b7038,0x30584d].forEach((c,i) => box(x+.17,3.04,2.3-i*.5,.4,.09,.39,c));
        }
      };
    }
  }
  const coast = town.placeGround!;
  town.placeGround = (g,t) => {
    coast(g,t);
    drawGroundPoly(g,114,93,18,8,0xaea799);
    for (let i=0;i<9;i++) drawGroundPoly(g,114+i*2,93,.055,8,0x8b8377);
    for (const x of [114,120,126,141,147,153]) {
      drawGroundPoly(g,x-.32,6.7,4.1,4,0x787b76);
      for (let j=0;j<5;j++) drawOrientedGround(g,x+j*.73,11,.55,.74,.13,0xffcd58);
    }
    for (let i=0;i<10;i++) drawOrientedGround(g,62+i,185-i*.66,-.58,1.1,.17,cream);
  };
}
