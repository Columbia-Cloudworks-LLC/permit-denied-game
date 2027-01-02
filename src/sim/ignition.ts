import { preserveEffects } from '../fx/fidelity';
import type { Town } from '../world/town';
import type { ParticlePool } from '../fx/particles';
import { heightAt } from '../world/elevation';
import { cellCenter, cellPresent, type WorldEvent, type Rubble } from '../structure/types';
import type { FireballKind } from '../game/constants';
import type { HazardState, PoolFire } from './fuse';
import { applyCellDamage } from '../structure/building';
import { damp } from './saturation';
import { looseKey } from './loose';
import type { LooseKind } from './stores';

export type FlashKind =
  FireballKind | 'arc' | 'steam' | 'flour' | 'impact' | 'engine' | 'meteor' | 'shell' | 'breach' | 'strafe' | 'implosion' | 'dust';
export type FireFuel = 'grass' | 'hay' | 'wood' | 'rubber' | 'resin' | 'wet' | 'meal' | 'chip';
export interface Blast {
  kind: FlashKind;
  x: number;
  y: number;
  z: number;
  dx: number;
  dy: number;
  age: number;
  size: number;
  cooling?: { x: number; y: number; z: number; key: number; burned: number };
}
export interface HotSpot {
  x: number;
  y: number;
  z: number;
  r: number;
  fuel: FireFuel;
  age: number;
  life: number;
  prop?: number;
  until?: number;
  body?: number;
  vehicle?: number;
}
type Face = { gx: number; gy: number; floor: number };
export interface BurnState {
  spread?: import('./spread').SpreadState;
  time: number;
  next: number;
  fronts: Blast[];
  // Smoke keeps rising for a short time after a wall drops. No live object
  // references here, so the isolated outro can inherit the same emission times.
  wakes: (Face & { wall: number; x: number; y: number; age: number; burned: number; life: number })[];
  hot: HotSpot[];
  scars: {
    x: number;
    y: number;
    z: number;
    r: number;
    age: number;
    /** Strike heading for a grazing gouge, in world space. */
    bearing?: number;
    side?: number;
    wall?: number;
    cell?: Face;
  }[];
}
export const ignition = (): BurnState => ({ time: 0, next: 0, fronts: [], wakes: [], hot: [], scars: [] });
export function burstAt(
  h: HazardState,
  kind: FlashKind,
  x: number,
  y: number,
  z: number,
  size: number,
  dx = 0,
  dy = 0,
) {
  const fronts = h.burn.fronts;
  if (!preserveEffects && fronts.length >= 32) fronts.shift();
  fronts.push({ kind, x, y, z, size, dx, dy, age: 0 });
}

export function charAt(
  h: HazardState,
  x: number,
  y: number,
  z: number,
  r: number,
  side?: number,
  wall?: number,
  cell?: Face,
) {
  const scars = h.burn.scars;
  if (scars.length >= 128) scars.shift();
  scars.push({ x, y, z, r, age: 0, side, wall, cell: cell && { gx: cell.gx, gy: cell.gy, floor: cell.floor } });
}

const HOT_LIMIT = 48;

export function kindle(
  h: HazardState,
  fuel: FireFuel,
  x: number,
  y: number,
  z: number,
  r: number,
  life: number,
  body?: number,
  vehicle?: number,
) {
  const hot = h.burn.hot;
  if (
    hot.length >= HOT_LIMIT ||
    hot.some((p) =>
      body !== undefined
        ? p.body === body
        : vehicle !== undefined
          ? p.vehicle === vehicle
          : p.fuel === fuel && Math.hypot(p.x - x, p.y - y) < r * 1.25,
    )
  )
    return;
  const spot: HotSpot = { fuel, x, y, z, r, age: 0, life, body, vehicle };
  hot.push(spot);
  return spot;
}

/** A vehicle burns once. The hot spot follows the moving hull through the water simulation. */
export function igniteWreck(t: Town, h: HazardState, v: Town['vehicles'][number], wet: number) {
  if (v.status === 'operational' || v.scorched || v.afloat || damp(t, v.x, v.y)) return;
  v.scorched = true;
  kindle(h, 'rubber', v.x, v.y, 0.52, 1.15, 13 - 7 * wet, undefined, v.id);
  burstAt(h, 'engine', v.x, v.y, 0.85, 1.2, Math.cos(v.heading), Math.sin(v.heading));
}

