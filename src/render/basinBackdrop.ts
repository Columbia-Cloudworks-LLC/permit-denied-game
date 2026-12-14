import { CanvasSource, Graphics, Mesh, MeshGeometry, Texture, type Container } from 'pixi.js';
import type { RoadClass } from '../structure/types';
import { widthFor, indexNetwork, type RoadNetwork } from '../world/roads';
import { pavement, roadLines } from './streetSurface';
import { Rng } from '../game/rng';
import { heightAt, type Relief } from '../world/elevation';
import { worldToScreen } from '../world/iso';
import { drawIsoBox, drawWorldPoly, mixHex } from './drawIso';
import { outcrop } from './hillside';
import { shade } from './palette';

// Eight 26-unit blocks. Project first, including the rooflines, then sample
// diamonds from the finished picture. Even the cars and palms are just ink.
function blockAtlas() {
  const canvas = document.createElement('canvas');
  canvas.width = canvas.height = 2048;
  const c = canvas.getContext('2d')!;
  const rng = new Rng(90210);
  const stucco = ['#e9d6b6', '#e6c591', '#d7c4b5', '#d89972', '#dcdad2', '#c4c3af'];
  const trim = ['#327d81', '#a64636', '#ded5be', '#df9953', '#3a555d'];
  type Vertex = [number, number, number?];
  function face(color: string, ...points: Vertex[]) {
    c.fillStyle = color;
    c.beginPath();
    for (const [x, y, z = 0] of points) c.lineTo((x - y) * 19, (x + y) * 9.5 - z * 12);
    c.closePath();
    c.fill();
  }
  const top = (x: number, y: number, w: number, d: number, z: number, color: string) =>
    face(color, [x, y, z], [x + w, y, z], [x + w, y + d, z], [x, y + d, z]);
  function box(x: number, y: number, w: number, d: number, z: number, h: number, wall: string, roof: string) {
    const a = x + w,
      b = y + d,
      r = z + h;
    face(wall, [x, b, z], [a, b, z], [a, b, r], [x, b, r]);
    face('#40394877', [x, b, z], [a, b, z], [a, b, r], [x, b, r]);
    face(wall, [a, y, z], [a, b, z], [a, b, r], [a, y, r]);
    top(x, y, w, d, r, roof);
  }

  function palm(x: number, y: number) {
    const h = rng.range(2.4, 4.7);
    top(x - 1.1, y, 0.9, 0.36, 0, '#3e413277');
    face('#594834', [x - 0.08, y], [x + 0.08, y], [x + 0.04, y, h], [x - 0.04, y, h]);
    for (let i = 0; i < 10; i++) {
      const a = i * 2.4,
        u = Math.cos(a),
        v = Math.sin(a);
      face(
        i % 2 ? '#6f8341' : '#3c5c33',
        [x, y, h],
        [x + u * 0.5 - v * 0.23, y + v * 0.5 + u * 0.23, h + 0.33],
        [x + u, y + v, h - 0.45],
        [x + u * 0.6 + v * 0.18, y + v * 0.6 - u * 0.18, h + 0.12],
      );
    }
  }

  function oak(x: number, y: number) {
    top(x - 1.4, y - 0.52, 2.18, 1.5, 0, '#39382970');
    box(x - 0.14, y - 0.14, 0.28, 0.28, 0, 1.7, '#5e4933', '#635b43');
    for (let i = 0; i < 8; i++) {
      const dx = rng.range(-0.94, 0.94),
        dy = rng.range(-0.91, 0.91);
      c.fillStyle = i < 4 ? '#40543a' : rng.pick(['#687d3a', '#789353', '#526d40']);
      c.beginPath();
      c.arc((x - y + dx - dy) * 19, (x + y + dx + dy) * 9.5 - 31 - i * 2, 17, 0, 2 * Math.PI);
      c.fill();
    }
  }

  function building(x: number, y: number, w: number, d: number, floors: number, tile = false) {
    const h = 2.18 * floors,
      cap = rng.pick(trim);
    const roof = rng.pick(['#87847a', '#bdb5a4', '#6b6a68', '#9e978d']);
    top(x - 1.1, y + 0.38, w + 1.24, d + 0.61, 0, '#2b263267');
    box(x, y, w, d, 0, h, rng.pick(stucco), roof);
    for (let f = 0; f < floors; f++) {
      const low = f * 2.18 + 0.45,
        high = low + 1.2;
      for (let i = 0.33; i < w - 1; i += 1.44) {
        face(
          '#374956',
          [x + i, y + d, low],
          [x + i + 0.93, y + d, low],
          [x + i + 0.93, y + d, high],
          [x + i, y + d, high],
        );
        face(
          '#698087',
          [x + i, y + d, low],
          [x + i + 0.86, y + d, low],
          [x + i + 0.86, y + d, high - 0.27],
          [x + i, y + d, high - 0.27],
        );
      }
      for (let j = 0.4; j < d - 1; j += 1.45)
        face(
          '#566469',
          [x + w, y + j, low],
          [x + w, y + j + 0.82, low],
          [x + w, y + j + 0.82, high],
          [x + w, y + j, high],
        );
    }
    if (tile) {
      const u = x + w,
        v = y + d;
      const ridge = h + 1.39;
      face(
        '#914b34',
        [x - 0.17, v + 0.17, h],
        [u + 0.17, v + 0.17, h],
        [u - 1.7, y + d / 2, ridge],
        [x + 1.7, y + d / 2, ridge],
      );
      face('#c37749', [u + 0.17, v + 0.17, h], [u + 0.17, y - 0.17, h], [u - 1.7, y + d / 2, ridge]);
      for (let a = 0.12; a < 1; a += 0.11) {
        const row = (t: number): Vertex => [x - 0.17 + 1.87 * t, v + 0.17 - (d / 2 + 0.17) * t, h + 1.39 * t];
        const end = (t: number): Vertex => [u + 0.17 - 1.87 * t, v + 0.17 - (d / 2 + 0.17) * t, h + 1.39 * t];
        face('#67393288', row(a), end(a), end(a + 0.025), row(a + 0.025));
      }
      box(x + 1.3, y + d - 0.9, 0.57, 0.6, h + 0.31, 1.32, '#f2dbb1', '#6e4431');
      return;
    }
    box(x - 0.06, y - 0.06, w + 0.12, d + 0.12, h, 0.19, cap, '#efe2cb');
    top(x + 0.13, y + 0.13, w - 0.26, d - 0.26, h + 0.21, roof);
    for (let i = 0; i < w / 4; i++) {
      const u = x + 0.5 + i * 2.6,
        v = y + d * 0.4;
      top(u - 0.42, v + 0.2, 1.6, 1, h + 0.22, '#514d48');
      box(u, v, 1.24, 0.94, h + 0.22, 0.53, '#89857c', '#e0d6c0');
      top(u + 0.17, v + 0.17, 0.63, 0.6, h + 0.76, '#635f58');
    }
    if (rng.chance(0.53)) top(x, y + d, w, 0.77, 1.91, cap);
  }
  for (let n = 0; n < 8; n++) {
    c.setTransform(1, 0, 0, 1, (n % 2) * 1024 + 512, Math.floor(n / 2) * 512 + 9);
    c.fillStyle = '#' + pavement.asphalt.toString(16);
    c.fillRect(-512, -9, 1024, 512);
    top(2.15, 2.15, 21.7, 21.7, 0, '#c6bca9');
    top(2.82, 2.82, 20.36, 20.36, 0, n % 2 ? '#718052' : '#8c8b76');
    for (let i = 3; i < 23; i += 3) {
      for (const a of [0, 25.93]) {
        top(i, a, 1.65, 0.065, 0, '#d9b271');
        top(a, i, 0.065, 1.65, 0, '#d9b271');
      }
    }
    const wide = n % 3 === 0;
    top(2.9, 12.2, 20.2, 4.8, 0, '#76726a');
    for (let i = 3; i < 23; i += 1.6) {
      top(i, 12.25, 0.079, 2.63, 0, '#ddd3b8');
      if (rng.chance(0.43)) {
        const paint = rng.pick(['#d3e0dc', '#773e37', '#435563', '#d4b892']);
        box(i + 0.2, 12.5, 1.1, 2.25, 0, 0.47, paint, paint);
        box(i + 0.27, 13.06, 0.96, 1.15, 0.47, 0.37, '#384855', paint);
      }
    }
    building(4, 4, wide ? 17 : 7.6, 7, rng.int(1, 2), n === 1 || n === 7);
    if (!wide) building(13.9, 3.5, 8.2, 7.6, rng.int(1, 3), n === 5 || n === 7);
    if (n === 2 || n === 6) building(4, 16.6, 17.6, 5.9, n === 2 ? 3 : 1);
    else {
      building(3.8, 17.5, n === 5 ? 6 : 8, 5, rng.int(1, 2), n % 2 === 1);
      if (n === 5) {
        top(13, 17.2, 7.8, 4.8, 0, '#d9cfb9');
        top(13.42, 17.62, 6.96, 3.96, 0, '#4d989a');
        top(13.81, 18, 6.38, 3.43, 0, '#65b9c5');
        oak(11.2, 20);
      } else building(13.6, 17.3, 8.7, 5.3, rng.int(1, 2), n === 1);
      oak(12.7, 22.7);
    }
    for (const i of [4, 11, 20]) if (rng.chance(0.66)) oak(i, 16.1);
    for (const i of [4, 9, 14, 18, 22]) {
      palm(23.12, i);
      if (n % 2 && i === 18) oak(i, 23.2);
      else if (rng.chance(0.65)) palm(i, 23.3);
    }
  }
  return new Texture({
    source: new CanvasSource({ resource: canvas, scaleMode: 'linear', autoGenerateMipmaps: true }),
  });
}

