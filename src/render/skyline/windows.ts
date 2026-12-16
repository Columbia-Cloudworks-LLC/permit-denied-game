import type { Building } from "../../structure/types";
import { FLOOR_Z as H } from "../../game/constants";
import type { DetailPen as Pen } from "../facadeDetails";
import { wallLight } from "../lighting";
import { mixHex } from "../drawIso";
import { glazing } from "../glazing";
import { address } from "../homeStyles";
import { shade } from "../palette";
import { gold, ink, graphite, white } from "../offices/style";
import { court, crown, pair, wave, style } from "./style";

export interface Bay {
  p: Pen;
  b: Building;
  front: boolean;
  f: number;
  i: number;
  n: number;
  frame: number;
  face: number;
  seed: number;
  detail: boolean;
}

export function pane(q: Bay, x: number, z: number, w: number, h: number) {
  const { p, b, front, i, f, seed, detail } = q;
  const { base, glint, blind } = glazing(b, front ? "south" : "east", f, i);
  const s = style(b);
  const streak = (i + (front ? f * 0.42 : -f * 0.35) + address(b, 387) * 11 + 11) % 7;
  const sky = mixHex(base, s.glass, front ? 0.32 : 0.47);
  const lit = glint && seed < (s.home ? 0.166 : 0.084);
  const tint = b.powerOut
    ? base
    : lit
      ? mixHex(sky, 0xffc370, 0.62)
      : shade(sky, (streak < 1.45 ? 1.18 : seed > 0.84 ? 0.76 : 1) * (front ? 0.9 : 1.12));
  p.rect(x, z, w, h, tint, 0.011);
  if (!detail) return;
  p.rect(x, z, w, h * 0.12, shade(tint, 0.72), 0.012);
  p.rect(x, z + h * 0.9, w, h * 0.1, shade(tint, 0.58), 0.012);
  if (lit) {
    p.rect(x + 0.15 * w, z + h * 0.74, w * 0.67, 0.065, 0xffefaf, 0.014);
    p.rect(x + 0.1 * w, z + h * 0.1, w * 0.49, h * 0.22, shade(tint, 0.53), 0.015);
  } else if (glint && s.home && seed < 0.53) {
    const c = mixHex(tint, seed < 0.37 ? 0xffd79f : 0xf3edce, 0.56);
    for (const u of [x, x + w * 0.79]) {
      p.rect(u, z, 0.21 * w, h, c, 0.017);
      p.rect(u + w * 0.079, z, w * 0.041, h, shade(c, 0.79), 0.019);
    }
  } else if (blind) {
    p.rect(x, z + h * (1 - blind), w, h * blind, mixHex(tint, 0xd5ccad, 0.62), 0.018);
    p.rect(x, z + h * (1 - blind), w, 0.041, graphite, 0.019);
  } else if (glint && streak < 2.64) {
    p.plane(p.point, 1, 0.24).poly(
      [
        [x, z],
        [x + w * 0.72, z + h],
        [x + w, z + h],
        [x + w * 0.34, z],
      ],
      glint,
      0.02,
    );
  }
  p.rect(x + w * 0.48, z, 0.034, h, ink, 0.026);
  p.rect(x, z + h * 0.73, w, 0.045, shade(q.frame, 0.84), 0.032);
}

export function pot(p: Pen, u: number, v: number, z: number, seed: number) {
  p.box(u, v, z, 0.27, 0.24, 0.25, 0xc86b40);
  p.box(u - 0.02, v - 0.02, z + 0.22, 0.317, 0.29, 0.062, 0xf3af77);
  p.box(u - 0.021, v, z + 0.276, 0.321, 0.24, 0.18, seed < 0.17 ? 0x306547 : 0x697e36);
  p.box(u + 0.04, v + 0.048, z + 0.442, 0.146, 0.145, 0.18, 0x90ad51);
}

