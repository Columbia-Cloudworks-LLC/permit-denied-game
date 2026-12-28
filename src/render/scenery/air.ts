import { JET_SIDE } from './airframe';
import type { Graphics } from 'pixi.js';
import { worldToScreen } from '../../world/iso';
import { drawWorldPoly } from '../drawIso';
import {
  drawModel,
  type Model,
  type Point,
  type Plan,
  sides,
  ink,
  iron,
  steel,
  bright,
  ivory,
  gold,
  red,
  glass,
  sky,
} from './model';

export const spotterPaint = 0x60704a;
export function helicopter(m: Model) {
  const olive = spotterPaint;
  const plan: Plan = [
    [-0.593, -0.192],
    [-0.335, -0.305],
    [0.211, -0.305],
    [0.493, -0.188],
    [0.587, 0],
    [0.493, 0.188],
    [0.211, 0.305],
    [-0.335, 0.305],
    [-0.593, 0.192],
  ];
  const scaled = (f: number, dx = 0): Plan => plan.map(([x, y]) => [x * f + dx, y * f]);
  m.prism(scaled(0.76), -0.242, 0.147, iron, plan);
  m.prism(plan, -0.095, 0.116, olive);
  m.prism(plan, 0.021, 0.277, glass, scaled(0.779, -0.061));
  m.prism(scaled(0.785, -0.062), 0.293, 0.047, olive);
  m.box(-0.309, 0, -0.08, 0.484, 0.613, 0.371, olive, 0.116);
  m.box(-0.25, 0, 0.285, 0.524, 0.372, 0.134, iron, 0.055);
  m.box(-0.276, 0, 0.404, 0.388, 0.282, 0.058, olive, 0.057);
  for (const s of sides) {
    m.rod([0.565, 0, 0.014], [0.394, 0, 0.306], 0.018, ink);
    m.rod([0.219, 0.305 * s, 0.012], [0.105, 0.243 * s, 0.312], 0.017, olive);
    m.rod([-0.079, 0.301 * s, 0.002], [-0.075, 0.231 * s, 0.308], 0.02, iron);
    m.sheet(
      0x548496,
      [0.493, 0.19 * s, 0.031],
      [0.589, 0, 0.031],
      [0.411, 0, 0.285],
      [0.328, 0.153 * s, 0.285],
    );
    m.side(s * 0.309, -0.246, 0.06, 0.266, 0.177, glass);
    m.side(s * 0.311, -0.246, 0.204, 0.266, 0.033, sky);
    m.side(s * 0.315, -0.219, -0.068, 0.31, 0.071, gold);
    m.rod([-0.516, 0.201 * s, 0.246], [-0.691, 0.234 * s, 0.312], 0.08, ink, 10);
    for (const u of [-0.327, 0.239]) m.rod([u, s * 0.162, -0.155], [u, s * 0.285, -0.39], 0.021, steel);
    m.line(
      [
        [-0.531, s * 0.29, -0.386],
        [0.43, s * 0.29, -0.386],
        [0.559, s * 0.29, -0.308],
      ],
      0.028,
      ink,
    );
    m.box(0.046, 0.308 * s, -0.024, 0.193, 0.046, 0.039, ivory);
  }
  m.rod([-0.476, 0, 0.093], [-1.558, 0, 0.272], 0.166, olive, 8, 0.059);
  m.rod([-1.117, 0, 0.215], [-1.236, 0, 0.228], 0.11, gold, 8, 0.101);
  m.sheet(olive, [-1.321, 0, 0.22], [-1.523, 0, 0.621], [-1.667, 0, 0.611], [-1.53, 0, 0.107]);
  m.sheet(gold, [-1.52, 0, 0.607], [-1.568, 0, 0.511], [-1.641, 0, 0.521], [-1.669, 0, 0.62]);
  m.box(-1.149, 0, 0.278, 0.172, 0.655, 0.041, iron, 0.041);
  m.rod([-1.553, -0.079, 0.441], [-1.553, 0.092, 0.441], 0.046, steel);
  m.rod([0, 0, 0.31], [0, 0, 0.598], 0.046, iron);
  m.rod([0, 0, 0.511], [0, 0, 0.59], 0.097, steel);
  m.box(-1.576, 0, 0.607, 0.073, 0.051, 0.049, red);
  m.box(0.436, 0, -0.23, 0.144, 0.143, 0.084, ink, 0.032);
  m.end(0.512, 0, -0.22, 0.091, 0.049, ivory);
}
export function drawSpotter(
  g: Graphics,
  s: { x: number; y: number; z: number; heading: number; rotor: number },
) {
  const { x, y, z, rotor } = s;
  const angle = (Math.round((s.heading * 32) / Math.PI) * Math.PI) / 32;
  const c = Math.cos(angle),
    t = Math.sin(angle);
  const at = ([a, b, h]: Point) => ({ x: x + c * a - t * b, y: y + t * a + c * b, z: z + h });
  const sh = worldToScreen(x, y, 0),
    hub = worldToScreen(x, y, z + 0.59);
  g.ellipse(sh.x, sh.y, 16, 7).fill({ color: ink, alpha: 0.2 });
  drawModel(g, 'spotter', x, y, z, helicopter, { angle });
  spotterRotors(
    rotor,
    (color, points) => drawWorldPoly(g, points.map(at), color, 0.91),
    () => {
      g.ellipse(hub.x, hub.y, 27, 13.5).fill({ color: 0xecffef, alpha: 0.128 });
    },
  );
  g.ellipse(hub.x, hub.y, 2.337, 1.298).fill(steel);
}

