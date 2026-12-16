import { FLOOR_Z as H } from "../../game/constants";
import type { DetailPen as Pen } from "../facadeDetails";
import { gold, ink, steel, graphite } from "../offices/style";
import { shade } from "../palette";
import { pane, type Bay } from "./windows";
import { deco, needle, plaza, style, union } from "./style";

// Clip each flange at the two jambs of its own bay. The ends meet the
// next storey's diagonal even when the renderer splits a wall for fading.
function flange(p: Pen, a: number, b: number, width: number, color: number) {
  if (Math.min(a, b) > 1 + width || Math.max(a, b) < -width) return;
  let points = [
    [a - width, 0],
    [a + width, 0],
    [b + width, H],
    [b - width, H],
  ];
  for (const edge of [0, 1]) {
    const clipped: number[][] = [];
    for (let j = 0; j < points.length; j++) {
      const v = points[j],
        w = points[(j + 1) % points.length];
      if (edge ? v[0] <= 1 : v[0] >= 0) clipped.push(v);
      if ((v[0] - edge) * (w[0] - edge) < 0)
        clipped.push([edge, v[1] + ((w[1] - v[1]) * (edge - v[0])) / (w[0] - v[0])]);
    }
    points = clipped;
  }
  if (points.length >= 3) p.poly(points, color, 0.132);
}
export function truss(p: Pen, f: number, i: number, n: number, detail: boolean) {
  const row = (f - 2) % 6;
  for (const mirror of [false, true]) {
    const x = (t: number) => (mirror ? n - (t * n) / 6 : (t * n) / 6) - i;
    const a = x(row),
      b = x(row + 1);
    flange(p, a, b, 0.164, ink);
    flange(p, a, b, 0.115, 0x93b1b9);
    if (detail) flange(p, a - 0.059, b - 0.059, 0.022, 0xd7f6fa);
  }
}
export function screen(q: Bay) {
  const { p, detail, frame } = q;
  p.rect(0, 0, 1, H, ink, 0);
  const count = detail ? 10 : 4;
  for (let j = 0; j < count; j++)
    p.rect(0.044, 0.32 + (1.77 * j) / count, 0.912, detail ? 0.084 : 0.155, shade(frame, 0.72), 0.027);
  p.rect(0, 0, 0.097, H, frame, 0.066);
  p.rect(0, 2.188, 1, 0.162, frame, 0.069);
}
function stone(q: Bay) {
  const { p, i, n, detail, f, frame, face, b } = q;
  const corner = i === 0 || i === n - 1,
    top = f === b.floors - 1,
    belt = top || f === 13 || f === 3;
  const pier = corner ? 0.269 : 0.157;
  p.rect(-0.002, 0, 1.004, H, face, 0);
  p.rect(pier - 0.065, 0.213, 1.13 - 2 * pier, 1.96, ink, 0.007);
  pane(q, pier, 0.38, 1 - 2 * pier, 1.69);
  p.rect(0, 0, pier - 0.045, H, frame, 0.051);
  p.rect(1.044 - pier, 0, pier - 0.044, H, frame, 0.051);
  if (detail) {
    const lip = style(b).trim;
    p.rect(0.01, 0, 0.028, H, lip, 0.064);
    p.rect(0.938, 0, 0.035, H, shade(frame, 0.68), 0.068);
    p.rect(pier - 0.032, 0.263, 1.064 - 2 * pier, 0.094, lip, 0.071);
    if (corner) for (const u of [0.101, 0.841]) p.rect(u, 0, 0.053, H, shade(face, 0.69), 0.077);
  }
  if (belt || f >= b.floors - 3) {
    p.rect(0.003, 1.551, 0.994, 0.791, belt ? 0x39766e : face, 0.073);
    for (let j = 0; j < (detail ? 3 : 1); j++) {
      const h = 2.14 - j * 0.19;
      p.poly(
        [
          [0.01, h - 0.229],
          [0.5, h + 0.089],
          [0.99, h - 0.229],
          [0.99, h - 0.361],
          [0.5, h - 0.048],
          [0.01, h - 0.361],
        ],
        belt ? gold : frame,
        0.093,
      );
    }
    p.rect(0, 2.225, 1, 0.125, style(b).trim, 0.109);
  }
}
export function curtain(q: Bay) {
  const { b, f, i, n, p, front, frame, face, detail } = q,
    id = b.archetypeId;
  if (id === deco) return stone(q);
  const service = id === union && (front ? i === 1 : i === n - 2 || i === n - 3);
  const machinery = f === b.floors - 1 || (id === needle && (f - 2) % 6 === 0) || (id === union && f === 13);
  if (machinery || service) {
    screen(q);
    if (service) {
      p.rect(0.01, 0, 0.192, H, frame, 0.074);
      p.rect(0.799, 0, 0.193, H, frame, 0.074);
      if (f % 4 === 1) p.rect(0.21, 0.21, 0.58, 0.23, b.powerOut ? graphite : gold, 0.076);
    }
  } else {
    p.rect(-0.003, 0, 1.006, H, face, 0);
    const sill = id === plaza ? 0.581 : id === union ? 0.445 : 0.289;
    pane(q, 0.045, sill, 0.91, 2.183 - sill);
    p.rect(0, sill - 0.113, 1, 0.092, shade(face, 0.46), 0.047);
    if (detail) {
      p.rect(0.04, 2.078, 0.92, 0.062, shade(frame, 0.82), 0.061);
      if (id === union) p.rect(0.025, 0.075, 0.955, 0.071, frame, 0.058);
    }
  }
  if (id === needle) {
    p.rect(0, 0, 0.074, H, steel, 0.064);
    if (i === 0 || i === n - 1) p.rect(i === 0 ? 0 : 0.824, 0, 0.176, H, frame, 0.079);
    truss(p, f, i, n, detail);
  } else {
    const width = id === plaza ? 0.176 : 0.089;
    if (detail) {
      p.box(0.004, 0.044, 0, width, id === plaza ? 0.218 : 0.121, H, style(b).frame);
      p.rect(0.007, 0, 0.033, H, style(b).trim, 0.281);
    } else p.rect(0, 0, width, H, frame, 0.068);
    if (i === n - 1) p.rect(1 - width * 0.78, 0, width * 0.78, H, frame, 0.074);
    if (id === plaza && f % 6 === 2) p.rect(0.01, 0.031, 0.99, 0.145, frame, 0.062);
  }
}
