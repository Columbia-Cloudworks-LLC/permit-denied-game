import type { Point } from '../game/worksSites';

type Bounds = { width: number; height: number; left: number; right: number; top: number; bottom: number };
interface Shortcut extends Point {
  off: boolean;
  bearing: number;
}

/** Positions are in window CSS pixels. A visible fixture wins over a nearby
 * edge shortcut. Never put a button on the cab, or stack two hit targets.
 * All fixtures remain accessible by a ground tap even on a crowded edge. */
export function firePins(points: Point[], box: Bounds, deckTop: number, cab: Point) {
  const portrait = box.height > box.width;
  const side = !portrait && box.height < 550 ? 145 : 29;
  const left = box.left + side, right = box.right - side;
  const bottom = Math.min(box.bottom - 36, deckTop - 48);
  const top = Math.min(bottom, box.top + (portrait ? 185 : 148));
  const clamp = (v:number, lo:number, hi:number) => Math.round(Math.max(lo,Math.min(hi,v)));
  const slots: (Shortcut | undefined)[] = Array.from({length:points.length});
  const near = (p: Point,q: Point,dx:number,dy:number) => Math.abs(p.x-q.x)<dx && Math.abs(p.y-q.y)<dy;
  const atEdge = (p: Point) => p.x<left || p.x>right || p.y<top || p.y>bottom;
  const order = points.map((p,i)=>({p,i})).sort((a,b)=>Number(atEdge(a.p))-Number(atEdge(b.p)));
  for (const {p,i} of order) {
    const x = clamp(p.x,left,right), y = clamp(p.y,top,bottom);
    const edge = atEdge(p);
    const fits = (s:Point) => !slots.some(q=>q && near(q,s,48,60));
    if (!edge && !fits({x,y})) continue;
    const candidates:Point[] = [{x,y}];
    if (edge) {
      const dx = p.x < cab.x ? -1 : 1;
      candidates.push({x:clamp(cab.x + dx*82,left,right),y});
      for(const n of [1,-1,2,-2,3,-3]) {
        if (p.y<top || p.y>bottom) candidates.push({x:clamp(x+n*49,left,right), y});
        if (p.x<left || p.x>right) candidates.push({x,y:clamp(y+n*61,top,bottom)});
      }
    }
    const pos = candidates.find(s=>fits(s) && !(edge && near(s,cab,72,56)));
    if(pos) slots[i]={...pos,off:edge,bearing:Math.atan2(p.y-pos.y,p.x-pos.x)};
  }
  return slots;
}
