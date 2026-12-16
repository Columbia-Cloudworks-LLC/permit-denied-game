import type { Graphics } from "pixi.js";
import type { Building, InteriorFixture } from "../../structure/types";
import { DetailPen as Pen } from "../facadeDetails";
import { shade } from "../palette";
import {
  archive,
  bounds,
  court,
  exchange,
  finishOf,
  graphite,
  ink,
  gold,
  pale,
  steel,
  slab,
  studio,
  twins,
  white,
  cedar,
  jade,
  ochre,
} from "./style";

function seat(p: Pen, x: number, y: number, w: number, d: number, color: number, reverse = false) {
  p.box(x + 0.04, y + 0.04, 0.012, w - 0.08, d - 0.08, 0.237, ink);
  p.box(x, y, 0.242, w, d, 0.114, color);
  p.box(x, reverse ? y : y + d - 0.088, 0.331, w, 0.088, 0.443, color);
}
function monitor(p: Pen, x: number, y: number, color: number) {
  p.box(x + 0.097, y, 0.756, 0.036, 0.043, 0.158, graphite);
  p.box(x, y, 0.874, 0.268, 0.064, 0.287, ink);
  p.rect(x + 0.02, 0.91, 0.231, 0.221, color, y + 0.065);
  p.rect(x + 0.045, 1.062, 0.135, 0.021, white, y + 0.069);
  p.box(x + 0.026, y + 0.148, 0.761, 0.236, 0.101, 0.022, steel);
}
export function work(p: Pen, b: Building, dual: boolean, screened: boolean, drafting: boolean) {
  const s = finishOf(b);
  const wood = b.archetypeId === archive || b.archetypeId === exchange;
  p.box(0.017, 0.041, 0.029, 0.212, 0.495, 0.646, graphite);
  p.box(0.832, 0.065, 0.029, 0.089, 0.442, 0.647, steel);
  p.box(0.008, 0.011, 0.675, 0.97, 0.556, 0.085, wood ? 0xba7843 : white);
  if (screened) {
    p.box(0.012, 0.018, 0.744, 0.966, 0.068, 0.56, s.carpet);
    p.box(0.012, 0.019, 1.297, 0.968, 0.069, 0.032, steel);
    p.box(0.007, 0.009, 0.681, 0.052, 0.659, 0.612, s.carpet);
    p.rect(0.12, 0.974, 0.156, 0.187, pale, 0.093);
  }
  if (drafting) {
    p.box(0.108, 0.073, 0.768, 0.759, 0.391, 0.021, 0x36759c);
    for (let i = 0; i < 3; i++) p.box(0.154 + i * 0.219, 0.112, 0.79, 0.017, 0.279, 0.01, white);
    for (let i = 0; i < 3; i++) p.box(0.158, 0.127 + i * 0.087, 0.79, 0.64, 0.013, 0.012, white);
    p.box(0.021, 0.437, 0.786, 0.89, 0.035, 0.048, gold);
  } else {
    const active = b.powerOut ? graphite : 0x67a6bc;
    monitor(p, 0.136, 0.123, active);
    if (dual) monitor(p, 0.558, 0.123, active);
    else {
      p.box(0.66, 0.283, 0.767, 0.249, 0.157, 0.038, pale);
      p.box(0.733, 0.156, 0.767, 0.071, 0.066, 0.102, s.lobby);
    }
  }
  seat(p, 0.185, 0.606, 0.266, 0.341, wood ? 0x7c4434 : graphite);
  if (dual) seat(p, 0.588, 0.61, 0.279, 0.34, graphite);
}
export function meeting(p: Pen, color: number) {
  for (let i = 0; i < 3; i++) seat(p, 0.066 + i * 0.302, 0.024, 0.213, 0.209, graphite, true);
  p.box(0.154, 0.333, 0.027, 0.094, 0.286, 0.618, ink);
  p.box(0.798, 0.333, 0.027, 0.093, 0.286, 0.618, ink);
  p.box(0.011, 0.222, 0.644, 0.982, 0.506, 0.086, color);
  p.box(0.166, 0.383, 0.736, 0.662, 0.154, 0.015, shade(color, 0.79));
  p.box(0.455, 0.411, 0.738, 0.135, 0.099, 0.048, ink);
  for (let i = 0; i < 3; i++) {
    p.box(0.146 + i * 0.287, 0.539, 0.737, 0.116, 0.122, 0.016, pale);
    seat(p, 0.058 + i * 0.308, 0.751, 0.212, 0.218, graphite);
  }
}
export function welcome(p: Pen, b: Building, reception: boolean) {
  const s = finishOf(b);
  if (reception) {
    p.box(0.013, 0.1, 0.034, 0.969, 0.414, 0.641, shade(s.lobby, 0.82));
    p.box(0.005, 0.064, 0.66, 0.99, 0.516, 0.096, pale);
    monitor(p, 0.289, 0.175, b.powerOut ? ink : 0x558694);
    p.box(0.023, 0.513, 0.113, 0.94, 0.171, 0.861, s.lobby);
    for (let i = 0; i < 10; i++) p.rect(0.052 + i * 0.091, 0.181, 0.022, 0.743, shade(s.lobby, 1.35), 0.69);
    p.box(0, 0.491, 0.976, 1, 0.223, 0.065, pale);
    p.box(0.713, 0.503, 1.044, 0.159, 0.122, 0.051, ink);
    p.box(0.753, 0.538, 1.093, 0.101, 0.07, 0.061, gold);
  } else {
    seat(p, 0.036, 0.037, 0.918, 0.416, s.lobby, true);
    for (let j = 0; j < 2; j++)
      p.box(0.055 + 0.457 * j, 0.391, 0.266, 0.418, 0.142, 0.248, shade(s.lobby, 1.17));
    for (const x of [0, 0.887]) p.box(x, 0.011, 0.307, 0.113, 0.526, 0.288, s.lobby);
    p.box(0.224, 0.621, 0.036, 0.553, 0.309, 0.298, graphite);
    p.box(0.176, 0.586, 0.327, 0.647, 0.389, 0.064, 0xdfbc8e);
    p.box(0.282, 0.67, 0.391, 0.23, 0.19, 0.043, white);
    p.box(0.517, 0.709, 0.392, 0.13, 0.156, 0.047, s.lobby);
  }
}
function library(p: Pen, b: Building, f: InteriorFixture) {
  const side = p.plane((u, h, v = 0) => p.point(v, h, u), 1);
  const old = b.archetypeId === archive;
  const n = Math.max(2, Math.ceil(f.d / 1.18));
  const casework = old ? 0x93492b : 0x627b78;
  p.box(0.017, 0.01, 0.021, 0.94, 0.98, 0.873, casework);
  side.rect(0.014, 0.142, 0.96, 0.614, graphite, 0.972);
  for (let i = 0; i < n; i++) {
    const v = (i + 0.045) / n;
    if (old) {
      for (let k = 0; k < 5; k++)
        side.rect(
          v + (k * 0.168) / n,
          0.206,
          0.146 / n,
          0.379 + ((i + k) % 3) * 0.044,
          [0xc88c46, 0x8d4138, 0x467067, 0xae5141, pale][(k + i + f.floor) % 5],
          0.981,
        );
      p.box(0.017, i / n, 0.062, 0.968, 0.041, 0.803, casework);
    } else {
      for (let k = 0; k < 3; k++) {
        side.rect(v, 0.156 + k * 0.204, 0.872 / n, 0.176, 0xc1c5bc, 0.975);
        side.rect(v + 0.34 / n, 0.207 + k * 0.204, 0.208 / n, 0.049, ink, 0.977);
      }
    }
    p.box(0.031, i / n, 0.894, 0.967, 0.963 / n, 0.061, old ? 0x916137 : 0xa5b1ac);
    if (i % 2 === 1) p.box(0.19, v, 0.958, 0.513, 0.531 / n, 0.041, pale);
  }
}

