import { beaconLight } from '../fx/beacon';
import type { Graphics } from 'pixi.js';
import type { Encore, Burst } from '../fx/encore';
import type { ShadowLayer } from './shadowLayer';
import type { Cmd } from './WorldRenderer';
import { depthKey, worldToScreen } from '../world/iso';
import { samplePolyline } from '../world/roads';
import { onTracks } from './groundProjection';
import { drawDozer } from './vehicles';
import { wallTone, wallTrimTone } from './wallPaint';
import { FLOOR_Z, ISO_W, ISO_H } from '../game/constants';
import { crownPlacement } from './residentialTrees';
import { getAsset, treeOf } from '../world/catalog';

type Pt = { x: number; y: number };
const { sin, cos, PI } = Math;
const dark = 0x201d26,
  paper = 0xfff0ce,
  red = 0xc72e24,
  gold = 0xffb63b;
const sat = (x: number) => Math.max(0, Math.min(1, x));
const mix = (a: number, b: number, t: number) => a + (b - a) * t;
const between = (a: Pt, b: Pt, t: number) => ({ x: mix(a.x, b.x, t), y: mix(a.y, b.y, t) });
const line = (g: Graphics, a: Pt, b: Pt, color: number, width: number, alpha = 1) =>
  g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color, width, alpha });
const smooth = (x: number) => sat(x) ** 2 * (3 - 2 * sat(x));
function rotated(p: Pt, a: number) {
  const c = cos(a),
    s = sin(a);
  return (x: number, y: number) => ({ x: p.x + c * x - s * y, y: p.y + s * x + c * y });
}
function glow(g: Graphics, p: Pt, r: number, color: number, alpha: number) {
  for (const s of [1, 0.6, 0.32]) g.circle(p.x, p.y, s * r).fill({ color, alpha: alpha * (0.3 - 0.18 * s) });
  g.circle(p.x, p.y, Math.max(1, r * 0.13)).fill({ color: paper, alpha });
}
function plate(g: Graphics, p: Pt, w: number, h: number, a: number, color: number, alpha = 1) {
  const u = cos(a) * w,
    v = sin(a) * w,
    i = -sin(a) * h,
    j = cos(a) * h;
  g.poly([p.x - u - i, p.y - v - j, p.x + u - i, p.y + v - j, p.x + u + i, p.y + v + j, p.x - u + i, p.y - v + j])
    .fill({ color, alpha })
    .stroke({ color: dark, width: 2, alpha });
}

// The tipped sign and the imprint use the same block stencil.
function denied(g: Graphics, x: number, y: number, k: number, squeeze: number, alpha: number, angle = 0) {
  const project = rotated({ x, y }, angle);
  const paths = [
    [
      [0, 0],
      [0, 5],
      [2, 5],
      [3, 4],
      [3, 1],
      [2, 0],
      [0, 0],
    ],
    [
      [3, 0],
      [0, 0],
      [0, 5],
      [3, 5],
    ],
    [
      [0, 5],
      [0, 0],
      [3, 5],
      [3, 0],
    ],
    [
      [1.5, 0],
      [1.5, 5],
    ],
  ];
  [0, 1, 2, 3, 1, 0].forEach((letter, i) => {
    const p = (u: number, v: number) => project(((i - 2.5) * 5 + u - 1.5) * k, (v - 2.5) * k * squeeze);
    const path = paths[letter]!;
    for (let j = 1; j < path.length; j++) {
      const [a, b] = path[j - 1]!,
        [c, d] = path[j]!;
      line(g, p(a, b), p(c, d), paper, k * 0.85 * Math.min(1, squeeze * 1.5), alpha);
    }
    if (letter === 3) for (const v of [0, 5]) line(g, p(0.25, v), p(2.75, v), paper, k * 0.82, alpha);
    if (letter === 1) line(g, p(0, 2.5), p(2.5, 2.5), paper, k * 0.85 * Math.min(1, squeeze * 1.5), alpha);
  });
}
// Paint the pressure wave on the ground before the moving stamp and stationery.
export function stampWave(g: Graphics, p: Pt, t: number) {
  if (t < 0 || t > 0.91) return;
  const { x, y } = p;
  const r = 64 + 620 * sat(t / 0.91),
    a = 1 - sat(t / 0.91);
  for (const m of [1, 0.92])
    g.poly([x - r * m, y, x, y - r * 0.46 * m, x + r * m, y, x, y + r * 0.46 * m]).stroke({
      color: m === 1 ? paper : gold,
      width: m === 1 ? 5 : 11,
      alpha: 0.72 * a * smooth((a-.34)*2.3),
    });
}
function seal(g: Graphics, p: Pt, t: number, big: boolean) {
  const { x, y } = p;
  const rise = smooth((t - 0.17) / 0.28);
  if (rise === 0) return;
  // Let the rubber clear the imprint before the enamel sign springs up.
  const tip = big ? smooth((t - 1.41) / 0.49) : 0;
  const h = big ? 1 - 0.32 * tip : 0.76,
    angle = big ? -0.06 * (1 - tip) : -0.16;
  const bounce = sin(PI * sat((t - 1.9) * 4.5));
  const py = y - (big ? 92 * rise * (1 - tip) + 22 * tip + 7 * bounce : 0);
  const pos = { x, y: py },
    at = rotated(pos, angle);
  g.ellipse(x, y + 9, 125, 22).fill({ color: dark, alpha: rise * 0.33 });
  if (big) {
    for (const dx of [-78, 78]) {
      g.ellipse(x + dx, y + 1, 16, 6).fill({ color: dark, alpha: rise });
      line(g, { x: x + dx - 10, y: y - 1 }, { x: x + dx + 10, y: y - 1 }, 0xb5b0a3, 3, rise);
      line(g, { x: x + dx, y }, at(dx, 4), dark, 10, rise);
      line(g, { x: x + dx - 2, y }, at(dx - 2, 4), 0x9fa4a1, 3, rise);
    }
    plate(g, at(0, 5), 123, 31 * h, angle, 0x4e1f20, rise);
  }
  plate(g, pos, 123, 32 * h, angle, 0x891f19, rise);
  plate(g, pos, 119, 29 * h, angle, paper, rise);
  plate(g, pos, 115, 26 * h, angle, red, rise);
  for (const side of [-1, 1]) {
    const v = at(side * 109, 0);
    g.circle(v.x, v.y, 3.1).fill({ color: dark, alpha: rise });
    g.circle(v.x - 0.6, v.y - 1.2, 2.1).fill({ color: paper, alpha: rise });
  }
  denied(g, x, py, 7.25, h, rise, angle);
  if (big && tip > 0.65 && t < 2.2)
    for (let i = 0; i < 13; i++) {
      const f = sat((t - 1.71) * 2);
      const p = { x: x + sin(i * 5) * 137, y: y + 8 - 52 * f * (1 - f) };
      g.ellipse(p.x, p.y, 11 + f * 21, 4 + f * 11).fill({ color: paper, alpha: f * (1 - f) * 1.3 });
    }
}

// Fixed contact at the nearest road. The pulse, the crack and the convoy all
// follow the same sampled lane, including bends and changes in elevation.
function lane(b: Burst, offset: number, side = 0) {
  const r = b.road!;
  const q = samplePolyline(r.points, sat(r.t + offset));
  return { ...q, x: q.x - sin(q.heading) * side, y: q.y + cos(q.heading) * side };
}
function street(b: Burst, offset: number, side = 0) {
  const q = lane(b, offset, side);
  return worldToScreen(q.x, q.y, q.elev);
}

function streetLamp(g: Graphics, e: Encore, b: Burst, t: number, i: number) {
  if (!b.lamp) return;
  const {foot, head} = b.lamp;
  const p = worldToScreen(foot.x, foot.y, foot.elev);
  const a = smooth((e.age - .6) * 1.6);
  if (!a) return;
  const mast = {x:p.x, y:head.y+3};
  const light = smooth((e.age - 1.4) * .68) * smooth((-t - .068) * 11);
  const surge = smooth((t + .21) * 9) * smooth((.26-t)*3);
  const d = head.x - p.x;
  const cx = head.x + d*.61;
  line(g, p, {x:p.x-39,y:p.y+14}, dark, 4, a*.37);
  g.ellipse(p.x,p.y,8,3.2).fill({color: dark, alpha:a*.6});
  if (light > 0) {
    g.poly([head.x,head.y,cx-34,p.y,cx+34,p.y]).fill({color:gold,alpha:light*.065});
    for (const r of [35, 24, 13]) g.ellipse(cx,p.y,r,r*.38).fill({color: gold, alpha:light*.119});
  }
  line(g,p,mast,0x151c27,4.5,a);
  line(g,{x:p.x-1,y:p.y-2},{x:mast.x-1,y:mast.y},0x8291a0,1.7,a);
  line(g,p,{x:p.x,y:p.y-10},0x333740,7,a);
  line(g,mast,head,0x252d3b,5,a);
  g.ellipse(head.x,head.y,8,4.2).fill({color:0x151c24,alpha:a});
  g.ellipse(head.x,head.y+1.6,6,2.7).fill({color:paper,alpha:light});
  if (light > 0) glow(g,head,32,gold,light);
  if (surge > 0) glow(g,head,58,0x47deff,surge);
  if (t < -.11 || t > .58) return;
  for(let j=0;j<13;j++) {
    const seed = i*39+j*7.83;
    const age = t+.06+.047*cos(seed);
    if (age <= 0) continue;
    const vx = 112*cos(2.73*seed), vy = 107*sin(seed)-23;
    const q = (u: number) => ({x:head.x+vx*u, y:head.y+u*(vy+397*u)});
    const end = q(age);
    if(end.y<p.y) line(g,q(Math.max(0,age-.029)),end,j%3?0xaeeeff:gold,2.2,smooth((.49-age)*6));
  }
}

