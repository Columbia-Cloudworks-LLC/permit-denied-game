import { emptyRenewal, renewalLevel, renewalTotal, type Renewal } from '../game/renewal';
import type { Town } from '../world/town';
import type { Miracle } from './villaPresets';

export type Phase = Renewal['lots'][string]['phase'];

export interface ReconstructionHost {
  town(): Town;
  state(): Renewal;
  restore(): void;
  returnHome(): Promise<void>;
  demolish(id: string, partial: boolean): void;
  reloadState(state: Renewal): void;
}

/** Deliberately return value snapshots. The dock lives through multiple town instances. */
export function properties(town: Town) {
  const seen = new Set<string>();
  return town.buildings.flatMap(b => {
    const id = b.lotId;
    if (!id?.startsWith('vp.') || seen.has(id)) return [];
    seen.add(id);
    const x = b.x + b.w * b.cellSize / 2, y = b.y + b.d * b.cellSize / 2;
    const district = id.startsWith('vp.jacaranda-') ? 'homes' :
      ['vp.department','vp.parts','vp.fabrication'].includes(id) ? 'municipal' : x < -15 ? 'country' :
      y < 0 ? 'industrial' : y < 80 ? 'yard' : x < 40 ? 'sports' : x < 120 ? 'plaza' : 'boulevard';
    return [{ id, name:b.name, x, y, district, down:b.fullyDown }];
  });
}

/** Isolated fixtures describe completed orders, never fake campaign payouts or district clears. */
export function miracleState(name: Miracle, ids: string[]): Renewal {
  const s = emptyRenewal();
  const put = (id:string, count:number, phase:Phase) => {
    if (ids.includes(id)) s.lots[id] = { count, phase, major:true };
  };
  if (name === 'rebuilding') {
    put('vp.marisol', 2, 'work');
    put('vp.rafa', 5, 'open');
    put('vp.shop', 1, 'work');
    put('vp.stadium', 1, 'work');
    put('vp.sol', 1, 'open');
  }
  if (name === 'statue') put('vp.statue', 1, 'work');
  if (name === 'widespread') {
    const fronts = ['vp.rafa','vp.marisol','vp.sol','vp.otra','vp.statue','vp.stadium',
      'vp.archive','vp.shop','vp.presidencia','vp.jacaranda-0','vp.corte','vp.fountain'];
    ids.forEach(id => put(id, 1, fronts.includes(id) ? 'work' : 'open'));
  }
  if (name === 'institute' || name === 'key' || name === 'peaceful') {
    // Spread the projects over existing parcels so the same history also works at Stage 1.
    const parcels = ids.filter(id => !id.startsWith('vp.trophy-')).slice(0, 14);
    const projects = name === 'key' ? 24 : 28;
    for (let i=0; i<projects && parcels.length; i++) {
      const id = parcels[i % parcels.length];
      put(id, 1 + (s.lots[id]?.count ?? 0), 'ready');
    }
  }
  s.majorProjects = renewalTotal(s);
  s.level = renewalLevel(s.majorProjects);
  s.openings = s.majorProjects - Object.values(s.lots).filter(l => l.phase === 'work').length;
  s.key = s.majorProjects >= 24;
  s.ceremony = s.key && name === 'key';
  if (name === 'peaceful') s.peaceful = s.longest = 5;
  return s;
}

export function reconstruction(host: ReconstructionHost, playable: () => boolean) {
  const lots = () => properties(host.town());
  const state = () => structuredClone(host.state());
  const has = (id:string) => lots().some(l => l.id === id);
  function demolish(id:string, partial=false) {
    if (playable() && (id === '*' || has(id))) host.demolish(id, partial);
  }
  function district(name:string) {
    if (!playable()) return;
    const targets = lots().filter(l => l.district === name);
    for (const target of targets) host.demolish(target.id, false);
    return targets.length;
  }
  function reloadState(s:Renewal) {
    if (playable()) host.reloadState(structuredClone(s));
  }
  function phase(id:string, phase:Phase, count=1) {
    if (!playable() || !has(id) || !Number.isFinite(count) || !['work','open','ready'].includes(phase)) return;
    const s = state();
    if (s.pending) delete s.pending[id];
    const times = Math.max(1, Math.min(999, Math.floor(count)));
    const previous = s.lots[id];
    s.majorProjects = Math.max(0, (s.majorProjects ?? 0) - (previous?.major ? previous.count : 0)) + times;
    s.lots[id] = { count:times, phase, major:true };
    s.level = Math.max(s.level, renewalLevel(renewalTotal(s)));
    reloadState(s);
  }
  function statue(count:number) {
    if (count) phase('vp.statue','open', count);
    else if (playable() && has('vp.statue')) {
      const s = state();
      delete s.lots['vp.statue'];
      if (s.pending) delete s.pending['vp.statue'];
      reloadState(s);
    }
  }
  function preset(name:Miracle) {
    if (!playable()) return;
    reloadState(miracleState(name, lots().map(l=>l.id)));
    if (name === 'damaged') {
      demolish('vp.rafa', true);
      demolish('vp.hoses');
    }
  }
  return {
    lots, state, district, demolish, phase, statue, preset, reloadState,
    restore: () => { if (playable()) host.restore(); },
    returnHome: async () => { if (playable()) await host.returnHome(); },
  };
}
