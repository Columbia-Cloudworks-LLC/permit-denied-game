import { FLOOR_Z } from "../game/constants";
import { pointBounds } from "../game/math";
import type { ParticlePool } from "../fx/particles";
import { debrisKind } from "../fx/particles";
import type { Building, Material, RoofAxis, RoofSection, RoofStyle, WorldEvent } from "./types";
import { cellPresent } from "./types";

export interface RoofDebrisSpawn {
  wreckRule?: import("../wreck/plan").Rule;
  x: number;
  y: number;
  dx: number;
  dy: number;
  material: Material;
  floor: number;
  cellSize: number;
  source: "roof";
  heading: number;
  elev: number;
  panelW: number;
  panelD: number;
  preservePanelPose?: boolean;
}

function wallTopZ(floors: number): number {
  return floors * FLOOR_Z;
}

function occupiedTop(building: Building): { gx: number; gy: number }[] {
  return building.floorTiles.filter(t => t.floor === building.floors - 1).map(t => ({ gx: t.gx, gy: t.gy }));
}

function bbox(cells: { gx: number; gy: number }[]): { minX: number; maxX: number; minY: number; maxY: number } {
  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  for (const c of cells) {
    if (c.gx < minX) minX = c.gx;
    if (c.gx > maxX) maxX = c.gx;
    if (c.gy < minY) minY = c.gy;
    if (c.gy > maxY) maxY = c.gy;
  }
  return { minX, maxX, minY, maxY };
}

function solidRect(cells: { gx: number; gy: number }[]): boolean {
  if (cells.length === 0) return false;
  const b = bbox(cells);
  const w = b.maxX - b.minX + 1;
  const d = b.maxY - b.minY + 1;
  if (w * d !== cells.length) return false;
  const have = new Set(cells.map((c) => `${c.gx},${c.gy}`));
  for (let gx = b.minX; gx <= b.maxX; gx++) {
    for (let gy = b.minY; gy <= b.maxY; gy++) {
      if (!have.has(`${gx},${gy}`)) return false;
    }
  }
  return true;
}

function connected(cells: { gx: number; gy: number }[]): { gx: number; gy: number }[][] {
  const key = (c: { gx: number; gy: number }) => `${c.gx},${c.gy}`;
  const leftover = new Map(cells.map((c) => [key(c), c]));
  const comps: { gx: number; gy: number }[][] = [];
  const dirs = [
    [1, 0],
    [-1, 0],
    [0, 1],
    [0, -1],
  ] as const;
  while (leftover.size) {
    const start = leftover.values().next().value!;
    leftover.delete(key(start));
    const stack = [start];
    const comp = [start];
    while (stack.length) {
      const cur = stack.pop()!;
      for (const [dx, dy] of dirs) {
        const k = `${cur.gx + dx},${cur.gy + dy}`;
        const n = leftover.get(k);
        if (!n) continue;
        leftover.delete(k);
        stack.push(n);
        comp.push(n);
      }
    }
    comps.push(comp);
  }
  return comps;
}

function roofMaterial(building: Building): Material { return building.construction.roof; }

function chooseAxis(building: Building, cells: { gx: number; gy: number }[]): RoofAxis {
  if (building.roofAxis) return building.roofAxis;
  const b = bbox(cells);
  const w = b.maxX - b.minX + 1;
  const d = b.maxY - b.minY + 1;
  return w >= d ? "x" : "y";
}

function supportOf(
  cells: { gx: number; gy: number }[],
  pred: (c: { gx: number; gy: number }) => boolean,
): { gx: number; gy: number }[] {
  return cells.filter(pred);
}

/** Occupied grid columns of a roof footprint with their world x span; end columns carry the overhang. */
function roofColumns(
  building: Building,
  cells: { gx: number; gy: number }[],
  b: { minX: number; maxX: number },
  oh: number,
): { gx: number; col: { gx: number; gy: number }[]; x0: number; x1: number }[] {
  const cs = building.cellSize;
  const columns = [];
  for (let gx = b.minX; gx <= b.maxX; gx++) {
    const col = cells.filter((c) => c.gx === gx);
    if (col.length === 0) continue;
    const x0 = building.x + gx * cs - (gx === b.minX ? oh : 0);
    const x1 = building.x + (gx + 1) * cs + (gx === b.maxX ? oh : 0);
    columns.push({ gx, col, x0, x1 });
  }
  return columns;
}

export function makeSection(
  id: number,
  style: RoofStyle,
  support: { gx: number; gy: number }[],
  verts: RoofSection["verts"],
  material: Material,
  ridge?: RoofSection["ridge"],
): RoofSection {
  const c = vertsCenter(verts);
  return {
    id,
    floor: 0,
    style,
    support,
    verts,
    ridge,
    state: "intact",
    sag: 0,
    unsupportedTime: 0,
    fallT: 0,
    fallDx: 0,
    fallDy: 0,
    material,
    hingeX: c.x,
    hingeY: c.y,
    hingeZ: c.z,
    tiltAx: 1,
    tiltAy: 0,
  };
}

function worldBox(building: Building, minX: number, maxX: number, minY: number, maxY: number, oh: number) {
  const cs = building.cellSize;
  return {
    x0: building.x + minX * cs - oh,
    x1: building.x + (maxX + 1) * cs + oh,
    y0: building.y + minY * cs - oh,
    y1: building.y + (maxY + 1) * cs + oh,
  };
}

function gablePlanes(
  building: Building,
  cells: { gx: number; gy: number }[],
  axis: RoofAxis,
  id0: number,
): RoofSection[] {
  const b = bbox(cells);
  const eaveZ = wallTopZ(building.floors);
  const ridgeZ = eaveZ + gableRise(building);
  const oh = 0.14;
  const box = worldBox(building, b.minX, b.maxX, b.minY, b.maxY, oh);
  const mat = roofMaterial(building);
  if (axis === "x") {
    const ridgeY = (box.y0 + box.y1) * 0.5;
    const midGy = (b.minY + b.maxY) * 0.5;
    const ridge = { ax: box.x0, ay: ridgeY, az: ridgeZ, bx: box.x1, by: ridgeY, bz: ridgeZ };
    return [
      makeSection(
        id0,
        "gable",
        supportOf(cells, (c) => c.gy <= midGy),
        [
          { x: box.x0, y: box.y0, z: eaveZ },
          { x: box.x1, y: box.y0, z: eaveZ },
          { x: box.x1, y: ridgeY, z: ridgeZ },
          { x: box.x0, y: ridgeY, z: ridgeZ },
        ],
        mat,
        ridge,
      ),
      makeSection(
        id0 + 1,
        "gable",
        supportOf(cells, (c) => c.gy >= midGy),
        [
          { x: box.x0, y: ridgeY, z: ridgeZ },
          { x: box.x1, y: ridgeY, z: ridgeZ },
          { x: box.x1, y: box.y1, z: eaveZ },
          { x: box.x0, y: box.y1, z: eaveZ },
        ],
        mat,
        ridge,
      ),
    ];
  }
  const ridgeX = (box.x0 + box.x1) * 0.5;
  const midGx = (b.minX + b.maxX) * 0.5;
  const ridge = { ax: ridgeX, ay: box.y0, az: ridgeZ, bx: ridgeX, by: box.y1, bz: ridgeZ };
  return [
    makeSection(
      id0,
      "gable",
      supportOf(cells, (c) => c.gx <= midGx),
      [
        { x: box.x0, y: box.y0, z: eaveZ },
        { x: ridgeX, y: box.y0, z: ridgeZ },
        { x: ridgeX, y: box.y1, z: ridgeZ },
        { x: box.x0, y: box.y1, z: eaveZ },
      ],
      mat,
      ridge,
    ),
    makeSection(
      id0 + 1,
      "gable",
      supportOf(cells, (c) => c.gx >= midGx),
      [
        { x: ridgeX, y: box.y0, z: ridgeZ },
        { x: box.x1, y: box.y0, z: eaveZ },
        { x: box.x1, y: box.y1, z: eaveZ },
        { x: ridgeX, y: box.y1, z: ridgeZ },
      ],
      mat,
      ridge,
    ),
  ];
}

function gableBays(
  building: Building,
  cells: { gx: number; gy: number }[],
  axis: RoofAxis,
  id0: number,
): RoofSection[] {
  if (axis === "y") {
    const transposed = { ...building, x: building.y, y: building.x, w: building.d, d: building.w };
    return gableBays(transposed, cells.map(c => ({ gx: c.gy, gy: c.gx })), "x", id0).map(r => ({
      ...r, support: r.support.map(s => ({ gx: s.gy, gy: s.gx })),
      verts: r.verts.map(v => ({ x: v.y, y: v.x, z: v.z })).reverse(),
      hingeX: r.hingeY, hingeY: r.hingeX, tiltAx: r.tiltAy, tiltAy: r.tiltAx,
      ridge: r.ridge && { ax: r.ridge.ay, ay: r.ridge.ax, az: r.ridge.az, bx: r.ridge.by, by: r.ridge.bx, bz: r.ridge.bz },
    }));
  }
  const b = bbox(cells);
  const eaveZ = wallTopZ(building.floors);
  const ridgeZ = eaveZ + gableRise(building);
  const oh = 0.14;
  const full = worldBox(building, b.minX, b.maxX, b.minY, b.maxY, oh);
  const ridgeY = (full.y0 + full.y1) * 0.5;
  const midGy = (b.minY + b.maxY) * 0.5;
  const mat = roofMaterial(building);
  const sections: RoofSection[] = [];
  let id = id0;
  for (const { col, x0, x1 } of roofColumns(building, cells, b, oh)) {
    const ridge = { ax: x0, ay: ridgeY, az: ridgeZ, bx: x1, by: ridgeY, bz: ridgeZ };
    const north = supportOf(col, (c) => c.gy <= midGy);
    const south = supportOf(col, (c) => c.gy >= midGy);
    if (north.length) {
      sections.push(
        makeSection(
          id++,
          "gable",
          north,
          [
            { x: x0, y: full.y0, z: eaveZ },
            { x: x1, y: full.y0, z: eaveZ },
            { x: x1, y: ridgeY, z: ridgeZ },
            { x: x0, y: ridgeY, z: ridgeZ },
          ],
          mat,
          ridge,
        ),
      );
    }
    if (south.length) {
      sections.push(
        makeSection(
          id++,
          "gable",
          south,
          [
            { x: x0, y: ridgeY, z: ridgeZ },
            { x: x1, y: ridgeY, z: ridgeZ },
            { x: x1, y: full.y1, z: eaveZ },
            { x: x0, y: full.y1, z: eaveZ },
          ],
          mat,
          ridge,
        ),
      );
    }
  }
  return sections.length ? sections : gablePlanes(building, cells, axis, id0);
}