function brokenMain(ground: Graphics, spray: Graphics, p: Pt, age: number, i: number) {
  if (age <= .14 || age >= 1.78) return;
  const a = smooth((age - .14) * 5) * smooth((1.69 - age) * 1.74);
  const wet = smooth((age - .14) * 2.7) * smooth((1.78 - age) * 1.8);
  const dir = i % 2 ? -1 : 1;
  ground.ellipse(p.x + dir * 11, p.y, 12 + wet * 45, 3 + wet * 14)
    .fill({ color: 0x55afca, alpha: .46 * wet });
  if (a <= 0) return;
  for (let k = 0; k < 3; k++) {
    const u = (age * 1.86 + k / 3) % 1;
    ground.ellipse(p.x + dir * (k - 1) * 17, p.y + 3 * k - 2, 5 + 30 * u, 2 + 10 * u)
      .stroke({ color: 0xc9faff, width: 2.5, alpha: 3 * u * (1 - u) * a });
    const reach = dir * (k === 0 ? -43 : k === 1 ? 38 : 78);
    const h = a * (k === 0 ? 62 : k === 1 ? 111 : 77) * (1 + .084 * sin(i * 7 + age * 17 + k));
    const point = (v: number) => ({
      x: p.x + reach * v * a + 4 * v * sin(age * 15 + 16 * v + k),
      y: p.y - 4 * h * v * (1 - v),
    });
    // A solid core under pressure separates into beads at the crest.
    for (let j = 0; j < 6; j++) {
      const from = point(j / 11), to = point((j + 1) / 11);
      line(spray, from, to, 0x3aafd7, 12 - j, a * (.73 - .12 * j));
      line(spray, from, to, 0xd6faff, 5.3 - .6 * j, a * (1 - .16 * j));
    }
    for (let j = 0; j < 9; j++) {
      const v = (age * 1.54 + j / 9 + k * .154) % 1;
      const from = point(v), to = point(Math.min(v + .055, 1));
      const dx = v * 19 * sin(j * 174 + k);
      from.x += dx;
      to.x += dx;
      line(spray, from, to, j % 3 ? 0x93eaff : 0xffffff, 4.8, a * smooth((1 - v) * 5));
    }
  }
}

function streetFault(ground: Graphics, spray: Graphics, b: Burst, t: number, i: number) {
  const road = b.road;
  if (!road || t < -.76) return;
  const side = (i % 2 ? 1 : -1) * .2;
  const offset = (road.t > .5 ? -1 : 1) * Math.min(Math.max(road.t, 1 - road.t), 19 / road.length);
  const curb = street(b, 0, side), origin = street(b, offset, side);
  // Short turn lanes and long setbacks need the same grain of broken asphalt.
  const steps = (p: Pt, q: Pt) => Math.min(28, Math.max(2, Math.ceil(Math.hypot(p.x-q.x,p.y-q.y)/24)));
  const laneCount = steps(origin, curb), lotCount = steps(curb, b);
  const count = laneCount + lotCount;
  const stepTime = .76 / count;
  let last = origin;
  for (let j = 1; j <= count; j++) {
    const age = t + (count - j) * stepTime;
    if (age <= -stepTime) break;
    const p = j < laneCount ? street(b, offset * (1 - j / laneCount), side)
      : between(curb, b, (j - laneCount) / lotCount);
    const jitter = sin(j * 846.33 + i * 14.71);
    if (j < count) {
      p.x += 8 * sin(j * 43.08 + i * 71);
      p.y += jitter * (5 + 5 * cos(j * 7.44 + i));
    }
    const tip = between(last, p, sat(1 + age / stepTime));
    const fresh = 1 - .56 * smooth((age - .71) * .7);
    const width = 2 + (8 + jitter * 3) * smooth((age + stepTime) * 6);
    line(ground, {x:last.x, y:last.y + width * .52}, {x:tip.x, y:tip.y + width * .52}, 0xd2b493, 2.6, fresh * .83);
    line(ground, last, tip, dark, width, fresh * .95);
    if (age > .16) line(ground, last, p, 0x61adbf, 2.8, sat((age - .16) * 3) * fresh * .79);
    if (age > 0 && j < count && sin(j * 36.83 + i) > .56) {
      const sign = sin(j * 73) > 0 ? 1 : -1;
      const spur = { x: p.x + 23 * jitter, y: p.y + sign * (10 + 5 * jitter) };
      line(ground, p, spur, 0x241f22, 3.3, fresh * smooth(age * 10));
      line(ground, spur, { x: spur.x + 13 * cos(j), y: spur.y + sign * 9 }, dark, 1.9, fresh * smooth(age * 5));
    }
    if (j === Math.round(laneCount * .72)) brokenMain(ground, spray, p, age, i);
    if (j % 4 === 1 && age > 0 && age < .82) {
      const u = sat(age / (.31 + jitter * .081));
      const lift = 4 * u * (1-u);
      const x = p.x + u * 24 * jitter;
      const y = p.y + u * 11 * cos(j * 7.1);
      const alpha = smooth(age * 24) * smooth((.82-age) * 3);
      const angle = .33 + sin(j) + 4 * u * jitter;
      ground.ellipse(x, y, 9, 3.2).fill({color:dark, alpha:alpha * .6});
      plate(ground, {x,y:y - 3 - (22 + jitter * 9) * lift}, 7 + 2 * jitter, 3, angle, 0x958e84, alpha);
    }
    last = p;
  }
}

function gasLine(g: Graphics, e: Encore, b: Burst, t: number, i: number) {
  if (!b.road) return;
  const side = (i % 2 ? 1 : -1) * b.road.width * .44;
  const dir = b.road.t > .5 ? -1 : 1;
  const reach = Math.min(Math.max(b.road.t, 1 - b.road.t), 16 / b.road.length);
  const count = 24;
  let last: Pt | undefined;
  for (let j = 0; j <= count; j++) {
    const u = j / count, age = t + (1 - u) * .76;
    const p = u < .8 ? street(b, dir * (1 - u / .8) * reach, side) : between(street(b, 0, side), b, (u - .8) * 5);
    const leak = smooth((age + 0.48) * 3) * smooth((0.2 - age) * 6);
    const flame = smooth(1 - Math.abs(age - 0.065) / 0.197);
    if (last && leak) {
      line(g, last, p, 0x3584ff, 15, leak * 0.33);
      line(g, last, p, 0x84e5ff, 4.6, leak * 0.87);
    }
    if (last && flame) {
      line(g, last, p, 0xff7a16, 14, flame * 0.45);
      line(g, last, p, 0xffeca3, 5, flame * 0.97);
      const base = between(last, p, 0.46);
      const peak = {
        x: base.x + 9 * sin(j * 53 + e.age * 18),
        y: base.y - (20 + 13 * sin(3.77 * j + e.age * 9)) * flame,
      };
      const side = { x: peak.x + 9, y: peak.y + 6 };
      glow(g, peak, 38, 0xff7118, flame * 0.64);
      g.poly([last.x, last.y, peak.x, peak.y, side.x, side.y, p.x, p.y]).fill({
        color: 0xff8915,
        alpha: flame * 0.68,
      });
      line(g, base, peak, 0xfff3a4, 3.7, flame);
    }
    last = p;
  }
}
function convoyTracks(g: Graphics, e: Encore, b: Burst, t: number) {
  if (!b.convoy || !e.world) return;
  const at = b.convoy;
  const lead = b.convoyLead ?? 3.5;
  const alpha = smooth((t + lead) * 4);
  const end = Math.min(.4, t);
  const start = Math.max(-lead, Math.min(0, t) - 1.22);
  for (const side of [-.62, .62]) {
    let last: Pt | undefined;
    for (let k = 0; k <= 32; k++) {
      const q = at(mix(start, end, k/32));
      const p = worldToScreen(q.x - sin(q.heading)*side, q.y + cos(q.heading)*side, q.elev);
      if (last) line(g, last, p, 0x2d2220, 4.6, .335 * alpha * smooth(k/17));
      last = p;
    }
  }
}

// Keep track marks under the scenery. The vehicle itself belongs in
// the street's depth order, between the rubble and foreground walls.
export function submitConvoy(e: Encore, shadows: ShadowLayer, push: (cmd: Cmd) => void) {
  if (!e.world) return;
  for (const [i, b] of e.bursts.entries()) {
    const t = e.age - b.at, at = b.convoy;
    const lead = b.convoyLead ?? 3.5;
    if (t <= -lead || !at) continue;
    const d = at(t), driver = e.world.driver;
    const machine = {
      ...driver,
      ...d,
      deckId: undefined,
      gradePitch: 0,
      fall: undefined,
      bladeDown: true,
      lift: 0,
      pitch: -.064 * smooth(1 - Math.abs(t - .09)*5),
      roll: 0,
      lastImpact: 0,
      motorTime: e.age,
      odo: Math.min(.4, t) * 12,
      look: { livery: 'livery:chrome' as const, wear: 0.68 },
    };
    const alpha = smooth((t + lead) * 4);
    shadows.player(machine, false, 'convoy-' + i, alpha);
    push({
      mobile: true, alpha,
      depth: depthKey(d.x, d.y, d.elev) + 1250,
      run: g => {
        const pitch = .065 * smooth(t * 14) * smooth((.34-t)*4);
        onTracks(undefined, machine, () => drawDozer(g, machine), { z: d.elev + pitch, pitch, roll: 0 });
        const wake = smooth((.38 - t)*2.9);
        if (wake > 0) for (let j = 0; j < 8; j++) {
          const u = (e.age*2.8 + j*.375 + i*.31) % 1;
          const q = at(t - u*.32);
          const side = (j % 2 ? 1 : -1) * (.67 + .22*u*sin(j*8.7));
          const p = worldToScreen(q.x - cos(q.heading) - side*sin(q.heading),
            q.y - sin(q.heading) + side*cos(q.heading), q.elev + .1 + u*.68);
          const opacity = wake * sin(u*PI);
          g.ellipse(p.x, p.y, 4+12*u, 2+5*u).fill({color:0xd9bc91,alpha:opacity*.12});
          g.ellipse(p.x+3*sin(j), p.y+1, 2+6*u, 1+3*u).fill({color:0xe9ce9b,alpha:opacity*.1});
        }
        glow(g, worldToScreen(d.x, d.y, d.elev + 1.74), 17, gold, (.6 + .38 * sin(e.age * 18 + i*1.8)));
      },
    });
  }
}

