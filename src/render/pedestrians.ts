import { submitEncounter } from './encounters';
import { submitCrowd } from './massCrowd';
import { submitLegend } from './legends';
import type { Graphics } from 'pixi.js';
import { ISO_H, ISO_W, ISO_Z } from '../game/constants';
import type { Pedestrians, Walker } from '../sim/pedestrians';
import { depthKey } from '../world/iso';
import type { Cmd } from './WorldRenderer';
import { elevation as homeStyle } from './homeStyles';
import { daylight, illuminate } from './lighting';
import { shade } from './palette';

const jackets = [
  0x276da0, 0xe14639, 0xffbe32, 0x37835e, 0x1c4659, 0xf1ebd7, 0x9a4958, 0xe58239, 0x37a8a4, 0xa075c5,
  0x40516e, 0x779053, 0xe5c198, 0x8b6353,
];
const skin = [0xffce9f, 0xca8152, 0x884935, 0xf0a574, 0x633d34, 0xd89668];
const hair = [0x3e261f, 0x252631, 0xad5e30, 0xd9a75c, 0x503833, 0x302626, 0xd0c6b5];
const pants = [0x20364b, 0x2e3039, 0x405f7e, 0x65594a, 0x342c44];
const boot = 0x231e24;

function limb(g: Graphics, x: number, y: number, u: number, v: number, width: number, color: number) {
  const r = (width * 0.5) / Math.max(0.01, Math.hypot(x - u, y - v)),
    a = (v - y) * r,
    b = (x - u) * r;
  g.poly([x - a, y - b, x + a, y + b, u + a * 0.8, v + b * 0.8, u - a * 0.8, v - b * 0.8]).fill(color);
}

