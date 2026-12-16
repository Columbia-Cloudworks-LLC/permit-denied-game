import type { Graphics } from "pixi.js";
import { FLOOR_Z as H } from "../../game/constants";
import { cellPresent, type Building } from "../../structure/types";
import type { WallSpan } from "../buildingSurfaces";
import { DetailPen as Pen } from "../facadeDetails";
import { address } from "../homeStyles";
import { wallLight } from "../lighting";
import { bounds, gold, graphite, ink, steel, white } from "../offices/style";
import { crown, style, deco, plaza, union } from "./style";
import { apartments, pane, pot, type Bay } from "./windows";
import { curtain, screen } from "./curtain";

function shop(q: Bay) {
  const { p, b, i, n, front, frame, face, detail, seed, f } = q,
    s = style(b),
    id = b.archetypeId;
  const mid = Math.floor(n / 2),
    entry = front && (i === mid || i === mid - 1);
  const pier = id === deco || id === plaza ? 0.188 : 0.118;
  const delivery = !front && (i === 0 || i === 1);
  const retail = (id === union || id === crown) && !entry && !delivery;
  const canopy = retail ? (Math.floor(i / 3) % 2 === 1 ? 0x1a625b : 0xb34e2c) : s.lobby;
  if (f > 0) {
    if (!front && i < 2 && !s.home) return screen(q);
    p.rect(-0.002, 0, 1.004, H, face, 0);
    pane(q, pier, 0.24, 1 - 2 * pier, 1.81);
    p.rect(0, 0, pier, H, frame, 0.061);
    if (detail) p.box(0.021, 0.04, 0, 0.087, 0.149, H, s.frame);
    if (f === s.threshold - 1) {
      p.box(-0.001, 0, 2.031, 1.002, 0.264, 0.251, s.frame);
      p.rect(0, 2.187, 1, 0.102, s.trim, 0.271);
    }
    return;
  }
  p.rect(-0.003, 0, 1.006, H, ink, 0);
  if (delivery) {
    p.rect(0.045, 0.111, 0.962, 1.896, graphite, 0.022);
    for (let j = 0; j < (detail ? 12 : 4); j++)
      p.rect(0.057, 0.154 + j * (1.86 / (detail ? 12 : 4)), 0.951, detail ? 0.092 : 0.217, steel, 0.056);
    if (detail && !i) {
      p.box(0.039, 0.121, 0.017, 0.163, 0.265, 0.715, gold);
      p.rect(0.039, 0.395, 0.163, 0.132, ink, 0.402);
    }
  } else {
    pane(q, 0.069, entry ? 0.042 : 0.275, 0.906, 1.973 - (entry ? 0 : 0.243));
    p.rect(0.064, 1.634, 0.904, 0.105, frame, 0.052);
    if (entry) {
      const left = i !== mid;
      p.rect(0.036, 0.041, 0.921, 0.104, s.trim, 0.067);
      p.rect(left ? 0.91 : 0.016, 0, 0.073, 1.733, s.trim, 0.069);
      if (detail) {
        p.box(left ? 0.812 : 0.114, 0.064, 0.635, 0.047, 0.098, 0.515, gold);
        p.rect(0.164, 1.824, 0.67, 0.057, b.powerOut ? steel : 0xffebae, 0.089);
      }
    } else {
      p.rect(0, 0.007, 1, 0.269, face, 0.07);
      if (detail) {
        p.rect(0.073, 0.297, 0.891, 0.355, 0x463128, 0.071);
        for (let j = 0; j < (retail ? 5 : 2); j++) {
          const u = 0.106 + 0.159 * j;
          p.rect(
            u,
            0.655,
            0.119,
            0.114 + address(b, i * 45 + j) * 0.367,
            [s.trim, 0xb97042, white][(j + i) % 3],
            0.076,
          );
        }
        p.rect(0.071, 0.304, 0.901, 0.063, steel, 0.091);
      }
    }
  }
  p.box(0, 0, 0.003, pier, 0.224, H, s.frame);
  p.rect(0.015, 0.14, 0.029, 2.114, s.trim, 0.236);
  if (i === n - 1) p.box(0.871, 0, 0, 0.13, 0.212, H, s.frame);
  p.rect(0, 2.062, 1, 0.285, frame, 0.081);
  if (!detail) return;
  if (entry || retail) {
    const depth = entry ? (id === deco ? 1.296 : id === plaza ? 1.37 : 1.125) : 0.738;
    p.rect(0, 1.674, 1, 0.148, ink, 0.124);
    p.box(0, 0.006, 1.827, 1, depth, 0.168, canopy);
    p.rect(0, 1.951, 1, 0.068, s.trim, depth + 0.027);
    p.rect(0, 1.799, 1, 0.052, graphite, depth + 0.034);
    for (let j = 0; j < 3; j++) p.box(0.066 + j * 0.331, 0.066, 2, 0.034, depth - 0.084, 0.02, steel);
    if (entry) {
      const u = i === mid ? 0.88 : 0.083;
      p.box(u, 0.831, 0, 0.08, 0.073, 1.85, s.trim);
      p.box(u - 0.04, 0.781, 0.002, 0.159, 0.163, 0.188, graphite);
      if (i === mid) p.label(String(101 + Math.floor(address(b, 72) * 800)), 2.046, 0.282, ink, 0.209);
      if (id === deco) {
        for (let j = 0; j < 3; j++) {
          p.box(i === mid ? 0.77 + 0.074 * j : 0.033 + 0.074 * j, 0.28, 0, 0.049, 0.149, 2.28, gold);
          p.box(0, 0.01, 2.016 + j * 0.091, 1, depth * (0.76 - j * 0.19), 0.073, s.trim);
        }
      } else if (id === plaza) {
        p.box(0, 0.043, 1.71, 1, depth, 0.133, white);
        p.rect(0.028, 1.746, 0.93, 0.067, b.powerOut ? graphite : 0xffefa2, depth + 0.06);
      } else if (s.home) {
        const end = i === mid ? 0.638 : 0.24;
        p.box(end, 0.12, 1.121, 0.088, 0.149, 0.502, graphite);
        p.rect(end + 0.007, 1.179, 0.076, 0.385, b.powerOut ? steel : 0xffefa2, 0.279);
      }
    } else {
      if (i % 3 === 1)
        p.label(["TEA", "BAR", "CAFE", "DELI"][Math.floor(i / 3) % 4], 2.036, 0.319, ink, 0.215);
      for (let j = 0; j < 4; j++) p.rect(0.026 + 0.25 * j, 1.768, 0.174, 0.102, canopy, depth + 0.052);
    }
  } else if (!delivery && (i === 1 || i === n - 2)) {
    pot(p, 0.381, 0.301, 0.013, seed);
  } else if (!front && i === 2) {
    for (const u of [0.242, 0.541]) {
      p.box(u, 0.12, 0, 0.035, 0.049, 1.55, steel);
      p.box(u - 0.062, 0.139, 0.848, 0.191, 0.162, 0.37, graphite);
      p.rect(u - 0.031, 0.983, 0.119, 0.131, white, 0.308);
    }
  }
}

