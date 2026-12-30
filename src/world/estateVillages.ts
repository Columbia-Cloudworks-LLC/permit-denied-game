import { hashSeed, Rng } from '../game/rng';
import type { Enclave, EstateSurvey } from './estateRegions';
import { curvePoints, polylineLength, samplePolyline, type RoadPoint } from './roads';

type Point = { x: number; y: number };
export interface Address extends Point {
  id: string;
  name: string;
  garden?: { w: number; d: number };
  roofAxis?: 'x' | 'y';
}
export type Village = ReturnType<typeof villagePlan>;
const flat = ({ x, y }: Point): RoadPoint => ({ x, y, elev: 0 });

/** Quadratic arcs with shared tangents at their joins. */
export function winding(points: Point[]) {
  const result = [flat(points[0])];
  for (let i = 1; i + 1 < points.length; i++) {
    const p = points[i],
      q = points[i + 1];
    const end = i === points.length - 2 ? q : { x: (p.x + q.x) / 2, y: (p.y + q.y) / 2 };
    result.push(...curvePoints(result.at(-1)!, flat(p), flat(end)).slice(1));
  }
  return result;
}

function homes(s: EstateSurvey) {
  if (s.land === 'keys' || s.land === 'mesa')
    return ['stepped-house', 'colonial', 'stepped-house', 'ranch', 'side-by-side-duplex'];
  if (s.land === 'pass' || s.land === 'hills')
    return ['porch-house', 'colonial', 'porch-house', 'ranch', 'side-by-side-duplex'];
  if (s.land === 'marsh' || s.land === 'river') return ['colonial', 'porch-house', 'porch-house', 'stepped-house'];
  return ['colonial', 'colonial', 'side-by-side-duplex', 'porch-house', 'stepped-house'];
}

type Street = { points: RoadPoint[]; width: number; local: boolean };
function cut(points: RoadPoint[], joins: number[]) {
  const at = [
    0,
    ...new Set(joins.filter((i) => i > 0 && i < points.length - 1).sort((a, b) => a - b)),
    points.length - 1,
  ];
  return at.slice(1).map((j, i) => points.slice(at[i], j + 1));
}

