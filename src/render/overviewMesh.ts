import { ResidentFaces, fetchFace, type FaceBlock } from './residentFaces';
import { SpeckPackets } from './speckPackets';
import { GeometryPoses, poseVertex } from './geometryPoses';
import type { ParticleStream } from './particleStream';
import { streamSpeck } from './effectsDraw';
import { TowerLayers } from './towerLayers';
import type { VehicleState } from '../vehicle/types';
import { adoptRoadPanels } from './modularVehicle';
import { daylight } from './lighting';
import { currentGround } from './groundProjection';
import { ISO_H, ISO_W, ISO_Z } from '../game/constants';
import type { Building, Particle, RoofVertex } from '../structure/types';
import { Contour, hexOrder } from './contour';
import { convexOrder } from './faceOrder';
import { Bounds, Buffer, BufferUsage, Geometry, Graphics, Mesh, Shader, Texture, type WebGLRenderer } from 'pixi.js';
import type { CachedDraw } from './drawCache';

// Only command records that are never mutated may opt into identity reuse.
type Piece = CachedDraw & { settledSpeck?: Particle; paintY?: number; fadeable?: boolean; immutable?: boolean; depth?: number; mobile?: boolean; chunk?: string };
export interface Art extends FaceBlock {
  colors?: Uint32Array;
  command?: Piece;
  preparedModel?: VehicleState;
  slot?: number;
  home: number;
  version: Piece['version'];
  x: number;
  y: number;
  alpha: number;
  data: Float32Array;
  opacityRuns?: number[];
  local?: Float64Array;
  seen: number;
  // [lead, start) was already cleared in the last frame this art was used.
  lead: number;
  start: number;
  end: number;
  depth?: number;
  bounds?: Bounds;
}

// Carried only by the original seeded vehicle. Separate buckets for body,
// cast and ambient contact, with no reference to a retired mesh or scene.
interface Opening {
  sun: string;
  field: ReturnType<typeof currentGround>;
  revision?: number;
  variants: Art[][];
}
const opening = new WeakMap<VehicleState, Opening>();

// Three non-collinear points have one possible triangle. Match the order
// emitted by Earcut and leave degenerate projections to its own filter.
const ccw = [1,2,0], cw = [1,0,2];
function triangleOrder(p: number[]) {
  if (p.length !== 6) return;
  const cross = (p[2]! - p[0]!) * (p[5]! - p[1]!) - (p[3]! - p[1]!) * (p[4]! - p[0]!);
  if (Math.abs(cross) > 1e-6) return cross > 0 ? ccw : cw;
}

const FACE_WORDS = 9;
const MERGE_WORDS = 1536; // One upload for dirty spans separated by up to 6 KiB.
// A gap needs to absorb a turning vehicle and its trim as one unit.
// Keep the same 88/512 reserve ratio, with fewer, wider pages.
const PAGE_WORDS = 2048 * FACE_WORDS;
const GAP_WORDS = 352 * FACE_WORDS;
const REFLOW_WORDS = PAGE_WORDS / 2;
const MAX_GAP_WORDS = 16384 * FACE_WORDS;

// Reuse perimeter samples for each tessellation level, not per size or tint.
const arcs = new Map<number,Float64Array>();
function unitArc(steps:number,circle:boolean) {
  const key = circle ? steps : -steps;
  let values=arcs.get(key);
  if(!values){
    values = new Float64Array((steps+1)*2);
    for (let i=0;i<=steps;i++){
      const a = i * (circle?2:1)*Math.PI / steps;
      values[i*2] = Math.cos(a);
      values[i*2+1] = Math.sin(a);
    }
    arcs.set(key,values);
  }
  return values;
}

// Planar instances carry a base point and two edge vectors. Arbitrary
// polygons carry all four projected points to preserve their deformation.
const plainCorner = /* glsl */ `
    if (aCD.w > 1e29) {
      corner = aAB.xy + aPosition.x * aAB.zw + aPosition.y * aCD.xy;
    } else {
      vec4 pair = aPosition.y == 0. ? aAB : aCD;
      corner = aPosition.x == 0. ? pair.xy : pair.zw;
    }`;
const posedCorner = /* glsl */ `
    if (aCD.w < -1e29) {
      if (aCD.z == 0.) corner = dustCorner(aAB.xyz, aPosition);
      else corner = slabCorner(aAB, aCD, aPosition);
    } else `;
function cornerCode(procedural: boolean, indexed: boolean) {
  if (indexed) return 'corner = unpackFace(aRef,aPosition);';
  return procedural ? posedCorner + plainCorner : plainCorner;
}

// Same projection, tint and premultiplied blending as Pixi's solid graphics.
const vertexSource = (procedural: boolean, indexed = false) => /* glsl */ `
  ${procedural ? poseVertex : ''}
  in vec2 aPosition;
  ${indexed ? fetchFace : 'in vec4 aAB; in vec4 aCD;'}
  in vec4 aColor;
  uniform mat3 uProjectionMatrix;
  uniform mat3 uWorldTransformMatrix;
  uniform mat3 uTransformMatrix;
  uniform vec4 uWorldColorAlpha;
  uniform vec4 uColor;
  uniform float uRound;
  uniform vec2 uResolution;
  out vec4 vColor;
  void main() {
    vec2 corner;
    ${cornerCode(procedural,indexed)}
    vec3 p = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(corner,1.);
    gl_Position = vec4(p.xy,0.,1.);
    if (uRound == 1.) {
      gl_Position.xy = floor((p.xy * .5 + .5) * uResolution + .5) / uResolution * 2. - 1.;
    }
    vColor = vec4(aColor.rgb * aColor.a, aColor.a) * uColor * uWorldColorAlpha;
  }`;
const vertex = vertexSource(false);
const fragment = /* glsl */ `
  in vec4 vColor;
  out vec4 finalColor;
  void main() { finalColor = vColor; }`;

