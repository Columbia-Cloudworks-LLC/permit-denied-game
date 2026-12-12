import { Assets, Container, Graphics, Mesh, MeshGeometry, Texture } from "pixi.js";
import { drawWorldPoly } from "./drawIso";
import { worldToScreen } from "../world/iso";
import {
  SURFACE_CHUNK,
  SURFACE_FROM_ID,
  SURFACE_ID,
  type SurfaceGrid,
  type TerrainSurface,
} from "../world/terrain";
import type { GroundCondition } from "../world/groundCondition";
import type { SeasonId } from "../world/season";
import { ICE_COLOR, ICE_CRACK } from "../world/season";
import { BLOB47_MASKS } from "./blobMask";
import { ISLAND, type GroundTone } from "./coverPalette";
import { shade } from "./palette";

const BLOB47_INDEX = (() => {
  const table = new Int16Array(256);
  table.fill(-1);
  BLOB47_MASKS.forEach((mask, i) => {
    table[mask] = i;
  });
  return table;
})();

/** Cardinal-only 3×3 (N/E/S/W match, corners off) compact 47-index. */
export const BLOB_CARDINAL_INDEX = blobIndexFromBits(true, false, true, false, true, false, true, false);
/** Fully surrounded 3×3 compact 47-index. */
export const BLOB_FULL_INDEX = blobIndexFromBits(true, true, true, true, true, true, true, true);

export function blob47Masks(): readonly number[] {
  return BLOB47_MASKS;
}

export function blobIndex47(
  n: boolean,
  ne: boolean,
  e: boolean,
  se: boolean,
  s: boolean,
  sw: boolean,
  w: boolean,
  nw: boolean,
): number {
  return blobIndexFromBits(n, ne, e, se, s, sw, w, nw);
}

function blobIndexFromBits(
  n: boolean,
  ne: boolean,
  e: boolean,
  se: boolean,
  s: boolean,
  sw: boolean,
  w: boolean,
  nw: boolean,
): number {
  const NE = ne && n && e;
  const SE = se && s && e;
  const SW = sw && s && w;
  const NW = nw && n && w;
  const mask =
    (n ? 1 : 0) |
    (NE ? 2 : 0) |
    (e ? 4 : 0) |
    (SE ? 8 : 0) |
    (s ? 16 : 0) |
    (SW ? 32 : 0) |
    (w ? 64 : 0) |
    (NW ? 128 : 0);
  const index = BLOB47_INDEX[mask]!;
  return index < 0 ? 0 : index;
}

const SOLID_SURFACES: readonly TerrainSurface[] = [
  "grass",
  "scrub",
  "dirt",
  "prairie",
  "duff",
  "leaf-litter",
  "gravel",
  "forest-floor",
  "field",
  "wet-edge",
  "water",
  "rock",
  "talus",
  "wash",
  "sand",
];

const DIRT_FROM: readonly TerrainSurface[] = ["grass", "prairie", "leaf-litter", "duff", "scrub"];
const FIELD_TO: readonly TerrainSurface[] = ["grass", "prairie", "dirt"];

const ATLAS_URL = "/terrain/ground.json";

interface AtlasFrame {
  name: string;
  u0: number;
  v0: number;
  u1: number;
  v1: number;
}

interface TerrainAtlas {
  texture: Texture;
  frames: Map<string, AtlasFrame>;
  revision: number;
}

let atlasPromise: Promise<TerrainAtlas | null> | null = null;
let loadedAtlas: TerrainAtlas | null = null;
let atlasRevision = 0;

export function terrainAtlasRevision(): number {
  return atlasRevision;
}

export function ensureTerrainAtlas(): Promise<TerrainAtlas | null> {
  if (loadedAtlas) return Promise.resolve(loadedAtlas);
  if (atlasPromise) return atlasPromise;
  atlasPromise = loadAtlas().then((atlas) => {
    loadedAtlas = atlas;
    if (atlas) atlasRevision++;
    return atlas;
  });
  return atlasPromise;
}

