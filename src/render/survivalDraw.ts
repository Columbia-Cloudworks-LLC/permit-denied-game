import { drawDozer } from './vehicles';
import type { Graphics } from 'pixi.js';
import type { Burst, Encore } from '../fx/encore';
import { WARNING, type Survival } from '../sim/survival';
import type { Dozer } from '../vehicle/dozer';
import { heightAt } from '../world/elevation';
import { worldToScreen } from '../world/iso';
import type { Town } from '../world/town';

const tau = 2 * Math.PI;
const dark = 0x15222b,
  gold = 0xffbd28,
  cyan = 0x70faff;
const tint = (n: number) => (n >= 30 ? 0xff7930 : n >= 20 ? gold : n >= 10 ? 0xca85ff : n >= 5 ? 0x59baff : 0xd6ecf5);

type Fittings = {
  plates: number;
  change?: { from: number; at: number };
  cable?: NonNullable<Dozer['look']>['cable'];
  released?: number;
};
const fittings = new WeakMap<Survival, Fittings>();

// Derive short transitions from the last presented pose, without changing combat or replay input.
function drawFittings(g: Graphics, dz: Dozer, state: Survival) {
  const plates = dz.look?.plates ?? 0;
  const prior = fittings.get(state) ?? { plates };
  if (plates !== prior.plates) {
    prior.change = { from: prior.plates, at: state.time };
    prior.plates = plates;
  }
  fittings.set(state, prior);
  const c = Math.cos(dz.heading), s = Math.sin(dz.heading);
  const change = prior.change;
  if (change && state.time - change.at < .38) {
    const age = (state.time - change.at) / .38;
    const loss = plates < change.from;
    const spread = loss ? age : 1 - age;
    for (let i = Math.min(plates, change.from); i < Math.max(plates, change.from); i++) {
      for (const side of [-1, 1]) {
        const back = .9 - i * .275, lateral = side * (.62 + spread * (1 + .17 * i));
        const p = worldToScreen(dz.x - c*back - s*lateral, dz.y - s*back + c*lateral,
          (dz.elev ?? 0) + .85 + (loss ? age*(2.8 - age*3.6) : spread));
        const u = Math.sin(spread*5)*5, v = Math.cos(spread*5)*5;
        g.poly([p.x-u,p.y-v,p.x+v,p.y-u,p.x+u,p.y+v,p.x-v,p.y+u])
          .fill({color:0x486c84,alpha:1-spread}).stroke({width:1.5,color:0xb4eaff,alpha:1-spread});
      }
    }
  }
  if (dz.look?.cable) {
    prior.cable = dz.look.cable;
    prior.released = undefined;
  } else if (prior.cable && dz.look?.aux === 'wrecking_harpoon') {
    prior.released ??= state.time;
    const left = 1 - (state.time - prior.released) / .42;
    if (left <= 0) { prior.cable = undefined; return; }
    const a = worldToScreen(dz.x-c+.34*s,dz.y-s-.34*c,(dz.elev ?? 0)+1.1);
    const b = worldToScreen(prior.cable.x,prior.cable.y,prior.cable.z);
    const x = a.x+(b.x-a.x)*left, y = a.y+(b.y-a.y)*left;
    g.moveTo(a.x,a.y).lineTo(x,y).stroke({color:dark,width:2});
    g.circle(x,y,3).fill(gold);
  }
}

