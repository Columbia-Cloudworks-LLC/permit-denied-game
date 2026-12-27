import { FLOOR_Z } from '../../game/constants';
import type { Graphics } from 'pixi.js';
import { drawFaceWindow, drawWorldPoly } from '../../render/drawIso';
import { box } from '../../render/uraniumSigns';
import type { Building, Prop } from '../../structure/types';
import type { Town } from '../town';
import { stand, board, label, slab, steel, silver, paint, cream, type Painter } from './art';

const timber = 0x735035,
  rust = 0x98432c,
  blue = 0x16748b,
  rose = 0xad4054,
  ink = 0x203242,
  gold = 0xe6a233;
const service = {
  print: ['printing-works', 'CONTENT FARM', 0x8e4274, 140, 40.8],
  art: ['branch-library', 'COMMONS EXTRACTION', 0x097c8b, 165, 41.4],
  jobs: ['public-works-office', 'HUMAN REPLACEMENT', 0x3e588e, 139, 67.3],
  call: ['community-hall', 'CUSTOMER SERVICE', 0x376954, 165, 67.2],
  data: ['telephone-exchange', 'PERSONALIZATION', 0x673c8e, 33, 90.5],
  truth: ['warehouse', 'TRUTH REFINERY', 0x9b382d, 117.6, 13.3],
  permit: ['permit-office', 'COUNTY PROCESSING', 0x9d3628, 102.5, 14],
} as const;

export type Department = keyof typeof service;
export interface Station {
  kind: Department;
  host: Building;
  machine: Prop;
  x: number;
  y: number;
  age: number;
}
export interface Span {
  a: Prop;
  b: Prop;
  x: number;
  y: number;
  w: number;
  d: number;
  down: boolean;
}

function facade(color: number, kind: Department): NonNullable<Building['placeWall']> {
  return (g, b, s, alpha, detail) => {
    const front = s.dir === 'south',
      size = b.cellSize;
    const x = b.x + (s.gx0 + Number(!front)) * size,
      y = b.y + (s.gy0 + Number(front)) * size;
    const first = front ? s.gx0 : s.gy0,
      n = (front ? s.gx1 : s.gy1) - first + 1,
      z = s.floor * FLOOR_Z;
    const panel = (a: number, h: number, w: number, d: number, c: number) =>
      drawFaceWindow(
        g,
        x,
        y,
        x + (front ? n * size : 0),
        y + (front ? 0 : n * size),
        z,
        z + FLOOR_Z,
        a / n,
        (a + w) / n,
        h,
        h + d,
        c,
        alpha,
      );
    panel(0, 0, n, 1, front ? 0xe3dcc5 : 0xa7b7b8);
    const vertical = kind === 'art' || kind === 'truth',
      glass = kind === 'jobs' || kind === 'call';
    panel(0, 0.78, n, 0.22, color);
    panel(0, 0, n, 0.085, ink);
    for (let j = 0; j < n; j++) {
      const bay = first + j,
        cell = b.grid[s.floor][front ? bay : s.gx0][front ? s.gy0 : bay],
        door = front && cell.doorS;
      if (front && cell.loadingS) {
        panel(j, 0, 1, 0.8, ink);
        panel(j + 0.05, 0, 0.9, 0.71, 0x85949b);
        if (detail) {
          for (let i = 1; i < 6; i++) panel(j + 0.05, 0.115 * i, 0.9, 0.023, steel);
          panel(j + 0.22, 0.42, 0.56, 0.12, ink);
          panel(j + 0.3, 0.745, 0.4, 0.036, b.powerOut ? ink : gold);
        }
        continue;
      }
      panel(j + 0.045, door ? 0 : 0.16, 0.91, door ? 0.77 : 0.53, ink);
      const lit = b.powerOut ? 0x364453 : glass ? 0x55afbe : 0x587c91;
      panel(j + 0.09, door ? 0.08 : 0.21, 0.82, door ? 0.62 : 0.42, lit);
      if (vertical) panel(j, 0.05, 0.115, 0.9, color);
      if (!detail) continue;
      panel(j + 0.46, 0.16, 0.045, 0.53, ink);
      if (door) panel(j + 0.1, 0.71, 0.8, 0.04, cream);
      else if (glass) panel(j + 0.12, 0.53, 0.74, 0.06, 0x9ee3dd);
      else for (let k = 0; k < 3; k++) panel(j + 0.12, 0.26 + 0.12 * k, 0.75, 0.04, 0x324757);
    }
  };
}

