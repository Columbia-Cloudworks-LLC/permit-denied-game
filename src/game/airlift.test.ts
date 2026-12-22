// @vitest-environment happy-dom
import { Graphics, type Application } from 'pixi.js';
import { afterEach, expect, it, vi } from 'vitest';
import type { AudioBus } from '../audio/synth';
import type { WorldRenderer } from '../render/WorldRenderer';
import { createDozer } from '../vehicle/dozer';
import type { Town } from '../world/town';
import { Airlift, DROP_SECONDS } from './airlift';
import { cameraFocus } from './camera';

afterEach(() => vi.restoreAllMocks());

/** Simulate the CSS inset without forcing layout in happy-dom. */
function scene(inset: number) {
  const viewport = document.createElement('div');
  const canvas = document.createElement('canvas');
  viewport.append(canvas);
  const hud = document.createElement('div');
  hud.innerHTML = '<div class="instrument-deck"></div>';
  Object.defineProperty(hud.firstElementChild!, 'offsetHeight', { value: inset });
  const renderer = { width: 1280, height: 800 - inset };
  const app = {
    canvas,
    renderer,
    resize: () => {
      renderer.height = viewport.classList.contains('wide-shot') ? 800 : 800 - inset;
    },
  } as unknown as Application;
  const layout = vi.fn();
  const world = { zoom: 0.67, cashPopups: { clear: vi.fn() }, layout, draw: vi.fn() } as unknown as WorldRenderer;
  const audio = { noiseBurst: vi.fn(), blip: vi.fn(), impact: vi.fn(), clatter: vi.fn() } as unknown as AudioBus;
  const dozer = createDozer(22, 17, 0);
  dozer.elev = 2;
  const flight = new Airlift({ network: {} } as Town, dozer, () => 0);
  const zoom = 1.15;
  flight.playing('play', 0);
  function tick(dt: number, skip = false) {
    flight.frame(dt, skip, app, hud, world, audio, zoom);
    return layout.mock.lastCall![1] as number;
  }
  return { flight, tick, hud, viewport, renderer, world, audio, zoom, dozer };
}

it('moves the aircraft shadow through the landing site before showing the dozer', () => {
  const { flight, tick, audio } = scene(122);
  const g = new Graphics();
  const poly = vi.spyOn(g, 'poly');
  const shadowX = () => {
    flight.paint(g);
    const points = poly.mock.lastCall![0] as number[];
    expect(points.length).toBeGreaterThan(100);
    return points[0];
  };
  tick(0.52);
  const first = shadowX();
  tick(0.22);
  expect(shadowX()).toBeGreaterThan(first);
  expect(poly).toHaveBeenCalledTimes(2);
  expect(audio.impact).not.toHaveBeenCalled();
  tick(2.2);
  expect(audio.impact).toHaveBeenCalledOnce();
  g.destroy();
});

it.each([0, 108, 122, 126])('hands off the same camera and HUD at a %i px inset', (inset) => {
  const { tick, hud, viewport, renderer, world, zoom, dozer } = scene(inset);
  const mid = tick(DROP_SECONDS - 0.52);
  const opacity = Number(hud.style.getPropertyValue('--arrival'));
  expect(opacity).toBeCloseTo(0.5);
  expect(mid).toBeCloseTo(800 - inset * opacity);
  expect(renderer.height).toBe(800);
  const before = tick(0.519) / 2 - world.camY;
  const after = tick(0.002) / 2 - world.camY;
  expect(Math.abs(after - before)).toBeLessThan(0.01);
  const focus = cameraFocus(dozer.x, dozer.y, dozer.elev! + 0.4, zoom);
  expect(world.camY).toBeCloseTo(focus.y);
  expect(world.zoom).toBe(zoom);
  expect(renderer.height).toBe(800 - inset);
  expect(viewport.classList.contains('wide-shot')).toBe(false);
  expect(hud.style.getPropertyValue('--arrival')).toBe('');
  expect(hud.querySelector('.airlift')).toBeNull();
});

it('keeps the normal viewport and camera throughout reduced motion', () => {
  vi.spyOn(window, 'matchMedia').mockReturnValue({ matches: true } as MediaQueryList);
  const { tick, world, flight } = scene(122);
  expect(tick(0.1)).toBe(678);
  const focus = [world.camX, world.camY, world.zoom];
  expect(flight.carrying).toBe(false);
  expect(tick(0.8)).toBe(678);
  expect([world.camX, world.camY, world.zoom]).toEqual(focus);
  expect(flight.active).toBe(false);
});

it('skips the flight and releases the whole HUD immediately', () => {
  const { tick, hud, flight, audio } = scene(122);
  tick(0.15);
  expect(tick(0, true)).toBe(678);
  expect(flight.active).toBe(false);
  expect(flight.hudProgress).toBe(1);
  expect(hud.querySelector('.airlift')).toBeNull();
  expect(audio.impact).not.toHaveBeenCalled();
});

it.each([false, true])('keeps the celebration ruins and driver through pickup (skip %s)', skip => {
  const { flight, tick, world, dozer } = scene(122);
  tick(DROP_SECONDS, true);
  const ruins = { buildings: [{ fullyDown: true }], rubble: [{}] } as Town;
  const driver = { ...dozer, x: dozer.x + 3 };
  const next = vi.fn();
  expect(flight.recover(driver, next, ruins)).toBe(true);
  tick(0.12, skip);
  if (!skip) tick(4);
  const last = vi.mocked(world.draw).mock.lastCall!;
  expect(last[0]).toBe(ruins);
  expect(last[1]).toBe(driver);
  expect(next).toHaveBeenCalledOnce();
});
