import { describe, expect, it } from 'vitest';
import { createTown } from './town';
import { populateHomeYard, resetRange } from './homeYard';
import { advanceTraffic, communityView, resolveCommunityContact } from './community';
import { createDozer } from '../vehicle/dozer';

const visit = {stage:5,event:'sports',delivery:'Pocket Holstein'};
const options = {stage:5,visit,yardTier:3,lifetimeEarned:90000,countiesCleared:14};
function home() {
  return createTown({seed:1976,populate: town=>populateHomeYard(town,options)});
}

describe('Villa Porvenir service district',()=>{
  it('keeps people’s property out of reach of every damage query and preserves it across range resets',()=>{
    const t=home(), view=communityView(t);
    const hall=view.buildings.find(b=>b.lotId==='vp.archive')!;
    expect(t.buildings).not.toContain(hall);
    const d=createDozer(hall.x+1,hall.y-.4,Math.PI/2);
    d.vy=4;
    resolveCommunityContact(t,d);
    expect(d.vy).toBe(0);
    expect(d.y).toBeCloseTo(hall.y-.94);
    const old=view.buildings.find(b=>b.name==='TEST SHED')!;
    resetRange(t,d,options);
    expect(communityView(t)).toBe(view);
    expect(view.buildings).toContain(hall);
    expect(view.buildings).not.toContain(old);
    expect(view.buildings.filter(b=>b.name==='TEST SHED')).toHaveLength(1);
    expect(view.home!.pads.filter(p=>p.label==='POCKET HOLSTEIN')).toHaveLength(1);
  });

  it('keeps a bounded non-paying fleet on the outer loop, clear of the dispatch ramp',()=>{
    const t=home(), view=communityView(t);
    const mobile=view.vehicles.slice(-12);
    const count=view.vehicles.length;
    const d=createDozer(15,22,Math.PI/2);
    for(let i=0;i<10800;i++){
      advanceTraffic(t,d,1/60);
      if(i%180===0) for(const v of mobile) {
        const distance=Math.min(Math.abs(v.x+12),Math.abs(v.x-226),Math.abs(v.y+10),Math.abs(v.y-140));
        expect(distance).toBeLessThan(4);
        expect(t.vehicles).not.toContain(v);
      }
    }
    expect(mobile.every(v=>v.odo>800)).toBe(true);
    expect(view.vehicles.length).toBe(count);
  });
});
