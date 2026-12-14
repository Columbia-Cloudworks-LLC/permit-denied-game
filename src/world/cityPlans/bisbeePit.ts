// The relief and ore washes share one excavation. Stretch the upper
// north wall, then vary bench widths between the two doglegs of the ramp.
function scale(r: number, t: number) {
  const lobe = .112*Math.sin(3*t+.8) + .047*Math.cos(5*t-.9) + .021*Math.sin(8*t);
  const broad = Math.sin(2.6 + t*2 + r*.148)*1.55;
  const seam = Math.cos(6*t - r*.26)*.9;
  return r*(1+lobe) + broad + seam;
}

export const pitPoint = (r: number, t: number) => ({
  x: 135 + scale(r,t)*Math.cos(t), y: 126 + .82*scale(r,t)*Math.sin(t), z: 0,
});

export function pitRadius(x: number, y: number) {
  const dx=x-135, dy=(y-126)/.82, distance=Math.hypot(dx,dy);
  if (distance>62) return distance;
  const t=Math.atan2(dy,dx);
  // Monotone with enough separation even where two lips almost meet.
  let lo=0, hi=82;
  for (let i=0;i<11;i++) {
    const mid=(lo+hi)*.5;
    if (scale(mid,t) < distance) lo=mid;
    else hi=mid;
  }
  return (lo+hi)*.5;
}

export const pond = Array.from({ length: 32 }, (_,i) => {
  const p = pitPoint(7, Math.PI*i/16);
  return [p.x,p.y] as const;
});
