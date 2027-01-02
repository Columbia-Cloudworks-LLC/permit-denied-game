import { createRelief } from '../world/elevation';
import { SIM_DT } from '../game/constants';
import { coreDrop } from '../structure/coreCollapse';
import { onGround } from './groundProjection';
import { drawStructureShade, fallingColumns, openingCasts } from './buildingShade';
import { defaultDebugView } from '../debug/view';
import type { Town } from '../world/town';
import { addDebrisBody } from '../sim/debris';
import { ParticlePool } from '../fx/particles';
import { landChip, adoptStoreys, prepareStoreys, prepareCasts, prepareTown, takeDraw, primeBurst } from './strictOverview';
import type { Building, Particle } from '../structure/types';
import { drawParticleSpeck } from './effectsDraw';
import { afterEach, expect, it, vi } from 'vitest';
import { Shader, type Buffer, type Graphics, type WebGLRenderer } from 'pixi.js';
import { ResidentFaces, slabSide, type FaceBlock } from './residentFaces';
import { OverviewMesh } from './overviewMesh';
import { staticTrim } from './staticTrim';
import { ParticleStream } from './particleStream';

afterEach(()=>vi.restoreAllMocks());

function device() {
  const upload = vi.fn();
  let multiply = false;
  const gl = {
    texStorage2D(){}, texSubImage2D:upload, UNPACK_PREMULTIPLY_ALPHA_WEBGL:37440,
    getParameter:()=>multiply,
    pixelStorei(_key:number,value:boolean) { multiply=value; },
  };
  const renderer = {gl,context:{webGLVersion:2},texture:{unbind(){},bindSource(){}},buffer:{updateBuffer(){}}} as unknown as WebGLRenderer;
  return {renderer,upload,gl};
}

function stream(renderer:WebGLRenderer, mesh:OverviewMesh) {
  const effects = new ParticleStream();
  effects.begin(5000,mesh.preparePackets(5000,5000,0,renderer));
  return effects;
}

function panel(key:string,x:number,version=1) {
  return {key,version,run(g:Graphics){
    (g as Graphics & {overviewFaces:OverviewMesh}).overviewFaces.quad(x,4,x+1,4,x,5,x,1);
  }};
}

it('updates only painter addresses when two retained panels swap, then retires a rebuilt panel',()=>{
  vi.spyOn(Shader,'from').mockImplementation(()=>({destroy(){}} as Shader));
  const {renderer,upload} = device(), mesh = new OverviewMesh();
  const a = panel('a',1), b = panel('b',2);
  const draw = (list: ReturnType<typeof panel>[])=>{
    upload.mockClear();
    expect(mesh.draw(renderer,list,undefined,undefined,stream(renderer,mesh))).toBe(true);
    const geom = mesh.mesh.geometry;
    const order = geom.getBuffer('aRef') as Buffer;
    const data = new Uint32Array(order.data.buffer);
    return Array.from({length:geom.instanceCount},(_,i)=>(data[2*i+1]>>>16)&255);
  };
  try {
    const old = mesh.mesh.geometry;
    expect(draw([a,b])).toEqual([1,2]);
    expect(mesh.mesh.geometry).not.toBe(old);
    expect(draw([a,b])).toEqual([1,2]);
    const order = mesh.mesh.geometry.getBuffer('aRef');
    const update = vi.spyOn(order,'update');
    expect(draw([a,b])).toEqual([1,2]);
    expect(update).not.toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
    expect(draw([b,a])).toEqual([2,1]);
    expect(update).toHaveBeenCalled();
    expect(upload).not.toHaveBeenCalled();
    expect(draw([panel('b',4,2),a])).toEqual([4,1]);
    expect(upload).toHaveBeenCalledTimes(1);
    expect(mesh.draw(renderer,[a,b])).toBe(true);
    expect(mesh.mesh.geometry).toBe(old);
    expect(draw([b,a])).toEqual([2,1]);
  } finally { mesh.destroy(); }
});

