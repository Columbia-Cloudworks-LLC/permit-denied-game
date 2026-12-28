import {
  Model,
  Panel,
  both,
  ink,
  steel,
  silver,
  ice,
  red,
  gold,
  lamp,
  blue,
  type Point,
} from './fleetGeometry';
import { shade } from './palette';

const graphite = 0x354758,
  olive = 0x717748,
  sand = 0xb69860,
  teal = 0x166376;

export function commercial(m: Model): boolean {
  const body = m.m.d.id;
  if (body === 'guard-humvee') return humvee(m);
  if (body === 'bus') return bus(m);
  const van = body === 'panel-van',
    tactical = body === 'tactical-van',
    guard = body === 'guard-troop-truck',
    dump = body === 'dot-dump-truck';
  if (!van && !tactical && !guard && !dump && body !== 'box-truck') return false;
  const c = tactical ? (m.alt ? 0x526172 : graphite) : guard ? (m.alt ? sand : olive) : m.paint;
  const rear = van || tactical ? -0.968 : 0.243;
  const a = van ? 0.843 : tactical ? 0.797 : guard ? 0.678 : dump ? 0.76 : 0.927;
  const b = a - (tactical ? 0.136 : 0.107),
    h = guard ? 0.824 : dump ? 0.866 : van ? 0.958 : tactical ? 0.929 : 0.893;
  const low = tactical ? 0.629 : 0.552,
    w = 0.885;
  switch (m.id) {
    case 'frame':
      chassis(m, c, guard || dump || tactical);
      break;
    case 'engine':
      return false;
    case 'cab': {
      // Low snout, tall doghouse, raked A-pillars.
      m.block(rear + 0.004, 0.976, -0.939, 0.939, 0.31, low, c, 0.124);
      m.profile(-w, w, c, [
        [rear, 0.472],
        [a, 0.472],
        [a, low],
        [b, h],
        [rear, h],
      ]);
      if (van || tactical) vanRear(m, c, tactical, h);
      else for (const s of both) cabDoor(m, s, rear, a, b, h, low, c, guard);
      const top = m.top(low);
      for (const s of both) {
        const y = s * 0.625;
        top.rect(a, 0.935, y - 0.025, y + 0.025, shade(c, 1.24));
        if (guard || dump) {
          top.rect(a + 0.03, 0.886, s * 0.305 - 0.142, s * 0.305 + 0.142, ink);
          if (!m.road)
            for (let i = 0; i < 4; i++) {
              const x = a + 0.049 + (i * (0.842 - a)) / 3;
              top.rect(x, x + 0.009, s * 0.305 - 0.14, s * 0.305 + 0.14, steel);
            }
        }
      }
      front(m, 0.976, 0.31, low, tactical || guard);
      if (guard || dump) {
        m.block(0.23, 0.293, -1.007, -0.871, 0.265, h + 0.151, steel, 0.023);
        m.top(h + 0.151).rect(0.238, 0.285, -0.986, -0.892, ink);
      }
      break;
    }
    case 'glass':
      m.screen(a, b, low, h, 0.808, guard || tactical);
      break;
    case 'roof': {
      const cap = tactical ? 0x405266 : van && !m.alt ? 0xefeada : c;
      m.loft(
        m.ring(rear - 0.006, b + 0.034, -0.921, 0.921, h, 0.09),
        m.ring(rear + 0.021, b + 0.015, -0.865, 0.865, h + 0.061, 0.106),
        cap,
      );
      if (van || tactical) vanRoof(m, c, tactical, h + 0.061);
      else if (dump) m.beacon(0.467, -0.496, h + 0.061);
      else
        for (const y of [-0.626, 0, 0.626])
          m.block(b - 0.038, b + 0.021, y - 0.054, y + 0.054, h + 0.058, h + 0.082, gold);
      break;
    }
    case 'side-1':
    case 'side--1': {
      const { s } = m;
      m.block(-0.94, 0.35, s * 0.889 - 0.012, s * 0.889 + 0.012, low, h, c);
      vanSide(m, tactical, h, low, c);
      cabDoor(m, s, 0.35, a, b, h, low, c, false);
      break;
    }
    case 'beacon-1':
    case 'beacon--1': {
      const s = m.s;
      m.block(0.341, 0.471, s * 0.341 - 0.336, s * 0.341 + 0.336, h + 0.061, h + 0.104, steel);
      m.block(
        0.346,
        0.468,
        s * 0.348 - 0.316,
        s * 0.348 + 0.316,
        h + 0.104,
        h + 0.163,
        s > 0 ? 0x3276f7 : red,
        0.042,
      );
      m.top(h + 0.163).rect(0.362, 0.454, s * 0.346 - 0.047, s * 0.346 + 0.047, ice);
      break;
    }
    case 'cargo':
      if (dump) tipper(m, c);
      else if (guard) troopCover(m, c);
      else delivery(m);
      break;
    default:
      return false;
  }
  return true;
}

