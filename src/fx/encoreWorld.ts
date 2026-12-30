import { stepVehicle, stepDetached } from '../vehicle/runtime';
import { shakeTree, stepTrees } from '../sim/trees';
import { spawnStructurePiece, processRuptures, spawnFixtureFrags } from '../sim/worldSim';

import type { Town } from '../world/town';
import type { Dozer } from '../vehicle/dozer';
import type { ParticlePool } from './particles';
import type { Burst, Show } from './encore';
import { applyCellDamage, startFall, stepFallingCell, stepStructures } from '../structure/building';
import { applyCoreImpact } from '../sim/coreImpact';
import { ensureCollapsedSite } from '../structure/site';
import { cellCenter, cellPresent, type Building, type WorldEvent } from '../structure/types';
import { armFuse, blackout, hazardsOf, lightGroundFire } from '../sim/fuse';
import { igniteCell, stepHazards } from '../sim/hazards';
import { includeFireNeighbors } from '../sim/spread';
import { worldToScreen } from '../world/iso';

/** Only the local cast can take damage. Shared scenery is never passed to a simulation step. */
export class EncoreWorld {
  readonly view: Town;
  // Some landmark painters identify the front roof by deck identity. Keep its
  // source for a read-only lookup until the corresponding deck is breached.
  readonly sources = new WeakMap<Building, Building>();
  readonly sim: Town;
  readonly driver: Dozer;
  // Cells breached during play leave an empty opening before the rest
  // of their frame falls. The blast in the replay ejects it immediately.
  private readonly struck = new Set<Building>();
  private readonly intactCrowns = new Map<Building, { dx: number; dy: number }>();
  private release(b: Building) {
    for (const c of b.cells) if (c.state === 'breached' && !c.unsupportedTime)
      startFall(b,c,this.fx,this.events);
  }
  private readonly landingFires = new WeakMap<Building, () => void>();
  private stormHits = new Map<Building, number>();
  // Keep neighboring storefronts standing until the traveling fuse arrives.
  private readonly reserved = new Set<Building>();
  reserveTargets(beats: Burst[]) {
    for (const beat of beats) if (beat.target) this.reserved.add(beat.target);
  }
  // Keep the existing wreckage in place. Share the replay's 240 new
  // bodies between the featured lots, including the last rooftop strike.
  private readonly allotments = new Map<Building, number>();
  private bodyLimit = 240;
  shareDebris(sites: Building[]) {
    const unique = new Set(sites);
    this.bodyLimit = this.sim.rubble.length + 240;
    if (unique.size < 2) return;
    for (const b of unique) this.allotments.set(b, Math.floor(240 / unique.size));
  }

  private lot(x: number, y: number) {
    let nearest: Building | undefined;
    let distance = 16;
    for (const b of this.allotments.keys()) {
      const dx = Math.max(0, b.x-x, x-b.x-b.cellSize*b.w);
      const dy = Math.max(0, b.y-y, y-b.y-b.cellSize*b.d);
      const d = dx*dx + dy*dy;
      if (d < distance) {
        nearest = b;
        distance = d;
        if (!d) break;
      }
    }
    return nearest;
  }

  private events: WorldEvent[] = [];
  private carry = 0;
  private ticks = 0;
  private treeLandings = new WeakMap<Town['props'][number], number>();
  crownOpacity(p: Town['props'][number]) {
    const tick = this.treeLandings.get(p);
    if (tick === undefined) return 1;
    const t = Math.min(1, (this.ticks - tick) / 18);
    return 1 - t*t*(3-2*t);
  }
  // Panels can touch down by the dozen in the same solver step.
  // Let their final fragments emerge from the impact dust over several ticks.
  private fragmentLandings = new WeakMap<Town['rubble'][number], number>();
  fragmentOpacity(r: Town['rubble'][number]) {
    const at = this.fragmentLandings.get(r);
    if (at === undefined) return 1;
    const t = Math.min(1, (this.ticks-at)/(9 + (r.seed & 3)));
    return t*t*(3-2*t);
  }
  private siteStarts = new WeakMap<Building, number>();

  // The site is already underneath the ground floor. Blend the two over
  // the settling dust, independent of the display refresh rate.
  settledAge(b: Building) {
    const tick = this.siteStarts.get(b);
    return tick === undefined ? 0 : (this.ticks - tick) / 60;
  }
  remainingFloor(b: Building) {
    if (b.coreCollapse) return 0;
    const start = this.siteStarts.get(b);
    if (start === undefined) return 0;
    const t = Math.min(1, (this.ticks - start) / 21);
    return (1 - t) * (1 - t) * (1 + 2 * t);
  }
  private delayed: { wait: number; run: () => void }[] = [];
  private embers: { x: number; y: number; z: number; life: number }[] = [];

