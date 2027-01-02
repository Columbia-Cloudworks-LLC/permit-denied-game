import type { Graphics } from 'pixi.js';
import { currentGround } from './groundProjection';
import type { FaceGraphics } from './solidFace';
import { ISO_H, ISO_W, ISO_Z } from '../game/constants';
import { Rng } from '../game/rng';
import type { Rubble } from '../structure/types';
import { cellColors, drawOrientedIsoBox, drawWorldPoly, PAL } from './drawIso';
import { farms } from './farms/registry';
import { daylight, illuminate } from './lighting';
import { shade } from './palette';
import { drawYardRubble } from './yardBreakDraw';

type Tone = ReturnType<typeof cellColors>;

const MORTAR = 0xb9a48c;
const RAW_WOOD = 0xe2b877;
const REBAR = 0x5a3526;
const RUST = 0x8a5234;
const SHARD = 0xc4e4ec;

const toned = (c: Tone, m: number): Tone => ({
  top: shade(c.top, m),
  left: shade(c.left, m),
  right: shade(c.right, m),
});
const flat = (color: number): Tone => ({ top: color, left: shade(color, 0.62), right: shade(color, 0.8) });

// World polygons project synchronously to independent screen coordinates.
// Reuse both rings and the four-vertex side for successive slab parts.
const prismRing = (n: number) => Array.from({length:n}, () => ({x:0, y:0, z:0}));
const prism = (n: number) => ({
  u: new Float64Array(n), v: new Float64Array(n), bottom: prismRing(n), top: prismRing(n),
});
const brokenBrick = prism(4), brokenSlab = prism(6), prismSide = prismRing(4);

function outline(r: Rubble) {
  const cut = 0.12 + (r.seed % 23) * 0.012;
  const bat = r.layer === 'fragment' && r.material !== 'metal';
  const short = bat && r.seed % 3;
  const path = short ? brokenBrick : brokenSlab;
  const {u,v} = path;
  u[0] = v[0] = -.5;
  if (short) {
    u[1] = .5 - cut * .3; v[1] = -.47;
    u[2] = .32 - cut; v[2] = .28;
    u[3] = -.5; v[3] = .5;
  } else {
    u[1] = .5 - cut; v[1] = -.5;
    u[2] = .5; v[2] = cut - .5;
    u[3] = .46; v[3] = .5;
    u[4] = cut - .5; v[4] = .45;
    u[5] = -.5; v[5] = .36 - cut * .4;
  }
  return path;
}

// A slab's seeded cracks, mortar and rebar are rigid in body space.
// Compile these parts once, then project a single pair of rings per part.
// Keep double precision through projection, including clipped silhouettes.
// Share small pages across adjacent models. The WeakMap still owns each
// model's lifetime, and no per-body ArrayBuffer or view is required.
const PART = 41;
const PAGE = PART * 256;
let slabPage = new Float64Array(0), nextPart = 0;
class Masonry {
  data: Float64Array;
  first: number;
  used: number;
  private limit: number;
  direct = NaN;
  warmth = NaN;
  contrast = NaN;
  readonly width: number;
  readonly depth: number;
  readonly thickness: number;
  readonly seed: number;
  readonly material: Rubble['material'];
  readonly layer: Rubble['layer'];
  readonly tint?: number;
  constructor(r: Rubble) {
    this.width = r.w; this.depth = r.d; this.thickness = r.thickness;
    this.seed = r.seed; this.material = r.material; this.layer = r.layer; this.tint = r.tint;
    // The current concrete painter emits at most eight pieces. Grow if a
    // future painter exceeds its reservation instead of discarding a part.
    const words = PART*(r.layer === 'fragment' ? 1 : 8);
    if (nextPart + words > slabPage.length) {
      slabPage = new Float64Array(PAGE);
      nextPart = 0;
    }
    this.data = slabPage;
    this.first = this.used = nextPart;
    this.limit = nextPart += words;
  }

  matches(r: Rubble) {
    return this.seed === r.seed && this.material === r.material && this.tint === r.tint &&
      this.width === r.w && this.depth === r.d && this.thickness === r.thickness && this.layer === r.layer;
  }

