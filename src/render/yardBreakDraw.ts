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
  // The liner stays at the pool. Deluge carries the water away.
  for (let i = -3; i < 3; i++) {
    const edge = (j: number, inset: number) => {
      const a = heading + j * .37;
      const r = radius * (.87 + .08 * Math.sin(j * 11 + prop.variant) - inset);
      return {x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, z: .03};
    };
    drawWorldPoly(g, [edge(i, 0), edge(i+1, 0), edge(i+1, .14), edge(i, .19)],
      i % 2 ? 0x325263 : 0x59869b, .47 * alpha);
  }
}

/** Slumping liner and droplets thrown by the rim. */
export function drawYardSplash(g: Graphics, e: YardBreak): void {
  const { age, radius, heading, x, y } = e;
  const scale = Math.min(1, radius * .78);
  const foam = 0xe4fcff, water = illuminate(0x51cfe7, .6);
  const at = (a: number, r: number, z: number) => ({ x: x + Math.cos(a) * r, y: y + Math.sin(a) * r, z });
  for (let i = 0; i < 28; i++) {
    const a = heading + i * 2.39996;
    const z = scale * (.58 + (4.7 + i % 4) * age - 11 * age * age);
    if (z > 0) {
      const p = at(a, radius + age * (1.2 + i % 3), z);
      const q = worldToScreen(p.x, p.y, p.z);
      g.moveTo(q.x, q.y).lineTo(q.x + Math.cos(a) * 1.8, q.y + age * 6 - 2).stroke({ width: 1.3, color: i % 3 ? foam : water, alpha: .87 });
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
    const c = r.tint ?? 0xb8422f;
    drawOrientedIsoBox(g, r.x, r.y, r.heading, r.w, r.d, r.elev, .24, c, shade(c, .57), shade(c, .82));
    drawOrientedIsoBox(g, r.x, r.y, r.heading+.29, r.w, r.d, r.elev+.22, .06, shade(c,1.24),c,shade(c,.78));
    drawOrientedIsoBox(g, r.x, r.y, r.heading+.29, .23, .081, r.elev + .24, .067, 0x444750, 0x23262a, 0x31373a);
    return true;
  }
  if (!round && r.skin !== "ladder" && r.skin !== "wire" && r.skin !== "boards" && r.skin !== "pickets" && r.skin !== "rails") return false;
  const tilt = Math.min(round ? .82 : 1, r.elev * (round ? 1.42 : 2) / r.d);
  const flat = Math.sqrt(1 - tilt * tilt);
  const fx = Math.cos(r.heading), fy = Math.sin(r.heading);
  const point = (u: number, v: number) => ({
    x: r.x + u * fx - v * flat * fy, y: r.y + u * fy + v * flat * fx, z: r.elev + r.thickness * .5 + v * tilt,
  });
  const color = illuminate(r.tint ?? 0x927047, .49 - tilt * .29);
  if (round) {
    const rim = (i: number, radius: number) => {
      const a=i*Math.PI/8;
      const fold=Math.max(0,Math.cos(a+.37));
      const p=point(Math.cos(a)*radius*(1-.32*fold),Math.sin(a)*radius*.88);
      p.z+=radius*fold*(r.skin==="mat"?.55:.24);
      return p;
    };
    if (r.skin === "parasol") {
      const peak = point(0, 0);
      peak.z += .36;
      const stem = point(-.83,.12);
      drawWorldPoly(g,[peak,stem,{...stem,x:stem.x+.065,y:stem.y+.05}],0x555b55);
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
