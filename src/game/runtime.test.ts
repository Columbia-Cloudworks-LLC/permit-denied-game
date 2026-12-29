// @vitest-environment happy-dom
import type { Application } from 'pixi.js';
import { expect, it, vi } from 'vitest';
import { startRuntimeTicker } from './runtime';

it('ticks through held frames and presents again after consent and the atlas', () => {
  const updates: ((tick: { deltaMS: number }) => void)[] = [];
  const app = {
    render: vi.fn(),
    ticker: { remove: vi.fn(), add: (update: typeof updates[number]) => updates.push(update) },
  };
  let held = false;
  const frame = vi.fn(() => held ? false as const : undefined);
  startRuntimeTicker(app as unknown as Application, frame);
  const tick = () => updates.forEach(update => update({ deltaMS: 100 }));
  expect(app.ticker.remove).toHaveBeenCalledWith(app.render, app);
  tick();
  held = true;
  tick();
  tick();
  expect(app.render).toHaveBeenCalledTimes(1);
  held = false;
  const atlas = document.createElement('div');
  atlas.className = 'map-open';
  document.body.append(atlas);
  tick();
  atlas.remove();
  expect(app.render).toHaveBeenCalledTimes(1);
  tick();
  expect(app.render).toHaveBeenCalledTimes(2);
  expect(frame).toHaveBeenCalledTimes(5);
  expect(frame).toHaveBeenLastCalledWith(.05);
});
