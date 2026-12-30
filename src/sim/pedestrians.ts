import { Encounter } from './encounters';
import { MassCrowd } from './massCrowd';
import { LegendRun } from './legends';
import { Rng } from '../game/rng';
import type { WorldEvent } from '../structure/types';
import type { obstacles, TrafficConfig } from '../vehicle/traffic';
import { footpaths, openDoor, type Walk } from '../world/footpaths';
import { heightAt } from '../world/elevation';
import type { Town } from '../world/town';
import { SpatialHash } from './spatial';
import {
  advanceCompanion,
  coordinate,
  evacuate,
  escapeScore,
  formGroups,
  release,
  type Companion,
  type WalkingGroup,
} from './pedestrianGroups';

type Traffic = ReturnType<typeof obstacles>;
export interface Walker {
  companion?: Companion;
  splay?: number;
  id: number;
  outfit: number;
  pace: number;
  path: Walk;
  along: number;
  x: number;
  y: number;
  z: number;
  stride: number;
  inside: number;
  pause: number;
  wait: number;
  panic: number;
  alarmX: number;
  alarmY: number;
  dash: number;
  blocked: boolean;
  retreating: boolean;
  glance: number;
  offsetX: number;
  offsetY: number;
  follow: number;
}

// A pedestrian keeps a single continuous position. Turning around must preserve
// it, including when the passer is halfway across a street.
function turn(p: Walker) {
  if (p.path.kind === 'crossing') p.retreating = !p.retreating;
  p.along = p.path.length - p.along;
  p.path = p.path.back;
  p.pause = p.wait = 0;
  p.blocked = false;
}

function place(p: Walker, town: Town, travel = 0) {
  const path = p.path;
  // Keep right, blending through corners. Funnel to a single file at the stoop.
  const side =
    path.kind === 'entry' || path.kind === 'gathering'
      ? 0
      : p.panic && p.splay != null
        ? ((p.id % 3) - 1) * 0.27
        : (p.companion?.side ?? 0.185);
  const blend = Math.min(1, travel * 5);
  p.offsetX += (-path.dy * side - p.offsetX) * blend;
  p.offsetY += (path.dx * side - p.offsetY) * blend;
  p.x = path.from.x + path.dx * p.along + p.offsetX;
  p.y = path.from.y + path.dy * p.along + p.offsetY;
  const z = town.network.grade ? heightAt(town.network.grade, p.x, p.y) : 0;
  const insideStep = path.from.door ? p.along : path.to.door ? path.length - p.along : 1;
  p.z = z + ((path.door?.building.elev ?? z) - z) * Math.max(0, 1 - insideStep / 0.46);
}

function alarm(p: Walker, x: number, y: number, duration: number) {
  if (p.inside > 0 || p.panic > duration * 0.85) return false;
  p.panic = duration;
  p.alarmX = x;
  p.alarmY = y;
  p.pause = 0;
  p.blocked = false;
  const { kind, length } = p.path;
  if (
    kind === 'gathering'
      ? p.path.to.gathering
      : kind === 'crossing'
        ? p.along < length / 2
        : !p.path.from.door && escapeScore(p, p.path, x, y) < 0
  )
    turn(p);
  return true;
}

