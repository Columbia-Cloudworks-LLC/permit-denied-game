import { Model, Panel, both, ink, steel, silver, ice, red, gold, lamp, type Point } from './fleetGeometry';
import { shade } from './palette';

export function infrastructure(m: Model): boolean {
  const body = m.m.d.id;
  if (body === 'state-ferry') return ferry(m);
  if (body === 'monorail-car') return monorail(m);
  if (body !== 'freight-locomotive' && body !== 'boxcar' && body !== 'tank-car') return false;
  if (m.m.p.shape === 'wheel') {
    bogie(m);
    return true;
  }
  if (m.id === 'engine') {
    m.block(-0.453, 0.453, -0.554, 0.554, 0.079, 0.206, steel, 0.086, ink);
    return true;
  }
  if (m.id === 'frame') {
    m.block(-0.966, 0.966, -0.925, 0.925, 0.191, 0.62 / m.height, steel, 0.052, ink);
    for (const s of both) {
      const x = s * 0.976;
      m.block(x - 0.057, x + 0.057, -0.184, 0.184, 0.158, 0.242, steel, 0.028);
      const f = m.side(s, 0.925);
      f.rect(-0.936, 0.936, 0.213, 0.241, steel);
      for (let i = 0; i < 8; i++) {
        const a = -0.891 + i * 0.237;
        f.rect(a, a + 0.081, 0.214, 0.24, gold);
      }
    }
    return true;
  }
  if (body === 'tank-car') return tank(m);
  if (body === 'boxcar') return boxcar(m);
  return locomotive(m);
}

function bogie(m: Model) {
  const x = Math.sign(m.m.p.x) * 0.68,
    s = m.s,
    z = 0.222 / m.height;
  const a = 0.448 / m.m.d.length,
    y = 0.751 * s;
  m.block(x - 0.208, x + 0.208, y - 0.134, y + 0.134, z * 0.716, z * 1.932, steel, 0.048, ink);
  const f = m.side(s, 0.893);
  for (const u of [x - 0.111, x + 0.111]) {
    f.disc(u, z, a, z, ink);
    f.disc(u, z, a * 0.779, z * 0.764, steel);
    f.disc(u, z, a * 0.485, z * 0.477, ink);
    f.disc(u, z, a * 0.24, z * 0.252, silver, 8);
  }
  f.rect(x - 0.106, x + 0.106, z * 0.929, z * 1.463, steel);
  f.slats(x - 0.054, x + 0.054, z * 0.786, z * 1.512, 2, silver);
}

