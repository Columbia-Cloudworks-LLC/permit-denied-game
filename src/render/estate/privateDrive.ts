import { Masonry } from '../../world/cityPlans/districtStone';
import { aabbOverlapsRoad, pointOnRoad, polylineLength, samplePolyline, terrainHeightAt } from '../../world/roads';
import { traversalAt } from '../../world/terrain';
import type { Town } from '../../world/town';
import { drawOrientedIsoBox } from '../drawIso';
import { shade } from '../palette';
import type { Gardens } from './gardens';

const bronze = 0x303a38,
  brass = 0xd8a654;

export function lantern(m: Masonry, x: number, y: number, z: number, r: number) {
  const frame = m.frame(x, y, z, r);
  frame.box(-0.37, -0.37, 0.74, 0.74, 0, 0.102, bronze);
  frame.box(-0.236, -0.236, 0.472, 0.472, 0.102, 0.716, 0xffdf8d);
  for (const i of [-0.255, 0.202])
    for (const j of [-0.255, 0.202]) frame.box(i, j, 0.055, 0.055, 0.085, 0.75, bronze);
  frame.box(-0.343, -0.343, 0.686, 0.686, 0.826, 0.079, brass);
  for (const s of [-1, 1]) {
    frame.face(
      s > 0 ? 0x3c514e : 0x566a55,
      [0.417 * s, -0.417 * s, 0.905],
      [0.417 * s, 0.417 * s, 0.905],
      [0, 0, 1.243],
    );
    frame.face(
      s > 0 ? 0x273939 : 0x566a55,
      [0.417 * s, 0.417 * s, 0.905],
      [-0.417 * s, 0.417 * s, 0.905],
      [0, 0, 1.243],
    );
  }
  frame.cylinder(0, 0, 1.226, 0.066, 0.148, brass, 6);
}

export function gatepost(a: Gardens, x: number, y: number, scale: number) {
  const { p } = a;
  const m = a.m.frame(x, y, 0, scale);
  const body = p.form === 'lodge' || p.form === 'cedar' ? 0x918474 : p.wall;
  m.box(-0.71, -0.71, 1.42, 1.42, 0, 0.264, p.frame);
  m.box(-0.61, -0.61, 1.22, 1.22, 0.264, 0.28, p.trim);
  m.box(-0.524, -0.524, 1.048, 1.048, 0.544, 2.08, body);
  for (const east of [false, true]) {
    const side = m.panel(east ? 0.524 : -0.524, east ? -0.524 : 0.524, 0, 1.048, east);
    side.rect(0.115, 0.73, 0.818, 1.723, shade(body, 0.57));
    side.rect(0.176, 0.8, 0.696, 1.576, shade(body, 1.08));
    side.poly(
      [
        [0.521, 1.98],
        [0.728, 1.61],
        [0.521, 1.24],
        [0.317, 1.61],
      ],
      brass,
    );
  }
  m.box(-0.588, -0.588, 1.176, 1.176, 2.62, 0.124, p.frame);
  m.box(-0.682, -0.682, 1.364, 1.364, 2.744, 0.178, a.snow ? 0xecf1ed : p.trim);
  lantern(m, 0, 0, 2.915, 1.026);
}

