import type { Graphics } from "pixi.js";
import type { YardBreak } from "../sim/yardBreaks";
import type { Rubble } from "../structure/types";
import { worldToScreen } from "../world/iso";
import { drawOrientedGround, drawOrientedIsoBox, drawWorldPoly } from "./drawIso";
import { daylight, illuminate } from "./lighting";
import { shade } from "./palette";

/** Footings and wet ground must paint below the machine, even on a northbound pass. */
export function drawYardFootprint(g: Graphics, e: YardBreak): void {
  const { x, y, heading, life, age, radius, prop } = e;
  const alpha = Math.min(1, life - age);
  if (!radius) {
    const fx = Math.cos(prop.heading), fy = Math.sin(prop.heading);
    if (["foundation-bed", "flower-border", "raised-bed"].includes(prop.assetId)) {
      const len = Math.max(prop.w, prop.d), depth = Math.min(prop.w, prop.d);
      drawOrientedGround(g, x, y, prop.heading, len, depth, 0x513221, alpha * .73);
      for (let i = -3; i <= 3; i++) {
        const u = len * .14 * i, v = Math.sin(i * 13) * depth * .52;
        drawOrientedGround(g, x + fx * u - fy * v, y + fy * u + fx * v, heading + i,
          .31, .163, i % 2 ? 0x47702d : 0x88643c, alpha);
      }
      return;
    }
    if (prop.assetId.endsWith("-fence")) {
      const offset = -(prop.gate ?? 1) * (Math.max(prop.w, prop.d) / 2 - .06);
      const px = x + offset * fx, py = y + offset * fy;
      const tint = prop.assetId === "chain-fence" ? 0x899899 : prop.assetId === "picket-fence" ? 0xe3dbca : 0xb58052;
      drawOrientedGround(g, px, py, prop.heading, .22, .3, daylight().shade, .56 * alpha);
      drawOrientedIsoBox(g, px, py, prop.heading, .1, .15, prop.elev, prop.gate ? .52 : .28,
        tint, shade(tint, .56), shade(tint, .81), alpha);
      return;
    }
    drawOrientedGround(g, x, y, prop.heading, 2.14, 1.57, daylight().shade, .65 * alpha);
    for (let i = -3; i <= 3; i++) {
      drawOrientedGround(g, x + i * .29 * fx, y + i * .29 * fy, prop.heading, .274, 1.48,
        illuminate(i % 2 ? 0xa27c58 : 0xba916c, .32), alpha);
    }
    if (prop.assetId === "garden-shed") {
      // A rake and a small stash of things nobody quite got around to returning.
      drawOrientedGround(g, x, y, prop.heading, 1.36, .079, 0xf6ce79, alpha);
      drawOrientedGround(g, x + fx * .68, y + fy * .68, prop.heading, .14, .43, 0x324854, alpha);
      if (prop.variant === 1) for (let i = 0; i < 3; i++) {
        drawOrientedIsoBox(g, x + .29 * i - .42, y + .43, prop.heading, .19, .18, prop.elev, .15,
          0xffbd23, 0xcc7915, 0xff9821, alpha);
        drawOrientedIsoBox(g, x + .29 * i - .36, y + .43, prop.heading, .124, .13, prop.elev + .15,
          .13, 0xffd544, 0xdb9013, 0xffbd23, alpha);
      }
    }
    return;
  }
  // The surge travels farther on the torn side. The darker wet verge lingers.
  const surge = 1 - Math.exp(-age * 3.8);
  const wet = 1 - age / life;
  const ring = Array.from({ length: 32 }, (_, i) => {
    const a = i * Math.PI / 16, lobe = Math.sin(a * 5 + heading) * .22 + Math.cos(a * 9 - prop.variant) * .106;
    const r = radius * (.96 + surge * (.78 + lobe - .34 * Math.cos(a)));
    return { x: x + Math.cos(heading + a) * r, y: y + Math.sin(heading + a) * r, z: .025 };
  });
  drawWorldPoly(g, ring, 0x173d4c, .42 * wet);
  for (const q of ring) {
    q.x = x + (q.x - x) * (.67 + .31 * wet);
    q.y = y + (q.y - y) * (.67 + .31 * wet);
  }
  drawWorldPoly(g, ring, illuminate(0x37c4df, .38), .75 * wet ** 2);
  for (let i = 0; i < 13; i++) {
    const p = ring[i * 7 % ring.length]!;
    const t = (i % 4 + 1) * .24;
    drawOrientedGround(g, x + (p.x - x) * t, y + (p.y - y) * t, -.77 + Math.sin(i) * .24,
      .21 + (i % 3) * .13, .054, daylight().highlight, .69 * wet ** 3);
  }
}

