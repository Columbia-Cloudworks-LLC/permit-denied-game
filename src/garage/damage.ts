import type { VehicleDefinition, VehicleState, VehicleContact } from '../vehicle/types';
import { partPose, customVehicle, detachedRoot } from '../vehicle/runtime';
import { clamp, bolts, softness, zones, type Zone } from './design';

export interface Damage {
  crush: Float32Array;
  hinges: Float32Array;
  flash: number;
  clock: number;
  exploded?: boolean;
}
const force = [3.4, 1.7, 1, 0.52],
  threshold = [Infinity, 1.38, 0.73, 0.32, 0.125];
function release(v: VehicleState, d: VehicleDefinition, i: number) {
  const s = v.parts[i];
  if (s.detached || detachedRoot(v, i) !== undefined) return;
  const p = partPose(v, i),
    part = d.parts[i],
    cos = Math.cos(v.heading),
    sin = Math.sin(v.heading);
  const side = Math.sign(part.y) || ((v.id + i) % 2 ? 1 : -1),
    forward = Math.sign(part.x);
  s.x = p.x;
  s.y = p.y;
  s.z = p.z;
  s.heading = p.heading;
  s.vx = v.vx + cos * forward - sin * side * 2;
  s.vy = v.vy + sin * forward + cos * side * 2;
  s.vz = part.role === 'wheel' ? 1.4 : 2.8;
  s.omega = side * 3.2;
  s.detached = true;
  s.sleeping = false;
  s.rest = 0;
  v.revision++;
  if (part.role === 'wheel' && d.garage!.design.joints[part.id]?.pairLoss !== false) {
    for (let k = 0; k < d.parts.length; k++)
      if (
        k !== i &&
        d.parts[k].role === 'wheel' &&
        Math.sign(d.parts[k].x) === forward &&
        v.parts[k].detached &&
        v.status === 'operational'
      )
        v.status = 'disabled';
  }
}
function stress(v: VehicleState, d: VehicleDefinition, i: number, amount: number) {
  const g = d.garage!,
    p = d.parts[i],
    s = v.parts[i],
    joint = g.design.joints[p.id];
  if (s.detached || swinging(v, i)) return;
  const limit =
    threshold[bolts.indexOf(joint?.bolts ?? (p.role === 'wheel' ? 'tight' : 'standard'))] *
    (g.mounts[i]?.part === 'run-flat' ? 1.8 : 1);
  s.mountDamage += amount;
  if (s.mountDamage < limit || p.role === 'engine' || p.role === 'frame' || p.role === 'cab') return;
  if (joint?.style === 'hinge') v.custom!.hinges[i] = 0.001;
  else release(v, d, i);
}
function swinging(v: VehicleState, i: number) {
  return v.custom!.hinges[i] > 0;
}
function impact(v: VehicleState, d: VehicleDefinition, c: VehicleContact, nearest: number) {
  const g = d.garage!,
    cos = Math.cos(v.heading),
    sin = Math.sin(v.heading);
  const dx = c.x - v.x,
    dy = c.y - v.y,
    x = (dx * cos + dy * sin) / d.length,
    y = (dy * cos - dx * sin) / d.width;
  const along = c.nx * cos + c.ny * sin,
    across = c.ny * cos - c.nx * sin;
  const top = c.nz < -0.7;
  const side = Math.abs(across) > Math.abs(along);
  const zone: Zone = top
    ? 'cabin'
    : side
      ? y < 0
        ? 'left'
        : 'right'
      : along > 0
        ? 'rear'
        : x > 0.34
          ? 'front'
          : 'hood';
  const soft = c.source === 'solid' || c.source.startsWith('vehicle:');
  const amount =
    (Math.max(0, c.impulse - (soft ? 3.5 : 0.45)) * 6 * (soft ? 0.5 : 1) +
      Math.max(0, c.load ?? 0) * (c.dt ?? 0)) /
    (Math.sqrt(d.mass / 2) * 128 * (v.parts[nearest].resistance ?? 1));
  if (!amount) return 0;
  const index = zones.indexOf(zone),
    tune = g.design.sectors[zone];
  const power = amount / (force[softness.indexOf(tune.softness)] * g.armor[zone]);
  const k = v.custom!.crush;
  const before = k[index];
  k[index] = Math.min(tune.maxCrush, before + power);
  for (let i = 0; i < d.parts.length; i++) {
    const part = d.parts[i],
      s = v.parts[i],
      own = g.zones[i];
    if (s.detached) continue;
    const hood = zone === 'front' && own === 'hood' && k[index] > 0.22;
    const shock = own === 'cabin' && g.mounts[i] && power > 0.35;
    const nearWheel =
      part.role === 'wheel' &&
      (top || side ? Math.sign(part.y) === Math.sign(y) : Math.sign(part.x) === -Math.sign(along));
    if (part.role === 'wheel' && !nearWheel) continue;
    if (own !== zone && !hood && !nearWheel && !shock) continue;
    const pulse =
      power *
      (hood
        ? (0.58 * force[softness.indexOf(tune.softness)]) / force[softness.indexOf(g.design.sectors.hood.softness)]
        : nearWheel
          ? 0.64
          : own === zone
            ? 1
            : 0.37);
    if (hood && part.id === 'hood') k[1] = Math.min(g.design.sectors.hood.maxCrush, k[1] + pulse);
    if (!shock || own === zone) {
      if (part.role === 'glass' && pulse < 0.28) continue;
      const old = s.damage;
      s.damage = clamp(old + pulse);
      s.crush = Math.min(g.design.sectors[own].maxCrush, s.damage * (top ? 0.95 : 0.44));
      const fold = s.crush * g.design.sectors[own].crease;
      s.bendX = along * fold * 0.39;
      s.bendY = across * fold * 0.34;
    }
    stress(v, d, i, pulse);
  }
  return Math.max(0, k[index] - before);
}
function update(v: VehicleState, d: VehicleDefinition, dt: number) {
  const c = v.custom!;
  c.clock += dt;
  const frame = Math.floor(c.clock * 8);
  if (d.garage?.flashing && frame !== c.flash) {
    c.flash = frame;
    v.revision++;
  }
  for (let i = 0; i < c.hinges.length; i++)
    if (swinging(v, i)) {
      const t = (c.hinges[i] += dt);
      const s = v.parts[i];
      s.bendY = Math.sin(t * 10) * Math.sign(d.parts[i].y) * 0.55;
      s.bendX = Math.sin(t * 9) * 0.26;
      v.sleeping = false;
      v.revision++;
      if (t > 0.34) {
        c.hinges[i] = 0;
        release(v, d, i);
      }
    }
}
export function installDamage() {
  customVehicle.impact = impact;
  customVehicle.step = update;
}
