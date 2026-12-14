import { ParticlePool } from '../fx/particles';
import type { Renewal } from '../game/renewal';
import { applyCellDamage, stepStructures } from '../structure/building';
import { standing } from './villaParts';
import { fixture } from './rebuild';
import { describe, expect, it } from 'vitest';
import { createTown } from './town';
import { populateHomeYard } from './homeYard';
import { communityView } from './community';
import { heightAt } from './elevation';
import { projectPointToPolyline } from './roads';
import { villaSites } from './villa';

function build(stage: number, renewal?:Renewal) {
  return createTown({seed:132, populate: t=>populateHomeYard(t,{stage,renewal,event:'sports',
    yardTier:stage>=2?3:0,countiesCleared:0,lifetimeEarned:0})});
}

describe('the Villa Porvenir survey',()=>{
  it('retains each parcel, pad and street through all five building phases',()=>{
    const doors = new Map<string,number[]>();
    for (let stage=1; stage<=5; stage++) {
      const town=build(stage);
      const view=communityView(town);
      expect(view.buildings).toBe(town.buildings);
      const sites=view.buildings.filter(b=>b.lotId?.startsWith('vp.'));
      for (const [id,opens] of villaSites) expect(sites.some(b=>b.lotId==='vp.'+id),id).toBe(opens<=stage);
      for (const [i,b] of sites.entries()) {
        const id=b.lotId!;
        const front=b.y+b.d*b.cellSize;
        const east=b.x+b.w*b.cellSize;
        // The standing room widens symmetrically around a permanent sign
        // axis. The home plate edge stays fixed as rows are added behind.
        const coords=b.ownShell ? [b.x+b.w*b.cellSize/2,b.y] : [b.x,front];
        if (doors.has(id)) expect.soft(doors.get(id),id).toEqual(coords);
        doors.set(id,coords);
        expect(heightAt(view.terrain,b.x,b.y),id).toBeCloseTo(b.elev);
        expect(heightAt(view.terrain,east,front),id).toBeCloseTo(b.elev);
        for(const other of sites.slice(i+1)) {
          const separated=other.x>=east-1e-6 || other.y>=front-1e-6 ||
            other.x+other.w*other.cellSize<=b.x || other.y+other.d*other.cellSize<=b.y;
          expect.soft(separated,id+' vs '+other.lotId).toBe(true);
        }
      }
      for(const v of view.vehicles.filter(v=>v.yardOwner==='villa')) {
        for(const road of town.network.segments) {
          const gap=projectPointToPolyline(road.points,v.x,v.y).dist-road.width/2;
          expect(gap,v.definitionId+' at '+v.x+','+v.y).toBeGreaterThan(.75);
        }
      }
      expect(view.network.nodes.every(n=>n.segmentIds.length>=2)).toBe(true);
      expect(view.cityDecor?.fountains.length).toBe(Math.max(0,stage-3));
    }
  });

  it('subjects the civic artwork and roadside signs to structural damage and rubble',()=>{
    const t=build(5);
    const particles=new ParticlePool();
    for (const id of ['statue','scoreboard','stadium','fountain','kiosk','pavilion','concessions','sol-sign']){
      const b=fixture(t,'vp.'+id)!;
      expect(b.ownShell,id).toBe(true);
      expect(standing(b),id).toBe(true);
      expect(stepStructures([b],1/60,particles,[]).rubbleSpawns.length).toBe(0);
      for(const c of b.cells) applyCellDamage(b,c,1e5,1,0,particles,[]);
      let debris=0;
      for(let i=0;i<150;i++) debris+=stepStructures([b],1/60,particles,[]).rubbleSpawns.length;
      expect(debris,id).toBeGreaterThan(0);
      expect(standing(b),id).toBe(false);
    }
  });

  it('replaces businesses on their own pads, operates a mobile counter and reopens independently',()=>{
    const renewal:Renewal={level:5,key:false,lots:{
      'vp.marisol':{phase:'work',major:true,count:1},
      'vp.rafa':{phase:'open',major:true,count:2},
      'vp.department':{phase:'work',major:true,count:1},
    }};
    const t=build(5,renewal);
    expect(fixture(t,'vp.marisol')).toBeUndefined();
    expect(fixture(t,'vp.trailer')?.ownShell).toBe(true);
    expect(fixture(t,'vp.spare')?.cells.length).toBeGreaterThan(0);
    expect(fixture(t,'vp.fabrication')?.cells.length).toBeGreaterThan(0);
    const sites=t.buildings.filter(b=>b.lotId?.startsWith('vp.'));
    expect(new Set(sites.map(b=>b.lotId)).size).toBe(sites.length);
    for(const [i,b] of sites.entries()) for(const a of sites.slice(i+1)){
      const apart=a.x>=b.x+b.w*b.cellSize-1e-6 || a.y>=b.y+b.d*b.cellSize-1e-6 ||
        a.x+a.w*a.cellSize<=b.x+1e-6 || a.y+a.d*a.cellSize<=b.y+1e-6;
      expect.soft(apart,b.lotId+' vs '+a.lotId).toBe(true);
    }
    renewal.lots['vp.marisol'].phase='open';
    const next=build(5,renewal);
    const old=sites.find(b=>b.lotId==='vp.marisol')!;
    expect(old.ownShell).toBe(true);
    const b=fixture(next,'vp.marisol')!;
    expect([b.x,b.y,b.w,b.d]).toEqual([old.x,old.y,old.w,old.d]);
    expect(fixture(next,'vp.trailer')).toBeUndefined();
    expect(fixture(next,'vp.department')).toBeUndefined();
  });
});
