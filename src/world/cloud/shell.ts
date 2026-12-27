import type { impacts } from './impact';
import type { ParticlePool } from '../../fx/particles';
import { MONUMENT_BALL_GIRTH as G, monumentSeat } from '../../structure/monument';
import type { Building } from '../../structure/types';
import { shade } from '../../render/palette';
import type { Town } from '../town';
import { Part, assembly, ease, hinge } from './rig';
import type { Point } from './metal';

// Pre-cut the concrete into interlocking courses. Shared edge coordinates
// keep even the jagged joints closed until their individual ties fail.
export function coolingShell(b: Building, dust: ReturnType<typeof impacts>) {
  const s = b.monument!,
    seat = monumentSeat(b),
    H = seat.height,
    R = 4.82;
  s.shell = { pivot: R, reach: H * G, radius: 4.25 };
  const n = 30;
  const az = (k: number) => (Math.PI * 2 * k) / n;
  function point(i: number, k: number, off = 0, dz = 0): Point {
    const a = az(k);
    const f = i === 0 ? 0 : i === 17 ? 1 : 0.09 + 0.06 * (i - 1);
    const z =
      i > 1 && i < 16 && i % 3 === 1 && i !== 7 && i !== 13 && k !== 5.1 && k !== 5.94
        ? 0.41 * Math.sin(7 * a + i * 2.3) + 0.23 * Math.sin(11 * a - i)
        : 0;
    const r = (i === 0 ? R : i === 1 ? 5.25 : i === 17 ? 3.475 : 25 * Math.hypot(0.117, 0.25 * (f - 0.79))) + off;
    return [seat.x + r * Math.cos(a), seat.y + r * Math.sin(a), seat.z + H * f + z + dz];
  }
  const sections: { mesh: Part; course: number; angle: number; side: number }[] = [];
  for (let course = 0; course < 6; course++)
    for (let side = 0; side < 10; side++) {
      const mesh = new Part();
      // Classify the light legs and thin inner courses as fragments, leaving
      // room for the secondary building collapse in the remnant budget.
      mesh.light = course === 0 || course === 2 || course === 3 || course === 4;
      const start = side * 3 + (course % 2);
      for (let k = start; k < start + 3; k++) {
        if (!course) {
          // Inclined precast legs carry the flared skirt around the air inlet.
          for (const dir of [-0.5, 0.5]) mesh.bar(point(0, k), point(1, k + dir), 0.23, 0xb1b3a7);
          mesh.panel(
            [point(0, k, -0.63), point(0, k + 1, -0.63), point(1, k + 1, -1.28), point(1, k, -1.28)],
            0x314448,
            true,
          );
          mesh.bar(point(0, k), point(0, k + 1), 0.24, 0x999789);
          continue;
        }
        const bottom = course * 3 - 2,
          top = course === 5 ? 17 : bottom + 3;
        for (let i = bottom; i < top; i++) {
          const a = point(i, k),
            d = point(i + 1, k),
            c = point(i + 1, k + 1),
            e = point(i, k + 1);
          const base =
            i === 14 ? 0xbe5436 : i === 16 ? 0x92968e : i <= 3 ? 0xa2a899 : i % 3 ? s.definition.color : 0xc2c5bb;
          const stain = (k * 7 + 2) % 11;
          const pigment = shade(base, (stain === 0 || stain === 4 ? 0.915 : 0.999) + 0.018 * Math.sin(i * k));
          mesh.panel([a, e, c, d], pigment, true);
          const inside = (j: number, m: number) => point(j, m, -(j === 17 ? 0.36 : 0.19));
          mesh.panel(
            [inside(i, k), inside(i + 1, k), inside(i + 1, k + 1), inside(i, k + 1)],
            i >= 13 ? 0x364448 : 0x525751,
            true,
          );
          if (i === bottom) {
            mesh.seam(a, e, 0.069, 0x3c3a34);
            if ((side + course + k) % 3 === 0) {
              for (const off of [0.25, 0.44]) {
                const bar = point(i, k + off, -0.11);
                mesh.seam(bar, [bar[0] - 0.15, bar[1] + 0.08, bar[2] - 0.51], 0.058, 0x6b3d25);
              }
            }
          }
          if (k === start) {
            const v: Point = [
              (a[0] + d[0]) * 0.5 + 0.09 * Math.cos(8 * i),
              (a[1] + d[1]) * 0.5 + 0.065 * Math.sin(7 * i),
              (a[2] + d[2]) * 0.5,
            ];
            mesh.seam(a, v, 0.067, 0x3d3934);
            mesh.seam(v, d, 0.066, 0x3d3934);
          }
          if (i === bottom) mesh.panel([a, inside(i, k), inside(i, k + 1), e], 0x928674, true, -0.16);
          if (i === top - 1)
            mesh.panel(
              [d, c, inside(top, k + 1), inside(top, k)],
              top === 17 ? 0xf2f1df : 0xb2a795,
              true,
              top === 17 ? 0.19 : -0.15,
            );
          if (k === start) mesh.panel([a, d, inside(i + 1, k), inside(i, k)], 0x888474, true, -0.18);
          if (k === start + 2) mesh.panel([e, inside(i, k + 1), inside(i + 1, k + 1), c], 0x8e887e, true, -0.18);
          if (i % 3 === 0) mesh.bar(d, c, 0.04, 0x82877f, 0.09);
          if (i === 6 || i === 13) {
            const at = (u: number, z: number) => point(i + 1, u, 0.29, z);
            mesh.panel([d, c, at(k + 1, 0.03), at(k, 0.03)], 0x485354, false, 0.15);
            mesh.bar(at(k, 0.04), at(k, 0.53), 0.045, 0x55503c, 0.17);
            mesh.bar(at(k, 0.53), at(k + 1, 0.53), 0.064, 0xca9036, 0.17);
          }
          if (k === 5) {
            // Ladder joints coincide with the joints in the concrete.
            const rail = (u: number, t: number): Point => {
              const r = point(i, u, 0.14),
                q = point(i + 1, u, 0.14);
              return [r[0] + (q[0] - r[0]) * t, r[1] + (q[1] - r[1]) * t, r[2] + (q[2] - r[2]) * t];
            };
            for (const u of [5.1, 5.94]) mesh.bar(rail(u, 0), rail(u, 1), 0.072, 0x474e49, 0.35);
            for (const t of [0, 0.33, 0.66]) mesh.bar(rail(5.1, t), rail(5.94, t), 0.058, 0x986630, 0.39);
          }
        }
      }
      sections.push({ mesh, course, angle: az(start + 1.5), side });
    }

  const art = assembly(
    'shell',
    sections.map((p) => p.mesh),
  );
  let coast = 1;
  function step(dt: number, town: Town, fx: ParticlePool) {
    if (s.phase === 'standing') return;
    const warning = s.phase === 'warning',
      p = s.progress,
      { dx, dy } = s;
    const lean = warning ? Math.min(1, s.elapsed / s.definition.warningDuration) : 1;
    const theta = 0.064 * lean * lean + 0.257 * p + 1.346 * p * p;
    const toe: Point = [seat.x + dx * R, seat.y + dy * R, seat.z];
    const pose = hinge(toe, dx, dy, theta, 0, 0, 0, -seat.z * ease(p / 0.68));
    const speed = (0.257 + 2.692 * p) / s.definition.fallDuration;
    for (const { mesh, course, angle, side } of sections) {
      if (mesh.released) {
        const contact = mesh.step(dt, town, fx);
        if (contact) dust.hit(contact, 'dust');
        continue;
      }
      mesh.move(pose);
      const noise = Math.sin(12.13 * side + course * 8.85);
      const along = Math.cos(angle) * dx + Math.sin(angle) * dy;
      const lateral = Math.sin(angle) * dx - Math.cos(angle) * dy;
      // The failed footing sheds its legs first. The ring opens from
      // the compression side and the last ties fail as the rim strikes.
      mesh.cracks = ease((p - 0.78 - 0.017 * course + 0.034 * along + 0.026 * noise) / 0.108);
      const snapped =
        course === 0 ? p > 0.4 + 0.32 * (1 - along) + 0.048 * noise : p > 0.974 + 0.031 * (1 - along) + 0.009 * noise;
      if (!snapped && s.phase !== 'gone' && !(p > 0.74 && mesh.low[2] < 0.09)) continue;
      mesh.cracks = 1;
      const [x, y, z] = mesh.center;
      const v = Math.max(0, z * G * speed) * 0.58;
      const down = (-Math.max(1, (x - toe[0]) * dx + (y - toe[1]) * dy) * speed) / G;
      const spread = 2.55 * lateral + 0.95 * noise;
      mesh.release(
        dx * v - dy * spread,
        dy * v + dx * spread,
        Math.max(-36, down),
        Math.atan2(dy, dx) + noise * 0.87,
        speed + 0.74 * noise,
        0.91 * Math.sin(8 * side + course),
        true,
      );
      if (course === 0 || along > 0.55) fx.burst('concrete', x, y, z, 0.53);
      if (course === 0) dust.hit([x, y, z], 'dust');
    }
  }
  function steam(dt: number, live: boolean) {
    coast = live ? 1 : Math.max(0, coast - dt * 0.68);
  }
  return {
    art,
    step,
    sections,
    steam,
    get pressure() {
      return coast;
    },
  };
}
