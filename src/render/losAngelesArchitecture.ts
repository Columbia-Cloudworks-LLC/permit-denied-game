import { dressProject } from './losAngelesProjects';
import { FLOOR_Z } from '../game/constants';
import type { Building } from '../structure/types';
import type { Town } from '../world/town';
import { hollywoodWall, wallPen } from './boulevards';
import { roofScreens } from './cityRoofs';
import { drawIsoBox, drawWorldPoly, mixHex } from './drawIso';
import type { DetailPen } from './facadeDetails';
import { shade } from './palette';

type Wall = NonNullable<Building['placeWall']>;
type Crown = NonNullable<Building['placeRoof']>;

// Geometry here belongs to intact runs, including their cutaway and collapse
// transforms. Index by the original bay, so a breach never rerolls the glass.
function curtain(p: DetailPen, floor: number, start: number, cs: number, lit: boolean, style: number, detail: boolean) {
  const pale = style === 1,
    bronze = style === 2,
    fins = style === 3;
  const stone = bronze ? 0xc78062 : pale ? 0xe7d9c3 : fins ? 0xe2ddca : 0x7eafcb;
  const spandrel = lit ? stone : shade(stone, 0.67);
  const glass = bronze ? 0x263040 : fins ? 0x16273c : pale ? 0x43586e : 0x173e66;
  const sky = lit ? 0x95bddb : 0x486784;
  p.rect(0, 0, p.w, FLOOR_Z, bronze || pale ? spandrel : glass);
  const margin = bronze ? 0.155 : pale ? 0.19 : 0.046;
  for (let i = 0; i < Math.round(p.w / cs); i++) {
    const a = i * cs,
      bay = start + i;
    const streak = 0.5 + 0.5 * Math.sin(bay * 1.75 + floor * 0.075);
    const reflection = (lit ? 0.32 : 0.08) + streak * 0.18 + floor * 0.006;
    const tone = mixHex(glass, sky, bronze || fins ? 0.33 * reflection : reflection);
    p.rect(a + margin, 0.21, cs - 2 * margin, bronze ? 1.54 : 1.94, tone);
    if (detail || style === 0) p.rect(a + margin, 0.27, cs - 2 * margin, 0.17, shade(tone, 0.69));
    if (fins || pale) p.rect(a, 0, fins ? 0.19 : 0.12, FLOOR_Z, spandrel);
    if (detail && !bronze) {
      p.rect(a + cs * 0.5, 0.17, 0.035, 2, shade(tone, 0.64));
      p.rect(a + margin, 1.91, cs - 2 * margin, 0.1, mixHex(tone, 0xd2e0db, 0.32));
    }
  }
  if (!fins) p.rect(0, 2.17, p.w, 0.115, spandrel);
  if (!bronze && !pale && !fins) {
    p.rect(0, 0, 0.12, FLOOR_Z, 0xbad6df);
    p.rect(p.w - 0.18, 0, 0.18, FLOOR_Z, 0x152c45);
  }
}

function civic(p: DetailPen, f: number, lit: boolean, cs: number) {
  const limestone = lit ? 0xf1e7cf : 0xb3a694;
  p.rect(0, 0, p.w, FLOOR_Z, limestone);
  for (let u = 0; u < p.w - 0.05; u += cs) {
    p.rect(u + cs * 0.22, 0.26, cs * 0.56, 1.86, lit ? 0x997c5e : 0x75675a);
    p.rect(u + cs * 0.28, 0.29, cs * 0.44, 1.55, 0x304151);
    p.rect(u + cs * 0.28, 1.1, cs * 0.44, 0.064, 0x928674);
    p.box(u, 0, 0, 0.12, 0.12, FLOOR_Z, 0xfaf0d7);
  }
  if ([1, 3, 13, 14, 16].includes(f)) p.box(-0.09, 0, 2, p.w + 0.18, 0.25, 0.31, 0xefe0bb);
  if (f === 14) p.rect(0, 0.15, p.w, 0.28, 0x658d82);
}

// The concert hall's brushed steel is made of overlapping curved leaves.
// Vary both flare and glint with the panel normal.
function folds(p: DetailPen, f: number, cs: number, start: number, lit: boolean) {
  const silver = [0x607489, 0x9fb2c0, 0xeef1e7, 0xbfc8cd, 0x8396ad, 0x5a6d85];
  p.rect(0, 0, p.w, FLOOR_Z, 0x44586e);
  for (let i = 0; i < Math.round(p.w / cs); i++) {
    const bay = start + i;
    const panel = (t: number, z: number) => {
      const u = (bay + t) * 1.39 + 0.39 * z;
      return p.point(cs * (i + t), z * FLOOR_Z - f * FLOOR_Z, 0.37 + Math.sin(u) * 0.35 + 0.12 * z);
    };
    for (let k = 0; k < 3; k++) {
      const a = k / 3,
        b = (k + 1) / 3;
      const index = Math.floor((1 + Math.sin((bay + a) * 1.39 + f * 0.39)) * 2.98);
      p.world([panel(a, f), panel(b, f), panel(b, f + 1), panel(a, f + 1)], shade(silver[index], lit ? 1 : 0.85));
    }
  }
}