// Look ahead in each vehicle's own frame. Intersect the two time intervals
// in which the walker is inside its expanded length and width. No steering,
// traffic reservations or contact impulses are written back to the driver.
function seesTraffic(p: Walker, traffic: Traffic) {
  const { dx, dy, kind, length } = p.path;
  const crossing = kind === 'crossing';
  const speed = p.pace * (p.dash ? 3.8 : p.panic ? 2.92 : crossing ? 1.32 : 1);
  const horizon = crossing ? Math.min(4.5, (length - p.along) / speed) : 1.1;
  let hit = false;
  for (const v of traffic.all) {
    if (v.prop || v.deck || (v.dozer && v !== traffic.dozer)) continue;
    // Someone already fleeing the blade must not stop to yield to it.
    if (v.dozer && p.panic && !crossing) continue;
    const x = v.x - p.x,
      y = v.y - p.y;
    const range = (v.speed + speed) * horizon + v.hl + 1.6;
    if (Math.abs(x) > range || Math.abs(y) > range) continue;
    const c = Math.cos(v.heading),
      s = Math.sin(v.heading);
    const vx = dx * speed - v.vx,
      vy = dy * speed - v.vy;
    const f = x * c + y * s,
      g = y * c - x * s;
    const u = vx * c + vy * s,
      w = vy * c - vx * s;
    const a = v.hl + (crossing ? 0.74 : 0.3),
      b = v.hw + 0.28;
    let start = 0,
      end = horizon;
    if (Math.abs(u) < 0.001) {
      if (Math.abs(f) > a) continue;
    } else {
      start = Math.max(start, (f - Math.sign(u) * a) / u);
      end = Math.min(end, (f + Math.sign(u) * a) / u);
    }
    if (start > end) continue;
    if (Math.abs(w) < 0.001) {
      if (Math.abs(g) > b) continue;
    } else {
      start = Math.max(start, (g - Math.sign(w) * b) / w);
      end = Math.min(end, (g + Math.sign(w) * b) / w);
    }
    if (start > end) continue;
    // A walker already committed to the road clears it, never freezes in a lane.
    if (crossing && p.along > 0.05) {
      if (p.dash <= 0 && p.along < length * 0.42 && start < 0.92) turn(p);
      p.dash = 1.35;
      return false;
    }
    if (!crossing && v.speed > 1 && start < 0.82) {
      alarm(p, v.x, v.y, 1.7);
      p.dash = 0.75;
      return false;
    }
    hit = true;
  }
  return hit;
}

/** Separate seeded stream from traffic, debris and payouts. Only ordinary people
 * belong here. No calendar events or regional wildlife in the commuter pool. */
export class Pedestrians {
  encounter?: Encounter;
  readonly crowd?: MassCrowd;
  readonly legend?: LegendRun;
  readonly sidewalks: readonly Walk[];
  readonly people: Walker[] = [];
  readonly groups: WalkingGroup[] = [];
  readonly stats = {
    trips: 0,
    exits: 0,
    crossings: 0,
    yields: 0,
    alarms: 0,
    detours: 0,
    gatherings: 0,
    scatters: 0,
  };
  private readonly rng: Rng;
  private readonly neighbors = new SpatialHash<Walker>(1.5);
  private readonly near: Walker[] = [];
  private tick = 0;

