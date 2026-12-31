import { type Graphics } from 'pixi.js';
import { worldToScreen, depthKey } from '../world/iso';
import type { DivineCommand } from './divineDraw';
import { pose, type Pose } from './streetPose';
import { shade } from './palette';
import { daylight, illuminate } from './lighting';
import { bull } from './encounters';
import { bison, gator } from './legends';
import { placard } from './publicWorks';
import { offset, range, type Point } from '../game/worksSites';
import type { Wildlife, Beast, Herd, StampedeBlow } from '../sim/wildlife';
import { vehicleDefinition } from '../vehicle/definitions';
import { surfaceAt } from '../world/terrain';
import { species, type Species } from '../sim/habitat';
import { drawOrientedIsoBox, headingOffset } from './drawIso';

const cream = 0xffebc4,
  ink = 0x271d22,
  green = 0x9effbb,
  coral = 0xff7746;
const tau = Math.PI * 2;
const sizes: Record<Species, number> = {
  moose: 1.48,
  caribou: 1.26,
  bison: 1.57,
  muskox: 1.47,
  boar: 1.03,
  gator: 1.31,
  deer: 1.05,
  elk: 1.33,
};

// Separate shoulder silhouettes in the camera plane without moving the
// simulation's hooves, changing the collision order or crossing a wall.
// Use both projected axes. Along the short diagonal, apparent gaps halve.
function shoulder(herd: Herd, p: Beast) {
  if (herd.kind === 'gator') return p;
  const pace = sizes[herd.kind];
  const active = p.speed > 1;
  let a = active ? 0 : 0.16 * Math.cos(p.id * 13.57),
    b = active ? 0 : 0.19 * Math.sin(p.id * 7.03);
  for (const q of herd.animals) {
    if (p === q || Math.abs(q.x - p.x) > 2.71 || Math.abs(q.y - p.y) > 2.71) continue;
    const x = p.x - q.x,
      y = p.y - q.y;
    const u = x - y,
      v = (x + y) * 0.67;
    const d = Math.hypot(u, v),
      step = pace * 1.6;
    if (d >= step) continue;
    const push = ((step - d) * 0.37) / Math.max(0.1, d);
    const bias = (p.id > q.id ? 1 : -1) * 0.13;
    a += push * (u + bias + v);
    b += push * (v - u - bias);
  }
  // On impact move the drawn shoulder out around the struck car, bounded
  // below the field cell size. The body still tracks its actual contact.
  if (herd.drive)
    for (const v of herd.drive.hit.keys()) {
      const dx = p.x - v.x,
        dy = p.y - v.y;
      if (Math.abs(dx) > 2 || Math.abs(dy) > 2 || Math.abs(v.elev - p.z) > 1) continue;
      const d = Math.hypot(dx, dy),
        push = (Math.max(0, 1.83 - d) * 0.56) / Math.max(0.11, d);
      a += dx * push;
      b += dy * push;
    }
  const clamp = Math.min(1, (active ? 0.56 : 0.35) / Math.max(0.001, Math.hypot(a, b)));
  const x = p.x + a * clamp,
    y = p.y + b * clamp;
  const field = herd.field,
    orig = field.cell(p.x, p.y);
  return field.canStep(orig, field.cell(x, y)) &&
    field.canStep(orig, field.cell(x, p.y)) &&
    field.canStep(orig, field.cell(p.x, y))
    ? { x, y }
    : p;
}

type Footing = 'slush' | 'water' | 'snow' | 'pavement' | 'grass' | 'dirt';
function footing(w: Wildlife, p: Point & { z: number }, snow: boolean): Footing {
  const { town, jets, detail } = w.works;
  for (const j of jets) {
    if (Math.abs(j.z - p.z) > 1.35) continue;
    const x = p.x - j.x,
      y = p.y - j.y,
      across = Math.abs(x * j.dy - y * j.dx),
      along = x * j.dx + y * j.dy;
    if (along > (j.station ? -6.2 : -1.7) && along < (j.station ? 8 : 5) && across < 1.15 + Math.max(0, along) * 0.18)
      return 'water';
  }
  if (detail)
    for (const s of detail.terrain.live) {
      if (s.move !== 'ice' || Math.abs(s.z - p.z) > 1.25 || s.left <= 0) continue;
      const x = p.x - s.x,
        y = p.y - s.y,
        c = Math.cos(s.angle),
        d = Math.sin(s.angle);
      const col = Math.round(((y * c - x * d) * 7) / s.width) + 3;
      if (Math.abs(x * c + y * d) < s.depth / 2 && col >= 0 && col < 7 && s.mask & (1 << col)) return 'slush';
    }
  const k = surfaceAt(town.surface, p.x, p.y);
  return k === 'water' || k === 'wet-edge'
    ? 'water'
    : snow
      ? 'snow'
      : k === 'developed'
        ? 'pavement'
        : k === 'grass' || k === 'prairie'
          ? 'grass'
          : 'dirt';
}