function chassis(m: Model, c: number, heavy = false) {
  const { d } = m.m;
  m.block(-0.956, 0.958, -0.694, 0.694, 0.122, 0.308, steel, 0.051, ink);
  const x = d.id === 'guard-humvee' ? 0.72 : 0.64,
    r =
      (d.parts.find((p) => p.role === 'wheel')?.length ?? Math.min(0.7, d.height * 0.36)) *
      (heavy ? 1.14 : 1);
  const a = r / d.length + 0.033,
    b = (r * 1.18) / d.height + 0.024;
  for (const s of both) {
    const y = s * 0.855;
    m.block(-x + a, x - a, y - 0.075, y + 0.075, 0.154, 0.333, c);
    const f = m.side(s, 0.93);
    f.rect(-x + a, x - a, 0.162, 0.204, ink);
    if (heavy)
      m.block(
        -x + a + 0.035,
        x - a - 0.035,
        s * 0.933 - 0.068,
        s * 0.933 + 0.068,
        0.105,
        0.168,
        silver,
        0,
        ink,
      );
    for (const e of both) {
      const X = e * x;
      const hoop = (k: number): [number, number][] => [
        [X + a * k, 0.164],
        [X + a * k, b * 0.706],
        [X + a * k * 0.639, b * k],
        [X - a * k * 0.639, b * k],
        [X - a * k, b * 0.706],
        [X - a * k, 0.164],
      ];
      const outside = hoop(1),
        inside = hoop(0.881);
      const arch = m.side(s, 0.952);
      arch.poly(ink, ...inside);
      for (let i = 0; i < 5; i++) {
        arch.poly(heavy ? steel : shade(c, 0.68), inside[i], outside[i], outside[i + 1], inside[i + 1]);
        const p = outside[i],
          q = outside[i + 1];
        m.face(
          [
            [p[0], s * 0.736, p[1]],
            [p[0], s * 0.952, p[1]],
            [q[0], s * 0.952, q[1]],
            [q[0], s * 0.736, q[1]],
          ],
          heavy ? steel : c,
          s < 0,
        );
      }
      if (x + a < 0.956)
        m.block(e > 0 ? x + a : -0.956, e > 0 ? 0.956 : -x - a, y - 0.075, y + 0.075, 0.191, 0.326, c);
    }
  }
  for (const e of both) {
    const t = e * 0.967;
    m.block(
      t - 0.052,
      t + 0.052,
      -0.939,
      0.939,
      0.161,
      0.278,
      heavy ? steel : silver,
      0.085,
      heavy ? ink : steel,
    );
    const f = m.end(e, 1.019);
    f.rect(-0.136, 0.136, 0.179, 0.25, lamp);
    f.rect(-0.101, 0.101, 0.196, 0.216, steel);
    if (e < 0)
      for (const s of both) {
        const y = 0.673 * s;
        f.rect(y - 0.178, y + 0.178, 0.186, 0.253, red);
        f.rect(y - 0.053, y + 0.053, 0.194, 0.245, gold);
      }
  }
}

function front(m: Model, x: number, z: number, h: number, armored = false) {
  const f = m.end(1, x);
  f.rect(-0.808, 0.808, z, h - 0.021, armored ? steel : ink);
  f.slats(-0.438, 0.438, z, h - 0.024, armored ? 4 : 3, armored ? 0x334252 : silver);
  f.rect(-0.082, 0.082, z + 0.068, z + 0.124, ice);
  f.rect(-0.05, 0.05, z + 0.08, z + 0.11, teal);
  for (const s of both) {
    const y = s * 0.646;
    f.rect(y - 0.167, y + 0.167, z + 0.018, h - 0.046, ink);
    f.rect(y - 0.134, y + 0.134, z + 0.075, h - 0.06, lamp);
    f.rect(y - 0.134, y + 0.134, z + 0.031, z + 0.059, gold);
    if (armored) m.block(x, x + 0.049, s * 0.406 - 0.028, s * 0.406 + 0.028, 0.182, h + 0.002, steel, 0, ink);
  }
  m.block(0.88, 0.97, -0.763, 0.763, 0.26, 0.315, steel);
}

