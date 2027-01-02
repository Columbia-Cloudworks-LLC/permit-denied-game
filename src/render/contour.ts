import { earcut } from 'pixi.js';

// The screen projection of a six-sided slab stays convex until it turns edge
// on. Check each turn AND the diagonals to reject stars and folded panels.
const hexCCW = [4,5,0, 4,0,1, 4,1,2, 4,2,3];
const hexCW  = [1,0,5, 1,5,4, 1,4,3, 1,3,2];

function turn(p: number[], a: number, b: number, c: number) {
  return (p[b] - p[a]) * (p[c+1] - p[b+1]) - (p[b+1] - p[a+1]) * (p[c] - p[b]);
}
export function hexOrder(p: number[]) {
  // A self-intersecting star can turn in one direction at every
  // vertex. Only a single left-to-right run is allowed.
  let rises = 0;
  for (let j = 0, i = 10, h = 8; j < 12; h=i, i=j, j+=2)
    if (p[j] > p[i] && p[i] <= p[h] && ++rises > 1) return;
  const d = turn(p,0,2,4) > 0 ? 1 : -1;
  if (d*turn(p,0,2,4) > 1e-7 && d*turn(p,2,4,6) > 1e-7 &&
      d*turn(p,4,6,8) > 1e-7 && d*turn(p,6,8,10) > 1e-7 &&
      d*turn(p,8,10,0) > 1e-7 && d*turn(p,10,0,2) > 1e-7 &&
      d*turn(p,0,4,8) > 1e-7 && d*turn(p,2,6,10) > 1e-7) {
    return d > 0 ? hexCCW : hexCW;
  }
}

// A moving shadow draped across hills can have hundreds of outline samples.
// Store the circular contour in reusable arrays. For every 32 consecutive
// samples keep a spatial bound and a mask of possible blockers. Removing an
// ear changes only its two neighbours. Holes, folds that need repair, and
// oversized rings stay with Pixi's general triangulator.
export class Contour {
  #previous = new Uint16Array(0);
  #next = new Uint16Array(0);
  #masks = new Int32Array(0);
  #bounds = new Float64Array(0);
  readonly #orders: number[][] = [];
  #blocks = 0;
  #heights = new Float64Array(0);

  #update(p: number[], i: number) {
    const bit = 1 << i, block = i >> 5;
    if (turn(p,this.#previous[i]*2,i*2,this.#next[i]*2) <= 0) this.#masks[block] |= bit;
    else this.#masks[block] &= ~bit;
  }

  #blocked(p: number[], a: number, b: number, c: number) {
    const ax = p[2*a], ay = p[2*a+1], bx = p[2*b], by = p[2*b+1], cx = p[2*c], cy = p[2*c+1];
    const l = Math.min(ax,bx,cx), t = Math.min(ay,by,cy);
    const r = Math.max(ax,bx,cx), d = Math.max(ay,by,cy);
    // This is a broad phase only. Pad both ends for rounding and
    // always use the original screen coordinates for edge inclusion.
    const hs = this.#heights;
    const small = this.#blocks === 1;
    const low = small ? -Infinity : Math.min(hs[a],hs[b],hs[c]) - 1e-6;
    const high = small ? Infinity : Math.max(hs[a],hs[b],hs[c]) + 1e-6;
    const bounds = this.#bounds, masks = this.#masks;
    for (let k = 0; k < this.#blocks; k++) {
      let mask = masks[k];
      if (!mask || (!small && (bounds[k*4+1] > high || bounds[k*4+3] < low || bounds[k*4] > r || bounds[k*4+2] < l))) continue;
      // Endpoints can be reflex vertices. Discard their own bits before
      // scanning, including across the join between the last and first block.
      if ((a >>> 5) === k) mask &= ~(1 << a);
      if ((c >>> 5) === k) mask &= ~(1 << c);
      while (mask) {
        const i = (k << 5) + 31 - Math.clz32(mask);
        mask ^= 1 << i;

        const x = p[i*2], y = p[i*2+1];
        if (x < l || x > r || hs[i] < low || hs[i] > high ||
            y < t || y > d || (x === ax && y === ay)) continue;
        // Keep the orientation and edge inclusion tests in screen precision.
        if ((cx-x)*(ay-y) >= (ax-x)*(cy-y) && (ax-x)*(by-y) >= (bx-x)*(ay-y) &&
            (bx-x)*(cy-y) >= (cx-x)*(by-y)) return true;
      }
    }
    return false;
  }