  constructor(
    town: Town,
    dz: Dozer,
    targets: Building[],
    private fx: ParticlePool
  ) {
    this.driver = { ...dz };
    // Paint callbacks are not structured-cloneable. Preserve the cell/grid aliasing
    // inside each building and reattach its read-only drawing hooks afterwards.
    // Finish buildings already giving way even when their last intact cell is gone.
    const active = new Set(targets);
    for (const b of town.buildings) {
      if (!b.retired && (b.structureDirty || b.roofDirty || b.coreCollapse?.phase === 'falling')) active.add(b);
    }
    for (const b of town.loose?.opened.values() ?? []) active.add(b);
    for (const f of town.hazards?.fires ?? []) active.add(f.building);
    for (const b of town.hazards?.tanks ?? []) active.add(b);
    includeFireNeighbors(town, active);
    const originals = [...active];
    const copies = originals.map(({ placeRoof, placeWall, placeFixture, placeModel, wallFrame, ...data }) => ({
      ...structuredClone(data),
      placeRoof,
      placeWall,
      placeFixture,
      placeModel,
      wallFrame,
    }));
    copies.forEach((b, i) => {
      this.sources.set(b, originals[i]!);
      this.prepareReplay(b);
    });
    const cast = new Map(originals.map((b, i) => [b, copies[i]!]));
    const props = town.props.map(({ drawSiteProp, ...data }) => ({ ...structuredClone(data), drawSiteProp }));
    const vehicles = structuredClone(town.vehicles);
    for (const vehicle of vehicles) {
      vehicle.control = undefined;
      vehicle.autonomous = false;
    }
    const pile = town.pile.grow(town.pile.cols * town.pile.cell, town.pile.rows * town.pile.cell);
    this.view = {
      ...town,
      buildings: town.buildings.map((b) => cast.get(b) ?? b),
      props,
      features: town.features.map((f) => (f.kind === 'field' ? { ...f, churn: f.churn.slice() } : f)),
      vehicles,
      trees: { moving: props.filter((p) => p.tree && (p.tree.sway > 0 || p.tree.fall !== undefined)) },
      shallowWater: town.shallowWater?.fork(),
      ottawaLocks: town.ottawaLocks?.fork(),
      water: town.water?.fork(),
      yardBreaks: structuredClone(town.yardBreaks ?? []),
      pile,
      rubble: structuredClone(town.rubble),
      presentationDebrisId: -1,
      exhibit: town.exhibit
        ? { ...town.exhibit, targets: town.exhibit.targets.map((b) => cast.get(b) ?? b) }
        : undefined,
      hazards: undefined,
      marks: [...town.marks],
      collapsedSites: [...town.collapsedSites],
    };
    const h = hazardsOf(this.view);
    this.view.loose = town.loose?.fork(this.view, cast);
    if (town.hazards) {
      const src = town.hazards;
      h.burn = structuredClone(src.burn);
      h.flash = src.flash;
      h.flashTint = src.flashTint;
      h.cursor = src.cursor;
      Object.assign(h.rng, src.rng);
      for (const b of src.tanks) h.tanks.add(cast.get(b)!);
    }
    this.sim = { ...this.view, buildings: copies };
    for (const fire of town.hazards?.fires ?? []) {
      const building = cast.get(fire.building);
      const cell = building?.grid[fire.cell.floor]?.[fire.cell.gx]?.[fire.cell.gy];
      if (building && cell) h.fires.push({ ...fire, building, cell });
    }
    h.fuses = structuredClone(town.hazards?.fuses ?? []);
    h.pools = structuredClone(town.hazards?.pools ?? []);
    h.blackouts = structuredClone(town.hazards?.blackouts ?? []);
  }

  private prepareReplay(b: Building) {
    b.victoryReplay = true;
    for (const panel of b.roofs) {
      // Avoid changing the pose of a panel already in flight on entry.
      if (panel.floor && !panel.bay && panel.state !== 'falling') panel.freeDrop = true;
    }
  }

