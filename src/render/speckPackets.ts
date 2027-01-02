import type { ResidentFaces } from './residentFaces';
import type { Particle } from '../structure/types';
import type { GeometryPoses } from './geometryPoses';
import { streamSpeck } from './effectsDraw';

// Read each live particle while its depth is computed. The sorted traversal
// gathers five words (x, y, width, height, tint). A cloud only needs a
// pose index, sentinel and tint. The vector fallback still emits full faces.
export class SpeckPackets {
  private data = new Float32Array(0);
  // Bitwise view for both packed tint and exact cached chip coordinates.
  colors = new Uint32Array(0);

  constructor(readonly poses: GeometryPoses) {}

  begin(capacity: number, live = 0) {
    this.poses.begin(live);
    if (capacity * 5 <= this.data.length) return;
    this.data = new Float32Array(Math.max(capacity * 5,this.data.length * 2));
    this.colors = new Uint32Array(this.data.buffer);
  }

  write(index: number, p: Particle, shift: number) {
    streamSpeck(p,shift,this.data,this.colors,index*5,this.poses);
  }

  issue(index:number, faces:ResidentFaces) {
    const i = index*5, src = this.data, color = this.colors[i+4];
    if (src[i+2] !== -Infinity) faces.chip(src[i],src[i+1],src[i+2],src[i+3],color);
    else faces.dust(src[i],color);
  }

  submit(index: number, words: Float32Array, rgba: Uint32Array, at: number) {
    const src = this.data, i = index*5;
    const x = src[i], y = src[i+1], color = this.colors[i+4];
    if (src[i+2] !== -Infinity) {
      words[at] = x; words[at+1] = y;
      words[at+2] = src[i+2]; words[at+3] = 0;
      words[at+4] = 0; words[at+5] = src[i+3];
      words[at+6] = 0; words[at+7] = 1e30;
      rgba[at+8] = color;
      return at+9;
    }
    for (let k=0; k<9; k+=2) {
      words[at] = 3*(x & 511); words[at+1] = x >> 9;
      words[at+2] = k;
      words[at+6] = 0; words[at+7] = -1e30;
      rgba[at+8] = color;
      at += 9;
    }
    return at;
  }
}
