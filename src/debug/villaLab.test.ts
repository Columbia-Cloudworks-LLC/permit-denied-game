import { describe, expect, it, vi } from 'vitest';
import { emptyRenewal, renewalLevel, renewalTotal } from '../game/renewal';
import type { Town } from '../world/town';
import { isMiracle, miraclePresets, prepareVillaLab } from './villaPresets';
import { miracleState, reconstruction } from './villaReconstruction';

const ids = ['rafa','marisol','shop','statue','sol','otra','stadium','presidencia','department','archive','jacaranda-0',
  'corte','fountain','photo','rack','tornillo','scoreboard','tacos','cine','correo','concessions','club','otra-sign',
  'sol-sign','mercado','pavilion','kiosk','tecnica'].map(id => 'vp.'+id);

describe('isolated Villa reconstruction presets', () => {
  it('prepares all nine before profiles are read and preserves explicit overrides', () => {
    expect(Object.keys(miraclePresets)).toHaveLength(9);
    for (const [name,[,stage,profile,stop]] of Object.entries(miraclePresets)) {
      if (!isMiracle(name)) throw Error(name);
      const query = new URLSearchParams({lab:'villa',home:'1',miracle:name});
      prepareVillaLab(query);
      expect([query.get('stage'),query.get('profile'),query.get('stop')]).toEqual([String(stage),profile,stop]);
      query.set('stage','2');
      prepareVillaLab(query);
      expect(query.get('stage')).toBe('2');
      const state = miracleState(name, ids);
      expect(state.level).toBe(renewalLevel(renewalTotal(state)));
      expect(!!state.ceremony).toBe(name === 'key');
      expect(Object.keys(state.lots).every(id => ids.includes(id))).toBe(true);
    }
    for (const search of ['miracle=key','lab=1&home=1&miracle=key','lab=villa&home=1&miracle=constructor']) {
      const query = new URLSearchParams(search);
      prepareVillaLab(query);
      expect(query.toString()).toBe(search);
    }
  });

  it('models a bounded wave, a fully restored visit and a real award trigger', () => {
    const wave = miracleState('widespread', ids);
    expect(Object.values(wave.lots).filter(l=>l.phase==='work')).toHaveLength(12);
    expect(miracleState('untouched',ids).lots).toEqual({});
    expect(miracleState('institute',ids).level).toBe(5);
    expect(miracleState('rebuilding',ids).lots['vp.marisol'].phase).toBe('work');
    const quiet = miracleState('peaceful',ids);
    expect(Object.values(quiet.lots).every(l=>l.phase==='ready')).toBe(true);
    expect(quiet.peaceful).toBe(5);
    expect(miracleState('key',ids)).toMatchObject({ majorProjects:24, key:true, ceremony:true });
  });

  it('targets the current town only and excludes proving lanes and campaigns', async () => {
    let home=true;
    let state=emptyRenewal();
    const lot=(lotId:string,x:number,y:number)=>({lotId,x,y,w:2,d:2,cellSize:1});
    const buildings=[lot('vp.rafa',3,-22),lot('vp.statue',90,130),lot('vp.shop',4,5),lot('lane:B',12,50)];
    const demolish=vi.fn(), restore=vi.fn(), returnHome=vi.fn(async()=>{});
    const api=reconstruction({
      town:()=>({buildings} as unknown as Town), state:()=>state, restore, demolish, returnHome,
      reloadState: next=>{state=next;},
    },()=>home);
    api.demolish('vp.shop',true);
    api.demolish('lane:B');
    api.district('industrial');
    expect(demolish.mock.calls).toEqual([['vp.shop',true],['vp.rafa',false]]);
    api.statue(4);
    api.phase('vp.shop','work',7);
    expect(state.lots['vp.statue'].count).toBe(4);
    expect(state.lots['vp.shop'].phase).toBe('work');
    const copy=api.state();
    copy.lots['vp.shop'].count=100;
    expect(state.lots['vp.shop'].count).toBe(7);
    home=false;
    api.demolish('*');
    api.district('industrial');
    api.restore();
    await api.returnHome();
    api.preset('key');
    expect(state.key).toBe(false);
    expect(demolish).toHaveBeenCalledTimes(2);
    expect(restore).not.toHaveBeenCalled();
    expect(returnHome).not.toHaveBeenCalled();
  });
});
