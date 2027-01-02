import { earcut } from 'pixi.js';
import { it, expect } from 'vitest';
import { Rng } from '../game/rng';
import { Contour, hexOrder } from './contour';

it('matches Pixi triangle order across both windings, folds, flat edges and mask boundaries', () => {
  const ring = new Contour(), rng = new Rng(41092);
  for (const n of [5,6,17,31,32,33,64,81,117,280,510,2049]) {
    for (let sample=0; sample<20; sample++) {
      const points: number[] = [];
      for (let i=0; i<n; i++) {
        const a = i * Math.PI * 2 / n * (sample % 2 ? -1 : 1);
        const r = rng.range(1,13);
        points.push(Math.cos(a)*r, Math.sin(a)*r);
      }
      if (sample % 4 === 2) points.splice(2,0,points[0],points[1]);
      if (sample % 5 === 1) points.splice(4,2,points[0]+.5,points[1]-1);
      expect(ring.indices(points)).toEqual(earcut(points));
    }
  }
  for (let sample=0; sample<10000; sample++) {
    const p=Array.from({length:12},()=>rng.range(-10,10));
    const hex=hexOrder(p);
    if (hex) expect(hex).toEqual(earcut(p));
  }
});

it('keeps screen-space ear order for oblique, thin and clipped outlines as the scratch size changes', () => {
  const ring = new Contour();
  for (const n of [311,6,32,8,510,128,33,320]) {
    for (const slope of [-7,-.36,0,2,4.001]) {
      for (const sign of [-1,1]) {
        const p: number[] = [];
        for (let j=0; j<n; j++) {
          const t = sign*j*2*Math.PI/n, x = 1200*Math.cos(t);
          const edge = (.002 + Math.abs(Math.sin(11*t)))*Math.sin(t);
          p.push(17000+x, 27000+x*slope+edge);
        }
        expect(ring.indices(p)).toEqual(earcut(p));
      }
    }
  }
});
