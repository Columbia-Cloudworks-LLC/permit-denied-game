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

export function drawSurvival(g: Graphics, town: Town, dz: Dozer, state?: Survival, show?: Encore) {
  g.clear();
  const ground = (x: number, y: number) => (town.network.grade ? heightAt(town.network.grade, x, y) : 0);
  if (state) {
    const t = state.time + (show?.age ?? 0);
    const p = worldToScreen(dz.x, dz.y, (dz.elev ?? 0) + 0.95);
    if (!show) {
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
          const r = 13 + (24 * a.delay) / WARNING;
          g.ellipse(to.x, to.y, r, r * 0.55).stroke({ color: dark, width: 4, alpha: 0.6 });
          g.ellipse(to.x, to.y, r, r * 0.55).stroke({ color: 0xff6945, width: 2.3 });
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
  const shade = show.show === 'Grid Down' ? 0.55 : show.show === 'Storm Front' ? 0.44 : 0.21;
  g.rect(x - 3600, y - 2300, 7200, 4600).fill({ color: 0x071128, alpha: shade * Math.min(1, show.age / 2) });
  for (const b of show.bursts) {
    const age = show.age - b.at;
    if (age > -1 && age < 2) {
      if (b.target) setPiece(g, show, b, age);
      burst(g, b, age);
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

function setPiece(g: Graphics, show: Encore, b: Burst, t: number) {
  const { x, y } = b;
  const alpha = Math.min(1, 1 + t, 2 - t);
  if (show.show === 'Meteor Shower' && t < 0) {
    const u = x + 260 * t,
      v = y + 580 * t;
    for (let i = 8; i >= 0; i--)
      g.circle(u - i * 9, v - i * 20, 21 - i * 2).fill({ color: i > 2 ? 0xf8581a : 0xffcf51, alpha: 1 - i / 9 });
    g.circle(u, v, 12).fill(0xfff5cf);
  }
  if (show.show === 'Act of God' && t >= 0 && t < 0.34) {
    for (let i = 0; i < 40; i++) {
      const r = 16 + i * 3.3,
        a = i * 0.62 + show.age * 8;
      const u = x + Math.sin(i * 0.09 + show.age * 3) * i,
        v = y - i * 9;
      g.ellipse(u, v, r, r * 0.27).fill({ color: 0x746f65, alpha: 0.3 });
      g.ellipse(u + Math.cos(a) * r, v + Math.sin(a) * r * 0.27, r * 0.35, 4).fill({ color: 0xd7cfb8, alpha: 0.64 });
      g.rect(u + Math.cos(a) * r * 1.27, v + Math.sin(a) * r * 0.4, 9, 5).fill(0x513727);
    }
  }
  if ((show.show === 'Final Notice' || show.show === 'Permit Denied') && b.size > 2 && t < 0.55) {
    const v = y - 850 * t * t;
    g.roundRect(x - 48, v - 165, 96, 120, 38)
      .fill(0x884632)
      .stroke({ color: dark, width: 6 });
    g.roundRect(x - 126, v - 66, 252, 54, 9)
      .fill(0xd19147)
      .stroke({ color: dark, width: 6 });
    g.rect(x - 120, v - 14, 240, 18).fill(dark);
  }
  if (show.show === 'Hostile Takeover' && show.world && t < 0.75) {
    const target = b.target!,
      heading = b.at * 2.3;
    drawDozer(
      g,
      {
        ...show.world.driver,
        heading,
        x: target.x + (target.w * target.cellSize) / 2 + Math.cos(heading) * t * 16,
        y: target.y + (target.d * target.cellSize) / 2 + Math.sin(heading) * t * 16,
        elev: target.elev,
        odo: (t + 1) * 16,
      },
      true,
    );
  }
  if (show.show === 'Sinkhole') {
    const r = 92 * Math.min(1, 1 + t);
    g.ellipse(x, y, r, r * 0.48)
      .fill({ color: 0x170f0b, alpha })
      .stroke({ color: 0x72472d, width: 8, alpha });
  }
  if (show.show === 'The Big One' || show.show === 'Gas Leak') {
    g.moveTo(x, y);
    for (let i = 1; i < 11; i++) g.lineTo(x + i * 13, y + i * 6 + Math.sin(i * 75) * 12);
    g.stroke({ color: show.show === 'Gas Leak' ? 0xffae42 : 0x171312, width: 5, alpha });
  }
}

function burst(g: Graphics, b: Burst, t: number) {
  const { x, y, kind, size: s, hue } = b;
  if (kind === 'star') {
    const h = 125 * s;
    if (t < 0) {
      const v = y - h * (1 - t * t);
      g.moveTo(x, v)
        .lineTo(x, Math.min(y, v + 42))
        .stroke({ color: hue, alpha: 0.72, width: 3 });
      g.circle(x, v, 4).fill(0xffffd6);
      return;
    }
    if (t > 1.65) return;
    const alpha = 1 - t / 1.65;
    for (let i = 0; i < 44; i++) {
      const a = (tau * i) / 44,
        r = (1 - Math.exp(-3 * t)) * s * (i % 2 ? 114 : 72);
      const dx = Math.cos(a) * r,
        dy = Math.sin(a) * r;
      const v = y - h + t * t * 36;
      g.moveTo(x + dx * 0.82, v + dy * 0.82 - 9 * t)
        .lineTo(x + dx, v + dy)
        .stroke({ color: i % 2 ? hue : 0xfff7ce, width: 3.2 * s, alpha });
      if (i % 3) g.circle(x + dx, v + dy, 2.8 * s).fill({ color: 0xffffff, alpha });
    }
    g.circle(x, y - h, 52 * s).fill({ color: hue, alpha: alpha ** 5 * 0.55 });
    return;
  }
  if (t < 0) return;
  const alpha = 1 - t * 0.5;
  if (kind === 'arc') {
    if (t > 0.48) return;
    for (let i = 0; i < 2; i++) {
      g.moveTo(x, y);
      for (let k = 1; k < 21; k++) g.lineTo(x + Math.sin(k * 76 + b.x + Math.floor(t * 12)) * 24 + k * 4, y - k * 22);
      g.stroke({ color: i ? 0xffffff : 0x4caeff, width: i ? 3 : 12, alpha: (i ? 1 : 0.5) * (1 - t * 2) });
    }
    for (const k of [4, 8, 13]) {
      const u = x + Math.sin(k * 76 + x + Math.floor(t * 12)) * 24 + k * 4,
        v = y - k * 22;
      for (const side of [-1, 1]) {
        g.moveTo(u, v)
          .lineTo(u + side * 31, v + 14)
          .lineTo(u + side * 25, v + 27)
          .lineTo(u + side * 72, v + 46)
          .lineTo(u + side * 95, v + 92)
          .stroke({ color: 0xadeaff, width: 2, alpha: 1 - t * 2 });
      }
    }
    g.circle(x, y, 88).fill({ color: 0x519aff, alpha: (0.5 - t) * 0.45 });
    g.circle(x, y, 42).fill({ color: cyan, alpha: 0.5 - t });
    return;
  }
  if (kind === 'money' || kind === 'claim') {
    for (let i = 0; i < 16; i++) {
      const u = x + Math.cos(i * 8.2) * 145 * t,
        v = y - (165 + i * 9) * t + 119 * t * t;
      g.roundRect(u, v, 20, 4 + 7 * Math.abs(Math.sin(i + t * 8)), 1)
        .fill({ color: kind === 'claim' ? 0xffefc3 : 0x70e197, alpha })
        .stroke({ color: dark, width: 1.4, alpha });
      g.circle(u + 10, v + 4, 3).fill({ color: kind === 'claim' ? 0xa83834 : 0x2c6444, alpha });
    }
    return;
  }
  const r = (1 - Math.exp(-3.4 * t)) * s;
  g.ellipse(x, y, 110 * r, 55 * r).stroke({ color: 0xffe9ab, width: 5 * s, alpha: alpha ** 4 });
  for (let i = 0; i < 16; i++) {
    const a = i * 2.4;
    const u = x + Math.cos(a) * 53 * r,
      v = y + Math.sin(a) * 31 * r - t * (37 + i * 2) * s;
    g.circle(u, v, (19 + (i % 5) * 6) * r).fill({ color: kind === 'dust' ? 0xd2be9e : 0x302d32, alpha: alpha * 0.66 });
    if (kind === 'blast' && t < 0.95) {
      g.circle(u, v, (32 + (i % 4) * 6) * r * (1 - t)).fill({ color: i % 2 ? 0xff5a1a : 0xffad20, alpha });
      g.circle(u, v, 22 * r * (1 - t)).fill({ color: 0xfff6af, alpha });
      g.moveTo(u, v)
        .lineTo(x + Math.cos(a) * 105 * r, v - 68 * r)
        .stroke({ color: gold, width: 2, alpha: alpha ** 3 });
    }
  }
}
