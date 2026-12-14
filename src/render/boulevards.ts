import type { Graphics } from 'pixi.js';
import { FLOOR_Z } from '../game/constants';
import type { Building } from '../structure/types';
import type { WallSpan } from './buildingSurfaces';
import { DetailPen } from './facadeDetails';
import { drawGroundPoly, drawOrientedGround } from './drawIso';
import { shade } from './palette';
import { drape } from './groundProjection';

/** A pen per intact wall run. Gaps in a wall split the run, including the projecting trim.
 * Renderer's building transform supplies elevation, cutaway alpha and collapse motion. */
function face(g: Graphics, b: Building, s: WallSpan, alpha: number) {
  const south = s.dir === 'south', unit = b.cellSize;
  const x = b.x + (s.gx0 + +!south) * unit, y = b.y + (s.gy0 + +south) * unit;
  const length = (south ? s.gx1 - s.gx0 : s.gy1 - s.gy0) + 1;
  return new DetailPen(g, (u, v, out = .025) => ({
    x: x + (south ? u : out), y: y + (south ? out : u), z: s.floor * FLOOR_Z + v,
  }), alpha, length * unit);
}

export { face as wallPen };

export function hollywoodWall(g: Graphics, b: Building, s: WallSpan, alpha: number, detail: boolean) {
  const f = s.floor, lit = s.dir === 'east';
  if (b.archetypeId === 'vine-record-studios') {
    if (!f) return;
    const p = face(g, b, s, alpha);
    if (f < 11) {
      // Dark ribbon glass under the blade of each projecting concrete sunshade.
      p.rect(0, 0, p.w, FLOOR_Z, lit ? 0x476270 : 0x253947);
      if (detail) {
        for (let u = 0; u < p.w - .05; u += b.cellSize / 2) {
          p.rect(u, .34, .055, 1.74, 0xb2bbb8);
          p.rect(u + .08, 1.77, .43, .24, lit ? 0x91aebc : 0x617c89);
        }
      }
      // The occupied rooms step around the core. Project the shading
      // plate out to a circular rim, maintaining the same sector at a split run.
      const cx = b.x + 3.5 * b.cellSize, cy = b.y + 3.5 * b.cellSize;
      const rim = (u: number, v: number) => {
        const { x, y, z } = p.point(u, v, 0);
        const scale = 3.83 * b.cellSize / Math.hypot(x - cx, y - cy);
        return { x: cx + (x - cx) * scale, y: cy + (y - cy) * scale, z };
      };
      const n = Math.round(p.w / b.cellSize);
      for (let i = 0; i < n; i++) {
        const a = i * b.cellSize, b1 = a + b.cellSize;
        p.world([p.point(a, 2.27), p.point(b1, 2.27), rim(b1, 2.27), rim(a, 2.27)], 0xfff9e4);
        p.world([rim(a, 1.94), rim(b1, 1.94), rim(b1, 2.27), rim(a, 2.27)], lit ? 0xe6e9e0 : 0xd5d4c9);
      }
    } else if (f >= 12) {
      p.rect(0, 0, p.w, FLOOR_Z, lit ? 0x918579 : 0x685d56);
      p.rect(0, 1.88, p.w, .39, f === 14 ? 0xf34b38 : 0xf5edd6);
    }
  } else if (b.archetypeId === 'hollywood-movie-palace') {
    if (lit || f === 0) return;
    const p = face(g, b, s, alpha);
    if (s.gy0 === 7 && f >= 2) {
      p.rect(0, 0, p.w, FLOOR_Z, 0x711f2b);
      p.box(0, 0, 0, .16, .18, FLOOR_Z, 0xf8ce6b);
      p.box(p.w - .16, 0, 0, .16, .18, FLOOR_Z, 0xf8ce6b);
      if (p.w > b.cellSize * 2) p.label(['MA', 'NE', 'CI'][f - 2], .27, 1.75, 0xffeab2, .06);
    } else if (f === 1) {
      for (let i = 0; i < p.w - .05; i += b.cellSize) {
        const u = i + b.cellSize / 2;
        p.box(i, 0, 0, .17, .23, FLOOR_Z, 0xf6d38d);
        for (const v of [.67, 1.2]) p.poly([[u - .34, v + .3], [u, v], [u + .34, v + .3],
          [u + .34, v + .53], [u, v + .23], [u - .34, v + .53]], 0xfed07b);
      }
      p.box(0, 0, 2.02, p.w, .41, .27, 0xe4b965);
    }
  } else if (f === 0 && b.y < 95 && b.floors <= 3) {
    const p = face(g, b, s, alpha);
    p.box(0, 0, .08, p.w, .13, .26, 0xc3aa8e);
    p.box(0, 0, 2.09, p.w, .24, .15, 0xcf7444);
  } else if (f > 0 && b.y > 98 && b.floors > 4) {
    const p = face(g, b, s, alpha);
    if (/apartments|residence|walkup/.test(b.archetypeId) && p.w > 3 && !lit) {
      const bay = Math.min(2.2, p.w * .4);
      p.box(.1, 0, .03, bay, .48, .13, 0xeae4cc);
      p.rect(.1, .19, bay, .57, 0x769297, .46);
      p.rect(.1, .76, bay, .07, 0x363d42, .46);
    } else if (f % 3 === 1 && p.w >= 2) {
      p.box(0, 0, 2.06, p.w, .26, .18, lit ? 0xffe8ce : 0xcac0ad);
    }
  } else if (f === 0 && b.y > 98 && !b.commandHq && detail) {
    const p = face(g, b, s, alpha);
    p.box(0, 0, 2.07, p.w, .32, .13, 0xf5ce8d);
    p.rect(0, 1.94, p.w, .08, lit ? 0x57b7b6 : 0xc2493c, .3);
  }
}

