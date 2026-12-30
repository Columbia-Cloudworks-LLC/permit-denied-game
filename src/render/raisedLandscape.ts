import { bridgeFloodBox } from "../sim/roadBridge";
import { Container, Graphics, MeshGeometry } from "pixi.js";
import { clamp } from "../game/math";
import { Grade, heightAt, type Relief } from "../world/elevation";
import { screenAabbVisible, worldBoundsToScreen, worldToScreen } from "../world/iso";
import { SURFACE_ID } from "../world/terrain";
import { landscapeGlints, landscapeMaterials, landscapeMesh, landscapePixels, noise, paintLandscapeMarks, type LandscapeRect } from "./landscape";
import { hillsideDetail } from "./hillside";
import { daylight } from "./lighting";
import type { RenderFrame } from "./renderFrame";

export function terrainGeometry(f: Relief, tile: LandscapeRect, rect: LandscapeRect) {
  const { x, y, w, d } = tile;
  const positions = new Float32Array((w + 1) * (d + 1) * 2), uvs = new Float32Array(positions.length);
  const indices = new Uint32Array(w * d * 6);
  for (let j = 0, i = 0, k = 0; j <= d; j++) for (let a = 0; a <= w; a++, i++) {
    const u = x + a, v = y + j;
    const p = worldToScreen(u, v, heightAt(f, u, v));
    positions[2 * i] = p.x;
    positions[2 * i + 1] = p.y;
    uvs[2 * i] = (u - rect.x) / rect.w;
    uvs[2 * i + 1] = (v - rect.y) / rect.d;
    if (a === w || j === d) continue;
    indices[k++] = i;
    indices[k++] = i + 1;
    indices[k++] = i + w + 2;
    indices[k++] = i;
    indices[k++] = i + w + 2;
    indices[k++] = i + w + 1;
  }
  return new MeshGeometry({ positions, uvs, indices });
}

type Base = ReturnType<typeof landscapePixels>;

