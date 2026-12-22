import { Model, brass, coal, gleam, ivory, smooth, tau, unit, type V } from './divineModel';
import { shade } from './palette';

const moss = 0x49712c,
  leaf = 0x75a835,
  lime = 0xaaca47,
  pine = 0x264b32;
const chin = 0xf2dd91,
  lip = 0x4c332a,
  toe = 0xea9d30;

/** The legs unfold on the way up, tuck at the apex, then spread for
 * touchdown. The crouch compresses the body while the toe pads stay planted. */
export function bullfrog(m: Model, time: number, stretch: number, squash: number, small = false) {
  const breath = (0.5 + 0.5 * Math.sin(time * 5)) ** 3;
  const seat = 0.72 + 0.32 * stretch - 0.31 * squash;
  const head = seat + 1.09 + 0.055 * breath;
  const n = 8;
  if (small) {
    m.oval([0, 0, seat + 0.38], [1.05, 0.98, 0.94], leaf, 6, 3);
    m.oval([0.69, 0, head - 0.5], [0.81, 0.91, 0.53], chin, 6, 2);
    m.oval([0.6, 0, head - 0.12], [0.94, 1.04, 0.62], lime, 6, 3);
    for (const s of [-1, 1]) {
      m.oval([-0.44, s * 0.92, seat - 0.12], [0.87, 0.51, 0.62], moss, 5, 2);
      m.rod([0.45, s * 0.55, seat + 0.17], [0.85, s * 0.96, 0.08], 0.22, leaf, 0.11, 4);
      m.rod([0.85, s * 0.96, 0.08], [1.16 + stretch * 0.14, s * 1.1, 0.07], 0.13, toe, 0.09, 4);
      m.rod([0.86, s * 0.5, head + 0.03], [1.1, s * 0.62, head + 0.49], 0.35, brass, 0.22, 6);
      m.oval([1.19, s * 0.63, head + 0.48], [0.18, 0.21, 0.16], coal, 5, 2);
    }
    return;
  }
  // A pear-shaped back and raised brow, with a pale band under the jaw.
  m.loft(12, [
    [seat - 0.43, 0.5, 0.54, chin],
    [seat - 0.21, 0.96, 0.93, chin],
    [seat + 0.31, 1.17, 1.06, moss, -0.08],
    [seat + 0.86, 1.04, 0.97, leaf, -0.19],
    [seat + 1.2, 0.75, 0.75, leaf, -0.18],
    [seat + 1.4, 0.4, 0.38, lime, -0.11],
  ]);
  m.oval([0.82, 0, seat + 0.39], [0.58 + breath * 0.18, 0.73 + breath * 0.15, 0.65 + breath * 0.16], chin, n);
  m.loft(12, [
    [head - 0.48, 0.45, 0.56, chin, 0.62],
    [head - 0.24, 0.83, 1.02, chin, 0.62],
    [head - 0.12, 0.96, 1.09, ivory, 0.63],
    [head - 0.055, 0.98, 1.13, lip, 0.63],
    [head + 0.16, 0.92, 1.12, leaf, 0.6],
    [head + 0.44, 0.71, 0.96, leaf, 0.52],
    [head + 0.62, 0.44, 0.64, lime, 0.48],
  ]);
  const blink = 1 - smooth((Math.cos(time * 2.36 + 0.6) - 0.974) / 0.025);
  for (const s of [-1, 1]) {
    const Y = (v: number) => s * v;
    const knee: V = [-0.01 - stretch * 0.85, Y(1.11), seat + 0.14];
    const ankle: V = [-1.03 - stretch * 0.74, Y(0.98), 0.21 - stretch * 0.18];
    const wrist: V = [1 + stretch * 0.44, Y(1.1), 0.16 + stretch * 0.2];
    const elbow: V = [0.19 + stretch * 0.2, Y(1.12), seat + 0.15];
    m.oval([-0.5 - 0.25 * stretch, Y(0.93), seat + 0.12], [0.81, 0.57, 0.77], moss, 8, 4);
    m.rod([-0.48, Y(0.86), seat + 0.25], knee, 0.46, leaf, 0.39);
    m.rod(knee, ankle, 0.34, leaf, 0.16);
    m.rod(ankle, [-0.66 - stretch * 1.4, Y(1.49), 0.12], 0.16, moss, 0.095);
    m.rod([0.42, Y(0.75), head - 0.18], elbow, 0.27, moss, 0.23);
    m.rod(elbow, wrist, 0.215, leaf, 0.119);
    m.oval(wrist, [0.2, 0.16, 0.11], lime, 6, 2);
    // Both pairs of webbed feet have individual amber pads.
    for (const j of [-1, 0, 1]) {
      const pad: V = [wrist[0] + 0.38 - Math.abs(j) * 0.085, Y(1.12 + j * 0.26), 0.064 + stretch * 0.35];
      m.rod(wrist, pad, 0.074, lime, 0.046, 4);
      m.oval(pad, [0.105, 0.083, 0.063], toe, 5, 2);
      m.rod(
        [-0.66 - stretch * 1.4, Y(1.49), 0.12],
        [-0.39 + j * 0.27 - stretch * 1.58, Y(1.68 - j * 0.11), 0.061],
        0.073,
        lime,
        0.041,
        4,
      );
    }
    // Stripes and raised flecks follow the haunch, well clear of the jaw.
    m.rod([-0.97, Y(0.37), seat + 0.9], [-0.35, Y(0.66), seat + 1.17], 0.075, lime, 0.087);
    m.oval([-0.61, Y(1.22), seat + 0.72], [0.2, 0.135, 0.105], pine, 6, 2);
    m.oval([-0.34, Y(1.35), seat + 0.52], [0.14, 0.09, 0.11], lime, 5, 2);
    m.oval([-0.78, Y(0.33), seat + 1.27], [0.17, 0.13, 0.07], pine, 6, 2);
    m.oval([1.35, Y(0.28), head + 0.297], [0.07, 0.064, 0.057], pine, 6, 2);
    // The eyelid moves over a forward and upward tilted golden iris.
    const eye: V = [0.83, Y(0.655), head + 0.47];
    m.oval(eye, [0.48, 0.475, 0.62], lime, n, 4);
    if (blink > 0.05) {
      const iris: V = [1.113, Y(0.75), head + 0.74];
      const height = 0.37 * blink;
      m.oval(iris, [0.31, 0.355, height], pine, n, 4);
      m.oval([1.17, Y(0.785), head + 0.788], [0.297, 0.311, 0.32 * blink], 0xf9b733, n, 4);
      m.oval([1.32, Y(0.822), head + 0.926], [0.165, 0.244, 0.145 * blink], 0x191e20, n, 3);
      m.oval([1.41, Y(0.75), head + 1.025], [0.061, 0.064, 0.069], 0xffffef, 6, 2);
    }
  }
}