export function boulevardGround(g: Graphics) {
  // Black terrazzo in short panels. Stop both rows before the curb return.
  for (const side of [-1, 1]) {
    const y = 115 + side * 3.15;
    for (const [from, to] of [[16, 44], [44, 77], [77, 106], [106, 136]]) {
      for (let x = from + 4; x < to - 3; x += 1.55) {
        drawGroundPoly(g, x - .76, y - .6, 1.52, 1.2, 0x35303b);
        const star = Array.from({ length: 10 }, (_, i) => {
          const a = Math.PI * i / 5, r = i % 2 ? .21 : .5;
          return { x: x + r * Math.sin(a), y: y + r * Math.cos(a) * side };
        });
        g.poly(drape(star)).fill(0xe59a88);
        drawGroundPoly(g, x - .085, y - .085, .17, .17, 0xf1cb6f);
      }
    }
  }
  // A ray motif in the theater forecourt.
  drawGroundPoly(g, 80, 101, 7, 10, 0xd9c9aa);
  for (let i = 0; i < 16; i++) {
    const ray = (k: number, r: number) => ({
      x: 83.5 + Math.cos(k * Math.PI / 8) * r, y: 106 + Math.sin(k * Math.PI / 8) * r,
    });
    g.poly(drape([ray(i, .28), ray(i + .25, 3.15), ray(i + .5, 1.6)])).fill(i % 2 ? 0xa55b4d : 0x3a6164);
  }
  // Stone steps between the Mulholland and Canyon House drives, terminating
  // on the uphill side of the residential street.
  for (let k = 0; k < 13; k++) {
    const y = 79 + k * .48;
    drawGroundPoly(g, 63.27, y, 1.4, .47, k % 4 ? 0xd2b99a : 0xccaf88);
    drawGroundPoly(g, 63.27, y + .38, 1.4, .095, 0x725c47);
    for (const x of [63.15, 64.67]) drawGroundPoly(g, x, y, .13, .47, 0x976f4b);
  }
}

