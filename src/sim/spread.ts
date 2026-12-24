import type { Town } from '../world/town';
import { cellCenter, cellPresent, type Building, type Cell, type Prop } from '../structure/types';
import { churnFieldAt, fieldSample, type FieldFeature } from '../world/terrainFeatures';
import { pointOnRoad } from '../world/roads';
import { windHeading } from '../fx/seasonWeather';
import { coverAtPoint } from './dozerCues';
import { kindle, heatBed } from './ignition';
import { damp, wetWall, surfaceKey } from './saturation';
import type { HazardState } from './fuse';

// Fire advances in quarter-second exposure samples, independent of render
// detail. State stores coordinates and IDs only, including during a replay.
const STEP = 0.25,
  GAP = 1.5,
  THROW = 6,
  CONE = Math.cos((25 * Math.PI) / 180);
type Point = { x: number; y: number };
type Ember = Point & {
  z: number;
  tx: number;
  ty: number;
  prop?: number;
  age: number;
  flight: number;
  until: number;
};
type Warm = Point & { z: number; heat: number };
export interface SpreadState {
  elapsed: number;
  heat: Map<string, Warm>;
  embers: Ember[];
  spent: Set<number>;
  lastLaunch: Map<number, number>;
}
type Light = (b: Building, c: Cell, life: number) => boolean;
const near = (a: Point, b: Point, r: number) => (a.x - b.x) ** 2 + (a.y - b.y) ** 2 <= r * r;
const wood = (p: Prop) =>
  !p.broken &&
  !p.scorched &&
  ['hay-bale-round', 'hay-bale', 'pallet-stack', 'crate-stack', 'woodpile'].includes(p.assetId);
const hay = (p: Prop) => p.assetId.startsWith('hay-bale');
const center = (p: Prop) => ({ x: p.x + p.w * 0.5, y: p.y + p.d * 0.5 });

function occupied(b: Building, x: number, y: number, floor = 0) {
  if (b.retired || b.fullyDown) return false;
  const cell = b.grid[floor]?.[Math.floor((x - b.x) / b.cellSize)]?.[Math.floor((y - b.y) / b.cellSize)];
  return !!cell && cellPresent(cell);
}

/** Preserve nearby walls, occluders and gardens in the outro's private simulation.
 * Include cold recipients even if the camera did not select them for a strike. */
export function includeFireNeighbors(t: Town, active: Set<Building>) {
  const h = t.hazards;
  if (!h) return;
  const areas: (Point & { reach: number })[] = [];
  for (const { building, cell } of h.fires) {
    const { x, y } = cellCenter(building, cell);
    areas.push({ x, y, reach: THROW + building.cellSize * 0.5 });
  }
  for (const a of h.burn.hot) areas.push({ x: a.x, y: a.y, reach: a.r + GAP });
  for (const p of h.pools) {
    areas.push({ x: p.x, y: p.y, reach: p.r + GAP });
    for (const q of p.path ?? []) areas.push({ ...q, reach: 0.48 + GAP });
  }
  for (const e of h.burn.spread?.embers ?? []) areas.push({ x: e.tx, y: e.ty, reach: GAP });
  if (!areas.length) return;
  for (const b of t.buildings) {
    if (b.retired || b.fullyDown || active.has(b)) continue;
    const right = b.x + b.w * b.cellSize,
      bottom = b.y + b.d * b.cellSize;
    for (const { x, y, reach } of areas) {
      if (x < b.x - reach || x > right + reach || y < b.y - reach || y > bottom + reach) continue;
      active.add(b);
      break;
    }
  }
}

