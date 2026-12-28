import { Rng } from '../game/rng';
import { openDoor, type Entrance, type footpaths, type Stop, type Walk } from '../world/footpaths';
import type { Town } from '../world/town';
import type { Walker } from './pedestrians';

type Paths = ReturnType<typeof footpaths>;
type Point = { x: number; y: number };
export interface MeetingPlace extends Point {
  name: string;
  entrance?: Entrance;
}

export interface WalkingGroup {
  members: Walker[];
  place?: MeetingPlace;
  leaving: boolean;
  time: number;
  stopFor: number;
  pace: number;
}

export interface Companion {
  group: WalkingGroup;
  route: Walk[];
  index: number;
  side: number;
  lag: number;
  distance: number;
  speed: number;
  resting: boolean;
}

const distance = (a: Point, b: Point) => Math.hypot(a.x - b.x, a.y - b.y);

// Follow the public network backwards from the meeting point. Each party
// shares a route, with a private final leg so friends can spread out.
function approach(curb: Stop, length: number, rng: Rng, reverse: boolean) {
  const route: Walk[] = [];
  const seen = new Set([curb]);
  let at = curb,
    travelled = 0;
  for (let i = 0; i < 18; i++) {
    const next = at.links.filter(
      (w) => !seen.has(w.to) && (w.kind === 'sidewalk' || (i > 0 && w.kind === 'crossing')),
    );
    if (!next.length) break;
    const prev = route[0];
    const edge = prev
      ? next
          .map((w) => ({ w, score: rng.next() - 0.55 * (w.dx * prev.dx + w.dy * prev.dy) }))
          .sort((a, b) => b.score - a.score)[0].w
      : next[reverse ? next.length - 1 : 0];
    seen.add(edge.to);
    at = edge.to;
    route.unshift(edge.back);
    travelled += edge.length;
    if (travelled >= length && edge.kind === 'sidewalk' && edge.length >= 1.12) break;
  }
  // Neither a starting formation nor a turnaround may be in a traffic lane.
  while (route.length && (route[0].kind !== 'sidewalk' || route[0].length < 1.12)) route.shift();
  return route;
}

function destinations(town: Town, paths: Paths, rng: Rng) {
  const sites: (MeetingPlace & { score: number; nearby: number })[] = [];
  const add = (name: string, x: number, y: number, weight: number, entrance?: Entrance) => {
    const d = Math.hypot(x - town.spawnX, y - town.spawnY);
    if (d < 10) return;
    sites.push({ name, x, y, entrance, nearby: Math.abs(d - 21) - weight * 2, score: rng.next() * 3 + weight });
  };
  const seen = new Set<number>();
  for (const door of paths.doors) {
    const entry = door.door!,
      b = entry.building;
    if (seen.has(b.id) || !openDoor(entry) || b.commandHq) continue;
    const landmark = b.cityLandmark || b.campaignLandmark;
    if (!landmark && b.kind !== 'shop') continue;
    seen.add(b.id);
    const publicPlace = /taproom|grocery|library|cinema|theat|diner|market|cafe|stadium|bowling|museum|plaza/.test(
      b.archetypeId,
    );
    add(b.archetypeId, door.from.x, door.from.y, landmark ? 4 : publicPlace ? 2 : 1, entry);
  }
  for (const f of town.cityDecor?.fountains ?? []) add('fountain', (f.x0 + f.x1) / 2, Math.max(f.y0, f.y1), 4);
  sites.sort((a, b) => b.score - a.score);
  // Keep one accessible local gathering in the first few blocks.
  if (sites.length) {
    const close = sites.reduce((a, b) => (a.nearby < b.nearby ? a : b));
    if (close.nearby < 14) sites.unshift(...sites.splice(sites.indexOf(close), 1));
  }
  // Cover more than one kind of destination before repeating the same business.
  const types = new Set<string>();
  const distinct: typeof sites = [],
    repeated: typeof sites = [];
  for (const site of sites) {
    (types.has(site.name) ? repeated : distinct).push(site);
    types.add(site.name);
  }
  return [...distinct, ...repeated];
}