// A one-texel gutter on all four edges uses the neighbours' exact world-space taps.
// Lighting uses a smooth footprint, independent of which way the triangles split.
function texturePatch(f: Relief, tile: LandscapeRect, frame: RenderFrame, base: Base, scale: number) {
  const { surface, condition } = frame;
  const width = tile.w * scale + 2, height = tile.d * scale + 2;
  const data = new Uint8ClampedArray(width * height * 4);
  const left = (tile.x - f.ox) * scale - 1, top = (tile.y - f.oy) * scale - 1;
  const rect = { x: tile.x - 1 / scale, y: tile.y - 1 / scale, w: width / scale, d: height / scale };
  const sun = daylight(), snow = condition === "snow";
  const coast = !surface.geography && frame.town.biome.id === "subtropical-coast" && !f.dry && !snow;
  const strand = new Float32Array(surface.cols);
  if (coast) {
    for (let i = 0; i < surface.cols; i++) {
      let row = 0;
      while (row < surface.rows && surface.surface[row * surface.cols + i] !== SURFACE_ID.water) row++;
      strand[i] = row;
    }
  }
  const originX = Math.max(left, 0), originY = Math.max(top, 0);
  const ca = Math.cos(sun.elevation), sa = Math.sin(sun.elevation);
  for (let j = 0, k = 0; j < height; j++) for (let i = 0; i < width; i++, k += 4) {
    const u = clamp(left + i, 0, surface.cols * scale - 1), v = clamp(top + j, 0, surface.rows * scale - 1);
    const x = (u + .5) / scale + f.ox, y = (v + .5) / scale + f.oy;
    const at = 4 * ((v - originY) * base.width + u - originX);
    const cell = Math.floor(v / scale) * surface.cols + Math.floor(u / scale);
    const kind = surface.surface[cell];
    let r = base.data[at], g = base.data[at + 1], b = base.data[at + 2];
    if (kind !== SURFACE_ID.water) {
      const dx = (heightAt(f, x + .67, y) - heightAt(f, x - .67, y)) / 1.34;
      const dy = (heightAt(f, x, y + .67) - heightAt(f, x, y - .67)) / 1.34;
      const m = dx * dx + dy * dy;
      const facing = (sa - (dx * sun.x + dy * sun.y) * ca) / Math.sqrt(1 + m);
      const light = clamp((facing - sa) * sun.direct, -.66, .62);
      const index = Math.round(v / scale) * f.cols + Math.round(u / scale);
      const z = heightAt(f, x, y);
      if (!snow && kind !== SURFACE_ID.developed && kind !== SURFACE_ID.field) {
        const n = noise(x * .58 + z * .12, y * .58) * .66 + noise(x * 2.6, y * 2.6) * .34;
        const cut = f.grade[index] !== Grade.Road ? Math.max(0, f.natural[index] - z) : 0;
        const rock = clamp(m * 1.14 + cut * .26 + n * .69 - .56, 0, 1);
        const bedrock = f.stone && (kind === SURFACE_ID.rock || kind === SURFACE_ID.talus);
        if (bedrock && f.stone === "sandstone") {
          // Iron-rich strata follow elevation across both sides of the cut.
          const seam = Math.sin(z * 3.6 + x * .067 + y * .039 + n * 1.5);
          const band = (n - .5) * 54 + seam * 12 + (seam > .82 ? 17 : 0);
          r = 193 + band;
          g = 107 + band;
          b = 68 + band * .75;
        } else if (bedrock) {
          // The wrinkle fronts in the younger flow run across the downslope
          // direction. Scarps show broken stone and a deeper oxidation stain.
          const tuff = f.stone === "tuff";
          const lava = f.stone === "pahoehoe" && kind === SURFACE_ID.talus;
          const wrinkle = Math.sin(y * 4 + x + 2 * Math.cos(x * 1.2) + n * 3);
          const grain = lava ? 34 * (n - .5) + 12 * wrinkle : 56 * (n - .5);
          r = (tuff ? 121 : lava ? 54 : 72) + grain;
          g = (tuff ? 101 : lava ? 51 : 62) + grain;
          b = (tuff ? 76 : lava ? 54 : 57) + grain;
        } else if (f.dry) {
          const grass = clamp((noise(x * .25, y * .27 + z * .21) + n * .7 - .73) * 3, 0, 1);
          const grit = 44 * (n - .48) + (r - 133) * .35;
          r = 201 + grit - 85 * grass;
          g = 159 + grit - 50 * grass;
          b = 95 + grit - 44 * grass;
        }
        if (rock > 0 && !bedrock) {
          const seam = Math.sin(z * 1.9 + y * .71 + x * .42 + n * 5 + noise(x * .24, y * .29) * 2.5);
          const fracture = noise(x * 1.04 + z * .53, y * 1.46 + n * .9);
          const value = (n - .5) * 91 + seam * 8 + 32 * (fracture - .5) - (seam < -.88 && fracture < .48 ? 24 : 0);
          r += rock * ((f.dry ? 174 : 137) + value - r);
          g += rock * ((f.dry ? 121 : 126) + value - g);
          b += rock * ((f.dry ? 78 : 111) + value - b);
        }
      }
      if (coast && z < 1.14 && kind !== SURFACE_ID.developed) {
        const beach = clamp((1.14 - z) * 2, 0, 1);
        const sand = noise(x * 1.4, y * 1.4) * 33;
        r += beach * (191 + sand - r);
        g += beach * (161 + sand - g);
        b += beach * (106 + sand - b);
      }
      const shade = 1 + light * .58;
      r *= shade + .11 * light;
      g *= shade;
      b *= shade - .26 * light;
    }
    if (coast && (kind === SURFACE_ID.water || heightAt(f, x, y) < .74)) {
      // Smooth the outline within a narrow wet-sand band. Leave the water mesh level.
      const u0 = clamp(x - f.ox - .5, 0, strand.length - 1);
      const a = Math.min(Math.floor(u0), strand.length - 2), t = u0 - a;
      const distance = y - f.oy - (strand[a] * (1 - t) + strand[a+1] * t) +
        .32 * (noise(x*1.8,y*1.6) - .5);
      const wet = clamp(1 - Math.abs(distance) / 1.16, 0, 1);
      const foam = Math.max(0, 1 - 6 * Math.abs(distance - .53)) * (.35 + noise(x*2.1,y*.9) * .58);
      r += wet * (139 - r) + foam * 119;
      g += wet * (141 - g) + foam * 98;
      b += wet * (105 - b) + foam * 126;
    }
    data[k] = r;
    data[k + 1] = g;
    data[k + 2] = b;
    data[k + 3] = 255;
  }
  return { data, width, height, rect, depth: base.depth };
}

