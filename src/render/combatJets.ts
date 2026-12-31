import { Airframe, glass, silver, tire } from './airframe';

const chalk = 0xecf2e8,
  gunmetal = 0x506171,
  red = 0xcf3740,
  gold = 0xf6ad30;

function bubble(m: Airframe, x: number, z: number, length: number, width: number) {
  // Dark sill, two domed panes and a slim metal arch.
  const h = width * 1.33;
  m.hull(0, glass, [
    [x, 0.3 * width, h * 0.09, z, tire],
    [x + length * 0.18, 0.93 * width, h * 0.67, z + 0.12, tire],
    [x + length * 0.39, width, h, z + 0.12],
    [x + length * 0.66, 0.92 * width, h * 0.94, z + 0.1],
    [x + length * 0.69, 0.9 * width, h * 0.92, z + 0.1, gunmetal],
    [x + length * 0.91, width * 0.6, h * 0.51, z],
    [x + length, 0.09, 0.06, z],
  ]);
}

function store(m: Airframe, x: number, y: number, z: number) {
  m.hull(
    y,
    silver,
    [
      [x - 1.29, 0.13, 0.13, z],
      [x - 0.97, 0.13, 0.13, z, gunmetal],
      [x + 0.9, 0.13, 0.13, z],
      [x + 1.3, 0.03, 0.03, z, chalk],
    ],
    6
  );
  m.box(gunmetal, x - 0.99, y, z, 0.39, 0.068, 0.55);
}

export function hornetModel(hostile = false) {
  const m = new Airframe([
    [-6.5, -2.2, 1.6, 4.64],
    [-4.2, -1.8, 0, 1.8, 4.2],
  ]);
  const grey = hostile ? 0x8699aa : 0xb1c5d1,
    light = hostile ? 0x9cabb6 : 0xd4e1de;
  m.hull(
    0,
    grey,
    [
      [-6.66, 0.35, 0.18, 0.17],
      [-5.1, 0.86, 0.63, 0.12],
      [-2.2, 1.18, 0.89, 0.06],
      [1.66, 1.09, 0.95, 0.07],
      [3.1, 0.82, 0.94, 0.07],
      [4.64, 0.72, 0.78, 0.02],
      [5.92, 0.61, 0.6, -0.07],
      [7.32, 0.35, 0.32, -0.18, light],
      [8.64, 0.026, 0.026, -0.32, light],
    ],
    8,
    true
  );
  for (const s of [-1, 1]) {
    const y = s * 0.82;
    // Deep paired intakes, exhaust petals and recessed hot cores.
    m.hull(y, grey, [
      [-7.54, 0.55, 0.55, 0, tire],
      [-7.33, 0.65, 0.65, 0, gunmetal],
      [-6.72, 0.69, 0.69, 0.01, tire],
      [-6.5, 0.71, 0.71, 0.01, silver],
      [-5.7, 0.75, 0.73, 0.01, gunmetal],
      [-3.35, 0.8, 0.81, 0.03],
      [-1.42, 0.81, 0.8, -0.04],
      [1.47, 0.73, 0.69, -0.2],
      [1.6, 0.74, 0.69, -0.2, light],
    ]);
    m.disc(tire, [1.602, y, -0.2], 0.61, 'x', 1);
    m.disc(0xec7932, [-7.543, y, 0], 0.44, 'x', -1);
    m.disc(0xffeca4, [-7.548, y, 0], 0.25, 'x', -1);
    // The nozzle bells and intakes cast separately from the slim fuselage.
    m.shadows.push([
      [-7.5, y - 0.55, 0],
      [-5.7, y - 0.75, 0],
      [1.6, y - 0.74, -0.21],
      [1.6, y + 0.74, -0.21],
      [-5.7, y + 0.75, 0],
      [-7.5, y + 0.55, 0],
    ]);
    m.box(gunmetal, -2.14, s * 0.81, 0.81, 2.03, 0.19, 0.068);
    m.box(light, -2.32, s * 0.81, 0.85, 1.39, 0.12, 0.032);
    // Leading edge root extensions run forward to the cockpit.
    m.foil(s, light, [
      [0.55, 4.55, -3.67, 0.32, 0.27],
      [1.43, 2.2, -3.7, 0.29, 0.23],
      [2.02, 0.24, -3.85, 0.18, 0.14],
    ]);
    m.foil(s, grey, [
      [1.12, 0.97, -3.56, 0.19, 0.25],
      [2.04, 0.35, -3.75, 0.17, 0.2],
      [4.3, -1.25, -3.98, 0.11, 0.14],
      [4.49, -1.4, -4, 0.1, 0.13, chalk],
      [5.7, -2.23, -4.13, 0.065, 0.1, red],
    ]);
    m.foil(s, light, [
      [0.96, -4.74, -6.81, -0.1, 0.16],
      [3.51, -7.02, -8.02, -0.42, 0.086],
    ]);
    m.foil(
      1,
      hostile ? red : light,
      [
        [0.32, -2.49, -6.5, 1.08 * s, 0.19],
        [2.87, -4.6, -6.94, 1.83 * s, 0.096],
        [3.37, -5.05, -6.95, 1.98 * s, 0.072, red],
      ],
      true
    );
    // Two concentric wing roundels follow the dihedral.
    for (const r of [0.43, 0.24]) {
      const disk = Array.from({ length: 10 }, (_, i): [number, number, number] => {
        const a = (i * Math.PI) / 5,
          x = -2.8 + r * Math.cos(a),
          v = 5.04 + s * r * Math.sin(a);
        return [x, s * v, 0.185 + 0.053 * (x + 2.8) - 0.072 * (v - 5.04) + (r < 0.3 ? 0.008 : 0)];
      });
      m.panel(r < 0.3 ? red : chalk, disk);
    }
    m.box(gunmetal, -3.27, s * 5.7, 0.02, 2.15, 0.27, 0.16);
    store(m, -3.08, s * 5.82, 0.09);
    m.box(gunmetal, -1.85, s * 2.96, -0.24, 1.66, 0.16, 0.6);
    store(m, -1.76, s * 2.96, -0.63);
    // Flush red/white squadron marking on each fin.
    const fin = (x: number, z: number): [number, number, number] => [x, s * (1.34 + z * 0.2), z];
    const tab = (x: number, d: number, h: number, c: number) => {
      const f = [fin(x - d, 1.94 - h), fin(x + d, 1.94 - h), fin(x + d, 1.94 + h), fin(x - d, 1.94 + h)];
      m.panel(c, s > 0 ? f.reverse() : f);
    };
    tab(-5.37, 0.75, 0.4, chalk);
    tab(-5.37, 0.29, 0.31, red);
  }
  bubble(m, 1.18, 0.85, 4.04, 0.66);
  return m;
}