function frontage(p: DetailPen, id: string, f: number, lit: boolean, cs: number, block: number) {
  const shop = id === 'storefront' || id === 'corner-shop';
  const pastel = shop ? 0xf5e0b8 : 0xf5cda6;
  const accent = shop ? [0xb64232, 0x258482, 0xd59042, 0x763754][block] : 0x238382;
  if (f === 0) {
    p.box(0, 0, 1.93, p.w, 0.74, 0.22, accent);
    p.rect(0, 2.16, p.w, 0.17, 0xffdf87, 0.75);
    if (!shop && !lit) {
      for (let u = 0; u + 2 * cs <= p.w + 0.01; u += 2 * cs) {
        p.rect(u + 0.08, 0, 2 * cs - 0.16, 1.89, 0x363846);
        p.rect(u + 0.15, 0.1, 2 * cs - 0.3, 1.47, 0x555762);
        p.box(u, 0, 0, 0.15, 0.15, 1.97, 0xf6eed3);
      }
    }
    return;
  }
  p.rect(0, 0, p.w, FLOOR_Z, lit ? pastel : shade(pastel, 0.8));
  for (let u = 0; u < p.w - 0.01; u += cs) {
    p.rect(u + 0.12, 0.53, cs - 0.24, 1.26, 0x40576a);
    p.rect(u + 0.18, 1.23, cs - 0.35, 0.51, 0x82999e);
    p.rect(u + 0.51, 0.53, 0.06, 1.27, 0xf3e1ca);
  }
  p.box(-0.04, 0, 2.07, p.w + 0.08, 0.38, 0.23, accent);
  if (!lit && p.w > 3.4) {
    if (shop) {
      p.rect(0.12, 0.35, p.w - 0.24, 1.5, 0x263343, 0.15);
      p.label(['SUNSET', 'CAFE', 'MARKET', 'DINER'][block], 0.55, 1, 0xffd78b, 0.18);
    } else {
      p.rect(0.1, 0, 1.38, 2.07, accent);
      for (let i = 0; i < 8; i++) {
        const a = (i * Math.PI) / 4;
        p.poly(
          [
            [0.68, 1],
            [0.81, 1.24],
            [0.8 + 0.7 * Math.cos(a), 1.1 + Math.sin(a)],
          ],
          0xffde80,
        );
      }
    }
  }
}

const wall: Wall = (g, b, s, alpha, detail) => {
  const id = b.archetypeId,
    f = s.floor,
    lit = s.dir === 'east',
    cs = b.cellSize;
  const bay = lit ? s.gy0 : s.gx0;
  const p = wallPen(g, b, s, alpha);
  if (id === 'grand-concert-hall' && f) return folds(p, f, cs, bay, lit);
  if (id === 'spring-city-hall' && f) return civic(p, f, lit, cs);
  if (b.y > 97 && (id === 'stepped-house' || id === 'fourplex' || id === 'storefront' || id === 'corner-shop'))
    return frontage(p, id, f, lit, cs, Math.floor(b.x / 6 + b.y / 7) % 4);
  if (b.kind === 'industrial' && b.x > 170) {
    for (let u = 0; u < p.w - 0.01; u += cs) {
      p.rect(u, 0, 0.065, FLOOR_Z, 0x78695d);
      p.rect(u, 1.7, cs, 0.33, lit ? 0x628588 : 0x3e565b);
    }
    p.box(0, 0, 2.1, p.w, 0.2, 0.2, 0xc97e54);
    return;
  }
  if (!f || b.floors < 10 || id === 'vine-record-studios') return hollywoodWall(g, b, s, alpha, detail);
  const bank = id === 'bunker-hill-tower',
    grand = id === 'wilshire-sail';
  const style = bank ? 1 : grand || id === 'needle-office' ? 0 : Math.floor(b.x * 7 + b.y * 3) % 4;
  curtain(p, f, bay, cs, lit, style, detail);
  if (bank && (f === 17 || f === 23 || f === 30)) p.box(0, 0, 1.9, p.w, 0.4, 0.43, 0xefe1c8);
  if (grand && f > 24) {
    p.rect(0, 0, 0.22, FLOOR_Z, 0xdef5ff);
    p.rect(p.w - 0.18, 0, 0.18, FLOOR_Z, 0x7bcfdc);
    if (f >= 33) {
      p.rect(0, 0, p.w, FLOOR_Z, lit ? 0x618da5 : 0x36526b);
      for (const u of [0, 0.34, 0.68]) p.rect(u * p.w, 0, 0.12, FLOOR_Z, 0xc5e4ed);
    }
  }
};