function cabDoor(
  m: Model,
  s: number,
  rear: number,
  a: number,
  b: number,
  h: number,
  low: number,
  c: number,
  unit: boolean,
) {
  const pane = m.side(s, 0.885);
  pane.poly(
    ink,
    [rear + 0.024, low + 0.008],
    [a - 0.018, low + 0.008],
    [b - 0.018, h - 0.01],
    [rear + 0.024, h - 0.01],
  );
  pane.poly(
    blue,
    [rear + 0.041, low + 0.036],
    [a - 0.046, low + 0.036],
    [b - 0.027, h - 0.038],
    [rear + 0.041, h - 0.038],
  );
  pane.poly(
    0x517786,
    [rear + 0.052, h - 0.105],
    [b - 0.015, h - 0.105],
    [b - 0.027, h - 0.038],
    [rear + 0.052, h - 0.038],
  );
  const f = m.side(s, 0.939);
  f.rect(rear + 0.012, rear + 0.021, 0.314, low, shade(c, 0.42));
  f.rect(rear + 0.053, rear + 0.132, low - 0.084, low - 0.056, ink);
  if (unit) star(f, rear + 0.155, 0.441, 0.06, 0.089);
  const y = s * 1.039;
  m.block(b - 0.033, b + 0.031, y - 0.074, y + 0.074, low + 0.038, low + 0.205, steel, 0.028, ink);
  m.block(b - 0.024, b + 0.016, s * 0.94 - 0.086, s * 0.94 + 0.086, low + 0.054, low + 0.083, steel);
}

function star(f: Panel, x: number, z: number, w: number, h: number) {
  for (let i = 0; i < 5; i++) {
    const p = (j: number, k: number): [number, number] => [
      x + w * k * Math.sin(((2 * i + j) * Math.PI) / 5),
      z + h * k * Math.cos(((2 * i + j) * Math.PI) / 5),
    ];
    f.poly(lamp, [x, z], p(1, 0.441), p(0, 1), p(-1, 0.441));
  }
}

function vanRear(m: Model, c: number, tactical: boolean, h: number) {
  const f = m.end(-1, 0.968);
  f.rect(-0.799, 0.799, 0.312, h - 0.031, ink);
  for (const s of both) {
    const y = s * 0.364;
    f.rect(y - 0.349, y + 0.349, 0.337, h - 0.05, shade(c, 0.79));
    f.pane(y - 0.28, y + 0.28, tactical ? 0.738 : 0.597, h - 0.102);
    f.rect(s * 0.751 - 0.046, s * 0.751 + 0.046, 0.355, 0.66, red);
    f.rect(s * 0.751 - 0.046, s * 0.751 + 0.046, 0.535, 0.59, gold);
    f.rect(s * 0.643 - 0.045, s * 0.643 + 0.045, 0.351, 0.387, steel);
  }
  f.rect(-0.014, 0.014, 0.313, h - 0.005, ink);
  m.end(-1, 0.968).rect(-0.021, 0.021, 0.563, h - 0.045, ink);
  f.rect(-0.227, -0.036, 0.477, 0.517, ink);
  if (tactical) m.block(-1.009, -0.962, -0.759, 0.759, 0.248, 0.305, steel);
}

