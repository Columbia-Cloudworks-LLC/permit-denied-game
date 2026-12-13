import { paintRelief } from "./raisedLandscape";
import type { Container, Mesh } from "pixi.js";
import { bridgeFloodBox, type RoadBridgeState } from "../sim/roadBridge";
import { SURFACE_CHUNK, type SurfaceGrid } from "../world/terrain";
import { landscapeMarks, landscapeMesh, landscapePixels, paintLandscapeMarks, type LandscapeRect } from "./landscape";
import type { RenderFrame } from "./renderFrame";

// Depth stops changing six cells from shore. Include the warped bilinear footprint as well.
const HALO = 7;
const inside = (box: LandscapeRect, x: number, y: number) =>
  x >= box.x && x < box.x + box.w && y >= box.y && y < box.y + box.d;

function grow(grid: SurfaceGrid, box: LandscapeRect): LandscapeRect {
  const x = Math.max(grid.ox, Math.floor(box.x) - HALO), y = Math.max(grid.oy, Math.floor(box.y) - HALO);
  const w = Math.min(grid.ox + grid.cols, Math.ceil(box.x + box.w) + HALO) - x;
  const d = Math.min(grid.oy + grid.rows, Math.ceil(box.y + box.d) + HALO) - y;
  return { x, y, w, d };
}

/** Keep adjacent crossings in one patch so their depth fields can never overwrite one another. */
function windows(grid: SurfaceGrid, bridges: RoadBridgeState[]) {
  const regions: { box: LandscapeRect; states: RoadBridgeState[] }[] = [];
  for (const bridge of bridges) {
    const box = grow(grid, bridgeFloodBox(bridge)), states = [bridge];
    if (box.w <= 0 || box.d <= 0) continue;
    for (let i = 0; i < regions.length;) {
      const other = regions[i]!, b = other.box;
      if (box.x > b.x + b.w || box.x + box.w < b.x || box.y > b.y + b.d || box.y + box.d < b.y) {
        i++;
        continue;
      }
      const x = Math.min(box.x, b.x), y = Math.min(box.y, b.y);
      box.w = Math.max(box.x + box.w, b.x + b.w) - x;
      box.d = Math.max(box.y + box.d, b.y + b.d) - y;
      box.x = x;
      box.y = y;
      states.push(...other.states);
      regions.splice(i, 1);
      i = 0;
    }
    regions.push({ box, states });
  }
  return regions;
}

/** Sample the patch plus a second halo for depth and bank gradients. */
export function landscapeCrop(grid: SurfaceGrid, box: LandscapeRect): SurfaceGrid {
  const { x, y, w, d } = grow(grid, box);
  function crop(values: Uint8Array) {
    const out = new Uint8Array(w * d);
    for (let row = 0; row < d; row++) {
      const offset = (y - grid.oy + row) * grid.cols + x - grid.ox;
      out.set(values.subarray(offset, offset + w), row * w);
    }
    return out;
  }
  return { ...grid, ox: x, oy: y, cols: w, rows: d,
    surface: crop(grid.surface), variant: crop(grid.variant), irrigated: grid.irrigated && crop(grid.irrigated) };
}

const landed = (states: RoadBridgeState[]) => states.reduce((n, state) =>
  state.spans.reduce((sum, span) => sum + +(span.phase === "down"), n), 0);

/** Leave the original full-resolution texture intact. Only allocate a patch on its first landing. */
export function paintLandscape(layer: Container, frame: RenderFrame) {
  const { town, surface, condition, tone } = frame;
  if (town.network.grade) return paintRelief(layer, frame, town.network.grade);
  const { look, ground } = town;
  const urban = town.campaignLevel === "city-downtown" || !!town.cityDecor;
  const pixels = landscapePixels(surface, condition, look, tone, ground);
  const scale = pixels.width / surface.cols, density = Math.min(1, 24000 / surface.surface.length);
  const base = layer.addChild(landscapeMesh(pixels));
  const marks = landscapeMarks(layer);
  const regions = windows(surface, town.roadBridges ?? []).map(({ box, states }) => ({
    box, states, count: landed(states), marks: landscapeMarks(layer), mesh: undefined as Mesh | undefined,
  }));
  paintLandscapeMarks(surface, pixels.depth, condition, look, tone, urban, density,
    (x, y) => regions.find(r => inside(r.box, x, y))?.marks ?? marks);
  const glints = marks.glints.concat(...regions.map(r => r.marks.glints));
  let revision = surface.bridgeRevision;
  return {
    glints,
    bytes: pixels.data.byteLength,
    update() {
      let bytes = 0, chunks = 0;
      if (revision !== surface.bridgeRevision) for (const region of regions) {
        const count = landed(region.states);
        if (count === region.count) continue;
        const { box, marks } = region;
        const crop = landscapeCrop(surface, box);
        const patch = landscapePixels(crop, condition, look, tone, ground, scale, box);
        if (!region.mesh) {
          region.mesh = layer.addChildAt(landscapeMesh(patch, box), layer.getChildIndex(base) + 1);
        } else {
          const source = region.mesh.texture.source;
          source.resource.set(patch.data);
          source.update();
        }
        marks.ground.clear();
        for (const g of marks.glints) g.clear();
        paintLandscapeMarks(crop, patch.depth, condition, look, tone, urban, density,
          (x, y) => inside(box, x, y) ? marks : undefined);
        bytes += patch.data.byteLength;
        const columns = (start: number, span: number) => Math.ceil((start % SURFACE_CHUNK + span) / SURFACE_CHUNK);
        chunks += columns(box.x - surface.ox, box.w) * columns(box.y - surface.oy, box.d);
        region.count = count;
      }
      revision = surface.bridgeRevision;
      return { bytes, chunks };
    },
  };
}
