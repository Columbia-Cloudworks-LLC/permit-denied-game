import { afterEach, expect, it, vi } from 'vitest';
import { createBuildingFromArchetype } from '../structure/building';
import { applyBrokenRoofEdge, neighborRoofBayOpen, openBayMask } from '../structure/roof';
import { RoofJobs } from './roofJobs';
import { prepareFrames } from './roofGeometry';
import { OUTPUT, type FrameBuffer } from './frameBuffer';
import type { FaceGraphics } from './solidFace';

afterEach(() => vi.unstubAllGlobals());

it('tracks falling neighbours without caching their damage state', () => {
  const b = createBuildingFromArchetype('cottage', 'COTTAGE', 0, 0);
  const check = () => {
    for (const r of b.roofs) {
      if (r.bay || r.neighbors) continue;
      const mask = openBayMask(b, r);
      expect(mask).toBe(+neighborRoofBayOpen(b,r,-1) + 2 * +neighborRoofBayOpen(b,r,1));
      expect(applyBrokenRoofEdge(b,r,r.verts,mask)).toEqual(applyBrokenRoofEdge(b,r,r.verts));
    }
  };
  check();
  for (const r of b.roofs) {
    r.state = 'falling';
    check();
    r.state = 'gone';
  }
});

it('never waits for geometry or consumes a late batch from a previous frame', () => {
  let complete!: () => void;
  vi.stubGlobal('crossOriginIsolated', true);
  vi.stubGlobal('Worker', class {
    postMessage({buffer, count}: {buffer: FrameBuffer; count: number}) {
      complete = () => prepareFrames(buffer, count);
    }
    terminate() {}
  });
  const jobs = RoofJobs.create()!;
  const pose = [{x:0,y:0,z:2},{x:2,y:0,z:2},{x:2,y:3,z:1},{x:0,y:3,z:1}];
  const appendFrame = vi.fn(() => true);
  const g = { overviewFaces: { appendFrame } } as unknown as FaceGraphics;
  jobs.begin();
  const first = jobs.queue(pose,false,false,.92,-15)!;
  jobs.dispatch();
  expect(first(g)).toBe(false);
  jobs.begin();
  expect(jobs.queue(pose,false,false,.92,-15)).toBeUndefined();
  complete();
  expect(first(g)).toBe(false);
  jobs.begin();
  const next = jobs.queue(pose,false,false,.92,-15)!;
  jobs.dispatch();
  expect(next(g)).toBe(false);
  complete();
  expect(next(g)).toBe(true);
  expect(appendFrame).toHaveBeenCalledWith(expect.objectContaining({length: OUTPUT}), -15);
  expect(first(g)).toBe(false);
  jobs.destroy();
  expect(next(g)).toBe(false);
});

it('uses local geometry without cross-origin isolation', () => {
  vi.stubGlobal('crossOriginIsolated', false);
  expect(RoofJobs.create()).toBeUndefined();
});
