import { Model, brass, bronze, coal, gleam, iron, ivory, smooth, tau, type V } from './divineModel';

const scarlet = 0xc0392e,
  burgundy = 0x782420,
  teal = 0x287e88,
  mint = 0xa6f2eb;
const copper = 0xd87941,
  timber = 0x98643d;

function coin(m: Model, x: number, y: number, z: number, r: number) {
  m.rod([x, y, z], [x, y, z + 0.085], r, brass, r, 10);
  m.rod([x, y, z + 0.085], [x, y, z + 0.1], r * 0.76, gleam, r * 0.7, 8);
}

export function offering(m: Model, t: number, cash: number) {
  // The profile folds back inside the rim, leaving a recessed copper bowl.
  m.loft(18, [
    [-0.23, 0.57, 0.57, bronze],
    [-0.11, 0.59, 0.59, brass],
    [0.04, 0.43, 0.43, bronze],
    [0.18, 0.92, 0.92, brass],
    [0.49, 1.19, 1.19, bronze],
    [0.61, 1.2, 1.2, brass],
    [0.72, 1.24, 1.24, gleam],
    [0.72, 1.11, 1.11, gleam],
    [0.48, 0.9, 0.9, bronze],
    [0.35, 0.56, 0.56, 0x872841],
  ]);
  for (let i = 0; i < 10; i++) {
    const a = (tau * i) / 10;
    coin(m, Math.cos(a) * 0.62, Math.sin(a) * 0.62, 0.43 + 0.11 * (i % 3), 0.22);
  }
  for (let i = 0; i < Math.min(6, 1 + Math.floor(cash / 10)); i++) coin(m, 0, 0, 0.36 + i * 0.1, 0.3);
  const phase = (t * 1.52) % 1;
  const a = phase * tau;
  const z = 0.71 + Math.sin(phase * Math.PI) * 1.15;
  m.rod(
    [-0.04 * Math.cos(a), 0, z - 0.05 * Math.sin(a)],
    [0.04 * Math.cos(a), 0, z + 0.05 * Math.sin(a)],
    0.32,
    brass,
    0.32,
    12,
  );
}

export function hydrant(m: Model) {
  m.loft(10, [
    [0, 0.39, 0.39, coal],
    [0.13, 0.38, 0.38, burgundy],
    [0.15, 0.29, 0.29, scarlet],
    [1.09, 0.29, 0.29, scarlet],
    [1.12, 0.36, 0.36, burgundy],
    [1.24, 0.36, 0.36, scarlet],
    [1.44, 0.23, 0.23, scarlet],
    [1.52, 0.12, 0.12, 0xed5937],
    [1.63, 0.12, 0.12, brass],
  ]);
  for (const s of [-1, 1]) {
    m.rod([0, s * 0.16, 0.81], [0, s * 0.46, 0.81], 0.16, burgundy, 0.19);
    m.rod([0, s * 0.46, 0.81], [0, s * 0.51, 0.81], 0.16, brass);
  }
  m.rod([0.21, 0, 0.72], [0.52, 0, 0.72], 0.21, iron, 0.26, 8);
  m.rod([0.52, 0, 0.72], [0.54, 0, 0.72], 0.19, 0x490f35, 0.19, 8);
}