function vanSide(m: Model, tactical: boolean, h: number, z: number, c: number) {
  const f = m.side(m.s, 0.901),
    k = m.side(m.s, 0.939);
  if (tactical) {
    f.rect(-0.924, 0.338, 0.62, 0.675, ice);
    for (let i = 0; i < 3; i++) {
      const x = -0.886 + i * 0.403;
      f.pane(x, x + 0.311, 0.71, h - 0.083, false);
      k.rect(x, x + 0.353, 0.321, z - 0.03, ink);
      k.rect(x + 0.009, x + 0.344, 0.34, z - 0.043, 0x354656);
      k.rect(x + 0.147, x + 0.21, z - 0.103, z - 0.068, silver);
    }
    for (const x of [-0.76, -0.51, -0.26, -0.01, 0.24]) f.rect(x, x + 0.023, 0.682, h - 0.027, steel);
  } else {
    const a = m.alt ? 0xe6ad4e : teal;
    f.rect(-0.911, -0.06, 0.814, 0.849, steel);
    f.rect(-0.896, -0.083, 0.826, 0.841, silver);
    k.rect(-0.894, 0.349, 0.433, 0.532, a);
    k.rect(-0.894, 0.349, 0.386, 0.415, m.alt ? ice : 0xe06136);
    // Two swept parcel arrows above the belt.
    for (const x of [-0.696, -0.503]) {
      f.poly(a, [x, 0.598], [x + 0.111, 0.598], [x + 0.232, 0.782], [x + 0.121, 0.782]);
      f.poly(a, [x, 0.598], [x + 0.111, 0.598], [x + 0.052, 0.689], [x - 0.059, 0.689]);
    }
    f.rect(-0.2, 0.231, 0.627, 0.682, a);
    f.rect(-0.167, 0.131, 0.705, 0.742, m.alt ? ice : 0xe06136);
    f.rect(0.251, 0.314, 0.588, 0.616, ink);
  }
  for (const x of [-0.325, 0.336]) {
    f.rect(x, x + 0.008, z, h - 0.027, shade(c, 0.48));
    k.rect(x, x + 0.008, 0.314, z, shade(c, 0.48));
  }
}

function vanRoof(m: Model, c: number, tactical: boolean, z: number) {
  if (tactical) {
    m.drum(-0.22, 0, 0.43, z, z + 0.049, ink);
    m.drum(-0.22, 0, 0.365, z + 0.049, z + 0.089, steel);
    const f = m.top(z + 0.089);
    f.disc(-0.22, 0, 0.285 / m.ratio, 0.285, shade(c, 1.19));
    f.rect(-0.261, -0.237, -0.147, 0.147, silver);
    if (m.alt) {
      m.drum(-0.74, -0.43, 0.144, z, z + 0.098, steel);
      m.drum(-0.74, -0.43, 0.036, z + 0.098, z + 0.411, ink, 6);
    } else m.top(z).slats(-0.836, -0.56, -0.529, 0.529, 5);
    for (const s of both) m.block(-0.872, 0.266, s * 0.717 - 0.033, s * 0.717 + 0.033, z, z + 0.042, steel);
    return;
  }
  const lid = m.top(z);
  for (let i = -2; i <= 2; i++) {
    const y = i * 0.247;
    lid.rect(-0.859, 0.308, y - 0.035, y + 0.035, shade(c, 0.917));
    lid.rect(-0.854, 0.303, y - 0.003, y + 0.035, shade(c, 1.19));
  }
  if (m.alt) {
    for (const x of [-0.711, 0.253]) m.block(x - 0.036, x + 0.036, -0.944, 0.944, z, z + 0.07, steel);
    for (const y of [-0.64, 0.021]) m.block(-0.964, 0.597, y - 0.042, y + 0.042, z + 0.07, z + 0.144, gold);
    for (let i = 0; i < 10; i++) {
      const x = -0.865 + i * 0.153;
      m.block(x - 0.018, x + 0.018, -0.608, -0.01, z + 0.074, z + 0.119, silver);
    }
  } else m.block(-0.708, -0.452, -0.288, 0.288, z, z + 0.053, ice, 0.069, silver);
}

