import type { FaceGraphics } from './solidFace';
import { farms } from "./farms/registry";
import { drawYardRubble } from "./yardBreakDraw";
import { daylight, illuminate } from "./lighting";
import type { Graphics } from "pixi.js";
import { ISO_W } from "../game/constants";
import { Rng } from "../game/rng";
import { isVapor } from "../fx/particles";
import type { WeatherFlake } from "../fx/seasonWeather";
import type { Bird, Particle, ParticleKind, Rubble } from "../structure/types";
import type { WeatherKind } from "../world/season";
import { worldToScreen } from "../world/iso";
import { cellColors, drawOrientedGround, drawOrientedIsoBox, drawWorldPoly, PAL } from "./drawIso";
import { shade } from "./palette";

/** Centimetre pose steps stay under a pixel at street zoom, even on 2x displays. */
const poseStep = (v: number) => Math.round(v * 100);

export function debrisVersion(r: Rubble): string {
  return `${poseStep(r.x)}:${poseStep(r.y)}:${poseStep(r.elev)}:${poseStep(r.heading)}:${r.w}:${r.d}:${r.thickness}:${r.damage}`;
}

export function settledParticleVersion(p: Particle): string {
  const fade = Math.min(1, p.life / p.maxLife);
  return `${p.kind}:${poseStep(p.x)}:${poseStep(p.y)}:${poseStep(p.z)}:${poseStep(p.rot)}:${p.size}:${p.tint}:${Math.round(fade * 32)}`;
}

/** `w` runs along the flake's heading and stretches with its `len`; `h` is a falling streak's height. */
interface FlakeStyle { color: number; w: number; d: number; h?: number; alpha?: number }
const FLAKE_STYLE: Partial<Record<WeatherKind, FlakeStyle>> = {
  rain: { color: 0x9eb4c4, w: 0.05, d: 0.16 },
  leaves: { color: 0xc47a32, w: 0.12, d: 0.08 },
  // Haboob sheets: long translucent ochre streaks lying on the wind.
  dust: { color: 0xc9a06a, w: 0.7, d: 0.1, h: 0.03, alpha: 0.34 },
  // Monsoon and squall rain falls as tall warm-grey streaks.
  downpour: { color: 0xa9b6bd, w: 0.03, d: 0.05, h: 0.5, alpha: 0.5 },
  // Heat haze: pale bands hugging the ground.
  shimmer: { color: 0xfff2d0, w: 1.1, d: 0.05, h: 0.01, alpha: 0.14 },
};
const SNOW_FLAKE: FlakeStyle = { color: 0xf4f7fb, w: 0.12, d: 0.08 };

export function drawWeatherFlake(g: Graphics, flake: WeatherFlake): void {
  const style = FLAKE_STYLE[flake.kind] ?? SNOW_FLAKE;
  const { color } = style;
  drawOrientedIsoBox(g, flake.x, flake.y, flake.heading, style.w * flake.len, style.d, flake.z, style.h ?? 0.04, color, color, color, style.alpha ?? 0.7);
}

/** Dust this faded is under a tenth of opacity, which overview zoom shrinks to a couple of pixels. */
const SPECK_DUST_FADE = 0.2;

export function particleBelowSpeck(p: Particle): boolean {
  return p.kind === "dust" && p.life / p.maxLife < SPECK_DUST_FADE;
}

/**
 * Overview LOD: the contact shadow is under a pixel and a chip is a speck, so each
 * particle is one fill in its lit face colour at the same screen spot.
 */
