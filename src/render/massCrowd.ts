import type { Graphics } from 'pixi.js';
import { ISO_W, ISO_H, ISO_Z } from '../game/constants';
import { Condition, type MassCrowd } from '../sim/massCrowd';
import { depthKey } from '../world/iso';
import { illuminate } from './lighting';
import { shade } from './palette';
import { solidFace, type FaceGraphics } from './solidFace';
import type { Cmd } from './WorldRenderer';

const jackets = [
  0x2b6992, 0xe64f37, 0xefaf32, 0x458774, 0x384265, 0xf5edd6, 0x923956, 0xc97136, 0x46ada4, 0xa886c1,
  0x354b61, 0x758149,
];
const skin = [0xffcb99, 0xca8258, 0x87492f, 0xe6966a, 0x69382f, 0xe5946b];
const hair = [0x3c2927, 0x212532, 0x955233, 0xe6b665, 0x483737, 0x31272f, 0xc9b8a8];
const moss = [0x4c644f, 0x524963, 0x3d5954, 0x6e604b, 0x35334a];
const ink = 0x262334;

function rect(g: Graphics, x: number, y: number, w: number, h: number, color: number, alpha = 1) {
  solidFace(g, x, y, x + w, y, x, y + h, color, alpha);
}

function oval(g: FaceGraphics, x: number, y: number, w: number, h: number, color: number, alpha = 1) {
  if (g.overviewFaces) g.overviewFaces.ellipse(x, y, w, h, color, alpha);
  else g.ellipse(x, y, w, h).fill({ color, alpha });
}

function limb(g: FaceGraphics, x: number, y: number, u: number, v: number, width: number, color: number) {
  if (g.overviewFaces) g.overviewFaces.segment(x, y, u, v, width, color, 1, false);
  else g.moveTo(x, y).lineTo(u, v).stroke({ width, color });
}

function placard(g: Graphics, style: number, x: number, y: number, lean: number, detail: number) {
  const red = 0xd93c2f;
  solidFace(g, x - 0.57, y, x + 0.57, y, x + lean - 0.57, y - 10, 0x89502c);
  x += lean;
  y -= 11;
  rect(g, x - 6, y - 3.4, 12, 8.3, 0x65382d);
  rect(g, x - 6, y - 4, 11.5, 8, style === 3 ? red : 0xfff0c9);
  if (detail === 0) return rect(g, x - 4, y - 1, 8, 2, style === 3 ? 0xffefc1 : red);
  if (style === 1) {
    // Hand-painted NO.
    rect(g, x - 4.8, y - 2.5, 1.3, 5, red);
    rect(g, x - 1.8, y - 2.5, 1.3, 5, red);
    solidFace(g, x - 4.6, y - 2.5, x - 3.4, y - 2.5, x - 1.9, y + 2.5, red);
    rect(g, x + 0.4, y - 2.5, 4.2, 5, red);
    rect(g, x + 1.6, y - 1.4, 1.8, 2.8, 0xfff0c9);
  } else if (style === 2) {
    rect(g, x - 1, y - 1, 1.7, 4, 0x674430);
    rect(g, x - 3.6, y - 1.6, 6.8, 2.7, 0x297143);
    rect(g, x - 2.1, y - 3, 3.8, 2.4, 0x58a354);
  } else if (style === 3) {
    rect(g, x - 1, y - 2.9, 1.7, 3.6, 0xffffe2);
    rect(g, x - 1, y + 1.3, 1.7, 1.6, 0xffffe2);
  } else {
    rect(g, x - 3.4, y - 2.3, 2.6, 2, red);
    rect(g, x + 0.1, y - 2.3, 2.6, 2, red);
    rect(g, x - 3.4, y - 0.8, 6.1, 1.7, red);
    rect(g, x - 2.5, y + 0.8, 4.3, 1, red);
    rect(g, x - 1.5, y + 1.8, 2.2, 1, red);
  }
}