async function loadAtlas(): Promise<TerrainAtlas | null> {
  try {
    const sheet = await Assets.load(ATLAS_URL);
    const textures = (sheet?.textures ?? {}) as Record<string, Texture>;
    // Pixi's Spritesheet no longer exposes a whole-sheet `texture`; build one over the frames' shared source.
    const framed = Object.values(textures)[0];
    const source = (sheet?.texture as Texture | undefined) ?? (framed ? new Texture({ source: framed.source }) : Texture.WHITE);
    const frames = atlasFrames(textures, source);
    if (!frames.size) return fallbackAtlas();
    return { texture: source, frames, revision: atlasRevision + 1 };
  } catch {
    return fallbackAtlas();
  }
}

/** Each named sheet frame as UVs within the sheet texture. */
function atlasFrames(textures: Record<string, Texture>, source: Texture): Map<string, AtlasFrame> {
  const width = source.width || source.source?.width || 1;
  const height = source.height || source.source?.height || 1;
  const frames = new Map<string, AtlasFrame>();
  for (const [name, tex] of Object.entries(textures)) {
    const frame = tex.frame;
    frames.set(name, {
      name,
      u0: frame.x / width,
      v0: frame.y / height,
      u1: (frame.x + frame.width) / width,
      v1: (frame.y + frame.height) / height,
    });
  }
  return frames;
}

function fallbackAtlas(): TerrainAtlas {
  const texture = Texture.WHITE;
  const frames = new Map<string, AtlasFrame>();
  const dummy: AtlasFrame = { name: "white", u0: 0, v0: 0, u1: 1, v1: 1 };
  for (const surface of SOLID_SURFACES) {
    for (let v = 0; v < 3; v++) {
      frames.set(`${surface}-${v}`, dummy);
      frames.set(`snow-${surface}-${v}`, dummy);
    }
  }
  frames.set("wet-edge__any-0", dummy);
  frames.set("water__wet-edge-0", dummy);
  return { texture, frames, revision: 0 };
}

export function chunkCount(grid: SurfaceGrid): { chunks: number; cells: number } {
  const chunksX = Math.ceil(grid.cols / SURFACE_CHUNK);
  const chunksY = Math.ceil(grid.rows / SURFACE_CHUNK);
  return { chunks: chunksX * chunksY, cells: grid.cols * grid.rows };
}

/** All Graphics here own their contexts. Pixi skips context disposal with an
 * options object unless explicitly requested. Atlas textures stay shared. */
export function clearTerrainLayer(layer: Container): void {
  for (const child of layer.removeChildren()) child.destroy({ children: true, context: true });
}

export function buildTerrainChunks(
  parent: Container,
  grid: SurfaceGrid,
  atlas?: TerrainAtlas | null,
  condition: GroundCondition = "clear",
  season: SeasonId = "summer",
  tone?: GroundTone,
): number {
  clearTerrainLayer(parent);
  // Snow buries the desert floor like any other; without it arid ground shows its soil.
  const arid = !!tone?.arid && condition !== "snow";
  paintTerrainSkirt(parent, grid, arid ? tone : undefined);
  const sheet = atlas ?? loadedAtlas ?? fallbackAtlas();
  const chunksX = Math.ceil(grid.cols / SURFACE_CHUNK);
  const chunksY = Math.ceil(grid.rows / SURFACE_CHUNK);
  for (let cy = 0; cy < chunksY; cy++) {
    for (let cx = 0; cx < chunksX; cx++) {
      const mesh = buildChunkMesh(grid, cx, cy, sheet, condition, season, arid);
      if (mesh) parent.addChild(mesh);
    }
  }
  if (arid) paintSoilWash(parent, grid, tone.soil.verge);
  if (tone?.island && condition !== "snow") paintIslandWash(parent, grid, tone.soil.verge);
  if (tone ? tone.frozen : condition === "snow") paintFrozenWater(parent, grid);
  return chunksX * chunksY;
}

/** Turf and woodland floor take the soil wash. Water, irrigated fields, pads and bare-rock landforms keep their own colour. */
const WASH_SURFACES: ReadonlySet<number> = new Set(
  (["grass", "scrub", "dirt", "prairie", "leaf-litter", "duff", "forest-floor", "forest-core"] as const).map((surface) => SURFACE_ID[surface]),
);
const SOIL_WASH_ALPHA = 0.55;

