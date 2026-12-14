import { FLOOR_Z } from '../../game/constants';
import { drawFaceWindow, drawGroundPoly, drawIsoBox, drawWorldPoly } from '../../render/drawIso';
import { shade } from '../../render/palette';
import type { Building } from '../../structure/types';
import type { Town } from '../town';

const PAINT = [0xc73432, 0x008777, 0xf1aa2d, 0x1464a4, 0xda5c28, 0x7b4482, 0x51a8b6, 0x8c253d, 0x699747];
const TRIM = 0xfff2d6, SASH = 0x173548, SLATE = 0x36434e;
const colour = (b: Building, n: number) => PAINT[((Math.floor(b.y * 5 + b.x * 2) + n) % PAINT.length + PAINT.length) % PAINT.length];

// All verticals are run-local. A breached jamb takes its own sash with it.
// Independent steps belong to their doorway, not the permanent sidewalk.
type Wall = NonNullable<Building['placeWall']>;
type Front = 'row' | 'shop' | 'dock';

export function paintedFrontage(kind: Front): Wall {
  return (...args) => face(kind, ...args);
}

const walls: Wall = (...args) => face(undefined, ...args);

function face(kind: Front | undefined, ...[g, b, s, alpha, detail]: Parameters<Wall>) {
  const id = b.archetypeId;
  const south = s.dir === 'south', cs = b.cellSize;
  const tower = id === 'cabot-tower', house = id === 'nl-government-house';
  const row = kind ? kind === 'row' : id === 'southcott-row' || id === 'gower-terrace';
  const dock = kind ? kind === 'dock' : b.y > 60 && b.x < 94;
  if (!house && !tower && (south ? s.gy0 !== b.d-1 : s.gx0 !== b.w-1)) return;
  const z = s.floor * FLOOR_Z;
  const first = south ? s.gx0 : s.gy0, last = south ? s.gx1 : s.gy1;
  const x = b.x + cs * (s.gx0 + +!south), y = b.y + cs * (s.gy0 + +south);
  const length = cs * (last-first+1);
  const rect = (u: number, v: number, w: number, h: number, paint: number, off=0, opacity=1) =>
    drawFaceWindow(g,x+(south?0:off),y+(south?off:0),x+(south?length:off),y+(south?off:length),
      z,z+FLOOR_Z,u/length,(u+w)/length,v,v+h,paint,alpha*opacity);
  const box = (u: number, w: number, depth: number, base: number, h: number, top: number, face: number) =>
    drawIsoBox(g,x+(south?u:0),y+(south?0:u),south?w:depth,south?depth:w,
      z+base,h,top,face,shade(face,.78),alpha);
  const sash = (u: number, w: number, offset: number, lit: boolean, door: boolean) => {
    const v = door ? .13 : .25, h = door ? .69 : .54;
    rect(u,v,w,h,TRIM,offset);
    rect(u+.065,v+.04,w-.13,h-.08,SASH,offset);
    rect(u+.11,v+.07,w-.22,h-.14,lit ? 0xf3b44f : 0x4c6a7b,offset);
    rect(u+.07,v+h*.48,w-.14,.032,TRIM,offset);
    if (detail || door) {
      rect(u+.12,v+h-.13,w-.24,.06,lit ? 0xffdea0 : 0x91b7c0,offset);
      rect(u+w*.5-.018,v+.06,.036,h-.12,TRIM,offset);
    }
    if (door) {
      rect(u+.065,v+.02,w-.13,.39,0x153846,offset);
      rect(u+w-.19,v+.31,.083,.04,0xf9bc53,offset);
    }
  };

  for (let i=first; i<=last; i++) {
    const u = (i-first)*cs, lit = (i+Math.floor(b.x)+s.floor*4)%7 === 0;
    if (house || tower) {
      const warm = (i+s.floor)%2;
      const stone = south ? (warm ? 0x9a5745 : 0x96513f) : 0x713d32;
      rect(u,0,cs,1,stone);
      if (detail) for (let j=0; j<6; j++) {
        rect(u,j/6,cs,.012,0xe7bd91,0,.38);
        rect(u+(j%2 ? .2 : .7),j/6,.02,.16,0xe7bd91,0,.45);
      }
      const door = south && !s.floor && i === (house ? 7 : 1);
      if (door || (house ? i%2 : (s.floor === 2 || i%3 === 1))) {
        sash(u+.21,cs-.42,0,lit,door);
        box(u+.15,cs-.3,.12,1.86,.12,TRIM,0xe1bf9a);
        if (door) {
          for (let k=0; k<3; k++) box(u-.1,cs+.2,.95-k*.23,k*.12,.12,0xd6b999,0x79685a);
          for (const dx of [.02,cs-.16]) box(u+dx,.14,.48,.36,1.73,TRIM,0xe4c6a7);
          box(u-.12,cs+.24,.59,2.07,.19,TRIM,0xd5b798);
        }
      }
      if (i === first || i === last) {
        const end = i === first;
        for (let j=0; j<6; j++) {
          const width = (j%2 ? .19 : .33);
          box(u+(end ? 0 : cs-width),width,tower ? .23 : .1,j*FLOOR_Z/6,.36,0xe6d0ab,tower?0xb88962:0xe3ccaa);
        }
      }
      box(u,cs,.14,2.21,.14,TRIM,0xb99575);
      continue;
    }
    if (dock) {
      rect(u,0,cs,1,south ? 0xa54830 : 0x723d32);
      if (detail) for (let t=0;t<7;t++) rect(u+t*cs/7,0,.028,1,0x512d28,0,.5);
      if (south && !s.floor && i > 0 && i < b.w-1) {
        rect(u,.03,cs,.76,0x283844);
        for (let j=0; j<6; j++) rect(u+.03,.075+j*.11,cs-.06,.087,0x58747c);
        box(u,cs,.3,1.9,.12,0xbebeb3,SLATE);
      } else {
        rect(u+.1,.46,cs-.2,.29,TRIM);
        rect(u+.16,.49,cs-.32,.23,0x304f5a);
      }
      box(u,cs,.13,2.19,.13,0xe1d9bc,0x724238);
      continue;
    }

    // The bowed bays project past the narrow clapboard lots. On Water
    // Street the same painted joinery frames broader ground-floor shops.
    const unit = row ? (south ? Math.floor(i/3) : Math.floor((b.w-1)/3)) : 0;
    const paint = colour(b,unit);
    const facing = south ? paint : shade(paint,.76);
    const door = south && !s.floor && i%3 === 0;
    const bow = row && south && !door && i%3 !== 0 && (!s.floor || unit%2 === 0);
    const shop = !s.floor && south && (kind ? kind === 'shop' : b.y > 40 && b.x < 94);
    rect(u,0,cs,1,facing);
    if (detail) for (let j=1; j<10; j++) rect(u,.1*j,cs,.014,0x18151c,0,.22);
    if (!s.floor) rect(u,0,cs,.11,0x493b39);
    if (shop && !door) {
      sash(u+.025,cs-.05,0,lit,false);
      box(u,cs,.57,1.88,.16,TRIM,shade(paint,.62));
    } else if (door) {
      sash(u+.13,cs-.26,0,false,true);
      for (let k=0; k<3; k++) box(u+.03,cs-.06,.83-k*.2,k*.11,.11,0xb7a691,0x5f524c);
      box(u+.01,cs-.02,.26,1.93,.14,TRIM,0xd9ccac);
      for (const a of [.06,cs-.12]) box(u+a,.06,.42,.31,.62,TRIM,0x20303b);
    } else if (bow) {
      const end = i%3 === 2;
      const start = u+(end?0:.13), w=cs-.13;
      box(start,w,.43,0,FLOOR_Z,TRIM,facing);
      sash(start+.11,w-.22,.43,lit,false);
      if (end) {
        drawFaceWindow(g,x+start+w,y,x+start+w,y+.43,z,z+FLOOR_Z,.08,.92,.24,.8,TRIM,alpha);
        drawFaceWindow(g,x+start+w,y,x+start+w,y+.43,z,z+FLOOR_Z,.18,.82,.3,.75,SASH,alpha);
      }
      box(start,w,.5,1.97,.15,TRIM,0xd1c3a8);
      box(start,w,.47,.44,.09,TRIM,0xe3d9c0);
    } else if (south || i%2) sash(u+.2,cs-.4,0,lit,false);
    if (south && i%3 === 0) rect(u,0,.082,1,TRIM);
    if (s.floor === b.floors-1) {
      box(u,cs,.22,2.17,.16,TRIM,0xe1ceb0);
      if (detail) for (const offset of [.07,.72]) box(u+offset,.085,.16,2,.19,TRIM,TRIM);
    }
  }
}

