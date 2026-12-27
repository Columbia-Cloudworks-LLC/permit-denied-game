import { Lean, spawnStyled } from './pose';
import { DEBRIS } from '../game/constants';
import type { ParticlePool } from '../fx/particles';
import { applyCellDamage, startFall } from '../structure/building';
import { applyFixtureDamage } from '../structure/interior';
import { startRoofFall } from '../structure/roof';
import { startDeadLoad } from '../structure/rooftop';
import { cellPresent, type WorldEvent } from '../structure/types';
import { vehicleDefinition } from '../vehicle/definitions';
import { partPose, applyContact, updateVehicleStatus } from '../vehicle/runtime';
import type { Town } from '../world/town';
import { destroyProp } from '../sim/assets';
import { spill } from '../sim/deluge';
import { armFuse } from '../sim/fuse';
import { addDebrisBody, addSurfaceMark } from '../sim/debris';
import { spawnFixtureFrags } from '../sim/worldSim';
import { material, pigment, vector, type Cue, type Plan } from './plan';
import {
  targets,
  applyRules,
  indexParts,
  health,
  falling,
  level,
  whole,
  type Host,
  type Point,
  type Target,
} from './targets';

export type Moment = Point & {
  frame: number;
  kind: 'hit' | 'break' | 'fall' | 'cue';
  target: string;
  source?: string;
  part?: string;
  cue?: string;
};

function debris(town: Town, n: Target, fx: ParticlePool, record: boolean) {
  const r = n.rule;
  if (!r) return;
  const { x, y, z } = n,
    mat = material(r),
    scatter = r.scatter ?? 1,
    size = r.size ?? 1;
  if (r.debris) {
    fx.spawn(
      r.debris === 'ash' ? 'soot' : mat,
      x,
      y,
      z,
      Math.round(14 / size),
      scatter * 3,
      2.5,
      undefined,
      pigment(r),
      size,
      1,
      record ? { target: n.id } : undefined,
    );
    // Structural panels get the same settings at their normal handoff to the pile.
    if (!n.cell && !n.tile && !n.roof && r.stay !== 'light' && town.rubble.length < DEBRIS.activeCap) {
      addDebrisBody(town, {
        x,
        y,
        elev: z,
        w: 0.32 * size,
        d: 0.22 * size,
        material: mat,
        layer: r.stay === 'heavy' ? 'remnant' : 'fragment',
        mass: r.stay === 'heavy' ? 2 : 0.22,
        vx: scatter,
        vy: -scatter,
        vz: scatter,
        tint: pigment(r),
      });
    }
  }
  if (r.finish === 'cracks' || r.finish === 'scorch') {
    addSurfaceMark(town, x, y, r.finish === 'cracks' ? 'crack' : 'scorch', mat);
    const mark = town.marks[town.marks.length - 1];
    mark.w *= 2 * size;
    mark.d *= 2 * size;
  }
  if (r.finish === 'pile') town.pile.addMass(x, y, 2.8 * size, mat);
  if (r.finish === 'machine' || r.finish === 'scrap') {
    if (town.rubble.length >= DEBRIS.activeCap) town.pile.addMass(x, y, 2, 'metal');
    else
      addDebrisBody(town, {
        x,
        y,
        elev: z,
        w: size * 0.82,
        d: r.finish === 'machine' ? 0.54 : 0.18,
        material: 'metal',
        layer: 'remnant',
        shape: r.finish === 'machine' ? 'chunk' : 'beam',
        heading: 0.6,
        omega: 1.35,
        mass: 2 * size,
        tint: pigment(r) ?? 0x585753,
      });
  }
}

