import { expect, it } from 'vitest';
import { markerPlacement } from './markerPlacement';

it('points at street level even when the roof is off the opposite edge', () => {
  const edge = markerPlacement(1100, 558, 84, false, 550, 279, 550, 890, -110);
  expect(edge.angle).toBeCloseTo(Math.PI / 2);
  expect(edge.y).toBe(532);
  const near = markerPlacement(1100, 558, 84, false, 550, 279, 750, 380, -400);
  expect(near.angle).toBeNull();
  expect(near.y).toBeGreaterThan(200);
});

it('respects the bearing across a corner instead of clamping each coordinate', () => {
  const mark = markerPlacement(1100, 558, 84, false, 550, 279, 2050, -721, -820);
  expect(mark.angle).toBeCloseTo(Math.atan2(-1000, 1500));
  expect(mark.x).toBeCloseTo(805);
  expect(mark.y).toBeCloseTo(109);
});

it('keeps the visible Beatty pin above the landscape town-view button', () => {
  expect(markerPlacement(844, 390, 135, true, 422, 195, 127, 260, 203))
    .toEqual({x: 127, y: 193, angle: null});
});

it.each([[1100, 558, 84, false], [844, 390, 135, true], [390, 844, 180, true]] as const)(
  'keeps every bearing between the readouts and controls at %i by %i', (w, h, hud, touch) => {
    for (let i = 0; i < 360; i++) {
      const angle = i * Math.PI / 180;
      const x = w / 2 + 2000 * Math.cos(angle), y = h / 2 + 2000 * Math.sin(angle);
      const m = markerPlacement(w, h, hud, touch, w / 2, h / 2, x, y, y - 470);
      expect(m.angle).not.toBeNull();
      expect(m.x).toBeGreaterThanOrEqual(20);
      expect(m.x).toBeLessThanOrEqual(w - 20);
      expect(m.y).toBeGreaterThanOrEqual(hud + 20);
      expect(m.y).toBeLessThanOrEqual(h - (touch ? 135 : 20));
    }
  });

it.each([[320,568,231],[390,844,241],[568,320,103],[1024,768,135]])(
  'keeps the permit pin above the measured ability deck at %i by %i', (width,height,floor) => {
    const pin=markerPlacement(width,height,54,true,width/2,height/2,width/2,height+100,height-10,floor);
    expect(pin.y+19).toBeLessThan(height-floor);
    expect(pin.angle).toBeCloseTo(Math.PI/2);
    const covered=markerPlacement(width,height,54,true,width/2,height/2,width/2,height-floor+26,height-floor+6,floor);
    expect(covered.angle).not.toBeNull();
    expect(covered.y+19).toBeLessThan(height-floor);
  });

it('slides an edge pointer off the cab on a short phone without rotating it', () => {
  const pin = markerPlacement(568,320,54,true,284,120,210,-700,-735,120);
  expect(pin.x).toBeLessThan(225);
  expect(pin.angle).toBeCloseTo(Math.atan2(-831,-74),2);
});
