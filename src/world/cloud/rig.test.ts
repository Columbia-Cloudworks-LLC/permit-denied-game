import { expect, it } from 'vitest';
import type { Graphics } from 'pixi.js';
import { MONUMENT_BALL_GIRTH as G } from '../../structure/monument';
import { project } from '../../render/shadowGeometry';
import { worldToScreen } from '../iso';
import { assembly, hinge, Part } from './rig';
import type { Point } from './metal';
import { jet } from './fitting';

function distance([x, y, z]: Point, [u, v, h]: Point) {
  return Math.hypot(x - u, y - v, (z - h) * G);
}

it('keeps every edge and diagonal rigid through a full topple and floor contact', () => {
  const pivot: Point = [49, 33, 2.35];
  const mesh = new Part();
  mesh.box(48, 31, 2.35, 2, 4, 31, 0xaaaaaa);
  mesh.move();
  const base = mesh.posed.flatMap((s) => s.points);
  let worst = 0;
  for (let j = 0; j < 8; j++) {
    const a = (j * Math.PI) / 4;
    for (let i = 0; i <= 132; i++) {
      const pose = hinge(pivot, Math.cos(a), Math.sin(a), 1.72 * (i / 132) ** 2, (0.73 * i) / 132);
      mesh.move(pose);
      const q = mesh.posed.flatMap((s) => s.points);
      for (let k = 0; k < q.length; k++) {
        for (const v of [0, 1, 3, 6])
          worst = Math.max(worst, Math.abs(distance(q[k], q[v]) - distance(base[k], base[v])));
        if (q[k][2] < -1e-10) throw Error('Below grade');
      }
    }
  }
  expect(worst).toBeLessThan(1e-10);
});

it('casts the transformed vertices, including the frame where the low end touches', () => {
  const part = new Part();
  part.panel(
    [
      [1, 2, 0],
      [3, 1, 8],
      [3, 4, 8],
      [1, 4, 0],
    ],
    0xaabbcc,
  );
  const art = assembly('probe', [part]);
  for (let i = 0; i <= 90; i++) {
    part.move(hinge([1, 2, 0], 0.6, 0.8, (Math.PI * i) / 180));
    art.show([]);
    let cast: number[] = [];
    const sink = {
      poly(p: number[]) {
        cast = p;
        return this;
      },
      fill() {},
    };
    art.shade({
      batch(_id: string, _v: number, draw: (g: Graphics) => void) {
        draw(sink as unknown as Graphics);
      },
    } as unknown as Parameters<typeof art.shade>[0]);
    const expected = part.posed[0].points.flatMap((p) => {
      const a = project(...p),
        q = worldToScreen(a.x, a.y, 0);
      return [q.x, q.y];
    });
    expect(cast).toEqual(expected);
  }
});

it('maintains a ballistic arc even as the intake loses pressure', () => {
  for (const emission of [0, 0.25, 1.55, 2.35]) {
    const p = [0, 0.1, 0.2].map((t) => jet(4, 7, 9, emission, t));
    expect(Math.hypot(p[0][0] - 4, p[0][1] - 7)).toBeLessThan(0.2);
    expect(p[0][2]).toBe(0.48);
    expect(p[2][2] - 2 * p[1][2] + p[0][2]).toBeCloseTo(-0.42, 8);
    expect(p[2][0] - 2 * p[1][0] + p[0][0]).toBeCloseTo(0, 8);
  }
});

it('translates a shared corner only once when seating a whole part', () => {
  const member = new Part();
  member.box(0, 0, -0.25, 4, 1, 1, 0x707070);
  for (let i = 0; i < 2; i++) {
    member.move();
    const heights = member.posed.flatMap((s) => s.points.map((p) => p[2]));
    expect(Math.min(...heights)).toBe(0);
    expect(Math.max(...heights)).toBe(1);
  }
});
