import { describe, expect, it } from 'vitest';
import { campaignLevelById } from '../game/campaign';
import { SIM_DT } from '../game/constants';
import { createDozer } from '../vehicle/dozer';
import { createTraffic, obstacles, stepTraffic } from '../vehicle/traffic';
import { createTown } from '../world/town';
import { footpaths } from '../world/footpaths';
import { survey, zebraAt } from '../world/streetSurvey';
import { surfaceAt } from '../world/terrain';
import { Pedestrians } from './pedestrians';

function generateBlock() {
  return createTown({
    district: 'd30',
    campaign: campaignLevelById('city-borough'),
    seed: 19,
    season: 'autumn',
  });
}

// The walking cases read the survey, lots and doorways. Only the three
// damage cases edit them, and the traffic replay needs two independent
// generations. Those request their own block below.
let surveyed: ReturnType<typeof generateBlock> | undefined;
function walkingBlock() {
  const base = surveyed ??= generateBlock();
  const fleet = structuredClone({ vehicles: base.vehicles, roadCar: base.roadCar });
  return { ...base, ...fleet };
}

function setup(civilians = 12, town = walkingBlock()) {
  const config = { civilians, city: true };
  town.traffic = createTraffic(town, config);
  const life = (town.pedestrians = new Pedestrians(town, config));
  const dozer = createDozer(town.minX - 40, town.minY - 40, 0);
  const traffic = obstacles(town, dozer, town.traffic!);
  traffic.all = [traffic.dozer];
  const advance = (n: number) => {
    for (let i = 0; i < n; i++) life.step(town, traffic, SIM_DT);
  };
  return { town, life, dozer, traffic, advance };
}

