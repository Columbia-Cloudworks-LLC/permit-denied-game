import type { Graphics } from "pixi.js";
import { FLOOR_Z } from "../game/constants";
import type { Building } from "../structure/types";
import type { FlatDeck, WallSpan } from "./buildingSurfaces";
import { drawWorldPoly } from "./drawIso";
import { daylight } from "./lighting";
import { cast, clipToDeck, sweep, type Point, type Rect } from "./shadowGeometry";

interface Tower extends Rect { source: Building; top: number }
interface Receiver { towers: Tower[]; limits: [number, number][]; key: string; moving: boolean; revision: number }

/** A tower's upper envelope is a good proxy at street scale. Unlike the
 * ground pass, neighbouring surfaces see only the biggest shadow, so two
 * towers never double the contrast or require a mask per wall. */
export class Skyline {
  private readonly receivers = new WeakMap<Building, Receiver>();
  private readonly towers: Tower[] = [];
  private revision = 0;

  constructor(buildings: readonly Building[]) {
    for (const b of buildings) {
      if (!b.coreCollapse || b.floors < 5 || b.openDecks) continue;
      this.towers.push({ source: b, x: b.x, y: b.y, w: b.w * b.cellSize, d: b.d * b.cellSize, top: 0 });
    }
  }

  /** Both ground and upper receivers follow the continuous drop. */
  update(maxFloor: number): void {
    for (const t of this.towers) {
      const b = t.source, core = b.coreCollapse!;
      const top = b.retired || core.phase === "settled" ? 0 :
        Math.max(0, Math.min(maxFloor + 1, b.floors) * FLOOR_Z - core.drop);
      if (top !== t.top) { t.top = top; this.revision++; }
    }
  }

  cached(b: Building): Receiver | undefined {
    const receiver = this.receivers.get(b);
    return receiver?.towers.length ? receiver : undefined;
  }

  forBuilding(b: Building): Receiver | undefined {
    if (!this.towers.length) return;
    let receiver = this.receivers.get(b);
    if (!receiver) {
      const sun = daylight(), w = b.w * b.cellSize, d = b.d * b.cellSize;
      const limits: [number, number][] = [];
      const towers = this.towers.filter(t => {
        if (t.source === b) return false;
        const x = b.x + w / 2 - t.x - t.w / 2, y = b.y + d / 2 - t.y - t.d / 2;
        const along = -(x * sun.x + y * sun.y);
        const half = (Math.abs(sun.x) * (w + t.w) + Math.abs(sun.y) * (d + t.d)) / 2;
        const across = Math.abs(x * sun.y - y * sun.x);
        const near = Math.max(0, along - half) * Math.tan(sun.elevation);
        if (along <= 0 || near >= t.source.floors * FLOOR_Z ||
          across >= (Math.abs(sun.y) * (w + t.w) + Math.abs(sun.x) * (d + t.d)) / 2) return false;
        limits.push([near, (along + half) * Math.tan(sun.elevation) + b.floors * FLOOR_Z + 1]);
        return true;
      });
      receiver = { towers, limits, key: "", moving: false, revision: -1 };
      this.receivers.set(b, receiver);
    }
    if (!receiver.towers.length) return;
    if (receiver.revision === this.revision) return receiver;
    receiver.revision = this.revision;
    // While a shadow moves through this building only its clipped polygons
    // are dynamic. Keep a stable key for all the underlying stationary art.
    let key = "";
    receiver.moving = false;
    for (let i = 0; i < receiver.towers.length; i++) {
      const [lo, hi] = receiver.limits[i]!;
      const tower = receiver.towers[i]!;
      if (tower.source.coreCollapse?.phase === "falling" && tower.top > lo && tower.top < hi) {
        receiver.moving = true;
      }
      key += ":" + Math.max(lo, Math.min(hi, tower.top));
    }
    receiver.key = receiver.moving ? ":moving" : key;
    return receiver;
  }
}

function area(p: Point[]): number {
  let sum = 0;
  for (let i = 0; i < p.length; i++) {
    const a = p[i]!, b = p[(i + 1) % p.length]!;
    sum += a.x * b.y - a.y * b.x;
  }
  return Math.abs(sum) * .5;
}