export function drawParticleSpeck(g: Graphics, p: Particle): void {
  const fade = Math.min(1, p.life / p.maxLife);
  if (p.kind === "dust") {
    drawDustSpeck(g, p, fade);
    return;
  }
  if (isVapor(p.kind)) {
    drawVapor(g, p, fade, 0.6);
    return;
  }
  if (p.kind === "flame") {
    drawFlame(g, p, fade, 0.6);
    return;
  }
  const c = worldToScreen(p.x, p.y, p.z);
  const { color, len, wid } = particleChip(p);
  const s = (len + wid) * ISO_W * 0.5;
  const fast = (g as FaceGraphics).overviewFaces;
  if (fast) return fast.quad(c.x-s/2,c.y-s/4,c.x+s/2,c.y-s/4,c.x-s/2,c.y+s/4,color,(p.kind === "crop" ? 0.88 : 0.92)*fade);
  g.rect(c.x - s / 2, c.y - s / 4, s, s / 2);
  g.fill({ color, alpha: (p.kind === "crop" ? 0.88 : 0.92) * fade });
}

function drawDustSpeck(g: Graphics, p: Particle, fade: number): void {
  const c = worldToScreen(p.x, p.y, p.z);
  const r = 5 + p.size * 10;
  const color = illuminate(p.tint ?? PAL.dust, .38 + Math.min(.6, Math.max(0, p.z) * .19));
  const fast = (g as FaceGraphics).overviewFaces;
  if (fast) return fast.quad(c.x-r/2,c.y-r/2,c.x+r/2,c.y-r/2,c.x-r/2,c.y+r/2,color,.32*fade);
  g.rect(c.x - r / 2, c.y - r / 2, r, r);
  g.fill({ color, alpha: 0.32 * fade });
}

const CHIP_COLORS: Partial<Record<ParticleKind, { color: number; dark: number }>> = {
  wood: { color: PAL.wood, dark: PAL.woodDark },
  brick: { color: PAL.brick, dark: PAL.brickDark },
  metal: { color: PAL.metal, dark: PAL.metalDark },
  glass: { color: 0xa8c4d0, dark: PAL.concreteDark },
  spark: { color: 0xffc860, dark: 0xff8a24 },
  arc: { color: 0xd8ecff, dark: 0x6fa8ff },
};
const CONCRETE_CHIP = { color: PAL.concrete, dark: PAL.concreteDark };
const SPARK_CORE = 0xfffbe8;
const SPARK_GLOW = 0xffa630;
const ARC_GLOW = 0x5aa2ff;
const FLAME_BODY = 0xff8a1e;
const FLAME_EMBER = 0xd9461a;
const FLAME_HEART = 0xffe27a;
const VAPOR = { steam: { color: 0xf1f6f7, alpha: 0.5 }, soot: { color: 0x2a2521, alpha: 0.58 } } as const;

function particleChip(p: Particle): { color: number; dark: number; len: number; wid: number } {
  if (p.kind === "crop") {
    const color = p.tint ?? 0xd4c44a;
    return { color, dark: shade(color, 0.65), len: 0.09 + p.size * 0.18, wid: 0.04 + p.size * 0.06 };
  }
  const { color, dark } = CHIP_COLORS[p.kind] ?? CONCRETE_CHIP;
  // Splinters run long and thin; masonry and metal break into squatter chips.
  const len = p.kind === "wood" ? 0.18 + p.size * 0.35 : 0.1 + p.size * 0.22;
  const wid = p.kind === "wood" ? 0.05 + p.size * 0.08 : 0.07 + p.size * 0.12;
  return { color, dark, len, wid };
}

/** A hot streak along its flight, a white core over an orange glow, with no ground shadow. */
function drawSpark(g: Graphics, p: Particle, fade: number): void {
  const a = worldToScreen(p.x, p.y, p.z);
  const b = worldToScreen(p.x - p.vx * 0.06, p.y - p.vy * 0.06, p.z - p.vz * 0.06);
  g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color: p.kind === "arc" ? ARC_GLOW : SPARK_GLOW, width: 4.5, alpha: 0.6 * fade, cap: "round" });
  g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color: SPARK_CORE, width: 1.8, alpha: fade, cap: "round" });
}