describe('Life on the Street', () => {
  it('evacuates only the screen doubles before a marquee falls, even across long frames', () => {
    const { life, town } = setup();
    const group = life.groups.find((g) => g.place?.entrance && g.members[0].companion!.resting)!;
    const b = group.place!.entrance!.building;
    const snapshots = group.members.map((p) => ({ ...p }));
    const first = { building: b, at: 0, radius: 4.5 };
    const preview = life.scatterPreview(town, [{ ...first, at: 1 }, first]);
    const skipped = life.scatterPreview(town, [first]);
    const delayed = life.scatterPreview(town, [{ ...first, at: 6 }]);
    const position = (p: typeof life.people[number]) => [p.x, p.y, p.z, p.stride];
    for (let i = 1; i <= 110; i++) preview.advance(i / 60);
    skipped.advance(110 / 60);
    delayed.advance(6);
    expect(delayed.people.map(position)).toEqual(life.people.map(position));
    delayed.advance(6 + 110 / 60);
    expect(delayed.people.map(position)).toEqual(skipped.people.map(position));
    for (const [index, p] of group.members.entries()) {
      const i = life.people.indexOf(p);
      const actor = preview.people[i];
      expect(actor).not.toBe(p);
      expect(position(actor)).toEqual(position(skipped.people[i]));
      expect(Math.hypot(actor.x - p.x, actor.y - p.y)).toBeGreaterThan(2);
      expect(position(p)).toEqual(position(snapshots[index]));
      expect(p.companion?.resting).toBe(true);
      expect(p.path).toBe(snapshots[index].path);
    }
    expect(preview.people.some((p, i) => p === life.people[i])).toBe(true);
    preview.advance(10);
    expect(preview.people.every((p, i) => p === life.people[i] || !p.panic)).toBe(true);
  });

  it('gives companions a shared sidewalk route while keeping individual positions and outfits', () => {
    const { life, advance } = setup();
    const group = life.groups.find((g) => g.members.length >= 3 && !g.members[0].companion!.resting)!;
    const start = group.members.map((p) => ({ x: p.x, y: p.y }));
    const first = group.members[0];
    expect(group.members.every((p) => p.path === first.path && p.path.kind === 'sidewalk')).toBe(true);
    expect(new Set(group.members.map((p) => p.outfit)).size).toBeGreaterThan(1);
    expect(Math.hypot(first.x - start[1].x, first.y - start[1].y)).toBeGreaterThan(0.45);
    advance(120);
    expect(group.members.length).toBeGreaterThan(2);
    group.members.forEach((p, i) => {
      expect(Math.hypot(p.x - start[i].x, p.y - start[i].y)).toBeGreaterThan(0.4);
      expect(Math.hypot(p.x - first.x, p.y - first.y)).toBeLessThan(2.6);
    });
  });

  it('fits a larger walking crowd on the approach without starting anyone in the road', () => {
    const { life, advance } = setup(28);
    const tour = life.groups.find((g) => g.members.length >= 6)!;
    expect(tour.members.length).toBeLessThanOrEqual(8);
    const origin = tour.members[0].path;
    expect(origin.kind).toBe('sidewalk');
    const starts = tour.members.map((p) => ({ x: p.x, y: p.y }));
    for (const p of tour.members) {
      expect(p.path).toBe(origin);
      expect(p.along).toBeGreaterThan(0);
      expect(p.along).toBeLessThan(p.path.length);
      expect(starts.filter((s) => Math.hypot(p.x - s.x, p.y - s.y) < 0.4)).toHaveLength(1);
    }
    advance(60);
    expect(tour.members.length).toBe(starts.length);
    for (const [i, p] of tour.members.entries()) {
      expect(Math.hypot(p.x - starts[i].x, p.y - starts[i].y)).toBeGreaterThan(0.25);
      expect(Math.hypot(p.x - tour.members[0].x, p.y - tour.members[0].y)).toBeLessThan(2.8);
    }
    expect(life.groups.reduce((sum, g) => sum + g.members.length, 0)).toBeLessThanOrEqual(
      life.people.length * 0.4,
    );
  });

  it('brings independent parties to different spaces at the same point of interest and later walks away', () => {
    const { life, advance, town } = setup();
    const start = life.groups.find((g) => g.place && g.members[0].companion!.resting)!;
    const site = start.place!;
    const parties = life.groups.filter((g) => g.place === site);
    expect(parties.length).toBeGreaterThan(1);
    const spots = parties.flatMap((g) => g.members.map((p) => p.companion!.route.at(-1)!.to));
    expect(new Set(spots).size).toBe(spots.length);
    for (const s of spots) {
      expect(s.links.length).toBeGreaterThan(1);
      expect(s.links.every((w) => w.kind === 'gathering' && !w.to.links.includes(w.back))).toBe(true);
      expect(surfaceAt(town.surface, s.x, s.y)).not.toBe('water');
    }
    advance(18 * 60);
    expect(life.stats.gatherings).toBeGreaterThan(0);
    const visitors = parties.flatMap((g) => g.members).filter((p) => p.companion!.resting);
    expect(visitors.length).toBeGreaterThan(start.members.length);
    for (const p of visitors) expect(Math.hypot(p.x - site.x, p.y - site.y)).toBeLessThan(4.6);
    advance(11 * 60);
    expect(start.leaving).toBe(true);
    expect(start.members[0].companion!.resting).toBe(false);
  });

  it('scatters a whole gathering when a moving dozer comes close, leaving distant groups alone', () => {
    const { life, traffic, advance } = setup();
    const group = life.groups.find((g) => g.place && g.members[0].companion!.resting)!;
    const members = group.members.slice();
    const [first] = members;
    const far = life.groups.find(
      (g) =>
        g.place && g.members[0].companion!.resting && Math.hypot(g.place.x - first.x, g.place.y - first.y) > 26,
    )!;
    Object.assign(traffic.dozer, { x: first.x, y: first.y - 5, speed: 4, vx: 0, vy: 4 });
    advance(1);
    expect(life.stats.scatters).toBeGreaterThan(0);
    expect(members.every((p) => !p.companion && p.panic > 0)).toBe(true);
    expect(new Set(members.map((p) => p.path.to)).size).toBeGreaterThan(1);
    expect(far.members[0].panic).toBe(0);
    const x = first.x,
      y = first.y;
    advance(30);
    expect(Math.hypot(first.x - x, first.y - y)).toBeGreaterThan(0.4);
  });

  it('responds to a collapse outside dozer range and cancels trips to a ruined meeting place', () => {
    const { life, advance } = setup(12, generateBlock());
    const [a, b] = life.groups.filter((g) => g.place?.entrance && g.members[0].companion!.resting);
    const visitors = a.members.slice(),
      other = b.members.slice();
    const site = a.place!,
      dest = b.place!;
    life.react([{ kind: 'collapse', x: site.x, y: site.y - 11, z: 0, mag: 1 }]);
    expect(visitors.every((p) => !p.companion && p.panic > 3)).toBe(true);
    dest.entrance!.building.fullyDown = true;
    advance(2);
    expect(other.every((p) => !p.companion)).toBe(true);
    expect(life.groups.every((g) => g.place !== dest || !g.members.length)).toBe(true);
    advance(310);
    expect(visitors.every((p) => !p.panic)).toBe(true);
  });

  it('uses painted zebra centres and ground-floor walk-in doors on both sides of driveway splits', () => {
    const { town } = setup();
    const paths = footpaths(town);
    expect(paths.crossings.length).toBeGreaterThan(0);
    expect(paths.doors.length).toBeGreaterThan(0);
    const paint = survey(town.network)
      .streets.flatMap((s) =>
        [s.start, s.end].map((end, i) => {
          const z = zebraAt(s, end),
            tip = i ? s.sections.at(-1)! : s.sections[0],
            sign = i ? -1 : 1;
          return { x: tip.x + sign * z * tip.ny, y: tip.y - sign * z * tip.nx, z };
        }),
      )
      .filter((p) => p.z > 0);
    for (const path of paths.crossings) {
      // At curved mouths, the paint follows the local ribbon.
      const midX = (path.from.x + path.to.x) / 2,
        midY = (path.from.y + path.to.y) / 2;
      expect(paint.some((p) => Math.hypot(p.x - midX, p.y - midY) < 0.68)).toBe(true);
      expect(path.length).toBeGreaterThan(2);
    }
    for (const path of paths.doors) {
      const { cell, building } = path.door!;
      expect(cell.doorS && cell.exterior.south && !cell.floor && !cell.loadingS).toBe(true);
      expect(path.from.x).toBeCloseTo(building.x + (cell.gx + 0.5) * building.cellSize);
      expect(path.from.y).toBeGreaterThan(building.y + (cell.gy + 1) * building.cellSize);
    }
  });

  it('looks both ways, waits at the curb, then completes a crossing when the car clears', () => {
    const { life, traffic, advance } = setup();
    const p = life.people.find((p) => p.path.kind === 'crossing')!;
    life.people.splice(0, life.people.length, p);
    const { dx, dy, length } = p.path;
    p.pause = 0;
    // A car perpendicular to the walker's route arrives at the same instant.
    const v = p.pace * 1.32;
    traffic.all.push({
      x: p.x + (dx * length) / 2 - dy * length,
      y: p.y + (dy * length) / 2 + dx * length,
      vx: 2 * dy * v,
      vy: -2 * dx * v,
      heading: Math.atan2(-dx, dy),
      speed: 2 * v,
      hl: 1.1,
      hw: 0.56,
      key: 'car',
    });
    advance(25);
    expect(p.blocked).toBe(true);
    expect(p.along).toBe(0);
    expect(p.glance).toBeGreaterThan(0);
    traffic.all.length = 1;
    advance(Math.ceil((length / v) * 60) + 10);
    expect(life.stats.crossings).toBe(1);
    expect(life.stats.yields).toBe(1);
  });

  it('steps away from an incoming dozer without counting an abandoned crossing', () => {
    const { life, traffic, advance } = setup();
    const p = life.people.find(
      (p) => p.path.kind === 'crossing' && p.path.from.links.some((e) => e.kind === 'sidewalk'),
    )!;
    life.people.splice(0, life.people.length, p);
    const { dx, dy, from } = p.path;
    Object.assign(traffic.dozer, { x: p.x + dx * 4, y: p.y + dy * 4, speed: 4, vx: -dx * 4, vy: -dy * 4 });
    advance(3);
    expect(p.panic).toBeGreaterThan(0);
    expect(p.path.from).toBe(from);
    expect(p.path.kind).toBe('sidewalk');
    expect(life.stats.crossings).toBe(0);
  });

  it('keeps the same walker inside between entering the doorway and coming back out', () => {
    const { life, advance } = setup();
    const p = life.people.find((p) => p.inside > 0)!;
    const portal = p.path.from;
    life.people.splice(0, life.people.length, p);
    p.inside = 0;
    p.path = p.path.back;
    p.along = p.path.length - 0.01;
    advance(2);
    expect(p.inside).toBeGreaterThan(2);
    expect(life.stats.trips).toBe(1);
    expect(p.path.from).toBe(portal);
    advance(Math.ceil(p.inside * 60) + 8);
    expect(life.stats.exits).toBe(1);
    expect(p.y).toBeGreaterThan(portal.y);
    expect(p.inside).toBe(0);
  });

  it('lets an arriving pedestrian clear the stoop before another leaves', () => {
    const { life, advance } = setup();
    const p = life.people.find((p) => p.inside > 0)!;
    const q = { ...p, id: 999, inside: 0, path: p.path.back, along: 0.08 };
    life.people.splice(0, life.people.length, p, q);
    p.inside = 0.01;
    advance(1);
    expect(life.stats.exits).toBe(0);
    advance(75);
    expect(q.inside).toBeGreaterThan(0);
    expect(p.inside).toBe(0);
    expect(life.stats.exits).toBe(1);
  });

  it('does not send a new pedestrian out through a collapsed facade', () => {
    const { life, advance } = setup(12, generateBlock());
    const p = life.people.find((p) => p.inside > 0)!;
    p.path.door!.building.fullyDown = true;
    p.inside = 0.01;
    advance(120);
    expect(p.inside).toBeGreaterThan(0);
  });

  it('turns around if the entrance is destroyed during an approach', () => {
    const { life, advance } = setup(12, generateBlock());
    const p = life.people.find((p) => p.inside > 0)!;
    const exit = p.path;
    p.inside = 0;
    p.path = exit.back;
    p.along = exit.length / 2;
    exit.door!.cell.buckled = true;
    advance(1);
    expect(life.stats.detours).toBeGreaterThan(0);
    expect(p.path).toBe(exit);
    expect(p.inside).toBe(0);
  });

  it('breaks into a run away from a nearby collapse, calms down and ignores distant noise', () => {
    const { life, advance } = setup();
    const p = life.people.find((p) => p.path.kind === 'sidewalk')!;
    const { dx, dy } = p.path;
    const crash = { kind: 'collapse' as const, x: p.x + dx * 2, y: p.y + dy * 2, z: 0, mag: 1 };
    life.react([{ ...crash, x: crash.x + 300 }]);
    expect(p.panic).toBe(0);
    life.react([crash]);
    expect(p.path.dx * dx + p.path.dy * dy).toBeLessThan(0);
    expect(p.panic).toBeGreaterThan(2);
    advance(300);
    expect(p.panic).toBe(0);
  });

  it('reproduces trips off camera and never changes the car or dispatch random streams', () => {
    const a = setup(12, generateBlock()),
      b = setup(12, generateBlock());
    const control = new Pedestrians(b.town, b.town.traffic!.config);
    delete b.town.pedestrians;
    for (let i = 0; i < 720; i++) {
      control.step(b.town, obstacles(b.town, b.dozer, b.town.traffic!), SIM_DT);
      stepTraffic(a.town, a.dozer, SIM_DT);
      stepTraffic(b.town, b.dozer, SIM_DT);
    }
    expect(a.life.stats).toEqual(control.stats);
    expect(a.life.stats.trips).toBeGreaterThan(0);
    expect(a.life.stats.crossings).toBeGreaterThan(0);
    expect(a.town.traffic!.rng.next()).toBe(b.town.traffic!.rng.next());
    const poses = (p: Pedestrians) => p.people.map((w) => [w.x, w.y, w.stride, w.pause, w.panic, w.inside]);
    expect(poses(a.life)).toEqual(poses(control));
    for (const p of a.life.people) expect(surfaceAt(a.town.surface, p.x, p.y)).not.toBe('water');
    expect(new Pedestrians(a.town, { civilians: 0, city: true }).people).toHaveLength(0);
  });
});