export function spotterRotors(
  rotor: number,
  panel: (color: number, points: Point[]) => void,
  sweep: () => void,
) {
  const rotorFace = (a: number, r: number, to: number, k: number, color: number, tail = false) => {
    const v = (l: number, w: number): Point => {
      const u = l * Math.cos(a) - w * Math.sin(a),
        b = l * Math.sin(a) + w * Math.cos(a);
      return tail ? [-1.552 + u, 0.119, 0.446 + b] : [u, b, 0.598];
    };
    panel(color, [v(r, -k), v(to, -k * 0.677), v(to, k * 0.64), v(r, k)]);
  };
  for (let j = 0; j < 3; j++) {
    rotorFace(rotor * 2.4 + (j * Math.PI * 2) / 3, 0.015, 0.196, 0.024, ink, true);
    rotorFace(rotor * 2.4 + (j * Math.PI * 2) / 3, 0.196, 0.232, 0.021, bright, true);
  }
  sweep();
  for (let j = 0; j < 4; j++) {
    const a = rotor + j * Math.PI * 0.5;
    rotorFace(a, 0.038, 0.789, 0.043, ink);
    rotorFace(a, 0.789, 0.866, 0.035, gold);
  }
}

export function jet(m: Model) {
  // Reuse the flyover silhouette for a solid parked airframe.
  const nose = JET_SIDE[0],
    cabin = JET_SIDE[3],
    root = JET_SIDE[4],
    tip = JET_SIDE[10],
    rear = JET_SIDE[17],
    tail = JET_SIDE[18],
    rudder = JET_SIDE[19];
  const stations = [
    [-4.89, 0.041, 0.88],
    [tail[0], tail[1], 0.774],
    [rear[0], rear[1], 0.691],
    [root[0], root[1], 0.683],
    [cabin[0], cabin[1], 0.678],
    [4.53, 0.227, 0.639],
    [nose[0], 0.023, 0.609],
  ];
  const tubes = stations.map(([x, r, z]) =>
    Array.from({ length: 12 }, (_, i): Point => [
      x,
      r * Math.cos((i * Math.PI) / 6),
      z + r * Math.sin((i * Math.PI) / 6),
    ]),
  );
  for (let i = 1; i < tubes.length; i++) m.join(tubes[i - 1], tubes[i], ivory);
  for (const s of sides) {
    const wing: Point[] = [
      [root[0], s * 0.18, 0.617],
      [tip[0], s * tip[1], 0.834],
      [-1.35, s * 4.57, 0.843],
      [-0.437, s * 0.19, 0.635],
    ];
    const lower = wing.map(([x, y, z]): Point => [x, y, z - 0.086]);
    m.sheet(bright, ...wing);
    m.join(wing, lower, steel);
    m.sheet(red, wing[1], wing[2], [-0.79, s * 4.845, 1.195]);
    m.sheet(
      bright,
      [-3.25, 0, 0.995],
      [rudder[0], s * rudder[1], 1.181],
      [-4.745, s * 1.705, 1.163],
      [-4.379, 0, 0.984],
    );
    m.rod([0.224, s * 1.869, 0.434], [1.222, s * 1.869, 0.456], 0.238, red, 12);
    m.rod([1.211, s * 1.869, 0.456], [1.25, s * 1.869, 0.456], 0.195, ink, 12);
    for (let i = 0; i < 21; i++) {
      const x = -2.53 + i * 0.294,
        y = (0.318 + (x + 2.53) * 0.013) * s;
      m.side(y, x, 0.753, 0.145, 0.115, glass);
    }
    m.side(0.368 * s, 0.987, 0.555, 5.624, 0.068, red);
    m.sheet(glass, [3.85, 0.341 * s, 0.791], [4.492, 0.228 * s, 0.711], [4.554, 0, 0.849], [3.98, 0, 1.01]);
    for (const x of [-0.39, 3.66]) {
      const y = s * (x < 1 ? 0.69 : 0.106);
      m.rod([x, y, 0.14], [x, y, 0.612], 0.053, iron);
      m.wheel(x, y, 0.16, 0.159, 0.133);
    }
  }
  m.sheet(red, [-3.109, 0, 0.896], [-4.236, 0, 2.27], [-4.613, 0, 2.276], [-4.372, 0, 0.998]);
}