/** The ground-floor work cells are physical fixtures. They come away with their floor. */
const shop: (kind: Department) => NonNullable<Building['placeFixture']> = (kind) => (g, b, f, z, a) => {
  const { x, y, w, d, h } = f,
    color = service[kind][2];
  const r = (u: number, v: number, k: number, l: number, m: number, n: number, c: number) =>
    box(g, x + u * w, y + v * d, z + h * k, w * l, d * m, h * n, c, a);
  if (kind === 'print' || kind === 'art') {
    r(0, 0, 0, 1, 1, 0.66, ink);
    r(0, 0, 0.65, 1, 1, 0.2, color);
    r(0.08, 0.05, 0.85, 0.84, 0.86, 0.08, cream);
    for (let i = 0; i < 3; i++)
      r(0.12, 0.12 + i * 0.24, 0.93, 0.7, 0.07, 0.04, kind === 'art' ? [0xf59953, 0x58629a, 0x72935b][i] : steel);
    r(0.04, 0.3, 0.91, 0.92, 0.12, 0.17, silver);
  } else if (kind === 'call' || kind === 'jobs') {
    r(0.05, 0.06, 0, 0.86, 0.75, 0.6, steel);
    r(0, 0, 0.58, 1, 0.85, 0.13, cream);
    r(0.16, 0.15, 0.71, 0.64, 0.12, 0.59, ink);
    r(0.21, 0.28, 0.79, 0.54, 0.02, 0.44, b.powerOut ? steel : color);
    r(0.2, 0.52, 0.71, 0.6, 0.22, 0.06, ink);
  } else {
    r(0, 0, 0, 1, 1, 1, color);
    for (let i = 0; i < 4; i++) r(0.14, 1, 0.1 + i * 0.21, 0.72, 0.035, 0.12, kind === 'permit' ? cream : ink);
  }
};

function machine(kind: Department): Painter {
  return (g, p) => {
    const { x, y, w, d } = p,
      color = service[kind][2];
    box(g, x, y, 0, w, d, 0.26, steel);
    if (kind === 'permit') {
      for (const u of [0, w - 0.36]) {
        box(g, x + u, y, 0.24, 0.36, d, 4.3, ink);
        for (let j = 0; j < 6; j++) box(g, x + u, y + d, 2.3 + j * 0.36, 0.36, 0.08, 0.16, gold);
      }
      box(g, x, y, 4.54, w, d, 0.73, rose);
      label(g, x, y + d + 0.01, 4.9, w, 'APPEALS', cream, 0.086);
      return;
    }
    if (kind === 'jobs' || kind === 'call') {
      box(g, x, y, 0.26, w, d, 2.75, ink);
      for (let i = 0; i < 4; i++)
        for (let j = 0; j < 2; j++) {
          box(g, x + 0.12 + (i * (w - 0.12)) / 4, y + d, 0.47 + j * 1.18, w / 4 - 0.13, 0.07, 1.04, silver);
          box(g, x + 0.19 + (i * (w - 0.12)) / 4, y + d + 0.07, 0.55 + j * 1.18, w / 4 - 0.27, 0.03, 0.84, color);
          const c = kind === 'call' ? 0xd3ef8b : 0x9bdcd6;
          for (let k = 0; k < 4; k++)
            box(
              g,
              x + 0.24 + (i * (w - 0.12)) / 4,
              y + d + 0.1,
              0.68 + j * 1.18 + k * 0.15,
              w / 4 - 0.49 - k * 0.07,
              0.01,
              0.045,
              c,
            );
        }
      return;
    }
    box(g, x, y, 0.26, w, d, 1, color);
    for (let j = 0; j < 3; j++) box(g, x + 0.15, y + d, 0.4 + j * 0.24, w * 0.6, 0.06, 0.09, ink);
    for (const u of [0, w - 0.44]) box(g, x + u, y + 0.17, 1.26, 0.44, d - 0.34, 1.65, steel);
    box(g, x + 0.12, y + 0.12, 2.83, w - 0.24, 0.28, 0.24, silver);
    box(g, x + 0.45, y + 0.23, 1.3, w - 0.9, d - 0.46, 0.1, cream);
    if (kind === 'art') {
      box(g, x + 0.72, y + d - 0.42, 1.4, w - 1.44, 0.1, 1.28, gold);
      box(g, x + 0.84, y + d - 0.32, 1.56, w - 1.68, 0.02, 1, 0x6d9ebd);
      box(g, x + 0.84, y + d - 0.29, 1.56, w - 1.68, 0.02, 0.4, 0x6b945c);
      box(g, x + 1.16, y + d - 0.26, 2.06, 0.38, 0.02, 0.38, cream);
    } else {
      for (let i = 0; i < 4; i++)
        box(g, x + 0.64 + i * 0.78, y + 0.24, 1.5, 0.64, d - 0.53, 0.93, [0x11a5b9, rose, gold, ink][i]);
    }
  };
}

