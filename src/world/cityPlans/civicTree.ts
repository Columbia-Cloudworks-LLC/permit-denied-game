import { Masonry } from './districtStone';
import { daylight } from '../../render/lighting';
import { shade } from '../../render/palette';

type Point = [number, number, number];

/** Survey trees are retained as a piece apiece. Generate their shape from
 * the planting coordinates so revisiting a neighborhood never rerolls it. */
export function civicTree(m: Masonry, r: number, h: number, color: number, winter: boolean, spruce = false) {
  const seed = Math.sin(17.73 * m.x + 21.96 * m.y) * 826.154;
  const a = seed - Math.floor(seed);
  const needle = spruce || (winter ? a < 0.61 : a < 0.1);
  const s = needle ? 0.68 + 0.12 * Math.cos(seed * 14) : 0.93 + 0.1 * Math.sin(seed);
  const tree = m.frame(r, r, 0, r * s, r * s, h);
  const light = daylight();
  const shadow = new Masonry(tree.g, tree.x, tree.y, tree.z, 0.22, tree.sx, tree.sy, 1);
  const dx = light.dx * 0.91,
    dy = light.dy * 0.91;
  const p = (u: number, v: number): Point => [u + dx, v + dy, 0.015];
  shadow.face(light.shade, [-.066, -.066, .014], [.066, .066, .014], p(.1, .1), p(-.1, -.1));
  shadow.face(
    light.shade,
    p(-0.69, -0.23),
    p(-0.26, -0.72),
    p(0.49, -0.63),
    p(0.73, -0.18),
    p(0.66, 0.47),
    p(-0.02, 0.76),
    p(-0.68, 0.41)
  );
  shadow.face(
    0x263733,
    [-0.36, -0.08, 0.01],
    [-0.12, -0.31, 0.01],
    [0.25, -0.22, 0.01],
    [0.33, 0.12, 0.01],
    [0.03, 0.3, 0.01],
    [-0.24, 0.27, 0.01]
  );
  // Split trunk with tapered limbs, below the first leaf clusters.
  const fork = (u: Point, v: Point, w: number, c = 0x524537) => {
    const [x, y, z] = u,
      [i, j, k] = v;
    tree.face(
      c,
      [x - w, y + w, z],
      [i - w * 0.28, j + w * 0.28, k],
      [i + w * 0.28, j - w * 0.28, k],
      [x + w, y - w, z]
    );
  };
  const bend = 0.056 * Math.cos(seed),
    knee: Point = [bend, 0, 0.31];
  fork([0, 0, 0], knee, 0.084);
  fork([0.033, -0.034, 0], knee, 0.032, 0x876b4d);
  fork(knee, [0, 0, 0.78], 0.052);
  if (needle) {
    // Shingled boughs lift under fresh snow. Offset lobes keep the sky
    // visible between tiers, especially on the long view across the river.
    for (let i = 0; i < 4; i++) {
      const u = i / 3,
        z = 0.19 + u * 0.53,
        w = (1 - 0.55 * u) * (0.94 + 0.04 * Math.sin(seed + i * 3));
      const tip: Point = [bend * (i - 2), 0.02, z + 0.36 - 0.08 * u];
      const rim: Point[] = [];
      for (let j = 0; j < 11; j++) {
        const f = (j / 10) * 2 - 1;
        const v = Math.sin(j * 13.6 + seed + i * 4.2);
        const d = (j % 2 ? 0.64 + 0.14 * v : 1 + 0.09 * v) * w;
        rim.push([
          (f + Math.sqrt(1 - f * f)) * 0.67 * d,
          (Math.sqrt(1 - f * f) - f) * 0.67 * d,
          z + (j % 2 ? 0.027 : 0) + v * 0.031,
        ]);
      }
      const dark = i % 2 ? 0x22423f : 0x233e39;
      tree.face(dark, tip, ...rim);
      tree.face(i % 2 ? 0x406750 : 0x396454, tip, ...rim.slice(5));
      if (winter) {
        const cap = rim.map(([x, y, z], j): Point => [x * 0.83, y * 0.83, z + 0.049 + 0.021 * Math.cos(j + seed)]);
        tree.face(0xaac2cd, tip, ...cap);
        tree.face(i === 3 ? 0xfaffff : 0xe1eff0, tip, ...cap.slice(4));
      } else tree.face(0x668553, tip, ...rim.slice(6, 9));
    }
    return;
  }
  // The 3D offsets put the far limbs behind the nearer crown.
  const base = winter ? 0x768d94 : color;
  for (let i = 0; i < 6; i++) {
    const angle = i * 1.113 + seed;
    const x = Math.sin(angle) * 0.51,
      y = Math.cos(angle) * 0.51;
    const z = 0.53 + 0.21 * Math.abs(Math.sin(angle * 1.43)) + 0.048 * Math.cos(17 * i + seed);
    const mid: Point = [x * 0.67, y * 0.67, z * 0.77];
    fork(knee, mid, 0.042);
    fork(mid, [x, y, z + 0.11], 0.024);
  }
  const tuft = (x: number, y: number, z: number, w: number, q: number) => {
    const face = (u: number, v: number, b: number): Point => [x + u * w, y + v * w, z + b * w * 0.38];
    const rim = [
      face(-1, 0, -0.1),
      face(-0.81, 0.72, -0.28),
      face(-0.16, 1, -0.63),
      face(0.73, 0.68, -0.48),
      face(1, -0.17, -0.19),
      face(0.37, -1, 0.17),
      face(-0.63, -0.84, 0.24),
    ];
    const cap = face(0.05, -0.11, 0.92),
      left = face(-0.46, 0.53, 0.39),
      right = face(0.72, 0.26, 0.49);
    tree.face(shade(base, 0.68 * q), ...rim);
    tree.face(shade(base, 0.86 * q), rim[0], left, cap, rim[6]);
    tree.face(shade(base, 1.04 * q), left, cap, right, rim[3], rim[2]);
    tree.face(winter ? 0xc8dbdf : shade(base, 1.22 * q), right, cap, rim[5], rim[4], rim[3]);
    tree.face(winter ? 0xeaf4f3 : shade(base, 1.37 * q), rim[6], cap, rim[5]);
    if (winter) tree.face(0xe4f2f6, cap, left, face(-0.06, 0.51, 0.26), right);
  };
  for (let i = 0; i < 6; i++) {
    const angle = i * 1.113 + seed;
    const z = 0.53 + 0.21 * Math.abs(Math.sin(angle * 1.43)) + 0.048 * Math.cos(17 * i + seed);
    tuft(
      Math.sin(angle) * 0.51,
      Math.cos(angle) * 0.51,
      z,
      0.41 + 0.047 * Math.cos(seed + i * 4.8),
      0.92 + 0.12 * Math.sin(angle)
    );
  }
  tuft(bend, 0.02, 0.799, 0.52, 1.06);
}
