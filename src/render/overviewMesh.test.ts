import { Bounds, Shader, type Buffer, type WebGLRenderer } from 'pixi.js';
import { afterEach, expect, it, vi } from 'vitest';
import { OverviewMesh } from './overviewMesh';
import { cast } from './shadowGeometry';
import { worldToScreen } from '../world/iso';
import type { CachedDraw } from './drawCache';

afterEach(() => vi.restoreAllMocks());

// Replay just the actual ranges sent to Pixi. Reading the CPU array alone
// would miss stale triangles left on the GPU after a run shrinks.
function fixture(shadow = false) {
  vi.spyOn(Shader, 'from').mockReturnValue({ destroy() {} } as Shader);
  const mesh = new OverviewMesh(shadow);
  const gpu = new Uint32Array(1 << 20);
  const updates: number[] = [];
  const renderer = { context: { webGLVersion: 2 }, buffer: { updateBuffer(buffer: Buffer) {
    const start = buffer._updateOffset / 4;
    const count = buffer._updateSize / 4;
    gpu.set(new Uint32Array(buffer.data.buffer, start * 4, count), start);
    updates.push(count);
  } } } as unknown as WebGLRenderer;
  return {
    mesh, updates, renderer,
    draw(commands: CachedDraw[], bounds?: Bounds) {
      updates.length = 0;
      expect(mesh.draw(renderer, commands, bounds)).toBe(true);
      const end = mesh.mesh.geometry.instanceCount * 9;
      const paint: number[] = [];
      for (let i = 0; i < end; i += 9) {
        if (gpu[i+8]) paint.push(gpu[i+8]);
        else if (gpu[i] || gpu[i+1] || gpu[i+2] || gpu[i+3] || gpu[i+4] ||
          gpu[i+5] || gpu[i+6] || gpu[i+7]) throw new Error('nonempty gap');
      }
      return paint;
    },
  };
}

function art(id: number, count: number, version = 1): CachedDraw {
  return { key: 'piece' + id, version, run(g) {
    const sink = (g as typeof g & {overviewFaces: OverviewMesh}).overviewFaces;
    for (let i=0; i<count; i++) sink.quad(i,1,i+1,1,i,2,id,1);
  } };
}
const ink = (id: number, count: number) => Array<number>(count).fill((0xff000000 | id << 16) >>> 0);

it('leaves identical geometry resident and updates disjoint ranges without changing order', () => {
  const {mesh, draw, updates} = fixture();
  try {
    const a = art(1, 24), b = art(2, 900), c = art(3, 12);
    const full = [...ink(1,24), ...ink(2,900), ...ink(3,12)];
    expect(draw([a,b,c])).toEqual(full);
    expect(draw([a,b,c])).toEqual(full);
    expect(updates).toHaveLength(0);
    expect(draw([art(4,24),b,art(5,12)])).toEqual([...ink(4,24), ...ink(2,900), ...ink(5,12)]);
    expect(updates).toEqual([24*9,12*9]);
    expect(draw([])).toEqual([]);
    expect(mesh.mesh.visible).toBe(false);
    expect(draw([a,b,c])).toEqual(full);
  } finally { mesh.destroy(); }
});

it('keeps every face in order across large bursts, retirements, re-entry and compaction', () => {
  const {mesh, draw} = fixture();
  try {
    const stable = [art(1,670),art(2,16),art(3,300),art(4,900)];
    for (const n of [0,3,22,800,1590,1560,72,2,1,0,0,970,0]) {
      const burst = {...art(6,n),key:undefined,version:undefined};
      const commands = [stable[0],burst,stable[1],stable[2],stable[3]];
      expect(draw(commands)).toEqual([...ink(1,670), ...ink(6,n), ...ink(2,16), ...ink(3,300), ...ink(4,900)]);
    }
    expect(draw([stable[3],stable[0],art(2,6,2)])).toEqual([...ink(4,900),...ink(1,670),...ink(2,6)]);
    expect(draw(stable)).toEqual([...ink(1,670),...ink(2,16),...ink(3,300),...ink(4,900)]);
  } finally { mesh.destroy(); }
});

