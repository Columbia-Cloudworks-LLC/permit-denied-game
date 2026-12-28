import { Model, Panel, both, ink, steel, silver, ice, red, lamp, blue } from './fleetGeometry';
import { bulk } from './commercialVehicles';
import { shade } from './palette';

export function equipment(m: Model): boolean {
  switch (m.m.d.id) {
    case 'forklift':
      return forklift(m);
    case 'skid-steer':
      return tracked(m, false);
    case 'excavator':
      return tracked(m, true);
    case 'tractor':
    case 'tractor-trailer':
      return tractor(m);
    case 'combine':
      return combine(m);
    default:
      return false;
  }
}

function forklift(m: Model) {
  const { id, paint: c, s } = m;
  switch (id) {
    case 'frame': {
      m.block(-0.86, 0.843, -0.754, 0.754, 0.136, 0.366, steel, 0.142, ink);
      m.block(-0.58, 0.652, -0.81, 0.81, 0.323, 0.454, c, 0.093);
      for (const y of both) {
        m.block(-0.219, 0.191, y * 0.832 - 0.132, y * 0.832 + 0.132, 0.181, 0.256, steel);
        m.side(y, 0.81).rect(-0.503, 0.388, 0.378, 0.407, ink);
      }
      break;
    }
    case 'engine':
      return false;
    case 'counterweight': {
      m.block(-0.995, -0.394, -0.895, 0.895, 0.257, 0.658, c, 0.251);
      m.block(-0.919, -0.481, -0.72, 0.72, 0.658, 0.713, steel, 0.103);
      const f = m.end(-1, 0.995);
      f.slats(-0.436, 0.436, 0.344, 0.566, 4);
      for (const y of [-0.543, 0.543]) f.rect(y - 0.073, y + 0.073, 0.527, 0.609, red);
      if (m.alt) {
        m.block(-0.888, -0.624, -0.639, 0.639, 0.713, 0.879, silver, 0.108);
        for (const y of [-0.406, 0.406]) m.block(-0.901, -0.613, y - 0.039, y + 0.039, 0.711, 0.889, steel);
      }
      break;
    }
    case 'cab':
      m.block(-0.423, 0.091, -0.453, 0.453, 0.435, 0.517, steel, 0.063);
      m.block(-0.434, -0.293, -0.466, 0.466, 0.517, 0.791, ink, 0.069);
      m.block(-0.31, -0.27, -0.389, 0.389, 0.562, 0.762, steel, 0.051);
      for (const y of [-0.507, 0.507]) m.block(-0.351, 0.014, y - 0.049, y + 0.049, 0.511, 0.614, ink, 0.037);
      m.block(0.285, 0.392, -0.089, 0.089, 0.433, 0.644, steel);
      m.drum(0.323, 0, 0.271, 0.644, 0.685, ink);
      m.top(0.685).disc(0.323, 0, 0.087, 0.141, steel);
      for (const y of both) {
        m.block(-0.501, -0.421, 0.683 * y - 0.063, 0.683 * y + 0.063, 0.425, 0.978, ink);
        m.profile(0.683 * y - 0.051, 0.683 * y + 0.051, ink, [
          [0.478, 0.421],
          [0.558, 0.421],
          [0.389, 0.978],
          [0.309, 0.978],
        ]);
      }
      break;
    case 'glass':
      // Open operator station with a small clear visor on the top rail.
      m.screen(0.423, 0.389, 0.867, 0.978, 0.67);
      break;
    case 'roof':
      for (const y of [-0.684, -0.346, 0, 0.346, 0.684])
        m.block(-0.567, 0.463, y - 0.054, y + 0.054, 0.978, 1.044, steel, 0, ink);
      for (const x of [-0.531, 0.422]) m.block(x - 0.062, x + 0.062, -0.778, 0.778, 0.969, 1.048, steel);
      m.beacon(-0.461, -0.566, 1.045);
      for (const y of [-0.568, 0.568]) m.block(0.432, 0.529, y - 0.084, y + 0.084, 0.916, 1.021, steel, 0, lamp);
      break;
    case 'mast':
      for (const side of both) {
        const y = side * 0.544;
        m.block(0.758, 0.937, y - 0.106, y + 0.106, 0.107, 1.236, steel, 0, ink);
        m.block(0.917, 0.957, y - 0.062, y + 0.062, 0.218, 1.213, silver);
        m.block(0.811, 0.866, y * 0.629 - 0.038, y * 0.629 + 0.038, 0.178, 1.187, silver);
      }
      for (const z of [0.102, 0.356, 1.16]) m.block(0.806, 0.977, -0.677, 0.677, z, z + 0.082, steel);
      for (const z of [0.127, 0.422, 0.559]) m.block(0.964, 1.037, -0.846, 0.846, z, z + 0.046, steel, 0, ink);
      for (let i = -2; i <= 2; i++) {
        const y = i * 0.397;
        m.block(0.989, 1.027, y - 0.033, y + 0.033, 0.168, 0.571, steel);
      }
      break;
    case 'fork-1':
    case 'fork--1': {
      const y = s * 0.402;
      m.block(1.014, 1.121, y - 0.101, y + 0.101, 0.071, 0.478, steel);
      m.profile(y - 0.101, y + 0.101, steel, [
        [1.024, 0.063],
        [1.879, 0.063],
        [1.879, 0.083],
        [1.664, 0.125],
        [1.024, 0.125],
      ]);
      m.top(0.125).rect(1.123, 1.634, y - 0.078, y - 0.051, silver);
      break;
    }
    default:
      return false;
  }
  return true;
}