function fracture(q: Bay) {
  const { p, frame, face, seed } = q;
  p.rect(0, 0, 1, H, ink, 0);
  p.box(0.015, 0.013, 0.01, 0.105, 0.137, 2.313, frame);
  p.rect(0.103, 0.261, 0.829, 1.748, 0x2f4650, 0.013);
  // Different remnants stay in the glazing pocket on adjacent panels.
  const glass = seed < 0.38 ? 0x587a84 : 0x6792ab;
  const crack = 0.231 + seed * 0.48;
  p.poly(
    [
      [0.118, 0.257],
      [0.13, 0.862 + seed * 0.823],
      [crack, 0.517],
      [0.53, 0.81 + seed * 0.241],
      [0.692, 0.437],
      [0.933, 0.338 + seed * 0.594],
      [0.933, 0.261],
    ],
    glass,
    0.021,
  );
  p.poly(
    [
      [0.132, 2.103],
      [0.594, 2.103],
      [crack, 1.393 + seed * 0.382],
      [0.277, 1.871],
    ],
    steel,
    0.031,
  );
  p.poly(
    [
      [0.934, 2.124],
      [0.934, 0.976 + seed * 0.329],
      [0.656, 1.7 - seed * 0.39],
      [0.794, 1.796],
      [0.493, 2.108],
    ],
    glass,
    0.034,
  );
  p.poly(
    [
      [0.136, 0.886 + seed * 0.73],
      [crack, 0.512],
      [crack + 0.031, 0.471],
      [0.136, 0.916 + seed * 0.73],
    ],
    white,
    0.035,
  );
  if (seed > 0.43) p.box(0.774, 0.083, 0.192, 0.084, 0.142, 0.448 + seed * 0.516, frame);
  for (let k = 0; k < 3; k++) {
    const u = 0.15 + 0.24 * k + 0.127 * seed;
    p.poly(
      [
        [u, 0.244],
        [u + 0.074, 0.33 + seed * 0.181],
        [u + 0.181, 0.248],
      ],
      k === 1 ? steel : glass,
      0.098,
    );
  }
  p.box(0.016, 0.026, 0.001, 0.956, 0.156, 0.239, face);
  p.box(0.06, 0.014, 2.11, 0.94, 0.131, 0.239, frame);
  p.poly(
    [
      [0.43, 2.145],
      [0.5, 2.145],
      [0.461, 1.518],
      [0.586, seed + 0.441],
      [0.494, seed + 0.535],
      [0.393, 1.502],
    ],
    steel,
    0.073,
  );
}

export function wall(g: Graphics, b: Building, s: WallSpan, alpha: number, detail: boolean) {
  if (s.visual === "broken-edge") return false;
  const front = s.dir === "south",
    f = s.floor,
    r = bounds(b, f),
    cs = b.cellSize,
    t = style(b);
  const frame = wallLight(t.frame, s.dir),
    face = wallLight(t.face, s.dir);
  for (let j = front ? s.gx0 : s.gy0; j <= (front ? s.gx1 : s.gy1); j++) {
    const c = b.grid[f]?.[front ? j : s.gx0]?.[front ? s.gy0 : j];
    if (!c?.exterior[s.dir] || !cellPresent(c) || c.cladding?.hp === 0) continue;
    const p = new Pen(
      g,
      (u, z, d = 0) => ({
        x: b.x + (c.gx + (front ? u : 1)) * cs + (front ? 0 : d),
        y: b.y + (c.gy + (front ? 1 : u)) * cs + (front ? d : 0),
        z: f * H + z * (1 - (c.sag * 0.38) / H),
      }),
      alpha,
      1,
    );
    const q = {
      p,
      b,
      front,
      f,
      i: j - (front ? r.x : r.y),
      n: front ? r.w : r.d,
      frame,
      face,
      detail,
      seed: address(b, 117 * f + 31 * j + (front ? 276 : 811)),
    };
    if (c.state !== "intact") fracture(q);
    else if ((f < t.threshold && b.archetypeId !== deco) || !f) shop(q);
    else if (t.home) {
      if (f === b.floors - 1 && b.archetypeId === crown) screen(q);
      else apartments(q);
    } else curtain(q);
  }
  // Retain local spandrels, mullions and landmark finishes on intact walls.
  if (s.visual === "intact" && f) b.placeWall?.(g, b, s, alpha, detail);
  return true;
}
