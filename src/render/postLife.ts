import type { Graphics } from 'pixi.js';
import type { Command } from '../sim/command';
import type { WorksPiece } from './worksStreet';
import { worldToScreen as project } from '../world/iso';
import { drawOrientedGround as mark } from './drawIso';
import { leaf } from './jointGround';

const tau = Math.PI * 2;
const pearl = 0xf3f8ee,
  amber = 0xffbd59,
  red = 0xdb3746,
  cyan = 0x89f7ff,
  ink = 0x162b40;
const clamp = (v: number) => Math.max(0, Math.min(1, v));

/** Project each stripe on the same moving surface, including the canton.
 * As a pressure front hits the gate, cloth snaps away from the blast. */
export function standard(g: Graphics, x: number, y: number, t: number, canada: boolean, shock = 0, size = 1) {
  const point = (u: number, v: number) => {
    const fold = Math.sin(8.8 * u - 4.4 * t + v * 0.39);
    const pulse = Math.sin(3.71 * t) * 0.5 + 0.5;
    const span = 48 + 3 * pulse + shock * 4;
    const wave = 3.22 * fold + 1.65 * Math.sin(15.6 * u - 6.43 * t) - 8 * shock;
    return [x + size * (span * u + u * fold * 1.4), y + size * (26 * v + u * wave + u * u * (3 - pulse * 2))] as [
      number,
      number,
    ];
  };
  const cloth = (a: number, b: number, w: number, h: number, color: number, alpha = 1) => {
    const up = [],
      down = [];
    for (let j = 0; j <= 7; j++) {
      const u = a + (j * w) / 7;
      up.push(point(u, b));
      down.push(point(u, b + h));
    }
    g.poly([...up, ...down.reverse()].flat()).fill({ color, alpha });
  };
  cloth(0, 0, 1, 1, red);
  if (canada) {
    cloth(0.24, 0, 0.52, 1, pearl);
    const [cx, cy] = point(0.5, 0.5);
    leaf(g, cx, cy, 8.72 * size, red, 1.1);
  } else {
    for (let i = 1; i < 13; i += 2) cloth(0, i / 13, 1, 1 / 13, pearl);
    cloth(0, 0, 0.438, 7 / 13, 0x214979);
    for (let j = 0; j < 3; j++)
      for (let i = 0; i < 4 - (j % 2); i++)
        g.circle(...point(0.059 + 0.105 * i + (j % 2) * 0.053, 0.095 + j * 0.17), 1.05 * size).fill(pearl);
  }
  for (let j = 0; j < 8; j++) {
    const a = j / 8,
      b = a + 0.125,
      k = Math.sin(a * 8.8 - 4.4 * t);
    g.poly([...point(a, 0), ...point(b, 0), ...point(b, 1), ...point(a, 1)]).fill({
      color: k < 0 ? ink : pearl,
      alpha: Math.abs(k) * 0.17,
    });
  }
}

/** Loose grit travels radially across the pad with a fast front. Small
 * flakes drift well after the front has hit the nearby snowbanks. */
function pressure(g: Graphics, x: number, y: number, r: number, t: number, snow: boolean) {
  const run = 1 - (1 - t) ** 3,
    sweep = r * (0.34 + run * 1.64);
  const dust = snow ? 0xc4ebf6 : 0xdfb375;
  for (let i = 0; i < 21; i++) {
    const a = (tau * i) / 21 + 0.089 * Math.sin(13 * i + x);
    const dx = Math.cos(a),
      dy = Math.sin(a);
    const s = sweep * (0.9 + 0.071 * Math.cos(7 * i + y));
    const qx = x + s * dx,
      qy = y + s * dy;
    const light = snow ? pearl : 0xffdb8e;
    if (t < 0.55) {
      mark(g, qx, qy, a + Math.PI / 2, r * (0.18 + 0.28 * (i % 3)), 0.16 + 0.47 * t, dust, (0.55 - t) * 0.53);
      mark(g, qx + 0.21 * dx, qy + 0.21 * dy, a + Math.PI / 2, r * 0.23, 0.05, light, (0.55 - t) * 0.83);
    }
    const u = t * (1 + (i % 3) * 0.22);
    if (u > 1) continue;
    const wind = 2.7 * u * u;
    const p = project(
      qx * 0.4 + (x + s * dx * (1 - (i % 4) * 0.143)) * 0.6 + wind,
      qy - wind * 0.36,
      u * (1 - u) * (2.5 + (i % 5))
    );
    const size = (4 + (i % 3) * 3) * (1 + u * 1.8);
    g.ellipse(p.x, p.y, size, size * 0.66).fill({ color: dust, alpha: (1 - u) * 0.29 });
    g.poly([p.x, p.y, p.x + 1, p.y - 5, p.x + 9, p.y + 1]).fill({ color: i % 2 ? light : ink, alpha: 1 - u });
  }
}