it('keeps direct-light bounds exact when a caster moves, empties or leaves', () => {
  const {mesh, draw, updates} = fixture(true);
  const bounds = new Bounds();
  try {
    const points = [{x:10,y:1},{x:12,y:2},{x:10,y:3}];
    const a: CachedDraw = {key:'a',version:1,retain:true,run:g=>cast(g,points,.62)};
    const empty: CachedDraw = {key:'b',version:1,run(){}};
    const projected = points.map(p=>worldToScreen(p.x,p.y,0));
    const minX = Math.min(...projected.map(p=>p.x));
    expect(draw([a,empty],bounds)).toHaveLength(1);
    expect(bounds.minX).toBe(0);
    draw([a,empty],bounds);
    expect(updates).toHaveLength(0);
    draw([a],bounds);
    expect(bounds.minX).toBe(minX);
    draw([{...a,offsetX:17}],bounds);
    expect(bounds.minX).toBe(minX+17);
    expect(draw([{...empty,key:'a',version:2}],bounds)).toEqual([]);
    expect(bounds.maxX).toBe(0);
  } finally { mesh.destroy(); }
});

it('uses a complete stream at offset zero on WebGL 1', () => {
  const {mesh, updates, renderer} = fixture();
  try {
    renderer.context.webGLVersion = 1;
    mesh.draw(renderer,[art(1,5),art(2,4)]);
    mesh.draw(renderer,[art(1,5),art(3,3)]);
    expect(updates).toHaveLength(0);
    const data = mesh.mesh.geometry.getBuffer('aAB').data;
    expect(data.length).toBe(8 * 9);
    expect(Array.from(new Uint32Array(data.buffer,0,data.length)).filter((_,i)=>i%9===8))
      .toEqual([...ink(1,5), ...ink(3,3)]);
  } finally { mesh.destroy(); }
});

it('reuses immutable commands only while their ranges and identities match', () => {
  const {mesh, draw, updates} = fixture();
  try {
    const wall = { ...art(3, 32), immutable: true, retain: true, depth: 7 };
    const roof = { ...art(5, 600), immutable: true, retain: true, depth: 1 };
    const first = draw([roof,wall]);
    expect(draw([roof,wall])).toEqual(first);
    expect(updates).toHaveLength(0);
    expect(draw([wall,roof])).toEqual([...ink(3,32), ...ink(5,600)]);
    const damaged = { ...wall, ...art(8,12,2), key: wall.key, depth: 1 };
    expect(draw([damaged,roof])).toEqual([...ink(8,12), ...ink(5,600)]);
    expect(draw([wall,roof])).toEqual([...ink(3,32), ...ink(5,600)]);
    // A new command with the same key may have a new pose or opacity.
    const moving = {...wall, immutable:false, offsetX:0, alpha:1};
    draw([moving,roof]);
    moving.offsetX = 31;
    moving.alpha = .5;
    expect(draw([moving,roof])[0] >>> 24).toBe(127);
    expect(mesh.rebuilt).toBe(1);
    expect(draw([wall,roof])).toEqual([...ink(3,32), ...ink(5,600)]);
  } finally { mesh.destroy(); }
});

it('preserves both triangle windings and filters degenerate screen projections', () => {
  const {mesh, draw} = fixture();
  try {
    const polygon: CachedDraw = { run(g) {
      const sink = (g as typeof g & {overviewFaces: OverviewMesh}).overviewFaces;
      sink.polygon([1,2,3,2,3,4],1,1);
      sink.polygon([3,4,3,2,1,2],2,1);
      sink.polygon([1,1,2,2,3,3],4,1);
    } };
    expect(draw([polygon])).toEqual([...ink(1,1),...ink(2,1)]);
    const data = mesh.mesh.geometry.getBuffer('aAB').data;
    expect(Array.from(data.slice(0,8))).toEqual([3,2,3,4,1,2,1,2]);
    expect(Array.from(data.slice(9,17))).toEqual([3,2,3,4,1,2,1,2]);
  } finally { mesh.destroy(); }
});
