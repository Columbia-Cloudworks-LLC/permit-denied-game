import { Graphics } from 'pixi.js';
import type { WorldRenderer } from './WorldRenderer';
import type { Town } from '../world/town';
import { worldToScreen } from '../world/iso';
import type { Dozer } from '../vehicle/dozer';

/** Small fixed pools in screen space. No render targets, filters or light simulation. */
export class VillageLamps {
  private readonly glow = new Graphics();

  reset() { this.glow.clear().removeFromParent(); }
  destroy() { this.glow.destroy(); }

  paint(view:Town, renderer:WorldRenderer, player:Dozer, night:boolean, stage:number) {
    const g=this.glow, root=renderer.root, scale=renderer.zoom;
    if(!g.parent) renderer.hudOverlay.addChildAt(g,0);
    g.clear();
    g.position.copyFrom(root.position); g.scale.copyFrom(root.scale);
    if(night) root.tint=0x6874a0;
    if(scale<.25) return;
    let remaining=night ? 155 : 44;
    function light(x:number,y:number,z:number,r:number,color:number) {
      if(!remaining) return;
      const p=worldToScreen(x,y,z), sx=p.x*scale+root.x, sy=p.y*scale+root.y;
      if(sx < -100 || sx > innerWidth+100 || sy < -100 || sy > innerHeight+100) return;
      remaining--;
      const power=night ? 1 : .38;
      for(const [f,a] of [[1,.042],[.72,.055],[.48,.08],[.29,.13],[.16,.28]]) {
        g.circle(p.x,p.y,r*f).fill({color,alpha:power*a});
      }
      g.ellipse(p.x,p.y,Math.max(1.4,r*.075),Math.max(1.2,r*.053)).fill({color:0xfff4bc,alpha:power});
    }
    light(player.x,player.y,(player.elev??0)+1.3,42,0xffbf56);
    for(const p of view.props) if(p.assetId==='light'&&!p.broken) {
      light(p.x+p.w/2,p.y+p.d/2,p.elev+2.63,52,0xffd485);
    }
    if(!night) return;
    for(const b of view.buildings) {
      if(!b.lotId || b.retired || b.fullyDown || b.ownShell) continue;
      const w=b.w*b.cellSize,d=b.d*b.cellSize;
      for(let k=1;k<4;k++) light(b.x+k*w/4,b.y+d,1.9,24,0xffac4c);
      light(b.x+w,b.y+d*.52,1.75,18,0xffca80);
    }
    const lost=(id:string)=>view.buildings.some(b=>b.lotId===id && (b.retired||b.fullyDown));
    const festive=[0xff7053,0xffcd69,0x7effdb];
    for(const [cx,cy] of stage>=5 ? [[93.5,111],[94,128]] : [[93.5,111]]) {
      if(lost(cy===111?'vp.kiosk':'vp.pavilion')) continue;
      for(let i=0;i<16;i++) {
        const a=i*Math.PI/8;
        light(cx+4.14*Math.cos(a),cy+4.14*Math.sin(a),4.48,25,festive[i%3]);
      }
    }
    for(const f of view.cityDecor?.fountains??[]) {
      for(let i=0;i<5;i++) light(f.x0+i*(f.x1-f.x0)/4,f.y0,.6,48,0x56e8f5);
    }
    for(const [x,y] of [[7,94],[36,94],[6,124],[36,124]].slice(0,stage>=4?4:stage>=2?2:1)) {
      if(!view.props.some(p=>p.assetId==='light' && !p.broken && Math.hypot(p.x-x,p.y-y)<1.5)) continue;
      for(let j=-1;j<=1;j++) light(x+j,y+.32,stage>=4?9.7:6.2,95,0xceecff);
    }
    for(const v of view.vehicles) {
      if(v.odo) light(v.x+Math.cos(v.heading),v.y+Math.sin(v.heading),v.elev+.7,31,0xffe5a0);
    }
  }
}
