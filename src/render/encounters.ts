import { pose, type Pose } from './streetPose';
import type { Creature, Encounter } from '../sim/encounters';
import { depthKey, worldToScreen } from '../world/iso';
import { daylight, illuminate } from './lighting';
import { shade } from './palette';
import type { Cmd } from './WorldRenderer';

const tau = Math.PI * 2;
const dark = 0x241d24;

const rags = [0x54406c, 0x6d343d, 0x253b4b, 0x335549, 0x5a5a61, 0x8c653e];
const skins = [0x88ae67, 0x8baf93, 0x88a967, 0x9eae73, 0x6e9e86];

function shambler(a: Pose, p: Creature, t: number, beat: number, stumble: boolean) {
  const { point: w, oval, line, poly, near, s } = a;
  const jacket = illuminate(rags[p.id % rags.length], 0.26);
  const skin = illuminate(skins[p.id % skins.length], 0.29);
  const pumpkin = p.id % 6 === 0;
  const walk = Math.sin(t),
    reach = stumble ? -2 : 1.8 + 0.6 * Math.cos(t);
  const h = stumble ? 8.5 : 10.8 + Math.abs(walk) * 0.52;
  const side = Math.sin(beat) * 0.68;
  const head = w(reach + 0.68, side, h + 2.92);
  a.shadow(3.8, 3.1, 10);
  if (pumpkin) oval(w(0, 0, 0), 5.8, 2.85, 0xff8122, 0.14);
  for (const sign of [-near, near]) {
    const k = sign * walk,
      hip = w(0, sign * 0.89, 5.45),
      knee = w(1.2 + k, sign, 2.7 + Math.max(0, k)),
      foot = w(k * 2.05, sign * 1.2, Math.max(0, k) * 1.32);
    const cloth = sign === near ? 0x3d3745 : 0x252331;
    line(hip, knee, 2.12, cloth);
    line(knee, foot, 1.51, sign === 1 && p.id % 2 ? skin : cloth);
    line(foot, w(1 + k * 2.05, sign * 1.2, Math.max(0, k) * 1.32), 1.42, dark);
  }
  const arms = (sign: number) => {
    const lift = sign === 1 ? -0.22 : 1.04;
    const shoulder = w(reach, sign * 2, h - 1);
    const elbow = w(reach + 2.59, sign * 2.24, h + lift - 1.55);
    const hand = w(reach + (stumble ? 2 : 5.72), sign * 2.5, h + lift - 0.75 + 0.6 * Math.sin(beat));
    line(shoulder, elbow, 1.94, shade(jacket, 0.85));
    line(elbow, hand, 1.33, shade(skin, sign === near ? 1 : 0.7));
    oval(hand, 0.99, 0.84, skin);
  };
  arms(-near);
  line(w(-0.24, 0, 5.8), w(reach, 0, h - 1), 4.75, jacket);
  poly(jacket, w(0, -2, 6.2), w(0.54, 0.38, 4.12), w(0.91, 1.94, 6.68));
  line(w(reach, -1.47, h), w(reach, 1.47, h), 1.34, shade(jacket, 1.3));
  line(
    w(reach + 1.56, 0, h - 0.32),
    w(reach + 1.74, 0.55, h - 2.31),
    1,
    p.id % 3 === 0 ? 0xa83c23 : 0xa5a38b,
  );
  arms(near);
  if (pumpkin) {
    oval(head, 3.52, 3.16, 0xb14111);
    oval(head, 2.88, 3.02, 0xf97715);
    oval(head, 1.52, 3.09, 0xff9420);
    line(w(reach + 0.68, side, h + 5.9), w(reach + 0.16, side, h + 6.98), 0.98, 0x4c5429);
    oval(head, 6.5, 6.2, 0xff9020, 0.074);
  } else {
    oval(head, 2.4, 2.73, shade(skin, 0.67));
    oval(w(reach + 1.28, side, h + 2.82), 2.27, 2.39, skin);
    if (p.id % 3 !== 1) oval(w(reach + 0.45, side, h + 4.93), 2.11, 1.05, 0x2e342f);
  }
  if (s > -0.8) {
    const f = reach + (pumpkin ? 2.93 : 2.61);
    for (const sign of [-1, 1]) {
      if (s < 0.46 && sign !== near) continue;
      const eye = w(f, side + sign * 0.88, h + 3.23 + s * 0.78);
      oval(eye, pumpkin ? 1.06 : 0.91, 0.89, dark);
      if (pumpkin) {
        const [x, y] = eye;
        poly(
          0xffff97,
          [x - a.k * 0.82, y + a.k * 0.49],
          [x, y - a.k * 0.9],
          [x + a.k * 0.82, y + a.k * 0.49],
        );
      } else oval(eye, 0.54, 0.47, 0xd4ff55);
    }
    const mouth = w(f + 0.25, side, h + 1.83 + s * 0.49);
    oval(mouth, pumpkin ? 1.53 : 1.02, 0.53, dark);
    if (pumpkin) {
      const [x, y] = mouth;
      line([x - a.k, y - 0.16], [x + a.k, y + 0.13], 0.45, 0xffea69);
      oval(mouth, 0.24, 0.19, dark);
    }
  }
}

