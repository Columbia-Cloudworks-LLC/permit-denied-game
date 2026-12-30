import type { Graphics } from 'pixi.js';
import type { Prop } from '../../structure/types';
import { Masonry } from '../../world/cityPlans/districtStone';
import type { Town } from '../../world/town';
import { shade } from '../palette';
import { Exterior } from './exterior';
import { Gardens } from './gardens';
import { drawGatehouse } from './gatehouse';
import { gatepost, paintDrive, topiary, wingWall } from './privateDrive';
import { residence } from './residences';

const gold = 0xe7b74f,
  white = 0xfff1cc,
  iron = 0x233538;

// Dress the breakable gate itself. A painted stripe on the road would
// survive a breach. Salvage, collision and removal still use the catalog.
function barrier(g: Graphics, p: Prop) {
  const h = Math.max(0.12, 1 - p.pose.crush * 0.8);
  const m = new Masonry(
    g,
    p.x + p.pose.leanX * p.pose.lean * 0.34,
    p.y + p.pose.leanY * p.pose.lean * 0.34,
    p.elev,
    1,
    1,
    1,
    h,
  );
  const color = p.scorched ? 0x393733 : 0xb73628;
  const w = p.w;
  const f = m.panel(0, p.d, 0, w);
  for (let i = 0; i <= 10; i++) f.rect(((w - 0.048) * i) / 10, 0.09, 0.048, 1.262, iron);
  for (const z of [0.124, 1.246]) m.box(0, 0, w, p.d, z, 0.104, iron);
  f.rect(0, 0.749, w, 0.29, p.scorched ? 0x655b4d : white);
  for (let i = 0; i < 5; i++) {
    const x = (i * w) / 5;
    f.poly(
      [
        [x, 0.749],
        [x + 0.237, 0.749],
        [x + 0.438, 1.04],
        [x + 0.201, 1.04],
      ],
      color,
    );
  }
  for (const x of [0.01, w - 0.154]) {
    m.box(x, -0.02, 0.145, p.d + 0.04, 0, 1.521, iron);
    m.box(x + 0.011, -0.011, 0.123, p.d + 0.022, 1.524, 0.146, 0xff5926);
  }
}
export function bindCheckpoint(t: Town) {
  if (!residence(t) || !t.estateApproach?.villages.length) return;
  const { gate, villages } = t.estateApproach;
  for (const p of t.props) {
    if (p.assetId !== 'chain-link-gate' || p.w < p.d || p.drawSiteProp) continue;
    const x = p.x + p.w / 2,
      y = p.y + p.d / 2;
    const on = (u: number, v: number) => Math.hypot(x - u, y - v) < 0.25;
    if (on(gate.x, gate.y) || on(gate.x, gate.y - 17) || villages.some((v) => on(v.x, v.north - 5)))
      p.drawSiteProp = barrier;
  }
}

function helipad(a: Gardens) {
  const x = -10.87,
    y = 12.695;
  for (const [r, c] of [
    [5.82, shade(a.pave, 0.8)],
    [5.56, a.pave],
    [5.16, 0x454f51],
    [4.485, gold],
    [4.31, 0x525858],
  ])
    a.oval(x, y, r, r, c, 40);
  for (let i = 0; i < 12; i++) {
    const angle = (i * Math.PI) / 6;
    const u = x + 5.325 * Math.cos(angle),
      v = y + 5.325 * Math.sin(angle);
    a.m.cylinder(u, v, 0.02, 0.136, 0.115, iron, 6);
    a.m.cylinder(u, v, 0.131, 0.09, 0.051, 0xffcf57, 6);
  }
  for (const dx of [-1.57, 0.92]) a.rect(x + dx, y - 2.218, 0.65, 4.436, white);
  a.rect(x - 0.95, y - 0.326, 1.91, 0.652, white);
}

function landing(a: Gardens, side: number) {
  const x = side * 9;
  // A crescent planted around each landing, open in front of the door.
  const lawn = a.dry ? 0xe0ad78 : a.grass;
  for (const [r, c] of [
    [1, shade(a.pave, 0.67)],
    [0.973, a.pave],
    [0.925, lawn],
  ])
    a.oval(x, 0.45, 5.09 * r, 6.03 * r, c, 34);
  a.path(x - 2.91, -2.58, 5.82, 5.93);
  a.path(x - 0.646, 3.29, 1.811, 3.115);
}