// The original flat roof and rear equipment stay physically active.
// Fold a steep slate skirt only over intact, unoccupied front panels.
function skyline(b: Building): NonNullable<Building['placeRoof']> {
  return (g, d, alpha, snow) => {
    const cs = b.cellSize;
    const stone = snow ? 0xf1f0e9 : 0xc79f7e;
    const slate = snow ? 0xc8d5da : SLATE;
    const box = (x: number, y: number, w: number, depth: number, z: number, h: number, top: number, face: number) =>
      drawIsoBox(g,x,y,w,depth,d.z+z,h,top,face,shade(face,.78),alpha);

    if (b.archetypeId === 'cabot-tower') {
      // Crenels follow surviving exterior edges on both levels.
      for (const side of ['south','north','east','west'] as const) {
        const along = side === 'south' || side === 'north';
        for (const edge of d.edges[side]) if (edge.kind === 'parapet') {
          for (let i=edge.a; i<=edge.b; i++) {
            const x = along ? b.x+i*cs : side === 'east' ? d.x1-.29 : d.x0;
            const y = !along ? b.y+i*cs : side === 'south' ? d.y1-.29 : d.y0;
            box(x,y,along?cs:.3,along?.3:cs,0,.46,stone,0x91503e);
            box(x,y,along?.63:.3,along?.3:.63,.46,.43,stone,0x7b4532);
          }
        }
      }
      if (d.floor !== 2 || d.gx0 > 4 || d.gx1 < 4 || d.gy0 > 4 || d.gy1 < 4) return;
      const x=b.x+4.5*cs, y=b.y+4.5*cs;
      const pt=(i:number,r:number,z:number) => ({
        x:x+r*Math.cos(Math.PI*(i+.5)/4), y:y+r*Math.sin(Math.PI*(i+.5)/4), z:d.z+z,
      });
      for (let i=0; i<8; i++) {
        drawWorldPoly(g,[pt(i,1.64,.8),pt(i+1,1.64,.8),pt(i+1,1.64,1.42),pt(i,1.64,1.42)],
          i<2 ? 0x945039 : 0x6f382c,alpha);
        drawWorldPoly(g,[pt(i,1.64,1.42),pt(i+1,1.64,1.42),pt(0,0,1.42)],stone,alpha);
      }
      box(x,y,.08,.08,1.42,2.22,TRIM,TRIM);
      box(x+.075,y,.92,.05,3.02,.56,0xe58559,0xbc3332);
      box(x+.32,y,.39,.06,3.02,.56,TRIM,TRIM);
      return;
    }

    if (d.floor !== b.floors-1) return;
    if (b.archetypeId === 'nl-government-house') {
      for (const gx of [1,4,10,13]) {
        if (gx<d.gx0 || gx>d.gx1 || d.gy0>3 || d.gy1<3) continue;
        const x=b.x+gx*cs, y=b.y+3*cs, h=gx===1||gx===13 ? 1.4 : 2.1;
        box(x,y,.79,.58,0,h,stone,0x864634);
        box(x-.07,y-.07,.93,.72,h,.17,stone,0xb37c5c);
        for (const off of [.08,.47]) box(x+off,y+.14,.23,.23,h+.17,.32,0x402a23,0x643f33);
      }
      if (d.gy1===5 && d.gx1>d.gx0) {
        const l=d.x0,r=d.x1,y=d.y1,z=d.z;
        drawWorldPoly(g,[{x:l,y,z},{x:r,y,z},{x:r-.65,y:y-.96,z:z+.95},{x:l+.65,y:y-.96,z:z+.95}],slate,alpha);
        box(l+.62,y-1,r-l-1.24,.16,.92,.13,stone,0x5a5253);
      }
      return;
    }
    // Individual tar and slate roofs split on the party walls. Each flue
    // stands on the middle strip, clear of the service equipment at the rear.
    for (let i=d.gx0; i<=d.gx1; i++) {
      const x=b.x+i*cs, y=b.y+d.gy0*cs, unit=Math.floor(i/3);
      const top = snow ? 0xe4e5e3 : [0x59636b,0x434448,0x795749,0x495760][(unit+Math.floor(b.x))%4];
      box(x,y,cs,(d.gy1-d.gy0+1)*cs,.03,.065,top,SLATE);
      if (i%3===2) box(x+cs-.1,y,.13,(d.gy1-d.gy0+1)*cs,.07,.19,stone,0x653934);
      if (i%3===2 && d.gy0<=2 && d.gy1>=2 &&
          !b.rooftop.some(r => r.gx===i && r.gy===2)) {
        const h=1.1+(i%4)*.17, fy=b.y+2*cs;
        box(x+.36,fy,.54,.69,.08,h,stone,0x7a4335);
        box(x+.29,fy-.05,.68,.79,h+.08,.15,stone,0x693128);
        for (const j of [.06,.39]) box(x+.52,fy+j,.21,.21,h+.23,.25,0x352823,0x7c3628);
      }
    }
    if (d.gy1 !== b.d-1) return;
    for (let i=d.gx0; i<=d.gx1; i++) {
      const unit = Math.floor(i/3);
      const h = [1.9,1.17,1.66,1.32,2.03][(unit+Math.floor(b.x))%5];
      const x = b.x+i*cs, y = d.y1, z = d.z;
      const slope = (a:number,v:number) => ({x:x+a,y:y-.62*v,z:z+h*v});
      drawWorldPoly(g,[slope(0,0),slope(cs,0),slope(cs,1),slope(0,1)],unit%2 ? shade(slate,1.21) : slate,alpha);
      drawWorldPoly(g,[slope(cs,0),slope(cs,1),{x:x+cs,y:y-.62,z}],0x29333f,alpha);
      box(x,y-.67,cs,.17,h-.04,.09,stone,SLATE);
      if (i%3===0 || (i%3===2 && unit%3===1)) continue;
      box(x+.22,y-.51,cs-.44,.53,.15,h-.31,TRIM,TRIM);
      drawFaceWindow(g,x,y+.021,x+cs,y+.021,z,z+h,.26,.74,.18,.8,SASH,alpha);
      drawFaceWindow(g,x,y+.021,x+cs,y+.021,z,z+h,.32,.68,.49,.75,0x90b8c2,alpha);
      const cornice = (u:number,v:number,off=0) => ({x:x+u,y:y+.11-off,z:z+h+v});
      drawWorldPoly(g,[cornice(.08,-.16),cornice(cs-.08,-.16),cornice(cs/2,.18)],TRIM,alpha);
      drawWorldPoly(g,[cornice(cs/2,.18),cornice(cs-.08,-.16),cornice(cs-.08,-.16,.65),cornice(cs/2,.18,.65)],shade(slate,.78),alpha);
    }
  };
}