const navy = 0x302b66,
  madder = 0xae263b,
  carmine = 0x7c2033,
  turquoise = 0x38b0a8;
function weave(u: number, v: number) {
  const x = Math.abs(u),
    y = Math.abs(v);
  const edge = Math.min(12 - x, 17 - y);
  if (edge === 0) return brass;
  if (edge === 1) return carmine;
  if (edge === 2) return (x + y) % 3 === 0 ? ivory : madder;
  if (edge === 3) return gleam;
  const k = x + Math.abs(y - 8);
  if (k === 4) return brass;
  if (k < 4) return k === 1 ? ivory : turquoise;
  if (x + y === 6 || (x === 7 && y >= 11)) return brass;
  if (x + y < 6) return x + y === 3 ? madder : x + y < 2 ? gleam : ivory;
  return (x + y) % 5 === 0 ? 0x493779 : navy;
}

// The embroidery is part of the deforming textile. Ribbons bend over the roll,
// the middle takes the passenger's weight, and the bound edges reveal the lining.
export function silk(
  m: Model,
  time: number,
  opened: number,
  flight: number,
  loaded: boolean,
  mini = false,
  weight = 0,
) {
  const width = mini ? 1.5 : 2.03;
  const span = 1.38 + (loaded ? 0.48 * weight : 0);
  const phase = time * 5.6,
    fold = smooth(opened);
  const wave = (x: number, y: number): V => {
    const u = x / span,
      v = y / width;
    const lip = Math.pow(Math.abs(u), 4);
    const free = 1 - weight * (1 - lip) * (1 - v ** 4);
    const curl = (1 - fold) * 0.62 * Math.max(0, u);
    return [
      x * (0.15 + 0.85 * fold) - span * 0.85 * (1 - fold),
      y,
      0.08 +
        (0.1 + 0.35 * flight) * v ** 4 +
        lip * (0.17 + 0.32 * flight) +
        curl +
        Math.sin(phase - 3 * u + v) * (0.047 + 0.12 * flight) * (1 + 0.75 * lip) * free +
        Math.sin(v * 4 + phase * 0.8) * 0.085 * lip +
        flight * 0.16 * (u + 0.45 * v),
    ];
  };
  const rows = mini ? 8 : 24,
    cols = mini ? 12 : 34;
  const grid = Array.from({ length: rows + 2 }, (_, i) =>
    Array.from({ length: cols + 2 }, (_, j) =>
      m.vertex(wave(((2 * i) / (rows + 1) - 1) * span, ((2 * j) / (cols + 1) - 1) * width)),
    ),
  );
  const forward = Math.cos(m.pose.heading) + Math.sin(m.pose.heading) > 0;
  const sideways = Math.cos(m.pose.heading) - Math.sin(m.pose.heading) > 0;
  for (let a = 0; a <= rows; a++) {
    const i = forward ? a : rows - a;
    // Stitch short runs of the same dye without flattening the waves.
    for (let b = 0; b <= cols;) {
      const j = sideways ? b : cols - b;
      const sample = (k: number) => weave(Math.round((i * 24) / rows) - 12, Math.round((k * 34) / cols) - 17);
      const color = sample(j);
      let run = 1;
      while (run < 4 && b + run <= cols && sample(j + (sideways ? run : -run)) === color) run++;
      const l = sideways ? j : j + 1 - run,
        r = l + run;
      const contact =
        weight * unit(1 - ((i / rows - 0.5) * 2.27) ** 2 - ((((l + r - 1) * 0.5) / cols - 0.5) * 2.7) ** 2);
      m.face(
        [grid[i][l], grid[i + 1][l], grid[i + 1][r], grid[i][r]],
        contact ? shade(color, 1 - 0.52 * contact) : color,
        true,
      );
      b += run;
    }
  }
  const seam = (p: V, q: V) => {
    const under = (v: V): V => [v[0], v[1], v[2] - 0.115];
    m.panel(carmine, p, q, under(q), under(p));
  };
  for (const s of [-1, 1]) {
    for (let i = 0; i < 12; i++) {
      const u = i / 6 - 1;
      seam(wave(span * u, width * s), wave(span * (u + 1 / 6), width * s));
      seam(wave(span * s, width * u), wave(span * s, width * (u + 1 / 6)));
    }
    for (let i = -6; i <= 6; i++) {
      const a = wave((i * span) / 6, s * width);
      const b: V = [a[0] - 0.14 * flight, a[1] + s * 0.2, a[2] - 0.045];
      const c: V = [
        b[0] - 0.22 * flight + 0.065 * Math.sin(i + phase),
        b[1] + s * 0.19,
        b[2] - 0.18 * flight + 0.07 * Math.sin(i * 2 + phase),
      ];
      m.rod(a, b, 0.034, gleam, 0.045, 4);
      m.rod(b, c, 0.045, i % 2 ? ivory : brass, 0.024, 4);
    }
  }
  if (fold < 0.98) {
    const r = 0.42 * (1 - fold) + 0.07;
    m.rod(wave(span, -width), wave(span, width), r, madder, r, 10);
  }
}

