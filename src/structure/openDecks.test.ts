import { carDrop, applyFixtureDamage } from "./interior";
import { expect, it } from 'vitest';
import { ParticlePool } from '../fx/particles';
import { archetypeById, validateBuildingDefinition } from '../world/archetypes';
import { applyCellDamage, createBuildingFromArchetype, stepStructures } from './building';
import { cellWorldBox } from './types';

it('has open parking decks, alternating sloped ramps and a bare top deck', () => {
  const b=createBuildingFromArchetype('parking-garage','GARAGE',0,0),particles=new ParticlePool();
  expect(b.cells).toHaveLength(24);
  expect(b.cells.every(c=>c.role==='column' && !c.cladding && c.floor<3)).toBe(true);
  expect(b.roofs).toEqual([]);
  expect(b.fixtures.filter(f=>f.kind==='vehicle-ramp')).toHaveLength(3);
  expect(b.grid[0]![6]![8]!.state).toBe('gone');
  expect(b.cells.every(c=>cellWorldBox(b,c).w===.32)).toBe(true);
  for(let i=0;i<300;i++)stepStructures([b],1/60,particles,[]);
  expect(b.cells.every(c=>c.state==='intact')).toBe(true);
  expect(b.floorTiles.every(t=>t.state==='intact')).toBe(true);
  for(const c of b.cells.filter(c=>c.floor===0))applyCellDamage(b,c,10000,1,0,particles,[]);
  for(let i=0;i<900;i++)stepStructures([b],1/60,particles,[]);
  expect(b.fullyDown).toBe(true);
  expect(b.fixtures.every(f=>f.broken)).toBe(true);
});

it('rejects unsupported open-deck columns and sealed ramp openings',()=>{
  const a=structuredClone(archetypeById('parking-garage'));
  a.openDecks!.columns[0]={x:30,y:0};
  expect(validateBuildingDefinition(a).join(';')).toContain('continuous column cells');
  const sealed=structuredClone(archetypeById('parking-garage'));
  sealed.floorVoids=[];
  expect(validateBuildingDefinition(sealed).join(';')).toContain('open upper slab');
});

it("loses a corner bay and its vehicles progressively without sinking the opposite side", () => {
  const b = createBuildingFromArchetype("parking-garage", "GARAGE", 0, 0);
  const particles = new ParticlePool();
  const corner = b.grid[0]![11]![9]!;
  const near = b.floorTiles.filter(t => t.floor && t.gx === 11 && t.gy === 9);
  const far = b.floorTiles.filter(t => t.floor && t.gx === 0 && t.gy === 0);
  const cars = b.fixtures.filter(f => f.placementId.startsWith("auto-"));
  expect(cars.some(c => c.floor === 3)).toBe(true);
  expect(near).toHaveLength(3);
  applyCellDamage(b, corner, 9999, 1, 0, particles, []);
  const drops = new Map<number,number>();
  let riding = false;
  for (let step=0; step<300; step++) {
    stepStructures([b], 1/60, particles, []);
    for (const tile of near) if (tile.state === "falling" && !drops.has(tile.floor)) drops.set(tile.floor,step);
    if (cars.some(c => !c.broken && carDrop(b,c) > 0)) riding = true;
  }
  expect([...drops.keys()]).toEqual([1,2,3]);
  expect(drops.get(1)!).toBeLessThan(drops.get(3)!);
  expect(near.every(t => t.state === "gone")).toBe(true);
  expect(far.every(t => t.state === "intact")).toBe(true);
  expect(riding).toBe(true);
  expect(cars.some(c => c.broken)).toBe(true);
  expect(cars.some(c => !c.broken)).toBe(true);
  expect(b.fullyDown).toBe(false);
});

it("keeps every car clear of the ramp voids and pays only once for a direct hit", () => {
  const b = createBuildingFromArchetype("parking-garage", "GARAGE", 0, 0);
  const cars = b.fixtures.filter(f => f.placementId.startsWith("auto-"));
  for (const c of cars) {
    expect(c.support.length).toBeGreaterThan(0);
    expect(c.support.every(p => b.floorTiles.some(t => t.floor === c.floor &&
      t.gx === p.gx && t.gy === p.gy && !t.void))).toBe(true);
  }
  const car = cars.find(c => !c.floor)!;
  const hit = () => applyFixtureDamage(b, car, 10000, 0, 1, new ParticlePool(), []);
  expect(hit().frags.length).toBeGreaterThan(0);
  expect(hit()).toEqual({cash:0, frags:[]});
});
