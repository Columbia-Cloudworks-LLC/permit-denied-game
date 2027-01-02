import type { GeometryPoses } from './geometryPoses';
import { disc, stroke } from './effectPen';
import { flyingSheet } from './fractureDraw';
import type { FaceGraphics } from './solidFace';
import { illuminate } from "./lighting";
import { earcut, type Graphics } from "pixi.js";
import { ISO_W, ISO_H, ISO_Z } from "../game/constants";
import { isVapor } from "../fx/particles";
import type { WeatherFlake } from "../fx/seasonWeather";
import type { Bird, Particle, ParticleKind, Rubble } from "../structure/types";
import type { WeatherKind } from "../world/season";
import { worldToScreen } from "../world/iso";
import { drawOrientedIsoBox, PAL } from "./drawIso";
import { shade } from "./palette";

/** Centimetre pose steps stay under a pixel at street zoom, even on 2x displays. */
const poseStep = (v: number) => Math.round(v * 100);

export function debrisVersion(r: Rubble): string {
  return `${poseStep(r.x)}:${poseStep(r.y)}:${poseStep(r.elev)}:${poseStep(r.heading)}:${poseStep(r.pitch ?? 0)}:${r.w}:${r.d}:${r.thickness}:${r.damage}:${r.powder}:${r.tint}:${r.skin}:${r.material}:${r.shape}:${r.seed}`;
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
  if (p.shape === "sheet") return flyingSheet(g, p, fade);
  if (p.kind === "dust") {
    drawDustSpeck(g, p, fade, true);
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

// Only the synchronous mesh writer can share contour storage. Graphics
// retains its path and must receive independent coordinates.
const dustRing = new Array<number>(18), vaporRing = new Array<number>(20);
const directions = (count:number, frequency:number) => Array.from({length:count}, (_,k) => {
  const a = k * 2 * Math.PI * frequency / count;
  return {x:Math.cos(a), y:Math.sin(a)};
});
const dust = directions(9,1), waves = directions(9,3), ripples = directions(9,7);
const vapor = directions(10,1), curls = directions(10,3);
function drawDustSpeck(g: Graphics, p: Particle, fade: number, distant = false): void {
  const c = worldToScreen(p.x, p.y, p.z);
  const age = 1 - fade;
  const r = p.plume ? (14 + 53 * Math.sqrt(age)) * p.size : (4 + p.size * 9) * (.7 + age);
  const color = illuminate(p.tint ?? PAL.dust, .5 + Math.min(.5, p.z * .17));
  const fast = (g as FaceGraphics).overviewFaces;
  // Offset lobes give the cloud a thin fringe and a sunlit crown.
  const layers = distant ? 1 : p.plume ? 4 : 2;
  for (let j = 0; j < layers; j++) {
    const points = fast ? dustRing : new Array<number>(18);
    const x = c.x + j*r*.27*Math.sin(p.rot+j), y = c.y-r*j*.09;
    contourDust(points,p,x,y,r*(1-j*.15),p.rot+age*.7+j*.45);
    const tint = shade(color, .98 + j * .09);
    const alpha = p.plume ? (distant ? .22 : .07 + j * .045) * fade * fade : .135 * fade * fade;
    if (fast) fast.radial(points, x, y, tint, alpha);
    else g.poly(points).fill({color: tint, alpha});
  }
}

// Stream overview dust and chips directly into the instanced mesh. These
// packets have no path, local transform, per-piece tint or dependency on Pixi
// state. Painter order, the dust fan diagonal and Float32 rounding stay intact.
export function streamSpeck(p: Particle, offsetY: number, vertices: Float32Array, rgba: Uint32Array, at: number, poses?: GeometryPoses) {
  const x = (p.x-p.y)*ISO_W, y = (p.x+p.y)*ISO_H-p.z*ISO_Z;
  const fade = Math.min(1,p.life/p.maxLife);
  if (p.kind !== 'dust') {
    const wood = p.kind === 'wood';
    const len = wood ? .18 + p.size*.35 : .1 + p.size*.22;
    const wid = wood ? .05 + p.size*.08 : .07 + p.size*.12;
    const s = (len+wid)*ISO_W*.5;
    const color = (CHIP_COLORS[p.kind] ?? CONCRETE_CHIP).color;
    const left = x-s/2, top = y-s/4;
    vertices[at] = left; vertices[at+1] = top+offsetY;
    vertices[at+2] = x+s/2-left;
    if (poses) {
      vertices[at+3] = y+s/4-top;
      rgba[at+4] = packTint(color,.92*fade);
      return at+5;
    }
    vertices[at+3] = vertices[at+4] = 0; vertices[at+5] = y+s/4-top;
    vertices[at+6] = 0; vertices[at+7] = 1e30;
    rgba[at+8] = packTint(color,.92*fade);
    return at+9;
  }
  const age = 1-fade;
  const r = p.plume ? (14+53*Math.sqrt(age))*p.size : (4+p.size*9)*(.7+age);
  const tint = shade(illuminate(p.tint ?? PAL.dust,.5+Math.min(.5,p.z*.17)),.98);
  const color = packTint(tint,(p.plume ? .22 : .135)*fade*fade);
  const turn = p.rot + age*.7;
  if (poses) {
    // Fill the allocated texels directly while the coordinates and
    // angles are still local. There is no per-cloud payload object.
    const start = poses.cloud(x,y+offsetY), data = poses.data;
    data[start]=r;
    data[start+1]=turn;
    data[start+2]=.55+.12*Math.sin(p.rot);
    const a=3*turn+p.rot, b=7*turn+p.x;
    data[start+4]=.22*Math.cos(a);
    data[start+5]=-.22*Math.sin(a);
    data[start+6]=.13*Math.sin(b);
    data[start+7]=.13*Math.cos(b);
    // An impossible width marks a pose. Its integer index fits exactly
    // in a float for the full texture, including the last address.
    vertices[at] = poses.count-1;
    vertices[at+2] = -Infinity;
    rgba[at+4] = color;
    return at+5;
  }
  contourDust(dustRing,p,x,y,r,turn);
  for (let i=0; i<18; i+=4) {
    const b = i<16 ? i+2 : 0, d = i<16 ? i+4 : 0;
    vertices[at] = dustRing[i]; vertices[at+1] = dustRing[i+1]+offsetY;
    vertices[at+2] = dustRing[b]; vertices[at+3] = dustRing[b+1]+offsetY;
    vertices[at+4] = x; vertices[at+5] = y+offsetY;
    vertices[at+6] = dustRing[d]; vertices[at+7] = dustRing[d+1]+offsetY;
    rgba[at+8] = color;
    at += 9;
  }
  return at;
}

function packTint(rgb: number, alpha: number) {
  return ((alpha*255)<<24) | ((rgb&255)<<16) | (rgb&65280) | (rgb>>>16);
}

function contourDust(points: number[], p: Particle, x: number, y: number, r: number, turn: number) {
  const stretch = .55 + .12*Math.sin(p.rot);
  const ux = Math.cos(turn), uy = Math.sin(turn);
  const ax = Math.cos(3*turn+p.rot), ay = Math.sin(3*turn+p.rot);
  const bx = Math.cos(7*turn+p.x), by = Math.sin(7*turn+p.x);
  for (let k=0; k<9; k++) {
    const a=dust[k], b=waves[k], e=ripples[k];
    const d = r*(1 + .22*(ax*b.x-ay*b.y) + .13*(by*e.x+bx*e.y));
    points[k*2] = x+d*(ux*a.x-uy*a.y);
    points[k*2+1] = y+d*(uy*a.x+ux*a.y)*stretch;
  }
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
  if (p.shape && p.shape !== "sheet") {
    const color=p.tint!, strip=p.shape==='strip', ticket=p.shape==='ticket';
    return {color,dark:shade(color,.6),len:strip ? .6 : ticket ? .32 : .24,wid:strip || ticket ? .1 : .24};
  }
  if (p.paper) return {color:0xfff6d9, dark:0xc4bda8, len:.28, wid:.21};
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
  const trail=(.022+.017*Math.sin(p.rot+p.vz*5))*(.5+fade*.75);
  const b = worldToScreen(p.x - p.vx * trail, p.y - p.vy * trail, p.z - p.vz * trail + 7*trail*trail);
  stroke(g,a.x,a.y,b.x,b.y,3.1,p.kind === "arc" ? ARC_GLOW : SPARK_GLOW,.52*fade,true);
  stroke(g,a.x,a.y,b.x,b.y,1.12,SPARK_CORE,fade,true);
}

/** Uneven curls with a dissolving fringe. Reuse the same path for overview smoke. */
function drawVapor(g: Graphics, p: Particle, fade: number, scale = 1): void {
  if (!isVapor(p.kind)) return;
  const { color, alpha } = VAPOR[p.kind];
  const c = worldToScreen(p.x, p.y, p.z);
  const fast = (g as FaceGraphics).overviewFaces;
  const size=(4+p.size*13)*(1+(1-fade)*1.75)*scale;
  for(let j=0;j<(scale<1?1:4);j++) {
    const turn=p.rot*.4+j*2.2+fade;
    const points = fast ? vaporRing : new Array<number>(20);
    const x = c.x+size*.43*Math.sin(turn), y = c.y-size*(.27*j+.18*Math.cos(turn));
    const ux=Math.cos(turn), uy=Math.sin(turn), ax=Math.cos(turn*4), ay=Math.sin(turn*4);
    for(let k=0;k<10;k++) {
      const a=vapor[k], b=curls[k];
      const r=size*(.74-.083*j)*(1+.18*(ax*b.x-ay*b.y));
      points[k*2] = x+(ux*a.x-uy*a.y)*r;
      points[k*2+1] = y+(uy*a.x+ux*a.y)*r*.79;
    }
    const tint=shade(p.tint ?? color,.97+.17*j);
    const opacity=alpha*fade*fade*(.34+j*.05);
    if(fast) fast.radial(points,x,y,tint,opacity);
    else g.poly(points).fill({color:tint,alpha:opacity});
  }
}

const tongue = [-.6,-.23,-.79,.31,-.44,.23,-.31,.72,-.54,1.37,.1,1.02,.18,.47,.54,.88,
  .43,.36,.63,.06,.24,-.44,-.24,-.48];
const heart = [-.34,-.08,-.08,.22,-.12,.69,.34,.05,.14,-.26];
const outer = new Array<number>(tongue.length), inner = new Array<number>(heart.length);

// Translation, shear and positive scale preserve the triangle order of
// these two fixed silhouettes. Screen y is inverted before tessellation.
const bodyTriangles = earcut(tongue.map((v,i)=>i%2 ? -v : v));
const heartTriangles = earcut(heart.map((v,i)=>i%2 ? -v : v));

function flameContour(g: Graphics, pattern: number[], ring: number[], x: number, y: number, r: number,
  bend: number, color: number, alpha: number) {
  const fast = (g as FaceGraphics).overviewFaces;
  const path = fast ? ring : new Array<number>(pattern.length);
  for (let i=0; i<path.length; i+=2) {
    path[i]=x+r*(pattern[i]+bend*pattern[i+1]);
    path[i+1]=y-r*pattern[i+1];
  }
  if (fast) fast.polygon(path,color,alpha,pattern === tongue ? bodyTriangles : heartTriangles);
  else g.poly(path).fill({color,alpha});
}

/** A tongue of flame: an orange body with a yellow heart that shrinks and reddens as it burns out. */
function drawFlame(g: Graphics, p: Particle, fade: number, scale = 1): void {
  const c = worldToScreen(p.x, p.y, p.z);
  const r = (4 + p.size * 15) * (0.45 + fade * 0.75) * scale;
  const bend = Math.sin(p.rot + 6 * fade) * .44;
  flameContour(g,tongue,outer,c.x,c.y,r,bend,fade>.45 ? FLAME_BODY : FLAME_EMBER,.82*Math.min(1,fade*1.6));
  if (fade >= .3) flameContour(g,heart,inner,c.x,c.y,r,bend,FLAME_HEART,.9*fade);
}

export function drawParticle(g: Graphics, p: Particle): void {
  const fade = Math.min(1, p.life / p.maxLife);
  if (p.shape === "sheet") return flyingSheet(g, p, fade);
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
  if (p.shape==='ball' || p.shape==='drop') {
    const a=worldToScreen(p.x,p.y,p.z), r=p.shape==='ball'?3.5:1.65;
    disc(g,a.x,a.y,r,r,p.tint!,Math.min(1,fade*3));
    disc(g,a.x-r*.3,a.y-r*.3,r*.32,r*.32,0xffffff,fade);
    return;
  }
  const { color, dark, len, wid } = particleChip(p);
  if (p.kind === "crop") {
    drawOrientedIsoBox(g, p.x, p.y, p.rot, len, wid, p.z, Math.max(0.03, p.size * 0.12), color, dark, shade(color, 0.8), 0.88 * fade, false, p.paper && !p.settled ? Math.sin(p.rot*3) : 0);
    return;
  }
  drawOrientedIsoBox(g, p.x, p.y, p.rot, len, wid, p.z, p.shape==="foam" ? .24 : Math.max(.055, p.size * .27), color, dark, shade(color,.8), .92 * fade, false, p.settled ? 0 : Math.sin(p.rot) * .85);
}

export { drawSpotter } from './scenery/air';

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