function gardenArc(a: Gardens, side: number) {
  const x = side * 9;
  const accent = side;
  for (let i = 0; i <= 13; i++) {
    const t = (i - 4) * 0.185;
    const u = x + accent * 4.058 * Math.cos(t);
    const v = 0.4 + 5.009 * Math.sin(t);
    if (Math.abs(u - x) < 1.55) continue;
    if (i % 4 === 0) topiary(a, u, v, 0.729, i);
    else if (a.dry && i % 3 === 0) a.agave(u, v, 0.772);
    else a.bush(u, v, 0.661, i % 2 === 0);
  }
  // A smaller garden on the road side leaves both lateral driveways open.
  for (const k of [-1, 1]) {
    const u = x - side * 3.65,
      v = 0.5 + k * 2.734;
    a.bush(u, v, 0.551, true);
    if (k === 1) gatepost(a, u, v, 0.61);
  }
  for (const s of [-1, 1]) {
    a.bush(x + 2.16 * s, 4.286, 0.716, true);
    a.bush(x + 1.492 * s, 4.563, 0.433, true);
  }
  wingWall(a, side * 13.79, 1.353, side * 13.056, 4.281, 1.035);
  wingWall(a, side * 13.056, 4.281, side * 10.842, 6.079, 0.78);
  gatepost(a, side * 13.056, 4.281, 0.715);
  gatepost(a, side * 10.842, 6.079, 0.463);
}

// Flatwork is below the road mesh. Foliage, lanterns and the wing walls
// rise above it, including on the near side of an isometric bend.
export function paintApron(g: Graphics, t: Town, snow: boolean) {
  const p = residence(t),
    route = t.estateApproach;
  if (!p || !route?.villages.length) return;
  const m = new Masonry(g, route.gate.x, route.gate.y);
  const a = new Gardens(m, p, snow, t.look === 'autumn');
  helipad(a);
  // Taper towards the narrow neck above the checkpoint. Leave an aisle
  // between the visitor spaces and the backs of the two lodges.
  for (const [s, c] of [
    [1, shade(a.pave, 0.71)],
    [0.988, a.pave],
    [0.959, 0x656961],
  ]) {
    m.face(
      c,
      ...[
        [-14.78, 6.92],
        [-14.78, -9.89],
        [-11, -12.825],
        [-5.04, -14.197],
        [5.04, -14.197],
        [11, -12.825],
        [14.78, -9.89],
        [14.78, 6.92],
      ].map(([x, y]): [number, number, number] => [x * s, y * s, 0]),
    );
  }
  for (const side of [-1, 1]) {
    const cx = side * 9;
    a.rect(cx - 3.714, -11.72, 7.428, 4.99, 0x505957);
    for (let j = 0; j <= 3; j++) {
      const x = cx + (j - 1.5) * 2.424;
      a.rect(x - 0.044, -11.62, 0.088, 4.828, white);
      if (j < 3) m.box(x + 0.506, -11.162, 1.424, 0.189, 0.01, 0.13, 0xafa187);
    }
    // Side gates, paving inlays and room for a visitor to turn out.
    for (const y of [-4.38, 4.252]) a.rect(cx - 4.212, y, 8.424, 0.117, shade(a.pave, 1.25));
    a.path(cx - 4.148, 4.579, 8.296, 1.862);
    if (p.form === 'lanai') {
      a.oval(side * 7.9, 0.3, 4.24, 4.526, a.pave, 24);
      a.path(side * 7.9 - 0.631, 1.977, 1.65, 3.312);
    } else landing(a, side);
  }
}

