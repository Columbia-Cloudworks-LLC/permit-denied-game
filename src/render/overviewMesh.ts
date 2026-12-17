import { ISO_H, ISO_W, ISO_Z } from '../game/constants';
import type { RoofVertex } from '../structure/types';
import { convexOrder } from './faceOrder';
import { earcut, Bounds, Buffer, BufferUsage, Geometry, Graphics, Mesh, Shader, Texture, type WebGLRenderer } from 'pixi.js';
import type { CachedDraw } from './drawCache';

// Only command records that are never mutated may opt into identity reuse.
type Piece = CachedDraw & { immutable?: boolean; depth?: number; mobile?: boolean; chunk?: string };
interface Art {
  command?: Piece;
  version: Piece['version'];
  x: number;
  y: number;
  alpha: number;
  data: Float32Array;
  seen: number;
  // [lead, start) was already cleared in the last frame this art was used.
  lead: number;
  start: number;
  end: number;
  depth?: number;
  bounds?: Bounds;
}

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
const PAGE_WORDS = 512 * FACE_WORDS;
const GAP_WORDS = 56 * FACE_WORDS;
const BURST_WORDS = 640 * FACE_WORDS;
const MAX_GAP_WORDS = 16384 * FACE_WORDS;

// Same projection, tint and premultiplied blending as Pixi's solid graphics.
const vertex = `
  in vec2 aPosition;
  in vec4 aAB;
  in vec4 aCD;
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
    // Planar instances carry a base point and two edge vectors. Arbitrary
    // polygons carry all four projected points to preserve their deformation.
    vec2 corner;
    if (aCD.w > 1e29) {
      corner = aAB.xy + aPosition.x * aAB.zw + aPosition.y * aCD.xy;
    } else {
      vec4 pair = aPosition.y == 0. ? aAB : aCD;
      corner = aPosition.x == 0. ? pair.xy : pair.zw;
    }
    vec3 p = uProjectionMatrix * uWorldTransformMatrix * uTransformMatrix * vec3(corner,1.);
    gl_Position = vec4(p.xy,0.,1.);
    if (uRound == 1.) {
      gl_Position.xy = floor((p.xy * .5 + .5) * uResolution + .5) / uResolution * 2. - 1.;
    }
    vColor = vec4(aColor.rgb * aColor.a, aColor.a) * uColor * uWorldColorAlpha;
  }`;
const fragment = `
  in vec4 vColor;
  out vec4 finalColor;
  void main() { finalColor = vColor; }`;

// Depth order changes rapidly during a collapse. Retain the ordered faces
// per piece, so inserting a particle never retessellates neighbouring houses.
export class OverviewMesh {
  private readonly cache = new Map<string, Art>();
  private readonly scratch = new Graphics();
  private words = new Float32Array(1 << 20);
  private rgba = new Uint32Array(this.words.buffer);
  private readonly buffer = new Buffer({data:this.words, usage:BufferUsage.VERTEX | BufferUsage.COPY_DST, shrinkToFit:false});
  // Every face shares the same four corner selectors and diagonal. Keeping
  // explicit opposite corners preserves warped panels and subpixel rounding.
  private readonly geometry = new Geometry({
    attributes: {
      aPosition: {buffer:new Float32Array([0,0, 1,0, 0,1, 1,1]), format:'float32x2'},
      aAB: {buffer:this.buffer, format:'float32x4', stride:36, offset:0, instance:true},
      aCD: {buffer:this.buffer, format:'float32x4', stride:36, offset:16, instance:true},
      aColor: {buffer:this.buffer, format:'unorm8x4', stride:36, offset:32, instance:true},
    },
    indexBuffer: new Uint16Array([0,1,2, 1,3,2]),
  });
  private readonly shader = Shader.from({gl:{vertex, fragment}, resources:{}});
  readonly mesh = new Mesh({geometry:this.geometry, shader:this.shader});
  private frame = 0;
  rebuilt = 0;
  get size() { return this.cache.size; }

  destroy() {
    this.mesh.destroy();
    this.geometry.destroy(true);
    this.shader.destroy();
    this.scratch.destroy({context:true});
    this.cache.clear();
  }