// Sample the same free edge at each joint, independent of draw order and
// damage. Each surviving cell still owns just one strip of balcony.
export function projection(id: string, f: number, t: number, n: number, front: boolean) {
  const end = Math.min(1, t, n - t);
  if (id === wave) {
    const phase = f * 0.46 + (front ? 0 : 2.2);
    const swell = 0.5 + 0.5 * Math.cos(t * 1.15 + phase);
    return 0.154 + end * (0.118 + 0.91 * swell * swell);
  }
  if (id === crown) return 0.24 + 0.718 * Math.sin(((t % 2) * Math.PI) / 2);
  return 0.572;
}
function gallery(q: Bay) {
  const { p, b, i, n, f, front, detail, seed, frame } = q,
    id = b.archetypeId;
  const curve = id === wave || id === crown,
    stone = id === wave ? 0xf2ffff : frame;
  const at = (u: number) => projection(id, f, i + u, n, front);
  const pieces = curve && detail ? 4 : 1,
    point = p.point;

  for (let j = 0; j < pieces; j++) {
    const a = j / pieces,
      c = (j + 1) / pieces,
      x = at(a),
      y = at(c);
    const face = (lo: number, hi: number, color: number, pen = p) =>
      pen.world([point(a, lo, x), point(c, lo, y), point(c, hi, y), point(a, hi, x)], color);
    p.world(
      [point(a, 0.233, 0), point(c, 0.233, 0), point(c, 0.233, y), point(a, 0.233, x)],
      shade(stone, 0.83),
    );
    face(0.013, 0.233, stone);
    if (detail) {
      face(0.237, 0.827, id === crown ? 0x296a6c : 0x263c4e, p.plane(p.point, 1, 0.38));
      p.rect(a, 0.222, 0.026, 0.636, graphite, x);
      if (id === crown) face(0.24, 0.351, gold);
    }
    face(0.794, 0.862, ink);
  }
  if (!detail) return;
  if (seed < 0.277 && at(0.51) > 0.53) pot(p, 0.31, 0.156, 0.249, seed);
  for (const u of [0, 1]) {
    const d = at(u);
    const side = p.plane((s, z) => point(u, z, s), d);
    side.rect(0, 0.012, d, 0.227, shade(stone, 0.69));
    side.rect(0, 0.789, d, 0.071, graphite);
    side.rect(d - 0.036, 0.23, 0.036, 0.591, ink);
  }
}

export function apartments(q: Bay) {
  const { p, b, n, i, f, front, detail, face, frame, seed } = q,
    id = b.archetypeId;
  const corner = i === 0 || i === n - 1,
    well = id === pair && i === Math.floor(n / 2);
  const balcony =
    id === wave ||
    id === crown ||
    (id === court && (i === 1 || i === n - 2)) ||
    (id === pair && !corner && Math.abs(i - (n - 1) / 2) === 2);
  const band = f === b.floors - 1 || f === 1 || (id === pair && f === b.floors - 3);
  const pier = id === court ? 0.129 : id === pair ? 0.169 : 0.057;
  const sill = balcony ? 0.194 : 0.554;
  const masonry = well ? 0x2e4748 : id === pair && !corner ? frame : face;
  p.rect(-0.003, 0, 1.006, H, masonry, 0);
  p.rect(pier - 0.049, sill - 0.059, 1.098 - 2 * pier, 2.14 - sill, ink, 0.006);
  pane(q, pier, sill, 1 - 2 * pier, 2.018 - sill);
  if (id === pair || id === court) {
    if (well) {
      p.rect(0.01, 0, 0.075, H, style(b).trim, 0.057);
      p.rect(0.908, 0, 0.075, H, style(b).trim, 0.057);
      if (detail) p.rect(0.27, 0.073, 0.46, 0.251, gold, 0.074);
      return;
    }
    if (!balcony) {
      p.rect(0.043, sill - 0.141, 0.906, 0.111, id === court ? frame : face, 0.073);
      if (detail) {
        p.box(0.055, 0.022, sill - 0.08, 0.89, 0.132, 0.081, id === court ? 0xffd8a2 : 0xeaa566);
        if (seed > 0.855 && !band) {
          p.box(0.48, 0.072, 0.341, 0.414, 0.252, 0.304, white);
          for (let j = 0; j < 4; j++) p.rect(0.521, 0.381 + j * 0.055, 0.319, 0.03, graphite, 0.339);
        }
        for (let j = 0; j < 3; j++)
          p.rect(j % 2 ? 0.133 : 0.077, 0.062 + j * 0.101, 0.23, 0.037, shade(masonry, 0.82), 0.024);
      }
    }
    if (corner || band) p.rect(0, 2.119, 1, 0.231, id === court ? frame : face, 0.041);
    if (corner && detail)
      p.box(
        i ? 0.823 : 0,
        0.062,
        0.002,
        0.171,
        0.131,
        H,
        wallLight(style(b).frame, front ? "south" : "east"),
      );
  } else {
    p.rect(0.028, 0, 0.052, H, frame, 0.042);
    p.rect(0, 2.01, 1, 0.34, shade(face, 0.6), 0.036);
    if (id === crown && i % 2 === 0) p.rect(0, 0, 0.12, H, frame, 0.072);
  }
  if (balcony) gallery(q);
}