export function manhattanWall(g: Graphics, b: Building, s: WallSpan, alpha: number, detail: boolean) {
  const id = b.archetypeId, f = s.floor, east = s.dir === 'east';
  if (id === 'one-world-tower' && f >= 4 && f < 38) {
    const p = face(g, b, s, alpha);
    // Each pair of triangular glass facets meets at the parapet. Use
    // normalized height so they continue across setbacks in the cell shell.
    const a = p.w * (f - 4) / 68, z = p.w * (f - 3) / 68;
    p.rect(0, 0, p.w, FLOOR_Z, east ? 0x98bfcc : 0x57809b);
    p.poly([[a, 0], [p.w - a, 0], [p.w - z, FLOOR_Z], [z, FLOOR_Z]], east ? 0x5a8fac : 0x395876);
    p.rect(0, 0, p.w, .08, 0xb8ccd0);
    if (detail) for (let i = .06; i < p.w; i += b.cellSize) p.rect(i, .07, .04, 2.25, 0x93b3bd);
  } else if (id === 'chrysler-spire-tower' && f >= 23) {
    const p = face(g, b, s, alpha);
    p.rect(0, 0, p.w, FLOOR_Z, east ? 0xdce3de : 0x9aa7b1);
    if (f >= 32) {
      p.rect(p.w * .41, 0, p.w * .18, FLOOR_Z, 0xf3f8f1);
      return;
    }
    // Scalloped stainless-steel crown and triangular window cutouts.
    for (let u = 0; u < p.w - .05; u += b.cellSize) {
      const c = u + b.cellSize / 2;
      p.poly([[u, .12], [c, 1.94], [u + b.cellSize, .12]], 0x566b7e);
      p.poly([[c - .41, .23], [c, 1.63], [c + .41, .23]], 0x253641);
      p.poly([[u, 1.41], [c, 2.23], [u + b.cellSize, 1.41], [c, 1.91]], 0xf5f5eb);
    }
    p.box(0, 0, .04, p.w, .21, .15, 0xe2e4d7);
  } else if (id === 'empire-state-tower' || id === 'chrysler-spire-tower') {
    if (!f || f > 34) return;
    const p = face(g, b, s, alpha);
    const color = east ? 0xe6d1ad : 0xb49f80;
    for (let u = 0; u < p.w - .1; u += b.cellSize * (detail ? 1 : 2)) {
      p.rect(u, 0, .18, FLOOR_Z, color);
      if (detail) p.rect(u + .18, 0, .075, FLOOR_Z, 0x796e61);
    }
    if ([3, 4, 22, 31, 34].includes(f)) p.box(0, 0, 1.97, p.w, .24, .24, 0xf2dfbc);
  } else if (b.floors >= 3 && !b.commandHq && !b.monument) {
    const p = face(g, b, s, alpha);
    if (b.floors >= 12 && f === b.floors - 1 && p.w > 2) {
      // The skyline alternates vented plant floors and projecting caps.
      p.rect(0, 0, p.w, FLOOR_Z, east ? 0x625b57 : 0x48474b);
      for (let i = 0; i < 4; i++) p.rect(0, .35 + i * .36, p.w, .095, 0x8d9294);
      for (let i = .12; i < p.w - .12; i += b.cellSize * 2) p.box(i, 0, 0, .17, .1, FLOOR_Z, 0xdec9af);
      p.box(0, 0, 1.91, p.w, .34, .22, 0xe2d2bc);
    } else if (b.floors >= 16 && f > 3 && id.includes('office')) {
      const tint = east ? 0x638799 : 0x3b5060;
      p.rect(0, .28, p.w, 1.66, tint);
      p.rect(0, 1.63, p.w, .29, east ? 0x92afbb : 0x637f8e);
      const step = b.cellSize * (detail ? 1 : 2);
      for (let i = .08; i < p.w - .1; i += step) p.rect(i, .26, .085, 1.72, 0xc1b8a4);
    } else if (f === 0 && p.w > 3) {
      p.box(0, 0, 2.01, p.w, .28, .19, 0xb7a088);
      if (!east && detail) p.box(.12, 0, 1.72, p.w * .44, .61, .13, b.y > 155 ? 0x89432c : 0x305444);
    } else if (f === b.floors - 1 || f === 3) {
      p.box(0, 0, 1.94, p.w, .32, .23, 0xe1d2b7);
      if (detail) for (let u = .08; u < p.w - .14; u += .63) p.box(u, 0, 1.76, .12, .16, .18, 0xb4a083);
    } else if (detail && east && b.floors <= 10 && f > 0 && p.w > 3) {
      const x = f % 2 ? .24 : 1.04;
      p.box(.21, 0, .08, 1.87, .43, .12, 0x424042);
      p.rect(.21, .74, 1.87, .06, 0x25282b, .43);
      for (let u = .21; u <= 2.09; u += .31) p.rect(u, .17, .045, .58, 0x29282a, .43);
      p.poly([[x, .2], [x + .1, .2], [x + .9, FLOOR_Z], [x + .8, FLOOR_Z]], 0x3e3838, .38);
    }
  }
}

