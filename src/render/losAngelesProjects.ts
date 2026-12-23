import { FLOOR_Z } from '../game/constants';
import type { Building } from '../structure/types';
import { wallPen } from './boulevards';
import { drawIsoBox, drawWorldPoly } from './drawIso';
import { LETTERS, type DetailPen } from './facadeDetails';
import { shade } from './palette';

const tags = [0xff7660, 0x54dbde, 0xffb117, 0xeb5098, 0x95da55, 0x8d79f6];

// Exposed deck edges, a second row of columns in shadow and painted
// hoardings. Address every bay by its original grid position after a breach.
function skeleton(
  p: DetailPen,
  cs: number,
  start: number,
  floor: number,
  seed: number,
  east: boolean,
  detail: boolean,
) {
  const concrete = east ? 0xddd1be : 0x9c928f;
  p.rect(0, 0, p.w, FLOOR_Z, east ? 0x394354 : 0x242d40);
  p.rect(0, 0, p.w, 0.45, 0x606877);
  for (let i = 0; i < Math.round(p.w / cs); i++) {
    const u = i * cs,
      k = start + i;
    if (!(k % 2)) {
      p.rect(u, 0.15, 0.21, 2.2, concrete);
      p.rect(u + 0.21, 0.15, 0.09, 2.2, 0x717881);
    }
    if (detail) p.rect(u + 0.67, 0.42, 0.13, 1.67, 0x525968);
    if (floor < 2 || (floor + seed) % 4 === 0 || (k + floor + seed) % 7 === 0) continue;
    const ink = tags[(floor * 5 + seed + Math.floor(k / 4)) % tags.length];
    const peak = 0.95 + 0.22 * ((k * 11 + floor) % 3);
    p.rect(u, 0.15, cs, 1.03, 0x242638);
    p.poly(
      [
        [u, 0.27],
        [u + 0.14, peak],
        [u + 0.53, peak - 0.17],
        [u + 0.92, peak + 0.24],
        [u + cs, 0.41],
        [u + 0.68, 0.53],
        [u + 0.35, 0.21],
      ],
      ink,
    );
    p.poly(
      [
        [u + 0.27, 0.35],
        [u + 0.41, 0.85],
        [u + 0.63, 0.51],
        [u + 0.72, 1],
        [u + 0.93, 0.29],
      ],
      0x273249,
    );
    if (detail) {
      p.rect(u + 0.2, peak - 0.17, 0.23, 0.09, 0xfff5ca);
      p.rect(u + 0.32, 0.04, 0.07, 0.28, ink);
    }
  }
  if (p.w > 5 && floor >= 3 && (floor + seed) % 5 === 0) {
    p.rect(0.15, 0.22, p.w - 0.3, 1.55, 0x222236);
    const words = ['RENT', 'VOID', 'SMOG', 'LATE', 'IOU'];
    const text = words[(Math.floor(floor / 5) + seed + Number(east)) % words.length];
    const tag = p.plane((u, v, out) => p.point(u + 0.22 * v, v, out), p.w - 0.42);
    tag.label(text, 0.29, 1.32, 0xf8eeca, 0.14, 1);
    tag.label(text, 0.4, 1.32, tags[(floor + seed) % tags.length], 0.18, 0.9);
  }
  p.box(0, 0, 2.05, p.w, 0.21, 0.3, concrete);
  if (floor < 2 && p.w > 4) {
    p.rect(0, 0.16, p.w, 1.78, floor ? 0xd8cfa9 : 0x256766);
    p.label(floor ? 'COMING SOON' : 'SINCE 2019', 0.59, 1, floor ? 0x424a50 : 0xf8e8bc, 0.09, 1);
  }
}

function palazzo(p: DetailPen, cs: number, floor: number, east: boolean, detail: boolean) {
  const stone = east ? 0xffddaa : 0xe4ac78;
  p.rect(0, 0, p.w, FLOOR_Z, stone);
  for (let u = 0; u + 0.01 < p.w; u += cs) {
    const arch = (r: number, c: number) => {
      const mid = u + cs / 2;
      const points = [
        [mid - r, 0.27],
        [mid + r, 0.27],
      ];
      for (let j = 0; j <= 6; j++)
        points.push([mid + r * Math.cos((j * Math.PI) / 6), 1.52 + r * Math.sin((j * Math.PI) / 6)]);
      p.poly(points, c);
    };
    arch(0.52, 0xffe5b9);
    arch(0.39, east ? 0x375663 : 0x45383b);
    p.rect(u + 0.22, 0.27, 0.74, 0.5, 0x754944);
    if (detail) for (let k = 0; k < 4; k++) p.rect(u + 0.27 + 0.18 * k, 0.27, 0.06, 0.5, 0x231d29);
  }
  p.box(0, 0, 0.14, p.w, 0.22, 0.14, 0xffeccb);
  p.box(0, 0, 2.11, p.w, 0.26, 0.24, floor === 4 ? 0xab3f25 : 0xffe6b3);
  if (!floor && p.w > 6) {
    p.rect(p.w / 2 - 2.25, 0, 4.5, 2.17, 0x773424);
    p.rect(p.w / 2 - 1.24, 0, 2.48, 1.45, 0x262833);
    p.label('PALAZZO', 1.51, 0.58, 0xffde83, 0.13);
  }
}

