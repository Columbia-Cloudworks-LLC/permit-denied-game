import type { Graphics } from "pixi.js";
import { FLOOR_Z } from "../../game/constants";
import { cellPresent, type Building } from "../../structure/types";
import { siloCells, type SiloState, type siloPose } from "../../structure/silos";
import { drawWorldPoly } from "../drawIso";
import { shade } from "../palette";
import { bulk } from "../../sim/stores";
import { elevator, iron, ivory, zinc } from "./style";

// Stiffeners and the service ladder follow the cylinder's own tilt and shortening.
// A breached stave no longer has a ladder foot or a bottom angle.
export function bin(
  g: Graphics,
  b: Building,
  s: SiloState,
  p: ReturnType<typeof siloPose>,
  height: number,
  roofs: boolean,
) {
  const load = s.definition.contents;
  if (!load && b.archetypeId !== elevator && b.archetypeId !== 'terminal-grain-coop' && b.archetypeId !== 'riverfront-grain-elevator') return;
  const cells = siloCells(b, s);
  const at = (a: number, z: number, r = p.radius) => ({
    x: p.x + r * Math.cos(a) + s.dx * z * p.tilt,
    y: p.y + r * Math.sin(a) + s.dy * z * p.tilt,
    z,
  });
  const apex = at(0, height + 0.55 * (1 - s.progress), 0);
  for (let i = -4; i < 12; i++) {
    const a = (i * Math.PI) / 16,
      owner = cells.find((c) => Math.round((c.silo!.angle * 4) / Math.PI) === (Math.round(i / 4) + 8) % 8);
    const low = owner && !cellPresent(owner) && !s.stock && s.phase === "standing" ? FLOOR_Z : 0;
    if (height <= low) continue;
    const stripe = (lo: number, hi: number, k: number, l: number, c: number) =>
      drawWorldPoly(g, [at(k, lo), at(l, lo), at(l, hi), at(k, hi)], c);
    stripe(low, height, a, a + 0.021, 0x576464);
    stripe(low, height, a + 0.021, a + 0.039, 0xbec6ba);
    if (!low) stripe(0.01, Math.min(0.34, height), a, a + Math.PI / 16, 0x645e52);
    stripe(Math.max(low, height - 0.14), height, a, a + Math.PI / 16, iron);
    if (roofs && height === p.height) {
      drawWorldPoly(
        g,
        [at(a, height), at(a + Math.PI / 16, height), apex],
        shade(0x9ea9a9, 0.76 + 0.23 * Math.cos(a)),
      );
      drawWorldPoly(g, [at(a, height), at(a + 0.025, height), apex], zinc);
    }
    if(load && height>2){
      const band=bulk[load].ridge;
      const tint=shade(band,.83+.27*Math.cos(a-.25));
      stripe(height-1.33,height-.36,a,a+Math.PI/16,tint);
      stripe(height-1.45,height-1.36,a,a+Math.PI/16,ivory);
      stripe(height-.36,height-.31,a,a+Math.PI/16,ivory);
      stripe(height-1.43,height-.33,a,a+.021,shade(tint,.7));
      stripe(.09,.24,a,a+Math.PI/16,shade(tint,.75));
      for(let j=1;j<height-1.5;j+=1.45)stripe(j,j+.044,a,a+Math.PI/16,0x657370);
    }
    if (i === (load?8:3)) {
      for (const k of [a, a + 0.16]) stripe(low, height, k, k + 0.033, 0x87502f);
      for (let z = low + 0.27; z < height; z += 0.34) stripe(z, z + 0.044, a, a + 0.19, ivory);
    }
  }
  if(load && height>2 && s.phase==='standing'){
    // An enamel bay number follows the curved band. It stays legible
    // from the yard even when neighbouring crops share similar hues.
    const n=b.silos!.indexOf(s), z=height-.84;
    const tile=(x:number,y:number,w:number,h:number,col:number)=>{
      const q=(u:number,v:number)=>at(Math.PI/4-u/p.radius,z+v,p.radius+.04);
      drawWorldPoly(g,[q(x,y),q(x+w,y),q(x+w,y+h),q(x,y+h)],col);
    };
    tile(-.34,-.395,.68,.79,0x33413e);tile(-.305,-.36,.61,.72,0xffefd1);
    const mask=[6,91,79,102,109,125][n]!;
    for(const [bit,x,y] of [[1,-.15,.23],[64,-.15,-.04],[8,-.15,-.31]])if(mask&bit)tile(x,y,.3,.08,0x283630);
    for(const [bit,x,y] of [[2,.09,-.02],[4,.09,-.28],[16,-.17,-.28],[32,-.17,-.02]])if(mask&bit)tile(x,y,.09,.30,0x283630);
  }
}

type Point = { x: number; y: number; z: number };
export function spout(g: Graphics, b: Building, a: Point, c: Point) {
  if (b.archetypeId !== elevator) return false;
  const q = (t: number, w: number, h: number) => ({
    x: a.x + t * (c.x - a.x),
    y: a.y + t * (c.y - a.y) + w,
    z: a.z + t * (c.z - a.z) + h,
  });
  drawWorldPoly(g, [q(0, 0.14, 0), q(1, 0.14, 0), q(1, 0.14, 0.22), q(0, 0.14, 0.22)], iron);
  drawWorldPoly(g, [q(0, -0.14, 0.22), q(1, -0.14, 0.22), q(1, 0.14, 0.22), q(0, 0.14, 0.22)], zinc);
  for (let i = 0; i < 7; i++) {
    const t = i / 7;
    drawWorldPoly(
      g,
      [q(t, 0.15, -0.04), q(t + 0.028, 0.15, -0.04), q(t + 0.028, 0.15, 0.23), q(t, 0.15, 0.23)],
      0xbd6939,
    );
  }
  return true;
}