  add(r: Rubble, along: number, across: number, turn: number, w: number, d: number, z: number, h: number, c: Tone) {
    if (this.used + PART > this.limit) {
      const larger = new Float64Array((this.used - this.first + PART)*2);
      larger.set(this.data.subarray(this.first,this.used));
      this.used -= this.first;
      this.first = 0;
      this.limit = larger.length;
      this.data = larger;
    }
    const start = this.used;
    this.used += PART;
    const p = this.data;
    p[start]=along; p[start+1]=across; p[start+2]=turn; p[start+3]=w; p[start+4]=d;
    p[start+5]=z; p[start+6]=h;
    p[start+7]=c.top; p[start+8]=c.left; p[start+9]=c.right;
    const ct = Math.cos(turn), st = Math.sin(turn);
    p[start+10]=ct; p[start+11]=st;
    const {u,v} = outline(r);
    for (let i=0, k=start+12; i<u.length; i++, k+=4) {
      const j = (i+1)%u.length;
      p[k] = along + ct*u[i]*w - st*v[i]*d;
      p[k+1] = across + st*u[i]*w + ct*v[i]*d;
      p[k+2] = (u[j]-u[i])*w;
      p[k+3] = (v[j]-v[i])*d;
    }
  }
}

const models = new WeakMap<Rubble,Masonry>();
const lower = new Float64Array(12), upper = new Float64Array(12);
// Consecutive double coordinates cross the painter boundary together.
// Reuse this scratch only until beginSlab consumes it synchronously.
const basis = new Float64Array(9);
const projectedSide = new Array<number>(8);
const projectedBrick = new Array<number>(8), projectedSlab = new Array<number>(12);