function coupon(g: Graphics, b: Burst, t: number) {
  const w = b.target!;
  const z = w.elev + ((b.contact?.floor ?? 0) + 1) * FLOOR_Z;
  if (t <= -0.63) return;
  const f = sat(t / 1.25);
  const a = smooth((t + 0.63) * 4) * smooth((1.25 - t) * 2.6);
  // Each voucher catches the updraft and clears the next cut. Keep
  // the far edge below the projected foldover angle on narrow shops.
  const curl = Math.min(4.8, w.w * w.cellSize * 0.5) * sin(PI * f);
  const breeze = sin(PI * f) * sin(8 * f + b.at);
  const fold = 0.21 * smooth(t * 5.5);
  const corner = (i: number, j: number) =>
    worldToScreen(
      w.x + i * w.w * w.cellSize + 2 * f * f + breeze,
      w.y + j * w.d * w.cellSize - 8 * f * f,
      z + 3.5 * sin(PI * f) + i * curl + 0.55 * breeze * j - 2 * f * f
    );
  const q = [corner(0, 0), corner(1, 0), corner(1, 1), corner(0, 1)];
  if (t > 0) {
    const k = a * smooth(t * 6);
    g.poly(q.flatMap((p) => [p.x + 2 + 6 * f, p.y + 5 + 11 * f])).fill({ color: dark, alpha: k * 0.23 });
    const a0 = corner(1 - fold, 0),
      a1 = corner(1, fold),
      a2 = corner(1 - fold, fold);
    g.poly([q[0]!, a0, a1, q[2]!, q[3]!].flatMap((p) => [p.x, p.y]))
      .fill({ color: 0xffe7b5, alpha: k * 0.97 })
      .stroke({ color: 0x673422, alpha: k * 0.82, width: 3 });
    // Leave a perforated stub and price marks on the trailing edge.
    for (let j = 0; j < 7; j++) {
      line(g, corner(0.74, 0.1 + j * 0.12), corner(0.74, 0.16 + j * 0.12), red, 2, k);
    }
    for (let j = 0; j < 5; j++) {
      const y = 0.43 + j * 0.09;
      line(g, corner(0.79, y), corner(0.93, y), dark, j % 2 ? 2 : 4, k * 0.85);
    }
    g.poly([a0.x, a0.y, a1.x, a1.y, a2.x, a2.y + 6]).fill({ color: dark, alpha: k * 0.33 });
    g.poly([a0.x, a0.y, a1.x, a1.y, a2.x, a2.y]).fill({ color: paper, alpha: k });
    // Registration marks and printed rules hinge with the lifted storey.
    for (let i = 1; i < 6; i++) {
      const left = between(q[0], q[3], i / 6),
        right = between(q[1], q[2], i / 6);
      line(
        g,
        between(left, right, 0.12),
        between(left, right, [0, 0.57, 0.65, 0.48, 0.62, 0.39][i]!),
        i === 1 ? red : 0x715c49,
        i === 1 ? 6 : 2,
        k * 0.8
      );
    }
  }
  for (let i = 0; i < 4; i++)
    for (let j = 0; j < 10; j++) {
      const edge = (n: number) => between(q[i]!, q[(i + 1) % 4]!, n / 10);
      const start = i === 1 ? Math.max(j, 10 * fold) : j;
      const stop = Math.min(j + 0.62, i === 0 ? 10 * (1 - fold) : 10, 40 * sat(1 + t / 0.63) - i * 10);
      if (stop > start) line(g, edge(start), edge(stop), j % 2 ? red : paper, 4, a);
    }
  // A short reflection on the front windows bridges the glass breaking
  // and the sheet peeling free. The cutter cools at its return point.
  const flare = smooth((t + 0.11) * 10) * smooth((0.19 - t) * 5);
  if (flare > 0) {
    for (const i of [1, 3]) {
      const p = q[i]!, r = q[2]!;
      g.poly([p.x, p.y, r.x, r.y, r.x, r.y + 25, p.x, p.y + 25])
        .fill({ color: 0xffcc71, alpha: flare * 0.33 });
      line(g, p, r, 0xffedbc, 6, flare * 0.74);
    }
  }
  if (t < 0.12) {
    const step = 4 * sat(1 + t / 0.63),
      i = Math.min(3, Math.floor(step));
    glow(g, between(q[i]!, q[(i + 1) % 4]!, step - i), 29, gold, a * smooth((0.12 - t) * 9));
  }
  if (t > 0) {
    // Keep the pendant on the outboard edge, clear of the next floor.
    const pin = corner(1, 0.81),
      angle = 0.76 * sin(t * 8) * Math.exp(-t * 0.95);
    const lamp = { x: pin.x + 36 * sin(angle), y: pin.y + 36 * cos(angle) };
    const alpha = a * smooth(t * 9);
    line(g, pin, lamp, dark, 2.7, alpha);
    g.circle(pin.x, pin.y, 3.4).fill({ color: dark, alpha });
    const { x, y } = lamp;
    g.poly([x - 11, y + 5, x - 5, y - 4, x + 5, y - 4, x + 11, y + 5])
      .fill({ color: 0x61523b, alpha })
      .stroke({ color: dark, width: 2, alpha });
    const light = alpha * (0.87 + 0.13 * cos(t * 19));
    g.ellipse(x, y + 5, 9.5, 3.8).fill({ color: gold, alpha: light });
    g.circle(x, y + 7, 4.7).fill({ color: 0xfffadd, alpha: light });
    glow(g, { x, y: y + 7 }, 24, gold, light);
  }
}

