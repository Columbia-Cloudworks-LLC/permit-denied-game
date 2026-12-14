import type { Graphics } from 'pixi.js';
import type { Dozer } from '../vehicle/dozer';


// Cab-mounted cutouts face the camera so both pupils and curls read at street zoom.
export function drawTrim(g: Graphics, d: Dozer, {x,y}: {x:number; y:number}) {
  const {hat, eyes, nose} = d.look?.outfit ?? {};
  const ink = 0x251a20, cream = 0xfff5d6, red = 0xd92d24, gold = 0xffbe29;
  const t = d.motorTime, jolt = d.ornament;
  const sway = Math.sin(t * 8) * (.35 + jolt * 2) - d.yaw * .65;
  const u = x + sway, v = y - 4 - jolt * 9;
  const oval = (a:number,b:number,w:number,h:number,c:number) => g.ellipse(a,b,w,h).fill(c);
  const shape = (points:number[],c:number) => g.poly(points).fill(c).stroke({color:ink,width:1.3});
  if (!hat && !d.look?.blade) {
    oval(x,y-3,3,3,0xb65012);
    oval(x+1.6*Math.sin(t*7),y-4,1.5,2,0xffed85);
  }
  if (eyes) {
    for (const s of [-1,1]) {
      if (eyes === 'monocle' && s < 0) continue;
      const a = x+s*6.5, b = y+6;
      oval(a,b,7,7,eyes === 'monocle' ? gold : ink);
      oval(a,b,5.8,5.8,eyes === 'shades' ? 0x203348 : cream);
      if (eyes === 'googly') {
        const lag = Math.max(-2.7,Math.min(2.7,Math.sin(t*1.6)-d.yaw-s*jolt*5));
        oval(a+lag,b+1.7*Math.cos(t*3+s*jolt*7),3,3,ink);
      }
      oval(a-2,b-3,1.6,1.1,0xffffff);
    }
  }
  const b = y+14;
  if (nose === 'curl') for (const s of [-1,1]) {
    const tip = b-5+Math.sin(t*10+s)*(.7+4*jolt);
    g.moveTo(x,b).bezierCurveTo(x+s*6,b-9,x+s*14,b+9,x+s*19,tip)
      .bezierCurveTo(x+s*12,b+16,x+s*3,b+3,x,b+2).fill(ink);
    g.moveTo(x+s*19,tip).bezierCurveTo(x+s*21,tip-7,x+s*12,tip-5,x+s*16,tip)
      .stroke({width:2.3,color:ink});
  }
  if (nose === 'clown') {
    oval(x,b,7,6-2*jolt,red);
    oval(x-2,b-2,2,1,cream);
  }
  if (nose === 'teeth') for (const s of [-1,1]) g.rect(x+s*4-3.5,b,7,8).fill(cream).stroke({color:ink,width:1});
  if (!hat) return;
  const brim = (w:number,c:number) => {
    oval(u,v,w,7,ink);
    oval(u,v-1,w-1,6,c);
  };
  if (hat === 'sombrero' || hat === 'cowboy') {
    const straw = hat === 'sombrero', c = straw ? 0xffcd58 : 0x98502b;
    const tip = v-6-4*jolt-((d.throttle ?? 0) < 0 ? 4 : 0);
    g.moveTo(u-26,tip-sway).quadraticCurveTo(u,v+1,u+26,tip+sway)
      .quadraticCurveTo(u,v+18,u-26,tip-sway).fill(c).stroke({color:ink,width:1.6});
    shape([u-12,v,u-6+sway,v-17,u+6+sway,v-17,u+12,v],c);
    g.moveTo(u-11,v-4).quadraticCurveTo(u,v+1,u+11,v-4).stroke({color:straw?red:ink,width:4});
    for (let i=-3;i<=3;i++) oval(u+i*5,v+4-i*i*.52,1.5,1.3,straw?0x087969:gold);
  } else if (hat === 'gentleman') {
    brim(17,ink);
    g.rect(u-11,v-21,22,20).fill(ink).rect(u-11,v-7,22,5).fill(red);
    oval(u,v-21,11,3,0x554b58);
  } else if (hat === 'crown') {
    shape([u-13,v,u-16,v-17,u-7,v-9,u,v-21,u+7,v-9,u+16,v-17,u+13,v],gold);
    oval(u,v-6,3,4,red);
  } else if (hat === 'duck') {
    oval(u,v-5,14,9,gold);
    oval(u+6,v-15,9,9,0xffdd36);
    oval(u+14,v-12,6,3,0xfa6d14);
    oval(u+8,v-17,2,2,ink);
    oval(u-5,v-6,7,4,0xffea78);
  } else if (hat === 'cheese') {
    shape([u-15,v,u-15,v-16,u+15,v-6,u+15,v],gold);
    for (let i=0;i<3;i++) oval(u-10+i*9,v-5-i%2*3,2.4,2,0xca6d18);
  } else if (hat === 'cone') {
    brim(14,0xf55616);
    shape([u-10,v,u,v-25,u+10,v],0xff6512);
    g.rect(u-5,v-13,10,5).fill(cream);
  } else {
    oval(u,v-3,12,9,red);
    g.moveTo(u,v-9).lineTo(u,v-17).stroke({width:2,color:ink});
    for (const s of [-1,1]) g.moveTo(u,v-17)
      .lineTo(u+s*17*Math.cos(d.rotor),v-17+s*7*Math.sin(d.rotor)).stroke({width:4,color:s<0?gold:0x39d1dc});
  }
}
