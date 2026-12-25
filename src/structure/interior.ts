import { DETAILED_FLOORS, paintsFloorSlab } from './coreCollapse';
import { hitObject, objectFragments } from '../sim/objectBehavior';
import { FLOOR_Z } from "../game/constants";
import { floorIndex, releaseFloorIndex } from './floorIndex';
import { roomAt, sharedRoomEdge, stairLandingCells } from "./construction";
import { roofCoverage } from "./roof";
import { getAsset } from "../world/catalog";
import { contentFinish } from "../world/contents";
import { debrisKind, type ParticlePool } from "../fx/particles";
import type {
  Building,
  FixtureKind,
  FloorFinish,
  InteriorFixture,
  Material,
  RoomKind,
  WorldEvent,
} from "./types";
import { cellPresent } from "./types";

export function interiorRoomAt(building: Building, gx: number, gy: number, floor = 0): RoomKind {
  const room = roomAt(building, gx, gy, floor);
  if (!room) throw new Error(`No room at ${floor}:${gx},${gy}`);
  return room.kind;
}

export function fixtureCatalog(kind: FixtureKind) {
  return { ...getAsset(`interior-${kind}`), finish: contentFinish(kind) };
}
function interiorFloorFinish(building: Building, gx: number, gy: number, floor = 0): FloorFinish {
  const room = roomAt(building, gx, gy, floor);
  if (!room) throw new Error(`No room at ${floor}:${gx},${gy}`);
  return room.finish;
}

function cellsCovered(
  building: Building,
  x: number,
  y: number,
  w: number,
  d: number,
  floor: number,
): { gx: number; gy: number }[] {
  const cs = building.cellSize;
  const gx0 = Math.max(0, Math.floor((x - building.x) / cs));
  const gy0 = Math.max(0, Math.floor((y - building.y) / cs));
  const gx1 = Math.min(building.w - 1, Math.floor((x + w - 0.02 - building.x) / cs));
  const gy1 = Math.min(building.d - 1, Math.floor((y + d - 0.02 - building.y) / cs));
  const out: { gx: number; gy: number }[] = [];
  for (let gx = gx0; gx <= gx1; gx++) {
    for (let gy = gy0; gy <= gy1; gy++) {
      if (floorIndex(building).at(floor, gx, gy)) out.push({ gx, gy });
    }
  }
  if (out.length === 0) throw new Error("Object has no supporting floor");
  return out;
}

export function makeFixture(
  building: Building,
  id: number,
  kind: FixtureKind,
  room: RoomKind,
  floor: number,
  x: number,
  y: number,
  w: number,
  d: number,
  h: number,
  roomId = building.layout.rooms.find(r => r.floor === floor && r.kind === room)?.id,
  placementId = `fixture-${id}`,
  rotation = 0,
): InteriorFixture {
  const def = fixtureCatalog(kind);
  if (!roomId) throw new Error("Object must reference an existing room");
  return {
    roomId, placementId,
    pose: { lean: 0, leanX: 0, leanY: 0, crush: 0, roll: 0 },
    id,
    kind,
    room,
    floor,
    support: cellsCovered(building, x, y, w, d, floor),
    x,
    y,
    w,
    d,
    h,
    heading: rotation * Math.PI / 180,
    material: def.material,
    hp: def.hp,
    maxHp: def.hp,
    broken: false,
  };
}

export function generateInteriors(building: Building): InteriorFixture[] {
  const fixtures = planInteriors(building, 0, DETAILED_FLOORS);
  if (building.openDecks && building.archetypeId === "parking-garage" && building.layout.partitions) furnishGarage(building, fixtures);
  return fixtures;
}

/** Construct a plan without installing it in the simulation. The cutaway
 * renderer can query a single exposed storey above the simulation cap. */
