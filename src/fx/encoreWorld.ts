import { stepVehicle, stepDetached } from '../vehicle/runtime';
import { shakeTree, stepTrees } from '../sim/trees';
import { spawnFixtureFrags } from '../sim/worldSim';
import { spawnCollapseDebris } from '../sim/debris';
import type { Town } from '../world/town';
import type { Dozer } from '../vehicle/dozer';
import type { ParticlePool } from './particles';
import type { Burst, Show } from './encore';
import { applyCellDamage, stepStructures } from '../structure/building';
import { cellCenter, cellPresent, type Building, type WorldEvent } from '../structure/types';
import { armFuse, blackout, hazardsOf, lightGroundFire } from '../sim/fuse';
import { igniteCell, stepHazards } from '../sim/hazards';
import { worldToScreen } from '../world/iso';

/** Only the local cast can take damage. Shared scenery is never passed to a simulation step. */
export class EncoreWorld {
  readonly view: Town;
  readonly sim: Town;
  readonly driver: Dozer;
  private stormHits = new Map<Building, number>();
  private events: WorldEvent[] = [];
  private carry = 0;
  private ticks = 0;
  private embers: { x: number; y: number; z: number; life: number }[] = [];

  constructor(
    town: Town,
    dz: Dozer,
    targets: Building[],
    private fx: ParticlePool,
  ) {
    this.driver = { ...dz };
    // Paint callbacks are not structured-cloneable. Preserve the cell/grid aliasing
    // inside each building and reattach its read-only drawing hooks afterwards.
    // Finish buildings already giving way even when their last intact cell is gone.
    const active = new Set(targets);
    for (const b of town.buildings) {
      if (!b.retired && (b.structureDirty || b.roofDirty || b.coreCollapse?.phase === 'falling')) active.add(b);
    }
    const originals = [...active];
    const copies = originals.map(({ placeRoof, placeWall, ...data }) => ({
      ...structuredClone(data),
      placeRoof,
      placeWall,
    }));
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
      vehicles,
      trees: { moving: props.filter((p) => p.tree && (p.tree.sway > 0 || p.tree.fall !== undefined)) },
      yardBreaks: structuredClone(town.yardBreaks ?? []),
      pile,
      rubble: structuredClone(town.rubble),
      presentationDebrisId: -1,
      hazards: undefined,
      marks: [...town.marks],
    };
    const h = hazardsOf(this.view);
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

  strike(burst: Burst, show: Show) {
    const b = burst.target;
    if (!b) return;
    const live = b.cells.filter(cellPresent);
    if (!live.length) return;
    const arc = burst.kind === 'arc';
    const overhead = arc || show === 'Budget Cuts' || show === 'Act of God' || show === 'Meteor Shower';
    const floor = live.reduce((n, c) => (overhead ? Math.max(n, c.floor) : Math.min(n, c.floor)), live[0]!.floor);
    const layer = live.filter((c) => c.floor === floor);
    const hit = layer[Math.floor(layer.length * 0.5)]!;
    const p = cellCenter(b, hit);
    Object.assign(burst, worldToScreen(p.x, p.y, p.z + b.elev));
    const radius = Math.max(2, Math.ceil(layer.length * (arc ? 0.32 : 0.75)));
    layer.sort((a, c) => Math.hypot(a.gx - hit.gx, a.gy - hit.gy) - Math.hypot(c.gx - hit.gx, c.gy - hit.gy));
    const all =
      show === 'Controlled Demolition' || show === 'Budget Cuts' || show === 'Sinkhole' || show === 'Final Notice';
    const hits = this.stormHits.get(b) ?? 0;
    if (arc) this.stormHits.set(b, hits + 1);
    const count = all || (arc && hits > 0) ? layer.length : radius;
    for (const [i, c] of layer.entries()) {
      const point = cellCenter(b, c);
      const angle = Math.atan2(point.y - p.y, point.x - p.x);
      if (i < count) {
        applyCellDamage(b, c, 1e5, Math.cos(angle), Math.sin(angle), this.fx, this.events);
        if (i < 8)
          this.fx.plume(c.material, point.x, point.y, point.z, Math.cos(angle), Math.sin(angle), burst.size, 3, true);
      } else if (arc || burst.kind === 'blast') igniteCell(this.sim, b, c, 10);
    }
    if (arc || show === 'Meteor Shower') {
      for (const c of live)
        if (c.floor === floor - 1 && Math.hypot(c.gx - hit.gx, c.gy - hit.gy) < 3) igniteCell(this.sim, b, c, 10);
      const h = hazardsOf(this.sim);
      h.flash = 0.88;
      h.flashTint = arc ? 'arc' : 'fire';
      this.embers.push({ ...p, life: 5 });
      lightGroundFire(this.sim, p.x, p.y, 1.3, 8);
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
      armFuse(this.sim, p.x, p.y, burst.size > 1 ? 'tank' : 'propane', 0, 0, true).t = 0;
    }
  }

  step(dt: number) {
    this.carry += Math.min(dt, 0.15);
    const tick = 1 / 60;
    while (this.carry >= tick) {
      this.carry -= tick;
      this.events.length = 0;
      stepHazards(this.sim, this.driver, this.fx, this.events, tick);
      stepTrees(this.sim, tick, this.fx, this.events);
      const budget = { remaining: 48 };
      for (const v of this.sim.vehicles) {
        if (!v.sleeping) stepVehicle(v, tick);
        if (v.revision) stepDetached(v, tick, budget, (x, y) => this.sim.pile.heightAt(x, y));
      }
      const collapse = stepStructures(this.sim.buildings, tick, this.fx, this.events);
      for (const spawn of collapse.rubbleSpawns) spawnCollapseDebris(this.sim, spawn, 240);
      spawnFixtureFrags(this.sim, collapse.fixtureFrags, 240);
      for (const r of collapse.rubbleSpawns.slice(0, 16)) {
        this.fx.plume(r.material, r.x, r.y, 0.4, r.dx, r.dy, 0.7, 2);
      }
      // Ballistic settlement only. Gameplay contacts and the global debris clock stay paused.
      for (const r of this.sim.rubble) {
        if (r.sleeping) continue;
        r.x += r.vx * tick;
        r.y += r.vy * tick;
        r.heading += r.omega * tick;
        r.vz -= 14 * tick;
        r.elev += r.vz * tick;
        const base = this.sim.pile.heightAt(r.x, r.y);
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