function extend(stops: number[]) {
  const last = stops.at(-1)!;
  for (let i = 1; i <= 24; i++) {
    stops.unshift(-27 * i);
    stops.push(last + 27 * i);
  }
  return stops;
}

// A single immutable mesh. The outer street centrelines use the surveyed
// gateway coordinates, including the narrower blocks along the river.
function blocks(layer: Container, field: Relief, width: number, depth: number) {
  const xs = extend([0, 16, 44, 77, 106, 136, 159, 173, 185, 214, width]);
  const ys = extend([0, 30, 60, 88, 115, 140, 168, 198, depth]);
  const positions: number[] = [],
    uvs: number[] = [],
    indices: number[] = [];
  const rng = new Rng(405);
  for (let i = 1; i < xs.length; i++)
    for (let j = 1; j < ys.length; j++) {
      const x = xs[i - 1],
        y = ys[j - 1],
        a = xs[i],
        b = ys[j];
      if ((x >= 0 && a <= width && y >= 0 && b <= depth) || x === 159 || a <= -108) continue;
      const k = positions.length / 2,
        tile = rng.int(0, 7);
      for (const [u, v] of [
        [x, y],
        [a, y],
        [a, b],
        [x, b],
      ]) {
        const p = worldToScreen(u, v, heightAt(field, u, v));
        positions.push(p.x, p.y);
      }
      for (const [u, v] of [
        [512, 9],
        [1006, 256],
        [512, 503],
        [18, 256],
      ])
        uvs.push(((tile % 2) * 1024 + u) / 2048, (Math.floor(tile / 2) * 512 + v) / 2048);
      indices.push(k, k + 1, k + 2, k, k + 2, k + 3);
    }
  const geometry = new MeshGeometry({
    positions: Float32Array.from(positions),
    uvs: Float32Array.from(uvs),
    indices: Uint32Array.from(indices),
  });
  const texture = blockAtlas();
  const mesh = layer.addChild(new Mesh({ geometry, texture }));
  mesh.once('destroyed', () => {
    geometry.unload();
    geometry.destroy(true);
    texture.destroy(true);
  });
}