export function planInteriors(building: Building, from: number, end: number): InteriorFixture[] {
  const fixtures: InteriorFixture[] = [];
  const bw = building.w * building.cellSize, bd = building.d * building.cellSize;
  for (const room of building.layout.rooms) {
    if (building.openDecks || (room.floor >= from && room.floor < end)) contentFixtures(building, room, fixtures);
  }
  if (!building.layout.partitions) return fixtures;
  for (const stair of building.layout.stairs ?? []) {
    const room = building.layout.rooms.find(r => r.id === stair.a)!;
    if (!building.openDecks && (room.floor < from || room.floor >= end)) continue;
    fixtures.push(makeFixture(building, fixtures.length + 1, stair.kind === 'ramp' ? 'vehicle-ramp' : 'staircase', room.kind, room.floor,
      building.x + stair.x * bw, building.y + stair.y * bd, stair.w * bw, stair.d * bd, FLOOR_Z, room.id, `stairs-${stair.a}-${stair.b}`, stair.rotation??0));
    fixtures[fixtures.length-1]!.landingSupport = stairLandingCells(stair,building.w,building.d,room.floor+1);
  }
  const rooms = building.layout.rooms.filter(r => r.floor >= from && r.floor < Math.min(building.floors, end));
  for (let i = 0; i < rooms.length; i++) for (let j = i + 1; j < rooms.length; j++) partitionFixtures(building, rooms[i]!, rooms[j]!, fixtures);
  return fixtures;
}

/** Use the ordinary fixture damage, salvage and support paths for garage equipment. */
function furnishGarage(b: Building, fixtures: InteriorFixture[]): void {
  const cs = b.cellSize;
  const add = (id: string, floor: number, x: number, y: number, w: number, d: number, h: number) => {
    fixtures.push(makeFixture(b, fixtures.length + 1, "machine", "storage", floor,
      b.x + x * cs, b.y + y * cs, w * cs, d * cs, h, undefined, id));
  };
  const roof = b.floors - 1;
  for (let floor = 0; floor <= roof; floor++) {
    for (const slot of [0, 1, 2, 3, 4, 5]) {
      if ((slot * 7 + 3 * floor + Math.floor(Math.abs(b.x))) % 5 < 2) continue;
      add("auto-" + floor + "-" + slot, floor, 9.12, 1.16 + slot * 1.29, 2.03, .93, .91);
    }
  }
  add("auto-north", roof, 6.17, .49, 1.02, 2.03, .91);
  add("auto-south", roof, 3.44, 7.44, 1.02, 2.03, .91);
  add("auto-south-east", roof, 7.64, 7.44, 1.02, 2.03, .91);
  add("stairs", roof, .24, 6.75, 1.58, 2.76, 1.85);
  add("light-west", roof, .4, .4, .22, .22, 1.8);
  add("light-east", roof, 11.3, 8.95, .22, .22, 1.8);
  add("ticket", 0, 6.1, 9.1, .5, .64, 1.22);
}

type LayoutRoom = Building["layout"]["rooms"][number];

function contentFixtures(building: Building, room: LayoutRoom, fixtures: InteriorFixture[]): void {
  const bw = building.w * building.cellSize, bd = building.d * building.cellSize;
  for (const slot of room.contents) {
    const x = building.x + (room.x + slot.x * room.w) * bw;
    const y = building.y + (room.y + slot.y * room.d) * bd;
    const w = slot.w * room.w * bw, d = slot.d * room.d * bd;
    fixtures.push(makeFixture(building, fixtures.length + 1, slot.kind, room.kind, room.floor, x, y, w, d, slot.h, room.id, slot.id, slot.rotation));
  }
}

/** A thin wall along the edge two rooms share, split around their connecting door if they have one. */
function partitionFixtures(building: Building, a: LayoutRoom, b: LayoutRoom, fixtures: InteriorFixture[]): void {
  const edge = sharedRoomEdge(a, b);
  if (!edge) return;
  const bw = building.w * building.cellSize, bd = building.d * building.cellSize;
  const { vertical } = edge;
  const plane = edge.plane * (vertical ? bw : bd);
  const door = building.layout.connections?.find(c => c.a === a.id && c.b === b.id || c.a === b.id && c.b === a.id);
  for (const [lo, hi] of wallRuns(edge.start * (vertical ? bd : bw), edge.end * (vertical ? bd : bw), door)) {
    if (hi! - lo! < .01) continue;
    const x = building.x + (vertical ? plane - .05 : lo!);
    const y = building.y + (vertical ? lo! : plane - .05);
    fixtures.push(makeFixture(building, fixtures.length + 1, "partition", a.kind, a.floor, x, y,
      vertical ? .1 : hi! - lo!, vertical ? hi! - lo! : .1, FLOOR_Z * .8, a.id, `partition-${a.id}-${b.id}-${lo}`));
  }
}

export function fixtureWorldBox(fixture: InteriorFixture): { x: number; y: number; w: number; d: number } {
  return { x: fixture.x, y: fixture.y, w: fixture.w, d: fixture.d };
}