/**
 * Desert floor: a translucent layer of the zone's soil over the tile sheet, in row runs, so
 * the sheet's texture still reads through caliche, sandstone or sand.
 */
function paintSoilWash(parent: Container, grid: SurfaceGrid, color: number): void {
  const g = new Graphics();
  for (let iy = 0; iy < grid.rows; iy++) {
    let run = -1;
    for (let ix = 0; ix <= grid.cols; ix++) {
      const open = ix < grid.cols && WASH_SURFACES.has(grid.surface[iy * grid.cols + ix]!) && !grid.irrigated?.[iy * grid.cols + ix];
      if (open && run < 0) run = ix;
      if (open || run < 0) continue;
      const x0 = grid.ox + run, x1 = grid.ox + ix, y0 = grid.oy + iy;
      drawWorldPoly(g, [
        { x: x0, y: y0, z: 0.005 },
        { x: x1, y: y0, z: 0.005 },
        { x: x1, y: y0 + 1, z: 0.005 },
        { x: x0, y: y0 + 1, z: 0.005 },
      ], color, SOIL_WASH_ALPHA);
      run = -1;
    }
  }
  parent.addChild(g);
}

const ISLAND_LUSH: ReadonlySet<number> = new Set(
  (["grass", "scrub", "prairie", "leaf-litter", "duff", "forest-floor", "forest-core", "field", "wet-edge"] as const).map((surface) => SURFACE_ID[surface]),
);
/** How many cells out from the shore the shallows run; the first is surf. */
const SHALLOWS = 4;

/** Cells of open water from the nearest land, 1 at the shore, capped one past the shallows. */
function shoreDistance(grid: SurfaceGrid): Uint8Array {
  const far = SHALLOWS + 1, dist = new Uint8Array(grid.cols * grid.rows).fill(far);
  let frontier: number[] = [];
  for (let i = 0; i < dist.length; i++) if (grid.surface[i] !== SURFACE_ID.water) { dist[i] = 0; frontier.push(i); }
  for (let d = 1; d < far && frontier.length; d++) {
    const next: number[] = [];
    for (const i of frontier) {
      const ix = i % grid.cols, iy = (i - ix) / grid.cols;
      for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]] as const) {
        const jx = ix + dx, jy = iy + dy;
        if (jx < 0 || jy < 0 || jx >= grid.cols || jy >= grid.rows) continue;
        const j = jy * grid.cols + jx;
        if (dist[j]! <= d) continue;
        dist[j] = d;
        next.push(j);
      }
    }
    frontier = next;
  }
  return dist;
}

/**
 * A tropical island's ground, as translucent washes over the tile sheet in row runs: emerald over
 * everything that grows, the red volcanic soil over bare dirt, coral over sand, near-black basalt
 * over rock and talus, and water that pales to turquoise toward the shore and breaks white on it.
 */
function paintIslandWash(parent: Container, grid: SurfaceGrid, soil: number): void {
  const g = new Graphics();
  const shore = shoreDistance(grid);
  const washOf = (i: number): readonly [color: number, alpha: number] | undefined => {
    const id = grid.surface[i]!;
    if (id === SURFACE_ID.water) {
      const d = shore[i]!;
      return d > SHALLOWS ? undefined : d === 1 ? [ISLAND.surf, 0.34] : [ISLAND.shallows, 0.5 - (d - 2) * 0.14];
    }
    if (id === SURFACE_ID.dirt) return [soil, 0.6];
    if (id === SURFACE_ID.sand) return [ISLAND.sand, 0.45];
    if (id === SURFACE_ID.rock || id === SURFACE_ID.talus) return [ISLAND.basalt, id === SURFACE_ID.rock ? 0.6 : 0.42];
    return ISLAND_LUSH.has(id) ? [ISLAND.emerald, 0.3] : undefined;
  };
  for (let iy = 0; iy < grid.rows; iy++) {
    let run = -1, wash: readonly [number, number] | undefined;
    for (let ix = 0; ix <= grid.cols; ix++) {
      const next = ix < grid.cols ? washOf(iy * grid.cols + ix) : undefined;
      const same = !!next && !!wash && next[0] === wash[0] && next[1] === wash[1];
      if (same) continue;
      if (wash && run >= 0) {
        const x0 = grid.ox + run, x1 = grid.ox + ix, y0 = grid.oy + iy;
        drawWorldPoly(g, [
          { x: x0, y: y0, z: 0.005 },
          { x: x1, y: y0, z: 0.005 },
          { x: x1, y: y0 + 1, z: 0.005 },
          { x: x0, y: y0 + 1, z: 0.005 },
        ], wash[0], wash[1]);
      }
      wash = next;
      run = next ? ix : -1;
    }
  }
  parent.addChild(g);
}