it('retains both ends on growth and invalidates old addresses after a generation change',()=>{
  const faces = new ResidentFaces(), {renderer} = device();
  const block: FaceBlock = {};
  const words = new Float32Array(9*34000), colors = new Uint32Array(words.buffer);
  for (let i=0;i<words.length;i+=9) {
    words[i]=i;
    colors[i+8]=0xffffffff;
  }
  try {
    faces.begin();
    faces.chip(21,3,4,5,0xffffffff);
    faces.append(words,colors,0,words.length,block);
    expect(faces.upload(renderer)).toBe(true);
    const data = faces.source.resource as Float32Array;
    expect(data[data.length-8]).toBe(21);
    expect(data[8*33999]).toBe(33999*9);
    faces.begin();
    faces.append(words,colors,0,words.length,block);
    expect(faces.reused).toBe(34000);
    expect(faces.upload(renderer)).toBe(true);
    faces.begin();
    faces.upload(renderer);
    const epoch = block.generation;
    faces.begin();
    faces.append(words,colors,0,words.length,block);
    expect(block.generation).not.toBe(epoch);
    expect(faces.reused).toBe(0);
  } finally {faces.destroy();}
});

it('selects distinct side and cap diagonals and represents the last pose without rounding',()=>{
  for (const n of [4,6]) for (let i=0;i<n;i++) expect(slabSide(i+6,i,(i+1)%n+6)).toBe(i);
  const caps = [[9,6,8],[0,3,1],[11,6,10],[7,8,10],[0,5,1],[4,3,1]];
  expect(caps.map(([a,b,c])=>slabSide(a,b,c))).toEqual([6,7,8,9,10,11]);
  const faces=new ResidentFaces();
  try {
    faces.begin();
    faces.slab(1048575,4,3,1,0xff000000);
    faces.dust(1048575,0x7fffffff);
    expect(faces.upload(device().renderer)).toBe(true);
    const order = faces.geometry.getBuffer('aRef').data;
    expect(order[0]).toBe(-1-(1048575*16+11));
    expect(order[10]).toBe(4194304+5*1048575+4);
    expect(new Uint32Array(order.buffer)[11]).toBe(0x7fffffff);
  } finally {faces.destroy();}
});

it('uploads raw coordinates after premultiplied art and restores the texture state on failure',()=>{
  const {gl,renderer,upload} = device();
  const faces = new ResidentFaces();
  try {
    gl.pixelStorei(gl.UNPACK_PREMULTIPLY_ALPHA_WEBGL,true);
    const draw = ()=>{
      faces.begin();
      faces.chip(2,5000,3,4,0xff00ff00);
      faces.upload(renderer);
    };
    upload.mockImplementation(()=>{expect(gl.getParameter()).toBe(false);});
    draw();
    expect(upload).toHaveBeenCalledOnce();
    expect(gl.getParameter()).toBe(true);
    upload.mockImplementation(()=>{throw Error('lost');});
    expect(draw).toThrow('lost');
    expect(gl.getParameter()).toBe(true);
  } finally { faces.destroy(); }
});

// Decode the same ticket stream the vertex shader consumes. Comparing
// the packed words catches stale addresses, color bits and subpixel drift.
function packed(mesh: OverviewMesh) {
  const faces = (mesh as unknown as {resident: ResidentFaces}).resident;
  const words = new Uint32Array((faces.source.resource as Float32Array).buffer);
  const refs = mesh.mesh.geometry.getBuffer('aRef').data as Float32Array;
  const color = new Uint32Array(refs.buffer);
  const result: number[] = [];
  for (let i=0; i<mesh.mesh.geometry.instanceCount*2; i+=2) {
    const address = refs[i] < 2097152 ? refs[i] : words.length/8-1-(refs[i]-2097152);
    for (let k=0; k<8; k++) result.push(words[address*8+k]);
    result.push(color[i+1]);
  }
  return result;
}