function tracks(m: Model) {
  const z = 0.24 / m.height;
  const f = m.side(m.s, 1.006),
    dx = 0.24 / m.m.d.length;
  for (let i = -2; i <= 2; i++) {
    const x = 0.31 * i,
      k = Math.abs(i) === 2 ? 1 : 0.682;
    f.disc(x, z, dx * k * 1.54, z * k * 0.774, steel);
    f.disc(x, z, dx * k * 1.17, z * k * 0.582, ink);
    f.disc(x, z, dx * k * 0.742, z * k * 0.371, Math.abs(i) === 2 ? m.paint : silver);
  }
  const t = m.top(z * 2 + 0.004);
  for (let i = -5; i <= 5; i++) {
    const x = i * 0.116;
    t.rect(x, x + 0.039, m.s * 0.74 - 0.227, m.s * 0.74 + 0.227, steel);
  }
}

function tracked(m: Model, digger: boolean) {
  const { id, paint: c } = m;
  const a = digger ? 0.204 : 0.562,
    b = digger ? 0.104 : 0.362,
    rear = digger ? -0.498 : -0.493;
  const mid = digger ? 0.494 : 0,
    w = digger ? 0.369 : 0.557,
    l = mid - w,
    r = mid + w;
  if (m.m.p.role === 'track') {
    tracks(m);
    return false;
  }
  switch (id) {
    case 'frame':
      m.block(-0.831, 0.832, -0.624, 0.624, 0.117, 0.298, steel, 0.104);
      if (digger)
        for (const x of [0.484, 0.624, 0.765]) m.block(x - 0.018, x + 0.018, -0.454, 0.454, 0.298, 0.324, silver);
      if (digger) m.drum(-0.138, 0, 0.911, 0.271, 0.42, ink, 16);
      else m.block(-0.837, 0.622, -0.926, 0.926, 0.32, 0.49, c, 0.134);
      break;
    case 'engine': {
      if (digger) {
        m.block(-0.976, 0.093, -0.922, 0.92, 0.391, 0.531, c, 0.22);
        m.block(-0.991, -0.467, -0.922, 0.92, 0.501, 0.85, c, 0.268);
        m.block(-0.488, 0.096, -0.888, -0.161, 0.531, 0.69, c, 0.063);
        m.top(0.85).slats(-0.822, -0.588, -0.481, 0.513, 6);
        m.drum(-0.682, -0.688, 0.095, 0.85, 1.009, steel);
        m.top(1.009).disc(-0.682, -0.688, 0.029, 0.052, ink);
        const f = m.end(-1, 0.991);
        f.rect(-0.621, 0.621, 0.57, 0.742, ink);
        f.rect(-0.457, 0.457, 0.635, 0.679, lamp);
        for (const s of both) m.side(s, 0.922).slats(-0.813, -0.568, 0.592, 0.773, 5);
      } else {
        m.block(-0.958, -0.492, -0.823, 0.823, 0.363, 0.851, c, 0.144);
        m.end(-1, 0.958).slats(-0.622, 0.622, 0.432, 0.786, 6);
        m.top(0.851).slats(-0.844, -0.571, -0.58, 0.58, 4);
        for (const y of [-0.536, 0.536]) m.block(-0.989, -0.935, y - 0.081, y + 0.081, 0.737, 0.806, red);
      }
      break;
    }
    case 'cab':
      m.profile(l, r, ink, [
        [rear, 0.411],
        [a, 0.411],
        [a, 0.542],
        [b, 0.975],
        [rear, 0.975],
      ]);
      for (const s of both) {
        const f = m.side(s, s * mid + w);
        f.poly(blue, [rear + 0.046, 0.553], [a - 0.038, 0.553], [b - 0.041, 0.929], [rear + 0.046, 0.929]);
        f.poly(0x416476, [rear + 0.046, 0.834], [b - 0.013, 0.834], [b - 0.041, 0.929], [rear + 0.046, 0.929]);
        if (!digger) {
          for (let i = 0; i < 6; i++) {
            const x = rear + 0.127 + i * 0.123;
            f.rect(x, x + 0.027, 0.544, 0.93, ink);
          }
          for (let j = 0; j < 3; j++) {
            const z = 0.612 + j * 0.109;
            f.rect(rear + 0.034, b - 0.018, z, z + 0.021, ink);
          }
        } else {
          f.rect(-0.301, -0.269, 0.54, 0.945, ink);
          f.rect(-0.447, -0.371, 0.509, 0.53, silver);
          f.poly(0x608595, [-0.23, 0.554], [-0.179, 0.554], [-0.046, 0.926], [-0.102, 0.926]);
        }
        f.rect(rear + 0.021, a - 0.021, 0.423, 0.488, c);
      }
      break;
    case 'glass': {
      const f = new Panel(m, (y, z) => [a + ((b - a) * (z - 0.542)) / 0.433, y, z]);
      f.pane(l + 0.022, r - 0.022, 0.546, 0.961);
      if (!digger) f.rect(l + 0.04, r - 0.04, 0.605, 0.631, steel);
      break;
    }
    case 'roof':
      m.block(rear - 0.038, b + 0.056, l - 0.059, r + 0.059, 0.975, 1.038, digger ? ice : c, 0.103, steel);
      m.top(1.038).rect(rear + 0.063, b - 0.063, l + 0.119, r - 0.119, ink);
      m.top(1.038).pane(rear + 0.072, b - 0.072, l + 0.132, r - 0.132);
      m.beacon(rear + 0.047, l + 0.08, 1.038);
      for (const y of [l + 0.077, r - 0.077])
        m.block(b - 0.02, b + 0.078, y - 0.076, y + 0.076, 0.936, 1.013, steel, 0, lamp);
      break;
    case 'arm':
      if (digger) link(m, false);
      else lift(m);
      break;
    case 'boom':
      link(m, true);
      break;
    case 'coupler':
      m.block(1.537, 1.738, -0.234, 0.234, 0.271, 0.437, steel, 0.038);
      break;
    case 'bucket':
      if (digger) {
        m.profile(-0.391, 0.391, steel, [
          [1.563, 0.171],
          [1.697, 0.121],
          [1.762, 0.21],
          [1.711, 0.393],
          [1.551, 0.361],
        ]);
      } else scoop(m);
      break;
    case 'bucket-floor':
      m.block(1.695, 1.966, -0.391, 0.391, 0.103, 0.158, steel);
      break;
    case 'bucket-side-1':
    case 'bucket-side--1': {
      const y = m.s * 0.381;
      m.profile(y - 0.028, y + 0.028, steel, [
        [1.658, 0.115],
        [1.965, 0.105],
        [1.951, 0.173],
        [1.693, 0.355],
        [1.655, 0.335],
      ]);
      break;
    }
    case 'bucket-lip':
      for (let i = -2; i <= 2; i++) {
        const y = i * 0.156;
        m.block(1.949, 2.064, y - 0.045, y + 0.045, 0.089, 0.15, silver);
      }
      return false; // Keep the stock cutting lip and wear marks.
    default:
      return false;
  }
  return true;
}

