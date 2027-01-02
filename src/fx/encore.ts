import { EncoreWorld } from './encoreWorld';
import { cellPresent, type Building } from '../structure/types';
import type { AudioBus } from '../audio/synth';
import { Rng } from '../game/rng';
import type { Dozer } from '../vehicle/dozer';
import type { Town } from '../world/town';
import { polylineLength, projectPointToPolyline, samplePolyline, type RoadPoint } from '../world/roads';
import { findRooftop } from '../sim/recovery';
import { RecoveryFlight } from './recoveryFlight';
import { DOZER, FLOOR_Z, ISO_Z } from '../game/constants';
import { worldToScreen } from '../world/iso';
import { ParticlePool } from './particles';

export const shows = [
  'Fireworks',
  'Chain Reaction',
  'Grand Finale',
  'Money Talks',
  'Storm Front',
  'Grid Down',
  'Victory Lap',
  'Aftermath',
  'American Dream',
  'Controlled Demolition',
  'Insurance Nightmare',
  'Wrong Address',
  'Act of God',
  'Sinkhole',
  'Meteor Shower',
  'Gas Leak',
  'Domino Effect',
  'The Big One',
  'Hostile Takeover',
  'Final Notice',
  'Budget Cuts',
  'Permit Denied',
] as const;
export type Show = (typeof shows)[number] | 'Engine Cooked' | 'Full Clear' | 'Mile Zero';
type Camera = { camX: number; camY: number; zoom: number };
export type Burst = {
  x: number;
  y: number;
  at: number;
  size: number;
  hue: number;
  /** Seconds from firing to the break of an aerial shell. Defaults to one. */
  ascent?: number;
  /** Foot of an angled mortar. The burst and its lighting retain the same apex. */
  mortar?: { x: number; y: number };
  target?: Building;
  /** Exact fuse position when the drawn blast is offset onto the wall. */
  fuseOrigin?: { x: number; y: number };
  /** End of the lead-in, fixed before the industrial shock or projectile arrives. */
  contact?: { gx: number; gy: number; floor: number };
  entry?: { x: number; y: number; east: boolean };
  convoyLead?: number;
  convoy?: (age: number) => RoadPoint & { heading: number };
  road?: {
    points: RoadPoint[];
    length: number;
    t: number;
    width: number;
    heading: number;
    x: number;
    y: number;
    elev: number;
  };
  lamp?: { foot: RoadPoint; head: { x: number; y: number } };
  landing?: { x: number; y: number };
  kind: 'star' | 'blast' | 'money' | 'arc' | 'dust' | 'claim';
};
const smooth = (v: number) => (v <= 0 ? 0 : v >= 1 ? 1 : v * v * (3 - 2 * v));
// A driveway splits the through street into several short sections. Trace
// the connected lane back through those cuts before planning the turn.
function planConvoy(
  road: NonNullable<Burst['road']>, entry: NonNullable<Burst['entry']>,
  elev: number, streets: { points: RoadPoint[] }[]
): NonNullable<Burst['convoy']> {
  const { cos, sin, min, max, hypot } = Math;
  const forwardX = cos(road.heading), forwardY = sin(road.heading);
  const extend = (dir: number) => {
    const tail: RoadPoint[] = [];
    let end = road.points.at(dir > 0 ? -1 : 0)!;
    for (let i = 0; i < streets.length; i++) {
      const next = streets.find(({points}) => {
        const a = points[0]!, b = points.at(-1)!;
        const from = hypot(a.x - end.x, a.y - end.y) < .03 ? a : b;
        if (hypot(from.x - end.x, from.y - end.y) > .03 || Math.abs(from.elev - end.elev) > .3) return false;
        const to = from === a ? b : a;
        const x = to.x - from.x, y = to.y - from.y;
        return dir * (x * forwardX + y * forwardY) > .98 * hypot(x, y);
      });
      if (!next) break;
      const segment = next.points, a = segment[0]!;
      tail.push(...(hypot(a.x - end.x, a.y - end.y) < .03 ? segment.slice(1) : segment.slice(0,-1).reverse()));
      end = tail.at(-1)!;
      if (hypot(end.x - road.x, end.y - road.y) > 68) break;
    }
    return tail;
  };
  const points = [...extend(-1).reverse(), ...road.points, ...extend(1)];
  const length = max(.01, polylineLength(points));
  // Where the road points into the wall, start the turn on the
  // street outside the lot, never alongside an interior column.
  const cross = Math.abs(entry.east ? forwardY : forwardX) > .71;
  const center = projectPointToPolyline(points, cross ? entry.x : road.x, cross ? entry.y : road.y);
  const inbound = entry.east ? forwardX : forwardY;
  const dir = !cross ? (inbound < 0 ? 1 : -1) : center.t > .5 || center.t * length > 40 ? 1 : -1;
  const available = (dir > 0 ? center.t : 1-center.t) * length;
  const side = Math.sign((entry.y-road.y)*forwardX - (entry.x-road.x)*forwardY) * road.width * .19;
  const lane = (distance: number) => {
    const p = samplePolyline(points, center.t - dir * distance / length);
    return { x: p.x - sin(p.heading)*side, y: p.y + cos(p.heading)*side,
      heading: p.heading + (dir < 0 ? Math.PI : 0), elev: p.elev };
  };

  // Pin the end tangent to the wall normal. The cell and its exterior
  // flags can be gone by the time the chassis settles in the dust.
  const nx = entry.east ? 1 : 0, ny = 1 - nx;
  const x = entry.x + nx * DOZER.bladeReach, y = entry.y + ny * DOZER.bladeReach;
  const setback = min(.74 * available, max(3, min(7, hypot(x-lane(0).x, y-lane(0).y))));
  const a = lane(setback);
  const arm = max(.15, .39 * hypot(x-a.x,y-a.y));
  const bx = a.x + cos(a.heading)*arm, by = a.y + sin(a.heading)*arm;
  const cx = x + nx*arm, cy = y + ny*arm;
  const speed = min(17, max(5, (available-setback+3*arm)/3.5));
  const turn = 3 * arm / speed;
  return age => {
    if (age < -turn) return lane(setback - (age + turn) * speed);
    if (age >= 0) {
      const push = .52 * (1 - (1 - min(1, age/.4)) ** 4) - .32 * smooth((age-.42)/.73);
      return {x: x - nx*push, y: y - ny*push, elev, heading: Math.atan2(-ny,-nx)};
    }
    const u = 1 + age / turn, v = 1 - u;
    const dx = v*v*(bx-a.x) + 2*u*v*(cx-bx) + u*u*(x-cx);
    const dy = v*v*(by-a.y) + 2*u*v*(cy-by) + u*u*(y-cy);
    return {
      x: v**3*a.x + 3*u*v*(v*bx + u*cx) + u**3*x,
      y: v**3*a.y + 3*u*v*(v*by + u*cy) + u**3*y,
      elev: a.elev + (elev-a.elev)*smooth(u), heading: Math.atan2(dy,dx)
    };
  };
}

