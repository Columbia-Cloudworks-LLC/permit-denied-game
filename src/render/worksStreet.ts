import { drawCommand } from './commandDraw';
import { armor, type Livery } from './armor';
import { sweeper } from './jointDraw';
import { drawSiege } from './siegeDraw';
import { drawWildlife } from './wildlifeDraw';
import { drawDetail } from './countyDetailDraw';
import type { Graphics } from 'pixi.js';
import type { DivineCommand } from './divineDraw';
import { blade, cross, type CountyWorks } from '../game/countyWorks';
import { offset, centre, type Point } from '../game/worksSites';
import { depthKey, worldToScreen } from '../world/iso';
import { drawOrientedGround, drawOrientedIsoBox, headingOffset } from './drawIso';
import { placard } from './publicWorks';

const amber = 0xffba30,
  orange = 0xf77619,
  ink = 0x1e2a2a,
  blue = 0x50ceff,
  white = 0xfff4c1;

/** A replacement draws the entire body, including the chassis. */
export type WorksPiece = (p: Point, shift: number, paint: (g: Graphics) => void,
  replaces?: import('../vehicle/types').VehicleState) => void;
export function submitWorks(
  w: CountyWorks,
  driver: import('../vehicle/dozer').Dozer,
  submit: (cmd: DivineCommand) => void,
  visible: (x: number, y: number, margin?: number) => boolean
) {
  let id = 0;
  const piece: WorksPiece = (at, shift, run, replaces) => {
    // Airframes and their shadows can cross a narrow screen long before
    // the target enters the viewport. Ordinary street furniture stays local.
    const sweep = shift >= 3000 || shift === -8;
    if (!visible(at.x, at.y, sweep ? 58 : 3)) return;
    const bridge = replaces?.deckId ? replaces.layer * 17000 + 4500 : 0;
    const depth = depthKey(at.x, at.y, replaces?.elev ?? 0) + shift * 1000 + bridge;
    submit({ key: 'pw:' + id++, depth, mobile: true, run, replaces, airborne: shift >= 3000 });
  };
  const lamp = (g: Graphics, a: Point, z: number, c: number, r = 4) => {
    const p = worldToScreen(a.x, a.y, z);
    g.circle(p.x, p.y, r * 2.6)
      .fill({ color: c, alpha: 0.19 })
      .circle(p.x, p.y, r)
      .fill(c)
      .circle(p.x, p.y, r * 0.5)
      .fill(white);
  };
  // Retiring an order, capturing a vehicle, or rolling the closing film
  // silences its targeting effects. The machine keeps the same body.
  const end = w.siege?.end;
  const parked = (v: import('../vehicle/types').VehicleState, livery: Livery, aim: number) => {
    if (!w.town.vehicles.includes(v)) return;
    piece(v, 0, g => armor(g, v, v.elev, v.heading, aim, livery,0,v.status==='wreck'), v);
  };
  if (w.command) {
    for (const u of w.command.post?.guards ?? []) {
      if (!end && !u.down) continue;
      const v = u.v;
      if (u.role === 'ice' && v.status === 'operational')
        piece(v, 0, g => sweeper(g,v,v.elev,v.heading,w.time),v);
      else if (u.role === 'armor' || u.role === 'chief')
        parked(v, u.role === 'chief' ? 'chief' : 'leopard', u.heading);
    }
    for (const e of w.command.escorts) {
      const v = e.v, a = e.cover ?? e.target;
      if (end || v.status !== 'operational')
        parked(v, 'escort', Math.atan2(a.y-v.y,a.x-v.x));
    }
  }
  if (w.siege) {
    for (const u of w.siege.battle?.units ?? []) {
      if ((end || u.lost || u.v.status==='wreck') && u.heavy) parked(u.v, u.friendly ? 'abrams' : 'leopard', u.aim);
    }
    for (const u of w.siege.column.units) {
      if ((end || u.lost || u.v.status==='wreck') && u.tank) {
        const at = end ?? driver;
        parked(u.v, w.siege.canada ? 'leopard' : 'sentinel', Math.atan2(at.y-u.v.y,at.x-u.v.x));
      }
    }
    drawSiege(w.siege,driver,piece);
    if (w.siege.end) return;
  }
  if(w.command)drawCommand(w.command,driver,piece);
  drawDetail(w,driver,piece);
  if (w.wildlife) drawWildlife(w.wildlife, submit, visible);
  const cable = w.line.link;
  const anchor = cable?.vehicle ?? w.line.target;
  if (anchor && !w.watch)
    piece(anchor, 6, (g) => {
      const p = worldToScreen(anchor.x, anchor.y, anchor.elev + 1.4);
      if (!cable) {
        g.arc(p.x, p.y, 10, 0, 2.2).stroke({ width: 2.5, color: amber });
        g.arc(p.x, p.y, 10, Math.PI, Math.PI + 2.2).stroke({ width: 2.5, color: amber });
      }
    });
  if (cable)
    piece(driver, 9, (g) => {
      const a = cable.vehicle,
        p = worldToScreen(a.x, a.y, a.elev + 0.7);
      const end = worldToScreen(driver.x, driver.y, (driver.elev ?? 0) + 0.94);
      const sway = 12 * (1 - cable.tension);
      const x = (p.x + end.x) / 2,
        y = (p.y + end.y) / 2 + sway;
      const color = cable.tension > 0.82 ? 0xff5326 : amber;
      for (const width of [5, 2.4])
        g.moveTo(p.x, p.y)
          .quadraticCurveTo(x, y, end.x, end.y)
          .stroke({ color: width === 5 ? ink : color, width });
      for (let i = 1; i < 12; i += 2) {
        const t = i / 12;
        g.circle(p.x * (1 - t) + end.x * t, p.y * (1 - t) + end.y * t + 2 * t * (1 - t) * sway, 2.1).fill(ink);
      }
      g.circle(p.x, p.y, 5).fill(ink).circle(p.x, p.y, 3).fill(color);
    });
  for (const s of w.sites) {
    const v = s.plow,
      live = s.phase === 'warning' || s.phase === 'rolling',
      ready = s.phase === 'ready';
    const blink = Math.floor(w.time * (live ? 7 : 2)) % 2 === 0;
    const h = s.heading,
      z = s.water.elev + 0.035;
    if (s.armed)
      piece(s, -8, (g) => {
        for (let i = 0; i < 8; i++) {
          const p = offset(s, cross(s), -i * 0.65);
          drawOrientedGround(g, p.x, p.y, h, 1.45, 0.34, blue, blink ? 0.85 : 0.48, z + 0.01);
        }
      });
    if (live || ready)
      piece(s, -9, (g) => {
        for (const sign of [-1, 1]) {
          const p = headingOffset(s.x, s.y, h, -3.7, sign * 1.22);
          drawOrientedGround(g, p.x, p.y, h, 10.5, 0.075, amber, 0.87, z);
          for (let i = 1; i < 6; i++) {
            const q = headingOffset(s.x, s.y, h, -1.22 * i, sign * 0.29);
            drawOrientedGround(
              g,
              q.x,
              q.y,
              h - sign * 0.82,
              0.83,
              0.19,
              i === Math.floor(w.time * 5) % 6 ? white : amber,
              live ? 0.95 : 0.58,
              z
            );
          }
        }
        if (live)
          for (let i = 0.7; i < s.reach + 1; i += 0.55) {
            const a = cross(s) + s.trim * 0.44,
              q = offset(s, a, i);
            drawOrientedGround(g, q.x, q.y, a, 0.3, 0.21, blink ? white : amber, 0.92, z + 0.035);
          }
      });
    for (const [prop, tint] of [
      [s.water, blue],
      [s.power, amber],
    ] as const) {
      if (prop.broken) continue;
      const c = centre(prop);
      piece(c, 1, (g) => {
        const p = worldToScreen(c.x, c.y, prop.elev + 1.75);
        g.poly([p.x, p.y + 7, p.x - 6, p.y - 3, p.x + 6, p.y - 3]).fill(ink);
        g.poly([p.x, p.y + 5, p.x - 4, p.y - 2, p.x + 4, p.y - 2]).fill(tint);
        if (live || blink) lamp(g, c, prop.elev + 1.02, tint, 2.5);
      });
    }
    if (v.status === 'operational')
      piece(v, .008, (g) => {
        const b = blade(s),
          lift = v.elev + (live ? 0.05 : 0.42);
        for (const r of [-1, 1]) {
          const p = headingOffset(v.x, v.y, v.heading, 1.45, r * 0.56);
          drawOrientedIsoBox(g, p.x, p.y, v.heading, 1.96, 0.16, lift + 0.28, 0.21, orange, 0xae481b, ink);
        }
        drawOrientedIsoBox(g, b.x, b.y, b.heading, b.w, b.d, lift, 0.79, orange, 0xbe561e, 0x863519);
        drawOrientedIsoBox(g, b.x, b.y, b.heading, 0.4, b.d, lift + 0.78, 0.14, amber, ink, ink);
        for (let i = -4; i <= 4; i++) {
          const p = headingOffset(b.x, b.y, b.heading, 0, i * 0.36);
          drawOrientedIsoBox(g, p.x, p.y, b.heading, 0.4, 0.17, lift + 0.92, 0.035, ink, ink, ink);
        }
        drawOrientedIsoBox(g, v.x, v.y, v.heading, 1.1, 1.23, v.elev + 1.84, 0.16, orange, 0xb24b12, ink);
        if (ready) {
          for (const side of [-1, 1]) {
            const a = headingOffset(v.x, v.y, v.heading, -1.23, side * 0.48);
            lamp(g, a, v.elev + 0.65, blink ? amber : orange, 2.5);
          }
        }
        if (ready || live) {
          lamp(g, v, v.elev + 2.21, blink ? amber : orange);
          placard(g, v.x, v.y, v.elev + 4, (live ? 'PW ' : '') + s.number, live && blink ? white : amber);
        }
      });
  }
  for (const j of w.jets)
    piece(j, 6, (g) => {
      const head = worldToScreen(j.x, j.y, j.z + 0.56);
      if (j.station) {
        const a = cross(j.station);
        for (let i = 0; i < 6; i++) {
          const p = offset(j, a, -i - (j.age % 1));
          drawOrientedGround(g, p.x, p.y, a, 0.64, 2.35, blue, 0.28 * (1 - j.age / 2), j.z + 0.055);
        }
      }
      for (let i = -2; i <= 2; i++) {
        const t = (j.age * 3 + i * 0.25 + 1) % 1,
          n = (j.station ? 7 : 4.8) * Math.min(1, j.age * 9);
        const x = j.x + (j.dx - j.dy * i * 0.068) * n,
          y = j.y + (j.dy + j.dx * i * 0.068) * n;
        const peak = worldToScreen((j.x + x) / 2, (j.y + y) / 2, j.z + 2 + t * 0.68);
        const end = worldToScreen(x, y, j.z + 0.14);
        g.moveTo(head.x, head.y)
          .quadraticCurveTo(peak.x, peak.y, end.x, end.y)
          .stroke({ color: i % 2 ? blue : 0xdafbff, width: 2.7, alpha: 0.67 * (1 - j.age / 2) });
      }
    });
}
