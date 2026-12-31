import type { Graphics } from 'pixi.js';
import type { LegendRun, Animal } from '../sim/legends';
import { ISO_W, ISO_H, ISO_Z } from '../game/constants';
import { depthKey, worldToScreen } from '../world/iso';
import { pose, type Pose, type Point } from './streetPose';
import { illuminate } from './lighting';
import { shade } from './palette';
import type { Cmd } from './WorldRenderer';

const dark = 0x241c20,
  cream = 0xffedbc,
  amber = 0xffc141;
const tau = Math.PI * 2;
export function bison(a: Pose, p: Pick<Animal,'id'|'speed'|'stride'>, t: number) {
  const { point: w, near, oval, line, poly, s, c } = a;
  const fur = illuminate(p.id % 2 ? 0x82452c : 0x975335, 0.44),
    mane = shade(fur, 0.55),
    ruff = shade(fur, 0.76);
  const run = Math.min(1, p.speed * 0.45),
    h = 10.4 + Math.sin(p.stride * 2) * run * 0.72;
  a.shadow(15, 5.3, 13);
  const feet = (side: number) => {
    for (const fore of [-1, 1]) {
      const v = Math.sin(p.stride + side * fore * 1.56) * run;
      const f = fore * 7.45,
        y = side * 3.11;
      const hip = w(f, y, h - 0.6),
        knee = w(f + v * 1.64 - fore * 1.25, y, 5.1 + v),
        hoof = w(f + v * 4.2, y, 0.82 + Math.max(0, v) * 2.3);
      line(hip, knee, 4.28, side === near ? ruff : mane);
      line(knee, hoof, 2.46, mane);
      oval(hoof, 1.96, 1.11, dark);
    }
  };
  feet(-near);
  line(w(-10, 0, h + 2.1), w(-14, Math.sin(t * 3) * 1.8, h - 2.85), 1.17, mane);
  oval(w(-14, Math.sin(t * 3) * 1.8, h - 3.6), 1.16, 1.93, dark);
  line(w(-8, 0, h), w(6.3, 0, h + 0.56), 11.65, fur);
  oval(w(-6.66, 0, h + 3.1), 5.02, 2.01, shade(fur, 1.22));
  feet(near);
  oval(w(4.7, 0, h + 2.3), 7.88, 8.26, ruff);
  oval(w(5, 0, h + 6), 6.68, 4.32, fur);
  oval(w(5, 0, h + 7.9), 4.7, 1.74, shade(fur, 1.3));
  for (let i = 0; i < 6; i++) {
    const f = i * 1.61 + 0.6;
    poly(
      i % 2 ? ruff : mane,
      w(f - 1.3, near * 4.1, h),
      w(f + 1.3, near * 4.1, h),
      w(f + 0.58, near * 4.25, h - 5.9 - (i % 3)),
    );
  }
  const nod = h - 0.24 + Math.sin(t * 2.15 + p.id) * 0.52;
  const horn = (side: number) => {
    line(w(11.6, side * 3.6, nod + 1.7), w(11.6, side * 6.15, nod + 3.7), 1.8, cream);
    poly(
      cream,
      w(10.7, side * 6.1, nod + 3.22),
      w(12.35, side * 6.33, nod + 3.21),
      w(10.9, side * 6.76, nod + 6.16),
    );
  };
  horn(-near);
  oval(w(10.28, 0, nod), 6.3, 6.68, mane);
  oval(w(10.74, 0, nod + 3.32), 5.52, 3.7, shade(ruff, 1.08));
  horn(near);
  if (s > -0.8) {
    oval(w(13.5, 0, nod - 4.56), 2.63, 3.5, mane);
    oval(w(14.83, 0, nod - 2.04), 3.97, 2.93, dark);
    for (const k of [-1, 1]) {
      if (s < 0.38 && c * k < 0) continue;
      oval(w(15.17, k * 1.48, nod - 1.73), 0.76, 0.55, 0x775346);
      oval(w(13.19, k * 3.87, nod + 1.3), 0.86, 0.82, 0xeba144);
    }
  }
}