function locomotive(m: Model) {
  const { id, paint: c, s } = m;
  const stripe = m.alt ? gold : 0xb73825;
  switch (id) {
    case 'hood':
      m.block(-0.47, 0.84, -0.625, 0.625, 0.27, 0.843, c, 0.058);
      m.loft(m.ring(-0.464, 0.84, -0.625, 0.625, 0.843), m.ring(-0.423, 0.811, -0.514, 0.514, 0.905), c);
      for (const side of both) {
        const f = m.side(side, 0.625);
        f.rect(-0.433, 0.799, 0.344, 0.433, stripe);
        f.rect(-0.433, 0.799, 0.434, 0.46, ice);
        for (let i = 0; i < 5; i++) {
          const x = -0.394 + i * 0.231;
          f.slats(x, x + 0.181, 0.614, 0.792, 4);
          f.rect(x, x + 0.007, 0.47, 0.593, shade(c, 0.61));
          f.rect(x + 0.029, x + 0.063, 0.519, 0.54, steel);
        }
      }
      for (const x of [-0.231, 0.079]) m.fan(x, 0, 0.462, 0.905);
      m.top(0.905).slats(0.529, 0.748, -0.398, 0.398, 6);
      m.end(1, 0.84).slats(-0.394, 0.394, 0.526, 0.787, 4);
      break;
    case 'stack':
      m.block(0.275, 0.478, -0.364, 0.364, 0.905, 0.955, steel, 0.088);
      for (const x of [0.331, 0.425]) {
        m.drum(x, 0, 0.163, 0.955, 1.039, ink, 8);
        m.top(1.039).disc(x, 0, 0.027, 0.104, steel, 8);
      }
      break;
    case 'walkway-1':
    case 'walkway--1': {
      m.block(-0.468, 0.948, s * 0.799 - 0.183, s * 0.799 + 0.183, 0.269, 0.304, steel);
      const f = m.side(s, 0.971);
      for (let i = 0; i <= 6; i++) {
        const x = -0.433 + i * 0.221;
        f.rect(x, x + 0.013, 0.303, 0.493, ice);
      }
      f.rect(-0.439, 0.91, 0.479, 0.502, lamp);
      new Panel(m, (x, z) => [x, s * 0.965, z], s < 0).rect(-0.439, 0.91, 0.479, 0.502, lamp);
      break;
    }
    case 'nose': {
      m.block(0.826, 0.976, -0.772, 0.772, 0.287, 0.527, c, 0.119);
      m.block(0.962, 1.01, -0.967, 0.967, 0.101, 0.323, steel, 0.103, ink);
      for (const k of both) {
        const stripeSide = new Panel(m, (u, z) => [0.976, k * u, z], k < 0);
        stripeSide.poly(stripe, [0, 0.309], [0.639, 0.414], [0.639, 0.509], [0, 0.4]);
        const t = m.end(1, 1.01);
        t.disc(k * 0.653, 0.245, 0.092, 0.056, lamp);
      }
      m.end(1, 0.84).disc(0, 0.713, 0.188, 0.093, ink);
      m.end(1, 0.84).disc(0, 0.713, 0.132, 0.069, lamp);
      break;
    }
    case 'cab':
      m.block(-0.892, -0.446, -0.962, 0.962, 0.27, 0.94, c, 0.079);
      for (const side of both) {
        const f = m.side(side, 0.962);
        f.rect(-0.859, -0.469, 0.344, 0.433, stripe);
        f.rect(-0.859, -0.469, 0.434, 0.46, ice);
        f.pane(-0.826, -0.516, 0.642, 0.893);
        f.rect(-0.699, -0.683, 0.654, 0.881, ink);
        f.rect(-0.797, -0.574, 0.503, 0.583, ink);
        for (let i = 0; i < 4; i++) f.rect(-0.773 + 0.05 * i, -0.741 + 0.05 * i, 0.517, 0.569, lamp);
      }
      m.end(-1, 0.892).pane(-0.826, 0.826, 0.62, 0.89);
      m.block(-0.968, -0.889, -0.847, 0.847, 0.284, 0.538, c, 0.072);
      for (const y of [-0.574, 0.574]) m.end(-1, 0.968).disc(y, 0.42, 0.126, 0.075, red);
      break;
    case 'glass':
      m.end(1, -0.446).pane(-0.867, 0.867, 0.666, 0.908);
      m.end(1, -0.446).rect(-0.044, 0.044, 0.666, 0.908, ink);
      break;
    case 'roof':
      m.block(-0.924, -0.397, -1, 1, 0.94, 1.014, m.alt ? c : graphite, 0.085);
      m.beacon(-0.701, -0.611, 1.014);
      break;
    default:
      return false;
  }
  return true;
}

const graphite = 0x394b59;