export function streetBeat(g: Graphics, e: Encore, b: Burst, t: number, i: number, pavement: Graphics = g) {
  const { x, y } = b,
    name = e.show;
  if (name === 'Grid Down') streetLamp(g,e,b,t,i);
  if (name === 'Gas Leak') {
    // Keep the pilot under the canopy, parked cars and intervening
    // walls. The flare on the exposed service connection is visible
    // even when the last few metres are hidden around the corner.
    if (b.road && t > -1.25 && t < .27) {
      gasLine(pavement, e, b, t, i);
      const light = smooth((t + .19) * 7) * smooth((.06 - t) * 16);
      if (light > 0) {
        glow(g, b, 42 + 25 * light, 0xff8016, light * .86);
        line(g, b, {x:x + 6 * sin(e.age * 33), y:y - 27 * light}, 0xffefa1, 4.2, light);
      }
    }
  } else if (name === 'The Big One') streetFault(pavement, g, b, t, i);
  else if (name === 'Hostile Takeover') convoyTracks(pavement, e, b, t);
  else if (name === 'Sinkhole' && t > -0.78) {
    const building=b.target!;
    const ground = building.coreCollapse ? 1.12 : .41 + Math.min(.52,.165*(building.floors-1));
    const open = smooth((t-ground+.07)*1.79);
    const alpha = smooth((t-ground)*3.5);
    const radius=91+17*sin(i*17)+Math.min(62,building.w*building.cellSize*4.7);
    const edge = (k: number, s: number) => {
      const a=2*PI*(k%32)/32;
      const r=radius*s*(1+.137*cos(3*a+7*i)+.091*cos(7*a+i)+.079*sin(13*a+2*i));
      return { x:x+r*cos(a), y:y+.48*r*sin(a)+(1-s)*radius*.27 };
    };
    const mouth=.23+.77*open;
    // Hold each fracture at its own point on the pavement. On the
    // far side, wait until the descending building has cleared it.
    for(let k=0;k<32;k++) {
      if (sin(48*k+i)<-.14) continue;
      const run=.23+.18*cos(39*k+i);
      const f=smooth((t-(k>15 ? ground+.04 : ground-.18))*2.35);
      if (!f) continue;
      let prev=edge(k,.98);
      if (mouth<1) line(g,edge(k,mouth*.97),prev,0x332c32,4.9,alpha*f);
      for(let j=1;j<=5;j++) {
        const next=edge(k+.28*sin(j*7.8+k*34),1+j*run*.2);
        const strength=smooth(5*f+1-j);
        line(g,prev,next,0x332c32,5.6-.78*j,strength*.93);
        if(j===3 && k%3) line(g,next,edge(k+.67,1+run),dark,2.2,strength*.73);
        prev=next;
      }
    }
    if (!alpha) return;
    const rim=Array.from({length:32},(_,k)=>edge(k,mouth));
    g.poly(rim.flatMap(p=>[p.x,p.y])).fill({color:0x463436,alpha});
    for (const s of [.86,.71,.55,.38]) {
      const ring = rim.map((_,k)=>edge(k,mouth*s));
      g.poly(ring.flatMap(p=>[p.x,p.y])).fill({color:0x10111c,alpha:alpha*.45});
    }
    // Broken asphalt over warm stone, with more of the strata exposed
    // behind the lip than at the near edge.
    const toe=(k:number)=>edge(k,mouth*(.6+.082*sin(7*(k%32)+i)));
    for(const [k,p] of rim.entries()) {
      const q=edge(k+1,mouth), a=toe(k), c=toe(k+1);
      const rock=k<16 ? 0x443738 : k%3===0 ? 0x906345 : k%3===1 ? 0x735142 : 0x5e443d;
      g.poly([p.x,p.y,q.x,q.y,c.x,c.y,a.x,a.y]).fill({color:rock,alpha});
      line(g,p,q,k%5===2 ? 0x594e45 : 0xb89369,3.7,alpha);
      line(g,between(p,a,.4),between(q,c,.35),0x392c2c,3.7,alpha*.75);
      line(g,between(p,a,.81),between(q,c,.74),0x22191e,6*mouth,alpha*.52);
      if(k%3) line(g,between(p,a,.15),between(q,c,.17),0xc09c77,2.3,alpha*.63);
    }
    // Leave the heavier pieces where the slab tore. Loose stones roll
    // in at different times and disappear below the near lip.
    for(let j=0;j<68;j++) {
      const k=j*12.221 + i*8.2, a=k*2*PI/32;
      const age=t-ground-.5-.33*cos(5.72*k)-.17*sin(k);
      const v=j%3 ? 0 : sat(age*(1.9+.43*cos(k)));
      const opacity=alpha*smooth((open-.57)*2.33)*(1-smooth((v-.44)*2));
      if (!opacity) continue;
      const size=(6.7+3.9*sin(77*k))*(1-.38*v);
      const pos=edge(k,mouth*(1+.095*sin(k*11)-.6*v));
      pos.y+=v*(41*v-15);
      const turn=rotated(pos,a+1.16+v*4.6);
      const p=turn(-size,0), q=turn(.23*size,-.66*size), r=turn(.96*size,-.04*size), s=turn(-.21*size,.6*size);
      g.poly([p.x,p.y,r.x,r.y,s.x,s.y+2]).fill({color:dark,alpha:opacity});
      g.poly([p.x,p.y,q.x,q.y,r.x,r.y,s.x,s.y]).fill({
        color:j%4===0 ? 0xa78970 : j%4===2 ? 0x77675a : 0x544b48,alpha:opacity});
      line(g,p,q,0xd3ab88,1.7,opacity*.77);
    }
    // One lamp on the opening lot pitches forward, then goes dark.
    if (i===0) {
      const p=edge(13,1.04);
      const light=smooth((t-ground-.24)*4.6);
      const theta=1.19*smooth((t-ground-.36)*1.45);
      const q={x:p.x+sin(theta)*78,y:p.y-cos(theta)*78};
      const tip={x:q.x+cos(theta)*26,y:q.y+sin(theta)*26};
      line(g,p,q,dark,5.2,light);
      line(g,q,tip,0x5a5756,5,light);
      line(g,between(q,tip,.56),tip,0xd3c9af,6,light);
      glow(g,tip,22,gold,light*(.61+.39*cos(35*t))*smooth((ground+1.34-t)*3.5));
    }
  } else if (name === 'Budget Cuts' && t < 1.25) coupon(g, b, t);
  else if (b.kind === 'arc' && t < 0.55) {
    if (name === 'Storm Front') {
    const p = { x, y: y - 49 },
      alpha = sat(Math.min((t + 0.76) * 2, (0.55 - t) * 3));
    g.ellipse(x, y, 16, 5).fill({ color: dark, alpha: alpha * 0.49 });
    line(g, b, p, dark, 5, alpha);
    line(g, { x: x - 1, y }, { x: x - 1, y: p.y }, 0x9bb8ba, 2, alpha);
    for (let k = 0; k < 4; k++)
      line(g, { x: x - 14 + k * 2, y: p.y + 8 * k }, { x: x + 14 - k * 2, y: p.y + 8 * k }, 0xaff7ff, 2, alpha);
    glow(g, p, 34 + 18 * sin(t * 43), 0x55adff, alpha);
    }
    // Follow the column the simulation ignites. The head runs from the
    // antenna foot to the fire, with a short afterglow on each storey.
    if (t >= 0 && b.landing) {
      const depth = b.landing.y - y;
      const steps = Math.max(3, Math.ceil(depth / 12));
      const run = Math.min(.21, .04 + depth * .00065);
      let last: Pt = b;
      for (let k = 1; k <= steps; k++) {
        const f = k / steps, q = between(b, b.landing, f);
        q.x += sin(PI * f) * (5 * sin(16 * k + i) + 2 * sin(23 * k - i));
        const age = t - run * f;
        const pulse = smooth((age + .028) * 38) * (1 - smooth(age * 4.8));
        if (pulse > 0) {
          line(g, last, q, 0x507bff, 9, pulse * .36);
          line(g, last, q, 0xd1faff, 2.8, pulse);
          if (k % 3 === 0 || k === steps) glow(g, q, 16, 0x76d5ff, pulse * .88);
        }
        last = q;
      }
    }
  } else if (name === 'Controlled Demolition' && t < 0.29) {
    const w = b.target!;
    const left = worldToScreen(w.x + w.cellSize * w.w * 0.05, w.y + w.d * w.cellSize, w.elev + 0.6);
    const right = worldToScreen(w.x + w.cellSize * w.w * 0.95, w.y + w.d * w.cellSize, w.elev + 0.6);
    const wire = smooth((t + 1.28) * 3) * smooth((0.075 - t) * 3);
    line(g, left, right, dark, 4, wire);
    line(g, { x: left.x, y: left.y - 1.5 }, { x: right.x, y: right.y - 1.5 }, 0xe5aa48, 1.6, wire);
    for (let pair = 0; pair < 3; pair++)
      for (const side of [-1, 1]) {
        const p = worldToScreen(
          w.x + w.cellSize * w.w * (0.5 + side * (0.45 - pair * 0.18)),
          w.y + w.d * w.cellSize,
          w.elev + 0.6
        );
        const v = t + 0.46 - pair * 0.23;
        if (v < 0.22) {
          const pulse = sat(1 + v) * sat(1 - v * 4.5);
          plate(g, p, 10, 8, 0, dark, pulse);
          plate(g, p, 8, 6, 0, 0x98261b, pulse);
          g.circle(p.x, p.y, 3.6).fill({ color: 0xfff1bf, alpha: pulse * (0.55 + 0.45 * cos(34 * v)) });
          if (v >= 0) {
            const jet = v * side * 239;
            g.ellipse(p.x + jet * 0.6, p.y + 5, 9 + v * 86, 5 + v * 31).fill({ color: 0xd9b694, alpha: pulse * 0.43 });
            line(g, p, { x: p.x + jet, y: p.y - v * 24 }, gold, 10 * pulse, pulse);
          }
          glow(g, p, v < 0 ? 17 : 48, v < 0 ? red : gold, pulse);
          if (v >= 0)
            for (let j = 0; j < 5; j++) {
              const q = { x: p.x + v * side * (96 + j * 53), y: p.y + v * (j - 3) * 71 };
              line(g, p, q, paper, 4, pulse);
            }
        }
      }
  } else if (name === 'Meteor Shower' && t < 1.65) {
    for (let k = 0; k < 15; k++) {
      const u = t - k * 0.009,
        life = 0.44 + 0.29 * (1 + sin(k * 77 + i));
      if (u < 0 || u >= life) continue;
      const f = u / life,
        fade = smooth((1 - f) * 2);
      const p = {
        x: x + f * (96 + 133 * cos(k * 16.7 + i)),
        y: y + f * (42 + 67 * sin(k * 87.44)) - f * (1 - f) * life * 537,
      };
      const hot = smooth(1 - f);
      plate(g, p, 4 + (k % 5), 3 + 2 * sin(k), u * 9 + k, 0x4a3029, fade);
      glow(g, p, 17 + 5 * sin(k), k % 3 ? 0xf65417 : gold, hot);
    }
  } else if (name === 'Domino Effect' && t >= 0 && t < 2) {
    const next = e.bursts[i + 1];
    if (!next) return;
    const f = sat(t / Math.max(0.08, next.at - b.at - 2 / 60));
    const roof = b.landing ?? { x, y: y - 106 };
    const site = b.target;
    if (!site) return;
    const cell = site.cells.find(c => c.gx === b.contact?.gx && c.gy === b.contact.gy && c.floor === b.contact.floor);
    const east = !!cell && !cell.exterior.south && cell.exterior.east;
    const face = east ? 'east' : 'south';
    const material = cell && cell.material !== 'glass' ? cell.material : 'brick';
    const booth = site.archetypeId === 'bmo-booth';
    const lounge = site.archetypeId === 'bmo-porcelain';
    const ship = site.archetypeId === 'bmo-liner';
    const storefront = booth || lounge || ship;
    const loft = site.theme === 'warehouse';
    const porch = site.kind === 'house' && site.floors === 1;
    const trim = booth ? 0xec332c : storefront ? 0xf2be54 : loft ? 0xb7ac8b : porch ? 0xe2cfaa : wallTrimTone(site, material, face);
    const masonry = booth ? 0xbd2424 : lounge ? 0x006961 : ship ? 0x163958
      : loft ? (east ? 0x9e5037 : 0x683735) : wallTone(site, porch ? 'wood' : material, face);
    const height = Math.min(234, Math.max(28, y - roof.y));
    const width = Math.min(51, 18 + (east ? site.d : site.w) * 1.8);
    const alpha = smooth((next.at - e.age + .26) * 3.2) * smooth(t * 7);
    if (!alpha) return;

    // Rotate around the street-facing sill, regardless of which way
    // the next lot lies. The coping alone carries the chain across it.
    const along = east ? -1 : 1;
    const theta = PI * .5 * f * f;
    const side = worldToScreen(east ? 0 : 1, east ? 1 : 0);
    const out = worldToScreen(east ? 1 : 0, east ? 0 : 1);
    const rise = -worldToScreen(0, 0, 1).y;
    const hinge = (u: number, h: number, depth = 0, a = theta) => {
      const r = (h * height * sin(a) - depth * cos(a)) / rise;
      const d = u * width / Math.abs(side.x);
      return {x:x + side.x*d + out.x*r, y:y + side.y*d + out.y*r - h*height*cos(a) - depth*sin(a)};
    };
    const poly = (color: number, k: number, ...pts: Pt[]) =>
      g.poly(pts.flatMap(p => [p.x,p.y])).fill({ color, alpha: alpha * k });
    const panel = (left: number, right: number, lo: number, hi: number, color: number, depth: number) =>
      poly(color, 1, hinge(left, lo, depth), hinge(right, lo, depth), hinge(right, hi, depth), hinge(left, hi, depth));
    const back = cos(theta) < sin(theta) * 2 * out.y / rise;
    const near = back ? 7 : 0, far = 7 - near;
    const toe = hinge(0, 1, 0, PI * .5);
    const shadow = between(b, toe, sin(theta));
    g.ellipse(shadow.x,shadow.y,width * 1.23,width * .54).fill({ color:dark,alpha: alpha * .26 * sin(theta)**3 });
    panel(-1, 1, 0, 1, dark, far);
    for (const sign of [-1, 1])
      poly(sign > 0 ? 0x6f5041 : 0x513f38,1,hinge(sign,0),hinge(sign,1),hinge(sign,1,7),hinge(sign,0,7));
    poly(trim,1,hinge(-1,1),hinge(1,1),hinge(1,1,7),hinge(-1,1,7));
    panel(-1,1,0,1,masonry,near);
    const rows = Math.min(site.floors, Math.max(1, Math.round(height / 32)));
    // Four corners per pane so even the glass foreshortens to a
    // hairline when the moving slab turns edge-on to the camera.
    if (storefront) {
      // Keep the fascia and the counter with a single-storey shop. The
      // booth has canvas battens and an open counter, no apartment glass.
      panel(-1,1,.08,.53,0x152d32,near);
      panel(-1,1,.08,.17,0x495961,near);
      for (const col of [-.94,0,.94]) panel(col-.05,col+.05,0,.62,booth ? dark : paper,near);
      panel(-1,1,.54,.62,booth ? 0xeaae52 : trim,near);
      for (let j = 0; j < 6; j++) {
        const l = j/3 - 1;
        if (booth && j%2) panel(l,l+1/3,.84,1,paper,near);
        panel(l+.11,l+.2,.67,.8,paper,near);
      }
    } else if (loft) {
      // The brick mill has continuous bands of steel sash.
      for (let k = 0; k < rows; k++) {
        const bottom = (k+.18)/rows, top = (k+.77)/rows;
        panel(-.94,.94,bottom,top,0x24353a,near);
        panel(-.94,.94,bottom+.26/rows,top-.06/rows,back ? 0x354444 : 0x506365,near);
        for (let j = -4; j <= 4; j++)
          panel(j*.225-.026,j*.225+.026,bottom,top,0x928877,near);
        panel(-1,1,bottom-.08/rows,bottom,trim,near);
        panel(-1,1,top,top+.045/rows,trim,near);
      }
      for (const col of [-.95, 0, .95]) panel(col-.05,col+.05,0,1,0x928877,near);
    } else if (porch) {
      for (let k = 1; k < 6; k++) panel(-1,1,k/6,k/6+.023,0x695445,near);
      for (const col of [-.54,.54]) {
        panel(col-.26,col+.26,.17,.83,trim,near);
        panel(col-.2,col+.2,.23,.77,0x29363a,near);
        panel(col-.2,col+.2,.46,.51,trim,near);
      }
    } else for (let k = 0; k < rows; k++) {
      const sill = (k + .2) / rows, lintel = (k + .81) / rows;
      for (const col of [-.6,0,.6]) {
        panel(col-.2,col+.2,sill,lintel,0x293a41,near);
        panel(col-.16,col+.135,sill+.06/rows,lintel-.06/rows,back ? 0x496068 : 0x71949b,near);
        panel(col-.16,col+.135,lintel-.23/rows,lintel-.16/rows,0x344851,near);
        panel(col-.23,col+.23,sill-.055/rows,sill,trim,near);
      }
      panel(-1,1,(k+.93)/rows,(k+1)/rows,trim,near);
    }
    const release = .4;
    if (f <= release) line(g, hinge(-1,1,near), hinge(1,1,near), trim, 9, alpha);
    if (f > release) {
      // Fixed takeoff point. Continuing to move it with the wall
      // curved the flight back toward its source halfway through.
      const top = hinge(0,1,0,PI*.5*release**2);
      const u = sat((f - release) / (1-release));
      const p = between(top, next, u);
      const arc = 264 + Math.min(290, Math.max(0, Math.abs(next.x - top.x) - 190) * .48);
      p.y -= u * (1 - u) * arc;
      const angle = along * (Math.atan2(side.y,Math.abs(side.x)) + u * PI * 2);
      const fade = alpha * smooth((next.at - e.age) * 24);
      // Break up the coping at contact. Carry its paint into the next
      // impact so it doesn't simply vanish against the receiving wall.
      const shatter = (e.age - next.at + 2 / 60) / .24;
      if (shatter >= 0 && shatter < 1) {
        for (let k = 0; k < 8; k++) {
          const d = cos(k * 28.4 + i);
          const end = {
            x: next.x + d * width * (.67 + shatter * 1.4),
            y: next.y + d * width * along * .28 - (1 - shatter) * shatter * (90 + 74 * sin(k * 2.5)),
          };
          plate(g, end, 5 + (k%3)*3, 3, angle + d*shatter*6, k%3 ? trim : paper, smooth(1-shatter));
        }
      }
      for (let j = 1; j <= 5; j++) {
        const v = Math.max(0, u - 0.021 * j),
          chip = between(top, next, v);
        chip.y -= v * (1 - v) * (arc + 9 + 51 * cos(j * 17)) + j * 4 * sin(j * 12);
        plate(g, chip, 6 - j * 0.46, 2 + (j % 2), angle + j, trim, 0.7 * fade);
      }
      plate(g, { x: p.x, y: p.y + 4 }, width * 0.94, 6, angle, 0x69574e, fade);
      plate(g, p, width * 0.94, 5, angle, trim, fade);
      const at = rotated(p, angle);
      line(g, at(-width * 0.9, -4), at(width * 0.9, -4), paper, 2.6, fade);
      if (booth) {
        for (const slot of [-.72,-.12,.48]) {
          line(g,at(slot*width,-3),at(slot*width,4),paper,width*.23,fade);
        }
      } else line(g, at(6, -4), at(4, 4), dark, 2.3, fade);
    }
  }
}