// Link the exact same program during level preparation. The placeholder
// texture is never drawn. Live meshes supply their own frame-local table.
export function geometryShader(source = Texture.WHITE.source, faces = Texture.WHITE.source, indexed = true) {
  return Shader.from({
    gl: {vertex:'#version 300 es\n' + vertexSource(true,indexed), fragment:'#version 300 es\n' + fragment},
    resources: indexed ? {uPoses:source, uFaces:faces} : {uPoses:source},
  });
}

// Depth order changes rapidly during a collapse. Retain the ordered faces
// per piece, so inserting a particle never retessellates neighbouring houses.
export class OverviewMesh {
  readonly #cache = new Map<string, Art>();
  // Two snapshots of the actual painter order. A traffic insertion only
  // breaks the local run, even when every later command shifts by a slot.
  #order: (Art | undefined)[] = [];
  #spare: (Art | undefined)[] = [];
  readonly #scratch = new Graphics();
  #words: Float32Array;
  #rgba: Uint32Array;
  readonly #buffer: Buffer;
  readonly #shader = Shader.from({gl:{vertex, fragment}, resources:{}});
  private readonly geometry: Geometry;
  readonly mesh: Mesh<Geometry, Shader>;
  private poses?: GeometryPoses;
  private poseShader?: Shader;
  #pagedShader?: Shader;
  #smallBurst = false;

  private resident?: ResidentFaces;
  #wasResident = false;
  #issuing?: ResidentFaces;
  private packets?: SpeckPackets;

  // Use the same shader for the ordinary pool during heavy demolition.
  // Small scenes stay on the plain shader without a vertex texture.
  preparePackets(capacity: number, live: number, moving: number, renderer: WebGLRenderer) {
    // Keep the resident painter alive through settlement in large pools.
    // The ordinary desktop/mobile pools still use the small-scene path.
    if ((live < 2048 && moving < 64 && !(this.resident?.active && capacity >= 4096)) || !capacity || !GeometryPoses.fits(capacity) ||
        renderer.context.webGLVersion !== 2 || !renderer.gl?.texStorage2D) return;
    const poses = this.poses ??= new GeometryPoses();
    const packets = this.packets ??= new SpeckPackets(poses);
    // A brief burst in a small pool can use the pose texture directly
    // without moving the whole city to an atlas and back on settlement.
    this.#smallBurst = capacity < 4096 && live < 2048 && moving < 256 && !this.resident?.active;
    packets.begin(capacity,live);
    return packets;
  }

  // Warm storage alone must not select the dense shader.
  reserveFaces(capacity: number) {
    const n = this.geometry.instanceCount;
    (this.resident ??= new ResidentFaces()).prime(n + capacity,n + capacity*5);
  }

  private activePoses?: GeometryPoses;
  #transientBody = false;

