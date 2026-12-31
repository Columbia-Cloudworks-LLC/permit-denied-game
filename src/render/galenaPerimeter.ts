import { Graphics } from 'pixi.js';
import { Rng } from '../game/rng';
import type { CityPlan } from '../world/cityPlan';
import { isoQuad, worldToScreen } from '../world/iso';
import { heightAt } from '../world/elevation';
import { band, warning } from './boundaryTape';

// Continue surveyed road mouths and the river into the farm belt. All of
// this sits behind the playable terrain and never participates in physics.
/** Continue a channel from its north (-1) or south (+1) mouth. */
export const valleyPerimeter = (channels: [center:number, halfWidth:number, direction:-1|1][]): NonNullable<CityPlan['perimeter']> => ({
  band,
  batchOverview: true,
  overviewFloor: .02,
  tape: (g,f,x,y,inset) => warning(g,f,x,y,inset,
    { minX: f.ox, minY: f.oy, maxX: f.ox+f.cols-1, maxY: f.oy+f.rows-1 }),
  backdrop(layer,f,network) {
    const g = layer.addChild(new Graphics());
    const rng = new Rng(4893384);
    const east = f.ox+f.cols-1, south = f.oy+f.rows-1;
    const field = (x:number,y:number,w:number,d:number,color:number,z=0) =>
      g.poly(isoQuad(x,y,w,d,z)).fill(color);
    field(-600,-600,east+1200,south+1200,0x647841);
    const palette = [0x778943,0x536f34,0x8a9149,0x76863b,0x637e37,0x466532];
    for (let i=-6;i<14;i++) for (let j=-6;j<14;j++) {
      const x=i*48, y=j*40;
      if (x>=0 && x+48<east && y>=0 && y+40<south) continue;
      field(x,y,48,40,palette[Math.floor(rng.range(0,palette.length))]);
      for (let k=0;k<12;k++) field(x+k*4,y,.32,40,0x53662f);
      for (let k=0;k<18;k++) {
        const p=worldToScreen(x+rng.range(-2,2),y+rng.range(0,40),0);
        const r=rng.range(20,55);
        g.ellipse(p.x,p.y,r*1.4,r).fill(0x304f2d);
        g.ellipse(p.x,p.y-r*.55,r*1.2,r*.9).fill(rng.chance(.5)?0x456a32:0x547832);
      }
    }
    for (const [x,half,sign] of channels) {
      const y = sign < 0 ? 0 : south;
      const strip:number[]=[];
      for (const side of [-1,1]) for (let i=0;i<=125;i++) {
        const t=side===1?125-i:i;
        const p=worldToScreen(x+side*half+Math.min(18,half*3)*Math.sin(t*.27),y+sign*t*6,0);
        strip.push(p.x,p.y);
      }
      g.poly(strip).fill(0x386f80);
    }
    for (const n of network.nodes) if (n.gateway) {
      const w = network.segments.find(s=>s.startId===n.id || s.endId===n.id)?.width ?? 4;
      const z = heightAt(f,n.x,n.y);
      const northSouth = n.y===0 || n.y===south;
      const x=n.x-(n.x===0?740:0), y=n.y-(n.y===0?740:0);
      for (const [size,color] of [[w+.6,0x998968],[w,0x494641],[.12,0xdbb565]]) {
        if (northSouth) field(x-size/2,y,size,740,color,z);
        else field(x,y-size/2,740,size,color,z);
      }
    }
  },
});

export const galenaPerimeter = valleyPerimeter([[294,7,-1],[217,7,1]]);
