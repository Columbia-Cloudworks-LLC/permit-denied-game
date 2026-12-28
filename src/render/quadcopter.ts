import type { Graphics } from 'pixi.js';
import type { Encore } from '../fx/encore';
import { ISO_H, ISO_Z } from '../game/constants';
import { clamp, orientedRect } from '../game/math';
import type { Drone, Survival } from '../sim/survival';
import type { Dozer } from '../vehicle/dozer';
import { heightAt } from '../world/elevation';
import { depthKey, worldToScreen } from '../world/iso';
import type { Town } from '../world/town';
import { daylight, illuminate } from './lighting';
import { project, cast } from './shadowGeometry';
import type { ShadowLayer } from './shadowLayer';

// SCRAP is a 69 cm quad. All dimensions, including its swept rotor tips, are
// in metres. Static sections share vertices, so each corner is posed once.
type Vec = [number, number, number];
type Face = { indices: number[]; color: number; alpha: number };
const vertices: Vec[] = [];
const faces: Face[] = [];
const carbon = 0x293037,
  rim = 0x434d54,
  aluminum = 0xa9b2b1,
  ochre = 0xe0a038;
export { ochre as dronePaint };
export const droneLens = 0x154059;
const tau = Math.PI * 2;
const rotors: Vec[] = [];

function prism(base: Vec[], height: number, side: number, top: number, taper = 1) {
  const n = base.length,
    i = vertices.length;
  const cx = base.reduce((v, p) => v + p[0], 0) / n,
    cy = base.reduce((v, p) => v + p[1], 0) / n;
  vertices.push(...base);
  const lid = base.map(([x, y, z]) => vertices.push([cx + (x - cx) * taper, cy + (y - cy) * taper, z + height]) - 1);
  faces.push({ indices: lid, color: top, alpha: 1 });
  for (let j = 0; j < n; j++) {
    const k = (j + 1) % n;
    faces.push({ indices: [i + j, i + k, lid[k], lid[j]], color: side, alpha: 1 });
  }
}

function beam(
  x: number,
  y: number,
  z: number,
  length: number,
  width: number,
  h: number,
  angle: number,
  side: number,
  top: number
) {
  prism(
    orientedRect(x, y, angle, length, width)
      .reverse()
      .map((p) => [p.x, p.y, z]),
    h,
    side,
    top
  );
}

function ring(x: number, y: number, z: number, length: number, width: number, n = 8): Vec[] {
  return Array.from({ length: n }, (_, i) => [
    x + length * Math.cos((tau * i) / n),
    y + width * Math.sin((tau * i) / n),
    z,
  ]);
}

// Faceted belly and removable battery shell, recessed front optics, skids.
prism(ring(0, 0, -0.064, 0.143, 0.094), 0.073, 0x151c22, rim);
prism(ring(-0.014, 0, 0.009, 0.148, 0.103), 0.054, 0x9a6525, ochre, 0.8);
beam(-0.058, 0, 0.064, 0.062, 0.098, 0.009, 0, carbon, rim);
beam(0.12, 0, -0.077, 0.061, 0.116, 0.067, 0, carbon, rim);
beam(0.153, 0, -0.058, 0.009, 0.061, 0.035, 0, 0x196779, 0x99ced6);
// Service markings, battery vents and separate marker lights on the motor pods.
prism(ring(-.044,0,.066,.069,.062,8),.014,carbon,0x35404a);
for (let i=0;i<4;i++)beam(-.074+i*.019,0,.081,.009,.07,.006,0,rim,aluminum);
for (const y of [-.049,.049]) beam(.029,y,.064,.099,.014,.004,0,carbon,0xffefb4);
prism(ring(.073,0,.064,.029,.026),.019,carbon,droneLens);
prism(ring(.078,0,.083,.013,.013),.004,aluminum,0x67eff3);
for (const side of [-1, 1]) {
  beam(0, side * 0.077, -0.118, 0.18, 0.018, 0.017, 0, carbon, rim);
  for (const end of [-1, 1]) {
    beam(end * 0.059, side * 0.077, -0.11, 0.018, 0.015, 0.077, 0, carbon, carbon);
    const x = end * 0.198,
      y = side * 0.181;
    beam(x * 0.53, y * 0.53, -0.024, 0.254, 0.036, 0.039, Math.atan2(y, x), carbon, 0x606a70);
    prism(ring(x, y, -0.037, 0.043, 0.043), 0.058, carbon, aluminum);
    prism(ring(x, y, 0.021, 0.036, 0.036), 0.04, 0x757e82, aluminum);
    prism(ring(x,y,.034,.041,.041),.02,side===1?0xef5734:0x4ccda9,aluminum);
    beam(x*.73,y*.73,.017,.043,.032,.006,Math.atan2(y,x),rim,ochre);
    rotors.push([x, y, end * side]);
    // Translucent swept area lies in the banked rotor plane, above the motor.
    const disk = ring(x, y, 0.066, 0.146, 0.146, 14);
    faces.push({ indices: disk.map((p) => vertices.push(p) - 1), color: carbon, alpha: 0.19 });
  }
}

