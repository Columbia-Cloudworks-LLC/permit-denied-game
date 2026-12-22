import { emptyProfile, PROFILE_KEY, type AuxAttachmentId } from '../game/career';
import { JOB_NAMES } from '../game/arcade';
import { DESTINATIONS, destinationById } from '../world/destinations';
import type { Building } from '../structure/types';
import type { Dozer } from '../vehicle/dozer';
import { TERMS_KEY, ANALYTICS_KEY } from '../privacy/state';

const query = new URLSearchParams(location.search);
const profile = query.get('profile') ?? 'stock';
const id = query.get('destination') ?? 'gn-4235980';
const aux = ['jato_thrusters', 'seismic_ripper', 'wrecking_harpoon'] as const;

/** Replace storage before boot creates any game store. Each reload is a fresh fixture. */
export function isolateLab() {
  const data = new Map<string, string>();
  try {
    for (const k of [TERMS_KEY, ANALYTICS_KEY]) {
      const value = localStorage.getItem(k);
      if (value) data.set(k, value);
    }
  } catch { /* A private tab can still run an in-memory lab. */ }
  const memory: Storage = {
    get length() { return data.size; },
    getItem: key => data.get(key) ?? null,
    setItem: (key, value) => { data.set(key, String(value)); },
    clear: () => data.clear(), removeItem: key => { data.delete(key); },
    key: i => [...data.keys()][i] ?? null,
  };
  Object.defineProperty(window, 'localStorage', { value: memory, configurable: true });
  const p = emptyProfile();
  const level = profile === 'max' ? 10 : profile === 'mid' ? 5 : 0;
  p.coreUpgrades = { drivetrain: level, ballast: level, hydraulics: level, salvage: level, armor: level, engine: level, drone: level, recovery: level };
  if (level) {
    p.walletBalance = p.lifetimeEarnedCash = level * 5000;
    const tool = query.get('tool') as AuxAttachmentId;
    p.attachments.equippedAuxSlot = aux.includes(tool) ? tool : null;
    p.attachments.equippedBladeSlot = query.get('blade') === '1' ? 'explosive_blade' : null;
    for (const item of [...aux, 'explosive_blade'] as const) p.attachments.unlockedTiers[item] = level === 10 ? 3 : 1;
  }
  if (query.get('lab') === 'villa') {
    p.cosmetics.yardTier = level === 10 ? 3 : level ? 1 : 0;
    p.lifetimeEarnedCash = level === 10 ? 180000 : level ? 16500 : 0;
    const cleared = ['US-IL','US-TX'].flatMap(region=>Array.from({length:7},(_,i)=>region+'#'+(i+1)));
    memory.setItem('permit-denied.county-progress.v1', JSON.stringify({cleared:cleared.slice(0,level===10 ? 14 : level ? 3 : 0)}));
    if (query.get('collection')==='full' || (level===10 && query.get('collection')!=='empty') || query.get('delivery')==='1') {
      memory.setItem('permit-denied.records.v1', JSON.stringify({version:1,records:{},discoveries:['gn-4243951','gn-4250542','gn-4915703'],souvenirs:['office','fair','cow'],sent:[]}));
    }
    memory.setItem(PROFILE_KEY, JSON.stringify(p));
    return;
  }
  memory.setItem(PROFILE_KEY, JSON.stringify(p));
  const site = destinationById(id);
  const count = query.get('progress') === 'fresh' ? 0 : query.get('progress') === 'complete' ? 7 : 6;
  memory.setItem('permit-denied.county-progress.v1', JSON.stringify({ cleared:
    Array.from({ length: count }, (_, i) => (site?.regionId ?? 'US-IL') + '#' + (i + 1)) }));
  if (query.has('museum')) memory.setItem('permit-denied.records.v1', JSON.stringify({version:1, records:{},
    discoveries:['gn-4243951','gn-4250542','gn-4915703'], souvenirs:['cow','office','fair'], sent:[]}));
}

interface State {
  target?: Building; buildings: Building[]; dozer: Dozer; seed: number; mode: string; elapsed: number;
  remaining: number; job?: string; score?: number; peak?: number; status?: string; lastEvent?: string;
}
function lot(b: Building) {
  return { name: b.name, x: b.x + b.w * b.cellSize / 2, y: b.y + b.d * b.cellSize / 2,
    width: b.w * b.cellSize, depth: b.d * b.cellSize, down: b.fullyDown };
}

