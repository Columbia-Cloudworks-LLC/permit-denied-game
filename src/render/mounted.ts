import type { Graphics } from 'pixi.js';
import { JUMP_TIME, THROW_TIME, type MountedPatrol } from '../sim/mounted';
import type { Dozer } from '../vehicle/dozer';
import { depthKey, worldToScreen } from '../world/iso';
import { daylight, illuminate } from './lighting';
import { shade } from './palette';
import { pose, type Point } from './streetPose';
import type { Cmd } from './WorldRenderer';

const tau = 2 * Math.PI;
const leather = 0x392326,
  boot = 0x21191b,
  stripe = 0xf6b52f,
  blue = 0x172843;
const rope = 0xe8bd72;

// The horse and rider share the saddle position, including through the
// airborne portion of a gallop. The near stirrup hangs outside the blanket.
function drawHorse(
  g: Graphics,
  id: number,
  angle: number,
  phase: number,
  beat: number,
  running: boolean,
  idle: boolean,
  bank: number,
  jump: number,
  rear: number,
  cast: number,
  linked: boolean,
) {
  const { point, oval, line, poly, near, shadow, c, s } = pose(g, angle, 1);
  const bay = illuminate(id ? 0x633a2c : 0x9e5130, 0.27),
    mane = id ? 0x201b22 : 0x352021;
  const hide = shade(bay, 0.71),
    shine = shade(bay, 1.26);
  const red = illuminate(0xda2424, 0.42),
    hat = illuminate(0xd8a961, 0.38);
  const off = idle ? 0 : Math.sin(phase);
  const lift = (running ? Math.max(0, off) * 2.1 : Math.abs(off) * 0.58) + jump * 10;
  const rise = 11.6 + lift + Math.cos(beat) * 0.21;
  const neck = rise + 6.4 + off * (running ? 1.12 : 0.65) + Math.sin(beat) * 0.39;
  const fore = running ? 11.2 : 10.18;
  const seat = rise + 4.6 + Math.abs(off) * 0.4;
  const lean = (running ? 1.84 : 0.29) + bank * 0.36;
  const wind = cast > THROW_TIME,
    armRaised = wind || cast > 0 || linked;
  // On a broken intercept, lift the forequarters with the rider still in the saddle.
  const w = (x: number, y: number, z: number) =>
    point(x - rear * Math.max(0, z - 8) * 0.23, y, z + rear * Math.max(0, x + 6) * 0.39);
  shadow(10.6, 4.28, 15);
  if (running && !jump) {
    for (let i = 0; i < 3; i++) {
      const u = (phase / tau + i * 0.33) % 1;
      oval(w(-6 - 7 * u, i % 2 ? 2 : -2, u * 2.2), 1.32 + u * 1.93, 1 + u, 0xcfb593, 0.33 * (1 - u));
    }
  }

  // The leading pair reaches forward as the hind pair gathers under the body.
  const legs = (side: number) => {
    for (const front of [-1, 1]) {
      const cycle = phase + (running ? side * 0.55 + front * 1.45 : side === front ? 0 : Math.PI);
      const swing = idle ? side * front * 0.73 : Math.sin(cycle) * (running ? 5.36 : 2.41);
      const raised = idle ? 0 : Math.max(0, Math.cos(cycle));
      const x = front * 5.46;
      const footHeight = lift + raised * (running ? 3.42 : 1.65) + jump * 1.85 + 0.44;
      const hx = x + swing - front * jump * 2;
      const knee = w(
        x + swing * 0.48 + (front > 0 ? 1.55 : -2.17),
        side * 2.02,
        rise - 5.98 + raised * 1.9 + jump * 0.94,
      );
      const ankle = w(hx - 0.47, side * 2.2, footHeight + 1.37);
      const hoof = w(hx, side * 2.2, footHeight);
      const tone = side === near ? bay : hide;
      line(w(x, side * 1.77, rise), knee, front === 1 ? 2.84 : 3.42, tone);
      line(knee, ankle, 1.59, mane);
      line(ankle, hoof, 1.5, front === side || id ? 0xe2d6bd : hide);
      oval(hoof, 1.29, 0.81, boot);
    }
  };
  const tail = w(-8, 0, rise + 2.63);
  const mid = w(-11.5, Math.cos(beat), rise - (running ? 0.1 : 1.47));
  const tip = w(running ? -16.84 : -12.71, Math.sin(beat) * 2.35, rise - (running ? 2.67 : 7.39));
  line(tail, mid, 3, mane);
  line(mid, tip, 2.3, mane);
  line(mid, w(running ? -16 : -11.48, Math.sin(beat) * 1.8, rise - (running ? 4 : 8.74)), 1.38, hide);
  legs(-near);
  line(w(-5.42, 0, rise), w(5.4, 0, rise), 9.48, hide);
  line(w(-5.67, 0, rise + 0.93), w(5.53, 0, rise + 1), 8.57, bay);
  oval(w(-5.32, 0, rise + 1.54), 4.33, 4.26, bay);
  line(w(-7, 0.18, rise + 4.4), w(4, 0.19, rise + 4.87), 1.49, shine);
  legs(near);
  // Bridle, ears, noseband, forelock and white blaze.
  line(w(4.89, 0, rise + 2.56), w(fore - 0.64, 0, neck + 1.23), 6.08, bay);
  line(w(3.87, 0, rise + 5.3), w(fore - 1.32, 0, neck + 3.34), 2.53, mane);
  for (const side of [-1, 1])
    poly(
      mane,
      w(fore - 1.7, side, neck + 2.3),
      w(fore - 0.91, side * 2, neck + 6.16),
      w(fore + 0.71, side, neck + 2.56),
    );
  const muzzle = w(fore + 4.41, 0, neck - 2.17);
  line(w(fore, 0, neck + 1.12), muzzle, 5.2, bay);
  line(w(fore + 1.44, 0, neck + 2.42), w(fore + 4.15, 0, neck - 0.45), 1.35, id ? shine : 0xf6e4bf);
  oval(muzzle, 2.39, 2.09, shade(mane, 1.51));
  oval(w(fore + 5.42, near * 1.45, neck - 2.33), 0.64, 0.42, boot);
  const eye = w(fore + 1.22, near * 2, neck + 1.12);
  oval(eye, 0.85, 0.78, boot);
  oval([eye[0] + 0.16, eye[1] - 0.19], 0.29, 0.31, 0xfff8e7);
  const bit = w(fore + 3.2, near * 1.7, neck - 2.51);
  line(w(fore - 0.47, near * 1.54, neck + 3.61), bit, 0.76, leather);
  line(w(fore + 4.32, near * 0.4, neck + 0.14), bit, 0.82, leather);
  oval(bit, 0.76, 0.76, stripe);
  // Saddlecloth and rolled kit.
  poly(
    blue,
    w(-4, -near * 2.9, seat),
    w(3, -near * 2.9, seat),
    w(3, near * 3.38, seat),
    w(3, near * 3.53, seat - 5.1),
    w(-4, near * 3.48, seat - 5.1),
    w(-4, near * 3.36, seat),
  );
  line(w(-4, near * 3.48, seat - 4.81), w(3, near * 3.52, seat - 4.81), 0.73, stripe);
  line(w(-3.7, 0, seat + 0.8), w(3, 0, seat + 0.8), 3.53, leather);
  line(w(-4.76, -2.84, seat + 0.93), w(-4.76, 2.84, seat + 0.93), 2.64, 0x8b5b43);
  const knee = w(2.72, near * 3.14, seat - 1.49);
  const foot = w(0.95, near * 3.26, seat - 6.02);
  line(w(0, near, seat + 1.61), knee, 2.63, blue);
  line(w(0.38, near * 1.7, seat + 1.66), knee, 0.64, stripe);
  line(knee, foot, 1.99, leather);
  line(foot, w(2.34, near * 3.26, seat - 6.14), 1.72, boot);
  line(w(0.04, near * 3.26, seat - 6.87), w(2.1, near * 3.26, seat - 6.87), 0.47, 0xd1c29a);
  const shoulder = seat + 7.66,
    head = w(lean + 0.31, bank, shoulder + 2.96);
  const hand = w(3.94, -1.6, seat + 4.8);
  line(bit, w(7, near * 1.42, seat + 2.32), 0.61, leather);
  line(w(7, near * 1.42, seat + 2.32), hand, 0.63, leather);
  const raised = w(lean + 1.32, bank + 3.39, shoulder + 3.52);
  const right = wind ? raised : armRaised ? w(lean + 3.6, 3.61, shoulder + 0.65) : w(4.11, 1.68, seat + 4.99);
  function arm(side: number) {
    const joint = w(lean, bank + side * 2.31, shoulder - 0.58);
    const elbow = w(lean + 0.37, bank + side * 3, shoulder - (side === 1 && wind ? -1.14 : 3.11));
    const palm = side === 1 ? right : hand;
    line(joint, elbow, 2.11, side === near ? red : shade(red, 0.74));
    line(elbow, palm, 1.72, red);
    oval(palm, 1.06, 0.93, leather);
    oval(joint, 1.03, 0.5, 0xffc750);
  }
  arm(-near);
  // Scarlet serge, shoulder strap, tall boots and broad campaign hat.
  line(w(0.04, 0, seat + 1.67), w(lean, bank, shoulder - 0.9), 5.23, red);
  line(w(lean, bank - 1.75, shoulder - 0.7), w(lean, bank + 1.75, shoulder - 0.7), 2.61, red);
  line(w(0.41, -2.02, seat + 3), w(0.41, 2.02, seat + 3), 1.5, leather);
  line(
    w(lean + (s > 0 ? 1.64 : -1.64), bank - 1.9, shoulder),
    w(0.42 + (s > 0 ? 1.63 : -1.63), 1.84, seat + 3.33),
    0.95,
    0x73442e,
  );
  oval(w(lean, bank, shoulder + 0.28), 1.68, 0.86, blue);
  arm(near);
  oval(head, 2.59, 2.81, boot);
  if (s > -0.79) {
    oval(w(lean + 1.21, bank, shoulder + 2.71), 2.17, 2.25, id ? 0x9e6246 : 0xf1b087);
    oval(w(lean + 2.12, bank + near, shoulder + 3), 0.39, 0.36, boot);
  }
  const brim = w(lean + 0.14, bank, shoulder + 4.84);
  oval([brim[0], brim[1] + 0.66], 4.89, 1.69, 0x835129);
  oval(brim, 4.94, 1.76, hat);
  oval(w(lean, bank, shoulder + 5.53), 2.91, 1.66, 0x533221);
  oval(w(lean, bank, shoulder + 6.51), 2.82, 1.86, hat);
  oval(w(lean + c * 0.11, bank, shoulder + 7.88), 1.91, 0.62, 0xe6bf79);
  if (wind) {
    const loop = w(lean + 2 * Math.cos(beat * 4), bank + 3 * Math.sin(beat * 4), shoulder + 9.68);
    line(raised, [loop[0] + 4, loop[1] + 2], 0.57, rope);
    g.ellipse(...loop, 8.06, 2.69).stroke({ width: 0.72, color: rope });
  }
  return right;
}