export function paintTerrainSkirt(parent: Container, grid: SurfaceGrid, arid?: GroundTone): void {
  const g = new Graphics();
  const pad = 8;
  const x0 = grid.ox - pad;
  const y0 = grid.oy - pad;
  const x1 = grid.ox + grid.cols + pad;
  const y1 = grid.oy + grid.rows + pad;
  drawWorldPoly(g, [
    { x: x0, y: y0, z: -0.04 },
    { x: x1, y: y0, z: -0.04 },
    { x: x1, y: y1, z: -0.04 },
    { x: x0, y: y1, z: -0.04 },
  ], arid ? shade(arid.soil.verge, 0.6) : 0x243218, 1);
  drawWorldPoly(g, [
    { x: grid.ox, y: grid.oy, z: -0.02 },
    { x: grid.ox + grid.cols, y: grid.oy, z: -0.02 },
    { x: grid.ox + grid.cols, y: grid.oy + grid.rows, z: -0.02 },
    { x: grid.ox, y: grid.oy + grid.rows, z: -0.02 },
  ], arid ? arid.soil.verge : 0x5a7340, 1);
  parent.addChild(g);
}

function paintFrozenWater(parent: Container, grid: SurfaceGrid): void {
  const g = new Graphics();
  let painted = 0;
  for (let iy = 0; iy < grid.rows; iy++) {
    for (let ix = 0; ix < grid.cols; ix++) {
      if (grid.surface[iy * grid.cols + ix] !== SURFACE_ID.water) continue;
      const wx = grid.ox + ix;
      const wy = grid.oy + iy;
      drawWorldPoly(g, [
        { x: wx, y: wy, z: 0.02 },
        { x: wx + 1, y: wy, z: 0.02 },
        { x: wx + 1, y: wy + 1, z: 0.02 },
        { x: wx, y: wy + 1, z: 0.02 },
      ], ICE_COLOR, 0.88);
      if ((ix + iy) % 5 === 0) {
        drawWorldPoly(g, [
          { x: wx + 0.15, y: wy + 0.45, z: 0.03 },
          { x: wx + 0.85, y: wy + 0.5, z: 0.03 },
          { x: wx + 0.82, y: wy + 0.58, z: 0.03 },
          { x: wx + 0.12, y: wy + 0.53, z: 0.03 },
        ], ICE_CRACK, 0.55);
      }
      painted++;
    }
  }
  if (painted) parent.addChild(g);
}

type TileQuad = { x: number; y: number; frame: AtlasFrame };

/** A cell's base tile, then its overlay; a missing variant falls back to variant 0 (or grass). */
function pushCellQuads(quads: TileQuad[], grid: SurfaceGrid, ix: number, iy: number, atlas: TerrainAtlas, condition: GroundCondition, season: SeasonId, arid: boolean): void {
  const cell = describeCell(grid, ix, iy, condition, season, arid);
  if (!cell) return;
  const wx = grid.ox + ix;
  const wy = grid.oy + iy;
  const base = atlas.frames.get(cell.base) ?? atlas.frames.get("grass-0");
  if (base) quads.push({ x: wx, y: wy, frame: base });
  if (!cell.overlay) return;
  const over = atlas.frames.get(cell.overlay) ?? atlas.frames.get(`${cell.overlay.replace(/-\d+$/, "-0")}`);
  if (over) quads.push({ x: wx, y: wy, frame: over });
}

