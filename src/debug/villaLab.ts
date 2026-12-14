import { isMiracle, miraclePresets, prepareVillaLab } from './villaPresets';
import { reconstruction, type Phase, type ReconstructionHost } from './villaReconstruction';
import type { PorvenirVisit } from '../game/porvenirProgress';

export { prepareVillaLab };

const stops: Record<string, [number,number,number,number]> = {
  yard:[16,22,Math.PI/2,.82], museum:[40,14,0,1], delivery:[48,18,Math.PI,1.45],
  industrial:[11,-14,0,.82], tires:[68,-14,0,.66], supplier:[192,-15,0,.82],
  homes:[199,49,0,.8], boulevard:[151,137,Math.PI,.75], grill:[200,132,0,.92],
  plaza:[99,114,0,.75], city:[91,101,0,.85], cinema:[50,135,0,1],
  sports:[39,115,Math.PI,.62], park:[145,155,Math.PI,.72], country:[-15,58,-Math.PI/2,.7],
  department:[77,164,Math.PI,.88], stadium:[23,118,-Math.PI/2,.7], scoreboard:[23,97,0,.95],
  statue:[87.5,131.5,-Math.PI/2,1.75], bakery:[147,134,-Math.PI/2,1], rafa:[11,-14,-Math.PI/2,1],
  range:[42,49,Math.PI/2,.72], start:[-10,-8,0,.76], east:[224,-3,Math.PI/2,.77],
  west:[216,138,Math.PI,.76], north:[-10,134,-Math.PI/2,.76],
};

export interface VillaLabHost extends ReconstructionHost {
  jump(x:number,y:number,heading:number,zoom:number):void;
  overview():void;
  visit?:PorvenirVisit;
  open(section:'news'|'museum'|'board'):void;
  sample(): {home:boolean;mode:string};
  advance(n:number):void;
}

