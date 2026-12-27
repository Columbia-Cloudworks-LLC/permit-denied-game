import type { Graphics } from 'pixi.js';
import { fountainCommands, type DecorPiece } from '../../render/cityDecor';
import { drawWorldPoly } from '../../render/drawIso';
import { box } from '../../render/uraniumSigns';
import { rooftopPose } from '../../structure/rooftop';
import { depthKey } from '../iso';
import type { Span, Station } from './annex';
import { cream, hot, label, paint, piece, silver, slab, steel, supply } from './art';
import type { Campus } from './systems';

const ink = 0x1a313c,
  amber = 0xffbb43,
  mint = 0x7effcf,
  rust = 0xa53822;
const promotions = [
  ['12 NEW JOBS', 'HIRING NOW', 'NO OPENINGS', 'RUTHS PIES'],
  ['WATER POSITIVE', 'NET ZERO', 'NET MORE', 'GONE FISHING'],
  ['PEOPLE FIRST', 'JOIN OUR TEAM', 'STAFF CUT', 'BLUE HERON'],
  ['ALL ORIGINAL', 'TRUST US', 'COPY OF COPY', 'LOCAL 208'],
  ['CLEAN POWER', 'QUIET HOURS', 'NIGHT SHIFT', 'BAIT 25C'],
  ['GROW WITH US', 'OPEN SPACE', 'PHASE THREE', 'BINGO 7 PM'],
];

/** A reversible sign. The blinking face fails, exposing the old painted sign beneath it. */
function signs(site: Campus, pieces: DecorPiece[], time: number) {
  const glitch = site.station.truth.age >= 0;
  site.yard.screens.forEach((p, i) => {
    if (p.broken) return;
    const { x, y, w } = p;
    const off = site.silence >= 0 || site.blackout > i * 0.85;
    const cycle = glitch ? 1.1 : 5.5;
    const slot = Math.floor(time / cycle + i * 0.41) % 2;
    const text = promotions[i][off ? 3 : glitch && slot ? 2 : slot];
    pieces.push(
      piece(x, y, w, 0.6, 6.1, (g) => {
        const color = off ? (i % 2 ? 0x2d675a : 0x913d2b) : glitch && slot ? rust : 0x024f63;
        box(g, x + 0.14, y + 0.49, 2.74, w - 0.28, 0.03, 3.06, color);
        for (const z of [2.91, 5.51]) box(g, x + 0.32, y + 0.55, z, w - 0.64, 0.03, 0.085, off ? paint : mint);
        label(g, x + 0.23, y + 0.59, 4.24, w - 0.46, text, off ? cream : 0xebfffd);
        if (off) {
          for (let j = 0; j < 9; j++) box(g, x + 0.83 + j * 1.05, y + 0.59, 2.75, 0.024, 0.01, 3.04, 0x52283a, 0.42);
        } else {
          const z = 2.98 + ((time * 0.7 + i * 0.13) % 1) * 2.47;
          box(g, x + 0.27, y + 0.62, z, w - 0.54, 0.01, 0.082, mint, 0.27);
          for (let j = 0; j < 3; j++)
            box(g, x + 0.22 + j * 0.28, y + 0.53, 5.88, 0.16, 0.05, 0.06, j === Math.floor(time * 3) % 3 ? amber : steel);
        }
      }),
    );
  });
}

function pipe(s: Span) {
  const { x, y, w, d } = s;
  return piece(
    x - 0.84,
    y - 0.84,
    w + 1.68,
    d + 1.68,
    5.67,
    (g) => {
      const run = (u: number, v: number, z: number, l: number, r: number, h: number, c: number) =>
        box(g, x + (w ? u : v), y + (w ? v : u), z, w ? l : r, w ? r : l, h, c);
      const length = w + d;
      run(0, -0.73, 4.8, length, 1.46, 0.26, steel);
      run(0, -0.68, 5.06, length, 0.49, 0.49, supply);
      run(0, -0.12, 5.06, length, 0.26, 0.21, amber);
      run(0, 0.22, 5.06, length, 0.49, 0.49, hot);
      for (const u of [0.3, length * 0.5, length - 0.44]) {
        for (const v of [-0.73, 0.17]) run(u, v, 5.02, 0.14, 0.59, 0.59, silver);
        run(u, -0.71, 4.62, 0.14, 1.42, 0.19, ink);
      }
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
            box(g, u, y + 1.23, z, 0.61 * (0.6 + 0.38 * Math.sin(6 * t + i * 3)), 0.04, 0.09, kind === 'call' ? mint : amber);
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

function herons(pieces: DecorPiece[], time: number) {
  for (let j = 0; j < 3; j++) {
    const f = (time * 0.17 + 2 * j) % 6.28,
      x = 42 + Math.cos(f) * 13,
      y = 9 + Math.sin(f) * 4;
    const wing = Math.sin(time * 3.4 + j * 2);
    pieces.push(
      piece(x - 2, y - 2, 4, 4, 8, (g) => {
        const z = 5 + j * 0.68 + wing * 0.14;
        const bird = (points: number[][], c: number) =>
          drawWorldPoly(
            g,
            points.map(([a, b, h]) => ({ x: x + a, y: y + b, z: z + h })),
            c,
          );
        const dir = Math.sin(f) < 0 ? 1 : -1;
        bird(
          [
            [-1 * dir, 0, 0],
            [0.24 * dir, 0.17, 0.15],
            [0.74 * dir, 0.1, 0.31],
            [1.2 * dir, 0, 0.26],
            [0.43 * dir, -0.08, 0.07],
          ],
          ink,
        );
        for (const side of [-1, 1])
          bird(
            [
              [-0.42, 0, 0],
              [0.11, 0, 0.12],
              [0.47, side * 0.68, 0.43 + wing * 0.27],
              [-0.13, side * 1.56, 0.11 + wing],
              [-0.27, side * 0.87, 0.26 + wing * 0.42],
            ],
            side > 0 ? 0xb6d8cd : cream,
          );
      }),
    );
  }
}

function power(site: Campus, pieces: DecorPiece[], t: number) {
  for (const p of site.generators) {
    if (p.broken) continue;
    const { x, y, w, d } = p;
    pieces.push(
      piece(x, y, w, d, 5, (g) => {
        const active = site.emergency;
        box(g, x + 2.54, y + 1.41, 1.04, 0.41, 0.07, 0.22, active ? amber : site.silence < 0 ? mint : ink);
        if (!active || site.town.weatherDetail === 'off') return;
        for (let j = 0; j < 5; j++) {
          const f = (t * 0.69 + j * 0.2 + x * 0.47) % 1,
            r = 0.17 + f * 0.67;
          box(g, x + 2.37 + f * f, y + 0.55 - f * 1.7, 2.5 + 3.3 * f, r, r, 0.39 + f * 0.22, 0x545a5e, 0.46 * (1 - f));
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
            z = pose.z + (f.kind === 'chiller' ? 0.78 : 0.54);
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
    if (site.drawingWater && town.weatherDetail !== 'off') {
      const pool = { x0: 46.5, y0: 97.9, x1: 52.5, y1: 97.9, height: 3.1, jets: 5 };
      for (const cmd of fountainCommands(pool, t)) pieces.push({ x: 45, y: 96, w: 9, d: 4, h: 4, cmd });
    }
    signs(site, pieces, t);
    for (const s of site.yard.stations) station(pieces, s, t, site.silence < 0);
    power(site, pieces, t);
    survey(pieces, site);
    if (site.water.level > 0.96 && town.weatherDetail !== 'off') herons(pieces, t);
    return pieces;
  };
}