function goose(a: Pose, p: Animal, t: number, gold: boolean) {
  const { point: w, oval, line, poly, near } = a;
  const chick = p.id > 0 && !gold;
  const wing = gold ? 0xe09918 : chick ? 0xbd8c36 : 0x725743;
  const down = gold ? 0xffda50 : chick ? 0xffd775 : 0xe1c8a0;
  const flap = Math.sin(t * 13),
    bob = Math.sin(p.stride) * 0.58;
  const h = 4.45 + Math.abs(bob) * 0.62 + p.lift * ISO_Z;
  a.shadow(6.45, 2.82, 6);
  if (gold) oval(w(0, 0, h + 3), 13 + flap, 12 + flap, 0xffd952, 0.18);
  for (const k of [-1, 1]) {
    const foot = w(k * 1.65 * Math.sin(p.stride), k * 1.26, 0.71 + Math.max(0, k * bob) + p.lift * ISO_Z);
    line(w(0, k, h), foot, 1.12, 0xbb6423);
    oval(foot, 1.42, 0.72, 0xe38b29);
  }
  const flying = (side: number) => {
    const tip = w(-3, side * 13, h + flap * 6.64);
    poly(wing, w(2, side * 1.5, h + 1), tip, w(-6, side * 4, h));
    line(w(1, side * 2, h + 1.6), tip, 1.72, down);
  };
  if (p.lift) flying(-near);
  poly(dark, w(-3, -2, h), w(-8, 0, h + 2.62), w(-3, 2, h));
  oval(w(-1, 0, h), 6.32, 3.77, down);
  oval(w(-1.7, 0, h + 1.44), 5.75, 2.74, wing);
  line(w(-4.1, near * 1.61, h + 2.41), w(1, near * 1.75, h + 2.34), 1.23, shade(wing, 1.47));
  if (p.lift) flying(near);
  const neck = chick ? down : gold ? amber : 0x25282d;
  const head = h + (chick ? 5.22 : 9.74) + bob + 0.48 * Math.sin(t * 3 + p.id);
  line(w(3.5, 0, h + 1), w(3.22, 0, head - 0.42), 2.87, neck);
  oval(w(4.34, 0, head), 2.48, 2.41, neck);
  if (!chick) oval(w(4.15, near * 1.79, head - 0.59), 1.39, 0.94, gold ? 0xfff9bd : 0xfff2d7);
  line(w(5.85, 0, head - 0.06), w(8.23, 0, head - 0.52), 1.59, chick || gold ? 0xe86b15 : dark);
  oval(w(5.21, near * 1.67, head + 0.54), 0.61, 0.63, chick || gold ? dark : 0xffe490);
  if (gold)
    for (let i = 0; i < 4; i++) {
      const u = t * 2 + i * 1.57,
        r = 1.53 + Math.sin(t * 7 + i) * 0.84;
      const x = Math.cos(u) * 11,
        y = -h - 4 + Math.sin(u) * 9;
      line([x - r, y], [x + r, y], 0.74, 0xfffbca);
      line([x, y - r], [x, y + r], 0.73, 0xfffbca);
    }
}