export function drawSurvival(g: Graphics, town: Town, dz: Dozer, state?: Survival, show?: Encore) {
  g.clear();
  const ground = (x: number, y: number) => (town.network.grade ? heightAt(town.network.grade, x, y) : 0);
  if (state) {
    const t = state.time + (show?.age ?? 0);
    const p = worldToScreen(dz.x, dz.y, (dz.elev ?? 0) + 0.95);
    if (!show) {
      drawFittings(g, dz, state);
      const h = dz.heading, c = Math.cos(h), s = Math.sin(h);
      const rear = (back: number, side: number, height: number) =>
        worldToScreen(dz.x - c*back - s*side, dz.y - s*back + c*side, (dz.elev ?? 0) + height);
      // Stressed shoes glow and spit sparks at ground level, separate from
      // hood smoke and the higher welding arcs of a drone repair.
      if (dz.track >= 50 && !dz.fall) {
        const critical = dz.track >= 75;
        for (const side of [-1, 1]) {
          const from = rear(.88, side * .84, .18);
          const to = rear(-.88, side * .84, .18);
          g.moveTo(from.x, from.y).lineTo(to.x, to.y)
            .stroke({ color: critical ? 0xfa3210 : 0xff9719, width: 5, alpha: .78 });
          for (let i = 0; i < (critical ? 5 : 2); i++) {
            const age = (t * 3 + i * .37) % 1;
            const shoe = rear(.74 - i * (critical ? .37 : 1.48), side * .84, .18);
            const tip = rear(.74 - i * (critical ? .37 : 1.48) + age * .35,
              side * (.84 + age * .47), .18 + age * (1 - age));
            g.moveTo(shoe.x, shoe.y).lineTo(tip.x, tip.y)
              .stroke({ color: 0xffee95, width: 2, alpha: 1 - age * .7 });
          }
        }
      }
      const hood = rear(.68,0,1.23);
      const damage = dz.look?.engineDamage ?? 0;
      if (damage && !dz.fall) {
        // Steam starts at the first breach. Soot and the hot seam persist through armor repairs.
        const count = Math.ceil(damage) + 2;
        const steam = damage < 1;
        for (let i = 0; i < count; i++) {
          const age = (t * (.48 + .13 * damage) + i / count) % 1;
          // Drift away from the cab mast even when the tail faces the camera.
          const drift = hood.x < p.x ? -1 : 1;
          const x = hood.x + age * drift * (25 + 5 * Math.sin(i * 2 + t));
          const y = hood.y - age * (29 + damage * 12);
          const r = 3 + age * (5 + damage * 2);
          g.circle(x, y, r + 1).fill({ color: steam ? 0x393e46 : 0xe0c7a4, alpha: .42 * (1 - age) });
          g.circle(x, y, r).fill({ color: steam ? 0xfff8db : damage > 1 ? 0x211f20 : 0x65564c, alpha: .87 * (1 - age) });
        }
        if (damage >= 2) {
          g.ellipse(hood.x, hood.y, 4 + damage, 2 + damage).fill({ color: 0xff4d13, alpha: .74 });
          g.circle(hood.x, hood.y, damage).fill(0xffdb68);
        }
      }
      const welding = state.repair > .32;
      if (welding || (damage >= 3 && (t*(damage===4?5:2))%1 < .32)) {
        for (const side of [-1,1]) {
          const at = welding ? rear(.55,side*.69,1.03) : hood;
          const reach = 6+7*Math.abs(Math.sin(48*t));
          g.moveTo(at.x,at.y).lineTo(at.x+side*6,at.y-5).lineTo(at.x+side*4,at.y-8)
            .lineTo(at.x+side*reach,at.y-reach-3).stroke({color:welding?cyan:0xffb732,width:2});
          g.circle(at.x,at.y,2.5).fill(0xffffed);
        }
      }
      if (dz.look?.aux==='jato_thrusters' && dz.look.reload !== undefined) {
        for (const side of [-1,1]) {
          const age=(t*2+side*.2)%1, vent=rear(1.5+.4*age,side*.49,1+age);
          g.circle(vent.x,vent.y,2+age*5).fill({color:0xf1f6fc,alpha:.55*(1-age)});
        }
      }
      for (const s of state.scrap) {
        if (s.life <= 0 || Math.hypot(dz.x - s.x, dz.y - s.y) > 38) continue;
        const { x, y } = worldToScreen(s.x, s.y, ground(s.x, s.y) + 0.3);
        const c = tint(s.value),
          z = y - 3 - Math.sin(t * 4 + x);
        g.ellipse(x, y + 3, 6, 2).fill({ color: dark, alpha: 0.44 });
        g.circle(x, z, 7).fill({ color: c, alpha: 0.24 });
        g.poly([x - 5, z, x, z - 4, x + 5, z, x, z + 4])
          .fill(dark)
          .stroke({ color: c, width: 1.15 });
        g.rect(x - 2.4, z - 0.6, 4.8, 1.2)
          .rect(x - 0.6, z - 2.4, 1.2, 4.8)
          .fill(c);
      }
      for (const a of state.attacks) {
        const v = a.source;
        const from = worldToScreen(v.x, v.y, (v.elev ?? 0) + 1.25);
        const to = a.hit ? p : worldToScreen(a.x, a.y, ground(a.x, a.y) + 0.35);
        if (a.delay > 0) {
          const r = 45 + (22 * a.delay) / WARNING;
          // The footprint is the actual 1.45-unit impact radius. The outer light converges onto it.
          g.ellipse(to.x,to.y,45,22.5).fill({color:0xff5422,alpha:.19});
          g.poly([from.x,from.y,to.x-12,to.y,to.x+12,to.y]).fill({color:0xff8144,alpha:.16});
          g.ellipse(to.x, to.y, r, r * 0.5).stroke({ color: dark, width: 8, alpha: 0.9 });
          g.ellipse(to.x, to.y, r, r * 0.5).stroke({ color: 0xfff4ce, width: 6 });
          g.ellipse(to.x, to.y, r, r * 0.5).stroke({ color: 0xff4924, width: 3 });
          g.moveTo(from.x, from.y).lineTo(to.x, to.y).stroke({ color: 0xff592e, width: 1.6, alpha: 0.64 });
          g.circle(from.x, from.y, 5).fill(0xff592e).stroke({ color: 0xffeed7, width: 1.6 });
        } else {
          g.moveTo(from.x, from.y).lineTo(to.x, to.y).stroke({ color: 0xff681d, width: 5, alpha: 0.7 });
          g.moveTo(from.x, from.y).lineTo(to.x, to.y).stroke({ color: 0xfffbb7, width: 2 });
          g.circle(from.x, from.y, 7).circle(to.x, to.y, 4).fill(0xffffcc);
        }
      }
      if (state.hit || state.repair) {
        const r = state.hit ? 30 - state.hit * 50 : 42 - state.repair * 32;
        g.ellipse(p.x, p.y, r, r * 0.62).stroke({
          color: state.hit ? 0xff6635 : cyan,
          width: 2.6,
          alpha: state.hit ? 1 : state.repair * 1.4,
        });
      }
    }
  }
  if (!show || show.reduced) return;
  const { x, y } = show.origin;
  for (const [i, b] of show.bursts.entries()) {
    const age = show.age - b.at;
    if (age > -1 && age < 2 && !show.failure) {
      const last = show.bursts[i - 1];
      if (b.target) setPiece(g, show, b, age, last);
      burst(g, b, age, show, last);
    }
  }
  if (show.show === 'Wrong Address') {
    // The county inspector rolls in, brakes, flashes the roof light and backs out.
    const f = Math.min(1, Math.max(0, (show.age - 1.5) / 3)) * Math.min(1, Math.max(0, (9 - show.age) / 2.5));
    const u = x - 92 - (1 - f) * 1100,
      v = y + 34 - (1 - f) * 550;
    g.ellipse(u, v, 39, 16).fill({ color: dark, alpha: 0.42 });
    for (const dx of [-20, 16])
      g.circle(u + dx, v + dx * 0.5 + 5, 8)
        .fill(dark)
        .circle(u + dx, v + dx * 0.5 + 5, 3)
        .fill(0x9aa6a6);
    g.poly([u - 39, v - 32, u + 28, v, u + 28, v + 12, u - 39, v - 19])
      .fill(0xc38636)
      .stroke({ color: dark, width: 2 });
    g.poly([u - 39, v - 32, u - 25, v - 39, u + 42, v - 7, u + 28, v]).fill(0xffd552);
    g.poly([u - 21, v - 26, u - 16, v - 41, u + 5, v - 31, u + 13, v - 10])
      .fill(0x294454)
      .stroke({ color: gold, width: 3 });
    g.circle(u - 6, v - 39, 5).fill(Math.sin(show.age * 16) > 0 ? gold : 0xf74e2c);
    if (show.age > 4.5 && show.age < 6.5)
      g.roundRect(u - 10, v - 87, 8, 23, 2)
        .circle(u - 6, v - 55, 4)
        .fill(0xfff6c2);
  }
}