  constructor(town: Town, config: TrafficConfig, mapSeed?: number) {
    const rng = (this.rng = new Rng(town.seed ^ 0x59b134d));
    const paths = footpaths(town);
    this.sidewalks = paths.sidewalks;
    if (!config.civilians) return;
    if (config.legends) this.legend = LegendRun.create(town, paths, config, mapSeed);
    if (!this.legend) this.encounter = Encounter.create(town, paths, mapSeed);
    if (!this.encounter && !config.legends) this.legend = LegendRun.create(town, paths, config, mapSeed);
    this.crowd = MassCrowd.create(town, paths, config, this.encounter, this.legend);
    const { sidewalks, doors, crossings, priority } = paths;
    const routes = sidewalks.filter(
      (e) => e.length > 0.65 && e.to.links.length > 1 && e.from.links.length > 1,
    );
    if (!routes.length) return;
    const count = Math.min(420, Math.ceil(routes.length / 2.5), config.civilians * (config.city ? 12 : 5));
    // Spread start positions over the whole network. Include some trips in
    // progress and some people still inside. No camera-dependent spawning.
    const occupied = new Set<Walk>();
    const arrivals = priority.filter((e) => e.from.links.length > 1 && e.to.links.length > 1);
    for (let i = 0; i < count; i++) {
      let leg: Walk | undefined;
      for (let attempt = 0; attempt < 10; attempt++) {
        const options =
          !config.city && i < Math.min(6, count / 6) && arrivals.length && attempt < 6
            ? arrivals
            : !attempt && i % 5 === 0 && doors.length
              ? doors
              : !attempt && i % 5 === 1 && crossings.length
                ? crossings
                : routes;
        const pick = rng.pick(options);
        if (occupied.has(pick)) continue;
        occupied.add(pick);
        leg = pick;
        break;
      }
      if (!leg) continue;
      const path = leg.door || rng.chance(0.5) ? leg : leg.back;
      const cross = path.kind === 'crossing';
      const person: Walker = {
        id: i,
        path,
        pace: rng.range(0.72, 1.12),
        stride: rng.next(),
        outfit: rng.int(0, 0xffffff),
        x: 0,
        y: 0,
        z: 0,
        along: cross || path.door ? 0 : rng.range(0.08, 0.92) * path.length,
        inside: path.door ? rng.range(0.1, 6) : 0,
        pause: cross ? rng.range(0.1, 1.65) : 0,
        wait: 0,
        panic: 0,
        alarmX: 0,
        alarmY: 0,
        dash: 0,
        blocked: false,
        retreating: false,
        glance: 0,
        offsetX: 0,
        offsetY: 0,
        follow: 1,
      };
      place(person, town);
      this.people.push(person);
    }
    this.groups = formGroups(town, paths, this.people);
    for (const p of this.people) if (p.companion) place(p, town, 1);
    // Large maps can put every party blocks away. Reassign a few solo walkers
    // before the first frame, without changing the budget or displacing a tour.
    const nearStart = (x: number, y: number) => (x - town.spawnX) ** 2 + (y - town.spawnY) ** 2;
    let missing = Math.min(4, Math.floor(count / 5));
    for (const p of this.people) if (!p.inside && nearStart(p.x, p.y) < 21 ** 2) missing--;
    if (missing > 0) {
      const local = arrivals.filter((w) => !occupied.has(w) && nearStart(w.from.x, w.from.y) > 6 ** 2);
      for (const p of this.people) {
        if (!missing || !local.length) break;
        if (p.companion || p.path.kind !== 'sidewalk' || nearStart(p.x, p.y) < 21 ** 2) continue;
        p.path = local.pop()!;
        p.along = p.path.length * 0.5;
        place(p, town);
        missing--;
      }
    }
  }

  private warn(p: Walker, x: number, y: number, duration: number) {
    const group = p.companion?.group;
    if (!group) {
      if (alarm(p, x, y, duration)) this.stats.alarms++;
      return;
    }
    const venue = group.place;
    const atSite = venue && Math.hypot(p.x - venue.x, p.y - venue.y) < 5;
    const exits = new Set<Walk['to']>();
    for (const other of this.groups) {
      if (!other.members.length) continue;
      if (
        other !== group &&
        (!atSite ||
          other.place !== venue ||
          !other.members.some((q) => Math.hypot(q.x - venue.x, q.y - venue.y) < 5))
      )
        continue;
      for (const q of other.members) {
        q.splay = ((q.id % 5) - 2) * 0.51;
        evacuate(q, x, y, exits);
        if (alarm(q, x, y, duration)) this.stats.alarms++;
        q.dash = 0.75 + (q.id % 5) * 0.09;
      }
      this.stats.scatters++;
      release(other);
    }
  }

