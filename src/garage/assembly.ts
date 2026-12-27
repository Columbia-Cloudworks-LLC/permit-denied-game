import { buildVehicle, validateVehicle, type VehicleSource } from '../vehicle/definitions';
import type { VehicleDefinition, VehiclePart } from '../vehicle/types';
import { type Garage, type Zone, type Mount, validateGarage } from './design';
import { customVehicle } from '../vehicle/runtime';
import { paintGarage } from './paint';
import { installDamage } from './damage';

export interface Assembly {
  design: Garage;
  road: boolean;
  flashing: boolean;
  zones: Zone[];
  mounts: (Mount | undefined)[];
  armor: Record<Zone, number>;
}

export function sector(id: string): Zone {
  if (id.includes('bumper-front') || id === 'grille' || id === 'mount-front' || id === 'mount-grille')
    return 'front';
  if (id === 'hood' || id === 'engine' || id === 'mount-hood') return 'hood';
  if (id.includes('left') || id === 'side--1' || id.endsWith('--1')) return 'left';
  if (id.includes('right') || id === 'side-1' || id.startsWith('wheel-')) return 'right';
  if (/rear|bed|deck|cargo|trailer|trunk/.test(id)) return 'rear';
  return 'cabin';
}
export function outfit(s: VehicleSource, raw: unknown): VehicleDefinition {
  const g = validateGarage(raw),
    m = g.morphs;
  installDamage();
  customVehicle.paint = paintGarage;
  const road = (s.family === 'passenger' || s.family === 'truck') && s.body !== 'trailer';
  const cabOver = s.body === 'van' || s.body === 'bus';
  const pickup = s.body === 'pickup' || s.body === 'box';
  const f = cabOver ? 0.08 : pickup ? 0.16 : 0.28,
    r = cabOver ? 0.05 : pickup ? 0.46 : 0.23;
  const nose = s.length * f * m.noseLength,
    tail = s.length * r * m.trunkLength,
    cabin = s.length * (1 - f - r) * m.cabinLength;
  const length = nose + cabin + tail,
    width = s.width * m.bodyWidth,
    height = Math.max(0.84, s.height * m.roofHeight);
  if (Math.max(length, width, height) > 54 || Math.min(width, length) < 0.1)
    throw Error('Vehicle outside the garage size limit.');
  const d = buildVehicle({
    ...s,
    length,
    width,
    height,
    lightbar: false,
    paints: [parseInt(g.panels.body.color.slice(1), 16), s.paints[1]],
  });
  const spec: Assembly = {
    design: g,
    road,
    flashing: g.hardpoints.some((m) => /led|rotators|beacon|rally/.test(m.part) && m.flash !== 'off'),
    zones: [],
    mounts: [],
    armor: { front: 1, hood: 1, cabin: 1, left: 1, right: 1, rear: 1 },
  };
  d.garage = spec;
  const L = length,
    W = width,
    H = height,
    ride = (m.rideHeight - 1) * H * 0.36,
    mid = (tail - nose) / 2;
  const sill = 0.19 * H + ride,
    belt = 0.56 * H + ride;
  const wheels = g.hardpoints.find((x) => x.socket === 'axles');
  const body = d.parts.filter((p) => p.role === 'frame' || p.role === 'engine' || (p.role === 'wheel' && wheels));
  if (road) {
    d.parts = body;
    Object.assign(body[0], { length: L * 0.94, width: W * 0.83, height: H * 0.22, z: sill });
    Object.assign(body[1], { x: L * 0.5 - nose * 0.65, z: sill + 0.02, length: nose * 0.94, height: H * 0.24 });
  }
  for (const p of d.parts) {
    if (p.role === 'wheel' && !p.id.startsWith('trailer')) {
      p.x = Math.sign(p.x) * Math.min(0.405 * L, 0.315 * L * m.wheelbaseScale);
      const diameter = Math.min(
        L * 0.24,
        H * 0.39 * (wheels?.scale ?? 1) * (wheels?.part === 'knobby' ? 1.14 : 1),
      );
      if (road) p.height = p.length = diameter;
      p.y = Math.sign(p.y) * W * (0.435 + 0.14 * (m.fenderFlare - 1));
      p.width = W * (0.14 + 0.013 * ['boxy', 'beveled', 'smooth', 'rounded'].indexOf(g.edges.arches));
    }
    if (!road && p.role !== 'wheel' && p.role !== 'track') p.z = Math.max(0, p.z + ride);
    spec.zones.push(sector(p.id));
    spec.mounts.push(p.role === 'wheel' ? wheels : undefined);
  }
  const add = (
    id: string,
    x: number,
    y: number,
    z: number,
    l: number,
    w: number,
    h: number,
    role: VehiclePart['role'] = 'panel',
    parent = 'frame',
    attachment?: Mount,
  ) => {
    const p: VehiclePart = {
      id,
      x,
      y,
      z: Math.max(0, z),
      length: l,
      width: w,
      height: h,
      parent,
      role,
      shape: 'box',
      color: role === 'glass' ? 'glass' : 'paint',
      mass: d.mass * (role === 'cab' ? 0.15 : 0.016),
      strength: role === 'glass' ? 22 : 50,
      mount: role === 'cab' ? 360 : 55,
      deform: 0.72,
    };
    d.parts.push(p);
    spec.zones.push(sector(id));
    spec.mounts.push(attachment);
    return p;
  };
  if (road) {
    const rise = H + ride - belt,
      hoodH = H * 0.36;
    const rake = cabin * (1.35 - m.windshieldRake) * 0.33,
      rear = cabin * (1.35 - m.rearSlope) * 0.3;
    add('cab', mid, 0, sill, cabin, W * 0.9, belt - sill, 'cab');
    add('glass', mid + (cabin - rake) * 0.5, 0, belt, Math.max(0.018, rake), W * 0.88, rise, 'glass', 'cab');
    add(
      'roof',
      mid + (rear - rake) * 0.5,
      0,
      H + ride - 0.048,
      cabin - rake - rear,
      W * 0.88,
      0.055,
      'panel',
      'cab',
    );
    for (const side of [-1, 1])
      add(
        'door-' + (side < 0 ? 'left' : 'right'),
        mid,
        side * W * 0.466,
        sill,
        cabin,
        W * 0.058,
        belt - sill,
        'panel',
        'cab',
      );
    const hood = add('hood', (L - nose) / 2, 0, sill, nose, W * 0.965, hoodH);
    hood.pitch = -(m.hoodSlope - 0.7) * 0.24;
    add(
      pickup ? 'cargo' : 'rear-deck',
      (tail - L) / 2,
      0,
      sill,
      tail,
      W * 0.96,
      (s.body === 'box' ? 0.82 : s.body === 'pickup' ? 0.32 : 0.38) * H,
      'equipment',
    );
    for (const side of [-1, 1])
      add('bumper-' + (side > 0 ? 'front' : 'rear'), side * (L * 0.5 - 0.025), 0, sill, 0.075, W, 0.11);
  }
  const cab = d.parts.find((p) => p.id === 'roof') ?? d.parts.find((p) => p.id === 'cab') ?? d.parts[0];
  const trunk = d.parts.find((p) => p.id === 'cargo' || p.id === 'rear-deck') ?? d.parts[0];
  for (const a of g.hardpoints) {
    const slot = a.socket;
    if (slot === 'axles') continue;
    const front = slot === 'front' || slot === 'grille',
      back = slot === 'rear',
      side = slot.endsWith('left') ? -1 : 1;
    const roof = slot.startsWith('roof'),
      bed = slot.startsWith('bed') || slot === 'deck',
      top = slot === 'hood' || roof || bed;
    const base = roof
      ? cab
      : bed
        ? trunk
        : slot === 'hood'
          ? (d.parts.find((p) => p.id === 'hood') ?? cab)
          : front || back
            ? d.parts.find((p) => p.id === 'bumper-' + (front ? 'front' : 'rear'))
            : d.parts.find((p) => p.id === 'door-' + (side < 0 ? 'left' : 'right'));
    const parent = base ?? d.parts[0];
    let x = 0,
      y = 0,
      z = 0,
      l = 0,
      w = 0,
      h = 0;
    const k = a.scale,
      across = a.align === 'center' ? 0 : a.u - 0.5;
    if (top) {
      const f = slot === 'roof-front' ? 0.32 : slot === 'roof-rear' ? -0.32 : 0;
      x = parent.x + parent.length * (f + (a.v - 0.5) * (f ? 0.25 : 0.65));
      y = parent.y + parent.width * (slot.startsWith('bed') ? side * 0.26 : across * 0.54);
      const bulky = /rack|cage|crate|barrel|equipment|spare/.test(a.part);
      l = Math.min(parent.length * 0.88, (bulky ? 0.39 : 0.1) * W) * k;
      w =
        (slot.startsWith('bed')
          ? 0.38
          : bulky
            ? 0.62
            : a.part === 'single-beacon'
              ? 0.19
              : a.part === 'loudspeaker'
                ? 0.27
                : 0.8) *
        W *
        k;
      h = (/barrel|crate|equipment|roll-bar/.test(a.part) ? 0.37 : bulky ? 0.17 : 0.113) * W * k;
      z = parent.z + parent.height + (parent.pitch ?? 0) * (x - parent.x) + a.offset;
    } else if (front || back) {
      l = (a.part === 'derby-plow' ? 0.19 : 0.095) * W * k;
      w = W * (slot === 'grille' ? 0.62 : 0.9) * k;
      h = H * (slot === 'grille' ? 0.14 : 0.29) * k;
      x = (front ? 1 : -1) * (L * 0.5 + l * 0.45 + a.offset);
      y = across * W * 0.23;
      z = (slot === 'grille' ? belt * 0.84 : sill) + (a.v - 0.5) * H * 0.22;
    } else {
      l = cabin * (a.part === 'mirror' ? 0.15 : 0.92) * k;
      w = W * 0.085 * k;
      h = H * (a.part === 'mirror' ? 0.095 : slot.startsWith('skirt') ? 0.08 : 0.32) * k;
      x = mid + (a.u - 0.5) * cabin * 0.65;
      y = side * (W * 0.5 + w * 0.45 + a.offset);
      z = (a.part === 'window-bars' || a.part === 'mirror' ? belt : sill) + (a.v - 0.5) * H * 0.22;
    }
    const part = add('mount-' + slot, x, y, z, l, w, h, 'equipment', parent.id, a);
    if (a.align === 'body') part.pitch = parent.pitch;
    if (/armor|push-bar|plow|steel-bumper|cage|guard/.test(a.part)) spec.armor[sector(part.id)] *= 1.65;
  }
  let lengthBound = L,
    widthBound = W,
    high = 0,
    total = 0;
  for (const p of d.parts) {
    lengthBound = Math.max(lengthBound, 2 * Math.abs(p.x) + p.length);
    widthBound = Math.max(widthBound, 2 * Math.abs(p.y) + p.width);
    high = Math.max(high, p.z + p.height);
    total += p.mass;
  }
  for (const p of d.parts) p.mass *= s.mass / total;
  d.length = lengthBound;
  d.width = widthBound;
  d.height = high;
  d.drive.wheelbase = L * Math.min(0.81, 0.63 * m.wheelbaseScale);
  validateVehicle(d);
  return d;
}