const kicked: Record<Footing, number[]> = {
  slush: [0xd6ffff, 0x81c0d2, 0xffffff],
  water: [0x9de2e9, 0x7ac1ce, 0xe3ffff],
  snow: [0xfaffff, 0xb6d2e1, 0xe2f6fc],
  pavement: [0xb9ac97, 0x615b57, 0xd1c6b1],
  grass: [0xd4b473, 0x738650, 0x735233],
  dirt: [0xeac48b, 0x9e6b42, 0xc08453],
};

function strideWake(g: Graphics, body: Pose, stride: number, id: number, ground: Footing) {
  const tones = kicked[ground],
    water = ground === 'water' || ground === 'slush';
  const scale = body.k;
  for (const side of [-1, 1]) {
    const u = ((stride + (side > 0 ? 9 : 0)) % 18) / 18;
    const a = body.point(-6 - u * 14, side * (2 + u * 3), 0.3);
    const b = body.point(-10 - u * 26, side * (3 + u * 7), 0.8 + u * 6);
    if (water)
      g.moveTo(a[0], a[1])
        .lineTo(b[0], b[1])
        .stroke({ width: 2.1, color: tones[0], alpha: 0.64 * (1 - u) });
    else {
      const r = (4 + u * 11) * scale;
      g.ellipse(b[0], b[1], r, r * 0.55).fill({ color: tones[0], alpha: (1 - u) * 0.19 });
      g.ellipse(a[0], a[1], 3 * scale, 1.4 * scale).fill({ color: ink, alpha: 0.28 * (1 - u) });
    }
  }
  for (let j = 0; j < (water ? 10 : 6); j++) {
    const phase = ((stride + 7 * j + id) % 18) / 18;
    const q = body.point(
      -6 - phase * (9 + j * 2),
      (j % 2 ? 1 : -1) * (3 + phase * j),
      0.5 + phase * (1 - phase) * (water ? 34 : 20)
    );
    const r = scale * (0.46 + ((j + id) % 3) * 0.47) * (1 - phase * 0.4);
    g.poly([q[0] - r, q[1], q[0], q[1] - r * 1.6, q[0] + r * 1.4, q[1] + r * 0.61, q[0], q[1] + r]).fill({
      color: tones[j % 3],
      alpha: 1 - phase,
    });
  }
}

