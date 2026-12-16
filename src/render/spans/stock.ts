import type { Graphics } from "pixi.js";
import type { Building, InteriorFixture } from "../../structure/types";
import { DetailPen as Pen } from "../facadeDetails";
import { shade } from "../palette";
import { address } from "../homeStyles";
import {
  cold,
  freight,
  store,
  recycle,
  steel,
  hub,
  ink,
  iron,
  silver,
  cream,
  yellow,
  glass,
  oxide,
  blue,
  cross,
  louvre,
  style,
  garage,
} from "./style";

const pine = 0xd79b59,
  teak = 0x884728,
  jade = 0x357f73,
  pale = 0xe2efed;
const cartons = [0xca8f4e, 0xcdac7b, 0xe5bd82, 0xc77038, 0xa25c37];

function crate(
  p: Pen,
  x: number,
  y: number,
  z: number,
  w: number,
  d: number,
  h: number,
  col: number,
  tag: boolean,
) {
  p.box(x, y, z, w, d, h, col);
  p.box(x + w * 0.416, y, z + h, w * 0.152, d, 0.007, shade(col, 1.36));
  if (tag) p.rect(x + w * 0.136, z + h * 0.342, w * 0.26, h * 0.41, cream, y + d + 0.005);
}

function racks(p: Pen, b: Building, q: InteriorFixture) {
  const side = p.plane((u, z, v = 0) => p.point(v, z, u), 1);
  const id = b.archetypeId,
    big = id === hub,
    n = big ? 6 : q.d >= 5 ? 5 : 3,
    rows = q.h > 1.5 ? 3 : 2;
  const uprights = id === cold ? silver : id === steel ? oxide : blue;
  for (const i of [0.07, 0.879]) for (const j of [0, 0.929]) p.box(j, i, 0, 0.071, 0.047, 0.99, uprights);
  for (let k = 0; k < rows; k++) {
    const z = 0.047 + (0.923 * k) / rows;
    p.box(0.011, 0.01, z, 0.973, 0.981, 0.049, id === cold ? silver : 0xe88930);
    for (let j = 0; j < n; j++) {
      const y = (j + 0.069) / n,
        seed = address(b, q.id * 19 + k * 49 + j * 31);
      if (seed < 0.128) continue;
      if (id === steel || id === recycle) {
        for (let m = 0; m < 3; m++)
          p.box(
            0.11 + m * 0.256,
            y,
            z + 0.054,
            0.202,
            0.83 / n,
            0.073 + seed * 0.155,
            id === steel ? (m === 1 ? silver : iron) : m === 1 ? 0x358775 : 0x90543c,
          );
      } else {
        for (let m = 0; m < (big ? 3 : 1); m++) {
          const t = p.plane((x, h, d = 0) => p.point(d, h, x), 1);
          crate(
            t,
            y,
            0.064 + (big ? m * 0.307 : 0),
            z + 0.052,
            0.832 / n,
            big ? 0.292 : 0.861,
            0.114 + seed * 0.108,
            id === cold ? 0xb8dbdf : cartons[(q.id + j + k + m) % cartons.length],
            m === 2 || !big,
          );
        }
      }
    }
  }
  for (let j = 0; j <= n; j++) {
    const y = 0.01 + (j * 0.956) / n;
    p.box(0.912, y, 0, 0.074, 0.024, 1, uprights);
    if (big || j % 2 === 0) p.box(0, y, 0.967, 0.989, 0.027, 0.033, uprights);
    if (j < n && j % 3 === 0) cross(side, y, 0.047, 0.947 / n, 0.912, 0.016, uprights, 0.992);
  }
  p.box(0.914, 0.947, 0, 0.083, 0.043, 0.219, yellow);
  p.rect(0.146, 0.668, 0.689, 0.136, ink, 1);
  p.label(String((q.id % 90) + 10), 0.692, 0.089, cream, 1.007);
}
function cooler(p: Pen, q: InteriorFixture) {
  const side = p.plane((u, z, v = 0) => p.point(v, z, u), 1);
  p.box(0, 0, 0, 0.985, 0.99, 0.946, 0xcde0e1);
  side.rect(0.01, 0.131, 0.978, 0.636, iron, 0.989);
  const n = Math.ceil(q.d / 1.2);
  for (let j = 0; j < n; j++) {
    const x = (j + 0.055) / n;
    side.rect(x, 0.169, 0.893 / n, 0.559, j % 2 ? glass : 0x51819a, 0.999);
    side.poly(
      [
        [x, 0.449],
        [x + 0.176 / n, 0.478],
        [x + 0.825 / n, 0.704],
        [x + 0.557 / n, 0.704],
      ],
      0xb4dbe3,
      1.002,
    );
    side.rect(x + 0.774 / n, 0.267, 0.057 / n, 0.261, cream, 1.005);
    p.box(0, x, 0.932, 0.99, 0.045 / n, 0.067, pale);
  }
  p.box(0.041, 0.032, 0.941, 0.117, 0.933, 0.057, blue);
  p.box(0.821, 0, 0.817, 0.173, 0.998, 0.039, jade);
  p.rect(0.029, 0.082, 0.942, 0.107, iron, 0.998);
  louvre(p, 0.171, 0.379, 0.644, 0.374, 0.994);
  p.rect(0.077, 0.838, 0.283, 0.068, jade, 0.996);
}

