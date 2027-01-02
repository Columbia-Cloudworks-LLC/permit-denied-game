import { expect, it } from 'vitest';
import { Rng } from '../game/rng';
import { BodyGrid } from './bodyGrid';
import { SpatialHash } from './spatial';

it('returns the original solver order through bucket growth, repeated visits and rebuilds', () => {
  const old = new SpatialHash<number>(.8), grid = new BodyGrid<number>(.8);
  const rng = new Rng(731);
  for (const count of [0,25,5200,3,1500]) {
    old.clear(); grid.clear();
    for (let i=0; i<count; i++) {
      const x=rng.range(-24,24), y=rng.range(-24,24), w=rng.range(.04,3), d=rng.range(.04,3);
      old.insert(x,y,w,d,i); grid.insert(x,y,w,d,i);
    }
    for (let i=0; i<300; i++) {
      const x=rng.range(-30,30), y=rng.range(-30,30), w=rng.range(0,5), d=rng.range(0,5);
      expect(grid.query(x,y,w,d,[])).toEqual(old.query(x,y,w,d,[]));
    }
  }
});

it('matches square queries through negative boundaries, growth and same-size reuse',()=>{
  const grid = new BodyGrid<number>(.8), reference = new SpatialHash<number>(.8);
  const extents = new Float64Array(5200);
  const rng = new Rng(981);
  for (let pass=0;pass<2;pass++) {
    grid.clear(); reference.clear();
    for (let i=0;i<extents.length;i++) {
      const x = i%4 ? rng.range(-12,12) : -.8;
      const y = i%5 ? rng.range(-12,12) : .8;
      const r = extents[i] = i%3 ? rng.range(.05,2.2) : .8;
      grid.insertSquare(i,{x,y},extents,i);
      reference.insert(x-r,y-r,r*2,r*2,i);
    }
    for (let i=0;i<50;i++) {
      const x=rng.range(-12,12), y=rng.range(-12,12);
      const n=grid.scan(x,y,.6,.85);
      expect(Array.from({length:n},(_,j)=>grid.hit(j))).toEqual(reference.query(x,y,.6,.85,[]));
    }
  }
});