type At = { x: number; y: number };
const sat = (t: number) => Math.min(1, Math.max(0, t));
const { sin, cos } = Math;
function shard(g: Graphics, x: number, y: number, r: number, a: number, color: number, alpha: number) {
  const u = r * cos(a),
    v = r * sin(a);
  g.poly([x - u, y - v, x + v * 0.42, y - u * 0.42, x + u, y + v, x - v * 0.3, y + u * 0.3]).fill({ color, alpha });
}
function form(g: Graphics, x: number, y: number, phase: number, bill: boolean, alpha: number) {
  const r = bill ? 14.5 : 12.8,
    tilt = 3 * sin(phase * 1.6),
    fold = (bill ? 9 : 14) * cos(phase),
    edge = 2.1 * sin(phase);
  const face = fold > 0;
  const color = bill ? (face ? 0x9ae293 : 0x436049) : face ? 0xffecd2 : 0xc5b49a;
  g.poly([x - r, y - tilt, x, y - edge, x, y + fold - edge, x - r, y + fold - tilt]).fill({ color, alpha });
  g.poly([x, y - edge, x + r, y + tilt, x + r, y + fold + tilt, x, y + fold - edge]).fill({
    color: bill ? (face ? 0x69b174 : 0x345d46) : face ? 0xfffcdf : 0xae9985,
    alpha,
  });
  if (Math.abs(fold) > 3) {
    g.moveTo(x - r * 0.76, y - tilt * 0.76 + fold * 0.31)
      .lineTo(x - 1, y - edge + fold * 0.31)
      .stroke({ color: bill ? 0x204335 : 0x684939, width: 1.15, alpha });
    shard(g, x + r * 0.44, y + tilt * 0.44 + fold * 0.65, 2.9, phase * 0.38, bill ? 0x2a5834 : 0xc12721, alpha);
  }
}