export function drawQuad(g: Graphics, d: Drone, z: number, time: number) {
  const ch = Math.cos(d.heading),
    sh = Math.sin(d.heading);
  const cb = Math.cos(d.bank),
    sb = Math.sin(d.bank),
    cp = Math.cos(d.pitch),
    sp = Math.sin(d.pitch);
  function projectCorner(u: number, v: number, w: number) {
    const lift = v * sb + w * cb;
    const a = u * cp + lift * sp,
      b = v * cb - w * sb;
    const x = a * ch - b * sh,
      y = a * sh + b * ch,
      h = lift * cp - u * sp;
    const p = worldToScreen(d.x + x, d.y + y, z + h);
    return { sx: p.x, sy: p.y, x, y, h, depth: x + y + (h * 2 * ISO_H) / ISO_Z };
  }
  const sun = daylight(),
    points = vertices.map((v) => projectCorner(...v));
  const visible: { depth: number; xy: number[]; color: number; alpha: number }[] = [];
  function face(indices: number[], color: number, alpha: number) {
    const a = points[indices[0]],
      b = points[indices[1]],
      c = points[indices[2]];
    if ((b.sx - a.sx) * (c.sy - a.sy) <= (b.sy - a.sy) * (c.sx - a.sx)) return;
    const nx = (b.y - a.y) * (c.h - a.h) - (b.h - a.h) * (c.y - a.y);
    const ny = (b.h - a.h) * (c.x - a.x) - (b.x - a.x) * (c.h - a.h);
    const nz = (b.x - a.x) * (c.y - a.y) - (b.y - a.y) * (c.x - a.x);
    const light = (nx * sun.x + ny * sun.y + nz * 0.82) / Math.hypot(nx, ny, nz);
    let depth = 0;
    const xy: number[] = [];
    for (const index of indices) {
      const p = points[index];
      depth += p.depth;
      xy.push(p.sx, p.sy);
    }
    visible.push({ depth: depth / indices.length, xy, color: illuminate(color, light), alpha });
  }
  for (const f of faces) face(f.indices, f.color, f.alpha);
  function panel(verts: Vec[], color: number, alpha = 1) {
    face(
      verts.map((v) => points.push(projectCorner(...v)) - 1),
      color,
      alpha
    );
  }
  quadParts(panel, time, !!d.cargo);
  visible.sort((a, b) => a.depth - b.depth);
  for (const f of visible) g.poly(f.xy).fill({ color: f.color, alpha: f.alpha });
}