function fxAt(town: Town, p: Point, c: Cue, turn: number, fx: ParticlePool, events: WorldEvent[], record: boolean) {
  const { x, y, z } = p,
    k = c.scale ?? 1,
    d = vector(c.direction ?? 'south', turn);
  if (c.action === 'blast') {
    if ((town.hazards?.fuses.length ?? 0) < 32)
      armFuse(town, x, y, k < 0.9 ? 'cage' : k > 1.4 ? 'tank' : 'propane', d.x, d.y, false).t = 0;
    fx.flames(x, y, z, 8);
  } else if (c.action === 'spill') spill(town, 'tank', x, y, k, d.x, d.y, 0.8, z);
  else if (c.action === 'scorch') {
    addSurfaceMark(town, x, y, 'scorch', 'concrete');
    const mark = town.marks[town.marks.length - 1];
    mark.w *= k * 2;
    mark.d *= k * 2;
  } else if (c.action === 'dust' || c.action === 'smoke' || c.action === 'sparks') {
    fx.spawn(
      c.burst ?? (c.action === 'smoke' ? 'soot' : c.action === 'sparks' ? 'spark' : 'dust'),
      x,
      y,
      z,
      Math.round(14 * k),
      k * (c.action === 'sparks' ? 4 : 1.45),
      3.4,
      undefined,
      pigment(c),
      k,
      c.linger,
      record ? { target: c.target, cue: c.id } : undefined,
    );
  }
  if (c.punch) events.push({ kind: 'impact', x, y, z, mag: c.punch * 0.45, dirX: d.x, dirY: d.y });
}

/** One controller per placed asset. No editor, preview trajectory or saved frame data in the world. */
export class WreckRun {
  readonly nodes: Target[];
  readonly parts: Map<string, Target[]>;
  readonly fired = new Map<string, number>();
  readonly moments: Moment[] = [];
  private readonly signals = new Map<string, number>();
  private elapsed = 0;
  private tick = 0;
  private tilt?: { start: number; duration: number; x: number; y: number; fromX: number; fromY: number };
  private readonly directed = new Map<Target, { x: number; y: number }>();
  private readonly cause = new Map<Target, string>();
  private readonly hasDebris: boolean;
  private readonly members = new Map<object, Target>();
  constructor(
    readonly host: Host,
    readonly plan: Plan,
    readonly turn = 0,
    public record = false,
  ) {
    this.hasDebris = plan.rules.some((r) => r.debris || r.finish);
    this.nodes = targets(host, turn);
    this.parts = indexParts(host, this.nodes);
    applyRules(host, this.nodes, plan.rules);
    for (const n of this.nodes) {
      if (n.cell) this.members.set(n.cell, n);
      if (n.roof) this.members.set(n.roof, n);
      if (n.rule?.seam === 'hinge') this.directed.set(n, vector(n.rule.direction ?? 'south', turn));
    }
  }

  private note(kind: 'hit' | 'break' | 'fall', n: Target) {
    const key = kind + ':' + n.id;
    if (this.signals.has(key)) return;
    this.signals.set(key, this.tick);
    for (const group of [n.group, level(n.floor), whole]) {
      const k = kind + ':' + group;
      if (!this.signals.has(k)) this.signals.set(k, this.tick);
    }
    if (!this.record) return;
    const b = this.host.building;
    let source = this.cause.get(n);
    if (!source && b && kind !== 'hit') {
      // Only report an actual lost bearing. Coincident hits elsewhere are not evidence.
      const links = n.roof?.support ?? n.tile?.support ?? n.fixture?.support;
      const floor = n.roof ? n.floor : n.floor - 1;
      if (links)
        for (const p of links) {
          const cell = b.grid[floor]?.[p.gx]?.[p.gy];
          if (cell && !cellPresent(cell)) {
            source = this.members.get(cell)?.group;
            if (source) break;
          }
        }
      if (n.cell && n.floor > 0) {
        const below = b.grid[floor]?.[n.cell.gx]?.[n.cell.gy];
        if (below && !cellPresent(below)) source = this.members.get(below)?.group;
      }
      if (n.mounts) {
        const lost = n.mounts.find((c) => !cellPresent(c));
        if (lost) source = this.members.get(lost)?.group;
      }
      if (n.unit) {
        const roof = b.roofs.find(
          (r) =>
            r.floor === n.floor &&
            (r.state === 'falling' || r.state === 'gone') &&
            (r.coverage ?? r.support).some((s) => s.gx === n.unit!.gx && s.gy === n.unit!.gy),
        );
        if (roof) source = this.members.get(roof)?.group;
      }
    }
    this.moments.push({ frame: this.tick, kind, target: n.group, part: n.id, source, x: n.x, y: n.y, z: n.z });
  }