function delivery(m: Model) {
  const f = m.end(-1, 0.981),
    c = m.alt ? ice : 0xf7e4b0,
    accent = m.alt ? teal : 0xbb4129;
  m.block(-0.981, 0.186, -0.971, 0.971, 0.319, 1.076, c, 0.032);
  m.block(-0.99, 0.204, -0.984, 0.984, 1.076, 1.11, m.alt ? ice : 0xf7eacf, 0.031, silver);
  for (let i = 0; i < 5; i++) {
    const x = -0.877 + i * 0.236;
    m.top(1.11).rect(x, x + 0.014, -0.911, 0.911, shade(c, 0.862));
  }
  for (const s of both) {
    const wall = m.side(s, 0.971);
    for (const x of [-0.94, 0.114]) wall.rect(x, x + 0.05, 0.322, 1.071, silver);
    wall.rect(-0.943, 0.151, 0.356, 0.397, ice);
    wall.rect(-0.889, 0.113, 0.463, 0.558, accent);
    wall.rect(-0.889, 0.113, 0.566, 0.594, ink);
    // Open carton and two bars of type.
    const x = -0.653;
    wall.poly(ink, [x - 0.135, 0.86], [x, 0.78], [x + 0.135, 0.86], [x, 0.936]);
    wall.poly(accent, [x - 0.128, 0.717], [x - 0.009, 0.64], [x - 0.009, 0.76], [x - 0.128, 0.834]);
    wall.poly(accent, [x + 0.009, 0.64], [x + 0.128, 0.717], [x + 0.128, 0.834], [x + 0.009, 0.76]);
    wall.rect(-0.442, -0.009, 0.783, 0.866, accent);
    wall.rect(-0.442, -0.113, 0.703, 0.749, ink);
    wall.rect(-0.911, -0.852, 0.985, 1.038, gold);
    if (!m.road)
      for (let i = 0; i < 8; i++) {
        const x = -0.864 + i * 0.122;
        wall.rect(x, x + 0.056, 0.364, 0.392, red);
      }
  }
  f.rect(-0.871, 0.871, 0.329, 1.037, steel);
  for (let i = 0; i < 8; i++) {
    const z = 0.374 + i * 0.078;
    f.rect(-0.79, 0.79, z, z + 0.068, silver);
  }
  f.rect(-0.094, 0.094, 0.354, 0.621, ink);
  f.rect(-0.051, 0.051, 0.39, 0.583, ice);
  m.block(-1.047, -0.947, -0.944, 0.944, 0.257, 0.334, silver);
  if (m.alt) {
    m.block(0.185, 0.318, -0.545, 0.545, 0.958, 1.126, ice, 0.068);
    m.end(1, 0.318).slats(-0.462, 0.462, 0.98, 1.097, 3);
  } else {
    // Over-cab storage peak.
    m.profile(-0.843, 0.843, c, [
      [0.174, 0.968],
      [0.607, 0.968],
      [0.534, 1.108],
      [0.174, 1.108],
    ]);
    for (const s of both) m.side(s, 0.843).rect(0.205, 0.502, 1.003, 1.042, accent);
  }
}

function tipper(m: Model, c: number) {
  // Hollow hopper. The slanting outer panels, braces and their inner
  // faces share one slope so that the whole body tips with its mount.
  m.block(-0.982, 0.173, -0.814, 0.814, 0.298, 0.431, steel, 0.07);
  const y = (z: number) => 0.786 + (z - 0.393) * 0.375;
  for (const s of both) {
    const f = new Panel(m, (x, z) => [x, s * y(z), z], s > 0);
    f.rect(-0.981, 0.171, 0.393, 0.928, shade(c, 0.756));
    const inside = new Panel(m, (x, z) => [x, s * (y(z) - 0.058), z], s < 0);
    inside.rect(-0.981, 0.171, 0.393, 0.928, 0x805333);
    for (let i = 0; i <= 5; i++) {
      const x = -0.974 + i * 0.216;
      f.rect(x, x + 0.059, 0.4, 0.926, shade(c, 0.521));
      f.rect(x + 0.016, x + 0.063, 0.4, 0.926, c);
    }
    m.block(-0.999, 0.186, s * 0.973 - 0.057, s * 0.973 + 0.057, 0.911, 0.955, c);
  }
  m.block(0.121, 0.192, -0.997, 0.997, 0.394, 1.016, c);
  m.block(0.118, 0.311, -0.997, 0.997, 1.016, 1.054, c);
  m.block(-0.993, -0.938, -0.955, 0.955, 0.382, 0.938, c);
  const f = m.end(-1, 0.993);
  for (let i = -2; i <= 2; i++) {
    const y = i * 0.357;
    f.rect(y - 0.143, y + 0.143, 0.482, 0.847, shade(c, 0.51));
    f.rect(y - 0.104, y + 0.119, 0.523, 0.831, shade(c, 0.704));
  }
  for (const s of both) m.block(-1.023, -0.962, s * 0.725 - 0.065, s * 0.725 + 0.065, 0.759, 0.949, steel);
  bulk(
    m,
    -0.952,
    0.125,
    -0.84,
    0.84,
    0.721,
    0.196,
    m.alt ? [0xadbfc5, ice, 0xf9f5e7, 0xa4a8b0] : [0x565965, 0x89897e, 0xb1a792, 0x737973],
  );
  if (m.alt) m.block(-1.11, -0.995, -0.326, 0.326, 0.29, 0.515, steel, 0.076);
  else m.block(0.021, 0.124, -0.99, 0.99, 0.926, 1.006, graphite, 0.055);
}