// Folded ridges rise out of the survey to the north. More distant faces
// lose contrast in the haze. Nothing here is added to the elevation field.
function foothills(g: Graphics, f: Relief) {
  const ridge = (x: number, row: number) => {
    const y = -row * 12;
    const lift = Math.min(1, row / 3);
    const seam = x * 0.081 + row * 0.42;
    const z =
      heightAt(f, x, 0) +
      lift *
        (11 +
          7 * Math.sin(seam) +
          5 * Math.cos(x * 0.27 - row * 0.5) +
          3 * Math.sin(x * 0.6 + row) +
          8 * Math.cos(row * 0.92 + x * 0.05) +
          row * 1.3);
    return { x, y, z };
  };
  const rng = new Rng(101);
  for (let j = 17; j > 0; j--)
    for (let x = -108; x < 159; x += 3) {
      const a = ridge(x, j),
        b = ridge(x + 3, j),
        c = ridge(x + 3, j - 1),
        d = ridge(x, j - 1);
      const base = mixHex(0xba8443, 0x8d99ac, Math.min(1, j / 10));
      const tint = (slope: number) => shade(base, 1 + Math.max(-0.36, Math.min(0.28, slope * 0.048)) / (1 + j * 0.1));
      drawWorldPoly(g, [a, b, d], tint(a.z - b.z), 1);
      drawWorldPoly(g, [b, c, d], tint(d.z - c.z), 1);
      // Chaparral clustered along the nearer gullies. Sample the very same
      // triangles as the slopes, keeping the rocks rooted on both sides.
      if (j > 7) continue;
      for (let n = 0; n < 10 - j; n++) {
        const u = rng.next(),
          v = rng.next();
        const z =
          u + v < 1 ? a.z + u * (b.z - a.z) + v * (d.z - a.z) : c.z + (1 - u) * (d.z - c.z) + (1 - v) * (b.z - c.z);
        const p = worldToScreen(x + 3 * u, a.y + 12 * v, z);
        if (j < 4 && rng.chance(0.19)) {
          outcrop(g, rng, p.x, p.y, rng.range(-0.4, 0.4), rng.range(0.42, 1), 0xac744b, 1);
          continue;
        }
        const r = rng.range(3, 13);
        const color = rng.pick([0x425638, 0x83944c, 0x6c743d, 0x6c573a, 0xc18a52]);
        const { x: u0, y: v0 } = p;
        g.poly([
          u0 - r,
          v0,
          u0 - r * 0.6,
          v0 - r * 0.68,
          u0 + r * 0.2,
          v0 - r,
          u0 + r,
          v0 - r * 0.42,
          u0 + r * 0.71,
          v0 + r * 0.13,
          u0 - r * 0.6,
          v0 + r * 0.23,
        ]).fill({ color: shade(color, 0.72), alpha: 0.97 - j * 0.105 });
        g.poly([
          u0 - r * 0.92,
          v0 - r * 0.32,
          u0 - r * 0.3,
          v0 - r * 0.86,
          u0 + r * 0.3,
          v0 - r,
          u0 + r * 0.84,
          v0 - r * 0.43,
          u0 + r * 0.2,
          v0 - r * 0.2,
        ]).fill({ color: shade(color, 1.35), alpha: 0.97 - j * 0.105 });
      }
    }
  // Carry the canyon exit through several bends before it disappears
  // behind the hazy ridge. No corresponding road or vehicle entities.
  const track = (t: number, offset: number) => {
    const x = 77 + Math.sin(t * 0.096) * Math.min(14, 0.745 + t * 0.35);
    const z = heightAt(f, 77 + offset, 0) + t * 0.13 + 2 * Math.sin(t * 0.1);
    return { x: x + offset, y: -t, z };
  };
  const h = widthFor('rural') / 2;
  for (let t = 0; t < 112; t += 4) {
    const stripe = (a: number, b: number, color: number, alpha = 1) =>
      drawWorldPoly(
        g,
        [
          ...Array.from({ length: 5 }, (_, i) => track(t + i, a)),
          ...Array.from({ length: 5 }, (_, i) => track(t + 4 - i, b)),
        ],
        mixHex(color, 0x8d99ac, Math.pow(t / 112, 1.7)),
        alpha,
      );
    stripe(-h - 0.35, h + 0.35, 0x998568);
    stripe(-h, h, pavement.asphalt);
    for (const s of [-1, 1]) {
      stripe(h * s, (h + 0.08) * s, pavement.gutter);
      stripe((h - 0.25) * s, (h - 0.16) * s, pavement.white, 0.9);
      stripe(0.055 * s, 0.123 * s, pavement.yellow, 0.94);
      stripe(s * h * 0.27, s * h * 0.4, pavement.track, 0.11);
      stripe(s * h * 0.69, s * h * 0.81, pavement.track, 0.1);
    }
  }
}

