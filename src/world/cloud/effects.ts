import { MONUMENT_BALL_GIRTH as G } from '../../structure/monument';
import { spray } from './fitting';
import { heronPark } from './park';
import { daylight } from '../../render/lighting';
import { rod, type Point } from './metal';
import { drum, enamel, iron, oxide, wheel, zinc, face } from './metal';
import type { Graphics } from 'pixi.js';
import { fountainCommands, type DecorPiece } from '../../render/cityDecor';
import { drawWorldPoly } from '../../render/drawIso';
import { box } from '../../render/uraniumSigns';
import { ROOFTOP_KINDS, rooftopPose } from '../../structure/rooftop';
import { depthKey } from '../iso';
import type { Span, Station } from './annex';
import { cream, hot, label, paint, piece, silver, slab, steel, supply } from './art';
import type { Campus } from './systems';

const ink = 0x1a313c,
  amber = 0xffbb43,
  mint = 0x7effcf,
  rust = 0xa53822;
function pipe(s: Span) {
  const { x, y, w, d } = s;
  return piece(
    x - 0.84,
    y - 0.84,
    w + 1.68,
    d + 1.68,
    6.6,
    (g) => {
      const run = (u: number, v: number, z: number, l: number, r: number, h: number, c: number) =>
        box(g, x + (w ? u : v), y + (w ? v : u), z, w ? l : r, w ? r : l, h, c);
      const length = w + d;
      run(0, -0.74, 4.8, length, 1.48, 0.19, iron);
      for (const v of [-0.69, 0.15]) {
        run(0, v, 5, length, 0.56, 0.56, v < 0 ? enamel : zinc);
        run(0, v + 0.09, 5.56, length, 0.35, 0.046, v < 0 ? 0x64988f : 0xb5b9ac);
        for (const u of [0.3, length * 0.46, length - 0.48]) {
          run(u, v - 0.07, 4.91, 0.2, 0.7, 0.77, oxide);
          run(u + 0.06, v - 0.09, 4.89, 0.072, 0.74, 0.81, steel);
        }
      }
      run(length * 0.38, -0.87, 4.62, 0.22, 1.75, 0.26, steel);
      const u = length * 0.64;
      run(u, 0.09, 5.28, 0.57, 0.65, 0.41, iron);
      wheel(g, x + (w ? u + 0.3 : 0.43), y + (w ? 0.43 : u + 0.3), 5.69, 0.46);
      drum(g, x + (w ? u : -0.4), y + (w ? -0.4 : u), 5.57, 0.145, 0.62, zinc, iron);
    },
    depthKey(x + w + 2.7, y + d + 2.7, 5.67),
  );
}

function press(g: Graphics, s: Station, t: number, on: boolean) {
  const { x, y } = s;
  for (const u of [-1.94, 1.77]) box(g, x + u, y + 2.94, 0, 0.22, 0.23, 0.47, steel);
  box(g, x - 2, y - 2.2, 0.28, 4, 5.62, 0.37, ink);
  for (let i = 0; i < 15; i++) box(g, x - 1.87, y - 2.15 + i * 0.37, 0.65, 3.74, 0.31, 0.13, silver);
  for (let i = 0; i < 3; i++) {
    const v = y - 2.15 + ((t * 1.84 + i * 1.84) % 5.52);
    if (v > y + 2.04) continue;
    box(g, x - 1.28, v, 0.78, 2.56, 1.48, 0.03, cream);
    for (let j = 0; j < 4; j++) slab(g, x - 1.1, v + 0.2 + j * 0.24, 1.26 - j * 0.12, 0.064, steel, 0.82);
    if (v > y) slab(g, x + 0.22, v + 0.75, 0.75, 0.43, rust, 0.82);
  }
  const z = 0.84 + (on ? 2.25 * (1 - Math.max(0, Math.cos((t + 0.03) * Math.PI * 2)) ** 4) : 2.18);
  box(g, x - 0.4, y - 0.52, z + 0.82, 0.8, 1.04, 3.72 - z, silver);
  box(g, x - 1.8, y - 0.92, z, 3.6, 1.9, 0.87, rust);
  label(g, x - 1.8, y + 1, z + 0.45, 3.6, 'DENIED', cream, 0.095);
}

