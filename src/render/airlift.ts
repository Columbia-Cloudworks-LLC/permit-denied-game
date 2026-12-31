import type { Graphics } from 'pixi.js';
import { worldToScreen } from '../world/iso';
import { daylight, shadowFill } from './lighting';
import { currentGround, groundZ } from './groundProjection';
import { Airframe, Flight, tire, silver, glass, type XYZ } from './airframe';

const red = 0xd64b2d,
  cream = 0xffefd1,
  yellow = 0xfac048,
  steel = 0x4c6371;

function portholes(m: Airframe, side: number, y: number, z: number, size: number, row: number[]) {
  for (const x of row) {
    m.disc(tire, [x, side * y, z], size, 'y', side, 8);
    m.disc(glass, [x, side * (y + 0.01), z + 0.04], size * 0.72, 'y', side, 8);
  }
}

/** Twin rotor heavy lift and single rotor troop ship. */
export function copterModel(tandem: boolean) {
  const m = new Airframe([tandem ? [-6.1, 5.21] : [-2.23, 1.64]]),
    olive = tandem ? 0xa0a66f : 0x77895c,
    dark = tandem ? 0x67764d : 0x455744;
  if (tandem) {
    m.hull(
      0,
      olive,
      [
        [-7.7, 0.98, 0.68, 0.73, dark],
        [-6.1, 1.43, 1.27, 0.12],
        [-5.02, 1.45, 1.45, 0],
        [-0.53, 1.45, 1.45, 0],
        [0.53, 1.45, 1.45, 0, yellow],
        [4.87, 1.45, 1.45, 0],
        [5.21, 1.44, 1.44, 0, dark],
        [6.27, 1.33, 1.31, -0.03, glass],
        [7.37, 0.89, 0.85, -0.32, glass],
        [7.71, 0.44, 0.49, -0.48, dark],
      ],
      8,
      true
    );
    // Raised aft transmission, lower forward transmission, counter-rotating heads.
    m.foil(
      1,
      olive,
      [
        [1, -3.6, -7.68, 0, 1.07],
        [2.7, -4.97, -6.85, 0, 0.74],
        [3.14, -5.29, -6.66, 0, 0.61, red],
      ],
      true
    );
    m.hull(0, dark, [
      [2.72, 0.45, 0.1, 1.39],
      [4.41, 0.72, 0.52, 1.5],
      [5.47, 0.7, 0.51, 1.5],
      [6.14, 0.41, 0.12, 1.39],
    ]);
    m.box(tire, -5.92, 0, 3.32, 0.33, 0.33, 0.68);
    m.box(tire, 5.03, 0, 2.16, 0.33, 0.33, 0.76);
    m.box(dark, 6.48, 0, 0.43, 1.68, 0.18, 1.29);
  } else {
    m.hull(
      0,
      olive,
      [
        [-10.26, 0.21, 0.21, 0.96],
        [-4.18, 0.49, 0.45, 0.33, dark],
        [-2.23, 1.21, 1.15, 0.06],
        [1.64, 1.21, 1.15, 0.06],
        [2.9, 1.14, 1.06, 0, glass],
        [4.01, 0.76, 0.59, -0.36, glass],
        [4.29, 0.21, 0.28, -0.48, dark],
      ],
      8,
      true
    );
    m.foil(
      1,
      dark,
      [
        [0.53, -9.07, -10.4, 0, 0.17],
        [2.92, -10.04, -10.61, 0, 0.11],
        [3.11, -10.08, -10.63, 0, 0.1, yellow],
      ],
      true
    );
    m.hull(0, dark, [
      [-2.97, 0.56, 0.21, 1.01],
      [-1.95, 0.88, 0.55, 1.07],
      [0.76, 0.79, 0.55, 1.07],
      [1.81, 0.61, 0.21, 1.03],
    ]);
    m.box(tire, 0, 0, 1.83, 0.31, 0.31, 0.96);
    m.box(dark, 2.81, 0, 0.35, 1.98, 0.16, 1.12);
  }
  for (const s of [-1, 1]) {
    if (tandem) {
      // Cargo door, lower guide, grab rail and slatted turbine grilles.
      m.box(dark, -0.04, 1.452 * s, 0.07, 1.49, 0.068, 1.52);
      m.box(glass, 0.04, 1.493 * s, 0.31, 0.88, 0.042, 0.58);
      m.box(yellow, -0.05, 1.541 * s, -0.52, 1.31, 0.13, 0.12);
      for (let i = 0; i < 4; i++) m.box(tire, -5.9 + i * 0.36, 1.776 * s, 1.52, 0.15, 0.08, 0.54);
      m.hull(1.41 * s, dark, [
        [-5.93, 0.31, 0.31, -0.79],
        [-5.11, 0.52, 0.52, -0.79],
        [4.88, 0.52, 0.52, -0.79],
        [5.58, 0.23, 0.23, -0.79],
      ]);
      m.hull(1.18 * s, dark, [
        [-7.31, 0.38, 0.38, 1.4, tire],
        [-6.87, 0.47, 0.47, 1.4, steel],
        [-4.52, 0.58, 0.58, 1.4],
        [-4.21, 0.47, 0.47, 1.4, tire],
      ]);
      portholes(m, s, 1.46, 0.16, 0.28, [-4.12, -2.84, -1.56, 1.56, 2.84, 4.12]);
    } else {
      m.foil(s, dark, [
        [0, -8.14, -9.46, 0.71, 0.14],
        [2.24, -8.36, -9.56, 0.69, 0.11],
      ]);
      m.hull(0.78 * s, dark, [
        [-2.82, 0.36, 0.36, 1.11, tire],
        [-2.38, 0.45, 0.45, 1.11, steel],
        [0.77, 0.45, 0.45, 1.11],
        [0.93, 0.43, 0.43, 1.11, tire],
      ]);
      m.box(tire, -0.3, 1.225 * s, 0, 2.23, 0.06, 1.59);
      m.box(steel, -0.3, 1.272 * s, 0.84, 2.41, 0.11, 0.1);
      m.box(yellow, -0.3, 1.59 * s, -0.76, 2.47, 0.11, 0.12);
      m.box(dark, -1.71, 1.21 * s, 0.03, 0.33, 0.17, 1.61);
      m.box(yellow, -6.91, 0.41 * s, 0.74, 0.29, 0.115, 0.41);
      m.box(glass, 1.07, 1.225 * s, 0.11, 0.75, 0.07, 0.74);
      m.box(dark, -0.3, 1.35 * s, -0.88, 2.65, 0.41, 0.21);
    }
    // Painted windscreen pillars and a dark sill break up the glare.
    const a = tandem ? 5.19 : 1.68,
      b = tandem ? 6.28 : 2.94,
      c = tandem ? 7.24 : 3.94;
    const base = tandem ? 1.34 : 1.14;
    const pillar: XYZ[] = [
      [a, s * base * 0.42, base + 0.08],
      [b, s * base * 0.43, base - 0.03],
      [c, s * base * 0.24, tandem ? 0.66 : 0.34],
      [c, s * base * 0.36, tandem ? 0.66 : 0.34],
      [b, s * base * 0.57, base - 0.13],
      [a, s * base * 0.53, base - 0.04],
    ];
    m.panel(dark, s < 0 ? pillar.reverse() : pillar);
    m.box(dark, b, s * base, 0.02, 0.13, 0.124, base * 1.23);
    for (const x of tandem ? [-4.51, 4.22] : [-2.31, 1.24]) {
      const y = s * (tandem ? 1.53 : 1.01);
      m.box(steel, x, y, -1.26, 0.16, 0.18, 0.88);
      m.box(tire, x, y, -1.71, 0.64, 0.35, 0.52);
      m.disc(tire, [x, y + 0.19 * s, -1.71], 0.38, 'y', s, 8);
      m.disc(silver, [x, y + 0.2 * s, -1.71], 0.17, 'y', s, 8);
    }
  }
  return m;
}