function scoop(m: Model) {
  m.block(1.209, 1.775, -1.022, 1.022, 0.069, 0.136, steel);
  m.profile(-1.018, 1.018, steel, [
    [1.189, 0.113],
    [1.311, 0.113],
    [1.244, 0.416],
    [1.125, 0.456],
  ]);
  for (const s of both) {
    const y = s * 1.016;
    m.profile(y - 0.044, y + 0.044, steel, [
      [1.19, 0.07],
      [1.79, 0.07],
      [1.736, 0.177],
      [1.224, 0.457],
      [1.128, 0.457],
    ]);
    m.side(s, 1.06).disc(1.333, 0.211, 0.071, 0.078, silver);
  }
  m.block(1.711, 1.811, -1.054, 1.054, 0.07, 0.153, silver);
  if (!m.alt)
    for (let i = -4; i <= 4; i++) {
      const y = i * 0.221;
      m.block(1.762, 1.9, y - 0.068, y + 0.068, 0.067, 0.154, 0xdec28e);
    }
}

// Pitch is already supplied by the arm pose. Define the taper, joints
// and two stages of each ram in the unpitched part frame.
function lift(m: Model) {
  const c = m.paint;
  for (const s of both) {
    const y = s * 0.761;
    m.profile(y - 0.129, y + 0.129, c, [
      [-0.782, 0.412],
      [0.606, 0.374],
      [0.594, 0.581],
      [-0.782, 0.574],
    ]);
    m.profile(y - 0.123, y + 0.123, c, [
      [0.495, 0.371],
      [1.213, 0.262],
      [1.181, 0.427],
      [0.54, 0.576],
    ]);
    const f = m.side(s, 0.89);
    f.rect(-0.625, 0.423, 0.452, 0.508, ink);
    m.profile(y - 0.071, y + 0.071, steel, [
      [-0.632, 0.119],
      [0.201, 0.341],
      [0.201, 0.423],
      [-0.632, 0.219],
    ]);
    m.profile(y - 0.039, y + 0.039, silver, [
      [0.159, 0.344],
      [0.457, 0.414],
      [0.457, 0.466],
      [0.159, 0.39],
    ]);
    for (const [x, z] of [
      [-0.623, 0.497],
      [0.521, 0.471],
      [1.085, 0.361],
    ]) {
      const p = new Panel(m, (u, v) => [u, s * 0.898, v + (u - x) * 0.166], s > 0);
      p.disc(x, z, 0.064, 0.061, ink);
      p.disc(x, z, 0.034, 0.033, silver);
    }
  }
}
function link(m: Model, boom: boolean) {
  const a = boom ? 0.839 : -0.154,
    b = boom ? 1.675 : 0.971,
    z = boom ? 0.718 : 0.807,
    w = boom ? 0.128 : 0.154,
    c = m.paint;
  m.profile(-w, w, c, [
    [a, z - 0.067],
    [a + 0.273, z - 0.134],
    [b, z - 0.072],
    [b, z + 0.08],
    [a + 0.239, z + 0.114],
    [a, z + 0.084],
  ]);
  const slope = boom ? -0.91 : 0.554;
  for (const s of both) {
    const f = m.side(s, w);
    f.rect(a + 0.122, b - 0.092, z - 0.026, z + 0.023, shade(c, 0.623));
    for (const x of [a + 0.067, b - 0.067]) {
      const p = new Panel(m, (u, v) => [u, s * (w + 0.006), v - (u - x) * slope], s > 0);
      p.disc(x, z, 0.049, 0.081, ink);
      p.disc(x, z, 0.027, 0.046, silver);
    }
  }
  const x = a + (b - a) * 0.568;
  m.block(a + 0.036, a + 0.099, -0.082, 0.082, z + 0.052, z + 0.207, c);
  m.block(b - 0.14, b - 0.081, -0.082, 0.082, z + 0.064, z + 0.216, c);
  m.block(a + 0.046, x, -0.064, 0.064, z + 0.135, z + 0.204, steel);
  m.block(x, b - 0.1, -0.041, 0.041, z + 0.152, z + 0.19, silver);
}