function projectMasonry(g: Graphics, r: Rubble, sink: NonNullable<FaceGraphics['overviewFaces']>, model: Masonry) {
  const pitch=r.pitch ?? 0, cp=Math.cos(pitch), sp=Math.sin(pitch);
  const fx=Math.cos(r.heading), fy=Math.sin(r.heading);
  const mid=r.thickness/2, lift=mid*Math.abs(cp)+r.w*.5*Math.abs(sp);
  const viewZ=2*ISO_H/ISO_Z, front=(fx+fy)*cp+viewZ*sp, side=fx-fy;
  const up = viewZ*cp > (fx+fy)*sp;
  const cap = r.layer === 'fragment' && r.seed%3 ? projectedBrick : projectedSlab;
  // Screen-space basis for body length, transverse direction and height.
  const ax = side * cp * ISO_W, ay = (fx+fy) * cp * ISO_H - sp * ISO_Z;
  const bx = -(fx+fy)*ISO_W, by = side*ISO_H;
  const zx = -side * sp * ISO_W, zy = -(fx+fy)*sp*ISO_H - cp*ISO_Z;
  const ox = (r.x-r.y)*ISO_W, oy = (r.x+r.y)*ISO_H - (r.elev+lift)*ISO_Z;
  const cut = (.12 + (r.seed%23)*.012) * (cap === projectedBrick ? -1 : 1);
  const p = model.data;
  // Exposure for the slab painter depends on the sun, not the pose.
  // Test the three inputs to illuminate once for all parts of this body.
  const sun = daylight();
  if (model.direct !== sun.direct || model.warmth !== sun.warmth || model.contrast !== sun.contrast) {
    for (let j=model.first; j<model.used; j+=PART) {
      p[j+36]=illuminate(shade(p[j+7],1.08),.48);
      p[j+37]=illuminate(p[j+8],.48);
      p[j+38]=illuminate(p[j+9],.48);
      p[j+39]=illuminate(p[j+7],.58);
      p[j+40]=illuminate(p[j+9],.58);
    }
    model.direct=sun.direct; model.warmth=sun.warmth; model.contrast=sun.contrast;
  }
  for (let start=model.first; start<model.used; start+=PART) {
    const w=p[start+3], d=p[start+4], z=p[start+5], h=p[start+6];
    const top=p[start+7], left=p[start+8], right=p[start+9];
    if (!pitch && (w<=.1 || d<=.08)) {
      const a=p[start], b=p[start+1];
      drawOrientedIsoBox(g,r.x+fx*a-fy*b,r.y+fy*a+fx*b,r.heading+p[start+2],w,d,r.elev+z,h,top,left,right,1);
      continue;
    }
    const ct=p[start+10], st=p[start+11], vx=front*ct+side*st, vy=side*ct-front*st;
    const lo=z-mid, hi=z+h-mid;
    const cx = ox + ax*p[start] + bx*p[start+1] + zx*lo;
    const cy = oy + ay*p[start] + by*p[start+1] + zy*lo;
    // Both seeded outlines are strictly convex. A rigid projection preserves
    // their winding until the cap goes edge-on. Near that singularity use
    // the original triangulator, including its degenerate-face handling.
    let posed = false;
    if (Math.abs(ax*by-ay*bx)*w*d > 1e-5 && r.seed >= 0 && sink.beginSlab) {
      basis[0]=cx; basis[1]=cy;
      basis[2]=(ax*ct+bx*st)*w; basis[3]=(ay*ct+by*st)*w;
      basis[4]=(bx*ct-ax*st)*d; basis[5]=(by*ct-ay*st)*d;
      basis[6]=zx*h; basis[7]=zy*h; basis[8]=cut;
      posed = sink.beginSlab(basis);
    }
    if (posed) {
      const n = cap.length/2;
      for (let i=0,k=start+12; i<n; i++, k+=4) {
        const dx=p[k+2], dy=p[k+3];
        if (dy*vx <= dx*vy) continue;
        const j=i+1===n ? 0 : i+1;
        sink.slabFace(i+6,i,j+6,j,p[start+(dx && dy ? 36 : dx ? 37 : 38)]);
      }
      // Match convexOrder and hexOrder, preserving the two diagonals.
      const color = p[start+(up ? 39 : 40)];
      if (n===4) {
        if (up) sink.slabFace(9,6,8,7,color);
        else sink.slabFace(0,3,1,2,color);
      } else if (up) {
        sink.slabFace(11,6,10,7,color);
        sink.slabFace(7,8,10,9,color);
      } else {
        sink.slabFace(0,5,1,4,color);
        sink.slabFace(4,3,1,2,color);
      }
      continue;
    }
    for (let i=0,k=start+12; i<cap.length; i+=2,k+=4) {
      const a=p[k], b=p[k+1], x0=a*cp-lo*sp, x1=a*cp-hi*sp;
      const lx=r.x+fx*x0-fy*b, ly=r.y+fy*x0+fx*b;
      const ux=r.x+fx*x1-fy*b, uy=r.y+fy*x1+fx*b;
      const base=r.elev+lift+a*sp;
      lower[i]=(lx-ly)*ISO_W; lower[i+1]=(lx+ly)*ISO_H-(base+lo*cp)*ISO_Z;
      upper[i]=(ux-uy)*ISO_W; upper[i+1]=(ux+uy)*ISO_H-(base+hi*cp)*ISO_Z;
      cap[i]=up ? upper[i] : lower[i];
      cap[i+1]=up ? upper[i+1] : lower[i+1];
    }
    for (let i=0,k=start+12; i<cap.length; i+=2,k+=4) {
      const dx=p[k+2], dy=p[k+3];
      if (dy*vx <= dx*vy) continue;
      const j=i+2===cap.length ? 0 : i+2, s=projectedSide;
      s[0]=lower[i]; s[1]=lower[i+1]; s[2]=lower[j]; s[3]=lower[j+1];
      s[4]=upper[j]; s[5]=upper[j+1]; s[6]=upper[i]; s[7]=upper[i+1];
      sink.polygon(s,p[start+(dx && dy ? 36 : dx ? 37 : 38)],1);
    }
    sink.polygon(cap,p[start+(up ? 39 : 40)],1);
  }
}

