import { edgeDistance, terrainEdge } from './terrainIndex';
import { forBox, terrace, weldPads } from "./terracing";
import { clamp } from "../game/math";
import { Grade, seatOnTerrain, createRelief, heightAt, updateBounds, type Relief } from "./elevation";
import { maxGrade, polylineLength, projectPointToPolyline, type RoadSegment } from "./roads";
import { surfaceAt } from "./terrain";
import type { Town } from "./town";

type Profile = (x: number, y: number) => number;
export const smooth = (v: number) => {
  const t = clamp(v, 0, 1);
  return t * t * (3 - 2 * t);
};

/** Fit the public alignment to an authored vertical profile. Shared control points on the
 * same profile keep T-junctions and split segments at matching elevations. */
function ribbons(f: Relief, segments: RoadSegment[], profile: Profile, caps?: Float32Array) {
  const weights = new Float32Array(f.height.length);
  // Accumulate the distance to this road only where an edge can reach.
  // Preserve double precision until the final terrain write. Adjacent
  // edges share vertices, so apply the closest one once in survey order.
  const nearest = new Float64Array(f.height.length).fill(Infinity);
  for (const s of segments) {
    if (s.layer) continue;
    const half = s.width / 2 + s.shoulder + .65;
    // Each terrain triangle has two perpendicular unit edges. Bounding
    // both by grade / sqrt(2) also bounds travel in any oblique direction.
    // Include every vertex of every triangle touched by the alignment.
    const step = maxGrade(s.roadClass) * Math.SQRT1_2 - .0001;
    const apron = s.roadClass === "driveway" ? 2 : 4.5;
    const reach = half + apron;
    for (let j = 1; j < s.points.length; j++) {
      const a = s.points[j - 1]!, b = s.points[j]!;
      const edge = terrainEdge(a, b);
      forBox(f, Math.min(a.x, b.x) - reach, Math.min(a.y, b.y) - reach,
        Math.max(a.x, b.x) + reach, Math.max(a.y, b.y) + reach, (i, x, y) => {
          nearest[i] = Math.min(nearest[i], edgeDistance(edge, x, y));
        });
    }
    const xs = s.points.map(p => p.x), ys = s.points.map(p => p.y);
    forBox(f, Math.min(...xs) - reach, Math.min(...ys) - reach, Math.max(...xs) + reach, Math.max(...ys) + reach,
      (i, x, y) => {
        const distance = nearest[i];
        nearest[i] = Infinity;
        if (caps && distance <= Math.max(half, Math.SQRT2)) caps[i] = Math.min(caps[i], step);
        if (distance >= reach || f.grade[i] === Grade.Water) return;
        // An apron weight within one float ULP of 1 can round up before the next
        // segment reaches the same vertex. The lock must still be recorded.
        if (distance <= half) f.grade[i] = Grade.Road;
        const w = smooth((reach - distance) / apron);
        if (w <= weights[i]) return;
        f.height[i] = f.natural[i] + w * (profile(x, y) - f.natural[i]);
        weights[i] = w;
      });
  }
}

/** A frontage can be only a few units deep. Reserve the first two units
 * for the public lane and fit the pad to the run left beyond its lip. */
function drivewayEntries(town: Town, profile: Profile) {
  const entries = [];
  for (const s of town.network.segments) {
    if (s.layer || s.roadClass !== "driveway") continue;
    const a = s.points[0], b = s.points.at(-1)!;
    const length = Math.hypot(a.x - b.x, a.y - b.y);
    if (length <= 2) continue;
    for (const building of town.buildings) {
      const distance = (p: typeof a) => Math.hypot(
        Math.max(0, building.x - p.x, p.x - building.x - building.w * building.cellSize),
        Math.max(0, building.y - p.y, p.y - building.y - building.d * building.cellSize));
      const [street, entry] = distance(a) > distance(b) ? [a, b] : [b, a];
      const gap = distance(entry);
      if (gap > 1.3) continue;
      const lip = profile(street.x + (entry.x - street.x) * 2 / length, street.y + (entry.y - street.y) * 2 / length);
      entries.push({ s, street, building, length, lip, run: Math.max(.5, length + gap - 2.6) });
      break;
    }
  }
  return entries;
}