function boxcar(m: Model) {
  const { id, alt, paint: c, s } = m;
  const w = alt ? 0.301 : 0.212;
  switch (id) {
    case 'body': {
      m.block(-0.953, 0.953, -0.898, 0.898, 0.274, 0.936, c);
      for (const e of both) {
        const f = m.side(e, 0.898);
        for (const u of [-0.905, -0.771, -0.639, -0.51, -0.38, 0.38, 0.51, 0.639, 0.771, 0.905]) {
          m.block(u - 0.013, u + 0.013, e * 0.908 - 0.031, e * 0.908 + 0.031, 0.281, 0.934, shade(c, 1.189));
        }
        for (const z of [0.306, 0.875]) f.rect(-0.95, 0.95, z, z + 0.032, shade(c, 0.511));
        m.block(-0.88, -0.545, e * 0.948 - 0.012, e * 0.948 + 0.012, 0.604, 0.786, 0xefe4c3);
        const plate = m.side(e, 0.96);
        for (let i = 0; i < 5; i++) {
          const x = -0.861 + i * 0.062;
          plate.rect(x, x + 0.046, 0.645, 0.739, ink);
          if (i !== 1) plate.rect(x + 0.013, x + 0.031, 0.662, 0.714, lamp);
        }
        f.rect(0.539, 0.614, 0.387, 0.449, ice);
        const end = m.end(e, 0.953);
        for (let i = 0; i < 6; i++) {
          const z = 0.377 + i * 0.086;
          end.rect(-0.823, 0.823, z, z + 0.022, shade(c, 0.669));
        }
        for (const y of [0.384, 0.718]) end.rect(y - 0.029, y + 0.029, 0.287, 0.931, steel);
        for (let j = 0; j < 6; j++) {
          const z = 0.316 + j * 0.111;
          end.rect(0.389, 0.708, z, z + 0.018, silver);
        }
        end.disc(-0.384, 0.566, 0.221, 0.131, ink);
        end.disc(-0.384, 0.566, 0.179, 0.106, gold);
        end.disc(-0.384, 0.566, 0.113, 0.069, steel);
      }
      break;
    }
    case 'door-1':
    case 'door--1': {
      m.block(-w, w, s * 0.933 - 0.034, s * 0.933 + 0.034, 0.318, 0.892, shade(c, 0.667));
      const f = m.side(s, 0.967);
      f.rect(-w + 0.014, w - 0.014, 0.353, 0.855, shade(c, 0.833));
      for (let i = 0; i < 5; i++) {
        const z = 0.383 + i * 0.092;
        f.rect(-w + 0.026, w - 0.026, z, z + 0.026, shade(c, 0.509));
      }
      for (const x of [-w + 0.049, w - 0.071]) f.rect(x, x + 0.026, 0.334, 0.873, steel);
      f.rect(-0.074, 0.076, 0.572, 0.612, silver);
      for (const z of [0.317, 0.889])
        m.block(-w - 0.044, w + 0.241, s * 0.946 - 0.04, s * 0.946 + 0.04, z, z + 0.031, steel);
      break;
    }
    case 'roof':
      m.profile(-0.967, 0.967, alt ? ice : 0xba6747, [
        [-0.966, 0.932],
        [0.966, 0.932],
        [0.966, 0.983],
        [-0.966, 0.983],
      ]);
      for (let i = 0; i < 10; i++) {
        const x = -0.916 + i * 0.201;
        m.block(x, x + 0.021, -0.954, 0.954, 0.983, 1.013, alt ? silver : 0xd57a53);
      }
      for (const y of [-0.894, 0.894]) m.top(0.983).rect(-0.949, 0.949, y - 0.028, y + 0.028, shade(c, 0.811));
      break;
    default:
      return false;
  }
  return true;
}