  private observe(town: Town, n: Target, fx: ParticlePool) {
    const hp = health(n, this.host),
      fell = falling(n, this.host);
    if (n.part !== undefined && (hp !== n.hp || fell !== n.fallen)) {
      const pose = partPose(this.host.vehicle!, n.part);
      n.x = pose.x;
      n.y = pose.y;
      n.z = pose.z;
    }
    if (hp < n.hp && !n.roof && !n.broken && !this.cause.has(n)) this.note('hit', n);
    n.hp = hp;
    if (!n.broken && (fell || (n.cell && !cellPresent(n.cell)) || hp <= 0)) {
      n.broken = true;
      this.note('break', n);
      debris(town, n, fx, this.record);
    }
    if (fell && !n.fallen) {
      n.fallen = true;
      const d = this.directed.get(n);
      if (d && n.cell) {
        n.cell.fallDx = d.x;
        n.cell.fallDy = d.y;
      }
      if (d && n.roof) {
        const r = n.roof;
        r.fallDx = d.x;
        r.fallDy = d.y;
        r.tiltAx = -d.y;
        r.tiltAy = d.x;
        r.hingeX = n.x;
        r.hingeY = n.y;
      }
      this.note('fall', n);
    }
  }

  private release(town: Town, n: Target, c: Cue, fx: ParticlePool, events: WorldEvent[]) {
    const b = this.host.building,
      weak = c.action === 'weaken';
    const d = vector(c.direction ?? n.rule?.direction ?? 'south', this.turn);
    if (n.fallen) return 0;
    this.directed.set(n, d);
    this.cause.set(n, c.id);
    let cash = 0;
    if (n.cell && b) {
      const cell = n.cell;
      if (!n.broken)
        cash += applyCellDamage(
          b,
          cell,
          weak ? health(n, this.host) * 0.7 : health(n, this.host) + 10,
          d.x,
          d.y,
          fx,
          events,
        );
      if (c.action === 'drop' && !b.coreCollapse && cell.state === 'breached') cash += startFall(b, cell, fx, events);
    } else if (n.prop) {
      if (weak) n.prop.hp *= 0.35;
      else cash += destroyProp(town, n.prop, fx, events, n.x - d.x, n.y - d.y);
    } else if (n.fixture && b) {
      const f = n.fixture;
      const hit = applyFixtureDamage(b, f, weak ? f.hp * 0.55 : f.hp * 100 + 100, d.x, d.y, fx, events, true);
      cash += hit.cash;
      spawnFixtureFrags(town, hit.frags, DEBRIS.activeCap);
    } else if (n.part !== undefined) {
      releasePartAt(this.host.vehicle!, n.part, d.x, d.y, weak);
    } else if (b && !weak) {
      if (n.detail) b.facadeDetails = b.facadeDetails.filter((d) => d !== n.detail);
      if (b.coreCollapse && (n.roof || n.unit || (n.tile && n.floor > 0))) b.directedPanels = true;
      if (n.roof) startRoofFall(b, n.roof, fx, events);
      if (n.unit) startDeadLoad(b, n.unit);
      if (n.tile && n.floor > 0) n.tile.state = 'falling';
      if (n.monument && b.monument) {
        const m = b.monument;
        m.dx = d.x;
        m.dy = d.y;
        m.phase = 'falling';
        m.elapsed = 0;
      }
      b.visualRevision++;
      b.structureDirty = b.roofDirty = b.collisionDirty = true;
    }
    this.observe(town, n, fx);
    if (weak) this.cause.delete(n);
    return cash;
  }

