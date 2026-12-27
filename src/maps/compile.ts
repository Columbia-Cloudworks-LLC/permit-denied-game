import { deploy, assignRole } from './deploy';
import type { Role } from '../garage/design';
import type { VehicleState } from '../vehicle/types';
import { bindWreck } from '../wreck/runtime';
import { createTown, type Town } from '../world/town';
import { createBuilding, createBuildingFromDefinition, buildingBonus } from '../structure/building';
import { cashFor, rooftopSalvage } from '../structure/cellCash';
import { fixtureCatalog } from '../structure/interior';
import type { Building } from '../structure/types';
import { PileField } from '../sim/pile';
import { paintSurfaceGrid } from '../world/terrain';
import { createRelief, heightAt, seatOnTerrain, updateBounds } from '../world/elevation';
import { archetypeById } from '../world/archetypes';
import { spawnAsset, spawnAssetDefinition } from '../world/catalog';
import { createVehicle } from '../vehicle/runtime';
import { createTraffic, garrisonUnit, postUnit, trafficConfigFor } from '../vehicle/traffic';
import { biomeById } from '../world/biomes';
import { townSeasonState } from '../world/groundCondition';
import { climateForBiome } from '../world/climate';
import { weatherPresetFor } from '../world/season';
import { createDozer } from '../vehicle/dozer';
import { TILE, centre, indexAt, key, type MapFile, type Piece } from './document';
import { catalogFor, resolveLayout, type Catalog, type Layout } from './layout';
import { routes, streets } from './routes';
import { rotateBuilding } from './rotate';

export function salvage(b: Building) {
  const structure = b.cells.reduce(
    (s, c) => s + cashFor(c, 'chip') + Math.max(cashFor(c, 'breach'), cashFor(c, 'collapse')),
    0,
  );
  return (
    structure +
    buildingBonus(b) +
    rooftopSalvage(b.rooftop) +
    b.roofs.reduce((sum, r) => sum + Math.round((r.block?.cash ?? 0) * (b.salvageMultiplier ?? 1)), 0) +
    b.floorTiles.reduce(
      (sum, t) =>
        sum + (t.floor && t.block?.kind === 'slab' ? Math.round(t.block.cash * (b.salvageMultiplier ?? 1)) : 0),
      0,
    ) +
    b.fixtures.reduce((s, f) => s + Math.round(fixtureCatalog(f.kind).cash * (f.salvageMultiplier ?? 1)), 0)
  );
}

function placeholderGrid(o: Piece) {
  // Find an exact square-cell grid for the saved dimensions, including nonstandard cell sizes.
  let cellSize = Math.max(0.1, Math.max(o.w, o.d) / 64, Math.min(1, o.w, o.d));
  let best = Infinity;
  for (let cols = 1; cols <= 64; cols++) {
    const side = o.w / cols,
      rows = Math.round(o.d / side),
      score = Math.abs(1 - side);
    if (rows >= 1 && rows <= 64 && Math.abs(rows * side - o.d) < 1e-6 && score < best) {
      best = score;
      cellSize = side;
    }
  }
  const w = Math.max(1, Math.round(o.w / cellSize)),
    d = Math.max(1, Math.round(o.d / cellSize));
  return { w, d, cellSize };
}
function missingBox(o: Piece, grid: ReturnType<typeof placeholderGrid>) {
  const b = createBuilding({
    x: o.x,
    y: o.y,
    ...grid,
    floors: 1,
    name: 'MISSING ASSET: ' + o.assetId,
    kind: 'shop',
    construction: archetypeById('rivertown').construction,
    roof: 'flat',
    openings: [],
    layout: {
      partitions: false,
      rooms: [{ id: 'missing', kind: 'living', floor: 0, x: 0, y: 0, w: 1, d: 1, finish: 'plank', contents: [] }],
    },
  });
  b.wallColor = 0xe9a736;
  return b;
}
function fillTerrain(t: Town, doc: MapFile, layout: Layout) {
  const n = doc.size * TILE,
    r = doc.rules;
  t.maxX = t.maxY = n;
  t.pile = new PileField(0, 0, n, n);
  t.biome = biomeById(r.biome)!;
  t.climate = climateForBiome(t.biome);
  Object.assign(t, townSeasonState(r.season, t.climate));
  t.weather = weatherPresetFor(r.season, r.weather, t.climate);
  const { network, rails } = routes(layout);
  t.network = network;
  if (rails.length)
    t.cityDecor = {
      rails,
      fountains: [],
      canopies: [],
      monorails: [],
      ferries: [],
      bridges: [],
      props: [],
      gimmicks: [],
      landmarks: [],
    };
  t.streetPaint = (g) => streets(g, network, layout);
  t.surface = paintSurfaceGrid(t, t.seed, (x, y) => {
    const tile = layout.tiles[indexAt({ x, y })];
    const cover = tile?.cover ?? 'grass';
    return tile?.road || tile?.rail || cover === 'asphalt' || cover === 'concrete' ? 'developed' : cover;
  });
  const grade = createRelief(0, 0, n, n, (x, y) => {
    const a = Math.min(n - 1, x),
      b = Math.min(n - 1, y);
    return layout.tiles[key(Math.floor(a / TILE), Math.floor(b / TILE))]?.height ?? 0;
  });
  t.authoredRelief = true;
  t.terrain = network.grade = grade;
  return grade;
}
function setSpawn(t: Town, doc: MapFile) {
  const p = Object.values(doc.pins).find((p) => p.kind === 'spawn')!;
  t.spawnX = p.x;
  t.spawnY = p.y;
  t.spawnHeading = ((p.turn ?? 0) * Math.PI) / 2;
}
function startTraffic(t: Town, doc: MapFile, fleet: Map<VehicleState, Role>) {
  const hazards = Object.values(doc.pins).filter((p) => p.kind === 'hazard');
  for (const [v, role] of fleet) assignRole(t, v, role);
  t.traffic = createTraffic(
    t,
    { ...trafficConfigFor(t), civilians: hazards.length ? 0 : Math.min(8, Math.floor(t.network.segments.length / 2)) },
    fleet.size > 0 || hazards.some((p) => p.unit !== 'fuel'),
  );
  for (const v of fleet.keys()) deploy(t, v);
  for (const p of hazards) {
    if (p.unit === 'fuel') {
      const fuel = spawnAsset('fuel-pump', p.x - 0.5, p.y - 0.5);
      fuel.elev = heightAt(t.terrain, p.x, p.y);
      t.props.push(fuel);
      continue;
    }
    const id = p.unit === 'security' ? 'guard-humvee' : 'police-cruiser';
    const heading = ((p.turn ?? 0) * Math.PI) / 2;
    if (t.traffic) {
      const v = garrisonUnit(t, t.traffic, id, { x: p.x, y: p.y, heading, cx: p.x, cy: p.y, r: 6 });
      if (v) postUnit(v);
    } else t.vehicles.push(createVehicle(id, p.x, p.y, heading));
  }
  if (t.traffic?.exits.length && hazards.length) t.traffic.config.civilians = 3;
}