  private reserve(n: number) {
    if (n <= this.words.length) return;
    const next = new Float32Array(Math.max(n, this.words.length * 2));
    next.set(this.words);
    this.words = next;
    this.rgba = new Uint32Array(next.buffer);
  }

  private at = 0;
  private resetLayout = true;
  private readonly dirty: number[] = [];

  // Each pair is a half-open range of words. Fold short clean stretches
  // into the neighbouring upload to avoid a GL call for every particle.
  private changed(start: number, end: number) {
    if (start === end) return;
    const spans = this.dirty, n = spans.length;
    if (n && start - spans[n-1] <= MERGE_WORDS) spans[n-1] = end;
    else spans.push(start, end);
  }

  private upload(renderer: WebGLRenderer) {
    if (renderer.context.webGLVersion === 1) {
      // WebGL 1 cannot supply a source offset and length to bufferSubData.
      if (this.dirty.length) this.buffer.data = this.words.subarray(0, this.at);
    } else if (this.buffer.data !== this.words) {
      this.buffer.data = this.words;
    } else {
      // Pixi holds one pending range per buffer. Submit each before
      // assigning the next. Its full CPU copy also survives context loss.
      for (let i = 0; i < this.dirty.length; i += 2) {
        const start = this.dirty[i];
        this.buffer.update((this.dirty[i+1]-start)*4, start*4);
        renderer.buffer.updateBuffer(this.buffer);
      }
    }
    this.dirty.length = 0;
  }

  private ox = 0;
  private oy = 0;
  private opacity = 1;
  private renderer!: WebGLRenderer;
  private supported = true;
  private usedPath = false;

  private caster?: Bounds;
  constructor(shadow = false) {
    Object.assign(this.scratch, shadow ? { shadowFaces: this } : { overviewFaces: this });
  }

  // Flush paths and strokes between direct faces, preserving painter order.
  private flush() {
    const g = this.scratch;
    if (!g.context.instructions.length) return;
    if (this.caster) {
      const b = g.context.bounds;
      this.caster.addFrame(b.minX + this.ox,b.minY + this.oy,b.maxX + this.ox,b.maxY + this.oy);
    }
    const {geometryData:{vertices,indices}, batches} = this.renderer.graphicsContext.updateGpuContext(g.context);
    this.reserve(this.at + indices.length * 3);

    for (const batch of batches) {
      if (batch.texture !== Texture.WHITE || batch.topology !== 'triangle-list') this.supported = false;
      const color = (batch.color & 0xffffff) | ((batch.alpha * this.opacity * 255) << 24);
      const end = batch.indexOffset + batch.indexSize;
      for (let i=batch.indexOffset; i<end; i+=3) {
        const a = indices[i]! * 2, b = indices[i+1]! * 2, c = indices[i+2]! * 2;
        this.face(vertices[a]! + this.ox, vertices[a+1]! + this.oy,
          vertices[b]! + this.ox, vertices[b+1]! + this.oy,
          vertices[c]! + this.ox, vertices[c+1]! + this.oy,
          vertices[c]! + this.ox, vertices[c+1]! + this.oy, color);
      }
    }
    this.usedPath = true;
    g.context.instructions.length = 0;
  }

  private color(rgb:number, alpha:number) {
    return ((alpha * this.opacity * 255) << 24) | ((rgb & 255) << 16) | (rgb & 65280) | (rgb >>> 16);
  }

  private face(ax:number,ay:number,bx:number,by:number,cx:number,cy:number,dx:number,dy:number,color:number) {
    const w = this.words, i = this.at;
    w[i] = ax; w[i+1] = ay; w[i+2] = bx; w[i+3] = by;
    w[i+4] = cx; w[i+5] = cy; w[i+6] = dx; w[i+7] = dy;
    this.rgba[i+8] = color;
    this.at += FACE_WORDS;
  }

  quad(x:number,y:number,bx:number,by:number,dx:number,dy:number,rgb:number,alpha:number) {
    this.flush();
    this.reserve(this.at + FACE_WORDS);
    const m = this.scratch.getTransform();
    const tx = this.ox + m.tx, ty = this.oy + m.ty, color = this.color(rgb, alpha);
    this.plane(x+tx,y+ty,bx-x,by-y,dx-x,dy-y,color);
  }

