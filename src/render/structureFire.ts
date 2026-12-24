import type { Graphics } from 'pixi.js';
import { FLOOR_Z, ISO_W, ISO_Z } from '../game/constants';
import type { Building, Cell, RoofSection } from '../structure/types';
import { cellPresent } from '../structure/types';
import { displacedRoofVerts, roofCoverage } from '../structure/roof';
import type { HazardState } from '../sim/fuse';
import type { Town } from '../world/town';
import { worldToScreen } from '../world/iso';
import { Plume, noise } from './blast';
import { barnOpening, barnSash, barnPitch, barnCupola } from './farms/barn';

type Point = { x: number; y: number };
export type EmitFire = (
  p: Point,
  size: number,
  t: number,
  mode: Plume,
  alpha: number,
  flow: number,
  seed: number,
  angle?: number,
) => void;
type Fire = { cell: Cell; age: number; life: number; since: number };
const { max, min, abs, sin, exp } = Math;
const sat = (v: number) => max(0, min(1, v));

// Heat reflected in the window recess. Leave the rails in silhouette
// until the fire reaches the outside. Coordinates follow the facade slope.
function aperture(
  g: Graphics,
  p: Point,
  side: number,
  width: number,
  height: number,
  heat: number,
  age: number,
  seed: number,
  door: boolean,
) {
  const point = (u: number, v: number) => [p.x + u, p.y - v - side * 0.5 * u];
  const rect = (x: number, y: number, w: number, h: number, color: number, alpha: number) => {
    g.poly([...point(x, y), ...point(x + w, y), ...point(x + w, y + h), ...point(x, y + h)]).fill({ color, alpha });
  };
  const pulse = 0.86 + 0.1 * sin(age * 12 + seed) + 0.04 * sin(age * 31 + seed);
  const soot = sat((age - 1.6) * 0.36);
  for (let j = 0; j < 6; j++) {
    const x = width * (j / 6 - 0.5),
      h = (0.25 + 0.75 * noise(seed + j)) * height;
    rect(x, height, width / 5.7, h, 0x241617, 0.74 * soot);
  }
  rect(-width * 0.57, -1, width * 1.14, height + 2, 0x501c0b, 0.72 * heat);
  rect(-width * 0.5, 0, width, height, 0xff4807, heat * pulse);
  rect(-width * 0.46, height * 0.26, width * 0.92, height * 0.71, 0xffba24, heat * pulse);
  rect(-width * 0.45, height * 0.64, width * 0.9, height * 0.33, 0xffed8b, heat * pulse);
  rect(-width * 0.55, height, width * 1.1, 1.3, 0xffbe4d, 0.81 * heat);
  if (door) {
    // Unburned slats interrupt the light coming through a large opening.
    for (let i = 0; i < 6; i++) {
      const x = width * (i / 6 - 0.5);
      const h = height * (0.15 + 0.31 * noise(seed + i) + 0.07 * sin(6 * age + i));
      rect(x, 0, width / 6, h, 0x411412, 0.58 * heat);
      rect(x, 0, 0.67, height, 0x5f1b09, 0.56 * heat);
    }
    rect(-0.5 * width, height * 0.88, width, height * 0.12, 0x581706, 0.58 * heat);
  } else {
    rect(-0.7, 0, 1.4, height, 0x5e2918, 0.88 * heat);
    rect(-width * 0.5, height * 0.47, width, 1.2, 0x5e2918, 0.85 * heat);
  }
}

// Each roll has a birth time in the simulation. Advect it independently
// of the source, so it keeps climbing when a window or joist is lost.
export function rollSmoke(
  emit: EmitFire,
  p: Point,
  age: number,
  since: number,
  key: number,
  scale: number,
  side: number,
  wind: number,
  strength: number,
  high: boolean,
  reduced: boolean,
  clock = age,
) {
  const gap = (reduced ? (high ? 1.48 : 1.03) : high ? 0.49 : 0.57) + noise(key) * 0.13,
    phase = noise(key + 7) * gap;
  const duration = high ? 3.1 : 2.12;
  const newest = Math.floor((clock + phase) / gap);
  for (let j = 0; j < (reduced ? 3 : high ? 7 : 4); j++) {
    const id = newest - j,
      dt = clock - (id * gap - phase);
    if (dt >= duration || dt > age) break;
    if (dt < since || dt <= 0) continue;
    const k = key + id * 8.749;
    const u = dt / duration,
      swell = Math.sqrt(u);
    const push = side * scale * (0.72 + noise(k + 6) * 0.5) * (1 - exp(-5.8 * dt));
    const rise = scale * (high ? 2.08 : 1.58) * dt * (0.86 + noise(k + 2) * 0.22);
    const x =
      p.x + push + rise * wind * (1.18 + dt * 0.63) + scale * (0.32 * sin(k + dt * 2.48) + noise(k + 4) - 0.5) * swell;
    const y = p.y - rise + 0.35 * abs(push);
    const radius = scale * (0.48 + 1.51 * swell) * (0.78 + 0.44 * noise(k));
    const cover = sat(dt * 4.8) * sat((1 - u) * 2.1) * strength;
    emit({ x, y }, radius, dt, Plume.Roll, cover, (1 - u) * strength, k, side * 0.28 * dt + wind * dt);
  }
}