function fallout(pieces: DecorPiece[], s: Station) {
  const { x, y, kind, age } = s;
  if (kind === 'permit') {
    const pop = Math.min(1, age * 1.7);
    pieces.push(
      piece(x - 3, y + 1, 6, 2, 5, (g) => {
        const z = 0.12 + pop * 0.48 + Math.max(0, Math.sin(pop * Math.PI)) * 1.6;
        box(g, x - 2.85, y + 2, z, 5.7, 0.08, 2.96, cream);
        label(g, x - 2.7, y + 2.09, z + 2.46, 5.4, 'CLEARWATER', ink, 0.081);
        for (const u of [0.3, 1.79]) box(g, x - 2.5, y + 2.1, z + u, 5, 0.05, 0.095, 0x197057);
        label(g, x - 2.55, y + 2.17, z + 1.12, 5.1, 'APPROVED', 0x197057, 0.153);
      }),
    );
  }
  if (age > 5.8) return;
  if (kind === 'jobs') {
    for (let i = 0; i < 7; i++) {
      const f = 1 - Math.exp(-age * 1.56),
        a = 0.42 + i * 0.42;
      const u = x + Math.cos(a) * f * (5 + (i % 3)),
        v = y + Math.sin(a) * f * (4 + (i % 4));
      pieces.push(
        piece(u, v, 0.8, 0.8, 1.7, (g) => {
          const z = Math.abs(Math.sin(age * 6)) * Math.max(0, 1 - age * 0.61);
          for (const j of [0, 0.6]) box(g, u + j, v + 0.1, z, 0.12, 0.65, 0.13, ink);
          box(g, u + 0.3, v + 0.33, z + 0.1, 0.14, 0.14, 0.51, silver);
          box(g, u, v, z + 0.58, 0.75, 0.75, 0.16, 0x384585);
          box(g, u, v, z + 0.73, 0.75, 0.17, 0.66, 0x435798);
        }),
      );
    }
    return;
  }
  pieces.push(
    piece(
      x - 9,
      y - 7,
      18,
      16,
      9,
      (g) => {
        for (let i = 0; i < 27; i++) {
          const t = age - (i % 6) * 0.047;
          if (t < 0) continue;
          const drift = Math.min(1, t * 0.36),
            a = i * 2.4,
            v = 4 + (i % 6);
          const z = Math.max(0.065, 1.55 + v * t - 3.7 * t * t);
          const u = x + Math.cos(a) * (1 + 7 * drift) + Math.sin(t * 4 + i) * drift;
          const b = y + Math.sin(a) * (1 + 6 * drift) + drift * 2;
          const flip = z > 0.1 ? Math.sin(i + t * 7) * 0.36 : 0;
          const c = kind === 'art' ? [hot, paint, 0x156b80, 0x37815b, 0x746ba9][i % 5] : cream;
          const sheet = [
            { x: u, y: b, z },
            { x: u + 0.75, y: b, z: z + flip },
            { x: u + 0.75, y: b + 0.58, z: z + flip },
            { x: u, y: b + 0.58, z },
          ];
          drawWorldPoly(g, sheet, c, Math.min(1, 5.8 - age));
        }
      },
      depthKey(x + 3, y + 4, 3),
    ),
  );
}

