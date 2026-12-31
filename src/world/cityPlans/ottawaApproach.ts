import type { Graphics } from 'pixi.js';
import type { Town } from '../town';
import { drawWorldPoly, drawOrientedGround as mark } from '../../render/drawIso';
import { surfaceAt } from '../terrain';
import { Rng } from '../../game/rng';
import { standard, seat } from './civicFurniture';

const deep = 0x1f475b,
  snow = 0xecfaff,
  iron = 0x304a53;
const climb = -23 / 133;
const pathAt = (x: number) => 587 + (x - 406) * climb;

/** Wind ridges and broken rafts on the river below Parliament Hill.
 * Constrain the wider shapes to open water. Roads, lock levels and
 * traversable ice still belong to the existing surface grid. */
export function riverApproach(g: Graphics, t: Town) {
  const rng = new Rng(48741);
  const frozen = t.frozen;
  const water = (x: number, y: number) => surfaceAt(t.surface, x, y) === 'water';
  const shape = (edge: number[][], color: number, alpha: number) =>
    drawWorldPoly(
      g,
      edge.map(([x, y]) => ({ x, y, z: 0.045 })),
      color,
      alpha
    );
  const raft = (x: number, y: number, w: number, d: number) => {
    const rim = Array.from({ length: 7 }, (_, i) => {
      const a = (i * Math.PI * 2) / 7,
        b = rng.range(0.68, 1.12);
      const v = Math.cos(a) * w * b,
        u = Math.sin(a) * d * b;
      return [x + v, y + u - v * 0.38];
    });
    if (!rim.every(([u, v]) => water(u, v))) return;
    if (frozen) {
      shape(rim, deep, 0.5);
      const top = rim.map(([u, v]) => [u - 0.04, v - 0.24]);
      shape(top, 0xb2d6e3, 0.85);
      shape(top.slice(2), snow, 0.62);
      shape([top[1], top[2], [x, y], top[6]], 0xe2f5f6, 0.37);
      shape([top[0], [x + w * 0.23, y], [x - w * 0.22, y - 0.19], [x + w * 0.19, y - 0.12]], 0x426b80, 0.64);
    } else shape(rim, 0x6398ab, 0.15);
    for (let i = 0; i < 3; i++) {
      const u = x + rng.range(-w, w);
      mark(
        g,
        u,
        y + d + rng.range(0.39, 1.93) - (u - x) * 0.39,
        -0.76,
        rng.range(0.72, 3.01),
        rng.range(0.057, 0.18),
        snow,
        0.44
      );
    }
  };
  for (let i = 0; i < 104; i++) {
    const x = rng.range(338, 531),
      y = rng.range(295, 522);
    if (!water(x, y)) continue;
    const s = rng.range(1, 5.11);
    mark(g, x, y, -0.37, s * 3.91, 0.51 * s, deep, 0.093);
    mark(g, x + 1.1, y - 1.8, -0.37, s * 2.34, 0.13 * s, 0x93d5e5, 0.23);
    if (i % 3 === 1) continue;
    raft(x, y, s * 1.57, s * 0.78);
    if (i % 4 === 0) raft(x + s * 1.37, y + s * 0.79, s * 0.62, s * 0.34);
  }
  // Locate the real bank, then bevel away the grid steps with wet
  // stone, a tide line and a ragged snow lip just above the water.
  const edge = [];
  for (let x = 342; x <= 538; x += 2) {
    let y = 582;
    while (y > 485 && !water(x, y)) y -= 0.5;
    if (y > 485) edge.push([x, y + 0.24]);
  }
  let prev: number[] | undefined;
  for (let i = 1; i < edge.length - 1; i++) {
    const [x, y] = edge[i];
    const v = (edge[i - 1][1] + 2 * y + edge[i + 1][1]) * 0.25;
    const rough = rng.range(0, 0.82);
    const rim = [
      v - 2.67 - rough * 1.73,
      v - 1.46 - rough,
      v - 0.52 + rough,
      v + 1.18 + rough,
      v + 2.32 + rough * 1.45,
    ];
    if (prev && edge[i - 1][0] === x - 2) {
      for (let j = 0; j < 4; j++) {
        const col = [0x4a829a, deep, 0x596675, frozen ? 0xbdced2 : 0xa48d68][j];
        shape(
          [
            [x - 2, prev[j]],
            [x, rim[j]],
            [x, rim[j + 1]],
            [x - 2, prev[j + 1]],
          ],
          col,
          j === 0 ? 0.48 : 0.92
        );
      }
    }
    prev = rim;
    if (rng.chance(0.67)) {
      const extent = rng.range(.62, 2.83);
      shape(
        [
          [x - extent, v + .6],
          [x - extent * .77, v - .41],
          [x + .12, v - rng.range(.31, 1.68)],
          [x + extent, v - .23],
          [x + extent * .54, v + rng.range(.66, 1.42)],
        ],
        frozen ? 0xd8e5e9 : 0x969384,
        0.87
      );
    }
    mark(g, x, v - 2.26, -0.77, rng.range(0.54, 2.96), 0.17, snow, 0.66);
    if (i % 4 === 0) raft(x, v - rng.range(5, 15), rng.range(0.81, 3.88), rng.range(0.51, 2.52));
  }
  // The connecting walk turns under the escarpment below the lookout.
  mark(g, 412, 594, 0, 1.88, 1.88, 0xc1b697);
  mark(g, 406, 587, 0, 1.88, 1.88, 0xc1b697);
  for (let i = 0; i < 27; i++) mark(g, 413 + i * 1.45, 594, 0, .052, 1.83, 0x624f41, .37);
  for (const side of [-1,1]) {
    mark(g, 432, 594 + side * .94, 0, 40, .16, 0x807461);
    mark(g, 432, 594 + side * .76, 0, 40, .13, frozen ? snow : 0xdcd3b0);
    for (let i = 0; i < 31; i++) {
      const x=412.63 + i * 1.26;
      mark(g,x,594 + side * .33,side * .11, .41, .13, 0x65584a, .62);
      if (frozen && rng.chance(.5)) mark(g,x,594 + side * .79,rng.range(-.2,.2),rng.range(.5,1.6),.4,snow,.94);
    }
  }
  const heading = Math.atan(climb);
  for (const side of [-1, 1]) {
    mark(g, 472.5, pathAt(472.5) + side * 0.99, heading, 135.01, 0.19, 0x807461);
    mark(g, 472.5, pathAt(472.5) + side * 1.17, heading, 135.01, 0.12, frozen ? snow : 0xdcd3b0);
    for (let i = 0; i < 94; i++) {
      const x = 407 + i * 1.4,
        y = pathAt(x);
      const jut = rng.range(0.27, 0.94);
      if (frozen)
        shape(
          [
            [x - 1, y + side * 1.12],
            [x + 0.12, y + side * jut],
            [x + 0.88, y + side * 0.97],
            [x + 0.24, y + side * 1.75],
          ],
          i % 3 ? 0xe8f6fc : 0xd0e0ea,
          0.91
        );
      if (side > 0) mark(g, x, y, heading + Math.PI / 2, 1.71, 0.05, 0x624f41, 0.37);
      mark(g, x, y + side * 0.46, heading, 1.41, 0.108, 0x867356, 0.41);
      if (i > 10 && i < 56)
        mark(
          g,
          x + (side > 0 ? 0.4 : 0),
          y + 0.16 * Math.cos(x * 0.41) + side * 0.13,
          heading + side * 0.26,
          0.26,
          0.12,
          0x65584a,
          0.71
        );
    }
  }
}

export function cliffWalk(add: Parameters<typeof standard>[0], frozen: boolean) {
  for (let j = 0; j < 7; j++) {
    const a = 415 + j * 18.4;
    standard(add, a, pathAt(a) - 1.64, true, j % 2 === 1);
    seat(add, a + 0.98, pathAt(a) - 2.03, frozen);
    // Low lengths of riveted railing around the outlooks.
    add(a - 1, pathAt(a) - 3, 5.28, 1.07, 1.05, (m) => {
      const edge = (x: number) => 0.96 + climb * x;
      for (let i = 0; i <= 4; i++) {
        const x = 1.27 * i;
        m.box(x, edge(x), 0.12, 0.11, 0, 1.01, iron);
        m.box(x - 0.026, edge(x) - 0.024, 0.17, 0.16, 0.98, 0.08, frozen ? snow : 0xba934f);
      }
      for (const z of [0.31, 0.83])
        m.face(iron, [0, edge(0), z], [5.19, edge(5.19), z], [5.19, edge(5.19), z + 0.076], [0, edge(0), z + 0.076]);
    });
  }
}