export function phone(m: Model, t: number, hit: number) {
  const dent = smooth(hit * 2);
  m.box([0, 0, 0.13], [1.39, 1.39, 0.26], iron);
  m.box([0, 0, 0.37], [1.19, 1.19, 0.38], burgundy);
  m.box([0, 0, 1.54], [1.05, 1.05, 2.11], 0x386077);
  // Amber interior and reflected daylight in the individual window panes.
  for (const s of [-1, 1]) {
    for (const j of [-1, 1]) {
      m.box([0.55 * s, 0.55 * j, 1.59], [0.16, 0.16, 2.56], scarlet);
      for (let i = 0; i < 3; i++) {
        const z = 0.91 + i * 0.62;
        const glass = i === 2 ? 0xa8d3d2 : i === 1 ? 0x6a9ca7 : 0x527986;
        m.box([0.534 * s, 0.232 * j, z], [0.035, 0.405, 0.53], glass);
        m.box([0.232 * j, 0.534 * s, z], [0.405, 0.035, 0.53], glass);
      }
    }
    m.box([0.58 * s, 0, 1.54], [0.085, 0.065, 2], scarlet);
    m.box([0, 0.58 * s, 1.54], [0.065, 0.085, 2], scarlet);
    for (let i = 0; i < 4; i++) {
      m.box([0.58 * s, 0, 0.59 + 0.62 * i], [0.08, 1.03, 0.074], scarlet);
      m.box([0, 0.58 * s, 0.59 + 0.62 * i], [1.03, 0.08, 0.074], scarlet);
    }
  }
  m.box([0, 0, 2.68], [1.25, 1.25, 0.41], scarlet);
  m.box([0, 0, 2.69], [1.27, 0.94, 0.23], ivory);
  m.box([0, 0, 2.69], [0.94, 1.27, 0.23], ivory);
  m.box([0, 0, 2.95], [1.46, 1.46, 0.14], burgundy);
  m.box([0, 0, 3.07], [1.31, 1.31, 0.16], scarlet);
  m.box([0, 0, 3.2], [1.01, 1.01, 0.12], scarlet);
  m.box([0, 0, 3.31], [0.68, 0.68, 0.11], 0xe14b35);
  // Handset rattles in its cradle, then swings free on the flex.
  const wave = 0.09 * Math.sin(29 * t) + dent * 0.51;
  m.rod([0.7, -0.29, 1.87], [0.7, -0.29, 1.14], 0.075, brass);
  m.rod([0, 0.66, 1.14], [0.31 + wave, 0.92, 1.65], 0.067, coal);
  for (const i of [-1, 1])
    m.rod(
      [0.16 + wave + i * 0.18, 0.9, 1.43 + i * 0.28],
      [0.17 + wave + i * 0.18, 0.69, 1.43 + i * 0.28],
      0.13,
      coal,
      0.2,
    );
  if (!dent) {
    m.loft(8, [
      [3.34, 0.28, 0.28, brass],
      [3.44, 0.29, 0.29, brass],
      [3.67, 0.19, 0.19, Math.sin(t * 14) > 0 ? gleam : scarlet],
      [3.68, 0.14, 0.14, brass],
    ]);
  }
}

export function cargo(m: Model, t: number, release: number) {
  for (const y of [-0.58, 0, 0.58]) m.box([0, y, 0.09], [1.68, 0.16, 0.18], timber);
  for (let i = -2; i <= 2; i++) m.box([i * 0.33, 0, 0.22], [0.29, 1.55, 0.11], 0xcd915c);
  // Two strapped drums with flanges, cable turns and hollow steel hubs.
  for (const s of [-1, 1]) {
    const x = 0.38 * s;
    const y = release * s * 0.71;
    const z = 0.79 + Math.sin(release * Math.PI) * 0.51;
    m.rod([x, y - 0.53, z], [x, y + 0.53, z], 0.417, 0x7b3924, 0.417, 12);
    for (let i = -4; i <= 4; i++) {
      m.rod([x, y + i * 0.103 - 0.039, z], [x, y + i * 0.103 + 0.039, z], 0.446, copper, 0.446, 12);
    }
    for (const side of [-1, 1]) {
      m.rod([x, y + side * 0.5, z], [x, y + side * 0.59, z], 0.5, timber, 0.5, 12);
      m.rod([x, y + side * 0.59, z], [x, y + side * 0.64, z], 0.31, 0xe5a46b, 0.31, 12);
      m.rod([x, y + side * 0.64, z], [x, y + side * 0.66, z], 0.165, coal, 0.165, 10);
      if (!release) m.box([x + side * 0.14, side * 0.65, 0.84], [0.088, 0.07, 1.13], iron);
    }
  }
  if (release)
    for (let i = 0; i < 5; i++)
      coin(m, Math.cos(i * 3) * release, Math.sin(i * 3) * release, 1 + 2 * release + Math.sin(t * 8 + i) * 0.3, 0.15);
}

