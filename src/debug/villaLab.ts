import type { PorvenirVisit } from '../game/porvenirProgress';

const stops: Record<string, [number,number,number,number]> = {
  yard:[16,22,Math.PI/2,.82], museum:[40,14,0,1], delivery:[48,18,Math.PI,1.45],
  industrial:[11,-14,0,.82], tires:[68,-14,0,.66], supplier:[192,-15,0,.82],
  homes:[199,49,0,.8], boulevard:[151,137,Math.PI,.75], grill:[200,132,0,.92],
  plaza:[99,114,0,.75], city:[91,101,0,.85], cinema:[50,135,0,1],
  sports:[39,115,Math.PI,.62], park:[145,155,Math.PI,.72], country:[-15,58,-Math.PI/2,.7],
  range:[42,49,Math.PI/2,.72], start:[-10,-8,0,.76], east:[224,-3,Math.PI/2,.77],
  west:[216,138,Math.PI,.76], north:[-10,134,-Math.PI/2,.76],
};

interface Lab {
  jump(x:number,y:number,heading:number,zoom:number):void;
  overview():void;
  visit?:PorvenirVisit;
  open(section:'news'|'museum'|'board'):void;
  sample(): {home:boolean;mode:string};
  advance(n:number):void;
}

export function mountVillaLab(params: URLSearchParams, host: Lab) {
  const dock = document.createElement('details');
  dock.id='villa-lab';
  dock.style.cssText='position:fixed;z-index:62;bottom:5px;right:8px;max-height:80dvh;max-width:90vw;overflow:auto;background:#132e2af2;color:#ffe8ab;font:12px/1.5 monospace;border:1px solid #ab895c;padding:6px';
  dock.innerHTML='<summary style="cursor:pointer">VILLA LAB · TEMPORARY SAVE</summary><form style="display:grid;padding:8px;gap:6px"><input name="lab" type="hidden" value="villa"><input name="home" type="hidden" value="1"><input name="seed" type="hidden" value="1976"></form>';
  if (innerWidth<980 || matchMedia('(pointer:coarse)').matches) {
    dock.querySelector('summary')!.textContent='LAB · TEST';
    dock.style.right='50%';
    dock.style.transform='translateX(50%)';
    dock.style.bottom='3px';
    dock.style.width='max-content';
  }
  const form=dock.querySelector('form')!;
  function choice(name:string, list:string[], first=list[0]){
    const row=document.createElement('label'), field=document.createElement('select');
    row.textContent=name+' ';
    field.style.cssText='padding:4px;float:right;color:#102422;background:#fff1cd';
    field.name=name;
    for(const v of list) field.add(new Option(v,v));
    field.value=params.get(name) ?? first;
    row.append(field); form.append(row);
    return field;
  }
  choice('stage',['auto','1','2','3','4','5']);
  choice('profile',['stock','mid','max']);
  const stop=choice('stop',[...Object.keys(stops),'overview']);
  choice('event',['market','sports','music','barbecue']);
  choice('time',['golden-hour','morning','midday','night']);
  choice('weather',['clear','heat','precip','storm','dust','overcast']);
  choice('delivery',['0','1']);
  choice('collection',['auto','empty','full']);
  choice('tool',['none','jato_thrusters','seismic_ripper','wrecking_harpoon']);
  choice('blade',['0','1']);
  choice('diagnostics',['0','1']);
  choice('page',['drive','news','board','museum']);
  form.insertAdjacentHTML('beforeend','<button style="padding:8px">Rebuild this visit</button><small>1 = on · J opens the paper · M mutes<br>Each reload discards test progress.</small>');
  document.body.append(dock);
  function jump(name:string) {
    if (!host.sample().home || host.sample().mode!=='play') return;
    if(name==='overview') host.overview();
    else if(Object.hasOwn(stops,name)) host.jump(...stops[name]);
  }
  stop.onchange=()=>jump(stop.value);
  jump(stop.value);
  Object.assign(window,{villaLab:{sample:host.sample,jump,stops,advance:(n:number)=>host.advance(Math.min(1200,Math.floor(n)))}});
  const page=params.get('page');
  if (page==='news'||page==='museum'||page==='board') host.open(page);
}