it('translates mixed shell faces from doubles and returns to their first pose without drift', () => {
  vi.spyOn(Shader,'from').mockImplementation(()=>({destroy(){}} as Shader));
  const {renderer} = device(), mesh = new OverviewMesh(), ref = new OverviewMesh();
  let paints = 0;
  const shell = {key:'core:13:2:0', version:'shell',offsetY:.0278,run(g:Graphics) {
    paints++;
    const m=(g as Graphics & {overviewFaces:OverviewMesh}).overviewFaces;
    m.quad(9,8541.247,10,8541.257,12,8556.701,0xfffffe,.96);
    m.polygon([.918,11.012, 2.9,12.789, 1.56,17.3], 0x2a45ff,1);
  }};
  try {
    for(const y of [.0278,5.189,-3.14159,250.002,.0278]) {
      shell.offsetY=y;
      expect(mesh.draw(renderer,[shell],undefined,undefined,stream(renderer,mesh))).toBe(true);
      expect(ref.draw(renderer,[{...shell,key:undefined}],undefined,undefined,stream(renderer,ref))).toBe(true);
      expect(packed(mesh)).toEqual(packed(ref));
    }
    expect(paints).toBe(6);
    expect(mesh.draw(renderer,[shell])).toBe(true);
    expect(paints).toBe(6);
  } finally {mesh.destroy(); ref.destroy();}
});

it('keeps the original settled dust fan and chip when a slot changes material and fade', () => {
  vi.spyOn(Shader,'from').mockImplementation(()=>({destroy(){}} as Shader));
  const {renderer} = device(), mesh = new OverviewMesh(), ref = new OverviewMesh();
  const p:Particle={alive:true,settled:true,x:191.23842,y:78.631,z:0,vx:0,vy:0,vz:0,rot:.28,spin:0,
    life:1.25,maxLife:2,size:.86,kind:'dust'};
  const cmd={key:'particle:15',version:1,offsetY:-25.2001,run(g:Graphics){drawParticleSpeck(g,p)}};
  try {
    for (const kind of ['dust','brick','glass','dust'] as const) {
      p.kind=kind;
      cmd.version++;
      for(let i=0; i<4; i++) {
        p.life-=.003;
        if (i===3) cmd.version++;
        expect(mesh.draw(renderer,[{...cmd,settledSpeck:p}],undefined,undefined,stream(renderer,mesh))).toBe(true);
        expect(ref.draw(renderer,[cmd],undefined,undefined,stream(renderer,ref))).toBe(true);
        expect(packed(mesh)).toEqual(packed(ref));
      }
    }
  } finally {mesh.destroy();ref.destroy();}
});

it('uses prepared upper floors only for intact snapshots with matching weather', () => {
  vi.spyOn(Shader,'from').mockImplementation(()=>({destroy(){}} as Shader));
  const {renderer} = device();
  for (const change of ['ground', 'upper', 'roof', 'snow', 'lights', 'custom', 'replacement', 'burial']) {
    const packer = new OverviewMesh(), mesh = new OverviewMesh();
    const live = {id:7, floors:2, x:10, y:4, coreCollapse:{}, facadeDetails:[], rooftop:[],
      cells:[{floor:0,state:'intact',hp:4,maxHp:4}, {floor:1,state:'intact',hp:4,maxHp:4}],
      roofs:[{state:'intact'}]} as unknown as Building;
    live.placeWall = staticTrim(()=>{});
    const shell = {...live, cells:live.cells.map(c=>({...c})), roofs:live.roofs.map(r=>({...r}))};
    const draw = vi.fn(panel('panel',1).run);
    const fallback = vi.fn(panel('panel',2).run);
    try {
      prepareStoreys(packer,renderer,[live],false,draw);
      expect(draw).toHaveBeenCalledTimes(1);
      shell.cells[0].state = 'gone';
      if(change==='upper') shell.cells[1].hp--;
      if(change==='roof') shell.roofs[0].state='gone';
      if(change==='lights') shell.powerOut=true;
      if(change==='custom') shell.placeWall=()=>{};
      if(change==='replacement') shell.placeWall=staticTrim(()=>{});
      adoptStoreys(mesh,live,shell,change==='snow');
      const c = {key:'core:7:1:0',version:change==='burial'?75:'shell',offsetY:5,run:fallback};
      expect(mesh.draw(renderer,[c],undefined,undefined,stream(renderer,mesh))).toBe(true);
      expect(fallback).toHaveBeenCalledTimes(change==='ground'?0:1);
      expect(packed(mesh)).toHaveLength(9);
    } finally { packer.destroy(); mesh.destroy(); }
  }
});