// The through street follows the spine of the ridge. The two residential
// streets follow different shelves. Keep straight landings at the barriers.
export function villagePlan(s: EstateSurvey, v: Enclave, index: number) {
  const { x, north, south, name } = v,
    run = south - north;
  const rng = new Rng(hashSeed(name));
  const last = index === s.villages.length - 1;
  const { land, hand } = s;
  const exposed = (index ? -1 : 1) * hand;
  const steep = s.summit || land === 'hills';
  const bank = s.coast || land === 'lakes' || land === 'river';
  const sweep = exposed * (land === 'prairie' ? 4 : steep ? 7 : 9) * rng.range(0.83, 1.18);
  const at = (dx: number, f: number) => ({ x: x + dx, y: north + f * run });
  const spine = winding([
    at(0, 0),
    { x, y: north + 10 },
    at(sweep, 0.34),
    at(sweep * (bank ? 0.74 : -0.84), 0.61),
    { x, y: south - 13 },
    at(0, 1),
  ]);
  const streets: Street[] = [];
  const ribbons = [spine];
  const joins: number[] = [];
  const bulbs: Point[] = [];
  const append = (points: RoadPoint[], local = true) => streets.push({ points, width: local ? 4.3 : 6, local });
  // Only one street can end at a lookout or a landing. The other remains
  // a way around the patrol at the bottom of the high street.
  const lookout = steep && (index === 0 || land === 'mesa');
  const landing = (land === 'marsh' || land === 'lakes' || land === 'keys') && index === 0;
  const terminus = lookout ? -exposed : landing ? exposed : 0;
  for (const side of [-1, 1]) {
    const outside = side === exposed;
    const end = side === terminus;
    const exit = last && side === Math.sign(s.offset);
    const inlet = bank && !outside;
    const startIndex = outside ? 0 : Math.round(spine.length * (inlet ? 0.25 : 0.18));
    const short = outside && !end && (run > 75 || land === 'cape');
    const finishIndex = short ? Math.round(spine.length * (steep ? 0.72 : 0.79)) : spine.length - 1;
    const start = spine[startIndex],
      finish = spine[finishIndex];
    if (!end) joins.push(startIndex);
    joins.push(finishIndex);
    const reach = (outside ? 47 : 38) + rng.range(-4, 4);
    const p = (dx: number, f: number) => at(side * dx, f);
    const tip = p(reach - (outside ? 10 : 6), 0.09);
    const begin = end
      ? [tip, p(reach + 5, 0.16)]
      : [start, { x: start.x + side * 17, y: start.y }, p(reach * 0.78, outside ? -0.075 : 0.11), p(reach, 0.23)];
    // A tidal crescent, a dogleg on a bluff or a long river meander.
    // Pull one shore in and leave a point of land on the opposite bank.
    const folds = () => {
      switch (land) {
        case 'keys':
        case 'marsh':
          return outside
            ? [p(reach + 7, 0.34), p(reach - 15, 0.55), p(reach + 2, 0.72)]
            : [p(reach + 7, 0.35), p(reach - 6, 0.62), p(reach + 3, 0.8)];
        case 'cape':
          return outside
            ? [p(reach - 11, 0.35), p(reach + 12, 0.54), p(reach, 0.74)]
            : [p(reach - 5, 0.46), p(reach + 12, 0.71), p(reach - 3, 0.91)];
        case 'lakes':
          return [p(reach - 9, 0.37), p(reach + 10, 0.49), p(reach + 3, 0.69), p(reach - 14, 0.81)];
        case 'pass':
        case 'hills':
          return outside
            ? [p(reach - 14, 0.36), p(reach + 9, 0.54), p(reach + 4, 0.69)]
            : [p(reach + 6, 0.38), p(reach - 12, 0.57), p(reach + 3, 0.78)];
        case 'mesa':
          return outside
            ? [p(reach + 4, 0.39), p(reach - 10, 0.61), p(reach - 3, 0.71)]
            : [p(reach - 5, 0.39), p(reach + 9, 0.59), p(reach + 4, 0.83)];
        case 'river':
          return [p(reach + 9, 0.39), p(reach - 7, 0.59), p(reach - 4, 0.8)];
        case 'prairie':
          return [p(reach + 4, 0.38), p(reach, 0.72)];
      }
    };
    const lane = winding([
      ...begin,
      ...folds(),
      p(reach * 0.69, (finish.y - north) / run),
      { x: finish.x + side * 13, y: finish.y },
      finish,
    ]);
    if (end) bulbs.push(tip);
    ribbons.push(lane);
    if (exit) {
      // Let traffic enter on a local road along the lower bank.
      const j = Math.round((lane.length - 1) * 0.59),
        fork = lane[j];
      cut(lane, [j]).forEach((part) => append(part));
      const edge = side > 0 ? s.width : 0;
      append(
        winding([
          fork,
          { x: fork.x + side * 13, y: fork.y + 4 },
          { x: edge - side * 15, y: south + 6 },
          { x: edge, y: south + 6 },
        ]),
      );
    } else append(lane);
  }
  cut(spine, joins).forEach((part) => append(part, false));
  const next = s.villages[index + 1];
  append(
    next
      ? winding([
          { x, y: south },
          { x, y: south + 16 },
          { x: next.x, y: next.north - 16 },
          { x: next.x, y: next.north },
        ])
      : winding([
          { x, y: south },
          { x, y: south + 18 },
          { x, y: s.depth },
        ]),
    false,
  );
  const { plots, court } = frontage(s, v, ribbons, streets, bulbs, rng);
  return { ...v, streets, ribbons, plots, court, bulbs, exposed };
}