export function bull(a: Pose, p: Pick<Creature,'id'>, t: number, beat: number, run: boolean, idle: boolean) {
  const { point: w, oval, line, poly, near, c } = a;
  const coat = illuminate(p.id === 3 ? 0x875537 : p.id === 0 ? 0x513327 : 0x634334, 0.22);
  const shadow = shade(coat, 0.61),
    light = shade(coat, 1.34),
    sock = illuminate(0xb69772, 0.26);
  const lift = run ? Math.max(0, Math.sin(t)) * 2.3 : Math.abs(Math.sin(t)) * 0.66;
  const back = 14 + lift,
    head = idle ? 14.8 + Math.sin(beat) * 4.2 : run ? 17.9 + Math.sin(t) * 1.12 : 19.3 + lift;
  const f = idle ? 15.5 : 14.62;
  a.shadow(11.6, 4.5, 15);
  function legs(side: number) {
    for (const front of [-1, 1]) {
      const cycle = run ? t + side * 0.55 + front * 1.19 : t + side * 0.92 + front * 1.78;
      const swing = idle ? side * front * 0.63 : Math.sin(cycle) * (run ? 6.8 : 3.45);
      const raised = idle ? 0 : Math.max(0, Math.cos(cycle));
      const x = front * 6.8;
      const foot = w(x + swing, side * 2.1, lift + raised * (run ? 3.8 : 1.86));
      const knee = w(
        x + swing * 0.45 + (front === -1 ? -2.24 : 1.34),
        side * 2.08,
        back - 8.5 + raised * 1.98,
      );
      const hip = w(x, side * 1.75, back - 0.83);
      line(hip, knee, 3.1, side === near ? coat : shadow);
      line(knee, foot, 1.7, side === near ? sock : shade(sock, 0.73));
      oval(foot, 1.41, 0.84, dark);
    }
  }
  legs(-near);
  line(w(-9, 0, back + 1.5), w(-11, 0, back), 1.92, shadow);
  line(w(-6.74, 0, back), w(6, 0, back), 10.83, shadow);
  line(w(-6.72, 0, back + 1), w(6.62, 0, back + 1.32), 9.57, coat);
  oval(w(5.6, 0, back + 3.05), 5.13, 4.35, coat);
  line(w(-6, 0, back + 5.45), w(5, 0, back + 6.26), 1.36, light);
  legs(near);
  line(w(5.68, 0, back + 2.1), w(f - 1.14, 0, head + 1.36), 6.43, shadow);
  line(w(7, 0, back + 3.75), w(f - 1.04, 0, head + 2.44), 4.84, coat);
  poly(shadow, w(f - 4.6, 0, head + 0.14), w(f - 3, 0, head - 6.1), w(f - 0.41, 0, head));
  const antler = illuminate(0xd2ad74, 0.34),
    rim = illuminate(0xf2d397, 0.33);
  function rack(side: number) {
    // A slight turn of the skull keeps the two palms separate in profile.
    // The far one is foreshortened and sits just behind the ear.
    const cant = (idle ? .25 : .15) + .08 * Math.sin(run ? t : beat);
    const q = (x: number, y: number, z: number) =>
      w(f+x+side*y*cant, side*y, head+z+.065*y*(side===near?-1:1));
    const palm = side===near ? antler : shade(antler,.75);
    const edge = side===near ? rim : shade(rim,.82);
    poly(0x432823, q(-1.6, 1, 2.5), q(-4.13, 4.82, 5.7), q(-0.4, 2.42, 3.39));
    if (p.id > 1) return;
    line(q(0.11, 1, 3.26), q(-0.49, 4.1, 6.35), 1.66, palm);
    poly(
      palm,
      q(-0.66, 3, 5.62),
      q(-4.92, 7.59, 6.4),
      q(-4.14, 9.65, 9.03),
      q(0.42, 10.33, 8.35),
      q(2.92, 8.66, 6.98),
      q(1.27, 5.61, 5.78),
    );
    for (let i = 0; i < 5; i++) {
      const a = -4.24 + i * 1.72;
      poly(
        edge,
        q(a - 0.69, 8.3, 7.24),
        q(a * 1.47, 11.12 - Math.abs(a) * 0.31, 11.3 + Math.cos(i * 2.42)),
        q(a + 0.85, 8.61, 7.35),
      );
    }
    line(q(1.5, 5.7, 6.22), q(4.09, 6.82, 7.54), 1.12, edge);
  }
  rack(-near);
  const muzzle = w(f + 4.15, 0, head - 1.73);
  line(w(f - 0.41, 0, head + 1.58), muzzle, 5.9, coat);
  oval(muzzle, 3.18, 2.86, light);
  oval(w(f + 5.11, 0, head - 2.22), 2.37, 1.66, shadow);
  oval(w(f + 5.68, near * 1.31, head - 1.92), 0.62, 0.48, dark);
  const eye = w(f + 1.06, near * 2.11, head + 1.37);
  oval(eye, 0.97, 0.83, 0x1e1317);
  oval([eye[0] + 0.31 * c, eye[1] - 0.27], 0.32, 0.27, 0xffe8c6);
  rack(near);
}