  private sunk = new Map<Town['vehicles'][number], { x: number; y: number; age: number; z: number }>();
  private lastTrack?: { x: number; y: number };
  tracks(x: number, y: number, a: number) {
    const p = this.lastTrack;
    if (p && Math.hypot(x - p.x, y - p.y) < 0.42) return;
    this.lastTrack = { x, y };
    for (const offset of [-0.72, 0.72]) {
      this.view.marks.push({
        kind: 'tire',
        material: 'metal',
        x: x - Math.sin(a) * offset,
        y: y + Math.cos(a) * offset,
        heading: a,
        w: 1.3,
        d: 0.32,
        seed: this.ticks,
        alpha: 0.39,
      });
    }
    this.fx.radialDust(x - Math.cos(a), y - Math.sin(a), 0.72, 3);
  }

  /** Aim lead-ins at the same physical contact as the later strike. */
  aim(burst: Burst, show: Show, storey?: number,
    route?: (entry: NonNullable<Burst['entry']>) => NonNullable<Burst['convoy']>) {
    const b = burst.target;
    if (!b) return;
    const fromTop = burst.kind === 'arc' || ['Budget Cuts', 'Meteor Shower', 'Act of God'].includes(show);
    const live = b.cells.filter(cellPresent);
    if (!live.length) return;
    const floor =
      storey !== undefined && live.some((c) => c.floor === storey)
        ? storey
        : live.reduce((a, c) => (fromTop ? Math.max(a, c.floor) : Math.min(a, c.floor)), live[0]!.floor);
    const layer = live.filter((c) => c.floor === floor);
    let c = layer[Math.floor(layer.length / 2)]!;
    if (show === 'Aftermath') {
      c = layer.reduce((front, v) => (v.gx + v.gy > front.gx + front.gy ? v : front));
    } else if (
      show === 'Domino Effect' ||
      (burst.road && ['Hostile Takeover', 'The Big One', 'Gas Leak'].includes(show))
    ) {
      // Screen-space effects cannot be hidden by a facade. Break the
      // visible length of wall facing the approach, at ground level.
      const road = burst.road;
      // Keep the blade and the outside track clear through the turn.
      const obstacles = show === 'Hostile Takeover' && road
        ? this.view.props.filter(o => !o.broken && o.x >= b.x-1 && o.y >= b.y-1 &&
          o.x <= b.x + b.w*b.cellSize + 10 && o.y <= b.y + b.d*b.cellSize + 10)
        : [];
      const score = (v: typeof c) => {
        const p = cellCenter(b, v);
        const distance = road ? Math.hypot(road.x - p.x, road.y - p.y) : Math.abs(v.gx + 0.5 - b.w * 0.5);
        if (!v.exterior.south && !(road && v.exterior.east)) return distance + b.w + b.d + 10;
        const east = v.exterior.east && (!v.exterior.south || (road && road.x-p.x > road.y-p.y));
        if (!route || !road) return distance;
        if ((east ? road.x-p.x : road.y-p.y) < b.cellSize/2) return distance + 20;
        if (!obstacles.length) return distance;
        const at = route({ x: p.x + (east ? b.cellSize/2 : 0), y: p.y + (east ? 0 : b.cellSize/2), east: !!east });
        let penalty = 0;
        for (let k = -20; k <= 6; k++) {
          const d = at(k/20), cos = Math.cos(d.heading), sin = Math.sin(d.heading);
          for (const o of obstacles) {
            const dx = o.x-d.x, dy = o.y-d.y;
            const gap = Math.max(Math.abs(dx*cos + dy*sin - .14) - 1.4, Math.abs(dy*cos - dx*sin) - 1.03);
            penalty = Math.max(penalty, .76 - gap);
          }
        }
        return distance + penalty * 6;
      };
      let best = Infinity;
      for (const v of layer) {
        const cost = score(v);
        if (cost < best) {
          best = cost;
          c = v;
        }
      }
    }
    burst.contact = { gx: c.gx, gy: c.gy, floor };
    const p = cellCenter(b, c);
    // The whole bed of rubber hits the lot. Keep the contact cell for
    // damage ordering, but register the artwork to the floor it crushes.
    if (burst.kind === 'dust' && (show === 'Final Notice' || show === 'Permit Denied' || show === 'Sinkhole')) {
      p.x = b.x + (b.w * b.cellSize) / 2;
      p.y = b.y + (b.d * b.cellSize) / 2;
    }
    if (show === 'Domino Effect' || (burst.road && ['Hostile Takeover', 'The Big One', 'Gas Leak'].includes(show))) {
      const east = c.exterior.east && (!c.exterior.south ||
        (show === 'Hostile Takeover' && burst.road && burst.road.x - p.x > burst.road.y - p.y));
      if (east) p.x += 0.5 * b.cellSize;
      else if (c.exterior.south) p.y += 0.5 * b.cellSize;
      if (show === 'Hostile Takeover') burst.entry = { x: p.x, y: p.y, east: !!east };
    }
    Object.assign(burst, worldToScreen(p.x, p.y, b.elev + (fromTop ? p.z + 1.12 : 0.15)));
    if (burst.kind === 'arc' || show === 'Act of God') {
      // Ground fire is tied to this same column, even if the slab falls.
      burst.landing = worldToScreen(p.x, p.y, b.elev);
    } else if (show === 'Domino Effect') {
      burst.landing = worldToScreen(p.x, p.y, b.elev + 2.35 * b.floors);
    }
  }