export function manhattanGround(g: Graphics) {
  for (const [a, b] of [[73, 98], [102, 158], [162, 188], [192, 215]]) {
    drawGroundPoly(g, 22.3, a, 3.4, b - a, 0xb09d85);
    drawGroundPoly(g, 22.5, a, 1.42, b - a, 0x59736b);
    for (let y = a; y < b; y += 2.4) drawGroundPoly(g, 23.16, y, .08, .86, 0xf7e9b8);
  }
  for (const [x, y, d] of [[7, 94, 12], [10, 119, 6], [6, 140, 7], [8, 186, 8]]) {
    for (const side of [y + .1, y + d - 1.3]) {
      drawGroundPoly(g, x, side, 22 - x, 1.2, 0x825d47);
      for (let i = x; i < 22; i++) drawGroundPoly(g, i + .03, side, .93, 1.09, 0xbb9574);
    }
    drawGroundPoly(g, x, y, .48, d, 0x988875);
  }
  // The Mall meets a terrace below the Lake. The path around the
  // Ramble undulates with the same outcrops as its planting.
  const loop = [[64.6, 70], [68, 69], [67, 61], [66, 53], [71, 48], [79, 47], [86, 49], [90, 57],
    [89, 65], [85, 70], [78, 70], [73, 72], [68, 69]];
  for (let i = 1; i < loop.length; i++) {
    const [x, y] = loop[i - 1], [u, v] = loop[i];
    drawOrientedGround(g, (x + u) / 2, (y + v) / 2, Math.atan2(v - y, u - x), Math.hypot(v - y, u - x) + .54, .86, 0xc6ab84);
  }
  drawGroundPoly(g, 76.8, 71, 2.4, 26, 0xb99a74);
  drawGroundPoly(g, 75, 68, 6, 4, 0xd5b28b);
  for (let i = 0; i < 4; i++) drawGroundPoly(g, 75.1, 68 + .35 * i, 5.8, .095, 0x8b795d);
  // Paved terraces in the World Trade Center plaza.
  drawGroundPoly(g, 38, 202, 11, 8, 0xbdb7aa);
  for (let i = 0; i < 5; i++) drawGroundPoly(g, 39 + i * 1.8, 202.15, 1.72, 7.7, 0xd6d4c8);
}

// Motor court, arcade and hotel spandrels. Each portico travels with the
// lobby face and breaks into shorter bays when its carrying wall fails.
function portico(p: DetailPen) {
  if (p.w < 2) return;
  const bays = Math.max(1, Math.floor(p.w / 2));
  for (let i = 0; i <= bays; i++) {
    const u = .04 + (p.w - .35) * i / bays;
    p.box(u, 1.38, 0, .3, .29, 1.93, 0xffe6b1);
    p.box(u - .03, 1.35, 0, .36, .35, .32, 0xd0a477);
    p.box(u - .04, 1.34, 1.72, .38, .37, .21, 0xffedc7);
  }
  p.box(0, 0, 1.89, p.w, 1.78, .27, 0xe4bc81);
  p.rect(0, 1.93, p.w, .085, 0xffdb74, 1.8);
  p.box(0, .09, 2.15, p.w, 1.29, .05, 0x92b5bb);
  for (let i = 0; i <= bays; i++) p.box((p.w - .07) * i / bays, 0, 2.2, .07, 1.6, .05, 0xffebc9);
}