const weights = [15, 15, 10, 9, 8, 8, 7, 5, 8, 8, 5, 2, 4, 3, 5, 4, 4, 4, 3, 3, 4, 1];

export function pickShow(last?: Show, random = Math.random(), town?: Town): Show {
  if (town?.victoryFocus) return 'Mile Zero';
  const standing = town?.buildings.filter((b) => !b.retired && !b.ownShell && !b.fullyDown);
  const tall = standing?.some((b) => b.floors >= 4);
  const odds = weights.map((weight, i) => {
    const name = shows[i];
    if (name === last) return 0;
    if (!standing) return weight;
    if (!standing.length) return name === 'Fireworks' || name === 'American Dream' ? weight : 0;
    if (name === 'Domino Effect') return tall ? weight * 3 : 0;
    if (name === 'Storm Front' || name === 'Budget Cuts') return tall ? weight * 2 : weight;
    if (name === 'Act of God') return tall ? weight : weight * 3;
    return weight;
  });
  const total = odds.reduce((n, w) => n + w, 0);
  let roll = random * total;
  for (let i = 0; i < shows.length; i++) {
    if (shows[i] !== last && (roll -= odds[i]) < 0) return shows[i];
  }
  return last === shows[0] ? shows[1] : shows[0];
}

export class Encore {
  readonly world?: EncoreWorld;
  frameZoom = 1;
  frameTop?: number;
  private thunder = Infinity;
  readonly flight?: RecoveryFlight;
  readonly evacuation?: ReturnType<import('../sim/pedestrians').Pedestrians['scatterPreview']>;
  private focus: { x: number; y: number };
  readonly vista: { x: number; y: number }[] = [];
  readonly outlines: { x: number; y: number }[][] = [];
  private wide = 1;
  private expand = 0.52;
  private readonly firstHeight: number;
  dispatchAt = 4;
  readonly receipt?: string;
  readonly signal?: { x: number; y: number };
  readonly particles = new ParticlePool();
  readonly bursts: Burst[] = [];
  readonly origin: { x: number; y: number };
  readonly start: Camera;
  readonly duration: number;
  readonly failure: boolean;
  age = 0;
  private sounded = 0;
  private stamped = false;

