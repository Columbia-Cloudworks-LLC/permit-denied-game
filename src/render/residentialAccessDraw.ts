import type { Graphics } from "pixi.js";
import { orientedRect, pointInPoly } from "../game/math";
import { Rng } from "../game/rng";
import type { Lot } from "../structure/types";
import { walkRects } from "../world/residentialAccess";
import type { RoadMeshQuad } from "../world/roads";
import type { Town } from "../world/town";
import { drawGroundPoly, drawIsoBox, drawOrientedGround, drawWorldPoly, headingOffset } from "./drawIso";
import { illuminate } from "./lighting";
import { shade } from "./palette";

const surfaces = { concrete: 0xb6aea1, asphalt: 0x565455, gravel: 0xa5947e, brick: 0xb67455, earth: 0xa37953 };

/** Paint the ribbon itself. The public-road clip also applies to the tread,
 * masonry and wear, so no stripe or pebble escapes into the street. */
export function drawResidentialDrive(g: Graphics, q: RoadMeshQuad, lot: Lot, town: Town) {
  const { maintenance, age, seed } = lot.household!;
  const { material, oil, tires } = lot.access!;
  const { x, y, w, d, z, heading, poly } = q;
  const snow = town.groundCondition === "snow", damp = town.climate.geography.aridity < .35;
  const rough = maintenance === "neglected" || maintenance === "weathered";
  const gravel = material === "gravel" || material === "earth", paved = material === "concrete" || material === "brick";
  const fromHome = Math.hypot(x - lot.arrivalX, y - lot.arrivalY);
  const rng = new Rng(seed ^ Math.floor(fromHome * 8913));
  const newSection = maintenance === "renovating" && fromHome < 1.35;
  const fresh = newSection || (!rough && (maintenance === "immaculate" || age === "new"));
  const base = snow ? 0xd6e0e5 : material === "asphalt" ? fresh ? 0x424245 : rough ? 0x686565 : surfaces.asphalt :
    material === "concrete" && fresh ? 0xd3ccc0 : gravel && town.climate.geography.aridity > .7 ? 0xc9a579 :
    shade(surfaces[material], rng.range(rough ? .89 : .97, 1.04));
  const face = illuminate(base, .48);
  if (poly) drawWorldPoly(g, poly.map(p => ({ ...p, z })), face, 1);
  else drawOrientedGround(g, x, y, heading, w, d, face, 1, z);
  if (w < .24) return;
  const stamp = (a: number, b: number, length: number, width: number, color: number, alpha: number, tilt = 0) => {
    const p = headingOffset(x, y, heading, a, b);
    if (poly && !orientedRect(p.x, p.y, heading + tilt, length, width).every(c => pointInPoly(c.x, c.y, poly))) return;
    drawOrientedGround(g, p.x, p.y, heading + tilt, length, width, illuminate(color, .46), alpha, z);
  };
  const stain = 0x372f2a;
  if (paved && !snow) {
    stamp(w / 2 - .044, 0, .04, d - .02, stain, .46);
    stamp(w / 2 - .085, 0, .029, d - .025, 0xfff4d8, .45);
    if (material === "brick") {
      for (let i = 0; i < 4; i++) {
        const across = d * (i - 1.5) / 4;
        if (i) stamp(0, across - d / 8, w - .02, .028, stain, .58);
        stamp(w * (i % 2 ? -.18 : .18), across, .026, d / 4, stain, .55);
        stamp(0, across, w - .02, d / 4 - .04, i % 2 ? stain : 0xffe5b8, rng.range(.03, .16));
      }
    }
  } else if (gravel && !snow) {
    for (let i = 0; i < 8; i++) stamp(rng.range(-.39, .39) * w, rng.range(-.88, .88), rng.range(.05, .11),
      .066, i % 2 ? 0x665347 : 0xf2ddb4, material === "earth" ? .19 : .6);
  }
  for (const s of [-1, 1]) {
    const edge = s * (d / 2 - .081);
    stamp(0, edge, w - .02, .135, snow ? 0xffffff : gravel ? 0xeed9ab : stain, snow ? .65 : .23);
    if (gravel || rough || snow || !fresh) {
      const track = tires ? tires.offset + s * tires.halfTrack : s * .415;
      stamp(0, track, w - .02, .19, snow ? 0x728393 : gravel ? 0x64472e : stain,
        snow ? .38 : gravel ? .36 : rough ? .16 : .07);
    }
    if (rough && !snow && rng.chance(.44)) {
      stamp(.08, edge - s * .036, .22, .142, damp ? 0x606539 : 0x8b7949, .86, -.15);
      stamp(.035, edge - s * .107, .095, .094, 0xb5b164, .85);
    }
  }
  if (snow || w < .68) return;
  if (rough && !gravel && rng.chance(.32)) {
    if (paved) {
      stamp(-.05, .6, .48, .041, stain, .65, 1);
      stamp(-.14, .29, .26, .036, stain, .53, -1);
    } else {
      stamp(.05, -.48, w * .73, .57, 0x292831, .58);
      stamp(-.055, -.18, w * .44, .146, 0x3e3933, .6);
    }
  }
  if(material==="concrete" && !fresh && w>1.04){
    const y=d*.5-.22;
    stamp(.11,y,.52,.048,stain,.46,.21);
    stamp(-.26,y-.043,.28,.03,stain,.37,-.18);
    stamp(-.054,y-.11,.24,.024,stain,.4,1.07);
  }
  if (oil) {
    const along = (oil.x - x) * Math.cos(heading) + (oil.y - y) * Math.sin(heading);
    const across = (oil.y - y) * Math.cos(heading) - (oil.x - x) * Math.sin(heading);
    if (Math.abs(along) <= w / 2 && Math.abs(across) < d / 2 - .28) {
      const a = Math.max(.21 - w / 2, Math.min(along, w / 2 - .21));
      for (let i = 0; i < 4; i++) stamp(a + rng.range(-.05, .05), across + rng.range(-.17, .17),
        i ? .118 : .31, i ? .11 : .18, 0x251e28, .55);
    }
  }
}

