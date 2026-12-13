import type { Graphics } from "pixi.js";
import { heightAt } from "../world/elevation";
import { worldToScreen } from "../world/iso";
import { pointOnRoad, type RoadPoint } from "../world/roads";
import type { Town } from "../world/town";
import { drawGroundPoly, drawOrientedGround } from "./drawIso";

/** Dusty wheel paths cut through the scrub and join the pavement at a flared lip. */
export function serviceTrack(g: Graphics, path: RoadPoint[]) {
  for (const [offset, width, color] of [[0,2.16,0x826246],[0,1.86,0xc19768],[-.54,.29,0xab8051],[.54,.29,0xab8051]]) {
    for (let i=1;i<path.length;i++) {
      const a=path[i-1], b=path[i];
      const h=Math.atan2(b.y-a.y,b.x-a.x), span=Math.hypot(b.y-a.y,b.x-a.x);
      const x=(a.x+b.x)/2 - Math.sin(h)*offset, y=(a.y+b.y)/2 + Math.cos(h)*offset;
      drawOrientedGround(g,x,y,h,span + width*.29,width,color,.92);
      if (offset) drawOrientedGround(g,x+.12,y,h,.09,.06,0xf2d3a7,.7);
    }
  }
}

/** The downslope sides of the level bench. Each panel has two surveyed toes,
 * a battered face, a coping, and a darker construction joint at the post. */
export function retainingWalls(g: Graphics, town: Town) {
  const f = town.network.grade!;
  for (const b of town.buildings) {
    const x0 = Math.floor(b.x), y0 = Math.floor(b.y);
    const x1 = Math.ceil(b.x + b.w * b.cellSize), y1 = Math.ceil(b.y + b.d * b.cellSize);
    const urban = town.biome.id === "temperate-broadleaf";
    if (urban) {
      drawGroundPoly(g, x0 - .35, y0 - .35, x1 - x0 + .7, y1 - y0 + .7, 0x726d64);
      drawGroundPoly(g, x0 - .24, y0 - .24, x1 - x0 + .48, y1 - y0 + .48, 0xa9a498);
    }
    for (const east of [false, true]) {
      const at = (i: number, offset: number) =>
        east ? [x1 + offset, y0 + i] as const : [x0 + i, y1 + offset] as const;
      const point = (i: number, offset: number, dz: number | null) => {
        const [x, y] = at(i, offset);
        const p = worldToScreen(x, y, dz === null ? heightAt(f, x, y) - .04 : b.elev + dz);
        return [p.x, p.y] as const;
      };
      for (let i = 0; i < (east ? y1 - y0 : x1 - x0); i++) {
        const [x, y] = at(i + .5, 1.13);
        const drop = b.elev - heightAt(f, x, y);
        if (drop < (urban ? .095 : .19) || pointOnRoad(town.network, x, y)) continue;
        const a = point(i, .37, .13), c = point(i + 1, .37, .13);
        const d = point(i + 1, .89, null), e = point(i, .89, null);
        g.poly([...a,...c,...d,...e]).fill(east ? 0x958879 : 0x706861);
        g.poly([...e,...d,...point(i+1,1.13,null),...point(i,1.13,null)]).fill({color:0x241b18,alpha:.37});
        g.poly([...a,...point(i+.105,.37,.13),...point(i+.105,.89,null),...e])
          .fill(east ? 0x655b50 : 0x514740);
        g.poly([...a,...c,...point(i+1,.37,.025),...point(i,.37,.025)]).fill(east ? 0xd1bfa0 : 0xada392);
        g.poly([...point(i,.08,.13),...point(i+1,.08,.13),...c,...a]).fill(0xddd0af);
        if (drop > .35) g.circle((a[0]+c[0]+d[0]+e[0])/4,(a[1]+c[1]+d[1]+e[1])/4,.82).fill(0x433a32);
      }
    }
  }
}

/** Form the hard shoulder in deep blocks. Keep the driveway finish and crossings above it. */
export function footways(g: Graphics, town: Town) {
  if (town.biome.id !== "temperate-broadleaf") return;
  for (const s of town.network.segments) {
    if (s.roadClass === "driveway" || s.layer) continue;
    const a = s.points[0], b = s.points.at(-1)!;
    const heading = Math.atan2(b.y - a.y, b.x - a.x), length = Math.hypot(b.x - a.x, b.y - a.y);
    const c = Math.cos(heading), u = Math.sin(heading), count = Math.ceil(length / 1.34);
    for (const side of [-1,1]) {
      const offset = (s.width / 2 + s.shoulder + .57) * side;
      const x = a.x - u * offset, y = a.y + c * offset;
      drawOrientedGround(g, x + c * length / 2, y + u * length / 2, heading, length, 1.23, 0x726d65);
      for (let i = 0; i < count; i++) {
        const k = (i + .5) * length / count;
        drawOrientedGround(g, x + c*k, y + u*k, heading, length/count - .035, 1.12,
          (i + count) % 4 ? 0xada796 : 0xbcb49e);
      }
    }
  }
}

export function pedestrianCrossings(g: Graphics, town: Town) {
  if (town.biome.id !== "temperate-broadleaf") return;
  for (const n of town.network.nodes) {
    if (n.segmentIds.length < 3 || n.segmentIds.filter(id =>
      town.network.segments.some(s => s.id === id && s.roadClass !== "driveway")).length < 3) continue;
    for (const id of n.segmentIds) {
      const s = town.network.segments.find(s => s.id === id);
      if (!s || s.roadClass === "driveway") continue;
      const p = n.id === s.startId ? s.points.at(-1)! : s.points[0];
      const h = Math.atan2(p.y - n.y, p.x - n.x), c = Math.cos(h), u = Math.sin(h);
      const x = n.x + c * (s.width / 2 + .93), y = n.y + u * (s.width / 2 + .93);
      for (let i = -3; i <= 3; i++) {
        drawOrientedGround(g, x-u*i*.46, y+c*i*.46, h, .91, .21, 0xe7ddc4, .77);
      }
    }
  }
}