  constructor(
    readonly show: Show,
    town: Town,
    dz: Dozer,
    camera: Camera,
    fx: ParticlePool,
    readonly reduced: boolean,
    width = 1280,
    height = 720
  ) {
    this.start = { camX: camera.camX, camY: camera.camY, zoom: camera.zoom };
    this.origin = worldToScreen(dz.x, dz.y, dz.elev);
    this.firstHeight = height;
    this.focus = this.origin;
    this.wide = camera.zoom;
    this.failure = show === 'Engine Cooked';
    this.duration = reduced ? 3 : this.failure ? 4.5 : 11.5;
    this.particles.reserve(fx.items.length);
    fx.items.forEach((p, i) => {
      if (p.alive) Object.assign(this.particles.items[i], p);
    });

    if (show === 'Mile Zero') this.receipt = town.victoryFocus?.receipt;
    if (reduced) return;
    if (show === 'Mile Zero' && town.victoryFocus) {
      const { x, y, z } = town.victoryFocus;
      if (this.receipt) {
        // Frame the same street even when the last job was across town.
        this.focus = worldToScreen(x,y,z);
        this.wide = Math.min(width/2360, height/1300);
        this.duration = 6;
        this.world = new EncoreWorld(town, dz, [], this.particles);
        return;
      }
      const bulb = (this.signal = worldToScreen(x, y, z));
      this.focus = { x: (bulb.x + this.origin.x) / 2, y: (bulb.y + this.origin.y) / 2 };
      this.wide = Math.min(
        camera.zoom,
        width / (Math.abs(bulb.x - this.origin.x) + 1020),
        height / (Math.abs(bulb.y - this.origin.y) + 585)
      );
      this.duration = 5.5;
      this.world = new EncoreWorld(town, dz, [], this.particles);
      return;
    }
    if (this.failure) {
      this.world = new EncoreWorld(town, dz, [], this.particles);
      for (const [at, kind, size] of [
        [0.35, 'arc', 1],
        [1, 'arc', 1],
        [1.9, 'blast', 1.1],
        [2.1, 'dust', 1],
      ] as const)
        this.bursts.push({ ...this.origin, at, kind, size, hue: 0xffae38 });
      return;
    }
    const rng = new Rng(town.seed ^ 0xfaba77);
    const roof = show !== 'Full Clear' ? findRooftop(town, dz) : undefined;
    // On a long gas-line run, cast frontage along the whole tow path.
    // Choosing only the nearest blocks puts the entire chain in one corner.
    const gasEnd =
      show === 'Gas Leak' && roof
        ? worldToScreen(dz.x + Math.cos(dz.heading) * roof.enter, dz.y + Math.sin(dz.heading) * roof.enter, roof.top)
        : undefined;
    const longLine =
      gasEnd && Math.hypot(gasEnd.x - this.origin.x, gasEnd.y - this.origin.y) > 650 ? gasEnd : undefined;
    const sites = town.buildings
      .filter((b) => !b.retired && !b.ownShell && b !== roof?.building)
      .map((b) => {
        const p = worldToScreen(b.x + (b.w * b.cellSize) / 2, b.y + (b.d * b.cellSize) / 2, b.elev);
        const dx = p.x - this.origin.x,
          dy = p.y - this.origin.y;
        const distance = Math.hypot(
          dx - (longLine ? 0.54 * (longLine.x - this.origin.x) : 0),
          (dy - (longLine ? 0.54 * (longLine.y - this.origin.y) : 0)) * Math.min(2, width / height)
        );
        return { ...p, b, distance };
      })
      .sort((a, b) => a.distance - b.distance);
    const onlySky = ['Fireworks', 'American Dream', 'Full Clear'].includes(show);
    const single = ['Aftermath', 'Final Notice', 'Wrong Address'].includes(show);
    // Reserve the roof exclusively for the sling. Select a bounded cast once,
    // so collapsed targets can never redirect another effect or the camera.
    const near = onlySky
      ? []
      : sites.filter((s) => !s.b.fullyDown && s.b.cells.some(cellPresent)).slice(0, single ? 6 : 16);
    if (show === 'Wrong Address')
      near.sort(
        (a, b) => Number(b.b.cells.every((c) => c.hp === c.maxHp)) - Number(a.b.cells.every((c) => c.hp === c.maxHp))
      );
    if (['Budget Cuts', 'Storm Front', 'Domino Effect'].includes(show)) {
      const first = near.slice(0, 5).sort((a, b) => b.b.floors - a.b.floors)[0];
      if (first) near.unshift(...near.splice(near.indexOf(first), 1));
    }
    const cast = near.map((s) => s.b);
    if (roof) cast.push(roof.building);
    this.world = new EncoreWorld(town, dz, cast, this.particles);
    const copies = this.world.sim.buildings;
    near.forEach((site, i) => (site.b = copies[i]!));
    const hit = roof && { ...roof, building: copies[near.length]! };
    this.flight = new RecoveryFlight({ ...dz }, hit, this.world, this.particles, show === 'Victory Lap' ? 3.55 : 0, !!longLine);
    const focus = this.flight.focus;
    const start = this.origin;
    const dx = focus.x - start.x,
      dy = focus.y - start.y;
    const hero = single ? near[0] : undefined;
    const panX = dx * 0.48 + (hero ? (hero.x - start.x) * 0.4 : 0);
    const panY =
      dy * 0.45 -
      (onlySky ? 146 : hero ? 44 : show === 'Act of God' ? 223 : 94) +
      (hero ? (hero.y - start.y) * 0.47 : 0);
    this.focus = { x: start.x + panX, y: start.y + panY };
    if (show === 'Aftermath' && hero) {
      // The barrel stands at the near corner. Compose the one continuous
      // camera move for both this foreground action and the initial flight.
      const b = hero.b;
      const apron = worldToScreen(b.x + b.w*b.cellSize, b.y + b.d*b.cellSize, b.elev);
      this.focus.y += Math.max(0, Math.min(97, (apron.y - this.focus.y) * .33));
    }
    const compact = [
      'Controlled Demolition',
      'Budget Cuts',
      'Domino Effect',
      'Wrong Address',
      'Insurance Nightmare',
      'Hostile Takeover',
      'Money Talks',
    ].includes(show);
    const extent = single ? 1320 : onlySky ? 1920 : compact ? 1610 : 1960;
    const far =
      near.at(single ? 0 : compact ? Math.min(6, near.length - 1) : Math.min(10, near.length - 1))?.distance ?? 0;
    this.wide = Math.min(
      camera.zoom,
      width / Math.max(extent, far * 2.28, Math.abs(dx) * 1.72 + 580),
      height / Math.max(extent * 0.53, Math.abs(dy) * 1.95 + 660)
    );
    // Fit the entire initial sweep, including the crown of the balloon and
    // the barrel roll. Tall towers and long cross-city snatches need more
    // room before impact. The framing itself never follows a moving target.
    const startX = camera.camX / camera.zoom,
      startY = camera.camY / camera.zoom;
    const travel = Math.max((Math.abs(dx) * camera.zoom) / width, (Math.abs(dy) * camera.zoom) / height);
    this.expand = 0.29 + 0.44 * smooth((travel - 0.19) / 1.16);
    for (let i = 0; i <= 24; i++) {
      const t = 1.68 + i * 0.112;
      const d = this.flight.sample(t);
      const p = worldToScreen(d.x, d.y, d.elev);
      const a = this.progress(t + this.flight.delay);
      const cx = startX + (this.focus.x - startX) * a,
        cy = startY + (this.focus.y - startY) * a;
      const h = dz.heading;
      // Include the projected tow offset. At 225° the balloon sits
      // further above the hook than on the opposite approach.
      const tow = smooth((t - 1.86) / 0.48);
      const top = Math.max(0, cy - p.y + 237 - tow * (9 + 58 * (Math.cos(h) + Math.sin(h))));
      const need = Math.max(
        (Math.abs(p.x - cx) + 135) / (0.46 * width),
        top / (0.45 * height),
        (p.y - cy + 58) / (0.43 * height)
      );
      const inv = (need - (1 - a) / camera.zoom) / Math.max(0.01, a);
      if (inv > 0) this.wide = Math.min(this.wide, 1 / inv);
    }
    for (const { x, y, b } of sites.slice(0, 22)) {
      if (show === 'Fireworks') {
        // A lot centre is under the facade. Open from its highest intact
        // deck, or from the near corner when there's no headroom above it.
        const floor = b.cells.reduce((n, c) => cellPresent(c) ? Math.max(n, c.floor + 1) : n, 0);
        const deck = y - ISO_Z * (floor * FLOOR_Z + (floor && floor === b.floors ? b.placeRoofHeight ?? .45 : 0));
        const cam = this.shot(4.65 + this.vista.length * .4, height);
        const clear = deck * cam.zoom - cam.camY >= 228 * cam.zoom - .43 * height;
        this.vista.push(clear || !floor ? { x, y: deck } : worldToScreen(
          b.x + b.w * b.cellSize + 1.6, b.y + b.d * b.cellSize + 1.6, b.elev
        ));
      }
      if (show !== 'Full Clear') continue;
      const inset = (u: number, v: number) =>
        worldToScreen(
          b.x + (0.06 + 0.88 * u) * b.w * b.cellSize,
          b.y + (0.06 + 0.88 * v) * b.d * b.cellSize,
          b.elev + 0.06
        );
      this.outlines.push([inset(0, 0), inset(1, 0), inset(1, 1), inset(0, 1)]);
    }

    const palette = [0xffb029, 0x5fe5ff, 0xff5272, 0x6bffbc, 0xffef9a];
    const add = (
      at: number,
      kind: Burst['kind'],
      p: { x: number; y: number },
      size: number,
      target?: Building,
      hue = rng.pick(palette)
    ) => {
      const b: Burst = { at, kind, x: p.x, y: p.y, size, target, hue };
      this.world!.aim(b, show);
      this.bursts.push(b);
      return b;
    };
    const star = (at: number, p: { x: number; y: number }, size: number, hue?: number) => {
      const cam = this.shot(at, height);
      const px = p.x * cam.zoom - cam.camX,
        py = p.y * cam.zoom - cam.camY;
      if (Math.abs(px) > 0.425 * width || py < -0.31 * height || py > 0.4 * height) {
        p = {
          x: (cam.camX + Math.max(-0.33 * width, Math.min(0.33 * width, px))) / cam.zoom,
          y: (cam.camY + Math.max(-0.12 * height, Math.min(0.34 * height, py))) / cam.zoom,
        };
      }
      const fit = Math.max(
        0.27,
        Math.min(
          size,
          (0.43 * height + p.y * cam.zoom - cam.camY) / (335 * cam.zoom),
          (0.47 * width - Math.abs(p.x * cam.zoom - cam.camX)) / (180 * cam.zoom)
        )
      );
      add(at, 'star', p, fit, undefined, hue);
    };
    const fan = (at: number, count: number, step: number, size: number, hue?: number) => {
      const cam = this.shot(at, height);
      for (let i = 0; i < count; i++) {
        const k = i - (count - 1) * 0.5;
        const x = k * Math.min(step, (width * 0.76) / (count * cam.zoom));
        star(
          at + Math.abs(k) * 0.11,
          { x: start.x + x, y: start.y + Math.abs(k) * 25 },
          size * (i % 2 ? 0.88 : 1),
          hue
        );
      }
    };
    // Individual beats are timed in seconds. Lift and impact get a clear
    // silhouette before the street-by-street response reaches the skyline.
    const wave = (count: number, first: number, last: number, kind: Burst['kind'], size: number, chain = false) => {
      let previous: Burst | undefined;
      const slots = Math.min(count, near.length);
      for (let i = 0; i < slots; i++) {
        const u = slots === 1 ? 0.5 : i / (slots - 1);
        const at = first + (last - first) * u;
        if (longLine) {
          // The first flare starts beside the snatch. The flame front
          // works its way back down the street as the truck leaves.
          const x = start.x + (longLine.x - start.x) * (0.9 - 0.85 * u);
          const y = start.y + (longLine.y - start.y) * (0.9 - 0.85 * u);
          const score = (s: (typeof near)[number]) => Math.hypot(s.x - x, (s.y - y) * 1.28);
          near.sort((a, b) => score(a) - score(b));
        } else if (show === 'Act of God') {
          // Reserve room for the crown of the funnel, not just the point
          // where it meets the roof. Prefer consecutive lots within reach.
          const cam = this.shot(at, height);
          const from = previous ?? start;
          let best = Infinity,
            chosen = 0;
          for (const [j, site] of near.entries()) {
            const probe: Burst = { x: site.x, y: site.y, at, kind, size, hue: 0, target: site.b };
            this.world!.aim(probe, show);
            const x = probe.x * cam.zoom - cam.camX,
              y = probe.y * cam.zoom - cam.camY;
            const overflow = Math.max(
              0,
              Math.abs(x) + 171 * cam.zoom - width * 0.45,
              y - height * 0.38,
              371 * cam.zoom - y - height * 0.46
            );
            const cost = overflow * 14 + Math.hypot(probe.x - from.x, probe.y - from.y) + site.distance * 0.22;
            if (cost < best) {
              best = cost;
              chosen = j;
            }
          }
          near.unshift(...near.splice(chosen, 1));
        } else if (chain && previous) {
          const q = previous;
          const cost = (s: (typeof near)[number]) => s.distance * 0.47 + Math.hypot(s.x - q.x, s.y - q.y);
          const choices = near.slice(0, 4).sort((a, b) => cost(a) - cost(b));
          near.unshift(...near.splice(near.indexOf(choices[0]!), 1));
        }
        const site = near.shift()!;
        previous = add(at, kind, site, size * (0.86 + 0.3 * u), site.b);
      }
      if (show === 'Act of God' && slots > 1) {
        // The funnel travels continuously between roofs. Reserve a short
        // contact on each lot, then spend the remaining time crossing gaps.
        const beats = this.bursts;
        const legs = beats.slice(1).map((b, i) => Math.hypot(b.x - beats[i]!.x, b.y - beats[i]!.y));
        const distance = legs.reduce((sum, d) => sum + d, 0);
        if (distance > 0) {
          const travel = (last - first - 0.4 * legs.length) / distance;
          legs.forEach((d, i) => {
            beats[i + 1]!.at = beats[i]!.at + 0.4 + travel * d;
          });
        }
      }
    };
    const singleHit = (at: number, size: number, kind: Burst['kind']) =>
      add(at, kind, near[0] ?? start, size, near[0]?.b);
    switch (show) {
      case 'Fireworks':
        for (const s of [-1, 1])
          star(1.83 + s * 0.09, { x: start.x + 148 * s, y: start.y + 23 }, 0.8, s < 0 ? 0xff9152 : 0x53ecff);
        this.vista.slice(0, 10).forEach((p, i) => star(4.65 + i * 0.4, p, rng.range(0.85, 1.3)));
        fan(9, 5, 205, 1.53, 0xffc149);
        break;
      case 'Chain Reaction':
        wave(12, 4.21, 9.4, 'blast', 1.22, true);
        break;
      case 'Grand Finale':
        wave(7, 4.05, 6.58, 'blast', 1.08, true);
        // Place the airborne shells after the last charge has been fitted.
        // The opening shell comes directly from that charge.
        if (this.bursts.length) add(7.41, 'star', this.bursts.at(-1)!, 1.3, undefined, 0xffbd43);
        break;
      case 'Money Talks':
        wave(9, 4.18, 9.15, 'money', 1.34, true);
        break;
      case 'Storm Front':
        wave(6, 4.11, 9.1, 'arc', 1.5);
        break;
      case 'Grid Down':
        wave(10, 4.3, 9.22, 'arc', 0.95, true);
        break;
      case 'Victory Lap':
        wave(6, 1.28, 4.32, 'star', 0.6, true);
        // The chevron follows the dozer out, then unfurls across the
        // shot from the centre. Fit both its height and its wings after
        // the camera has reserved space for the street charges.
        break;
      case 'Aftermath':
        singleHit(8.76, 2.54, 'blast');
        break;
      case 'American Dream': {
        // Position the shells once at their respective breaks. Two red
        // bookends leave the extraction lane clear. Five pearls form
        // two peaks, then two tiers of blue open into the wider shot.
        const salute = (at: number, hue: number, u: number, v: number,
          radius: number, foot: number, ground: number) => {
          const cam = this.shot(at, height);
          const scale = Math.min(height, width*.59);
          const rise = Math.min(scale*radius, (.48 - Math.abs(u))*width*.87);
          const b = add(at, 'star', {
            x: (cam.camX + u*width) / cam.zoom,
            y: (cam.camY + v*height + rise) / cam.zoom,
          }, rise/(162*cam.zoom), undefined, hue);
          const launch = this.shot(at-1, height);
          b.mortar = {
            x: (launch.camX + foot*width) / launch.zoom,
            y: (launch.camY + ground*height) / launch.zoom,
          };
        };
        const side = Math.cos(dz.heading) >= Math.sin(dz.heading) ? 1 : -1;
        salute(1.82, 0xff4647, -.194*side, -.266, .174, -.133*side, .046);
        salute(1.91, 0xff3745, .317*side, -.235, .188, .163*side, -.067);
        salute(5.18, 0xfffbe6, 0, .081, .173, 0, .328);
        for (const d of [-1,1]) {
          salute(5.32, 0xfffbe6, d*.186, -.169, .181, d*.118, .11);
          salute(5.46, 0xfffbe6, d*.357, .081, .168, d*.206, .264);
          salute(8.57, 0x549aff, d*.086, -.338, .139, d*.032, .168);
          salute(8.72, 0x227dff, d*.132, .073, .187, d*.091, .242);
          salute(8.88, 0x55b4ff, d*.259, -.161, .171, d*.236, .17);
          salute(9.04, 0x358cff, d*.364, .103, .172, d*.304, .225);
        }
        break;
      }
      case 'Controlled Demolition':
        wave(7, 4.95, 9.14, 'dust', 0.99);
        break;
      case 'Insurance Nightmare':
        wave(8, 4.45, 8.67, 'claim', 1.2, true);
        break;
      case 'Wrong Address':
        singleHit(7.01, 1.86, 'blast');
        break;
      case 'Act of God':
        wave(8, 4.13, 9.26, 'dust', 1.18, true);
        break;
      case 'Sinkhole':
        wave(4, 4.44, 8.67, 'dust', 1.53);
        break;
      case 'Meteor Shower':
        wave(7, 4.47, 9, 'blast', 1.39);
        break;
      case 'Gas Leak':
        wave(10, 4.5, 9.14, 'blast', 1.28, true);
        break;
      case 'Domino Effect':
        wave(8, 4.36, 9.32, 'dust', 1.17, true);
        break;
      case 'The Big One':
        wave(9, 4.22, 9, 'dust', 1.27, true);
        break;
      case 'Hostile Takeover':
        wave(7, 4.78, 9.27, 'dust', 1.08);
        break;
      case 'Final Notice':
        singleHit(7.26, 2.65, 'dust');
        break;
      case 'Budget Cuts': {
        const site = near[0];
        if (site) {
          const n = Math.min(6, site.b.floors);
          for (let i = 0; i < n; i++) {
            const beat = add(4.58 + i * 0.76, 'dust', site, 1.06, site.b);
            this.world.aim(beat, show, site.b.floors - i - 1);
          }
          near.shift();
          if (n < 5) wave(5 - n, 4.58 + n * 0.76, 8.73, 'dust', 1);
        }
        break;
      }
      case 'Permit Denied': {
        const office = near.find((s) => /office|municipal|hall|civic/.test(s.b.archetypeId)) ?? near.at(-1);
        if (office) near.splice(near.indexOf(office), 1);
        wave(7, 4.19, 7.46, 'blast', 1.29, true);
        for (const [i, b] of this.bursts.entries())
          if (!(i % 2)) {
            b.kind = 'arc';
            this.world.aim(b, show);
          }
        add(8.9, 'dust', office ?? start, 2.7, office?.b);
        break;
      }
      case 'Full Clear': {
        fan(7.58, 7, 216, 1.69, 0xffc556);
        star(9.04, { x: start.x, y: start.y - 26 }, 2.65, 0xffedc4);
        // Keep the arc of the salute intact. Move just the launch foot
        // when a spectator stands on the projected trail at the curb.
        const crowd = (town.pedestrians?.people ?? []).filter(p => !p.inside)
          .map(p => worldToScreen(p.x, p.y, p.z));
        for (const b of this.bursts) {
          const dx = [0, -42, 42, -76, 76].find(offset => crowd.every(p =>
            Math.abs(p.x - b.x - offset) > 30 || p.y < b.y - 48 || p.y > b.y + 28));
          if (dx) b.mortar = { x: b.x + dx, y: b.y };
        }
        break;
      }
    }
    if (!this.bursts.length && show !== 'Grand Finale' && show !== 'Victory Lap') fan(6.5, 5, 152, 1.25);
    // Measure visibility against the planned shot rather than retargeting the
    // camera on each beat. Delay outliers to the first safe opening.
    for (const b of this.bursts) {
      // The funnel is fitted to the entire path below. Delaying an
      // individual contact would squeeze the following leg.
      if (!b.target || show === 'Act of God') continue;
      for (; b.at < 9.32; b.at += 1 / 30) {
        const c = this.shot(b.at - 0.21, height);
        if (Math.abs(b.x * c.zoom - c.camX) < width * 0.43 && Math.abs(b.y * c.zoom - c.camY) < height * 0.41) break;
      }
    }
    // Reserve a brief handoff between distant beats. Simply capping
    // each delayed hit at the same time makes paths teleport on the last frame.
    // Keep the original chain order. Fit any shortfall in the shot below.
    let deadline = show === 'Grand Finale' ? 6.92 : show === 'Victory Lap' ? 4.45 : 9.35;
    for (let i = this.bursts.length - 1; i >= 0; i--) {
      const b = this.bursts[i]!;
      if (!b.target) continue;
      b.at = Math.min(deadline, b.at);
      deadline = b.at - (show === 'Permit Denied' && b.kind === 'dust' ? 0.97 : show === 'Chain Reaction' ? 0.32 : 0.4);
    }
    this.bursts.sort((a, b) => a.at - b.at);
    const alarms = this.bursts.flatMap(beat => beat.target && (beat.kind !== 'star' || show === 'Victory Lap')
      ? [{ building: beat.target, at: beat.at - (show === 'Hostile Takeover' ? 3.5 : 1.75),
          radius: show === 'Hostile Takeover' ? 9 : beat.kind === 'blast' ? 8 : 5.5 }] : []);
    if (hit) alarms.push({ building: hit.building, at: this.flight.delay + 1.73, radius: 4.5 });
    if (alarms.length) this.evacuation = town.pedestrians?.scatterPreview(this.world.view, alarms);
    if (this.bursts.some((beat) => beat.kind === 'blast')) this.world.reserveTargets(this.bursts);
    // Guarantee that the furthest contact fits, even on a narrow phone
    // or when the only standing target is several blocks from the player.
    for (const b of this.bursts) {
      const p = this.progress(Math.max(0.1, b.at - 0.08));
      const x = startX + (this.focus.x - startX) * p,
        y = startY + (this.focus.y - startY) * p;
      const margin = this.show === 'Act of God' ? 162 : b.kind === 'dust' && b.size > 2 ? 145 : 18;
      const span = Math.max(
        (Math.abs(b.x - x) + margin) / (0.47 * width),
        this.show === 'Act of God' ? (y - b.y + 377) / (0.465 * height) : 0,
        // Reserve the rise of the fireball, including the earlier police
        // station hit while the camera is still opening in Grand Finale.
        this.show === 'Chain Reaction' || (this.show === 'Grand Finale' && b.kind === 'blast')
          ? (y - b.y + (show === 'Grand Finale' ? 176 : 285)) / (0.455 * height) : 0,
        (Math.abs(b.y - y) + margin * 0.45) / (0.435 * height)
      );
      const inv = (span - (1 - p) / camera.zoom) / p;
      if (inv > 0) this.wide = Math.min(this.wide, 1 / inv);
    }
    if (show === 'Aftermath' && this.bursts[0]?.target) {
      const b = this.bursts[0];
      // Test both ends of the lead-in. Each corner of the sign and
      // drum travels a straight path between those two projected points.
      for (const t of [b.at - 3.49, b.at, b.at + .6]) {
        const p = this.progress(t);
        const x = startX + (this.focus.x - startX)*p;
        const y = startY + (this.focus.y - startY)*p;
        const span = Math.max(
          (x - b.x + 194) / (.46*width),
          (b.x - x + (t > b.at ? 245 : 100)) / (.46*width),
          (b.y - y + 42) / (.455*height),
          (y - b.y + 171) / (.45*height)
        );
        const inv = (span - (1 - p)/camera.zoom)/p;
        if (inv > 0) this.wide = Math.min(this.wide, 1/inv);
      }
    }
    this.world.shareDebris(alarms.map(a => a.building));
    if (show === 'Victory Lap') {
      // Put each mortar on the visible roof, or on the near apron where
      // the roof would put the firework outside the picture. The contact
      // cell used to release the supports stays in place.
      let i = 0;
      const sequence = [0x71ffbb, 0xffbe43, 0x5debff, 0xffcc60, 0xff5473, 0x70e6ff];
      for (const beat of this.bursts) {
        const b = beat.target;
        if (!b || beat.kind !== 'star') continue;
        beat.hue = sequence[i++] ?? beat.hue;
        const c = this.shot(beat.at, height);
        const launch = this.shot(beat.at - .57, height);
        const floor = b.cells.reduce((n, cell) => cellPresent(cell) ? Math.max(n, cell.floor + 1) : n, 0);
        const w = b.w * b.cellSize, d = b.d * b.cellSize;
        // placeRoofHeight is a culling volume. On the booths it includes
        // seven metres of empty sky and can force a launch onto the apron.
        const flat = b.archetypeId === 'bmo-booth' || b.archetypeId === 'bmo-club';
        const trim = flat ? .45 : b.placeRoofHeight ?? .45;
        const deck = worldToScreen(b.x + w/2,b.y + d/2,
          b.elev + floor * FLOOR_Z + (floor === b.floors ? trim : 0));
        const apron = worldToScreen(b.x + w + 1.1, b.y + d + 1.1, b.elev);
        const room = (q: typeof deck) => Math.min(
          (.46 * height + q.y * c.zoom - c.camY) / 290,
          (.48 * width - Math.abs(q.x * c.zoom - c.camX)) / 172
        );
        const p = room(deck) > .032 * height / 160 &&
            Math.abs(deck.x*launch.zoom-launch.camX) < width*.47 ? deck : apron;
        beat.x = p.x;
        beat.y = p.y;
        beat.size = Math.max(.28, Math.min(beat.size * 1.46, room(p)/c.zoom));
        beat.ascent = .57;
      }
      for (const k of [0, -1, 1, -2, 2]) {
        const wing = Math.abs(k);
        const at = 8.99 + wing * .22;
        const c = this.shot(at, height);
        const x = k * width * .165;
        const y = height * (-.039 + wing * .107);
        const r = Math.min(height * (.219 - .022 * wing), width * (.16 - .018 * wing));
        const beat = add(at, 'star', { x: (c.camX+x)/c.zoom, y: (c.camY+y)/c.zoom },
          r / (162 * c.zoom), undefined, [0xffbf46,0x69efff,0xff6850][wing]!);
        beat.ascent = .76;
      }
    }
    if (show === 'Grand Finale') {
      // A row of paired mortars opens from the centre. Set the spread
      // in the final shot, then keep each launch fixed in world space.
      const shell = (at: number, x: number, y: number, radius: number, hue: number) => {
        const c = this.shot(at, height);
        star(at, { x: (c.camX + width * x) / c.zoom, y: (c.camY + height * y) / c.zoom },
          Math.min(width / 1.72, height) * radius / (160 * c.zoom), hue);
      };
      const opener = this.bursts.find(b => b.kind === 'star');
      if (opener) {
        const c = this.shot(opener.at, height);
        const headroom = .44 * height + opener.y * c.zoom - c.camY;
        const edge = .48 * width - Math.abs(opener.x * c.zoom - c.camX);
        opener.size = Math.max(.27, Math.min(.132 * height / 160, headroom / 333, edge / 175) / c.zoom);
        opener.ascent = Math.min(1, opener.at - this.bursts.at(-2)!.at);
      }
      const pairs = [[0xff6155, 0x72eaff], [0x63fed9, 0xffc344], [0xff8eba, 0x88adff], [0xffb54f, 0x63ffd2]];
      pairs.forEach(([left, right], i) => {
        const at = 7.45 + (i + 1) * .38;
        const x = (i + 1) * .089;
        const y = -.143 + .102 * i;
        const r = .116 + .012 * i;
        shell(at, -x, y, r, left!);
        shell(at, x, y, r, right!);
      });
      shell(9.27, 0, -.009, .221, 0xffc04f);
      shell(9.38, -.202, .041, .19, 0xff8ef1);
      shell(9.38, .202, .041, .19, 0x69e3ff);
    }
    if (
      ['Gas Leak', 'Grid Down', 'Hostile Takeover', 'The Big One', 'Act of God', 'Sinkhole', 'Wrong Address'].includes(
        show
      )
    ) {
      const roads = town.network.segments.filter((s) => !s.supportLost && s.points.length > 1);
      const streets = roads.filter(r => r.layer === 0 && r.roadClass !== 'driveway');
      const routes = show === 'Grid Down' || (show === 'Hostile Takeover' && streets.length) ? streets : roads;
      for (const beat of this.bursts) {
        const b = beat.target;
        if (!b) continue;
        const x = show === 'Wrong Address' ? dz.x : b.x + (b.w * b.cellSize) / 2,
          y = show === 'Wrong Address' ? dz.y : b.y + (b.d * b.cellSize) / 2;
        let best = Infinity;
        for (const road of routes) {
          const p = projectPointToPolyline(road.points, x, y);
          const streetApproach = show === 'Grid Down' || show === 'Hostile Takeover' || show === 'Gas Leak' || show === 'The Big One';
          const behind = p.x < b.x + b.w * b.cellSize && p.y < b.y + b.d * b.cellSize;
          const cost = p.dist + (streetApproach && behind ? 13 : 0);
          if (cost >= best) continue;
          best = cost;
          beat.road = {
            ...p,
            points: road.points,
            width: road.width,
            length: Math.max(1, polylineLength(road.points)),
          };
        }
        if (beat.road && show === 'Grid Down') {
          const r = beat.road;
          const nx = -Math.sin(r.heading), ny = Math.cos(r.heading);
          const side = (x - r.x) * nx + (y - r.y) * ny >= 0 ? 1 : -1;
          const curb = side * (r.width / 2 + .22);
          const foot = { x: r.x + nx * curb, y: r.y + ny * curb, elev: r.elev };
          const p = worldToScreen(foot.x, foot.y, foot.elev);
          // A shared pole can only blow once. Keep later taps on the same
          // feeder, several metres down the curb.
          if (this.bursts.some(a => a.lamp && Math.hypot(a.lamp.foot.x-foot.x, a.lamp.foot.y-foot.y) < 2.6)) {
            const offset = r.t < .5 ? 3 : -3;
            foot.x += offset * ny;
            foot.y -= offset * nx;
            Object.assign(p, worldToScreen(foot.x, foot.y, foot.elev));
          }
          beat.lamp = { foot, head: { x: p.x + (curb * (nx-ny) > 0 ? -14 : 14), y: p.y - 58 } };
        }
        if (beat.road && (show === 'Gas Leak' || show === 'The Big One')) this.world!.aim(beat, show);
        if (show === 'Hostile Takeover' && beat.road) {
          const route = (entry: NonNullable<Burst['entry']>) => planConvoy(beat.road!, entry, b.elev, routes);
          this.world!.aim(beat, show, undefined, route);
          if (beat.entry) {
            const at = route(beat.entry);
            // Use spare runway before the timed approach. Short streets
            // clamp at the first point, so don't start a stationary wake.
            const start = at(-3.5), earlier = at(-4.25);
            const lead = 3.5 + Math.min(.75, Math.hypot(start.x-earlier.x, start.y-earlier.y) / 17);
            beat.convoyLead = lead;
            // Stagger a crossing without moving either end of the approach,
            // or changing velocity as the blade reaches the shopfront.
            let bestGap = -1;
            for (const skew of [0, -.19, .19, -.32, .32]) {
              const drive = (t: number) =>
                at(skew && t < 0 && t > -3.5 ? t + skew * Math.sin(Math.PI*t/3.5)**2 : t);
              let gap = 3.65;
              for (const other of this.bursts) {
                if (other === beat || !other.convoy) continue;
                for (let k = -Math.floor(24 * lead); k <= 0; k++) {
                  const t = k/24, elapsed = beat.at + t - other.at;
                  if (elapsed <= -(other.convoyLead ?? 3.5)) continue;
                  const d = drive(t), q = other.convoy(elapsed);
                  gap = Math.min(gap, Math.hypot(d.x-q.x, d.y-q.y));
                }
              }
              if (gap > bestGap) {
                bestGap = gap;
                beat.convoy = drive;
              }
              if (gap >= 3.65) break;
            }
          }
        }
      }
    }
  }