function tractor(m: Model) {
  const c = m.paint;
  if (m.id === 'trailer') {
    m.block(-2.933, -1.244, -0.913, 0.913, 0.239, 0.427, steel, 0.06);
    m.top(0.427).rect(-2.818, -1.322, -0.809, 0.809, 0x705337);
    for (const s of both) {
      const x = s > 0 ? -1.276 : -2.891;
      m.block(x - 0.044, x + 0.044, -0.967, 0.967, 0.376, 0.859, c);
      for (let i = 0; i < 3; i++) {
        const z = 0.417 + i * 0.155;
        m.block(-2.915, -1.262, s * 0.914 - 0.045, s * 0.914 + 0.045, z, z + 0.124, i === 0 ? c : 0xc18446);
      }
      for (let j = 0; j < 5; j++) {
        const a = -2.881 + j * 0.393;
        m.block(a, a + 0.041, s * 0.954 - 0.044, s * 0.954 + 0.044, 0.369, 0.874, c);
      }
    }
    const rear = m.end(-1, 2.935);
    m.warning(rear, 0, 0.572);
    for (const y of [-0.721, 0.721]) rear.rect(y - 0.111, y + 0.111, 0.423, 0.49, red);
    if (m.alt) bulk(m, -2.842, -1.336, -0.856, 0.856, 0.802, 0.167, [0xb77729, 0xe8b547, 0xe1a442, 0xfbd785]);
    else
      for (let i = 0; i < 3; i++) {
        const a = -2.807 + i * 0.491;
        for (const y of [-0.411, 0.411]) {
          const z = i === 1 ? 1.101 : 1.024;
          m.block(a, a + 0.472, y - 0.388, y + 0.388, 0.43, z, 0xe6b753, 0.081);
          for (const x of [a + 0.096, a + 0.344]) m.top(z).rect(x, x + 0.029, y - 0.383, y + 0.383, 0x916532);
          for (const dy of [-0.232, -0.119, 0.149])
            m.top(z).rect(a + 0.022, a + 0.448, y + dy, y + dy + 0.021, 0xffde86);
        }
      }
    return true;
  }
  if (m.id === 'drawbar') {
    m.block(-1.378, -0.769, -0.073, 0.073, 0.217, 0.298, silver);
    return true;
  }
  if (m.id === 'engine') {
    m.block(0.161, 0.737, -0.436, 0.436, 0.274, 0.551, steel);
    return true;
  }
  if (m.id === 'hood') {
    m.block(-0.084, 0.943, -0.483, 0.483, 0.284, 0.591, c, 0.058);
    m.loft(
      m.ring(-0.083, 0.943, -0.483, 0.483, 0.591, 0.058),
      m.ring(-0.031, 0.873, -0.418, 0.418, 0.687, 0.062),
      c,
    );
    m.block(0.893, 0.991, -0.573, 0.573, 0.177, 0.328, steel, 0.031);
    const f = m.end(1, 0.943);
    f.slats(-0.251, 0.251, 0.331, 0.566, 4);
    for (const y of [-0.339, 0.339]) f.rect(y - 0.077, y + 0.077, 0.419, 0.536, lamp);
    for (const s of both) {
      const wall = m.side(s, 0.483);
      wall.rect(0.006, 0.889, 0.503, 0.544, 0xe3ae3b);
      for (let i = 0; i < 6; i++) {
        const x = 0.336 + i * 0.08;
        wall.rect(x, x + 0.027, 0.361, 0.485, ink);
      }
      m.top(0.687).rect(0.041, 0.823, s * 0.327 - 0.024, s * 0.327 + 0.024, shade(c, 1.29));
    }
    for (let i = 0; i < 4; i++) {
      const x = 0.598 + i * 0.05;
      m.top(0.687).rect(x, x + 0.024, -0.207, 0.207, shade(c, 0.478));
    }
    m.drum(0.227, -0.283, 0.102, 0.687, 0.874, steel, 8);
    m.drum(0.227, -0.283, 0.069, 0.874, 1.151, ink, 8);
    m.block(0.171, 0.306, -0.379, -0.192, 1.151, 1.193, steel);
    m.drum(0.147, 0.219, 0.091, 0.687, 0.728, silver, 8);
    return true;
  }

  if (m.id === 'roof') {
    m.loft(
      m.ring(-0.782, 0.016, -0.776, 0.776, 0.927, 0.084),
      m.ring(-0.74, -0.013, -0.708, 0.708, 1.013, 0.097),
      m.alt ? 0xf4e9ce : c,
      steel,
    );
    const lid = m.top(1.013);
    for (const y of [-0.553, 0.553])
      lid.rect(-0.668, -0.101, y - 0.018, y + 0.018, m.alt ? 0xd2ba92 : shade(c, 1.37));
    lid.slats(-0.637, -0.485, -0.364, 0.364, 4);
    m.beacon(-0.694, -0.55, 1.013);
    for (const y of [-0.449, 0.449]) {
      m.block(-0.077, 0.031, y - 0.157, y + 0.157, 0.874, 0.957, steel, 0.032, ink);
      m.end(1, 0.031).rect(y - 0.121, y + 0.121, 0.888, 0.936, lamp);
    }
    return true;
  }
  if (m.id === 'cab') {
    const e = m.end(-1, 0.74);
    e.pane(-0.601, 0.601, 0.526, 0.891);
    m.warning(e, 0, 0.337);
    for (const y of [-0.467, 0.467]) e.rect(y - 0.099, y + 0.099, 0.418, 0.484, red);
  }
  if (m.id === 'frame') {
    m.block(-0.977, -0.713, -0.186, 0.186, 0.169, 0.262, steel);
    m.drum(-0.897, 0, 0.083, 0.262, 0.314, silver);
  }
  return false;
}