function tank(m: Model) {
  const { id, alt } = m,
    base = alt ? 0xc9d5dc : 0x394951;
  const point = (i: number, x: number, k: number): Point => {
    const a = (i * Math.PI) / 8;
    return [x, 0.869 * Math.cos(a) * k, 0.621 + 0.339 * Math.sin(a) * k];
  };
  function shell(a: number, b: number, u: number, w: number, c: number) {
    for (let i = 0; i < 16; i++) {
      const t = ((i + 0.5) * Math.PI) / 8;
      const tint = shade(c, 0.748 + 0.36 * Math.sin(t) - 0.115 * Math.cos(t));
      m.face([point(i, a, u), point(i + 1, a, u), point(i + 1, b, w), point(i, b, w)], tint);
    }
  }
  switch (id) {
    case 'tank': {
      shell(-0.826, 0.826, 1, 1, base);
      for (const x of [-0.717, -0.386, 0.386, 0.717])
        shell(x - 0.013, x + 0.013, 1.009, 1.009, alt ? steel : silver);
      for (const e of both) {
        const f = m.side(e, 0.887);
        for (const x of [-0.075, 0.075]) {
          f.rect(x - 0.009, x + 0.009, 0.315, 0.991, silver);
          m.block(x - 0.009, x + 0.009, e * 0.724 - 0.166, e * 0.724 + 0.166, 0.962, 0.99, silver);
        }
        for (let j = 0; j < 7; j++) {
          const z = 0.325 + j * 0.095;
          f.rect(-0.076, 0.076, z, z + 0.014, ice);
        }
        for (const x of [-0.554, 0.554]) {
          f.poly(ice, [x, 0.516], [x + 0.065, 0.617], [x, 0.718], [x - 0.065, 0.617]);
          f.poly(alt ? teal : red, [x, 0.546], [x + 0.048, 0.617], [x, 0.69], [x - 0.048, 0.617]);
        }
      }
      break;
    }
    case 'head-1':
    case 'head--1': {
      const e = Math.sign(m.m.p.x);
      for (const [x, t, u, w] of [
        [0.826, 0.895, 1, 0.853],
        [0.895, 0.946, 0.853, 0.441],
        [0.946, 0.953, 0.441, 0.117],
      ]) {
        if (e > 0) shell(x, t, u, w, base);
        else shell(-t, -x, w, u, base);
      }
      m.end(e, 0.953).disc(0, 0.621, 0.103, 0.041, steel, 16);
      break;
    }
    case 'dome':
      m.block(-0.153, 0.153, -0.577, 0.577, 0.956, 0.991, steel);
      m.drum(0, 0, 0.253, 0.991, 1.09, alt ? teal : graphite);
      m.drum(0, 0, 0.294, 1.09, 1.117, silver);
      for (const y of [-0.524, 0.524]) {
        for (const x of [-0.136, 0.136]) m.block(x - 0.009, x + 0.009, y - 0.026, y + 0.026, 0.991, 1.143, steel);
        m.block(-0.15, 0.15, y - 0.031, y + 0.031, 1.143, 1.163, gold);
      }
      break;
    case 'saddle-1':
    case 'saddle--1': {
      const a = Math.sign(m.m.p.x) * 0.61;
      m.block(a - 0.081, a + 0.081, -0.734, 0.734, 0.301, 0.415, steel, 0.09);
      break;
    }
    default:
      return false;
  }
  return true;
}
const teal = 0x087374;