// Geometry is local to the walker's feet. Travel advances the gait, so a
// stationary or yielding figure doesn't march in place when the camera pans.
function draw(
  g: Graphics,
  p: Walker,
  frame: number,
  facing: number,
  detail: boolean,
  gesture: number,
  dx: number,
  dy: number,
) {
  const n = p.outfit,
    coat = illuminate(jackets[n % jackets.length], 0.29),
    face = illuminate(skin[(n >> 4) % skin.length], 0.32);
  const cap = (n >> 12) % 5 === 0,
    bag = (n >> 9) % 4 === 0,
    locks = hair[(n >> 14) % hair.length];
  const trousers = pants[(n >> 18) % pants.length],
    sun = daylight();
  const scale = 0.91 + (n >> 20) * 0.012,
    run = !!(p.panic || p.dash);
  const still = p.blocked || p.pause > 0 || p.companion?.resting || (!p.follow && !run);
  const dir = dx < 0 ? -1 : 1,
    front = dy > -0.25;
  const gait = still ? 0 : Math.sin((frame * Math.PI) / 6);
  const swing = gait * (run ? 4.1 : 2.65),
    lift = Math.abs(gait) * (run ? 1.1 : 0.42);
  const hip = -6.75 * scale - lift,
    top = hip - 5.23 * scale,
    lean = run ? dx * 2 : 0;
  const hx = lean + dx * 0.31 + facing * 0.76,
    hy = top - 1.91 * scale;
  const reach = 0.77;
  if (detail && sun.direct > 0.26) {
    const x = sun.dx * ISO_W * reach - sun.dy * ISO_W * reach,
      y = (sun.dx + sun.dy) * ISO_H * reach;
    g.poly([-2, 0, 1, 1, x + 2, y + 1, x + 1, y - 1, x - 2, y - 1]).fill({
      color: sun.shade,
      alpha: sun.opacity * 0.62,
    });
  }
  g.ellipse(0, 0, 3.95, 1.52).fill({ color: 0x1b1821, alpha: 0.36 });
  for (const side of [-1, 1]) {
    const x = side * (dy * 1.25 + dx * swing);
    const y = side * (dy * swing - dx) * 0.46 - Math.max(0, side * gait) * (run ? 2.4 : 0.85);
    const kneeX = x * 0.54 + Math.abs(gait) * dx * (run ? 1.5 : 0.5),
      kneeY = hip * 0.48 + y * 0.6;
    const leg = side === 1 ? trousers : shade(trousers, 0.78);
    limb(g, side * dy, hip, kneeX, kneeY, 2.2, leg);
    limb(g, kneeX, kneeY - 0.4, x, y, 1.83, leg);
    g.ellipse(x + 0.45 * dx, y, 1.05 + Math.abs(dx) * 0.53, 0.77).fill(boot);
    if (detail && n % 4 === 0)
      g.ellipse(x + 0.45 * dx, y - 0.25, 1.04 + Math.abs(dx) * 0.53, 0.6).fill(0xe1dac7);
  }
  const arm = (side: number) => {
    const x = lean + side * 2.3,
      y = top + 1;
    const k = side * dir,
      ex = x - k * swing * dx * 0.72,
      ey = y + 2.8 - k * swing * dy * 0.28;
    const liftHand = side === dir ? gesture : 0;
    const hand = ex + (run ? 1.42 * dx : -k * swing * dx * 0.38) + liftHand * dir * 0.56;
    const handY = run ? ey - 1.4 - k * gait * 1.9 : ey + 1.9 - liftHand * 1.36;
    limb(g, x, y, ex, ey, 1.92, shade(coat, side === 1 ? 0.72 : 0.9));
    limb(g, ex, ey - 0.23, hand, handY, 1.42, run ? coat : face);
    if (detail) g.circle(hand, handY, 0.84).fill(face);
    if (side === -dir && !bag && n % 7 === 2 && !run) {
      g.rect(hand - 1.12, handY + 0.05, 2.24, 1.55).fill(0x503826);
      g.poly([
        hand - 2,
        handY + 1.15,
        hand + 1.52,
        handY + 0.93,
        hand + 1.78,
        handY + 4.38,
        hand - 1.77,
        handY + 4.6,
      ]).fill(0xe3aa52);
      g.rect(hand + 0.87, handY + 1, 1, 3.41).fill(0xb37036);
    }
  };
  arm(dir);
  g.poly([
    lean - 2.45,
    top + 0.4,
    lean,
    top - 0.8,
    lean + 2.55,
    top + 0.4,
    2.24,
    hip + 0.57,
    -2.24,
    hip + 0.57,
  ]).fill(coat);
  g.poly([lean + 1, top, lean + 2.55, top + 0.4, 2.24, hip + 0.57, 0.89, hip + 0.57]).fill(shade(coat, 0.71));
  if (detail) {
    g.poly([lean - 2.45, top + 0.4, lean, top - 0.8, lean + 2.55, top + 0.4, lean, top + 1.43]).fill(
      shade(coat, 1.24),
    );
    if (bag && dy < 0.5) {
      const x = lean - dx * 1.45;
      g.rect(x - 1.99, top + 1.15, 3.98, 4.8).fill(0x43322c);
      g.rect(x - 1.57, top + 2, 3.1, 2.86).fill(0x99704e);
      g.rect(x - 1.57, top + 2, 3.1, 0.65).fill(0xe4b165);
    } else if (n % 3 === 1) g.rect(lean - 2.15, top + 1.84, 4.32, 0.81).fill(0xf9edd1);
  }
  arm(-dir);
  g.ellipse(hx, hy, 2.22, 2.5).fill(locks);
  if (front || Math.abs(dx) > 0.5 || facing) {
    const side = facing || dx;
    g.ellipse(hx + side * 0.81, hy + 0.62, 1.79, 1.85).fill(face);
    if (detail) g.circle(hx + side * 1.7, hy + 0.48, 0.29).fill(boot);
  }
  g.ellipse(hx, hy - 1.16, 2.34, 1.54).fill(cap ? coat : locks);
  if (cap) g.ellipse(hx + (facing || dx) * 1.49, hy - 0.66, 2.22, 0.69).fill(shade(coat, 0.77));
  else if (detail && n % 6 === 0) g.circle(hx - 1.65 * dx, hy - 2.14, 1.31).fill(locks);
  if (detail) g.ellipse(hx - 0.49, hy - 1.94, 1.53, 0.54).fill(shade(cap ? coat : locks, 1.36));
}