// Share the actual frame, blades and suspended load with parked designs.
type QuadPanel = (vertices: Vec[], color: number, alpha?: number) => void;
export function quadGeometry(panel: QuadPanel, loaded: boolean) {
  for (const f of faces) if(f.alpha===1)panel(f.indices.map(i=>vertices[i]),f.color);
  quadParts(panel,1,loaded);
}
function quadParts(panel: QuadPanel,time: number,loaded: boolean) {
  for (const [x, y, spin] of rotors) {
    const angle = time * spin * 58 + x * 9;
    for (const end of [-1, 1]) {
      const c = end * Math.cos(angle),
        s = end * Math.sin(angle);
      panel(
        [
          [x + 0.014 * s, y - 0.014 * c, 0.072],
          [x + 0.143 * c + 0.008 * s, y + 0.143 * s - 0.008 * c, 0.075],
          [x + 0.134 * c - 0.013 * s, y + 0.134 * s + 0.013 * c, 0.075],
          [x - 0.014 * s, y + 0.014 * c, 0.072],
        ],
        0x1f262c,
        0.78
      );
    }
    for(const end of [-1,1]){
      const u=x+end*Math.cos(angle)*.113,v=y+end*Math.sin(angle)*.113;
      panel(ring(u,v,.081,.015,.013,6),0xffc345);
    }
    panel(ring(x, y, 0.081, 0.021, 0.021, 8), aluminum);
  }
  if (loaded) {
    const sway = 0.036 * Math.sin(time * 5);
    for (const side of [-1, 1]) {
      const y = side * 0.049;
      panel(
        [
          [0.012, y, -0.05],
          [sway + 0.012, y, -0.176],
          [sway - 0.012, y, -0.176],
          [-0.012, y, -0.05],
        ],
        rim
      );
    }
    const load = ring(sway, 0, -0.169, 0.098, 0.078, 6);
    panel(load, 0xb6ced6);
    for (let i = 0; i < 6; i++) {
      const a = load[i],
        b = load[(i + 1) % 6];
      panel([[a[0], a[1], -0.23], [b[0], b[1], -0.23], b, a], 0x476071);
      panel([[a[0],a[1],-.219],[b[0],b[1],-.219],[b[0],b[1],-.203],[a[0],a[1],-.203]],0xffbf39);
    }
  }
}

type Submit = (depth: number, paint: (g: Graphics) => void) => void;

/** Submit with vehicles and structures so foreground roofs occlude the quad.
 * Its silhouette follows the same light and terrain as the dozer's tracks. */
export function submitFleet(
  town: Town,
  dz: Dozer,
  state: Survival,
  show: Encore | undefined,
  shadows: ShadowLayer,
  submit: Submit
) {
  const field = town.network.grade;
  const time = state.time + (show?.age ?? 0);
  for (const [i, drone] of state.drones.entries()) {
    let d = drone;
    if (show?.failure) {
      const retreat = clamp((show.age - 1.25) * 1.5, 0, 1);
      const near = clamp(show.age * 2, 0, 1);
      d = {
        ...drone,
        x: drone.x * (1 - near) + (dz.x + 0.3 + i * 0.24) * near + retreat * 2,
        y: drone.y * (1 - near) + (dz.y - 0.5) * near - retreat * 2,
        pitch: 0.24 * retreat,
      };
    }
    const ground = field ? heightAt(field, d.x, d.y) : 0;
    const base = Math.max(ground, dz.elev ?? ground);
    const z = base + d.altitude + Math.sin(time * 3.7 + i) * 0.07;
    if (!dz.deckId)
      shadows.batch('scrap-' + i, undefined, (g) => {
        const p = project(d.x, d.y, z - ground);
        cast(g, orientedRect(p.x, p.y, d.heading, 0.32, 0.21), 0.8);
        for (const side of [-1, 1]) cast(g, orientedRect(p.x, p.y, d.heading + side * 0.74, 0.66, 0.069), 0.65);
      });
    const deck = dz.deckId ? (dz.layer ?? 0) * 17000 + 4600 : 0;
    // The player is forced to the front of the painter's list. Keep a quad
    // passing over the cab on the visible side of that same layer.
    const dx = d.x - dz.x,
      dy = d.y - dz.y;
    const aboveCab = d.altitude > 2.15 && dx + dy > 0 && Math.abs(dx - dy) < 1.8 && Math.hypot(dx, dy) < 2.1;
    const depth = depthKey(d.x, d.y, z) + deck + d.altitude * 850;
    submit(aboveCab ? 1e6 + 1 + dx + dy : depth, (g) => drawQuad(g, d, z, time));
  }
}
