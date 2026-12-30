import type { Graphics } from 'pixi.js';
import { drawGroundPoly, drawOrientedGround, drawOrientedIsoBox, drawWorldPoly } from '../render/drawIso';
import { paintStreetSurface } from '../render/streetSurface';
import { sidewalkProp } from './cityPlans/sidewalkProp';
import type { Village } from './estateVillages';
import type { EstateSurvey, EstateApproach } from './estateRegions';
import { polylineLength, samplePolyline } from './roads';
import type { Town } from './town';

const ivory = 0xf4edcc;
function circle(g: Graphics, x: number, y: number, radius: number, color: number) {
  drawWorldPoly(g, Array.from({length: 32}, (_, i) => {
    const angle = i * Math.PI / 16;
    return { x: x + radius * Math.cos(angle), y: y + radius * Math.sin(angle), z: .01 };
  }), color);
}

function court(g: Graphics, x: number, y: number, clay: boolean) {
  const rect = (u: number, v: number, w: number, h: number, color: number) =>
    drawGroundPoly(g, x + u, y + v, w, h, color);
  rect(-7, -6, 14, 12, 0x47593f);
  rect(-6.7, -5.7, 13.4, 11.4, 0x739172);
  rect(-5.8, -3.5, 11.6, 7, clay ? 0xb96346 : 0x457877);
  for (const at of [-5.8, -3.1, 3.1, 5.8]) {
    const h = Math.abs(at) > 5 ? 3.5 : 2.8;
    rect(at - .045, -h, .09, 2 * h, ivory);
  }
  for (const at of [-3.5, -2.8, 2.8, 3.5]) rect(-5.8, at - .045, 11.6, .09, ivory);
  rect(-3.1, -.045, 6.2, .09, ivory);
  drawOrientedIsoBox(g, x, y, 0, .08, 7.8, 0, .56, ivory, 0x203e35, 0x243931, .85);
  for (const u of [-4.6, 4.6]) rect(u - 1, 4.5, 2, .44, 0xdabaa0);
}

export function checkpointPaint(t: Town, route: EstateApproach) {
  t.streetPaint = (g, town) => {
    paintStreetSurface(g, town.network);
    const { x, y } = route.gate;
    for (const side of [-1, 1]) {
      const v = y + side * 5;
      drawGroundPoly(g, x - 3.2, v, 6.4, .32, ivory);
      for (let j = 0; j < 5; j++) {
        drawOrientedGround(g, x + side * 2.96, v + side * (1.5 + j * .91), -.72, 1.06, .19, 0xf6c746);
      }
      for (let i = 0; i < 3; i++) {
        const tip = y + side * (12 + i * 1.6);
        for (const d of [-1, 1]) drawOrientedGround(g, x + d * 1.4, tip, side * d * .45, 2.72, .19, ivory, .7);
      }
    }
  };
}

export function dressApproach(t: Town, s: EstateSurvey, villages: Village[]) {
  const { gate } = s;
  for (const v of villages) {
    const tree = t.biome.id === 'arid-scrub' ? 'desert-palm' : t.biome.id === 'subtropical-coast' ? 'sabal-palm' : t.biome.trees[0];
    for (const side of [-1, 1]) {
      for (const offset of [7, 10, 13]) {
        sidewalkProp(t, 'stone-wall', v.x + side * offset, v.south + 5.4);
        sidewalkProp(t, tree, v.x + side * (offset + 1), v.south + 7.4);
      }
      if (v === villages.at(-1)) {
        for (let i = 0; i < 6; i++) {
          sidewalkProp(t, i % 3 === 0 ? 'light' : tree, v.x + side * 5.6, v.south + 10 + i * 6);
        }
      }
      sidewalkProp(t, 'camera', v.x + side * 6.7, v.north - 6);
      const c = v.court;
      for (const [index, points] of v.ribbons.entries()) {
        const length = polylineLength(points);
        const setback = side * (index === 0 ? 4.85 : 3.88);
        for (let d = 7 + side, i = 0; d < length - 5; d += index === 0 ? 7.6 : 9.3, i++) {
          const p = samplePolyline(points, d / length);
          const x = p.x - Math.sin(p.heading) * setback;
          const y = p.y + Math.cos(p.heading) * setback;
          if (Math.abs(x - c.x) < 7.3 && Math.abs(y - c.y) < 6.3) continue;
          if (v.bulbs.some(b => Math.hypot(x - b.x, y - b.y) < 6.3)) continue;
          sidewalkProp(t, i % 5 === 3 ? 'light' : tree, x, y);
        }
      }
      for (const dy of [-5.5, 5.5]) sidewalkProp(t, 'light', c.x + side * 6.4, c.y + dy);
    }
  }
  for (const side of [-1, 1]) {
    for (const dy of [-14, 5, 16]) sidewalkProp(t, 'light', gate.x + side * 5.3, gate.y + dy);
    sidewalkProp(t, 'camera', gate.x + side * 6.5, gate.y - 4);
  }
  t.placeGround = g => {
    for (const v of villages) {
      for (const p of v.bulbs) {
        circle(g, p.x, p.y, 5.6, 0xb7ae98);
        circle(g, p.x, p.y, 5.25, 0x414244);
      }
      const c = v.court;
      court(g, c.x, c.y, s.land === 'mesa' || s.land === 'river');
    }
  };
  checkpointPaint(t, s);
}
