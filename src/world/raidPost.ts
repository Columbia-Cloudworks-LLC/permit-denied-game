import type { Town } from './town';
import type { Operation } from '../game/raidPlan';
import { dressStation, type Station } from '../render/postFacilities';
import { createBuilding } from '../structure/building';
import { archetypeById } from './archetypes';
import { emptyTerrain, linePoints, pt, RoadBuilder } from './roads';
import { emptyGrassGrid } from './terrain';
import { PileField } from '../sim/pile';
import { spawnAsset } from './catalog';
import { createVehicle } from '../vehicle/runtime';
import { postGround, postPerimeter, postSoil, soils } from '../render/fieldPaint';
import { canadianGround } from '../render/jointGround';
import { paintStreetSurface } from '../render/streetSurface';
import { worldToScreen } from './iso';
import { drawOrientedIsoBox as box, drawGroundPoly as rect, drawOrientedGround } from '../render/drawIso';

/** The mast replaces a destructible lamp. Its light uses the same switch
 * as the radar, so the gate doubles as a visible blackout timer. */
const guardTower =
  (op: Operation): NonNullable<import('../structure/types').Prop['drawSiteProp']> =>
  (g, p) => {
    const x = p.x + p.w / 2,
      y = p.y + p.d / 2;
    const edge = (dx: number, dy: number, z: number) => worldToScreen(x + dx, y + dy, z);
    const ink = 0x1e292e,
      olive = op.color,
      shadow = 0x414b40,
      cream = 0xf7d38b;
    drawOrientedGround(g, x + 1.35, y + 0.35, 0.12, 5.4, 2.6, ink, 0.27);
    box(g, x, y, 0, 2.05, 2.05, 0, 0.33, 0x9c9c92, 0x6c746d, 0x616260);
    for (const a of [-0.74, 0.74]) {
      for (const b of [-0.74, 0.74]) box(g, x + a, y + b, 0, 0.14, 0.14, 0.3, 3.95, olive, shadow, ink);
      for (const s of [-0.74, 0.74]) {
        const l = edge(s, a, 0.3),
          r = edge(-s, a, 4.2),
          m = edge(a, s, 0.3),
          n = edge(a, -s, 4.2);
        g.moveTo(l.x, l.y).lineTo(r.x, r.y).moveTo(m.x, m.y).lineTo(n.x, n.y).stroke({ color: shadow, width: 4 });
      }
    }
    box(g, x, y, 0, 2.65, 2.65, 4.12, 0.22, olive, shadow, ink);
    box(g, x, y, 0, 2.18, 2.18, 4.34, 0.65, olive, 0x59603d, 0x434a32);
    box(g, x, y, 0, 2, 2, 4.99, 0.9, ink, 0x376571, 0x2d4856);
    for (const i of [-1, 0, 1]) {
      box(g, x + i, y + 1, 0, 0.085, 0.085, 4.99, 0.9, olive, shadow, ink);
      box(g, x + 1, y + i, 0, 0.085, 0.085, 4.99, 0.9, olive, shadow, ink);
    }
    box(g, x, y, 0, 2.56, 2.56, 5.9, 0.14, cream, 0xba8445, 0x865932);
    box(g, x, y, 0, 2.35, 2.35, 6.04, 0.18, olive, shadow, ink);
    box(g, x - 0.75, y - 0.75, 0, 0.05, 0.05, 6.22, 1.36, ink, ink, ink);
    box(g, x - 0.75, y - 0.75, 0, 0.12, 0.12, 7.58, 0.13, cream, 0xe05230, 0x972b26);
    box(g, x, y, 0, 0.45, 0.45, 6.22, 0.34, olive, shadow, ink);
    // Everything above the concrete footing belongs to the same breakable prop.
    const pole = (dx: number, dy: number, z: number, h: number, w = 0.065) =>
      box(g, x + dx, y + dy, 0, w, w, z, h, olive, shadow, ink);
    const snow = 0xe5f3f5;
    for (const dx of [-0.4, 0.4]) pole(dx, 1.08, 0.32, 3.88);
    for (let j = 0; j < 9; j++) box(g, x, y + 1.09, 0, 0.8, 0.06, 0.49 + j * 0.42, 0.05, 0xb4bdad, ink, ink);
    // Reflector, lookout gallery and the post's national pennant. The
    // concrete tower takes them all with it when its light prop goes.
    for (const sign of [-1, 1]) {
      for (const y of [1.17, -1.17]) pole(sign * 1.17, y, 4.2, 0.72);
      for (const z of [4.48, 4.88]) {
        box(g, x, y + sign * 1.17, 0, 2.39, 0.055, z, 0.046, cream, shadow, ink);
        box(g, x + sign * 1.17, y, 0, 0.055, 2.39, z, 0.046, cream, shadow, ink);
      }
    }
    if (x < 56) {
      pole(1.12, 0.74, 6.16, 2.55, 0.049);
    }
    const m = edge(-0.85, 0.76, 7.8);
    switch (op.id) {
      case 1: // Communications rack
        for (const s of [-1, 1]) {
          pole(-0.91, s * 0.6, 6.22, 2.3);
          for (let i = 0; i < 3; i++) box(g, x - 0.91, y + 0.6 * s, 0, 0.1, 0.8, 7.1 + i * 0.51, 0.07, cream, ink, ink);
        }
        break;
      case 2: // Airfield wind cone
        pole(-0.85, 0.76, 6.22, 1.58);
        for (let j = 0; j < 6; j++) {
          const px = m.x + j * 8,
            py = m.y + Math.sin(j * 0.61) * 3 + j * j * 0.25;
          const r = 6 - j * 0.65;
          g.poly([px, py - r, px + 9, py - r + 2, px + 9, py + r + 1, px, py + r]).fill(j % 2 ? snow : 0xf16227);
        }
        break;
      case 3: // North approach radome
      case 8: {
        const r = op.id === 8 ? 22 : 16;
        pole(-0.85, 0.76, 6.22, 1.2, 0.53);
        box(g, x - 0.85, y + 0.76, 0, 1.21, 0.91, 6.36, 0.22, ink, shadow, ink);
        // Triangulated radome skin. One highlight plane turns away
        // across the horizon instead of a flat white target.
        const node = (u: number, v: number) => {
          const a = (v * Math.PI) / 6;
          return [m.x + Math.sin(a) * Math.cos((u * Math.PI) / 5) * r, m.y - Math.cos(a) * r];
        };
        for (let v = 0; v < 6; v++)
          for (let i = 0; i < 5; i++) {
            const a = node(i, v),
              b = node(i + 1, v),
              c = node(i + 1, v + 1),
              d = node(i, v + 1);
            const shade = [0xe6f5fb, 0xc9e7f2, 0x9dc3d5, 0x7092af, 0x4b7088];
            const tone = Math.min(4, Math.floor((v + i * 0.72) * 0.5));
            g.poly([...a, ...b, ...d]).fill(shade[tone]);
            g.poly([...b, ...c, ...d]).fill(shade[Math.min(tone + (i % 2), 4)]);
          }
        if (op.id === 8) for (const a of [-0.94, 0.94]) pole(a, -0.86, 6.22, 2.9, 0.059);
        break;
      }
      case 4: // Hardened roof
        for (const s of [-1, 1])
          for (let j = -1; j <= 1; j++)
            box(g, x + j * 0.72, y + s * 1.1, 0, 0.66, 0.36, 6.2, j ? 0.38 : 0.64, 0x9e9075, 0x756251, shadow);
        break;
      case 5: // Snow overhang and paired arena lights
        box(g, x, y, 0, 2.76, 2.76, 6.21, 0.15, snow, 0xc1dae6, 0x86a7b3);
        for (const s of [-1, 1]) {
          pole(-0.94, 0.87 * s, 6.32, 1.13);
          box(g, x - 0.94, y + 0.87 * s, 0, 0.53, 0.36, 7.38, 0.34, 0x4c6978, cream, ink);
        }
        break;
      case 6: // Rail signal
        pole(-0.85, 0.76, 6.22, 1.65);
        g.rect(m.x - 6, m.y - 11, 12, 31).fill(ink);
        for (let i = 0; i < 3; i++) g.circle(m.x, m.y - 5 + i * 10, 3.4).fill([0xff5841, cream, 0x759584][i]);
        break;
      case 7: // Directional aerial
        pole(-0.85, 0.76, 6.22, 1.58);
        g.poly([m.x - 23, m.y - 9, m.x + 20, m.y + 2, m.x + 6, m.y + 15, m.x - 11, m.y + 12]).fill(0xbdd9df);
        g.moveTo(m.x - 21, m.y - 8)
          .lineTo(m.x + 7, m.y - 12)
          .lineTo(m.x + 19, m.y + 2)
          .stroke({ color: ink, width: 2 });
        g.circle(m.x + 7, m.y - 12, 4).fill(cream);
        break;
    }
  };

