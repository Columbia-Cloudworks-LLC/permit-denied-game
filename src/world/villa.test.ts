import { describe, expect, it } from 'vitest';
import { createTown } from './town';
import { populateHomeYard } from './homeYard';
import { communityView } from './community';
import { heightAt } from './elevation';
import { projectPointToPolyline } from './roads';
import { villaSites } from './villa';

function build(stage: number) {
  return createTown({seed:132, populate: t=>populateHomeYard(t,{stage,event:'sports',
    yardTier:stage>=2?3:0,countiesCleared:0,lifetimeEarned:0})});
}

describe('the Villa Porvenir survey',()=>{
  it('retains each parcel, pad and street through all five building phases',()=>{
    const doors = new Map<string,number[]>();
    for (let stage=1; stage<=5; stage++) {
      const town=build(stage);
      const view=communityView(town);
      expect(town.buildings.some(b=>b.lotId?.startsWith('vp.'))).toBe(false);
      const sites=view.buildings.filter(b=>b.lotId?.startsWith('vp.'));
      for (const [id,opens] of villaSites) expect(sites.some(b=>b.lotId==='vp.'+id),id).toBe(opens<=stage);
      for (const [i,b] of sites.entries()) {
        const id=b.lotId!;
        const front=b.y+b.d*b.cellSize;
        const east=b.x+b.w*b.cellSize;
        const coords=[b.x,front];
        if (doors.has(id)) expect(doors.get(id),id).toEqual(coords);
        doors.set(id,coords);
        expect(heightAt(view.terrain,b.x,b.y),id).toBeCloseTo(b.elev);
        expect(heightAt(view.terrain,east,front),id).toBeCloseTo(b.elev);
        for(const other of sites.slice(i+1)) {
          const separated=other.x>=east || other.y>=front ||
            other.x+other.w*other.cellSize<=b.x || other.y+other.d*other.cellSize<=b.y;
          expect(separated,id+' vs '+other.lotId).toBe(true);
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
});