function buildChunkMesh(
  grid: SurfaceGrid,
  cx: number,
  cy: number,
  atlas: TerrainAtlas,
  condition: GroundCondition,
  season: SeasonId,
  arid: boolean,
): Mesh | null {
  const x0 = cx * SURFACE_CHUNK;
  const y0 = cy * SURFACE_CHUNK;
  const x1 = Math.min(grid.cols, x0 + SURFACE_CHUNK);
  const y1 = Math.min(grid.rows, y0 + SURFACE_CHUNK);
  const quads: TileQuad[] = [];
  for (let iy = y0; iy < y1; iy++) {
    for (let ix = x0; ix < x1; ix++) pushCellQuads(quads, grid, ix, iy, atlas, condition, season, arid);
  }
  if (!quads.length) return null;
  const positions = new Float32Array(quads.length * 8);
  const uvs = new Float32Array(quads.length * 8);
  const indices = new Uint32Array(quads.length * 6);
  for (let i = 0; i < quads.length; i++) {
    const q = quads[i]!;
    const a = worldToScreen(q.x, q.y);
    const b = worldToScreen(q.x + 1, q.y);
    const c = worldToScreen(q.x + 1, q.y + 1);
    const d = worldToScreen(q.x, q.y + 1);
    const o = i * 8;
    positions[o] = a.x;
    positions[o + 1] = a.y;
    positions[o + 2] = b.x;
    positions[o + 3] = b.y;
    positions[o + 4] = c.x;
    positions[o + 5] = c.y;
    positions[o + 6] = d.x;
    positions[o + 7] = d.y;
    const f = q.frame;
    uvs[o] = f.u0;
    uvs[o + 1] = f.v0;
    uvs[o + 2] = f.u1;
    uvs[o + 3] = f.v0;
    uvs[o + 4] = f.u1;
    uvs[o + 5] = f.v1;
    uvs[o + 6] = f.u0;
    uvs[o + 7] = f.v1;
    const io = i * 6;
    const vo = i * 4;
    indices[io] = vo;
    indices[io + 1] = vo + 1;
    indices[io + 2] = vo + 2;
    indices[io + 3] = vo;
    indices[io + 4] = vo + 2;
    indices[io + 5] = vo + 3;
  }
  const geometry = new MeshGeometry({ positions, uvs, indices });
  const mesh = new Mesh({ geometry, texture: atlas.texture });
  mesh.once("destroyed", () => geometry.destroy(true));
  return mesh;
}

export function describeCell(
  grid: SurfaceGrid,
  ix: number,
  iy: number,
  condition: GroundCondition = "clear",
  season: SeasonId = "summer",
  arid = false,
): { base: string; overlay?: string } | null {
  const i = iy * grid.cols + ix;
  const id = grid.surface[i]!;
  const variant = grid.variant[i] ?? 0;
  const surface = SURFACE_FROM_ID[id] ?? "grass";
  if (surface === "developed") {
    return { base: terrainSolidFrame("gravel", variant, condition) };
  }
  if (surface === "forest-core" || surface === "forest-floor") {
    return { base: terrainSolidFrame("duff", variant, condition) };
  }
  const baseKind = baseSurface(surface);
  const turf = baseKind === "grass" || baseKind === "prairie" || baseKind === "leaf-litter";
  // Snowless desert has no turf or leaf fall: open ground is bare dirt under the soil wash.
  const bare = arid && condition !== "snow" && turf && surface !== "field" && !grid.irrigated?.[i];
  const framed = bare ? "dirt" : season === "autumn" && (baseKind === "grass" || baseKind === "prairie") ? "leaf-litter" : baseKind;
  const base = terrainSolidFrame(framed, variant, condition);
  if (condition === "snow" && surface !== "water") {
    return { base };
  }
  if (bare && surface !== "wet-edge") return { base };
  const overlay = pickOverlay(grid, ix, iy, surface);
  return overlay ? { base, overlay } : { base };
}

export function terrainSolidFrame(
  surface: Exclude<TerrainSurface, "developed" | "forest-core">,
  variant: number,
  condition: GroundCondition = "clear",
): string {
  const name = `${surface}-${variant}`;
  return condition === "snow" && surface !== "water" ? `snow-${name}` : name;
}