export function mountLab(read: () => State, advance: (steps: number) => void) {
  const dock = document.createElement('details');
  dock.id = 'county-lab';
  dock.style.cssText = 'position:fixed;right:6px;bottom:4px;z-index:60;color:#ffeab6;background:#15221fee;font:12px/1.45 monospace;padding:5px;max-height:85vh;max-width:95vw;overflow:auto';
  dock.innerHTML = '<summary style="cursor:pointer">FIELD LAB · TEMPORARY SAVE</summary><form style="display:grid;gap:7px;padding:10px;max-width:310px"><input type="hidden" name="lab" value="1"><input type="hidden" name="mode" value="challenge"></form><pre style="white-space:pre-wrap"></pre>';
  const badge = dock.querySelector('summary')!;
  if (innerWidth < 600) {
    badge.textContent = 'LAB · TEST';
    dock.style.bottom = '102px';
  }
  const form = dock.querySelector('form')!;
  function select(name: string, choices: Record<string,string>, value: string) {
    const label = document.createElement('label');
    label.textContent = name.toUpperCase() + ' ';
    const field = document.createElement('select');
    field.style.cssText = 'color:#202a22;background:#efe7c8;max-width:100%;padding:4px';
    field.name = name;
    for (const [key, title] of Object.entries(choices)) field.add(new Option(title, key));
    field.value = value;
    label.append(field);
    form.append(label);
  }
  select('destination', Object.fromEntries([...DESTINATIONS].sort((a,b) => a.regionId.localeCompare(b.regionId) || a.index-b.index)
    .map(d => [d.id, d.regionId+' / '+d.index+' / '+d.name])), id);
  select('contract', JOB_NAMES, query.get('contract') ?? 'standard');
  select('profile', {stock:'Stock',mid:'Mid-career',max:'Maxed'}, profile);
  select('progress',{fresh:'Fresh',open:'Capital open',complete:'All districts'},query.get('progress') ?? 'open');
  select('blade',{'0':'Factory','1':'Explosive'},query.get('blade') ?? '0');
  select('tool', {none:'None',jato_thrusters:'JATO',seismic_ripper:'Ripper',wrecking_harpoon:'Harpoon'},query.get('tool') ?? 'none');
  select('window',{'3':'3 seconds','5':'5 seconds','7':'7 seconds','10':'10 seconds','15':'15 seconds'},query.get('window') ?? '7');
  form.insertAdjacentHTML('beforeend','<small>Unavailable orders revert to Standard. Tools require an upgraded rig. Reload starts a clean test.</small><button>Dispatch / restart</button><a style="color:inherit" href="/?lab=1&home=1&museum=1&profile=max">Preview trophy yard</a><button type="button">Copy diagnostic</button>');
  form.insertAdjacentHTML('beforeend','<a style="color:inherit" href="/?lab=villa&home=1&stage=3&profile=mid">Villa Porvenir · Town lab</a>');
  document.body.append(dock);
  const sample = (all = false) => {
    const {dozer, target, buildings, ...state} = read();
    const {x,y,heading,heat,track} = dozer; const speed = Math.hypot(dozer.vx,dozer.vy);
    return {...state,x,y,heading,heat,track,speed,target:target && lot(target),lots:all ? buildings.map(lot) : undefined};
  };
  const output = dock.querySelector('pre')!;
  setInterval(() => {
    if (dock.open) output.textContent = JSON.stringify(sample(), (_,v) => typeof v === 'number' ? +v.toFixed(2) : v, 1);
  }, 300);
  if (read().job !== query.get('contract') && query.has('contract')) {
    const warning = document.createElement('small');
    warning.textContent = 'Requested order unavailable here. Pause for the current checklist.';
    form.prepend(warning);
  }
  form.querySelector<HTMLButtonElement>('button[type=button]')!.onclick = () => void navigator.clipboard.writeText(JSON.stringify(sample(true)));
  Object.assign(window, { countyLab: { sample, step: (n: number) => advance(Math.min(1200, Math.floor(n))) } });
}
