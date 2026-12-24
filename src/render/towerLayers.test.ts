import { expect, it } from 'vitest';
import type { WallSpan } from './buildingSurfaces';
import { TowerLayers } from './towerLayers';
import type { BuildingVisit, Cmd } from './WorldRenderer';

function tower() {
  const layers = new TowerLayers();
  const frame = { dozer: { x: -20, y: -20, heading: 0 }, visible: 0, occluded: false };
  const box = { x: 0, y: 0, w: 1, d: 1, z0: 0, z1: 3 };
  const state = { visible: true, alpha: 1, builds: 0, suffix: ':t', settled: true };
  const walls = [{ floor: 0, dir: 'south', gx0: 0, gx1: 0, gy0: 0, gy1: 0 }] as WallSpan[];
  const visit = { frame, b: { x: 0, y: 0, id: 1, w: 6, d: 6, cellSize: 1 },
    fadeBox: () => state.alpha, fades: state } as unknown as BuildingVisit;
  function draw(tick: number, key = 'paint', spans = walls) {
    frame.visible = 0;
    frame.occluded = false;
    const cmds: Cmd[] = [];
    layers.draw(tick, key, visit, spans, cmds, () => state.visible, v => {
      state.builds++;
      if (state.visible) cmds.push({ key: 'building:1:wall:south:0:0:0:0:0' + state.suffix,
        depth: 0, cull: box, fixedPose: true, paintAlpha: 1, run() {} });
      const paintAlpha = v.fadeBox('fixture', 5, 5, 1, 1, 0, 2);
      cmds.push({ key: 'building:1:inside:2', depth: 1, paintAlpha, run() {} });
      frame.visible += cmds.length;
    });
    return cmds;
  }
  return { state, frame, walls, draw, layers, visit };
}

it('shares complete opaque storeys for consecutive frames only', () => {
  const { draw, frame, state, walls } = tower();
  const first = draw(1);
  const copy = draw(2);
  expect(copy[0]).toBe(first[0]);
  expect(copy[1]).toBe(first[1]);
  expect(frame.visible).toBe(2);
  expect(state.builds).toBe(1);
  draw(3, 'revision');
  draw(5, 'revision');
  draw(6, 'revision', walls.slice());
  expect(state.builds).toBe(4);
});

it('carries a layer through stationary frames only when its parent was actually drawn', () => {
  const { state, draw, layers, visit } = tower();
  draw(1);
  for (let i = 2; i <= 60; i++) layers.keep(i, visit.b);
  draw(61);
  expect(state.builds).toBe(1);
  layers.keep(63, visit.b);
  draw(64);
  expect(state.builds).toBe(2);
});

it('re-evaluates the current camera and rejects missing walls and active cutaways', () => {
  const { draw, frame, state } = tower();
  draw(1);
  state.visible = false;
  expect(draw(2)).toHaveLength(1);
  state.visible = true;
  expect(draw(3)).toHaveLength(2);
  frame.dozer.x = frame.dozer.y = .4;
  draw(4);
  draw(5);
  expect(state.builds).toBe(5);
});

it('rechecks interior fades even if every wall stays opaque', () => {
  const { draw, frame, state } = tower();
  draw(1);
  frame.dozer.x = frame.dozer.y = 5;
  state.alpha = .14;
  expect(draw(2)[1]!.paintAlpha).toBe(.14);
  state.alpha = .8;
  expect(draw(3)[1]!.paintAlpha).toBe(.8);
  frame.dozer.x = frame.dozer.y = -20;
  state.alpha = 1;
  state.settled = false;
  draw(4);
  state.settled = true;
  draw(5);
  draw(6);
  expect(state.builds).toBe(5);
});