type SiteProp = NonNullable<import('../structure/types').Prop['drawSiteProp']>;
const wire: SiteProp = (g, p) => {
  const { x, y, w, elev: z } = p,
    steel = 0x697777,
    ink = 0x283a41;
  const knot = (i: number, h: number) => worldToScreen(x + w * i, y + 0.08, z + h);
  for (const sign of [-1, 1])
    for (let k = 0; k < 4; k++) {
      const j = k * 0.24 + 0.08,
        a = knot(j, sign < 0 ? 0.16 : 1.02),
        b = knot(1 - j, sign < 0 ? 1.02 : 0.16);
      g.moveTo(a.x, a.y).lineTo(b.x, b.y).stroke({ color: ink, width: 1.05, alpha: 0.61 });
    }
  for (const h of [0.14, 1.04]) box(g, x + w / 2, y + 0.08, 0, w, 0.085, z + h, 0.085, 0xb4c1bc, steel, ink);
  box(g, x + 0.04, y + 0.08, 0, 0.095, 0.14, z, 1.32, 0xb4c1bc, steel, ink);
  if (x % 3 === 0) box(g, x + 0.04, y + 0.08, 0, 0.14, 0.16, z + 1.23, 0.11, 0xffdf89, 0xd4852c, ink);
};
const drum: SiteProp = (g, p) => {
  const x = p.x + p.w / 2,
    y = p.y + p.d / 2,
    z = p.elev;
  box(g, x, y, p.heading, 0.57, 0.57, z, 0.085, 0x334448, 0x263230, 0x16252b);
  for (let j = 0; j < 5; j++) {
    const q = worldToScreen(x, y, z + 0.15 + j * 0.14);
    const r = 7.1 - j * 0.42;
    g.ellipse(q.x, q.y, r, r * 0.48).fill(p.scorched ? 0x424242 : j % 2 ? 0xe6e8cf : 0xd75124);
    g.ellipse(q.x + 1, q.y - 1, r * 0.68, r * 0.3).fill(p.scorched ? 0x252525 : j % 2 ? 0xffffff : 0xff9b34);
  }
};