it('reserves a large burst without switching quiet frames to texture painting', () => {
  vi.spyOn(Shader,'from').mockImplementation(()=>({destroy(){}} as Shader));
  const {renderer,upload} = device(), mesh = new OverviewMesh();
  try {
    const art = [panel('first',1)];
    expect(mesh.draw(renderer,art)).toBe(true);
    const plain = mesh.mesh.geometry;
    expect(primeBurst(mesh,4096,renderer)).toBe(false);
    expect(primeBurst(mesh,16384,renderer)).toBe(true);
    expect(primeBurst(mesh,16384,renderer)).toBe(false);
    expect(mesh.preparePackets(5000,0,0,renderer)).toBeUndefined();
    expect(mesh.draw(renderer,art)).toBe(true);
    expect(mesh.mesh.geometry).toBe(plain);
    expect(upload).not.toHaveBeenCalled();
    const effects = new ParticleStream();
    effects.begin(17000,mesh.preparePackets(17000,17000,0,renderer));
    expect(mesh.draw(renderer,art,undefined,undefined,effects)).toBe(true);
    expect(packed(mesh)).toHaveLength(9);
    expect(mesh.preparePackets(5000,0,0,renderer)).toBeDefined();
  } finally { mesh.destroy(); }
});

it('uses the assigned ID for a reserved command and never reissues a live record', () => {
  const cells = Array.from({length:300},()=>({floor:0,state:'intact'}));
  const town = {buildings:[{coreCollapse:{},cells}], pile:{heightAt:()=>0},
    presentationDebrisId:-7,rubble:[]} as unknown as Town;
  const fx = new ParticlePool(true);
  prepareTown(town,fx,'midday',{} as WebGLRenderer);
  expect(fx.burstReserve).toBe(18000);
  const body = addDebrisBody(town,{x:1,y:2,w:.2,d:.3,layer:'fragment',material:'concrete'});
  const draw = takeDraw(body,undefined)!;
  expect(draw.body).toBe(body);
  expect(takeDraw(body,undefined)).toBeUndefined();
  draw.assign(body,0,1,true,false);
  expect(draw.key).toBeUndefined();
  draw.assign(body,0,1,true,true);
  expect(draw.key).toBe('debris:-7');
});

it('keeps the first landed tint within a fade step, even after sorting and slot reuse', () => {
  vi.spyOn(Shader,'from').mockImplementation(()=>({destroy(){}} as Shader));
  const {renderer} = device(), mesh = new OverviewMesh(), ref = new OverviewMesh();
  const fx = new ParticleStream(), cmp = new ParticleStream();
  const p: Particle = {kind:'brick',alive:true,settled:true,life:.501,maxLife:1,
    x:14.757,y:1.63,z:0,rot:1.1,size:.67,vx:0,vy:0,vz:0,spin:0};
  const other: Particle = {...p,kind:'wood',x:24.33};
  let stamp = 0, shift = -8.2;
  function compare() {
    fx.begin(65536,mesh.preparePackets(65536,3000,0,renderer));
    cmp.begin(65536,ref.preparePackets(65536,3000,0,renderer));
    // One chip on either side of the page boundary. Swap draw order,
    // keep the same depth, and expand each through the original painter.
    landChip(fx,p,1023,0,100,shift);
    landChip(fx,other,1024,0,100,0);
    const a = {key:'particle:1023',version:stamp,offsetY:shift,settledSpeck:p,
      run:(g:Graphics)=>drawParticleSpeck(g,p)};
    const b = {key:'particle:1024',version:0,offsetY:0,settledSpeck:other,
      run:(g:Graphics)=>drawParticleSpeck(g,other)};
    expect(mesh.draw(renderer,[~1,~0],undefined,undefined,fx)).toBe(true);
    expect(ref.draw(renderer,[b,a],undefined,undefined,cmp)).toBe(true);
    expect(packed(mesh)).toEqual(packed(ref));
    expect(fx.count).toBe(2);
  }
  try {
    compare();
    p.life=.49; compare();
    p.life=.47; stamp++; compare();
    shift=-9.381; compare();
    p.kind='glass'; p.x=76; p.size=.4; stamp++; compare();
  } finally {mesh.destroy();ref.destroy();}
});