/** Rotate clipped prisms around one shared axis so reinforcement follows the slab. */
function fracture(
  g: Graphics,
  r: Rubble,
  along: number,
  across: number,
  turn: number,
  w: number,
  d: number,
  z: number,
  h: number,
  c: Tone,
  alpha: number,
): void {
  const pitch = r.pitch ?? 0,
    cp = Math.cos(pitch),
    sp = Math.sin(pitch);
  const fx = Math.cos(r.heading),
    fy = Math.sin(r.heading);
  const ct = Math.cos(turn),
    st = Math.sin(turn);
  const mid = r.thickness / 2;
  const lift = mid * Math.abs(cp) + r.w * 0.5 * Math.abs(sp);
  const {u,v,bottom,top} = outline(r);
  for (let i = 0; i < u.length; i++) {
    const a = along + ct * u[i] * w - st * v[i] * d;
    const b = across + st * u[i] * w + ct * v[i] * d;
    for (let layer = 0; layer < 2; layer++) {
      const height = (layer ? z + h : z) - mid;
      const point = layer ? top[i] : bottom[i], x = a * cp - height * sp;
      point.x = r.x + fx * x - fy * b;
      point.y = r.y + fy * x + fx * b;
      point.z = r.elev + lift + a * sp + height * cp;
    }
  }
  const viewZ = (2 * ISO_H) / ISO_Z;
  const front = (fx + fy) * cp + viewZ * sp,
    side = fx - fy;
  const vx = front * ct + side * st,
    vy = side * ct - front * st;
  for (let i = 0; i < u.length; i++) {
    const j = (i + 1) % u.length;
    const dx = (u[j] - u[i]) * w, dy = (v[j] - v[i]) * d;
    if (dy * vx <= dx * vy) continue;
    const color = dx && dy ? shade(c.top, 1.08) : dx ? c.left : c.right;
    prismSide[0] = bottom[i]; prismSide[1] = bottom[j];
    prismSide[2] = top[j]; prismSide[3] = top[i];
    drawWorldPoly(g, prismSide, illuminate(color, 0.48), alpha);
  }
  const up = viewZ * cp > (fx + fy) * sp;
  drawWorldPoly(g, up ? top : bottom, illuminate(up ? c.top : c.right, 0.58), alpha);
}

/** One box of a body, placed in the body's own frame (along, across) and turned from its heading. */
function part(
  g: Graphics | Masonry,
  r: Rubble,
  along: number,
  across: number,
  turn: number,
  w: number,
  d: number,
  z: number,
  h: number,
  c: Tone,
  alpha = 1,
): void {
  if (g instanceof Masonry) return g.add(r,along,across,turn,w,d,z,h,c);
  if (
    r.pitch ||
    r.skin === 'roofing' ||
    (r.material === 'metal' && r.shape === 'chunk' && r.layer === 'remnant') ||
    ((r.material === 'brick' || r.material === 'concrete') && w > 0.1 && d > 0.08)
  ) {
    return fracture(g, r, along, across, turn, w, d, z, h, c, alpha);
  }
  const fx = Math.cos(r.heading),
    fy = Math.sin(r.heading);
  drawOrientedIsoBox(
    g,
    r.x + fx * along - fy * across,
    r.y + fy * along + fx * across,
    r.heading + turn,
    w,
    d,
    r.elev + z,
    h,
    c.top,
    c.left,
    c.right,
    alpha,
  );
}

function tornRim(g: Graphics, r: Rubble, h: number) {
  const drum = r.skin === 'drum',
    pitch = r.pitch ?? 0;
  const cp = Math.cos(pitch),
    sp = Math.sin(pitch),
    fx = Math.cos(r.heading),
    fy = Math.sin(r.heading);
  // Outer shell, inner shadow and chipped lip all turn with the same axle.
  function at(i: number, s: number, z: number) {
    const a = (i * Math.PI) / 8,
      x = r.w * 0.5 * s * Math.cos(a),
      y = r.d * 0.5 * s * Math.sin(a);
    const u = cp * x - sp * (z - h * 0.5);
    return {
      x: r.x + fx * u - fy * y,
      y: r.y + fy * u + fx * y,
      z: r.elev + Math.abs(cp) * h * 0.5 + Math.abs(sp) * r.w * 0.5 + sp * x + cp * (z - h * 0.5),
    };
  }
  const segments = drum ? 15 : 11;
  const rim = (i: number) => at(i, 1, h * (0.95 + 0.15 * Math.sin(i * 7)));
  const order = Array.from({ length: segments }, (_, i) => i).sort((i, j) => {
    const a = rim(i),
      b = rim(j);
    return a.x + a.y - b.x - b.y;
  });
  for (const i of order) {
    const outer = drum ? (i % 2 ? 0x809594 : 0xaab6b4) : 0xdedccb;
    drawWorldPoly(
      g,
      [at(i, 0.81, 0), at(i + 1, 0.81, 0), rim(i + 1), rim(i)],
      shade(outer, 0.76 + 0.18 * Math.sin(i * 0.39)),
    );
    drawWorldPoly(
      g,
      [at(i, 0.67, h * 0.12), at(i + 1, 0.67, h * 0.12), at(i + 1, 0.78, h), at(i, 0.78, h)],
      drum ? 0x4c5e64 : 0xaaaa9d,
    );
    drawWorldPoly(g, [rim(i), rim(i + 1), at(i + 1, 0.78, h), at(i, 0.78, h)], drum ? 0xcdd3cc : 0xfff9eb);
    if (drum && i % 2)
      drawWorldPoly(
        g,
        [at(i, 1, 0.36 * h), at(i + 0.48, 1, 0.36 * h), at(i + 0.48, 1, 0.65 * h), at(i, 1, 0.65 * h)],
        0x445359,
      );
  }
  if (!drum) part(g, r, 0.24 * r.w, -0.32 * r.d, 0.36, 0.31 * r.w, 0.27 * r.d, 0, h * 0.48, flat(0xeae8d6));
}