/** Low, ground-supported steps survive demolition like the foundation. No
 * elevated fixtures or shadows are retained on this cached ground layer. */
export function drawResidentialEntry(g: Graphics, lot: Lot, snow: boolean) {
  const { paths, pathWidth, stoops, material, timber, apron } = lot.access!;
  const { community, maintenance, seed } = lot.household!;
  const brick = material === "brick", stones = community === "lakeside" || community === "rural";
  const rough = maintenance === "neglected";
  const pathsAndPads = paths.flatMap(p => walkRects(p, pathWidth));
  if (apron) pathsAndPads.unshift(apron);
  for (const r of pathsAndPads) {
    const { x, y, w, d } = r, pad = r === apron;
    const joint = stones && !pad ? .05 : .018;
    const base = snow ? 0xdde5e6 : pad ? surfaces[material] : brick ? 0xc48461 : stones ? 0xb1a186 : 0xc8beac;
    const len = !pad && (stones || brick) ? .52 : 1.14;
    const cols = Math.max(1, Math.round(w / len)), rows = Math.max(1, Math.round(d / len));
    const dx = w / cols, dy = d / rows;
    drawGroundPoly(g, x, y, w, d, illuminate(snow ? 0xa6b4bf : stones ? 0x807452 : 0x6e5c4b, .42));
    for (let a = 0; a < cols; a++) for (let b = 0; b < rows; b++) {
      const scale = ((seed + a * 5 + b * 7) % 11) * .013 + (rough ? .8 : .92);
      drawGroundPoly(g, x + a * dx + joint, y + b * dy + joint, dx - joint * 2, dy - joint * 2,
        illuminate(shade(base, scale), .42));
      if (!snow && rough && (a + b + seed) % 4 === 1) {
        drawGroundPoly(g, x + a * dx, y + b * dy, .16, .14, illuminate(0x758349, .45), .9);
      }
    }
  }
  for (const { x, y, w, d } of stoops) {
    const top = snow ? 0xd5e2e5 : timber ? 0xbb7e4f : brick ? 0xbb7352 : 0xc8bfae;
    const box = (width: number, depth: number, offset: number, h: number) =>
      drawIsoBox(g, x + (w - width) / 2, y + offset, width, depth, 0, h, top, shade(top, .66), shade(top, .78));
    box(w, d * .72, 0, .125);
    box(w - .09, d * .28, d * .72, .065);
    const detail = (width: number, depth: number, offset: number, color: number, z = .127) =>
      drawGroundPoly(g, x + (w - width) / 2, y + offset * d, width, depth, illuminate(color, .48), 1, z);
    if (timber) for (const t of [.22, .45, .66]) detail(w - .05, .023, t, 0x7e4d35);
    detail(w - .1, .037, .92, shade(top, 1.2), .066);
    detail(.67, d * .34, .13, 0x412f24);
    detail(.56, d * .22, .19, seed % 2 ? 0xb87842 : 0x795442);
  }
}