// A weighted steel door. Local depth is perpendicular to the moving leaf.
// Project the edge, bolts and handwheel with the same hinge as the face.
function drawVault(g: Graphics, first: Burst, t: number) {
  const alpha = smooth((t + 1.36) * 8) * smooth((.67 - t) * 4);
  if (!alpha) return;
  const open = smooth((t + .58) * 1.9);
  const landing = sat((t + 1.36) / .48);
  const lift = 610 * (1 - landing ** 2) + 8 * sin(PI * sat((t + .88) * 7.7));
  const drop = sat(t / .46);
  const x = first.x, base = first.y + 39 + 48 * drop*drop;
  const y = base - 51 - lift;
  const poly = (color: number, ...pts: Pt[]) =>
    g.poly(pts.flatMap(p => [p.x,p.y])).fill({ color, alpha }).stroke({color:dark,alpha,width:2});
  const pt = (dx: number, dy: number) => ({ x:x+dx, y:y+dy });
  // Shadow tightens before the feet reach the roof. A short puff of dust
  // travels along the roofline as the wheel starts to turn.
  g.ellipse(x+6,base-9,72 + lift*.04,17 + lift*.02).fill({ color: dark, alpha: alpha * (.16 + .36 * landing**4) });
  const hit = sat((t + .88) / .34);
  if (hit > 0 && hit < 1) for (const side of [-1,1]) for (let j=0; j<7; j++) {
    const u = x + side*(31 + hit*(23 + 5*j)), v = base - 4 - hit*(11 + 9*cos(j*4));
    g.ellipse(u, v, 8 + 14*hit, 4+6*hit).fill({color:0xffdfb7,alpha: .4*sin(PI*hit)});
  }
  for (const dx of [-36,36]) plate(g,pt(dx,47),9,5,0,0x29363c,alpha);
  poly(0x253441,pt(47,-46),pt(71,-67),pt(71,23),pt(47,45));
  poly(0x889da4,pt(-47,-46),pt(-23,-67),pt(71,-67),pt(47,-46));
  line(g,pt(-39,-49),pt(47,-49),paper,2.3,alpha);
  for (const dx of [51,64]) line(g,pt(dx,-45-(dx-51)),pt(dx,37-(dx-51)),0x475a61,3,alpha);
  plate(g,pt(0,0),47,46,0,0x637984,alpha);
  plate(g,pt(0,0),40,39,0,0x102028,alpha);
  for (let i = 0; i < 4; i++) {
    const v = 26 - i*15;
    plate(g,pt(0,v),31,6,0,0x468660,alpha);
    line(g,pt(-30,v-3),pt(30,v-3),0xb0eda1,5,alpha);
    plate(g,pt(i%2 ? -6 : 4,v),5,5,0,gold,alpha);
    line(g,pt(-31,v+7),pt(31,v+7),0xb3bec0,2,alpha);
  }
  const theta = 2.67 * open, w = cos(theta), l = sin(theta);
  const at = (u: number, v: number, d=0) => ({
    x:x-43 + u*w - d*l, y:y+v + (u*l + d*w)*.33,
  });
  function drawWheel() {
    const turn = 2.14 * smooth((t+.85)/.34);
    const wheel = (a:number,r:number,depth:number) => at(43+r*cos(a),r*sin(a),depth);
    const hub = at(43,0,19);
    for (const depth of [16,20]) {
      for (let j=0;j<24;j++)
        line(g,wheel(j*PI/12,25,depth),wheel((j+1)*PI/12,25,depth),depth===16 ? 0xa95c23 : gold,5,alpha);
    }
    for (let j=0;j<3;j++) line(g,hub,wheel(turn+j*2*PI/3,25,20),paper,5,alpha);
    g.circle(hub.x,hub.y,6).fill({color:gold,alpha});
  }
  if (w <= 0 && w > -.87) drawWheel();
  poly(0xa9bdc4, at(0,-43),at(86,-43),at(86,-43,12),at(0,-43,12));
  poly(0x4b636c, at(86,-43),at(86,43),at(86,43,12),at(86,-43,12));
  for (const v of [-28,0,28]) line(g,at(86,v-6,5),at(86,v+6,5),paper,4,alpha*l);
  const d = w > 0 ? 12 : 0;
  const tile = (lo: number, hi: number, color: number) => {
    poly(color, at(lo,-hi,d),at(86-lo,-hi,d),at(86-lo,hi,d),at(lo,hi,d));
  };
  tile(0,43,w>0 ? 0x5e7987 : 0x64716e);
  tile(6,37,0x273943);
  const side = smooth(Math.abs(w)*7);
  if (w > 0) {
    drawWheel();
  } else {
    // The wheel stays outside. Show the backs of the three locking rods.
    for (const v of [-23,0,23]) {
      line(g,at(13,v),at(85,v),0x121f25,11,alpha*side);
      line(g,at(12,v-1),at(85,v-1),0xb7c9cc,6,alpha*side);
      line(g,at(66,v-6),at(66,v+6),gold,7,alpha*side);
    }
    line(g,at(31,-30),at(31,30),0x8c9da4,8,alpha*side);
    const hub = at(31,0);
    g.ellipse(hub.x, hub.y, 14*Math.abs(w),14).fill({color:dark,alpha:alpha*side})
      .stroke({color:gold,width:3,alpha:alpha*side});
  }
  for (const v of [-29,29]) line(g,at(0,v-7),at(0,v+7),gold,7,alpha);
}