function station(pieces: DecorPiece[], s: Station, time: number, online: boolean) {
  if (s.age >= 0) return fallout(pieces, s);
  const { x, y, kind } = s,
    on = online && !s.host.powerOut,
    t = on ? time : 0.5;
  pieces.push(
    piece(
      x - 2.4,
      y - 1.1,
      4.82,
      2.55,
      5.4,
      (g) => {
        if (kind === 'permit') return press(g, s, t, on);
        if (!on) {
          if (kind === 'jobs' || kind === 'call') box(g, x - 2.32, y + 1.22, 0.43, 4.68, 0.045, 2.31, ink);
          return;
        }
        if (kind === 'jobs' || kind === 'call') {
          for (let i = 0; i < 8; i++) {
            const u = x - 2.19 + (i % 4) * 1.17,
              z = 0.61 + Math.floor(i / 4) * 1.18;
            box(
              g,
              u,
              y + 1.23,
              z,
              0.61 * (0.6 + 0.38 * Math.sin(6 * t + i * 3)),
              0.04,
              0.09,
              kind === 'call' ? mint : amber,
            );
            if (i === Math.floor(t * 4) % 8) box(g, u, y + 1.25, z + 0.64, 0.65, 0.05, 0.13, cream);
          }
        } else {
          const u = x + Math.sin(t * 3) * 1.47;
          box(g, u, y - 0.64, 1.41, 0.1, 1.52, 1.38, mint, 0.7);
          box(g, x - 1.98, y + 1.1, 2.89, ((t * 0.4) % 1) * 3.96, 0.04, 0.12, mint);
          if (kind === 'print')
            for (let i = 0; i < 6; i++) {
              const pos = (t * 2 + i * 0.75) % 4.5;
              const z = Math.max(0.06, 1.44 - pos * 0.42);
              box(g, x - 0.81, y + 0.53 + pos, z, 1.62, 0.72, 0.04, cream);
              slab(g, x - 0.66, y + 0.66 + pos, 0.92, 0.23, i % 2 ? rust : supply, z + 0.05);
            }
        }
      },
      depthKey(x + 2.45, y + 1.46, 5.42),
    ),
  );
}

function survey(pieces: DecorPiece[], site: Campus) {
  const p = site.survey;
  if (!p || p.broken) return;
  const { x, y } = p;
  pieces.push(
    piece(x - 0.9, y, 4.4, 1.58, 4.8, (g) => {
      const up = Math.min(1, (site.silence - 4) * 1.6);
      const z = 0.18 + up * 1.69;
      box(g, x + 0.74, y + 0.13, 0.12, 1.12, 0.8, z, steel);
      box(g, x - 0.87, y + 0.24, z, 4.34, 1.05, 2.8, ink);
      box(g, x - 0.73, y + 1.31, z + 0.16, 4.06, 0.05, 2.5, 0x196676);
      label(g, x - 0.64, y + 1.4, z + 1.94, 3.88, 'RATE US', cream, 0.121);
      for (let j = 0; j < 5; j++) {
        drawWorldPoly(
          g,
          Array.from({ length: 10 }, (_, i) => {
            const r = i % 2 ? 0.16 : 0.36,
              a = (Math.PI * i) / 5;
            return { x: x - 0.18 + j * 0.74 + r * Math.sin(a), y: y + 1.41, z: z + 0.83 + r * 1.58 * Math.cos(a) };
          }),
          amber,
        );
      }
      box(g, x + 0.87, y + 0.53, z + 2.8, 0.8, 0.34, 0.15, mint);
    }),
  );
}