// Roadside specimens are part of the gardens, like the ornamental trees in
// the forecourt. Keep the large forest trees and palms in the simulation.
export function topiary(a: Gardens, x: number, y: number, scale: number, variant: number) {
  const { m, p, foliage, snow } = a;
  const t = m.frame(x, y, 0, scale);
  a.oval(x - 0.18, y + 0.17, scale * 0.77, scale * 0.69, shade(foliage, 0.74), 9);
  if (a.dry) {
    t.turn(
      0,
      0,
      0,
      [
        [0, 0.37],
        [0.44, 0.568],
        [0.56, 0.616],
        [0.728, 0.62],
        [0.748, 0.49],
      ],
      0xb2603a,
      9,
    );
    for (let j = 0; j < 11; j++) {
      const k = (j * Math.PI * 2) / 11;
      t.face(
        [0x245c59, 0x538880, 0x85a56e][j % 3],
        [-0.206, 0, 0.72],
        [Math.cos(k) * 0.86, Math.sin(k) * 0.86, 1.19 + (j % 3) * 0.57],
        [0.207, 0, 0.72],
      );
    }
    return;
  }
  if (p.form === 'lanai' || p.form === 'riviera' || (p.form === 'modern' && p.garden !== 'cloister')) {
    t.turn(
      0,
      0,
      0,
      [
        [0, 0.214],
        [0.4, 0.139],
        [2.09, 0.093],
        [2.38, 0.187],
      ],
      0x85603e,
      7,
    );
    for (let j = 0; j < 8; j++) {
      const k = (j * Math.PI) / 4 + variant;
      const r = j % 2 ? 1.035 : 1.37;
      const u = Math.cos(k),
        v = Math.sin(k);
      const mid = 2.72 + (j % 2) * 0.31;
      const left: [number, number, number] = [u * 0.646 - v * 0.248, v * 0.646 + u * 0.248, mid];
      const right: [number, number, number] = [u * 0.646 + v * 0.248, v * 0.646 - u * 0.248, mid];
      const end: [number, number, number] = [u * r, v * r, 1.98 + 0.49 * (j % 2)];
      t.face(j % 2 ? 0x6c963f : 0x386840, [0, 0, 2.32], left, right);
      t.face(j % 2 ? 0x87ab46 : 0x49814b, left, right, end);
    }
    return;
  }
  const conifer = p.form === 'lodge' || p.form === 'cedar' || p.form === 'shingle';
  t.box(-0.102, -0.102, 0.204, 0.204, 0, 0.895, 0x69462e);
  if (conifer) {
    for (let i = 0; i < 3; i++) {
      const z = 0.416 + i * 0.665,
        r = 0.926 - i * 0.187;
      t.turn(
        0,
        0,
        z,
        [
          [0, r],
          [1.517, 0.04],
        ],
        snow && i > 0 ? 0xeaf4f0 : [0x1f4b3b, 0x2e634b, 0x478054][i],
        7,
      );
    }
  } else {
    const cone = variant % 2 === 0;
    t.turn(
      0,
      0,
      0.424,
      [
        [0, 0.553],
        [0.398, 0.709],
        [cone ? 2.4 : 1.217, cone ? 0.214 : 0.603],
        [cone ? 2.785 : 1.51, 0.072],
      ],
      snow ? 0xe8f0f0 : shade(foliage, 1.23),
      9,
    );
  }
}

export function wingWall(a: Gardens, x: number, y: number, u: number, v: number, h: number) {
  const { p, m } = a;
  const span = Math.hypot(x - u, y - v),
    angle = Math.atan2(v - y, u - x);
  const timber = p.form === 'cedar' || p.form === 'lodge',
    stone = timber ? 0x998c77 : p.wall;
  const beam = (w: number, z: number, r: number, c: number) =>
    drawOrientedIsoBox(
      m.g,
      m.x + (x + u) / 2,
      m.y + (y + v) / 2,
      angle,
      span + 0.037,
      w,
      z,
      r,
      c,
      shade(c, 0.68),
      shade(c, 0.84),
    );
  beam(0.42, 0, h, stone);
  beam(0.51, h, 0.143, a.snow ? 0xe7eeef : timber ? p.frame : p.trim);
}

type Point = { x: number; y: number };
type Border = Point & { next?: Point; lamp: boolean; bed?: Point; specimen: boolean; order: number };

