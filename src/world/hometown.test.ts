import { regionalPlacement } from './regionalCatalog';
import { regionById } from './regions';
import { validateTown } from './districts';
import { expect, it } from 'vitest';
import { campaignLevelById } from '../game/campaign';
import { createTown } from './town';
import { createBuildingFromArchetype } from '../structure/building';
import { applyFixtureDamage } from '../structure/interior';
import { ParticlePool } from '../fx/particles';
import { facadeDetailCommand } from '../render/facadeDetails';
import { Graphics } from 'pixi.js';

const signatures = {
  'school-gym':'hoop', 'automatic-car-wash':'wash-brush', 'burger-drive-thru':'soda-tower',
  'drive-in-cinema':'projector', 'indoor-mall':'mall-fountain', 'mini-golf-karts':'putt-mill',
  'pizza-arcade':'arcade-game', 'roller-rink':'dj-deck', 'trampoline-park':'trampoline', 'used-car-lot':'show-car',
};

it.each(Object.entries(signatures))('renders and breaks %s once', (id,kind)=>{
  const b=createBuildingFromArchetype(id,id,0,0);
  for(const d of b.facadeDetails){
    const g=new Graphics();
    facadeDetailCommand(b,d)!.run(g);
    expect(g.context.instructions.length).toBeGreaterThan(0);
    g.destroy(true);
  }
  const f=b.fixtures.find(o=>o.kind===kind)!;
  const p=new ParticlePool();
  const hit=()=>applyFixtureDamage(b,f,1000,1,0,p,[],true);
  expect(hit().cash).toBeGreaterThan(0);
  const count=p.ejecta.length;
  expect(count).toBeGreaterThan(0);
  expect(hit().cash).toBe(0);
  expect(p.ejecta.length).toBe(count);
});

it('places all ten venues across four township layouts without repeats',()=>{
  const found = new Set<string>();
  for(const seed of [1,2,3,4]){
    const t=createTown({district:'d30',seed,campaign:campaignLevelById('township')});
    const venues=t.buildings.map(b=>b.archetypeId).filter(id=>id in signatures);
    expect(new Set(venues).size).toBe(venues.length);
    for(const id of venues) found.add(id);
  }
  expect(found).toEqual(new Set(Object.keys(signatures)));
},30000);

it('fits venues into regional shopping streets',()=>{
  const found = new Set<string>();
  for(const seed of [1,2,3,4]){
    const t=createTown({district:'d30',seed,campaign:campaignLevelById('township'),regional:regionalPlacement(regionById('US-WI')!,3)});
    expect(validateTown(t).issues).toEqual([]);
    for(const b of t.buildings) if(b.archetypeId in signatures) found.add(b.archetypeId);
  }
  expect(found.size).toBeGreaterThanOrEqual(3);
},30000);