// Moving a figure should only change the transform, not rebuild the drawing
// closure and paint key. A weak key retires the command with its owner.
type WalkerDraw = Cmd & { pose: number; dx: number; dy: number; light: string };
const walkers = new WeakMap<Walker, WalkerDraw>();

export function submitPedestrians(
  life: Pedestrians,
  zoom: number,
  visible: (x: number, y: number, z: number, radius?: number, height?: number) => boolean,
  submit: (cmd: Cmd) => void,
  people = life.people,
) {
  if (life.encounter) submitEncounter(life.encounter, visible, submit);
  const rally = life.crowd;
  if (rally && visible(rally.centerX, rally.centerY, rally.low, rally.radius, rally.high - rally.low + 4))
    submitCrowd(rally, zoom, visible, submit);
  if (life.legend) submitLegend(life.legend, visible, submit);
  const detail = zoom >= 0.86,
    light = daylight().key;
  for (const p of people) {
    if (p.inside || !visible(p.x, p.y, p.z)) continue;
    const approach = p.path.from.door ? p.along : p.path.to.door ? p.path.length - p.along : 1;
    const b = p.path.door?.building;
    // A complete wall run (including its steps) paints at its far corner.
    // Keep a visitor in front of that wall while on the entrance path.
    let depth = depthKey(p.x, p.y, p.z) + 310;
    let z = p.z;
    if (b && p.y <= b.y + b.d * b.cellSize + 1.55) {
      depth = Math.max(depth, depthKey(b.x + b.w * b.cellSize, b.y + b.d * b.cellSize, b.elev) + 32);
      if (approach < 0.46 && homeStyle(b) && !b.features.porch) z += 0.35 * (1 - approach / 0.46);
    }
    const c = p.companion;
    const frame = Math.floor(p.stride * 12),
      stopped = c?.resting || p.pause > 0 || p.blocked || (!p.follow && !p.panic && !p.dash);
    let look = stopped ? (Math.floor(p.glance * 3) % 2 ? -1 : 1) : 0;
    let { dx, dy } = p.path,
      gesture = 0;
    if (c?.resting && !c.group.leaving && c.group.place) {
      const members = c.group.members;
      const friend = members[(members.indexOf(p) + 1) % members.length];
      const target = friend.companion!.route.at(-1)!.to;
      const len = Math.max(0.1, Math.hypot(target.x - p.x, target.y - p.y));
      dx = (target.x - p.x) / len;
      dy = (target.y - p.y) / len;
      const beat = Math.floor(p.glance * 5 + p.id * 7) % 19;
      look = beat > 15 ? -Math.sign(dx - dy) : 0;
      if (detail && beat < 6) gesture = Math.min(beat, 6 - beat);
    }
    const step = stopped ? 0 : frame;
    const pose =
      step | ((look + 1) << 4) | (gesture << 6) | (detail ? 256 : 0) | (p.panic || p.dash ? 512 : 0);
    let cmd = walkers.get(p);
    if (!cmd || cmd.pose !== pose || cmd.dx !== dx || cmd.dy !== dy || cmd.light !== light) {
      cmd = {
        key: 'pedestrian:' + p.id,
        mobile: true,
        depth,
        dx,
        dy,
        light,
        pose,
        version: [p.outfit, dx, dy, pose, light].join('/'),
        run: (g) => draw(g, p, step, look, detail, gesture, (dx - dy) * 0.7071, (dx + dy) * 0.7071),
      };
      walkers.set(p, cmd);
    }
    cmd.depth = depth;
    cmd.offsetX = (p.x - p.y) * ISO_W;
    cmd.offsetY = (p.x + p.y) * ISO_H - z * ISO_Z;
    cmd.alpha = Math.min(1, approach / 0.34);
    submit(cmd);
  }
}
