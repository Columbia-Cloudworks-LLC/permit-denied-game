import { Bounds, Shader, type Buffer, type WebGLRenderer } from 'pixi.js';
import { afterEach, expect, it, vi } from 'vitest';
import { createVehicle } from '../vehicle/runtime';
import { prepareRoadArt } from './roadAhead';
import { createTraffic, trafficConfigFor } from '../vehicle/traffic';
import { campaignLevelById } from '../game/campaign';
import { createDozer } from '../vehicle/dozer';
import { createTown } from '../world/town';
import { daylight, setSunlight } from './lighting';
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
  const renderer = { gl: {}, context: { webGLVersion: 2 }, buffer: { updateBuffer(buffer: Buffer) {
    const start = buffer._updateOffset / 4;
    const count = buffer._updateSize / 4;
    gpu.set(new Uint32Array(buffer.data.buffer, start * 4, count), start);
    updates.push(count);
  } } } as unknown as WebGLRenderer;
  return {
    mesh, updates, renderer, gpu,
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

it('adopts only a prepared moving pose with exactly the same transform and version', () => {
  const { mesh, draw, renderer } = fixture();
  const builder = new OverviewMesh();
  const vehicle = createVehicle('car', 4, 6);
  const command: CachedDraw = { ...art(9, 3), version: 'pose', vehicle, offsetX: 15, offsetY: 3 };
  try {
    builder.prepareCar(renderer, vehicle, 'pose', 15, 3, false, art(2, 4).run);
    expect(draw([{ ...command, offsetY: 3.001 }])).toEqual(ink(9, 3));
    expect(draw([{ ...command, version: 'steering' }])).toEqual(ink(9, 3));
    expect(draw([command])).toEqual(ink(2, 4));
    expect(draw([command])).toEqual(ink(2, 4));
    expect(draw([{ ...command, version: 'damaged' }])).toEqual(ink(9, 3));
  } finally {
    builder.destroy();
    mesh.destroy();
  }
});

it('discards opening traffic art as soon as the sunlight changes', () => {
  const { mesh, draw, renderer } = fixture();
  const builder = new OverviewMesh(), vehicle = createVehicle('car', 4, 6);
  const sun = daylight();
  const command = { ...art(1, 3), version: 'parked', vehicle };
  try {
    builder.prepareCar(renderer, vehicle, 'parked', 0, 0, false, art(2, 4).run);
    setSunlight({ ...sun, key: sun.key + ':dusk' });
    expect(draw([command])).toEqual(ink(1, 3));
    setSunlight(sun);
    expect(draw([{ ...command, key: 'another' }])).toEqual(ink(1, 3));
  } finally {
    setSunlight(sun);
    builder.destroy();
    mesh.destroy();
  }
});

it('keeps approach work out of the live buffer and rejects changed interiors', () => {
  const { mesh, draw } = fixture();
  const inside = { ...art(1, 4), key: 'building:1:inside:0', retain: true };
  const wall = { ...art(5, 8), key: 'building:1:wall:2', retain: true };
  try {
    mesh.stage([inside, wall], -8);
    expect(draw([art(3, 5)])).toEqual(ink(3, 5));
    expect(draw([
      { ...inside, offsetY: -8, run: () => { throw Error('static interior repainted'); } },
      { ...wall, offsetY: -8, version: 2, run: art(4, 2).run },
    ])).toEqual([...ink(1, 4), ...ink(4, 2)]);
    expect(draw([{ ...inside, offsetY: -9, run: art(6, 5).run }])).toEqual(ink(6, 5));
  } finally { mesh.destroy(); }
});

it('prepares lane geometry without changing real controls, paths, IDs, sunlight or traffic', () => {
  const { renderer, mesh } = fixture();
  const town = createTown({ seed: 7, district: 'd30', campaign: campaignLevelById('township') });
  town.traffic = createTraffic(town, trafficConfigFor(town));
  const driver = createDozer(town.spawnX, town.spawnY, town.spawnHeading);
  const snapshot = () => structuredClone([driver, town.vehicles, town.traffic!.stats, town.traffic!.rng,
    town.traffic!.junctions, town.traffic!.queues, town.traffic!.cuts]);
  const before = snapshot(), sun = daylight(), marker = createVehicle('car', 0, 0);
  try {
    expect(town.traffic!.stats.seeded).toBeGreaterThan(0);
    const prepared = vi.spyOn(OverviewMesh.prototype, 'prepareCar');
    const warning = vi.spyOn(console, 'warn');
    prepareRoadArt(town, driver, 'golden-hour', renderer);
    expect(prepared).toHaveBeenCalled();
    expect(warning).not.toHaveBeenCalledWith('Starting town without prepared traffic art', expect.anything());
    expect(snapshot()).toEqual(before);
    expect(daylight()).toBe(sun);
    expect(createVehicle('car', 0, 0).id).toBe(marker.id + 1);
  } finally { mesh.destroy(); }
});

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

it('moves only the live prefix of a shrinking and regrowing patch', () => {
  const {mesh, draw} = fixture();
  try {
    const a = art(1,12), b = art(2,10);
    draw([a,b]);
    let v = 0;
    for (const n of [15,14,12,0,172,128,137,110,0,42]) {
      const batch = art(3,n,++v);
      expect(draw([a,batch,b])).toEqual([...ink(1,12), ...ink(3,n), ...ink(2,10)]);
      expect(draw([b,a,batch])).toEqual([...ink(2,10), ...ink(1,12), ...ink(3,n)]);
    }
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

it('streams odd dust contours, drops and round strokes in order with the correct offsets', () => {
  const { mesh, draw } = fixture();
  try {
    const command: CachedDraw = { offsetX: 30, offsetY: -5, run(g) {
      const pen = (g as typeof g & {overviewFaces: OverviewMesh}).overviewFaces;
      pen.radial([1,0,0,1,-1,0,-1,-1,1,-1],0,0,1,1);
      pen.ellipse(0,0,1,2,2,1);
      pen.segment(2,3,2,3,4,3,1,true);
      pen.segment(0,0,1,0,2,4,1,true);
    } };
    expect(draw([command])).toEqual([...ink(1,3),...ink(2,8),...ink(4,17)]);
    const data = mesh.mesh.geometry.getBuffer('aAB').data;
    expect(Array.from(data.slice(0,8))).toEqual([31,-5,30,-4,30,-5,29,-5]);
    expect(Array.from(data.slice(18,26))).toEqual([31,-6,31,-5,30,-5,31,-5]);
    expect(draw([])).toEqual([]);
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

it('changes only the opacity of retained tower pieces without compounding byte rounding', () => {
  const {mesh, draw, updates} = fixture();
  const paint = vi.fn((g: Parameters<CachedDraw['run']>[0]) => {
    const faces = (g as typeof g & { overviewFaces: OverviewMesh }).overviewFaces;
    for (const a of [1, .57, .57, .914, .1]) faces.quad(0,0,1,0,0,1,0x663399,a);
  });
  const front = { key: 'tower', version: 1, retain: true, fadeable: true, run: paint, offsetY: 12 };
  const inkAt = (alpha: number) => [1, .57, .57, .914, .1].map(a =>
    (((a * alpha * 255) << 24) | 0x993366) >>> 0);
  try {
    expect(draw([front])).toEqual(inkAt(1));
    for (const [i, alpha] of [.983, .67, .333, .21, .085, .2, .92, 1].entries()) {
      const lead = i % 2 === 0 ? 20 : 8;
      expect(draw([art(1,lead,i), {...front, alpha}])).toEqual([...ink(1,lead), ...inkAt(alpha)]);
    }
    expect(paint).toHaveBeenCalledTimes(1);
    expect(draw([front])).toEqual(inkAt(1));
    expect(draw([front])).toEqual(inkAt(1));
    expect(updates).toHaveLength(0);
    expect(draw([{...front, version: 2, alpha: .6}])).toEqual(inkAt(.6));
    expect(draw([{...front, version: 2, offsetY: 19, alpha: .5}])).toEqual(inkAt(.5));
    expect(paint).toHaveBeenCalledTimes(3);
  } finally { mesh.destroy(); }
});

it('walks immutable city runs across traffic insertions and parent fades without losing a face', () => {
  const {mesh, renderer, draw, updates} = fixture();
  const city = Array.from({ length: 400 }, (_, i) => ({
    ...art(1 + (i % 200), 1), key: 'city/' + i, chunk: 'b' + (i >> 5),
    immutable: true, retain: true, fadeable: true,
  }));
  try {
    const full = draw(city);
    for (let i = 0; i < 61; i++) {
      expect(draw(city)).toEqual(full);
      expect(updates).toEqual([]);
    }
    const withCar = [...city.slice(0, 27), art(250, 6), ...city.slice(27)];
    expect(draw(withCar)).toEqual([...full.slice(0,27), ...ink(250,6), ...full.slice(27)]);
    expect(mesh.draw(renderer, withCar, undefined, new Map([['b5', .25]]))).toBe(true);
    expect(mesh.rebuilt).toBe(0);
    expect(updates.length).toBeGreaterThan(0);
    expect(draw(city.slice(0, 330))).toEqual(full.slice(0,330));
    expect(draw(city)).toEqual(full);
  } finally { mesh.destroy(); }
});

it('keeps newly revealed floors, crossing vehicles and shrinking traffic in exact GPU order', () => {
  const { mesh, draw, updates } = fixture();
  const city = Array.from({length: 400}, (_, i) => ({
    ...art(1 + i % 180, 8), key: 'city-' + i, immutable: true, retain: true,
  }));
  const inside = Array.from({length: 60}, (_, i) => ({
    ...art(190 + i % 20, 20), key: 'inside-' + i, immutable: true, retain: true,
  }));
  try {
    const block = draw(city);
    const room = inside.flatMap((_, i) => ink(190 + i % 20, 20));
    for (let tick = 0; tick < 35; tick++) {
      const at = 30 + (tick * 37) % 300;
      const size = tick % 3 === 0 ? 210 : 25;
      const floors = tick % 9 < 6;
      const car = { ...art(240, size, tick), mobile: true, depth: at };
      const cmds = [...city.slice(0, 26), ...(floors ? inside : []),
        ...city.slice(26, at), car, ...city.slice(at)];
      const expected = [...block.slice(0, 208), ...(floors ? room : []),
        ...block.slice(208, at * 8), ...ink(240, size), ...block.slice(at * 8)];
      expect(draw(cmds)).toEqual(expected);
      // Retiring a floor can cross the 25% compaction threshold. Check
      // the repack itself, then require a clean stationary frame.
      expect(draw(cmds)).toEqual(expected);
      expect(draw(cmds)).toEqual(expected);
      expect(updates).toEqual([]);
    }
    expect(draw(city)).toEqual(block);
  } finally { mesh.destroy(); }
});

it('recovers page space as a car crosses the same blocks repeatedly', () => {
  const {mesh, draw, updates} = fixture();
  // Keep this fixture below the initial VBO size. The mock observes
  // subrange uploads, while a buffer resize uses Pixi's full upload.
  const city = Array.from({length: 360}, (_, i) => ({
    ...art(1 + i % 200, 16), key: 'block/' + i, immutable: true, retain: true,
  }));
  try {
    const clear = draw(city);
    expect(clear).toHaveLength(city.length * 16);
    for (let i = 0; i < 32; i++) {
      const at = 10 + i % 5;
      const car = { ...art(240, 195 + i % 4, i), mobile: true, depth: i };
      const pixels = draw([...city.slice(0, at), car, ...city.slice(at)]);
      expect(pixels).toEqual([...clear.slice(0, at*16), ...ink(240, 195+i%4), ...clear.slice(at*16)]);
      expect(updates.reduce((a,b) => a+b, 0)).toBeLessThan(9 * clear.length / 2);
      expect(draw(city)).toEqual(clear);
    }
  } finally { mesh.destroy(); }
});

it('translates retained floor faces at full precision and repaints the buried edge', () => {
  const retained = fixture(), fresh = fixture();
  const shell = {
    ...art(33, 1), version: 'shell', key: 'core:17:2:0', offsetY: .01,
    run(g: Parameters<CachedDraw['run']>[0]) {
      const sink = (g as typeof g & {overviewFaces: OverviewMesh}).overviewFaces;
      sink.quad(12.39,1528.95473,14.39,1528.95473,12.39,1531.12345,33,.88);
      sink.polygon([1.1,421.364,12.34,419.662,13.94,434.204],11,.96);
    },
  };
  for (const offsetY of [.01, 10.00192, 19.243, 0, 5.111, 5.111]) {
    retained.draw([{...shell, offsetY}]);
    fresh.draw([{...shell, key: undefined, offsetY}]);
    expect(retained.gpu.slice(0,18)).toEqual(fresh.gpu.slice(0,18));
    expect(retained.mesh.rebuilt).toBe(offsetY === .01 ? 1 : 0);
  }
  retained.draw([{...shell, version: 2}]);
  expect(retained.mesh.rebuilt).toBe(1);
});

it('keeps terrain elevation in the cached fragment paint until its original pose stamp changes', () => {
  const {draw,mesh,gpu}=fixture();
  const fragment={...art(12,1),paintY:3.125};
  try {
    draw([fragment]);
    expect(new Float32Array(gpu.buffer)[1]).toBe(4.125);
    const shifted={...fragment,paintY:3.1875};
    draw([shifted]);
    expect(new Float32Array(gpu.buffer)[1]).toBe(4.125);
    draw([{...shifted,version:2}]);
    expect(new Float32Array(gpu.buffer)[1]).toBe(4.1875);
  } finally {mesh.destroy();}
});