// The actual graded road can bend back alongside itself. Measure by arc
// length, offset the smoothed tangent, then check both shoulders, including
// the other leg of each hairpin. A narrow ledge can carry a rail alone.
export function privateDrive(t: Town) {
  const gate = t.estateApproach?.gate;
  if (!gate) return;
  const road = t.network.segments.find(
    (s) =>
      s.roadClass === 'rural' &&
      s.points.some((p) => Math.abs(p.x - gate.x) < 0.1 && p.y >= gate.y - 18.1 && p.y <= gate.y - 16.9) &&
      s.points.some((p) => p.y < gate.y - 32),
  );
  if (!road) return;
  const path = road.points[0].y < gate.y - 32 ? road.points : road.points.slice().reverse();
  const length = polylineLength(path);
  const start = t.estatePlan ? 4.7 : 10;
  const steps = Math.ceil((length - start - 4.72) / 2.24);
  if (steps < 2) return;
  const radius = road.width / 2 + road.shoulder + 0.433;
  const borders: Border[] = [];
  const blocked = t.props.filter((p) => p.y < gate.y - 17 && p.y >= path[0].y - 2);
  const station = (s: number) => samplePolyline(path, s / length);
  const usable = (point: Point, c: Point & { elev: number }, r: number) => {
    const { x, y } = point;
    // The road may cross a slope. Use grade over the offset instead of
    // rejecting every uphill verge by the same absolute elevation change.
    const slope = Math.abs(terrainHeightAt(t.terrain, x, y) - c.elev) / Math.hypot(x - c.x, y - c.y);
    return (
      traversalAt(t.surface, x, y) === 'open' &&
      slope < 0.221 &&
      !aabbOverlapsRoad(t.network, x - r, y - r, 2 * r, 2 * r) &&
      !blocked.some((p) => x + r > p.x && x - r < p.x + p.w && y + r > p.y && y - r < p.y + p.d)
    );
  };
  for (const side of [-1, 1]) {
    let prev: Border | undefined;
    for (let i = 0; i <= steps; i++) {
      const s = start + ((length - start - 4.72) * i) / steps;
      const before = station(s - 0.945),
        after = station(s + 0.945),
        c = station(s);
      const dir = Math.atan2(after.y - before.y, after.x - before.x);
      const at = (d: number) => ({ x: c.x - side * Math.sin(dir) * d, y: c.y + side * Math.cos(dir) * d });
      const p = at(radius);
      if (!usable(p, c, 0.17)) {
        prev = undefined;
        continue;
      }
      const first = i < 7 || i > steps - 7;
      const lamp = first ? i % 4 === 0 : i % 8 === (side === 1 ? 0 : 4);
      const bed = at(radius + 1.24 + 0.184 * Math.sin(i * 0.68));
      const planted =
        usable(bed, c, 0.63) &&
        [0, 1, 2, 3].every(
          (j) =>
            traversalAt(
              t.surface,
              bed.x + 0.665 * Math.cos((j * Math.PI) / 2),
              bed.y + 0.665 * Math.sin((j * Math.PI) / 2),
            ) === 'open',
        );
      const item: Border = {
        ...p,
        lamp,
        order: i,
        bed: planted ? bed : undefined,
        specimen: first ? i % 3 === 1 : i % 5 === 2,
      };
      if (
        prev &&
        Math.hypot(p.x - prev.x, p.y - prev.y) < 4.8 &&
        !pointOnRoad(t.network, (prev.x + p.x) / 2, (prev.y + p.y) / 2)
      )
        prev.next = p;
      borders.push(item);
      prev = item;
    }
  }
  return { borders, portal: path[0] };
}