export const annexColumns = [130.5, 156.5];
export const annexRows = [24, 51.5];

export function annexGround(g: Graphics) {
  for (const x of annexColumns)
    for (const y of annexRows) {
      slab(g, x, y, 20, 20, 0x788587);
      slab(g, x + 0.23, y + 0.23, 19.54, 19.54, 0xcacbc2);
      for (let k = 0; k < 5; k++) slab(g, x + 1.3 + 4 * k, y + 0.25, 0.06, 19.5, 0x9facac);
      slab(g, x + 0.5, y + 15, 19, 4.3, 0x899293);
      for (let j = 0; j < 9; j++) slab(g, x + 0.8 + j * 2.1, y + 18.4, 1.5, 0.24, paint);
    }
  slab(g, 95.5, 2.6, 28, 14.1, 0x908e83);
  slab(g, 96, 3, 27, 13.3, 0xbdbeb6);
  // Accept All has six lanes. The neighbouring opt-out turnstile is barely a metre wide.
  slab(g, 95.5, 99.72, 24.2, 6.35, 0x505d5c);
  for (let j = 0; j < 6; j++) {
    const x = 97.5 + 4 * j;
    slab(g, x + 1.85, 100, 0.1, 6, cream);
    slab(g, x, 101.2, 0.16, 2.8, cream);
    for (let i = 0; i < 5; i++) slab(g, x - i * 0.15, 101 + i * 0.14, i * 0.3 + 0.16, 0.15, cream);
  }
  // Irrigated grounds below the glinting ESG office and a white reflecting pool.
  slab(g, 44, 86, 12, 14.6, 0x679743);
  for (let i = 0; i < 6; i++) slab(g, 44 + 2 * i, 86, 0.93, 14.6, 0x78a948);
  slab(g, 45, 95.9, 9, 4.05, cream);
  slab(g, 45.36, 96.27, 8.28, 3.3, 0x3389a3);
  slab(g, 45.68, 96.55, 7.64, 2.76, 0x38b9c6);
}

/** The scanner swallows originals from the Clearwater fair. Drive through
 * the scanner and the surviving easels turn their signed faces to the road. */
