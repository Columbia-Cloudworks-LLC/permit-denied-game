import type { Graphics } from 'pixi.js';
import { signs, type Strip, type Paint } from '../sim/countyStrips';
import { moves } from '../sim/countyRoster';
import { headingOffset } from './drawIso';
import { worldToScreen } from '../world/iso';

type Film = Paint & { fade: number };

// Join only the continuous parts of a resurfacer's pass. A gap in the
// seven-bit hit mask has to stay bare, including beside a wall.
export function films(strips: readonly Strip[]) {
  const patches: Film[] = [];
  for (const p of strips) {
    if (signs(p.move) || p.left <= 0) continue;
    for (let i = 0; i < 7;) {
      if (!(p.mask & (1 << i))) {
        i++;
        continue;
      }
      const first = i;
      do i++;
      while (i < 7 && p.mask & (1 << i));
      const q = headingOffset(p.x, p.y, p.angle, 0, ((first + i - 7) * p.width) / 14);
      const width = ((i - first) * p.width) / 7;
      const fade = Math.min(1, p.left);
      const match = patches.find((a) => {
        if (
          p.move !== a.move ||
          width !== a.width ||
          a.angle !== p.angle ||
          Math.abs(p.z - a.z) > 0.12 ||
          a.fade !== fade
        )
          return false;
        const x = q.x - a.x,
          y = q.y - a.y;
        return (
          Math.abs(y * Math.cos(p.angle) - x * Math.sin(p.angle)) < 0.09 && Math.hypot(x, y) <= (p.depth + a.depth) / 2
        );
      });
      if (!match) {
        patches.push({ ...q, z: p.z, angle: p.angle, depth: p.depth, width, fade, move: p.move });
        continue;
      }
      const u = (q.x - match.x) * Math.cos(p.angle) + (q.y - match.y) * Math.sin(p.angle);
      const lo = Math.min(-match.depth / 2, u - p.depth / 2),
        hi = Math.max(match.depth / 2, u + p.depth / 2);
      Object.assign(match, headingOffset(match.x, match.y, p.angle, (hi + lo) / 2, 0));
      match.depth = hi - lo;
    }
  }
  return patches;
}

export function gloss(g: Graphics, p: Film, t: number) {
  const x = p.depth * 0.5,
    y = p.width * 0.5,
    icy = p.move === 'ice',
    oil = p.move === 'grease';
  const point = (u: number, v: number) => {
    const q = headingOffset(p.x, p.y, p.angle, u, v);
    const a = worldToScreen(q.x, q.y, p.z + 0.055);
    return [a.x, a.y];
  };
  if (icy) return glaze(g,x,y,point,p,t);
  const tone = moves[p.move].color;
  const edge = oil ? 0xc792eb : 0xfaf6df;
  const n = Math.ceil(x * 1.8);
  const rim = (side: number, inset: number) => {
    const row: number[][] = [];
    for (let i = 0; i <= n; i++) {
      const k = i / n,
        bend = Math.abs(2 * k - 1);
      const h = 1 - 0.072 * Math.sin(i * 4.8 + p.y + side) - 0.05 * Math.sin(i * 13.2 + side * p.x) - 0.27 * bend ** 10;
      row.push(point((2 * k - 1) * x * 0.955, side * y * (h - inset)));
    }
    return row;
  };
  // Tapered, broken banks. The asphalt and lane paint remain visible.
  const a = rim(1, 0),
    b = rim(-1, 0);
  g.poly([...a, point(x, -0.17 * y), ...b.slice().reverse(), point(-x, 0.21 * y)].flat()).fill({
    color: tone,
    alpha: p.fade * 0.28,
  });
  for (const [side, bank] of [
    [1, a],
    [-1, b],
  ] as const) {
    g.poly([...bank, ...rim(side, 0.18).reverse()].flat()).fill({ color: edge, alpha: 0.29 * p.fade });
    for (let i = 1; i <= n; i += 2) {
      g.moveTo(bank[i - 1][0], bank[i - 1][1])
        .lineTo(bank[i][0], bank[i][1])
        .stroke({ color: edge, alpha: 0.73 * p.fade, width: 1.9 });
    }
  }
  for (let j = 0; j <= n; j++) {
    const u = x * (((j + 0.5) / (n + 1)) * 1.72 - 0.86),
      phase = u * 4 + 1.9 * j + p.y;
    const v = 0.41 * y * Math.cos(phase),
      r = 0.24 + 0.14 * Math.sin(phase);
    const [sx, sy] = point(u, v);
    g.poly([
      ...point(u - 0.24, v),
      ...point(u + 0.25, v - y * 0.32),
      ...point(u + r + 0.29, v + y * 0.04),
      ...point(u + 0.08, v + y * 0.31),
    ]).fill({ color: j % 2 ? edge : 0x25556a, alpha: 0.19 * p.fade });
    const glint = 0.5 + 0.5 * Math.sin(3 * t + phase);
    g.moveTo(sx - 4, sy)
      .lineTo(sx + 2 + 12 * r * glint, sy)
      .stroke({ color: 0xffffff, width: 1.8, alpha: p.fade * (0.28 + 0.68 * glint) });
  }
}