export interface InteriorFloorSpan {
  floor: number;
  gx0: number;
  gx1: number;
  gy0: number;
  gy1: number;
  finish: FloorFinish;
}

/** Envelope cells are the original walls/columns. Interior voids start gone and are not openings. */
function envelopeOpen(building: Building, gx: number, gy: number, floor: number): boolean {
  const cell = building.grid[floor]?.[gx]?.[gy];
  return !!cell && Object.values(cell.exterior).some(Boolean) && (cell.state === "breached" || !cellPresent(cell) || cell.cladding?.hp === 0);
}

const FLOOR_DIRS = [
  [1, 0],
  [-1, 0],
  [0, 1],
  [0, -1],
] as const;

/** Wall extent along a shared edge, with a gap where the door sits. */
function wallRuns(start: number, end: number, door: { at: number; width: number } | undefined): number[][] {
  if (!door) return [[start, end]];
  const mid = start + (end - start) * door.at, doorHalf = (end - start) * door.width / 2;
  return [[start, mid - doorHalf], [mid + doorHalf, end]];
}

function markIndependentFloorTiles(
  building: Building,
  floor: number,
  marks: (FloorFinish | null)[],
  reveal: boolean,
): void {
  const w = building.w;
  const index = floorIndex(building);
  const tiles = index.byFloor[floor]!.filter(t => t.state === 'intact');
  if (reveal) {
    for (const tile of tiles) marks[tile.gy * w + tile.gx] = interiorFloorFinish(building, tile.gx, tile.gy, floor);
    return;
  }
  floodFromOpenEnvelope(building, floor, tiles, marks);
  // Build coverage only if the component flood left an enclosed tile.
  // Each panel and each of its supports is tested once for this floor.
  let covered: Uint8Array | undefined;
  for (const tile of tiles) {
    const k = tile.gy * w + tile.gx;
    if (marks[k] || index.columns[tile.gx * building.d + tile.gy]!.some(t => t.floor > floor && t.state !== 'gone')) continue;
    covered ??= supportedRoofMask(building, floor);
    if (!covered[k]) marks[k] = interiorFloorFinish(building, tile.gx, tile.gy, floor);
  }
}

/** Mark every intact tile reachable from a tile whose envelope wall is open. */
function floodFromOpenEnvelope(building: Building, floor: number, tiles: readonly { gx: number; gy: number }[], marks: (FloorFinish | null)[]): void {
  const w = building.w;
  const have = new Uint8Array(w * building.d);
  for (const t of tiles) have[t.gy * w + t.gx] = 1;
  const stack: { gx: number; gy: number }[] = [];
  for (const tile of tiles) {
    if (!envelopeOpen(building, tile.gx, tile.gy, floor)) continue;
    marks[tile.gy * w + tile.gx] = interiorFloorFinish(building, tile.gx, tile.gy, floor);
    stack.push(tile);
  }
  while (stack.length) {
    const cur = stack.pop()!;
    for (const [dx, dy] of FLOOR_DIRS) {
      const gx = cur.gx + dx;
      const gy = cur.gy + dy;
      if (gx < 0 || gx >= w || gy < 0 || gy >= building.d) continue;
      if (!have[gy * w + gx] || marks[gy * w + gx]) continue;
      marks[gy * w + gx] = interiorFloorFinish(building, gx, gy, floor);
      stack.push({ gx, gy });
    }
  }
}

function floorMarkFinish(marks: (FloorFinish | null)[], w: number, gx: number, gy: number): FloorFinish | null {
  return marks[gy * w + gx] ?? null;
}

function interiorFloorMarks(building: Building, floor: number, reveal = false): (FloorFinish | null)[] {
  const marks: (FloorFinish | null)[] = new Array(building.w * building.d).fill(null);
  markIndependentFloorTiles(building, floor, marks, reveal);
  return marks;
}

function markedRowMatches(
  marks: (FloorFinish | null)[],
  w: number,
  gx0: number,
  gx1: number,
  gy: number,
  finish: FloorFinish,
  used: boolean[],
): boolean {
  for (let gx = gx0; gx <= gx1; gx++) {
    if (used[gy * w + gx]) return false;
    if (floorMarkFinish(marks, w, gx, gy) !== finish) return false;
  }
  return true;
}

function interiorFloorSignature(building: Building): string {
  return String(building.visualRevision);
}

function coverIndex(building: Building, gx: number, gy: number, floor: number): number {
  return floor * building.w * building.d + gy * building.w + gx;
}

