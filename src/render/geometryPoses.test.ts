import { Shader, type Graphics, type WebGLRenderer } from 'pixi.js';
import { afterEach, expect, it, vi } from 'vitest';
import type { Particle, Rubble } from '../structure/types';
import { drawDebris } from './debrisDraw';
import { GeometryPoses } from './geometryPoses';
import { OverviewMesh } from './overviewMesh';
import { ParticleStream } from './particleStream';
import { SpeckPackets } from './speckPackets';
import { streamSpeck } from './effectsDraw';

afterEach(()=>vi.restoreAllMocks());

const dust: Particle = {kind:'dust', alive:true, settled:false, life:.46, maxLife:1.2,
  rot:4.25, size:.65, x:476.12342, y:62.52533, z:.715, vx:0, vy:0, vz:0, spin:0};
const device = {context:{webGLVersion:2},gl:{texStorage2D(){}},buffer:{updateBuffer(){}}} as unknown as WebGLRenderer;

it('keeps the pose address and low coordinate bits across row growth and shrinkage', () => {
  const poses = new GeometryPoses();
  const x = 8463.0123456, y = 2735.499992;
  const basis = new Float64Array([x,y,2,1,-1,2,0,-1,.24]);
  for (let i=0; i<=65536; i++) {
    basis[8] = i%2 ? -.21 : .24;
    poses.slab(basis,i,0,-i,0);
  }
  poses.upload();
  expect([poses.column,poses.row,poses.count]).toEqual([0,128,65537]);
  expect(poses.source.height).toBe(144);
  const data = poses.source.resource as Float32Array;
  for (const i of [0,511,512,2047,4096,65536]) {
    expect(Array.from(data.slice(i*12+4,i*12+11))).toEqual([2,1,-1,2,0,-1,Math.fround(i%2 ? -.21 : .24)]);
    expect(data[i*12]+data[i*12+2]).toBeCloseTo(x+i,9);
    expect(data[i*12+1]+data[i*12+3]).toBeCloseTo(y-i,9);
  }
  poses.begin();
  poses.cloud(x,y);
  poses.upload();
  expect(poses.source.height).toBe(1);
  expect(poses.source.resource).toBe(data);
  expect([poses.slabs,poses.clouds]).toEqual([0,1]);
  poses.source.destroy();
});

it('keeps the original fan diagonals, packed tint and angular profile after gathering in a different order', () => {
  const poses = new GeometryPoses(), packets = new SpeckPackets(poses);
  const expected = new Float32Array(54), actual = new Float32Array(54);
  const colors = new Uint32Array(actual.buffer), ref = new Uint32Array(expected.buffer);
  const chip = {...dust,kind:'glass' as const};
  packets.begin(2);
  packets.write(0,dust,43.531);
  packets.write(1,chip,5.1);
  const at = packets.submit(1,actual,colors,0);
  expect(packets.submit(0,actual,colors,at)).toBe(54);
  streamSpeck(chip,5.1,expected,ref,0);
  streamSpeck(dust,43.531,expected,ref,9);
  expect(colors.slice(0,9)).toEqual(ref.slice(0,9));
  poses.upload();
  const p = poses.source.resource as Float32Array;
  for (let i=9; i<54; i+=9) {
    expect(colors[i+8]).toBe(ref[i+8]);
    expect(actual[i+7]).toBeLessThan(-1e29);
    expect(actual[i+2]).toBe((i-9)*2/9);
    for(let j=0;j<4;j++){
      const k=actual[i+2]+[0,1,0,2][j];
      const a=(k>8?0:k)*2*Math.PI/9;
      const r=j===2 ? 0 : p[4]*(1+p[8]*Math.cos(3*a)+p[9]*Math.sin(3*a)+p[10]*Math.cos(7*a)+p[11]*Math.sin(7*a));
      expect(Math.fround(p[0]+(p[2]+r*Math.cos(p[5]+a)))).toBe(expected[i+2*j]);
      expect(Math.fround(p[1]+(p[3]+r*Math.sin(p[5]+a)*p[6]))).toBe(expected[i+2*j+1]);
    }
  }
  poses.source.destroy();
});

it('uses a transient slab pose once and never retains a reference in the sleeping body cache', () => {
  vi.spyOn(Shader,'from').mockImplementation(()=>({destroy(){}} as Shader));
  const mesh = new OverviewMesh(), stream = new ParticleStream();
  const body: Rubble = {id:8,x:12,y:34,vx:0,vy:0,vz:0,heading:1.71,omega:0,w:.7,d:.3,elev:.2,
    thickness:.2,mass:1,material:'brick',shape:'chunk',layer:'fragment',skin:'default',seed:83,
    hp:10,damage:0,crushability:.5,friction:.5,sleeping:false,sleepT:0,touchedAt:0};
  const draw = {paintY:.28,run:(g:Graphics)=>drawDebris(g,body)};
  const cached = {...draw,key:'debris:8',version:'same'};
  try {
    const base = mesh.mesh.shader;
    expect(mesh.preparePackets(512,200,0,device)).toBeUndefined();
    expect(mesh.preparePackets(5000,5000,100,{context:{webGLVersion:1}} as WebGLRenderer)).toBeUndefined();
    expect(mesh.preparePackets(1048577,5000,100,device)).toBeUndefined();
    const packets = mesh.preparePackets(420,300,80,device)!;
    stream.begin(420,packets);
    expect(mesh.draw(device,[draw],undefined,undefined,stream)).toBe(true);
    expect(packets.poses.slabs).toBe(1);
    expect(mesh.mesh.shader).not.toBe(base);
    const count=mesh.mesh.geometry.instanceCount;
    packets.begin(420);
    expect(mesh.draw(device,[cached],undefined,undefined,stream)).toBe(true);
    expect(packets.poses.count).toBe(0);
    expect(mesh.mesh.geometry.instanceCount).toBe(count);
    expect(mesh.mesh.shader).toBe(base);
    expect(mesh.draw(device,[cached])).toBe(true);
    expect(mesh.rebuilt).toBe(0);
  } finally {mesh.destroy()}
});

it('keeps packet identity across texture rows, buffer growth and a change of material', () => {
  const poses = new GeometryPoses(), packets = new SpeckPackets(poses);
  const words = new Float32Array(54), colors = new Uint32Array(words.buffer);
  const faces = { chip:vi.fn(), dust:vi.fn() } as unknown as import('./residentFaces').ResidentFaces;
  try {
    for (const count of [4,514,1090,512]) {
      packets.begin(count,count);
      for (let i=0;i<count;i++) packets.write(i,dust,0);
      const slot=count-1;
      packets.issue(slot,faces);
      expect(faces.dust).toHaveBeenLastCalledWith(slot,expect.any(Number));
      expect(packets.submit(slot,words,colors,0)).toBe(45);
      expect(words[0]).toBe(3*(slot%512));
      expect(words[1]).toBe(Math.floor(slot/512));
      packets.write(slot,{...dust,kind:'wood'},-3);
      packets.issue(slot,faces);
      expect(packets.submit(slot,words,colors,0)).toBe(9);
      expect(faces.chip).toHaveBeenLastCalledWith(words[0],words[1],words[2],words[5],colors[8]);
    }
  } finally { poses.source.destroy(); }
});
