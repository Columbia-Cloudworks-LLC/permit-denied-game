import type { Graphics } from 'pixi.js';
import { worldToScreen } from '../world/iso';
import type { Dozer } from '../vehicle/dozer';
import { ISO_H, ISO_W } from '../game/constants';

type Driver = Pick<Dozer, 'x' | 'y' | 'heading' | 'elev'>;
type Vehicle = Pick<Dozer,'x' | 'y' | 'elev'>;

// Compare each hull against the projected operator position. A vehicle on
// the other side of the player or under a flyover must never light the cue.
export function screensCab(d: Driver, other: Vehicle, heavy: boolean) {
  const dx = other.x-d.x, dy = other.y-d.y, dz = (other.elev ?? 0) - (d.elev ?? 0);
  if (dx+dy <= 0 || Math.abs(dz)>2 || Math.abs(dx-dy)> (heavy ? 3.25 : 2.1)) return false;
  const y = worldToScreen(dx,dy,dz).y;
  return y >= -21 && y < (heavy ? 49 : 31);
}

// Retain the heading under a plume without redrawing a second machine on
// top of the tank. The split white rails follow the roof and the amber
// wedge points along the real blade axis. Sizes are capped in CSS pixels.
export function cabBeacon(g: Graphics, d: Driver, zoom: number, alpha: number) {
  const c = Math.cos(d.heading), s = Math.sin(d.heading);
  const p = worldToScreen(d.x+.02*c+.16*s, d.y+.02*s-.16*c, (d.elev ?? 0)+1.48);
  const k = 1 / Math.max(.16, zoom);
  const scale = Math.max(14, Math.min(27, 20*zoom));
  const h = Math.atan2(ISO_H*(c+s), ISO_W*(c-s));
  const u = Math.cos(h), v = Math.sin(h);
  const to = (x:number, y:number) => [p.x+(u*x-v*y)*scale*k, p.y+(v*x+u*y)*scale*k];
  const ink = 0x131c22;
  const tip = [...to(1.48,0),...to(.54,-.5),...to(.76,0),...to(.54,.5)];
  for (const [width,color] of [[6,ink],[2.65,0xfff4cc]]) {
    for (const side of [-1,1]) {
      g.poly([...to(.29,side*.8),...to(-.45,side*.8),...to(-.74,side*.48)],false)
        .stroke({width:width*k,color,alpha,cap:'round',join:'round'});
    }
  }
  g.poly(tip).fill({color:0xffcb37,alpha}).stroke({color:ink,width:2.35*k,alpha,join:'round'});
}

// A visual pose only. Use the existing airborne rigid transform for both
// the model and all four lift eyes. The settled replay state stays untouched.
export function suspendedPose(d:Dozer, time:number):Dozer {
  const elapsed = time-4.95;
  if (elapsed < 0) return d;
  const u = Math.min(1,elapsed*2.6);
  const swing = Math.sin(elapsed*3.4)*Math.exp(-.51*elapsed);
  const angle = u*(.178+.143*swing);
  const roll = u*(-.094+.12*Math.sin(elapsed*3.67)*Math.exp(-.39*elapsed));
  return {...d,deckId:'recovery',fall:{source:'winch',elapsed,start:4.95,vz:0,spin:0,angle,roll,duration:8}};
}