export function quench(h: HazardState, x: number, y: number, r: number, groundOnly = false) {
  const b = h.burn;
  let cooling: Blast['cooling'];
  for (let i = b.hot.length - 1; i >= 0; i--) {
    const p = b.hot[i]!;
    if ((!groundOnly || p.z < 1.25) && Math.hypot(p.x - x, p.y - y) <= r) {
      if (p.fuel === 'hay' || (p.fuel === 'wood' && p.r >= 1))
        cooling = { x: p.x, y: p.y, z: p.z, key: p.body ?? p.x + p.y * 9.6, burned: p.age };
      b.hot.splice(i, 1);
      if (p.fuel !== 'wet') charAt(h, p.x, p.y, 0, p.r);
    }
  }
  b.wakes = b.wakes.filter((p) => (groundOnly && p.floor > 0) || Math.hypot(p.x - x, p.y - y) > r);
  if (b.spread)
    for (const [key, v] of b.spread.heat)
      if ((!groundOnly || v.z < 2) && Math.hypot(v.x - x, v.y - y) <= r) b.spread.heat.delete(key);
  for (const f of b.fronts)
    if (f.kind !== 'steam' && Math.hypot(f.x - x, f.y - y) <= r) f.age = Math.max(f.age, 1.07);
  for (const p of b.scars) if (Math.hypot(p.x - x, p.y - y) <= r) p.age = Math.max(p.age, 62);
  burstAt(h, 'steam', x, y, 0, Math.min(3.2, r * 0.77));
  if (cooling) b.fronts.at(-1)!.cooling = cooling;
}

const surface = (t: Town, x: number, y: number) =>
  (t.network.grade ? heightAt(t.network.grade, x, y) : 0) + (t.loose?.surface(x, y) ?? 0);
// Liquid creeps to lower samples, leaving a narrow trail. Spawn no new fuel
// and never cross an intact cell, even when the dozer has pushed a bank up.
function runoff(t: Town, p: PoolFire) {
  if (!p.kind || p.kind === 'cage' || p.kind === 'propane' || p.kind === 'silo') return;
  const path = (p.path ??= []);
  if (path.length >= (p.kind === 'bowser' ? 11 : 6)) return;
  const prev = path.at(-1) ?? p;
  let best = surface(t, prev.x, prev.y) - 0.013;
  let next: { x: number; y: number } | undefined;
  for (let i = 0; i < 8; i++) {
    const a = (i * Math.PI) / 4,
      x = prev.x + Math.cos(a) * 0.64,
      y = prev.y + Math.sin(a) * 0.64;
    if (x < t.minX || x > t.maxX || y < t.minY || y > t.maxY) continue;
    if (damp(t, x, y)) continue;
    const level = surface(t, x, y);
    if (level >= best || path.some((q) => (q.x - x) ** 2 + (q.y - y) ** 2 < 0.25)) continue;
    if (
      t.buildings.some((b) => {
        if (b.retired || b.fullyDown) return false;
        const c = b.grid[0]?.[Math.floor((x - b.x) / b.cellSize)]?.[Math.floor((y - b.y) / b.cellSize)];
        return c && cellPresent(c);
      })
    )
      continue;
    best = level;
    next = { x, y };
  }
  if (next) path.push(next);
}

function heatRubble(h: HazardState, r: Rubble, wet: number, life: number) {
  if (r.charred || r.elev > 1.1) return;
  if (r.material === 'wood') {
    // Small splinters in one patch share the flame budget. Keep space
    // for bales and joists falling in other parts of the building.
    if (!h.burn.hot.some((p) => p.fuel === 'wood' && Math.hypot(p.x - r.x, p.y - r.y) < 0.64))
      kindle(h, 'wood', r.x, r.y, r.elev, 0.32 + Math.min(0.44, r.w * 0.28), Math.min(7 - 4 * wet, life), r.id);
    r.tint = 0x4f2e21;
  } else if (r.material === 'metal') {
    r.tint = 0x76615a;
    r.pitch = (r.pitch ?? 0) - 0.14;
  } else if (r.material === 'concrete' || r.material === 'brick') r.tint = 0x756557;
  else return;
  r.charred = true;
}

const fuelOf: Partial<Record<LooseKind, FireFuel>> = {
  cornSilage: 'wet',
  alfalfa: 'wet',
  spentGrain: 'wet',
  resin: 'resin',
  blueResin: 'resin',
  redResin: 'resin',
  flour: 'meal',
  sawdust: 'meal',
  soyMeal: 'meal',
  groundCorn: 'meal',
  woodChip: 'chip',
  woodPellet: 'chip',
  bark: 'chip',
  feedPellet: 'chip',
};