// Test each parcel against the road samples before cutting its driveway.
// Whole houses and gardens stay clear of the next bend, including corners.
function frontage(s: EstateSurvey, v: Enclave, roads: RoadPoint[][], streets: Street[], bulbs: Point[], rng: Rng) {
  const { abs, max, hypot } = Math;
  const { x, north, south } = v;
  const plots: Address[] = [];
  type Plot = Point & { w: number; d: number };
  const taken: Plot[] = [];
  const free = ({ x: u, y, w, d }: Plot) => {
    // The uphill neck narrows into the checkpoint. Give homes farther
    // down the slope a little more room to project out over the bank.
    const rim = 52 + 4 * Math.min(1, max(0, (y - north - 16) / 34));
    if (u < w / 2 + 2 || u > s.width - w / 2 - 2 || abs(u - x) > rim || y < north - 4 || y > south + 5) return false;
    if (abs(u - x) < 25 && (y < north + 7 || y > south - 5)) return false;
    if (taken.some((p) => abs(p.x - u) < (p.w + w) * 0.5 + 0.62 && abs(p.y - y) < (p.d + d) * 0.5 + 0.62))
      return false;
    if (bulbs.some((p) => hypot(p.x - u, p.y - y) < 14.8)) return false;
    for (const st of streets) {
      const r = st.width * 0.5 + (st.local ? 0.72 : 0.91);
      for (const q of st.points) {
        const dx = abs(q.x - u) - w / 2,
          dy = abs(q.y - y) - d / 2;
        if (dx < r && dy < r && max(0, dx) ** 2 + max(0, dy) ** 2 < r * r) return false;
      }
    }
    return true;
  };
  const plotsOn = (points: RoadPoint[], side: number) => {
    const spots: (Point & { heading: number })[] = [];
    const length = polylineLength(points);
    for (let d = rng.range(6, 10); d < length - 6; d += 1.55) {
      const p = samplePolyline(points, d / length);
      for (const gap of [rng.range(10.7, 12.2), rng.range(12.9, 14.7), 15.6, 17.4]) {
        spots.push({
          x: p.x - side * gap * Math.sin(p.heading),
          y: p.y + side * gap * Math.cos(p.heading),
          heading: p.heading,
        });
      }
    }
    return spots;
  };
  // The left and right streets are both traced from the uphill end.
  const views = roads.slice(1).map((r, i) => plotsOn(r, i === 0 ? 1 : -1));
  const front = roads.slice(1).map((r, i) => plotsOn(r, i === 0 ? -1 : 1));
  const courts = views.flat().map((p) => ({ ...p, w: 14.3, d: 12.3 }));
  const target = north + (south - north) * rng.range(0.29, 0.74);
  const court = courts.sort((a, b) => abs(a.y - target) - abs(b.y - target)).find(free);
  if (!court) throw Error('Missing club frontage in ' + v.name);
  taken.push(court);
  const stock = homes(s);
  const shops = [
    s.summit || s.land === 'hills'
      ? { id: 'corner-taproom', label: 'Club' }
      : { id: 'bakery-walkup', label: 'Patisserie' },
    { id: 'corner-shop', label: 'Market' },
  ];
  const large = south - north > 80;
  const quota = large ? 30 : south - north > 70 ? 23 : 17;
  const candidates = [plotsOn(roads[0], 1), plotsOn(roads[0], -1), ...views, ...front];
  const previous: string[] = [];
  // Start on the main street and space the next row from the outside of
  // each bend. A second pass infills small gaps with more compact homes.
  for (let pass = 0; pass < 2; pass++) {
    for (const [j, line] of candidates.entries()) {
      if (j % 2 === 0) line.reverse();
      for (const p of line) {
        if (plots.length >= quota) break;
        const pad = { ...p, w: pass ? 12.3 : 14.4, d: pass ? 11.3 : 13.4 };
        if (!free(pad)) continue;
        const store = !previous[j] && shops[j];
        const id = store ? store.id : rng.pick(stock.filter((k) => k !== previous[j]));
        const label = store ? store.label : 'House';
        previous[j] = id;
        // The destructible house grid has two ridge directions. Run the
        // gables parallel to the nearest street axis as it rounds a bend.
        const roofAxis = Math.abs(Math.sin(p.heading)) > Math.SQRT1_2 ? 'y' : 'x';
        plots.push({ x: p.x, y: p.y, id, name: v.name + ' ' + label, garden: { w: pad.w, d: pad.d }, roofAxis });
        taken.push(pad);
      }
    }
  }
  return { plots, court: { x: court.x, y: court.y } };
}
