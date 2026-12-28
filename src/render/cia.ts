import type { Graphics } from 'pixi.js';
import type { CiaDetail } from '../sim/cia';
import { depthKey, worldToScreen } from '../world/iso';
import { daylight, illuminate, type Daylight } from './lighting';
import { pose, type Point } from './streetPose';
import type { Cmd } from './WorldRenderer';

// The trip has four explicit skies. A thunderstorm or winter shadow doesn't
// turn on night emission. The two twilight settings leave just a trace.
export function agentEmission(sky: Daylight) {
  return sky === 'night' ? 1 : sky === 'early-morning' || sky === 'golden-hour' ? 0.04 : 0;
}

const tau = Math.PI * 2;
const phosphor = 0x49ffd1,
  edge = 0xb6ffe8;

function drawAgent(
  g: Graphics,
  id: number,
  angle: number,
  stride: number,
  run: boolean,
  call: number,
  glow: number,
) {
  const { point: w, oval, line, poly, shadow, near, c, s } = pose(g, angle, 1);
  const suit = illuminate(id ? 0x232a37 : 0x192232, 0.26),
    dark = 0x101722;
  const skin = illuminate(id ? 0x9d5c3a : 0xe7ad84, 0.23);
  const hair = id ? 0x211b23 : 0x362d2e;
  const lean = run ? 1.24 : 0.18;
  const bob = Math.abs(stride) * (run ? 0.96 : 0.39);
  const hip = 6.65 + bob,
    shoulder = hip + 5.12;
  const hx = lean * c,
    hy = -shoulder - 2.23;
  const head: Point = [hx, hy];
  shadow(3.55, 1.63, 14);

  // Paint the halo behind the same animated figure in its normal depth
  // layer. Close-scattered light on the pavement is wider than the rim.
  if (glow) {
    for (let i = 18; i > 0; i--) {
      const u = i / 18,
        alpha = glow * (1.04 - u) * 0.076;
      oval([hx * 0.5, -8.8], 4 + u * 12.5, 8 + u * 12, u > 0.64 ? 0x39d9dc : phosphor, alpha);
      oval([0, 0], 3.5 + u * 13, 1.6 + u * 4.8, 0x45ffc2, alpha * 0.74);
    }
  }
  const rim = (a: Point, b: Point, width: number) => {
    g.moveTo(...a)
      .lineTo(...b)
      .stroke({ width: width + 2.4, color: phosphor, alpha: glow * 0.23, cap: 'round' });
    g.moveTo(...a)
      .lineTo(...b)
      .stroke({ width: width + 0.82, color: edge, alpha: glow * 0.87, cap: 'round' });
  };
  const leg = (side: number, outline = false) => {
    const swing = stride * side,
      advance = swing * (run ? 4.2 : 2.55),
      height = Math.max(0, swing) * (run ? 2.4 : 0.83);
    const belt = w(0, side, hip);
    const knee = w(advance * 0.54 + Math.abs(stride) * 0.77, side * 1.05, hip * 0.5 + height * 0.7);
    const foot = w(advance, side * 1.17, 0.67 + height);
    if (outline) {
      rim(belt, knee, 1.95);
      rim(knee, foot, 1.58);
      rim(foot, w(advance + 0.94, side * 1.17, 0.56 + height), 1.23);
      return;
    }
    line(belt, knee, 2.03, suit);
    line(knee, foot, 1.65, dark);
    line(foot, w(advance + 0.94, side * 1.17, 0.56 + height), 1.23, 0x0b111b);
  };
  const arm = (side: number, outline = false) => {
    const radio = side === near ? call : 0;
    const swing = -stride * side * (run ? 3.32 : 1.95);
    const top = w(lean, side * 2.09, shoulder - 0.57);
    const elbow = w(swing * 0.46, side * (2.56 + radio * 0.65), shoulder - 3.1 + radio * 1.64);
    const wrist = w(swing + (0.32 + (run ? 2.16 : 0)), side * 2.48, hip + 0.15 + (run ? 2.44 : 0));
    const hand: Point = [
      wrist[0] * (1 - radio) + (hx + near * -s * 2.35) * radio,
      wrist[1] * (1 - radio) + (hy + 0.46) * radio,
    ];
    if (outline) {
      rim(top, elbow, 1.69);
      rim(elbow, hand, 1.5);
      return;
    }
    line(top, elbow, 1.74, suit);
    line(elbow, hand, 1.55, dark);
    const cuff: Point = [hand[0] * 0.74 + elbow[0] * 0.26, hand[1] * 0.74 + elbow[1] * 0.26];
    line(cuff, hand, 1.25, 0xcad5d6);
    oval(hand, 0.71, 0.7, skin);
  };

  const collar: Point = [hx, -shoulder];
  const left: Point = [hx - 2.32, collar[1] + 0.59],
    right: Point = [hx + 2.32, collar[1] + 0.59];
  const coat: Point[] = [
    left,
    collar,
    right,
    [1.94, -hip - 0.9],
    [2.24, -hip + 0.86],
    [0.35 * c, -hip + 0.41],
    [-2.27, -hip + 0.86],
    [-1.96, -hip - 0.9],
  ];
  if (glow) {
    // Draw every luminous edge first so overlapping limbs never leave
    // a bright seam across the jacket or the face.
    for (const side of [-1, 1]) {
      leg(side, true);
      arm(side, true);
    }
    g.poly(coat.flat()).stroke({ width: 1.06, color: edge, alpha: glow * 0.84 });
    oval(head, 4.14, 4.34, phosphor, glow * 0.27);
    oval(head, 2.74, 3.08, edge, glow * 0.88);
  }
  leg(-near);
  leg(near);
  arm(-near);
  poly(suit, ...coat);
  line([hx - 1.86, collar[1] + 0.56], [hx + 1.86, collar[1] + 0.56], 0.59, 0x475367);
  if (s > -0.23) {
    const tie = hx + c * 1.2,
      y = collar[1] + 0.31;
    poly(
      0x3e4c5a,
      [tie - 1.58, y],
      [tie + 1.55, y],
      [tie + 1.12, y + 1.55],
      [tie + 1.48, y + 1.66],
      [tie - 0.12 * c, y + 4.3],
      [tie - 1.44, y + 1.66],
      [tie - 1.07, y + 1.55],
    );
    poly(0xf0ede1, [tie - 1.26, y], [tie + 1.26, y], [tie - 0.17 * c, y + 3.56]);
    poly(
      id ? 0x435274 : 0x7d2432,
      [tie - 0.39, y + 0.52],
      [tie + 0.39, y + 0.52],
      [tie - 0.28 * c, y + 3.52],
    );
    oval([tie - 1.34, y + 1.95], 0.28, 0.44, 0xe4b56a);
  }

  oval(head, 2.19, 2.32, s > -0.5 ? skin : hair);
  const profile = hx + c * 0.75;
  if (s > -0.5) {
    const glasses: Point = [profile, hy + 0.12];
    line([profile - 1.6, hy - 0.15], [profile + 1.6, hy - 0.15], 0.76, dark);
    for (const side of [-1, 1]) {
      const x = glasses[0] + side * 0.87;
      oval([x, hy + 0.17], 0.82, 0.67, 0x0c1825);
      oval([x - 0.21, hy - 0.02], 0.34, 0.18, 0x7a9aa6);
      if (glow) oval([x, hy + 0.1], 0.73, 0.34, edge, glow);
    }
  }
  oval([hx - 0.25 * c, hy - 1.27], 2.27, 1.44, hair);
  if (id) oval([hx - 0.92 * c, hy - 1.93], 1.41, 1.08, hair);
  oval([hx - 0.5 - 0.25 * c, hy - 1.98], 1.54, 0.34, 0x78686a, 0.37);
  if (glow) oval([hx - 0.5 - 0.25 * c, hy - 2.15], 1.48, 0.32, edge, glow * 0.48);
  // A coiled wire and a hand to the ear take the place of a target marker.
  const ear: Point = [hx - s * near * 2.06, hy + 0.34];
  g.moveTo(...ear)
    .quadraticCurveTo(ear[0] - 0.46 * s * near, hy + 1.64, hx - s * near * 1.28, hy + 2.36)
    .stroke({ width: 0.32, color: 0xd3d2c9 });
  oval(ear, 0.5, 0.57, 0xeceae0);
  if (glow) oval(ear, 0.79, 0.76, phosphor, glow);
  arm(near);
}

export function submitAgents(
  detail: CiaDetail,
  sky: Daylight,
  visible: (x: number, y: number, z: number) => boolean,
  submit: (cmd: Cmd) => void,
) {
  const glow = agentEmission(sky);
  for (const p of detail.agents) {
    if (!visible(p.x, p.y, p.z)) continue;
    const { id } = p;
    const pos = worldToScreen(p.x, p.y, p.z);
    const heading = Math.round((p.heading * 24) / tau);
    const step = p.watch ? 0 : Math.floor(p.stride * 16);
    const run = p.evade > 0;
    const call = Math.round(Math.min(1, Math.max(0, (p.watch - 1.2) * 3.5)) * 6);
    submit({
      key: 'cia:' + id,
      mobile: true,
      offsetX: pos.x,
      offsetY: pos.y,
      depth: depthKey(p.x, p.y, p.z) + 310,
      version: [heading, step, run, call, glow, daylight().key].join('/'),
      run: (g) => drawAgent(g, id, (heading * tau) / 24, Math.sin((step * tau) / 16), run, call / 6, glow),
    });
  }
}