function draw(g: Graphics, m: MassCrowd, i: number, detail: number) {
  const n = m.outfit[i],
    state = m.condition[i];
  const dead = state === Condition.Undead,
    turning = state === Condition.Exposed;
  const pumpkin = dead && n % 13 === 0;
  const coat = illuminate(dead ? moss[n % 5] : jackets[n % jackets.length], 0.3);
  const face = turning
    ? 0xdcff86
    : pumpkin
      ? 0xf88425
      : illuminate(dead ? 0x95bd63 : skin[(n >>> 4) % 6], 0.33);
  const cap = !dead && (n >>> 11) % 6 === 0;
  const locks = cap ? coat : hair[(n >>> 10) % 7];
  const h = 15.1 + (n >>> 30) * 0.58;
  const phase = m.time * 3 + (n & 15);
  const speed = Math.min(1, Math.abs(m.vx[i]) + Math.abs(m.vy[i]));
  const dir = speed > 0.2 ? (m.vx[i] > m.vy[i] ? 1 : -1) : n & 1 ? 1 : -1;
  const fly = m.lift[i];
  const run = !dead && !!m.panic[i];
  const gait = Math.sin(m.stride[i] * 6.28) * speed;
  const swing = gait * (run ? 3.6 : 2.35),
    up = fly * ISO_Z;
  const hip = -up - 6.4 - Math.abs(gait) * 0.9;
  const tilt = (dead ? 1.3 : run ? 1 : 0.17) * dir + fly * 4 * dir;
  const head = -up - h + (hip + up + 6.4) * 0.8 + 0.26 * Math.sin(phase) + (turning ? 1.6 : 0);
  const leg = dead ? 0x383043 : 0x2e394d;
  const hand = tilt + dir * (dead ? 6.9 : 3.4 - swing);
  const wave = m.sign[i] && !m.toss[i];
  const arm = dead
    ? head + 5.5 + Math.sin(phase)
    : wave
      ? head + 4
      : run
        ? head + 7 + 1.2 * gait
        : hip + 0.45;
  if (detail === 2) oval(g, 0, 0, 4.25, 1.72, 0x1b1821, 0.36);
  else solidFace(g, -4, -0.7, 2, -2, -1.4, 1.7, 0x171929, 0.29);
  if (detail === 0) {
    rect(g, -1.8, hip, 3.7, 5.9, leg);
    rect(g, tilt - 2.65, head + 3, 5.3, 7.1, coat);
    rect(g, tilt - 2.1, head, 4.2, 4.4, face);
    if (dead) rect(g, tilt, head + 5, dir * 6, 1.8, face);
  } else {
    for (let s = -1; s <= 1; s += 2) {
      const foot = s * (1.3 + swing),
        y = -up - 1.3 - Math.max(0, gait * s) * 1.2;
      const cloth = s === 1 ? leg : shade(leg, 0.8);
      if (detail === 2) {
        const knee = foot * 0.55 + dir * Math.abs(gait) * (run ? 1.68 : 0.5),
          bend = hip * 0.5 + y * 0.5;
        limb(g, s, hip, knee, bend, 2.1, cloth);
        limb(g, knee, bend - 0.48, foot, y + 0.75, 1.8, cloth);
        oval(g, foot + dir * 0.45, y + 0.65, 1.47, 0.78, n % 5 === 1 ? 0xe2dfc7 : ink);
      } else limb(g, s, hip, foot, y + 1.1, 1.93, cloth);
    }
    const far = tilt + dir * (dead ? 5.4 : -3 + swing);
    const ay = dead || fly || turning ? head + 3.4 : hip - 0.4;
    limb(g, tilt - dir * 1.95, head + 5, far, ay + 0.4, 1.85, shade(coat, 0.73));
    rect(g, far - 1, ay - 0.45, 1.9, 1.9, face);
    solidFace(g, tilt - 2.75, head + 4, tilt + 2.75, head + 4, -2.75, hip + 0.2, coat);
    solidFace(g, tilt - 2.75, head + 4, tilt - 1.1, head + 4, -2.75, hip + 0.2, shade(coat, 0.72));
    if (detail === 2) {
      limb(g, tilt - 2.1, head + 4.68, tilt + 2.2, head + 4.68, 1.19, shade(coat, 1.33));
      if (!dead && n % 3 === 1) rect(g, tilt - 2.15, head + 6.53, 4.32, 0.81, 0xf9edd1);
      const elbow = tilt + dir * (dead ? 4 : 2.85 - 0.65 * swing);
      const bend = dead ? arm + 1 : head + 7.7;
      limb(g, tilt + dir * 1.8, head + 5, elbow, bend, 1.95, shade(coat, 0.89));
      limb(g, elbow, bend, hand, arm + 0.63, 1.52, dead ? face : coat);
    } else limb(g, tilt + dir * 1.8, head + 5, hand, arm + 0.6, 1.97, coat);
    rect(g, hand - 1, arm - 0.75, 2, 2, face);
    const x = tilt + (turning ? Math.sin(phase * 12) * 1.35 : 0);
    if (detail === 2) {
      const y = head + 2.52;
      if (pumpkin) {
        oval(g, x, y, 3.32, 3.1, 0xb14111);
        oval(g, x + 0.3, y, 2.8, 2.9, 0xfa7e14);
        oval(g, x + 0.4, y, 1.48, 2.95, 0xff9725);
        limb(g, x, y - 2.65, x - 0.62, y - 3.9, 1, 0x45552b);
      } else {
        oval(g, x, y, 2.27, 2.51, dead ? shade(face, 0.69) : locks);
        oval(g, x + dir * 0.78, y + 0.6, dead ? 2.18 : 1.82, dead ? 2.31 : 1.97, face);
        oval(g, x, y - 1.25, 2.31, dead ? 0.97 : 1.53, locks);
        if (cap) oval(g, x + dir * 1.53, y - 0.66, 2.19, 0.68, shade(locks, 0.8));
        if (!dead && !cap && n % 5 === 0) oval(g, x - dir * 1.83, y - 2.02, 1.31, 1.22, locks);
        oval(g, x - 0.48, y - 1.81, 1.44, 0.46, shade(locks, 1.35));
      }
      oval(g, x + dir * 1.68, y + 0.23, dead ? 0.83 : 0.35, dead ? 0.92 : 0.36, ink);
      if (dead) {
        oval(g, x + dir * 1.72, y + 0.25, 0.41, 0.47, pumpkin ? 0xffeb71 : 0xcfea7b);
        rect(g, x + dir * 1.1, y + 1.57, dir * 1.23, 0.62, ink);
      }
      if (turning) oval(g, x, y, 5.72, 5.72, 0xc8ff67, 0.36);
    } else {
      rect(g, x - 2.4, head, 4.9, 5.2, face);
      rect(g, x - 2.45, head - 0.45, 5, 1.9, pumpkin ? 0x497237 : locks);
      rect(g, x - 2.45 * dir, head + 1, 1.4 * dir, 2.45, locks);
      if (cap) rect(g, x, head + 0.82, dir * 3.65, 1, locks);
      if (dead) {
        rect(g, x + 0.92 * dir, head + 2.05, dir * 1.03, 1.04, dead ? 0xf8fb89 : ink);
        if (dead) rect(g, x + 0.22 * dir, head + 3.8, dir * 1.75, 0.87, ink);
      }
      if (turning) rect(g, x - 3, head - 2.4, 6, 1.1, 0xc4ff68, 0.86);
    }
  }
  if (wave) placard(g, m.sign[i], hand, arm + 2, 1.05 * Math.sin(phase), detail);
  if (m.toss[i]) {
    const t = 1 - m.toss[i] / 0.81;
    placard(g, m.sign[i], dir * 10 * t, -6 - 72 * t * (1 - t), 7 * Math.sin(t * 7), detail);
  }
}

