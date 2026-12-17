// Pixi uses Earcut. Convex quads have only two possible index patterns,
// selected by winding. Preserve its diagonal even for subpixel details.
const forward = [2,3,0,2,0,1], reverse = [1,0,3,1,3,2];
export function convexOrder(p: number[]) {
  if (p.length === 8) {
    const ax=p[2]!-p[0]!, ay=p[3]!-p[1]!, bx=p[4]!-p[2]!, by=p[5]!-p[3]!;
    const cx=p[6]!-p[4]!, cy=p[7]!-p[5]!, dx=p[0]!-p[6]!, dy=p[1]!-p[7]!;
    const a=ax*by-ay*bx, b=bx*cy-by*cx, c=cx*dy-cy*dx, d=dx*ay-dy*ax;
    if (a>0 && b>0 && c>0 && d>0) return forward;
    if (a<0 && b<0 && c<0 && d<0) return reverse;
  }
  return undefined;
}
