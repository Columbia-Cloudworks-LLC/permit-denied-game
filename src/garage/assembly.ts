import { specialModels } from './specialModels';
import { specialBody, drawSpecial, hasAxles } from './specialAssembly';
import {
  buildChassis,
  installWorkshop,
  chassisId,
  validateVehicle,
  type VehicleSource,
} from '../vehicle/definitions';
import type { VehicleDefinition, VehiclePart } from '../vehicle/types';
import { type Garage, type Zone, type Mount, fresh, validateGarage } from './design';
import { customVehicle } from '../vehicle/runtime';
import { profile } from './bodywork';
import { paintGarage, drawMount } from './paint';
import { installDamage } from './damage';

export interface Assembly {
  special?: boolean;
  /** Original body dimensions, independent of the collision bounds of fitted equipment. */
  model: VehicleDefinition;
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
// Smash and Wreck use structuredClone on the assembled subject. Keep render
// functions outside the definition and derive them from each copy's design.
const profiles = new WeakMap<Garage, ReturnType<typeof profile>>();
function shapeFor(g: Garage) {
  if (!profiles.has(g)) profiles.set(g, profile(g));
  return profiles.get(g);
}

export function outfit(
  source: VehicleSource,
  raw: unknown = fresh(source, hasAxles(source.modelId)),
): VehicleDefinition {
  const s = { ...source };
  if (s.body === 'special') {
    if (!s.modelId) throw Error('missing vehicle model');
    const model = specialModels.get(s.modelId);
    if (!model || model.family !== s.family || s.steering !== 'front')
      throw Error('incompatible vehicle model');
  } else s.modelId = chassisId(s);
  const g = validateGarage(raw),
    m = g.morphs;
  const road = (s.family === 'passenger' || s.family === 'truck') && s.body !== 'trailer';
  const cabOver = s.body === 'van' || s.body === 'bus';
  const pickup = s.body === 'pickup' || s.body === 'box';
  const f = cabOver ? 0.08 : pickup ? 0.16 : 0.28,
    r = cabOver ? 0.05 : pickup ? 0.46 : 0.23;
  const nose = s.length * f * m.noseLength,
    tail = s.length * r * m.trunkLength,
    cabin = s.length * (1 - f - r) * m.cabinLength;
  const roof = g.hardpoints.find((a) => a.socket === 'roof');
  const stockBar =
    s.lightbar &&
    roof?.part === 'led-bar' &&
    roof.u === 0.5 &&
    roof.v === 0.5 &&
    roof.scale === 1 &&
    !roof.offset &&
    roof.flash === 'alternating' &&
    roof.color === '#25313d';
  const length =
      s.length * (1 + f * (m.noseLength - 1) + r * (m.trunkLength - 1) + (1 - f - r) * (m.cabinLength - 1)),
    width = s.width * m.bodyWidth,
    height = Math.max(s.body === 'special' ? 0.06 : 0.84, s.height * m.roofHeight);
  if (Math.max(length, width, height) > 54 || Math.min(width, length) < 0.1)
    throw Error('Vehicle outside the garage size limit.');
  const resized: VehicleSource = {
    ...s,
    length,
    width,
    height,
    lightbar: !!stockBar,
    paints: [parseInt(g.panels.body.color.slice(1), 16), s.paints[1]],
  };
  const d = s.body === 'special' ? specialBody(resized, g) : buildChassis(resized);
  const wheels = g.hardpoints.find((x) => x.socket === 'axles');
  if (!wheels && (road || s.body === 'special')) d.parts = d.parts.filter((p) => p.role !== 'wheel');
  const spec: Assembly = {
    model: { ...d, id: s.modelId! },
    special: s.body === 'special',
    design: g,
    road,
    flashing: g.hardpoints.some((m) => /led|rotators|beacon|rally/.test(m.part) && m.flash !== 'off'),
    zones: [],
    mounts: [],
    armor: { front: 1, hood: 1, cabin: 1, left: 1, right: 1, rear: 1 },
  };
  d.garage = spec;
  const L = d.length,
    W = d.width,
    H = d.height,
    ride = (m.rideHeight - 1) * H * 0.36,
    mid = (tail - nose) / 2;
  const sill = 0.19 * H + ride,
    belt = 0.56 * H + ride;
  for (const p of d.parts) {
    if (p.role === 'wheel') {
      if (!p.id.startsWith('trailer')) p.x *= m.wheelbaseScale;
      p.y *= 1 + 0.28 * (m.fenderFlare - 1);
      const k = (wheels?.scale ?? 1) * (wheels?.part === 'knobby' ? 1.14 : 1);
      p.height *= k;
      p.length *= k;
      p.width *= 1 + 0.07 * (['boxy', 'beveled', 'smooth', 'rounded'].indexOf(g.edges.arches) - 3);
    } else if (p.role !== 'track' && ride) p.z = Math.max(0, p.z + ride);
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
    parent: string,
    attachment: Mount,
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
      role: 'equipment',
      shape: 'box',
      color: 'paint',
      mass: d.mass * 0.016,
      strength: 50,
      mount: 55,
      deform: 0.72,
    };
    d.parts.push(p);
    spec.zones.push(sector(id));
    spec.mounts.push(attachment);
    return p;
  };
  const cab =
    d.parts.find((p) => p.id === 'roof') ??
    d.parts.find((p) => p.id === 'cab') ??
    d.parts.find((p) => p.id === 'cabin' || p.id === 'tank') ??
    d.parts[0];
  const trunk = d.parts.find((p) => p.id === 'cargo' || p.id === 'rear-deck') ?? d.parts[0];
  for (const a of g.hardpoints) {
    const slot = a.socket;
    if (slot === 'axles' || (slot === 'roof' && stockBar)) continue;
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
    const part = add('mount-' + slot, x, y, z, l, w, h, parent.id, a);
    if (a.align === 'body') part.pitch = parent.pitch;
    if (/armor|push-bar|plow|steel-bumper|cage|guard/.test(a.part)) spec.armor[sector(part.id)] *= 1.65;
  }
  let lengthBound = d.length,
    widthBound = d.width,
    high = d.height,
    total = 0;
  for (const p of d.parts) {
    total += p.mass;
    // The body plan can have outboard parts (trailer, forks, boom). Retain its
    // gameplay footprint until the user actually adds equipment.
    if (!p.id.startsWith('mount-')) continue;
    lengthBound = Math.max(lengthBound, 2 * Math.abs(p.x) + p.length);
    widthBound = Math.max(widthBound, 2 * Math.abs(p.y) + p.width);
    high = Math.max(high, p.z + p.height);
  }
  for (const p of d.parts) p.mass *= s.mass / total;
  d.length = lengthBound;
  d.width = widthBound;
  d.height = high;
  d.drive.wheelbase *= m.wheelbaseScale;
  if (spec.special && Math.max(d.length, d.width, d.height) > 54)
    throw Error('Vehicle outside the garage size limit.');
  validateVehicle(d);
  return d;
}

installDamage();
customVehicle.paint = paintGarage;
customVehicle.profile = shapeFor;
customVehicle.special = drawSpecial;
customVehicle.mount = drawMount;
installWorkshop(outfit);