export function halo(m: Model, z: number, radius: number, time: number) {
  m.hoop(0, 0, z, radius, 0.069 * radius, brass, 24);
  const a = time * 1.6;
  m.oval([Math.cos(a) * radius, Math.sin(a) * radius, z + 0.025], [0.12, 0.12, 0.12], 0xfff8cb, 6, 2);
}

export function guardian(m: Model, time: number, recoil: number) {
  const flap = 0.25 + Math.sin(4.6 * time) * 0.23 + unit(recoil) * 0.36;
  for (const s of [-1, 1]) {
    // Flight feathers fan away from the shoulder. Longer primaries lag the wrist.
    for (let i = 0; i < 8; i++) {
      const t = i / 7;
      const bend = flap - 0.12 * Math.sin(time * 4.6 + t * 2.2);
      const length = 2.22 - t * 0.87;
      const root: V = [-0.05, s * (0.3 + 0.35 * t), 0.05 - t * 0.41];
      const wrist: V = [-0.24, s * (1.15 - 0.22 * t), 0.85 - t * 0.93 + bend * 0.7];
      const tip: V = [
        -0.45 - 0.33 * t,
        s * (0.64 + length * Math.cos(bend)),
        0.75 - t * 1.85 + length * Math.sin(bend),
      ];
      const feather = shade(0xe6f4f3, 0.85 + 0.16 * (1 - t));
      m.rod(root, wrist, 0.15, ivory, 0.24, 5);
      m.rod(wrist, tip, 0.245, feather, 0.02, 5);
      m.rod([wrist[0] + 0.14, wrist[1], wrist[2] + 0.1], tip, 0.038, 0xfffbdd, 0.01, 4);
    }
    m.rod([0.03, s * 0.32, 0], [0.08, s * 1.24, 0.72 + flap], 0.22, brass, 0.105);
  }
  // A curled, raised brass boss on a heavy blue enamel shield.
  const contour: V[] = [
    [0, -0.69, 0.61],
    [0, 0, 0.88],
    [0, 0.69, 0.61],
    [0, 0.63, -0.36],
    [0, 0, -1.04],
    [0, -0.63, -0.36],
  ];
  for (let i = 0; i < contour.length; i++) {
    const a = contour[i],
      b = contour[(i + 1) % contour.length];
    m.panel(i % 2 ? 0x3e7394 : 0x2f557e, a, b, [0.45, 0, 0]);
    m.rod(a, b, 0.078, brass, 0.078, 5);
  }
  m.oval([0.48, 0, 0.03], [0.18, 0.28, 0.34], gleam);
  halo(m, 1.36, 0.6, time);
}

export function salt(m: Model, amount: number, t: number) {
  for (let i = 0; i < 14; i++) {
    const a = i * 2.4;
    const x = (i / 13 - 0.5) * 2.52,
      y = Math.cos(a) * 0.14;
    const h = 0.16 + amount * (0.35 + 0.6 * Math.sin(a) ** 2);
    const r = 0.1 + amount * 0.1;
    m.rod([x, y, 0.02], [x + Math.cos(a) * 0.23, y + Math.sin(a) * 0.17, h], r, i % 2 ? 0xd4edfb : ivory, r * 0.78, 4);
    if (amount > 0.3) m.rod([x, y, h * 0.52], [x - 0.16, y + 0.2, h + 0.24], r * 0.7, 0xf7fcff, 0.015, 5);
  }
  if (amount < 0.65)
    for (let i = 0; i < 5; i++) {
      const u = (t * 2 + i * 0.2) % 1;
      m.box(
        [1 - i / 2 - u, 0.23 * Math.sin((tau * i) / 5), Math.sin(u * Math.PI) * 0.39],
        [0.1, 0.13, 0.15],
        ivory,
        t + i,
      );
    }
}