export function resortWall(g: Graphics, b: Building, s: WallSpan, alpha: number, detail: boolean) {
  const f = s.floor, east = s.dir === 'east', id = b.archetypeId;
  const forum = id === 'caesars-forum-palace', lake = id === 'bellagio-crescent-resort';
  const venice = id === 'venetian-campanile-resort';
  if (forum || lake || venice) {
    const p = face(g, b, s, alpha);
    if (f === 0 && (lake ? east : !east)) {
      portico(p);
    } else if (venice && f >= 2 && s.gx0 >= 13 && s.gy0 >= 8) {
      // Brick campanile with a pale arcaded belfry and patinated cap.
      const color = f > 21 ? 0x569087 : f >= 18 ? 0xffeabb : 0xa35338;
      p.rect(0, 0, p.w, FLOOR_Z, east ? color : shade(color, .73));
      if (f === 17 || f === 21) p.box(0, 0, 1.83, p.w, .31, .45, 0xffe2ac);
      if (f >= 18 && f < 21) {
        for (let u = .18; u < p.w - .44; u += .7) {
          p.poly([[u, 0], [u + .44, 0], [u + .44, 1.6], [u + .22, 2], [u, 1.6]], 0x493633);
        }
      }
      if (f > 2 && f < 17) for (const u of [.08, p.w - .21]) p.rect(u, 0, .13, FLOOR_Z, 0x83402e);
    } else if (f === 1 || f === b.floors - 1 || (lake && [18, 20, 22].includes(f))) {
      p.box(0, 0, 1.83, p.w, .37, .36, 0xffe7b7);
      p.rect(0, 1.75, p.w, .12, 0xc19a44);
    } else if (f > 1) {
      if (forum && (detail || f % 4 === 0)) {
        for (let u = 0; u < p.w - .12; u += b.cellSize * 2) p.box(u, 0, 0, .18, .16, FLOOR_Z, 0xffebc6);
      }
      if (!forum || f % 4 === 0) p.rect(0, .06, p.w, .22, lake ? 0xc39665 : 0xf5dca1);
    }
  } else if (id === 'strat-needle-tower') {
    const p = face(g, b, s, alpha);
    if (f >= 34 && f < 40) {
      p.rect(0, .14, p.w, 1.89, east ? 0x526f84 : 0x284054);
      p.box(0, 0, 0, p.w, .24, .19, 0xffdeb1);
    } else if (f > 0) {
      p.rect(0, 0, p.w, FLOOR_Z, east ? 0xefe7d8 : 0xbcaea1);
      p.rect(p.w * .15, 0, p.w * .12, FLOOR_Z, east ? 0xd0c5b9 : 0x958b82);
    }
  } else if (!b.cityLandmark && !b.commandHq && !b.openDecks && b.x > 29 && b.x < 90) {
    const p = face(g, b, s, alpha);
    if (f === 0 || f === b.floors - 1) {
      p.box(0, 0, 1.89, p.w, .41, .23, 0x514447);
      p.rect(0, 1.92, p.w, .12, b.y < 48 ? 0xff6370 : 0xffd946, .42);
    } else if (b.floors > 12 && b.y > 50) {
      p.rect(0, .26, p.w, 1.69, east ? 0x8b7159 : 0x695044);
      p.rect(0, 1.4, p.w, .48, east ? 0xdab369 : 0xa68256);
      p.rect(0, .1, p.w, .13, 0xf4dcb6);
      if (detail) for (let i = 0; i < p.w; i += b.cellSize) p.rect(i, .26, .065, 1.7, 0xeadbac);
    } else if (detail && f % 2 === 0) p.rect(0, .06, p.w, .18, 0xe6cb96);
  }
}

export function resortGround(g: Graphics) {
  // Paving repeatedly opens at the cross streets. Both sidewalks run
  // past the motor courts, the fountains and the south resort approach.
  for (const x of [55.75, 63]) {
    for (let y = 46; y <= 226; y += 30) {
      drawGroundPoly(g, x, y + 2.55, 1.25, x < 60 && y === 136 ? 20.8 : 24.9, 0xc3a182);
      for (let i = 0; i < (x < 60 && y === 136 ? 10 : 12); i++) {
        drawGroundPoly(g, x + .09, y + 2.6 + i * 2.07, 1.07, 1.99, i % 3 ? 0xe3c9a1 : 0xe7d1b7);
      }
    }
  }
  for (const [x, y] of [[44, 159.3], [76, 130]]) {
    const d = x === 44 ? 1.66 : 3.6;
    drawGroundPoly(g, x - 8, y - d / 2, 16, d, 0xb68a6f);
    for (let i = 0; i < 8; i++) {
      const u = x - 8 + i * 2;
      drawGroundPoly(g, u + .05, y - d / 2 + .1, 1.9, d - .2, 0xd6b88e);
      drawGroundPoly(g, u + .6, y - .4, .8, .8, 0x8f5541);
    }
  }
}