export function gator(a: Pose, p: Pick<Animal,'speed'|'stride'>, t: number, awake: boolean) {
  const { point: w, line, oval, poly, near } = a;
  const hide = illuminate(0x427147, 0.55),
    ridge = 0x8ba942,
    belly = 0xe2cb7e;
  const sway = Math.sin(t * 2.45 + p.stride * 0.37) * 3.78;
  a.shadow(21, 6.7, 5);
  let base = w(-7, 0, 3.55);
  for (let j = 0; j < 8; j++) {
    const f = -10 - j * 2.18,
      y = sway * (j / 5) ** 2;
    const tip = w(f, y, 3.35 - j * 0.29);
    line(base, tip, 7.4 - 0.92 * j, hide);
    poly(ridge, w(f + 2, y, 5.45 - j * 0.46), w(f + 1, y, 8.02 - j * 0.6), w(f - 0.62, y, 5.21 - j * 0.52));
    base = tip;
  }
  for (const side of [-near, near]) {
    for (const front of [-1, 1]) {
      const stride = p.speed ? Math.sin(p.stride * front * side) : 0;
      line(w(6 * front, side * 2, 3), w(front * 7 + stride * 2, side * 6, 1.4), 2.84, hide);
      line(
        w(front * 7 + stride * 2, side * 6, 1.4),
        w(front * 7 + stride * 2 + 1.5, side * 7.4, 0.82),
        1.9,
        0x283e29,
      );
    }
    if (side === -near) {
      line(w(-6, 0, 2.8), w(7, 0, 2.8), 8.5, belly);
      line(w(-6, 0, 4.28), w(7, 0, 4.28), 9.44, hide);
      for (let j = -3; j <= 3; j++)
        for (const side of [-1, 1]) oval(w(2.27 * j, side * 1.76, 8.56), 1.05, 1.18, ridge);
    }
  }
  const jaw = awake ? 1.9 + 1.4 * Math.sin(t * 6) : 0.21;
  line(w(8, 0, 3), w(19, 0, 2.6), 4.81, belly);
  line(w(9, 0, 4), w(19.52, 0, 3.68), 3.52, 0x5a231d);
  for (let j = 0; j < 5; j++) {
    const f = 10.2 + j * 2.1;
    poly(
      cream,
      w(f, near * 2.28, 5.2 + jaw),
      w(f + 1.45, near * 2.28, 5.2 + jaw),
      w(f + 0.76, near * 2.28, 3.54 + jaw),
    );
  }
  line(w(8, 0, 5.25), w(19, 0, 5.33 + jaw), 4.92, hide);
  for (const side of [-1, 1]) {
    oval(w(10, side * 2.87, 7.36), 1.93, 2.25, hide);
    oval(w(10.2, side * 3.22, 7.44), 1.15, awake ? 1.34 : 0.32, 0xffc836);
    if (awake) oval(w(10.51, side * 3.5, 7.44), 0.39, 1.03, dark);
    oval(w(19.62, side * 1.6, 7.15 + jaw), 0.74, 0.68, 0x253326);
  }
}
function sasquatch(a: Pose, p: Animal, t: number) {
  const { point: w, oval, line, poly, near, s } = a;
  const chest = 0x673720,
    fur = 0x46271e,
    bronze = 0xb07746;
  const swing = Math.sin(p.stride) * Math.min(1, p.speed * 0.6);
  const h = 17.7 + Math.abs(swing) * 1.32 + Math.sin(t * 3) * 0.41;
  a.shadow(7.4, 6.5, 21);
  for (const side of [-near, near]) {
    const foot = w(side * swing * 5.6, side * 2.71, 1.79 + Math.max(0, side * swing) * 2.88);
    line(w(0, side * 2.14, h - 3), foot, 5.38, side === near ? chest : fur);
    oval(foot, 3.97, 1.87, fur);
    for (let i = 0; i < 3; i++) oval([foot[0] + (i - 1) * 1.45, foot[1] + 1.27], 0.72, 0.78, bronze);
  }
  line(w(-0.3, 0, h - 4.32), w(0.17, 0, h + 4.14), 12.75, chest);
  oval(w(0.28, 0, h + 4.28), 9.03, 5.77, fur);
  oval(w(2.6, 0, h + 3.06), 5.86, 5.5, 0x8e502e);
  for (const side of [-near, near]) {
    const shoulder = w(0.4, side * 6.58, h + 4.2),
      elbow = w(-2.65 - 2 * side * swing, side * 8, h - 2);
    const fist = w(
      1.57 - side * swing * 6.3,
      side * 8.7,
      h - 8.56 + Math.abs(swing * 3) + Math.sin(t * 2.45) * 0.5,
    );
    line(shoulder, elbow, 5.05, chest);
    line(elbow, fist, 4.78, fur);
    oval(fist, 2.3, 2.7, bronze);
    for (let j = 0; j < 3; j++)
      poly(
        shade(chest, 1.35),
        [shoulder[0] - 2 + j, shoulder[1] - 1],
        [shoulder[0] + 0.8 + j, shoulder[1] - 1],
        [shoulder[0] + j - 1, shoulder[1] + 3.55],
      );
  }
  oval(w(1, 0, h + 9.38), 5.23, 6.94, fur);
  if (s > -0.83) {
    oval(w(3.73, 0, h + 8.36), 4.41, 4.58, bronze);
    for (const side of [-1, 1]) {
      if (s < 0.25 && side !== near) continue;
      line(w(4.86, side * 0.5, h + 10.6), w(4.34, side * 3.19, h + 11.6), 1.47, fur);
      oval(w(5.41, side * 1.85, h + 9.54), 0.81, 0.82, 0xffde62);
    }
    oval(w(6.2, 0, h + 8.22), 1.83, 1.18, 0x291c1d);
    line(w(5.86, -1.36, h + 6.37), w(5.86, 1.36, h + 6.37), 0.83, fur);
  }
}