/** Steam and soot billow: one soft six-sided puff that swells as it thins out. */
function drawVapor(g: Graphics, p: Particle, fade: number, scale = 1): void {
  if (!isVapor(p.kind)) return;
  const { color, alpha } = VAPOR[p.kind];
  const c = worldToScreen(p.x, p.y, p.z);
  const r = (5 + p.size * 16) * (1 + (1 - fade) * 1.3) * scale;
  const points = [c.x - r, c.y, c.x - r * 0.5, c.y - r * 0.7, c.x + r * 0.5, c.y - r * 0.7, c.x + r, c.y, c.x + r * 0.5, c.y + r * 0.6, c.x - r * 0.5, c.y + r * 0.6];
  const fast = (g as FaceGraphics).overviewFaces;
  if (fast) return fast.polygon(points, p.tint ?? color, alpha * fade);
  g.poly(points).fill({ color: p.tint ?? color, alpha: alpha * fade });
}

/** A tongue of flame: an orange body with a yellow heart that shrinks and reddens as it burns out. */
function drawFlame(g: Graphics, p: Particle, fade: number, scale = 1): void {
  const c = worldToScreen(p.x, p.y, p.z);
  const r = (4 + p.size * 15) * (0.45 + fade * 0.75) * scale;
  g.poly([c.x - r * 0.75, c.y + r * 0.35, c.x - r * 0.45, c.y - r * 0.5, c.x, c.y - r * 1.35, c.x + r * 0.45, c.y - r * 0.5, c.x + r * 0.75, c.y + r * 0.35, c.x, c.y + r * 0.7]);
  g.fill({ color: fade > 0.45 ? FLAME_BODY : FLAME_EMBER, alpha: 0.82 * Math.min(1, fade * 1.6) });
  if (fade < 0.3) return;
  const h = r * 0.5;
  g.poly([c.x - h * 0.7, c.y + h * 0.5, c.x, c.y - h * 1.2, c.x + h * 0.7, c.y + h * 0.5]);
  g.fill({ color: FLAME_HEART, alpha: 0.9 * fade });
}

export function drawParticle(g: Graphics, p: Particle): void {
  const fade = Math.min(1, p.life / p.maxLife);
  if (p.kind === "flame") {
    drawFlame(g, p, fade);
    return;
  }
  if (p.kind === "spark" || p.kind === "arc") {
    drawSpark(g, p, fade);
    return;
  }
  if (isVapor(p.kind)) {
    drawVapor(g, p, fade);
    return;
  }
  // A dust puff is translucent and casts nothing worth drawing.
  if (p.kind === "dust") {
    drawDustSpeck(g, p, fade);
    return;
  }
  // The contact shadow is a few pixels; a rect tessellates to two triangles where an ellipse takes dozens.
  const s = worldToScreen(p.x, p.y, 0);
  const fast = (g as FaceGraphics).overviewFaces;
  if (fast) fast.quad(s.x-3,s.y-1.4,s.x+3,s.y-1.4,s.x-3,s.y+1.4,PAL.shadow,.2*fade);
  else g.rect(s.x - 3, s.y - 1.4, 6, 2.8).fill({ color: PAL.shadow, alpha: 0.2 * fade });
  const { color, dark, len, wid } = particleChip(p);
  if (p.kind === "crop") {
    drawOrientedIsoBox(g, p.x, p.y, p.rot, len, wid, p.z, Math.max(0.03, p.size * 0.12), color, dark, shade(color, 0.8), 0.88 * fade);
    return;
  }
  drawOrientedIsoBox(g, p.x, p.y, p.rot, len, wid, p.z, Math.max(0.04, p.size * 0.2), color, dark, color, 0.92 * fade);
}

type Tone = ReturnType<typeof cellColors>;

const MORTAR = 0xb9a48c;
const RAW_WOOD = 0xe2b877;
const REBAR = 0x5a3526;
const RUST = 0x8a5234;
const SHARD = 0xc4e4ec;

const toned = (c: Tone, m: number): Tone => ({ top: shade(c.top, m), left: shade(c.left, m), right: shade(c.right, m) });
const flat = (color: number): Tone => ({ top: color, left: shade(color, 0.62), right: shade(color, 0.8) });