function pointer(m: Model, z: number, s: number, paint: number, tail: number) {
  m.box([-0.21 * s, 0, z], [1.02 * s, 0.21 * s, 0.15 * s], tail);
  const a: V = [0.96 * s, 0, z],
    b: V = [0.11 * s, -0.49 * s, z - 0.1 * s],
    c: V = [0.11 * s, 0.49 * s, z - 0.1 * s],
    p: V = [0.22 * s, 0, z + 0.22 * s];
  m.panel(paint, a, b, p);
  m.panel(paint, a, p, c);
  m.panel(paint, b, c, p);
}
export function mirage(m: Model, variation: number) {
  m.rod([0, 0, 0], [0, 0, 2.55], 0.105, timber, 0.09, 5);
  m.rod([0, 0, 0.04], [0, 0, 0.31], 0.21, iron, 0.19, 6);
  pointer(m, 2.23 + variation * 0.22, 1.09, scarlet, ivory);
  m.box([-0.22, 0, 1.79 + variation * 0.22], [1.0, 0.143, 0.67], timber);
  m.box([-0.22, 0, 1.85 + variation * 0.22], [0.88, 0.159, 0.38], 0xf2c676);
  for (const s of [-1, 1]) m.box([-0.22, 0.086 * s, 1.85 + variation * 0.22], [0.51, 0.034, 0.085], burgundy);
}

export function star(m: Model, r: number, z: number) {
  for (let i = 0; i < 6; i++) {
    const a = (i * Math.PI) / 3;
    const p = (d: number, l: number, h: number): V => [r * l * Math.cos(a + d), r * l * Math.sin(a + d), h + z];
    m.panel(gleam, p(-0.53, 0.58, 0), p(0, 1, 0), p(0, 0, 0.23));
    m.panel(brass, p(0.53, 0.58, 0), p(0, 1, 0), p(0, 0, 0.23));
  }
}
export function restLight(m: Model, t: number) {
  m.loft(12, [
    [0, 0.76, 0.76, coal],
    [0.09, 0.74, 0.74, iron],
    [0.19, 0.63, 0.63, teal],
    [0.205, 0.58, 0.58, mint],
  ]);
  star(m, 0.58, 0.38 + 0.11 * Math.sin(t * 3));
}
export function compass(m: Model, stage: number, flash: number) {
  const rim = flash > 0 ? mint : flash < 0 ? 0xf07845 : gleam;
  m.loft(20, [
    [-0.21, 0.76, 0.76, bronze],
    [-0.14, 0.97, 0.97, brass],
    [-0.09, 0.99, 0.99, gleam],
    [0.08, 0.99, 0.99, bronze],
    [0.15, 0.99, 0.99, brass],
    [0.25, 1, 1, gleam],
    [0.25, 0.92, 0.92, brass],
    [0.205, 0.88, 0.88, 0x193649],
  ]);
  for (let i = 0; i < 16; i++) {
    const a = (i * tau) / 16;
    m.box(
      [Math.cos(a) * 0.795, Math.sin(a) * 0.795, 0.242],
      [i % 4 ? 0.105 : 0.21, 0.049, 0.045],
      i % 4 ? ivory : rim,
      a,
    );
  }
  for (let i = -2; i <= 2; i++)
    m.oval(
      [-0.98 * Math.cos(i * 0.38), Math.sin(i * 0.38), 0.29],
      [0.109, 0.109, 0.14],
      i + 2 < stage ? mint : bronze,
      6,
      2,
    );
  pointer(m, 0.37, 0.88, rim, scarlet);
  m.rod([0, 0, 0.39], [0, 0, 0.56], 0.115, brass);
  m.rod([1, 0, 0], [1.13, 0, 0], 0.14, bronze, 0.16, 8);
  m.hoop(1.31, 0, 0, 0.19, 0.04, brass, 10);
}

