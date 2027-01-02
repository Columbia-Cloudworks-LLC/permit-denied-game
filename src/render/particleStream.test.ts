import { type Graphics, Shader, type WebGLRenderer } from 'pixi.js';
import { afterEach, expect, it, vi } from 'vitest';
import { Rng } from '../game/rng';
import type { Particle } from '../structure/types';
import { OverviewBatches } from './overviewBatches';
import { OverviewMesh } from './overviewMesh';
import { drawParticleSpeck } from './effectsDraw';
import { ParticleStream } from './particleStream';

const sample = (kind: Particle['kind'], x: number): Particle => ({
  kind, alive:true, settled:false, life:.49, maxLife:.6, rot:2.8217, size:.43, x, y:171.32, z:.87,
  vx:0, vy:0, vz:0, spin:0,
});

afterEach(()=>vi.restoreAllMocks());

it('merges stream handles with signed depth ties and reconstructs the original fallback sequence', () => {
  const stream = new ParticleStream(), sort = new OverviewBatches();
  const pieces = [], expected = [];
  const rng = new Rng(9458);
  const run = (_g: Graphics) => {};
  stream.begin(65000);
  for (let i=0; i<16000; i++) {
    const depth=i%6===0 ? -0 : i%4 ? rng.range(-12000,12000) : 741.00001+rng.range(0,1e-10);
    const key = ''+i;
    if (i%5) stream.append(sample('concrete',i),pieces.length,depth,i);
    else pieces.push({key,depth,run});
    expected.push({key,depth,run});
  }
  const mixed=sort.interleave(pieces,stream);
  const sequence=mixed.map(c=>typeof c==='number' ? String(stream.items[~c].x) : c.key);
  expect(sequence).toEqual([...expected].sort((a,b)=>a.depth-b.depth).map(a=>a.key));
  stream.restore(pieces, (p,depth,shift) => ({key:String(p.x),depth:shift===p.x ? depth : Infinity,run}));
  expect(pieces.map(c=>c.key)).toEqual(expected.map(c=>c.key));
  expect(stream.count).toBe(0);
  const sparse=pieces.slice(0,40);
  expect(sort.sort(sparse)).toEqual([...sparse].sort((a,b)=>a.depth-b.depth));
});

it('writes the same particle vertices and packed colors as the direct painter', () => {
  vi.spyOn(Shader, 'from').mockReturnValue({ destroy() {} } as Shader);
  const a = new OverviewMesh(), b = new OverviewMesh(), stream = new ParticleStream();
  const device = {context:{webGLVersion:2},buffer:{updateBuffer(){}}} as unknown as WebGLRenderer;
  const types = ['concrete','dust','glass','metal','brick','wood','spark','arc'] as const;
  const handles: number[] = [], commands = [];
  stream.begin(5000);
  for (let i=0; i<4400; i++) {
    const p=sample(types[i%8],i*.01211);
    p.plume=i%3===0; p.life=(i%20+1)/40; p.rot=i*1.687;
    const offsetY=-.384458*i;
    stream.append(p,0,i,offsetY);
    handles.push(~i);
    commands.push({offsetY,run:(g:Graphics)=>drawParticleSpeck(g,p)});
  }
  try {
    expect(a.draw(device,handles,undefined,undefined,stream)).toBe(true);
    expect(b.draw(device,commands)).toBe(true);
    const raw=(m: OverviewMesh)=>{
      // Compare the active Pixi instances, excluding spare buffer capacity.
      const geometry = m.mesh.geometry;
      const data = geometry.getBuffer('aAB').data;
      const stride = geometry.getAttribute('aAB').stride;
      expect(stride).toBe(36);
      expect(geometry.instanceCount).toBeGreaterThan(0);
      return new Uint32Array(data.buffer, data.byteOffset, geometry.instanceCount * 9);
    };
    const from=raw(a), to=raw(b);
    expect(from.length).toBe(to.length);
    expect(from.findIndex((word,i)=>word!==to[i])).toBe(-1);
  } finally { a.destroy(); b.destroy(); }
});

it('rebuilds the stable order when idle reservation replaces the sort arrays', () => {
  const sort = new OverviewBatches(), stream = new ParticleStream();
  const pieces = [1,0,0,-1].map(depth=>({depth, run:(_g:Graphics)=>{}}));
  const expected = [pieces[3],pieces[1],pieces[2],pieces[0]];
  expect(sort.sort(pieces)).toEqual(expected);
  sort.prime(16384);
  expect(sort.sort(pieces)).toEqual(expected);
  stream.begin(18000);
  for (let i=0;i<17000;i++) stream.append(sample('concrete',i),4,0,0);
  const mixed = sort.interleave(pieces,stream);
  expect(mixed).toHaveLength(17004);
  expect(mixed.slice(0,4)).toEqual([...expected.slice(0,3),~0]);
  expect(mixed.slice(-2)).toEqual([~16999,pieces[0]]);
  expect(sort.sort(pieces)).toEqual(expected);
});