// Reserve a different patch of open ground for each visitor. The centre
// aisle belongs to people actually using the door. Cluster the spots by
// curb so a party can share the entire walk up to its last few steps.
function forecourt(site: MeetingPlace, paths: Paths, rng: Rng) {
  const byCurb = new Map<Stop, Walk[]>();
  const accepted: Stop[] = [];
  for (const row of [1.02, 1.94, 2.86])
    for (const column of [-1, 1, -2, 2, -3, 3]) {
      const x = site.x + column * 0.91 + rng.range(-0.13, 0.13);
      const y = site.y + row + rng.range(-0.18, 0.18);
      const exits = paths.approaches(x, y);
      if (exits.length < 2 || accepted.some((other) => distance(other, { x, y }) < 0.76)) continue;
      const spot = exits[0].from;
      accepted.push(spot);
      for (const exit of exits) {
        const list = byCurb.get(exit.to) ?? [];
        list.push(exit.back);
        byCurb.set(exit.to, list);
      }
    }
  return [...byCurb.values()].sort((a, b) => b.length - a.length || a[0].length - b[0].length);
}

export function formGroups(town: Town, paths: Paths, people: Walker[]) {
  const rng = new Rng(town.seed ^ 0x152aaa3);
  const pool = people.filter((p) => p.path.kind === 'sidewalk');
  let budget = Math.min(Math.floor(people.length * 0.4), pool.length - 2);
  const groups: WalkingGroup[] = [],
    sites: MeetingPlace[] = [];
  const starts = new Set<Stop>();
  function create(route: Walk[], spots: Walk[], size: number, place?: MeetingPlace, visiting = false) {
    const group: WalkingGroup = {
      members: [],
      place,
      leaving: false,
      time: 0,
      stopFor: place ? rng.range(10, 18) + (visiting ? 10 : 0) : rng.range(1, 3),
      pace: rng.range(0.87, 1.06),
    };
    for (let i = 0; i < size; i++) {
      const p = pool.pop()!;
      group.members.push(p);
      const path = spots[i] ? [...route, spots[i]] : route;
      const index = visiting ? path.length - 1 : 0;
      const lag = size > 4 ? Math.floor(i / 2) * 0.53 + (i % 2) * 0.06 : Math.floor(i / 2) * 0.82 + (i % 2) * 0.13;
      p.path = path[index];
      p.along = visiting ? p.path.length : (size > 4 ? 1.7 : 1.04) - lag;
      p.companion = {
        group,
        route: path,
        index,
        side: i % 2 ? -0.27 : 0.27,
        lag,
        distance: p.along,
        speed: 1,
        resting: visiting,
      };
      p.pace = group.pace * rng.range(0.965, 1.035);
      p.pause = 0;
    }
    starts.add(route[0].from);
    groups.push(group);
    budget -= size;
  }
  for (const site of destinations(town, paths, rng)) {
    if (budget < 2) break;
    if (sites.some((s) => distance(site, s) < 15)) continue;
    const entrances = forecourt(site, paths, rng);
    const taken = new Set<Stop>();
    let parties = 0;
    for (const list of entrances) {
      if (parties >= 3 || budget < 2) break;
      const available = list.filter((w) => !taken.has(w.to)).sort((a, b) => a.length - b.length);
      if (available.length < 2) continue;
      const route = approach(list[0].from, parties === 1 ? 5 : 9 + rng.range(0, 4), rng, parties % 2 === 1);
      if (!route.length || starts.has(route[0].from)) continue;
      // A tour can approach a landmark or public venue in four rows.
      // Keep short starting pavements and small shops to ordinary parties.
      const b = site.entrance?.building;
      const tour =
        parties === 1 &&
        route[0].length >= 1.75 &&
        (!b ||
          b.cityLandmark ||
          b.campaignLandmark ||
          /library|museum|stadium|cinema|theat|plaza|office/.test(site.name));
      const n = Math.min(parties === 0 ? 3 : tour ? 8 : 4, available.length, budget);
      const slots = available.slice(0, n);
      for (const w of slots) taken.add(w.to);
      create(route, slots, n, site, parties === 0);
      parties++;
    }
    if (parties) sites.push(site);
  }
  // Small towns without a usable public forecourt still have companions
  // strolling together. They turn round on a sidewalk, never on a zebra.
  for (let i = 0; i < 60 && budget >= 2 && paths.sidewalks.length; i++) {
    const route = approach(rng.pick(paths.sidewalks).to, 12, rng, rng.chance(0.5));
    if (route.length < 3 || starts.has(route[0].from)) continue;
    create(route, [], Math.min(budget, rng.int(2, 4)));
  }
  return groups;
}