/** Choose fracture details from the body's seed so a piece keeps its look through landing. */
export function drawDebris(g: Graphics, r: Rubble): void {
  drawBody(g, r);
  if (r.powder && r.w > 0.1 && r.d > 0.08 && !r.pitch) {
    const z = r.thickness + 0.02;
    part(g, r, 0, 0, 0, r.w * 0.92, r.d * 0.84, z, 0.015, flat(r.powder), 0.44);
    part(g, r, r.w * 0.16, r.d * 0.23, 0.2, r.w * 0.53, r.d * 0.23, z + 0.01, 0.012, flat(r.powder), 0.31);
  }
}
function drawBody(g: Graphics, r: Rubble): void {
  const sink = (g as FaceGraphics).overviewFaces;
  const retained = sink && r.skin === 'default' && (r.material === 'brick' || r.material === 'concrete') && !currentGround();
  if (retained) {
    const known = models.get(r);
    if (known?.matches(r)) return projectMasonry(g,r,sink,known);
  }
  const rng = new Rng(r.seed);
  const h = Math.max(0.05, r.thickness);
  if (r.skin !== 'default' && farms?.wreck(g, r)) return;
  if (r.skin === 'porcelain' || r.skin === 'drum') return tornRim(g, r, h);
  if (r.skin === 'icebox' || r.skin === 'drawer') {
    const enamel = r.skin === 'icebox' ? 0xeee8da : 0x778879;
    part(g, r, 0, 0, 0, r.w, r.d, 0, h, flat(0x414844));
    for (const i of [-1, 1]) {
      const slide = i > 0 ? 0.24 * r.d : 0;
      part(g, r, i * r.w * 0.25, slide, i > 0 ? 0.32 : -0.055, r.w * 0.46, r.d, h, 0.05, flat(enamel));
      part(
        g,
        r,
        i * r.w * 0.25,
        slide + r.d * 0.26,
        i > 0 ? 0.32 : -0.055,
        r.w * 0.22,
        0.04,
        h + 0.05,
        0.04,
        flat(0x40474b),
      );
    }
    return;
  }
  if (r.skin === 'cushion' || r.skin === 'mattress') {
    const cloth = r.skin === 'cushion' ? 0xc36342 : 0xebe1c7;
    part(g, r, 0, 0, 0, r.w, r.d, 0, h, flat(shade(cloth, 0.7)));
    part(g, r, -r.w * 0.09, 0, 0, r.w * 0.77, r.d * 0.95, h, 0.08, flat(cloth));
    part(g, r, r.w * 0.36, -0.04, 0.22, r.w * 0.215, r.d * 0.85, h, 0.19, flat(shade(cloth, 0.9)));
    part(g, r, -r.w * 0.09, r.d * 0.45, 0, r.w * 0.77, 0.026, h, 0.03, flat(shade(cloth, 0.78)));
    for (const i of [-1, 1]) part(g, r, i * r.w * 0.22, 0, 0, 0.06, 0.06, h + 0.08, 0.012, flat(shade(cloth, 0.65)));
    return;
  }
  if (r.material === 'glass') return drawGlassDebris(g, r, rng);
  if (r.skin === 'roofing') return drawRoofingDebris(g, r, h, rng);
  if (r.skin !== 'default' && drawYardRubble(g, r)) return;
  if (r.skin === 'log') return drawLog(g, r, h, rng);
  if (r.skin === 'leaf') return drawBough(g, r, h, rng);
  if (r.skin === 'fruit') {
    const color = r.tint ?? PAL.wood;
    const wheel = (i: number, scale: number, z: number) => ({
      x: r.x + Math.cos(r.heading + (i * Math.PI) / 3) * scale * r.w,
      y: r.y + Math.sin(r.heading + (i * Math.PI) / 3) * scale * r.d,
      z: r.elev + h * z,
    });
    for (let i = 0; i < 6; i++) {
      const a = wheel(i, 0.5, 0.48),
        b = wheel(i + 1, 0.5, 0.48);
      drawWorldPoly(g, [a, b, wheel(i + 1, 0.31, 0.02), wheel(i, 0.31, 0.02)], shade(color, 0.73));
      drawWorldPoly(g, [a, b, wheel(0, 0, 1)], shade(color, 0.96 + 0.18 * Math.sin(i + r.heading)));
    }
    return;
  }
  const stock =
    r.tint === undefined
      ? cellColors(r.material, true)
      : { top: r.tint, left: shade(r.tint, 0.62), right: shade(r.tint, 0.8) };
  const c = toned(stock, rng.range(0.84, 1.14));
  if (retained) {
    const model = new Masonry(r);
    if (r.material === 'brick') drawBrickDebris(model,r,h,rng,c);
    else drawConcreteDebris(model,r,h,rng,c);
    models.set(r,model);
    return projectMasonry(g,r,sink,model);
  }
  if (r.material === 'brick') drawBrickDebris(g, r, h, rng, c);
  else if (r.material === 'concrete') drawConcreteDebris(g, r, h, rng, c);
  else if (r.material === 'metal') drawSteelDebris(g, r, h, rng, c);
  else drawTimberDebris(g, r, h, rng, c);
}

