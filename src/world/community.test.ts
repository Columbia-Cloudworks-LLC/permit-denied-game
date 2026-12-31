import { describe, expect, it } from 'vitest';
import { createTown } from './town';
import { populateHomeYard, resetRange } from './homeYard';
import { advanceTraffic, communityView, surveyDamage } from './community';
import { createDozer } from '../vehicle/dozer';

const visit = {stage:5,event:'sports',delivery:'Pocket Holstein'};
const options = {stage:5,visit,yardTier:3,lifetimeEarned:90000,countiesCleared:14};
function home() {
  return createTown({seed:1976,populate: town=>populateHomeYard(town,options)});
}

describe('Villa Porvenir service district',()=>{
  it('shares the museum with the structural solver and preserves its damage across range resets',()=>{
    const t=home(), view=communityView(t);
    const hall=view.buildings.find(b=>b.lotId==='vp.archive')!;
    expect(t.buildings).toContain(hall);
    const d=createDozer(14,22,Math.PI/2);
    const wall=hall.cells[0];
    wall.state='breached';
    hall.visualRevision++;
    surveyDamage(t);
    expect(communityView(t).vehicles).toBe(t.vehicles);
    const old=view.buildings.find(b=>b.name==='TEST SHED')!;
    resetRange(t,d,options);
    expect(communityView(t)).toBe(view);
    expect(view.buildings).toContain(hall);
    expect(wall.state).toBe('breached');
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

it('fits a working hoist and trades service bays for trophies without blocking the shop',()=>{
  const yard=(countiesCleared:number)=>createTown({seed:86,populate:t=>populateHomeYard(t,{...options,countiesCleared})});
  const fresh=yard(0), complete=yard(18);
  expect(fresh.vehicles.filter(v=>v.yardOwner==='service')).toHaveLength(3);
  expect(complete.vehicles.some(v=>v.yardOwner==='service')).toBe(false);
  expect(complete.vehicles.filter(v=>v.yardOwner==='trophy')).toHaveLength(6);
  const hoist=fresh.buildings.find(b=>b.lotId==='vp.service-hoist')!;
  const live=()=>fresh.placeDecor!(fresh,fresh.home!.exit,.6).some(p=>p.x===hoist.x && p.y===hoist.y && p.h===5);
  expect(live()).toBe(true);
  hoist.cells[0].state='breached';
  expect(live()).toBe(false);
  for(const b of fresh.buildings.filter(b=>b.lotId?.startsWith('vp.service-'))) {
    const {x,y}=fresh.home!.exit;
    expect(x+1.5<b.x || x-1.5>b.x+b.cellSize*b.w || y+1.5<b.y || y-1.5>b.y+b.cellSize*b.d).toBe(true);
  }
});