/** Close the two exposed edges down to the same datum as the surrounding skirt. */
function rim(g: Graphics, f: Relief, tile: LandscapeRect) {
  const { x, y, w, d } = tile;
  for (const east of [false, true]) {
    if (east ? x + w !== f.ox + f.cols - 1 : y + d !== f.oy + f.rows - 1) continue;
    const corner = (i: number, depth: number) => {
      const a = x + (east ? w : i), b = y + (east ? i : d);
      const p = worldToScreen(a, b, Math.max(-.05, heightAt(f, a, b) - depth));
      return [p.x, p.y];
    };
    for (let i = 0; i < (east ? d : w); i++) {
      const band = (a: number, b: number, color: number) => {
        g.poly([...corner(i,a),...corner(i+1,a),...corner(i+1,b),...corner(i,b)]).fill(color);
      };
      band(.94, Infinity, east ? 0x6d5240 : 0x524238);
      band(.23, .94, east ? 0x896749 : 0x66513c);
      band(0, .23, east ? 0x533d2c : 0x443429);
    }
  }
}

export function paintRelief(layer: Container, frame: RenderFrame, f: Relief) {
  const { surface, town, condition, tone } = frame;
  // In a built-up district the hardscape is drawn over this texture.
  // Limit the per-pixel slope and material samples behind it. Keep the
  // original lattice and full detail on exposed rock and open countryside.
  const density = (surface.geography || town.authoredRelief) && !f.stone && town.buildings.length >= 40 ? 5 : 7;
  const scale = Math.min(density, Math.floor(2048 / Math.max(surface.cols, surface.rows)));
  let materials = landscapeMaterials(surface, condition, town.look, tone, town.ground);
  type Tile = Relief["tiles"][number];
  const bounds = (t: Tile) => worldBoundsToScreen(t.x - 3, t.y - 3, t.w + 6, t.d + 6, Math.min(0, t.low), t.high + 3);

  // Reserve painter slots in survey order. Travel direction must never change
  // which side of a seam owns the last brush stroke.
  const slots = f.tiles.map(tile => ({
    tile, group: layer.addChild(new Container()), box: bounds(tile), revision: tile.revision,
  }));
  function prepare({ tile, group }: typeof slots[number]) {
    const base = landscapePixels(surface, condition, town.look, tone, town.ground, scale, tile, materials);
    const pixels = texturePatch(f, tile, frame, base, scale);
    if (!town.perimeter) rim(group.addChild(new Graphics()), f, tile);
    group.addChild(landscapeMesh(pixels, tile, terrainGeometry(f, tile, pixels.rect)));
    const details = group.addChild(new Graphics());
    hillsideDetail(details, f, tile, town);
    details.context.batchMode = "no-batch";
    return pixels.data.byteLength;
  }
  // Pixi reuses drawing buffers at their largest capacity. A single
  // survey-wide path grew another multi-MiB pool entry on each restart.
  // Split contiguous cells in their original paint order, below all glints.
  const cellsPerBatch = 1024;
  const groups = Array.from({ length: Math.ceil(surface.surface.length / cellsPerBatch) },
    () => layer.addChild(new Graphics()));
  const glints = landscapeGlints(layer);
  const marks = groups.map(ground => ({ ground, glints }));
  const paintMarks = () => paintLandscapeMarks(surface, materials.depth, condition, town.look, tone,
    !!town.authoredRelief, town.authoredRelief ? Math.min(1, 24000 / surface.surface.length) : 1,
    (x, y) => marks[Math.floor(((y - surface.oy) * surface.cols + x - surface.ox) / cellsPerBatch)],
    (x, y) => heightAt(f, x, y));
  paintMarks();
  let revision = f.revision, bridgeRevision = surface.bridgeRevision;
  const crossings = town.roadBridges?.map(b => bridgeFloodBox(b)) ?? [];
  const nearCrossing = (tile: Tile) => crossings.some(b =>
    tile.x <= b.x+b.w+7 && tile.y <= b.y+b.d+7 && tile.x+tile.w >= b.x-7 && tile.y+tile.d >= b.y-7);
  // 20 extra 114 × 114 RGBA patches cost less than 1 MiB of source
  // pixels at maximum density. The mesh and decoration are additional.
  let views = 0, reserveLeft = 20, previousZoom = 0, pullingBack = 0;
  return {
    glints,
    bytes: 0,
    activity() {
      let visibleRelief=0, groundTriangles=0, preparedRelief=0;
      for (const {group,tile} of slots) {
        if (group.children.length) preparedRelief++;
        if (!group.visible) continue;
        visibleRelief++;
        groundTriangles += tile.w * tile.d * 2;
      }
      return {visibleRelief, groundTriangles, preparedRelief};
    },
    cull(cam: { viewW: number; viewH: number; camX: number; camY: number; zoom: number }, dt: number) {
      let bytes = 0, chunks = 0;
      const inView = (slot: typeof slots[number], padding: number) =>
        screenAabbVisible(slot.box, cam.viewW, cam.viewH, cam.camX, cam.camY, cam.zoom, padding);
      // Leave at least two tile depths either side of the centre even on
      // small screens, where a flick can traverse several screen lengths.
      const margin = Math.max(128, 704 * cam.zoom - cam.viewH / 2);
      // Rank undiscovered tiles by how far a centered pullback must travel
      // to reach them. Only one optional tile on a frame without a miss.
      // Keep the established spawn margin. Leave the opening frames alone.
      // Look ahead by up to one doubling, respecting the wheel's 0.42 floor.
      const first = views++ === 0;
      if (cam.zoom < previousZoom) pullingBack = 5;
      previousZoom = cam.zoom;
      const reserve = views > 4 && views <= 60 && dt > 0 && dt <= 1 / 45 && reserveLeft > 0;
      const reach = pullingBack || reserve ? Math.min(2, cam.zoom / .42) : 0;
      if (pullingBack) pullingBack--;
      let next: typeof slots[number] | undefined;
      let nearest = Infinity;
      for (const slot of slots) {
        slot.group.visible = inView(slot, 64);
        if (slot.group.children.length) continue;
        if (slot.group.visible || (first && inView(slot, margin))) {
          bytes += prepare(slot);
          chunks++;
          continue;
        }
        if (first || chunks) continue;
        const b = slot.box;
        const distance = Math.max(
          Math.max(b.minX * cam.zoom - cam.camX, cam.camX - b.maxX * cam.zoom) / (cam.viewW / 2 + 64),
          Math.max(b.minY * cam.zoom - cam.camY, cam.camY - b.maxY * cam.zoom) / (cam.viewH / 2 + 64),
        );
        if (distance < nearest && (inView(slot, margin) || distance < reach)) {
          nearest = distance;
          next = slot;
        }
      }
      if (!chunks && next) {
        if (reserve && !inView(next, margin)) reserveLeft--;
        bytes += prepare(next);
        chunks++;
      }
      return { bytes, chunks };
    },
    update() {
      let bytes = 0, chunks = 0;
      // Bridge landing changes depth and wet edges without moving the
      // surveyed mesh. Refresh only resident tiles in the sampling halo.
      const flooded = bridgeRevision !== surface.bridgeRevision;
      if (flooded) {
        materials = landscapeMaterials(surface, condition, town.look, tone, town.ground);
        bridgeRevision = surface.bridgeRevision;
      }
      if (flooded || revision !== f.revision) {
        for (const slot of slots) {
          if (slot.revision === slot.tile.revision &&
            !(flooded && slot.group.children.length && nearCrossing(slot.tile))) continue;
          slot.revision = slot.tile.revision;
          slot.box = bounds(slot.tile);
          for (const child of slot.group.removeChildren()) child.destroy({ children: true, context: true });
          bytes += prepare(slot);
          chunks++;
        }
        for (const g of groups) g.clear();
        for (const g of glints) g.clear();
        paintMarks();
        revision = f.revision;
      }
      return { bytes, chunks };
    },
  };
}