function bale(p: Pen, j: number, n: number) {
  const y = j / n,
    tone = [0xb59266, 0x47928e, 0xa85d3b, 0x858885][j % 4];
  p.box(0.045, y + 0.023, 0, 0.91, 0.788 / n, 0.096, teak);
  for (let k = 0; k < 6; k++) {
    const x = 0.035 + ((j + 2 * k) % 3) * 0.029;
    p.box(
      x,
      y + 0.133 / n,
      k * 0.127 + 0.087,
      0.836 - (k % 3) * 0.032,
      0.799 / n,
      0.132,
      shade(tone, 0.89 + (k % 3) * 0.146),
    );
  }
  for (const i of [0.274, 0.721]) {
    p.box(0.041, y + i / n, 0.839, 0.929, 0.065 / n, 0.035, iron);
    p.rect(0.041, 0.103, 0.903, 0.064, ink, y + 0.946 / n);
  }
}
function pallet(p: Pen, b: Building, q: InteriorFixture) {
  if (b.archetypeId === recycle) {
    for (let j = 0; j < 6; j++) bale(p, j, 6);
    return;
  }
  for (let j = 0; j < 3; j++) p.box(0.018 + j * 0.416, 0, 0, 0.13, 0.999, 0.147, teak);
  for (let j = 0; j < 6; j++) p.box(0, 0.009 + j * 0.163, 0.147, 1, 0.122, 0.071, pine);
  const n = q.d >= 2 ? 3 : 1;
  for (let j = 0; j < n; j++) {
    for (let k = 0; k < 2; k++) {
      const box = p.plane((x, h, d = 0) => p.point(x, h, (j + d) / n), 1);
      crate(
        box,
        0.04 + 0.46 * k,
        0.046,
        0.224,
        0.442,
        0.904,
        0.537 + 0.14 * ((j + k + q.id) % 2),
        cartons[(q.id + j + k) % 5],
        true,
      );
    }
  }
}

function conveyor(p: Pen) {
  for (let j = 0; j < 4; j++) {
    const x = 0.06 + 0.274 * j;
    p.box(x, 0.134, 0, 0.028, 0.799, 0.489, iron);
    p.box(x - 0.012, 0.071, 0.024, 0.052, 0.886, 0.09, yellow);
  }
  p.box(0.014, 0.067, 0.401, 0.963, 0.864, 0.226, ink);
  for (let j = 0; j < 26; j++) p.box(0.027 + j * 0.036, 0.088, 0.608, 0.021, 0.809, 0.059, silver);
  p.box(0.009, 0.866, 0.466, 0.973, 0.084, 0.17, oxide);
  for (const x of [0.097, 0.316, 0.473, 0.789]) crate(p, x, 0.176, 0.664, 0.094, 0.613, 0.321, pine, true);
  p.box(0.691, 0.13, 0.643, 0.017, 0.806, 0.348, blue);
  p.rect(0.691, 0.785, 0.016, 0.052, cream, 0.939);
}

function sorter(p: Pen) {
  p.box(0.047, 0.144, 0.014, 0.889, 0.74, 0.188, iron);
  p.box(0.073, 0.201, 0.201, 0.412, 0.591, 0.52, jade);
  p.box(0.098, 0.235, 0.438, 0.827, 0.534, 0.156, ink);
  for (let i = 0; i < 7; i++) p.box(0.483 + 0.065 * i, 0.213, 0.597, 0.042, 0.565, 0.067, i % 2 ? oxide : silver);
  for (const y of [0.176, 0.771]) {
    p.box(0.443, y, 0.531, 0.53, 0.056, 0.181, yellow);
    for (const x of [0.481, 0.857]) p.box(x, y, 0, 0.048, 0.062, 0.521, jade);
  }
  p.poly(
    [
      [0.138, 0.594],
      [0.391, 0.594],
      [0.526, 1],
      [0.019, 1],
    ],
    yellow,
    0.872,
  );
  p.world(
    [
      p.point(0.391, 0.594, 0.872),
      p.point(0.391, 0.594, 0.122),
      p.point(0.526, 1, 0.122),
      p.point(0.526, 1, 0.872),
    ],
    0xaa5028,
  );
  p.box(0.018, 0.106, 0.974, 0.516, 0.788, 0.035, iron);
  for (let i = 0; i < 5; i++)
    p.box(0.058 + 0.083 * i, 0.228 + (i % 2) * 0.159, 1, 0.063, 0.32, 0.061, i % 2 ? silver : oxide);
  p.box(0.074, 0.786, 0.268, 0.156, 0.197, 0.273, silver);
  p.rect(0.096, 0.394, 0.115, 0.068, oxide, 0.991);
  for (let i = 0; i < 4; i++) p.rect(0.477 + i * 0.122, 0.548, 0.042, 0.146, ink, 0.839);
}