function collectInteriorFloorSpans(building: Building, reveal: boolean | "ground" = false): InteriorFloorSpan[] {
  const spans: InteriorFloorSpan[] = [];
  for (let floor = 0; floor < building.floors && (building.openDecks || paintsFloorSlab(floor)); floor++) {
    const marks = interiorFloorMarks(building, floor, reveal === true || (reveal === "ground" && !floor));
    const used = new Array(building.w * building.d).fill(false);
    for (let gy = 0; gy < building.d; gy++) {
      for (let gx = 0; gx < building.w; gx++) {
        const finish = used[gy * building.w + gx] ? null : marks[gy * building.w + gx];
        if (finish) spans.push(claimFloorSpan(building, floor, marks, used, gx, gy, finish));
      }
    }
  }
  return spans;
}

/** Grow the widest run of one finish from (gx, gy), then extend it down while whole rows match. */
function claimFloorSpan(building: Building, floor: number, marks: (FloorFinish | null)[], used: boolean[], gx: number, gy: number, finish: FloorFinish): InteriorFloorSpan {
  const { w, d } = building;
  let gx1 = gx;
  while (gx1 + 1 < w && !used[gy * w + gx1 + 1] && marks[gy * w + gx1 + 1] === finish) {
    gx1++;
  }
  let gy1 = gy;
  while (gy1 + 1 < d && markedRowMatches(marks, w, gx, gx1, gy1 + 1, finish, used)) {
    gy1++;
  }
  for (let yy = gy; yy <= gy1; yy++) {
    for (let xx = gx; xx <= gx1; xx++) used[yy * w + xx] = true;
  }
  return { floor, gx0: gx, gx1, gy0: gy, gy1, finish };
}

interface InteriorFloorCache {
  sig: string;
  spans: InteriorFloorSpan[];
  cover: Uint8Array;
}

const interiorFloorCache = new WeakMap<Building, InteriorFloorCache>();
const shopFloorCache = new WeakMap<Building, InteriorFloorCache>();
const inspectionFloorCache = new WeakMap<Building, InteriorFloorCache>();

export function releaseInteriorCache(building: Building): void {
  releaseFloorIndex(building);
  interiorFloorCache.delete(building);
  shopFloorCache.delete(building);
  inspectionFloorCache.delete(building);
}

export interface InteriorFloorCoverage {
  spans: InteriorFloorSpan[];
  hasFloor: (gx: number, gy: number, floor: number) => boolean;
}

export function interiorFloorCoverage(building: Building, reveal: boolean | "ground" = false): InteriorFloorCoverage {
  const sig = interiorFloorSignature(building);
  const cache = reveal === "ground" ? shopFloorCache : reveal ? inspectionFloorCache : interiorFloorCache;
  let entry = cache.get(building);
  if (!entry || entry.sig !== sig) {
    const spans = collectInteriorFloorSpans(building, reveal);
    const cover = new Uint8Array(building.floors * building.w * building.d);
    for (const span of spans) {
      for (let gy = span.gy0; gy <= span.gy1; gy++) {
        for (let gx = span.gx0; gx <= span.gx1; gx++) {
          cover[coverIndex(building, gx, gy, span.floor)] = 1;
        }
      }
    }
    entry = { sig, spans, cover };
    cache.set(building, entry);
  }
  return {
    spans: entry.spans,
    hasFloor: (gx, gy, floor) => {
      if (gx < 0 || gy < 0 || floor < 0 || gx >= building.w || gy >= building.d || floor >= building.floors) {
        return false;
      }
      return entry.cover[coverIndex(building, gx, gy, floor)] === 1;
    },
  };
}

/** Adjacent exposed cells of the same finish become one rectangle so floors share an edge. */
export function interiorFloorSpans(building: Building): InteriorFloorSpan[] {
  return interiorFloorCoverage(building).spans;
}

/** Parked cars ride the first lost slab down before breaking into metal fragments. */
export function carDrop(b: Building, f: InteriorFixture): number {
  if (!b.openDecks || !f.placementId.startsWith("auto-") || !f.floor) return 0;
  let drop = 0;
  for (const p of f.support) drop = Math.max(drop, floorIndex(b).at(f.floor, p.gx, p.gy)?.fallT ?? 0);
  return drop;
}

