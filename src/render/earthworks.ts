import { bridgeFloodBox } from "../sim/roadBridge";
import type { Graphics } from "pixi.js";
import { worldToCell, intersectsWater, surfaceAt, supportedInterval, traversalAt } from "../world/terrain";
import { Rng } from "../game/rng";
import { drape } from "./groundProjection";
import { heightAt } from "../world/elevation";
import { worldToScreen } from "../world/iso";
import { indexNetwork, pointOnRoad, type RoadPoint } from "../world/roads";
import type { Town } from "../world/town";
import { drawGroundPoly, drawOrientedGround } from "./drawIso";

/** Each station is shared by both adjoining strips, even on the hairpin.
 * The same surveyed slope carries the roadbed, wheel ruts and grit. */
export function serviceTrack(g: Graphics, path: RoadPoint[]) {
  const rng = new Rng(0x607a);
  const line = path.map((p,i) => {
    const a=path[Math.max(0,i-1)], b=path[Math.min(path.length-1,i+1)];
    const h=Math.atan2(b.y-a.y,b.x-a.x);
    const w=1 + .34*Math.max(0,1-i/5) + rng.range(-.04,.04);
    return (side: number) => ({x:p.x-Math.sin(h)*side*w,y:p.y+Math.cos(h)*side*w});
  });
  for (const [edge,width,color] of [[0,1.16,0x936d48],[0,1.02,0xb38c60],[0,.93,0xc39c6a],
    [-.52,.15,0xac8156],[.52,.15,0xac8156],[0,.18,0xb99463]]) {
    for (let i=1;i<line.length;i++) {
      const a=line[i-1], b=line[i];
      const strip = drape([a(edge-width),a(edge+width),b(edge+width),b(edge-width)]);
      if (strip.length) g.poly(strip).fill({color, alpha: width < .3 ? rng.range(.32,.92) : 1});
    }
  }
  for (let i=1; i<line.length; i++) for (let j=0; j<8; j++) {
    const o=rng.range(-1.11,1.11), a=line[i-1](o), b=line[i](o), t=rng.next();
    drawOrientedGround(g,a.x+(b.x-a.x)*t,a.y+(b.y-a.y)*t,rng.range(-2,2),rng.range(.04,.14),.05,
      rng.chance(.6)?0xffdfac:0x705235,.57);
  }
}

/** An unbroken level lip around the front two faces. The shared miter
 * closes the downhill corner. Toe, stain and shadow follow local soil. */
export function retainingWalls(g: Graphics, town: Town) {
  const f = town.network.grade!;
  const urban = hardscape(town);
  for (const b of town.buildings) {
    const x0 = Math.floor(b.x), y0 = Math.floor(b.y);
    const x1 = Math.ceil(b.x + b.w * b.cellSize), y1 = Math.ceil(b.y + b.d * b.cellSize);
    if (urban) {
      drawGroundPoly(g, x0 - .35, y0 - .35, x1 - x0 + .7, y1 - y0 + .7, 0x726d64);
      drawGroundPoly(g, x0 - .24, y0 - .24, x1 - x0 + .48, y1 - y0 + .48, 0xa9a498);
    }
    const apron = urban ? .39 : .69;
    for (const east of [false, true]) {
      const n = east ? y1-y0 : x1-x0;
      const at = (i: number, a: number) => {
        const along = i*(1+a/n);
        return east ? {x:x1+a, y:y0+along} : {x:x0+along, y:y1+a};
      };
      const point = (i: number, offset: number, dz?: number) => {
        const {x,y} = at(i, offset);
        const z = dz === undefined ? Math.min(b.elev, heightAt(f,x,y))-.035 : b.elev + dz;
        const p = worldToScreen(x,y,z);
        return [p.x,p.y];
      };
      const exposed = (i: number) => {
        const {x,y} = at(i,apron);
        return b.elev-heightAt(f,x,y) > .04 && !pointOnRoad(town.network,x,y,0);
      };
      for (let i=0; i<n; i++) {
        if (!exposed(i+.5)) continue;
        const a=point(i,apron,.08), c=point(i+1,apron,.08);
        const d=point(i+1,apron), e=point(i,apron);
        const mid=point(i+.5,apron);
        g.poly([...e,...mid,...d,...point(i+1,apron+.19),...point(i+.5,apron+.19),...point(i,apron+.19)])
          .fill({color:0x301e17,alpha:.38});
        g.poly([...a,...c,...d,...mid,...e]).fill(east?0xad9980:0x7a6b60);
        g.poly([...e,...mid,...d,d[0],d[1]-1.4,mid[0],mid[1]-1.3,e[0],e[1]-1.5])
          .fill({color:0x483328,alpha:.48});
        if (i%2===0) g.poly([...a,...point(i+.032,apron,.08),...point(i+.032,apron),...e])
          .fill(east?0x726151:0x504642);
        g.poly([...point(i,0,.045),...point(i+1,0,.045),...c,...a]).fill(urban?0xc1b8a6:0xad915e);
        g.poly([...a,...c,...point(i+1,apron,-.025),...point(i,apron,-.025)]).fill(east?0xd4b994:0xa79783);
        g.poly([...point(i,apron-.16,.08),...point(i+1,apron-.16,.08),...c,...a]).fill(0xe5d4af);
      }
    }
  }
}

function hardscape(town: Town) {
  return town.pavedWalks ?? town.biome.id === "temperate-broadleaf";
}