export function coffee(p: Pen, b: Building) {
  p.box(0.058, 0.114, 0.018, 0.882, 0.493, 0.684, 0x966443);
  p.box(0.021, 0.097, 0.704, 0.95, 0.574, 0.081, pale);
  p.box(0.091, 0.156, 0.784, 0.246, 0.277, 0.387, graphite);
  p.rect(0.119, 0.973, 0.186, 0.137, b.powerOut ? steel : 0x9bc6cd, 0.443);
  for (let j = 0; j < 4; j++)
    p.box(0.429 + j * 0.117, 0.257, 0.793, 0.089, 0.115, 0.131, j % 2 ? pale : jade);
  for (let j = 0; j < 3; j++) seat(p, 0.086 + 0.298 * j, 0.703, 0.209, 0.255, ochre);
}
export function dispatch(p: Pen, b: Building) {
  p.box(0.019, 0.047, 0.021, 0.96, 0.217, 1.407, graphite);
  for (let j = 0; j < 3; j++)
    for (let i = 0; i < 2; i++) {
      p.rect(
        0.037 + j * 0.319,
        0.596 + i * 0.395,
        0.279,
        0.365,
        b.powerOut ? ink : [0x466486, 0x578183, 0x355977][(i + j) % 3],
        0.269,
      );
      if (!b.powerOut)
        for (let k = 0; k < 3; k++)
          p.rect(
            0.061 + j * 0.319,
            0.673 + i * 0.395 + 0.068 * k,
            k === 1 ? 0.19 : 0.12,
            0.028,
            white,
            0.276,
          );
    }
  p.box(0, 0.258, 0.649, 1, 0.336, 0.094, steel);
  for (let j = 0; j < 2; j++) {
    p.box(0.1 + j * 0.52, 0.316, 0.749, 0.262, 0.158, 0.028, ink);
    seat(p, 0.086 + j * 0.527, 0.643, 0.278, 0.319, graphite);
  }
}
function records(p: Pen, b: Building, f: InteriorFixture) {
  if (b.archetypeId === archive || b.archetypeId === studio || b.archetypeId === exchange) {
    library(p, b, f);
    return;
  }
  const data = (b.archetypeId === twins && f.floor % 3 === 2) || f.floor === b.floors - 2;
  const color = data ? graphite : b.archetypeId === archive ? 0x835239 : 0x9aacab;
  const n = Math.max(2, Math.ceil(f.d / 0.87));
  const face = p.plane((u, h, v = 0) => p.point(v, h, u), 1);
  for (let i = 0; i < n; i++) {
    const y = i / n;
    const h = data ? 1.622 : i === n - 1 || i === 0 ? 1.05 : 0.854;
    p.box(0.024, y + 0.013, 0.015, 0.938, 1 / n - 0.026, h, color);
    for (let j = 0; j < (data ? 7 : 3); j++) {
      const z = 0.079 + (j * (h - 0.079)) / (data ? 7 : 3);
      face.rect(y + 0.014, z, 1 / n - 0.029, 0.041, ink, 0.967);
      face.rect(
        y + 0.342 / n,
        z + 0.108,
        0.309 / n,
        0.052,
        data ? (b.powerOut ? ink : j % 3 ? jade : ochre) : white,
        0.973,
      );
    }
    if (!data && i % 2 === 0) {
      p.box(0.165, y + 0.028, h + 0.026, 0.593, 0.37 / n, 0.142, 0xb6814e);
      p.box(0.137, y + 0.027, h + 0.163, 0.694, 0.384 / n, 0.039, pale);
    }
  }
}
function partition(p: Pen, b: Building, f: InteriorFixture) {
  const s = finishOf(b),
    side = p.plane((u, h, v = 0) => p.point(v, h, u), 1);
  const n = Math.max(2, Math.round(f.d / 0.809));
  p.box(0, 0, 0.019, 1, 1, 0.487, s.carpet);
  side.plane(side.point, 1, 0.31).rect(0, 0.502, 1, 1.292, 0x93c4cb, 0.603);
  side.plane(side.point, 1, 0.59).rect(0, 0.913, 1, 0.169, white, 0.651);
  for (let j = 0; j <= n; j++) p.box(0.118, j * (0.976 / n), 0.491, 0.763, 0.024, 1.341, s.frame);
  p.box(0.026, 0, 1.802, 0.949, 1, 0.053, steel);
}