export function advanceCompanion(p: Walker) {
  const c = p.companion!;
  c.index += c.group.leaving ? -1 : 1;
  const step = c.route[c.index];
  if (!step) {
    c.resting = true;
    c.group.time = 0;
    p.blocked = false;
    return;
  }
  p.path = c.group.leaving ? step.back : step;
  p.along = p.wait = p.dash = 0;
  p.blocked = false;
  if (p.path.kind === 'crossing') p.pause = 0.28 + c.lag * 0.14;
}

export function release(group: WalkingGroup) {
  for (const p of group.members) {
    p.companion = undefined;
    p.follow = 1;
    p.pause = 0;
  }
  group.members.length = 0;
}

// Give each fleeing walker a consistent left/right preference. Never take
// a shortcut off the footpath, even if the shortest way out is crowded.
export function escapeScore(p: Walker, exit: Walk, x: number, y: number) {
  const u = p.x - x,
    v = p.y - y;
  const away = u * exit.dx + v * exit.dy;
  const lateral = v * exit.dx - u * exit.dy;
  return away + (p.splay ?? 0) * lateral;
}

// Depart directly from the occupied spot. Reserve different escape paths
// where possible, while preferring exits away from the impact.
export function evacuate(p: Walker, x: number, y: number, used: Set<Stop>) {
  const w = p.path;
  if (!w.to.gathering || !p.companion?.resting) return;
  const length = Math.max(0.1, Math.hypot(p.x - x, p.y - y));
  let best = w.back,
    score = -Infinity;
  for (const exit of w.to.links) {
    const away = escapeScore(p, exit, x, y) / length;
    const value = away - (used.has(exit.to) ? 0.95 : 0) - exit.length * 0.048;
    if (value > score) {
      best = exit;
      score = value;
    }
  }
  used.add(best.to);
  p.path = best;
  p.along = 0;
}

export function coordinate(group: WalkingGroup, dt: number) {
  let allHere = true,
    tail = Infinity;
  for (const p of group.members) {
    const c = p.companion!;
    if (!c.resting) {
      allHere = false;
      tail = Math.min(tail, c.distance + c.lag);
    }
  }
  group.time += dt;
  if (!allHere) {
    // Slow down on the far pavement for a companion who missed a light.
    // A leader in the road always finishes crossing at their normal pace.
    for (const p of group.members) {
      const c = p.companion!;
      const ahead = c.distance + c.lag - tail;
      c.speed = Math.min(1.14, Math.max(0, 1.08 - 0.52 * ahead));
    }
    if (group.time > 50) release(group);
    return;
  }
  if (group.time < group.stopFor) return;
  group.leaving = !group.leaving;
  group.time = 0;
  group.stopFor = group.leaving ? 1.5 : group.place ? 12 : 2;
  for (const p of group.members) {
    const c = p.companion!;
    c.resting = false;
    c.index = group.leaving ? c.route.length - 1 : 0;
    c.distance = p.path.length - p.along;
    c.speed = 1;
    p.path = group.leaving ? c.route[c.index].back : c.route[c.index];
    p.along = c.distance;
    p.pause = c.lag;
  }
}