// The resurfacer lays a thin, scuffed sheet. Everything including cracks
// and bank fragments is clipped to the connected strip's physical extents.
function glaze(g: Graphics, x:number, y:number, project:(u:number,v:number)=>number[], p:Film,t:number) {
  if (x<=0 || y<=0) return;
  const at=(u:number,v:number)=>project(Math.max(-x,Math.min(x,u)),Math.max(-y,Math.min(y,v)));
  const n=Math.max(4,Math.min(48, Math.ceil(x*3.25)));
  const seed = p.x*.23+p.y*.36;
  const rand = (i:number) => {const s=Math.sin(seed+i*61.4321)*14572; return s-Math.floor(s);};
  const line=(pts:number[][],color:number,width:number,alpha:number)=>
    g.poly(pts.flat(),false).stroke({color,width,alpha:alpha*p.fade,cap:'round',join:'round'});
  const along=(i:number)=>x*(2*i/n-1);
  const bank=(i:number,side:number)=>side*y*(.87+.13*rand(i+side*97)-.28*Math.abs(2*i/n-1)**14);
  const edge=(i:number,side:number)=>at(along(i),bank(i,side));
  const top=Array.from({length:n+1},(_,i)=>edge(i,1));
  const bottom=Array.from({length:n+1},(_,i)=>edge(n-i,-1));
  g.poly([...top,...bottom].flat()).fill({color:0x68bfd9,alpha:p.fade*.34});
  // Broken specular streaks follow each of the plow's two runners.
  for (const side of [-1,1]) {
    const rim=side===1 ? top : bottom;
    line(rim,0x307395,1.6,.52);
    for(let i=0;i<n;i++){
      const u=along(i), end=along(i+1), a=bank(i,side), b=bank(i+1,side);
      const depth=.04+.29*rand(i*3+side*38);
      const q=at(u,a),r=at(end,b);
      if(rand(i+side*67)>.17) {
        g.poly([...q,...r,...at(end-.07,b*(1-depth)),...at(u+.04,a*.95)])
          .fill({color:0xd5fbff,alpha:p.fade*(.21+.28*rand(4*i+side))});
        line([q,r],0xefffff, .9+rand(i*5),.65);
      }
      const v=y*side*(.37+.03*rand(i+side*18));
      if (i%4!==0) {
        line([at(u,v),at(end,v)],0x23567c,2.6,.38);
        line([at(u,v+.064),at(end,v+.064)],0xe5ffff,1.04,.53);
      }
      const h=rand(i*4+side*17);
      if (h>.62) {
        const root=at(u+.24,a*.87), elbow=at(u-.1,a*.56), joint=at(u+.18,a*.29);
        const path=[root,elbow,joint,at(u-.38,a*(.15-h*.41))];
        line(path,0x347599,2,.63);
        line(path,0xcbffff,.9,.96);
        line([elbow,at(u-.44,a*.43),at(u-.64,a*.37)],0xbff8ff,.88,.94);
      }
      if (i%3===0) {
        const v=y*(rand(5*i+side)*1.35-.66);
        const shine=Math.max(0,Math.cos(t*2.4+u*.51+v));
        g.poly([...at(u-.37,v),...at(u+.36,v-.09),...at(u+.92,v+.09),...at(u+.07,v+.16)])
          .fill({color:0xe5ffff,alpha:p.fade*(.15+.43*shine)});
      }
    }
  }
}