function press(p: Pen, b: Building, q: InteriorFixture) {
  const c = b.archetypeId === steel ? blue : [jade, oxide, 0x556773][q.floor % 3];
  p.box(0.05, 0.141, 0, 0.831, 0.667, 0.199, iron);
  p.box(0.085, 0.143, 0.157, 0.222, 0.678, 0.696, c);

  p.box(0.327, 0.208, 0.168, 0.538, 0.623, 0.111, c);
  p.box(0.327, 0.154, 0.283, 0.562, 0.681, 0.087, yellow);
  p.box(0.473, 0.346, 0.367, 0.261, 0.293, 0.102, iron);
  p.box(0.486, 0.232, 0.584, 0.236, 0.389, 0.219, silver);
  p.box(0.137, 0.159, 0.758, 0.721, 0.588, 0.228, c);
  p.rect(0.211, 0.811, 0.479, 0.086, cream, 0.754);
  p.box(0.033, 0.74, 0.496, 0.239, 0.244, 0.271, iron);
  for (let j = 0; j < 3; j++) p.rect(0.049 + j * 0.074, 0.61, 0.048, 0.087, j === 0 ? oxide : pale, 0.991);
}

function table(p: Pen, office: boolean, sales: boolean, floor: number) {
  const color = office ? iron : teak;
  for (const x of [0.051, 0.862]) for (const y of [0.05, 0.817]) p.box(x, y, 0, 0.072, 0.104, 0.639, color);
  p.box(0.017, 0.028, 0.579, 0.966, 0.944, 0.128, sales ? pine : office ? 0xada28d : silver);
  if (office) {
    p.box(0.176, 0.183, 0.707, 0.119, 0.093, 0.183, ink);
    p.box(0.077, 0.179, 0.824, 0.347, 0.063, 0.19, iron);
    p.rect(0.094, 0.839, 0.312, 0.145, 0x6baeb7, 0.252);
    p.box(0.147, 0.462, 0.713, 0.234, 0.116, 0.019, ink);
    for (let j = 0; j < 4; j++)
      p.box(0.611 + 0.017 * j, 0.361 - 0.067 * j, 0.713 + j * 0.049, 0.242, 0.321, 0.04, j === 0 ? blue : cream);
    if (floor) p.box(0.737, 0.663, 0.708, 0.099, 0.163, 0.182, oxide);
  } else if (sales) {
    p.box(0.294, 0.33, 0.717, 0.396, 0.356, 0.06, oxide);
    p.box(0.337, 0.318, 0.772, 0.399, 0.365, 0.048, pale);
    p.box(0.588, 0.294, 0.83, 0.081, 0.179, 0.164, jade);
  } else {
    p.box(0.016, 0.16, 0.718, 0.349, 0.684, 0.226, oxide);
    for (const j of [0.11, 0.459, 0.759]) p.box(j, 0.461, 0.719, 0.135, 0.334, 0.092, iron);
    p.rect(0.047, 0.8, 0.293, 0.043, silver, 0.85);
  }
}
function suite(p: Pen, k: string) {
  const pad = p.plane(p.point, 1, 0.92);
  pad.box(0, 0, 0.002, 1, 0.999, 0.023, 0xb35132);
  pad.box(0.032, 0.042, 0.026, 0.944, 0.931, 0.012, 0xe8b97e);
  pad.box(0.062, 0.091, 0.04, 0.878, 0.821, 0.013, 0x87472c);
  if (k === "table") {
    table(p, false, true, 0);
    return;
  }
  if (k === "bed") {
    p.box(0.068, 0.032, 0.041, 0.866, 0.913, 0.293, teak);
    p.box(0.054, 0.019, 0.135, 0.891, 0.089, 0.842, pine);
    p.box(0.074, 0.111, 0.339, 0.854, 0.816, 0.422, cream);
    for (const x of [0.163, 0.546]) p.box(x, 0.163, 0.766, 0.311, 0.18, 0.182, pale);
    p.box(0.057, 0.421, 0.694, 0.885, 0.517, 0.216, 0x378885);
    for (const x of [0.116, 0.46, 0.787]) p.box(x, 0.548, 0.915, 0.074, 0.082, 0.016, cream);
    p.box(0.051, 0.434, 0.911, 0.896, 0.084, 0.052, silver);
    p.box(0.053, 0.789, 0.907, 0.89, 0.143, 0.036, 0xe6a130);
  } else if (k === "sofa") {
    p.box(0.045, 0.161, 0.069, 0.909, 0.69, 0.24, teak);
    p.box(0.054, 0.044, 0.266, 0.885, 0.243, 0.713, jade);
    for (let i = 0; i < 3; i++) {
      p.box(0.16 + i * 0.234, 0.154, 0.472, 0.217, 0.219, 0.475, 0x43938d);
      p.box(0.156 + i * 0.234, 0.391, 0.299, 0.221, 0.497, 0.259, 0x59aca0);
    }
    for (const x of [0.042, 0.865]) p.box(x, 0.143, 0.223, 0.093, 0.762, 0.517, jade);
    p.box(0.107, 0.383, 0.552, 0.164, 0.222, 0.054, teak);
    p.box(0.147, 0.361, 0.573, 0.132, 0.141, 0.311, cream);
    p.box(0.639, 0.368, 0.573, 0.147, 0.126, 0.327, yellow);
  } else {
    p.box(0.105, 0.123, 0.038, 0.778, 0.211, 0.898, teak);
    p.rect(0.16, 0.382, 0.668, 0.481, ink, 0.347);
    for (let j = 0; j < 7; j++)
      p.box(0.214 + j * 0.071, 0.359, 0.388, 0.06, 0.094, 0.218 + (j % 3) * 0.083, j % 3 ? pine : oxide);
    p.box(0.095, 0.121, 0.914, 0.805, 0.263, 0.086, pine);
    p.box(0.144, 0.478, 0.071, 0.689, 0.34, 0.43, pine);
    for (let j = 0; j < 3; j++) {
      p.rect(0.157 + 0.224 * j, 0.104, 0.208, 0.316, teak, 0.821);
      p.rect(0.221 + 0.224 * j, 0.335, 0.089, 0.033, yellow, 0.832);
    }
  }
}