// A metacarpal and a second, independently swinging joint keep the hooves
// grounded on one half of each stride. Antler tips move with the skull.
function runner(a: Pose, k: Species, p: Beast, t: number, beat: number, alert: boolean) {
  const { point: w, oval, line, poly, near } = a;
  const ox = k === 'muskox',
    hog = k === 'boar',
    stocky = ox || hog,
    caribou = k === 'caribou';
  const moving = p.speed > 0;
  const pace = Math.min(1, p.speed / 8);
  const base = ox ? 0x52362e : hog ? 0x6a4942 : caribou ? 0x8a6753 : k === 'elk' ? 0xb37945 : 0xbb7140;
  const coat = illuminate(shade(base, p.id % 3 === 0 ? 0.87 : p.id % 3 === 1 ? 1.09 : 1), 0.38),
    dark = shade(coat, 0.55),
    sun = shade(coat, 1.32);
  const chest = caribou ? 0xebe2ce : stocky || k === 'elk' ? dark : coat;
  const lift = moving ? Math.max(0, Math.sin(t)) * (stocky ? 1.1 : 2.5) * pace : 0.46 * Math.sin(beat);
  const high = (stocky ? 9 : 12) + lift;
  const h = high + (stocky ? -1 : alert ? 4 : 1 + Math.sin(beat) * 3) + (moving ? 0.9 * Math.sin(t) : 0);
  a.shadow(12, stocky ? 6 : 4, high);
  const leg = (side: number) => {
    for (const dir of [-1, 1]) {
      const b = t + side * 0.61 + dir * 1.4,
        u = moving ? Math.sin(b) * (stocky ? 4 : 6) : dir * 0.23,
        rise = moving ? Math.max(0, Math.cos(b)) * 3 : 0;
      const joint = w(dir * 7 + u * 0.38 + dir * 1.4, side * 2, high * 0.52 + rise * 0.67);
      const foot = w(dir * 6.7 + u, side * 2.18, lift + rise);
      line(w(dir * 6.3, side * 1.95, high), joint, stocky ? 3.6 : 2.9, side === near ? coat : dark);
      line(joint, foot, stocky ? 2.27 : 1.52, stocky ? dark : caribou ? 0xd3cab9 : shade(coat, 0.76));
      oval(foot, 1.44, 0.81, ink);
    }
  };
  leg(-near);
  line(w(-8, 0, high + 1), w(-12, 0, high + (moving ? 4 : -1)), 2.46, stocky ? dark : cream);
  line(w(-6.4, 0, high), w(6.2, 0, high), stocky ? 12 : 9.5, dark);
  line(w(-6.6, 0, high + 1), w(6.4, 0, high + 2), stocky ? 10 : 8.2, coat);
  oval(w(-6.8, 0, high + 0.64), 3, 3.7, stocky ? coat : 0xefe1bd);
  leg(near);
  if (ox) {
    for (let i = 0; i < 15; i++) {
      const x = i * 1.4 - 9;
      poly(
        i % 3 ? dark : coat,
        w(x - 1, near * 3, high + 4),
        w(x - 0.8 + Math.sin(t) * 0.7, near * 3.9, lift + 1 + Math.sin(i * 2.1)),
        w(x + 2, near * 3, high + 3)
      );
    }
    line(w(-6, 0, high + 3), w(5, 0, high + 5), 5.7, coat);
  }
  line(w(-6, 0, high + (stocky ? 6 : 4.7)), w(6, 0, high + (stocky ? 7 : 5.4)), 1.64, sun);
  line(w(6, 0, high + 2), w(11, 0, h + 1.6), stocky ? 9.8 : 6.7, chest);
  poly(chest, w(6, 0, high), w(10, 0, high - 5), w(12, 0, h + 2));
  const q = (f: number, y: number, z: number) => w(12 + f, y, h + z);
  function horn(side: number) {
    const u = (f: number, y: number, z: number) => q(f + side * y * (0.1 + 0.08 * Math.sin(beat)), y * side, z);
    poly(dark, u(-1, 1, 2), u(-3, 4.6, 6), u(2, 2, 3));
    if (hog) {
      poly(cream, u(4, 1.8, -2), u(6, 3, 1.7), u(6, 1.8, -2));
      return;
    }
    if (ox) {
      line(u(0, 0, 4), u(0, 4, 4.1), 3.35, 0xdaba88);
      line(u(0, 4, 4), u(1.4, 6.9, -0.3), 2.5, 0xdaa566);
      line(u(1.4, 6.9, -0.3), u(4, 8.65, 1), 1.78, cream);
      poly(cream, u(3, 8, 0), u(5.2, 9, 4.9), u(4.7, 8.7, 0.53));
      return;
    }
    if (!caribou && p.id % 3 === 2) return;
    const b = caribou ? 0xfbe5bc : 0xe0b275;
    line(u(0, 1, 3), u(-4, 4, 8), 1.42, b);
    line(u(-4, 4, 8), u(-3, 7, 11.5), 1.19, b);
    line(u(-3, 7, 11.5), u(1, 8.3, 12.9), 1.08, b);
    for (let j = 0; j < 3; j++)
      line(u(j * 1.35 - 3, 7 + j * 0.5, 11.5 + j * 0.4), u(j * 2.12 - 4, 8 + j * 0.54, 14.3 + j * 0.5), 0.8, cream);
    line(u(-1, 2, 4.4), u(4, 4, 6), 1.05, b);
    if (caribou) line(u(4, 4, 6), u(6, 3, 8), 1.48, cream);
  }
  horn(-near);
  oval(q(0, 0, 1), stocky ? 5 : 3.6, stocky ? 5 : 3.2, dark);
  line(q(0, 0, 1.7), q(5, 0, -1), stocky ? 5.88 : 4.74, ox ? dark : coat);
  oval(q(5, 0, -1), 2.41, 1.95, hog ? 0xd79073 : ink);
  oval(q(1.7, near * 2.5, 1.65), 1.1, 0.82, ink);
  oval(q(1.9, near * 2.6, 1.84), 0.44, 0.44, cream);
  horn(near);
}