/** One box of a body, placed in the body's own frame (along, across) and turned from its heading. */
function part(g: Graphics, r: Rubble, along: number, across: number, turn: number, w: number, d: number, z: number, h: number, c: Tone, alpha = 1): void {
  const fx = Math.cos(r.heading), fy = Math.sin(r.heading);
  drawOrientedIsoBox(g, r.x + fx * along - fy * across, r.y + fy * along + fx * across, r.heading + turn, w, d, r.elev + z, h, c.top, c.left, c.right, alpha);
}

/**
 * A body reads as what it broke off: bonded brick with mortar, concrete with rebar, bent steel,
 * split timber, flat glass shards. Shape and tone come from the body's seed, so a piece keeps
 * its look while it tumbles and rests.
 */
export function drawDebris(g: Graphics, r: Rubble): void {
  const rng = new Rng(r.seed);
  const h = Math.max(0.05, r.thickness);
  if (r.skin !== "default" && farms?.wreck(g, r)) return;
  if (r.skin === 'porcelain' || r.skin === 'drum') {
    const p = worldToScreen(r.x, r.y, r.elev + h);
    const w = Math.max(4, r.w * 14);
    part(g,r,-r.w*.32,0,0,r.w*.32,r.d,0,h+.24,flat(0xdcded5));
    g.ellipse(p.x,p.y,w,w*.59).fill(0xfff9eb);
    g.ellipse(p.x,p.y,w*.69,w*.38).fill(r.skin === 'drum' ? 0x344958 : 0x76a7b5);
    return;
  }
  if (r.skin === 'icebox' || r.skin === 'drawer') {
    const enamel = r.skin === 'icebox' ? 0xeee8da : 0x778879;
    part(g,r,0,0,0,r.w,r.d,0,h,flat(0x414844));
    for (const i of [-1,1]) {
      part(g,r,i*r.w*.25,0,i*.08,r.w*.46,r.d,h,.05,flat(enamel));
      part(g,r,i*r.w*.25,r.d*.26,0,r.w*.22,.04,h+.05,.04,flat(0x40474b));
    }
    return;
  }
  if (r.skin === 'cushion' || r.skin === 'mattress') {
    const cloth = r.skin === 'cushion' ? 0xc36342 : 0xebe1c7;
    part(g,r,0,0,0,r.w,r.d,0,h,flat(shade(cloth,.7)));
    part(g,r,0,0,0,r.w*.94,r.d*.95,h,.08,flat(cloth));
    for (const i of [-1,1]) part(g,r,i*r.w*.22,0,0,.06,.06,h+.08,.012,flat(shade(cloth,.65)));
    return;
  }
  if (r.material === "glass") return drawGlassDebris(g, r, rng);
  if (r.elev < .3) drawOrientedGround(g, r.x, r.y, r.heading, r.w * 1.1, r.d * 1.1, daylight().shade, .23);
  if (r.skin === "roofing") return drawRoofingDebris(g, r, h, rng);
  if (r.skin !== "default" && drawYardRubble(g, r)) return;
  if (r.skin === "log") return drawLog(g, r, h, rng);
  if (r.skin === "leaf") return drawBough(g, r, h, rng);
  if (r.skin === "fruit") return part(g, r, 0, 0, 0, r.w, r.d, 0, h, flat(r.tint ?? PAL.wood));
  const stock = r.tint === undefined ? cellColors(r.material, true) : { top: r.tint, left: shade(r.tint, 0.62), right: shade(r.tint, 0.8) };
  const c = toned(stock, rng.range(0.84, 1.14));
  if (r.material === "brick") drawBrickDebris(g, r, h, rng, c);
  else if (r.material === "concrete") drawConcreteDebris(g, r, h, rng, c);
  else if (r.material === "metal") drawSteelDebris(g, r, h, rng, c);
  else drawTimberDebris(g, r, h, rng, c);
}