export function shadeDeck(g: Graphics, deck: FlatDeck, alpha: number, receiver?: Receiver): void {
  if (!receiver) return;
  let cover: Point[] = [], best = 0;
  for (const t of receiver.towers) {
    if (t.top <= deck.z) continue;
    const p = clipToDeck(sweep(t.x + t.w / 2, t.y + t.d / 2, t.w, t.d, 0, 0, t.top - deck.z), deck);
    const size = area(p);
    if (size > best) { best = size; cover = p; }
  }
  cast(g, cover, alpha * daylight().opacity * .84, deck.z);
}

// A facade receives a convex four- or five-point silhouette. Each clipping
// plane can add at most one vertex. Double-buffer the outline and keep a
// separate copy of the largest receiver for the final draw.
const facadeA = new Float64Array(20), facadeB = new Float64Array(20);
const facadeCover = new Float64Array(20);
const surfaces = Array.from({length:11}, (_,n)=>Array.from({length:n},()=>({x:0,y:0,z:0})));

function clipEdge(from: Float64Array, n: number, to: Float64Array, axis: number, limit: number, low: boolean) {
  if (n < 6) return 0;
  let prev = n-2, count = 0;
  for (let i=0; i<n; i+=2) {
    const a=from[prev+axis], b=from[i+axis];
    const inside = low ? b >= limit : b <= limit;
    if (inside !== (low ? a >= limit : a <= limit)) {
      const f = (limit-a)/(b-a);
      to[count++] = from[prev]+f*(from[i]-from[prev]);
      to[count++] = from[prev+1]+f*(from[i+1]-from[prev+1]);
    }
    if (inside) {
      to[count++] = from[i];
      to[count++] = from[i+1];
    }
    prev=i;
  }
  return count;
}

/** Project the near and far top edges to the receiving wall plane. In this
 * local clip space x is distance along the facade and y is height. */
export function shadeFacade(g: Graphics, b: Building, span: WallSpan, alpha: number, receiver?: Receiver): void {
  if (!receiver) return;
  const sun = daylight(), south = span.dir === "south";
  const ray = south ? sun.dy : sun.dx, drift = south ? sun.dx : sun.dy;
  if (ray >= -.001) return;
  const cs = b.cellSize, z = span.floor * FLOOR_Z;
  const plane = south ? b.y + (span.gy0 + 1) * cs : b.x + (span.gx0 + 1) * cs;
  const x0 = south ? b.x + span.gx0 * cs : b.y + span.gy0 * cs;
  const x1 = south ? b.x + (span.gx1 + 1) * cs : b.y + (span.gy1 + 1) * cs;
  let best = 0, count = 0;
  for (const t of receiver.towers) {
    const near = Math.max(0, ((south ? t.y : t.x) - plane) / -ray);
    const far = ((south ? t.y + t.d : t.x + t.w) - plane) / -ray;
    if (far <= near || t.top - near <= z) continue;
    const lo = (south ? t.x : t.y) + near * drift, hi = lo + (south ? t.w : t.d);
    const shift = (far - near) * drift, top = t.top - near;
    const left = lo + Math.min(0, shift), right = hi + Math.max(0, shift);
    if (left >= x1 || right <= x0) continue;
    const a=facadeA, b=facadeB;
    a[0]=lo; a[1]=top; a[2]=hi; a[3]=top;
    let n=4;
    if (shift>0) { a[n++]=right; a[n++]=t.top-far; }
    a[n++]=right; a[n++]=-far; a[n++]=left; a[n++]=-far;
    if (shift<0) { a[n++]=left; a[n++]=t.top-far; }
    n=clipEdge(a,n,b,0,x0,true);
    n=clipEdge(b,n,a,0,x1,false);
    n=clipEdge(a,n,b,1,z,true);
    n=clipEdge(b,n,a,1,z+FLOOR_Z,false);
    let sum=0;
    for (let i=0; i<n; i+=2) {
      const j=i+2<n ? i+2 : 0;
      sum+=a[i]*a[j+1]-a[i+1]*a[j];
    }
    const size=Math.abs(sum)*.5;
    if (size>best) {
      best=size;
      count=n/2;
      for (let i=0; i<n; i++) facadeCover[i]=a[i];
    }
  }
  if (best <= .001) return;
  const surface = surfaces[count];
  for (let i=0; i<count; i++) {
    const v=surface[i];
    v.x=south ? facadeCover[i*2] : plane;
    v.y=south ? plane : facadeCover[i*2];
    v.z=facadeCover[i*2+1];
  }
  drawWorldPoly(g,surface,sun.shade,alpha*sun.opacity*.95);
}