export function wish(m: Model, choice: number, t: number) {
  // Cloisonné oil lamps with different stones and solid charms above the spouts.
  const stone = [0x5fc885, 0x62b8df, brass][choice];
  m.loft(12, [
    [0, 0.51, 0.39, bronze],
    [0.13, 0.5, 0.38, brass],
    [0.25, 0.31, 0.23, bronze],
    [0.41, 0.63, 0.46, brass],
    [0.63, 0.67, 0.48, stone],
    [0.76, 0.4, 0.31, brass],
    [0.87, 0.27, 0.21, gleam],
    [0.98, 0.13, 0.11, brass],
  ]);
  m.rod([0.44, 0, 0.42], [0.93, 0, 0.69], 0.245, brass, 0.118);
  m.rod([0.93, 0, 0.69], [1.14, 0, 0.96], 0.118, gleam, 0.095);
  m.rod([1.14, 0, 0.96], [1.15, 0, 1.07], 0.092, brass, 0.16);
  let last: V = [-0.55, 0, 0.38];
  for (let i = 1; i <= 7; i++) {
    const a = (i * Math.PI) / 7;
    const v: V = [-0.47 - 0.55 * Math.sin(a), 0, 0.68 - 0.35 * Math.cos(a)];
    m.rod(last, v, 0.067, brass);
    last = v;
  }
  const z = 1.87 + 0.13 * Math.sin(t * 4 + choice);
  if (choice === 0)
    for (const k of [-0.32, 0.18]) {
      m.rod([k - 0.34, -0.42, z], [k + 0.08, 0, z + 0.13], 0.11, stone);
      m.rod([k - 0.34, 0.42, z], [k + 0.08, 0, z + 0.13], 0.11, stone);
    }
  else if (choice === 1) {
    for (const s of [-1, 1]) {
      const a: V = [0, 0.47 * s, z + 0.4],
        b: V = [0, 0.41 * s, z - 0.16],
        c: V = [0, 0, z - 0.58],
        top: V = [0, 0, z + 0.55],
        mid: V = [0.25, 0, z];
      m.panel(stone, mid, a, b);
      m.panel(teal, mid, b, c);
      m.panel(mint, mid, top, a);
      m.rod(top, a, 0.04, gleam);
      m.rod(a, b, 0.04, gleam);
      m.rod(b, c, 0.04, gleam);
    }
  } else for (let i = 0; i < 4; i++) coin(m, Math.cos(t + i) * 0.05, Math.sin(t + i) * 0.05, z + i * 0.11, 0.37);
}

export function crescent(m: Model, t: number) {
  // A thick, curved lunar sliver. Both bevels taper to the tips.
  const band = (i: number) => {
    const theta = -2.28 + (i * 4.56) / 16;
    const extent = Math.sin((i * Math.PI) / 16);
    const x = -Math.cos(theta),
      z = Math.sin(theta) * 1.23;
    return [
      [x, 0, z],
      [x + extent * 0.29, -0.22 * extent, z],
      [x + 0.64 * extent, 0, z],
      [x + 0.29 * extent, 0.22 * extent, z],
    ] as V[];
  };
  for (let i = 0; i < 16; i++) {
    const a = band(i),
      b = band(i + 1);
    for (let j = 0; j < 4; j++) {
      const k = (j + 1) % 4;
      m.panel(j % 2 ? ivory : 0xa4d4ed, a[j], b[j], b[k], a[k]);
    }
  }
  m.oval([0.35, -0.01, 0.17 + 0.11 * Math.sin(t * 4)], [0.155, 0.155, 0.18], gleam, 6, 3);
}