function fault(g: Graphics, p: At, q: At, seed: number, alpha: number, width: number) {
  const n = 16,
    dx = q.x - p.x,
    dy = q.y - p.y,
    len = Math.hypot(dx, dy) || 1;
  const pts = [];
  for (let i = 0; i <= n; i++) {
    const f = i / n,
      r = sin(f * Math.PI) * sin(seed + i * 721) * Math.min(24, len * 0.093);
    const x = p.x + dx * f - (r * dy) / len,
      y = p.y + dy * f + (r * dx) / len;
    pts.push(x, y);
    if (i === 5 || i === 9 || i === 12) {
      const dir = sin(seed * 2 + i);
      g.moveTo(x, y)
        .lineTo(x + dir * 37, y + 5)
        .lineTo(x + dir * 28, y + 22)
        .lineTo(x + dir * 76, y + 49)
        .stroke({ color: 0x9be5ff, width: 1.35, alpha });
    }
  }
  for (const [color, k, a] of [
    [0x285bff, 6, 0.14],
    [0x5cfaff, 2.65, 0.52],
    [0xf4ffff, 1, 1],
  ] as const) {
    g.moveTo(pts[0]!, pts[1]!);
    for (let j = 2; j < pts.length; j += 2) g.lineTo(pts[j]!, pts[j + 1]!);
    g.stroke({ color, width: width * k, alpha: alpha * a });
  }
}