// A live cutaway can submit one cell per run. Keep the whole sign's
// origin fixed, clipping individual pixels to the surviving portion.
function lettering(p: DetailPen, start: number, width: number) {
  return (text: string, v: number, h: number, color: number, out: number) => {
    const unit = Math.min((width - 0.2) / (text.length * 4), h / 5);
    const left = (width - (text.length * 4 - 1) * unit) / 2 - start;
    for (let i = 0; i < text.length; i++) {
      const u = left + i * 4 * unit;
      if (u >= p.w || u + 3 * unit <= 0) continue;
      const bits = LETTERS[text[i]];
      for (let j = 0; j < 15; j++)
        if (bits[j] === '1') {
          const x = u + (j % 3) * unit;
          const a = Math.max(x, 0),
            end = Math.min(x + unit, p.w);
          if (end > a) p.rect(a, v + (4 - Math.floor(j / 3)) * unit, end - a, unit, color, out);
        }
    }
  };
}

const ads = [
  ['YOUR AD', 'HERE', 'CALL NOW', 0xff4a94, 0x52145f],
  ['DIMMER', 'SOLD', 'SEPARATELY', 0x20f8de, 0x152273],
  ['BRIGHT', 'IDEAS', '24 HOURS', 0xffcc15, 0x9b1842],
] as const;

function screen(p: DetailPen, b: Building, f: number, frame: number, start: number, width: number, east: boolean) {
  const ad = ads[Math.floor(frame / 4) % ads.length];
  const damage =
    b.coreCollapse?.phase !== 'standing'
      ? 3
      : (b.coreCollapse?.capacity ?? 1) < 1
        ? 2
        : b.cells.some((c) => !c.floor && c.hp < c.maxHp)
          ? 1
          : 0;
  const black = b.powerOut || damage === 3 || (damage && (f + frame + +east) % 4 < damage);
  const neon = black ? 0x232538 : ad[3],
    dark = black ? 0x101321 : ad[4];
  p.rect(0, 0, p.w, FLOOR_Z, dark);
  if (f === 1 || f === 5) {
    for (let u = 0; u < p.w - 0.9; u += 1) {
      const x = u + (frame % 4) * 0.14;
      p.poly(
        [
          [x, 0.48],
          [x + 0.43, 1.17],
          [x, 1.84],
          [x + 0.35, 1.84],
          [x + 0.78, 1.17],
          [x + 0.35, 0.48],
        ],
        neon,
      );
    }
  } else if (!black) {
    if (f === 3) p.rect(0, 0, p.w, FLOOR_Z, neon);
    lettering(p, start, width)(ad[f === 4 ? 0 : f === 3 ? 1 : 2], 0.32, 1.8, f === 3 ? dark : 0xfffdee, 0.12);
  }
  for (let v = 0.13; v < FLOOR_Z; v += 0.28) p.rect(0, v, p.w, 0.024, dark, 0.14);
  if (!start) p.rect(0, 0, 0.16, FLOOR_Z, neon);
  if (start + p.w >= width - 0.01) p.rect(p.w - 0.16, 0, 0.16, FLOOR_Z, neon);
}

const fronts: Record<string, [string, string, number, number]> = {
  'la-tiki': ['TIPSY TIKI', 'ALOHA', 0x642034, 0x73ffdb],
  'la-griddle': ['THE ORIGINAL GRIDDLE', 'OPEN 24 HRS', 0xa32232, 0xfff7c2],
  'la-market': ['SOMEWHERE', 'ORGANICS', 0x245240, 0xf6eecc],
  'la-glare': ['SUNBURN MEDIA', 'ON AIR', 0x232540, 0x66fafa],
  'la-broadcast': ['ENLIGHTENMENT', 'BROADCASTING', 0x1c3855, 0xffcd52],
  'la-bureau': ['BUS SHELTER APPROVALS', 'WINDOW 16', 0x135a61, 0xeeffee],
};