function baseSurface(surface: TerrainSurface): Exclude<TerrainSurface, "developed" | "forest-core"> {
  switch (surface) {
    case "grass":
    case "scrub":
    case "dirt":
    case "prairie":
    case "duff":
    case "leaf-litter":
    case "gravel":
    case "water":
    case "rock":
    case "talus":
    case "wash":
    case "sand":
      return surface;
    case "forest-floor":
    case "forest-core":
      return "duff";
    case "field":
      return "prairie";
    case "wet-edge":
      return "grass";
    case "developed":
      return "gravel";
    default: {
      const _never: never = surface;
      return _never;
    }
  }
}

function pickOverlay(grid: SurfaceGrid, ix: number, iy: number, surface: TerrainSurface): string | undefined {
  if (surface === "water") {
    const idx = neighborBlob(grid, ix, iy, (id) => id === SURFACE_ID.water);
    return `water__wet-edge-${idx}`;
  }
  if (surface === "wet-edge") {
    const idx = neighborBlob(grid, ix, iy, (id) => id === SURFACE_ID["wet-edge"] || id === SURFACE_ID.water);
    return `wet-edge__any-${idx}`;
  }
  if (surface === "field") {
    const to = majorityNeighbor(grid, ix, iy, FIELD_TO) ?? "grass";
    const idx = neighborBlob(grid, ix, iy, (id) => id === SURFACE_ID.field);
    return `field__${to}-${idx}`;
  }
  if (DIRT_FROM.includes(surface) && hasNeighbor(grid, ix, iy, SURFACE_ID.dirt)) {
    const idx = neighborBlob(grid, ix, iy, (id) => id === SURFACE_ID[surface]);
    return `${surface}__dirt-${idx}`;
  }
  return undefined;
}

function majorityNeighbor(grid: SurfaceGrid, ix: number, iy: number, allowed: readonly TerrainSurface[]): TerrainSurface | undefined {
  const counts = new Map<TerrainSurface, number>();
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0]] as const) {
    const j = cellAt(grid, ix + dx, iy + dy);
    if (j < 0) continue;
    const name = SURFACE_FROM_ID[grid.surface[j]!] ?? "grass";
    if (!allowed.includes(name)) continue;
    counts.set(name, (counts.get(name) ?? 0) + 1);
  }
  let best: TerrainSurface | undefined;
  let n = 0;
  for (const [name, c] of counts) {
    if (c > n) {
      n = c;
      best = name;
    }
  }
  return best ?? allowed[0];
}

function hasNeighbor(grid: SurfaceGrid, ix: number, iy: number, id: number): boolean {
  for (const [dx, dy] of [[0, -1], [1, 0], [0, 1], [-1, 0], [1, -1], [1, 1], [-1, 1], [-1, -1]] as const) {
    const j = cellAt(grid, ix + dx, iy + dy);
    if (j >= 0 && grid.surface[j] === id) return true;
  }
  return false;
}

function neighborBlob(grid: SurfaceGrid, ix: number, iy: number, match: (id: number) => boolean): number {
  const n = matchId(grid, ix, iy - 1, match);
  const e = matchId(grid, ix + 1, iy, match);
  const s = matchId(grid, ix, iy + 1, match);
  const w = matchId(grid, ix - 1, iy, match);
  const ne = matchId(grid, ix + 1, iy - 1, match);
  const se = matchId(grid, ix + 1, iy + 1, match);
  const sw = matchId(grid, ix - 1, iy + 1, match);
  const nw = matchId(grid, ix - 1, iy - 1, match);
  return blobIndexFromBits(n, ne, e, se, s, sw, w, nw);
}

function matchId(grid: SurfaceGrid, ix: number, iy: number, match: (id: number) => boolean): boolean {
  const j = cellAt(grid, ix, iy);
  if (j < 0) return false;
  return match(grid.surface[j]!);
}

function cellAt(grid: SurfaceGrid, ix: number, iy: number): number {
  if (ix < 0 || iy < 0 || ix >= grid.cols || iy >= grid.rows) return -1;
  return iy * grid.cols + ix;
}