export function bulk(
  m: Model,
  a: number,
  b: number,
  l: number,
  r: number,
  z: number,
  h: number,
  tones: number[],
) {
  const n = 6,
    k = 4;
  const point = (i: number, j: number): Point => {
    const edge = i === 0 || i === n || j === 0 || j === k;
    const u = i / n,
      v = j / k;
    return [
      a + (b - a) * u,
      l + (r - l) * v,
      z + (edge ? 0 : h * (0.579 + 0.21 * Math.sin(i * 8 + j * 35) + 0.27 * Math.cos(i * 4 - j * 3))),
    ];
  };
  for (let i = 0; i < n; i++)
    for (let j = 0; j < k; j++) {
      const p = point(i, j),
        q = point(i + 1, j),
        s = point(i + 1, j + 1),
        t = point(i, j + 1);
      m.face([p, q, s], tones[(i * 3 + j * 7) % 4]);
      m.face([p, s, t], tones[(i * 7 + j * 6 + 1) % 4]);
    }
  for (const s of both) {
    const y = s < 0 ? l : r,
      x = s < 0 ? a : b;
    m.side(s, s * y).rect(a, b, z - h * 1.56, z, tones[0]);
    m.end(s, s * x).rect(l, r, z - h * 1.56, z, tones[0]);
  }
}

function troopCover(m: Model, c: number) {
  m.block(-0.983, 0.163, -0.915, 0.915, 0.33, 0.579, c, 0.036);
  m.top(0.579).rect(-0.935, 0.116, -0.817, 0.817, ink);
  for (const s of both) {
    m.block(-0.974, 0.151, s * 0.82 - 0.11, s * 0.82 + 0.11, 0.558, 0.667, 0x896948);
    const f = m.side(s, 0.915);
    for (let j = 0; j <= 6; j++) {
      const a = -0.936 + j * 0.168;
      f.rect(a, a + 0.022, 0.36, 0.578, shade(c, 0.49));
    }
  }
  m.block(-1.062, -0.952, -0.536, 0.536, 0.233, 0.328, steel);
  // Bows run over the cargo bed. Leave the rear mouth open under a rolled flap.
  const cloth = m.alt ? 0xb59971 : 0x868260;
  const section = (x: number, k: number): Point[] =>
    [
      [-0.929, 0.564],
      [-0.929, 0.898],
      [-0.805, 0.987],
      [-0.469, 1.039],
      [0, 1.064],
      [0.469, 1.039],
      [0.805, 0.987],
      [0.929, 0.898],
      [0.929, 0.564],
    ].map(([y, h]) => [x, y * k, h * k]);
  const span = (x: number, t: number, k: number, strap: boolean) => {
    const a = section(x, k),
      b = section(t, k);
    for (let i = 0; i < a.length - 1; i++) {
      m.face(
        [a[i], b[i], b[i + 1], a[i + 1]],
        strap ? shade(c, 0.649) : shade(cloth, [0.68, 0.94, 1.132, 1.23, 1.11, 0.987, 0.84, 0.61][i]),
      );
      if (m.alt || !strap) m.face([a[i], a[i + 1], b[i + 1], b[i]], 0x36382e);
    }
  };
  if (!m.alt) {
    span(-0.974, 0.136, 1, false);
    const front = section(0.136, 1);
    m.face(front, c, true);
    m.block(-1.003, -0.946, -0.809, 0.809, 0.92, 1.005, 0x736a49, 0.048);
    m.end(-1, 0.974).poly(
      shade(cloth, 0.72),
      [-0.787, 0.974],
      [0.787, 0.974],
      [0.414, 1.043],
      [0, 1.06],
      [-0.414, 1.043],
    );
  } else m.block(0.084, 0.136, -0.901, 0.901, 0.592, 0.859, c);
  for (let j = 0; j <= 4; j++) {
    const x = -0.978 + j * 0.27;
    span(x, x + 0.034, 1.006, true);
  }
}