// Only test actual hot ground. A flash consumes the exposed fines once.
// A blackened crust travels with the portion cut by the blade.
export function heatBed(t: Town, h: HazardState, x: number, y: number, wet: number, life = 15) {
  if (damp(t, x, y)) return;
  const field = t.loose;
  if (!field) return;
  const c = field.cells.get(looseKey(x, y));
  if (!c || c.h < 0.032 || c.charred) return;
  const k = c.mix ? [...c.mix].find(([id, v]) => v > c.h * 0.2 && fuelOf[id])?.[0] : c.kind;
  if (!k) return;
  const fuel = fuelOf[k];
  if (!fuel) return;
  field.scorch(c, fuel === 'resin');
  const r = Math.min(1.45, 0.57 + c.h);
  if (
    fuel === 'meal' &&
    wet < 0.45 &&
    !h.burn.hot.some((p) => p.fuel === 'meal' && Math.hypot(p.x - x, p.y - y) < 3)
  )
    burstAt(h, 'flour', c.x, c.y, c.h, 1.75);
  kindle(
    h,
    fuel,
    c.x,
    c.y,
    c.h,
    r,
    Math.min(life, (fuel === 'wet' ? 14 : fuel === 'meal' ? 4 : 10) * (1 - 0.55 * wet)),
  );
}

export function fireContact(t: Town, h: HazardState, p: PoolFire, wet: number) {
  runoff(t, p);
  const inside = (x: number, y: number) =>
    Math.hypot(p.x - x, p.y - y) <= p.r || p.path?.some((a) => Math.hypot(a.x - x, a.y - y) < 0.55);
  // Pallets and dry timber crates beside the loading doors can catch a
  // ground fire. A spent stack cannot keep lighting its neighbours.
  if (wet < 0.55 && p.t > 0.6)
    for (const q of t.props) {
      if (q.broken || q.scorched || (q.assetId !== 'pallet-stack' && q.assetId !== 'crate-stack')) continue;
      const x = q.x + q.w / 2,
        y = q.y + q.d / 2;
      if (!inside(x, y) || damp(t, x, y)) continue;
      q.scorched = true;
      // Soot collects on nearby loading doors, even on noncombustible sheds.
      for (const house of t.buildings) {
        if (house.retired || house.fullyDown) continue;
        const cs = house.cellSize;
        const east = house.x + house.w * cs,
          south = house.y + house.d * cs;
        const front = y >= south && y < south + 1.72 && x >= house.x && x < east;
        if (!front && !(x >= east && x < east + 1.72 && y >= house.y && y < south)) continue;
        const c =
          house.grid[0]?.[front ? Math.floor((x - house.x) / cs) : house.w - 1]?.[
            front ? house.d - 1 : Math.floor((y - house.y) / cs)
          ];
        if (!c || !cellPresent(c)) continue;
        charAt(h, front ? x : east, front ? south : y, 1.3, 0.79, front ? 1 : 2, house.id, c);
        h.burn.scars.at(-1)!.age = 25;
      }
      const flame = kindle(h, 'wood', x, y, 0.57, 1.29, p.t);
      if (flame) flame.prop = q.id;
    }
  for (const r of t.rubble) if (inside(r.x, r.y) && !damp(t, r.x, r.y)) heatRubble(h, r, wet, p.t);
  for (const v of t.vehicles)
    if (inside(v.x, v.y)) igniteWreck(t, h, v, wet);
  if (t.loose) {
    // An airborne cloud can catch the light once as it crosses the flame.
    // Damp forage, mineral dust and settled whole grain stay inert.
    if (wet < 0.45 && !h.burn.fronts.some((f) => f.kind === 'flour' && Math.hypot(f.x - p.x, f.y - p.y) < 4)) {
      const cloud = t.loose.clouds.find(
        (c) =>
          c.age < 0.57 &&
          !damp(t, c.x, c.y) &&
          inside(c.x, c.y) &&
          (fuelOf[c.kind] === 'meal' || ['wheat', 'grain', 'barley', 'corn', 'oats', 'malt'].includes(c.kind)),
      );
      if (cloud)
        burstAt(
          h,
          'flour',
          cloud.x,
          cloud.y,
          cloud.z - (t.network.grade ? heightAt(t.network.grade, cloud.x, cloud.y) : 0),
          2.18,
        );
    }
    const span = Math.ceil(p.r * 2);
    for (let i = -span; i <= span; i++)
      for (let j = -span; j <= span; j++)
        if (i * i + j * j <= span * span) heatBed(t, h, p.x + i * 0.5, p.y + j * 0.5, wet);
    for (const a of p.path ?? []) heatBed(t, h, a.x, a.y, wet);
  }
}