const ROOFING_DEBRIS = {
  metal: { top: PAL.roofMetal, edge: PAL.metalDark, under: PAL.metalDark, underDark: PAL.metal },
  shingle: { top: PAL.roofShingle, edge: PAL.roofShingleDark, under: PAL.wood, underDark: PAL.woodDark },
};

/** A torn roof panel: decking under its covering, and on shingles sometimes a folded flap. */
function drawRoofingDebris(g: Graphics, r: Rubble, h: number, rng: Rng): void {
  const metal = r.material === 'metal';
  const { top, edge, under, underDark } =
    r.tint !== undefined
      ? { top: r.tint, edge: shade(r.tint, 0.62), under: shade(r.tint, 0.5), underDark: shade(r.tint, 0.38) }
      : metal
        ? ROOFING_DEBRIS.metal
        : ROOFING_DEBRIS.shingle;
  part(g, r, 0, 0, 0, r.w, r.d, 0, Math.max(0.04, h * 0.45), { top: under, left: underDark, right: under }, 0.95);
  part(g, r, 0, 0, 0, r.w * 0.9, r.d * 0.86, h * 0.28, Math.max(0.05, h * 0.72), { top, left: edge, right: edge });
  if (r.binSheet) {
    for (let i = -3; i <= 3; i++) part(g, r, i * r.w * 0.127, 0, 0, 0.029, r.d * 0.94, h, 0.027, flat(edge));
    for (const side of [-1, 1]) {
      const fold = r.damage * (side === 1 ? 0.38 : 0.17);
      part(g, r, 0, side * r.d * 0.39, side * fold * 0.22, r.w * 0.97, r.d * 0.19, h, 0.044 + fold, {
        top: shade(top, 1.12),
        left: edge,
        right: under,
      });
    }
    return;
  }
  if (r.w > 0.6) {
    for (const side of [-1, 1]) part(g, r, 0, side * r.d * 0.17, 0, r.w * 0.76, 0.025, h, 0.025, flat(edge));
  }
  if (r.w > 0.72) {
    const torn = metal ? 0xb2b8ae : 0x987048;
    part(g, r, 0.33 * r.w, 0.36 * r.d, 0.31, 0.38 * r.w, 0.14 * r.d, h, 0.074, flat(torn));
    if (!metal)
      for (let i = -1; i <= 1; i++) part(g, r, r.w * (i * 0.29 + 0.06), 0, 0, 0.018, r.d * 0.37, h, 0.011, flat(edge));
  }
  if (metal || rng.next() <= 0.55) return;
  part(g, r, r.w * 0.28, 0, rng.range(-0.18, 0.18), r.w * 0.26, r.d * 0.2, h, h * 0.28, {
    top: PAL.roofShingleDark,
    left: PAL.woodDark,
    right: PAL.roofShingle,
  });
}