  // The caller consumes the result synchronously before the next outline.
  indices(p: number[]): number[] {
    const n = p.length / 2;
    if (n < 5 || n > 2048 || (p[0] === p[p.length-2] && p[1] === p[p.length-1])) return earcut(p);
    if (n > this.#previous.length) {
      const size = Math.max(256,n*2);
      this.#previous = new Uint16Array(size);
      this.#next = new Uint16Array(size);
      this.#heights = new Float64Array(size);
      this.#masks = new Int32Array(Math.ceil(size/32));
      this.#bounds = new Float64Array(this.#masks.length * 4);
    }
    const previous = this.#previous, next = this.#next, masks = this.#masks;
    const bounds = this.#bounds, heights = this.#heights;
    // Switching between a long shadow and a tiny contact outline should
    // not repeatedly truncate and regrow the large backing store.
    const triangles = this.#orders[Math.clz32(n)] ??= [];
    this.#blocks = Math.ceil(n/32);
    let sum = 0, last = 2*n-2;
    if (this.#blocks === 1) {
      // No block can be rejected for a single short contact ring.
      // Skip fitting a shear. Winding and edge tests stay in screen space.
      masks[0] = 0;
      for (let j = 0; j < p.length; j += 2) {
        sum += (p[last]-p[j])*(p[j+1]+p[last+1]);
        last = j;
      }
    } else {
      // Align the block bounds with a long, oblique shadow. A sparse fit
      // through its first sample is enough. Vertical outlines already have
      // tight x bounds. Never change the points used to clip the ears.
      let xy = 0, xx = 0;
      for (let j = 8; j < p.length; j += 8) {
        const x = p[j] - p[0];
        xy += x * (p[j+1] - p[1]);
        xx += x * x;
      }
      const shear = Math.abs(xy) < 4 * xx ? xy / xx : 0;
      for (let k = 0; k < this.#blocks; k++) {
        let left = Infinity, top = Infinity, right = -Infinity, bottom = -Infinity;
        for (let j = k*64, end = Math.min(j+64,n*2); j < end; j += 2) {
          const x = p[j], y = p[j+1];
          sum += (p[last]-x)*(y+p[last+1]);
          last = j;
          const h = heights[j>>1] = y - x*shear;
          left = Math.min(x,left); top = Math.min(h,top);
          right = Math.max(x,right); bottom = Math.max(h,bottom);
        }
        bounds[4*k] = left; bounds[4*k+1] = top;
        bounds[4*k+2] = right; bounds[4*k+3] = bottom;
        masks[k] = 0;
      }
    }
    const direction = sum > 0 ? 1 : -1;
    let b = direction === 1 ? n-1 : 0;
    for (let i = 0; i < n; i++) {
      previous[i] = i-direction; next[i] = i+direction;
    }
    previous[b === 0 ? n-1 : 0] = b;
    next[b] = b === 0 ? n-1 : 0;
    for (let i = 0; i < n; i++) this.#update(p,i);
    let at = 0, left = n, misses = 0;
    while (left > 2) {
      const a = previous[b], c = next[b];
      if ((masks[b >> 5] & (1 << b)) || this.#blocked(p,a,b,c)) {
        b = c;
        if (++misses >= left) return earcut(p);
        continue;
      }
      triangles[at++] = a; triangles[at++] = b; triangles[at++] = c;
      next[a] = c; previous[c] = a;
      // The clipped vertex was convex so it was already clear in the mask.
      this.#update(p,a); this.#update(p,c);
      b = c;
      misses = 0;
      left--;
    }
    triangles.length = at;
    return triangles;
  }
}