function shedPlane(building: Building, cells: { gx: number; gy: number }[], axis: RoofAxis, id: number): RoofSection {
  const b = bbox(cells);
  const eaveZ = wallTopZ(building.floors);
  const lowZ = eaveZ;
  const highZ = eaveZ + 0.92;
  const oh = 0.12;
  const box = worldBox(building, b.minX, b.maxX, b.minY, b.maxY, oh);
  const verts =
    axis === "y"
      ? [
          { x: box.x0, y: box.y0, z: lowZ },
          { x: box.x1, y: box.y0, z: lowZ },
          { x: box.x1, y: box.y1, z: highZ },
          { x: box.x0, y: box.y1, z: highZ },
        ]
      : [
          { x: box.x0, y: box.y0, z: lowZ },
          { x: box.x1, y: box.y0, z: highZ },
          { x: box.x1, y: box.y1, z: highZ },
          { x: box.x0, y: box.y1, z: lowZ },
        ];
  return makeSection(id, "shed", cells, verts, roofMaterial(building));
}

function flatPlane(building: Building, cells: { gx: number; gy: number }[], id: number): RoofSection {
  const b = bbox(cells);
  const z = wallTopZ(building.floors);
  const oh = 0.12;
  const box = worldBox(building, b.minX, b.maxX, b.minY, b.maxY, oh);
  return makeSection(
    id,
    "flat",
    cells,
    [
      { x: box.x0, y: box.y0, z },
      { x: box.x1, y: box.y0, z },
      { x: box.x1, y: box.y1, z },
      { x: box.x0, y: box.y1, z },
    ],
    roofMaterial(building),
  );
}

/** Three-cell teeth reset pitch at each clerestory. No overlap at internal seams. */
function sawtoothPlanes(building: Building, cells: { gx: number; gy: number }[], axis: RoofAxis, id0: number): RoofSection[] {
  const bounds = bbox(cells), out: RoofSection[] = [];
  const first = axis === 'x' ? bounds.minX : bounds.minY;
  const last = axis === 'x' ? bounds.maxX : bounds.maxY;
  for (let start = first; start <= last; start += 3) {
    const end = Math.min(last, start + 2);
    const strip = cells.filter(c => (axis === 'x' ? c.gx : c.gy) >= start && (axis === 'x' ? c.gx : c.gy) <= end);
    // Flat rectangle decomposition also handles a tooth intersecting a setback/hole.
    for (const rectangle of stripFallback(building, strip, 'flat', axis, id0 + out.length)) {
      const bb = bbox(roofCoverage(rectangle));
      const box = worldBox(building, bb.minX, bb.maxX, bb.minY, bb.maxY, 0);
      const z = wallTopZ(building.floors);
      const points = [{ x: box.x0, y: box.y0 }, { x: box.x1, y: box.y0 }, { x: box.x1, y: box.y1 }, { x: box.x0, y: box.y1 }];
      const toothStart = building[axis] + start * building.cellSize;
      const width = (end - start + 1) * building.cellSize;
      out.push({ ...makeSection(id0 + out.length, 'sawtooth', roofCoverage(rectangle),
        points.map(p => ({ ...p, z: z + .92 * (p[axis] - toothStart) / width })), roofMaterial(building)),
        tooth: { axis, minX: box.x0, maxX: box.x1, minY: box.y0, maxY: box.y1, eaveZ: z } });
    }
  }
  return out;
}

function stripFallback(
  building: Building,
  cells: { gx: number; gy: number }[],
  style: RoofStyle,
  axis: RoofAxis,
  id0: number,
): RoofSection[] {
  if (style === "flat") {
    // A podium ring or L-shaped hall is not its bounding rectangle. Merge equal
    // row runs into rectangles so lower roofs cannot cover a tower/office above.
    return cellRectangles(cells).map((r, i) => flatPlane(building, cells.filter(c => c.gx >= r.gx0 && c.gx <= r.gx1 && c.gy >= r.gy0 && c.gy <= r.gy1), id0 + i));
  }
  if (style === "shed") return [shedPlane(building, cells, axis, id0)];
  return axis === "x" ? gableRowsAlongX(building, cells, id0) : gableColumnsAlongY(building, cells, id0);
}

/** Row runs of equal extent merged downward into rectangles. */
function cellRectangles(cells: { gx: number; gy: number }[]): { gx0: number; gx1: number; gy0: number; gy1: number }[] {
  const b = bbox(cells), have = new Set(cells.map(c => `${c.gx},${c.gy}`));
  const rectangles: { gx0: number; gx1: number; gy0: number; gy1: number }[] = [];
  for (let gy = b.minY; gy <= b.maxY; gy++) for (let gx = b.minX; gx <= b.maxX; gx++) {
    if (!have.has(`${gx},${gy}`)) continue;
    const gx0 = gx;
    while (gx < b.maxX && have.has(`${gx + 1},${gy}`)) gx++;
    const previous = rectangles.find(r => r.gx0 === gx0 && r.gx1 === gx && r.gy1 === gy - 1);
    if (previous) previous.gy1 = gy;
    else rectangles.push({ gx0, gx1: gx, gy0: gy, gy1: gy });
  }
  return rectangles;
}

const GABLE_RISE = 1.08;
/** Ridge height above the eave: a regional roof form can flatten the classic pitch. */
function gableRise(building: Building): number {
  return building.roofForm?.rise ?? GABLE_RISE;
}

/**
 * Hipped roof over a solid rectangle: two trapezoids along the ridge and a triangle closing each
 * end, all at one pitch. A square plan degenerates to a pyramid with no ridge.
 */
function hipPlanes(building: Building, cells: { gx: number; gy: number }[], axis: RoofAxis, id0: number): RoofSection[] {
  const b = bbox(cells), eaveZ = wallTopZ(building.floors), ridgeZ = eaveZ + gableRise(building);
  const box = worldBox(building, b.minX, b.maxX, b.minY, b.maxY, GABLE_OVERHANG);
  // Work along (u) and across (v) the ridge, then map back to world axes.
  const alongX = axis === "x";
  const u0 = alongX ? box.x0 : box.y0, u1 = alongX ? box.x1 : box.y1;
  const v0 = alongX ? box.y0 : box.x0, v1 = alongX ? box.y1 : box.x1;
  const vm = (v0 + v1) / 2, run = Math.min((v1 - v0) / 2, (u1 - u0) / 2);
  const peakZ = eaveZ + (ridgeZ - eaveZ) * (run / ((v1 - v0) / 2));
  const pt = (u: number, v: number, z: number) => (alongX ? { x: u, y: v, z } : { x: v, y: u, z });
  const ra = pt(u0 + run, vm, peakZ), rb = pt(u1 - run, vm, peakZ);
  const ridge = u1 - u0 - run * 2 > 1e-6 ? { ax: ra.x, ay: ra.y, az: peakZ, bx: rb.x, by: rb.y, bz: peakZ } : undefined;
  const mat = roofMaterial(building);
  const planes = [
    [pt(u0, v0, eaveZ), pt(u1, v0, eaveZ), rb, ra],
    [ra, rb, pt(u1, v1, eaveZ), pt(u0, v1, eaveZ)],
    [pt(u0, v0, eaveZ), ra, pt(u0, v1, eaveZ)],
    [pt(u1, v0, eaveZ), pt(u1, v1, eaveZ), rb],
  ];
  return planes.map((verts, i) => ({
    ...makeSection(id0 + i, "gable", cells, dedupeVerts(verts), mat, i < 2 ? ridge : undefined),
    hip: true,
  }));
}

function dedupeVerts(verts: RoofSection["verts"]): RoofSection["verts"] {
  return verts.filter((v, i) => {
    const p = verts[(i + verts.length - 1) % verts.length]!;
    return Math.hypot(v.x - p.x, v.y - p.y, v.z - p.z) > 1e-8;
  });
}
const GABLE_OVERHANG = 0.08;
/** Gable height at fraction t across the span: eave at both edges, ridge in the middle. */
const gableZ = (t: number, eaveZ: number, ridgeZ: number): number => eaveZ + (ridgeZ - eaveZ) * (1 - Math.abs(t - 0.5) / 0.5);

/** Shared gable setup: footprint bounds, eave and ridge heights, cell size, overhang and material. */
function gableFrame(building: Building, cells: { gx: number; gy: number }[], axis: "x" | "y") {
  const eaveZ = wallTopZ(building.floors);
  const b = bbox(cells), cs = building.cellSize, oh = GABLE_OVERHANG, ridgeZ = eaveZ + gableRise(building);
  return { b, eaveZ, ridgeZ, cs, oh, mat: roofMaterial(building), ridge: gableRidge(building, b, axis, ridgeZ) };
}

