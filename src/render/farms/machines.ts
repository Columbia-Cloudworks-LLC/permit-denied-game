import type { PartSkin } from "../modularVehicle";

// Work in the part's own frame. The reel goes with the header, the stack with
// the bonnet, etc. PartSkin applies steering, crush, tilt and mount failure.
const point = (x: number, y: number, z: number) => ({ x, y, z });
const iron = 0x353934,
  gold = 0xe3ae3b,
  rail = 0x606c63,
  ivory = 0xfff2cb;
export function machine(m: PartSkin) {
  const { p, q, s, d } = m;
  if ((d.id !== "combine" && d.id !== "tractor" && d.id !== "tractor-trailer") || s.damage > 0.8) return;
  const a = q.length / 2,
    b = q.width / 2,
    h = q.height;
  // Coordinates are fractions of half-length, half-width and full height.
  const at = (x: number, y: number, z: number) => point(x * a, y * b, z * h);
  const sides = [-1, 1];
  function box(
    x: number,
    y: number,
    z: number,
    l: number,
    w: number,
    rise: number,
    top: number,
    wall: number,
    flare = 0,
  ) {
    const ring = (z: number, k: number) => [
      at(x - l * k, y - w * k, z),
      at(x + l * k, y - w * k, z),
      at(x + l * k, y + w * k, z),
      at(x - l * k, y + w * k, z),
    ];
    const lo = ring(z, 1),
      hi = ring(z + rise, 1 + flare);
    m.poly(hi, top);
    for (let i = 0; i < 4; i++) {
      const j = (i + 1) % 4;
      m.poly([lo[i]!, lo[j]!, hi[j]!, hi[i]!], wall);
    }
  }
  if (p.shape === "wheel") {
    for (const side of sides) {
      for (const [r, offset, col] of [
        [0.51, 0.006, gold],
        [0.29, 0.011, 0x9c621f],
        [0.16, 0.015, ivory],
      ] as const) {
        m.poly(
          Array.from({ length: 12 }, (_, i) => {
            const t = (-side * i * Math.PI) / 6;
            return point(a * r * Math.cos(t), side * (b + offset), (h * (1 + r * Math.sin(t))) / 2);
          }),
          col,
        );
      }
      for (let i = 0; i < 12; i++) {
        const t = (i * Math.PI) / 6,
          lug = (u: number, y: number) => at(1.02 * Math.cos(u), y, 0.5 + 0.51 * Math.sin(u));
        const pads = [lug(t - 0.08, side), lug(t + 0.06, 0), lug(t + 0.19, 0), lug(t + 0.05, side)];
        m.poly(side > 0 ? pads.reverse() : pads, 0x505249);
      }
    }
  }
  if (p.id === "roof") {
    box(0, 0, 0.98, 1.08, 1.09, 0.45, 0xe3dfc6, iron);
    box(-0.06, 0, 1.4, 0.73, 0.77, 0.62, m.color, rail);
    for (const side of sides) {
      box(1.04, side * 0.65, 0.12, 0.065, 0.23, 0.79, iron, ivory);
      box(-0.64, side * 0.75, 1.45, 0.095, 0.09, 0.96, 0xffd36b, 0xe57926);
    }
  }
  if (p.id === "cab") {
    for (const side of sides) {
      const n = point(0, side, 0);
      for (const x of [-0.79, -0.28, 0.78])
        m.strip(at(x, side * 1.02, 0.32), at(x, side * 1.02, 0.91), n, iron, 0.037);
      m.strip(at(-0.97, side * 1.02, 0.32), at(0.97, side * 1.02, 0.32), n, iron, 0.042);
      box(0.7, side * 1.11, 0.65, 0.1, 0.13, 0.18, rail, iron);
      for (let i = 0; i < 2; i++) box(0.46, side * 1.11, -0.24 + i * 0.2, 0.37, 0.17, 0.065, rail, iron);
      for (const x of [0.15, 0.76]) box(x, side * 1.05, -0.25, 0.027, 0.035, 0.55, rail, iron);
    }
  }
  if (p.id === "glass" && s.damage < 0.22) {
    const front = point(1, 0, 0);
    for (const y of [-0.74, -0.48])
      m.strip(at(1.12, y, 0.18), at(1.12, y + 0.33, 0.9), front, 0x84acaa, 0.038);
    m.strip(at(1.18, -0.71, 0.09), at(1.18, 0.12, 0.44), front, iron, 0.022);
  }
  if (p.id === "hood") {
    // The fuel tank fills the gap from the firewall to the dash.
    box(-1.48, 0, -0.39, 0.52, 0.68, 1.49, m.color, 0x3b593c);
    box(-1.41, 0, 1.1, 0.25, 0.18, 0.12, rail, iron);
    box(1.001, 0, 0.035, 0.014, 0.46, 0.539, rail, iron);
    for (let i = -2; i <= 2; i++) box(1.025, i * 0.16, 0.07, 0.013, 0.022, 0.46, ivory, rail);
    for (const side of sides) {
      const n = point(0, side, 0);
      m.strip(at(-0.97, side * 1.01, 0.84), at(0.98, side * 1.01, 0.47), n, gold, 0.046);
      for (let i = 0; i < 6; i++) {
        const x = 0.05 + i * 0.14;
        m.strip(at(x, side * 1.01, 0.08), at(x + 0.07, side * 1.01, 0.39), n, iron, 0.028);
      }
      box(0.95, side * 0.69, 0.36, 0.08, 0.18, 0.23, iron, ivory);
    }
    box(-0.6, -0.59, 0.75, 0.14, 0.11, 1.4, rail, iron);
    box(-0.6, -0.59, 2, 0.087, 0.073, 1.1, rail, 0x252626);
    box(-0.56, -0.59, 3.09, 0.15, 0.09, 0.08, rail, iron);
    box(-0.76, 0.35, 0.84, 0.115, 0.105, 0.48, iron, rail);
  }
  if (p.id === "hopper") {
    box(-0.07, 0, 0.96, 0.76, 0.82, 0.21, 0xb6b48a, 0x585944, 0.15);
    box(-0.07, 0, 1.17, 0.8, 0.86, 0.004, 0x383626, iron);
    // Uneven grain bank inside the raised extensions, below the freeboard.
    const grain = (i: number, j: number) => {
      const ridge = Math.sin(Math.PI * i / 5) * Math.sin(Math.PI * j / 4);
      return at(-.84 + i * .308, -.832 + j * .416, 1.176 + ridge * (.147 + .032 * Math.sin(i * 3 + j)));
    };
    for (let i = 0; i < 5; i++) for (let j = 0; j < 4; j++) {
      const a = grain(i, j), b = grain(i + 1, j), c = grain(i + 1, j + 1), d = grain(i, j + 1);
      m.poly([a, b, c], i < 2 ? 0xefbe56 : 0xe4ad45);
      m.poly([a, c, d], j < 2 ? 0xf1cb79 : 0xce9037);
    }
    for (const side of sides) {
      m.strip(at(-0.94, side * 1.01, 0.78), at(0.95, side * 1.01, 0.78), point(0, side, 0), ivory, 0.085);
      for (let i = 0; i < 6; i++)
        box(-0.64, side * 1.005, 0.24 + 0.065 * i, 0.23, 0.012, 0.038, rail, iron);
      for (const x of [0.53, 0.92]) box(x, side * 1.05, -0.18, 0.023, 0.026, 1.22, ivory, iron);
      for (let i = 0; i < 8; i++) box(0.72, side * 1.05, -0.16 + 0.15 * i, 0.2, 0.026, 0.026, ivory, rail);
    }
  }
  if (p.id === "header") {
    box(0.1, 0, 0.94, 0.83, 0.95, 0.09, iron, iron);
    for (let j = -9; j <= 9; j++) {
      const y = j * 0.1;
      m.poly(
        [at(0.96, y - 0.044, 0.63), at(1.68, y, 0.44), at(0.96, y + 0.044, 0.63)],
        j % 3 ? 0xbab794 : gold,
      );
    }
    for (const y of [-0.96, 0, 0.96]) {
      box(-0.17, y, 0.96, 0.14, 0.024, 0.78, rail, iron);
      for (let i = 0; i < 3; i++) {
        const t = (i * Math.PI) / 3;
        const u = at(0.58 * Math.cos(t), y, 1.62 + 0.46 * Math.sin(t)),
          v = at(-0.58 * Math.cos(t), y, 1.62 - 0.46 * Math.sin(t));
        for (const side of sides) m.strip(u, v, point(0, side, 0), gold, 0.042);
      }
    }
    box(0, 0, 1.55, 0.12, 1, 0.16, rail, iron);
    for (let j = 0; j < 6; j++) {
      const t = (j * Math.PI) / 3;
      box(0.58 * Math.cos(t), 0, 1.58 + 0.46 * Math.sin(t), 0.062, 0.98, 0.08, rail, iron);
    }
  }
  if (p.id === "auger") {
    for (const x of [-0.92, -0.35, 0.35, 0.93]) box(x, 0, -0.07, 0.029, 1.1, 1.16, ivory, iron);
    box(0.95, 0, -0.72, 0.084, 1.11, 1.75, rail, iron);
  }
}