const wall: NonNullable<Building['placeWall']> = (g, b, s, alpha, detail, frame = 0) => {
  const face = wallPen(g, b, s, alpha),
    f = s.floor,
    id = b.archetypeId,
    east = s.dir === 'east',
    cs = b.cellSize;
  // Increasing y runs right to left on the screen. Read both fascias from the street.
  const p = east ? face.plane((u, v, out) => face.point(face.w - u, v, out), face.w) : face;
  if (b.floors > 10) return skeleton(p, cs, east ? s.gy0 : s.gx0, f, b.floors, east, detail);
  if (id === 'la-palazzo') return palazzo(p, cs, f, east, detail);
  const start = (east ? b.d - 1 - s.gy1 : s.gx0) * cs,
    width = (east ? b.d : b.w) * cs;
  if (id === 'la-glare' && f) return screen(p, b, f, frame, start, width, east);
  const label = lettering(p, start, width);
  const [name, side, base, accent] = fronts[id];
  const tiki = id === 'la-tiki',
    diner = id === 'la-griddle',
    studio = id === 'la-broadcast';
  const stone = studio ? 0xe9decb : diner ? 0xb9dce2 : tiki ? 0x814222 : 0xc6c5ae;
  p.rect(0, 0, p.w, FLOOR_Z, east ? stone : shade(stone, 0.78));
  for (let u = 0; u < p.w - 0.01; u += cs) {
    p.rect(u + 0.08, 0.24, cs - 0.16, 1.52, east ? 0x49788b : 0x1e3643);
    p.rect(u + 0.08, 1.19, cs - 0.16, 0.47, east ? 0x9ccad1 : 0x547689);
    if (studio && f) p.box(u, 0, 0, 0.22, 0.4, FLOOR_Z, 0xfff5d4);
    if (tiki) for (let j = 0; j < 3; j++) p.box(u + j * 0.1, 0, 0, 0.08, 0.12, 2.1, 0xffc453);
    if (diner) for (let j = 0; j < 4; j++) p.rect(u + (j * cs) / 4, 0, cs / 4, 0.35, j % 2 ? 0xfff8e3 : 0xa12725);
  }
  if (f) {
    p.box(0, 0, 1.78, p.w, 0.26, 0.52, studio ? 0xe0b15c : 0xa4aaa3);
    if (f === b.floors - 1) {
      p.rect(0, 0, p.w, FLOOR_Z, base);
      label(studio ? 'EBC' : 'SHADE DEPT', 0.39, 1.63, accent, 0.14);
    }
    return;
  }
  p.box(0, 0, 1.32, p.w, 0.58, 1.02, base);
  p.rect(0, 1.32, p.w, 1.02, base, 0.59);
  p.rect(0, 1.31, p.w, 0.07, accent, 0.61);
  const door = Math.max(0, width / 2 - 0.61 - start),
    end = Math.min(p.w, width / 2 + 0.61 - start);
  if (end > door) p.rect(door, 0, end - door, 1.3, base);
  label(east ? side : name, 1.54, 0.66, accent, 0.63);
  if (tiki) {
    for (let u = 0; u < p.w - 0.1; u += 0.17)
      p.box(u, 0.12, 2.1 + 0.04 * Math.cos(u * 6), 0.15, 0.68, 0.3, Math.floor(u * 6) % 2 ? 0xd9a750 : 0xb16d32);
    for (let u = 0.28; u < p.w; u += 0.58) p.rect(u, 1.19, 0.12, 0.12, 0xff994e, 0.62);
  }
};