  strike(burst: Burst, show: Show) {
    const b = burst.target;
    if (!b) return;
    this.reserved.delete(b);
    this.struck.add(b);
    const live = b.cells.filter(cellPresent);
    if (!live.length) return;
    const arc = burst.kind === 'arc';
    const overhead = arc || show === 'Budget Cuts' || show === 'Act of God' || show === 'Meteor Shower';
    const floor = live.reduce((n, c) => (overhead ? Math.max(n, c.floor) : Math.min(n, c.floor)), live[0]!.floor);
    const layer = live.filter((c) => c.floor === floor);
    const hit =
      layer.find((c) => c.gx === burst.contact?.gx && c.gy === burst.contact.gy) ??
      layer[Math.floor(layer.length * 0.5)]!;
    const p = cellCenter(b, hit);
    if (b.archetypeId === 'bmo-palace' && !b.crownMotion && !this.intactCrowns.has(b) &&
        b.roofs.every(r => r.state === 'intact' && !r.sag)) {
      const dx = b.x + b.w*b.cellSize/2 - p.x;
      const dy = b.y + b.d*b.cellSize/2 - p.y;
      this.intactCrowns.set(b, Math.abs(dx) > Math.abs(dy) ?
        { dx: Math.sign(dx), dy: 0 } : { dx: 0, dy: Math.sign(dy) || -1 });
    }
    const meteor = show === 'Meteor Shower';
    if (show === 'Act of God' || meteor) {
      // A tower has a single load-bearing shell. Release its base,
      // keeping the unbroken storeys attached as it sinks.
      if (b.coreCollapse && b.coreCollapse.phase === 'standing') {
        const def = b.coreCollapse.definition;
        b.coreCollapse.definition = {
          ...def,
          // A punctured tower needs fewer damaged supports to topple.
          // Leave the other bays attached to the falling shell.
          capacityThreshold: meteor ? Math.max(.82, def.capacityThreshold) : def.capacityThreshold,
          warningDuration: .12, duration: Math.min(def.duration, 1.12 + .05*b.floors),
        };
      }
      // The tornado pulls the columns sideways in its wake. The meteor
      // punches a hole first, then drives the fracture down and out.
      // Otherwise a quarter of the roof carries the entire shell forever.
      for (const c of live) {
        if (b.coreCollapse && (c.floor > 0 || !b.coreCollapse.definition.supports.some(p => p.x === c.gx && p.y === c.gy))) continue;
        const dx=c.gx-hit.gx, dy=c.gy-hit.gy;
        const span=Math.hypot(dx/b.w,dy/b.d);
        const spin = Math.atan2(dy, dx) + (meteor ? 0 : 1.24);
        const depth = floor - c.floor;
        const wait = meteor ? .055 + .25*span + Math.min(.47, depth*.102)
          : .11 + .31*span + Math.min(.37, depth*.087);
        this.delayed.push({
          wait,
          run: () => {
            if (meteor && b.coreCollapse && b.coreCollapse.phase !== 'standing') return;
            if (!cellPresent(c)) return;
            applyCellDamage(b, c, 1e5, Math.cos(spin), Math.sin(spin), this.fx, this.events);
            // An outer bay may already be sagging when the shock reaches
            // it. Don't hide its wall for the normal breach grace period.
            if (meteor && c.state === 'breached') startFall(b, c, this.fx, this.events);
          },
        });
      }
    }
    if (show === 'Sinkhole') {
      // The street caves in first. Pull the walls down towards the
      // opening, releasing the bays further away a fraction later.
      if (b.coreCollapse && b.coreCollapse.phase === 'standing') {
        const def = b.coreCollapse.definition;
        b.coreCollapse.definition = { ...def, warningDuration: .09, duration: Math.min(1.09,def.duration) };
      }
      for (const c of live) {
        if (b.coreCollapse && c.floor > floor) continue;
        const dx=hit.gx-c.gx, dy=hit.gy-c.gy;
        const span=Math.hypot(dx/b.w,dy/b.d);
        const wait=.25*span + Math.min(.48,.096*(c.floor-floor));
        const angle=Math.atan2(dy,dx);
        const drop = () => {
          if (!cellPresent(c)) return;
          // A breached cell may already have lost its support. Start
          // its fall now to avoid an invisible bay for the next .85s.
          c.lastHitNx=Math.cos(angle);
          c.lastHitNy=Math.sin(angle);
          startFall(b,c,this.fx,this.events);
          c.fallDx=c.lastHitNx;
          c.fallDy=c.lastHitNy;
        };
        if (wait === 0) drop();
        else this.delayed.push({wait, run:drop});
      }
      const car = this.sim.vehicles
        .filter((v) => !this.sunk.has(v) && v.routeStatus === 'parked')
        .sort((a, b) => Math.hypot(a.x - p.x, a.y - p.y) - Math.hypot(b.x - p.x, b.y - p.y))[0];
      if (car && Math.hypot(car.x - p.x, car.y - p.y) < 13) this.sunk.set(car, { x: p.x, y: p.y, age: 0, z: car.elev });
    }
    if (
      show === 'Controlled Demolition' ||
      show === 'Final Notice' ||
      (show === 'Permit Denied' && burst.kind === 'dust')
    ) {
      const stamp = show !== 'Controlled Demolition';
      this.view.marks.push({
        kind: stamp ? 'scrape' : 'dust',
        x: stamp ? b.x + (b.w * b.cellSize) / 2 : p.x,
        y: stamp ? b.y + (b.d * b.cellSize) / 2 : p.y,
        w: stamp ? 7 : b.w * b.cellSize,
        d: stamp ? 3.5 : b.d * b.cellSize,
        heading: 0,
        seed: this.ticks,
        material: 'concrete',
        alpha: 0.86,
        tint: stamp ? 0x862e22 : 0x9d8566,
      });
      this.view.visualRevision++;
    }
    // A charged seam fails below each arc a moment after roof ignition.
    if (show === 'Storm Front' && floor > 0) {
      const below = live.find((c) => c.floor === floor - 1 && c.gx === hit.gx && c.gy === hit.gy);
      if (below)
        this.delayed.push({
          wait: 0.64,
          run: () => {
            if (cellPresent(below)) applyCellDamage(b, below, 1e5, 0, 1, this.fx, this.events);
          },
        });
    }
    const strip = show === 'Act of God' && b.coreCollapse;
    const radius = Math.max(2, Math.ceil(layer.length * (strip ? .19 : meteor ? .36 : arc ? .32 : .75)));
    layer.sort((a, c) => Math.hypot(a.gx - hit.gx, a.gy - hit.gy) - Math.hypot(c.gx - hit.gx, c.gy - hit.gy));
    const all =
      show === 'Controlled Demolition' ||
      show === 'Budget Cuts' ||
      show === 'Final Notice' ||
      (show === 'Permit Denied' && burst.kind === 'dust') ||
      show === 'Domino Effect';
    const hits = this.stormHits.get(b) ?? 0;
    if (arc) this.stormHits.set(b, hits + 1);
    const count = show === 'Sinkhole' ? 0 : all || (arc && hits > 0) ? layer.length : radius;
    for (const [i, c] of layer.entries()) {
      const point = cellCenter(b, c);
      const angle = Math.atan2(point.y - p.y, point.x - p.x);
      if (i < count) {
        if (show === 'Controlled Demolition' || show === 'Domino Effect') {
          // Start at the charge pair or the leading wall. Leave the back
          // columns carrying the load until the third pulse.
          const wave =
            show === 'Controlled Demolition'
              ? Math.floor(3 * Math.abs((c.gx + 0.5) / b.w - 0.5) * 2)
              : Math.floor((3 * (c.gy + 0.5)) / b.d);
          if (wave > 0) {
            this.delayed.push({
              wait: 0.085 * wave,
              run: () => {
                if (cellPresent(c)) applyCellDamage(b, c, 1e5, Math.cos(angle), Math.sin(angle), this.fx, this.events);
              },
            });
            continue;
          }
        }
        applyCellDamage(b, c, 1e5, Math.cos(angle), Math.sin(angle), this.fx, this.events);
        if (i < 8)
          this.fx.plume(c.material, point.x, point.y, point.z, Math.cos(angle), Math.sin(angle), burst.size, 3, true);
      } else if (burst.kind === 'claim' || (burst.kind === 'blast' && !meteor) || show === 'The Big One' || show === 'Hostile Takeover') {
        // A street impact initially opens the near face. Let the rear
        // supports hold through the flash, then buckle outward in
        // sequence. Otherwise isolated sections keep whole floors aloft.
        if (burst.kind === 'blast') igniteCell(this.sim, b, c, 10);
        const lag = burst.kind === 'blast' ? .24 : show === 'The Big One' ? .31 : .13;
        this.delayed.push({
          wait: lag + .18 * (i - radius) / (layer.length - radius),
          run: () => {
            if (cellPresent(c)) applyCellDamage(b,c,1e5,Math.cos(angle),Math.sin(angle),this.fx,this.events);
          },
        });
      } else if (arc || meteor) igniteCell(this.sim, b, c, 10);
    }
    this.release(b);
    if (show === 'The Big One' || show === 'Domino Effect') {
      for (const c of live)
        if (c.floor > floor && (c.windowE || c.windowS)) {
          const q = cellCenter(b, c);
          this.fx.plume('glass', q.x, q.y, q.z, 0.4, 0.8, 0.48, 2);
        }
    }
    if (arc || show === 'Meteor Shower') {
      for (const c of live)
        if (c.floor === floor - 1 && Math.hypot(c.gx - hit.gx, c.gy - hit.gy) < 3) igniteCell(this.sim, b, c, 10);
      const h = hazardsOf(this.sim);
      h.flash = 0;
      h.flashTint = arc ? 'arc' : 'fire';
      const kindle = () => {
        this.embers.push({ ...p, z: meteor ? .4 : p.z, life: 5 });
        lightGroundFire(this.sim, p.x, p.y, 1.3, 8);
        // Start at zero instead of inheriting the town clock for a frame.
        h.pools.at(-1)!.age = 0;
      };
      // Don't draw a ground fire through several intact storeys.
      if (meteor && b.coreCollapse) this.landingFires.set(b, kindle);
      else if (meteor && floor > 0) this.delayed.push({ wait: .49 + Math.min(.68, floor*.14), run: kindle });
      else kindle();
      if (show === 'Grid Down') {
        blackout(this.sim, p.x, p.y, 18);
        this.view.visualRevision++;
      }
    } else if (burst.kind === 'blast') {
      for (const prop of this.sim.props) {
        const dx = prop.x - p.x,
          dy = prop.y - p.y;
        if (dx * dx + dy * dy < 100) shakeTree(this.sim, prop, burst.size, dx, dy);
      }
      const charge = armFuse(this.sim, p.x, p.y, burst.size > 1 ? 'tank' : 'propane', 0, 0, true);
      burst.fuseOrigin = { x: p.x, y: p.y };
      charge.t = 0;
      if (this.reserved.size) charge.reserved = this.reserved;
    }
  }