// Anchor each suite to the fixture's existing collision and damage footprint.
// The local drawing follows rotation and compression through an impact.
export function fixture(g: Graphics, b: Building, f: InteriorFixture, z: number, a: number, reception = false) {
  if (f.broken) return true;
  const cos = Math.cos(f.heading),
    sin = Math.sin(f.heading),
    crush = 1 - f.pose.crush * 0.4;
  const p = new Pen(
    g,
    (u, h, v = 0) => ({
      x: f.x + f.w * 0.5 + cos * (u - 0.5) * f.w - sin * (v - 0.5) * f.d,
      y: f.y + f.d * 0.5 + sin * (u - 0.5) * f.w + cos * (v - 0.5) * f.d,
      z: z + h * crush,
    }),
    a,
    1,
  );
  if (reception) {
    if (f.kind === "table") meeting(p, cedar);
    else if (f.floor === 0) welcome(p, b, true);
    else coffee(p, b);
    return true;
  }
  if (f.kind === "partition") {
    partition(p, b, f);
    return true;
  }
  if (f.kind === "filing-cabinet") {
    records(p, b, f);
    return true;
  }
  if (f.kind !== "office-desk") return false;
  const id = b.archetypeId,
    level = f.floor,
    r = bounds(b, level);
  const south = f.y + f.d / 2 > b.y + (r.y + r.d / 2) * b.cellSize;
  const east = f.x + f.w / 2 > b.x + (r.x + r.w * 0.375) * b.cellSize;
  const top = level === b.floors - 1,
    canteen = level === r.floor && level > 0 && bounds(b, level - 1).w !== r.w;
  if (!level && south) welcome(p, b, east);
  else if (
    (canteen && east && south) ||
    (level === 2 && south && east && id === court) ||
    (!level && id === court && !south && east)
  )
    coffee(p, b);
  else if (
    (id === twins && (level % 3 === 2 || !level) && east && !south) ||
    (id === slab && level === 2 && !south)
  )
    dispatch(p, b);
  else if ((south && !east && (top || canteen)) || (!level && !east && id === court)) welcome(p, b, false);
  else if (
    (top && east) ||
    (!south && east && (level % 3 === 1 || id === exchange || id === archive)) ||
    (!level && id === twins && !east)
  )
    meeting(p, id === archive ? 0xa4653d : cedar);
  else
    work(
      p,
      b,
      (id === twins || id === court || f.w > 2) && !top,
      level > 0 && !top && id !== archive && level % 3 !== 0,
      id === studio && (south || level % 2 === 0),
    );
  return true;
}
