import { expect, it } from 'vitest';
import { PARTICLE_CAP } from '../game/constants';
import { ParticlePool } from './particles';

it('preserves every live slot and recycles expired effects in strict mode', () => {
  const pool = new ParticlePool(true);
  pool.spawn('concrete', 1, 1, 2, PARTICLE_CAP + 1500, 2);
  const first = pool.items[0];
  first.settled = true;
  pool.step(.01);
  pool.radialDust(2, 2, 3, 700);
  expect(pool.launched).toBe(pool.requested);
  expect(pool.items.filter(p => p.alive)).toHaveLength(PARTICLE_CAP + 2200);
  expect(first.kind).toBe('concrete');
  pool.step(10);
  pool.sparks(3, 3, 0, 0, 2, 1);
  expect(pool.items[0]).toBe(first);
  expect(first.kind).toBe('spark');
  expect(first.settled).toBe(false);
});

it('reuses ejecta after expiry without carrying flags into a new effect', () => {
  const pool = new ParticlePool(true);
  pool.scatter(1, 2, 3, 'ticket', 300, 2, 1, [0x666666]);
  const first = pool.ejecta[0];
  pool.papers(1, 2, 3);
  expect(pool.ejecta).toHaveLength(307);
  pool.step(10);
  pool.plume('wood', 1, 2, 3, 1, 0, 1, 6);
  expect(pool.ejecta[0]).toBe(first);
  expect(first).toMatchObject({ plume: true, alive: true, kind: 'dust' });
  expect(first.paper).toBeUndefined();
  expect(first.shape).toBeUndefined();
  pool.step(10);
  pool.papers(1, 2, 3);
  expect(first.paper).toBe(true);
  expect(first.plume).toBeUndefined();
  pool.clear();
  expect(pool.items.some(p => p.alive)).toBe(false);
  expect(pool.ejecta.length).toBe(0);
  expect(pool.emitted).toBe(0);
});

it('keeps the shipping pool limit and recycles settled slots in order', () => {
  const pool = new ParticlePool(false);
  pool.spawn('brick', 0, 0, 1, PARTICLE_CAP+10, 2);
  expect(pool.launched).toBe(PARTICLE_CAP);
  pool.items[6].settled = pool.items[10].settled = true;
  pool.step(.01);
  pool.spawn('wood', 1, 0, 1, 1, 1);
  expect(pool.items[6].kind).toBe('wood');
  expect(pool.items[10].kind).toBe('brick');
});

it('visits sparse survivors and recycled prefixes in slot order without losing late emissions', () => {
  const pool = new ParticlePool(true);
  pool.spawn('concrete',1,2,6,4300,1);
  pool.scatter(1,2,3,'ticket',2200,2,1,[0x666666]);
  for (const list of [pool.items,pool.ejecta]) {
    for(let i=0;i<list.length;i++) list[i].life = i%89===0 ? 2 : .02;
  }
  pool.step(.1);
  const survivors=pool.items.filter(p=>p.alive);
  const ejecta=pool.ejecta.filter(p=>p.alive);
  expect(pool.liveItems?.count).toBe(survivors.length);
  expect(pool.liveEjecta?.count).toBe(ejecta.length);
  for (let n=0; n<5; n++) {
    pool.radialDust(2,2,1,50);
    pool.papers(1,2,3);
    expect(pool.liveItems).toBeUndefined();
    expect(pool.liveEjecta).toBeUndefined();
    pool.step(.01);
    for(const [list,index] of [[pool.items,pool.liveItems],[pool.ejecta,pool.liveEjecta]] as const){
      const expected = list.flatMap((p,i)=>p.alive?[i]:[]);
      expect(Array.from(index!.slots.slice(0,index!.count))).toEqual(expected);
    }
  }
  for(const p of [...survivors,...ejecta]) expect(p.life).toBeCloseTo(1.85,8);
  pool.step(10);
  pool.radialDust(0,0,3,7500);
  pool.step(.01);
  expect(pool.items.filter(p=>p.alive)).toHaveLength(7500);
  pool.clear();
  pool.step(.01);
  expect(pool.liveItems?.count).toBe(0);
});

it('prepares spare records without changing pool lengths, slot order, RNG or overflow', () => {
  const cold = new ParticlePool(true), warm = new ParticlePool(true);
  warm.prepareBursts(16);
  expect(warm.items.length).toBe(cold.items.length);
  expect(warm.ejecta.length).toBe(0);
  for (const p of [cold,warm]) {
    p.scatter(5,6,7,'ticket',50,1,2,[0x889922]);
    p.spawn('glass',1,2,3,1100,4);
    p.step(1/60);
    p.sparks(2,2,3,4,40,1);
  }
  expect(warm.items).toEqual(cold.items);
  expect(warm.ejecta).toEqual(cold.ejecta);
  expect(warm.launched).toBe(1140);
});