  get stamp() {
    return this.age >= this.duration - (this.reduced ? 1 : 1.45);
  }
  get done() {
    return this.age >= this.duration;
  }
  get skippable() {
    return this.age > (this.failure ? 0.8 : 1.65);
  }

  skip() {
    this.age = this.duration;
    this.flight?.skip();
    this.sounded = this.bursts.length;
    this.stamped = true;
  }

  step(dt: number, audio: AudioBus) {
    this.age = Math.min(this.duration, this.age + dt);
    this.flight?.step(this.age, audio);
    this.evacuation?.advance(this.age);
    const elapsed = this.age < 1.65 ? dt * 0.28 : dt;
    if (this.world) {
      this.world.step(elapsed);
      if (
        !this.reduced &&
        this.show !== 'Mile Zero' &&
        !(this.show === 'Permit Denied' && this.age > 8.45 && this.age < 9)
      )
        audio.debrisBed(this.world.view, this.world.driver);
    } else this.particles.step(elapsed);
    if (this.age >= this.thunder) {
      audio.noiseBurst(0.85, 0.32, 105);
      this.thunder = Infinity;
    }
    let played = false;
    while (this.sounded < this.bursts.length && this.bursts[this.sounded].at <= this.age) {
      const b = this.bursts[this.sounded++];
      this.world?.strike(b, this.show);
      if (b.kind === 'arc' && this.show === 'Storm Front' && !this.reduced)
        this.thunder = Math.min(this.thunder, this.age + 0.24);
      if (played || this.reduced) continue;
      if (this.failure && b.kind === 'arc') {
        audio.blip(b.at < 0.5 ? 85 : 51, 0.19, 0.13, 'triangle');
        audio.noiseBurst(0.57, 0.11, 2660);
        audio.electricSnap(0.32);
      } else if (this.failure && b.kind === 'dust') audio.noiseBurst(0.89, 0.11, 173);
      else if (b.kind === 'blast') {
        audio.fireball(b.size);
        if (!this.failure) audio.noiseBurst(0.62, 0.115, 185, 0.29);
      } else if (b.kind === 'dust' && b.size > 2) audio.permitStamp();
      else if (b.kind === 'arc') audio.electricSnap(1);
      else if (b.kind === 'star') {
        audio.noiseBurst(0.22, 0.14, 600);
        audio.blip(95, 0.12, 0.14, 'sine');
      } else if (b.kind === 'dust') {
        if (this.show === 'Controlled Demolition')
          for (let i = 0; i < 4; i++) audio.noiseBurst(0.095, 0.16, 1450 - i * 240, i * 0.067);
        audio.collapse(0.65);
      } else audio.cash();
      played = true;
    }
    if (this.stamp && !this.stamped) {
      if (
        this.world &&
        !this.reduced &&
        !this.failure &&
        this.show !== 'Mile Zero' &&
        this.show !== 'Final Notice' &&
        this.show !== 'Permit Denied'
      ) {
        audio.noiseBurst(0.28, 0.18, 90);
      }
      if (this.show !== 'Final Notice' && this.show !== 'Permit Denied' && this.show !== 'Mile Zero')
        audio.permitStamp();
      this.stamped = true;
    }
  }

  private progress(t: number) {
    if (this.show === 'Mile Zero') return smooth((t - 0.3) / 3.85);
    return this.expand * smooth((t - 0.24) / 3.88) + (1 - this.expand) * smooth((t - 2.45) / 6.97);
  }

  // Interpolating visible width and world centre together gives every fixed
  // point one straight path. The deck opens downwards on the first frame.
  private shot(t: number, height: number): Camera {
    const s = this.start;
    const shift = (height - this.firstHeight) * 0.5;
    if (this.reduced) return s;
    if (this.failure) return { ...s, camY: s.camY + shift };
    const a = this.progress(t);
    const zoom = 1 / ((1 - a) / s.zoom + a / this.wide);
    return {
      zoom,
      camX: ((s.camX / s.zoom) * (1 - a) + this.focus.x * a) * zoom,
      camY: (((s.camY + shift) / s.zoom) * (1 - a) + this.focus.y * a) * zoom,
    };
  }

  frame(camera: Camera, _width: number, height: number) {
    const { camX, camY, zoom } = this.shot(this.age, height);
    this.frameZoom = camera.zoom = zoom;
    this.frameTop = (camY - height / 2) / zoom;
    camera.camX = camX;
    camera.camY = camY;
  }
}