function crown(b: Building): NonNullable<Building['placeRoof']> {
  return (g, deck, alpha) => {
    const { x0, y0, z } = deck,
      w = deck.x1 - x0,
      d = deck.y1 - y0;
    if (deck.floor !== b.floors - 1 || w < 2 || d < 2) return;
    const box = (u: number, v: number, h: number, a: number, c: number, t: number, color: number) =>
      drawIsoBox(g, x0 + u, y0 + v, a, c, z + h, t, color, shade(color, 0.69), shade(color, 0.86), alpha);
    const x = w / 2,
      y = d / 2;
    if (b.archetypeId === 'la-palazzo') {
      // Clay barrel tiles follow each of the four separate courtyard wings.
      const along = w > d;
      const point = (u: number, v: number) => ({
        x: x0 + (along ? u : v),
        y: y0 + (along ? v : u),
        z: z + 0.15 + Math.min(v, (along ? d : w) - v) * 0.5,
      });
      const width = along ? w : d,
        half = (along ? d : w) / 2;
      for (let a = 0; a < width; a += 0.26)
        for (const h of [0, half]) {
          const end = Math.min(a + 0.26, width);
          drawWorldPoly(
            g,
            [point(a, h), point(end, h), point(end, h + half), point(a, h + half)],
            [0xc36039, 0xa8462b, 0xda7345, 0xb55431][Math.floor(a / 0.26) % 4],
            alpha,
          );
        }
      return;
    }
    if (w < 5 || d < 4) return;
    if (b.floors > 10) {
      box(x - 1.4, y - 1.3, 0, 2.8, 2.6, 1.55, 0xa59c8f);
      box(x - 1.2, y - 1.1, 1.56, 2.4, 2.2, 0.04, 0x393846);
      for (const sx of [0.4, w - 0.54])
        for (let i = 0; i < 4; i++) box(sx, 0.6 + (i * (d - 1.2)) / 3, 0, 0.09, 0.09, 1.18, 0x9f5839);
      if (b.archetypeId !== 'la-central') return;
      const gold = 0xffb533;
      for (const u of [x - 0.55, x + 0.42]) for (const v of [y - 0.55, y + 0.42]) box(u, v, 0, 0.13, 0.13, 8, gold);
      for (let i = 2; i < 8; i++) box(x - 0.55, y - 0.55, i, 1.1, 1.1, 0.13, gold);
      box(x - 4, y - 0.46, 7.77, 13, 0.92, 0.35, gold);
      box(x - 4, y - 0.55, 7.17, 1.6, 1.1, 1.05, 0x54596a);
      box(x + 0.5, y - 0.48, 6.46, 1.24, 0.96, 1.3, 0xffefc4);
      box(x + 0.6, y + 0.49, 6.86, 1, 0.04, 0.67, 0x29425c);
      for (let i = -3; i < 9; i++) box(x + i, y + 0.3, 8, 0.085, 0.12, 0.68, gold);
      box(x - 3, y + 0.3, 8.65, 12, 0.13, 0.1, gold);
      box(x + 7, y + 0.22, 2.4, 0.05, 0.05, 5.4, 0x4a3c32);
      box(x + 6.8, y + 0.12, 2.25, 0.42, 0.24, 0.49, gold);
    } else if (b.archetypeId === 'la-broadcast') {
      for (const cx of [x - 3, x + 2.2]) {
        box(cx - 0.25, y - 0.25, 0, 0.5, 0.5, 1.38, 0x889198);
        const rim = (i: number) => {
          const t = (i * Math.PI) / 10;
          return {
            x: x0 + cx + 1.72 * Math.cos(t),
            y: y0 + y + 1.21 * Math.sin(t),
            z: z + 2.13 - 1.14 * Math.sin(t),
          };
        };
        for (let i = 0; i < 20; i++)
          drawWorldPoly(
            g,
            [rim(i), rim(i + 1), { x: x0 + cx, y: y0 + y, z: z + 1.32 }],
            i % 2 ? 0xdadcd9 : 0xb9c2cb,
            alpha,
          );
        box(cx - 0.05, y, 1.35, 0.1, 0.1, 1.65, 0x3b4451);
        box(cx - 0.16, y - 0.16, 2.98, 0.32, 0.32, 0.25, 0xf25e38);
      }
      box(x, 0.8, 0, 0.16, 0.16, 6.2, 0xb33f2f);
      for (let i = 0; i < 4; i++) box(x - 0.55, 0.8, 2.6 + i * 0.91, 1.2, 0.13, 0.1, 0xffe6c1);
      box(x - 0.08, 0.72, 6.2, 0.32, 0.32, 0.27, 0xff5233);
    } else if (b.archetypeId === 'la-griddle') {
      for (const u of [0.12, w - 0.31]) box(u, 0, 0, 0.19, d, 0.4, 0xc34139);
      for (const v of [0.12, d - 0.31]) box(0, v, 0, w, 0.19, 0.4, 0xc34139);
      for (let i = 0; i < 3; i++) box(0.94 + i * 1.17, 1, 0, 0.63, 0.65, 0.88, 0x9bafba);
    } else if (b.archetypeId === 'la-market') {
      for (let i = 0; i < 5; i++)
        for (let j = 0; j < 2; j++) {
          box(1 + 1.9 * i, 1 + j * 2.96, 0, 1.8, 2.84, 0.14, 0xa5aba9);
          box(1.08 + 1.9 * i, 1.08 + j * 2.96, 0.14, 1.64, 2.68, 0.03, 0x234660);
        }
    }
  };
}

export function dressProject(b: Building) {
  b.placeWall = wall;
  if (b.archetypeId === 'la-glare') b.wallFrame = (clock) => Math.floor(clock * 1.6) % 12;
  if (b.archetypeId === 'la-bureau' || b.archetypeId === 'la-glare' || b.archetypeId === 'la-tiki') return;
  b.rooftop = b.rooftop.filter((r) => r.floor !== b.floors - 1);
  b.placeRoof = crown(b);
  b.placeRoofHeight = b.floors > 10 ? 9 : 6.5;
}
