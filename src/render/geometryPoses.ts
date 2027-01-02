import { BufferImageSource } from 'pixi.js';

// Three consecutive texels hold a projected slab or a dust cloud. The interleaved
// painter buffer holds five references in the same slots as the original
// fan. No sorting by material, separate depth pass or per-cloud GL calls.
const PER_ROW = 512;
const WIDTH = 3 * PER_ROW;
const STRIDE = 12;
const MAX_ROWS = 2048; // Guaranteed by WebGL 2. Overflow uses the vector painter.

export class GeometryPoses {
  private rows = 1;
  data = new Float32Array(WIDTH * 4);
  readonly source = new BufferImageSource({
    width: WIDTH, height: 1, format: 'rgba32float', scaleMode: 'nearest',
    alphaMode: 'no-premultiply-alpha', resource: this.data, autoGenerateMipmaps: false,
  });
  count = 0;
  clouds = 0;
  slabs = 0;
  column = 0;
  row = 0;

  // Reserve enough addresses for all particles before staging any. Slabs
  // are appended later and can fall back individually if the table fills.
  static fits(capacity: number) { return capacity <= PER_ROW * MAX_ROWS; }

  begin(expected = 0) {
    this.count = this.clouds = this.slabs = 0;
    // No poses survive begin(). On a burst, grow once before writing
    // clouds instead of copying the entire texture at every power of two.
    if (expected > this.rows * PER_ROW) {
      while (this.rows < MAX_ROWS && this.rows * PER_ROW < expected) this.rows *= 2;
      this.data = new Float32Array(this.rows * WIDTH * 4);
    }
  }

  private allocate(x: number, y: number) {
    const id = this.count;
    if (id === PER_ROW * MAX_ROWS) return -1;
    const row = id >>> 9;
    if (row === this.rows) {
      this.rows *= 2;
      const more = new Float32Array(this.rows * WIDTH * 4);
      more.set(this.data);
      this.data = more;
    }
    this.count++;
    this.column = 3*(id & (PER_ROW-1));
    this.row = row;
    // Keep sub-ULP offsets until the last vertex addition, even for clouds
    // several thousand world pixels from the projection origin.
    const data = this.data, start = id * STRIDE;
    data[start] = x;
    data[start+1] = y;
    data[start+2] = x-data[start];
    data[start+3] = y-data[start+1];
    return start;
  }

  // Write the clipped profile once per slab, not once for each face.
  // Keep offset additions in the same order as the CPU painter.
  cut = 0;
  slab(basis: Float64Array, ox: number, tx: number, oy: number, ty: number) {
    const start = this.allocate(basis[0]+ox+tx,basis[1]+oy+ty);
    if (start < 0) return false;
    const data = this.data;
    for (let i=2;i<9;i++) data[start+i+2]=basis[i];
    this.cut=basis[8];
    this.slabs++;
    return true;
  }

  cloud(x: number, y: number) {
    const start = this.allocate(x,y);
    if (start < 0) throw new Error('Particle packet capacity exceeded');
    this.clouds++;
    return start+4;
  }

  upload() {
    if (!this.count) return;
    const rows = Math.ceil(this.count/PER_ROW);
    const current = this.source.height;
    this.source.resource = this.data;
    // Pixi uploads the whole texture. Keep the larger backing store for
    // bursts but round GPU uploads to blocks of 16 rows (384 KiB). Delay
    // shrinking to avoid reallocating around the same boundary every frame.
    if (rows > current || rows*2 < current) {
      const height = rows <= 16 ? 2 ** Math.ceil(Math.log2(rows)) : Math.ceil(rows/16)*16;
      if (height !== current) this.source.resize(WIDTH,height);
    }
    this.source.update();
  }
}

// Precompute the three immutable directions per vertex at program creation.
// Keep the very last wedge degenerate after the ninth perimeter sample.
function circle(frequency: number) {
  return Array.from({length:9}, (_,k) => {
    const a = k*2*Math.PI*frequency/9;
    return 'vec2(' + Math.cos(a).toFixed(16) + ',' + Math.sin(a).toFixed(16) + ')';
  }).join(', ');
}

export const poseVertex = /* glsl */ `
  uniform highp sampler2D uPoses;
  const vec2 ring[9] = vec2[9](${circle(1)});
  const vec2 waves[9] = vec2[9](${circle(3)});
  const vec2 ripples[9] = vec2[9](${circle(7)});
  // The sign of cut selects the clipped brick or slab profile from
  // debrisDraw.outline. Indices 0..5 are bottom corners, 6..11 are top.
  vec2 slabPoint(int i, float cut) {
    if (i == 0) return vec2(-.5);
    if (cut < 0.) {
      if (i == 1) return vec2(.5 + cut*.3,-.47);
      if (i == 2) return vec2(.32 + cut,.28);
      return vec2(-.5,.5);
    }
    if (i == 1) return vec2(.5-cut,-.5);
    if (i == 2) return vec2(.5,cut-.5);
    if (i == 3) return vec2(.46,.5);
    if (i == 4) return vec2(cut-.5,.45);
    return vec2(-.5,.36-cut*.4);
  }
  vec2 slabCorner(vec4 ab, vec4 cd, vec2 selector) {
    ivec2 at = ivec2(ab.xy);
    vec4 origin = texelFetch(uPoses, at, 0);
    vec4 axes = texelFetch(uPoses, at + ivec2(1,0), 0);
    vec2 lift = texelFetch(uPoses, at + ivec2(2,0), 0).xy;
    vec2 edge = selector.y == 0. ? ab.zw : cd.xy;
    int id = int(selector.x == 0. ? edge.x : edge.y);
    vec2 uv = slabPoint(id % 6, cd.z);
    vec2 delta = axes.xy * uv.x + axes.zw * uv.y;
    if (id >= 6) delta += lift;
    return origin.xy + (origin.zw + delta);
  }
  vec2 dustCorner(vec3 ref, vec2 selector) {
    ivec2 at = ivec2(ref.xy);
    vec4 origin = texelFetch(uPoses, at, 0);
    if (selector.y == 1. && selector.x == 0.) return origin.xy;
    int i = int(ref.z + selector.x + selector.y);
    if (i >= 9) i = 0;
    vec4 axes = texelFetch(uPoses, at + ivec2(1,0), 0);
    vec4 wave = texelFetch(uPoses, at + ivec2(2,0), 0);
    float scale = 1. + dot(wave.xy, waves[i]) + dot(wave.zw, ripples[i]);
    vec2 d = ring[i];
    float c = cos(axes.y), s = sin(axes.y);
    vec2 delta = axes.x*vec2(c*d.x-s*d.y,(s*d.x+c*d.y)*axes.z);
    return origin.xy + (origin.zw + delta * scale);
  }
`;
