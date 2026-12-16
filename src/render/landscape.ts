import { heightAt } from "../world/elevation";
import { bedHeight, WATER_LEVEL } from "../world/geography";
import { BufferImageSource, Container, Graphics, Mesh, MeshGeometry, Texture } from "pixi.js";
import type { GroundPatch } from "../structure/types";
import { daylight, illuminate } from "./lighting";
import { shade } from "./palette";
import { groundPatchContains, SURFACE_ID as ID, SURFACE_FROM_ID, type SurfaceGrid, type TerrainSurface } from "../world/terrain";
import { worldToScreen } from "../world/iso";
import type { GroundCondition } from "../world/groundCondition";
import type { SeasonId } from "../world/season";
import type { GroundTone } from "./coverPalette";
import { ICE_COLOR, ICE_CRACK } from "../world/season";

const colors: Record<TerrainSurface, number> = {
  grass: 0x718640, scrub: 0x848248, dirt: 0x997348, prairie: 0xa39b50,
  duff: 0x655432, "leaf-litter": 0x987037, gravel: 0x948773,
  "forest-floor": 0x52642e, "forest-core": 0x394e29, field: 0x958646,
  "wet-edge": 0x687440, water: 0x266184, developed: 0x887962,
  rock: 0x887e71, talus: 0xa28a71, wash: 0xbd975f, sand: 0xe1bf80,
};

function hash(x: number, y: number): number {
  let h = Math.imul(x, 374761393) + Math.imul(y, 668265263);
  h = Math.imul(h ^ h >>> 13, 1274126177);
  return ((h ^ h >>> 16) >>> 0) / 4294967296;
}