  step(dt: number) {
    this.carry += Math.min(dt, 0.15);
    const tick = 1 / 60;
    while (this.carry >= tick) {
      this.carry -= tick;
      this.events.length = 0;
      for (let i = this.delayed.length - 1; i >= 0; i--) {
        const cue = this.delayed[i]!;
        if ((cue.wait -= tick) <= 0) {
          cue.run();
          this.delayed.splice(i, 1);
        }
      }
      stepHazards(this.sim, this.driver, this.fx, this.events, tick);
      this.view.featureRevision = this.sim.featureRevision;
      const moving = this.sim.trees?.moving;
      stepTrees(this.sim, tick, this.fx, this.events);
      // Keep a landing pose while the leaves disperse into the litter.
      // stepTrees has already removed these trees from the moving set.
      for (const p of moving ?? []) if (p.broken && p.tree && p.tree.fall === undefined) {
        p.tree.fall = 1;
        this.treeLandings.set(p,this.ticks);
      }
      const budget = { remaining: 48 };
      for (const v of this.sim.vehicles) {
        const fall = this.sunk.get(v);
        if (fall) {
          fall.age += tick;
          const t = Math.min(1, fall.age / 1.36);
          if (t < 0.8) v.heading = Math.atan2(fall.y - v.y, fall.x - v.x);
          v.x += (fall.x - v.x) * t * 0.13;
          v.y += (fall.y - v.y) * t * 0.13;
          v.pitch = -1.08 * t * t;
          v.roll = 0.23 * t;
          v.elev = fall.z - 4.2 * t * t;
          v.revision++;
        } else if (!v.sleeping) stepVehicle(v, tick);
        if (v.revision) stepDetached(v, tick, budget, (x, y) => this.sim.pile.heightAt(x, y));
      }
      for (const [car, pit] of this.sunk)
        if (pit.age >= 1.36) {
          const i = this.sim.vehicles.indexOf(car);
          if (i !== -1) this.sim.vehicles.splice(i, 1);
          this.sunk.delete(car);
        }
      for (const b of this.struck) this.release(b);
      const collapse = stepStructures(this.sim.buildings, tick, this.fx, this.events);
      // Match the flat deck's first deflection. Starting at the explosion
      // would put the moving tiers on top of the still-intact roof.
      for (const [b, direction] of this.intactCrowns) {
        if (b.crownMotion) this.intactCrowns.delete(b);
        else if (b.blastCrown) {
          b.blastCrown.age += tick;
          if (b.blastCrown.age >= .96) this.intactCrowns.delete(b);
        } else if (b.roofs.some(r => r.state !== 'intact' || r.sag > 0)) {
          b.blastCrown = { ...direction, age: 0 };
        }
      }
      // Core buildings drop as a single mass. Advance loose sections
      // separately during the warning so they do not hang in the opening
      // until the remaining walls come down. Only the cloned cast is stepped.
      for (const b of this.struck) {
        if (!b.coreCollapse || b.coreCollapse.phase === 'falling' || b.coreCollapse.phase === 'settled') continue;
        let moving = false;
        for (const cell of b.cells) {
          if (cell.state !== 'falling') continue;
          stepFallingCell(b, cell, tick, collapse);
          moving = true;
        }
        if (moving) b.visualRevision++;
      }
      // Resolve the same floor pulses and settlement as in play, entirely
      // inside the cloned town. Otherwise an empty tiled floor replaces the rubble.
      for (const impact of collapse.coreImpacts)
        applyCoreImpact(this.sim, { ...this.driver }, this.fx, impact, this.events);
      for (const b of this.sim.buildings) {
        if (!b.fullyDown || b.retired || b.collapseBonusPaid) continue;
        ensureCollapsedSite(this.view, b);
        this.siteStarts.set(b, this.ticks);
        this.landingFires.get(b)?.();
        this.landingFires.delete(b);
        b.collapseBonusPaid = true;
        this.fx.radialDust(
          b.x + (b.w * b.cellSize) / 2,
          b.y + (b.d * b.cellSize) / 2,
          Math.min(b.w, b.d) * b.cellSize * 0.39,
          22
        );
      }
      // A fixed body budget used to leave a straight line across a big
      // roof. Allocate the large pieces across the entire footprint.
      const roofs = collapse.rubbleSpawns.filter(s => s.source === 'roof' && !s.preservePanelPose);
      if (roofs.length >= 8 && this.sim.rubble.length < this.bodyLimit) {
        const phase = (p: { x: number, y: number }) => Math.sin(p.x * 17.43 + p.y * 5.91);
        roofs.sort((a, b) => phase(a) - phase(b));
        let i = 0;
        for (const [slot, r] of collapse.rubbleSpawns.entries()) {
          if (r.source !== 'roof' || r.preservePanelPose) continue;
          const piece = roofs[i++]!;
          const angle = 11 * phase(piece) + piece.y;
          collapse.rubbleSpawns[slot] = { ...piece,
            x: piece.x + .3 * piece.cellSize * Math.cos(angle),
            y: piece.y + .3 * piece.cellSize * Math.sin(angle),
            heading: (piece.heading ?? 0) + .63 * Math.sin(3*angle) };
        }
      }
      for (const spawn of collapse.rubbleSpawns) {
        const offset = this.sim.rubble.length;
        const lot = spawn.wall ?? this.lot(spawn.x, spawn.y);
        const remaining = lot && this.allotments.get(lot);
        const available = remaining === undefined || remaining > 0;
        spawnStructurePiece(this.sim, spawn, available ? this.bodyLimit : 0);
        if (lot && remaining !== undefined && !spawn.wreckRule && !spawn.binSheet && !spawn.aggregate) {
          // A few large remnants read better from altitude than the
          // same number of splinters. Fold the fines back into the heap.
          const rubble = this.sim.rubble;
          const keep = Math.min(remaining, spawn.preservePanelPose ? 4 : 1, Math.max(0, this.bodyLimit-offset));
          while (rubble.length > offset + keep) {
            const r = rubble.pop()!;
            this.sim.pile.addMass(r.x,r.y,r.mass,r.material,r.yardOwner);
          }
          this.allotments.set(lot, remaining - (rubble.length - offset));
        }
        if (!spawn.preservePanelPose && !spawn.binSheet && !spawn.wreckRule)
          for (let i = offset; i < this.sim.rubble.length; i++)
            this.fragmentLandings.set(this.sim.rubble[i]!, this.ticks);
      }
      processRuptures(this.sim, collapse, this.fx);
      this.view.loose = this.sim.loose;
      this.view.loose?.step(this.view, this.driver, tick);
      // Static neighbours still divert the flood. Their geometry is read-only,
      // and all heat, outlets and movable debris belong to the private copy.
      this.view.water = this.sim.water;
      this.view.water?.step(this.view, this.driver, this.fx, tick);
      this.sim.water = this.view.water;
      // The long tops of counters and billiard tables break up in the
      // same tick as the roof. Keep their fragments in the settling dust.
      const beforeFixtures = this.sim.rubble.length;
      // Tables and seats from the opening hits used to spend the entire
      // body budget, leaving clean foundations for the last buildings.
      // Reserve structural remnants across a chain of impacts, while
      // leaving a quarter of the budget available for smaller fragments.
      let reserve = 0;
      if (this.allotments.size >= 4 && collapse.fixtureFrags.length) {
        for (const [b, left] of this.allotments) {
          if (!b.fullyDown) reserve += Math.floor(.75 * left);
        }
      }
      spawnFixtureFrags(this.sim, collapse.fixtureFrags, this.bodyLimit - reserve);
      for (let i = beforeFixtures; i < this.sim.rubble.length; i++) {
        const r = this.sim.rubble[i]!;
        this.fragmentLandings.set(r, this.ticks);
        if (r.material === 'wood') {
          r.heading += .38 * Math.sin(r.seed);
          r.tint = (r.seed & 1) ? 0x884e35 : 0x995f42;
        }
      }
      for (const r of collapse.rubbleSpawns.slice(0, 16)) {
        this.fx.plume(r.material, r.x, r.y, 0.4, r.dx, r.dy, 0.7, 2);
      }
      // Ballistic settlement only. Gameplay contacts and the global debris clock stay paused.
      for (const r of this.sim.rubble) {
        if (r.sleeping && !r.binSheet) continue;
        r.x += r.vx * tick;
        r.y += r.vy * tick;
        r.heading += r.omega * tick;
        r.vz -= 14 * tick;
        r.elev += r.vz * tick;
        const bed = r.binSheet && this.sim.loose;
        const base = this.sim.pile.heightAt(r.x, r.y) + (bed ? bed.surface(r.x, r.y) : 0);
        if (bed && r.elev <= base + 0.02) {
          r.vx += 0.66 * (bed.surface(r.x - 0.35, r.y) - bed.surface(r.x + 0.35, r.y));
          r.vy += 0.66 * (bed.surface(r.x, r.y - 0.35) - bed.surface(r.x, r.y + 0.35));
          r.pitch = (r.pitch ?? 0) * 0.94;
        }
        if (r.elev <= base) {
          r.elev = base;
          r.vz = 0;
          r.vx *= 0.88;
          r.vy *= 0.88;
          r.omega *= 0.88;
          r.sleeping = Math.hypot(r.vx, r.vy) < 0.08;
        }
      }
      this.view.visualRevision = Math.max(this.view.visualRevision, this.sim.visualRevision);
      for (const e of this.embers) {
        e.life -= tick;
        e.z = Math.max(0.4, e.z - 2.6 * tick);
        if (this.ticks % 4 === 0) this.fx.flames(e.x, e.y, e.z, 3, 1);
        if (this.ticks % 15 === 0) this.fx.sootPlume(e.x, e.y, e.z + 0.6, 0.4);
      }
      this.embers = this.embers.filter((e) => e.life > 0);
      this.ticks++;
      this.fx.step(tick);
    }
  }
}