  // A pose is valid for one frame only. Cached art and transformed paths
  // must remain self-contained, even when they share this batch.
  beginSlab(basis: Float64Array) {
    const poses = this.activePoses;
    if (!this.#transientBody || !poses) return false;
    const m = this.#scratch.getTransform();
    if (!poses.slab(basis,this.#ox,m.tx,this.#oy,m.ty)) return false;
    this.#flush();
    if (this.#issuing) {
      // Thin box details can precede a slab in the same transient body.
      // Flush them first so all direct slab tickets keep their depth order.
      if (this.#at) {
        this.#issuing.append(this.#words,this.#rgba,0,this.#at);
        this.#at = 0;
      }
    } else this.#reserve(this.#at + 8*FACE_WORDS);
    return true;
  }

  slabFace(a: number, b: number, c: number, d: number, rgb: number) {
    const poses = this.activePoses!;
    if (this.#issuing) {
      this.#issuing.slab(poses.count-1,a,b,c,this.#color(rgb,1));
      return;
    }
    this.#face(poses.column,poses.row,a,b,c,d,poses.cut,-1e30,this.#color(rgb,1));
  }

  #frame = 0;
  rebuilt = 0;
  get size() { return this.#cache.size; }
  keys() { return [...this.#cache].filter(([,e])=>e.seen===this.#frame).map(([k])=>k).sort(); }

  destroy() {
    this.#spareMesh?.destroy();
    this.#pending = undefined;
    this.mesh.destroy();
    this.geometry.destroy(true);
    this.#shader.destroy();
    this.poseShader?.destroy();
    this.#pagedShader?.destroy();
    this.resident?.destroy();
    this.poses?.source.destroy();
    this.#scratch.destroy({context:true});
    this.#cache.clear();
    this.#order.length = this.#spare.length = 0;
  }

  #reserve(n: number) {
    if (n <= this.#words.length) return;
    const next = new Float32Array(Math.max(n, this.#words.length * 2));
    next.set(this.#words);
    this.#words = next;
    this.#rgba = new Uint32Array(next.buffer);
  }

  #at = 0;
  #resetLayout = true;
  readonly #dirty: number[] = [];

  // Each pair is a half-open range of words. Fold short clean stretches
  // into the neighbouring upload to avoid a GL call for every particle.
  #changed(start: number, end: number) {
    if (start === end) return;
    const spans = this.#dirty, n = spans.length;
    if (n && start - spans[n-1] <= MERGE_WORDS) spans[n-1] = end;
    else spans.push(start, end);
  }

  #upload(renderer: WebGLRenderer) {
    if (renderer.context.webGLVersion === 1) {
      // WebGL 1 cannot supply a source offset and length to bufferSubData.
      if (this.#dirty.length) this.#buffer.data = this.#words.subarray(0, this.#at);
    } else if (this.#buffer.data !== this.#words) {
      this.#buffer.data = this.#words;
    } else {
      // Pixi holds one pending range per buffer. Submit each before
      // assigning the next. Its full CPU copy also survives context loss.
      for (let i = 0; i < this.#dirty.length; i += 2) {
        const start = this.#dirty[i];
        this.#buffer.update((this.#dirty[i+1]-start)*4, start*4);
        renderer.buffer.updateBuffer(this.#buffer);
      }
    }
    this.#dirty.length = 0;
  }

  // Capture pre-quantization positions once. Repeated deltas on packed float32
  // vertices would drift, especially at the far side of a large city.
  readonly shadowPaths: number[][] = [];
  #positions = new Float64Array(0);
  #positionCount = -1;
  #ox = 0;
  #oy = 0;
  #opacity = 1;
  #opacityRuns?: number[];
  #fadeStart = 0;

  // The same wall may have translucent glass, opaque trim and fine strokes.
  // Keep each run's original alpha before byte packing, so the tower can
  // fade either way with exactly the precision of a fresh draw.
  #noteAlpha(alpha: number) {
    const runs = this.#opacityRuns!;
    if (!runs.length || runs[runs.length - 1] !== alpha) runs.push(this.#at - this.#fadeStart, alpha);
  }

  #recolor(art: Art, alpha: number) {
    const runs = art.opacityRuns!;
    art.ticketFrame = undefined;
    const data = art.colors ??= new Uint32Array(art.data.buffer,art.data.byteOffset,art.data.length);
    for (let i = 0; i < runs.length; i += 2) {
      const a = (runs[i + 1]! * alpha * 255) << 24;
      const end = runs[i + 2] ?? art.end-art.start;
      for (let j = runs[i]! + 8; j < end; j += FACE_WORDS) data[j] = (data[j]! & 0xffffff) | a;
    }
    art.alpha = alpha;
  }
  #renderer!: WebGLRenderer;
  #supported = true;
  #usedPath = false;

  #caster?: Bounds;
  constructor(private readonly shadow = false, initialWords = 1 << 16) {
    this.#words = new Float32Array(initialWords);
    this.#rgba = new Uint32Array(this.#words.buffer);
    this.#buffer = new Buffer({data:this.#words, usage:BufferUsage.VERTEX | BufferUsage.COPY_DST, shrinkToFit:false});
    // Every face shares the same four corner selectors and diagonal. Keeping
    // explicit opposite corners preserves warped panels and subpixel rounding.
    this.geometry = new Geometry({
      attributes: {
        aPosition: {buffer:new Float32Array([0,0, 1,0, 0,1, 1,1]), format:'float32x2'},
        aAB: {buffer:this.#buffer, format:'float32x4', stride:36, offset:0, instance:true},
        aCD: {buffer:this.#buffer, format:'float32x4', stride:36, offset:16, instance:true},
        aColor: {buffer:this.#buffer, format:'unorm8x4', stride:36, offset:32, instance:true},
      },
      indexBuffer: new Uint16Array([0,1,2, 1,3,2]),
    });
    this.mesh = new Mesh({geometry:this.geometry, shader:this.#shader});
    Object.assign(this.#scratch, shadow ? { shadowFaces: this } : { overviewFaces: this });
  }

  // Flush paths and strokes between direct faces, preserving painter order.
  #flush() {
    const g = this.#scratch;
    if (!g.context.instructions.length) return;
    if (this.#caster) {
      const b = g.context.bounds;
      this.#caster.addFrame(b.minX + this.#ox,b.minY + this.#oy,b.maxX + this.#ox,b.maxY + this.#oy);
    }
    const {geometryData:{vertices,indices}, batches} = this.#renderer.graphicsContext.updateGpuContext(g.context);
    this.#reserve(this.#at + indices.length * 3);

    for (const batch of batches) {
      if (batch.texture !== Texture.WHITE || batch.topology !== 'triangle-list') this.#supported = false;
      if (this.#opacityRuns) this.#noteAlpha(batch.alpha);
      const color = (batch.color & 0xffffff) | ((batch.alpha * this.#opacity * 255) << 24);
      const end = batch.indexOffset + batch.indexSize;
      for (let i=batch.indexOffset; i<end; i+=3) {
        const a = indices[i]! * 2, b = indices[i+1]! * 2, c = indices[i+2]! * 2;
        this.#face(vertices[a]! + this.#ox, vertices[a+1]! + this.#oy,
          vertices[b]! + this.#ox, vertices[b+1]! + this.#oy,
          vertices[c]! + this.#ox, vertices[c+1]! + this.#oy,
          vertices[c]! + this.#ox, vertices[c+1]! + this.#oy, color);
      }
    }
    this.#usedPath = true;
    g.context.instructions.length = 0;
  }

  // Effects with a single depth layer can stream straight into the same
  // instance format. This path only accepts solid primitives.
  beginFaces() {
    this.#at = 0;
    this.mesh.visible = false;
  }

  endFaces() {
    this.mesh.visible = this.#at > 0;
    this.geometry.instanceCount = this.#at / FACE_WORDS;
    if (!this.#at) return;
    if (this.#buffer.data !== this.#words) this.#buffer.data = this.#words;
    else this.#buffer.update(this.#at * 4);
  }

  // Two adjacent triangles in each instance. The perimeter resolution and
  // centre fan match Pixi's Graphics ellipse, including tiny highlights.
  #fan(x: number, y: number, ax: number, ay: number, bx: number, by: number,
    steps: number, circle: boolean, color: number) {
    const ring = unitArc(steps, circle);
    this.#reserve(this.#at + Math.ceil(steps / 2) * FACE_WORDS);
    let x0 = x + ax, y0 = y + ay;
    for (let i = 2; i <= steps * 2; i += 4) {
      const u = ring[i]!, v = ring[i+1]!;
      const x1 = x + ax*u + bx*v, y1 = y + ay*u + by*v;
      const j = Math.min(i+2,steps*2);
      const x2 = x + ax*ring[j]! + bx*ring[j+1]!, y2 = y + ay*ring[j]! + by*ring[j+1]!;
      this.#face(x0,y0,x1,y1,x,y,x2,y2,color);
      x0 = x2; y0 = y2;
    }
  }

  ellipse(x:number,y:number,rx:number,ry:number,rgb:number,alpha:number) {
    if (rx<=0 || ry<=0) return;
    this.#flush();
    const m = this.#scratch.getTransform();
    this.#fan(x+this.#ox+m.tx,y+this.#oy+m.ty,rx,0,0,ry,4*Math.ceil(2.3*Math.sqrt(rx+ry)),true,this.#color(rgb,alpha));
  }

  segment(x:number,y:number,u:number,v:number,width:number,rgb:number,alpha:number,round:boolean) {
    const dx=u-x, dy=v-y, len=Math.sqrt(dx*dx+dy*dy);
    if (len===0 || !(width>0)) return;
    this.#flush();
    const m=this.#scratch.getTransform(), tx=this.#ox+m.tx,ty=this.#oy+m.ty;
    x+=tx; y+=ty; u+=tx; v+=ty;
    const r=width*.5, nx=-dy*r/len, ny=dx*r/len, color=this.#color(rgb,alpha);
    this.#reserve(this.#at+FACE_WORDS);
    this.#face(x+nx,y+ny,x-nx,y-ny,u+nx,v+ny,u-nx,v-ny,color);
    if(round){
      const n=1+Math.floor(15*Math.sqrt(r));
      this.#fan(x,y,nx,ny,-ny,nx,n,false,color);
      this.#fan(u,v,-nx,-ny,ny,-nx,n,false,color);
    }
  }

  #color(rgb:number, alpha:number) {
    if (this.#opacityRuns) this.#noteAlpha(alpha);
    return ((alpha * this.#opacity * 255) << 24) | ((rgb & 255) << 16) | (rgb & 65280) | (rgb >>> 16);
  }

  #face(ax:number,ay:number,bx:number,by:number,cx:number,cy:number,dx:number,dy:number,color:number) {
    let j = this.#positionCount;
    if (j >= 0) {
      if (j + 8 > this.#positions.length) {
        const larger = new Float64Array(Math.max(256, this.#positions.length * 2));
        larger.set(this.#positions);
        this.#positions = larger;
      }
      const p = this.#positions, x = this.#ox, y = this.#oy;
      p[j++] = ax-x; p[j++] = ay-y;
      // A planar instance has one anchor followed by two direction vectors.
      if (dy < 1e29) {
        p[j++] = bx-x; p[j++] = by-y; p[j++] = cx-x;
        p[j++] = cy-y; p[j++] = dx-x; p[j++] = dy-y;
      }
      this.#positionCount = j;
    }
    const w = this.#words, i = this.#at;
    w[i] = ax; w[i+1] = ay; w[i+2] = bx; w[i+3] = by;
    w[i+4] = cx; w[i+5] = cy; w[i+6] = dx; w[i+7] = dy;
    this.#rgba[i+8] = color;
    this.#at += FACE_WORDS;
  }

  quad(x:number,y:number,bx:number,by:number,dx:number,dy:number,rgb:number,alpha:number) {
    this.#flush();
    this.#reserve(this.#at + FACE_WORDS);
    const m = this.#scratch.getTransform();
    const tx = this.#ox + m.tx, ty = this.#oy + m.ty, color = this.#color(rgb, alpha);
    this.#plane(x+tx,y+ty,bx-x,by-y,dx-x,dy-y,color);
  }

  // The last word is outside the range of projected screen coordinates.
  #plane(x:number,y:number,ux:number,uy:number,vx:number,vy:number,color:number) {
    this.#face(x,y,ux,uy,vx,vy,0,1e30,color);
  }

  beam(a: RoofVertex, b: RoofVertex, half: number, top: number, side: number, alpha: number) {
    const dx = b.x-a.x, dy = b.y-a.y, len = Math.hypot(dx,dy) || 1;
    const ux = (dx-dy)*ISO_W, uy = (dx+dy)*ISO_H-(b.z-a.z)*ISO_Z;
    const vx = -(dy+dx)/len*half*ISO_W, vy = (dx-dy)/len*half*ISO_H;
    const cross = ux*vy-uy*vx;
    if (Math.abs(cross)<1e-7 || Math.abs(ux)<1e-7) return false;
    this.#flush();
    this.#reserve(this.#at + 4 * FACE_WORDS);
    const m = this.#scratch.getTransform();
    const x = (a.x-a.y)*ISO_W + this.#ox + m.tx;
    const y = (a.x+a.y)*ISO_H - a.z*ISO_Z + this.#oy + m.ty;
    const h = .09 * ISO_Z;
    // Match the original winding and diagonal even when a beam tips over.
    const startX = x+vx+(cross>0 ? ux : 0), startY = y+vy+(cross>0 ? uy : 0);
    const alongX = cross>0 ? -ux : ux, alongY = cross>0 ? -uy : uy;
    const sideY = ux>0 ? y+h : y, rise = ux>0 ? -h : h;
    const edge = this.#color(side, alpha);
    this.#plane(startX,startY+h,alongX,alongY,-2*vx,-2*vy,this.#color(side,alpha*.9));
    this.#plane(x+vx,sideY+vy,0,rise,ux,uy,edge);
    this.#plane(x-vx,sideY-vy,0,rise,ux,uy,edge);
    this.#plane(startX,startY,alongX,alongY,-2*vx,-2*vy,this.#color(top,alpha));
    return true;
  }

  appendFrame(words: Float32Array, y: number): boolean {
    const m = this.#scratch.getTransform();
    if (this.#ox || this.#oy !== y || this.#opacity !== 1 || m.tx || m.ty) return false;
    this.#flush();
    this.#reserve(this.#at + words.length);
    // Worker geometry is already quantized. Let the original command
    // render it normally if its opacity ever changes.
    this.#opacityRuns = undefined;
    const colors = new Uint32Array(words.buffer, words.byteOffset, words.length);
    for (let i=0; i<words.length; i+=18) {
      this.#face(words[i+3],words[i+4],words[i+6],words[i+7],words[i],words[i+1],words[i+15],words[i+16],colors[i+2]);
    }
    return true;
  }

  // Smoke and dust use a positive radius sampled in angular order.
  // Adjacent wedges share the centre. Odd contours end in one triangle.
  radial(points:number[], cx:number, cy:number, rgb:number, alpha:number) {
    this.#flush();
    const m = this.#scratch.getTransform();
    const tx = this.#ox + m.tx, ty = this.#oy + m.ty, color = this.#color(rgb, alpha);
    this.#reserve(this.#at + Math.ceil(points.length / 4) * FACE_WORDS);
    for (let i = 0; i < points.length; i += 4) {
      const b = i + 2 < points.length ? i + 2 : 0;
      const d = i + 4 < points.length ? i + 4 : 0;
      this.#face(points[i]+tx, points[i+1]+ty, points[b]+tx, points[b+1]+ty,
        cx+tx, cy+ty, points[d]+tx, points[d+1]+ty, color);
    }
  }

  readonly #contour = new Contour();

  polygon(points:number[],rgb:number,alpha:number,triangles?:readonly number[]) {
    this.#flush();
    const order = convexOrder(points) ?? (points.length === 12 ? hexOrder(points) : undefined);
    const indices = triangles ?? order ?? triangleOrder(points) ??
      this.#contour.indices(points);
    this.#reserve(this.#at + indices.length * 3);
    const m = this.#scratch.getTransform();
    const tx = this.#ox + m.tx, ty = this.#oy + m.ty, color = this.#color(rgb, alpha);
    if (this.#caster) {
      const b = this.#caster;
      for (let i = 0; i < points.length; i += 2) {
        const x = points[i] + tx, y = points[i+1] + ty;
        if (x < b.minX) b.minX = x;
        if (x > b.maxX) b.maxX = x;
        if (y < b.minY) b.minY = y;
        if (y > b.maxY) b.maxY = y;
      }
    }
    // Earcut emits A B C, A C D. Rotate both triangles to fit the
    // shared indices. A lone triangle repeats its last corner.
    for (let j=0; j<indices.length;) {
      // Pack adjacent ears sharing an edge as one GPU instance. Never
      // change the diagonal or the original order of blended triangles.
      const pair = order || (j+5 < indices.length &&
        indices[j] === indices[j+3] && indices[j+2] === indices[j+4]);
      const a = indices[j + (pair ? 1 : 0)] * 2;
      const b = indices[j + (pair ? 2 : 1)] * 2;
      const c = indices[j + (pair ? 0 : 2)] * 2;
      const d = pair ? indices[j+5] * 2 : c;
      j += pair ? 6 : 3;
      this.#face(points[a]+tx,points[a+1]+ty,points[b]+tx,points[b+1]+ty,
        points[c]+tx,points[c+1]+ty,points[d]+tx,points[d+1]+ty,color);
    }
  }

  // Preserve the projected, CPU-quantized fan at rest. Airborne dust
  // instead uses the pose shader. A fade step replaces only the packed
  // words, without setting up a Graphics path or copying the whole art.
  #drawSettled(faces: ResidentFaces, p: Particle, key: string, version: Piece['version'],
    y: number, prior?: Art) {
    const length = (p.kind === 'dust' ? 5 : 1) * FACE_WORDS;
    let art = prior;
    if (!art || art.data.length < length) {
      const data = new Float32Array(length);
      art = {data, colors: new Uint32Array(data.buffer), start:0, end:0, home:0, lead:0,
        seen:this.#frame, x:0, y, alpha:1, version};
      this.#cache.set(key,art);
    }
    const colors = art.colors ??= new Uint32Array(art.data.buffer,art.data.byteOffset,art.data.length);
    const fresh = art.version !== version || art.y !== y || art.end-art.start !== length || art.alpha !== 1;
    if (fresh) {
      art.end = streamSpeck(p,y,art.data,colors,0);
      art.version = version;
      art.alpha = 1;
      art.y = y;
      art.start = art.lead = art.home = 0;
      art.generation = art.ticketFrame = undefined;
      this.rebuilt++;
    }
    art.seen = this.#frame;
    faces.append(art.data,colors,0,length,fresh ? undefined : art);
  }

  #translate(art: Art, x: number, y: number) {
    const p = art.local!, words = art.data, length = art.end - art.start;
    for (let i = 0, j = 0; i < length; i += FACE_WORDS) {
      words[i] = p[j++] + x; words[i+1] = p[j++] + y;
      if (words[i+7] > 1e29) continue;
      words[i+2] = p[j++] + x; words[i+3] = p[j++] + y;
      words[i+4] = p[j++] + x; words[i+5] = p[j++] + y;
      words[i+6] = p[j++] + x; words[i+7] = p[j++] + y;
    }
    art.x = x;
    art.y = y;
  }

  #rebuild(c: Piece, key: string | undefined, lead: number, x: number, y: number,
    alpha: number, bounds?: Bounds, prior?: Art): boolean {
    const start = this.#at;
    const translate = !!key && !this.shadow && !bounds &&
      ((c.version === 'shell' && key.startsWith('core:')) ||
       (c.vehicle !== undefined && typeof c.version === 'string' &&
        (c.version.startsWith('lane:') || c.version.startsWith('slope:'))));
    this.#positionCount = translate ? 0 : -1;
    this.#ox = x;
    // A fragment's terrain height was part of its vector paint. Its
    // centimetre pose stamp alone decides when to resample that height.
    this.#oy = c.paintY ?? y;
    this.#opacity = alpha;
    this.#fadeStart = start;
    this.#opacityRuns = key && c.fadeable && !bounds ? [] : undefined;
    this.rebuilt++;
    // Clearing a path emits a Pixi update. A direct face never dirties
    // that path, and a transform reset is enough between such commands.
    if (this.#usedPath) this.#scratch.clear();
    else this.#scratch.context.resetTransform();
    this.#usedPath = false;
    this.#caster = bounds ? (prior?.bounds ?? new Bounds()) : undefined;
    this.#caster?.clear();
    this.#transientBody = !key && c.paintY !== undefined && !bounds;
    c.run(this.#scratch);
    this.#transientBody = false;
    this.#flush();
    const count = this.#positionCount;
    this.#positionCount = -1;
    if (!this.#supported) return false;
    if (bounds && this.#caster) {
      if (this.#caster.isValid) bounds.addBounds(this.#caster);
      else if (!c.retain) {
        this.#caster.set(x,y,x,y);
        bounds.addBounds(this.#caster);
      } else this.#caster = undefined;
    }
    if (!this.#issuing) this.#changed(start, this.#at);
    if (key) {
      // A bank, dozer or shadow often changes its vertex count by only a
      // handful of faces. Reuse its allocation, never its stale tail.
      const length = this.#at - start;
      let data = prior?.data;
      if (!data || data.length < length || data.length > length * 2 + 144) {
        data = new Float32Array(prior ? length + Math.ceil(length / 8) : length);
      }
      // Copy packed bits without creating a subarray view per repaint.
      const colors = data === prior?.data && prior.colors ? prior.colors : new Uint32Array(data.buffer);
      for (let i=0; i<length; i++) colors[i] = this.#rgba[start+i];
      let local: Float64Array | undefined;
      if (count > 0) {
        local = prior?.local;
        if (local?.length === count) local.set(this.#positions.subarray(0, count));
        else local = this.#positions.slice(0, count);
      }
      const art: Art = prior ?? {data, start, home:start, lead, end:this.#at, x, y, alpha, seen:this.#frame, version:c.version};
      art.version = c.version;
      art.generation = art.ticketFrame = art.slot = undefined;
      art.local = local;
      art.command = c.immutable ? c : undefined;
      art.start = art.home = start;
      art.lead = lead;
      art.end = this.#at;
      art.depth = c.depth;
      art.bounds = this.#caster;
      art.x = x; art.y = y; art.alpha = alpha;
      art.opacityRuns = this.#opacityRuns;
      art.data = data; art.colors = colors;
      art.seen = this.#frame;
      if (!prior) this.#cache.set(key,art);
    }
    return true;
  }

  // Prime intact interiors only just outside the six-cell cutaway. The
  // player can turn around, so bound both the queue and its spare geometry.
  readonly layers = new TowerLayers();
  readonly #approaches = new WeakMap<Building, string>();
  #pending?: { pieces: Piece[]; offset: number; index: number };
  #spareMesh?: OverviewMesh;
  #plannedAt = -1;

  approach(b: Building, d: { x: number; y: number }, version: string) {
    if (this.#pending || this.#plannedAt === this.#frame || b.floors < 3 || b.openDecks || b.silos ||
        b.canopy || b.wallFrame || (b.coreCollapse && b.coreCollapse.phase !== 'standing') || b.monument || this.#approaches.get(b) === version) return false;
    const x = d.x - b.x, y = d.y - b.y;
    if (x < -11 || x > b.w * b.cellSize + 11 || y < -11 || y > b.d * b.cellSize + 11) return false;
    this.#approaches.set(b, version);
    this.#plannedAt = this.#frame;
    return true;
  }

  stage(pieces: Piece[], offset: number) {
    this.#pending = { pieces, offset, index: 0 };
  }

  #stageNext(renderer: WebGLRenderer) {
    const list = this.#pending!;
    const aux = this.#spareMesh ??= new OverviewMesh();
    aux.#renderer = renderer;
    // Bound the cost of planning only. The visible frame always draws
    // all requested pieces even if the driver beats this queue.
    const start = performance.now();
    for (let n = 0; n < 80 && list.index < list.pieces.length; n++) {
      if (n && !(n % 8) && performance.now() - start > .55) break;
      const c = list.pieces[list.index++]!;
      const key = c.key;
      if (!key || !c.retain || c.offsetY || c.offsetX || c.alpha !== undefined ||
          !(key.includes(':wall:') || key.includes(':inside:')) || this.#cache.has(key)) continue;
      if (aux.#cache.size > 4096) aux.#cache.clear();
      aux.#at = 0;
      aux.#dirty.length = 0;
      if (!aux.#rebuild(c, key, 0, 0, list.offset, 1)) {
        this.#pending = undefined;
        aux.destroy();
        this.#spareMesh = undefined;
        return;
      }
    }
    if (list.index >= list.pieces.length) this.#pending = undefined;
  }

  // The temporary town packer transfers ownership of the generated art.
  packStorey(renderer: WebGLRenderer, key: string, run: CachedDraw['run']) {
    this.#renderer = renderer;
    this.#at = this.#dirty.length = 0;
    if (!this.#rebuild({version:'shell',run},key,0,0,0,1)) return;
    const art = this.#cache.get(key);
    this.#cache.delete(key);
    return art;
  }

  installStoreys(art: Map<string,Art>) {
    for (const [key,a] of art) if (!this.#cache.has(key)) this.#cache.set(key,a);
  }

  /** Used only on the two temporary packers during dispatch. */
  prepareCar(device: WebGLRenderer, v: VehicleState, version: string, x: number, y: number,
    direct: boolean, run: CachedDraw['run'], model?: VehicleState) {
    this.#renderer = device;
    this.#at = 0;
    this.#dirty.length = 0;
    if (!this.#rebuild({ run, version }, 'car', 0, x, y, 1, direct ? new Bounds() : undefined)) return;
    const art = this.#cache.get('car')!;
    this.#cache.delete('car');
    art.seen = -1;
    art.preparedModel = model;
    const field = currentGround();
    let entry = opening.get(v);
    if (!entry) opening.set(v, entry = { sun: daylight().key, field: undefined, variants: [[], [], []] });
    if (this.shadow) { entry.field = field; entry.revision = field?.revision; }
    entry.variants[this.shadow ? direct ? 1 : 2 : 0]!.push(art);
  }

  #takeCar(v: VehicleState, c: Piece, direct: boolean) {
    const set = opening.get(v);
    if (!set) return;
    if (v.revision > 20 || set.sun !== daylight().key || (this.shadow &&
        (set.field !== currentGround() || set.revision !== set.field?.revision))) {
      opening.delete(v);
      return;
    }
    const frames = set.variants[this.shadow ? direct ? 1 : 2 : 0]!;
    for (let i = 0; i < frames.length; i++) {
      const art = frames[i]!;
      if (art.version === c.version && art.x === (c.offsetX ?? 0) && art.y === (c.offsetY ?? 0)) {
        frames.splice(i, 1);
        if (art.preparedModel) {
          adoptRoadPanels(v, art.preparedModel);
          art.preparedModel = undefined;
        }
        return art;
      }
    }
  }

  // Prepared traffic and nearby facades are consumed by either painter.
  #resolveArt(c: Piece, key: string, candidate: Art | undefined, x: number, y: number, alpha: number, direct: boolean) {
    let hit = candidate;
    if (c.vehicle && alpha === 1 && (hit?.version !== c.version ||
        hit?.x !== x || hit?.y !== y)) {
      const ready = this.#takeCar(c.vehicle, c, direct);
      if (ready) this.#cache.set(key, hit = ready);
    }
    if (!hit && this.#spareMesh) {
      const baked = this.#spareMesh.#cache.get(key);
      if (baked) {
        this.#spareMesh.#cache.delete(key);
        if (baked.version === c.version && baked.x === x && baked.y === y && alpha === 1)
          this.#cache.set(key, hit = baked);
      }
    }
    return hit;
  }

  #retire() {
    // Iterating entries would allocate a key/value tuple for every piece.
    if (this.#frame % 60 === 0) this.#cache.forEach((entry,key) => {
      if (entry.seen !== this.#frame) this.#cache.delete(key);
    });
  }

  // The resident atlas owns its geometry. It doesn't use the page gaps,
  // neighbour reflow, CPU draw order snapshots or dirty regions of the
  // ordinary vertex buffer. Its scratch writer always starts at zero.
  #drawResident(pieces: readonly (Piece | number)[], resident: ResidentFaces,
    packets: SpeckPackets, fades?: ReadonlyMap<string, number>, bounds?: Bounds) {
    this.#order.length = this.#spare.length = 0;
    const cache = this.#cache, frame = this.#frame;
    for (let i=0; i<pieces.length; i++) {
      const c = pieces[i];
      if (typeof c === 'number') {
        packets.issue(~c,resident);
        this.rebuilt++;
        continue;
      }
      const alpha = fades?.size && c.chunk ? (fades.get(c.chunk) ?? 1) * (c.alpha ?? 1) : c.alpha ?? 1;
      const key = c.version !== undefined && (!c.chunk || c.retain) ? c.key : undefined;
      const x = c.offsetX ?? 0, y = c.offsetY ?? 0;
      let art: Art | undefined;
      if (key) {
        art = cache.get(key);
        if (c.settledSpeck && alpha === 1) {
          this.#drawSettled(resident,c.settledSpeck,key,c.version,y,art);
          continue;
        }
        if (c.vehicle || (!art && this.#spareMesh)) art = this.#resolveArt(c,key,art,x,y,alpha,!!bounds);
        if (art && art.version === c.version && (art.alpha === alpha || (c.fadeable && art.opacityRuns))) {
          const shift = art.x !== x || art.y !== y;
          if (!shift || (art.local && !bounds)) {
            if (art.alpha !== alpha) this.#recolor(art,alpha);
            art.command = c.immutable ? c : undefined;
            art.seen = frame;
            art.depth = c.depth;
            if (bounds && art.bounds) bounds.addBounds(art.bounds);
            const length = art.end - art.start;
            const colors = art.colors ??= new Uint32Array(art.data.buffer,art.data.byteOffset,art.data.length);
            if (shift) resident.translated(art.local!,art.data,colors,length,x,y);
            else resident.append(art.data,colors,0,length,art);
            continue;
          }
        }
      }
      if (!this.#rebuild(c,key,0,x,y,alpha,bounds,art)) return false;
      if (this.#at) resident.append(this.#words,this.#rgba,0,this.#at);
      this.#at = 0;
    }
    this.#retire();
    if (!resident.upload(this.#renderer)) return false;
    this.#resetLayout = true;
    this.mesh.geometry = resident.geometry;
    this.mesh.visible = resident.geometry.instanceCount !== 0;
    packets.poses.upload();
    this.mesh.shader = this.poseShader ??= geometryShader(packets.poses.source,resident.source);
    if (this.#pending) this.#stageNext(this.#renderer);
    return true;
  }

  draw(renderer: WebGLRenderer, pieces: readonly (Piece | number)[], bounds?: Bounds, fades?: ReadonlyMap<string, number>, stream?: ParticleStream) {
    bounds?.clear();
    const frame = ++this.#frame;
    this.#renderer = renderer;
    this.#at = 0;
    this.rebuilt = 0;
    let checkpoint = 0, padding = 0, displaced = 0;
    // Thousands of interleaved live instances invalidate page anchors
    // faster than they can be reused. Pack one contiguous stream instead.
    const packets = stream?.packets;
    const resident = packets && !this.#smallBurst && renderer.texture
      ? this.resident ??= new ResidentFaces() : undefined;
    const leaving = this.#wasResident && !resident;
    this.#wasResident = !!resident;
    this.#issuing = resident;
    const poses = this.activePoses = packets?.poses;
    if (resident) {
      // At the first dense frame the standing city already provides a
      // useful size estimate. Reserve the two atlas ends in one step.
      const prior = this.mesh.geometry === this.geometry ? this.geometry.instanceCount : 0;
      const plain = stream!.count - packets!.poses.clouds;
      if (prior && stream!.count >= 4096) resident.prime(prior + plain);
      resident.begin(prior + stream!.count + 4*packets!.poses.clouds);
      return this.#drawResident(pieces,resident,packets!,fades,bounds);
    }
    const dense = (stream?.count ?? 0) >= 4096;
    const reset = !dense && this.#resetLayout;
    const last = this.#order, order = this.#spare;
    this.#spare = last;
    this.#order = order;
    order.length = dense ? 0 : pieces.length;
    if (!dense) order.fill(undefined);
    const walk = !dense && !reset && !bounds && pieces.length > 256;
    for (let i=0; i<pieces.length; i++) {
      const c = pieces[i]!;
      const lead = this.#at;
      if (typeof c === 'number') {
        // No intermediate polygons, Graphics instructions, or per-effect
        // cache probes. One contiguous dirty range for each painter run.
        do {
          const packet = ~(pieces[i] as number);
          this.#reserve(this.#at + 5*FACE_WORDS);
          this.#at = packets ? packets.submit(packet,this.#words,this.#rgba,this.#at)
            : streamSpeck(stream!.items[packet],stream!.shifts[packet],this.#words,this.#rgba,this.#at);
          this.rebuilt++;
          i++;
        } while (i < pieces.length && typeof pieces[i] === 'number');
        i--;
        this.#changed(lead,this.#at);
        continue;
      }
      const alpha = fades?.size && c.chunk ? (fades.get(c.chunk) ?? 1) * (c.alpha ?? 1) : c.alpha ?? 1;
      const candidate = c.key ? this.#cache.get(c.key) : undefined;
      if (!dense && candidate && candidate.command === c && candidate.alpha === alpha && !reset && candidate.seen === frame - 1 &&
          candidate.lead === lead && candidate.start - lead < MAX_GAP_WORDS) {
        if (bounds && candidate.bounds) bounds.addBounds(candidate.bounds);
        let entry = candidate, slot = candidate.slot;
        for (;;) {
          if (entry.start !== entry.lead) {
            padding += entry.start - entry.lead;
            checkpoint = entry.start;
          }
          entry.seen = frame;
          order[i] = entry;
          entry.slot = i;
          this.#at = entry.end;
          if (!walk || slot === undefined) break;
          const next = last[++slot];
          // Identity certifies geometry and depth only. Validate the previous
          // region, actual predecessor and any parent fade independently.
          if (!next?.command || next.seen !== frame - 1 || next.command !== pieces[i+1] ||
              next.start - this.#at >= MAX_GAP_WORDS) break;
          const cmd = next.command;
          if (fades?.size && cmd.chunk
              ? next.alpha !== (fades.get(cmd.chunk) ?? 1) * (cmd.alpha ?? 1)
              : next.alpha !== (cmd.alpha ?? 1)) break;
          if (next.lead !== this.#at) {
            // A car or interior changed the length of the preceding run.
            // Follow the same ordered commands through a small overflow;
            // their private copies are disjoint from the live buffer.
            const delta = this.#at - next.home;
            if (delta < 0 || delta >= REFLOW_WORDS) break;
            const length = next.end - next.start;
            if (next.start !== this.#at) {
              this.#reserve(this.#at + length);
              this.#words.set(length === next.data.length ? next.data : next.data.subarray(0, length), this.#at);
              this.#changed(this.#at, this.#at + length);
              next.end = this.#at + length;
            }
            next.lead = next.start = this.#at;
          }
          entry = next;
          i++;
        }
        continue;
      }
      const x = c.offsetX ?? 0, y = c.offsetY ?? 0;
      const key = c.version !== undefined && (!c.chunk || c.retain) ? c.key : undefined;
      const old = key ? this.#resolveArt(c,key,candidate,x,y,alpha,!!bounds) : undefined;
      const stable = !dense && !reset && old && old.seen === frame-1 &&
        old.version === c.version && old.depth === c.depth;
      // A car can displace the facade behind it without moving that
      // facade's permanent address. When the car leaves, its neighbours
      // return to their original slots. An overflow stops at the next
      // available page gap instead of propagating down the entire street.
      const anchored = stable && Math.abs(old.home - lead) < MAX_GAP_WORDS;
      if (anchored) {
        this.#at = Math.max(lead, old.home);
        // Re-anchor every displaced static neighbour together after a
        // large insertion. Replacing just the first anchor on each page
        // leaves the others fighting it and repeatedly repacks the city.
        if (lead - old.home >= REFLOW_WORDS && c.immutable) {
          if (lead - checkpoint >= PAGE_WORDS) {
            this.#at += GAP_WORDS / 2;
            this.#reserve(this.#at);
            checkpoint = this.#at;
          }
          old.home = this.#at;
        } else if (lead - old.home > PAGE_WORDS * 4) displaced++;
      } else if (key && reset && lead - checkpoint >= PAGE_WORDS) {
        this.#at += GAP_WORDS;
        this.#reserve(this.#at);
        checkpoint = this.#at;
      }
      const previous = !leaving && old && old.seen === frame - 1 && old.start === this.#at;
      if (this.#at !== lead) {
        const end = previous ? old.lead : this.#at;
        if (end > lead) {
          this.#words.fill(0, lead, end);
          this.#changed(lead, end);
        }
        padding += this.#at - lead;
      }
      const shift = old?.local && !bounds && (old.x !== x || old.y !== y);
      if (old && old.version === c.version && (shift || (old.x === x && old.y === y)) &&
          (old.alpha === alpha || (c.fadeable && old.opacityRuns))) {
        const fade = old.alpha !== alpha;
        if (fade) this.#recolor(old, alpha);
        if (shift) {
          old.generation = undefined;
          this.#translate(old, x, y);
        }
        old.command = c.immutable ? c : undefined;
        if (!dense && c.immutable) { old.slot = i; order[i] = old; }
        if (bounds && old.bounds) bounds.addBounds(old.bounds);
        old.seen = frame;
        old.lead = lead;
        old.depth = c.depth;
        const length = old.end - old.start;
        old.start = this.#at;
        if (!anchored) old.home = this.#at;
        if (fade || shift || !previous) {
          old.end = this.#at + length;
          this.#reserve(old.end);
          this.#words.set(length === old.data.length ? old.data : old.data.subarray(0, length), this.#at);
          this.#changed(this.#at, old.end);
        }
        this.#at = old.end;
        continue;
      }
      if (!this.#rebuild(c, key, lead, x, y, alpha, bounds, old)) return false;
      if (!dense && key && c.immutable) {
        const fresh = this.#cache.get(key)!;
        fresh.slot = i;
        order[i] = fresh;
      }
    }
    this.#retire();
    this.mesh.geometry = this.geometry;
    this.mesh.visible = this.#at !== 0;
    this.geometry.instanceCount = this.#at / FACE_WORDS;
    // Repack on the next frame if retired objects leave over 25% empty.
    this.#resetLayout = dense || padding > this.#at * .25 || displaced > Math.max(100, pieces.length / 4);
    if (dense && this.#at && this.#dirty.length) {
      this.#dirty.length = 2;
      this.#dirty[0] = 0;
      this.#dirty[1] = this.#at;
    }
    if (poses?.count) {
      poses.upload();
      this.mesh.shader = this.#pagedShader ??= geometryShader(poses.source,Texture.WHITE.source,false);
    } else this.mesh.shader = this.#shader;
    this.#upload(renderer);
    if (this.#pending) this.#stageNext(renderer);
    return true;
  }
}
