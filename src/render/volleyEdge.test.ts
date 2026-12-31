import { expect, it } from 'vitest';
import { volleyEdge } from './volleyEdge';

const shell = {x:0,y:0,rx:70,ry:35};
it('discards nested and duplicate strikes without erasing the outer blast',()=>{
  const one=volleyEdge([shell]);
  expect(one).toContain('a70 35');
  expect(volleyEdge([shell,shell,{...shell,rx:31,ry:16}])).toBe(one);
  expect(volleyEdge([{...shell,rx:45,ry:23},shell])).toBe(one);
});
it('outlines a whole run, retaining separate hits beyond its footprint',()=>{
  const run=volleyEdge([shell,{...shell,x:60}]);
  expect(run).not.toMatch(/NaN|Infinity/);
  expect(run).toContain('A70 35');
  expect(run).not.toContain('Z');
  expect(volleyEdge([shell,{...shell,x:160}]).match(/Z/g)).toHaveLength(2);
  expect(volleyEdge([])).toBe('');
});
it('merges the overlapping axes of a cross strike in the projected plane',()=>{
  const arms=Array.from({length:13},(_,i)=>({...shell,x:(i-6)*32,y:(i-6)*16}));
  const edge=volleyEdge([...arms,...arms.map(d=>({...d,x:-d.x}))]);
  expect(edge).not.toMatch(/NaN|Infinity|Z/);
  expect(edge).toContain('A70 35');
});