/** All authoring and game entry points pass through this same production constructor. */
export function compileMap(
  doc: MapFile,
  catalog: Catalog = catalogFor(doc.assets),
  play = false,
  layout = resolveLayout(doc),
) {
  const fleet = new Map<VehicleState, Role>();
  const owners = new Map<string, string>();
  const buildings = new Map<string, Building>(),
    missing = new Set<string>(),
    values = new Map<string, number>();
  const town = createTown({
    seed: doc.baseSeed ?? 419,
    populate: (t) => {
      const grade = fillTerrain(t, doc, layout);
      setSpawn(t, doc);
      let slots = 0;
      function reserve(count: number) {
        slots += count;
        if (slots > 300000) throw new Error('Too many building cells. Try a smaller district.');
      }
      for (const id of Object.keys(layout.objects).sort()) {
        const o = layout.objects[id],
          a = catalog.get(o.assetId),
          at = centre(o);
        const z = layout.tiles[indexAt(at)]?.height ?? 0;
        if (a?.vehicle) {
          const v = createVehicle(a.vehicle.id, at.x, at.y, (o.turn * Math.PI) / 2, o.variant ?? 0);
          seatOnTerrain(grade, v);
          owners.set('vehicle:' + v.id, id);
          t.vehicles.push(v);
          const role = o.role ?? a.vehicle.garage?.design.role;
          if (play && role && role !== 'parked') fleet.set(v, role);
          if (a.wreck) bindWreck(t, { vehicle: v }, a.wreck, o.turn);
          values.set(id, a.vehicle.cash);
        } else if (a?.prop) {
          const p = spawnAssetDefinition(a.prop, o.x, o.y, (o.turn * Math.PI) / 2, o.variant ?? 0, { w: o.w, d: o.d });
          p.parcelAligned = true;
          p.elev = z;
          owners.set('prop:' + p.id, id);
          t.props.push(p);
          if (a.wreck) bindWreck(t, { prop: p }, a.wreck, o.turn);
          values.set(id, a.prop.cash);
        } else {
          let b: Building;
          if (a?.archetype) {
            const def = a.archetype;
            reserve(def.w * def.d * def.floors);
            b = createBuildingFromDefinition(def, a.name, o.x, o.y);
            rotateBuilding(b, o.turn);
          } else {
            missing.add(id);
            const grid = placeholderGrid(o);
            reserve(grid.w * grid.d);
            b = missingBox(o, grid);
          }
          b.elev = z;
          for (let y = Math.floor(o.y); y <= Math.ceil(o.y + o.d); y++)
            for (let x = Math.floor(o.x); x <= Math.ceil(o.x + o.w); x++) grade.height[y * grade.cols + x] = z;
          for (const c of b.cells) {
            c.maxHp = c.hp *= o.strength ?? 1;
            if (o.salvage !== undefined) c.salvageMultiplier = (c.salvageMultiplier ?? 1) * o.salvage;
          }
          if (o.salvage !== undefined) {
            b.salvageMultiplier = o.salvage;
            for (const f of b.fixtures) f.salvageMultiplier = (f.salvageMultiplier ?? 1) * o.salvage;
            for (const f of b.rooftop) f.value = Math.round(f.value * o.salvage);
          }
          owners.set('building:' + b.id, id);
          buildings.set(id, b);
          t.buildings.push(b);
          if (a?.wreck) bindWreck(t, { building: b }, a.wreck, o.turn);
          values.set(id, salvage(b));
        }
      }
      updateBounds(grade);
      for (const p of t.network.nodes) p.elev = heightAt(grade, p.x, p.y);
      for (const s of t.network.segments) for (const p of s.points) p.elev = heightAt(grade, p.x, p.y);
      return t;
    },
  });
  if (play) startTraffic(town, doc, fleet);
  const dozer = createDozer(town.spawnX, town.spawnY, town.spawnHeading);
  return {
    town,
    dozer,
    layout,
    owners,
    buildings,
    values,
    missing,
    total: [...values.values()].reduce((a, b) => a + b, 0),
  };
}
export type Scene = ReturnType<typeof compileMap>;
