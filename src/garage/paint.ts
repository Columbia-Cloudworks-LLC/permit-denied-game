import { Matrix, type Graphics } from 'pixi.js';
import { vehicleDefinition } from '../vehicle/definitions';
import { detachedRoot, partPose } from '../vehicle/runtime';
import type { VehicleState, VehicleDefinition } from '../vehicle/types';
import { PartSkin, partFaces } from '../render/modularVehicle';
import { vehiclePanel } from '../render/solidFace';
import { orderVehicleFaces, type Vertex, type VehicleFace } from '../render/vehiclePainter';
import { worldToScreen } from '../world/iso';
import { atlas, size } from './livery';
import { edges, type Panel } from './design';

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
function shade(n: number, k: number) {
  const factor = (c: number) => Math.min(255, Math.round(c * k));
  return (factor(n >> 16) << 16) | (factor((n >> 8) & 255) << 8) | factor(n & 255);
}
// The same local axes feed both brush hit tests and the UVs of every clipped
// piece of a panel. A missing door therefore takes its lettering with it.
export function projection(s: PartSkin, p: Panel) {
  const q = s.q,
    L = q.length * 0.5,
    W = q.width * 0.5;
  const side = p === 'right' ? 1 : p === 'left' ? -1 : 0;
  const at = (u: number, v: number) =>
    screen(
      s.transform(
        side ? s.skin((u * 2 - 1) * L * side, W * side, 1 - v) : s.skin((1 - v * 2) * L, (u * 2 - 1) * W, 1),
      ),
    );
  const a = at(0, 0),
    b = at(1, 0),
    c = at(0, 1);
  return new Matrix(b.x - a.x, b.y - a.y, c.x - a.x, c.y - a.y, a.x, a.y);
}
export function panelOf(id: string): Panel | undefined {
  if (id === 'roof' || id === 'hood') return id;
  if (id === 'rear-deck' || id === 'cargo' || id === 'bed-floor') return 'rear';
  if (id === 'door-left' || id === 'side--1') return 'left';
  if (id === 'door-right' || id === 'side-1') return 'right';
}
function coachwork(s: PartSkin, i: number, v: VehicleState) {
  const { q, p, d } = s,
    a = d.garage!,
    g = a.design,
    m = a.mounts[i],
    id = p.id;
  const panel = panelOf(id),
    paint = g.panels[id] ?? (panel && g.panels[panel]) ?? g.panels.body;
  const metal = hex(g.panels.trim?.color ?? '#b7bfc1'),
    dark = 0x182632;
  const glass = g.panels.glass;
  let color = m
    ? hex(m.color)
    : p.role === 'glass'
      ? hex(glass.color)
      : id.startsWith('bumper')
        ? metal
        : hex(paint.color);
  const light = m && /led|rotators|beacon|rally/.test(m.part);
  const phase = v.custom!.flash;
  const on = light && m.flash !== 'off' && (m.flash !== 'strobe' || phase % 3 !== 0);
  if (g.panels[id]) color = hex(g.panels[id].color);
  if (light) color = on ? 0xfde39a : 0x6b747c;
  if (m?.part === 'chrome-bumper') color = 0xb4cdd6;
  if (m?.part === 'spare') color = 0x1e2529;
  const L = q.length * 0.5,
    W = q.width * 0.5;
  const at = (x: number, y: number, h: number) => s.skin(x * L, y * W, h);
  const face = (points: Vertex[], tint: number, skin?: Panel) => {
    const last = s.faces.length;
    s.poly(points, tint);
    if (skin && s.faces.length !== last) {
      const matrix = projection(s, skin),
        [, , w, h] = size[skin];
      matrix.a /= w;
      matrix.b /= w;
      matrix.c /= h;
      matrix.d /= h;
      if (Math.abs(matrix.a * matrix.d - matrix.b * matrix.c) > 1e-9)
        s.faces[last].surface = { panel: skin, matrix };
    }
  };
  if (p.role === 'glass' && a.road) {
    if (s.s.damage > 0.62 || glass.finish === 'mesh') return s.faces;
    if (glass.finish === 'clear') color = shade(color, 1.5);
    const pane = (u: number, v: number) => at(1 - v * 2, u, v);
    face([pane(-1, 0), pane(1, 0), pane(1, 1), pane(-1, 1)], color);
    face([pane(-0.86, 0.12), pane(-0.63, 0.12), pane(-0.29, 0.98), pane(-0.55, 0.98)], shade(color, 1.36));
    return s.faces;
  }
  const style =
    id === 'hood' ? g.edges.hood : id === 'roof' ? g.edges.roof : panel === 'rear' ? g.edges.rear : 'boxy';
  const corner = [0, 0.085, 0.145, 0.23][edges.indexOf(style)];
  const outline: number[][] = [];
  for (const [x, y] of [
    [-1, -1],
    [1, -1],
    [1, 1],
    [-1, 1],
  ]) {
    const n = corner ? edges.indexOf(style) : 0;
    for (let k = 0; k <= n; k++) {
      const angle = (Math.PI * k) / (2 * (n || 1));
      const dx = corner * (1 - Math.cos(angle)),
        dy = corner * (1 - Math.sin(angle));
      outline.push([x * (1 - (x === y ? dx : dy)), y * (1 - (x === y ? dy : dx))]);
    }
  }
  const top = outline.map(([x, y]) => at(x, y, 1));
  const topPanel = panel === 'left' || panel === 'right' ? undefined : panel;
  const crease = s.s.damage > 0.12 && topPanel && id !== 'roof';
  if (crease) {
    const mid = at(0.1, 0, 1);
    mid.z += s.s.damage * 0.18;
    for (let j = 0; j < top.length; j++)
      face([top[j], top[(j + 1) % top.length], mid], shade(color, j % 2 ? 0.74 : 1.12), topPanel);
  } else face(top, shade(color, 1.12), topPanel);
  outline.forEach(([x, y], j) => {
    const next = (j + 1) % outline.length,
      [X, Y] = outline[next];
    const livery =
      Y === y && ((panel === 'left' && y === -1) || (panel === 'right' && y === 1)) ? panel : undefined;
    face([at(x, y, 0), at(X, Y, 0), top[next], top[j]], shade(color, y === Y ? 0.86 : 0.69), livery);
  });
  const band = (x: number, y: number, u: number, b: number, z: number, tint: number) =>
    face([at(x, y, z), at(u, y, z), at(u, b, z), at(x, b, z)], tint);
  if (m?.part === 'barrel' || m?.part === 'spare' || m?.part === 'single-beacon') {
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
  } else if (m?.part === 'crate') {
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
  } else if (m) {
    for (let k = -0.78; k < 0.95; k += 0.4)
      band(-0.94, k, 0.94, k + 0.08, 1.012, /barrel|rack|bars|cage/.test(m.part) ? metal : dark);
  } else if (id === 'hood' || panel === 'rear') {
    if (id === 'cargo' && p.height < d.height * 0.52) {
      band(-0.88, -0.82, 0.85, 0.82, 1.008, dark);
      for (let y = -0.76; y < 0.82; y += 0.22) band(-0.85, y, 0.83, y + 0.03, 1.012, 0x394653);
    }
    const side = id === 'hood' ? 1 : -1;
    const grille = (u: number, w: number, b: number, h: number, tint: number) =>
      face(
        [
          at(side * 1.001, u * side, b),
          at(side * 1.001, w * side, b),
          at(side * 1.001, w * side, h),
          at(side * 1.001, u * side, h),
        ],
        tint,
      );
    grille(-0.53, 0.53, 0.33, 0.86, dark);
    for (const k of [0.42, 0.56, 0.7]) grille(-0.47, 0.47, k, k + 0.043, metal);
    for (const k of [-0.91, 0.58]) grille(k, k + 0.33, 0.43, 0.83, side > 0 ? 0xffedbf : 0xe54032);
  } else if (id.startsWith('door-')) {
    const side = panel === 'left' ? -1 : 1;
    const cap = d.parts.find((p) => p.id === 'roof')!;
    const h = 1 + Math.max(0, cap.z - p.z - p.height) / p.height;
    const l = (cap.x - cap.length * 0.5 - p.x) / (p.length * 0.5),
      r = (cap.x + cap.length * 0.5 - p.x) / (p.length * 0.5);
    const pane = (x: number, v: number) =>
      at(x * (1 - v) + (l + ((r - l) * (x + 1)) / 2) * v, (1 - 0.2 * v) * side, 1 + v * (h - 1));
    const bar = (x: number, u: number, y: number, b: number, tint: number) => {
      const points = [pane(x, y), pane(u, y), pane(u, b), pane(x, b)];
      face(side > 0 ? points.reverse() : points, tint);
    };
    bar(-1, 1, 0, 1, dark);
    const window = shade(hex(glass.color), glass.finish === 'clear' ? 1.45 : 1);
    if (g.morphs.roofHeight < 0.9) bar(-0.91, 0.91, 0.09, 0.95, window);
    else for (const k of [-0.92, 0.02]) bar(k, k + 0.87, 0.09, 0.95, window);
    if (glass.finish === 'mesh') for (let x = -0.85; x < 0.91; x += 0.18) bar(x, x + 0.045, 0.06, 0.99, metal);
    bar(-0.98, 0.98, 0, 0.05, metal);
  }
  return s.faces;
}
export function paintGarage(graphics: Graphics, v: VehicleState, root?: number | readonly (number | undefined)[]) {
  const d = vehicleDefinition(v.definitionId),
    a = d.garage!,
    g = a.design;
  const textures = atlas(graphics, g);
  const roots = Array.isArray(root) ? root : [root],
    faces: VehicleFace[] = [];
  for (let i = 0; i < d.parts.length; i++) {
    if (!roots.includes(detachedRoot(v, i))) continue;
    const p = d.parts[i],
      wheel = p.role === 'wheel';
    if (wheel || p.role === 'frame' || p.role === 'engine' || (!a.road && !a.mounts[i] && !panelOf(p.id))) {
      const stock = partFaces(v, i, false, position(v, d, i));
      if (wheel)
        for (const f of stock)
          if (f.color === 0x747d70)
            f.color = hex(g.panels.rims?.color ?? (a.mounts[i]?.part === 'alloy' ? '#e8ebe5' : '#899490'));
      faces.push(...stock);
    } else faces.push(...coachwork(new PartSkin(d, p, v.parts[i], position(v, d, i), v), i, v));
  }
  for (const f of orderVehicleFaces(faces)) {
    const xy: number[] = [];
    for (const p of f.points) {
      const t = screen(p);
      xy.push(t.x, t.y);
    }
    if (f.surface)
      graphics
        .poly(xy)
        .fill({ texture: textures[f.surface.panel], matrix: f.surface.matrix, textureSpace: 'global' });
    else vehiclePanel(graphics, xy, f.color);
  }
}
