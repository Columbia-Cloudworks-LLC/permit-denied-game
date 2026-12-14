// @vitest-environment happy-dom
import { beforeEach, expect, it, vi } from 'vitest';
import { PanZoom } from './atlasPanZoom';

let viewport: HTMLElement;
let svg: SVGSVGElement;
let target: SVGPathElement;

const pointer = (type: string, x: number, y: number, id = 1) =>
  new PointerEvent(type, { bubbles: true, cancelable: true, clientX: x, clientY: y, pointerId: id, pointerType: 'mouse', button: 0 });

beforeEach(() => {
  document.body.innerHTML = '<div class="atlas-viewport"><svg viewBox="0 0 1000 500"><path d="M0 0h10v10z"/></svg><div class="atlas-zoom"><button data-zoom="in"></button><button data-zoom="out"></button><button data-zoom="reset"></button></div></div>';
  viewport = document.querySelector('.atlas-viewport')!;
  svg = viewport.querySelector('svg')!;
  target = svg.querySelector('path')!;
  // A 1000 × 500 px box: one SVG unit per pixel at zoom 1.
  vi.spyOn(svg, 'getBoundingClientRect').mockReturnValue({ left: 0, top: 0, width: 1000, height: 500, right: 1000, bottom: 500, x: 0, y: 0, toJSON() {} } as DOMRect);
});

it('zooms toward a point and clamps between the whole map and the maximum zoom', () => {
  const pz = new PanZoom(viewport, svg, { x: 0, y: 0, w: 1000, h: 500 }, undefined, 8);
  pz.zoomBy(2, 250, 125);
  expect(pz.view).toEqual({ x: 125, y: 62.5, w: 500, h: 250 });
  expect(svg.getAttribute('viewBox')).toBe('125 62.5 500 250');
  expect(viewport.dataset.zoomed).toBe('true');
  pz.zoomBy(1000);
  expect(pz.view.w).toBe(125);
  pz.zoomBy(0.001);
  expect(pz.view).toEqual({ x: 0, y: 0, w: 1000, h: 500 });
});

it('steps and resets from the corner buttons', () => {
  const pz = new PanZoom(viewport, svg, { x: 0, y: 0, w: 1000, h: 500 });
  viewport.querySelector<HTMLButtonElement>('[data-zoom="in"]')!.click();
  expect(pz.zoom).toBeCloseTo(1.6);
  viewport.querySelector<HTMLButtonElement>('[data-zoom="reset"]')!.click();
  expect(pz.zoom).toBe(1);
});

it('treats a press that moves under 5px as a click, and a longer drag as a pan that swallows its click', () => {
  const pz = new PanZoom(viewport, svg, { x: 0, y: 0, w: 1000, h: 500 });
  pz.zoomBy(4);
  const clicks = vi.fn();
  document.body.addEventListener('click', clicks);

  target.dispatchEvent(pointer('pointerdown', 100, 100));
  target.dispatchEvent(pointer('pointermove', 103, 101));
  target.dispatchEvent(pointer('pointerup', 103, 101));
  const before = { ...pz.view };
  target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  expect(clicks).toHaveBeenCalledOnce();
  expect(pz.view).toEqual(before);

  target.dispatchEvent(pointer('pointerdown', 100, 100));
  target.dispatchEvent(pointer('pointermove', 140, 120));
  target.dispatchEvent(pointer('pointerup', 140, 120));
  expect(pz.view.x).toBeLessThan(before.x);
  target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  expect(clicks).toHaveBeenCalledOnce();
  // Only the one click after the pan is swallowed.
  target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  expect(clicks).toHaveBeenCalledTimes(2);
});

it('swallows a tap from either finger while ending a pinch', () => {
  const pz = new PanZoom(viewport, svg, { x: 0, y: 0, w: 1000, h: 500 });
  const clicks = vi.fn();
  target.addEventListener('click', clicks);
  target.dispatchEvent(pointer('pointerdown', 100, 100));
  target.dispatchEvent(pointer('pointerdown', 150, 100, 2));
  for (const id of [1, 2]) {
    target.dispatchEvent(pointer('pointerup', 100, 100, id));
    target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  }
  expect(clicks).not.toHaveBeenCalled();
  target.dispatchEvent(pointer('pointerdown', 100, 100));
  target.dispatchEvent(pointer('pointerup', 100, 100));
  target.dispatchEvent(new MouseEvent('click', { bubbles: true }));
  expect(clicks).toHaveBeenCalledOnce();
  pz.destroy();
});