  // The last word is outside the range of projected screen coordinates.
  private plane(x:number,y:number,ux:number,uy:number,vx:number,vy:number,color:number) {
    this.face(x,y,ux,uy,vx,vy,0,1e30,color);
  }

  beam(a: RoofVertex, b: RoofVertex, half: number, top: number, side: number, alpha: number) {
    const dx = b.x-a.x, dy = b.y-a.y, len = Math.hypot(dx,dy) || 1;
    const ux = (dx-dy)*ISO_W, uy = (dx+dy)*ISO_H-(b.z-a.z)*ISO_Z;
    const vx = -(dy+dx)/len*half*ISO_W, vy = (dx-dy)/len*half*ISO_H;
    const cross = ux*vy-uy*vx;
    if (Math.abs(cross)<1e-7 || Math.abs(ux)<1e-7) return false;
    this.flush();
    this.reserve(this.at + 4 * FACE_WORDS);
    const m = this.scratch.getTransform();
    const x = (a.x-a.y)*ISO_W + this.ox + m.tx;
    const y = (a.x+a.y)*ISO_H - a.z*ISO_Z + this.oy + m.ty;
    const h = .09 * ISO_Z;
    // Match the original winding and diagonal even when a beam tips over.
    const startX = x+vx+(cross>0 ? ux : 0), startY = y+vy+(cross>0 ? uy : 0);
    const alongX = cross>0 ? -ux : ux, alongY = cross>0 ? -uy : uy;
    const sideY = ux>0 ? y+h : y, rise = ux>0 ? -h : h;
    const edge = this.color(side, alpha);
    this.plane(startX,startY+h,alongX,alongY,-2*vx,-2*vy,this.color(side,alpha*.9));
    this.plane(x+vx,sideY+vy,0,rise,ux,uy,edge);
    this.plane(x-vx,sideY-vy,0,rise,ux,uy,edge);
    this.plane(startX,startY,alongX,alongY,-2*vx,-2*vy,this.color(top,alpha));
    return true;
  }

  appendFrame(words: Float32Array, y: number): boolean {
    const m = this.scratch.getTransform();
    if (this.ox || this.oy !== y || this.opacity !== 1 || m.tx || m.ty) return false;
    this.flush();
    this.reserve(this.at + words.length);
    const colors = new Uint32Array(words.buffer, words.byteOffset, words.length);
    for (let i=0; i<words.length; i+=18) {
      this.face(words[i+3],words[i+4],words[i+6],words[i+7],words[i],words[i+1],words[i+15],words[i+16],colors[i+2]);
    }
    return true;
  }