function bus(m: Model) {
  const school = !m.alt,
    c = school ? m.paint : ice;
  const a = school ? 0.827 : 0.977,
    b = school ? 0.787 : 0.921;
  const side = m.s;
  const width = 0.935;
  switch (m.id) {
    case 'frame':
      chassis(m, c);
      break;
    case 'engine':
      return false;
    case 'cab': {
      m.profile(-width, width, c, [
        [-0.982, 0.295],
        [a, 0.295],
        [a, 0.516],
        [b, 0.958],
        [-0.982, 0.958],
      ]);
      const f = m.end(-1, 0.982);
      f.rect(-0.886, 0.886, 0.446, 0.923, ink);
      for (const s of both) {
        const y = s * 0.613;
        f.pane(y - 0.202, y + 0.202, 0.534, 0.816);
        f.disc(y, 0.372, 0.082, 0.069, red);
        f.disc(y, 0.871, 0.068, 0.046, school ? red : gold);
      }
      if (school) {
        f.rect(-0.354, 0.354, 0.317, 0.911, shade(c, 0.84));
        f.pane(-0.311, 0.311, 0.546, 0.789);
        m.block(0.795, 0.987, -0.873, 0.873, 0.285, 0.52, c, 0.058);
        front(m, 0.987, 0.292, 0.52);
      } else {
        f.slats(-0.39, 0.39, 0.488, 0.842, 5);
        front(m, 0.977, 0.305, 0.509);
      }
      for (const s of both)
        m.block(b - 0.034, b + 0.028, s * 1.012 - 0.081, s * 1.012 + 0.081, 0.625, 0.813, steel, 0.026, ink);
      break;
    }
    case 'roof': {
      m.loft(
        m.ring(-0.989, b + 0.026, -0.973, 0.973, 0.958, 0.062),
        m.ring(-0.957, b + 0.005, -0.837, 0.837, 1.025, 0.117),
        school ? 0xffc542 : ice,
      );
      const lid = m.top(1.025);
      for (let j = 0; j < 8; j++) {
        const x = -0.909 + j * 0.224;
        lid.rect(x, x + 0.009, -0.769, 0.769, school ? 0xd69a24 : silver);
      }
      if (school)
        for (const x of [-0.526, 0.318]) {
          m.block(x - 0.094, x + 0.094, -0.304, 0.304, 1.025, 1.056, steel, 0.038);
          m.block(x - 0.083, x + 0.083, -0.264, 0.264, 1.056, 1.085, ice, 0.048);
        }
      else {
        m.block(-0.469, 0.299, -0.521, 0.521, 1.025, 1.116, silver, 0.125);
        for (const x of [-0.318, -0.081, 0.156]) m.fan(x, 0, 0.333, 1.116);
      }
      break;
    }
    case 'glass': {
      const x = (z: number) => a - ((z - 0.516) * (a - b)) / 0.442;
      m.screen(a, x(0.813), 0.516, 0.813, 0.917, true);
      const d = new Panel(m, (u, z) => [x(z), u, z]);
      d.rect(-0.89, 0.89, 0.813, 0.942, ink);
      d.rect(-0.46, 0.46, 0.851, 0.902, school ? gold : 0xe67922);
      for (const y of [-0.73, -0.559, 0.559, 0.73])
        d.disc(y, 0.876, 0.077, 0.046, school && Math.abs(y) > 0.66 ? red : gold, 8);
      break;
    }
    case 'side-1':
    case 'side--1': {
      const y = side * 0.943;
      m.block(-0.971, b - 0.006, y - 0.011, y + 0.011, 0.311, 0.936, c);
      const f = m.side(side, 0.954);
      for (const z of [0.337, 0.46, 0.833]) f.rect(-0.97, b - 0.008, z, z + 0.037, school ? ink : teal);
      if (!school) f.rect(-0.971, b - 0.009, 0.382, 0.433, red);
      if (school && side < 0) {
        f.disc(0.285, 0.507, 0.062, 0.139, ice, 8);
        f.disc(0.285, 0.507, 0.054, 0.122, red, 8);
        f.rect(0.244, 0.326, 0.497, 0.518, ice);
      }
      break;
    }
    case 'windows-1':
    case 'windows--1': {
      const f = m.side(side, 0.954);
      const dx = (b + 0.914) / 9;
      for (let i = 0; i < 9; i++) {
        const x = -0.937 + i * dx;
        if (side > 0 && (i === 8 || (!school && i === 4))) {
          m.block(x, x + dx, side * 0.959 - 0.012, side * 0.959 + 0.012, 0.161, 0.864, ink);
          const door = m.side(side, 0.971);
          for (let k = 0; k < 2; k++) {
            const u = x + k * dx * 0.5;
            door.pane(u + 0.008, u + dx * 0.5 - 0.008, 0.223, 0.815, false);
          }
          door.rect(x, x + dx, 0.164, 0.198, gold);
        } else {
          f.pane(x, x + dx - 0.011, 0.536, 0.818, i % 2 === 1);
          if (school) f.rect(x, x + dx - 0.011, 0.697, 0.714, ink);
        }
      }
      break;
    }
    default:
      return false;
  }
  return true;
}