/** The ridge line along the roof axis, through the footprint's middle and out over both gable ends. */
function gableRidge(building: Building, b: ReturnType<typeof bbox>, axis: "x" | "y", ridgeZ: number) {
  const cs = building.cellSize, oh = GABLE_OVERHANG;
  if (axis === "x") {
    const ridgeY = building.y + ((b.minY + b.maxY + 1) * 0.5) * cs;
    return { ax: building.x + b.minX * cs - oh, ay: ridgeY, az: ridgeZ, bx: building.x + (b.maxX + 1) * cs + oh, by: ridgeY, bz: ridgeZ };
  }
  const ridgeX = building.x + ((b.minX + b.maxX + 1) * 0.5) * cs;
  return { ax: ridgeX, ay: building.y + b.minY * cs - oh, az: ridgeZ, bx: ridgeX, by: building.y + (b.maxY + 1) * cs + oh, bz: ridgeZ };
}

/** Ridge along x: one section per grid row, pitched from the row's eaves to the shared ridge. */
function gableRowsAlongX(building: Building, cells: { gx: number; gy: number }[], id0: number): RoofSection[] {
  const { b, eaveZ, ridgeZ, cs, oh, mat, ridge } = gableFrame(building, cells, "x");
  const sections: RoofSection[] = [];
  let id = id0;
  for (let gy = b.minY; gy <= b.maxY; gy++) {
    const row = cells.filter((c) => c.gy === gy);
    if (row.length === 0) continue;
    const rb = bbox(row);
    const y0 = building.y + gy * cs - (gy === b.minY ? oh : 0);
    const y1 = building.y + (gy + 1) * cs + (gy === b.maxY ? oh : 0);
    const z0 = gableZ((gy - b.minY) / Math.max(1, b.maxY - b.minY + 1), eaveZ, ridgeZ);
    const z1 = gableZ((gy + 1 - b.minY) / Math.max(1, b.maxY - b.minY + 1), eaveZ, ridgeZ);
    const x0 = building.x + rb.minX * cs - oh;
    const x1 = building.x + (rb.maxX + 1) * cs + oh;
    sections.push(makeSection(id++, "gable", row, [
      { x: x0, y: y0, z: z0 },
      { x: x1, y: y0, z: z0 },
      { x: x1, y: y1, z: z1 },
      { x: x0, y: y1, z: z1 },
    ], mat, ridge));
  }
  return sections;
}

/** Ridge along y: one section per grid column. */
function gableColumnsAlongY(building: Building, cells: { gx: number; gy: number }[], id0: number): RoofSection[] {
  const { b, eaveZ, ridgeZ, cs, oh, mat, ridge } = gableFrame(building, cells, "y");
  const sections: RoofSection[] = [];
  let id = id0;
  for (const { gx, col, x0, x1 } of roofColumns(building, cells, b, oh)) {
    const cb = bbox(col);
    const z0 = gableZ((gx - b.minX) / Math.max(1, b.maxX - b.minX + 1), eaveZ, ridgeZ);
    const z1 = gableZ((gx + 1 - b.minX) / Math.max(1, b.maxX - b.minX + 1), eaveZ, ridgeZ);
    const y0 = building.y + cb.minY * cs - oh;
    const y1 = building.y + (cb.maxY + 1) * cs + oh;
    sections.push(makeSection(id++, "gable", col, [
      { x: x0, y: y0, z: z0 },
      { x: x1, y: y0, z: z1 },
      { x: x1, y: y1, z: z1 },
      { x: x0, y: y1, z: z0 },
    ], mat, ridge));
  }
  return sections;
}

export function generateRoofs(building: Building): RoofSection[] {
  const roofs: RoofSection[] = [];
  const occupied = new Set(building.floorTiles.map(t => t.floor * building.w * building.d + t.gx * building.d + t.gy));
  // Each exposed tile belongs to exactly one roof layer. Keep the original
  // order within a floor even when callers supply interleaved tile lists.
  const layers = Array.from({ length: building.floors }, (): Building['floorTiles'] => []);
  for (const tile of building.floorTiles) {
    const above = (tile.floor + 1) * building.w * building.d + tile.gx * building.d + tile.gy;
    if (!occupied.has(above)) layers[tile.floor]?.push(tile);
  }
  for (let floor = 0; floor < building.floors; floor++) {
    const exposed = layers[floor]!;
    if (!exposed.length) continue;
    const layer = { ...building, floors: floor + 1, floorTiles: exposed };
    for (const roof of generateRoofLayer(layer)) roofs.push({ ...roof, floor, id: roofs.length + 1 });
  }
  linkRoofPanels(roofs, building);
  return roofs;
}