type Piece = Cmd & { detail: number };
const commands = new WeakMap<MassCrowd, Piece[]>();
// Stable draw callbacks and direct mesh faces avoid one Graphics object and
// multiple new paths per person per frame. Depth still interleaves with cars.
export function submitCrowd(
  m: MassCrowd,
  zoom: number,
  visible: (x: number, y: number, z: number) => boolean,
  submit: (cmd: Cmd) => void,
) {
  let pool = commands.get(m);
  if (!pool) commands.set(m, (pool = []));
  const detail = zoom < 0.82 ? 0 : zoom < 1.65 ? 1 : 2;
  for (let i = 0; i < m.count; i++) {
    const state = m.condition[i];
    if (state === Condition.Gone) continue;
    const x = m.x[i],
      y = m.y[i],
      z = m.z[i];
    if (!visible(x, y, z)) continue;
    let c = pool[i];
    if (!c) {
      c = { mobile: true, depth: 0, detail, run: (g) => draw(g, m, i, c.detail) };
      pool[i] = c;
    }
    c.detail = detail;
    c.depth = depthKey(x, y, z) + 310;
    c.offsetX = (x - y) * ISO_W;
    c.offsetY = (x + y) * ISO_H - z * ISO_Z;
    c.alpha = state === Condition.Civilian ? 1 : m.fade;
    submit(c);
  }
}