export function stepHeat(
  t: Town,
  h: HazardState,
  dt: number,
  fx: ParticlePool,
  events: WorldEvent[],
  wet: number,
) {
  const b = h.burn;
  b.time += dt;
  const sample = (b.next -= dt) <= 0;
  if (sample) b.next = 0.25;
  for (let i = b.wakes.length - 1; i >= 0; i--) if ((b.wakes[i].age += dt) >= 3.2) b.wakes.splice(i, 1);
  for (let i = b.fronts.length - 1; i >= 0; i--) {
    const p = b.fronts[i];
    if ((p.age += dt) > 3.4) b.fronts.splice(i, 1);
  }
  for (let i = b.scars.length - 1; i >= 0; i--) if ((b.scars[i].age += dt) > 120) b.scars.splice(i, 1);
  let cash = 0;
  for (let i = b.hot.length - 1; i >= 0; i--) {
    const p = b.hot[i];
    if (p.body !== undefined) {
      const r = t.rubble.find((r) => r.id === p.body);
      if (r) {
        p.x = r.x;
        p.y = r.y;
        p.z = r.elev + Math.min(0.56, r.thickness);
      } else p.life = p.age;
    } else if (p.vehicle !== undefined) {
      const v = t.vehicles.find((v) => v.id === p.vehicle);
      if (v) {
        p.x = v.x + 0.42 * Math.cos(v.heading);
        p.y = v.y + 0.42 * Math.sin(v.heading);
      } else p.life = p.age;
    } else if (p.prop !== undefined) {
      if (sample) {
        const prop = t.props.find((q) => q.id === p.prop);
        if (!prop || prop.broken) p.life = p.age;
        else {
          p.x = prop.x + prop.w / 2;
          p.y = prop.y + prop.d / 2;
        }
      }
    } else if (t.loose && p.fuel !== 'grass' && p.fuel !== 'hay' && p.fuel !== 'wood' && p.fuel !== 'rubber') {
      p.z = t.loose.surface(p.x, p.y);
      if (p.z < 0.02) p.life = Math.min(p.life, p.age + 0.6);
    }
    if ((p.age += dt * (1 + wet * 0.45)) >= p.life) {
      if (p.fuel !== 'wet' && p.z < 1.3) charAt(h, p.x, p.y, 0, p.r);
      b.hot.splice(i, 1);
      continue;
    }
  }
  // A hot gallery releases a separate bale when its support breaks.
  // Follow the physical load, even after the blade rolls it clear.
  if (sample && wet < 0.45 && b.wakes.length && b.hot.length < HOT_LIMIT) {
    const fresh = b.wakes.filter((w) => w.age < 1.45 && w.burned > 1 && w.life - w.age > 0.4);
    if (fresh.length)
      for (const r of t.rubble) {
        if (r.charred || damp(t, r.x, r.y) || (r.skin !== 'hay' && r.skin !== 'joist')) continue;
        const w = fresh.find((w) => Math.hypot(r.x - w.x, r.y - w.y) < 2.85);
        if (!w) continue;
        const life = w.life - w.age;
        if (r.skin === 'hay') {
          kindle(h, 'hay', r.x, r.y, r.elev, 1.06, Math.min(6, life), r.id);
          r.charred = true;
          r.tint = 0x5a3520;
        } else heatRubble(h, r, wet, life);
      }
  }
  // Thermal damage needs sustained, direct contact. A passing arc or dust
  // pulse cannot melt a column or charge for a second demolition.
  if (sample)
    for (const pool of h.pools) {
      if ((pool.age ?? 0) < 2.5 || pool.r < 2 || wet > 0.5) continue;
      for (const house of t.buildings) {
        if (
          house.retired ||
          house.fullyDown ||
          pool.x < house.x - 4 ||
          pool.x > house.x + house.w * house.cellSize + 4 ||
          pool.y < house.y - 4 ||
          pool.y > house.y + house.d * house.cellSize + 4
        )
          continue;
        for (const c of house.cells) {
          if (c.floor > 0 || c.silo || !cellPresent(c) || (c.material !== 'metal' && c.material !== 'concrete'))
            continue;
          const q = cellCenter(house, c);
          if (Math.hypot(q.x - pool.x, q.y - pool.y) > pool.r * 0.92) continue;
          c.exposure = (c.exposure ?? 0) + 0.25;
          if (c.exposure < 1.5) continue;
          const metal = c.material === 'metal';
          if (c.exposure === 1.5) {
            if (metal) {
              c.buckled = true;
              house.visualRevision++;
            } else fx.plume('concrete', q.x, q.y, 0.67, 0, 1, 0.85, 5);
          }
          cash += applyCellDamage(house, c, c.maxHp * (metal ? 0.038 : 0.0075), 0, 1, fx, events);
        }
      }
    }
  return cash;
}