/** The disk and the moving blade tips lie in the same plane as the head.
 * A short swept wedge follows each leading edge to soften the strobe. */
function rotor(g: Graphics, f: Flight, hub: XYZ, r: number, phase: number, count: number, tail = false) {
  const [x, y, z] = hub;
  const q = (a: number, k: number) => {
    const dx = r * k * Math.cos(a),
      dy = r * k * Math.sin(a);
    return tail ? f.point(x + dx, y, z + dy) : f.point(x + dx, y + dy, z);
  };
  const disk: number[] = [];
  for (let i = 0; i < 36; i++) {
    const p = q((i * Math.PI) / 18, 1);
    disk.push(p.x, p.y);
  }
  g.poly(disk).fill({ color: silver, alpha: 0.104 });
  for (let i = 0; i < count; i++) {
    const a = phase + (i * Math.PI * 2) / count;
    const sign = hub[0] === -5.92 ? -1 : 1;
    const blade = (lo: number, hi: number, w: number, color: number, alpha: number, delay = 0) => {
      const angle = a - sign * delay;
      const l = q(angle, lo),
        r = q(angle, hi),
        b = q(angle - (sign * w) / hi, hi),
        c = q(angle - (sign * w) / Math.max(0.29, lo), lo);
      g.poly([l.x, l.y, r.x, r.y, b.x, b.y, c.x, c.y]).fill({ color, alpha });
    };
    // Time-integrate the tip over part of a frame. Separate sectors
    // preserve its arc, and reverse it on the aft transmission.
    for (let j = 0; j < 5; j++) {
      const delay = j * 0.079,
        u = (5 - j) / 5;
      blade(0.41, 0.92, 0.071, tire, 0.23 * u, delay);
      blade(0.91, 1, 0.079, yellow, 0.48 * u, delay);
    }
    blade(0.06, 0.9, 0.045, tire, 0.56);
    blade(0.9, 1, 0.044, yellow, 0.69);
  }
  const p = f.point(...hub);
  g.circle(p.x, p.y, tail ? 2 : 5)
    .fill(tire)
    .circle(p.x, p.y - 1, tail ? 0.92 : 2.84)
    .fill(silver);
}
// Blade shadows follow the same bank and phase as the head. Close to
// the street, short irregular streaks and curling dust travel outwards
// beneath each transmission. They are ground art, below vehicles and feet.
function wash(g: Graphics, f: Flight, t: number, floor: number, hub: XYZ, r: number, phase: number, count: number) {
  const [x, y, z] = hub;
  const p = f.cast(floor, x, y, z);
  const h = Math.max(0, f.z - floor);
  const strength = Math.max(0, Math.min(1, (19 - h) / 11));
  const disk: number[] = [];
  for (let i = 0; i < 24; i++) {
    const a = (i * Math.PI) / 12;
    const v = f.cast(floor, x + r * Math.cos(a), y + r * Math.sin(a), z);
    disk.push(v.x, v.y);
  }
  const alpha = 0.19 + 0.81 * daylight().direct;
  g.poly(disk).fill(shadowFill(alpha * (0.034 + 0.04 * strength)));
  for (let i = 0; i < count; i++) {
    const a = phase + (i * 2 * Math.PI) / count;
    const q = f.cast(floor, x + r * Math.cos(a), y + r * Math.sin(a), z);
    g.moveTo(p.x, p.y)
      .lineTo(q.x, q.y)
      .stroke({ ...shadowFill(alpha * (0.035 + 0.085 * strength)), width: 6.6 });
  }
  if (!strength) return;
  const axis = f.hardpoint(...hub);
  const site = (radius: number, a: number, elevation = 0) => {
    const x = axis.x + radius * Math.cos(a),
      y = axis.y + radius * Math.sin(a);
    return worldToScreen(x, y, (currentGround() ? groundZ(x, y) : floor) + elevation);
  };
  for (let i = 0; i < 17; i++) {
    const cycle = t * (1.18 + (i % 3) * 0.26) + i * 0.618;
    const u = cycle - Math.floor(cycle);
    const a = i * 2.39996 + u * 0.27 + hub[0];
    const radius = r * f.scale * (0.36 + 0.89 * u) + u * 0.6;
    const rise = Math.max(0, u - 0.57) * 0.84;
    const v = site(radius, a, rise);
    const opacity = strength * Math.sin(u * Math.PI);
    const pale = i % 3 ? 0xffe4ae : 0xc0d8df;
    if (i % 2) {
      let prior = v;
      for (let k = 1; k <= 4; k++) {
        const q = site(radius * (1 - k * 0.078), a - k * k * 0.013, rise * (1 - k * 0.19));
        g.moveTo(prior.x, prior.y)
          .lineTo(q.x, q.y)
          .stroke({
            width: (1.31 + u * 1.12) * (1 - k * 0.17),
            color: pale,
            alpha: opacity * (0.42 - k * 0.072),
          });
        prior = q;
      }
      g.circle(v.x, v.y, 1.35 + u).fill({ color: pale, alpha: opacity * 0.64 });
    } else {
      const w = 5 + 13 * u;
      g.ellipse(v.x, v.y, w, w * 0.47).fill({ color: pale, alpha: 0.159 * opacity });
      g.ellipse(v.x - w * 0.55, v.y - w * 0.21, w * 0.67, w * 0.32).fill({ color: pale, alpha: 0.091 * opacity });
    }
  }
}

