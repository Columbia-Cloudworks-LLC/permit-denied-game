import type { Graphics } from 'pixi.js';
import { drawFaceWindow, drawIsoBox } from './drawIso';
import { LETTERS } from './facadeDetails';
import { shade } from './palette';

export function box(g:Graphics,x:number,y:number,z:number,w:number,d:number,h:number,c:number,a=1) {
  drawIsoBox(g,x,y,w,d,z,h,shade(c,1.15),c,shade(c,.76),a);
}

export function lettering(g:Graphics,x:number,y:number,z:number,text:string,unit:number,c:number,a=1) {
  for (let i=0;i<text.length;i++) {
    const glyph=LETTERS[text[i]];
    for (let k=0;k<15;k++) if (glyph[k]==='1') {
      const u=x+(i*4+k%3)*unit, v=z+(4-Math.floor(k/3))*unit*1.45;
      drawFaceWindow(g,u,y,u+unit,y,v,v+unit*1.45,0,1,0,1,c,a);
    }
  }
}
