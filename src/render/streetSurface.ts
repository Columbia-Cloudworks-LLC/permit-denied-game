import type { Graphics } from 'pixi.js';
import type { RoadNetwork, RoadNode, RoadSegment } from '../world/roads';
import { between, radius, stripeLength, stripeStart, survey, zebraAt, type Arm, type End, type Section, type Street } from '../world/streetSurvey';
export { rampMouth } from '../world/streetSurvey';
import { drapeUnclipped } from './groundProjection';
import { drawWorldPoly } from './drawIso';

// One wearing course from the neighbourhood grid through the viaduct and
// across the survey boundary. Width, signs and striping distinguish streets.
export const pavement = {
  asphalt: 0x54555a,
  gutter: 0x424449,
  curb: 0xbeb6a6,
  white: 0xf5eed7,
  yellow: 0xecba58,
  median: 0xd7cdb9,
  track: 0x2a2d35,
};

const point = (p: Section, v: number) => ({
  x: p.x + v * p.nx + (p.apron ?? 0) * p.ny,
  y: p.y + v * p.ny - (p.apron ?? 0) * p.nx,
  z: 0,
});

// Offset the two edge lines, then round their meeting point with a
// tangent quadratic. The same endpoints terminate the straight curbs.
function returns(g: Graphics, n: RoadNode, arms: Arm[]) {
  for (let i = 0; i < arms.length; i++) {
    const a = arms[i],
      b = arms[(i + 1) % arms.length];
    const sin = a.x * b.y - a.y * b.x;
    if (sin < 0.25) continue;
    const cx = n.x + (a.x * b.h + b.x * a.h) / sin,
      cy = n.y + (a.y * b.h + b.y * a.h) / sin;
    const arc = (offset: number) =>
      Array.from({ length: 7 }, (_, k) => {
        const t = k / 6,
          u = 1 - t;
        return {
          x: cx + radius * (u * u * a.x + t * t * b.x) + offset * (t * b.y - u * a.y),
          y: cy + radius * (u * u * a.y + t * t * b.y) + offset * (u * a.x - t * b.x),
          z: 0,
        };
      });
    const rim = arc(0);
    drawWorldPoly(g, [{ x: n.x, y: n.y, z: 0 }, ...rim], pavement.asphalt);
    drawWorldPoly(g, [...rim, ...arc(0.3).reverse()], pavement.curb);
    drawWorldPoly(g, [...rim, ...arc(0.08).reverse()], pavement.gutter);
  }
}

export function paintDashes(
  from: number,
  to: number,
  paint: (a: number, b: number) => void,
  period = 2.8,
  length = 1.28,
) {
  for (let s = Math.floor(from / period) * period; s < to; s += period) {
    const a = Math.max(s, from),
      b = Math.min(to, s + length);
    if (b - a > 0.001) paint(a, b);
  }
}

type Band = (from: number, to: number, v0: number, v1: number, ink: number, alpha?: number) => void;

// The first block beyond each gateway and the live network use this
// exact profile, including the same dash phase in survey coordinates.
export function roadLines(
  kind: RoadSegment['roadClass'],
  h: number,
  from: number,
  to: number,
  origin: number,
  direction: number,
  band: Band,
) {
  const highway = kind === 'highway',
    arterial = kind === 'arterial';
  const { white, yellow, median, track } = pavement;
  const dash = (v: number, color: number, period = 2.8, len = 1.28) => {
    const a = origin + direction * from,
      b = origin + direction * to;
    paintDashes(
      Math.min(a, b),
      Math.max(a, b),
      (x, y) => {
        const start = direction * (x - origin),
          end = direction * (y - origin);
        band(Math.min(start, end), Math.max(start, end), v - 0.046, v + 0.046, color, 0.95);
      },
      period,
      len,
    );
  };
  for (const side of [-1, 1]) {
    const strip = (a: number, b: number, c: number, alpha = 1) => band(from, to, a * side, b * side, c, alpha);
    if (highway) {
      strip(0.29, 0.37, yellow);
      for (const v of [0.67, 1.51, 2.28, 3.08]) strip(v - 0.09, v + 0.09, track, 0.14);
    } else {
      strip(h * 0.27, h * 0.4, track, 0.11);
      strip(h * 0.69, h * 0.81, track, 0.1);
      if (arterial || kind === 'rural' || kind === 'commercial') strip(0.055, 0.123, yellow, 0.94);
    }
    if (highway || arterial) dash((highway ? 1.875 : h * 0.54) * side, white);
  }
  if (highway) {
    band(from, to, -0.155, 0.155, 0x959186);
    band(from, to, -0.155 * direction, -0.035 * direction, median);
  } else if (kind === 'residential') dash(0, yellow, 3.5, 1.57);
}

function ribbonBand(g: Graphics, p: Section, q: Section, a: number, b: number, color: number, alpha = 1) {
  const verts = [point(p, a), point(q, a), point(q, b), point(p, b)];
  if (p.apron || q.apron) {
    // Only the visual end of a gateway extends onto the static skirt.
    // Overlap mesh edges by a fraction of a curb to seal subpixel cracks.
    g.poly(drapeUnclipped(verts)).fill({ color, alpha });
  } else drawWorldPoly(g, verts, color, alpha);
}