  /** Animate just the threatened forecourt. Routes, groups and the RNG of
   * the live town remain untouched, even when the player skips the shot. */
  scatterPreview(town: Town, cues: { building: import('../structure/types').Building; at: number; radius: number }[]) {
    const zones = cues.slice().sort((a, b) => a.at - b.at).map(({ building: b, at, radius }) => {
      const w = b.w * b.cellSize / 2, d = b.d * b.cellSize / 2;
      return { x: b.x + w, y: b.y + d, w: w + radius, d: d + radius,
        delay: Math.max(0, Math.round(at * 60)), exits: new Set<Walk['to']>() };
    });
    const cast: { p: Walker; zone: typeof zones[number] }[] = [];
    const people = this.people.map((p) => {
      if (p.inside) return p;
      // One person can be in range of several consecutive hits. Run
      // from the first one and never snap back to the original mark.
      const zone = zones.find(z => Math.abs(p.x - z.x) <= z.w && Math.abs(p.y - z.y) <= z.d);
      if (!zone) return p;
      const copy = { ...p };
      cast.push({ p: copy, zone });
      return copy;
    });
    const end = (zones.at(-1)?.delay ?? 0) + 273;
    let frame = 0;
    function advance(seconds: number) {
      if (!cast.length) return;
      const until = Math.min(end, Math.floor(seconds * 60 + 1e-6));
      while (frame < until) {
        frame++;
        for (const { p, zone: { x, y, exits, delay } } of cast) {
          const start = delay + 1 + (p.id * 7) % 20;
          if (frame < start || frame > start + 252) continue;
          if (frame === start) {
            p.splay = ((p.id % 5) - 2) * 0.51;
            evacuate(p, x, y, exits);
            p.companion = undefined;
            p.panic = 0;
            alarm(p, x, y, 5);
          }
          if (!p.panic) continue;
          const remaining = start + 252 - frame;
          const speed = (3 + p.pace) * Math.min(1, (frame - start + 1) / 10, remaining / 36);
          const travel = Math.min(speed / 60, p.path.length - p.along);
          p.along += travel;
          p.stride = (p.stride + travel / 1.21) % 1;
          place(p, town, travel);
          if (!remaining || p.along >= p.path.length - 1e-6) {
            let next: Walk | undefined, score = -Infinity;
            for (const edge of p.path.to.links) {
              if (edge === p.path.back || edge.kind !== 'sidewalk') continue;
              const value = escapeScore(p, edge, x, y);
              if (value > score) {
                score = value;
                next = edge;
              }
            }
            if (remaining && next) {
              p.path = next;
              p.along = 0;
            } else p.panic = p.follow = p.dash = 0;
          }
        }
      }
    }
    return { people, advance };
  }

  private arrive(p: Walker) {
    const leg = p.path;
    if (leg.kind === 'crossing' && !p.retreating) this.stats.crossings++;
    p.retreating = false;
    if (p.companion) {
      advanceCompanion(p);
      if (p.companion.resting && leg.kind === 'gathering') this.stats.gatherings++;
      return;
    }
    if (leg.to.door && openDoor(leg.to.door) && !p.panic) {
      this.stats.trips++;
      p.inside = this.rng.range(3, 10);
      turn(p);
      return;
    }
    let best = leg.back,
      score = -Infinity;
    for (const edge of leg.to.links) {
      if (edge === leg.back || (edge.door && (!openDoor(edge.door) || (p.panic && leg.kind !== 'entry'))))
        continue;
      const continuation = leg.dx * edge.dx + leg.dy * edge.dy;
      const bias = p.panic
        ? escapeScore(p, edge, p.alarmX, p.alarmY) -
          (edge.kind === 'crossing' ? (p.splay == null ? 4 : 0.7) : 0)
        : edge.kind === 'entry'
          ? 0.4
          : edge.kind === 'crossing'
            ? 0.28
            : 0;
      const value = this.rng.next() + 0.33 * continuation + bias;
      if (value > score) {
        best = edge;
        score = value;
      }
    }
    p.path = best;
    p.along = p.wait = p.dash = 0;
    p.blocked = false;
    if (best.kind === 'crossing') p.pause = p.panic ? 0.08 : this.rng.range(0.24, 0.78);
    else if (!p.panic && (best === leg.back || this.rng.chance(0.035))) p.pause = this.rng.range(0.38, 1.67);
  }

  private scatterNear(x: number, y: number, r: number, crowd: boolean) {
    if (crowd) this.crowd?.alarm(x, y, r);
    for (const p of this.neighbors.queryPoints(x - r, y - r, r * 2, r * 2, this.near)) {
      if (!p.inside && !p.panic && (p.x - x) ** 2 + (p.y - y) ** 2 < r * r) this.warn(p, x, y, 2.4);
    }
  }