const quays: NonNullable<Town['placeGround']> = g => {
  // Yellow safety stripe and dark rub rails stop at the pier throat.
  const strip=(x:number,y:number,w:number,d:number,c:number) => drawGroundPoly(g,x,y,w,d,c);
  for (let x=0; x<98; x+=2) {
    strip(x,79.2,1.99,5.8,x%6 ? 0x8c8980 : 0x998f80);
    if (x>=68 && x<75) continue;
    strip(x,84,2,.12,0xe9b64c);
    strip(x,84.63,1.99,.37,0x4b413e);
    strip(x,84.64,.65,.31,0xc8b586);
  }
  for (let y=84; y<103; y++) {
    strip(68,y,7,.99,0x92908a);
    for (const x of [68,74.69]) strip(x,y,.31,.99,y%2 ? 0x504039 : 0xe8bb56);
    strip(71.48,y,.15,.57,0xf7d891);
  }
  // Public stairs cut up the block between Gower and Military.
  for (let i=0;i<38;i++) {
    const y=20.5+i*.417;
    strip(40.1,y,1.28,.406,i%8 ? 0xb8ab94 : 0xa88e75);
    strip(40.1,y+.346,1.28,.066,0x635345);
    strip(40,y,.1,.414,0x564335);
    strip(41.38,y,.1,.414,0x564335);
  }
};

export function dress(town: Town) {
  town.placeGround = quays;
  for (const b of town.buildings) {
    if (b.commandHq) continue;
    b.placeWall = walls;
    if (b.campaignLandmark || b.cityLandmark) b.placeRoof = skyline(b);
  }
}