function drawRun(g: Graphics, street: Street, base: boolean) {
  const { road, sections: path, start, end, breaks } = street;
  const h = road.width / 2,
    length = path.at(-1)!.u;
  const highway = road.roadClass === 'highway',
    arterial = road.roadClass === 'arterial',
    rural = road.roadClass === 'rural';
  const { white, curb, gutter } = pavement;
  const band = (from: number, to: number, a: number, b: number, color: number, alpha = 1) => {
    for (let i = 1; i < path.length; i++) {
      const x = path[i - 1],
        y = path[i];
      if (y.u <= from) continue;
      if (x.u >= to) break;
      const p = from > x.u ? between(x, y, from) : x,
        q = to < y.u ? between(x, y, to) : y;
      if (q.u - p.u > 0.0001) ribbonBand(g, p, q, a, b, color, alpha);
    }
  };
  if (road.surface === 'gravel' || road.surface === 'dirt') {
    if (base) band(0,length,-h-road.shoulder,h+road.shoulder,0x998568);
    else for (const sign of [-1,1]) band(start.cut,length-end.cut,
      sign*h*.31, sign*h*.57,0x614732,.19);
    return;
  }
  if (base || highway || rural) {
    for (const side of [-1, 1]) {
      let u = side > 0 ? start.right : start.left;
      const to = length - (side > 0 ? end.left : end.right);
      const shoulder = (a: number, b: number) => {
        if (b <= a) return;
        if (!base) return band(a, b, side * (h - 0.25), side * (h - 0.16), white, 0.9);
        band(a, b, side * (h - 0.025), side * (h + road.shoulder), rural ? 0x998568 : curb);
        band(a, b, side * (h - 0.03), side * (h + 0.08), gutter);
      };
      for (const {
        range: [a, b],
      } of breaks.filter((r) => r.side === side).sort((a, b) => a.range[0] - b.range[0])) {
        shoulder(u, Math.min(to, a));
        u = Math.max(u, b);
      }
      shoulder(u, to);
    }
    if (base) return;
  }
  const approach = (e: End, sign: number) => {
    if (!e.cut) return 0;
    if (length-start.cut-end.cut < 4) return e.cut;
    const at = (d: number) => (sign > 0 ? e.cut + d : length - e.cut - d);
    const stripe = (d: number, w: number, a: number, b: number, alpha: number) => {
      const x = at(d),
        y = at(d + w);
      band(Math.min(x, y), Math.max(x, y), a * sign, b * sign, white, alpha);
    };
    const zebra = zebraAt(street, e);
    if (zebra) {
      const count = Math.floor((2 * h - 0.32) / 0.4),
        step = (2 * h - 0.32) / count;
      for (let i = 0; i < count; i++) {
        const v = -h + 0.16 + step * (i + 0.5);
        stripe(stripeStart, stripeLength, v - 0.102, v + 0.102, 0.83);
      }
    }
    const stop = zebra ? 1.77 : 0.67;
    if (!highway) stripe(stop, 0.125, -h + 0.14, -0.105, 0.91);
    return e.cut + stop + 0.17;
  };
  const from = approach(start, 1),
    to = length - approach(end, -1);
  if (to <= from) return;
  const vertical = Math.abs(path[0].nx) > 0.5;
  const phase = vertical ? path[0].y : path[0].x;
  const dir = Math.sign(vertical ? -path[0].nx : path[0].ny);
  roadLines(road.roadClass, h, from, to, phase, dir, band);
  if (!highway && !rural && to - from > 7)
    for (const side of [-1, 1]) {
      const u = side > 0 ? to - 1.4 : from + 1.4;
      if (breaks.some((r) => r.side === side && r.range[0] < u + 0.45 && r.range[1] > u - 0.45)) continue;
      band(u - 0.43, u + 0.43, side * (h - 0.31), side * (h - 0.055), 0x282b30, 0.83);
      for (let j = -0.33; j < 0.4; j += 0.13)
        band(u + j, u + j + 0.047, side * (h - 0.29), side * (h - 0.06), 0xb4ac96, 0.73);
    }
  if (arterial || highway)
    for (const side of [-1, 1]) {
      if (!(side > 0 ? end.cut : start.cut) || to - from < 8) continue;
      const u = side > 0 ? to - 1.25 : from + 1.25;
      const v = h * (highway ? 0.31 : 0.29);
      const p = path.findIndex((s) => s.u > u);
      const origin = between(path[p - 1], path[p], u);
      const arrow = (x: number, y: number) =>
        point({ ...origin, x: origin.x + x * side * origin.ny, y: origin.y - x * side * origin.nx }, (v + y) * side);
      drawWorldPoly(
        g,
        [
          arrow(0.48, 0),
          arrow(-0.04, 0.29),
          arrow(-0.04, 0.086),
          arrow(-0.77, 0.086),
          arrow(-0.77, -0.086),
          arrow(-0.04, -0.086),
          arrow(-0.04, -0.29),
        ],
        white,
        0.86,
      );
    }
}

export function paintStreetSurface(g: Graphics, network: RoadNetwork) {
  const { streets, corners } = survey(network);
  // Paint every shoulder first. No segment's end cap can obscure a
  // neighbour, even if the graph's storage order changes.
  for (const s of streets) drawRun(g, s, true);
  for (const { road, sections: path } of streets) {
    const h = road.width / 2;
    for (let i = 1; i < path.length; i++) {
      const a = path[i - 1],
        b = path[i];
      ribbonBand(g, a, b, -h, h, road.surface === 'gravel' ? 0xaa9c86 :
        road.surface === 'dirt' ? 0xba9163 : pavement.asphalt);
    }
  }
  for (const { node, arms } of corners) returns(g, node, arms);
  for (const s of streets) drawRun(g, s, false);
}