export function fixture(g: Graphics, b: Building, q: InteriorFixture, z: number, a: number) {
  if (q.broken) return true;
  const cos = Math.cos(q.heading),
    sin = Math.sin(q.heading),
    crush = 1 - q.pose.crush * 0.42;
  const p = new Pen(
    g,
    (u, h, v = 0) => ({
      x: q.x + q.w * 0.5 + cos * (u - 0.5) * q.w - sin * (v - 0.5) * q.d,
      y: q.y + q.d * 0.5 + sin * (u - 0.5) * q.w + cos * (v - 0.5) * q.d,
      z: z + h * q.h * crush,
    }),
    a,
    1,
  );
  const id = b.archetypeId;

  if (garage(b))
    q.kind === "table" ? table(p, false, false, 0) : q.kind === "bed" ? press(p, b, q) : pallet(p, b, q);
  else if (id === store) suite(p, q.kind);
  else if (q.kind === "rack") racks(p, b, q);
  else if (q.kind === "display-fridge") cooler(p, q);
  else if (q.kind === "pallet") pallet(p, b, q);
  else if (q.kind === "machine") {
    if (id === freight) conveyor(p);
    else if (id === recycle) sorter(p);
    else press(p, b, q);
  } else if (q.kind === "counter" || q.kind === "table") table(p, id === hub, false, q.floor);
  else if (q.kind === "partition") {
    const face = q.d > q.w ? p.plane((x, h, d = 0) => p.point(d, h, x), 1) : p;
    const s = style(b);
    face.box(0, 0, 0, 1, 1, 0.963, id === cold ? silver : s.frame);
    for (let i = 0; i < 4; i++) {
      face.rect(0.016 + i * 0.248, 0.106, 0.224, 0.737, id === hub ? glass : shade(s.wall, 0.78), 1.013);
      if (id === hub) face.rect(0.016 + i * 0.248, 0.163, 0.224, 0.164, cream, 1.018);
    }
    face.box(0, 0, 0.956, 1, 1, 0.044, s.accent);
    face.rect(0.016, 0.196, 0.964, 0.044, yellow, 1.034);
  } else return false;
  if (q.hp < q.maxHp)
    for (let j = 0; j < 4; j++)
      p.poly(
        [
          [0.19 + j * 0.172, 0.126],
          [0.223 + j * 0.172, 0.126],
          [0.364 + j * 0.126, 0.43 + 0.09 * j],
        ],
        iron,
        1.013,
      );
  return true;
}
