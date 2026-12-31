import { describe, expect, it } from 'vitest';
import type { Graphics } from 'pixi.js';
import type { Dozer } from '../vehicle/dozer';
import { worldToScreen } from '../world/iso';
import { clearance, flightTrack, type Aircraft } from './airRoute';
import { combatPass } from './commandFlight';
import { rescueFlight } from './siegeFlight';
import { daylight } from './lighting';

describe('low passes and recovery', () => {
  it.each(['hornet', 'warthog', 'spirit'] as Aircraft[])(
    '%s keeps the cab clear and climbs out after release',
    (type) => {
      let minimum = Infinity,
        highestStep = 0;
      for (let j = 0; j < 32; j++) {
        const heading = (j * Math.PI) / 16;
        const base = flightTrack({ center: { x: 0, y: 0 }, ground: 2, type, heading });
        const frame = type === 'spirit' ? -42 : 0;
        const cruise = base.pose(frame);
        // Put a cab precisely beneath the projected aircraft for each heading.
        const driver = { x: cruise.p.x, y: cruise.p.y, elev: cruise.z - 0.8 };
        const route = flightTrack({ center: { x: 0, y: 0 }, ground: 2, driver, type, heading });
        const cab = worldToScreen(driver.x, driver.y, driver.elev + 0.8);
        let last = route.pose(frame - 21).point(0, 0);
        for (let k = frame - 20; k <= frame + 20; k++) {
          const pose = route.pose(k);
          const p = pose.point(0, 0);
          minimum = Math.min(minimum, Math.hypot((p.x - cab.x) / 158, (p.y - cab.y) / 92));
          highestStep = Math.max(highestStep, Math.hypot(p.x - last.x, p.y - last.y));
          last = p;
        }
        expect(base.position(frame + 66).z).toBeGreaterThan(cruise.z + 2);
      }
      expect(minimum).toBeGreaterThan(1);
      expect(highestStep).toBeLessThan(30);
    }
  );

  it('keeps the strike visible on end-on approaches when the driver is elsewhere', () => {
    for (const type of ['hornet', 'warthog', 'spirit'] as Aircraft[]) {
      let minimum = Infinity;
      for (let j = 0; j < 96; j++) {
        const flight = flightTrack({
          type, center: { x: 0, y: 0 }, ground: 0, heading: j * Math.PI / 48,
          driver: { x: 70, y: 10, elev: 0 }
        });
        for (let i = -24; i <= (type === 'spirit' ? 3 : 24); i++) {
          const p = flight.pose(i).point(0, 0);
          minimum = Math.min(minimum, Math.hypot(p.x / 133, (p.y + 11.2) / 80));
        }
      }
      expect(minimum).toBeGreaterThan(1);
    }
  });

  it('keeps the avoidance turn on one side while steering across the projected route', () => {
    const key = { x: 0, y: 0 };
    const poses = Array.from({ length: 41 }, (_, i) =>
      clearance(key, Math.PI / 4, { x: 0.5 - i * 0.025, y: 0, elev: 9.2 }, 177, 100)(key, 10)
    );
    expect(poses.every((p) => p.x > 0)).toBe(true);
    expect(Math.abs(poses[0].x - poses[40].x)).toBeLessThan(1);
  });

  it('projects each raised wingtip from the actual banked hardpoint along the sun', () => {
    const f = flightTrack({ center: { x: 10, y: 5 }, ground: 2, type: 'hornet', heading: 0.92 }).pose(-7);
    const sun = daylight();
    for (const s of [-1, 1]) {
      const p = f.hardpoint(-3, s * 5.8, 0.07);
      const projected = worldToScreen(p.x + sun.dx * (p.z - 2), p.y + sun.dy * (p.z - 2), 2.04);
      const actual = f.cast(2, -3, s * 5.8, 0.07);
      expect(actual.x).toBeCloseTo(projected.x, 6);
      expect(actual.y).toBeCloseTo(projected.y, 6);
    }
  });

  it('times the last cannon flash to the actual joint burst coordinate and grade', () => {
    const hits: number[][] = [];
    const g = {
      ellipse(x: number, y: number) {
        hits.push([x, y]);
        return g;
      },
      poly() {
        return g;
      },
      fill() {
        return g;
      },
      stroke() {
        return g;
      },
    };
    const burst = { x: 14, y: 0, z: 3.3, power: 140, tick: 138, radius: 3.45 };
    const run = {
      type: 'warthog' as const,
      tight: true,
      center: { x: 0, y: 0 },
      ground: 0,
      heading: 0,
      bursts: [burst],
      middle: 110,
    };
    combatPass(g as unknown as Graphics, { ...run, frame: 27 }, true);
    expect(hits).toHaveLength(0);
    combatPass(g as unknown as Graphics, { ...run, frame: 28 }, true);
    const p = worldToScreen(14, 0, 3.49);
    expect(hits).toHaveLength(1);
    expect(hits[0][0]).toBeCloseTo(p.x);
    expect(hits[0][1]).toBeCloseTo(p.y);
  });

  it.each([true, false])('holds the same cable length past the snap for north = %s', (north) => {
    for (let i = 0; i <= 92; i++) {
      const f = i / 13;
      const e = { x: 26, y: 14, z: 3.8, won: true, time: 4.95 + f, duration: 12.4, north };
      const d = {
        x: e.x - (north ? 0.95 : 1.85) * f * f,
        y: e.y - (north ? 5.5 : 1.85) * f * f,
        elev: e.z + Math.min(15, 5.2 * f),
      } as Dozer;
      const hook = rescueFlight(e, d).hardpoint(0, 0, -2.26);
      expect(Math.hypot(hook.x - d.x, hook.y - d.y, hook.z - (d.elev! + 2.86))).toBeCloseTo(9.43, 7);
    }
  });
});