function moth(a: Pose, p: Animal, t: number) {
  const { oval, line, poly } = a;
  const flap = Math.sin(t * 9.2),
    h = -p.lift * ISO_Z - 5;
  oval([0, 0], 14, 5, 0x251722, 0.3);
  oval([0, h], 26, 24, 0xd42b36, 0.12);
  for (const k of [-1, 1]) {
    const tip: Point = [k * (30.4 + flap * 3), h - 13 - flap * 13];
    const outer: Point = [k * 22, h + 5 - flap * 9];
    poly(0x1e182e, [0, h - 4], [k * 13, h - 16 - flap * 11], tip, outer, [k * 10, h + 7], [k * 4, h + 3]);
    poly(
      0x472540,
      [k * 4, h - 5],
      [k * 13, h - 13 - flap * 11],
      [tip[0] * 0.91, tip[1] + 2],
      [k * 18, h - 2 - flap * 6],
    );
    poly(0x211729, [k * 2, h + 1], outer, [k * 17, h + 14 - flap * 4], [k * 9, h + 9], [k * 7, h + 17]);
    line([k * 4, h - 4], [k * 12, h - 15 - flap * 11], 1.9, 0x8a384c);
    line([k * 12, h - 15 - flap * 11], tip, 1.32, 0xc15055);
    const eye: Point = [k * 17, h - 6 - flap * 9];
    oval(eye, 4.29, 3.7, 0x21172d);
    oval(eye, 2.67, 2.45, 0xae2b34);
    oval(eye, 1.09, 1.44, 0x230f21);
    line([k * 2, h + 4], [k * 4, h + 13], 1.72, dark);
    line([k * 2, h - 8], [k * 6.6, h - 16.9], 0.87, 0xf49573);
    line([k * 6.6, h - 16.9], [k * 8.7, h - 17.8], 0.64, amber);
  }
  oval([0, h + 1.3], 4.87, 9.37, 0x291936);
  oval([0, h - 6], 5.39, 4.92, 0x15101e);
  for (const k of [-1, 1]) {
    oval([k * 2.51, h - 6], 7, 6, 0xff0614, 0.23);
    oval([k * 2.51, h - 6], 2.14, 2.45, 0xff2227);
    oval([k * 2.51, h - 6], 0.91, 1.35, 0xffebae);
  }
}