// A short wake follows the moving object. Segments expire behind it,
// including when the next destination lies across the entire frame.
function receipt(g: Graphics, e: Encore, claim: boolean) {
  const beats = e.bursts,
    now = e.age,
    first = beats[0]!,
    last = beats.at(-1)!;
  if (now < first.at - 1.36 || now > last.at + 1.8) return;
  if (!claim) drawVault(g,first,now-first.at);
  const locate = (s: number) => {
    const n = beats.findIndex((b) => b.at >= s);
    if (n === 0) {
      const drop = sat(1 - (first.at - s) * 3.4);
      return { x: first.x, y: first.y - (claim ? 152 * (1 - drop * drop) : 12) };
    }
    if (n < 0) return last;
    const a = beats[n - 1]!,
      b = beats[n]!,
      f = sat((s - a.at) / (b.at - a.at));
    const p = between(a, b, f);
    // A shallow skip just below the skyline, a high bounce between
    // neighboring stalls. Leave room for the stamp on the final approach.
    const room = Math.max(0, p.y - (e.frameTop ?? p.y - 300) - 72);
    const lift = n === beats.length - 1 ? 58 : 124 + 23 * sin(n * 4.3);
    p.y -= 4 * f * (1 - f) * (claim ? Math.min(lift, room * .67) : 148);
    if (!claim && n === 1) p.y -= 12 * (1 - f);
    return p;
  };
  const head = locate(now);
  if (claim) {
    // Sample both edges at the same instants. Neighboring folds share
    // their crease even as the ribbon turns back on itself at a roof.
    const edge = (i: number) => {
      const t = Math.max(first.at, Math.min(now - i * .017, last.at));
      const p = locate(t);
      const q = locate(Math.min(last.at, t + .026));
      const r = locate(Math.max(first.at, t - .026));
      const phase = now * 14 - i * .58;
      const d = Math.atan2(q.y - r.y, q.x - r.x) + .24 * sin(phase);
      const w = (15 - i * .38) * (.8 + .2 * cos(phase));
      const sway = i * .77 * sin(phase * .74);
      return (u:number) => ({
        x: p.x - sin(d) * (w * u + sway),
        y: p.y + cos(d) * (w * u + sway),
      });
    };
    let prev = edge(20);
    for (let i = 19; i >= 0; i--) {
      const t = now - i * .017;
      const cur = edge(i);
      const a = (1 - i / 20) * smooth((t-first.at)*16) * smooth((last.at-now+.22)*6);
      if (a > .002 && t <= last.at + .017) {
        const crease = cos(now * 14 - i * .58);
        g.poly([prev(-1), prev(1), cur(1), cur(-1)].flatMap(p => [p.x,p.y]))
          .fill({ color: crease > .23 ? 0xfff6df : crease < -.37 ? 0xd7b994 : 0xfde1ba, alpha:a });
        for (const side of [-1,1]) {
          line(g, prev(side), cur(side), 0x4d342e, 2.2, a*.76);
          const h=cur(.78*side);
          if (i%2) g.circle(h.x,h.y,1.35).fill({color:dark,alpha:a*.73});
        }
        if (i%3) line(g,cur(-.54),cur(i%3===1?.43:.11),0x775652,1.8,a*.74);
        else line(g,cur(-1),cur(1),0x84513c,1.3,a*.5);
      }
      prev = cur;
    }
  } else {
    for (let i = 16; i >= 0; i-=2) {
      const at = now - i * .022;
      if (at < first.at || at > last.at) continue;
      const p = locate(at);
      const a = (1 - i / 17) * smooth((at - first.at) * 7);
      const angle = sin(at * 21) * 0.56,
        q = rotated(p, angle);
      plate(g, p, 21, 9, angle, 0x84e798, a);
      line(g, q(-15, -5), q(15, -5), paper, 2, a);
      g.circle(p.x, p.y, 5).fill({ color: 0x216946, alpha: a });
    }
  }
  const lead = claim ? .31 : .12;
  if (now > first.at - lead && now < last.at + 0.24) {
    const a = smooth((now - first.at + lead) * 8) * smooth((last.at + 0.24 - now) * 5);
    if (!claim) {
      const { x, y } = head;
      // Wrapped notes on a tumbling roll. Its axis and the paper seam turn separately.
      const angle = 0.39 + 0.43 * sin(now * 8),
        at = rotated({ x, y }, angle);
      // The dark silhouette separates the hero roll from the flying
      // green bills at the turn over the red and white ticket stalls.
      for (let k = -22; k <= 21; k += 7) {
        const p = at(k,0);
        g.ellipse(p.x,p.y,18,29).fill({color:dark,alpha:a*.74});
      }
      for (let k = -22; k <= 21; k += 3) {
        const p = at(k, 0);
        const band = Math.abs(k) < 6;
        g.ellipse(p.x, p.y, 14, 25)
          .fill({ color: band ? gold : k < 0 ? 0x458352 : 0x69ad6b, alpha: a })
          .stroke({ color: k === -22 ? dark : band ? 0xffcb63 : 0x346c43, width: 2, alpha: a });
      }
      const face = at(21, 0);
      g.ellipse(face.x, face.y, 16, 25)
        .fill({ color: 0xb9ed99, alpha: a })
        .stroke({ color: dark, width: 2.6, alpha: a });
      for (const r of [5, 11]) g.ellipse(face.x, face.y, r, r * 1.56).stroke({ color: 0x397953, width: 3, alpha: a });
      const seam = sin(now * 12);
      line(g, at(-21, 18 * seam), at(20, 18 * seam), paper, 3, a * (0.5 + 0.5 * cos(now * 12)));
      line(g, at(-21, -17), at(11, -17), paper, 3, a * 0.82);
    } else {
      const tilt = -0.1 + 0.27 * sin(now * 11),
        at = rotated(head, tilt);
      plate(g, at(2, 3), 22, 31, tilt, dark, a * 0.65);
      plate(g, head, 21, 31, tilt, 0xfff5d8, a);
      g.poly([at(9, -31), at(9, -19), at(21, -19)].flatMap((p) => [p.x, p.y])).fill({ color: 0xc5aa8f, alpha: a });
      for (const y of [-15, -7, 1]) line(g, at(-14, y), at(y === 1 ? 1 : 13, y), 0x764d35, 2.8, a);
      const seal = at(8, 16);
      g.circle(seal.x, seal.y, 8).fill({ color: red, alpha: a });
      g.circle(seal.x, seal.y, 4.7).stroke({ color: paper, width: 1.6, alpha: a });
    }
  }
  if (claim && now > last.at - 0.46) {
    const t = now - last.at,
      a = smooth((t + 0.46) * 4) * smooth((1.8 - t) * 2);
    const fall = sat(1 + t / .4);
    const rise = Math.max(0,Math.min(217, last.y - (e.frameTop ?? last.y - 300) - 72));
    const bounce = sin(PI * sat(t * 5));
    const y = last.y - 11 - rise * (1 - fall ** 3) - 16 * bounce;
    const angle = -.19 + .16 * (1 - fall) + .047 * bounce;
    const at = rotated({x:last.x, y}, angle);
    g.ellipse(last.x, last.y+10, 107, 21).fill({color:dark, alpha:a*.34*fall});
    plate(g, at(0,6), 108, 30, angle, 0x661b1a, a*.9);
    plate(g, at(0,0), 108, 30, angle, red, a);
    for (const v of [-23,23]) line(g,at(-99,v),at(99,v),paper,2.7,a*.88);
    denied(g, last.x, y, 6.3, 1, a, angle);
  }
}

// Keep the stop, the arriving number plate and the retreat on one road.
function inspector(g: Graphics, e: Encore, b: Burst, t: number) {
  const r = b.road,
    dir = r && r.t < 0.5 ? -1 : 1;
  // Cross the intersection under power. Back up to the near stop
  // line and stay there, still carrying the evidence.
  const enter = smooth((t + 6.78) / 4.28);
  const reverse = smooth((t - 1.08) / 2.22);
  const span = r ? Math.min(60, r.length * Math.max(r.t, 1 - r.t)) : 0;
  const run = span * (1-enter) + Math.max(.36*span, span - 7.5) * reverse;
  const alpha = 1;
  const p = r ? lane(b, -dir * run / r.length, dir * r.width * .17) : undefined;
  const h = p ? p.heading + (dir < 0 ? PI : 0) : 0;
  const center = p ? worldToScreen(p.x, p.y, p.elev) : { x: e.origin.x - 92, y: e.origin.y + 34 };
  const shock = Math.max(0,t-.84);
  const spring = Math.exp(-11*shock) * sin(30*shock);
  const at = (u: number, v: number, z: number) => {
    // Compress the suspension under the sign, keeping the tires on the asphalt.
    if (z > 0) z -= .32 * spring;
    const s = worldToScreen(.91*(u * cos(h) - v * sin(h)), .91*(u * sin(h) + v * cos(h)), .91*z);
    return { x: center.x + s.x, y: center.y + s.y };
  };
  const face = (points: Pt[], color: number, a = alpha) =>
    g
      .poly(points.flatMap((p) => [p.x, p.y]))
      .fill({ color, alpha: a })
      .stroke({ color: dark, alpha: a, width: 1.8 });
  const side = cos(h) - sin(h) > 0 ? 1 : -1,
    end = cos(h) + sin(h) > 0 ? 1 : -1;
  const body = (w: number, d: number, z: number, top: number, paint: number, roof: number) => {
    const v = side * d,
      u = end * w;
    face([at(-w, v, z), at(w, v, z), at(w, v, top), at(-w, v, top)], paint);
    face([at(u, -d, z), at(u, d, z), at(u, d, top), at(u, -d, top)], paint);
    face([at(-w, -d, top), at(w, -d, top), at(w, d, top), at(-w, d, top)], roof);
  };
  face([at(-2, -0.89, 0), at(2, -0.89, 0), at(2, 0.89, 0), at(-2, 0.89, 0)], dark, 0.52 * alpha);
  body(1.99, 0.88, 0.27, 1.21, 0xd48824, 0xffcd41);
  const pane = (u: number, v: number, z: number) =>
    at(u * (1.35 - .44*z) - .12, v * (.81 - .10*z), 1.21 + .84*z);
  face([pane(-1,side,0),pane(1,side,0),pane(1,side,1),pane(-1,side,1)],0x193542);
  face([pane(end,-1,0),pane(end,1,0),pane(end,1,1),pane(end,-1,1)],0x32657b);
  for (const v of [-.56, -.25]) line(g, pane(end,v,0),pane(end,v+.39,1),0xb4e6ec,3,.63);
  face([pane(-1,-1,1),pane(1,-1,1),pane(1,1,1),pane(-1,1,1)],0xffdc58);
  for (const u of [-1,0,1]) line(g,pane(u,side,0),pane(u,side,1),gold,2.4);
  line(g, at(end*2,-.84,.45),at(end*2,.84,.45),0x393335,4);
  line(g, at(end*2,-.27,.85),at(end*2,.27,.85),end<0?paper:dark,4);
  line(g, at(-.12,side*.89,.4),at(-.12,side*.89,1.19),0x603323,1.5);
  const brake = smooth((t+3.19)*3)*smooth((1.08-t)*5) + smooth((t-2.73)*4);
  const backing = smooth((t-.97)*9)*smooth((3.28-t)*7);
  line(g, at(-1.91, side * 0.9, 0.88), at(1.91, side * 0.9, 0.88), paper, 3.5, alpha);
  for (const s of [-1, 1]) {
    const wheel = at(s * 1.29, side * 0.89, 0.4 + .32*spring);
    g.circle(wheel.x, wheel.y, 7.7).fill({ color: dark, alpha });
    g.circle(wheel.x, wheel.y, 3.2).fill({ color: 0xcecdc6, alpha });
    const bulb = at(end * 2, s * .64, .89);
    if (end>0) glow(g,bulb,17,paper,alpha);
    else {
      g.circle(bulb.x,bulb.y,4.2).fill(0x6d141d);
      g.circle(bulb.x,bulb.y,3.1).fill(0xff3834);
      glow(g,bulb,22,red,brake*.87);
      glow(g,at(-2,s*.39,.83),14,paper,backing);
    }
  }
  const lamp = at(0, 0, 2.42);
  line(g, at(0,-.51,2.12), at(0,.51,2.12), dark, 6);
  g.ellipse(lamp.x,lamp.y+3,7,4).fill(dark);
  g.circle(lamp.x, lamp.y, 5).fill({ color: red, alpha });
  glow(g, lamp, 24, gold, alpha * (0.54 + 0.46 * cos(t * 16)));
  const peek = smooth((t + 2.1) * 3.5) * smooth((0.62 - t) * 3.5);
  if (peek > 0) {
    const head = at(.51,side*(.82+peek*.65),1.45+peek*1.62+.09*sin(9*t));
    head.x -= peek * 16;
    head.y -= peek * 18;
    const vest = at(.54,side*.89,1.4);
    const wave = .36 * sin(13*t) - .45;
    const hand = {x:head.x - 20, y:head.y + 4 + 10*wave};
    line(g,vest,head,dark,17,peek);
    line(g,vest,head,0xf37227,12,peek);
    line(g, {x:head.x,y:head.y+14}, hand, dark, 7, peek);
    line(g, {x:head.x,y:head.y+14}, hand, gold, 4, peek);
    const sheet = rotated(hand,wave);
    plate(g,sheet(3,-9),8,11,wave,paper,peek);
    for(const y of [-15,-11,-7]) line(g,sheet(-2,y),sheet(7,y),0x714e3c,1.8,peek);
    g.circle(head.x, head.y, 9).fill({color:0xffc587,alpha:peek}).stroke({color:dark,width:2,alpha:peek});
    g.roundRect(head.x-6,head.y,15,4,1).fill({color:dark,alpha:peek});
    g.roundRect(head.x-10,head.y-11,20,10,5).fill({color:gold,alpha:peek}).stroke({color:dark,width:2,alpha:peek});
    line(g,{x:head.x-10,y:head.y-3},{x:head.x+13,y:head.y-3},0xffffa8,3,peek);
  }
  const attention = smooth((t + 2.05) * 6) * smooth((-0.5 - t) * 5);
  if (attention) {
    const x = lamp.x-29, y = lamp.y-78;
    for (const pad of [3,0]) {
      g.roundRect(x-4-pad, y-pad, 8+2*pad, 22+2*pad, 2)
        .circle(x,y+31,4+pad)
        .fill({color:pad ? dark : paper, alpha:attention});
    }
  }
  return { x: lamp.x, y: lamp.y - 14 };
}

