import { sling } from './airRigging';
import { describe, expect, it } from 'vitest';
import type { Graphics } from 'pixi.js';
import { worldToScreen } from '../world/iso';
import { Flight, type Airframe } from './airframe';
import { hornetModel, spiritModel, warthogModel } from './combatJets';
import { copterModel, transportModel } from './airlift';
import { planeOf, type Vertex } from './vehiclePainter';

const dot = (a: Vertex, b: Vertex) => a.x * b.x + a.y * b.y + a.z * b.z;

describe('aircraft in world space', () => {
  it('keeps a free hook before contact and anchors four legs to a rotating load under tension', () => {
    const eyelets: number[][] = [];
    const g = {
      moveTo(x: number, y: number) {
        eyelets.push([x, y]);
        return g;
      },
      lineTo() {
        return g;
      },
      quadraticCurveTo() {
        return g;
      },
      stroke() {
        return g;
      },
      circle() {
        return g;
      },
      fill() {
        return g;
      },
    };
    const paint = (payout: number) =>
      sling(g as unknown as Graphics, { x: 0, y: -140 }, { x: 2, y: 3 }, Math.PI / 2, 1, 0.75, 0.62, payout);
    paint(0.93);
    expect(eyelets).toHaveLength(2);
    eyelets.length = 0;
    paint(1);
    const near = worldToScreen(2 + 0.62, 3 + 0.75, 1);
    expect(eyelets).toHaveLength(10);
    expect(eyelets.some(([x, y]) => Math.abs(x - near.x) + Math.abs(y - near.y) < 1e-6)).toBe(true);
  });

  it('keeps a banked wing and its gun on the same rigid frame at every heading', () => {
    const p = { x: 4.32, y: 36.61 };
    for (let i = 0; i < 16; i++) {
      const h = (i * Math.PI) / 8,
        bank = 0.71 * Math.sin(h),
        pitch = 0.21 * Math.cos(h);
      const f = new Flight(p, 8, h, bank, pitch, 0.4);
      const gun = f.point(8, 0),
        tip = f.point(0, 6);
      const nose = worldToScreen(
        p.x + 3.2 * Math.cos(h) * Math.cos(pitch),
        p.y + 3.2 * Math.sin(h) * Math.cos(pitch),
        8 + 3.2 * Math.sin(pitch)
      );
      expect(gun.x).toBeCloseTo(nose.x, 6);
      expect(gun.y).toBeCloseTo(nose.y, 6);
      const x = -2.4 * Math.sin(bank) * Math.sin(pitch),
        y = 2.4 * Math.cos(bank);
      const wing = worldToScreen(
        p.x + x * Math.cos(h) - y * Math.sin(h),
        p.y + x * Math.sin(h) + y * Math.cos(h),
        8 + 2.4 * Math.sin(bank) * Math.cos(pitch)
      );
      expect(tip.x).toBeCloseTo(wing.x, 6);
      expect(tip.y).toBeCloseTo(wing.y, 6);
    }
  });

  it.each([
    ['CF-18', () => hornetModel()],
    ['A-10', warthogModel],
    ['B-2', spiritModel],
    ['utility', () => copterModel(false)],
    ['Chinook', () => copterModel(true)],
    ['transport', () => transportModel(false)],
    ['Spruce Moose', () => transportModel(true)],
  ] as [string, () => Airframe][])('%s exposes closed, shaded panels when inverted as well as upright', (_, make) => {
    const model = make();
    for (const bank of [0, Math.PI * 0.31, Math.PI]) {
      const f = new Flight({ x: 0, y: 0 }, 0, bank, bank, -0.18, 0.38);
      let count = 0,
        area = 0,
        finite = true;
      const colors = new Set<number>();
      const polygon = (xy: number[], color: number) => {
        colors.add(color);
        finite &&= xy.every(Number.isFinite);
        count++;
        for (let i = 0; i < xy.length; i += 2)
          area += xy[i] * xy[(i + 3) % xy.length] - xy[i + 1] * xy[(i + 2) % xy.length];
      };
      f.paint({ overviewFaces: { polygon } } as unknown as Graphics, model);
      expect(finite).toBe(true);
      expect(count).toBeGreaterThan(50);
      expect(colors.size).toBeGreaterThan(14);
      expect(area).toBeGreaterThan(740);
    }
  });

  it('orders every cut panel crossing the nose-to-tail sightline, including the back of a rolled jet', () => {
    const jet = hornetModel();
    for (let i = 0; i < 18; i++) {
      const f = new Flight({ x: 0, y: 0 }, 0, (i * Math.PI) / 9, 0.21 * i, -0.26, 0.39);
      const samples: number[][] = Array.from({ length: 11 }, () => []);
      jet.visit(f.view, (face) => {
        const plane = face.plane ?? planeOf(face.points);
        if (!plane || dot(plane.normal, f.view) < 1e-6) return;
        const xy = face.points.map((p) => f.point(p.x, p.y, p.z));
        for (let j = 0; j < samples.length; j++) {
          const p = { x: j - 5.02, y: 0.12, z: 0.04 };
          const q = f.point(p.x, p.y, p.z);
          if (
            !xy.every((a, k) => {
              const b = xy[(k + 1) % xy.length];
              return (b.x - a.x) * (q.y - a.y) - (q.x - a.x) * (b.y - a.y) > 1e-6;
            })
          )
            continue;
          samples[j].push((plane.offset - dot(plane.normal, p)) / dot(plane.normal, f.view));
        }
      });
      const hits = samples.filter((a) => a.length > 1);
      expect(hits.length).toBeGreaterThan(0);
      for (const ray of hits) expect(ray.at(-1)).toBeCloseTo(Math.max(...ray), 5);
    }
  });
});