function block(op: Operation, name: string, x: number, y: number, kind: Station, site = -1) {
  const heavy = kind === 'vault',
    hangar = kind === 'hangar' && site >= 0;
  const w = heavy ? 8 : hangar ? 6 : 5,
    d = heavy ? 6 : hangar ? 5 : 4;
  const color = heavy ? 0x555d68 : hangar ? 0x3f6273 : kind === 'archive' ? 0x317267 : 0x796748;
  const b = createBuilding({
    name,
    kind: 'shop',
    x: x - w / 2,
    y: y - d / 2,
    w,
    d,
    cellSize: 1,
    floors: 1,
    construction: archetypeById(heavy ? 'steel-warehouse' : 'ranch').construction,
    openings: [],
    roof: 'flat',
    theme: 'storefront',
    layout: {
      partitions: false,
      rooms: [{ id: 'office', kind: 'living', floor: 0, x: 0, y: 0, w: 1, d: 1, finish: 'plank', contents: [] }],
    },
    facadeDetails: [
      {
        id: 'name',
        kind: 'signboard',
        floor: 0,
        gx: 0,
        gy: 0,
        side: 'south',
        width: w,
        text: name.toUpperCase(),
        faceColor: color,
        trimColor: heavy ? 0xffac44 : 0xdec783,
        textColor: 0xfff7dc,
      },
    ],
  });
  b.fasciaColor = color;
  dressStation(b, kind, op, site);
  if (heavy) for (const c of b.cells) c.hp = c.maxHp = 215;
  return b;
}

/** The first lots are the manifest. The archive follows, then spare shops.
 * Real frontage keeps every requisition available to a blade or works truck. */