// Short takeoff aircraft. Wings and floats are projected in the same axes
// as the fuselage, with a separate contact shadow on the road.
function air(g: Graphics, r: Point, h: number, z: number, time: number, shadow: boolean) {
  const box = (x: number, y: number, l: number, d: number, dz: number, hgt: number, c: number) => {
    const p = headingOffset(r.x, r.y, h, x, y);
    if (shadow) {
      if (l < 0.5) return;
      const corners = [];
      for (const [i, j] of [
        [-1, -1],
        [1, -1],
        [1, 1],
        [-1, 1],
      ]) {
        const q = headingOffset(p.x, p.y, h, (l * i) / 2, (d * j) / 2),
          b = worldToScreen(q.x, q.y, z);
        corners.push(b.x, b.y);
      }
      g.poly(corners).fill({ color: 0x1a2226, alpha: 0.27 });
    } else drawOrientedIsoBox(g, p.x, p.y, h, l, d, z + dz, hgt, c, shade(c, 0.72), shade(c, 0.51));
  };
  const gold = 0xffb82e;
  box(0, 0, 4.96, 0.85, 0, 0.66, gold);
  box(-2.45, 0, 2, 0.46, 0.21, 0.39, cream);
  box(-2.91, 0, 0.7, 3.1, 0.5, 0.12, coral);
  box(-3.04, 0, 0.72, 0.13, 0.55, 0.85, gold);
  box(1.15, 0, 1.3, 0.88, 0.61, 0.48, 0x324b53);
  for (const s of [-1, 1]) {
    box(0.4, 1.92 * s, 1.3, 3.88, 1.1, 0.14, gold);
    box(0.4, 3.32 * s, 1.32, 0.27, 1.12, 0.15, ink);
    box(0.4, 4.21 * s, 1.3, 0.72, 1.11, 0.14, coral);
    box(0.56, 0.7 * s, 0.21, 0.12, -0.52, 0.88, ink);
    box(0.52, 0.7 * s, 3.1, 0.25, -0.64, 0.18, 0xd5e1d8);
  }
  if (shadow) return;
  const pivot = headingOffset(r.x, r.y, h, 2.59, 0);
  const rotor = worldToScreen(pivot.x, pivot.y, z + 0.43);
  g.circle(rotor.x, rotor.y, 23).fill({ color: cream, alpha: 0.19 });
  for (const s of [-1, 1])
    g.moveTo(rotor.x, rotor.y)
      .lineTo(rotor.x + s * 22 * Math.cos(time * 44), rotor.y + s * 22 * Math.sin(time * 44))
      .stroke({ color: ink, width: 3 });
}

// The leading shoulder tucks at launch and folds down into the hit.
// Keep every planted hoof projected at terrain height.
function brace(body: Pose, amount: number) {
  const project = body.point;
  body.point = (f, l, z) => {
    const fore = Math.min(1, Math.max(0, (f + 5) / 20));
    const pitch = amount * fore;
    return project(f + pitch * (z * 0.17 - 1.62), l, Math.max(0, z - pitch * Math.min(z * 0.39, 5.7)));
  };
}

// A hoof inside an unbroken part of the chassis must be hidden behind it,
// including during the few frames in which the vehicle is tossed through.
function herdDepth(herd: Herd, spot: Point, z: number) {
  let order = depthKey(spot.x, spot.y, z) + 320;
  if (herd.drive)
    for (const v of herd.drive.hit.keys()) {
      if (Math.abs(v.elev - z) > 1.23) continue;
      const x = spot.x - v.x,
        y = spot.y - v.y;
      if (Math.abs(x) > 7 || Math.abs(y) > 7) continue;
      const c = Math.cos(v.heading),
        d = Math.sin(v.heading);
      const spec = vehicleDefinition(v.definitionId);
      const half = v.scale * (v.status === 'wreck' ? 0.42 : 0.49);
      if (Math.abs(x * c + y * d) <= spec.length * half && Math.abs(y * c - x * d) <= spec.width * half) {
        order = Math.min(order, depthKey(v.x, v.y, v.elev) - 2700);
      }
    }
  return order;
}