function combine(m: Model) {
  const c = m.paint;
  if (m.id === 'cab') {
    m.profile(-0.721, 0.721, c, [
      [0.015, 0.249],
      [0.688, 0.249],
      [0.764, 0.921],
      [0.015, 0.921],
    ]);
    for (const s of both) {
      const f = m.side(s, 0.721);
      f.pane(0.061, 0.685, 0.439, 0.921);
      f.rect(0.237, 0.259, 0.441, 0.915, ink);
      f.rect(0.062, 0.641, 0.373, 0.402, lamp);
      m.block(0.624, 0.692, s * 0.771 - 0.079, s * 0.771 + 0.079, 0.637, 0.777, steel, 0, ink);
    }
    return true;
  }
  if (m.id === 'glass') {
    m.screen(0.688 + (0.076 * (0.439 - 0.249)) / 0.672, 0.764, 0.439, 0.921, 0.711, true);
    return true;
  }
  if (m.id === 'roof') {
    m.block(0.015, 0.806, -0.777, 0.777, 0.921, 0.991, 0xe9e7d1, 0.082, ink);
    m.block(0.122, 0.622, -0.57, 0.57, 0.991, 1.046, c, 0.083);
    m.fan(0.368, 0, 0.393, 1.046);
    m.beacon(0.129, 0.634, 0.991);
    const f = m.end(1, 0.806);
    for (const y of [-0.559, -0.307, 0.307, 0.559]) f.rect(y - 0.092, y + 0.092, 0.936, 0.977, lamp);
    return true;
  }
  if (m.id === 'header') {
    // Use the outer bearings of the rotating reel as bright end markers.
    for (const s of both) {
      const drum = m.side(s, 1.466);
      drum.disc(1.22, 0.452, 0.084, 0.084, ink);
      drum.disc(1.22, 0.452, 0.056, 0.056, 0xe3ae3b);
      drum.disc(1.22, 0.452, 0.026, 0.026, steel);
      const guide = m.side(s, 1.45);
      guide.rect(1.057, 1.387, 0.139, 0.269, steel);
      for (const x of [1.069, 1.162, 1.255])
        guide.poly(0xe3ae3b, [x, 0.139], [x + 0.043, 0.139], [x + 0.107, 0.269], [x + 0.064, 0.269]);
    }
  }
  if (m.id === 'hopper') {
    // The auger, ladder and tank extension are drawn by the farm painter.
    const f = m.end(-1, 0.96);
    f.slats(-0.52, 0.832, 0.542, 0.879, 6);
    m.warning(f, 0.16, 0.337);
    m.block(-1.067, -0.926, -0.608, 0.927, 0.245, 0.331, steel, 0.055);
    for (const y of [-0.463, 0.777]) f.rect(y - 0.094, y + 0.094, 0.384, 0.462, red);
    for (const s of both) {
      const y = 0.16 + s * 0.84;
      m.side(s, s * y).rect(-0.217, -0.029, 0.321, 1.006, shade(m.paint, 0.53));
    }
  }
  return false;
}