  step(town: Town, traffic: Traffic, dt: number) {
    this.tick++;
    const d = traffic.dozer;
    const event = this.encounter;
    if (event) {
      event.step(town, traffic, dt);
      if (!event.members.length) this.encounter = undefined;
      else if (
        this.tick % 10 === 2 &&
        (event.kind === 'zombie' || (event.kind === 'moose' && event.running))
      ) {
        for (const animal of event.members) {
          this.scatterNear(animal.x, animal.y, event.kind === 'moose' ? 4 : 3.6, event.kind === 'moose');
        }
      }
    }
    for (const group of this.groups) {
      if (!group.members.length) continue;
      const site = group.place;
      if (site?.entrance && !openDoor(site.entrance)) {
        this.warn(group.members[0], site.x, site.y, 4.5);
      } else coordinate(group, dt);
    }
    if (this.tick % 10 === 2 && this.legend?.spooks) {
      for (const a of this.legend.animals) if (a.speed > 2) this.scatterNear(a.x, a.y, 4, true);
    }
    const patrol = town.authority?.mounted;
    if (patrol && this.tick % 6 === 3) {
      // Warn the next row in the horse's path. Walkers don't flee parked mounts.
      for (const p of patrol.riders) {
        if (p.vx * p.vx + p.vy * p.vy > 9) this.scatterNear(p.x + p.vx * 0.18, p.y + p.vy * 0.18, 3.35, true);
      }
    }
    this.crowd?.step(town, traffic, dt);
    if (this.tick % 6 === 1) {
      // Transfer exposed outdoor walkers immediately before reindexing them.
      // A group can dissolve without leaving a second copy on its old route.
      if (this.crowd?.contagious) {
        for (let i = this.people.length - 1; i >= 0; i--) {
          const p = this.people[i];
          if (p.inside || p.path.door || !this.crowd.exposeWalker(p.x, p.y)) continue;
          if (p.companion) release(p.companion.group);
          this.people.splice(i, 1);
        }
      }
      this.neighbors.clear();
      for (const p of this.people) if (!p.inside) this.neighbors.insert(p.x, p.y, 0, 0, p);
    }
    for (const p of this.people) {
      const entrance = p.path.door;
      if (p.inside > 0) {
        p.inside = Math.max(0, p.inside - dt);
        if (p.inside) continue;
        // Never emerge from a missing wall or under a newly buried doorstep.
        const occupied = this.neighbors
          .queryPoints(p.x - 1.75, p.y - 1.75, 3.5, 3.5, this.near)
          .some(
            (other) =>
              other !== p &&
              !other.inside &&
              other.path.door === entrance &&
              (other.x - p.x) ** 2 + (other.y - p.y) ** 2 < 1.75 ** 2,
          );
        if (occupied || (entrance && !openDoor(entrance)) || town.pile.heightAt(p.x, p.y) > 0.33) {
          p.inside = 0.5;
          continue;
        }
        this.stats.exits++;
      }
      p.panic = Math.max(0, p.panic - dt);
      if (!p.panic) p.splay = undefined;
      p.dash = Math.max(0, p.dash - dt);
      p.pause = Math.max(0, p.pause - dt);
      const x = d.x - p.x,
        y = d.y - p.y,
        range2 = x * x + y * y;
      // A fast approach needs a longer warning than a dozer rolling away.
      const closing = x * d.vx + y * d.vy < 0;
      const warning = closing ? 6 + Math.min(4, d.speed * 0.48) : 6;
      if (!d.deck && range2 < warning * warning && (d.speed > 0.55 || range2 < 7)) {
        this.warn(p, d.x, d.y, 2.45);
        if (closing && d.speed > 3) p.dash = 0.65;
      }
      if (entrance && !openDoor(entrance) && p.path.to.door) {
        turn(p);
        this.stats.detours++;
      }
      if (p.pause > 0 || p.companion?.resting) {
        p.glance += dt;
        continue;
      }
      if (this.tick % 6 === 1) {
        p.follow = 1;
        const { dx, dy } = p.path;
        for (const other of this.neighbors.queryPoints(p.x - 0.83, p.y - 0.83, 1.66, 1.66, this.near)) {
          if (p.companion && (p.companion.group === other.companion?.group || other.companion?.resting))
            continue;
          if (p === other || other.inside || dx * other.path.dx + dy * other.path.dy < 0.62) continue;
          const u = other.x - p.x,
            v = other.y - p.y,
            lead = u * dx + v * dy;
          if (
            lead < 0 ||
            (lead === 0 && other.id > p.id) ||
            lead > 0.8 ||
            Math.abs(v * dx - u * dy) > (p.panic ? 0.24 : 0.37)
          )
            continue;
          p.follow = Math.min(p.follow, Math.max(0, (lead - 0.34) / 0.46));
        }
      }
      // Stagger perception at 10 Hz, always check at a new edge before committing.
      if ((p.along === 0 && !p.blocked) || (this.tick + p.id) % 6 === 0) {
        const ahead = Math.min(0.45, p.path.length - p.along);
        if (town.pile.heightAt(p.x + p.path.dx * ahead, p.y + p.path.dy * ahead) > 0.33) {
          if (p.companion) release(p.companion.group);
          if (p.along < 0.04) {
            const alternate = p.path.from.links.find((edge) => edge !== p.path && edge.kind === 'sidewalk');
            if (alternate) p.path = alternate;
          } else turn(p);
          p.pause = 0.23;
          this.stats.detours++;
          continue;
        }
        const before = p.path;
        const blocked = seesTraffic(p, traffic);
        if (p.companion && (p.path !== before || p.panic)) release(p.companion.group);
        if (blocked && !p.blocked) this.stats.yields++;
        p.blocked = blocked;
      }
      if (p.blocked) {
        p.glance += dt;
        p.wait += dt;
        if (p.wait > 3.5) {
          if (p.companion) release(p.companion.group);
          // Give up on this crossing without backing into the road.
          if (!p.along) {
            const alternate = p.path.from.links.find((link) => link.kind === 'sidewalk');
            if (alternate) {
              p.path = alternate;
              p.wait = 0;
              p.blocked = false;
              p.retreating = false;
            }
          } else turn(p);
        }
        continue;
      }
      p.wait = 0;
      const spacing = p.panic && p.path.kind === 'sidewalk' ? Math.max(0.42, p.follow) : 1;
      const speed =
        p.pace *
        (p.dash
          ? 3.8 * spacing
          : p.panic
            ? 2.92 * spacing
            : p.path.kind === 'crossing'
              ? 1.32
              : p.follow * (p.companion?.speed ?? 1));
      // Stagger the last row at a sidewalk turnaround, too.
      const c = p.companion;
      const turning =
        c && (c.group.leaving ? c.index === 0 : !c.group.place && c.index === c.route.length - 1);
      const end = p.path.length - (turning ? Math.min(c.lag, p.path.length * 0.95) : 0);
      const travel = Math.max(0, Math.min(speed * dt, end - p.along));
      if (p.companion) p.companion.distance += travel;
      p.along += travel;
      p.stride = (p.stride + travel / (p.panic || p.dash ? 1.21 : 0.78)) % 1;
      place(p, town, travel);
      if (p.along >= end - 0.00001) this.arrive(p);
    }
  }

  react(events: readonly WorldEvent[]) {
    this.encounter?.react(events, this.crowd?.nearHorde);
    // Hundreds of cells may fracture together. Limit the number of distinct
    // local sources; process the largest hazards before individual impacts.
    let remaining = 8;
    for (const big of [true, false])
      for (const e of events) {
        const wide = e.kind === 'collapse' || e.kind === 'blast' || e.kind === 'fireball';
        if (
          wide !== big ||
          (!wide &&
            e.kind !== 'breach' &&
            e.kind !== 'crush' &&
            e.kind !== 'snap' &&
            !(e.kind === 'rubble-hit' && e.mag > 0.8))
        )
          continue;
        const r = wide ? 16 : 7;
        this.crowd?.alarm(e.x, e.y, r);
        for (const p of this.people) {
          if ((p.x - e.x) ** 2 + (p.y - e.y) ** 2 < r * r) this.warn(p, e.x, e.y, wide ? 4.5 : 2.9);
        }
        if (!--remaining) return;
      }
  }
}