export function fixtureSupported(building: Building, fixture: InteriorFixture): boolean {
  const index = floorIndex(building);
  if (fixture.landingSupport && !fixture.landingSupport.some(s => index.at(s.floor,s.gx,s.gy)?.state === 'intact')) return false;
  // An upstairs loom spans several cells. A sliver at one end cannot hold it up.
  if (building.archetypeId === "textile-mill" && fixture.kind === "machine" && fixture.floor > 0)
    return fixture.support.every(s => index.at(fixture.floor, s.gx, s.gy)?.state === "intact");
  if (building.openDecks && fixture.kind !== "vehicle-ramp")
    return fixture.support.every(s => index.at(fixture.floor, s.gx, s.gy)?.state === "intact");
  return fixture.support.some(s => index.at(fixture.floor, s.gx, s.gy)?.state === 'intact');
}

function bearsCover(building: Building, roof: Building['roofs'][number], floor: number): boolean {
  if (roof.floor < floor || roof.state === 'gone' || roof.state === 'falling') return false;
  for (const p of roof.support) {
    const cell = building.grid[roof.floor]?.[p.gx]?.[p.gy];
    if (!cell || !cellPresent(cell)) return false;
  }
  return true;
}

function supportedRoofMask(building: Building, floor: number): Uint8Array {
  const mask = new Uint8Array(building.w * building.d);
  for (const roof of building.roofs) {
    if (!bearsCover(building, roof, floor)) continue;
    for (const p of roofCoverage(roof)) {
      if (p.gx >= 0 && p.gx < building.w && p.gy >= 0 && p.gy < building.d) mask[p.gy * building.w + p.gx] = 1;
    }
  }
  return mask;
}

export function roofCoversCell(building: Building, gx: number, gy: number, floor: number): boolean {
  return building.roofs.some(roof => bearsCover(building, roof, floor) &&
    roofCoverage(roof).some(p => p.gx === gx && p.gy === gy));
}

export function fixtureExposed(building: Building, fixture: InteriorFixture): boolean {
  if (fixture.broken && !fixtureSupported(building, fixture)) return false;
  const coverage = interiorFloorCoverage(building);
  return fixture.support.some(s => coverage.hasFloor(s.gx, s.gy, fixture.floor));
}

/** Intact furnishings still block the blade. Broken remnants do not. */
export function fixtureSolid(building: Building, fixture: InteriorFixture, coverage?: InteriorFloorCoverage): boolean {
  if (fixture.floor !== 0 || fixture.broken) return false;
  const floors = coverage ?? interiorFloorCoverage(building);
  return fixture.support.some(s => floors.hasFloor(s.gx, s.gy, fixture.floor));
}

export interface FixtureFrag {
  skin?: import("./types").DebrisSkin;
  vz?: number;
  omega?: number;
  pileMass?: number;
  elev: number;
  mass: number;
  shape: import("./types").DebrisShape;
  layer: import("./types").DebrisLayer;
  x: number;
  y: number;
  w: number;
  d: number;
  material: Material;
  vx: number;
  vy: number;
}