const ROOFING_DEBRIS = {
  metal: { top: PAL.roofMetal, edge: PAL.metalDark, under: PAL.metalDark, underDark: PAL.metal },
  shingle: { top: PAL.roofShingle, edge: PAL.roofShingleDark, under: PAL.wood, underDark: PAL.woodDark },
};

/** A torn roof panel: decking under its covering, and on shingles sometimes a folded flap. */
function drawRoofingDebris(g: Graphics, r: Rubble, h: number, rng: Rng): void {
  const metal = r.material === "metal";
  const { top, edge, under, underDark } = r.tint !== undefined
    ? { top: r.tint, edge: shade(r.tint, 0.62), under: shade(r.tint, 0.5), underDark: shade(r.tint, 0.38) }
    : metal ? ROOFING_DEBRIS.metal : ROOFING_DEBRIS.shingle;
  part(g, r, 0, 0, 0, r.w, r.d, 0, Math.max(0.04, h * 0.45), { top: under, left: underDark, right: under }, 0.95);
  part(g, r, 0, 0, 0, r.w * 0.9, r.d * 0.86, h * 0.28, Math.max(0.05, h * 0.72), { top, left: edge, right: edge });
  if (metal || rng.next() <= 0.55) return;
  part(g, r, r.w * 0.28, 0, rng.range(-0.18, 0.18), r.w * 0.26, r.d * 0.2, h * 0.55, h * 0.28,
    { top: PAL.roofShingleDark, left: PAL.woodDark, right: PAL.roofShingle });
}

/** Bonded courses on a mortar bed, lying in their own mortar dust; fragments are single bricks and bats. */
function drawBrickDebris(g: Graphics, r: Rubble, h: number, rng: Rng, c: Tone): void {
  if (r.layer === "fragment") {
    part(g, r, 0, 0, 0, r.w, r.d, 0, h, c);
    return;
  }
  drawOrientedGround(g, r.x, r.y, r.heading + 0.4, r.w * 1.5, r.d * 1.7, MORTAR, 0.2);
  part(g, r, 0, 0, 0, r.w, r.d, 0, h * 0.45, c);
  part(g, r, 0, 0, 0, r.w * 0.97, r.d * 0.97, h * 0.45, h * 0.1, flat(MORTAR));
  part(g, r, rng.range(-0.1, 0.1) * r.w, 0, rng.range(-0.18, 0.18), r.w * rng.range(0.55, 0.9), r.d * 0.94, h * 0.55, h * 0.45, toned(c, rng.range(0.9, 1.12)));
  if (rng.next() > 0.4) part(g, r, rng.range(-0.3, 0.3) * r.w, rng.range(-0.3, 0.3) * r.d, rng.range(-1.2, 1.2), 0.2, 0.1, h, 0.07, toned(c, 1.16));
}

/** A slab lump with a paler broken face on top and bent rebar out of one end. */
function drawConcreteDebris(g: Graphics, r: Rubble, h: number, rng: Rng, c: Tone): void {
  part(g, r, 0, 0, 0, r.w * rng.range(0.85, 1.05), r.d * rng.range(0.75, 1), 0, h, c);
  if (r.layer === "fragment") return;
  part(g, r, rng.range(-0.16, 0.16) * r.w, rng.range(-0.16, 0.16) * r.d, rng.range(-0.6, 0.6), r.w * rng.range(0.35, 0.6), r.d * rng.range(0.3, 0.55), h, h * rng.range(0.2, 0.45), toned(c, 1.14));
  const end = rng.next() > 0.5 ? 1 : -1;
  for (let i = 0; i < 2; i++) {
    const len = rng.range(0.22, 0.42);
    part(g, r, end * (r.w + len) * 0.5, (i - 0.5) * r.d * 0.5, rng.range(-0.45, 0.45), len, 0.035, h * rng.range(0.3, 0.7), 0.035, flat(REBAR));
  }
}