/** Bonded courses on a mortar bed, with chipped edges; fragments are single bricks and bats. */
function drawBrickDebris(g: Graphics | Masonry, r: Rubble, h: number, rng: Rng, c: Tone): void {
  if (r.layer === 'fragment') {
    part(g, r, 0, 0, 0, r.w, r.d, 0, h, c);
    return;
  }
  part(g, r, 0, 0, 0, r.w, r.d, 0, h * 0.45, c);
  part(g, r, 0, 0, 0, r.w * 0.97, r.d * 0.97, h * 0.45, h * 0.1, flat(MORTAR));
  const bricks = Math.min(3, Math.ceil(r.w / 0.36));
  for (let i = 0; i < bricks; i++) {
    const offset = ((i + 0.5) / bricks - 0.5) * r.w;
    part(
      g,
      r,
      offset,
      0,
      rng.range(-0.09, 0.09),
      (r.w * 0.94) / bricks,
      r.d * rng.range(0.76, 0.96),
      h * 0.55,
      h * 0.45,
      toned(c, rng.range(0.86, 1.13)),
    );
  }
  if (rng.next() > 0.4)
    part(
      g,
      r,
      rng.range(-0.3, 0.3) * r.w,
      rng.range(-0.3, 0.3) * r.d,
      rng.range(-1.2, 1.2),
      0.2,
      0.1,
      h,
      0.07,
      toned(c, 1.16),
    );
}

/** A slab lump with a paler broken face on top and bent rebar out of one end. */
function drawConcreteDebris(g: Graphics | Masonry, r: Rubble, h: number, rng: Rng, c: Tone): void {
  part(g, r, 0, 0, 0, r.w * rng.range(0.85, 1.05), r.d * rng.range(0.75, 1), 0, h, c);
  if (r.layer === 'fragment') return;
  part(
    g,
    r,
    rng.range(-0.16, 0.16) * r.w,
    rng.range(-0.16, 0.16) * r.d,
    rng.range(-0.6, 0.6),
    r.w * rng.range(0.35, 0.6),
    r.d * rng.range(0.3, 0.55),
    h,
    h * rng.range(0.2, 0.45),
    toned(c, 1.14),
  );
  if (r.w > 0.34)
    for (let i = 0; i < 4; i++) {
      part(
        g,
        r,
        rng.range(-0.39, 0.39) * r.w,
        rng.range(-0.36, 0.36) * r.d,
        i,
        0.056,
        0.045,
        h,
        0.036,
        toned(c, i % 2 ? 0.7 : 1.3),
      );
    }
  const end = rng.next() > 0.5 ? 1 : -1;
  for (let i = 0; i < 2; i++) {
    const len = rng.range(0.22, 0.42);
    part(
      g,
      r,
      end * (r.w + len) * 0.5,
      (i - 0.5) * r.d * 0.5,
      rng.range(-0.45, 0.45),
      len,
      0.035,
      h * rng.range(0.3, 0.7),
      0.035,
      flat(REBAR),
    );
  }
}

/** A girder bent at a kink, a buckled ribbed sheet, or a torn plate; some pieces have rusted. */
function drawSteelDebris(g: Graphics, r: Rubble, h: number, rng: Rng, c: Tone): void {
  if (rng.next() > 0.7 && r.tint === undefined) c = flat(RUST);
  if (r.shape === 'panel') {
    for (let i = 0; i < 3; i++)
      part(
        g,
        r,
        0,
        (i - 1) * r.d * 0.32,
        rng.range(-0.07, 0.07),
        r.w,
        r.d * 0.3,
        i === 1 ? h * 0.7 : 0,
        h,
        toned(c, i === 1 ? 1.18 : 0.92),
      );
    part(g, r, r.w * 0.38, -r.d * 0.29, -0.32, r.w * 0.27, r.d * 0.23, h, h * 0.83, toned(c, 1.34));
    return;
  }
  if (r.shape !== 'beam') {
    part(g, r, 0, 0, 0, r.w, r.d, 0, h, c);
    return;
  }
  const kink = rng.range(0.25, 0.75) * (rng.next() > 0.5 ? 1 : -1);
  const a = r.w * rng.range(0.4, 0.62),
    b = r.w - a;
  part(g, r, (a - r.w) * 0.5, 0, 0, a, r.d, 0, h, c);
  part(g, r, (a - r.w) * 0.5, 0, 0, a, r.d * 0.34, h, h * 0.5, toned(c, 1.2));
  part(g, r, a - r.w * 0.5 + Math.cos(kink) * b * 0.5, Math.sin(kink) * b * 0.5, kink, b, r.d, 0, h, toned(c, 1.1));
}