function lodges(a: Gardens) {
  const { m } = a;
  for (const side of [-1, 1]) {
    for (let i = 0; i <= 5; i++) {
      const u = side * (6.637 + i * 1.121);
      if (i === 3) topiary(a, u, -12.525, 0.782, i);
      else a.bush(u, -12.303, 0.543, true);
    }
    if (a.p.form === 'lanai') {
      // Orchid Lagoon has two small built-in booths on the causeway.
      // Keep their original dimensions and the two views down the channel.
      const e = new Exterior(m.frame(side * 7.9 - 1.61, -0.984, 0, 0.7, 0.7, 0.767), a.p, a.snow, false);
      for (let j = 0; j < 5; j++) a.bush(side * (11.232 + 0.52 * Math.sin(j * 0.8)), j * 1.52 - 2.263, 0.674, true);
      wingWall(a, side * 12.469, -2.161, side * 12.67, 1.744, 0.712);
      wingWall(a, side * 12.67, 1.744, side * 11.274, 4.615, 0.548);
      topiary(a, side * 11.173, 3.519, 0.853, 1);
      gatepost(a, side * 11.274, 4.615, 0.666);
      drawGatehouse(e, side === -1 ? 'lookout' : 'guardhouse', 'HI', 4.6, 4.6);
      gatepost(a, side * 4.887, 3.352, 0.63);
    } else gardenArc(a, side);
  }
}

function forecourt(a: Gardens, t: Town) {
  const { m, p } = a;
  const stone = shade(a.pave, 1.114);
  lodges(a);
  // The HQ occupies the east terrace. Keep the apron and vehicle positions
  // between the lanes unobstructed, with two open sweeps of dressed stone.
  for (const side of [-1, 1]) {
    const x = side * 5.436;
    const corner = side < 0 ? 7.444 : 6.621;
    const r = side < 0 ? 2.243 : 1.183;
    a.oval(x, corner, r * 0.533, r, stone, 14);
    a.bush(x, corner + 0.38, 0.61, true);
    topiary(a, x, corner - 0.24, 0.864, 1);
    gatepost(a, x, -5.485, 0.843);
    gatepost(a, side * 4.881, p.form === 'lanai' ? -8.55 : -9.884, 0.82);
    // Guarded piers lead the player through the narrower inner barrier.
    a.bush(side * 4.498, -15.27, 0.545, true);
    const u = side * 5.752,
      v = 18.731;
    gatepost(a, u, v, 1.103);
    wingWall(a, u, v, side * 6.448, 16.593, 1.208);
    wingWall(a, side * 6.448, 16.593, side * 7.404, 15.894, 0.803);
    for (let j = 0; j < 4; j++) {
      const cx = side * (4.846 + 0.354 * j),
        cy = 17.515 - j * 0.62;
      if (a.dry && j % 2 === 0) a.agave(cx, cy, 0.621);
      else a.bush(cx, cy, 0.514, j < 3);
    }
    // Banded stone planters curve away from the traffic lane.
    for (let j = 0; j < 6; j++) {
      const angle = j * 0.316;
      const x = side * (5.382 + 3.58 * Math.sin(angle)),
        y = 18.779 + 1.788 * Math.cos(angle);
      a.oval(x, y, 0.814, 0.825, shade(a.pave, 0.72), 9);
      if (j === 4) topiary(a, x, y, 0.83, 1);
      else if (j === 2 && a.dry) a.agave(x, y, 0.802);
      else a.bush(x, y, 0.655, true);
    }
    // A gold and enamel marker brackets the outer stop line.
    const pen = m.panel(u - 1.21, v + 0.811, 0.729, 2.42);
    pen.box(0, 0.018, 0, 2.42, 0.172, 1.138, p.frame);
    pen.rect(0.067, 0.07, 2.286, 0.998, gold, 0.195);
    pen.rect(0.116, 0.122, 2.19, 0.884, iron, 0.199);
    pen.label(side < 0 ? 'PRIVATE' : 'ENTRY', 0.324, 0.492, white, 0.213, 0.98);
  }
  for (const v of t.estateApproach!.villages) {
    if (v === t.estateApproach!.villages[0]) continue;
    // Frame the upstream edge of the other resort too, where the existing
    // line of barricades crosses the inter-town road.
    for (const side of [-1, 1]) {
      const u = v.x - m.x + side * 5.263,
        y = v.north - m.y - 3.326;
      a.bush(u, y + 0.868, 0.653, true);
      gatepost(a, u, y, 0.723);
    }
  }
}

export function paintApproach(g: Graphics, t: Town, snow: boolean) {
  const p = residence(t),
    route = t.estateApproach;
  if (!p || !route?.villages.length) return;
  const gardens = (x: number, y: number) => new Gardens(new Masonry(g, x, y), p, snow, t.look === 'autumn');
  paintDrive(gardens(0, 0), t);
  forecourt(gardens(route.gate.x, route.gate.y), t);
}