const helicopters: Airframe[] = [];
export function helicopter(g: Graphics, f: Flight, t: number, ground: number, shadowOnly: boolean, tandem = false) {
  const model = (helicopters[+tandem] ??= copterModel(tandem));
  if (shadowOnly) {
    f.shadow(g, model, ground);
    if (tandem) {
      wash(g, f, t, ground, [5.03, 0, 2.54], 8.81, t * 21, 3);
      wash(g, f, t, ground, [-5.92, 0, 3.66], 8.81, -t * 21 + Math.PI / 3, 3);
    } else wash(g, f, t, ground, [0, 0, 2.31], 8.15, t * 23, 4);
    return;
  }
  const tail = () => rotor(g, f, [-10.16, 0.28, 2.17], 1.53, t * 43, 4, true);
  if (!tandem && f.view.y <= 0) tail();
  f.paint(g, model);
  const pulse = 0.16 + 0.84 * Math.max(0, Math.cos(t * 8.4)) ** 8;
  f.lamp(g, tandem ? [-6.31, 0, 3.14] : [-10.42, 0, 3.12], red, pulse);
  if (tandem) {
    rotor(g, f, [5.03, 0, 2.54], 8.81, t * 21, 3);
    rotor(g, f, [-5.92, 0, 3.66], 8.81, -t * 21 + Math.PI / 3, 3);
  } else {
    if (f.view.y > 0) tail();
    rotor(g, f, [0, 0, 2.31], 8.15, t * 23, 4);
  }
}

