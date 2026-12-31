import type { Graphics } from 'pixi.js';
import type { CapitolSiege, Closing } from '../sim/capitolSiege';
import type { Dozer } from '../vehicle/dozer';
import type { WorksPiece } from './worksStreet';
import { worldToScreen as at } from '../world/iso';
import { clamp } from '../game/math';

const unit = (u: number) => clamp(u, 0, 1);
const fract = (a: number) => a - Math.floor(a);
const snow = 0xf2fcff,
  shale = 0x425e6e,
  bronze = 0x936144;
function scatter(g: Graphics, e: Closing, winter: boolean) {
  // Lift a fan of local snow, soil and aggregate as the doors strike
  // the surface, then again as the extraction cable takes the load.
  for (let sector = 0; sector < 9; sector++) {
    const lift = sector === 8;
    const cue = lift ? 4.95 : 1.26 + 0.095 * Math.abs(sector - 3.5) + (sector % 2) * 0.12;
    const age = e.time - cue;
    if (age < 0 || age > 1.56) continue;
    const length = lift ? 1.52 : 1.03;
    for (let j = 0; j < (lift ? 32 : 7); j++) {
      const i = j + sector * 7;
      const u = (age - (i % 4) * 0.028) / length;
      if (u < 0 || u >= 1) continue;
      const a = lift ? i * 2.39996 + cue * 1.4 : (sector * Math.PI) / 4 + Math.PI / 8 + (j - 3) * 0.111;
      const r = 2.68 + (1 - (1 - u) ** 3) * ((lift ? 4.36 : 2.43) + Math.sin(17 * i) * 1.86);
      const drift = u * u * 2.46;
      const p = at(
        e.x + Math.cos(a) * r + drift,
        e.y + Math.sin(a) * r - drift * 0.36,
        e.z + u * (1 - u) * (2 + (i % 5))
      );
      const k = 7 + u * 19 + (i % 7);
      const pale = winter ? 0xd2e7ee : 0xe5c598;
      g.ellipse(p.x, p.y, k, k * 0.51).fill({ color: pale, alpha: (1 - u) * 0.32 });
      const v = u * (1 - u) * (132 + Math.sin(a * 7) * 67);
      const c = i % 2 ? (winter ? snow : 0xf9e6bc) : shale;
      g.poly([p.x - v * 0.34, p.y - v, p.x - v * 0.34 + 2, p.y - v - 6, p.x - v * 0.34 + 8, p.y - v + 2]).fill({
        color: c,
        alpha: 1 - u,
      });
    }
  }
}

/** Three-dimensional wake particles, beneath the load, based only on
 * closing time. Each has a stable departure and a finite air time. */
function flightWake(g: Graphics, e: Closing, d: Dozer, winter: boolean, dc: boolean) {
  const t = e.time - 4.11;
  if (t <= 0) return;
  const z = d.elev ?? e.z;
  const k = unit(t / 0.8);
  const f = Math.max(0, t - 0.84);
  const step = e.north ? 1.8 : 1;
  const count = winter ? 103 : 54;
  for (let i = 0; i < count; i++) {
    const u = fract(t * (0.44 + (i % 6) * 0.086) + i * 0.61803),
      side = i % 2 ? 1 : -1;
    const a = 1.93 * t + i * 2.4 - u * 2.8;
    const span = (1.6 + (i % 23) * 0.46 + u * (2.9 + 2.6 * Math.sin(a))) * side;
    const distance = u * (7.8 + f * step) + (i % 4) - 2;
    const x = d.x + distance * (e.north ? 0.17 : 0.71) + span * 0.71;
    const y = d.y + distance * (e.north ? 0.86 : 0.71) - span * 0.71;
    const rise = Math.min(4.2, 0.7 + u * (1 - u) * (15 + (i % 9)));
    const p = at(x, y, z + rise - u * 5 + Math.cos(a) + (i % 5) - 2);
    const alpha = Math.sin(Math.PI * u) * k;
    if (winter) {
      const v = 2.6 + (i % 3) * 1.8 + f * 1.31;
      g.moveTo(p.x, p.y)
        .lineTo(p.x - v, p.y + v * 0.46)
        .stroke({ color: snow, width: 1.1 + (i % 3) * 0.5, alpha: alpha * 0.68 });
    } else {
      // The paperwork goes with the machine.
      const dx = ((i % 5) + 5) * Math.cos(a * 2.6),
        dy = ((i % 4) + 3) * Math.sin(a * 2.6);
      const curl = 3 * Math.sin(t * 7 + i);
      const paper = dc ? (i % 5 === 1 ? 0xc86c4a : i % 3 ? 0xffefd5 : 0xb6d3db) : i % 2 ? bronze : 0xe6c191;
      g.poly([
        p.x - dx,
        p.y - dy,
        p.x + dx,
        p.y + dy,
        p.x + dx - 2,
        p.y + dy + curl + 4,
        p.x - dx - 3,
        p.y - dy + 3,
      ]).fill({ color: paper, alpha: alpha * 0.84 });
      if (dc && i % 3 === 1)
        g.moveTo(p.x - dx * 0.7, p.y - dy * 0.7 + 2)
          .lineTo(p.x + dx * 0.7, p.y + dy * 0.7 + 2)
          .stroke({ color: shale, width: 1, alpha });
    }
  }
}

// Separate the ascending load from the surface. The banks pass underneath
// at differing speeds, breaking just short of the steel cable silhouette.
function movingBanks(g: Graphics, e: Closing, d: Dozer, winter: boolean) {
  const t = e.time - 5.32;
  if (t <= 0) return;
  const center = at(d.x, d.y, d.elev);
  const scale = unit(t / 1.1);
  for (let i = 0; i < 23; i++) {
    const speed = (e.north ? 0.16 : 0.11) + (i % 4) * 0.043;
    const u = fract(t * speed + i * 0.29173);
    const y = center.y + (u - 0.61) * 1583;
    const side = i % 2 ? 1 : -1;
    const x = center.x + side * (234 + 1390 * fract(i * 0.6741)) - (e.north ? 1.21 : 0.24) * (u - 0.6) * 870;
    const h = 35 + (i % 5) * 11;
    const alpha = Math.sin(Math.PI * u) * scale * unit((Math.abs(x - center.x) - 80) / 330);
    const shade = winter ? 0xbce2f2 : 0xf5dda5;
    for (let j = -2; j <= 2; j++) {
      const a = x + j * h * 1.22;
      const b = y - h * (0.23 * j + Math.cos(j * 3.7 + i) * 0.48);
      const w = h * (2.24 + Math.sin(i + j * 1.18) * 0.5);
      g.ellipse(a, b, w, h * 0.81).fill({ color: shade, alpha: alpha * 0.062 });
      g.ellipse(a + h * 0.32, b - h * 0.31, w * 0.72, h * 0.59).fill({ color: snow, alpha: alpha * 0.05 });
    }
  }
}

export function closingWeather(s: Pick<CapitolSiege, 'end' | 'dc' | 'ottawa' | 'w'>, d: Dozer, piece: WorksPiece) {
  const e = s.end;
  if (!e?.won) return;
  const t = e.time;
  const winter = s.ottawa || s.w.town.frozen || s.w.town.look === 'winter';
  if (t >= 1.21 && t < 6.52) piece(e, -8, (g) => scatter(g, e, winter));
  if (t > 4.11)
    piece(d, 2110, (g) => {
      movingBanks(g, e, d, winter);
      flightWake(g, e, d, winter, s.dc);
    });
}