function shoreline(g: Graphics) {
  const rng = new Rng(310);
  const coast = (y: number, offset: number) => ({ x: -60 - 12 * Math.cos(y * 0.026 - 2) + offset, y, z: 0 });
  for (let y = -648; y < 870; y += 6) {
    const surf = rng.range(-0.58, 0.58);
    // Offshore water, shallow water, breakers, beach and the coastal road.
    for (const [a, b, color] of [
      [-730, -25, 0x32627c],
      [-25, -12, 0x397b92],
      [-12, -6, 0x519cab],
      [-6, -2, 0x77b7b4],
      [-2, 0, 0xa8d2c4],
      [0, 1, 0xe7ecd7],
      [1, 4, 0xe4cb98],
      [4, 15, 0xf0d9aa],
      [15, 17, 0xb3ad94],
      [17, 21, pavement.asphalt],
      [21, 22.5, 0xb5ad91],
    ]) {
      drawWorldPoly(g, [coast(y, a), coast(y, b), coast(y + 6, b), coast(y + 6, a)], color);
    }
    for (let i = 0; i < 5; i++) {
      const a = i === 0 ? -3 + surf : rng.range(-85, -3),
        t = y + rng.next() * 4;
      drawWorldPoly(
        g,
        [coast(t, a), coast(t, a + 0.18), coast(t + 2.2, a + 0.18), coast(t + 2.9, a)],
        0xfff8e2,
        i === 0 ? 0.81 : 0.41,
      );
    }
    drawWorldPoly(g, [coast(y, 19), coast(y, 19.1), coast(y + 3, 19.1), coast(y + 3, 19)], 0xffd377);
  }
  for (let y = 12; y < 324; y += 6) {
    if (Math.abs(y - 154) < 4) continue;
    const { x } = coast(y, 14),
      h = rng.range(4, 7);
    const root = worldToScreen(x, y, 0);
    g.ellipse(root.x - 15, root.y, 19, 5).fill({ color: 0x452822, alpha: 0.35 });
    drawIsoBox(g, x, y, 0.16, 0.16, 0, h, 0x80613a, 0x624936, 0xad8157);
    for (let i = 0; i < 9; i++) {
      const a = i * 2.4;
      const leaf = (r: number, side: number, z: number) => ({
        x: x + r * Math.cos(a) - side * Math.sin(a),
        y: y + r * Math.sin(a) + side * Math.cos(a),
        z: z + h,
      });
      drawWorldPoly(
        g,
        [leaf(0, 0, 0), leaf(0.71, -0.3, 0.52), leaf(1.44, 0, -0.53), leaf(0.72, 0.25, 0.27)],
        i % 2 ? 0x768a40 : 0x3f612f,
      );
    }
    if (y % 30 === 0) {
      drawIsoBox(g, x - 7, y, 1.65, 1.65, 0, 1.3, 0xeae3ca, 0x496c80, 0x71a4bf);
      drawIsoBox(g, x - 7.19, y - 0.17, 2, 2, 1.3, 0.22, 0xffe7bd, 0xcd6341, 0xdf8541);
    }
  }
  const { x, y } = coast(154, 0);
  for (let j = 0; j < 2; j++)
    for (let i = -34; i < 12; i += 2.3)
      drawIsoBox(g, x + i, y + j * 3, 0.38, 0.42, 0, 1.62, 0x755239, 0x503e34, 0x664d43);
  drawIsoBox(g, x - 35, y, 52, 3.45, 1.57, 0.46, 0xc59d6a, 0x5c4738, 0xaa7b48);
  drawIsoBox(g, x - 39, y - 3, 12, 10, 1.6, 0.48, 0xd2ad79, 0x785445, 0x9e7555);
  drawIsoBox(g, x - 31, y - 2, 3, 3, 2.1, 2.41, 0xc45742, 0xeacc9c, 0xeee7d7);
  const p = worldToScreen(x - 35, y + 3, 8.3);
  for (let i = 0; i < 12; i++) {
    const a = (i * Math.PI) / 6,
      u = p.x + Math.sin(a) * 83,
      v = p.y + Math.cos(a) * 80;
    g.moveTo(p.x, p.y).lineTo(u, v).stroke({ width: 2, color: 0xe7d9b7 });
    g.roundRect(u - 10, v - 3, 20, 13, 4).fill(i % 2 ? 0xc74835 : 0xffcb65);
  }
  g.ellipse(p.x, p.y, 83, 80).stroke({ width: 4, color: 0xfdeed2 });
  for (const s of [-1, 1])
    g.moveTo(p.x, p.y)
      .lineTo(p.x + s * 32, p.y + 87)
      .stroke({ width: 6, color: 0x773e36 });
  g.circle(p.x, p.y, 14).fill(0xb74235);
}