/** Slumping liner, a breaking crest and ballistic droplets. No simulated water bodies. */
export function drawYardSplash(g: Graphics, e: YardBreak): void {
  const { age, radius, heading, x, y } = e;
  const scale = Math.min(1, radius * .78);
  const foam = 0xe4fcff, water = illuminate(0x51cfe7, .6);
  const at = (a: number, r: number, z: number) => ({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, z });
  if (radius > 1 && age > .31 && age < .79) {
    const t = (age - .31) / .48;
    for (let j = -4; j <= 4; j++) {
      const a = heading + Math.PI + j * .25, reach = radius * (1.38 + .82 * t);
      const z = Math.sin(Math.PI * t) * (.31 + (j % 2 ? .13 : 0));
      drawWorldPoly(g, [at(a - .15, reach, 0), at(a + .15, reach, 0), at(a, reach + .16, z)],
        j % 2 ? water : foam, .77 * (1 - t));
    }
  }
  for (let i = 0; i < 16; i++) {
    const a = heading + Math.PI * i / 8;
    const t = Math.min(1, age * (1.63 + .35 * Math.sin(i * 37)));
    const r = radius * (.87 + t * (1.2 - .47 * Math.cos(a - heading)));
    const h = scale * (1 - t) * (.79 + 3.9 * t) * (1 + .26 * Math.sin(i * 3));
    if (t < 1) {
      const left = at(a - .22, r, 0), right = at(a + .22, r, 0);
      const tip = at(a + .07, r + .23, h), lip = at(a - .12, r + .18, h * .62);
      drawWorldPoly(g, [left, right, tip, lip], water, .79 * (1 - t * t));
      drawWorldPoly(g, [lip, tip, at(a, r + .2, h * .58)], foam, .93 * (1 - t * t));
    }
    const z = scale * (.58 + (4.7 + i % 4) * age - 11 * age * age);
    if (z > 0) {
      const p = at(a, radius + age * (1.2 + i % 3), z);
      const q = worldToScreen(p.x, p.y, p.z);
      g.circle(q.x, q.y, 1.3 + i % 2).fill({ color: i % 3 ? foam : water, alpha: .87 });
    }
    if (e.prop.assetId === "yard-pool" && i < 7 && age < .51) {
      const b = (i - 3) * .43 + heading;
      const height = Math.max(.07, 1 - 2.8 * age);
      const end = radius + age * .95;
      drawWorldPoly(g, [at(b, radius, 0), at(b + .4, radius, 0), at(b + .4, end, height), at(b, end, height)],
        illuminate(i % 2 ? 0x76aac4 : 0x619abc, .13), 1 - age * 1.94);
    }
  }
}

/** One moving body carries the whole panel or rim. A falling panel pivots
 * outward as its center drops. A loose mat cants up and tumbles sideways. */