export function mountVillaLab(params: URLSearchParams, host: VillaLabHost) {
  const playable = () => host.sample().home && host.sample().mode === 'play';
  const api = reconstruction(host, playable);
  const miracle = params.get('miracle');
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
    const requested = params.get(name);
    field.value = requested && list.includes(requested) ? requested : first;
    row.append(field); form.append(row);
    return field;
  }
  const preset = choice('miracle', ['custom',...Object.keys(miraclePresets)]);
  for (const option of preset.options) {
    if (isMiracle(option.value)) option.textContent = miraclePresets[option.value][0];
  }
  const stage = choice('stage',['auto','1','2','3','4','5']);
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
  // A clean boot already supplies the two undamaged fixtures.
  if (isMiracle(miracle) && miracle !== 'untouched' && miracle !== 'upgraded') api.preset(miracle);
  jump(stop.value);
  Object.assign(window,{villaLab:{...api,sample:host.sample,jump,stops,advance:(n:number)=>host.advance(Math.min(1200,Math.floor(n)))}});
  // Preset defaults change with the selection. The stage, profile and camera can
  // then be overridden independently before starting a new, isolated fixture.
  preset.onchange = () => {
    if (!isMiracle(preset.value)) return;
    const defaults = new URLSearchParams({lab:'villa', home:'1', miracle:preset.value});
    prepareVillaLab(defaults);
    for (const key of ['profile','stage','stop','tool','blade','page','collection','delivery']) {
      const field = form.elements.namedItem(key) as HTMLSelectElement;
      field.value = defaults.get(key) ?? field.options[0].value;
    }
  };
  const section = document.createElement('section');
  section.innerHTML = `<style>
    #villa-lab[open]{width:min(355px,90vw)!important;overscroll-behavior:contain;touch-action:pan-y}
    #villa-lab section{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:6px;padding:9px}
    #villa-lab section :is(label,small,details,output,b,.wide){grid-column:1/-1}
    #villa-lab :is(button,select,input){font:12px monospace;min-height:30px;max-width:100%;color:#17352b;background:#fff1cd;padding:4px;border:0;border-radius:3px}
    #villa-lab section :is(select,input){float:right;max-width:68%}
    #villa-lab button{cursor:pointer;background:#eeca73}
    #villa-lab button:hover{background:#fff3cd}
    #villa-lab pre{max-height:190px;overflow:auto;white-space:pre-wrap;font-size:11px}
    #villa-lab summary{cursor:pointer;padding:4px}
    #villa-lab output{color:#b5edda}
  </style>
  <b>RECONSTRUCTION · THIS VISIT</b>
  <label>Property <select id="vp-lot"></select></label>
  <button data-lab="damage">Damage</button><button data-lab="down">Demolish</button>
  <label>District <select id="vp-district"></select></label>
  <button data-lab="district">Demolish district</button><button data-lab="all">Demolish town</button>
  <button data-lab="return">Leave & return</button><button data-lab="restore">Restore town</button>
  <small>Restore keeps the local history. Preview controls below replace the physical scene.</small>
  <label>Phase <select id="vp-phase"><option value="work">Under construction</option><option value="open">Reopening</option><option value="ready">Restored</option></select></label>
  <label>Rebuilds <input id="vp-count" type="number" min="1" max="999" value="1"></label>
  <button data-lab="phase">Apply phase</button><button data-lab="next">Next phase</button>
  <label>Monument <select id="vp-statue"><option>Wrong dozer</option><option>Tiny tractor</option><option>Mower</option><option>Wheel loader</option><option>Backwards dozer</option></select></label>
  <button data-lab="statue">See statue</button><button data-lab="service">Temp. service</button>
  <button data-lab="press">Read paper</button><button data-lab="award">Preview key</button>
  <output></output>
  <details><summary>Property history</summary><button data-lab="history">Refresh</button><pre></pre></details>`;
  dock.insertBefore(section, form);
  // Move the most-used camera and preset controls above the workbench. Associate
  // them with the original GET form so all pre-existing lab URLs still work.
  form.id='villa-config';
  const header = document.createElement('div');
  header.style.cssText='display:grid;gap:5px;padding:8px';
  dock.insertBefore(header, section);
  for (const field of [preset,stage,stop]) {
    field.setAttribute('form',form.id);
    header.append(field.parentElement!);
  }
  const launch = document.createElement('button');
  launch.textContent='Load preset · new test save';
  launch.setAttribute('form', form.id);
  header.append(launch);
  const lot = section.querySelector<HTMLSelectElement>('#vp-lot')!;
  const district = section.querySelector<HTMLSelectElement>('#vp-district')!;
  const phase = section.querySelector<HTMLSelectElement>('#vp-phase')!;
  const count = section.querySelector<HTMLInputElement>('#vp-count')!;
  const statue = section.querySelector<HTMLSelectElement>('#vp-statue')!;
  const status = section.querySelector('output')!;
  const history = section.querySelector('pre')!;
  function refresh() {
    if (!host.sample().home) { status.textContent='Return to Villa Porvenir first.'; return; }
    const lots = api.lots();
    const prior = lot.value || params.get('property') || 'vp.rafa';
    const area = district.value || 'boulevard';
    lot.replaceChildren(...lots.map(p=>new Option(p.name+' · '+p.id.slice(3),p.id)));
    district.replaceChildren(...[...new Set(lots.map(p=>p.district))].sort().map(d=>new Option(d,d)));
    if (lots.some(p=>p.id===prior)) lot.value=prior;
    section.querySelector<HTMLButtonElement>('[data-lab=statue]')!.disabled=!lots.some(p=>p.id==='vp.statue');
    statue.title = lots.some(p=>p.id==='vp.statue') ? 'Choose a sculpture' : 'Available at prosperity stage 4';
    if (lots.some(p=>p.district===area)) district.value=area;
    const snapshot=api.state();
    const current=snapshot.lots[lot.value];
    phase.value=current?.phase ?? 'work';
    count.value=String(current?.count ?? 1);
    history.textContent=JSON.stringify(snapshot,null,2);
    status.textContent=lot.value+' · '+(current?.phase ?? 'original')+' · '+Object.keys(snapshot.pending ?? {}).length+' pending · Dept. '+snapshot.level;
  }
  lot.onchange=refresh;
  dock.ontoggle=()=>{ if(dock.open) refresh(); };
  function refocus(name:string) { stop.value=name; jump(name); }
  const views: Record<string,string> = {
    'vp.rafa':'rafa','vp.marisol':'bakery','vp.department':'department','vp.stadium':'stadium',
    'vp.shop':'yard','vp.archive':'museum','vp.statue':'statue','vp.scoreboard':'scoreboard',
  };
  const actions:Record<string,()=>unknown> = {
    damage:()=>api.demolish(lot.value,true),
    down:()=>api.demolish(lot.value),
    all:()=>api.demolish('*'),
    district:()=>api.district(district.value),
    return:async()=>{await api.returnHome(); jump(stop.value);},
    restore:()=>{api.restore(); jump(stop.value);},
    next:()=>{
      const old=api.state().lots[lot.value];
      phase.value=old?.phase==='work'?'open':old?.phase==='open'?'ready':'work';
      if(old?.phase==='ready') count.value=String(old.count+1);
      applyPhase();
    },
    phase:applyPhase,
    statue:()=>{api.statue(statue.selectedIndex); refocus('statue');},
    service:()=>{api.phase('vp.marisol','work',2);refocus('bakery');},
    press:()=>{dock.open=false;host.open('news');},
    award:()=>{dock.open=false;api.preset('key');refocus('museum');},
    history:refresh,
  };
  function applyPhase() {
    api.phase(lot.value,phase.value as Phase,count.valueAsNumber || 1);
    refocus(views[lot.value] ?? stop.value);
  }
  section.onclick=async e=>{
    const button=(e.target as HTMLElement).closest('button');
    const action=button?.dataset.lab;
    if(!button || !action) return;
    if(!playable()) {status.textContent='Resume hometown driving first.'; return;}
    button.disabled=true;
    try {await actions[action](); refresh();}
    finally {button.disabled=false;}
  };
  dock.addEventListener('keydown',e=>e.stopPropagation());
  refresh();
  const page=params.get('page');
  if (page==='news'||page==='museum'||page==='board') host.open(page);
}