it('keeps panning when a touch hands its implicit capture from a map path to the viewport', () => {
  const pz = new PanZoom(viewport, svg, { x: 0, y: 0, w: 1000, h: 500 });
  pz.zoomBy(4);
  const start = pz.view.x;
  target.dispatchEvent(pointer('pointerdown', 100, 100));
  target.dispatchEvent(pointer('pointermove', 120, 100));
  // Chromium fires this from the path, bubbling, while the finger is still down.
  target.dispatchEvent(new PointerEvent('lostpointercapture', { bubbles: true, pointerId: 1 }));
  target.dispatchEvent(pointer('pointermove', 220, 100));
  target.dispatchEvent(pointer('pointerup', 220, 100));
  expect(start - pz.view.x).toBeCloseTo(120 / 4, 6);
  // The viewport's own capture loss still ends a drag.
  viewport.dispatchEvent(pointer('pointerdown', 100, 100));
  viewport.dispatchEvent(pointer('pointermove', 140, 100));
  viewport.dispatchEvent(new PointerEvent('lostpointercapture', { bubbles: true, pointerId: 1 }));
  const after = pz.view.x;
  viewport.dispatchEvent(pointer('pointermove', 240, 100));
  expect(pz.view.x).toBe(after);
});

it('zooms in on wheel toward the cursor', () => {
  const pz = new PanZoom(viewport, svg, { x: 0, y: 0, w: 1000, h: 500 });
  const wheel = new WheelEvent('wheel', { deltaY: -200, bubbles: true, cancelable: true });
  Object.defineProperties(wheel, { clientX: { value: 800 }, clientY: { value: 400 } });
  viewport.dispatchEvent(wheel);
  expect(wheel.defaultPrevented).toBe(true);
  expect(pz.zoom).toBeGreaterThan(1);
  // The point under the cursor stays put.
  const s = 1000 / pz.view.w;
  expect(pz.view.x + 800 / s).toBeCloseTo(800, 6);
});

it('pinches with two pointers', () => {
  const pz = new PanZoom(viewport, svg, { x: 0, y: 0, w: 1000, h: 500 });
  viewport.dispatchEvent(pointer('pointerdown', 400, 250, 1));
  viewport.dispatchEvent(pointer('pointerdown', 600, 250, 2));
  viewport.dispatchEvent(pointer('pointermove', 700, 250, 2));
  expect(pz.zoom).toBeCloseTo(1.5, 1);
});

it('tracks the point below the old pinch midpoint as the fingers move', () => {
  const pz = new PanZoom(viewport, svg, { x: 0, y: 0, w: 1000, h: 500 });
  viewport.dispatchEvent(pointer('pointerdown', 400, 250, 1));
  viewport.dispatchEvent(pointer('pointerdown', 600, 250, 2));
  viewport.dispatchEvent(pointer('pointermove', 700, 250, 2));
  expect(pz.view.x + 550 / pz.zoom).toBeCloseTo(500, 6);
  pz.destroy();
});

it('coalesces wheel bursts and cancels a pending preview on reset', () => {
  const schedule = vi.spyOn(window, 'requestAnimationFrame');
  const pz = new PanZoom(viewport, svg, { x: 0, y: 0, w: 1000, h: 500 });
  for (let i = 0; i < 5; i++) viewport.dispatchEvent(new WheelEvent('wheel', { deltaY: -20, bubbles: true }));
  expect(schedule).toHaveBeenCalledOnce();
  expect(pz.zoom).toBeCloseTo(Math.exp(0.15));
  pz.reset();
  expect(svg.style.transform).toBe('');
  expect(pz.zoom).toBe(1);
  pz.destroy();
  schedule.mockRestore();
});