/** Form the hard shoulder in deep blocks. Keep the driveway finish and crossings above it. */
export function footways(g: Graphics, town: Town) {
  if (!hardscape(town)) return;
  const cuts = town.roadBridges?.map(span => bridgeFloodBox(span));
  for (const s of town.network.segments) {
    if (s.roadClass === "driveway" || s.layer) continue;
    // Straight sidewalks cut across curved approaches and freeway ramps.
    if (town.streetPaint && (s.roadClass === "highway" || s.roadClass === "ramp" || s.roadClass === "rural")) continue;
    const a = s.points[0], b = s.points.at(-1)!;
    if (town.streetPaint && s.points.some(p => Math.abs((p.x-a.x)*(b.y-a.y)-(p.y-a.y)*(b.x-a.x)) > .01)) continue;
    if (cuts?.some(r => Math.max(a.x,b.x) >= r.x && Math.min(a.x,b.x) <= r.x+r.w &&
      Math.max(a.y,b.y) >= r.y && Math.min(a.y,b.y) <= r.y+r.d)) continue;
    if (town.authoredRelief && s.points.some(p => surfaceAt(town.surface!, p.x, p.y) === "water")) continue;
    const heading = Math.atan2(b.y - a.y, b.x - a.x), length = Math.hypot(b.x - a.x, b.y - a.y);
    const c = Math.cos(heading), u = Math.sin(heading), count = Math.ceil(length / 1.34);
    for (const side of [-1,1]) {
      const offset = (s.width / 2 + s.shoulder + .57) * side;
      const x = a.x - u * offset, y = a.y + c * offset;
      const grid = town.surface;
      if (!grid.geography) drawOrientedGround(g, x + c * length / 2, y + u * length / 2, heading, length, 1.23, 0x726d65);
      for (let i = 0; i < count; i++) {
        const k = (i + .5) * length / count;
        if (grid.geography) {
          // The backing strip and its finish share one conservative slab
          // footprint. A road shoulder cannot support the walk beside it.
          const w = Math.abs(c) * length/count + Math.abs(u) * 1.23;
          const d = Math.abs(u) * length/count + Math.abs(c) * 1.23;
          if (intersectsWater(grid, { x: x + c*k - w/2, y: y + u*k - d/2, w, d })) continue;
          drawOrientedGround(g, x + c*k, y + u*k, heading, length/count, 1.23, 0x726d65);
        }
        drawOrientedGround(g, x + c*k, y + u*k, heading, length/count - .035, 1.12,
          (i + count) % 4 ? 0xada796 : 0xbcb49e);
      }
    }
  }
}

/** A shallow crossing still carries only the paved ribbon. Mark both
 * supported edges with a dark sill and a pale curb, within the shoulder.
 * These are static surface details, with no additional traversal rights. */
export function crossingEdges(g: Graphics, town: Town) {
  const flooded = new Set<number>();
  for (const s of town.network.segments) {
    if (s.layer || s.roadClass === "driveway" || s.supportLost) continue;
    for (let j = 1; j < s.points.length; j++) {
      const a = s.points[j-1], b = s.points[j];
      const dx = b.x-a.x, dy = b.y-a.y, length = Math.hypot(dx,dy);
      if (length < .01) continue;
      // Flood the unsupported end of the painted street. The live query
      // preserves junctions carried by a different crossing.
      if (!supportedInterval(town.surface, s, j-1)) {
        const r = s.width/2 + s.shoulder;
        for (let y = Math.floor(Math.min(a.y,b.y)-r); y < Math.max(a.y,b.y)+r; y++)
          for (let x = Math.floor(Math.min(a.x,b.x)-r); x < Math.max(a.x,b.x)+r; x++)
            if (traversalAt(town.surface,x+.5,y+.5) === "water" && pointOnRoad(town.network,x+.5,y+.5)) {
              const { ix, iy } = worldToCell(town.surface,x+.5,y+.5);
              const index = iy * town.surface.cols + ix;
              if (flooded.has(index)) continue;
              flooded.add(index);
              const bank = town.surface.geography!.shore[index] <= 1;
              drawGroundPoly(g,x,y,1,1,town.frozen ? 0xaccddd : bank ? 0x428684 : 0x214969,bank ? .69 : .91);
            }
        continue;
      }
      const h = Math.atan2(dy,dx), parts = Math.ceil(length / 1.2);
      for (const side of [-1,1]) {
        const offset = side * (s.width/2 + s.shoulder - .15);
        for (let i = 0; i < parts; i++) {
          const t = (i+.5)/parts;
          const x = a.x+dx*t-dy/length*offset, y = a.y+dy*t+dx/length*offset;
          if (surfaceAt(town.surface,x,y) !== "water") continue;
          drawOrientedGround(g,x,y,h,length/parts,.29,0x46463e);
          drawOrientedGround(g,x,y,h,Math.max(.01,length/parts-.04),.18,0xe2cba0);
        }
      }
    }
  }
}

export function pedestrianCrossings(g: Graphics, town: Town) {
  if (!hardscape(town)) return;
  const { segmentById } = indexNetwork(town.network);
  for (const n of town.network.nodes) {
    if (n.segmentIds.length < 3) continue;
    const streets = n.segmentIds.map(id => segmentById.get(id)!).filter(s => s.roadClass !== "driveway");
    if (streets.length < 3 || town.perimeter && streets.some(s => s.roadClass === "highway" || s.roadClass === "ramp")) continue;
    for (const s of streets) {
      const p = n.id === s.startId ? s.points.at(-1)! : s.points[0];
      const h = Math.atan2(p.y - n.y, p.x - n.x), c = Math.cos(h), u = Math.sin(h);
      const x = n.x + c * (s.width / 2 + .93), y = n.y + u * (s.width / 2 + .93);
      for (let i = -3; i <= 3; i++) {
        drawOrientedGround(g, x-u*i*.46, y+c*i*.46, h, .91, .21, 0xe7ddc4, .77);
      }
    }
  }
}