type Entries = ReturnType<typeof drivewayEntries>;

function platforms(town: Town, f: Relief, profile: Profile, entries: Entries) {
  for (const b of town.buildings) {
    const x0 = Math.floor(b.x), x1 = Math.ceil(b.x + b.w * b.cellSize);
    const y0 = Math.floor(b.y), y1 = Math.ceil(b.y + b.d * b.cellSize);
    const cx = (x0 + x1) / 2, cy = (y0 + y1) / 2;
    const street = profile(cx, cy);
    const bench = f.dry && b.campaignLandmark ? 1.32 : 0;
    let datum = street + bench + clamp((heightAt(f, cx, cy) - street) * .54, -.45, .88);
    for (const drive of entries) if (drive.building === b) {
      const rise = drive.run * .26;
      datum = clamp(datum, drive.lip - rise, drive.lip + rise);
    }
    b.elev = Math.fround(datum);
    forBox(f, x0 - 3, y0 - 3, x1 + 3, y1 + 3, (i, x, y) => {
      const dist = Math.hypot(Math.max(x0 - x, 0, x - x1), Math.max(y0 - y, 0, y - y1));
      if (f.grade[i] === Grade.Water) return;
      if (!dist) {
        f.grade[i] = Grade.Pad;
        f.height[i] = b.elev;
      } else if (f.grade[i] === Grade.Natural) {
        f.height[i] += (b.elev - f.height[i]) * smooth(1 - dist / (bench ? 2.2 : 3.1));
      }
    });
  }
}

/** Join the entry lip to the road shoulder, leaving each through lane on its profile. */
function approaches(f: Relief, profile: Profile, entries: Entries) {
  for (const {s, street, building, length, run} of entries) {
    const a = s.points[0], b = s.points.at(-1)!;
    const reach = s.width * .5 + 1;
    forBox(f, Math.min(a.x,b.x)-reach, Math.min(a.y,b.y)-reach,
      Math.max(a.x,b.x)+reach, Math.max(a.y,b.y)+reach, (i, x, y) => {
        if (f.grade[i] === Grade.Pad || f.grade[i] === Grade.Water) return;
        const hit = projectPointToPolyline(s.points, x, y);
        const along = (street === a ? hit.t : 1 - hit.t) * length;
        if (hit.dist >= reach || along <= 2) return;
        const mix = smooth((along - 2) / run);
        const z = profile(x,y) * (1 - mix) + building.elev * mix;
        f.height[i] += (z - f.height[i]) * smooth(reach - hit.dist);
      });
  }
}

/** Round an unpaved service track twice. Grade by chainage, keeping the existing
 * public road and summit endpoints. No traffic lanes are added to this track. */
function track(f: Relief, survey: readonly [number, number][]) {
  let line = survey.map(([x,y]) => ({ x,y,elev:0 }));
  for (let pass=0;pass<2;pass++) {
    const next = [line[0]];
    for (let j=1;j<line.length;j++) {
      const a=line[j-1], b=line[j];
      for (const t of [.25,.75]) next.push({x:a.x+(b.x-a.x)*t,y:a.y+(b.y-a.y)*t,elev:0});
    }
    next.push(line.at(-1)!);
    line = next;
  }
  const start = line[0], end = line.at(-1)!, length = polylineLength(line);
  const from = heightAt(f,start.x,start.y), to = heightAt(f,end.x,end.y);
  const xs = line.map(p => p.x), ys = line.map(p => p.y);
  forBox(f,Math.min(...xs)-4,Math.min(...ys)-4,Math.max(...xs)+4,Math.max(...ys)+4,(i,x,y) => {
    if (f.grade[i]) return;
    const hit = projectPointToPolyline(line,x,y);
    if (hit.dist > 4) return;
    const u = clamp((length * hit.t - 3) / (length-4),0,1);
    const h = from + (to-from) * (.72*u + .28*smooth(u));
    f.height[i] += (h - f.height[i]) * smooth((4-hit.dist)/2);
    if (hit.dist < 2) f.grade[i] = Grade.Trail;
  });
  f.trail = line;
}