export function warthogModel() {
  const m = new Airframe([
      [-6.08, 2.04],
      [-0.91, 0, 0.91],
    ]),
    grey = 0x9aafa9,
    sage = 0x738d8a;
  m.hull(
    0,
    grey,
    [
      [-7.77, 0.12, 0.15, 0.33],
      [-6.6, 0.42, 0.46, 0.25],
      [-3.04, 0.8, 0.82, 0.06, sage],
      [1.27, 0.91, 1.05, 0.03],
      [4.21, 0.86, 1.02, 0.04],
      [6.48, 0.81, 0.85, -0.01],
      [7.63, 0.6, 0.62, -0.11],
      [7.92, 0.35, 0.35, -0.15, gunmetal],
    ],
    8,
    true
  );
  m.hull(-0.15, tire, [
    [7.45, 0.21, 0.21, -0.25],
    [8.24, 0.21, 0.21, -0.25],
    [8.44, 0.24, 0.24, -0.25, gunmetal],
  ]);
  m.disc(tire, [8.45, -0.15, -0.25], 0.16, 'x', 1);
  bubble(m, 2.75, 0.89, 3.9, 0.69);
  for (const s of [-1, 1]) {
    m.foil(s, grey, [
      [0.61, 2.04, -2.46, -0.37, 0.39],
      [3.03, 2.04, -2.4, -0.37, 0.37],
      [5.96, 1.89, -1.72, -0.08, 0.25, sage],
      [7.73, 1.72, -1.19, 0.08, 0.18],
      [8.08, 1.68, -1.08, 0.12, 0.16, gold],
      [8.65, 1.59, -0.91, 0.19, 0.14],
      [8.81, 1.25, -0.61, 0.25, 0.1, sage],
    ]);
    m.hull(3.13 * s, sage, [
      [-1.98, 0.33, 0.25, -0.46],
      [-0.86, 0.57, 0.53, -0.49],
      [1.93, 0.57, 0.53, -0.49],
      [2.95, 0.49, 0.42, -0.49],
      [3.66, 0.21, 0.23, -0.49],
    ]);
    for (const y of [4.51, 6.64]) {
      m.box(gunmetal, 0.1, y * s, -0.47, 1.82, 0.17, 0.76);
      store(m, 0.08, y * s, -0.9);
    }
    m.foil(s, sage, [
      [0, -5.9, -7.97, 0.21, 0.17],
      [3.49, -6.08, -8.1, 0.21, 0.12],
    ]);
    m.foil(
      1,
      sage,
      [
        [-0.63, -6.49, -7.91, s * 3.45, 0.1],
        [0.26, -5.46, -8.06, s * 3.45, 0.18],
        [2.36, -6.46, -8.33, s * 3.45, 0.13],
        [2.77, -6.69, -8.32, s * 3.45, 0.11, gold],
      ],
      true
    );
    const y = s * 1.69;
    m.box(sage, -3.49, y * 0.54, 0.51, 2.72, 1.65, 0.46);
    m.hull(
      y,
      grey,
      [
        [-5.37, 0.56, 0.56, 0.94, tire],
        [-4.79, 0.72, 0.72, 0.94, gunmetal],
        [-4.55, 0.89, 0.89, 0.94, sage],
        [-4.23, 1.04, 1.04, 0.94],
        [-1.87, 1.04, 1.04, 0.94],
        [-1.58, 0.98, 0.98, 0.94, silver],
      ],
      10
    );
    // Cowl access band, firebreak and raised turbine spine.
    m.shadows.push([
      [-5.37, y - 0.56, 0.94],
      [-4.23, y - 1.04, 0.94],
      [-1.58, y - 0.98, 0.94],
      [-1.58, y + 0.98, 0.94],
      [-4.23, y + 1.04, 0.94],
      [-5.37, y + 0.56, 0.94],
    ]);
    m.hull(
      y,
      sage,
      [
        [-3.76, 1.062, 1.056, 0.94],
        [-3.67, 1.062, 1.056, 0.94],
      ],
      10
    );
    m.box(sage, -3.15, y, 1.99, 1.7, 0.15, 0.055);
    m.box(gunmetal, -0.04, 2.07 * s, 0.012, 2.44, 0.28, 0.044);
    m.box(gold, -0.59, 2.07 * s, 0.037, 0.84, 0.13, 0.015);
    // The intake lip, fan and spinner are circles in the engine plane.
    m.disc(tire, [-1.578, y, 0.94], 0.89, 'x', 1);
    m.disc(gunmetal, [-1.574, y, 0.94], 0.56, 'x', 1);
    m.disc(silver, [-1.57, y, 0.94], 0.24, 'x', 1);
    m.disc(tire, [-5.38, y, 0.94], 0.47, 'x', -1);
  }
  return m;
}