function raccoon(a: Pose, p: Creature, t: number, beat: number, run: boolean, idle: boolean) {
  const { point: w, line, oval, poly, near, s } = a;
  const grey = illuminate(p.id % 3 === 0 ? 0x847c72 : 0x77797d, 0.35),
    mask = 0x292832,
    cream = 0xe2d8c5;
  const body = 3.12 + Math.sin(t * 2) * 0.34;
  a.shadow(5.8, 3.1, 3.6);
  for (let j = 5; j >= 0; j--) {
    const h = body + 0.39 + j * 0.34 + Math.sin(beat + j * 0.4) * 0.73;
    oval(w(-3 - j * 1.25, j * 0.23, h), 1.84, 1.49, j % 2 ? mask : 0xb5aea0);
  }
  for (const side of [-near, near]) {
    for (const front of [-1, 1]) {
      const foot = front * side * Math.sin(t);
      line(
        w(front * 2, side, body - 0.41),
        w(front * 2.21 + foot * (run ? 2.4 : 1.09), side, 0.35 + Math.max(0, foot)),
        1.27,
        mask,
      );
    }
    if (side === -near) {
      line(w(-2, 0, body + 0.55), w(2, 0, body), 4.77, grey);
      oval(w(-1.42, 0, body + 2.03), 2.71, 1.14, shade(grey, 1.22));
    }
  }
  const h = idle ? 3.67 + 1.14 * Math.sin(beat) : body + 0.96;
  const head = w(4.33, 0, h);
  for (const side of [-1, 1]) {
    oval(w(3.7, side * 1.68, h + 1.91), 1.02, 1.15, cream);
    oval(w(4, side * 1.68, h + 1.96), 0.68, 0.78, mask);
  }
  oval(head, 2.9, 2.53, grey);
  if (s > -0.65) {
    oval(w(5.9, 0, h), 2.51, 1.97, cream);
    for (const side of [-1, 1]) {
      if (s < 0.51 && side !== near) continue;
      const eye = w(5.84, side * 1.29, h + 0.24);
      poly(
        mask,
        w(5.89, 0, h + 0.58),
        w(5.42, side * 2.65, h + 1.01),
        w(5.42, side * 2.51, h - 0.82),
        w(6.6, 0, h - 0.82),
      );
      oval(eye, 0.88, 0.77, mask);
      oval(eye, 0.31, 0.31, 0xfaf4dc);
    }
    oval(w(7.2, 0, h - 0.61), 0.79, 0.6, dark);
  }
}

export function submitEncounter(
  event: Encounter,
  visible: (x: number, y: number, z: number) => boolean,
  submit: (cmd: Cmd) => void,
) {
  for (const p of event.members) {
    if (!visible(p.x, p.y, p.z)) continue;
    const at = worldToScreen(p.x, p.y, p.z);
    const angle = Math.round((p.heading * 24) / tau),
      idle = p.vx * p.vx + p.vy * p.vy < 0.03;
    const frame = idle ? 0 : Math.floor(p.stride * 16);
    const beat = Math.floor(((event.age * 1.85 + p.phase) * 12) / tau) % 12;
    const stumble = p.stagger > 0,
      run = event.running;
    submit({
      key: 'encounter:' + event.kind + ':' + p.id,
      mobile: true,
      offsetX: at.x,
      offsetY: at.y,
      alpha: event.alpha,
      depth: depthKey(p.x, p.y, p.z) + (event.kind === 'moose' ? 540 : 270),
      version: [angle, frame, beat, run, idle, stumble, daylight().key].join('/'),
      run: (g) => {
        const a = pose(g, (angle * tau) / 24, p.scale),
          t = (frame * tau) / 16,
          b = (beat * tau) / 12;
        if (event.kind === 'zombie') shambler(a, p, t, b, stumble);
        else if (event.kind === 'moose') bull(a, p, t, b, run, idle);
        else raccoon(a, p, t, b, run, idle);
      },
    });
  }
}