function skyline(g: Graphics, field: Relief, x: number, y: number) {
  const rng = new Rng(101);
  for (let i = 0; i < 10; i++) {
    const u = x + [0, 10, 20, 29, 41][i % 5],
      v = y + Math.floor(i / 5) * 14;
    const h = i === 1 || i === 3 ? 33 : rng.range(9, 24);
    const base = heightAt(field, u, v);
    drawIsoBox(g, u, v, 7, 7, base, h, 0xc2c1b7, 0x42546b, 0x738c9d, 1);
    const trim = i % 3 ? 0xc1c3bf : 0xaa967f;
    for (let z = 2; z < h; z += 2.4) drawIsoBox(g, u, v, 7, 7, base + z, 0.37, trim, shade(trim, 0.69), trim, 1, false);
    drawIsoBox(g, u + 1, v + 1, 4, 4, base + h, 1.35, 0xd5cdc0, 0x687585, 0x91a2a4, 1);
  }
}

// The first block outside the survey inherits the actual road section.
// Ease into the narrower atlas streets only after the visible seam. The
// backdrop remains a static drawing with no simulated gates or lane graph.
function continuations(g: Graphics, f: Relief, w: number, d: number, network: RoadNetwork) {
  const { asphalt, curb, gutter, white } = pavement;
  const street = (side: 'west' | 'east' | 'north' | 'south', at: number, kind: RoadClass, h: number) => {
    const vertical = side === 'south' || side === 'north',
      negative = side === 'west' || side === 'north';
    const sign = negative ? -1 : 1;
    const origin = negative ? 0 : vertical ? d : w;
    const highway = kind === 'highway';
    const length = highway && side !== 'west' ? 108 : 27;
    const point = (t: number, v: number) => {
      const fraction = Math.min(1, Math.max(0, (t - 5) / (length - 6)));
      const scale = 1 + (2.15 / h - 1) * fraction * fraction * (3 - 2 * fraction);
      const u = origin + sign * t;
      const x = vertical ? at + v * scale : u,
        y = vertical ? u : at + v * scale;
      return { x, y, z: heightAt(f, x, y) };
    };
    const stripe = (a: number, b: number, color: number, from: number, to: number, alpha = 1) => {
      for (let t = from; t < to - 0.001; t += 3) {
        const end = Math.min(to, t + 3);
        drawWorldPoly(g, [point(t, a), point(t, b), point(end, b), point(end, a)], color, alpha);
      }
    };
    stripe(-h, h, asphalt, 0, length);
    for (let i = 0; i < length; i += 27) {
      const lo = i ? i + 2.5 : 0,
        hi = i + 24.5;
      for (const s of [-1, 1]) {
        stripe(h * s, (h + 0.35) * s, curb, lo, hi);
        stripe(h * s, (h + 0.08) * s, gutter, lo, hi);
        if (highway) stripe(s * (h - 0.25), s * (h - 0.16), white, lo, hi, 0.9);
      }
      roadLines(kind, h, lo, hi, origin, sign, (a, b, v0, v1, c, alpha) =>
        stripe(vertical ? -v0 : v0, vertical ? -v1 : v1, c, a, b, alpha),
      );
    }
  };
  const idx = indexNetwork(network);
  for (const n of network.nodes) {
    if (!n.gateway) continue;
    const s = n.segmentIds.map((id) => idx.segmentById.get(id)!).find((s) => !s.layer && s.roadClass !== 'driveway');
    if (!s || s.roadClass === 'rural') continue;
    const side = n.x === 0 ? 'west' : n.x === w ? 'east' : n.y === 0 ? 'north' : 'south';
    street(side, side === 'north' || side === 'south' ? n.x : n.y, s.roadClass, s.width / 2);
  }
  for (const dir of [-1, 1])
    for (let t = 27; t < 440; t += 27) {
      const y = (dir < 0 ? 0 : d) + dir * t;
      drawIsoBox(g, 158.9, y - 2.15, 14.2, 4.3, 0, 0.71, pavement.asphalt, 0xa6a395, 0x666962);
      for (let x = 159; x < 172; x += 3) drawIsoBox(g, x, y, 1.5, 0.08, 0.72, 0.01, 0xedc268, 0, 0);
    }
}

export function basinBackdrop(layer: Container, f: Relief, network: RoadNetwork) {
  const w = f.cols - 1,
    d = f.rows - 1;
  const base = layer.addChild(new Graphics());
  base.rect(-100000, -100000, 200000, 200000).fill(0x736f68);
  if (typeof document !== 'undefined') blocks(layer, f, w, d);
  const g = layer.addChild(new Graphics());
  for (const [start, end] of [
    [-648, 0],
    [d, d + 648],
  ]) {
    for (const [x, width, color] of [
      [159, 14, 0xb6ab97],
      [161, 10, 0x817f77],
      [163, 6, 0x517e78],
      [165, 2, 0x669893],
    ])
      drawWorldPoly(
        g,
        [
          { x, y: start, z: 0 },
          { x: x + width, y: start, z: 0 },
          { x: x + width, y: end, z: 0 },
          { x, y: end, z: 0 },
        ],
        color,
        1,
      );
  }
  continuations(g, f, w, d, network);
  shoreline(g);
  foothills(g, f);
  skyline(g, f, -51, 61);
  skyline(g, f, 252, 15);
}