function strobe(g: Graphics, x: number, y: number, color: number, pulse: number) {
  const p = project(x, y, 0.13);
  for (let k = 1; k <= 3; k++) g.ellipse(p.x, p.y, 12 * k, 6 * k).fill({ color, alpha: (pulse * 0.16) / k });
  g.circle(p.x, p.y, 4 * pulse + 0.1).fill({ color: pearl, alpha: pulse });
}

export function postLife(c: Command, piece: WorksPiece) {
  const op = c.base;
  if (!op) return;
  const closing = c.w.siege?.end;
  const id = op.id,
    t = c.w.time + (closing?.time ?? 0),
    snow = id === 3 || id === 5 || id === 8;
  const powered = !c.captured && !c.w.blackout;
  // The simulation holds the last sortie in place during extraction.
  // Keep flags moving without replaying the same impact every frame.
  const flights = closing ? [] : c.flights;
  const hits: { x: number; y: number; r: number; u: number }[] = [];
  for (const f of flights) {
    for (const b of f.bursts) {
      const age = f.age - b.tick;
      // Smaller hits already throw their own sparks in IGNITION.
      if (age < 0 || age >= 60 || b.power < 125) continue;
      const r = Math.max(2.5, b.radius);
      hits.push({ x: b.x, y: b.y, r, u: age / 60 });
      piece(b, -12, (g) => pressure(g, b.x, b.y, r, age / 60, snow));
    }
  }
  const shock = (x: number, y: number) => {
    let j = 0;
    for (const h of hits) {
      const d = Math.hypot(x - h.x, y - h.y);
      const a = (h.u - d / (h.r * 6)) * 1.3;
      if (a > 0 && a < 1) j = Math.max(j, Math.sin(a * Math.PI * 2) * (1 - a) * clamp(2.3 - d / h.r));
    }
    return j;
  };
  for (const p of c.towers) {
    if (p.broken || (!powered && p.x >= 56)) continue;
    const x = p.x + p.w / 2,
      y = p.y + p.d / 2;
    const snap = shock(x, y);
    piece({ x, y }, 9.11, (g) => {
      if (x < 56) {
        const tip = project(x + 1.12, y + 0.74, 8.54);
        standard(g, tip.x, tip.y, t, id > 4, snap);
      }
      if (powered) {
        const eye = project(x - 0.75, y - 0.75, 7.69);
        const v = clamp(2 * Math.sin(t * 5 + x) - 0.92);
        g.circle(eye.x, eye.y, 8 + v * 8).fill({ color: red, alpha: v * 0.28 });
        g.circle(eye.x, eye.y, 3.19).fill(v > 0.2 ? pearl : red);
      }
    });
  }
  // Approach lights run in sequence toward the landing end. The snow
  // throws the pulse back up onto the apron. Cut power to stop the chase.
  if (powered) {
    const runway = id === 7 ? 35 : id === 8 ? 34 : id === 2 || id === 4 ? 38 : 50;
    const sweep = (t * 9) % 28;
    for (let i = 0; i <= 20; i++) {
      const amount = clamp(1 - Math.abs(sweep - i) * 0.51);
      if (!amount) continue;
      const x = 5 + 5.08 * i;
      for (const side of [-1, 1]) {
        const y = runway + side * 3.58;
        piece({ x, y }, -2, (g) => strobe(g, x, y, snow ? cyan : amber, amount));
      }
    }
    if (id === 8 || id === 2 || id === 4) {
      for (const x of [49, 63]) {
        for (let j = 0; j < 4; j++) {
          const y = 91.4 + j * 4.32;
          const v = clamp(Math.sin(t * 4 + j * 1.35) * 1.2 - 0.12);
          if (v) piece({ x, y }, -2, (g) => strobe(g, x, y, snow ? cyan : amber, v));
        }
      }
    }
  }

  // Vent fans, boiler plumes and reflected light disappear with the same
  // roof or stack they are mounted on. No new colliders or timed events.
  for (const [i, b] of c.w.town.buildings.entries()) {
    if (b.retired) continue;
    const site = op.sites[i];
    const chiller = id === 5 && site?.kind === 'depot';
    const exhaust = b.name === 'Motor pool' || b.name === 'Machine shop' || b.name === 'Bunkhouse';
    const control = site?.kind === 'tower' || site?.kind === 'radar';
    const x = b.x + b.w / 2,
      y = b.y + b.d / 2;
    const snap = shock(x, y);
    if (!exhaust && !chiller && !snap && !control) continue;
    if (!b.cells.every((v) => v.state === 'intact') || !b.roofs.every((v) => v.state === 'intact')) continue;
    const at = { x, y };
    if (snap || (powered && control))
      piece(at, -9, (g) => {
        const u = project(x, y);
        if (snap) g.ellipse(u.x, u.y, 187, 94).fill({ color: 0xffbb60, alpha: Math.abs(snap) * 0.32 });
        if (powered && control) {
          // Rotating green reflected light follows the dish, never the HUD.
          const angle = t * 1.45 + x;
          for (let j = 0; j < 5; j++) {
            const a = angle - 0.11 * j;
            mark(g, x + 4.76 * Math.cos(a), y + 4.76 * Math.sin(a), a, 2.66, 0.52, cyan, 0.11 - j * 0.018);
          }
        }
      });
    if (!(powered && (chiller || exhaust)) && !snap) continue;
    piece(at, (b.w + b.d) * 0.5 + 0.06, (g) => {
      if (snap) {
        const p = project(x, y, 3.1);
        g.ellipse(p.x, p.y, 64, 37).fill({ color: amber, alpha: Math.abs(snap) * 0.19 });
      }
      if (!powered || !(chiller || exhaust)) return;
      const bunk = b.name === 'Bunkhouse';
      const n = chiller ? 4 : b.name === 'Motor pool' ? 2 : 1;
      for (let j = 0; j < n; j++) {
        const u = b.x + (chiller ? 1.21 + (j % 2) * 2.36 : bunk ? b.w * 0.25 + 0.18 : b.w - 0.72);
        const v = b.y + (chiller ? 1 + Math.floor(j / 2) * 1.91 : bunk ? 0.8 : 0.73 + j * 0.79);
        const h = chiller ? 4 : bunk ? 4.4 : 4.46 - j * 0.36;
        for (let k = 0; k < 8; k++) {
          const f = (t * (chiller ? 0.96 : 0.58) + k / 8 + j * 0.53 + x * 0.29) % 1;
          const flow = f * (1.6 + Math.sin(t * 1.8 + f) * 0.46 + snap * 3.2);
          const q = project(u + flow, v - flow * 0.52, h + f * (chiller ? 1.47 : 2.46) - 0.6 * f * f);
          g.ellipse(q.x, q.y, 3 + f * 12, 3 + f * 8).fill({
            color: snow || chiller ? pearl : 0x4f5049,
            alpha: (1 - f) * (snow ? 0.37 : 0.21),
          });
        }
      }
    });
  }
}