export function drawYardRubble(g: Graphics, r: Rubble): boolean {
  const round = r.skin === "mat" || r.skin === "float" || r.skin === "parasol";
  if (r.skin === "toolbox") {
    const c = r.tint!;
    drawOrientedIsoBox(g, r.x, r.y, r.heading, r.w, r.d, r.elev, .24, c, shade(c, .57), shade(c, .82));
    drawOrientedIsoBox(g, r.x, r.y, r.heading, .23, .081, r.elev + .24, .067, 0x444750, 0x23262a, 0x31373a);
    return true;
  }
  if (!round && r.skin !== "ladder" && r.skin !== "wire" && r.skin !== "boards" && r.skin !== "pickets" && r.skin !== "rails") return false;
  const tilt = Math.min(round ? .82 : 1, r.elev * (round ? 1.42 : 2) / r.d);
  const flat = Math.sqrt(1 - tilt * tilt);
  const fx = Math.cos(r.heading), fy = Math.sin(r.heading);
  const point = (u: number, v: number) => ({
    x: r.x + u * fx - v * flat * fy, y: r.y + u * fy + v * flat * fx, z: r.elev + r.thickness * .5 + v * tilt,
  });
  const color = illuminate(r.tint!, .49 - tilt * .29);
  if (round) {
    const rim = (i: number, radius: number) => point(Math.cos(i * Math.PI / 8) * radius, Math.sin(i * Math.PI / 8) * radius);
    if (r.skin === "parasol") {
      const peak = point(0, 0);
      peak.z += .18;
      for (let i = 0; i < 16; i++) drawWorldPoly(g, [peak, rim(i, .52), rim(i + 1, .52)],
        i % 2 ? 0xf2ebd3 : color);
      return true;
    }
    const mat = r.skin === "mat", outer = r.w / 2, inner = outer * (mat ? .83 : .48);
    if (mat) drawWorldPoly(g, Array.from({ length: 16 }, (_, i) => rim(i, inner)), 0x242b39);
    for (let i = 0; i < 16; i++) {
      drawWorldPoly(g, [rim(i, inner), rim(i, outer), rim(i + 1, outer), rim(i + 1, inner)],
        !mat && !(i % 4) ? 0xfff4db : shade(color, i % 2 ? .9 : 1));
    }
    return true;
  }
  if (r.skin === "ladder") {
    for (const side of [-.224, .17]) drawWorldPoly(g, [point(-.65, side), point(.65, side),
      point(.65, side + .054), point(-.65, side + .054)], color);
    for (let i = -2; i <= 2; i++) {
      const u = i * .27;
      drawWorldPoly(g, [point(u, -.184), point(u + .08, -.184), point(u + .08, .19), point(u, .19)], color);
    }
    return true;
  }
  if (r.skin === "wire") {
    // Bent top tube and wire web fold inward together on a single body.
    const n = Math.ceil(r.w / .36);
    for (const sign of [-1, 1]) {
      const at = (i: number, edge: number) => point((i / n - .5) * r.w,
        edge * r.d * (edge > 0 && i > n / 2 ? .28 : .48));
      for (let i = 0; i < n; i++) {
        const a = at(i, sign), b = at(i + 1, sign);
        drawWorldPoly(g, [a, b, { ...b, z: b.z + .052 }, { ...a, z: a.z + .052 }], color);
        const c = at(i + 1, -sign);
        const l = worldToScreen(a.x, a.y, a.z), h = worldToScreen(c.x, c.y, c.z);
        g.moveTo(l.x, l.y).lineTo(h.x, h.y).stroke({ color, width: .87 });
      }
    }
    return true;
  }
  const count = r.skin === "rails" ? 2 : Math.ceil(r.w / .24);
  for (let i = 0; i < count; i++) {
    const l = r.skin === "rails" ? (i ? .41 : -.47) * r.w : (i / count - .5) * r.w;
    const w = r.skin === "rails" ? .12 : r.w / count * (r.skin === "pickets" ? .63 : .95);
    const top = r.d * (.46 - (i % 3 === 1 ? .18 : 0));
    drawWorldPoly(g, [point(l, -.5 * r.d), point(l + w, -.5 * r.d), point(l + w, top), point(l, top + .045)],
      shade(color, i % 2 ? .93 : 1));
  }
  for (const t of [-.26, .18]) {
    const v = t * r.d, u = r.w * .5;
    drawWorldPoly(g, [point(-u, v), point(u, v), point(u, v + .11), point(-u, v + .11)], shade(color, .66));
  }
  return true;
}