  private fire(town: Town, c: Cue, set: Target[], fx: ParticlePool, events: WorldEvent[]) {
    let cash = 0;
    const b = this.host.building,
      d = vector(c.direction ?? 'south', this.turn);
    let [dx, dy, dz] = c.offset ?? [0, 0, 0];
    for (let k = 0; k < this.turn; k++) [dx, dy] = [-dy, dx];
    const p = { x: dx, y: dy, z: dz };
    for (const n of set) {
      const q = n.part === undefined ? n : partPose(this.host.vehicle!, n.part);
      p.x += q.x / set.length;
      p.y += q.y / set.length;
      p.z += q.z / set.length;
    }
    p.x = Math.max(town.minX, Math.min(town.maxX, p.x));
    p.y = Math.max(town.minY, Math.min(town.maxY, p.y));
    p.z = Math.max(0.05, p.z);
    if (this.record)
      this.moments.push({
        ...p,
        frame: this.tick,
        kind: 'cue',
        cue: c.id,
        target: c.target,
        source: c.when === 'after' ? c.after : c.source,
      });
    if (c.action === 'lean' && b) {
      const tilt = 0.105 * (c.scale ?? 1);
      this.tilt = {
        start: this.tick,
        fromX: b.directedLean?.x ?? 0,
        fromY: b.directedLean?.y ?? 0,
        duration: Math.round(30 * (c.linger ?? 1)),
        x: d.x * tilt,
        y: d.y * tilt,
      };
      b.leanX = d.x;
      b.leanY = d.y;
      if (b.monument) {
        b.monument.dx = d.x;
        b.monument.dy = d.y;
      }
      for (const n of set) this.directed.set(n, d);
    } else if (c.action === 'break' || c.action === 'drop' || c.action === 'weaken') {
      for (const n of set) cash += this.release(town, n, c, fx, events);
    } else fxAt(town, p, c, this.turn, fx, events, this.record);
    return cash;
  }

  step(town: Town, dt: number, fx: ParticlePool, events: WorldEvent[]) {
    if (
      !this.record &&
      !this.hasDebris &&
      !this.tilt &&
      !this.directed.size &&
      this.fired.size === this.plan.cues.length
    )
      return 0;
    this.elapsed += dt * 60;
    if (this.elapsed + 1e-7 < this.tick + 1) return 0;
    this.tick++;
    let cash = 0;
    for (const n of this.nodes) if (!n.fallen) this.observe(town, n, fx);
    // Dependencies are one-shot. Reversed ordering is valid; cycles remain dormant.
    let changed = true;
    while (changed) {
      changed = false;
      for (const c of this.plan.cues) {
        if (this.fired.has(c.id)) continue;
        const base =
          c.when === 'start'
            ? 0
            : c.when === 'after'
              ? this.fired.get(c.after ?? '')
              : this.signals.get(c.when === 'impact' ? 'hit:' + whole : c.when + ':' + c.source);
        if (base === undefined || base + c.delay > this.tick) continue;
        const set = this.parts.get(c.target);
        if (!set) continue;
        if (c.minDamage && this.host.vehicle && !set.some((n) => n.part !== undefined && 1 - n.hp >= c.minDamage!))
          continue;
        this.fired.set(c.id, this.tick);
        cash += this.fire(town, c, set, fx, events);
        changed = true;
      }
    }
    const b = this.host.building,
      tilt = this.tilt;
    if (b && tilt) {
      const t = Math.min(1, (this.tick - tilt.start + 1) / tilt.duration),
        s = t * t * (3 - 2 * t);
      const pose = (b.directedLean ??= new Lean(b.floors));
      pose.x = tilt.fromX + (tilt.x - tilt.fromX) * s;
      pose.y = tilt.fromY + (tilt.y - tilt.fromY) * s;
      b.visualRevision++;
      if (t === 1) this.tilt = undefined;
    }
    return cash;
  }
}

export function bindWreck(town: Town, host: Host, plan: Plan, turn = 0, record = false) {
  town.wreckSpawn = spawnStyled;
  const run = new WreckRun(host, plan, turn, record);
  (town.wrecks ??= []).push(run);
  return run;
}

/** A directed cue uses the authored joint even if another part occludes it. */
function releasePartAt(v: NonNullable<Host['vehicle']>, index: number, nx: number, ny: number, weak: boolean) {
  const d = vehicleDefinition(v.definitionId),
    at = partPose(v, index);
  const p = d.parts[index];
  const impulse = Math.max(p.mount, p.strength) * (weak ? 0.06 : 0.25) * (v.parts[index].resistance ?? 1) + 0.5;
  applyContact(v, d, index, { x: at.x, y: at.y, z: at.z, nx, ny, nz: 0.16, impulse, source: 'yard-impact' });
  updateVehicleStatus(v, d);
}