it('keeps small bursts on the current mesh and switches shader and geometry together on growth', () => {
  vi.spyOn(Shader,'from').mockImplementation(()=>({destroy(){}} as Shader));
  const {renderer,upload} = device(), mesh = new OverviewMesh(), effects = new ParticleStream();
  const p: Particle = {kind:'dust', alive:true, settled:false, life:.46, maxLife:1.2,
    rot:4.25, size:.65, x:476.12342, y:62.52533, z:.715, vx:0, vy:0, vz:0, spin:0};
  const wall = panel('wall',1), ordinary = mesh.mesh.geometry, original = mesh.mesh.shader;
  // The ordinary mesh can leave cleared slots to keep static panels at
  // their existing offsets. Only nonzero color words draw visible faces.
  const visible = () => {
    const geometry = mesh.mesh.geometry;
    const data = new Uint32Array(geometry.getBuffer('aColor').data.buffer);
    let count = 0;
    for (let i = 0; i < geometry.instanceCount; i++) if (data[i*9+8]) count++;
    return count;
  };
  const paint = (capacity: number, live: number) => {
    effects.begin(capacity,mesh.preparePackets(capacity,live,72,renderer));
    effects.append(p,0,1,0);
    effects.append({...p,kind:'glass'},1,2,0);
    expect(mesh.draw(renderer,[~0,wall,~1],undefined,undefined,effects)).toBe(true);
    expect(effects.packets?.poses.clouds).toBe(1);
    expect(mesh.mesh.geometry.instanceCount).toBe(7);
  };
  try {
    paint(580,580);
    const small = mesh.mesh.shader;
    expect(small).not.toBe(original);
    expect(mesh.mesh.geometry).toBe(ordinary);
    expect(upload).not.toHaveBeenCalled();
    expect(mesh.draw(renderer,[wall])).toBe(true);
    expect(visible()).toBe(1);
    expect(mesh.mesh.shader).toBe(original);
    paint(580,580);
    expect(mesh.mesh.shader).toBe(small);
    paint(5000,5000);
    expect(mesh.mesh.geometry).not.toBe(ordinary);
    expect(mesh.mesh.shader).not.toBe(small);
    expect(mesh.mesh.shader).not.toBe(original);
    expect(mesh.draw(renderer,[wall])).toBe(true);
    expect(mesh.mesh.geometry).toBe(ordinary);
    expect(visible()).toBe(1);
  } finally { mesh.destroy(); }
});

it('consumes a prepared cast once and rejects stale terrain, columns, detail and skipped steps', () => {
  const view = defaultDebugView();
  const field = createRelief(-60,-60,120,120,(x,y)=>Math.sin(x*.22)*Math.cos(y*.35));
  for (const change of ['none','grade','field','detail','skip','footprint']) {
    const b = {floors:8,x:1,y:1,w:3,cellSize:2,coreCollapse:{
      definition:{duration:2},phase:'standing',drop:0,
      floors:Array.from({length:8},(_,floor)=>({x:0,y:0,w:3,d:2,floor})),
    }} as unknown as Building;
    onGround(field,()=>prepareCasts([b]));
    const hit = vi.fn(openingCasts.get(b)!);
    openingCasts.set(b,hit);
    const core = b.coreCollapse!;
    core.phase='falling';
    core.drop=coreDrop(b.floors,(change==='skip'?2:1)*SIM_DT/2);
    if (change==='grade') field.revision++;
    if (change==='footprint') b.x += .3;
    const paint = () => onGround(change==='field'?{...field}:field,()=>{
      const hits: unknown[] = [];
      const g = {shadowFaces:{polygon(p:number[],c:number,a:number){
        hits.push([p.slice(),c,a]);
      }}} as unknown as Graphics;
      drawStructureShade(g,b,view,change==='detail',fallingColumns(b,view.maxFloor));
      return hits;
    });
    const opening=paint();
    expect(opening.length).toBeGreaterThan(0);
    expect(hit).toHaveReturnedWith(change==='none');
    expect(openingCasts.has(b)).toBe(false);
    expect(paint()).toEqual(opening);
    expect(hit).toHaveBeenCalledTimes(1);
  }
});