// The source remains fixed at the actual bumper contact. Wind carries
// road dust farther than gravel, while loose panels tumble in a low arc.
function billow(g: Graphics, b: StampedeBlow, age: number, soil: Footing) {
  const tone = kicked[soil],
    wet = soil === 'water' || soil === 'slush';
  const push = Math.min(1, 0.35 + b.push / 13);
  const phase = age / 1.31;
  const at = (along: number, lateral: number, z: number) => {
    const v = headingOffset(b.x, b.y, b.heading, along, lateral);
    return worldToScreen(v.x, v.y, b.z + z);
  };
  for (let i = 0; i < 14; i++) {
    const u = phase * (1 + (i % 4) * 0.22);
    if (u >= 1) continue;
    const k = i % 2 ? 1 : -1;
    const drift = (1 - (1 - u) ** 3) * push;
    const q = at(
      ((i % 5) - 1.6) * 1.25 * drift + u * u,
      k * (0.26 + (i % 7) * 0.59 * drift),
      0.19 + u * (2.35 + 0.83 * Math.sin(i * 5))
    );
    const r = (8 + (i % 4) * 3 + u * 24) * push;
    g.ellipse(q.x, q.y, r, r * 0.68).fill({ color: tone[i % 2], alpha: (1 - u) * (wet ? 0.24 : 0.39) });
    g.ellipse(q.x + 2, q.y - r * 0.28, r * 0.74, r * 0.51).fill({ color: tone[2], alpha: (1 - u) * 0.17 });
  }
  for (let i = 0; i < 30; i++) {
    const u = age / (0.54 + (i % 7) * 0.091);
    if (u >= 1) continue;
    const a = b.heading + i * 2.39996;
    const r = (1 - (1 - u) ** 2) * (1 + (i % 5) * 0.78) * push;
    const q = at(r * (0.81 + Math.cos(a)), r * Math.sin(a), 0.78 * (1 - u) + u * (1 - u) * (3 + (i % 8)));
    const glass = i % 4 === 0,
      body = b.wreck && i % 9 === 1;
    const col = body ? 0x405166 : glass ? 0xe1fbff : tone[i % 3];
    const k = (body ? 7.46 : glass ? 3.42 : 2.13) * push;
    const dx = k * Math.cos(u * 7.6 + a),
      dy = k * Math.sin(u * 7.6 + a);
    const alpha = Math.min(1, (1 - u) * 4);
    g.poly([q.x - dx, q.y - dy, q.x + dx, q.y + dy, q.x - dy * 0.88, q.y + dx * 0.78]).fill({ color: col, alpha });
    if (glass || body)
      g.moveTo(q.x - dx, q.y - dy)
        .lineTo(q.x + dx, q.y + dy)
        .stroke({ width: 1.3, color: 0xd5f8ff, alpha });
  }
  if (age < 0.19) {
    const q = at(0, 0, 0.71),
      u = age / 0.19;
    for (let i = 0; i < 9; i++) {
      const a = i * 2.39996,
        reach = push * (19 + (i % 4) * 9) * (0.38 + 0.88 * u);
      const dx = Math.cos(a) * reach,
        dy = Math.sin(a) * reach * 0.73 - 7;
      g.moveTo(q.x + dx * u, q.y + dy * u)
        .lineTo(q.x + dx, q.y + dy)
        .stroke({ width: 2.64, color: wet ? 0xf4ffff : 0xffcc6d, alpha: 1 - u });
    }
  }
}
type Submit = (cmd: DivineCommand & { offsetX?: number; offsetY?: number }) => void;
export function drawWildlife(w: Wildlife, submit: Submit, visible: (x: number, y: number) => boolean) {
  const t = w.works.time,
    snow = w.works.town.frozen || w.works.town.look === 'winter';
  for (const [index, herd] of w.herds.entries()) {
    const key = 'herd:' + index + ':',
      run = herd.drive,
      origin = herd.center;
    const signal = run?.cause === 'flare';
    const color = signal ? green : coral;
    const recoil = new Map<number, number>();
    if (run)
      for (let i = run.blows.length - 1; i >= 0; i--) {
        const b = run.blows[i],
          age = run.age - b.time;
        if (age >= 1.31) break;
        if (age < 0) continue;
        if (age < 0.39 && !recoil.has(b.id)) recoil.set(b.id, Math.cos(age * 3.94) ** 2);
        if (!visible(b.x, b.y)) continue;
        const soil = footing(w, b, snow);
        submit({
          key: key + 'strike:' + i,
          mobile: true,
          depth: depthKey(b.x, b.y, b.z) + 3610,
          run(g) {
            billow(g, b, age, soil);
          },
        });
      }
    for (const p of herd.animals) {
      const drain = herd.kind === 'gator' && range(p, p.home) < 0.28;
      if (herd.kind === 'gator' && visible(p.home.x, p.home.y)) {
        const h = p.home,
          well = worldToScreen(h.x, h.y, h.z + 0.05);
        const rise = run ? run.age - p.delay : -2;
        submit({
          key: key + 'grate:' + p.id,
          depth: depthKey(h.x, h.y) - 200,
          mobile: true,
          offsetX: well.x,
          offsetY: well.y,
          run(g) {
            g.ellipse(0, 1, 29, 15).fill({ color: 0x26382e, alpha: 0.52 });
            g.ellipse(0, 0, 22, 11).fill(0x243635).stroke({ width: 3, color: 0x9e9e84 });
            g.ellipse(0, 1, 20, 9).fill(0x427a72);
            for (let i = -3; i <= 3; i++) {
              const r = Math.sqrt(11 - i * i) * 2.86;
              g.moveTo(i * 5.8, -r)
                .lineTo(i * 5.8, r)
                .stroke({ color: 0x1a2a28, width: 3.3 });
            }
            if (rise >= 0 && rise < 0.56) {
              const u = rise / 0.56;
              for (let i = 0; i < 11; i++) {
                const a = i * 2.4;
                g.circle(
                  Math.cos(a) * u * 40,
                  Math.sin(a) * u * 18 - u * (1 - u) * (72 + 35 * Math.cos(i)),
                  3.4 - 2 * u
                ).fill({ color: i % 2 ? 0x84dccc : 0xeafffa, alpha: 1 - u });
              }
            }
          },
        });
      }
      if (!visible(p.x, p.y)) continue;
      const k = herd.kind,
        spot = shoulder(herd, p),
        at = worldToScreen(spot.x, spot.y, p.z);
      const alert = !!run || !!herd.shield;
      const browse = !alert && !p.speed && k !== 'gator' ? Math.sin(1.35 * t + p.id * 4.26) * 0.13 : 0;
      const a = Math.round(((p.heading + browse) * 48) / tau);
      const stride = Math.round((p.stride * 18) / tau) % 18;
      const beat = Math.round(((t * (1.77 + 0.13 * (p.id % 4)) + p.id * 1.87) * 12) / tau) % 12;
      const soil = k === 'gator' ? 'water' : footing(w, p, snow);
      const start = run ? run.age - p.delay : 1;
      const load = start > -0.4 && start < 0.26 ? Math.sin((Math.PI * (start + 0.4)) / 0.66) * 0.7 : 0;
      const fold = Math.round(6 * Math.max(load, recoil.get(p.id) ?? 0));
      const version = [
        k,
        stride,
        beat,
        a,
        fold,
        alert,
        drain,
        soil,
        Math.min(9, Math.ceil(p.speed)),
        daylight().key,
      ].join('/');
      const scale = sizes[k] * (p.id === 0 ? 1.14 : 0.84 + 0.061 * (p.id % 4));
      const depth = depthKey(spot.x, spot.y, p.z);
      // Contact and kicked dirt belong below the adjacent vehicles and
      // leaves even if the animal's head crosses above the front bumper.
      submit({
        key: key + 'ground:' + p.id,
        depth: depth - 4800,
        mobile: true,
        offsetX: at.x,
        offsetY: at.y,
        version,
        run(g) {
          const body = pose(g, (a * tau) / 48, scale);
          const sun = daylight();
          const heavy = k === 'moose' || k === 'bison' || k === 'muskox';
          const r = heavy ? 9 : 7;
          const rear = body.point(-r, 0, 0),
            fore = body.point(r, 0, 0);
          const contact = (x: number, y: number, w: number, alpha: number) =>
            g
              .moveTo(rear[0] + x, rear[1] + y)
              .lineTo(fore[0] + x, fore[1] + y)
              .stroke({ color: sun.shade, width: scale * w, alpha, cap: 'round' });
          if (sun.direct > 0.28) {
            const reach = (k === 'gator' ? 3 : heavy ? 10 : 8) * scale;
            const dx = (sun.dx - sun.dy) * reach,
              dy = (sun.dx + sun.dy) * reach * 0.5;
            contact(dx, dy, r * 0.83, sun.opacity * 0.54);
            contact(dx * 0.46, dy * 0.46, r * 0.74, sun.opacity * 0.31);
          }
          contact(0, 0, r * 0.97, 0.21);
          for (const hoof of [rear, fore]) body.oval(hoof, 3.21, 1.57, ink, 0.14);
          if (alert && p.speed > 1) strideWake(g, body, stride, p.id, soil);
        },
      });
      submit({
        key: key + p.id,
        depth: herdDepth(herd, spot, p.z),
        mobile: true,
        offsetX: at.x,
        offsetY: at.y,
        version,
        run(g) {
          const body = pose(g, (a * tau) / 48, scale);
          const cycle = (stride * tau) / 18,
            breathe = (beat * tau) / 12;
          body.shadow = () => {};
          if (fold && k !== 'gator') brace(body, fold / 6);
          if (k === 'moose') bull(body, { id: p.id % 4 }, cycle, breathe, p.speed > 2, !alert && p.speed === 0);
          else if (drain && !alert) {
            const w = body.point;
            body.oval(w(2, 0, 2.5), 9, 5, 0x274333);
            body.line(w(1, 0, 3.2), w(12, 0, 1.6), 6.8, 0x506d3c);
            for (const side of [-1, 1]) {
              const eye = w(3, side * 3.4, 5.3);
              body.oval(eye, 1.77, 1.46, 0xfcca49);
              body.oval(eye, 0.42, 1.1, ink);
            }
          } else if (k === 'gator') gator(body, p, t, alert);
          else if (k === 'bison') bison(body, p, t);
          else runner(body, k, p, cycle, breathe, alert);
          if (snow && k !== 'gator') {
            const face = body.point(k === 'moose' ? 22 : 17, 0, k === 'moose' ? 17 : k === 'muskox' ? 9 : 13);
            const phase = beat / 12;
            for (let j = 0; j < 2; j++) {
              const u = phase * (1 + j * 0.52),
                r = scale * (1.4 + 5 * u);
              g.ellipse(face[0] + body.c * u * 8 + u * 7, face[1] - u * 9, r * 1.24, r * 0.79).fill({
                color: 0xf9ffff,
                alpha: 0.33 * (1 - phase),
              });
            }
          }
        },
      });
    }
    if (herd.tracks.length)
      submit({
        key: key + 'dust',
        mobile: true,
        depth: depthKey(origin.x, origin.y) - 5500,
        run(g) {
          for (const q of herd.tracks) {
            if (!visible(q.x, q.y)) continue;
            const a = q.life / 1.3,
              p = worldToScreen(q.x, q.y, q.z + 0.04);
            const u = 1 - a;
            const ground = herd.kind === 'gator' ? 'water' : footing(w, q, snow);
            if (ground === 'water') {
              g.ellipse(p.x, p.y, 5 + u * 19, 2.5 + u * 9.5).stroke({ width: 1.65, color: 0xc5fdfd, alpha: a * 0.63 });
              continue;
            }
            // Toe pairs follow each actual turning angle, with a pale rim
            // where a hoof has cut through the snow.
            const h = q.angle + Math.PI / 4;
            const side = Math.sin(q.x * 5.5 + q.y * 0.7) > 0 ? 1 : -1;
            for (const j of [-1, 1]) {
              const d = side * 4 + j * 1.41;
              const x = p.x - Math.sin(h) * d,
                y = p.y + Math.cos(h) * d * 0.5;
              g.moveTo(x, y)
                .lineTo(x + Math.cos(h) * 3, y + Math.sin(h) * 1.5)
                .stroke({ color: ink, width: 1.9, alpha: a * 0.5, cap: 'round' });
              if (snow) g.ellipse(x, y + 1.6, 1.25, 0.71).fill({ color: 0xffffff, alpha: a * 0.81 });
            }
            if (ground === 'slush') continue;
            const drift = Math.sin(q.x * 7.17 + q.y * 4.78);
            const dx = p.x + drift * u * 23,
              dy = p.y - (22 + 12 * drift) * u;
            const width = (9 + u * 27) * (1 + 0.28 * drift);
            const tint = kicked[ground];
            for (const sign of [-1, 1])
              g.ellipse(dx + sign * width * 0.5, dy + sign * drift * 6, width * 0.83, width * 0.53).fill({
                color: sign > 0 ? tint[0] : tint[1],
                alpha: (ground === 'pavement' ? 0.23 : 0.31) * a,
              });
          }
        },
      });
    if (run && run.age < 0.75) {
      submit({
        key: key + 'path',
        mobile: true,
        depth: depthKey(origin.x, origin.y) - 9200,
        run(g) {
          const sx = run.target.x - run.origin.x,
            sy = run.target.y - run.origin.y;
          const count = Math.max(2, Math.floor(Math.hypot(sx, sy) / 1.55));
          for (let i = 1; i <= count; i++) {
            const k = i / count;
            const q = { x: run.origin.x + sx * k, y: run.origin.y + sy * k };
            const z = herd.field.height(herd.field.cell(q.x, q.y)) + 0.14;
            const p = worldToScreen(q.x, q.y, z);
            for (const s of [-1, 1]) {
              const end = headingOffset(q.x, q.y, run.angle, -0.72, s * 0.62);
              const e = worldToScreen(end.x, end.y, z);
              for (const width of [6, 3])
                g.moveTo(e.x, e.y)
                  .lineTo(p.x, p.y)
                  .stroke({
                    width,
                    color: width === 6 ? ink : (i + Math.floor(-t * 10)) % 4 === 0 ? cream : color,
                    alpha: 0.9,
                  });
            }
          }
          const goal = worldToScreen(run.target.x, run.target.y, herd.field.height(herd.field.target));
          for (const r of [34, 42 + 5 * Math.cos(t * 8)])
            g.ellipse(goal.x, goal.y, r, r * 0.5).stroke({ color, width: 3 });
        },
      });
    }
    if (run && signal && run.age < 2) {
      const z = origin.z,
        h = Math.cos(run.angle + Math.PI / 4) >= 0 ? -0.12 : Math.PI * 0.64;
      const q = offset(run.source, h, (run.age + 0.52) * 24);
      if (run.age < 1.15) {
        submit({
          key: key + 'shadow',
          depth: depthKey(q.x, q.y) - 5000,
          mobile: true,
          run: (g) => air(g, q, h, z + 0.05, t, true),
        });
        submit({
          key: key + 'air',
          depth: depthKey(q.x, q.y) + 22000,
          mobile: true,
          run: (g) => air(g, q, h, z + 4.6 + Math.abs(run.age) * 2.1, t, false),
        });
      }
      if (run.age >= -0.52)
        submit({
          key: key + 'flare',
          depth: depthKey(run.source.x, run.source.y) + 6200,
          mobile: true,
          run(g) {
            const fall = Math.max(0, -run.age / 0.52);
            const p = worldToScreen(run.source.x, run.source.y, z + 0.38 + 5.35 * fall);
            for (let i = 0; i < 15; i++) {
              const life = (i / 15 + t * 0.77) % 1;
              g.circle(p.x + life * (17 + 8 * Math.sin(i + t)), p.y - life * 66, 6 + life * 13).fill({
                color: i % 3 ? 0xee4332 : 0xff9d58,
                alpha: (1 - life) * 0.52,
              });
            }
            g.circle(p.x, p.y, 29 + 3 * Math.sin(46 * t))
              .fill({ color: 0xff5215, alpha: 0.27 })
              .circle(p.x, p.y, 11)
              .fill(coral)
              .circle(p.x, p.y, 6)
              .fill(0xfff3af);
          },
        });
    }
    if (visible(origin.x, origin.y) && (!run || run.age < 0.25))
      submit({
        key: key + 'head',
        mobile: true,
        depth: depthKey(origin.x, origin.y) + 8400,
        run: (g) => {
          const label = run
            ? run.cause === 'warden'
              ? 'WARDEN'
              : signal
                ? 'FLARE'
                : 'BREAK'
            : herd.shield
              ? 'BRACED'
              : species[herd.kind].name.toUpperCase();
          const p = worldToScreen(origin.x, origin.y, origin.z + 5.4);
          g.poly([p.x - 6, p.y, p.x + 6, p.y, p.x, p.y + 8]).fill(ink);
          placard(g, origin.x, origin.y, origin.z + 6.64, label, run ? color : 0x9de2ae);
        },
      });
  }
}