export function buildPost(t: Town, op: Operation) {
  const size = 112;
  t.maxX = t.maxY = size;
  t.terrain = emptyTerrain(0, 0, size, size);
  t.surface = emptyGrassGrid(0, 0, size, size);
  t.pile = new PileField(0, 0, size, size);
  const roads = new RoadBuilder(),
    xlines = op.id === 5 ? [0, 18, 56, 95, 112] : op.id === 8 ? [0, 18, 56, 91, 112] : [0, 21, 56, 92, 112],
    ylines = op.id === 6 ? [0, 20, 49, 86, 112] : op.id === 8 ? [0, 18, 53, 84, 112] : [0, 18, 52, 87, 112];
  const grid = ylines.map((y) => xlines.map((x) => roads.node(x, y)));
  for (let i = 1; i <= 3; i++)
    for (let j = 1; j < 5; j++)
      for (const vertical of [false, true]) {
        const a = vertical ? grid[j - 1][i] : grid[i][j - 1],
          b = vertical ? grid[j][i] : grid[i][j];
        if (j === 1) a.gateway = true;
        if (j === 4) b.gateway = true;
        roads.segment(a, b, linePoints(pt(a), pt(b)), { roadClass: 'commercial', width: i === 2 ? 7 : 6 });
      }
  t.network = roads.finish();
  t.spawnX = 56;
  t.spawnY = 100;
  t.spawnHeading = -Math.PI / 2;
  t.regionId = op.region;
  t.season = op.id === 3 || op.id === 5 || op.id === 8 ? 'winter' : 'summer';
  // Posts are authored out of an empty summer lot. Keep winter branches
  // and the normal tree toppling pivot when the operation is snowbound.
  t.look = t.season;
  for (const [i, p] of op.sites.entries()) t.buildings.push(block(op, p.label, p.x, p.y, p.kind, i));
  t.buildings[0].commandHq = true;
  t.buildings.push(block(op, 'Archives', op.archive[0], op.archive[1], 'archive'));
  const sheds: [[number, number], string, Station][] = [
    [[32, 11], 'Motor pool', 'motor'],
    [[75, 11], 'Hangar 8', 'hangar'],
    [[11, 68], 'Bunkhouse', 'barracks'],
    [[102, 62], 'Quartermaster', 'stores'],
    [[34, 96], 'Gate 1', 'gate'],
    [[80, 96], 'Machine shop', 'shop'],
    [[72, 101], 'Intake', 'intake'],
  ];
  for (const [[x, y], name, kind] of sheds) if (op.id !== 8 || x !== 75) t.buildings.push(block(op, name, x, y, kind));
  const prop = (k: string, x: number, y: number) => {
    const p = spawnAsset(k, x, y);
    if (k === 'fence') p.drawSiteProp = wire;
    if (k === 'traffic-barrel') p.drawSiteProp = drum;
    t.props.push(p);
  };
  for (let i = 3; i < 110; i++) {
    if (!xlines.some((x) => Math.abs(i - x) < 5)) for (const y of [3, 108]) prop('fence', i, y);
    if (!ylines.some((y) => Math.abs(i - y) < 5)) for (const x of [4, 107]) if (i % 7 === 0) prop('light', x, i);
  }
  for (const x of [49, 62]) {
    const tower = spawnAsset('light', x - 0.9, 94.1, 0, 0, { w: 1.8, d: 1.8 });
    tower.raidTower = true;
    tower.drawSiteProp = guardTower(op);
    t.props.push(tower);
    for (let i = 0; i < 4; i++) prop('traffic-barrel', x, 92 - i * 1.35);
    for (let i = 0; i < 8; i++) prop('fence', x === 49 ? x - i : x + i, 104);
  }
  for (const [x, y] of [
    [12, 9],
    [101, 77],
    [8, 96],
    [28, 61],
    [9, 23],
    [98, 23],
    [87, 7],
    [27, 77],
  ]) {
    prop(op.id === 2 || op.id === 4 ? 'dumpster' : 'mature-tree', x, y);
    prop('barricade', x + 2, y + 2);
  }
  for (const [i, [x, y]] of [
    [31, 82],
    [80, 81],
    [14, 58],
    [100, 45],
    [45, 11],
  ].entries()) {
    const v = createVehicle(i % 2 ? 'panel-van' : 'guard-humvee', x, y, 0, i % 3);
    v.parkingBrake = true;
    t.vehicles.push(v);
  }
  const runwayY = op.id === 7 ? 35 : op.id === 8 ? 34 : op.id === 2 || op.id === 4 ? 38 : 50;
  t.streetPaint = (g, town) => {
    postPerimeter(g, op, size);
    rect(g, 0, 0, size, size, soils[op.id - 1]);
    postSoil(g, op);
    for (const [x, y, w, d] of [
      [39, 88, 33, 19],
      [27, 31, 61, 15],
      [32, 59, 16, 20],
      [65, 58, 15, 21],
    ]) {
      rect(g, x, y, w, d, 0x233346, op.id === 8 ? 0.43 : 0.23);
      for (let a = x + 0.06; a + 2.9 < x + w; a += 3)
        for (let b = y + 0.06; b + 2.9 < y + d; b += 3)
          rect(g, a, b, 2.94, 2.94, op.id === 8 ? 0x82abc3 : 0xd6d7c7, 0.2 + (Math.floor(a * b) % 4) * 0.018);
    }
    for (const x of [42, 65]) {
      for (let j = 0; j < 4; j++) rect(g, x, 92 + j * 3, 4.9, 0.085, 0xf2d294, 0.85);
      rect(g, x + (x === 42 ? 0 : 4.88), 92, 0.1, 9.08, 0xf2d294, 0.85);
    }
    for (const s of op.sites) {
      if (s.kind === 'vault') {
        rect(g, s.x - 5, s.y - 4, 10, 8, 0x505c55, 0.66);
        for (let i = -5; i < 5; i++) drawOrientedGround(g, s.x + i + 0.45, s.y + 4, -0.66, 0.42, 0.95, 0xf2ba56, 0.95);
      }
      if (s.kind === 'hangar') {
        rect(g, s.x - 3.8, s.y - 3.2, 7.6, 10, 0x596568, 0.9);
        for (const side of [-1, 1]) rect(g, s.x + side * 3.4, s.y + 2, 0.1, 4.8, 0xefe5c2);
        rect(g, s.x, s.y + 2, 0.12, 5.8, 0xffc13e);
        rect(g, s.x - 0.75, s.y + 4.5, 1.62, 0.14, 0xffc13e);
      }
    }
    for (const b of town.buildings) {
      const dark = op.id === 8 ? 0x263a50 : 0x414947;
      rect(g, b.x - 0.94, b.y - 0.72, b.w + 1.86, b.d + 1.96, dark, 0.43);
      rect(g, b.x - 0.69, b.y - 0.56, b.w + 1.38, b.d + 1.65, op.id === 8 ? 0x7891a3 : 0x99978b);
      for (let j = 0; j <= b.w; j++) rect(g, b.x + j, b.y + b.d, 0.052, 1.08, dark, 0.58);
      rect(g, b.x + 0.24, b.y + b.d + 0.92, b.w - 0.5, 0.083, 0xe3d590, 0.83);
    }
    rect(g, 4, runwayY - 4, 104, 8, op.id === 8 ? 0x263b57 : 0x455257);
    for (let i = 5; i < 106; i += 4) rect(g, i, runwayY, 2, 0.18, 0xe2dfba);
    for (const v of [-1, 1]) rect(g, 4, runwayY + v * 3.55, 104, 0.14, 0xffd274);
    for (const x of [6, 104]) for (let i = -3; i <= 3; i++) rect(g, x, runwayY + i * 0.88, 2, 0.42, 0xf7e8b7);
    paintStreetSurface(g, town.network);
    postGround(g, op, runwayY, xlines, ylines);
    if (op.id > 4) canadianGround(g, op.id);
    for (const y of [103, 96, 92]) {
      for (const sign of [-1, 1]) drawOrientedGround(g, 56 + sign * 0.6, y, sign * 0.7, 1.7, 0.26, 0xffcf64, 0.94);
    }
    for (const x of [51.25, 60.75]) {
      rect(g, x - 0.6, 92, 1.2, 14, 0x403e39);
      for (let i = 0; i < 11; i++) drawOrientedGround(g, x, 93 + i * 1.2, 0.72, 1.45, 0.56, 0xffb835);
    }
  };
  return t;
}
