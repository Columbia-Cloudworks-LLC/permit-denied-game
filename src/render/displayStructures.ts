import type { Graphics } from 'pixi.js';
import type { HomeYardLayoutInputs } from '../game/session';
import type { Town } from '../world/town';
import { depthKey, worldToScreen } from '../world/iso';
import { shell, standing } from '../world/villaParts';
import { cellPresent } from '../structure/types';
import { drawIsoBox } from './drawIso';
import { yardDisplays } from './yardDisplays';

const brass=0xffb116, light=0xffed8b, shadow=0x884417;

/** A forged bow, long shank and stepped bit, carried on a pair of velvet saddles. */
function cityKey(g: Graphics) {
  const x=30,y=15;
  drawIsoBox(g,x,y,7,2,0,.4,0x24493e,0x142c25,0x0c332c);
  drawIsoBox(g,x,y,7,2,.4,.14,light,brass,shadow);
  for(const i of [1.5,5.6]) drawIsoBox(g,x+i,y+.75,.27,.55,.54,1.25,0xb8282f,0x9d2520,0x621d18);
  drawIsoBox(g,x+2.2,y+.82,4.55,.4,1.68,.4,light,brass,shadow);
  for(const i of [2.4,2.8,5.1]) drawIsoBox(g,x+i,y+.75,.18,.54,1.57,.62,light,brass,shadow);
  for(const i of [5.8,6.44]) drawIsoBox(g,x+i,y+.82,.3,.4,i>6?1.02:1.23,i>6?.7:.5,light,brass,shadow);
  for(const [dy,r,color] of [[.83,9,shadow],[1.09,8,brass],[1.16,2,light]]) {
    for(let i=0;i<20;i++){
      const u=i*Math.PI/10, v=(i+1)*Math.PI/10;
      const a=worldToScreen(x+1.42+1.14*Math.cos(u),y+dy,1.89+1.14*Math.sin(u));
      const b=worldToScreen(x+1.42+1.14*Math.cos(v),y+dy,1.89+1.14*Math.sin(v));
      g.moveTo(a.x,a.y).lineTo(b.x,b.y).stroke({width:r,color,cap:'round'});
    }
  }
}

/** The record book owns each trophy. Only its local replica enters the solver. */
export function installDisplays(t:Town,options:HomeYardLayoutInputs) {
  const home=t.home!, items=yardDisplays.get(home)!;
  if(options.renewal?.key) {
    items.push({key:'city-key',depth:depthKey(36,17,2),run:cityKey});
    home.pads.push({x:30,y:17.1,w:7,d:1.7,color:0x986219,label:'LLAVE DE LA CIUDAD'});
  }
  let shelf=0;
  for(const item of items){
    if(item.key.startsWith('depot:')){
      const b=t.buildings[0], front=b.cells.filter(c=>c.floor===0 && c.gy===b.d-1);
      item.visible=()=>t.buildings.includes(b) && !b.retired && !b.fullyDown && !front.some(c=>!cellPresent(c));
      continue;
    }
    const spec=item.key.startsWith('board:') ? {id:'vp.rack',label:'Tablón',x:31,y:10,w:7,d:1} :
      item.key.startsWith('load:') ? {id:'vp.freight',label:'Remolque',x:45.6,y:14,w:5,d:2} :
      item.key==='city-key' ? {id:'vp.key',label:'Llave de la Ciudad',x:30,y:15,w:7,d:2} :
      item.key.startsWith('souvenir:') ? {id:'vp.trophy-'+item.key.slice(9),label:item.key.slice(9),
        x:home.trophy.x+home.trophy.w+1+shelf++*4.5,y:home.trophy.y-5,w:3,d:2} : null;
    if(!spec) continue;
    const model=shell(t,{...spec,material:'block'});
    t.buildings.push(model);
    const paint=item.run;
    item.visible=()=>standing(model);
    Object.defineProperty(item,'version',{get:()=>model.visualRevision});
    item.run=g=>{
      if(model.cells.every(cellPresent)) {paint(g);return;}
      // A broken plinth still has solid, independently breakable courses of masonry.
      for(const c of model.cells) if(cellPresent(c)){
        const x=model.x+c.gx,y=model.y+c.gy;
        drawIsoBox(g,x,y,.97,.97,0,.48,0xb5a694,0x776b60,0x574944);
        drawIsoBox(g,x,y,.97,.97,.48,.08,light,brass,shadow);
        if(c.gx%2===0) drawIsoBox(g,x+.38,y+.38,.2,.2,.56,c.state==='cracked'?.26:1.15,light,brass,shadow);
      }
    };
  }
}