function originals(town: Town) {
  const subjects = ['RUTH', 'LEO', 'ANA'];
  return subjects.map((name, i) => {
    const x = [158.5, 169.65, 172.25][i];
    const y = [41, 41.6, 41.6][i];
    const paint =
      (restored: boolean): Painter =>
      (g, p) => {
        const { x, y, w } = p;
        for (const dx of [0.22, 1.75]) box(g, x + dx, y, 0, 0.13, 0.26, 1, timber);
        box(g, x, y, 0.84, w, 0.23, 2.34, timber);
        box(g, x + 0.09, y + 0.23, 0.95, w - 0.18, 0.08, 2.11, cream);
        if (!restored) {
          for (let j = 0; j < 16; j++) {
            const u = x + 0.19 + j * 0.106;
            box(g, u, y + 0.32, 1.31, j % 3 ? 0.031 : 0.074, 0.035, 1.44, ink);
          }
          label(g, x, y + 0.39, 1.12, w, 'INPUT', rust, 0.046);
          return;
        }
        const sky = [0xedac5f, 0x5195aa, 0x424373][i];
        box(g, x + 0.17, y + 0.32, 1.38, w - 0.34, 0.05, 1.58, sky);
        const point = (a: number, b: number) => ({ x: x + 0.17 + a * (w - 0.34), y: y + 0.39, z: 1.38 + b * 1.58 });
        drawWorldPoly(
          g,
          Array.from({ length: 16 }, (_, j) =>
            point(0.32 + i * 0.18 + 0.14 * Math.cos(j * 0.393), 0.68 + 0.19 * Math.sin(j * 0.393)),
          ),
          cream,
        );
        drawWorldPoly(
          g,
          [
            [0, 0],
            [0, 0.48],
            [0.24, 0.34],
            [0.49, 0.52],
            [0.79, 0.34],
            [1, 0.64],
            [1, 0],
          ].map(([a, b]) => point(a, b)),
          i === 1 ? 0x518146 : 0x665171,
        );
        box(g, x + 0.17, y + 0.4, 1.38, w - 0.34, 0.02, 0.35, i === 1 ? 0x82a944 : 0x336e92);
        if (i === 1) {
          box(g, x + 0.49, y + 0.44, 1.59, 0.7, 0.03, 0.49, rust);
          box(g, x + 0.39, y + 0.49, 2.06, 0.92, 0.03, 0.12, cream);
          box(g, x + 0.74, y + 0.49, 1.58, 0.2, 0.02, 0.29, timber);
        } else
          for (let j = 0; j < 3; j++)
            box(g, x + 0.54 + i * 0.21 + j * 0.086, y + 0.42, 1.47 + j * 0.11, 0.47 - j * 0.11, 0.04, 0.05, cream);
        label(g, x, y + 0.35, 1.14, w, name, ink, 0.053);
      };
    const p = stand(town, 'fence', x, y, 2.11, 0.35, paint(false));
    return { p, art: paint(true) };
  });
}