function landmarkRoof(b: Building): Crown {
  return (g, deck, alpha) => {
    // A partial panel cannot carry the crown.
    if (deck.floor !== b.floors - 1) return;
    const w = deck.x1 - deck.x0,
      d = deck.y1 - deck.y0,
      z = deck.z;
    const x = (deck.x0 + deck.x1) / 2,
      y = (deck.y0 + deck.y1) / 2;
    if (b.archetypeId === 'bunker-hill-tower' && w >= 3 * b.cellSize - 0.01 && d >= 3 * b.cellSize - 0.01) {
      const ring = (i: number, r: number, h: number) => ({
        x: x + Math.cos((i * Math.PI) / 12) * r,
        y: y + Math.sin((i * Math.PI) / 12) * r,
        z: z + h,
      });
      for (let i = -3; i < 9; i++) {
        const band = (h: number, t: number, color: number) =>
          drawWorldPoly(
            g,
            [ring(i, 2.16, h), ring(i + 1, 2.16, h), ring(i + 1, 2.16, t), ring(i, 2.16, t)],
            color,
            alpha,
          );
        band(0, 2.5, i % 2 ? 0x324e64 : 0xacbdc2);
        band(2.28, 2.62, 0xece8d7);
      }
      for (const [r, h, color] of [
        [2.16, 2.62, 0xd9d0b7],
        [1.93, 2.63, 0x46555c],
        [1.51, 2.65, 0xffdb66],
        [1.39, 2.66, 0x58636a],
      ])
        drawWorldPoly(
          g,
          Array.from({ length: 24 }, (_, i) => ring(i, r, h)),
          color,
          alpha,
        );
      for (const [u, v, a, c] of [
        [-0.66, -0.87, 0.26, 1.74],
        [0.4, -0.87, 0.26, 1.74],
        [-0.4, -0.14, 0.8, 0.28],
      ])
        drawIsoBox(g, x + u, y + v, a, c, z + 2.67, 0.025, 0xfff4d9, 0xffffff, 0xffffff, alpha);
    } else if (b.archetypeId === 'spring-city-hall') {
      const peak = { x, y, z: z + 2.4 };
      for (const side of [-1, 1])
        drawWorldPoly(
          g,
          [{ x: x + 0.94, y: y + 0.94, z }, { x: x + side * 0.94, y: y - side * 0.94, z }, peak],
          side === 1 ? 0x78a89a : 0x365f5e,
          alpha,
        );
    } else if (b.archetypeId === 'wilshire-sail') {
      drawIsoBox(g, x - 0.08, y - 0.08, 0.16, 0.16, z, 3.25, 0xdde9ee, 0x838d9a, 0xc6dee5, alpha);
      drawIsoBox(g, x - 0.14, y - 0.14, 0.28, 0.28, z + 3.25, 0.27, 0xffce6f, 0xd95342, 0xfa6338, alpha);
    } else if (b.archetypeId === 'grand-concert-hall' && w > 5 && d > 4) {
      for (let j = 0; j < 3; j++)
        for (let i = 0; i < 9; i++) {
          const wing = (k: number, s: number) => ({
            x: deck.x0 + (w * k) / 9,
            y: deck.y0 + ((j + s) * d) / 3 + 0.66 * Math.sin(k / 3),
            z: z + 0.35 + (2.3 - j * 0.4) * Math.sin((Math.PI * k) / 9) + s * 0.82,
          });
          drawWorldPoly(
            g,
            [wing(i, 0), wing(i + 1, 0), wing(i + 1, 1), wing(i, 1)],
            [0x65798b, 0x91a8b4, 0xc3d3d7, 0xefebe0, 0xd4d6d6, 0xc3c5c1, 0xa7bac3, 0x8f9faa, 0x687686][i],
            alpha,
          );
        }
    }
  };
}

export function losAngelesArchitecture(town: Town) {
  roofScreens(town, 'basin');
  for (const b of town.buildings) {
    if (b.archetypeId.startsWith('la-')) {
      dressProject(b);
      continue;
    }
    b.placeWall = wall;
    if (['grand-concert-hall', 'spring-city-hall', 'bunker-hill-tower', 'wilshire-sail'].includes(b.archetypeId)) {
      // The uppermost deck is reserved for the crown. Keep lower service plant.
      b.rooftop = b.rooftop.filter((r) => r.floor < b.floors - 1);
      b.placeRoof = landmarkRoof(b);
    }
  }
}