export function advanceFire(t: Town, h: HazardState, dt: number, ignite: Light) {
  const burn = h.burn;
  if (!h.fires.length && !h.pools.length && !burn.hot.length && !burn.spread?.embers.length) {
    burn.spread?.heat.clear();
    return;
  }
  const state: SpreadState = (burn.spread ??= {
    elapsed: 0,
    heat: new Map(),
    embers: [],
    spent: new Set(),
    lastLaunch: new Map(),
  });
  for (const e of state.embers) e.age += dt;
  state.elapsed += dt;
  if (state.elapsed < STEP - 1e-8) return;
  state.elapsed -= STEP;
  const now = burn.time,
    sky = t.weather.kind;
  const storm = sky === 'downpour' || sky === 'flurries';
  const drought = t.season === 'summer' && (sky === 'dust' || sky === 'shimmer');
  const rate = sky === 'rain' ? 0.5 : storm ? 0.25 : drought ? 1.4 : 1;
  const air = !storm && t.groundCondition !== 'snow';
  const heading = windHeading(t.seed),
    wx = Math.cos(heading),
    wy = Math.sin(heading);
  const fields = t.features.filter((f): f is FieldFeature => f.kind === 'field');
  const stores = t.props.filter(wood);
  const prev = state.heat;
  const next = new Map<string, Warm>();
  state.heat = next;
  for (const b of t.buildings) if (b.gardens) fields.push(...b.gardens);

  // All simultaneous sources contribute at most one tick to each target.
  // Breaking contact or soaking it discards the accumulated exposure.
  function expose(key: string, x: number, y: number, z: number, seconds: number) {
    if (next.has(key) || next.size >= 256) return false;
    const heat = (prev.get(key)?.heat ?? 0) + (rate * STEP) / seconds;
    next.set(key, { x, y, z, heat });
    return heat >= 1 - 1e-6;
  }
  const sampled = new Map<number, FieldFeature | boolean>();
  function fuel(x: number, y: number): FieldFeature | boolean {
    const k = surfaceKey(x, y);
    if (
      !air ||
      sky === 'rain' ||
      state.spent.has(k) ||
      t.firebreaks?.has(k) ||
      damp(t, x, y) ||
      x < t.minX ||
      x > t.maxX ||
      y < t.minY ||
      y > t.maxY
    )
      return false;
    const cached = sampled.get(k);
    if (cached !== undefined) return cached;
    sampled.set(k, false);
    if (
      pointOnRoad(t.network, x, y, 0) ||
      t.buildings.some((b) => occupied(b, x, y)) ||
      (t.loose?.height(x, y) ?? 0) > 0.04
    )
      return false;
    for (const f of fields) {
      const i = fieldSample(f, x, y);
      if (i < 0) continue;
      if (f.churn[i] || !(f.state === 'stubble' || f.state === 'mature')) return false;
      sampled.set(k, f);
      return f;
    }
    const cover = coverAtPoint(t, x, y);
    const dry =
      cover === 'field-stubble' ||
      cover === 'field-mature' ||
      ((drought || t.season === 'autumn') &&
        (cover === 'grass' || cover === 'scrub' || cover === 'forest-floor' || cover === 'planted'));
    sampled.set(k, dry);
    return dry;
  }

  // The advancing edge gets the parent's deadline, but each metre of straw
  // burns for only a few seconds. The spent mask stops it looping back.
  function grass(x: number, y: number, until: number, landed = false) {
    const k = surfaceKey(x, y),
      cover = fuel(x, y);
    if (!cover || until - now < 0.3 || burn.hot.length >= 40 || state.spent.size >= 2048) return;
    if (!landed && !expose('g' + k, x, y, 0.13, t.season === 'autumn' && cover !== true ? 0.8 : 1)) return;
    const spot = kindle(h, 'grass', x, y, 0.09, 0.71, Math.min(2.6, until - now));
    if (!spot) return;
    spot.until = until;
    state.spent.add(k);
    if (cover !== true && churnFieldAt(cover, x, y, 0.7, 2)) t.featureRevision++;
  }
  function catchProp(p: Prop, until: number) {
    const q = center(p);
    if (!wood(p) || damp(t, q.x, q.y) || until - now < 0.35) return;
    const flame = kindle(h, hay(p) ? 'hay' : 'wood', q.x, q.y, 0.46, 1.03, Math.min(7, until - now));
    if (flame) {
      p.scorched = true;
      flame.prop = p.id;
    }
  }
  for (let i = state.embers.length - 1; i >= 0; i--) {
    const e = state.embers[i];
    if (air && e.age < e.flight) continue;
    state.embers.splice(i, 1);
    if (!air || damp(t, e.tx, e.ty)) continue;
    const target = stores.find((p) => p.id === e.prop);
    if (target && near(center(target), { x: e.tx, y: e.ty }, 0.47)) catchProp(target, e.until);
    else grass(e.tx, e.ty, e.until, true);
  }
  const clear = (p: Point, q: Point, floor = 0) => {
    const n = Math.ceil(Math.hypot(q.x - p.x, q.y - p.y) / 0.32);
    for (let i = 1; i < n; i++)
      if (t.buildings.some((b) => occupied(b, p.x + ((q.x - p.x) * i) / n, p.y + ((q.y - p.y) * i) / n, floor)))
        return false;
    return true;
  };
  function launch(id: number, p: Point, z: number, life: number) {
    if (
      !air ||
      life < 2.1 ||
      state.embers.length >= 10 ||
      now - (state.lastLaunch.get(id) ?? -9) < (sky === 'rain' ? 5 : 2.5)
    )
      return;
    let best = THROW + 0.001,
      tx = 0,
      ty = 0,
      prop: number | undefined;
    const tryTarget = (x: number, y: number, pid?: number) => {
      const dx = x - p.x,
        dy = y - p.y,
        len = Math.hypot(dx, dy);
      if (
        len < 1.6 ||
        len > THROW ||
        len >= best ||
        wx * dx + wy * dy < len * CONE ||
        damp(t, x, y) ||
        !clear(p, { x, y })
      )
        return;
      best = len;
      tx = x;
      ty = y;
      prop = pid;
    };
    for (const q of stores)
      if (wood(q)) {
        const c = center(q);
        tryTarget(c.x, c.y, q.id);
      }
    if (prop === undefined)
      for (let r = 6; r >= 2 && best > THROW; r--)
        for (const offset of [0, -0.28, 0.28]) {
          const x = Math.round(p.x + r * Math.cos(heading + offset)),
            y = Math.round(p.y + r * Math.sin(heading + offset));
          if (fuel(x, y)) tryTarget(x, y);
          if (best <= THROW) break;
        }
    if (best > THROW) return;
    state.lastLaunch.set(id, now);
    state.embers.push({ ...p, z, tx, ty, prop, age: 0, flight: 0.44 + best * 0.12, until: now + life });
  }
  function walls(p: Point, z: number, floor: number, life: number, reach: number, from?: Building) {
    for (const b of t.buildings) {
      if (b === from || b.fullyDown || b.retired || !b.grid[floor]) continue;
      const cs = b.cellSize,
        r = reach + cs * 0.5,
        x0 = p.x - b.x,
        y0 = p.y - b.y;
      if (x0 < -r || y0 < -r || x0 > b.w * cs + r || y0 > b.d * cs + r) continue;
      if (from && Math.abs((from.elev ?? 0) - (b.elev ?? 0)) > 2.35) continue;
      for (
        let i = Math.max(0, Math.floor((x0 - r) / cs));
        i <= Math.min(b.w - 1, Math.floor((x0 + r) / cs));
        i++
      )
        for (
          let j = Math.max(0, Math.floor((y0 - r) / cs));
          j <= Math.min(b.d - 1, Math.floor((y0 + r) / cs));
          j++
        ) {
          const c = b.grid[floor]?.[i]?.[j];
          if (!c || !cellPresent(c) || c.burning || c.material !== 'wood' || wetWall(t, b, c)) continue;
          const q = cellCenter(b, c),
            dx = p.x - q.x,
            dy = p.y - q.y,
            e = c.exterior;
          const x = q.x + Math.sign(dx) * Math.min(cs * 0.5, Math.abs(dx)),
            y = q.y + Math.sign(dy) * Math.min(cs * 0.5, Math.abs(dy));
          if (!near(p, { x, y }, reach)) continue;
          if (
            from &&
            !(
              (dx >= cs * 0.5 && e.east) ||
              (dx <= -cs * 0.5 && e.west) ||
              (dy >= cs * 0.5 && e.south) ||
              (dy <= -cs * 0.5 && e.north)
            )
          )
            continue;
          if (!clear(p, { x, y }, floor)) continue;
          const key = (from ? 'r' : 'c') + b.id + '/' + floor + '/' + i + '/' + j;
          if (expose(key, x, y, z, from ? 3 : 1)) ignite(b, c, life);
        }
    }
  }
  function surface(p: Point, r: number, until: number, edge = false) {
    if (until - now < 0.3 || damp(t, p.x, p.y)) return;
    for (const prop of stores) {
      if (!wood(prop)) continue;
      const c = center(prop);
      if (!near(c, p, r + 0.42) || damp(t, c.x, c.y) || !clear(p, c)) continue;
      if (expose('p' + prop.id, c.x, c.y, 0.46, 1)) catchProp(prop, until);
    }
    if (!air || sky === 'rain') return;
    const span = edge ? 1 : Math.min(3, Math.ceil(r));
    for (let i = -span; i <= span; i++)
      for (let j = -span; j <= span; j++) {
        const x = Math.round(p.x) + i,
          y = Math.round(p.y) + j;
        if (edge ? Math.abs(i) + Math.abs(j) !== 1 : !near(p, { x, y }, r + 0.36)) continue;
        if (fuel(x, y)) grass(x, y, until);
      }
  }
  // Only facing exterior surfaces radiate. Two connected sections sustain
  // radiant transfer, three in a mature plume can shed a live firebrand.
  const faces = [
    ['north', 0, -1],
    ['east', 1, 0],
    ['south', 0, 1],
    ['west', -1, 0],
  ] as const;
  for (const fire of [...h.fires]) {
    const { building: b, cell: c, t: life } = fire;
    if (!cellPresent(c) || b.retired || life < 0.3) continue;
    const p = cellCenter(b, c);
    let count = 0;
    for (const [, dx, dy] of faces) if (b.grid[c.floor]?.[c.gx + dx]?.[c.gy + dy]?.burning) count++;
    for (const [side, dx, dy] of faces) {
      if (!c.exterior[side]) continue;
      const q = { x: p.x + dx * b.cellSize * 0.5, y: p.y + dy * b.cellSize * 0.5 };
      if (!c.floor) {
        surface(q, 0.82, now + life);
        heatBed(t, h, q.x + 0.35 * dx, q.y + 0.35 * dy, storm ? 0.8 : sky === 'rain' ? 0.55 : 0, life);
      }
      if (count) walls(q, p.z, c.floor, life, GAP, b);
      if (count >= 2 && (fire.age ?? 0) >= 3 && dx * wx + dy * wy > 0.15) launch(b.id, q, p.z + 1, life);
    }
  }
  for (const a of [...burn.hot]) {
    if (a.z > 1.7 || a.fuel === 'wet' || damp(t, a.x, a.y)) continue;
    const life = a.life - a.age;
    walls(a, 0.71, 0, life, Math.min(a.r, 0.85));
    surface(a, a.r, a.until ?? now + life, a.fuel === 'grass');
  }
  for (const p of h.pools) {
    surface(p, p.r, now + p.t);
    for (const q of p.path ?? []) surface(q, 0.48, now + p.t);
  }
}