export function spiritModel() {
  const m = new Airframe([[], [-6.12, -2.1, 0, 2.1, 6.12]]),
    basalt = 0x5b7597,
    slate = 0x425775;
  // A continuous sawtooth trailing edge and reflexed outer tips.
  for (const s of [-1, 1]) {
    m.foil(
      s,
      basalt,
      [
        [0, 9.8, -4.6, 0, 1.57],
        [4.3, 6.65, -8.2, 0.01, 0.94],
        [7.7, 4.09, -5.6, 0.04, 0.69, slate],
        [11.4, 1.36, -8.2, 0.09, 0.5],
        [16.1, -2.15, -4.92, 0.14, 0.41, slate],
        [24.9, -8.72, -8.93, 0.36, 0.086],
      ],
      false,
      0x9eb5cd
    );
    // Opposed sawtooth access covers wrap around the intake shoulders.
    const cover = (x: number, y: number, z: number): [number, number, number] => [x, s * y, z];
    const seam = [
      cover(0.84, 7.68, 0.66),
      cover(-0.55, 9.66, 0.61),
      cover(-0.77, 9.66, 0.603),
      cover(0.54, 7.68, 0.65),
    ];
    m.panel(0x3a5069, s < 0 ? seam.reverse() : seam);
    // Edge-aligned recessed exhausts, raised intake shoulders.
    m.hull(
      s * 3.99,
      0x7089a5,
      [
        [-6.8, 1.02, 0.18, 0.47, tire],
        [-3.3, 1.36, 0.54, 0.49, slate],
        [0.7, 1.36, 0.88, 0.78],
        [2.49, 1.18, 0.59, 0.94],
      ],
      4
    );
    m.box(tire, 2.53, 3.99 * s, 1.2, 0.07, 1.86, 0.53);
    m.box(tire, -4.88, 3.99 * s, 0.73, 1.73, 1.82, 0.2);
    for (let i = 0; i < 3; i++) m.box(gunmetal, -4.55 - i * 0.43, 3.99 * s, 0.84, 0.13, 1.64, 0.08);
  }
  m.hull(0, 0x7e94ab, [
    [-3.17, 0.68, 0.58, 0.57],
    [0.95, 1.77, 1.1, 0.95],
    [4.4, 1.56, 1.46, 1.04],
    [6.78, 0.93, 1.03, 0.61, glass],
    [9.86, 0.04, 0.11, -0.08],
  ]);
  // Split, swept flight-deck glazing set into the blended bow.
  for (const s of [-1, 1]) {
    const glazing: [number, number, number][] = [
      [4.41, s * 0.12, 2.534],
      [6.71, s * 0.09, 1.699],
      [6.28, s * 0.59, 1.817],
      [4.68, s * 0.83, 2.313],
    ];
    m.panel(0x1c435c, s < 0 ? glazing.reverse() : glazing);
  }
  return m;
}