/** Clip in world space, interpolating height so neighboring panels share the same pitch. */
function clipRoof(verts: RoofSection["verts"], axis: "x" | "y", plane: number, greater: boolean): RoofSection["verts"] {
  const clipped: RoofSection["verts"] = [];
  for (let i = 0; i < verts.length; i++) {
    const a = verts[i]!, b = verts[(i + 1) % verts.length]!;
    const insideA = greater ? a[axis] >= plane : a[axis] <= plane;
    const insideB = greater ? b[axis] >= plane : b[axis] <= plane;
    if (insideA) clipped.push(a);
    if (insideA !== insideB) {
      const t = (plane - a[axis]) / (b[axis] - a[axis]);
      clipped.push({ x: a.x + (b.x - a.x) * t, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
    }
  }
  return clipped.filter((v, i) => {
    const previous = clipped[(i + clipped.length - 1) % clipped.length]!;
    return Math.hypot(v.x - previous.x, v.y - previous.y, v.z - previous.z) > 1e-8;
  });
}

function industrialRoofBuilding(building: Building): boolean {
  return building.construction.walls === "frame" && building.construction.roof === "metal" && !building.coreCollapse;
}

function polygonAreaXY(verts: RoofSection["verts"]): number {
  let area = 0;
  for (let i = 0; i < verts.length; i++) {
    const a = verts[i]!;
    const b = verts[(i + 1) % verts.length]!;
    area += a.x * b.y - b.x * a.y;
  }
  return Math.abs(area) * 0.5;
}

function clipTileRidge(section: RoofSection, verts: RoofSection["verts"]): RoofSection["ridge"] {
  if (!section.ridge) return undefined;
  const ridgeZ = section.ridge.az;
  if (Math.max(...verts.map((v) => v.z)) < ridgeZ - 0.08) return undefined;
  const xs = verts.map((v) => v.x);
  const ys = verts.map((v) => v.y);
  const alongX = Math.abs(section.ridge.ay - section.ridge.by) < 1e-3;
  if (alongX) {
    const ax = Math.max(section.ridge.ax, Math.min(...xs));
    const bx = Math.min(section.ridge.bx, Math.max(...xs));
    return bx - ax < 1e-4 ? undefined : { ...section.ridge, ax, bx };
  }
  const ay = Math.max(section.ridge.ay, Math.min(...ys));
  const by = Math.min(section.ridge.by, Math.max(...ys));
  return by - ay < 1e-4 ? undefined : { ...section.ridge, ay, by };
}

/** Clip a continuous-pitch plane into cell-scale tiles so debris matches real roofing. */
function tileRoofToCells(building: Building, sections: RoofSection[]): RoofSection[] {
  const out: RoofSection[] = [];
  for (const section of sections) {
    const covered = roofCoverage(section);
    if (!covered.length) continue;
    if (!tileSection(building, section, covered, out)) out.push({ ...section, id: out.length + 1, coverage: covered });
  }
  return out;
}

/** One tile per covered cell, edge tiles keeping the section's overhang; returns how many were cut. */
function tileSection(building: Building, section: RoofSection, covered: { gx: number; gy: number }[], out: RoofSection[]): number {
  const bounds = bbox(covered);
  const have = new Set(covered.map((c) => `${c.gx},${c.gy}`));
  const secXs = section.verts.map((v) => v.x);
  const secYs = section.verts.map((v) => v.y);
  const sec = { x0: Math.min(...secXs), x1: Math.max(...secXs), y0: Math.min(...secYs), y1: Math.max(...secYs) };
  let added = 0;
  for (let gx = bounds.minX; gx <= bounds.maxX; gx++) {
    for (let gy = bounds.minY; gy <= bounds.maxY; gy++) {
      if (!have.has(`${gx},${gy}`)) continue;
      const tile = cellTile(building, section, bounds, sec, gx, gy, out.length + 1);
      if (!tile) continue;
      out.push(tile);
      added++;
    }
  }
  return added;
}

function cellTile(
  building: Building,
  section: RoofSection,
  bounds: ReturnType<typeof bbox>,
  sec: { x0: number; x1: number; y0: number; y1: number },
  gx: number,
  gy: number,
  id: number,
): RoofSection | undefined {
  const cs = building.cellSize;
  const x0 = gx === bounds.minX ? sec.x0 : building.x + gx * cs;
  const x1 = gx === bounds.maxX ? sec.x1 : building.x + (gx + 1) * cs;
  const y0 = gy === bounds.minY ? sec.y0 : building.y + gy * cs;
  const y1 = gy === bounds.maxY ? sec.y1 : building.y + (gy + 1) * cs;
  if (x1 - x0 < 1e-6 || y1 - y0 < 1e-6) return undefined;
  const verts = clipRoof(
    clipRoof(clipRoof(clipRoof(section.verts, "x", x0, true), "x", x1, false), "y", y0, true),
    "y",
    y1,
    false,
  );
  // Hip lines cut cells on the diagonal, so their slivers must stay or the roof shows holes.
  if (verts.length < 3 || polygonAreaXY(verts) < cs * cs * (section.hip ? 0.002 : 0.08)) return undefined;
  return {
    ...makeSection(id, section.style, section.support, verts, section.material, clipTileRidge(section, verts)),
    coverage: [{ gx, gy }],
    tooth: section.tooth,
    ...(section.hip ? { hip: true } : {}),
  };
}

function assignTiledSupport(building: Building, sections: RoofSection[]): RoofSection[] {
  const top = building.floors - 1;
  const topSupports = building.cells.filter((c) => c.floor === top && c.isSupport);
  // Each clipped tile normally covers one cell. Index bearings in their
  // original order once per layer. Frame supports span adjacent columns.
  const frame = building.construction.walls === "frame";
  const byTile = new Map<number, typeof topSupports>();
  const key = (x: number, y: number) => frame ? x : x * building.d + y;
  for (const cell of topSupports) {
    const pad = frame ? 1 : 0;
    for (let x = cell.gx - pad; x <= cell.gx + pad; x++) {
      const k = key(x, cell.gy);
      const list = byTile.get(k);
      if (list) list.push(cell);
      else byTile.set(k, [cell]);
    }
  }
  // Siblings cut from the same plane inherit the same support candidates.
  // Give each tile its own array as the damage model can change it.
  const planes = new Map<RoofSection["support"], RoofSection["support"]>();
  return sections.map((section, i) => {
    const covered = roofCoverage(section);
    const first = covered[0];
    const local = first && covered.length === 1
      ? byTile.get(key(first.gx, first.gy)) ?? []
      : topSupports.filter(c => covered.some(t => frame ? Math.abs(t.gx - c.gx) <= 1 : t.gx === c.gx && t.gy === c.gy));
    let support = local.map(c => ({ gx: c.gx, gy: c.gy }));
    if (!support.length) {
      let inherited = planes.get(section.support);
      if (!inherited) {
        inherited = section.support.filter(s => {
          const cell = building.grid[top]?.[s.gx]?.[s.gy];
          return !!cell && cell.isSupport && cellPresent(cell);
        });
        planes.set(section.support, inherited);
      }
      support = inherited.length ? inherited.slice() : topSupports.map(c => ({ gx: c.gx, gy: c.gy }));
    }
    return { ...section, id: i + 1, support, coverage: covered };
  });
}

function industrialPanels(building: Building, bays: RoofSection[]): RoofSection[] {
  if (!industrialRoofBuilding(building)) return bays;
  const panels: RoofSection[] = [];
  const bearings = new Map<string, NonNullable<RoofSection["bay"]>>();
  for (const bay of bays) {
    if (bay.style === "gable") { panels.push(bay); continue; }
    const coverage = roofCoverage(bay);
    const bearing = mergeBearing(bearings, bay, bbox([...coverage, ...bay.support]));
    bayPanels(building, bay, coverage, bearing, panels);
  }
  return panels;
}

/** Bays that share supports share one bearing frame, grown to cover all of them. */
function mergeBearing(bearings: Map<string, NonNullable<RoofSection["bay"]>>, bay: RoofSection, extent: ReturnType<typeof bbox>): NonNullable<RoofSection["bay"]> {
  const key = bay.support.map(s => `${s.gx}:${s.gy}`).join("/");
  const bearing = bearings.get(key);
  if (!bearing) {
    const fresh = { id: bay.id, ...extent };
    bearings.set(key, fresh);
    return fresh;
  }
  bearing.minX = Math.min(bearing.minX, extent.minX); bearing.maxX = Math.max(bearing.maxX, extent.maxX);
  bearing.minY = Math.min(bearing.minY, extent.minY); bearing.maxY = Math.max(bearing.maxY, extent.maxY);
  return bearing;
}

/** Two-cell-deep metal panels across a bay, with a 0.14 overhang at the bay's ends. */
function bayPanels(building: Building, bay: RoofSection, coverage: { gx: number; gy: number }[], bearing: NonNullable<RoofSection["bay"]>, panels: RoofSection[]): void {
  const bounds = bbox(coverage);
  for (let gy = bounds.minY; gy <= bounds.maxY; gy += 2) {
    const end = Math.min(bounds.maxY, gy + 1);
    const y0 = building.y + gy * building.cellSize - (gy === bounds.minY ? .14 : 0);
    const y1 = building.y + (end + 1) * building.cellSize + (end === bounds.maxY ? .14 : 0);
    const verts = clipRoof(clipRoof(bay.verts, "y", y0, true), "y", y1, false);
    const covered = coverage.filter(c => c.gy >= gy && c.gy <= end);
    if (verts.length < 3 || !covered.length) continue;
    panels.push({ ...makeSection(panels.length + 1, bay.style, bay.support, verts, bay.material),
      coverage: covered, bay: bearing, tooth: bay.tooth });
  }
}

const PANEL_EDGES = [["minX", -1, 0], ["maxX", 1, 0], ["minY", 0, -1], ["maxY", 0, 1]] as const;

/** A cell lookup avoids scanning every panel during animation and rendering. */
function linkRoofPanels(roofs: RoofSection[], building: Building): void {
  const cells = new Map<string, number>();
  roofs.forEach((r, i) => { if (r.bay) for (const c of roofCoverage(r)) cells.set(`${r.floor}:${c.gx}:${c.gy}`, i); });
  roofs.forEach((r, i) => {
    if (!r.bay) return;
    r.neighbors = {};
    for (const [edge, dx, dy] of PANEL_EDGES) linkPanelEdge(r, i, cells, building, edge, dx, dy);
    // Keep the metal seam and framing orientation consistent after polygon clipping.
    const first = r.verts.reduce((best, v, j) => v.x + v.y < r.verts[best]!.x + r.verts[best]!.y ? j : best, 0);
    r.verts = [...r.verts.slice(first), ...r.verts.slice(0, first)];
  });
}

/** Record panels across one edge; a shared edge loses its overhang. */
function linkPanelEdge(r: RoofSection, i: number, cells: ReadonlyMap<string, number>, building: Building, edge: (typeof PANEL_EDGES)[number][0], dx: number, dy: number): void {
  const indices = new Set<number>();
  for (const c of roofCoverage(r)) {
    const j = cells.get(`${r.floor}:${c.gx + dx}:${c.gy + dy}`);
    if (j !== undefined && j !== i) indices.add(j);
  }
  r.neighbors![edge] = [...indices];
  // Adjacent authored regions share an edge; overhang belongs only on exterior edges.
  if (!indices.size) return;
  const bounds = bbox(roofCoverage(r));
  const axis = dx ? "x" : "y", greater = dx + dy < 0;
  const gridLine = axis === "x" ? (greater ? bounds.minX : bounds.maxX + 1) : (greater ? bounds.minY : bounds.maxY + 1);
  r.verts = clipRoof(r.verts, axis, building[axis] + gridLine * building.cellSize, greater);
}

function generateRoofLayer(building: Building): RoofSection[] {
  const cells = occupiedTop(building);
  if (cells.length === 0) return [];
  const sections: RoofSection[] = [];
  let nextId = 1;
  for (const comp of connected(cells)) {
    const axis = chooseAxis(building, comp);
    if (building.roof === 'sawtooth') {
      const teeth = sawtoothPlanes(building, comp, axis, nextId);
      sections.push(...teeth); nextId += teeth.length; continue;
    }
    if (solidRect(comp)) {
      if (building.roof === "flat") sections.push(flatPlane(building, comp, nextId++));
      else if (building.roof === "shed") sections.push(shedPlane(building, comp, axis, nextId++));
      else {
        const planes = building.roofForm?.hip && !industrialRoofBuilding(building)
          ? hipPlanes(building, comp, axis, nextId) : gableBays(building, comp, axis, nextId);
        nextId += planes.length;
        sections.push(...planes);
      }
    } else {
      const extra = stripFallback(building, comp, building.roof, axis, nextId);
      nextId += extra.length;
      sections.push(...extra);
    }
  }
  if (industrialRoofBuilding(building)) {
    return industrialPanels(building, splitStructuralBays(building, sections));
  }
  return assignTiledSupport(building, tileRoofToCells(building, sections));
}

/** Slice existing planes so shed pitch and flat deck elevation remain continuous across bays. */
function splitStructuralBays(building: Building, sections: RoofSection[]): RoofSection[] {
  const out: RoofSection[] = [];
  for (const section of sections) {
    if (section.style === 'gable') out.push({ ...section, id: out.length + 1, support: gableBearing(building, section.support), coverage: section.support });
    else slabBays(building, section, out);
  }
  return out;
}

/** Top-floor supports under a gable: within one column on frame buildings, the same cell otherwise. */
function gableBearing(building: Building, covered: { gx: number; gy: number }[]): { gx: number; gy: number }[] {
  const bearingPad = building.construction.walls === 'frame' ? 1 : 0;
  return building.cells.filter(c => c.floor === building.floors - 1 && c.isSupport && covered.some(t => Math.abs(t.gx - c.gx) <= bearingPad && (bearingPad > 0 || t.gy === c.gy)))
    .map(c => ({ gx: c.gx, gy: c.gy }));
}

/** Two-column bays across a flat or shed plane, each carried by the supports under it. */
function slabBays(building: Building, section: RoofSection, out: RoofSection[]): void {
  const cs = building.cellSize;
  const covered = section.support;
  const bounds = bbox(covered);
  for (let gx = bounds.minX; gx <= bounds.maxX; gx += 2) {
    const end = Math.min(bounds.maxX, gx + 1);
    const x0 = building.x + gx * cs - (gx === bounds.minX ? .14 : 0);
    const x1 = building.x + (end + 1) * cs + (end === bounds.maxX ? .14 : 0);
    const verts = clipToXBand(section.verts, x0, x1);
    if (verts.length < 3) continue;
    const coverage = covered.filter(c => c.gx >= gx && c.gx <= end);
    // A tooth can end on an odd column. Its short edge panel transfers through
    // the adjacent purlin to the same nearest bearing line used by floor slabs.
    const bearingPad = section.tooth ? 1 : 0;
    const support = building.cells.filter(c => c.floor === building.floors - 1 && c.isSupport && c.gx >= gx - bearingPad && c.gx <= end + bearingPad)
      .map(c => ({ gx: c.gx, gy: c.gy }));
    out.push({ ...makeSection(out.length + 1, section.style, support, verts, section.material), coverage, tooth: section.tooth });
  }
}

/** Keep the part of a plane between x0 and x1, cutting exactly on each line. */
function clipToXBand(verts: RoofSection["verts"], x0: number, x1: number): RoofSection["verts"] {
  return clipToXLine(clipToXLine(verts, x0, true), x1, false);
}

function clipToXLine(verts: RoofSection["verts"], plane: number, keepGreater: boolean): RoofSection["verts"] {
  const clipped: RoofSection["verts"] = [];
  for (let i = 0; i < verts.length; i++) {
    const a = verts[i]!;
    const b = verts[(i + 1) % verts.length]!;
    const inA = keepGreater ? a.x >= plane : a.x <= plane;
    const inB = keepGreater ? b.x >= plane : b.x <= plane;
    if (inA) clipped.push(a);
    if (inA !== inB) {
      const t = (plane - a.x) / (b.x - a.x);
      clipped.push({ x: plane, y: a.y + (b.y - a.y) * t, z: a.z + (b.z - a.z) * t });
    }
  }
  return clipped;
}

export function roofCoverage(roof: RoofSection): { gx: number; gy: number }[] {
  return roof.coverage ?? roof.support;
}

export function roofCoversOnlyOccupied(building: Building): boolean {
  for (const roof of building.roofs) {
    const occupied = new Set(building.floorTiles.filter(t => t.floor === roof.floor).map(t => `${t.gx},${t.gy}`));
    if (roofCoverage(roof).some(s => !occupied.has(`${s.gx},${s.gy}`))) return false;
    for (const s of roof.support) {
      if (!occupied.has(`${s.gx},${s.gy}`)) return false;
      const cell = building.grid[roof.floor]?.[s.gx]?.[s.gy];
      if (!cell || !cellPresent(cell)) return false;
    }
  }
  return true;
}

function vertsCenter(verts: { x: number; y: number; z: number }[]): { x: number; y: number; z: number } {
  let x = 0;
  let y = 0;
  let z = 0;
  for (const v of verts) {
    x += v.x;
    y += v.y;
    z += v.z;
  }
  const n = Math.max(1, verts.length);
  return { x: x / n, y: y / n, z: z / n };
}

/** Ease-in so the panel tips first, then drops. */
function roofFallEase(t: number): number {
  const u = Math.max(0, Math.min(1, t));
  return u * u * (1.12 - 0.12 * u);
}

/** After the hinge swing, flatten and lower onto a debris landing pose. */
const ROOF_SWING_PEAK = 0.44;
const ROOF_SWING_TILT = 1.05;
const ROOF_LANDING_TILT = 0.06;
const ROOF_LANDING_Z = 0.16;
const ROOF_FALL_DURATION = 0.7;
const ROOF_SAG_TILT = 0.55;
const ROOF_SAG_DROP = 0.32;
const ROOF_NEIGHBOR_FALL_DELAY = 0.14;

function roofSettle(t: number): number {
  if (t <= ROOF_SWING_PEAK) return 0;
  const u = Math.max(0, Math.min(1, (t - ROOF_SWING_PEAK) / (0.92 - ROOF_SWING_PEAK)));
  return u * u * (3 - 2 * u);
}

export function roofTiltAngle(roof: RoofSection): number {
  if (roof.bay) {
    const t = Math.max(0, Math.min(1, roof.fallT));
    return roof.sag * .10 * (1 - t * t * (3 - 2 * t)) + Math.sin(t * Math.PI) * .12;
  }
  const sagTilt = roof.sag * ROOF_SAG_TILT;
  const t = Math.max(0, Math.min(1, roof.fallT));
  if (t <= 0) return sagTilt;
  if (t <= ROOF_SWING_PEAK) {
    const u = t / ROOF_SWING_PEAK;
    return sagTilt * (1 - u) + roofFallEase(u) * ROOF_SWING_TILT;
  }
  const settle = roofSettle(t);
  return ROOF_SWING_TILT * (1 - settle) + ROOF_LANDING_TILT * settle;
}

function rotateAroundHinge(
  v: { x: number; y: number; z: number },
  roof: RoofSection,
  angle: number,
): { x: number; y: number; z: number } {
  const ax = roof.tiltAx;
  const ay = roof.tiltAy;
  const al = Math.hypot(ax, ay) || 1;
  const kx = ax / al;
  const ky = ay / al;
  const px = v.x - roof.hingeX;
  const py = v.y - roof.hingeY;
  const pz = v.z - roof.hingeZ;
  const cos = Math.cos(angle);
  const sin = Math.sin(angle);
  const dot = kx * px + ky * py;
  const cx = ky * pz;
  const cy = -kx * pz;
  const cz = kx * py - ky * px;
  return {
    x: roof.hingeX + px * cos + cx * sin + kx * dot * (1 - cos),
    y: roof.hingeY + py * cos + cy * sin + ky * dot * (1 - cos),
    z: roof.hingeZ + pz * cos + cz * sin,
  };
}

export function displacedRoofVerts(roof: RoofSection, vertices = roof.verts): { x: number; y: number; z: number }[] {
  if (roof.bay) {
    const t = Math.max(0, Math.min(1, roof.fallT));
    const drop = t * t * (3 - 2 * t);
    const center = vertsCenter(roof.verts);
    const tilt = roofTiltAngle(roof);
    return vertices.map(v => ({
      x: v.x + roof.fallDx * drop * .18,
      y: v.y + roof.fallDy * drop * .18,
      z: Math.max(ROOF_LANDING_Z, (v.z - roof.sag * .18 -
        ((v.x - center.x) * roof.fallDx + (v.y - center.y) * roof.fallDy) * tilt) * (1 - drop) + ROOF_LANDING_Z * drop),
    }));
  }
  const angle = roofTiltAngle(roof);
  const t = Math.max(0, Math.min(1, roof.fallT));
  const slide = roofFallEase(t);
  // A hinge on a falling upper storey descends while the loose panel
  // swings. Use the same transform for roof paint, hardware and shadows.
  const dropTime = Math.min(1, t / .92);
  const settle = roof.freeDrop ? dropTime * dropTime * (3 - 2 * dropTime) : roofSettle(t);
  const sagDrop = roof.sag * ROOF_SAG_DROP * (1 - slide);
  const drop = slide * 1.4 + sagDrop;
  const swung = vertices.map((v) => {
    const r = angle === 0 ? { x: v.x, y: v.y, z: v.z } : rotateAroundHinge(v, roof, angle);
    return {
      x: r.x + roof.fallDx * slide * 0.7,
      y: r.y + roof.fallDy * slide * 0.7,
      z: r.z - drop,
    };
  });
  if (settle <= 0) return swung;
  return swung.map((v) => ({
    x: v.x,
    y: v.y,
    z: v.z * (1 - settle) + ROOF_LANDING_Z * settle,
  }));
}

/** Roof-owned end closures and clerestories use exactly the covering's transform. */
export function sawtoothClosures(roof: RoofSection): { verts: RoofSection['verts']; glass: boolean }[] {
  const tooth = roof.tooth;
  if (!tooth || roof.state === 'gone') return [];
  const faces: { verts: RoofSection['verts']; glass: boolean }[] = [];
  const near = (a: number, b: number) => Math.abs(a - b) < 1e-6;
  for (let i = 0; i < roof.verts.length; i++) {
    const a = roof.verts[i]!, b = roof.verts[(i + 1) % roof.verts.length]!;
    const boundary = (near(a.x, tooth.minX) && near(b.x, tooth.minX)) || (near(a.x, tooth.maxX) && near(b.x, tooth.maxX)) ||
      (near(a.y, tooth.minY) && near(b.y, tooth.minY)) || (near(a.y, tooth.maxY) && near(b.y, tooth.maxY));
    if (!boundary || Math.max(a.z, b.z) <= tooth.eaveZ + 1e-6) continue;
    const high = tooth.axis === 'x' ? tooth.maxX : tooth.maxY;
    const glass = near(a[tooth.axis], high) && near(b[tooth.axis], high);
    const vertices = [a, b, { ...b, z: tooth.eaveZ }, { ...a, z: tooth.eaveZ }];
    faces.push({ verts: displacedRoofVerts(roof, vertices), glass });
  }
  return faces;
}

type RoofEdge = "minX" | "maxX" | "minY" | "maxY";

/** Neighbor lookup follows actual bay extent, including multi-cell and rotated bays. */
function neighborRoofBay(building: Building, roof: RoofSection, dgx: number): RoofSection | undefined {
  const alongY = roof.style === "gable" && building.roofAxis === "y";
  const coord = (s: { gx: number; gy: number }) => alongY ? s.gy : s.gx;
  const coverage = roofCoverage(roof);
  if (!coverage.length) return undefined;
  const edge = dgx < 0 ? Math.min(...coverage.map(coord)) : Math.max(...coverage.map(coord));
  const side = (r: RoofSection) => {
    const center = vertsCenter(r.verts);
    if (r.ridge) return Math.sign(alongY ? center.x - r.ridge.ax : center.y - r.ridge.ay);
    const mid = alongY
      ? building.x + (building.w * building.cellSize) * 0.5
      : building.y + (building.d * building.cellSize) * 0.5;
    return Math.sign(alongY ? center.x - mid : center.y - mid);
  };
  return building.roofs.find(other => other.id !== roof.id && other.floor === roof.floor && other.style === roof.style && side(other) === side(roof)
    && roofCoverage(other).some(s => coord(s) === edge + dgx));
}

/** True when the neighboring bay has already dropped or is falling away. */
export function neighborRoofBayOpen(building: Building, roof: RoofSection, dgx: number): boolean {
  if (roof.neighbors) return roofEdgeOpen(building, roof, dgx < 0 ? "minX" : "maxX");
  const partner = neighborRoofBay(building, roof, dgx);
  return !!partner && (partner.state === "gone" || partner.state === "falling");
}

function roofEdgeOpen(building: Building, roof: RoofSection, edge: RoofEdge): boolean {
  return !!roof.neighbors?.[edge]?.some(i => {
    const other = building.roofs[i];
    return other?.state === "gone" || other?.state === "falling";
  });
}

export function industrialRoofOpen(building: Building, roof: RoofSection): boolean {
  return (["minX", "maxX", "minY", "maxY"] as const).some(edge => roofEdgeOpen(building, roof, edge));
}

/** Hold a bay that still has a neighbor so adjacent planes peel instead of dropping as one slab. */
function roofNeighborFallDelay(building: Building, roof: RoofSection): number {
  const mine = roof.support[0]?.gx ?? roof.id;
  const hasNeighbor = [-1, 1].some((dgx) => {
    const partner = neighborRoofBay(building, roof, dgx);
    return !!partner && partner.state !== "gone";
  });
  if (!hasNeighbor) return 0;
  return (Math.abs(mine) % 3) * ROOF_NEIGHBOR_FALL_DELAY;
}

// Only the renderer caches adjacency. The occupancy of each bay is sampled
// every frame, including when its neighbour starts falling without retiring.
const adjacent = new WeakMap<RoofSection, {
  roofs: RoofSection[]; left?: RoofSection; right?: RoofSection;
}>();

export function openBayMask(b: Building, roof: RoofSection) {
  let pair = adjacent.get(roof);
  if (!pair || pair.roofs !== b.roofs) {
    pair = { roofs: b.roofs, left: neighborRoofBay(b, roof, -1), right: neighborRoofBay(b, roof, 1) };
    adjacent.set(roof, pair);
  }
  const open = (r?: RoofSection) => r?.state === 'gone' || r?.state === 'falling';
  return +open(pair.left) | (+open(pair.right) << 1);
}

function exposedRoofEdges(building: Building, roof: RoofSection, mask?: number): RoofEdge[] {
  const edges: RoofEdge[] = [];
  if (roof.state === "gone") return edges;
  if (roof.neighbors) return (["minX", "maxX", "minY", "maxY"] as const).filter(edge => roofEdgeOpen(building, roof, edge));
  const alongY = roof.style === "gable" && building.roofAxis === "y";
  if (mask === undefined ? neighborRoofBayOpen(building, roof, -1) : mask & 1) edges.push(alongY ? "minY" : "minX");
  if (mask === undefined ? neighborRoofBayOpen(building, roof, 1) : mask & 2) edges.push(alongY ? "maxY" : "maxX");
  if (roof.state === "sagging" || roof.state === "falling") pushFallEdges(roof, edges);
  return edges;
}

/** A sagging or falling roof tears open on the side it tips toward. */
function pushFallEdges(roof: RoofSection, edges: RoofEdge[]): void {
  if (roof.fallDy > 0.2) edges.push("maxY");
  else if (roof.fallDy < -0.2) edges.push("minY");
  if (roof.fallDx > 0.2) edges.push("maxX");
  else if (roof.fallDx < -0.2) edges.push("minX");
}

function roofEdgeJag(id: number, i: number, k: number): number {
  return (((id * 17 + i * 13 + k * 5) % 7) - 3) * 0.03;
}

/** Deterministic bites on exposed roof edges. Stable across frames. */
export function applyBrokenRoofEdge(
  building: Building,
  roof: RoofSection,
  verts: { x: number; y: number; z: number }[],
  mask?: number,
): { x: number; y: number; z: number }[] {
  const edges = exposedRoofEdges(building, roof, mask);
  if (edges.length === 0) return verts;
  const bounds = pointBounds(verts);
  const minZ = Math.min(...verts.map((v) => v.z));
  const bites = ROOF_EDGE_BITES.filter(bite => edges.includes(bite.edge));
  const sagging = roof.state === "sagging" || roof.state === "falling";
  return verts.map((v, i) => {
    const bitten = { x: v.x, y: v.y, z: v.z };
    const j = Math.abs(roofEdgeJag(roof.id, i, 1));
    const j2 = Math.abs(roofEdgeJag(roof.id, i, 2));
    for (const bite of bites) {
      if (!roofEdgeBiteReaches(bite, v, bounds)) continue;
      bitten[bite.axis] += bite.sign * j;
      bitten.z -= j2 * bite.drop;
    }
    if (sagging && v.z <= minZ + 0.2) bitten.z -= Math.abs(roofEdgeJag(roof.id, i, 3)) * 0.45;
    if (!roof.bay) return bitten;
    const tear = 1 - Math.min(1, roof.fallT);
    return { x: v.x + (bitten.x - v.x) * tear, y: v.y + (bitten.y - v.y) * tear, z: Math.max(ROOF_LANDING_Z, v.z + (bitten.z - v.z) * tear) };
  });
}

/** Each open edge pulls its vertices inward along one axis and drops them a little. */
interface RoofEdgeBite { edge: RoofEdge; axis: "x" | "y"; sign: 1 | -1; drop: number }
const ROOF_EDGE_BITES: readonly RoofEdgeBite[] = [
  { edge: "minX", axis: "x", sign: 1, drop: 0.4 },
  { edge: "maxX", axis: "x", sign: -1, drop: 0.4 },
  { edge: "minY", axis: "y", sign: 1, drop: 0.35 },
  { edge: "maxY", axis: "y", sign: -1, drop: 0.35 },
];
const ROOF_EDGE_PAD = 0.1;

function roofEdgeBiteReaches(bite: RoofEdgeBite, v: { x: number; y: number }, bounds: Record<RoofEdge, number>): boolean {
  return bite.sign > 0 ? v[bite.axis] <= bounds[bite.edge] + ROOF_EDGE_PAD : v[bite.axis] >= bounds[bite.edge] - ROOF_EDGE_PAD;
}

export interface RoofRafterBeam {
  a: { x: number; y: number; z: number };
  b: { x: number; y: number; z: number };
  kind: "rafter" | "plate";
}

function lerp3(
  a: { x: number; y: number; z: number },
  b: { x: number; y: number; z: number },
  t: number,
): { x: number; y: number; z: number } {
  return {
    x: a.x + (b.x - a.x) * t,
    y: a.y + (b.y - a.y) * t,
    z: a.z + (b.z - a.z) * t,
  };
}

/** Sloped framing that rides the displaced roof plane. */
export function roofFrameBeams(roof: RoofSection, verts = displacedRoofVerts(roof)): RoofRafterBeam[] {
  return frameBeamsAtPose(!!roof.bay, verts);
}

export function frameBeamsAtPose(bay: boolean, verts: RoofSection['verts']): RoofRafterBeam[] {
  if (verts.length < 4) return [];
  if (bay) {
    const lowered = verts.map(v => ({ ...v, z: Math.max(.08, v.z - .08) }));
    const [a, b, c, d] = lowered as [typeof verts[number], typeof verts[number], typeof verts[number], typeof verts[number]];
    return [
      { a, b, kind: "plate" }, { a: d, b: c, kind: "plate" },
      ...[.15, .5, .85].map(t => ({ a: lerp3(a, b, t), b: lerp3(d, c, t), kind: "rafter" as const })),
    ];
  }
  const ranked = verts.slice().sort((a, b) => b.z - a.z);
  const ridgePair = [ranked[0]!, ranked[1]!];
  const eavePair = [ranked[ranked.length - 1]!, ranked[ranked.length - 2]!];
  const alongX = Math.abs(ridgePair[0]!.x - ridgePair[1]!.x) >= Math.abs(ridgePair[0]!.y - ridgePair[1]!.y);
  const key = (v: { x: number; y: number }) => (alongX ? v.x : v.y);
  ridgePair.sort((a, b) => key(a) - key(b));
  eavePair.sort((a, b) => key(a) - key(b));
  const sink = 0.08;
  const sinkV = (v: { x: number; y: number; z: number }) => ({ x: v.x, y: v.y, z: v.z - sink });
  const e0 = sinkV(eavePair[0]!);
  const e1 = sinkV(eavePair[1]!);
  const r0 = sinkV(ridgePair[0]!);
  const r1 = sinkV(ridgePair[1]!);
  const beams: RoofRafterBeam[] = [
    { a: e0, b: e1, kind: "plate" },
    { a: r0, b: r1, kind: "plate" },
  ];
  for (let i = 0; i < 3; i++) {
    const t = 0.16 + i * 0.34;
    beams.push({ a: lerp3(e0, e1, t), b: lerp3(r0, r1, t), kind: "rafter" });
  }
  return beams;
}

export function heightOnPoly(verts: { x: number; y: number; z: number }[], x: number, y: number): number | null {
  if (verts.length < 3) return null;
  for (let i = 1; i < verts.length - 1; i++) {
    const z = baryZ(verts[0]!, verts[i]!, verts[i + 1]!, x, y);
    if (z != null) return z;
  }
  return null;
}

function baryZ(
  a: { x: number; y: number; z: number },
  b: { x: number; y: number; z: number },
  c: { x: number; y: number; z: number },
  x: number,
  y: number,
): number | null {
  const d = (b.y - c.y) * (a.x - c.x) + (c.x - b.x) * (a.y - c.y);
  if (Math.abs(d) < 1e-9) return null;
  const wa = ((b.y - c.y) * (x - c.x) + (c.x - b.x) * (y - c.y)) / d;
  const wb = ((c.y - a.y) * (x - c.x) + (a.x - c.x) * (y - c.y)) / d;
  const wc = 1 - wa - wb;
  const eps = 1e-4;
  if (wa < -eps || wb < -eps || wc < -eps) return null;
  return wa * a.z + wb * b.z + wc * c.z;
}

/** Roof plane Z at a world XY, or null if the point is outside every live section. */
export function roofHeightAt(building: Building, x: number, y: number): number | null {
  let best: number | null = null;
  for (const roof of building.roofs) {
    if (roof.state === "gone") continue;
    const z = heightOnPoly(displacedRoofVerts(roof), x, y);
    if (z == null) continue;
    if (best == null || z > best) best = z;
  }
  return best;
}

export type GableEndFace = "east" | "west" | "south" | "north";

export interface GableEndCap {
  face: GableEndFace;
  a: { x: number; y: number; z: number };
  b: { x: number; y: number; z: number };
  peak: { x: number; y: number; z: number };
}

/** Trapezoid from the top-floor wall up the live shed plane. Null if no shed rise. */
export function shedWallVerts(
  building: Building,
  face: "south" | "east",
  along0: number,
  along1: number,
  plane: number,
  z0: number,
): { x: number; y: number; z: number }[] | null {
  const live = building.roofs.some(
    (r) => r.style === "shed" && (r.state === "intact" || r.state === "sagging"),
  );
  if (!live) return null;
  const lo = Math.min(along0, along1);
  const hi = Math.max(along0, along1);
  const zAt = (along: number) => {
    const inset = 0.04;
    return face === "south"
      ? roofHeightAt(building, along, plane - inset)
      : roofHeightAt(building, plane - inset, along);
  };
  const zLo = zAt(lo);
  const zHi = zAt(hi);
  if (zLo == null || zHi == null) return null;
  const story = wallTopZ(building.floors);
  if (zLo <= story + 0.03 && zHi <= story + 0.03) return null;
  const pt = (along: number, z: number) =>
    face === "south" ? { x: along, y: plane, z } : { x: plane, y: along, z };
  return [pt(lo, z0), pt(hi, z0), pt(hi, zHi), pt(lo, zLo)];
}

/** Height on the gable outline at a world X (south) or Y (east) along the face. */
export function gableZAlong(cap: GableEndCap, along: number): number {
  const a = cap.face === "south" ? cap.a.x : cap.a.y;
  const b = cap.face === "south" ? cap.b.x : cap.b.y;
  const p = cap.face === "south" ? cap.peak.x : cap.peak.y;
  if (along <= p) {
    const span = p - a;
    if (Math.abs(span) < 1e-8) return cap.peak.z;
    const t = Math.max(0, Math.min(1, (along - a) / span));
    return cap.a.z + (cap.peak.z - cap.a.z) * t;
  }
  const span = b - p;
  if (Math.abs(span) < 1e-8) return cap.peak.z;
  const t = Math.max(0, Math.min(1, (along - p) / span));
  return cap.peak.z + (cap.b.z - cap.peak.z) * t;
}

/** One house-shaped wall: story rectangle plus the gable peak, no shared eave edge. */
export function gableWallVerts(
  cap: GableEndCap,
  along0: number,
  along1: number,
  plane: number,
  z0: number,
): { x: number; y: number; z: number }[] {
  const lo = Math.min(along0, along1);
  const hi = Math.max(along0, along1);
  const peakAlong = cap.face === "south" ? cap.peak.x : cap.peak.y;
  const pt = (along: number, z: number) =>
    cap.face === "south" ? { x: along, y: plane, z } : { x: plane, y: along, z };
  const verts = [pt(lo, z0), pt(hi, z0), pt(hi, gableZAlong(cap, hi))];
  if (peakAlong > lo + 1e-4 && peakAlong < hi - 1e-4) {
    verts.push(pt(peakAlong, cap.peak.z));
  }
  verts.push(pt(lo, gableZAlong(cap, lo)));
  return verts;
}

/** Viewer-facing gable outline from the story top up to the ridge. */
export function gableEndCaps(building: Building, floor = building.floors - 1): GableEndCap[] {
  const floorGables = building.roofs.filter(
    (r) => r.floor === floor && r.style === "gable" && (r.state === "intact" || r.state === "sagging"),
  );
  const live = floorGables.filter((r) => r.ridge);
  if (live.length === 0 || floorGables.some((r) => r.hip)) return [];
  const ridge = live[0]!.ridge!;
  const cells = floorGables.flatMap((r) => roofCoverage(r));
  if (cells.length === 0) return [];
  const b = bbox(cells);
  const cs = building.cellSize;
  const x0 = building.x + b.minX * cs;
  const x1 = building.x + (b.maxX + 1) * cs;
  const y0 = building.y + b.minY * cs;
  const y1 = building.y + (b.maxY + 1) * cs;
  const sag = Math.max(...floorGables.map((r) => r.sag * 0.35));
  const eaveZ = Math.min(...floorGables.flatMap((r) => r.verts.map((v) => v.z))) - sag;
  const peakZ = ridge.az - sag;
  const axisX = Math.abs(ridge.ay - ridge.by) < 1e-3;
  if (axisX) {
    const py = (ridge.ay + ridge.by) * 0.5;
    return [
      {
        face: "east",
        a: { x: x1, y: y0, z: eaveZ },
        b: { x: x1, y: y1, z: eaveZ },
        peak: { x: x1, y: py, z: peakZ },
      },
    ];
  }
  const px = (ridge.ax + ridge.bx) * 0.5;
  return [
    {
      face: "south",
      a: { x: x0, y: y1, z: eaveZ },
      b: { x: x1, y: y1, z: eaveZ },
      peak: { x: px, y: y1, z: peakZ },
    },
  ];
}

export function gablePlanesSloped(roofs: RoofSection[]): boolean {
  const gables = roofs.filter((r) => r.style === "gable" && r.state !== "gone");
  if (gables.length < 2) return false;
  const zs = gables.flatMap((r) => r.verts.map((v) => v.z));
  if (Math.max(...zs) - Math.min(...zs) < 0.35) return false;
  const ridged = gables.filter((r) => r.ridge);
  if (ridged.length < 2) return false;
  return ridged.some((a, i) =>
    ridged.slice(i + 1).some((b) => {
      const ar = a.ridge!;
      const br = b.ridge!;
      if (Math.abs(ar.az - br.az) > 1e-6) return false;
      const alongX = Math.abs(ar.ay - ar.by) < 1e-3;
      return alongX
        ? Math.abs(ar.ay - br.ay) < 1e-3 && Math.abs(ar.by - br.by) < 1e-3
        : Math.abs(ar.ax - br.ax) < 1e-3 && Math.abs(ar.bx - br.bx) < 1e-3;
    }),
  );
}

function supportFraction(building: Building, roof: RoofSection): { have: number; total: number } {
  const top = roof.floor;
  let have = 0;
  for (const s of roof.support) {
    const cell = building.grid[top]?.[s.gx]?.[s.gy];
    if (cell && cellPresent(cell)) have++;
  }
  return { have, total: Math.max(1, roof.support.length) };
}

function ridgeIdentity(ridge: NonNullable<RoofSection["ridge"]>): string {
  return `${ridge.ax}:${ridge.ay}:${ridge.az}:${ridge.bx}:${ridge.by}:${ridge.bz}`;
}

/** Front-most live section of a shared ridge draws it; demolished partners drop their segment. */
export function sectionOwnsRidge(building: Building, roof: RoofSection): boolean {
  if (!roof.ridge || roof.state === "falling" || roof.state === "gone") return false;
  const key = ridgeIdentity(roof.ridge);
  const mine = sectionCenter(roof);
  const mineFront = mine.x + mine.y;
  for (const other of building.roofs) {
    if (other.id === roof.id) continue;
    if (!other.ridge || other.state === "gone" || other.state === "falling") continue;
    if (ridgeIdentity(other.ridge) !== key) continue;
    const theirs = sectionCenter(other);
    const theirFront = theirs.x + theirs.y;
    if (theirFront > mineFront || (theirFront === mineFront && other.id > roof.id)) return false;
  }
  return true;
}

function sectionCenter(roof: RoofSection): { x: number; y: number; z: number } {
  return vertsCenter(roof.verts);
}

function supportWorld(
  building: Building,
  s: { gx: number; gy: number },
): { x: number; y: number } {
  return {
    x: building.x + (s.gx + 0.5) * building.cellSize,
    y: building.y + (s.gy + 0.5) * building.cellSize,
  };
}

function updateRoofHinge(building: Building, roof: RoofSection): void {
  if (roof.state === "falling" || roof.state === "gone") return;
  const top = roof.floor;
  let hx = 0;
  let hy = 0;
  let have = 0;
  let lx = 0;
  let ly = 0;
  let lost = 0;
  for (const s of roof.support) {
    const cell = building.grid[top]?.[s.gx]?.[s.gy];
    const p = supportWorld(building, s);
    if (cell && cellPresent(cell)) {
      hx += p.x;
      hy += p.y;
      have++;
    } else {
      lx += p.x;
      ly += p.y;
      lost++;
    }
  }
  if (have > 0) {
    roof.hingeX = hx / have;
    roof.hingeY = hy / have;
    roof.hingeZ = heightOnPoly(roof.verts, roof.hingeX, roof.hingeY) ?? sectionCenter(roof).z;
  } else {
    const c = sectionCenter(roof);
    roof.hingeX = c.x;
    roof.hingeY = c.y;
    roof.hingeZ = c.z;
  }
  let dx = roof.fallDx;
  let dy = roof.fallDy;
  if (lost > 0 && have > 0) {
    dx = lx / lost - roof.hingeX;
    dy = ly / lost - roof.hingeY;
  } else if (lost > 0 && have === 0) {
    const c = sectionCenter(roof);
    dx = lx / lost - c.x;
    dy = ly / lost - c.y;
  }
  const len = Math.hypot(dx, dy);
  if (len > 1e-4) {
    dx /= len;
    dy /= len;
    roof.fallDx = dx;
    roof.fallDy = dy;
    roof.tiltAx = -dy;
    roof.tiltAy = dx;
  }
}

export function roofHandoffPose(roof: RoofSection): {
  x: number;
  y: number;
  z: number;
  heading: number;
  panelW: number;
  panelD: number;
} {
  const verts = displacedRoofVerts(roof);
  const c = vertsCenter(verts);
  if (roof.bay) {
    const xs = verts.map(v => v.x), ys = verts.map(v => v.y);
    return { ...c, heading: 0, panelW: Math.max(...xs) - Math.min(...xs), panelD: Math.max(...ys) - Math.min(...ys) };
  }
  const ranked = verts.slice().sort((a, b) => b.z - a.z);
  const ridge = ranked[0]!;
  const eave = ranked[ranked.length - 1]!;
  const heading = Math.atan2(eave.y - ridge.y, eave.x - ridge.x);
  const xs = verts.map((v) => v.x);
  const ys = verts.map((v) => v.y);
  const spanX = Math.max(...xs) - Math.min(...xs);
  const spanY = Math.max(...ys) - Math.min(...ys);
  const alongSlope = Math.hypot(eave.x - ridge.x, eave.y - ridge.y);
  return {
    x: c.x,
    y: c.y,
    z: c.z,
    heading,
    panelW: Math.max(0.7, Math.min(spanX, spanY)),
    panelD: Math.max(0.42, alongSlope * 0.82),
  };
}

export function startRoofFall(building: Building, roof: RoofSection, particles: ParticlePool, events: WorldEvent[]): void {
  if (roof.state === "falling" || roof.state === "gone") return;
  updateRoofHinge(building, roof);
  roof.state = "falling";
  roof.fallT = 0;
  const leanL = Math.hypot(roof.fallDx, roof.fallDy);
  if (leanL < 0.08) {
    const buildL = Math.hypot(building.leanX, building.leanY);
    roof.fallDx = buildL > 0.15 ? building.leanX / buildL : 0.2;
    roof.fallDy = buildL > 0.15 ? building.leanY / buildL : 0.55;
    roof.tiltAx = -roof.fallDy;
    roof.tiltAy = roof.fallDx;
  }
  building.roofDirty = true;
  building.structureDirty = true;
  const c = sectionCenter(roof);
  particles.burst(debrisKind(roof.material), c.x, c.y, c.z, roof.bay ? .35 : 1.1);
  if (!roof.bay) particles.collapseCloud(c.x, c.y, c.z, roof.fallDx, roof.fallDy);
  events.push({
    kind: "collapse",
    x: c.x,
    y: c.y,
    z: c.z,
    mag: roof.bay ? .22 : 0.85,
    material: roof.material,
  });
}

/** Travel from the missing bearings across this bay, not across neighboring healthy bays. */
function industrialFailureDelay(building: Building, roof: RoofSection): number {
  const center = sectionCenter(roof);
  let distance = Infinity;
  for (const s of roof.support) {
    const cell = building.grid[roof.floor]?.[s.gx]?.[s.gy];
    if (cell && cellPresent(cell)) continue;
    const p = supportWorld(building, s);
    distance = Math.min(distance, Math.hypot(center.x - p.x, center.y - p.y));
  }
  const bay = roof.bay!;
  const span = Math.max(1, Math.hypot(bay.maxX - bay.minX + 1, bay.maxY - bay.minY + 1) * building.cellSize);
  return (Number.isFinite(distance) ? Math.min(1, distance / span) : 0) * .65 + (roof.id % 3) * .025;
}

export function roofsNeedStep(building: Building): boolean {
  for (const roof of building.roofs) {
    if (roof.state === "gone") continue;
    if (roof.state === "sagging" || roof.state === "falling") return true;
    if (roof.sag > 1e-4 || roof.unsupportedTime > 1e-4) return true;
  }
  return false;
}

export function stepRoofs(
  building: Building,
  dt: number,
  particles: ParticlePool,
  events: WorldEvent[],
  rubbleSpawns: RoofDebrisSpawn[],
): number {
  if (building.roofs.length === 0) return 0;
  let cash = 0;
  building.visualRevision++;
  let present = 0;
  let total = 0;
  const bearingCounts = new Map<string, { have: number; total: number }>();
  for (const roof of building.roofs) {
    if (roof.state === "gone" || (building.directedPanels && roof.state !== "falling")) continue;
    const frac = roofBearing(building, roof, bearingCounts);
    present += frac.have;
    total += frac.total;
    if (roof.state === "falling") {
      stepFallingRoof(building, roof, dt, particles, rubbleSpawns);
      if (roof.fallT >= 1 && roof.block) cash += Math.round(roof.block.cash * (building.salvageMultiplier ?? 1));
    }
    else stepStandingRoof(building, roof, frac, dt, particles, events);
  }
  // Once under 35% of the building's roof supports stand, every non-industrial roof comes down.
  if (total > 0 && present / total < 0.35) dropLooseRoofs(building, particles, events);
  building.roofDirty = roofsNeedStep(building);
  return cash;
}

function dropLooseRoofs(building: Building, particles: ParticlePool, events: WorldEvent[]): void {
  for (const roof of building.roofs) {
    if (!roof.bay && (roof.state === "intact" || roof.state === "sagging")) startRoofFall(building, roof, particles, events);
  }
}

/** Supports under a roof, counted once per industrial bearing frame. */
function roofBearing(building: Building, roof: RoofSection, bearingCounts: Map<string, { have: number; total: number }>): { have: number; total: number } {
  const bayKey = roof.bay ? `${roof.floor}:${roof.bay.id}` : undefined;
  const cached = bayKey ? bearingCounts.get(bayKey) : undefined;
  if (cached) return cached;
  const frac = supportFraction(building, roof);
  if (bayKey) bearingCounts.set(bayKey, frac);
  return frac;
}

/** Finish a falling roof's drop and hand it to the debris system as a panel. */
function stepFallingRoof(building: Building, roof: RoofSection, dt: number, particles: ParticlePool, rubbleSpawns: RoofDebrisSpawn[]): void {
  roof.fallT += dt / (roof.bay ? .85 : ROOF_FALL_DURATION);
  if (roof.fallT < 1) return;
  roof.fallT = 1;
  const pose = roofHandoffPose(roof);
  roof.state = "gone";
  building.roofDirty = true;
  rubbleSpawns.push({
    wreckRule: roof.wreckRule,
    x: pose.x,
    y: pose.y,
    dx: roof.fallDx,
    dy: roof.fallDy,
    material: roof.material,
    floor: roof.floor + 1,
    cellSize: building.cellSize,
    source: "roof",
    heading: pose.heading,
    elev: Math.max(0.05, pose.z - 0.06),
    panelW: pose.panelW,
    panelD: pose.panelD,
    ...(roof.bay ? { preservePanelPose: true, elev: pose.z - .14 } : {}),
  });
  if (roof.bay) particles.collapseCloud(pose.x, pose.y, .16, roof.fallDx * .25, roof.fallDy * .25);
}

/** Recover while 55% of supports stand; otherwise sag, then fall after the roof's delay. */
function stepStandingRoof(
  building: Building,
  roof: RoofSection,
  frac: { have: number; total: number },
  dt: number,
  particles: ParticlePool,
  events: WorldEvent[],
): void {
  updateRoofHinge(building, roof);
  if (frac.have / frac.total >= 0.55) {
    roof.unsupportedTime = Math.max(0, roof.unsupportedTime - dt * 2);
    roof.sag = Math.max(0, roof.sag - dt * 1.2);
    if (roof.unsupportedTime <= 1e-4) roof.state = "intact";
    return;
  }
  roof.unsupportedTime += (roof.block ? dt * 3 / roof.block.strength : dt) / (roof.wreckRule?.strength ?? 1);
  const delay = roof.bay ? industrialFailureDelay(building, roof) : 0;
  const localTime = Math.max(0, roof.unsupportedTime - delay);
  roof.sag = Math.min(1, localTime / 0.26);
  if (localTime > 0.1) roof.state = "sagging";
  building.roofDirty = true;
  if (roof.bay ? localTime > .36 : roof.unsupportedTime > (frac.have === 0 ? .08 : .36) + roofNeighborFallDelay(building, roof)) {
    startRoofFall(building, roof, particles, events);
  }
}

export function liveRoofCount(building: Building): number {
  return building.roofs.filter((r) => r.state !== "gone").length;
}