/** A plank with one end split into pale splinters, boards sprung apart, or a short split block. */
function drawTimberDebris(g: Graphics, r: Rubble, h: number, rng: Rng, c: Tone): void {
  if (r.shape === 'panel') {
    for (let i = 0; i < 3; i++)
      part(
        g,
        r,
        rng.range(-0.07, 0.07) * r.w,
        (i - 1) * r.d * 0.36,
        rng.range(-0.1, 0.1),
        r.w * rng.range(0.78, 1),
        r.d * 0.3,
        i * h * 0.15,
        h * 0.7,
        toned(c, 0.9 + i * 0.1),
      );
    return;
  }
  part(g, r, 0, 0, 0, r.w, r.d, 0, h, c);
  const end = rng.next() > 0.5 ? 1 : -1;
  if (r.layer === 'remnant' && r.w > 0.48) {
    part(g, r, -r.w * 0.09, -0.12 * r.d, 0.021, r.w * 0.69, 0.014, h, 0.014, toned(c, 0.72));
  }
  const raw = flat(RAW_WOOD);
  for (let i = -1; i <= 1; i++) {
    const len = rng.range(0.1, 0.24);
    part(
      g,
      r,
      end * (r.w + len) * 0.5,
      i * r.d * 0.36,
      i * end * 0.3 + rng.range(-0.1, 0.1),
      len,
      r.d * 0.26,
      h * 0.2,
      h * 0.55,
      raw,
    );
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
  if (r.w > 1.4) part(g, r, 0.21 * r.w, r.d * 0.62, 0.94, r.d * 1.06, 0.13, h * 0.34, 0.13, bark);
  // The butt end, where it tore off the stump.
  part(g, r, -r.w / 2 - 0.02, 0, 0, 0.05, r.d * 0.7, h * 0.24, h * 0.5, flat(RAW_WOOD));
  part(g, r, -r.w / 2 - 0.03, 0, 0, 0.05, r.d * 0.3, h * 0.38, h * 0.22, toned(flat(RAW_WOOD), 0.78));
}

/** A broken bough or frond: a few overlapping leaf masses on a stick. */
function drawBough(g: Graphics, r: Rubble, h: number, rng: Rng): void {
  const leaf = flat(r.tint ?? 0x4a7a32);
  part(g, r, 0, 0, 0, r.w * 0.9, 0.06, 0, 0.06, flat(PAL.woodDark));
  for (let i = 0; i < 3; i++) {
    part(
      g,
      r,
      (i - 1) * r.w * 0.28,
      rng.range(-0.12, 0.12) * r.d,
      rng.range(-0.5, 0.5),
      r.w * rng.range(0.36, 0.5),
      r.d * rng.range(0.6, 0.95),
      0.03 + i * 0.03,
      h * rng.range(0.9, 1.6),
      toned(leaf, 0.86 + i * 0.1),
    );
  }
}

/** Flat, see-through shards with one bright facet catching the light; no shadow. */
function drawGlassDebris(g: Graphics, r: Rubble, rng: Rng): void {
  const z = r.elev + 0.02;
  for (let i = 0; i < 3; i++) {
    const a = r.heading + rng.range(0, Math.PI * 2),
      len = Math.max(0.14, r.w) * rng.range(0.5, 1),
      wid = len * rng.range(0.22, 0.45);
    const x = r.x + rng.range(-0.5, 0.5) * r.w,
      y = r.y + rng.range(-0.5, 0.5) * r.d;
    const ax = Math.cos(a),
      ay = Math.sin(a);
    if (!i)
      drawWorldPoly(
        g,
        [
          { x: x + ax * len, y: y + ay * len, z: z + len * Math.abs(Math.sin(r.pitch ?? 0)) },
          { x: x - ay * wid, y: y + ax * wid, z },
          { x: x - ay * wid + 0.055 * ax, y: y + ax * wid + 0.055 * ay, z: z + 0.034 },
        ],
        0x579da4,
        0.86,
      );
    drawWorldPoly(
      g,
      [
        { x: x + ax * len, y: y + ay * len, z: z + len * Math.abs(Math.sin(r.pitch ?? 0)) },
        { x: x - ay * wid, y: y + ax * wid, z },
        { x: x + ay * wid, y: y - ax * wid, z },
      ],
      i ? SHARD : 0xffffff,
      i ? 0.55 : 0.85,
    );
  }
}
