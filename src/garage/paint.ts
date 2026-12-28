import type { Graphics } from 'pixi.js';
import { vehicleDefinition } from '../vehicle/definitions';
import { detachedRoot, partPose } from '../vehicle/runtime';
import type { VehicleState, VehicleDefinition } from '../vehicle/types';
import { type PartSkin, partFaces } from '../render/modularVehicle';
import { vehiclePanel } from '../render/solidFace';
import { orderVehicleFaces, type Vertex, type VehicleFace } from '../render/vehiclePainter';
import { worldToScreen } from '../world/iso';
import { panelFaces } from './bodywork';
import { atlas, size } from './livery';
import type { Panel } from './design';
import { shade } from '../render/palette';

export function position(v: VehicleState, d: VehicleDefinition, i: number) {
  const q = partPose(v, i),
    p = d.parts[i];
  if (v.custom?.exploded) {
    const x = p.x * 0.65,
      y = p.y * 1.48,
      c = Math.cos(v.heading),
      s = Math.sin(v.heading);
    q.x += x * c - y * s;
    q.y += x * s + y * c;
    q.z += p.z * 1.1;
  }
  return q;
}
const screen = (p: Vertex) => worldToScreen(p.x, p.y, p.z);
const hex = (color: string) => parseInt(color.slice(1), 16);
export function panelOf(id: string): Panel | undefined {
  if (id === 'roof' || id === 'hood') return id;
  if (id === 'rear-deck' || id === 'cargo' || id === 'bed-floor') return 'rear';
  if (id === 'door-left' || id === 'side--1') return 'left';
  if (id === 'door-right' || id === 'side-1') return 'right';
}

// Accessories are geometry in their own right. Never redraw the host body here.
export function drawMount(s: PartSkin, i: number, v: VehicleState) {
  const { q, p } = s;
  const a = s.d.garage!,
    g = a.design,
    m = a.mounts[i]!;
  const metal = hex(g.panels.trim?.color ?? '#b7bfc1'),
    dark = 0x182632;
  let color = hex(g.panels[p.id]?.color ?? m.color);
  const light = /led|rotators|beacon|rally/.test(m.part);
  const phase = v.custom!.flash;
  const on = light && m.flash !== 'off' && (m.flash !== 'strobe' || phase % 3 !== 0);
  if (light) color = on ? 0xfde39a : 0x6b747c;
  if (m.part === 'chrome-bumper') color = 0xb4cdd6;
  if (m.part === 'spare') color = 0x1e2529;
  const L = q.length * 0.5,
    W = q.width * 0.5;
  const at = (x: number, y: number, h: number) => s.skin(x * L, y * W, h);
  const face = (points: Vertex[], tint: number) => s.poly(points, tint);
  const outline = [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ];
  const top = outline.map(([x, y]) => at(x, y, 1));
  face(top, shade(color, 1.12));
  outline.forEach(([x, y], j) => {
    const next = (j + 1) % 4,
      [X, Y] = outline[next];
    face([at(x, y, 0), at(X, Y, 0), top[next], top[j]], shade(color, y === Y ? 0.86 : 0.69));
  });
  const band = (x: number, y: number, u: number, b: number, z: number, tint: number) =>
    face([at(x, y, z), at(u, y, z), at(u, b, z), at(x, b, z)], tint);
  if (m.part === 'barrel' || m.part === 'spare' || m.part === 'single-beacon') {
    const cap = (r: number, z: number, c: number) =>
      face(
        Array.from({ length: 16 }, (_, n) =>
          at(Math.cos((Math.PI * n) / 8) * r, Math.sin((Math.PI * n) / 8) * r, z),
        ),
        c,
      );
    cap(0.97, 1.02, metal);
    cap(0.83, 1.04, color);
    cap(0.36, 1.07, m.part === 'barrel' ? dark : metal);
  } else if (m.part === 'crate') {
    for (const k of [-1, 1]) {
      const points = [
        at(-0.91, k * 0.74, 1.02),
        at(0.82, -k * 0.95, 1.02),
        at(0.94, -k * 0.74, 1.02),
        at(-0.82, k * 0.95, 1.02),
      ];
      face(k > 0 ? points : points.reverse(), shade(color, 0.6));
    }
  } else if (light) {
    for (const side of [-1, 1]) {
      const bright = on && (m.flash === 'steady' || (phase % 2 === 0) === side < 0);
      band(
        -0.93,
        side < 0 ? -0.98 : 0.03,
        0.93,
        side < 0 ? -0.03 : 0.98,
        1.01,
        side < 0 ? (bright ? 0xff4938 : 0x8b1426) : bright ? 0x5cddff : 0x1259b5,
      );
    }
  } else {
    for (let k = -0.78; k < 0.95; k += 0.4)
      band(-0.94, k, 0.94, k + 0.08, 1.012, /barrel|rack|bars|cage/.test(m.part) ? metal : dark);
  }
}

export function paintGarage(
  graphics: Graphics,
  v: VehicleState,
  root?: number | readonly (number | undefined)[],
) {
  const d = vehicleDefinition(v.definitionId),
    a = d.garage!,
    g = a.design;
  const decorated =
    g.layers.length ||
    Object.keys(g.panels).some((k) => k !== 'glass' && k !== 'body' && !k.startsWith('ink-'));
  const textures = decorated ? atlas(graphics, g) : undefined;
  const roots = Array.isArray(root) ? root : [root],
    faces: VehicleFace[] = [];
  for (let i = 0; i < d.parts.length; i++) {
    if (!roots.includes(detachedRoot(v, i))) continue;
    const p = d.parts[i],
      wheel = p.role === 'wheel';
    const stock = partFaces(v, i, false, position(v, d, i));
    for (const f of stock) {
      if (wheel && (g.panels.rims || a.mounts[i]?.part === 'alloy') && (f.color & 255) > 95)
        f.color = hex(g.panels.rims?.color ?? '#e8ebe5');
      if (p.role === 'glass' && g.panels.glass.color !== '#34586b') f.color = hex(g.panels.glass.color);
      if (decorated && !p.id.startsWith('mount-') && !wheel && p.role !== 'glass' && p.role !== 'track')
        faces.push(...panelFaces(f, a.model, g));
      else faces.push(f);
    }
  }
  for (const f of orderVehicleFaces(faces)) {
    const xy: number[] = [];
    for (const p of f.points) {
      const t = screen(p);
      xy.push(t.x, t.y);
    }
    if (!f.surface || !textures || !g.panels[f.surface.panel]) vehiclePanel(graphics, xy, f.color);
    if (f.surface && textures) {
      const [, , w, h] = size[f.surface.panel],
        m = f.surface.matrix.clone();
      m.a /= w;
      m.b /= w;
      m.c /= h;
      m.d /= h;
      f.surface = { panel: f.surface.panel, matrix: m };
      graphics
        .poly(xy)
        .fill({ texture: textures[f.surface.panel], matrix: f.surface.matrix, textureSpace: 'global' });
    }
  }
}