function breakFixture(
  building: Building,
  fixture: InteriorFixture,
  particles: ParticlePool,
  events: WorldEvent[],
  nx = 0,
  ny = 1,
): { cash: number; frags: FixtureFrag[] } {
  if (fixture.broken) return { cash: 0, frags: [] };
  fixture.broken = true;
  building.visualRevision++;
  fixture.hp = 0;
  building.collisionDirty = true;
  building.structureDirty = true;
  const cx = fixture.x + fixture.w * 0.5;
  const cy = fixture.y + fixture.d * 0.5;
  const cash = Math.round(fixtureCatalog(fixture.kind).cash * (fixture.salvageMultiplier ?? 1));
  const base = fixture.floor * FLOOR_Z * (1 - Math.min(1, carDrop(building, fixture)) ** 2);
  particles.burst(debrisKind(fixture.material), cx, cy, base + 0.45, 0.55);
  events.push({ kind: "snap", x: cx, y: cy, z: 0.5, mag: 0.35, material: fixture.material, cash });
  if (fixture.kind === "office-desk" || fixture.kind === "filing-cabinet" || fixture.kind === "school-desks") {
    particles.papers(cx,cy,base+.8);
  } else if (fixture.kind === "partition") {
    particles.plume("concrete",cx,cy,base+.65,1,0,.72,5);
  }
  const z=base+.85;
  switch (fixture.kind) {
    case 'soda-tower':
      particles.scatter(cx,cy,z,'drop',24,3,5,[0x732d13,0xff9e29,0xfdf6be]);
      break;
    case 'hoop':
      particles.scatter(cx,cy,z+1,'ball',3,4,4,[0xff7f24]);
      break;
    case 'wash-brush':
      particles.cloud(cx,cy,z,9,2,0xbaf8ff);
      particles.scatter(cx,cy,z,'drop',18,5,4,[0x48dbff,0xffffff]);
      break;
    case 'mall-fountain':
      particles.scatter(cx,cy,z,'drop',32,2,10,[0x54dfff,0x97eeff]);
      particles.scatter(cx,cy,z,'ball',5,3,4,[0xffce52]);
      break;
    case 'arcade-game':
      particles.scatter(cx,cy,z,'ticket',13,4,4,[0xff5083,0xffdf65]);
      break;
    case 'show-car':
      particles.plume('glass',cx,cy,z,nx,ny,1,9,true);
      particles.scatter(cx,cy,z,'strip',6,3,5,[0xb83230,0xa1bfc7]);
      break;
    case 'dj-deck':
      particles.spawn('arc',cx,cy,z,8,5);
      particles.scatter(cx,cy,z,'ticket',10,3,3,[0xff3dcf,0x38efff,0xb676ff]);
      break;
    case 'trampoline':
      particles.scatter(cx,cy,z,'foam',10,4,11,[0x9af22c,0x284fbc,0xff643c]);
      break;
    case 'putt-mill':
      particles.scatter(cx,cy,z,'ball',12,6,6,[0xfaffea,0xff457c,0xf8ee48]);
      break;
    case 'projector':
      particles.scatter(cx,cy,z,'strip',18,4,6,[0x252433,0x696078]);
      particles.cloud(cx,cy,z,5,1,0x80788a);
      break;
  }
  const def = fixtureCatalog(fixture.kind);
  const frags: FixtureFrag[] = objectFragments(def, { ...fixture, elev: base + .15 }, nx, ny);
  return { cash, frags };

}

export function applyFixtureDamage(
  building: Building,
  fixture: InteriorFixture,
  amount: number,
  nx: number,
  ny: number,
  particles: ParticlePool,
  events: WorldEvent[],
  directDozer = false,
): { cash: number; frags: FixtureFrag[] } {
  if (amount <= 0 || fixture.broken) return { cash: 0, frags: [] };
  building.visualRevision++;
  hitObject(fixture, fixtureCatalog(fixture.kind), amount, nx, ny);
  if (fixture.hp > 0) return { cash: 0, frags: [] };
  const result = breakFixture(building, fixture, particles, events, nx, ny);
  if (directDozer && fixture.kind === 'bowling-pins') events.push({ kind: 'bowling-strike', x: fixture.x, y: fixture.y, z: .5, mag: 1 });
  return result;
}

export function stepInteriors(
  building: Building,
  particles: ParticlePool,
  events: WorldEvent[],
): { cash: number; frags: FixtureFrag[] } {
  let cash = 0;
  const frags: FixtureFrag[] = [];
  if (building.fixtures.length === 0) return { cash, frags };
  for (const fixture of building.fixtures) {
    if (fixture.broken) {
      if (!fixtureSupported(building, fixture)) {
        fixture.hp = 0;
      }
      continue;
    }
    const drop = carDrop(building, fixture);
    if (drop > 0 && drop < 1) continue;
    const roofImpact = building.roofs.some(r => r.floor >= fixture.floor && r.state === "gone" && roofCoverage(r).some(c => fixture.support.some(s => s.gx === c.gx && s.gy === c.gy)));
    const floorImpact = fixture.support.some(s => floorIndex(building).at(fixture.floor + 1, s.gx, s.gy)?.state === 'gone');
    // A standing hay gallery shields the stall underneath from peeled sheets.
    const underDeck = building.loft && fixture.support.filter(s=>s.gx<3 || s.gx>=5);
    const lostDeck = underDeck?.some(s=>building.loft!.some(t=>t.gy===s.gy && Math.abs(t.gx-s.gx)<=1 && t.state==="gone"));
    if (fixtureSupported(building, fixture) && !floorImpact && !lostDeck &&
      (!roofImpact || underDeck?.length === fixture.support.length)) continue;
    const out = breakFixture(building, fixture, particles, events, 0.2, 0.4);
    cash += out.cash;
    frags.push(...out.frags);
  }
  return { cash, frags };
}