function monorail(m: Model) {
  const { id, s, paint: c } = m;
  switch (id) {
    case 'frame':
      m.block(-0.906, 0.906, -0.761, 0.761, 0.111, 0.306, steel, 0.124, ink);
      break;
    case 'engine':
      m.block(-0.659, 0.659, -0.486, 0.486, 0.079, 0.196, ink);
      break;
    case 'wheel-1-1':
    case 'wheel-1--1':
    case 'wheel--1-1':
    case 'wheel--1--1': {
      const x = Math.sign(m.m.p.x) * 0.698;
      m.block(x - 0.103, x + 0.103, s * 0.676 - 0.091, s * 0.676 + 0.091, 0.031, 0.221, ink, 0.035);
      break;
    }
    case 'body':
      m.block(-0.743, 0.743, -0.931, 0.931, 0.224, 0.939, ice);
      for (const k of both) {
        const f = m.side(k, 0.931);
        f.rect(-0.743, 0.743, 0.234, 0.365, c);
        f.rect(-0.743, 0.743, 0.404, 0.435, c);
        f.rect(-0.743, 0.743, 0.54, 0.867, ink);
        for (const x of [-0.512, 0.512]) {
          f.rect(x - 0.089, x + 0.089, 0.254, 0.885, steel);
          f.rect(x - 0.079, x + 0.079, 0.291, 0.867, silver);
          f.rect(x - 0.008, x + 0.008, 0.291, 0.866, ink);
        }
      }
      break;
    case 'windows-1':
    case 'windows--1': {
      const f = m.side(s, 0.931);
      for (const x of [-0.659, -0.509, -0.364, -0.221, -0.074, 0.074, 0.221, 0.364, 0.509, 0.659])
        f.pane(x - 0.062, x + 0.062, 0.559, 0.847, Math.abs(x) < 0.4);
      break;
    }
    case 'nose-1':
    case 'nose--1': {
      const e = Math.sign(m.m.p.x);
      const loop = (x: number, y: number, z: number, t: number): Point[] => [
        [x * e, -y, z],
        [x * e, y, z],
        [x * e, y, t],
        [x * e, -y, t],
      ];
      const a = loop(0.743, 0.931, 0.224, 0.939),
        b = loop(0.966, 0.733, 0.309, 0.562);
      for (let i = 0; i < 4; i++) {
        const j = (i + 1) % 4;
        m.face([a[i], a[j], b[j], b[i]], i === 2 ? ink : i === 0 ? steel : c, e < 0);
      }
      m.face(b.slice(), ice, e < 0);
      m.screen(0.966, 0.743, 0.562, 0.939, 0.714, false, e);
      const f = m.end(e, 0.966);
      f.rect(-0.731, 0.731, 0.313, 0.39, c);
      for (const y of [-0.481, 0.481]) {
        f.rect(y - 0.219, y + 0.219, 0.411, 0.539, ink);
        f.rect(y - 0.172, y + 0.172, 0.439, 0.511, e > 0 ? lamp : red);
      }
      break;
    }
    case 'roof':
      m.loft(
        m.ring(-0.751, 0.751, -0.954, 0.954, 0.939, 0.061),
        m.ring(-0.71, 0.71, -0.774, 0.774, 1.007, 0.08),
        ice,
      );
      m.block(-0.424, 0.424, -0.514, 0.514, 1.007, 1.053, silver, 0.086);
      for (const x of [-0.351, 0.123]) m.top(1.053).slats(x, x + 0.231, -0.371, 0.371, 4);
      break;
    default:
      return false;
  }
  return true;
}