function herons(pieces: DecorPiece[], time: number, age: number) {
  for (let j = 0; j < 3; j++) {
    const t = Math.max(0, age - j * 0.23);
    if (!t) continue;
    const f = time * 0.17 + 2 * j;
    const approach = Math.max(0, 1 - t / 2.1),
      r = approach ** 2;
    const x = 42 + 13 * Math.cos(f) + 5 * r,
      y = 9 + 4 * Math.sin(f) - 14 * r;
    const a = Math.atan2(0.68 * Math.cos(f) + (28 * approach) / 2.1, -2.21 * Math.sin(f) - (10 * approach) / 2.1);
    const u = Math.cos(a),
      v = Math.sin(a);
    const wing = Math.sin(time * 5.3 + j * 2);
    const z = 5 + j * 0.68 + wing * 0.09 + 4 * r;
    const opacity = Math.min(1, t * 2.9);
    pieces.push(
      piece(x - 2, y - 2, 4, 4, z + 3, (g) => {
        const at = (l: number, w: number, h: number): Point => [x + u * l - v * w, y + v * l + u * w, z + h];
        const bone = (p: Point, q: Point, w: number, c: number) => rod(g, p, q, w, c, opacity);
        const chest = at(0.19, 0, 0),
          neck = at(0.34, 0, 0.39),
          head = at(0.62, 0, 0.45);
        const ink = 0x3f535a;
        for (const side of [-1, 1]) {
          // Rigid upper wing and wrist, with a delayed upstroke at the tips.
          const tilt = wing * 0.54 + 0.18,
            fold = tilt - 0.21 + 0.14 * Math.cos(time * 5.3 + j * 2);
          const m = side * 0.66 * Math.cos(tilt),
            h = (0.66 * Math.sin(tilt)) / G;
          const tip = m + side * 0.95 * Math.cos(fold),
            rise = h + (0.95 * Math.sin(fold)) / G;
          const elbow = at(0.29, m, h),
            trailing = at(-0.32, m, h);
          face(g, [at(-0.24, 0, 0), chest, elbow, trailing], side === 1 ? 0xc0d9cf : cream, opacity);
          face(g, [elbow, at(-0.01, tip, rise), at(-0.38, tip * 0.94, rise * 0.96), trailing], 0x9aaeb0, opacity);
          face(g, [at(-0.01, tip, rise), at(-0.52, tip, rise), at(-0.35, tip * 0.78, rise * 0.76)], ink, opacity);
          bone(at(-0.26, side * 0.06, -0.08), at(-1.18, side * 0.06, -0.11), 0.043, ink);
        }
        bone(at(-0.54, 0, 0), chest, 0.25, 0x8aa4ab);
        bone(chest, neck, 0.12, cream);
        bone(neck, head, 0.15, cream);
        bone(head, at(1.05, 0, 0.41), 0.071, 0xca862b);
      }),
    );
  }
}

