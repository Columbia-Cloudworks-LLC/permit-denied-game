import { Buffer, BufferImageSource, BufferUsage, Geometry, type WebGLRenderer } from 'pixi.js';

// The painter owns an ordered list of (face address, RGBA) pairs. Changing
// order never moves a building's vertices. Each ordinary face occupies two
// neighbouring texels. The two ends grow toward one another, so a short
// dynamic frame doesn't force a second allocation for static city art.
const WIDTH = 2048, PER_ROW = WIDTH / 2;
const LIMIT = PER_ROW * 2048;
const DUST = LIMIT * 2;
const STRIDE = 8;
const FIRST_ROWS = 32;

export interface FaceBlock {
  generation?: number;
  address?: number;
  ticketFrame?: number;
  ticketStart?: number;
}

// A negative ticket encodes a masonry pose and its face. Six side faces
// follow the two seeded outlines. The other six are the two windings of
// the four- and six-corner caps. The table matches projectMasonry.
const caps = [[9,6,8,7],[0,3,1,2],[11,6,10,7],[7,8,10,9],[0,5,1,4],[4,3,1,2]];
export function slabSide(a: number,b: number,c: number) {
  if (a === b+6) return b;
  if (a === 0) return b === 3 ? 7 : 10;
  if (a === 9) return 6;
  if (a === 11) return 8;
  return c === 10 ? 9 : 11;
}

export const fetchFace = /* glsl */ `
  uniform highp sampler2D uFaces;
  in float aRef;
  const vec4 caps[6] = vec4[6](${caps.map(v=>'vec4('+v.map(n=>n+'.').join(',')+')').join(',')});
  vec2 unpackFace(float ref, vec2 selector) {
    int id = int(ref);
    if (id < 0) {
      int code = -id - 1;
      int slot = code >> 4, side = code & 15;
      ivec2 at = ivec2((slot & 511)*3, slot >> 9);
      vec4 top = texelFetch(uPoses, at + ivec2(2,0), 0);
      vec4 edge;
      if (side < 6) {
        int j = (side+1 == (top.z < 0. ? 4 : 6)) ? 0 : side+1;
        edge = vec4(side+6,side,j+6,j);
      } else edge = caps[side-6];
      return slabCorner(vec4(vec2(at),edge.xy),vec4(edge.zw,top.z,0.),selector);
    }
    if (id >= ${DUST}) {
      int wedge = id - ${DUST}, slot = wedge / 5;
      return dustCorner(vec3((slot & 511)*3,slot >> 9,2*(wedge%5)),selector);
    }
    if (id >= ${LIMIT}) id = textureSize(uFaces,0).y * ${PER_ROW} - 1 - (id - ${LIMIT});
    ivec2 at = ivec2((id & 1023)*2,id >> 10);
    vec4 ab = texelFetch(uFaces,at,0), cd = texelFetch(uFaces,at+ivec2(1,0),0);
    if (cd.w > 1e29) return ab.xy + selector.x * ab.zw + selector.y * cd.xy;
    vec4 pair = selector.y == 0. ? ab : cd;
    return selector.x == 0. ? pair.xy : pair.zw;
  }`;