it('keeps overlays in lockstep and refreshes a stretched preview before settling', () => {
  const pz = new PanZoom(viewport, svg, { x: 0, y: 0, w: 1000, h: 500 });
  const paint = vi.fn();
  pz.decorations = paint;
  const frame = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(123);
  try {
    pz.zoomBy(1.5, 500, 250, true);
    frame.mock.calls[0]![0](0);
    expect(paint).toHaveBeenLastCalledWith(pz.view, expect.stringContaining('scale(1.5)'));
    pz.zoomBy(2, 500, 250, true);
    frame.mock.calls[1]![0](16);
    expect(paint).toHaveBeenLastCalledWith(pz.view, '');
    expect(svg.style.transform).toBe('');
    expect(Number(svg.getAttribute('viewBox')!.split(' ')[2])).toBeCloseTo(1000 / 3);
    expect(pz.view.x + pz.view.w / 2).toBeCloseTo(500);
  } finally {
    frame.mockRestore();
    pz.destroy();
  }
});

it('leaves an already fitted plate alone on outward wheel input and edge pans', () => {
  const pz = new PanZoom(viewport, svg, { x: 0, y: 0, w: 1000, h: 500 });
  pz.panBy(40, 55);
  pz.zoomBy(0.5, 500, 250, true);
  expect(svg.style.willChange).toBe('');
  pz.destroy();
});

it.each([[1000,500],[1440,500],[1000,900]])('keeps the cursor still across preview and settle on %i × %i', (width, height) => {
  vi.mocked(svg.getBoundingClientRect).mockReturnValue({ x:0, y:0, left:0, top:0, right:width, bottom:height, width, height, toJSON() {} });
  const pz = new PanZoom(viewport, svg, { x: 0, y: 0, w: 1000, h: 500 });
  const frame = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(123);
  try {
    const left = (width - 1000) / 2, top = (height - 500) / 2;
    const clientX = left + 615, clientY = top + 155;
    pz.zoomBy(2, 615, 155, true);
    frame.mock.calls[0]![0](0);
    const [, dx, dy] = /translate3d\(([-.\d]+)px, ([-.\d]+)px,/.exec(svg.style.transform)!;
    expect(clientX * 2 + Number(dx)).toBeCloseTo(clientX);
    expect(clientY * 2 + Number(dy)).toBeCloseTo(clientY);
    window.dispatchEvent(new Event('resize'));
    expect(svg.style.transform).toBe('');
    expect(left + (615 - pz.view.x) * pz.zoom).toBeCloseTo(clientX);
    expect(top + (155 - pz.view.y) * pz.zoom).toBeCloseTo(clientY);
  } finally {
    frame.mockRestore();
    pz.destroy();
  }
});

it('moves only the continental plate until settlement and keeps ink pinned to the viewport', () => {
  const plate = document.createElement('div');
  plate.className = 'atlas-plate';
  svg.before(plate);
  plate.append(svg);
  svg.classList.add('atlas-map');
  const ink = document.createElementNS('http://www.w3.org/2000/svg', 'svg');
  ink.classList.add('atlas-ink');
  plate.after(ink);
  vi.spyOn(viewport, 'getBoundingClientRect').mockReturnValue(svg.getBoundingClientRect());
  const frame = vi.spyOn(window, 'requestAnimationFrame').mockReturnValue(42);
  vi.useFakeTimers({ toFake: ['setTimeout', 'clearTimeout'] });
  const pz = new PanZoom(viewport, svg, { x: 0, y: 0, w: 1000, h: 500 });
  try {
    pz.zoomBy(2, 300, 200, true);
    frame.mock.calls[0]![0](0);
    expect(plate.style.transform).toBe('translate3d(-300px, -200px, 0) scale(2)');
    expect(svg.style.transform).toBe('');
    expect(svg.getAttribute('viewBox')).toBe('0 0 1000 500');
    expect(ink.getAttribute('viewBox')).toBe('150 100 500 250');
    vi.advanceTimersByTime(125);
    expect(plate.style.transform).toBe('');
    expect(plate.style.willChange).toBe('');
    expect(svg.getAttribute('viewBox')).toBe(ink.getAttribute('viewBox'));
  } finally {
    pz.destroy();
    vi.useRealTimers();
    frame.mockRestore();
  }
});