/** The eight-engine flying boat and the opposing four-engine airlifter. */
export function transportModel(rescue: boolean) {
  const m = new Airframe([
      [-3.07, 2.41],
      rescue
        ? [-13.4, -10.22, -7.21, -4.58, -2.15, 0, 2.15, 4.58, 7.21, 10.22, 13.4]
        : [-10.6, -6.2, -1.61, 0, 1.61, 6.2, 10.6],
    ]),
    body = rescue ? 0xf3ae4a : 0x89937a,
    light = rescue ? 0xffda87 : 0xb4bda9,
    dark = rescue ? 0xb06129 : 0x576452,
    stripe = rescue ? red : 0x38493e,
    span = rescue ? 17 : 13.4;
  m.hull(
    0,
    body,
    [
      [-11.68, 0.14, 0.18, 1.27],
      [-9.26, 0.49, 0.58, 1.01],
      [-5.68, 1.23, 1.17, 0.36],
      [-2.52, 1.61, 1.62, 0],
      [4.88, 1.61, 1.62, 0],
      [6.48, 1.43, 1.41, -0.05],
      [7.65, 1.07, 1.03, -0.11],
      [8.86, 0.23, 0.32, -0.17, stripe],
    ],
    8,
    true
  );
  m.hull(0, light, [
    [2.28, 0.42, 0.27, 1.4],
    [4.35, 1.12, 0.72, 1.84],
    [5.55, 1.11, 0.69, 1.84],
    [6.54, 0.98, 0.58, 1.75, glass],
    [7.74, 0.47, 0.32, 0.94, glass],
  ]);
  // Separate panes divide the curved windscreen along its actual slope.
  for (const s of [-1, 1]) {
    const pane: XYZ[] = [
      [5.48, 0.09 * s, 2.54],
      [5.51, 0.94 * s, 2.51],
      [6.6, 0.78 * s, 2.29],
      [7.38, 0.12 * s, 1.64],
    ];
    m.panel(0x295573, s > 0 ? pane.reverse() : pane);
  }
  m.box(cream, 5.57, 0, 2.43, 0.16, 1.91, 0.25);
  if (rescue) {
    m.hull(0, dark, [
      [-6.02, 0.3, 0.24, -0.66],
      [-0.94, 0.74, 0.56, -1.33],
      [5.41, 0.65, 0.49, -1.31],
      [8.36, 0.21, 0.25, -0.46],
    ]);
    m.box(steel, 0, 0, -1.89, 0.78, 0.55, 0.54);
    m.box(tire, 0, 0, -2.16, 0.57, 0.38, 0.2);
    m.box(yellow, 0, 0, -2.23, 0.37, 0.29, 0.15);
  }
  m.foil(
    1,
    stripe,
    [
      [1.02, -6.05, -11.59, 0, 0.33],
      [4.97, -9.62, -12.06, 0, 0.16],
      [5.38, -10.14, -12.05, 0, 0.13, cream],
    ],
    true
  );
  for (const side of [-1, 1]) {
    m.foil(side, body, [
      [0, -7.76, -11.52, 1.14, 0.26],
      [4.56, -9.54, -12.05, 1.44, 0.17],
      [5.88, -10.13, -12.18, 1.54, 0.12, stripe],
    ]);
    m.foil(side, light, [
      [1.07, 2.41, -3.07, 1.11, 0.47],
      [span * 0.72, 0.99, -2.47, 1.63, 0.27],
      [span * 0.81, 0.75, -2.39, 1.71, 0.236, stripe],
      [span * 0.85, 0.62, -2.36, 1.76, 0.2],
      [span * 0.96, 0.24, -2.25, 1.84, 0.19, stripe],
      [span, -0.31, -1.86, 1.86, 0.16, stripe],
    ]);
    // Flight control hinges, inspection plates and walkways conform to
    // the taper and dihedral of the main wing panel.
    const panel = (start: number, end: number, a: number, b: number, paint: number, raise = 0.029) => {
      const pt = (y: number, u: number): XYZ => {
        const v = (y - 1.07) / (span * 0.72 - 1.07);
        const front = 2.41 - 1.42 * v,
          rear = -3.07 + 0.6 * v;
        const t = 0.47 - 0.2 * v;
        return [
          front + (rear - front) * u,
          y * side,
          1.11 + 0.52 * v + t * (1 - (0.54 * (u - 0.14)) / 0.62) + raise,
        ];
      };
      const points = [pt(start, a), pt(end, a), pt(end, b), pt(start, b)];
      m.panel(paint, side < 0 ? points.reverse() : points);
    };
    panel(1.76, span * 0.71, 0.727, 0.749, dark);
    panel(1.81, span * 0.71, 0.714, 0.727, cream);
    panel(1.83, 1.99, 0.16, 0.715, dark);
    for (const y of rescue ? [4.61, 7.38, 10.23] : [5.93]) {
      panel(y - 0.067, y + 0.067, 0.62, 0.761, dark);
      panel(y - 0.36, y + 0.36, 0.39, 0.52, dark);
      panel(y - 0.29, y + 0.29, 0.402, 0.505, body, 0.052);
      panel(y - 0.21, y + 0.21, 0.424, 0.447, cream, 0.073);
    }
    m.box(stripe, 1.15, side * 1.61, -0.31, 7.53, 0.055, 0.27);
    m.box(stripe, 0.04, side * 0.39, 1.63, 7.19, 0.135, 0.055);
    // Raised metal access covers continue aft of each wing root.
    for (let i = 0; i < 3; i++) m.box(dark, -3.47 - 0.5 * i, side * 0.31, 1.59, 0.13, 0.47, 0.075);
    portholes(m, side, 1.623, 0.25, 0.195, [-2, -0.98, 0.04, 1.06, 2.08, 3.1, 4.12]);
    if (rescue) {
      for (const x of [-1.74, 0.17]) m.box(steel, x, 12.7 * side, 0.16, 0.13, 0.17, 2.99);
      m.hull(side * 12.7, stripe, [
        [-3.24, 0.11, 0.11, -1.15],
        [-1.71, 0.47, 0.49, -1.47],
        [0.34, 0.47, 0.49, -1.47],
        [1.55, 0.21, 0.14, -1.05],
      ]);
      m.box(cream, -10.34, side * 0.24, 3.55, 0.46, 0.16, 1.86);
      m.box(cream, -10.34, side * 0.25, 3.55, 1.77, 0.15, 0.45);
    }
    for (const k of rescue ? [3.17, 5.99, 8.81, 11.63] : [3.87, 8.49]) {
      const x = 3.51 - k * 0.125,
        y = k * side,
        z = 1.15 + k * 0.034;
      m.hull(
        y,
        dark,
        [
          [x - 3.8, 0.26, 0.24, z],
          [x - 2.13, 0.66, 0.64, z],
          [x - 0.58, 0.65, 0.64, z, body],
          [x - 0.12, 0.63, 0.63, z, steel],
          [x, 0.56, 0.56, z, tire],
        ],
        8
      );
      m.propeller(x + 0.12, y, z, rescue ? 1.34 : 1.89);
      m.shadows.push([
        [x - 2.1, y - 0.62, z],
        [x - 0.12, y - 0.62, z],
        [x + 0.55, y, z],
        [x - 0.12, y + 0.62, z],
        [x - 2.1, y + 0.62, z],
      ]);
      m.box(dark, x - 1.46, y, z + 0.649, 1.06, 0.12, 0.046);
      for (const i of [0, 1, 2]) m.box(steel, x - 1.9 + i * 0.29, y, z + 0.676, 0.1, 0.39, 0.049);
      m.hull(
        y,
        stripe,
        [
          [x, 0.27, 0.27, z],
          [x + 0.31, 0.26, 0.26, z],
          [x + 0.55, 0.09, 0.09, z, cream],
        ],
        6
      );
    }
  }
  return m;
}