/** A girder bent at a kink, a buckled ribbed sheet, or a torn plate; some pieces have rusted. */
function drawSteelDebris(g: Graphics, r: Rubble, h: number, rng: Rng, c: Tone): void {
  if (rng.next() > 0.7) c = flat(RUST);
  if (r.shape === "panel") {
    for (let i = 0; i < 3; i++) part(g, r, 0, (i - 1) * r.d * 0.32, rng.range(-0.07, 0.07), r.w, r.d * 0.3, i === 1 ? h * 0.7 : 0, h, toned(c, i === 1 ? 1.18 : 0.92));
    return;
  }
  if (r.shape !== "beam") {
    part(g, r, 0, 0, 0, r.w, r.d, 0, h, c);
    return;
  }
  const kink = rng.range(0.25, 0.75) * (rng.next() > 0.5 ? 1 : -1);
  const a = r.w * rng.range(0.4, 0.62), b = r.w - a;
  part(g, r, (a - r.w) * 0.5, 0, 0, a, r.d, 0, h, c);
  part(g, r, (a - r.w) * 0.5, 0, 0, a, r.d * 0.34, h, h * 0.5, toned(c, 1.2));
  part(g, r, a - r.w * 0.5 + Math.cos(kink) * b * 0.5, Math.sin(kink) * b * 0.5, kink, b, r.d, 0, h, toned(c, 1.1));
}

/** A plank with one end split into pale splinters, boards sprung apart, or a short split block. */
function drawTimberDebris(g: Graphics, r: Rubble, h: number, rng: Rng, c: Tone): void {
  if (r.shape === "panel") {
    for (let i = 0; i < 3; i++) part(g, r, rng.range(-0.07, 0.07) * r.w, (i - 1) * r.d * 0.36, rng.range(-0.1, 0.1), r.w * rng.range(0.78, 1), r.d * 0.3, i * h * 0.15, h * 0.7, toned(c, 0.9 + i * 0.1));
    return;
  }
  part(g, r, 0, 0, 0, r.w, r.d, 0, h, c);
  const end = rng.next() > 0.5 ? 1 : -1;
  const raw = flat(RAW_WOOD);
  for (let i = -1; i <= 1; i++) {
    const len = rng.range(0.1, 0.24);
    part(g, r, end * (r.w + len) * 0.5, i * r.d * 0.36, i * end * 0.3 + rng.range(-0.1, 0.1), len, r.d * 0.26, h * 0.2, h * 0.55, raw);
  }
}

/**
 * A felled trunk in the round: a wide belly between a narrower foot and back, in its own bark,
 * with pale heartwood where it broke at the butt and a ring of darker bark every so often.
 */
function drawLog(g: Graphics, r: Rubble, h: number, rng: Rng): void {
  const bark = toned(flat(r.tint ?? PAL.woodDark), rng.range(0.92, 1.08));
  part(g, r, 0, 0, 0, r.w, r.d * 0.62, 0, h * 0.3, toned(bark, 0.8));
  part(g, r, 0, 0, 0, r.w, r.d, h * 0.22, h * 0.5, bark);
  part(g, r, 0, 0, 0, r.w, r.d * 0.62, h * 0.68, h * 0.32, toned(bark, 1.1));
  for (let ring = 1, rings = Math.floor(r.w / 1.5); ring <= rings; ring++) {
    part(g, r, -r.w / 2 + ring * (r.w / (rings + 1)), 0, 0, 0.06, r.d * 1.02, h * 0.21, h * 0.52, toned(bark, 0.84));
  }
  // The butt end, where it tore off the stump.
  part(g, r, -r.w / 2 - 0.02, 0, 0, 0.05, r.d * 0.7, h * 0.24, h * 0.5, flat(RAW_WOOD));
  part(g, r, -r.w / 2 - 0.03, 0, 0, 0.05, r.d * 0.3, h * 0.38, h * 0.22, toned(flat(RAW_WOOD), 0.78));
}

