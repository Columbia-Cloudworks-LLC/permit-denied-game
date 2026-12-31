export interface ImpactDisc { x:number; y:number; rx:number; ry:number }

/** Projected impacts share an aspect ratio. Work in the plane where they're
 * circles, subtract the covered angular intervals, then project the exposed
 * arcs back onto the screen. Nested volleys only need one perimeter. */
export function volleyEdge(discs: ImpactDisc[]): string {
  const tau = 2 * Math.PI;
  let path = '';
  for (const [i,disc] of discs.entries()) {
    const {x,y,rx,ry} = disc;
    if (!rx || !ry) continue;
    const covered: [number,number][] = [];
    for (const [j,other] of discs.entries()) {
      if (i===j) continue;
      const dx=other.x-x, dy=(other.y-y)*rx/ry;
      const d=Math.hypot(dx,dy), r=other.rx;
      if (d>=rx+r || d+r<rx) continue;
      if (d+rx<=r) {
        if (d===0 && rx===r && i<j) continue;
        covered.length=0;
        covered.push([0,tau]);
        break;
      }
      if (d+r===rx) continue;
      const a=(tau+Math.atan2(dy,dx))%tau;
      const half=Math.acos(Math.max(-1,Math.min(1,(d*d+rx*rx-r*r)/(2*d*rx))));
      if (a-half<0) covered.push([a-half+tau,tau]);
      if (a+half>tau) covered.push([0,a+half-tau]);
      covered.push([Math.max(0,a-half),Math.min(tau,a+half)]);
    }
    if (!covered.length) {
      path+=`M${x-rx} ${y}a${rx} ${ry} 0 1 0 ${2*rx} 0a${rx} ${ry} 0 1 0 ${-2*rx} 0Z`;
      continue;
    }
    const point=(a:number)=> (x+rx*Math.cos(a)).toFixed(1)+' '+(y+ry*Math.sin(a)).toFixed(1);
    let start=0;
    covered.sort((a,b)=>a[0]-b[0]);
    covered.push([tau,tau]);
    for (const [end,next] of covered) {
      if (end>start+.001) path+=`M${point(start)}A${rx} ${ry} 0 ${end-start>Math.PI ? 1 : 0} 1 ${point(end)}`;
      start=Math.max(start,next);
    }
  }
  return path;
}