function mix(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

export function noise(x: number, y: number): number {
  const i = Math.floor(x), j = Math.floor(y);
  const u = x - i, v = y - j;
  return mix(mix(hash(i, j), hash(i + 1, j), u), mix(hash(i, j + 1), hash(i + 1, j + 1), u), v);
}

/** Ripples aligned to the beam, in world units. Warp the transverse
 * coordinate so bright stretches follow broken, irregular lanes. */
export function waterLight(x: number, y: number): number {
  const sun = daylight();
  const cross = x * sun.y - y * sun.x;
  const along = x * sun.x + y * sun.y;
  const crest = Math.cos(.39 * cross + 3.5 * noise(cross * .043, along * .055));
  const path = Math.max(0, crest) ** 3;
  return sun.direct * (.09 + .91 * path) * (.4 + .6 * noise(x * .45, y * .45));
}

// A bank mask interpolated independently of the ground pigments keeps
// shallow water bright even beside dark soil. The shore stays within a cell.
export function landscapeMaterials(grid: SurfaceGrid, condition: GroundCondition, season: SeasonId, tone: GroundTone, patches: readonly GroundPatch[]) {
  const { cols, rows, surface, ox, oy } = grid;
  const pigment = new Uint32Array(surface.length);
  const depth = new Uint8Array(surface.length);
  const snow = condition === "snow";
  const sun = daylight();
  const warmth = snow ? 0 : sun.warmth;
  for (let i = 0; i < surface.length; i++) {
    const id = surface[i]!;
    const kind = SURFACE_FROM_ID[id]!;
    let color = colors[kind];
    if (id === ID.water) {
      color = tone.island ? colors.sand : 0x90754b;
      const geo = grid.geography;
      depth[i] = geo ? Math.max(1, Math.min(6, Math.ceil((WATER_LEVEL - bedHeight(geo.relief, i)) * 7))) : 6;
    } else if (snow) color = id === ID.developed ? 0xbcc6c5 : 0xdbe6eb;
    else if (id === ID.grass || id === ID.prairie || id === ID.scrub) {
      if (tone.arid && !grid.irrigated?.[i]) color = tone.soil.verge;
      else if (tone.island) color = 0x489245;
      else if (season === "autumn") color = 0x989045;
      else if (season === "spring") color = 0x80a74c;
      else if (tone.lush) color = id === ID.grass ? 0x57833d : 0x718a41;
    } else if (id === ID.dirt && (tone.arid || tone.island)) color = tone.soil.verge;
    if (!snow && id === ID["wet-edge"] && !tone.arid) {
      const wet = noise((ox + i % cols) * 0.26, (oy + Math.floor(i / cols)) * 0.26);
      color = wet < 0.36 ? 0x80613e : season === "autumn" ? 0x777338 : 0x477038;
    }
    pigment[i] = illuminate(color, snow ? .22 : .58, .72);
  }
  // Tint stamped cells inside each clipped yard before the same warped interpolation
  // as the surrounding ground. Roads, drives and beds retain their exact polygons above.
  if (!snow) for (const patch of patches) {
    if (!patch.parcel || patch.cover !== "grass") continue;
    const turf = season === "autumn" ? 0x87843e : season === "spring" ? 0x73a54a :
      tone.island ? 0x40893e : tone.arid ? tone.soil.verge : 0x568039;
    const tint = illuminate(shade(turf, 0.91 + (patch.seed % 9) * 0.022), .62, .84);
    const right = Math.min(cols, Math.ceil(patch.x + patch.w - ox));
    const bottom = Math.min(rows, Math.ceil(patch.y + patch.d - oy));
    for (let y = Math.max(0, Math.floor(patch.y - oy)); y < bottom; y++) {
      for (let x = Math.max(0, Math.floor(patch.x - ox)); x < right; x++) {
        const i = y * cols + x;
        if (surface[i] !== ID.developed || !groundPatchContains(patch, ox + x + 0.5, oy + y + 0.5)) continue;
        pigment[i] = tint;
      }
    }
  }
  // Two sweeps, no flood queue or per-pixel neighbourhood searches.
  if (!grid.geography) for (const step of [1, -1]) {
    for (let i = step > 0 ? 0 : surface.length - 1; i >= 0 && i < surface.length; i += step) {
      if (!depth[i]) continue;
      const edge = i % cols === (step > 0 ? 0 : cols - 1);
      depth[i] = Math.min(depth[i]!, 1 + (edge ? 6 : depth[i - step]!), 1 + (depth[i - step * cols] ?? 6));
    }
  }
  return { pigment, depth, snow, sun, warmth };
}

export function landscapePixels(grid: SurfaceGrid, condition: GroundCondition, season: SeasonId, tone: GroundTone, patches: readonly GroundPatch[] = [],
  scale = Math.min(7, Math.floor(2048 / Math.max(grid.cols, grid.rows))), window?: LandscapeRect,
  materials = landscapeMaterials(grid, condition, season, tone, patches)) {
  const { cols, rows, ox, oy } = grid;
  // The depth sweeps use the whole sampling halo. Only one extra texel on each side
  // of the visible patch is needed for linear filtering, including at fractional zoom.
  const left = window ? Math.max(0, (window.x - ox) * scale - 1) : 0;
  const top = window ? Math.max(0, (window.y - oy) * scale - 1) : 0;
  const right = window ? Math.min(cols * scale, (window.x + window.w - ox) * scale + 1) : cols * scale;
  const bottom = window ? Math.min(rows * scale, (window.y + window.d - oy) * scale + 1) : rows * scale;
  const width = right - left, height = bottom - top;
  const data = new Uint8ClampedArray(width * height * 4);
  const { pigment, depth, snow, sun, warmth } = materials;
  const geo = grid.geography;
  const bed = geo && { ...geo.relief, height: geo.relief.natural };
  for (let py = top, k = 0; py < bottom; py++) {
    const y = (py + 0.5) / scale + oy;
    for (let px = left; px < right; px++) {
      const x = (px + 0.5) / scale + ox;
      const broad = noise(x * 0.115, y * 0.115) - 0.5;
      const fine = noise(x * 0.81, y * 0.81) - 0.5;
      const fleck = hash(px + ox * scale, py + oy * scale) - 0.5;
      const u = Math.max(0, Math.min(cols - 1, x - ox - 0.5 + fine * 0.55));
      const v = Math.max(0, Math.min(rows - 1, y - oy - 0.5 + (noise(y, -x) - 0.5) * 0.55));
      const a = Math.floor(v) * cols + Math.floor(u);
      const b = a + +(Math.floor(u) < cols - 1);
      const c = a + (Math.floor(v) < rows - 1 ? cols : 0), d = c + b - a;
      const fx = u % 1, fy = v % 1;
      // Only pigment and bank lighting may warp. A surveyed liquid/ice texel
      // belongs to exactly the same half-open cell used for movement.
      const sample = mix(mix(depth[a]!, depth[b]!, fx), mix(depth[c]!, depth[d]!, fx), fy);
      const cell = Math.floor(py / scale) * cols + Math.floor(px / scale);
      const dist = geo ? depth[cell] ? Math.max(.5, sample) : 0 : sample;
      // A slope in the continuous pigment field catches the same key light as the roofs.
      const relief = (noise(x * .115 + sun.x * .12, y * .115 + sun.y * .12) - .5 - broad) * sun.direct;
      const variation = broad * 39 + fine * 19 + fleck * 16 + relief * 28;
      if (dist > 0.48 && !tone.frozen) {
        const t = Math.min(1, (dist - 0.48) / 3.8);
        const bank = mix((depth[b]! - depth[a]!) * sun.x, (depth[d]! - depth[c]!) * sun.x, fy)
          + mix((depth[c]! - depth[a]!) * sun.y, (depth[d]! - depth[b]!) * sun.y, fx);
        const light = broad * 16 + fine * 6 + fleck * 3 + Math.min(0, bank) * 14 * sun.direct;
        const shimmer = waterLight(x, y);
        const wave = noise((x - y) * .72, (x + y) * 2.2 + fine);
        const ripple = shimmer * (14 + Math.max(0, wave - .37) * 185) * (.22 + .78 * warmth);
        const silt = (1 - t) * (broad + 0.5);
        data[k++] = mix(tone.island ? 99 : 94 + 28 * silt, 32, Math.sqrt(t)) + light + ripple * (1.12 + warmth) + warmth * 12;
        data[k++] = mix(tone.island ? 216 : tone.arid ? 124 : 139, tone.island ? 127 : 86, t) + light + ripple * 1.32 + 5;
        data[k++] = mix(tone.island ? 201 : 126 - 35 * silt, tone.island ? 128 : 115, t) + light + ripple * (1.5 - warmth) + 8;
      } else {
        for (let shift = 16; shift >= 0; shift -= 8) {
          const channel = mix(mix(pigment[a]! >> shift & 255, pigment[b]! >> shift & 255, fx),
            mix(pigment[c]! >> shift & 255, pigment[d]! >> shift & 255, fx), fy);
          data[k++] = dist > 0.48 ? (ICE_COLOR >> shift & 255) + variation * 0.35 :
            channel + variation * (snow ? 0.45 : 1) - dist * 47 + (shift === 16 ? fine * 12 : 0);
        }
      }
      // Grade the silt and damp bank from the actual continuous bed on
      // both sides of the waterline. Never warp the liquid or ice test.
      if (geo && bed && geo.shore[cell] === 1 && !tone.frozen && !snow) {
        const shore = heightAt(bed, x, y) - WATER_LEVEL;
        const wet = depth[cell] > 0;
        const blend = Math.min(1, Math.max(0, 1 + (wet ? shore : -shore) * 4 + fine * .3));
        const tint = (wet ? .71 : .62) * blend;
        data[k-3] = mix(data[k-3], (wet ? 111 : 127) + variation, tint);
        data[k-2] = mix(data[k-2], 128 + variation, tint);
        data[k-1] = mix(data[k-1], (wet ? 106 : 76) + variation, tint);
      }
      data[k++] = 255;
    }
  }
  return { data, width, height, depth,
    rect: { x: ox + left / scale, y: oy + top / scale, w: width / scale, d: height / scale } };
}

export interface LandscapeRect { x: number; y: number; w: number; d: number }

/** A complete base or a smaller opaque patch. A guard band outside bounds supplies filter taps. */
export function landscapeMesh({ data, width, height, rect }: ReturnType<typeof landscapePixels>,
  { x, y, w, d }: LandscapeRect = rect, gridGeometry?: MeshGeometry) {
  const texture = new Texture({ source: new BufferImageSource({
    format: "rgba8unorm", resource: new Uint8Array(data.buffer), width, height, scaleMode: "linear",
  }) });
  const corners = [
    worldToScreen(x, y), worldToScreen(x + w, y),
    worldToScreen(x + w, y + d), worldToScreen(x, y + d),
  ];
  const u = (x - rect.x) / rect.w, v = (y - rect.y) / rect.d;
  const right = u + w / rect.w, bottom = v + d / rect.d;
  const geometry = gridGeometry ?? new MeshGeometry({
    positions: new Float32Array(corners.flatMap(p => [p.x, p.y])),
    uvs: new Float32Array([u, v, right, v, right, bottom, u, bottom]),
    indices: new Uint32Array([0, 1, 2, 0, 2, 3]),
  });
  const mesh = new Mesh({ geometry, texture });
  mesh.once("destroyed", () => {
    // Pixi removes geometry listeners before its final unload. Notify the
    // renderer while it can still unregister the VAO and the managed entry.
    gridGeometry?.unload();
    geometry.destroy(true);
    texture.destroy(true);
  });
  return mesh;
}

export function landscapeGlints(layer: Container) {
  return Array.from({ length: 3 }, () => layer.addChild(new Graphics()));
}

export function landscapeMarks(layer: Container) {
  return { ground: layer.addChild(new Graphics()), glints: landscapeGlints(layer) };
}

export function paintLandscapeMarks(grid: SurfaceGrid, depth: Uint8Array, condition: GroundCondition, season: SeasonId,
  tone: GroundTone, urban: boolean, density: number, at: (x: number, y: number) => ReturnType<typeof landscapeMarks> | undefined,
  elevation?: (x: number, y: number) => number) {
  const { ox, oy, cols, surface } = grid;
  const sun = daylight();
  // Flat details live below lots, roads, tracks and rubble. Thin out large maps.
  for (let i = 0; i < surface.length; i++) {
    const x = ox + i % cols, y = oy + Math.floor(i / cols);
    const r = hash(x, y), s = hash(y, x + 27);
    const id = surface[i]!;
    const margin = !urban && !tone.frozen && (id === ID["wet-edge"] || depth[i] === 1);
    const colony = margin && noise(x * 0.26, y * 0.26) > 0.53;
    if (r > density * (margin ? colony ? 0.88 : 0.055 : 0.28)) continue;
    const target = at(x, y);
    if (!target) continue;
    const { ground, glints } = target;
    const px = x + .28 + s * .44, py = y + .31 + r * .43;
    const p = worldToScreen(px, py, elevation?.(px, py));
    const mark = (dx: number, dy: number, w: number, h: number, color: number, alpha: number) =>
      ground.ellipse(p.x + dx, p.y + dy, w, h).fill({ color, alpha });
    if (depth[i] && tone.frozen) {
      if (s < 0.36) ground.poly([p.x - 6, p.y - 2, p.x, p.y, p.x + 4, p.y - 1,
        p.x + 1, p.y + 1, p.x + 3, p.y + 4, p.x - 1, p.y + 1]).fill({ color: ICE_CRACK, alpha: 0.55 });
    } else if (depth[i]) {
      if (colony && depth[i] === 1 && !tone.arid && !tone.island && s < 0.59 && season !== "winter") {
        mark(0, 1, 5, 2, 0x204e46, 0.58);
        mark(0, 0, 4, 1.8, 0x90b74d, 1);
        mark(5, 2, 2.6, 1.3, 0x608638, 1);
        if (s < 0.1) mark(-1, -1, 1.6, 1.2, 0xffdec9, 1);
      } else {
        if (noise(x * 0.31, y * 0.31) < 0.46) continue;
        const flash = waterLight(x, y);
        const bright = flash > .19;
        const color = sun.warmth > .5 ? 0xffde98 : 0xd1fbff;
        mark(0, 0, 3 + s * 7, .74, bright ? color : 0xc9fafa, .13 + .53 * flash);
        if (bright) {
          const group = glints[Math.floor(s * 3) % 3]!;
          group.ellipse(p.x + 3, p.y + 2, 3 + flash * 10, .95)
            .ellipse(p.x - 4, p.y - 1.7, 1.4 + s * 3, .72)
            .fill({ color: sun.highlight, alpha: Math.min(1, flash * 1.6) });
        }
      }
    } else if (condition !== "snow" && (id === ID["wet-edge"] || id === ID.grass || id === ID.prairie || id === ID.scrub || id === ID["forest-floor"] || id === ID.dirt)) {
      const bank = id === ID["wet-edge"];
      if (!bank && noise(x * 0.24, y * 0.24) < 0.56) continue;
      const stone = (bank && urban) || tone.arid || id === ID.dirt || s < 0.22;
      mark(0, 1, 5, 2, 0x302a18, 0.25);
      for (let j = -1; j <= 1; j++) {
        const h = (bank ? 16 : 5) * (0.6 + hash(x + j, y));
        if (stone) mark(j * 3, j % 2, j ? 1.6 : 3, j ? 1 : 2, j ? 0x716248 : 0xb7aa87, 0.84);
        else {
          ground.poly([p.x - 1, p.y, p.x + j * 4, p.y - h, p.x + 1, p.y]).fill(j ? 0x53612a : 0xa5b748);
          if (bank && colony && j) {
            ground.poly([p.x + j * 3, p.y, p.x + j * 7, p.y - h * 0.7, p.x + j * 5, p.y]).fill(0x819539);
          }
          if (bank && !j && s > 0.48) mark(0, -h, 1.4, 3, 0x704528, 1);
          else if (!bank && s > 0.83 && season !== "winter") mark(j * 4, -h, 1.2, 1, season === "autumn" ? 0xe68a37 : 0xffe3a2, 1);
        }
      }
    }
  }
}