function ferry(m: Model) {
  const { alt, id, s } = m,
    k = alt ? 0x2c6595 : teal,
    hull = 0x213a48,
    cream = 0xf5f3e5;
  switch (id) {
    case 'frame':
      m.loft(
        m.ring(-0.822, 0.822, -0.773, 0.773, 0, 0.127),
        m.ring(-0.889, 0.889, -0.986, 0.986, 0.167, 0.127),
        hull,
      );
      for (const y of both) m.block(-0.846, 0.846, y * 0.949 - 0.051, y * 0.949 + 0.051, 0.146, 0.196, ink);
      break;
    case 'engine':
      return false;
    case 'prow-1':
    case 'prow--1': {
      const e = Math.sign(m.m.p.x);
      const lo = m.ring(0.77, 0.963, -0.699, 0.699, 0.022, 0.299),
        hi = m.ring(0.77, 0.991, -0.85, 0.85, 0.177, 0.32);
      const turn = (p: Point[]): Point[] => p.map(([x, y, z]) => [x * e, y * e, z]);
      m.loft(turn(lo), turn(hi), hull);
      const x = 0.926 * e;
      m.block(x - 0.083, x + 0.083, -0.588, 0.588, 0.173, 0.218, steel);
      const f = m.top(0.218);
      for (let i = -3; i <= 3; i++) {
        const y = i * 0.151;
        f.rect(x - 0.077, x + 0.074, y - 0.026, y + 0.026, silver);
        new Panel(m, (u, v) => [x + e * u, v, 0.218], e < 0).poly(
          gold,
          [0.038, y - 0.07],
          [0.066, y - 0.07],
          [0.083, y + 0.039],
          [0.056, y + 0.039],
        );
      }
      break;
    }
    case 'car-deck': {
      m.block(-0.884, 0.884, -0.971, 0.971, 0.166, 0.229, steel, 0.097);
      const t = m.top(0.229);
      t.rect(-0.869, 0.869, -0.019, 0.019, lamp);
      for (const y of both) {
        m.block(-0.801, 0.801, y * 0.912 - 0.063, y * 0.912 + 0.063, 0.219, 0.351, cream);
        const p = m.side(y, 0.975);
        p.rect(-0.801, 0.801, 0.285, 0.336, k);
        for (let i = 0; i < 11; i++) p.disc(-0.743 + i * 0.148, 0.251, 0.012, 0.022, ink, 8);
        for (const e of both) {
          const x = e * 0.723,
            l = y * 0.355;
          m.block(x - 0.113, x + 0.114, l - 0.168, l + 0.168, 0.229, 0.309, e * y > 0 ? red : gold, 0.05);
          m.block(x - 0.059, x + 0.056, l - 0.149, l + 0.149, 0.309, 0.377, ice, 0.045, ink);
          for (const j of [-0.065, 0.065]) m.side(y, y * l + 0.168).disc(x + j, 0.248, 0.017, 0.033, ink, 8);
        }
      }
      break;
    }
    case 'cabin':
      m.block(-0.582, 0.582, -0.858, 0.858, 0.226, 0.606, cream, 0.084);
      for (const e of both) {
        const f = m.end(e, 0.582);
        f.rect(-0.736, 0.736, 0.229, 0.41, ink);
        f.pane(-0.692, 0.692, 0.457, 0.561);
        const p = m.side(e, 0.858);
        p.rect(-0.556, 0.556, 0.344, 0.413, k);
        p.rect(-0.556, 0.556, 0.445, 0.566, ink);
      }
      break;
    case 'windows-1':
    case 'windows--1': {
      const f = m.side(s, 0.858);
      for (let j = -6; j <= 6; j++) {
        const x = j * 0.083;
        f.pane(x - 0.036, x + 0.036, 0.449, 0.56, j % 3 === 0);
      }
      break;
    }
    case 'sun-deck': {
      m.block(-0.643, 0.643, -0.942, 0.942, 0.606, 0.647, cream, 0.11, k);
      for (const side of both) {
        const y = 0.886 * side;
        m.block(-0.598, 0.598, y - 0.015, y + 0.015, 0.724, 0.744, silver);
        for (let j = -5; j <= 5; j++) {
          const x = j * 0.111;
          m.block(x - 0.005, x + 0.005, y - 0.011, y + 0.011, 0.647, 0.725, ice);
        }
        for (const x of [-0.448, 0.448]) {
          const f = m.side(side, 0.911);
          f.disc(x, 0.681, 0.035, 0.079, red);
          f.disc(x, 0.681, 0.018, 0.043, ice);
        }
        for (let i = -1; i < 2; i++)
          m.block(
            i * 0.127 - 0.047,
            i * 0.127 + 0.047,
            y * 0.761 - 0.069,
            y * 0.761 + 0.069,
            0.647,
            0.686,
            0xb27745,
          );
      }
      break;
    }
    case 'wheelhouse-1':
    case 'wheelhouse--1': {
      const e = Math.sign(m.m.p.x),
        x = e * 0.427;
      m.block(x - 0.111, x + 0.111, -0.553, 0.553, 0.647, 0.848, cream, 0.086);
      m.end(e, 0.538).pane(-0.466, 0.466, 0.693, 0.837);
      for (const side of both) m.side(side, 0.553).pane(x - 0.079, x + 0.079, 0.704, 0.819);
      m.block(x - 0.13, x + 0.13, -0.617, 0.617, 0.848, 0.877, k, 0.101);
      m.drum(x, 0, 0.042, 0.877, 1.075, steel, 6);
      m.block(x - 0.015, x + 0.015, -0.222, 0.222, 0.998, 1.022, silver);
      m.beacon(x, 0, 1.059);
      break;
    }
    case 'funnel':
      m.drum(0, 0, 0.353, 0.647, 0.773, hull);
      m.drum(0, 0, 0.353, 0.773, 0.873, k);
      m.drum(0, 0, 0.353, 0.873, 0.937, ice);
      m.drum(0, 0, 0.353, 0.937, 0.98, hull);
      m.top(0.98).disc(0, 0, 0.082, 0.274, ink);
      break;
    default:
      return false;
  }
  return true;
}