function power(site: Campus, pieces: DecorPiece[], t: number) {
  const load = site.output() / 100;
  for (const [i, p] of site.generators.entries()) {
    if (p.broken || load <= 0.25 || (!site.emergency && i % 3 === 1)) continue;
    const { x, y } = p;
    const height = 4.97 + (Math.round(x + y) % 3) * 0.78;
    pieces.push(
      piece(x, y - 5, 10, 9, 17, (g) => {
        box(g, x + 2.54, y + 1.41, 1.04, 0.41, 0.07, 0.22, site.emergency ? amber : mint);
        if (site.town.weatherDetail === 'off') return;
        for (let j = 0; j < 9; j++) {
          const f = (t * 0.33 + j / 9 + x * 0.36 + y * 0.23) % 1;
          const r = 0.24 + f * 1.5,
            u = x + 2.62 + 4 * f * f + 0.35 * f * Math.sin(t + i + f * 9),
            v = y + 0.69 - f * 2;
          face(
            g,
            Array.from({ length: 9 }, (_, k) => {
              const a = (k * Math.PI * 2) / 9;
              return [u + r * Math.cos(a), v - r * Math.cos(a), height + f * 8 + r * 1.65 * Math.sin(a)];
            }),
            f > 0.57 ? 0x8e8667 : 0x373b36,
            load * (0.58 - 0.53 * f),
          );
        }
      }),
    );
  }
  if (site.town.weatherDetail === 'on' && site.drawingWater)
    for (const [i, s] of site.yard.spans.entries()) {
      if (s.down || i % 3 !== 0) continue;
      const x = s.x + (s.w ? s.w * 0.64 : -0.4),
        y = s.y + (s.d ? s.d * 0.64 : -0.4);
      pieces.push(
        piece(x - 1, y - 1, 3, 3, 10, (g) => {
          for (let j = 0; j < 5; j++) {
            const f = (t * 0.65 + i * 0.31 + j / 5) % 1;
            drum(g, x + f * 0.7, y - f * 0.4, 6.2 + 2 * f, 0.07 + f * 0.11, 0.1, 0xd2e0da, 0xf2efe2, 6);
          }
        }),
      );
    }
  for (const h of site.halls) {
    if (h.b.fullyDown || h.b.retired) continue;
    // Attach the warning lights to the cases. A missing or falling machine leaves no floating lights.
    for (let i = 0; i < h.b.rooftop.length; i += 2) {
      const f = h.b.rooftop[i];
      if (f.state !== 'mounted') continue;
      const { b } = h;
      const x = b.x + f.gx * b.cellSize,
        y = b.y + f.gy * b.cellSize;
      pieces.push(
        piece(x, y, b.cellSize * 2, b.cellSize, b.floors * 2.35 + 2, (g) => {
          const pose = rooftopPose(b, f);
          if (!pose || pose.riding) return;
          const { x, y, w, d } = pose.box,
            z = pose.z + ROOFTOP_KINDS[f.kind].h;
          const alert = h.heat > 0;
          const color = h.cut >= 0 ? ink : alert ? (Math.sin(t * 5 + i) > 0.1 ? hot : amber) : mint;
          box(g, x + w * 0.86, y + d * 0.88, z, 0.27, 0.14, 0.18, color);
          if (!alert || h.coast === 0 || site.town.weatherDetail !== 'on') return;
          for (let j = 0; j < 4; j++) {
            const a = (t * 0.8 + i * 0.39 + j * 0.25) % 1;
            const r = 0.24 + 0.94 * a,
              u = x + w * 0.5 + a * a * 1.2,
              v = y + d * 0.5 - a;
            drawWorldPoly(
              g,
              Array.from({ length: 7 }, (_, k) => {
                const angle = (k * Math.PI * 2) / 7;
                return {
                  x: u + Math.cos(angle) * r,
                  y: v - Math.cos(angle) * r,
                  z: z + 0.3 + 3 * a + r * 2 * Math.sin(angle),
                };
              }),
              0xfff3d5,
              0.42 * (1 - a) * h.coast,
            );
          }
        }),
      );
    }
  }
}

export function animate(site: Campus) {
  const before = site.town.placeDecor!;
  const mains = site.yard.spans.map((s) => ({ s, art: pipe(s) }));
  site.town.placeDecor = (town, d, clock) => {
    const pieces = before(town, d, clock);
    const t = town.weatherDetail === 'on' ? site.clock : 0;
    for (const { s, art } of mains) if (!s.down) pieces.push(art);
    for (const p of site.yard.cameras) {
      if (p.broken) continue;
      const x = p.x + 0.165,
        y = p.y + 0.165;
      pieces.push(
        piece(x - 0.46, y - 0.46, 1.04, 1.04, 4.8, (g) => {
          const a = site.watching ? Math.atan2(d.y - y, d.x - x) : Math.PI * 0.25;
          const u = Math.cos(a),
            v = Math.sin(a);
          box(g, x - 0.31, y - 0.31, 3.87, 0.62, 0.62, 0.53, cream);
          for (let j = 1; j <= 3; j++) {
            const z = site.watching ? 3.98 : 3.91 - j * 0.15;
            box(
              g,
              x - 0.16 + j * u * 0.2,
              y - 0.16 + j * v * 0.2,
              z,
              0.32,
              0.32,
              0.32,
              j === 3 && site.watching && t % 1.3 < 1 ? hot : ink,
            );
          }
        }),
      );
    }
    frontageEffects(site, pieces, t);
    for (const s of site.yard.stations) station(pieces, s, t, site.silence < 0);
    power(site, pieces, t);
    survey(pieces, site);
    if (site.returning && town.weatherDetail !== 'off') herons(pieces, t, site.returning);
    return pieces;
  };
}