function marquee(g: Graphics, anchor: Burst, t: number) {
  const b = { x: anchor.x, y: anchor.y + 23 };
  const a = smooth((t + 3.49) * 2) * smooth((0.67 - t) * 2.2);
  if (!a) return;
  const angle = 0.048 * sin(t * 4) + 0.32 * smooth(t + 0.58);
  const drop = sat((t + 0.61) / 0.61) ** 2;
  const x = b.x - 68,
    y = b.y - 143 + sat(t * 1.87) ** 2 * 63;
  const at = rotated({ x, y }, angle);
  // The panel tilts until its low corner lands. Its cast shadow draws
  // back to the uprights as the sign comes down.
  const height = b.y - y - 12;
  const shadow = (u: number, v: number) => {
    const p = at(u,v), rise = Math.max(0, b.y - 12 - p.y);
    return { x: p.x - rise*.56, y: b.y - 12 + rise*.16 };
  };
  const corners = [shadow(-122,-38), shadow(122,-38), shadow(122,38), shadow(-122,38)];
  g.poly(corners.flatMap(p=>[p.x,p.y])).fill({color:0x131c32,alpha:.22*a});
  for (const dx of [-70, 38]) {
    const foot = { x: x + dx, y: b.y - 12 };
    line(g, foot, {x:foot.x-height*.56,y:foot.y+height*.16}, dark, 5, .24*a);
    g.ellipse(foot.x + 4, foot.y + 2, 28, 7).fill({ color: dark, alpha: a * 0.31 });
    plate(g, foot, 16, 5, 0, dark, a);
    for (const offset of [-10, 10]) g.circle(foot.x + offset, foot.y - 1, 2.3).fill({ color: paper, alpha: a * 0.8 });
    line(g, foot, at(dx, 0), dark, 9, a);
    line(g, between(foot, at(dx, 0), 0.38), at(dx * 0.63, 24), dark, 5, a);
    line(g, { x: foot.x - 2, y: foot.y }, at(dx - 2, 0), 0x887561, 3, a);
  }
  plate(g, at(0, 5), 122, 38, angle, dark, a);
  plate(g, { x, y }, 122, 38, angle, 0xba3e23, a);
  plate(g, { x, y }, 113, 27, angle, 0x471f22, a);
  for (let i = -7; i <= 7; i++)
    for (const side of [-1, 1]) {
      const light = (0.55 + 0.45 * cos(i * 2 - t * 13)) * smooth((0.14 - t + 0.06 * sin(i)) * 7);
      const bulb = at(i * 15, side * 32);
      g.circle(bulb.x, bulb.y, 3).fill({ color: 0x602517, alpha: a });
      g.circle(bulb.x, bulb.y, 3).fill({ color: gold, alpha: a * light });
      glow(g, bulb, 12, gold, a * light);
    }
  // The E tears free from MOTEL, swings clear, then knocks the fuel cap.
  const paths = [
    [-14, 15, -14, -15, 0, 3, 14, -15, 14, 15],
    [-11, -15, 11, -15, 11, 15, -11, 15, -11, -15],
    [-14, -15, 14, -15, 0, -15, 0, 15],
    [13, -15, -12, -15, -12, 0, 9, 0, -12, 0, -12, 15, 13, 15],
    [-11, -15, -11, 15, 13, 15],
  ];
  for (const [i, path] of paths.entries()) {
    const p = at((i - 2) * 43, 0);
    const f = i === 3 ? drop : 0;
    const center = between(p, { x: b.x, y: b.y - 60 }, f);
    // First clear the next letter vertically, then catch the cap with
    // the middle prong and skip sideways underneath the low corner.
    center.x = mix(p.x, b.x + 4, f*f);
    const ricochet = i === 3 ? Math.max(0, t) : 0;
    center.x += 345 * ricochet + 12 * (1 - Math.exp(-16*ricochet));
    center.y += ricochet * (418 * ricochet - 205);
    const q = rotated(center, mix(angle, 1.57, f) + ricochet * 12);
    const light = smooth((t + 3.19 - .105*i)*6) * smooth((.45 - t + (i === 3 ? .13 : 0))*4);
    const trace = (width: number, color: number, opacity: number) => {
      const start = q(path[0], path[1]);
      g.moveTo(start.x, start.y);
      for (let j = 2; j < path.length; j += 2) {
        const to = q(path[j], path[j+1]);
        g.lineTo(to.x,to.y);
      }
      g.stroke({color,width,alpha:a*opacity,cap:'round',join:'round'});
    };
    trace(12.3, dark, .92);
    trace(9, 0xb34c24, 1);
    trace(8.8, 0xffa047, .84*light);
    trace(5.4, paper, .13+.87*light);
  }
  const c = { x: b.x, y: b.y - 19 };
  const opacity = a * sat(1 - t * 18);
  g.ellipse(c.x, c.y + 20, 24, 6).fill({ color: dark, alpha: 0.4 * opacity });
  plate(g, c, 17, 19, 0, 0xb62c19, opacity);
  g.ellipse(c.x, c.y - 19, 17, 6)
    .fill({ color: 0xff7657, alpha: opacity })
    .stroke({ color: dark, width: 2, alpha: opacity });
  line(g, { x: c.x - 17, y: c.y }, { x: c.x + 17, y: c.y }, paper, 6, opacity);
  line(g, { x: c.x - 9, y: c.y - 14 }, { x: c.x - 9, y: c.y + 15 }, 0xffad77, 3, opacity);
  g.ellipse(c.x + 5, c.y - 22, 6, 3.5).fill({ color: dark, alpha: opacity });
  g.ellipse(c.x + 5, c.y - 24, 5, 2.2).fill({ color: paper, alpha: opacity });
  if (t > -.065 && t < .16) {
    const pulse = smooth((t+.065)*16) * smooth((.16-t)*8);
    glow(g, { x: c.x+4, y: c.y - 24 }, 39, gold, pulse);
    if (t > 0) glow(g, c, 67, gold, pulse);
  }
}
// Project nearby canopies once. The pavement sits under both the trees
// and the dusk veil, so only unobstructed bulbs need an emissive pass.
type Canopy = Pt & { rx: number; ry: number };
const coverByLot = new WeakMap<Encore, Canopy[][]>();
function lotCover(e: Encore) {
  const cached = coverByLot.get(e);
  if (cached) return cached;
  const trees: Canopy[] = [];
  for (const p of e.world?.view.props ?? []) {
    if (p.broken) continue;
    if (p.crown) {
      const tip = crownPlacement(p);
      const { radius, height } = p.crown;
      trees.push({ ...worldToScreen(tip.x, tip.y, tip.z),
        rx: 1.4 * radius * ISO_W, ry: (1.24 * radius + .23 * height) * ISO_H });
    } else if (p.tree) {
      const crown = treeOf(getAsset(p.assetId))?.crown;
      if (!crown) continue;
      trees.push({ ...worldToScreen(p.x + p.w/2, p.y + p.d/2, p.elev + crown.z),
        rx: crown.spread * ISO_W, ry: crown.spread * ISO_H + 6 });
    }
  }
  const cover = e.outlines.map(o => trees.filter(c =>
    c.x + c.rx + 16 > o[3]!.x && c.x - c.rx - 16 < o[1]!.x &&
    c.y + c.ry + 16 > o[0]!.y && c.y - c.ry - 16 < o[2]!.y));
  coverByLot.set(e, cover);
  return cover;
}

