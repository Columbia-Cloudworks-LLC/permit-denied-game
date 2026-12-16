import type { Graphics } from "pixi.js";
import type { Building, InteriorFixture } from "../../structure/types";
import { DetailPen as Pen } from "../facadeDetails";
import { fixturePen } from "../homeInterior";
import { shade } from "../palette";
import { disc } from "./retail";
import {
  bakery,
  corner,
  shop,
  brew,
  tap,
  hotel,
  lofts,
  market,
  river,
  iron,
  brass,
  ivory,
  slate,
  oak,
  copper,
  shadow,
  terra,
  leaf,
  style,
} from "./style";
const enamel = 0xdce0cf,
  walnut = 0x844529,
  steel = 0xa0b3b1,
  glass = 0x457684;
const goods = [0xbf4c2b, 0xe59732, 0x95a746, 0x50837b, 0xe7c079, 0x874761];
function kettle(p: Pen, copperPot: boolean) {
  const at = (j: number, h: number, r = 0.44) =>
    p.point(0.5 + r * Math.cos((j * Math.PI) / 8), h, 0.5 + r * Math.sin((j * Math.PI) / 8));
  const base = copperPot ? 0xb15a2c : 0x829ba0;
  for (const x of [0.17, 0.76]) p.box(x, 0.6, 0, 0.054, 0.06, 0.28, iron);
  for (let j = -2; j < 6; j++) {
    const c = shade(base, [1.05, 1.37, 1.23, 0.99, 0.76, 0.65, 0.69, 0.81][j + 2]);
    p.world([at(j, 0.14), at(j + 1, 0.14), at(j + 1, 0.84), at(j, 0.84)], c);
    for (const h of [0.21, 0.73])
      p.world(
        [at(j, h, 0.45), at(j + 1, h, 0.45), at(j + 1, h + 0.036, 0.45), at(j, h + 0.036, 0.45)],
        shade(c, 1.23),
      );
  }
  for (let j = 0; j < 16; j++)
    p.world(
      [at(j, 0.837), at(j + 1, 0.837), at(j + 1, 1, 0.13), at(j, 1, 0.13)],
      shade(copperPot ? 0xe79344 : steel, 0.9 + 0.25 * Math.cos((j * Math.PI) / 8)),
    );
  p.box(0.39, 0.39, 1, 0.22, 0.22, 0.062, slate);
  p.box(0.465, 0.465, 1, 0.07, 0.07, 0.24, brass);
  p.box(0.465, 0.098, 1.205, 0.07, 0.412, 0.059, brass);
  p.box(0.463, 0.08, 0.32, 0.073, 0.075, 0.93, brass);
  p.box(0.126, 0.416, 0.37, 0.064, 0.581, 0.055, brass);
  p.box(0.121, 0.948, 0.11, 0.072, 0.07, 0.31, copper);
  p.box(0.42, 0.915, 0.31, 0.12, 0.09, 0.14, iron);
  disc(p, 0.48, 0.52, 0.051, ivory, 0.951);
}
function stairs(p: Pen, back: boolean) {
  const q = !back ? p.plane((x, z, y) => p.point(1 - x, z, y), 1) : p;
  for (let j = 0; j < 11; j++) {
    const i = !back ? 10 - j : j;
    q.box(i / 11, 0.06, 0.087 * i, 0.093, 0.88, 0.08, i % 2 ? 0xb6814f : 0xc89465);
    if (i % 2 === 0) q.rect(i / 11 + 0.04, i * 0.087 + 0.053, 0.018, 0.324, iron, 0.94);
  }
  for (const z of [0.004, 0.351])
    q.poly(
      [
        [0, z],
        [0, z + 0.053],
        [1, z + 0.99],
        [1, z + 0.936],
      ],
      iron,
      0.946,
    );
}
function retailRack(p: Pen, b: Building, f: InteriorFixture) {
  const { sign } = style(b);
  const fruit =
    (b.archetypeId === market && f.x - b.x < 5) ||
    sign === "FLORA" ||
    (b.archetypeId === corner && f.id === 2);
  if (b.archetypeId === shop && (sign === "DELI" || sign === "MART") && f.id === 1) {
    // An open island cooler with sliding lids and a louvred compressor.
    p.box(0, 0, 0, 1, 1, 0.56, enamel);
    p.box(0.046, 0.031, 0.56, 0.908, 0.938, 0.042, iron);
    for (let i = 0; i < 6; i++) {
      p.box(0.101, 0.089 + i * 0.145, 0.605, 0.78, 0.104, 0.027, goods[i]);
      p.rect(0.104, 0.071 + i * 0.046, 0.772, 0.021, slate, 1.015);
    }
    p.plane(p.point, 1, 0.42).box(0.064, 0.05, 0.64, 0.872, 0.9, 0.038, 0x64b1c4);
    for (const v of [0.024, 0.479, 0.94]) p.box(0.044, v, 0.678, 0.922, 0.038, 0.031, steel);
    return;
  }
  const book = sign === "BOOKS";
  const count = fruit ? 2 : book ? 4 : 3;
  const wood = book || b.archetypeId === river;
  for (let j = 0; j < count; j++) {
    const z = 0.075 + j * (fruit ? 0.31 : 0.87 / count);
    p.box(0, 0, z, 1, 1, 0.056, wood || fruit ? oak : slate);
    for (let i = 0; i < 5; i++) {
      const y = 0.031 + i * 0.19,
        c = goods[(i * 2 + f.id + j) % goods.length];
      if (fruit) {
        p.box(0.067, y, z + 0.055, 0.86, 0.168, 0.089, walnut);
        for (let k = 0; k < 3; k++) {
          const u = 0.134 + k * 0.263;
          p.box(u, y + 0.012, z + 0.142, 0.181, 0.123, 0.093, shade(c, 1.11 - 0.127 * k));
          p.box(u + 0.039, y + 0.035, z + 0.235, 0.105, 0.075, 0.039, shade(c, 1.23));
        }
        if (sign === "FLORA") p.box(0.21, y + 0.02, z + 0.16, 0.61, 0.099, 0.16, leaf);
      } else {
        const n = book ? 5 : 3;
        for (let k = 0; k < n; k++) {
          const u = 0.064 + (k * 0.877) / n,
            hh = (book ? 0.13 : 0.107) + ((i + j + k * 3) % 5) * 0.013;
          p.box(u, y, z + 0.059, 0.773 / n, 0.139, hh, goods[(f.id + j * 5 + i + k) % 6]);
          if (!book) p.box(u + 0.047, y + 0.02, z + 0.059 + hh, 0.132, 0.087, 0.034, ivory);
        }
      }
    }
  }
  for (const x of [0.014, 0.92])
    for (const y of [0, 0.966]) p.box(x, y, 0, 0.054, 0.037, fruit ? 0.52 : 1, wood ? walnut : iron);
}
function casework(p: Pen, id: string, f: InteriorFixture) {
  const pastry = id === bakery;
  p.box(0.01, 0.03, 0, 0.98, 0.94, 0.99, slate);
  p.rect(0.033, 0.14, 0.934, 0.744, shadow, 0.98);
  for (let j = 0; j < 2; j++) {
    const z = 0.17 + j * 0.34;
    p.rect(0.047, z, 0.906, 0.052, enamel, 1);
    for (let k = 0; k < 5; k++) {
      const x = 0.084 + k * 0.169;
      p.rect(x, z + 0.05, 0.129, pastry ? 0.11 : 0.23, pastry ? brass : goods[(k + j + f.id) % 6], 1.01);
      if (pastry) disc(p, x + 0.064, z + 0.151, 0.064, brass, 1.014);
    }
  }
  p.plane(p.point, 1, 0.32).poly(
    [
      [0.034, 0.47],
      [0.964, 0.67],
      [0.964, 0.88],
      [0.034, 0.88],
    ],
    0xbbe2ed,
    1.02,
  );
  p.rect(0.479, 0.145, 0.03, 0.732, steel, 1.03);
  p.box(0, 0.007, 0.934, 1, 1, 0.066, enamel);
}
export function fitout(g: Graphics, b: Building, f: InteriorFixture, z: number, a: number) {
  const { kind, w, d, x, y } = f,
    id = b.archetypeId;
  const height = f.h * (1 - f.pose.crush * 0.4),
    h = height;
  const p = new Pen(g, (u, v, out = 0) => ({ x: x + w * u, y: y + d * out, z: z + h * v }), a, 1);
  const { box } = fixturePen(g, f, z, a);
  if (kind === "staircase") {
    stairs(p, f.floor % 2 === 1);
    return true;
  }
  if (kind === "partition") {
    const color = f.floor
      ? f.room === "bathroom"
        ? 0xb4d0cd
        : 0xe6d9bd
      : id === river || id === brew || id === tap
        ? 0xa16a47
        : 0xbbc4b5;
    const top = f.floor ? 0.61 : 0.48;
    box(0, 0, 1, 1, 0, top, color);
    box(0, 0, 1, 1, top, 0.05, walnut);
    box(0, 0, 1, 1, 0.032, 0.056, shade(color, 0.62));
    if (f.hp < f.maxHp) box(0.07, 0, 0.07, 1, top + 0.051, 0.129, oak);
    return true;
  }
  if (kind === "rack" || kind === "shelf") {
    retailRack(p, b, f);
    return true;
  }
  if (f.floor) return false;
  if (kind === "washer-dryer") {
    const dry = f.id === 2;
    const body = dry ? steel : enamel;
    p.box(0.02, 0.01, 0.064, 0.96, 0.33, 1.02, slate);
    p.box(0.03, 0.01, 1.09, 0.94, 0.13, 0.08, copper);
    for (let j = 0; j < 4; j++) {
      const m = j * 0.25;
      p.box(m + 0.009, 0.06, 0, 0.233, 0.894, 0.99, body);
      p.rect(m + 0.025, 0.756, 0.197, 0.139, slate, 0.96);
      p.rect(m + 0.055, 0.791, 0.049, 0.058, brass, 0.971);
      disc(p, m + 0.125, 0.442, 0.088, iron, 0.964, 3.01);
      disc(p, m + 0.125, 0.442, 0.071, 0x839ea6, 0.972, 3.01);
      disc(p, m + 0.126, 0.428, 0.061, 0x28435a, 0.984, 3.01);
      disc(p, m + 0.138, 0.392, 0.034, dry ? oak : glass, 0.995, 2.83);
    }
  } else if (kind === "table" && id === hotel) {
    // A writing table between two reading chairs.
    for (const x of [0.091, 0.824]) box(x, 0.33, 0.07, 0.34, 0.01, 0.702, walnut);
    box(0.045, 0.243, 0.913, 0.514, 0.702, 0.082, walnut);
    box(0.397, 0.411, 0.183, 0.262, 0.784, 0.04, ivory);
    box(0.676, 0.436, 0.086, 0.123, 0.78, 0.498, brass);
    box(0.613, 0.372, 0.212, 0.253, 1.245, 0.224, 0xffdf82);
    for (const v of [0.02, 0.786]) {
      box(0.29, v, 0.42, 0.193, 0, 0.292, walnut);
      box(0.29, v, 0.42, 0.193, 0.29, 0.131, copper);
      box(0.29, v + (v > 0.5 ? 0.146 : 0), 0.42, 0.055, 0.413, 0.49, copper);
    }
  } else if (kind === "table" && id === lofts) {
    for (const u of [0.06, 0.86]) box(u, 0.09, 0.064, 0.81, 0, 0.87, iron);
    box(0, 0, 1, 1, 0.88, 0.12, enamel);
    for (let k = 0; k < 4; k++)
      box(0.07, 0.17, 0.34, 0.66, 1 + 0.076 * k, 0.07, [glass, ivory, terra, enamel][k]);
    box(0.69, 0.08, 0.22, 0.43, 1, 0.48, copper);
  } else if (kind === "commercial-oven") {
    p.box(0, 0, 0, 1, 1, 0.154, slate);
    p.box(0, 0, 0.097, 1, 1, 1.24, steel);
    for (const v of [0.224, 0.741]) {
      p.rect(0.038, v, 0.91, 0.407, slate, 1.004);
      p.rect(0.099, v + 0.051, 0.644, 0.216, 0x3c251a, 1.011);
      p.rect(0.112, v + 0.094, 0.611, 0.065, 0xe78839, 1.017);
      p.box(0.13, 0.99, v + 0.308, 0.559, 0.095, 0.053, enamel);
      disc(p, 0.854, v + 0.19, 0.045, iron, 1.016, 1.55);
    }
    p.box(0.08, 0.084, 1.32, 0.81, 0.64, 0.184, slate);
    p.box(0.431, 0.08, 1.51, 0.144, 0.221, 0.565, steel);
  } else if (kind === "display-fridge" || kind === "fridge") {
    casework(p, id, f);
  } else if (kind === "counter" && id === bakery) {
    box(0, 0, 1, 1, 0, 1, oak);
    box(-0.01, 0, 1.02, 1.02, 1, 0.077, enamel);
    for (let j = 0; j < 4; j++) {
      box(0.047 + 0.084 * j, 0.29, 0.072, 0.43, 1.1, 0.156, brass);
      box(0.047 + 0.084 * j, 0.32, 0.072, 0.039, 1.26, 0.019, ivory);
    }
    box(0.472, 0.47, 0.204, 0.084, 1.097, 0.108, walnut);
    for (let j = 0; j < 4; j++) box(0.487 + j * 0.051, 0.17, 0.022, 0.65, 1.22, 0.02, 0xc9966c);
    for (const u of [0.78, 0.892]) box(u, 0.14, 0.091, 0.736, 1.1, 0.571, ivory);
  } else if (kind === "counter" && (id === brew || id === tap || id === hotel)) {
    const lobby = id === hotel;
    box(0.01, 0, 0.98, 0.94, 0, 0.939, lobby ? slate : walnut);
    box(0.01, 0.935, 0.98, 0.053, 0.12, 0.047, brass);
    for (let j = 0; j < 4; j++)
      box(0.036 + j * 0.246, 0.95, 0.19, 0.056, 0.224, 0.612, lobby ? copper : oak);
    box(0, 0, 1, 1, 0.916, 0.129, lobby ? ivory : oak);
    if (lobby) {
      box(0.06, 0.068, 0.88, 0.25, 1, 0.98, walnut);
      for (let j = 0; j < 3; j++)
        for (let k = 0; k < 7; k++)
          box(0.085 + k * 0.122, 0.317, 0.088, 0.046, 1.11 + j * 0.281, 0.176, iron);
      box(0.15, 0.68, 0.269, 0.156, 1.05, 0.409, slate);
      box(0.699, 0.64, 0.09, 0.107, 1.051, 0.17, brass);
    } else
      for (let j = 0; j < 4; j++) {
        const u = 0.163 + 0.106 * j;
        box(u, 0.56, 0.024, 0.116, 1, 0.42, brass);
        box(u, 0.534, 0.04, 0.215, 1.34, 0.085, ivory);
      }
  } else if (kind === "counter" || kind === "checkout-register") {
    box(0.02, 0, 0.96, 0.97, 0, 0.92, style(b).paint);
    box(0, 0, 1, 1, 0.91, 0.09, ivory);
    const n = id === market ? 2 : 1;
    for (let j = 0; j < n; j++) {
      const u = 0.076 + j * 0.49;
      box(u, 0.09, 0.31, 0.71, 1, 0.09, iron);
      box(u, 0.28, 0.26, 0.182, 1.09, 0.462, slate);
      box(u + 0.019, 0.463, 0.228, 0.029, 1.156, 0.287, glass);
      box(u + 0.052, 0.65, 0.198, 0.216, 1.09, 0.045, brass);
    }
  } else if (kind === "dairy-vat") {
    kettle(p, id === brew && !f.placementId.includes("fermenter"));
  } else if (kind === "bottling-line") {
    box(0.04, 0.14, 0.92, 0.72, 0, 0.52, slate);
    box(0, 0.102, 1, 0.82, 0.512, 0.09, steel);
    for (let j = 0; j < 8; j++) {
      box(j * 0.122 + 0.026, 0.483, 0.056, 0.2, 0.601, 0.222, walnut);
      box(j * 0.122 + 0.042, 0.533, 0.027, 0.101, 0.82, 0.135, brass);
    }
    for (const u of [0.083, 0.87]) box(u, 0.17, 0.042, 0.16, 0.604, 0.55, iron);
    box(0.064, 0.11, 0.873, 0.281, 1.15, 0.08, copper);
  } else if (kind === "diner-booth") {
    const q = w > d ? p : p.plane((u, v, k = 0) => p.point(k, v, u), 1);
    for (const u of [0, 0.751]) {
      q.box(u, 0, 0, 0.247, 1, 0.485, walnut);
      q.box(u, 0, 0.471, 0.244, 1, 0.127, 0xa0392a);
      q.box(u ? 0.916 : 0, 0, 0.6, 0.08, 1, 0.37, 0xab4c35);
    }
    q.box(0.449, 0.319, 0, 0.128, 0.42, 0.672, slate);
    q.box(0.339, 0.12, 0.66, 0.332, 0.76, 0.09, ivory);
    q.box(0.48, 0.159, 0.756, 0.08, 0.14, 0.18, brass);
  } else if (kind === "pallet") {
    if (id === corner) {
      for (let j = 0; j < 3; j++) {
        box(0.04, 0.04, 0.92, 0.91, j * 0.324, 0.282, 0x91462c);
        box(0.04, 0.041, 0.92, 0.91, j * 0.324 + 0.282, 0.038, oak);
        box(0.365, 0.95, 0.274, 0.016, j * 0.324 + 0.114, 0.08, iron);
      }
      for (let j = 0; j < 4; j++)
        for (let k = 0; k < 3; k++) {
          box(0.101 + j * 0.221, 0.12 + k * 0.26, 0.141, 0.176, 0.961, 0.147, copper);
          box(0.129 + j * 0.221, 0.151 + k * 0.26, 0.085, 0.098, 1.108, 0.05, brass);
        }
      return true;
    }
    box(0, 0, 1, 1, 0, 0.15, oak);
    for (let j = 0; j < 3; j++)
      for (let k = 0; k < 2; k++) {
        const x = j * 0.326,
          y = k * 0.49;
        box(x, y, 0.311, 0.45, 0.15, 0.626, 0xcf965b);
        box(x + 0.033, y + 0.39, 0.152, 0.069, 0.34, 0.192, ivory);
        box(x + 0.137, y, 0.041, 0.45, 0.78, 0.01, 0xb87e4e);
      }
  } else return false;
  return true;
}