export function equip(town: Town) {
  const add = stand.bind(null, town),
    post = board.bind(null, town);
  const stations = (Object.keys(service) as Department[]).map((kind) => {
    const [id, title, color, x, y] = service[kind];
    const host = town.buildings.find((b) => b.archetypeId === id)!;
    host.placeWall = facade(color, kind);
    host.placeFixture = shop(kind);
    host.trimStoreys = true;
    const unit = add('utility-cabinet', x, y, 4.8, 2.18, machine(kind));
    unit.hp = unit.maxHp = kind === 'permit' ? 32 : 21;
    const w = kind === 'data' ? 10.4 : kind === 'truth' ? 10.8 : kind === 'permit' ? 11.5 : 15;
    // Put the header above the conveyor. It can shear off without destroying the machinery.
    const header = add('billboard', x, y - 1.55, w, 0.36, (g, p) => {
      const z = kind === 'permit' ? 5.68 : 4.16;
      for (const u of [0.3, w - 0.53]) {
        box(g, p.x + u - 0.16, p.y - 0.14, 0, 0.58, 0.62, 0.47, steel);
        box(g, p.x + u, p.y, 0, 0.23, 0.31, z, silver);
      }
      box(g, p.x, p.y, z, w, 0.4, 1.93, color);
      box(g, p.x - 0.05, p.y - 0.04, z + 1.93, w + 0.1, 0.49, 0.1, cream);
      label(g, p.x + 0.15, p.y + 0.43, z + 0.96, w - 0.3, title, cream, 0.193);
    });
    header.siteFront = x + y + 3.68;
    unit.siteFront = x + y + 3.72;
    return { kind, host, machine: unit, x, y, age: -1 };
  });
  // Loading bays and the executive garage's staff bike rack.
  for (const x of [133.3, 145.4, 158.7, 171.2]) {
    if (x < 150) add('pallet-stack', x, 40.9);
    add('pallet-stack', x, x === 158.7 ? 69.3 : 67.5);
    for (const y of [26.2, 53.1]) add('hvac', x, y);
  }
  for (const y of [26.5, 32.5, 38.5, 53.5, 58.5, 64.5]) {
    add('utility-cabinet', 148.9, y);
    add('utility-cabinet', 174.8, y);
  }
  // A queue of unused handsets sits beside the agents' identical transcripts.
  for (let j = 0; j < 4; j++) {
    add('fence', 157.92 + j * 1.22, 67.23, 1.05, 0.93, (g, p) => {
      box(g, p.x, p.y, 0, p.w, 0.87, 0.87, silver);
      box(g, p.x - 0.08, p.y - 0.05, 0.87, 1.2, 0.98, 0.13, cream);
      box(g, p.x + 0.14, p.y + 0.05, 1, 0.77, 0.56, 0.13, ink);
      box(g, p.x + 0.02, p.y + 0.14, 1.23, 1, 0.17, 0.14, steel);
      for (const v of [0, 0.79]) box(g, p.x + v, p.y + 0.09, 1.11, 0.25, 0.34, 0.21, ink);
      box(g, p.x + 0.34, p.y + 0.42, 1.15, 0.37, 0.23, 0.06, j === 3 ? rust : gold);
    });
  }
  post(166, 95.25, 12, 'EXECUTIVES ONLY', 0x574381);
  post(148.5, 89, 4.3, 'STAFF', blue);
  add('fence', 148.9, 89.96, 3.1, 0.56, (g, p) => {
    for (let j = 0; j < 6; j++) {
      box(g, p.x + j * 0.56, p.y, 0, 0.07, 0.08, 1, steel);
      box(g, p.x + j * 0.56, p.y, 1, 0.07, 0.5, 0.07, silver);
      box(g, p.x + j * 0.56, p.y + 0.49, 0, 0.07, 0.08, 1, steel);
    }
  });
  // The committee meets in a single towable office.
  const ethics = add('shed', 39.5, 79.8, 5.3, 2.4, (g, p) => {
    const { x, y } = p;
    for (const d of [0.67, 3.8]) box(g, x + d, y + 0.22, 0, 0.65, 2.1, 0.6, ink);
    box(g, x, y, 0.51, 5.3, 2.4, 2.1, 0xd9cfac);
    box(g, x - 0.1, y - 0.12, 2.61, 5.5, 2.64, 0.17, steel);
    box(g, x + 0.35, y + 2.4, 0.6, 1.1, 0.05, 1.92, 0x836643);
    box(g, x + 1.74, y + 2.4, 1.53, 3.22, 0.05, 0.79, blue);
    label(g, x + 1.74, y + 2.47, 1.94, 3.22, 'ETHICS', cream, 0.1);
  });
  const office = town.buildings.find((b) => b.archetypeId === 'campus-office')!;
  office.trimStoreys = true;
  office.placeWall = facade(blue, 'call');
  post(49.6, 87.2, 11, 'SUSTAINABILITY', blue);
  post(107.5, 99.26, 11, 'ACCEPT ALL', 0x377139);
  post(120.43, 99.26, 5.4, 'OPT OUT', rust);
  post(49.3, 41.98, 7.8, 'NET ZERO', 0x467844);
  post(74.5, 70.5, 10, 'RENEWABLE', 0x456042);
  post(104, 24.9, 10, 'HUMAN FIRST', blue);
  for (let j = 0; j < 6; j++) {
    const x = 97.5 + j * 4;
    add('chain-link-gate', x, 103, 3.89, 0.39, (g, p) => {
      box(g, p.x, p.y, 0, 0.51, 0.47, 1.48, steel);
      box(g, p.x, p.y, 1.48, 0.51, 0.47, 0.2, 0xa6f86e);
      box(g, p.x + 0.36, p.y + 0.08, 0.91, 3.53, 0.14, 0.34, cream);
      for (let i = 0; i < 5; i++) box(g, p.x + 0.4 + i * 0.7, p.y + 0.23, 0.91, 0.35, 0.018, 0.34, blue);
    });
    add('traffic-barrel', x - 1.76, 102);
    add('light', x + 1.76, 101.85);
  }
  // Paired coolant mains and fibre trays. Both feet carry each span.
  const spans: Span[] = [];
  const feet = new Map<string, Prop>();
  function bridge(points: number[][]) {
    let prev: Prop | undefined;
    for (const [x, y] of points) {
      const p =
        feet.get(x + ',' + y) ??
        add('bridge-pier', x, y, 0.62, 0.62, (g, p) => {
          box(g, p.x - 0.21, p.y - 0.21, 0, 1.04, 1.04, 0.4, steel);
          box(g, p.x, p.y, 0.4, 0.62, 0.62, 4.32, silver);
          for (let i = 0; i < 4; i++) box(g, p.x - 0.03, p.y - 0.03, 0.68 + i * 0.34, 0.68, 0.68, 0.17, paint);
          box(g, p.x - 0.59, p.y - 0.59, 4.72, 1.8, 1.8, 0.31, steel);
        });
      feet.set(x + ',' + y, p);
      p.hp = p.maxHp = 38;
      if (prev) {
        const u = prev.x + 0.31,
          v = prev.y + 0.31;
        spans.push({ x: u, y: v, w: x - u, d: y - v, a: prev, b: p, down: false });
      }
      prev = p;
    }
  }
  bridge([
    [56.1, 25.8],
    [56.1, 33.05],
    [56.1, 43.8],
    [56.1, 51.25],
  ]);
  bridge([
    [56.1, 43.8],
    [63.4, 43.8],
    [72, 43.8],
    [81, 43.8],
    [88, 43.8],
    [95.6, 43.8],
  ]);
  bridge([
    [87.7, 52],
    [95.1, 52],
    [103, 52],
    [111, 52],
    [120, 52],
  ]);
  bridge([
    [88, 70.5],
    [88, 78.5],
    [88, 88],
    [88, 96.3],
  ]);
  const cameras = [
    [71, 102],
    [78.9, 102],
    [55.66, 78.21],
    [95.39, 70.4],
    [130.5, 51.3],
    [156.5, 24.6],
    [55.46, 44.17],
    [122.96, 24.4],
    [96, 16.7],
    [30.6, 78.2],
  ].map(([x, y]) =>
    add('camera', x, y, 0.33, 0.33, (g, p) => {
      box(g, p.x - 0.2, p.y - 0.2, 0, 0.73, 0.73, 0.33, steel);
      box(g, p.x, p.y, 0, 0.3, 0.3, 3.8, silver);
      box(g, p.x - 0.18, p.y - 0.18, 3.74, 0.66, 0.66, 0.15, ink);
    }),
  );
  const screens = [
    [66, 114.7],
    [45, 24.5],
    [144.8, 77.6],
    [155.3, 15.6],
    [13.64, 47.5],
    [119.5, 163],
  ].map(([x, y]) => {
    const p = add('billboard', x, y, 10, 0.47, (g, p) => {
      for (const u of [1, 8.4]) box(g, p.x + u, p.y, 0, 0.45, 0.34, 3.75, steel);
      box(g, p.x, p.y, 2.58, p.w, 0.49, 3.38, ink);
      box(g, p.x - 0.1, p.y, 5.96, 10.2, 0.7, 0.19, silver);
    });
    p.siteFront = p.x + p.w + p.y + p.d;
    p.parcelAligned = true;
    return p;
  });
  return { stations, spans, cameras, screens, office, ethics, gallery: originals(town) };
}
export type Equipment = ReturnType<typeof equip>;