// Use the same roof coverage and hinge motion as the visible farm skin.
function panels(b: Building) {
  const owners: (RoofSection | undefined)[] = [];
  for (const r of b.roofs) {
    for (const c of roofCoverage(r)) owners[c.gy * b.w + c.gx] = r;
  }
  return (x: number, y: number) => owners[y * b.w + x];
}
function project(b: Building, r: RoofSection, x: number, y: number, z: number) {
  const p = { x: b.x + x * b.cellSize, y: b.y + y * b.cellSize, z: FLOOR_Z + z };
  const v = r.sag || r.state !== 'intact' ? displacedRoofVerts(r, [p])[0]! : p;
  return worldToScreen(v.x, v.y, b.elev + v.z);
}

export function buildingFire(
  town: Town,
  fire: HazardState,
  g: Graphics,
  visible: (p: Point, s: number) => boolean,
  emit: EmitFire,
  wind: number,
  reduced: boolean,
) {
  if (!fire.fires.length && !fire.burn.wakes.length) return;
  const groups = new Map<Building, Fire[]>();
  function append(b: Building, c: Cell, age: number, life: number, since: number) {
    if (b.retired) return;
    let list = groups.get(b);
    if (!list) groups.set(b, (list = []));
    list.push({ cell: c, age, life, since });
  }
  for (const f of fire.fires) {
    // Damage can remove a wall one step before burnCells hands it
    // over to a wake. Retain the column across that step.
    const age = f.age ?? fire.burn.time;
    if (cellPresent(f.cell) || age > 0.3) append(f.building, f.cell, age, f.t, 0);
  }
  for (const w of fire.burn.wakes) {
    const wall = town.buildings.find((b) => b.id === w.wall);
    const cell = wall?.grid[w.floor]?.[w.gx]?.[w.gy];
    if (wall && cell) append(wall, cell, w.burned + w.age, w.life, w.age);
  }
  for (const [wall, bays] of groups) {
    const barn = wall.archetypeId === 'gable-barn';
    const cs = wall.cellSize;
    const roof = barn ? panels(wall) : undefined;
    const base = wall.x * 0.762 + wall.y * 31.01;
    for (const { cell: c, age, life, since } of bays) {
      const gx = c.gx,
        gy = c.gy;
      const key = base + gx * 17.08 + gy * 3.74 + c.floor * 43.3;
      const floor = wall.elev + c.floor * FLOOR_Z;
      const strength = sat((life - since) * 0.86);
      const power = sat((age - since - 0.23) * 0.54) * strength;
      const high = c.floor === wall.floors - 1;
      const standing = !since && cellPresent(c);
      const tile = roof?.(gx, gy);
      const panel = tile?.state === 'gone' ? undefined : tile;
      if (!c.exterior.south && !c.exterior.east) {
        if (high && !barn && standing)
          emit(
            worldToScreen(wall.x + (gx + 0.5) * cs, wall.y + (gy + 0.5) * cs, floor + FLOOR_Z + 0.62),
            26,
            age,
            Plume.Smoke,
            0.4 * power,
            wind,
            key,
          );
        continue;
      }
      for (const side of [-1, 1]) {
        const front = side < 0;
        if (front ? !c.exterior.south : !c.exterior.east) continue;
        const station = front ? gx : gy;
        const id = key + side;
        const x = wall.x + (gx + (front ? 0.5 : 1)) * cs;
        const y = wall.y + (gy + (front ? 1 : 0.5)) * cs;
        const plane = (z: number, d = 0.1) =>
          worldToScreen(x + (front ? 0 : d), y + (front ? d : 0), floor + z * (1 - (c.sag * 0.38) / FLOOR_Z));
        const sill = plane(barn ? barnSash.sill : 0.83);
        if (!visible(sill, 85)) continue;
        const opening = barn
          ? barnOpening(front, station)
          : front && (c.doorS || c.loadingS)
            ? 'door'
            : (front ? c.windowS : c.windowE)
              ? 'window'
              : 'boards';
        const door = opening === 'door';
        const scale = cs * (0.86 + 0.32 * noise(id));
        if (standing) {
          if (opening !== 'boards') {
            const foot = door ? plane(0.08, 0.13) : sill;
            aperture(
              g,
              foot,
              side,
              ISO_W * cs * (door ? 0.85 : barnSash.width),
              ISO_Z * (door ? 1.89 : barn ? barnSash.height : 0.96),
              sat(age * 2.2) * strength,
              age,
              id,
              door,
            );
            const hot = sat((age - 0.53) * 1.51) * strength;
            const gust = 0.97 + 0.12 * sin(3.2 * age + id) + 0.1 * sin(1.79 * age + 9 * id);
            const size = (door ? 29 : 21) * scale * (0.55 + 0.7 * power) * gust;
            emit(foot, size, age, Plume.Window, hot, wind, id, side);
          } else {
            // A thin fire at a board seam leaves the next opening readable.
            emit(plane(0.09), scale * (8 + 7 * power), age, Plume.Timber, power * 0.88, wind, id);
          }
        }
        const lip = barn && front ? barnPitch(min(gx + 0.5, wall.w - gx - 0.5)) : 0.35;
        const eave = panel
          ? project(wall, panel, gx + (front ? 0.5 : 1.2), gy + (front ? 1.18 : 0.5), lip - 0.2)
          : plane(FLOOR_Z + 0.08, 0.19);
        // Smoke already out in the air should not swing down on the hinge.
        const drift = worldToScreen(x + (front ? 0 : 0.2), y + (front ? 0.2 : 0), floor + FLOOR_Z + lip - 0.2);
        const vent = opening !== 'boards' || station % 3 === 0;
        if (vent && high && (!reduced || station % 3 === 0)) {
          const s = (barn ? 16 : 12) * scale;
          rollSmoke(
            emit,
            drift,
            age - 0.38,
            since,
            id + 45,
            s,
            side,
            wind,
            power * (barn ? 0.94 : 0.59),
            false,
            reduced,
          );
        }
        if (standing && high && (panel || !barn)) {
          const hot = sat((age - 1.8 - 0.93 * noise(id)) * 1.2) * strength;
          if (hot > 0 && (!reduced || vent)) {
            const height = (12 + 22 * noise(id - 5)) * scale * (1 + 0.18 * sin(age * 3 + id));
            emit(eave, height, age, Plume.Crest, hot, wind, id + 73, side);
          }
        }
        // When the supporting wall gives, the fire is exposed underneath
        // the tilted panel. Leave heat in the actual pile after the flare.
        if (!standing && !(front && c.exterior.east)) {
          const p = plane(0.13, -0.26);
          emit(p, scale * (51 - 10 * since), since, Plume.Crest, power * sat(2.2 - since), wind, id + 38, side * 0.39);
          if (!reduced)
            rollSmoke(emit, p, since, max(0, since - 1), id + 331, 19, side, wind, power * 0.74, false, false);
        }
      }
    }
    if (roof) loftFire(wall, bays, roof, base, fire.burn.time, g, visible, emit, wind, reduced);
  }
}

