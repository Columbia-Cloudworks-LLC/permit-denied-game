import { FLOOR_Z } from '../../game/constants';
import { drawFaceWindow, drawIsoBox, drawWorldPoly } from '../../render/drawIso';
import { shade } from '../../render/palette';
import type { Building } from '../../structure/types';

/** Local to one surviving wall run. The run owns all projecting pieces and
 * supplies the grade translation, occlusion and failure state. */
export function islandWalls(place: string): NonNullable<Building['placeWall']> {
  return (g, b, span, alpha, detail) => {
    const id = b.archetypeId, floor = span.floor, south = span.dir === 'south';
    if (b.commandHq || b.openDecks || b.canopy || span.visual !== 'intact') return;
    // Keep the intact outer skin only. Set-back wings get a separate face.
    const edge = south ? span.gy0 : span.gx0;
    const hotel = id === 'pink-palace-hotel', church = id === 'painted-church';
    const setback = floor && south ? (id === 'sugar-mill' ? 3 : id === 'valley-rice-mill' ? 2 : 0) : 0;
    const outer = south ? b.d - 1 - setback : b.w - 1;
    if (edge !== outer && !(south && hotel && edge === 8 && floor <= 5) &&
        !(!south && church && edge === 4)) return;

    const first = south ? span.gx0 : span.gy0;
    const n = 1 + (south ? span.gx1 : span.gy1) - first;
    const z = floor * FLOOR_Z, cell = b.cellSize;
    const x = b.x + (span.gx0 + +!south) * cell, y = b.y + (span.gy0 + +south) * cell;
    const slab = (u: number, cells: number, bottom: number, height: number, reach: number, color: number, inset = 0) =>
      drawIsoBox(g, x + (south ? u * cell : inset), y + (south ? inset : u * cell),
        south ? cells * cell : reach, south ? reach : cells * cell, z + bottom, height,
        color, shade(color,.69), shade(color,.89), alpha);
    const band = (u: number, count: number, lo: number, hi: number, color: number, opacity = 1) =>
      drawFaceWindow(g, x, y, x + (south ? n * cell : 0), y + (south ? 0 : n * cell),
        z,z + FLOOR_Z, u / n,(u + count) / n, lo,hi,color,alpha * opacity);
    const arch = (i: number, color: number) => {
      const point = (u: number, h: number) => ({
        x: x + (south ? (i + u) * cell : .02),
        y: y + (south ? .02 : (i + u) * cell),
        z: z + h,
      });
      drawWorldPoly(g,[point(.12,.29),point(.12,1.55),point(.23,1.88),point(.5,2.02),
        point(.77,1.88),point(.88,1.55),point(.88,.29)],color,alpha);
      if (detail) slab(i+.12,.76,1.55,.055,.06,ivory);
    };
    const ivory = 0xf4e6cc, teal = 0x3f7779, shadow = 0x283640;

    if (id === 'washington-place' || id === 'iolani-palace') {
      const palace = id === 'iolani-palace', depth = palace ? .87 : 1.08;
      const trim = palace ? 0xe0c18a : 0xfff7e9;
      if (floor >= 2) {
        slab(0,n,2.12,.18,.22,trim);
        for (let i = 0; i < n; i++) arch(i,shadow);
        return;
      }
      band(0,n,.12,.94,shadow,.33);
      slab(0,n,0,.17,depth,trim);
      for (let i = 0; i < n; i++) {
        const k = i + first;
        if (palace && k % 2 === 1) arch(i,shadow);
        if (floor || !south || Math.abs(k - (palace ? 7 : 6)) > 1) {
          slab(i,1,.79,.075,.09,ivory,depth-.11);
          if (detail) for (const u of [.2,.4,.6,.8]) slab(i + u,.041,.17,.62,.065,trim,depth-.1);
        }
        if ((k % 2 === 0 || k === outer) && (floor || !south || k !== 6)) {
          slab(i+.04,.17,.17,1.92,.19,ivory,depth-.22);
          slab(i,.25,1.96,.18,.24,trim,depth-.25);
          slab(i,.25,.15,.2,.24,trim,depth-.25);
        }
      }
      slab(0,n,2.1,.19,depth+.04,trim);
      slab(0,n,2.29,.06,depth+.12,ivory);
      return;
    }
    if (id === 'valley-rice-mill' || id === 'sugar-mill') {
      const sugar = id === 'sugar-mill', truss = sugar ? 0x9c5239 : 0x6d4931;
      const cladding = sugar ? 0xb09e85 : 0x83877a;
      if (floor) band(0,n,.41,.81,shadow);
      if (floor || south) slab(0,n,1.91,.11,floor ? .21 : 1.3,truss);
      for (let i = 0; i < n; i++) {
        const k = first + i;
        if (floor && detail) {
          for (const at of [.03,.49]) slab(i+at,.045,.96,.95,.07,cladding);
          slab(i,1,1.45,.04,.05,cladding);
        }
        if (k % (sugar ? 3 : 2) === 0) {
          slab(i,.12,0,2.35,.16,truss);
          if (!floor && south) slab(i,.12,0,1.93,.14,truss,1.05);
        }
      }
      if (sugar && !south) {
        // Paired evaporator risers with course collars, ending at the eave.
        for (let i = 0; i < n; i++) if ([2,3,7].includes(i+first)) {
          slab(i+.31,.33,0,2.35,.4,0x847c6f);
          slab(i+.25,.45,.3,.16,.5,cladding);
        }
      }
      return;
    }
    if (church) {
      if (floor === 2) {
        band(0,n,.19,.87,shadow);
        for (let j = 0; j < 5; j++) slab(0,n,.5 + j * .31,.11,.12,ivory);
        return;
      }
      for (let i = 0; i < n; i++) {
        if (floor && (first+i)%2 === 0) arch(i,0x406979);
        if (detail && !floor) slab(i,.045,.08,2.2,.07,ivory);
      }
      slab(0,n,2.18,.12,.18,teal);
      return;
    }

    if (place === 'waikiki' && (hotel || b.floors >= 4)) {
      const trim = hotel ? 0xf6ad97 : (b.id % 2 ? ivory : 0xc1d7d2);
      if (hotel && !floor) {
        for (let i = 0; i < n; i++) if (!south || Math.abs(first+i-8)>1) arch(i,shadow);
        slab(0,n,2.04,.23,1.06,trim);
      } else if (!floor) {
        slab(0,n,1.95,.24,.94,teal);
      } else {
        const depth = hotel ? .42 : floor <= 2 ? .86 : .34 + (b.id%4)*.12;
        if (!hotel && b.id % 3 === 0 && !south && floor > 2) {
          for (let i = 0; i < n; i++) if ((first+i)%2 === 0) slab(i,.14,0,2.35,.37,trim);
          return;
        }
        band(0,n,.03,.28,shadow,.4);
        slab(0,n,0,.17,depth,trim);
        if (detail || hotel || b.id % 3 === 1) {
          slab(0,n,.76,.1,.09,trim,depth-.1);
          for (let i = 0; i < n; i++) if ((i + first)%2 === 0)
            slab(i,.07,.17,.59,.07,trim,depth-.1);
        }
      }
      return;
    }
    if (place === 'honolulu') {
      if (id === 'aloha-tower') {
        if (!floor) for (let i = 0; i < n; i++) arch(i,shadow);
        slab(0,n,2.17,.18,.25,ivory);
      } else if (b.x < 80 && floor === 0) {
        const valance = [0x457466,0xb44c39,0xb67c37][b.id%3]!;
        band(0,n,.08,.84,shadow,.31);
        slab(0,n,1.91,.15,1.1,valance);
        slab(0,n,1.75,.16,.09,ivory,1.01);
        if (detail) for (let i = 0; i < n; i++) if ((first + i)%3 === 0)
          slab(i,.07,0,1.91,.08,teal,.98);
      } else if (floor <= 1 || (b.id % 3 && floor % 3 === 0)) {
        slab(0,n,2.16,.17,floor ? .26 : .77,b.id % 2 ? ivory : 0xd7c7a0);
      }
    } else if (place === 'kahului' && b.kind !== 'house') {
      if (floor === 0) slab(0,n,1.85,.19,.85,0x687d7c);
      for (let i = 0; i < n; i++) if ((i+first)%3 === 0) slab(i,.09,.1,2.23,.14,0x965637);
    } else if (place === 'kailua' || id === 'mission-hall' || (place === 'kalapana' && b.kind === 'house')) {
      // Shaded jalousies, timber edge beams and low plinths.
      if (floor === 0) slab(0,n,.09,.17,.17,0x988777);
      slab(0,n,2.04,.12,b.kind === 'house' ? .52 : .77,b.id % 3 ? teal : 0x925542);
      if (detail && b.kind === 'house') for (let i = 0; i < n; i++) if ((i+first)%2 === 1)
        for (let j = 0; j < 3; j++) slab(i+.16,.68,1.37 + j*.17,.06,.12,ivory);
    }
  };
}