function ring(g: Graphics, r: number, color: number, t: number) {
  const x = r * ISO_W * Math.SQRT2,
    y = r * ISO_H * Math.SQRT2;
  g.ellipse(0, 0, x, y).fill({ color, alpha: 0.082 }).stroke({ color: 0x22222c, width: 3.4, alpha: 0.5 });
  g.ellipse(0, 0, x, y).stroke({ color, width: 1.64, alpha: 0.92 });
  const pulse = 1 + 0.06 * Math.sin(t * 3);
  for (let i = 0; i < 16; i++) {
    const angle = (tau * i) / 16 + t * 0.14;
    g.moveTo(x * Math.cos(angle) * 0.92 * pulse, y * Math.sin(angle) * 0.92 * pulse)
      .lineTo(x * Math.cos(angle + 0.2) * 0.92 * pulse, y * Math.sin(angle + 0.2) * 0.92 * pulse)
      .stroke({ color, width: 2, alpha: 0.86 });
  }
}

function tracks(g: Graphics, k: number, current: boolean) {
  for (const side of [-1, 1]) {
    const x = side * 6,
      y = side * 4;
    const paint = current ? 0xffd363 : 0x956634;
    g.ellipse(x, y + 1, 3.98, 6.1).fill(0x3b241a);
    g.ellipse(x, y, 3.26, 5.41).fill(paint);
    for (let j = -2; j <= 2; j++)
      g.circle(x + j * 1.94, y - 7 + Math.abs(j) * 0.38, 1.27 - j * side * 0.13).fill(paint);
  }
  if (current) ring(g, 0.91, amber, k);
}

export function submitLegend(
  run: LegendRun,
  visible: (x: number, y: number, z: number, radius?: number, height?: number) => boolean,
  submit: (cmd: Cmd) => void,
) {
  if (!run.visible) return;
  const t = run.age;
  const place = (
    p: { x: number; y: number },
    z: number,
    draw: (g: Graphics) => void,
    alpha = 1,
    offset = -4600,
  ) => {
    // Include the full footprint of pens and the flight of an airborne visitor.
    if (!visible(p.x, p.y, z, offset < 0 ? 3.5 : 1.6, run.kind === 'moth' ? 8 + run.after * 3.2 : 3.6))
      return;
    const at = worldToScreen(p.x, p.y, z);
    submit({
      mobile: true,
      offsetX: at.x,
      offsetY: at.y,
      alpha,
      depth: depthKey(p.x, p.y, z) + offset,
      run: draw,
    });
  };
  if (run.active && run.kind === 'bigfoot') {
    for (let i = 0; i < run.marks.length; i++) {
      const p = run.marks[i],
        field = run.field;
      place(
        p,
        field.height(field.cell(p.x, p.y)),
        (g) => tracks(g, t, i === run.phase),
        i < run.phase ? 0.31 : 1,
      );
    }
  } else if (run.active && run.contract && run.marker && run.kind !== 'moth') {
    const p = run.marker,
      f = run.field,
      r = run.kind === 'goose' ? 2.24 : run.kind === 'bison' ? 3.25 : run.phase ? 3.15 : 1.26;
    place(p, f.height(f.cell(p.x, p.y)), (g) => ring(g, r, run.kind === 'gator' ? 0x5cdeff : amber, t));
  }
  for (const p of run.animals) {
    place(
      p,
      p.z,
      (g) => {
        const a = pose(g, p.heading, p.scale);
        switch (run.kind) {
          case 'bison':
            bison(a, p, t);
            break;
          case 'goose':
            goose(a, p, t, run.gold === p);
            break;
          case 'gator':
            gator(a, p, t, !!run.phase);
            break;
          case 'bigfoot':
            sasquatch(a, p, t);
            break;
          case 'moth':
            moth(a, p, t);
        }
        if (run.flash > 0 && (p.id === 0 || p === run.gold)) {
          const lift = p.lift * ISO_Z + 10,
            r = 36 - run.flash * 46;
          g.circle(0, -lift, r).stroke({ color: 0xfff6d1, width: 2, alpha: Math.min(1, run.flash * 2) });
          g.circle(0, -lift, r * 0.78).fill({ color: 0xffffd3, alpha: run.flash * 0.65 });
        }
      },
      run.alpha,
      run.kind === 'moth' ? 4100 : 490,
    );
  }
}