// Each beat uses the previous physical hit, never a random screen coordinate.
function setPiece(g: Graphics, show: Encore, b: Burst, t: number, previous?: Burst) {
  const { x, y } = b,
    name = show.show;
  const alpha = sat(Math.min(1 + t, 2 - t));
  if (name === 'Controlled Demolition' && t < 0.28 && b.target) {
    const w = b.target;
    for (let i = 0; i < 6; i++) {
      const p = worldToScreen(w.x + w.cellSize * (0.4 + (i * (w.w - 0.8)) / 5), w.y + w.cellSize * w.d, w.elev);
      const u = t + 0.69 - i * 0.119;
      if (u < 0 || u > 0.51) continue;
      for (let j = 0; j < 8; j++) {
        const dx = sin(j * 7.71 + i) * u * 87,
          dy = (j * 19 - 72) * u;
        shard(
          g,
          p.x + dx,
          p.y + dy,
          3 + u * 31,
          j * 0.7 + u * 6,
          u < 0.085 ? 0xffe6b2 : 0xb8a38d,
          0.86 * (1 - u / 0.51),
        );
      }
    }
  }
  if (name === 'Meteor Shower' && t < 0) {
    const u = x + 260 * t,
      v = y + 580 * t;
    shard(g, u, y + 40 * t, 41 + 28 * t, 0.36, 0x261529, 0.34 * alpha);
    for (let i = 0; i < 16; i++) {
      const dx = sin(i * 713 + show.age * 15) * 17,
        q = 10 + i * 6;
      g.moveTo(u + dx, v)
        .lineTo(u - 0.44 * q + dx * 0.43, v - q)
        .stroke({
          color: i < 5 ? 0xfffaad : i < 9 ? 0xffad32 : 0xff5214,
          width: 17 - i * 0.79,
          alpha: 0.86 - i * 0.035,
        });
    }
    shard(g, u, v, 26, 1.15, 0xffe09a, 1);
    shard(g, u + 2, v, 19, 0.95, 0x6a332c, 1);
  }
  if (name === 'Gas Leak') {
    for (let i = 0; i < 38; i++) {
      const a = i < 16 ? i : 16 - (i - 16) * 0.28,
        dy = i < 16 ? i * 0.5 : 8 + (i - 16) * 0.54;
      const u = x + a * 13,
        v = y + dy * 12 + sin(i * 3.5 + show.age * 12) * 2.1;
      const f = t + i / 52;
      if (f < 0) shard(g, u, v, 10 + sin(3.1 * i) * 2, i * 0.02, 0xeee7ab, 0.31 * alpha);
      else if (f < 0.27) {
        shard(g, u, v - 14 * f, 14, 1.7 + sin(i * 77) * 0.25, 0xff5616, 1 - f / 0.27);
        shard(g, u, v, 9, 1.4, 0xfff7a2, 1 - f / 0.27);
      }
    }
  }
  if ((name === 'Chain Reaction' || name === 'Domino Effect') && previous && t < 0) {
    const u = 1 + t / (b.at - previous.at);
    if (u < 0) return;
    const source = previous.landing ?? previous;
    const f = (a: number) => ({
      x: source.x + (x - source.x) * a,
      y: source.y + (y - source.y) * a - (name === 'Chain Reaction' ? 418 : 175) * a * (1 - a),
    });
    for (let i = 0; i < 16; i++) {
      const a = u - i * 0.013;
      if (a < 0) break;
      const pt = f(a);
      if (name === 'Chain Reaction') {
        shard(
          g,
          pt.x + sin(i) * i * 0.38,
          pt.y + i * sin(i * 33.8) * 0.6,
          8 - i * 0.42,
          show.age * 7 + i,
          i < 4 ? 0xffef95 : 0xff6812,
          1 - i / 16,
        );
      } else if (i % 4 === 0) shard(g, pt.x, pt.y, 32 - i * 1.7, 0.41 + a * 1.27, 0x584139, 1 - i / 16);
    }
  }
  if (name === 'Act of God' && t > -0.44 && t < 0.59) {
    const f = sat(Math.min((0.59 - t) * 3.6, (0.44 + t) * 4));
    for (let i = 0; i < 76; i++) {
      const r = 15 + i * 1.92,
        a = i * 0.734 + show.age * 7.4;
      const u = x + sin(i * 0.039 + show.age * 1.8) * i * 0.78,
        v = y - i * 4.8;
      const dx = cos(a) * r,
        dy = sin(a) * r * 0.29;
      g.moveTo(u + dx, v + dy)
        .quadraticCurveTo(u - dy * 3, v + dx * 0.31, u - dx, v - dy - 7)
        .stroke({ color: i % 3 ? 0x493b3a : 0xdabb98, width: 9 + r * 0.09, alpha: f * 0.29 });
      if (i % 3 === 2) form(g, u + dx, v + dy, a, false, f);
      if (i % 5 === 0) shard(g, u - dx, v - dy, 8, a, 0x372728, f);
      if (i === 24) {
        g.moveTo(u + dx - 9, v + dy + 29)
          .lineTo(u + dx + 8, v + dy - 23)
          .stroke({ color: 0x87857a, width: 3.5, alpha: f });
        g.poly([u + dx - 14, v + dy - 31, u + dx + 21, v + dy - 19, u + dx + 17, v + dy - 9, u + dx - 18, v + dy - 21])
          .fill({ color: 0x1b7551, alpha: f })
          .stroke({ color: 0xffffff, width: 1, alpha: f });
      }
    }
  }
  if (name === 'Sinkhole') {
    const r = 132 * sat(0.78 + t * 0.91);
    const pts = [];
    for (let i = 0; i < 19; i++) {
      const a = (tau * i) / 19,
        u = cos(a) * r * (1 + 0.16 * cos(i * 63)),
        v = sin(a) * r * 0.43 * (1 + 0.21 * sin(i * 85));
      pts.push(x + u, y + v);
      g.moveTo(x + u * 0.82, y + v * 0.86)
        .lineTo(x + u * 1.22 + v * 0.38, y + v * 1.11)
        .lineTo(x + u * 1.45, y + v * 1.56)
        .stroke({ color: 0x201418, width: 2.64, alpha });
    }
    g.poly(pts)
      .fill({ color: 0x251a17, alpha: alpha * 0.89 })
      .stroke({ color: 0x77462b, width: 6, alpha });
    for (let i = 0; i < 19; i++) {
      const j = i * 2,
        k = (j + 2) % pts.length;
      const u = pts[j]!,
        v = pts[j + 1]!,
        a = pts[k]!,
        c = pts[k + 1]!;
      g.poly([u, v, a, c, x + (a - x) * 0.88, y + 0.84 * (c - y) + 12, x + (u - x) * 0.8, y + 0.8 * (v - y) + 9]).fill({
        color: i % 2 ? 0x61402c : 0x49322b,
        alpha,
      });
      shard(g, u, v, 17, sin(i + show.age * 0.5), i % 2 ? 0x887058 : 0x656262, alpha);
    }
  }
  if (name === 'The Big One') {
    for (const sign of [-1, 1]) {
      for (let i = 0; i < 15 * sat(t + 1); i++) {
        const u = x + sign * i * 17,
          v = y + sign * i * 6 + sin(i * 97) * 13;
        g.moveTo(u, v)
          .lineTo(u + sign * 17, y + sign * (i + 1) * 6 + sin((i + 1) * 97) * 13)
          .stroke({ color: 0x271d1d, width: 6 - i * 0.28, alpha });
        shard(g, u + 2, v - 5 - 12 * sat(1 - Math.abs(t) * 2), 11, sin(i * 73.5), 0x886953, alpha);
      }
    }
  }
  if (name === 'Budget Cuts' && t > 0) {
    const u = x + sin(7 * t) * 23,
      v = y + 25;
    g.moveTo(x, y - 19)
      .lineTo(u, v)
      .stroke({ color: dark, width: 2, alpha });
    g.poly([u - 8, v + 5, u - 4, v - 4, u + 4, v - 4, u + 8, v + 5]).fill({ color: 0x61523b, alpha });
    shard(g, u, v + 6, 8, 0.04, 0xffc45b, alpha * (0.6 + 0.4 * cos(t * 37)));
  }
  if (name === 'Wrong Address' && t < 0) {
    const f = sat((1 + t) * 1.55);
    shard(g, x + 52 + 27 * f, y - 115 + 105 * f * f, 10, f * 4.1, 0x986248, alpha);
  }
  if ((name === 'Final Notice' || name === 'Permit Denied') && b.size > 2) {
    if (t < 0) {
      const r = 123 * (1 + t * 0.76);
      g.poly([x - r, y - 12, x, y - 12 - r * 0.34, x + r, y - 7, x, y + r * 0.32]).fill({
        color: 0x231930,
        alpha: 0.7 * alpha,
      });
    }
    if (t < 0.54) {
      const v = y - (t < 0 ? 910 * t * t : 1550 * t * t);
      g.roundRect(x - 48, v - 161, 96, 120, 38)
        .fill(0x884632)
        .stroke({ color: dark, width: 6 });
      g.roundRect(x - 126, v - 66, 252, 54, 9)
        .fill(0xd19147)
        .stroke({ color: dark, width: 6 });
      g.rect(x - 120, v - 14, 240, 18).fill(dark);
      g.rect(x - 36, v - 146, 11, 59).fill(0xbd7153);
    }
    if (t > 0) {
      for (let i = 0; i < 42; i++) {
        const a = i * 2.4;
        form(g, x + cos(a) * t * 177, y - (92 + i * 4) * t + 132 * t * t, a + 10 * t, false, alpha);
      }
      g.poly([x - 98, y - 7, x - 64, y - 28, x + 102, y + 9, x + 67, y + 29]).stroke({
        color: 0xac2025,
        alpha,
        width: 7,
      });
    }
  }
  if (name === 'Hostile Takeover' && show.world && t < 0.78 && b.target) {
    const target = b.target,
      heading = b.at * 2.3;
    const at = (u: number) => ({
      x: target.x + (target.w * target.cellSize) / 2 + cos(heading) * u * 14,
      y: target.y + (target.d * target.cellSize) / 2 + sin(heading) * u * 14,
    });
    for (let i = 0; i < 18; i++) {
      const q = at(t - i * 0.039),
        p = worldToScreen(q.x, q.y, target.elev);
      shard(g, p.x, p.y - i * 0.42, 16 + i * 0.89, i * 6.7 + show.age, 0xbc9473, (1 - i / 18) * 0.52);
      if (i < 5) shard(g, p.x + 8 * sin(i), p.y + i, 6, i * 1.65, 0xffdd5e, 0.85);
      if (i % 3 === 0)
        for (const j of [-0.72, 0.72]) {
          const a = worldToScreen(q.x + j * sin(heading), q.y - j * cos(heading), target.elev);
          const q2 = at(t - i * 0.039 + 0.109),
            c = worldToScreen(q2.x + j * sin(heading), q2.y - j * cos(heading), target.elev);
          g.moveTo(a.x, a.y)
            .lineTo(c.x, c.y)
            .stroke({ color: 0x352823, width: 6, alpha: alpha * 0.64 });
        }
    }
    drawDozer(g, { ...show.world.driver, heading, ...at(t), elev: target.elev, odo: (t + 1) * 14 }, true);
  }
}
function burst(g: Graphics, b: Burst, t: number, show: Encore, previous?: Burst) {
  const { x, y, kind, size: s, hue } = b;
  if (kind === 'star') {
    const h = 162 * s;
    if (t < 0) {
      const u = x + sin(t * 3) * 19,
        v = y - h * (1 - t * t);
      g.moveTo(u, v)
        .quadraticCurveTo(u - 4, v + 16, u - 8, Math.min(y, v + 42))
        .stroke({ color: hue, width: 2.6, alpha: 0.79 });
      shard(g, u, v, 6, 1.5, 0xfff9d0, 1);
      return;
    }
    if (t > 1.86) return;
    const mode = Math.floor(b.at * 26) % 3;
    const alpha = sat(1 - t / 1.86);
    for (let i = 0; i < 66; i++) {
      const angle = (tau * i) / 66 + sin(i * 82.1) * 0.065;
      const speed = (1 - Math.exp(-2.9 * t)) * s * (mode === 0 ? (i % 3 === 2 ? 161 : 115) : 130 + sin(i * 233.5) * 36);
      const dx = cos(angle) * speed,
        dy = sin(angle) * speed * (mode === 1 ? 0.72 : 1);
      const v = y - h + t * t * (mode === 2 ? 67 : 39) + t * sin(i * 120) * 16;
      const u = x + dx + t * 13;
      const k = (0.36 - 0.11 * t) * sat(1 - t * 0.38);
      const core = i % 5 === 0 ? 0xfffdeb : hue;
      const fade = Math.sqrt(alpha) * (0.87 + 0.13 * sin(i * 61 + t * 17));
      g.moveTo(u - k * dx, v + dy * (1 - k) - t * 12)
        .lineTo(u, v + dy)
        .stroke({ color: core, width: 4.1 * s, alpha: fade });
      if (i % 3 !== 1) shard(g, u, v + dy, 5.1 * s, angle, 0xfffbd3, fade);
      if (mode === 2 && i % 4 === 0) shard(g, u - dx * 0.14, v + dy - 9, 2.8, angle, 0xffbb49, fade);
    }
    return;
  }
  if (t < 0) return;
  const alpha = 1 - t * 0.5;
  if (kind === 'arc') {
    if (t > 0.43) return;
    const seed = x + Math.floor(t * 15);
    if (show.show === 'Grid Down') {
      const p = previous ?? show.origin;
      const via = { x: (p.x + x) * 0.5, y: (p.y + y) * 0.5 - 64 };
      fault(g, p, via, seed, 1 - t * 2, 2.4);
      fault(g, via, b, seed + 23, 1 - t * 2, 2.4);
      for (let i = 0; i < 5; i++) shard(g, x + i * 8, y - i * 2, 8, i * 0.7, 0xaaffff, 1 - t * 2);
    } else fault(g, { x: x + 81, y: y - 660 }, b, seed, 1 - t * 2, 3.2);
    return;
  }
  if (kind === 'money' || kind === 'claim') {
    const bill = kind === 'money';
    for (let i = 0; i < 22; i++) {
      const u = x + cos(i * 8.2) * 185 * t + sin(i + t * 6) * t * 14;
      const v = y - (215 + i * 7) * t + 128 * t * t;
      form(g, u, Math.min(y + 26 + sin(i * 6.6) * 23, v), i + t * 8, bill, alpha);
    }
    if (bill && t > 1 && show.world) {
      const d = show.world.driver;
      const p = worldToScreen(d.x + cos(d.heading) * 1.53, d.y + sin(d.heading) * 1.53, (d.elev ?? 0) + 0.7);
      form(g, p.x, p.y, 1.7 * b.at, true, sat((t - 1) * 4) * alpha * 2);
    }
  }
}