/** A broken bough or frond: a few overlapping leaf masses on a stick. */
function drawBough(g: Graphics, r: Rubble, h: number, rng: Rng): void {
  const leaf = flat(r.tint ?? 0x4a7a32);
  part(g, r, 0, 0, 0, r.w * 0.9, 0.06, 0, 0.06, flat(PAL.woodDark));
  for (let i = 0; i < 3; i++) {
    part(g, r, (i - 1) * r.w * 0.28, rng.range(-0.12, 0.12) * r.d, rng.range(-0.5, 0.5), r.w * rng.range(0.36, 0.5), r.d * rng.range(0.6, 0.95), 0.03 + i * 0.03, h * rng.range(0.9, 1.6), toned(leaf, 0.86 + i * 0.1));
  }
}

/** Flat, see-through shards with one bright facet catching the light; no shadow. */
function drawGlassDebris(g: Graphics, r: Rubble, rng: Rng): void {
  const z = r.elev + 0.02;
  for (let i = 0; i < 3; i++) {
    const a = rng.range(0, Math.PI * 2), len = Math.max(0.14, r.w) * rng.range(0.5, 1), wid = len * rng.range(0.22, 0.45);
    const x = r.x + rng.range(-0.5, 0.5) * r.w, y = r.y + rng.range(-0.5, 0.5) * r.d;
    const ax = Math.cos(a), ay = Math.sin(a);
    drawWorldPoly(g, [{ x: x + ax * len, y: y + ay * len, z }, { x: x - ay * wid, y: y + ax * wid, z }, { x: x + ay * wid, y: y - ax * wid, z }], i ? SHARD : 0xffffff, i ? 0.55 : 0.85);
  }
}

/** The spotter helicopter: a hull, a tail boom and a rotor disc, with its shadow on the ground under it. */
export function drawSpotter(g: Graphics, s: { x: number; y: number; z: number; heading: number; rotor: number }): void {
  const c = worldToScreen(s.x, s.y, s.z), shade = worldToScreen(s.x, s.y, 0);
  const nose = worldToScreen(s.x + Math.cos(s.heading), s.y + Math.sin(s.heading), s.z);
  const dx = nose.x - c.x, dy = nose.y - c.y, l = Math.hypot(dx, dy) || 1, ux = dx / l, uy = dy / l;
  g.ellipse(shade.x, shade.y, 16, 7).fill({ color: 0x000000, alpha: 0.2 });
  g.moveTo(c.x - ux * 6, c.y - uy * 6).lineTo(c.x - ux * 26, c.y - uy * 26 - 3).stroke({ color: 0x263026, width: 3 });
  g.ellipse(c.x, c.y, 12, 6.5).fill(0x34402f);
  g.ellipse(c.x + ux * 6, c.y + uy * 6 - 1, 5, 3.4).fill(0x9fc4d0);
  g.ellipse(c.x, c.y - 8, 24, 9).fill({ color: 0xdfe6e0, alpha: 0.16 });
  const bx = Math.cos(s.rotor) * 24, by = Math.sin(s.rotor) * 9;
  g.moveTo(c.x - bx, c.y - 8 - by).lineTo(c.x + bx, c.y - 8 + by).stroke({ color: 0x1b211f, width: 2, alpha: 0.75 });
}

const BAT_COLOR = 0x1c1a22;

export function drawBird(g: Graphics, bird: Bird): void {
  const c = worldToScreen(bird.x, bird.y, bird.z);
  if (bird.bat) {
    // Two scalloped wings that beat: up on one half of the stroke, down on the other.
    const beat = Math.sin(bird.life * 26 + bird.x) * 2.2;
    g.poly([c.x - 4, c.y - beat, c.x - 1.5, c.y - 0.6, c.x, c.y + 0.4, c.x + 1.5, c.y - 0.6, c.x + 4, c.y - beat, c.x + 1.6, c.y + 1.2, c.x, c.y + 0.9, c.x - 1.6, c.y + 1.2]);
    g.fill({ color: BAT_COLOR, alpha: Math.min(0.9, bird.life) });
    return;
  }
  g.poly([c.x, c.y, c.x + 6, c.y - 2, c.x + 2, c.y + 1]);
  g.fill({ color: PAL.bird, alpha: Math.min(1, bird.life) });
}