/** The view ray rises 22/14 units per diagonal cell. Taper the backs of ridges
 * toward that limit. Keep steep, camera-facing scarps and all engineering intact. */
function shapeBackslopes(f: Relief) {
  const step = f.cols + 1;
  const flexible = (i: number) => f.grade[i] === Grade.Natural || f.grade[i] === Grade.Trail;
  for (let i = f.height.length - 1; i >= step; i--) {
    // Cut the ridge ahead of a track instead of lifting the track into the ridge.
    if (i % f.cols && f.grade[i - step] === Grade.Natural) f.height[i - step] = Math.max(f.height[i - step], f.height[i] - 1.19);
  }
  for (let i = step; i < f.height.length; i++) {
    if (i % f.cols && flexible(i)) f.height[i] = Math.min(f.height[i], f.height[i - step] + 1.19);
  }
}

/** Runs once, after subdivision and residential dressing. No second placement pass. */
export function gradeTown(town: Town, natural: Profile, profile: Profile, dry = false, trail?: readonly [number, number][], steepBlocks = false) {
  const grid = town.surface!;
  const f = createRelief(grid.ox, grid.oy, grid.cols, grid.rows, natural, dry, !!town.network.survey);
  ribbons(f, town.network.segments, profile);
  const entries = drivewayEntries(town, profile);
  platforms(town, f, profile, entries);
  if (!town.authoredRelief) approaches(f, profile, entries);
  forBox(f, f.ox, f.oy, f.ox + f.cols - 1, f.oy + f.rows - 1, (i, x, y) => {
    if (surfaceAt(grid, x - .5, y - .5) === "water" || surfaceAt(grid, x + .5, y - .5) === "water" ||
        surfaceAt(grid, x - .5, y + .5) === "water" || surfaceAt(grid, x + .5, y + .5) === "water") {
      f.height[i] = 0;
      f.grade[i] = Grade.Water;
    }
  });
  if (town.authoredRelief) {
    const keys = steepBlocks ? Int32Array.from(f.height, (_, i) => i) : undefined;
    weldPads(town, f, keys);
    approaches(f, profile, entries);
    if (keys) terrace(town, f, keys);
  }
  if (trail?.length) track(f, trail);
  shapeBackslopes(f);
  for (const p of f.trail ?? []) p.elev = heightAt(f, p.x, p.y);
  return publish(town, f);
}

/** Keep the original bed. Fit on the same surveyed vertices, protecting
 * shore pins and resolving adjacent pads as one connected foundation. */
export function gradeSurvey(town: Town, f: Relief) {
  const bed = { ...f, height: f.natural };
  const profile = (x: number, y: number) => Math.max(0, heightAt(bed, x, y));
  const caps = new Float32Array(f.height.length).fill(.52);
  ribbons(f, town.network.segments, profile, caps);
  const entries = drivewayEntries(town, profile);
  platforms(town, f, profile, entries);
  const keys = Int32Array.from(f.height, (_, i) => i);
  weldPads(town, f, keys);
  approaches(f, profile, entries);
  for (let i = 0; i < f.height.length; i++) f.height[i] = Math.max(0, f.height[i]);
  terrace(town, f, keys, caps);
  return publish(town, f);
}

function publish(town: Town, f: Relief) {
  updateBounds(f);
  town.terrain = town.network.grade = f;
  for (const s of town.network.segments) if (!s.layer) {
    for (const p of s.points) p.elev = heightAt(f, p.x, p.y);
  }
  const groundNodes = town.network.hasDecks
    ? new Set(town.network.segments.filter(s => !s.layer).flatMap(s => [s.startId, s.endId])) : undefined;
  for (const n of town.network.nodes) if (!groundNodes || groundNodes.has(n.id)) n.elev = heightAt(f, n.x, n.y);
  for (const p of town.props) p.elev = heightAt(f, p.x + p.w / 2, p.y + p.d / 2);
  for (const v of town.vehicles) if (!v.layer) seatOnTerrain(f, v);
  return f;
}