export class ResidentFaces {
  #rows = FIRST_ROWS;
  private data = new Float32Array(this.#rows * WIDTH * 4);
  readonly source = new BufferImageSource({
    width:WIDTH,height:this.#rows,format:'rgba32float',scaleMode:'nearest',
    resource:this.data,autoGenerateMipmaps:false,alphaMode:'no-premultiply-alpha',
  });
  private tickets = new Float32Array(32768);
  #tint = new Uint32Array(this.tickets.buffer);
  readonly #buffer = new Buffer({data:this.tickets,usage:BufferUsage.VERTEX | BufferUsage.COPY_DST,shrinkToFit:false});
  readonly geometry = new Geometry({
    attributes: {
      aPosition: {buffer:new Float32Array([0,0, 1,0, 0,1, 1,1]),format:'float32x2'},
      aRef: {buffer:this.#buffer,format:'float32',stride:8,offset:0,instance:true},
      aColor: {buffer:this.#buffer,format:'unorm8x4',stride:8,offset:4,instance:true},
    },
    indexBuffer: new Uint16Array([0,1,2, 1,3,2]),
  });

  #serial = 1;
  #frame = 0;
  #clean = 0;
  #lastDirty = 0;
  #written = 0;
  #used = 0;
  #start = 0;
  #dynamic = 0;
  #at = 0;
  reused = 0;
  overflow = false;

  get active() { return this.#frame !== 0; }

  prime(estimate: number, tickets = 0) {
    if (!this.#frame && tickets) this.#reserve(tickets);
    if (!this.#frame) this.#space(Math.min(estimate, 512 * PER_ROW));
  }

  begin(minInstances = 0) {
    // A scene change or sustained churn retires whole generations. No
    // scan of the art map or per-frame free list is needed. Reclaim
    // unreachable blocks before growth threatens the transient reserve.
    if (this.#written > this.#used*1.5 + 32768 || this.#written + this.#dynamic > LIMIT*.9) {
      this.#serial++;
      this.#written = 0;
    }
    this.#frame++;
    this.#clean = this.#lastDirty = 0;
    this.#start = this.#written;
    this.#used = this.#dynamic = this.#at = this.reused = 0;
    this.overflow = false;
    // Dust contributes five wedges per pose. Their exact count is known
    // before traversal, so reserve once instead of copying active prefixes.
    this.#reserve(minInstances);
  }

  #reserve(n: number) {
    const size = this.#at + 2*n;
    if (size <= this.tickets.length) return;
    const next = new Float32Array(Math.max(this.tickets.length*2,size));
    // Packed RGBA can be a NaN when interpreted as a float.
    if (this.#at || this.#written) next.set(this.tickets);
    this.tickets = next;
    this.#tint = new Uint32Array(next.buffer);
  }

  #space(n: number) {
    const need = this.#written + this.#dynamic + n;
    if (need <= this.#rows*PER_ROW) return true;
    if (need > LIMIT) {
      this.overflow = true;
      return false;
    }
    while (need > this.#rows * PER_ROW) this.#rows *= 2;
    const next = new Float32Array(this.#rows * WIDTH * 4);
    next.set(this.data.subarray(0,this.#written*STRIDE));
    if (this.#dynamic) next.set(this.data.subarray(this.data.length-this.#dynamic*STRIDE),next.length-this.#dynamic*STRIDE);
    this.data = next;
    return true;
  }

  #put(id:number, color:number) {
    this.tickets[this.#at++] = id;
    this.#tint[this.#at++] = color;
    this.#lastDirty = this.#at;
  }

  dust(slot: number, color: number) {
    this.#reserve(5);
    const start = DUST+slot*5;
    // Commit the whole fan together, preserving all five consecutive IDs.
    const order = this.tickets, tint = this.#tint;
    let at = this.#at;
    for (let i=0; i<5; i++) {
      order[at++] = start+i;
      tint[at++] = color;
    }
    this.#lastDirty = this.#at = at;
  }

  slab(slot:number,a:number,b:number,c:number,color:number) {
    this.#reserve(1);
    this.#put(-1-(slot*16+slabSide(a,b,c)),color);
  }

  chip(x:number,y:number,w:number,h:number,color:number) {
    if (!this.#space(1)) return;
    this.#reserve(1);
    const a = this.data, i = a.length - (++this.#dynamic)*STRIDE;
    a[i]=x; a[i+1]=y; a[i+2]=w; a[i+3]=0;
    a[i+4]=0; a[i+5]=h; a[i+6]=0; a[i+7]=1e30;
    this.#put(LIMIT+this.#dynamic-1,color);
  }

  // Translate directly into the transient end of the atlas. The cached
  // floats stay at their original pose, including when the renderer
  // switches back to ordinary buffers. Round exactly once after adding
  // the current offset to each double-precision local coordinate.
  translated(local: Float64Array, w: Float32Array, rgba: Uint32Array, end: number, x: number, y: number) {
    const count = end / 9;
    if (!count || !this.#space(count)) return;
    this.#reserve(count);
    const data = this.data, order = this.tickets, tint = this.#tint;
    let at = this.#at, id = LIMIT + this.#dynamic;
    for (let i=0, j=0, k=data.length-(this.#dynamic+1)*STRIDE; i<end; i+=9, k-=STRIDE) {
      data[k] = local[j++] + x;
      data[k+1] = local[j++] + y;
      if (w[i+7] > 1e29) {
        // The remaining words are edge vectors and a planar marker.
        data[k+2] = w[i+2]; data[k+3] = w[i+3];
        data[k+4] = w[i+4]; data[k+5] = w[i+5];
        data[k+6] = w[i+6]; data[k+7] = w[i+7];
      } else {
        data[k+2] = local[j++] + x; data[k+3] = local[j++] + y;
        data[k+4] = local[j++] + x; data[k+5] = local[j++] + y;
        data[k+6] = local[j++] + x; data[k+7] = local[j++] + y;
      }
      order[at++] = id++;
      tint[at++] = rgba[i+8];
    }
    this.#dynamic += count;
    this.#lastDirty = this.#at = at;
  }

  // Only an unchanged, self-contained cache hit is eligible for residency.
  // A rebuilt or translated entry has a new generation on its next hit.
  append(w:Float32Array, rgba:Uint32Array, first:number, end:number, block?:FaceBlock) {
    const count = (end-first)/9;
    if (!count) return;
    this.#reserve(count);
    const hit = block?.generation === this.#serial;
    if (block) {
      // The stream advances monotonically. If this block starts at the
      // same word as last frame no earlier command can have overwritten it.
      const clean = hit && block.ticketFrame === this.#frame-1 && block.ticketStart === this.#at;
      block.ticketFrame = this.#frame;
      block.ticketStart = this.#at;
      if (clean) {
        this.reused += count;
        this.#used += count;
        this.#at += count*2;
        if (!this.#lastDirty) this.#clean = this.#at;
        return;
      }
    }
    if (hit) {
      const base = block.address!;
      this.reused += count;
      this.#used += count;
      const order = this.tickets, tint = this.#tint;
      let at = this.#at;
      for (let i=0, k=first+8; i<count; i++, k+=9) {
        order[at++] = base+i;
        tint[at++] = rgba[k];
      }
      this.#lastDirty = this.#at = at;
      return;
    }
    if (!this.#space(count)) return;
    if (block) {
      block.generation = this.#serial;
      block.address = this.#written;
      this.#used += count;
    }
    const data = this.data;
    for (let i=first; i<end; i+=9) {
      const id = block ? this.#written++ : data.length/STRIDE-1-this.#dynamic++;
      const j = STRIDE*id;
      data[j]=w[i]; data[j+1]=w[i+1]; data[j+2]=w[i+2]; data[j+3]=w[i+3];
      data[j+4]=w[i+4]; data[j+5]=w[i+5]; data[j+6]=w[i+6]; data[j+7]=w[i+7];
      this.#put(block ? id : LIMIT+this.#dynamic-1,rgba[i+8]);
    }
  }

  upload(renderer:WebGLRenderer) {
    if (this.overflow) return false;
    const source = this.source, gl = renderer.gl as WebGL2RenderingContext;
    if (source.resource !== this.data) {
      // Pixi initializes (and restores after context loss) from this mirror.
      source.resource = this.data;
      source.resize(WIDTH,this.#rows);
      source.update();
    } else if (this.#written !== this.#start || this.#dynamic) {
      // Force the correct active unit even if Pixi last sampled the atlas
      // on a different one. Keep Pixi's binding cache in sync.
      renderer.texture.unbind(source);
      renderer.texture.bindSource(source,0);
      // Image uploads can leave premultiplication enabled. A face texel
      // stores four coordinates, so its fourth value is never an alpha.
      // Restore the state expected by Pixi before any other draw.
      const multiply = gl.getParameter(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL);
      if (multiply) gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,false);
      try {
        if (this.#written !== this.#start) {
          const y = Math.floor(this.#start/PER_ROW);
          gl.texSubImage2D(gl.TEXTURE_2D,0,0,y,WIDTH,Math.ceil(this.#written/PER_ROW)-y,
            gl.RGBA,gl.FLOAT,this.data,y*WIDTH*4);
        }
        if (this.#dynamic) {
          const height = Math.ceil(this.#dynamic/PER_ROW);
          gl.texSubImage2D(gl.TEXTURE_2D,0,0,this.#rows-height,WIDTH,height,
            gl.RGBA,gl.FLOAT,this.data,(this.#rows-height)*WIDTH*4);
        }
      } finally {
        if (multiply) gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
      }
    }
    this.geometry.instanceCount = this.#at/2;
    if (this.#at) {
      if (this.#buffer.data !== this.tickets) this.#buffer.data = this.tickets;
      else if (this.#lastDirty) this.#buffer.update((this.#lastDirty-this.#clean)*4,this.#clean*4);
    }
    return true;
  }

  destroy() {
    this.geometry.destroy(true);
    this.source.destroy();
  }
}
