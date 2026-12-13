import { Container, Graphics, MeshGeometry } from "pixi.js";
import { clamp } from "../game/math";
import { Grade, heightAt, type Relief } from "../world/elevation";
import { screenAabbVisible, worldBoundsToScreen, worldToScreen } from "../world/iso";
import { SURFACE_ID } from "../world/terrain";
import { landscapeMarks, landscapeMesh, landscapePixels, noise, paintLandscapeMarks, type LandscapeRect } from "./landscape";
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
function texturePatch(f: Relief, tile: LandscapeRect, frame: RenderFrame, base: Base) {
  const { surface, condition } = frame, scale = base.width / surface.cols;
  const width = tile.w * scale + 2, height = tile.d * scale + 2;
  const data = new Uint8ClampedArray(width * height * 4);
  const left = (tile.x - f.ox) * scale - 1, top = (tile.y - f.oy) * scale - 1;
  const rect = { x: tile.x - 1 / scale, y: tile.y - 1 / scale, w: width / scale, d: height / scale };
  const sun = daylight(), snow = condition === "snow";
  const coast = frame.town.biome.id === "subtropical-coast" && !f.dry && !snow;
  const strand = new Float32Array(surface.cols);
  if (coast) {
    for (let i = 0; i < surface.cols; i++) {
      let row = 0;
      while (row < surface.rows && surface.surface[row * surface.cols + i] !== SURFACE_ID.water) row++;
      strand[i] = row;
    }
  }
  const ca = Math.cos(sun.elevation), sa = Math.sin(sun.elevation);
  for (let j = 0, k = 0; j < height; j++) for (let i = 0; i < width; i++, k += 4) {
    const u = clamp(left + i, 0, base.width - 1), v = clamp(top + j, 0, base.height - 1);
    const x = (u + .5) / scale + f.ox, y = (v + .5) / scale + f.oy;
    const at = 4 * (v * base.width + u);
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
        const rock = clamp(m * .93 + cut * .22 + n * .63 - .56, 0, 1);
        if (f.dry) {
          const grass = clamp((noise(x * .25, y * .27 + z * .21) + n * .7 - .73) * 3, 0, 1);
          const grit = 44 * (n - .48) + (r - 133) * .35;
          r = 201 + grit - 85 * grass;
          g = 159 + grit - 50 * grass;
          b = 95 + grit - 44 * grass;
        }
        if (rock > 0) {
          const seam = Math.sin(z * 1.9 + y * .71 + x * .42 + n * 5 + noise(x * .24, y * .29) * 2.5);
          const value = (n - .5) * 94 + seam * 6 - (seam < -.92 && n < .5 ? 16 : 0);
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
    const corner = (i: number, base: boolean) => {
      const a = x + (east ? w : i), b = y + (east ? i : d);
      const p = worldToScreen(a, b, base ? -.05 : heightAt(f, a, b));
      return [p.x, p.y];
    };
    for (let i = 0; i < (east ? d : w); i++) {
      g.poly([...corner(i, false), ...corner(i + 1, false), ...corner(i + 1, true), ...corner(i, true)])
        .fill(east ? 0x775d42 : 0x564637);
    }
  }
}

export function paintRelief(layer: Container, frame: RenderFrame, f: Relief) {
  const { surface, town, condition, tone } = frame;
  const base = landscapePixels(surface, condition, town.look, tone, town.ground);
  const make = (tile: Relief["tiles"][number]) => {
    const group = new Container();
    const pixels = texturePatch(f, tile, frame, base);
    rim(group.addChild(new Graphics()), f, tile);
    group.addChild(landscapeMesh(pixels, tile, terrainGeometry(f, tile, pixels.rect)));
    const details = group.addChild(new Graphics());
    hillsideDetail(details, f, tile, town);
    details.context.batchMode = "no-batch";
    const bounds = worldBoundsToScreen(tile.x - 2, tile.y - 2, tile.w + 4, tile.d + 4,
      Math.min(0, tile.low), tile.high + 3);
    return { group, bounds, bytes: pixels.data.byteLength, revision: tile.revision };
  };
  const first = layer.children.length;
  const tiles = f.tiles.map(make);
  for (const t of tiles) layer.addChild(t.group);
  const marks = landscapeMarks(layer);
  const paintMarks = () => paintLandscapeMarks(surface, base.depth, condition, town.look, tone, false, 1,
    () => marks, (x, y) => heightAt(f, x, y));
  paintMarks();
  let revision = f.revision;
  return {
    glints: marks.glints,
    bytes: tiles.reduce((sum, t) => sum + t.bytes, 0),
    cull(cam: { viewW: number; viewH: number; camX: number; camY: number; zoom: number }) {
      for (const t of tiles) t.group.visible = screenAabbVisible(t.bounds, cam.viewW, cam.viewH, cam.camX, cam.camY, cam.zoom);
    },
    update() {
      let bytes = 0, chunks = 0;
      if (revision !== f.revision) {
        for (const [i, t] of tiles.entries()) {
          if (t.revision === f.tiles[i].revision) continue;
          t.group.destroy({ children: true, context: true });
          const next = tiles[i] = make(f.tiles[i]);
          layer.addChildAt(next.group, first + i);
          bytes += next.bytes;
          chunks++;
        }
        marks.ground.clear();
        for (const g of marks.glints) g.clear();
        paintMarks();
        revision = f.revision;
      }
      return { bytes, chunks };
    },
  };
}