export function lightFootprints(g: Graphics, pavement: Graphics, e: Encore) {
  const cover = lotCover(e);
  const t = e.age;
  // After the chase, one soft glint returns from the outer lots.
  // Follow the first shell's actual launch point and ignition time.
  const first = e.bursts[0];
  const source = first?.mortar ?? first;
  const lead = first ? first.at - (first.ascent ?? 1) - t : -1;
  for (const [i, outline] of e.outlines.entries()) {
    const age = t - 1.14 - i * 0.158,
      fade = smooth(age * 14) * smooth((7.35 + 0.022 * i - t) * 1.26);
    if (age <= 0 || !fade) continue;
    for (let j = 0; j < 4; j++) {
      const p = outline[j]!,
        q = outline[(j + 1) % 4]!;
      const n = Math.min(9, Math.max(2, Math.round(Math.hypot(q.x - p.x, q.y - p.y) / 35)));
      const stage = age * 5 - j;
      if (stage <= 0) break;
      const v = between(p, q, sat(stage));
      // The diagonal loses coverage as it approaches one pixel in the wide shot.
      const ground = cover[i]!.length ? pavement : g;
      line(ground, p, v, 0xff932a, 7, fade * .08);
      line(ground, p, v, 0xffad36, 3.2, fade * .41);
      const visibility = (point: Pt) => {
        let light = 1;
        for (const c of cover[i]!) {
          const r = Math.hypot((point.x - c.x) / (c.rx + 3), (point.y - c.y) / (c.ry + 3));
          light = Math.min(light, smooth((r - .8) * 2.5));
        }
        return light;
      };
      // A single travelling spark runs around the footprint. Keep
      // its reflection low on the asphalt as it rounds each corner.
      if (stage < 1) {
        const intensity = fade * smooth((4 - j - stage) * 4) * visibility(v);
        for (let m = 1; m <= 6; m++) {
          const r = 3 + m * 4;
          g.ellipse(v.x, v.y, r, r * .52).fill({ color: gold, alpha: (.21 - .029*m) * intensity });
        }
        g.circle(v.x,v.y,4.3).fill({ color: 0xfff8e7, alpha: intensity });
      }
      for (let k = 0; k < n; k++) {
        const dt = stage - k / n;
        if (dt < 0) break;
        // The spark leaves a light behind once it clears the bulb.
        const u = between(p, q, k / n);
        let glint = 0;
        if (source && lead > -.3 && lead < 1.5) {
          const travel = Math.min(1.2, Math.hypot(u.x - source.x, 1.45 * (u.y - source.y)) / 1080);
          glint = smooth(1 - Math.abs(lead - travel) / .3);
        }
        const a = fade * visibility(u) * smooth(dt * 9) * (.71 + .29 * Math.max(glint, sat(1 - dt / 2)));
        g.ellipse(u.x, u.y, 19 + 11 * glint, 8 + 5 * glint).fill({ color: gold, alpha: a * (.18 + .08 * glint) });
        g.ellipse(u.x, u.y, 9 + 4 * glint, 5 + 2 * glint).fill({ color: gold, alpha: a * (.37 + .09 * glint) });
        g.circle(u.x, u.y, 3.3 + glint).fill({ color: paper, alpha: a });
      }
    }
  }
}

export function drawStory(g: Graphics, e: Encore) {
  const beats = e.bursts,
    t = e.age,
    first = beats[0],
    last = beats.at(-1);
  if (e.signal) {
    // Reflect the actual two-lens beacon on the road. The dispatch and
    // the lenses share decorClock even when the ending starts mid-blink.
    const pulse = smooth(t * 1.7) * beaconLight(t - e.dispatchAt);
    const { x, y } = e.signal;
    if (pulse > 0) {
      // The two beams merge on the pavement below the cable.
      for (let j = 1; j <= 9; j++) {
        const radius = 8 + j * 5;
        g.ellipse(x,y+76,radius,radius*.32).fill({color:gold,alpha:(.071-.0074*j)*pulse});
      }
      for (const side of [-1, 1]) {
        const u = x + side * 13.86;
        g.ellipse(u-2.1, y-3.7, 2.7, 1.8).fill({color:0xfff6dc,alpha:.76*pulse});
        for (const w of [11,21,30])
          line(g,{x:u-w,y},{x:u+w,y},0xfff6bb,1.2,pulse*(32-w)*.015);
      }
    }
    return;
  }
  if (!first || !last) return;
  switch (e.show) {
    case 'Fireworks':
    case 'American Dream':
    case 'Grand Finale':
    case 'Full Clear':
      for (const b of beats) {
        if (b.kind !== 'star') continue;
        const age = t - b.at;
        if (age < -1 || age > .99) continue;
        const lift = age / (b.ascent ?? 1) + 1;
        if (lift < 0) continue;
        if (lift < .34) {
          const light = smooth(16*lift) * smooth(1-lift/.34);
          for (let j = 1; j <= 8; j++) {
            const r = (1 + j*4.7)*b.size;
            const p = b.mortar ?? b;
            g.ellipse(p.x,p.y,r,r*.33).fill({color:b.hue,alpha:light*(.137-.015*j)});
          }
        }
        if (age < -.05) continue;
        const a = smooth(1 + age*20) * sat(1 - age / .99);
        // Broad bounce light on the pavement with a broken glint at the centre.
        const phase = b.x * .21 + b.y * .05;
        for (let k=1; k<=9; k++) {
          const r = k * 12;
          g.ellipse(b.x, b.y, r * b.size, r * 0.39 * b.size).fill({ color: b.hue, alpha: a * (.078-.0075*k) });
        }
        for (let j = 0; j < 6; j++) {
          const dx = sin(j * 7.41 + phase) * 33,
            dy = cos(j * 13.8 + 2*phase) * 13;
          const q = { x: b.x + dx * b.size, y: b.y + dy * b.size };
          g.ellipse(q.x, q.y, (3 + j) * b.size, 1.05 * b.size).fill({
            color: j % 2 ? b.hue : paper,
            alpha: (.21 + .1 * cos(phase+j)) * a * a,
          });
        }
      }
      break;
    case 'Money Talks':
    case 'Insurance Nightmare':
      receipt(g, e, e.show === 'Insurance Nightmare');
      break;
    case 'Aftermath':
      marquee(g, first, t - first.at);
      break;
    case 'Final Notice':
    case 'Permit Denied':
      seal(g, last, t - last.at, e.show === 'Permit Denied');
      break;
    case 'Wrong Address': {
      const dt = t - first.at;
      const cab = inspector(g, e, first, dt);
      const k = sat(dt / 0.84),
        rebound = sat((dt - 0.84) * 4);
      const a = 1;
      const rise = Math.min(745,Math.max(90,first.y - (e.frameTop ?? first.y - 300) - 134)*4);
      const bounce = sin(PI * rebound);
      const swing = sin(k*PI);
      const q = {
        x: mix(first.x - 2, cab.x, k),
        y: mix(first.y - 89, cab.y, k) - rise*k*(1-k) - 21*bounce,
      };
      const angle = k*2*PI - .08 + .19*bounce + .054*sin(11*dt)*smooth((dt-1)*3)*smooth((3.65-dt)*2),
        at = rotated(q, angle);
      // Follow the sign from the footings over the road to the car.
      const ground = mix(first.y-13,cab.y+51,k);
      const shade = q.x - (ground-q.y)*.56;
      g.ellipse(shade,ground+(ground-q.y)*.16,42+9*swing,7+4*swing)
        .fill({color:dark,alpha:.23-.1*swing});
      for (const dx of [-25, 25]) {
        const foot = { x: first.x - 2 + dx, y: first.y-13 };
        const fold = sat(dt * (dx < 0 ? 4.2 : 3.5));
        const visible = smooth((.38-dt)*6);
        const end = {x:foot.x + sin(fold*1.48)*dx*2.7, y:foot.y-69*cos(fold*1.48)};
        g.ellipse(foot.x,foot.y,13,4).fill({color:dark,alpha:.54*visible});
        line(g,foot,{x:end.x-37*(1-fold),y:foot.y+12*(1-fold)},dark,5,.25*visible);
        line(g,foot,end,dark,8,visible);
        line(g,foot,end,0xab9271,3,visible);
      }
      plate(g, at(-4-5*swing, 6), 39, 23, angle, dark);
      plate(g, at(-3-4*swing, 4), 39, 23, angle, 0x788c82);
      plate(g, q, 39, 23, angle, paper, a);
      plate(g, q, 35, 19, angle, 0x125645, a);
      line(g,at(-31,-16),at(31,-16),0xa5eed0,2,.43+.46*swing);
      line(g,at(-32,16),at(32,16),0x012b25,3,.85);
      line(g, at(-11, -10), at(11, -10), paper, 5, a);
      line(g, at(11, -10), at(-6, 12), paper, 5, a);
      for (const side of [-1, 1])
        g.circle(at(side * 28, 0).x, at(side * 28, 0).y, 2.5).fill({ color: paper, alpha: a });
      break;
    }
    case 'Victory Lap': {
      const a = smooth((t - 0.18) * 3) * smooth((5.76 - t) * 2);
      const h = e.flight?.finishHeading ?? 0;
      const at = (i: number, j: number) => {
        const q = worldToScreen(0.49 * (j * cos(h) - i * sin(h)), 0.49 * (j * sin(h) + i * cos(h)));
        return { x: e.origin.x + q.x, y: e.origin.y + q.y };
      };
      for (const j of [-1.12,1.12]) line(g,at(-4.5,j),at(4.5,j),paper,1.8,a*.83);
      for (let i = 0; i < 9; i++)
        for (let j = 0; j < 2; j++) {
          const x = i - 4.5,
            y = j - 1;
          g.poly([at(x, y), at(x + 1, y), at(x + 1, y + 1), at(x, y + 1)].flatMap((p) => [p.x, p.y])).fill({
            color: (i + j) % 2 ? paper : dark,
            alpha: a * 0.78,
          });
        }
      break;
    }
  }
}