  polygon(points:number[],rgb:number,alpha:number) {
    this.flush();
    const order = convexOrder(points);
    const indices = order ?? triangleOrder(points) ?? earcut(points);
    this.reserve(this.at + indices.length * 3);
    const m = this.scratch.getTransform();
    const tx = this.ox + m.tx, ty = this.oy + m.ty, color = this.color(rgb, alpha);
    if (this.caster) {
      const b = this.caster;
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
    for (let j=0; j<indices.length; j+=order ? 6 : 3) {
      const a = indices[j + (order ? 1 : 0)] * 2;
      const b = indices[j + (order ? 2 : 1)] * 2;
      const c = indices[j + (order ? 0 : 2)] * 2;
      const d = order ? indices[j+5] * 2 : c;
      this.face(points[a]+tx,points[a+1]+ty,points[b]+tx,points[b+1]+ty,
        points[c]+tx,points[c+1]+ty,points[d]+tx,points[d+1]+ty,color);
    }
  }

  private rebuild(c: Piece, key: string | undefined, lead: number, x: number, y: number,
    alpha: number, bounds?: Bounds): boolean {
    const start = this.at;
    this.ox = x;
    this.oy = y;
    this.opacity = alpha;
    this.rebuilt++;
    // Clearing a path emits a Pixi update. A direct face never dirties
    // that path, and a transform reset is enough between such commands.
    if (this.usedPath) this.scratch.clear();
    else this.scratch.context.resetTransform();
    this.usedPath = false;
    this.caster = bounds ? new Bounds() : undefined;
    c.run(this.scratch);
    this.flush();
    if (!this.supported) return false;
    if (bounds && this.caster) {
      if (this.caster.isValid) bounds.addBounds(this.caster);
      else if (!c.retain) {
        this.caster.set(x,y,x,y);
        bounds.addBounds(this.caster);
      } else this.caster = undefined;
    }
    this.changed(start, this.at);
    if (key) this.cache.set(key, {
      command: c.immutable ? c : undefined,
      start, lead, end: this.at, depth: c.depth, bounds: this.caster, version: c.version, x, y, alpha,
      data: this.words.slice(start, this.at), seen: this.frame,
    });
    return true;
  }

  draw(renderer: WebGLRenderer, pieces: readonly Piece[], bounds?: Bounds) {
    bounds?.clear();
    const frame = ++this.frame;
    this.renderer = renderer;
    this.at = 0;
    this.rebuilt = 0;
    let checkpoint = 0, padding = 0, overflow = 0;
    const reset = this.resetLayout;
    for (let i=0; i<pieces.length; i++) {
      const c = pieces[i]!;
      const lead = this.at;
      const candidate = c.key ? this.cache.get(c.key) : undefined;
      // A retained facade or tree is usually still in its previous range.
      // The same immutable command includes the exact pose, light and tint.
      if (candidate && candidate.command === c && !reset && candidate.seen === frame - 1 &&
          candidate.lead === lead && candidate.start - lead < MAX_GAP_WORDS) {
        if (candidate.start !== lead) {
          padding += candidate.start - lead;
          checkpoint = candidate.start;
        }
        if (bounds && candidate.bounds) bounds.addBounds(candidate.bounds);
        overflow = 0;
        candidate.seen = frame;
        this.at = candidate.end;
        continue;
      }
      const x = c.offsetX ?? 0, y = c.offsetY ?? 0, alpha = c.alpha ?? 1;
      const key = c.version !== undefined && (!c.chunk || c.retain) ? c.key : undefined;
      const old = key ? candidate : undefined;
      const stable = !reset && old && old.seen === frame-1 &&
        old.version === c.version && old.depth === c.depth;
      // End a local reflow at the next available gap. Redistribute
      // slack as we move, otherwise even one extra speck on the next
      // frame could shift every building beyond the last collapse.
      if (stable && old.start >= lead && old.start - lead < MAX_GAP_WORDS) {
        this.at = old.start;
        if (this.at > lead) checkpoint = this.at;
      } else if (key && (reset || stable)) {
        const growth = stable ? lead - old.start : 0;
        if (growth > overflow + PAGE_WORDS / 2) {
          // A whole building can turn into thousands of triangles in one tick.
          this.at += BURST_WORDS;
        } else if (lead - checkpoint >= PAGE_WORDS) {
          this.at += GAP_WORDS;
        }
        if (this.at > lead) {
          this.reserve(this.at);
          checkpoint = this.at;
        }
      }
      if (stable) overflow = Math.max(0, this.at - old.start);
      const previous = old && old.seen === frame - 1 && old.start === this.at;
      if (this.at !== lead) {
        const end = previous ? old.lead : this.at;
        if (end > lead) {
          this.words.fill(0, lead, end);
          this.changed(lead, end);
        }
        padding += this.at - lead;
      }
      if (old && old.version === c.version && old.x === x && old.y === y && old.alpha === alpha) {
        old.command = c.immutable ? c : undefined;
        if (bounds && old.bounds) bounds.addBounds(old.bounds);
        old.seen = frame;
        old.lead = lead;
        old.depth = c.depth;
        old.start = this.at;
        if (!previous) {
          old.end = this.at + old.data.length;
          this.reserve(old.end);
          this.words.set(old.data, this.at);
          this.changed(this.at, old.end);
        }
        this.at = old.end;
        continue;
      }
      if (!this.rebuild(c, key, lead, x, y, alpha, bounds)) return false;
    }
    if (frame % 60 === 0) for (const [key,entry] of this.cache) if (entry.seen !== frame) this.cache.delete(key);
    this.mesh.visible = this.at !== 0;
    this.geometry.instanceCount = this.at / FACE_WORDS;
    // Repack on the next frame if retired objects leave over 25% empty.
    this.resetLayout = padding > this.at * .25;
    this.upload(renderer);
    return true;
  }
}