function humvee(m: Model) {
  const { id, s } = m,
    c = m.alt ? sand : olive;
  switch (id) {
    case 'frame':
      chassis(m, c, true);
      break;
    case 'engine':
      return false;
    case 'tub':
      m.block(-0.955, 0.956, -0.946, 0.946, 0.243, 0.513, c, 0.079);
      break;
    case 'cab':
      m.profile(-0.88, 0.88, c, [
        [-0.428, 0.318],
        [0.352, 0.318],
        [0.352, 0.592],
        [0.254, 0.934],
        [-0.428, 0.934],
      ]);
      for (const side of both) {
        const f = m.side(side, 0.946);
        for (const x of [-0.403, -0.036]) {
          f.rect(x, x + 0.008, 0.267, 0.51, ink);
          f.rect(x + 0.045, x + 0.108, 0.437, 0.458, ink);
        }
        star(f, 0.183, 0.384, 0.061, 0.092);
      }
      break;
    case 'windows-1':
    case 'windows--1': {
      const f = m.side(s, 0.88);
      f.pane(-0.389, -0.061, 0.625, 0.886);
      f.pane(-0.023, 0.224, 0.625, 0.886);
      break;
    }
    case 'glass':
      m.screen(0.352, 0.254, 0.592, 0.934, 0.839, true);
      break;
    case 'hood':
      m.block(0.307, 0.965, -0.904, 0.904, 0.433, 0.593, c, 0.075);
      for (const side of both) {
        const t = m.top(0.593),
          y = 0.36 * side;
        t.slats(0.449, 0.748, y - 0.222, y + 0.222, 5, olive);
        m.block(0.369, 0.929, side * 0.902 - 0.076, side * 0.902 + 0.076, 0.467, 0.543, c, 0.046);
        m.block(0.262, 0.344, side * 0.996 - 0.076, side * 0.996 + 0.076, 0.596, 0.749, steel, 0, ink);
      }
      break;
    case 'grille': {
      m.block(0.954, 1.008, -0.868, 0.868, 0.264, 0.578, c);
      const f = m.end(1, 1.008);
      for (let i = -3; i <= 3; i++) f.rect(i * 0.135 - 0.036, i * 0.135 + 0.036, 0.291, 0.545, ink);
      for (const y of [-0.685, 0.685]) {
        f.disc(y, 0.432, 0.136, 0.129, ink);
        f.disc(y, 0.432, 0.093, 0.094, lamp);
      }
      break;
    }
    case 'slant-back': {
      if (m.alt) {
        m.block(-0.934, -0.423, -0.855, 0.855, 0.493, 0.541, ink);
        for (const side of both)
          m.block(-0.942, -0.428, side * 0.841 - 0.045, side * 0.841 + 0.045, 0.487, 0.703, c);
        m.block(-0.955, -0.912, -0.884, 0.884, 0.458, 0.704, c);
      } else {
        m.profile(-0.874, 0.874, c, [
          [-0.954, 0.359],
          [-0.424, 0.359],
          [-0.424, 0.938],
          [-0.954, 0.59],
        ]);
        const rear = new Panel(m, (x, y) => [x, y, 0.59 + ((x + 0.954) * 0.348) / 0.53]);
        rear.pane(-0.818, -0.544, -0.581, 0.581);
        for (const y of [-0.705, 0.705]) rear.rect(-0.914, -0.455, y - 0.021, y + 0.021, shade(c, 0.57));
      }
      const r = m.end(-1, m.alt ? 0.955 : 0.954);
      r.rect(-0.221, 0.221, 0.432, 0.461, ink);
      for (const y of [-0.708, 0.708]) r.rect(y - 0.09, y + 0.09, 0.427, 0.513, red);
      break;
    }
    case 'roof':
      m.block(-0.451, 0.269, -0.911, 0.911, 0.934, 0.996, c, 0.057);
      break;
    case 'hatch':
      m.drum(-0.089, 0, 0.49, 0.996, 1.054, ink, 16);
      m.drum(-0.089, 0, 0.432, 1.054, 1.103, c, 16);
      m.top(1.103).disc(-0.089, 0, 0.183, 0.327, shade(c, 0.683));
      m.block(-0.133, -0.087, -0.21, 0.21, 1.103, 1.135, silver);
      break;
    default:
      return false;
  }
  return true;
}