export function submitMounted(
  patrol: MountedPatrol,
  d: Dozer,
  visible: (x: number, y: number, z: number) => boolean,
  submit: (cmd: Cmd) => void,
) {
  for (const p of patrol.riders) {
    if (!visible(p.x, p.y, p.z)) continue;
    const pos = worldToScreen(p.x, p.y, p.z),
      speed = Math.hypot(p.vx, p.vy);
    const heading = Math.round((p.heading * 32) / tau),
      frame = Math.floor(p.stride * 20);
    const beat = Math.floor(((patrol.time * 1.87 + p.id) * 24) / tau) % 24;
    const jump = Math.round(Math.sin((Math.PI * p.hop) / JUMP_TIME) * 12) / 12;
    const bank = p.dodge > 0 ? p.side * 0.95 : 0;
    const linked = p.tether > 0;
    const end = worldToScreen(d.x, d.y, (d.elev ?? 0) + 0.44);
    const casting = p.cast > 0 || linked;
    const throwAt = !casting ? 0 : linked ? 1 : Math.max(0, 1 - p.cast / THROW_TIME);
    const rear =
      p.retreat && p.dodge ? Math.round(Math.sin(Math.PI * Math.min(1, p.retreat / 0.45)) * 10) / 10 : 0;
    const cast = p.cast;
    const run = (g: Graphics) => {
      const hand = drawHorse(
        g,
        p.id,
        (heading * tau) / 32,
        (frame * tau) / 20,
        (beat * tau) / 24,
        speed > 4.1,
        speed < 0.17,
        bank,
        jump,
        rear,
        cast,
        linked,
      );
      if (throwAt > 0) drawRope(g, hand, [end.x - pos.x, end.y - pos.y], throwAt, linked);
    };
    submit({
      key: 'mounted:' + p.id,
      mobile: true,
      offsetX: pos.x,
      offsetY: pos.y,
      alpha: p.retreat ? Math.min(1, (3.5 - p.retreat) * 1.9) : 1,
      depth: Math.max(
        depthKey(p.x, p.y, p.z) + 610,
        throwAt > 0 ? depthKey(d.x, d.y, d.elev ?? 0) + 2800 : -Infinity,
      ),
      version: [
        heading,
        frame,
        beat,
        bank,
        jump,
        rear,
        speed > 4.1,
        speed < 0.17,
        daylight().key,
        casting ? patrol.time : 0,
      ].join('/'),
      run,
    });
  }
}

function drawRope(g: Graphics, hand: Point, end: Point, amount: number, linked: boolean) {
  const x = hand[0] + (end[0] - hand[0]) * amount;
  const y = hand[1] + (end[1] - hand[1]) * amount - Math.sin(amount * Math.PI) * 10;
  for (const [width, color] of [
    [1.75, 0x452a1d],
    [0.94, rope],
  ]) {
    g.moveTo(...hand)
      .quadraticCurveTo((hand[0] + x) / 2, (hand[1] + y) / 2 + (linked ? 4 : 9), x, y)
      .stroke({ width, color });
    g.ellipse(x, y, linked ? 17 : 8, linked ? 7 : 3.28).stroke({ width, color });
  }
}