function frontageEffects(site: Campus, pieces: DecorPiece[], time: number) {
  const { sprinkler, pools, lights, charger, genset } = site.entrance;
  const night = daylight().direct < 0.45;
  if (!charger.broken && !genset.broken)
    pieces.push(
      piece(118, 96, 2, 4, 2, (g) => {
        rod(g, [118.7, 96.98, 0.76], [118.21, 97.41, 0.06], 0.088, iron);
        rod(g, [118.21, 97.41, 0.06], [118.21, 98.65, 0.43], 0.088, iron);
      }),
    );
  if (site.silence < 0)
    for (const p of lights)
      if (!p.broken) {
        const { x, y } = p;
        pieces.push(
          piece(
            x - 3,
            y - 1,
            7,
            8,
            8,
            (g) => {
              for (const dx of [-0.54, 0.28]) box(g, x + dx, y + 0.58, 6.59, 0.59, 0.05, 0.53, 0xf7ffff);
              face(
                g,
                [
                  [x - 0.54, y + 0.6, 6.68],
                  [x + 0.92, y + 0.6, 6.68],
                  [x + 3.5, y + 4.62, 0.11],
                  [x - 2.85, y + 4.62, 0.11],
                ],
                0xdfffff,
                night ? 0.19 : 0.055,
              );
              face(
                g,
                Array.from({ length: 14 }, (_, i) => [
                  x + 0.23 + 3.16 * Math.cos((i * Math.PI) / 7),
                  y + 4.5 + 1.97 * Math.sin((i * Math.PI) / 7),
                  0.12,
                ]),
                0xc5f4ff,
                night ? 0.41 : 0.09,
              );
            },
            depthKey(x + 0.4, y + 0.5, 7),
          ),
        );
      }
  const { spout, ladder, poles } = site.entrance.townside;
  if (poles.every((p) => !p.broken)) {
    const [a, b] = poles;
    pieces.push(
      piece(a.x - 0.5, a.y, 2.5, b.y - a.y + 1, 7, (g) => {
        for (let j = 0; j < 3; j++) {
          const at = (f: number): Point => [a.x - 0.36 + j, a.y + 0.49 + (b.y - a.y) * f, 6.79 - 5.4 * f * (1 - f)];
          for (let k = 0; k < 10; k++) rod(g, at(k / 10), at((k + 1) / 10), 0.057, iron);
        }
      }),
    );
  }
  if (site.silence >= 0) {
    pieces.push(piece(24, 161, 25, 15, 0.1, (g) => heronPark(g, true), depthKey(23, 160, 0.05)));
    if (!spout.broken) {
      pieces.push(
        piece(38.6, 128.5, 2.25, 2.25, 3, (g) => {
          for (const [i, col] of [0x72cce0, 0xf2ffff].entries())
            drum(g, 39.54, 129.65, 1.24, 0.09 - i * 0.041, 1.1 + i * 0.24 + 0.19 * Math.cos(time * 3), col);
        }),
      );
    }
    if (!ladder.broken)
      pieces.push(
        piece(
          84,
          148,
          6,
          4,
          0.19,
          (g) => {
            slab(g, 84.36, 148.3, 5.45, 3.73, 0x479da7, 0.09);
            for (let k = 0; k < 21; k++)
              slab(g, 84.63 + k * 0.22, 150.22 + Math.sin(k * 7.78 + time) * 1.47, 0.31, 0.045, 0x80d7cf, 0.12);
          },
          depthKey(84, 148, 0.08),
        ),
      );
  }
  if (night)
    for (const b of site.homes)
      if (!b.retired && !b.fullyDown && !b.powerOut) {
        const x = b.x + b.w * b.cellSize * 0.5,
          y = b.y + b.d * b.cellSize + 0.6;
        pieces.push(
          piece(
            x - 2,
            y - 1,
            4,
            4,
            0.25,
            (g) => {
              face(
                g,
                Array.from({ length: 14 }, (_, i) => [
                  x + 2 * Math.cos((i * Math.PI) / 7),
                  y + 1.55 * Math.sin((i * Math.PI) / 7),
                  0.09,
                ]),
                0xffbc63,
                0.4,
              );
            },
            depthKey(x, y, 0.1),
          ),
        );
      }
  if (site.town.weatherDetail === 'off') return;
  if (site.irrigation >= 0 && site.irrigation < 4.2) {
    pieces.push(
      piece(97, 161, 10, 10, 4, (g) => {
        for (let i = 0; i < 27; i++) {
          const f = (time * 0.86 + i * 0.173) % 1;
          const x = 101.61 + 3.72 * f * Math.sin(i * 3.8),
            y = 166 + 3.64 * f * Math.cos(i * 3.8);
          rod(g, [x, y, 12 * f * (1 - f)], [x + 0.09, y + 0.09, 12 * f * (1 - f) + 0.13], 0.056, 0xaeefff, 0.82);
        }
      }),
    );
  }
  if (site.rupture && site.spray < 3.78) {
    const { x, y } = site.rupture;
    pieces.push(piece(x - 8, y - 8, 16, 16, 10, (g) => spray(g, x, y, site.spray)));
  }
  const intake = site.water.triggers[1];
  if (!intake.broken)
    pieces.push(
      piece(44.8, 8.88, 6, 4, 2, (g) => {
        const flow = site.works.shell.pressure;
        if (flow) {
          // A muddy suction channel ends at the screen on the pipe mouth.
          face(
            g,
            [
              [44.8, 9.3, 0.12],
              [47.4, 10.3, 0.12],
              [49.65, 11.6, 0.12],
              [49.65, 12.4, 0.12],
              [46.8, 11.44, 0.12],
            ],
            0x526d67,
            0.88 * flow,
          );
          for (let i = 0; i < 9; i++) {
            const f = (i / 9 + time * 0.51) % 1;
            rod(
              g,
              [45.5 + 3.85 * f, 9.75 + 2.03 * f, 0.16],
              [45.34 + 3.85 * f, 10 + 2.19 * f, 0.16],
              0.055,
              0xafd6c6,
              flow,
            );
          }
        }
        box(g, 49.33, 11.46, 0.06, 0.28, 1.08, 1.13, steel);
        for (let j = 0; j < 5; j++) box(g, 49.24, 11.51 + j * 0.19, 0.16, 0.41, 0.09, 0.96, zinc);
      }),
    );

  if (!site.drawingWater) return;
  for (const p of pools)
    if (!p.broken) {
      const y = p.y + p.d * 0.5;
      const pool = { x0: p.x + 0.93, y0: y, x1: p.x + p.w - 0.93, y1: y, height: y < 30 ? 4.9 : 3.2, jets: 5 };
      for (const cmd of fountainCommands(pool, time))
        pieces.push({
          x: p.x,
          y: p.y,
          w: p.w,
          d: p.d,
          h: 6,
          cmd: { ...cmd, depth: Math.max(cmd.depth + 24, depthKey(p.x + p.w / 2, y, 1) + 32) },
        });
    }
  if (!sprinkler.broken)
    pieces.push(
      piece(
        48,
        99,
        7,
        7,
        3,
        (g) => {
          for (let k = 0; k < 7; k++) {
            const a = time * 1.7 + (k * Math.PI * 2) / 7;
            const at = (f: number): Point => [
              51.43 + Math.cos(a) * f * 3.13,
              101.96 + Math.sin(a) * f * 3.17,
              0.8 * (1 - f) + 5 * f * (1 - f),
            ];
            for (let i = 0; i < 7; i++) rod(g, at(i / 7), at((i + 0.85) / 7), 0.044, 0xd5fbff, 0.78);
          }
        },
        depthKey(51.43, 104, 2),
      ),
    );
}