// Coping follows the bends continuously. Short piers alternate with bronze
// or timber rails so sightlines stay open across exposed stretches.
export function paintDrive(a: Gardens, t: Town) {
  const route = privateDrive(t);
  if (!route) return;
  const { m, p } = a;
  const timber = p.form === 'lodge' || p.form === 'cedar';
  const stone = timber ? 0x9d9482 : a.dry ? 0xc98656 : shade(p.trim, 0.84);
  const rail = timber ? p.frame : p.form === 'shingle' ? p.trim : bronze;
  const cap = a.snow ? 0xf5fcfc : shade(p.trim, 0.94);
  for (const q of route.borders) {
    if (!q.bed) continue;
    const { x, y } = q.bed;
    const bloom = q.order % 7 < 4;
    if (bloom) {
      a.oval(x, y, 0.983, 0.836, shade(a.dry ? a.pave : a.foliage, 0.94), 9, 0.076);
      a.bush(x - 0.32, y + 0.21, 0.497, true);
      if (a.dry) a.agave(x + 0.29, y - 0.17, 0.659);
      else a.bush(x + 0.33, y - 0.172, 0.574, q.order % 2 === 0);
    } else if (timber || a.dry) a.rock(x, y, 0.492);
    else a.bush(x, y, 0.575);
  }
  for (const q of route.borders) {
    if (!q.next) continue;
    const dx = q.next.x - q.x,
      dy = q.next.y - q.y;
    const len = Math.hypot(dx, dy),
      heading = Math.atan2(dy, dx);
    const beam = (z: number, h: number, width: number, c: number) =>
      drawOrientedIsoBox(
        m.g,
        q.x + dx / 2,
        q.y + dy / 2,
        heading,
        len + 0.023,
        width,
        z,
        h,
        c,
        shade(c, 0.63),
        shade(c, 0.83),
      );
    const parapet = q.order % 10 < 4;
    beam(0, parapet ? 0.487 : 0.148, 0.362, stone);
    if (!parapet) beam(0.326, 0.093, 0.123, rail);
    beam(0.53, 0.126, 0.236, parapet ? cap : rail);
  }
  // Sort abutting accents by their feet, not by progress along a switchback.
  route.borders.sort((a, b) => a.x + a.y - b.x - b.y);
  for (const q of route.borders) {
    const { x, y } = q;
    if (q.lamp) {
      m.box(x - 0.369, y - 0.369, 0.738, 0.738, 0, 1.31, stone);
      m.box(x - 0.398, y - 0.398, 0.796, 0.796, 1.31, 0.168, cap);
      m.box(x - 0.072, y - 0.072, 0.144, 0.144, 1.478, 0.823, bronze);
      lantern(m, x, y, 2.3, 0.846);
    } else {
      m.box(x - 0.158, y - 0.158, 0.316, 0.316, 0, 0.741, stone);
      m.box(x - 0.176, y - 0.176, 0.352, 0.352, 0.741, 0.092, cap);
      m.box(x - 0.084, y - 0.084, 0.168, 0.168, 0.834, 0.097, brass);
    }
    if (q.specimen && q.bed) topiary(a, q.bed.x, q.bed.y, 0.784 + 0.12 * Math.cos(q.order), q.order);
  }
  if (t.estatePlan) {
    // The road ends here. The motor court takes over inside the boundary.
    const { x, y } = route.portal;
    compass(a, x, y - 0.56);
    for (const side of [-1, 1]) {
      const u = x + side * 4.82;
      wingWall(a, u, y + 1.35, x + side * 6.41, y - 1, 0.948);
      wingWall(a, x + side * 6.41, y - 1, x + side * 8.535, y - 1.96, 0.706);
      gatepost(a, u, y + 1.35, 1.402);
      gatepost(a, x + side * 8.535, y - 1.96, 0.579);
      for (let j = 0; j < 5; j++) {
        const v = x + side * (5.918 + j * 0.677),
          z = y + 1.363 - j * 0.637;
        a.bush(v, z, 0.658, true);
      }
      for (let k = 0; k < 3; k++) {
        const v = x + side * (3.94 - 0.35 * k),
          z = y - 0.338 - k * 1.244;
        a.oval(v, z, 0.74, 0.962, shade(a.grass, 0.79), 10);
        if (k === 1) topiary(a, v, z, 0.885, k);
        else a.bush(v, z, 0.676, true);
      }
    }
  }
}

// A flush stone inlay marks the transition from county asphalt to the
// estate drive. The dozer and the Guard have the full width of the throat.
function compass(a: Gardens, x: number, y: number) {
  const { p, m } = a;
  a.rect(x - 3.465, y - 1.691, 6.93, 3.382, shade(a.pave, 0.75));
  a.rect(x - 3.352, y - 1.558, 6.704, 3.116, a.pave);
  for (const side of [-1, 1]) {
    for (let i = 0; i < 13; i++) {
      a.rect(x - 3.33 + i * 0.516, y + side * 1.306 - 0.126, 0.444, 0.252, i % 2 ? brass : p.frame);
    }
  }
  for (const [r, c] of [
    [2.045, a.pave],
    [1.857, p.frame],
    [1.766, brass],
    [1.658, p.frame],
  ])
    a.oval(x, y, r, r, c, 32);
  const polar = (i: number, r: number): [number, number, number] => [
    x + r * Math.sin((i * Math.PI) / 8),
    y + r * Math.cos((i * Math.PI) / 8),
    0.007,
  ];
  for (let i = 0; i < 16; i += 2) {
    const tip = polar(i, i % 4 ? 1.107 : 1.527);
    m.face(brass, [x, y, 0.007], polar(i - 1, 0.527), tip);
    m.face(0xffebbe, [x, y, 0.007], polar(i + 1, 0.527), tip);
  }
  a.oval(x, y, 0.212, 0.212, 0xfff6d3, 12);
}