function loftFire(
  wall: Building,
  bays: Fire[],
  roof: ReturnType<typeof panels>,
  base: number,
  t: number,
  g: Graphics,
  visible: (p: Point, size: number) => boolean,
  emit: EmitFire,
  wind: number,
  reduced: boolean,
) {
  const cs = wall.cellSize;
  // Heat spreads inwards along the trusses. A buckling seam first
  // chars, then opens into a moving line of fire along the gallery.
  for (const tile of wall.loft ?? []) {
    const v = tile.gy,
      east = tile.gx > wall.w / 2;
    const u = east ? tile.gx - 1 : tile.gx + 1;
    const r = roof(u, v);
    if (!r) continue;
    let hot = 0;
    for (const b of bays) {
      const d = Math.hypot(b.cell.gx - u, b.cell.gy - v);
      const feeding = sat((b.age - 1.45 - d * 0.47) * 0.65) * sat(b.life - b.since) * sat(1 - b.since * 0.29);
      hot = max(hot, feeding * sat(2.24 - d * 0.38));
    }
    if (!hot) continue;
    const seed = base + u * 2.39 + v * 6.73;
    const open = max(r.fallT, roof(tile.gx, v)?.fallT ?? 0);
    const point = (x: number, y: number) => project(wall, r, x, y, barnPitch(min(x, wall.w - x)));
    const seam = noise(63 + seed);
    const edge = u + (east ? 0.18 + seam * 0.78 : 0.12);
    const vent = point(edge, v + 0.21 + 0.6 * noise(9 + seed));
    if (!visible(vent, 90)) continue;
    if (east && r.state !== 'gone') {
      const points = [point(u, v), point(u + 1, v), point(u + 1, v + 1), point(u, v + 1)];
      g.poly(points.flatMap((p) => [p.x, p.y])).fill({ color: 0x1a0d0e, alpha: hot * (0.34 + 0.27 * noise(seed)) });
      for (let j = 0; j < 4; j++) {
        const a = point(edge, v + j * 0.25),
          b = point(edge, v + (j + 1) * 0.25);
        const c = point(edge - (edge - u) * (0.12 + noise(seed + j) * 0.85), v + j * 0.25 + 0.08);
        g.poly([a.x, a.y, b.x, b.y, c.x, c.y]).fill({
          color: 0xff4405,
          alpha: hot * hot * (0.42 + 0.38 * sin(t * 8 + j + seed)),
        });
      }
    }
    if (!east && open < 0.01) continue;
    const draft = 0.52 + 0.23 * sin(2.74 * t + seed) + 0.25 * sin(0.98 * t - v * 2.2);
    const flare = sat((hot - 0.69) * 2.2 + 0.96 * open + draft - seam * 0.68) * hot * (east ? 1 : sat(open * 3.1));
    if (flare <= 0) continue;
    const hearth = worldToScreen(wall.x + (u + 0.5) * cs, wall.y + (v + 0.5) * cs, wall.elev + 0.24);
    const p = { x: vent.x + (hearth.x - vent.x) * open, y: vent.y + (hearth.y - vent.y) * open };
    const wave = 0.9 + 0.13 * sin(t * 2.91 + seed) + 0.09 * sin(t * 5.3 + seed);
    const s = (10 + noise(seed) * 30 + open * 23 + 12 * draft) * wave;
    if (east || !reduced) emit(p, s, t, Plume.Crest, flare, wind, seed, 0.35 * (east ? 1 : -1));
    if (!reduced && (v + (east ? 1 : 0)) % 3 === 0) {
      const exhaust = worldToScreen(wall.x + (u + 0.54) * cs, wall.y + (v + 0.5) * cs, wall.elev + FLOOR_Z + 2.6);
      rollSmoke(emit, exhaust, t, 0, seed + 128, 24 + open * 6, 0, wind, 0.88 * hot, true, false);
    }
  }
  // Smoke collects under the gambrel. The two cupolas and hay door
  // take their heat from the nearest burning bays, including the far wall.
  function outlet(u: number, v: number, door: boolean) {
    const r = roof(u, v);
    if (!r) return;
    let age = 0,
      strength = 0;
    for (const b of bays) {
      const distance = door ? Math.hypot(b.cell.gx - u, b.cell.gy - v) : abs(b.cell.gy - v);
      const arrival = b.age - 0.41 * distance - (door ? 0.67 : 0.91);
      if (arrival <= 0) continue;
      age = max(age, arrival);
      const reach = sat(1 - r.fallT * distance * 0.32);
      strength = max(strength, reach * sat(arrival * 0.52) * sat(b.life - b.since) * sat(1 - b.since * 0.32));
    }
    if (strength <= 0) return;
    const z = door ? 0.56 : barnPitch(wall.w * 0.5) + 0.74;
    const x = u + (door ? 0.5 : 0.26),
      y = v + (door ? 1.13 : 0.83);
    const p = project(wall, r, x, y, z);
    if (!visible(p, 95)) return;
    const key = base + u * 11 + v;
    const hot = strength * sat(1 - r.fallT * 1.8);
    if (door && hot > 0) aperture(g, p, -1, ISO_W * cs * 0.84, ISO_Z * 1.65, hot, age, key, true);
    // Once the roof opens, a hot column still rises through the hole.
    const column = worldToScreen(wall.x + x * cs, wall.y + y * cs, wall.elev + FLOOR_Z + z * (1 - r.fallT * 0.18));
    rollSmoke(emit, column, age, 0, key, door ? 22 : 31, door ? -1 : 0.18, wind, strength * 0.96, true, reduced, t);
    if (hot <= 0) return;
    emit(
      p,
      (door ? 49 : 24) * (0.75 + 0.31 * hot),
      age,
      Plume.Crest,
      hot * sat((age - (door ? 0.6 : 2.05)) * 0.98),
      wind,
      key + 29,
      door ? -1 : 0.26,
    );
  }
  outlet(3, wall.d - 1, true);
  for (let v = 0; v < wall.d; v++) if (barnCupola(v)) outlet(wall.w / 2, v, false);
}
