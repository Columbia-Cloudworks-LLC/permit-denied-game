import type { Graphics } from 'pixi.js';
import { Masonry } from '../../world/cityPlans/districtStone';
import { centered, parcelSurvey, type Rect } from '../../world/parcelSpace';
import type { Town } from '../../world/town';
import { shade } from '../palette';
import { Gardens } from './gardens';
import { entrance } from './shopfront';
import { shops, type Shop } from './shops';

type Feature = 'parasol' | 'table' | 'bench' | 'menu' | 'bed' | 'lamp';
interface Setting {
  kind: Feature;
  box: Rect;
}

// Keep displays and tables out of the same driveways, door landings,
// parked cars and irregular shorelines as the adjoining villa gardens.
export function shopPatios(t: Town) {
  const shopsHere = shops(t);
  if (!shopsHere.length) return [];
  const survey = parcelSurvey(t);
  return shopsHere.map((shop) => {
    const b = shop.house,
      w = b.w * b.cellSize,
      d = b.d * b.cellSize;
    const space = survey(shop.lot);
    const settings: Setting[] = [];
    function place(kind: Feature, x: number, y: number, width: number, depth = width) {
      const box = centered(b.x + x, b.y + y, width, depth);
      if (!space.clear(box)) return false;
      settings.push({ kind, box });
      space.occupied.push(box);
      return true;
    }
    const door = entrance(shop);
    // Keep an approach open all the way across the forecourt.
    space.occupied.push(centered(b.x + door, b.y + d + 2.55, 1.32, 5.1));
    const retail = shop.use === 'boutique';
    place('menu', door + 1.28, d + 0.85, 1.02, 0.65) || place('menu', door - 1.34, d + 0.84, 1.02, 0.65);
    if (retail) place('bench', w - 1.04, d + 1.74, 2.02, 0.95);
    for (const y of [d - 0.78, d - 3.12, d - 5.46, d + 1.58]) {
      if (y < -0.62) continue;
      const kind = y === d - 0.78 || y === d - 5.46 ? 'parasol' : 'table';
      if (retail && y < d - 1 && shop.side !== 'CAFE') continue;
      place(kind, w + 2.17, y, 2.17) || place('table', w + 1.61, y, 1.91);
    }
    if (!retail) {
      for (let x = w - 1; x > door + 1.56; x -= 2.32)
        place('parasol', x, d + 2.49, 2.16) || place('table', x, d + 1.79, 1.94);
      place('table', -1.46, d + 1.7, 1.99);
    }
    place('lamp', -0.81, d + 1.59, 0.89) || place('lamp', -0.71, d + 0.57, 0.89);
    place('lamp', w + 1.08, -0.72, 0.89);
    // Fill the remaining pavement with planted islands of varying length.
    for (const x of [-2.29, w + 1.51, w * 0.5, w + 2.5, -1.01, w - 0.47]) {
      for (const y of [d + 3.7, -1.56, d + 0.67, d * 0.5, d + 2.56, 0.48]) {
        place('bed', x, y, 2.76, 1.13) || place('bed', x, y, 1.24, 2.5) || place('bed', x, y, 1.17);
      }
    }
    return { shop, settings: settings.sort((a, b) => a.box.x + a.box.y - b.box.x - b.box.y) };
  });
}

const linen = 0xfff1d5,
  iron = 0x283939,
  teak = 0x9e5a31;
function table(a: Gardens, shop: Shop, x: number, y: number, umbrella: boolean) {
  const { m } = a;
  // Paving medallion, a pair of bentwood chairs and a pedestal table.
  a.oval(x, y, 1.04, 1.04, shade(a.pave, 0.71), 12);
  a.oval(x, y, 0.986, 0.986, shade(a.pave, 1.22), 12);
  a.oval(x, y, 0.898, 0.898, a.pave, 12);
  a.oval(x - 0.14, y + 0.16, 0.71, 0.57, shade(a.pave, 0.72), 9);
  m.cylinder(x, y, 0.02, 0.238, 0.072, iron, 8);
  m.cylinder(x, y, 0.08, 0.064, 0.556, iron, 6);
  m.cylinder(x, y, 0.626, 0.421, 0.086, teak, 12);
  m.cylinder(x, y, 0.694, 0.421, 0.038, shop.use === 'dining' ? linen : 0xe1a966, 12);
  for (const sign of [-1, 1]) {
    const u = x + sign * 0.681;
    for (const v of [-0.152, 0.152]) m.box(u - 0.048, y + v - 0.034, 0.096, 0.068, 0, 0.386, iron);
    m.box(u - 0.196, y - 0.217, 0.392, 0.434, 0.345, 0.102, teak);
    m.box(u + sign * 0.179 - 0.037, y - 0.217, 0.074, 0.434, 0.44, 0.32, shop.paint);
    m.box(u + sign * 0.179 - 0.046, y - 0.234, 0.092, 0.468, 0.75, 0.053, teak);
    m.cylinder(x + sign * 0.23, y, 0.731, 0.114, 0.042, 0xe0e8e6, 8);
    m.cylinder(x + sign * 0.23, y, 0.77, 0.06, 0.1, linen, 7);
  }
  if (!umbrella) {
    m.cylinder(x, y, 0.73, 0.087, 0.156, shop.paint, 7);
    m.turn(
      x,
      y,
      0.87,
      [
        [0, 0.069],
        [0.103, 0.149],
        [0.189, 0.06],
      ],
      a.p.bloom,
      7,
    );
    return;
  }
  m.cylinder(x, y, 0.73, 0.035, 0.91, teak, 6);
  const edge = (i: number, z: number): [number, number, number] => [
    x + Math.cos((i * Math.PI) / 5),
    y + Math.sin((i * Math.PI) / 5),
    z,
  ];
  for (let i = 0; i < 10; i++) {
    const c = i % 2 ? linen : shop.cloth;
    m.face(c, edge(i, 1.43), edge(i + 1, 1.43), [x, y, 1.84]);
    if (i < 4 || i > 8) m.face(shade(c, 0.77), edge(i, 1.43), edge(i + 1, 1.43), edge(i + 1, 1.33), edge(i, 1.33));
  }
  m.cylinder(x, y, 1.83, 0.051, 0.085, 0xffd077, 6);
}

function furnishing(a: Gardens, shop: Shop, { kind, box }: Setting) {
  const { m } = a;
  const { w, d } = box,
    x = box.x + w / 2,
    y = box.y + d / 2;
  switch (kind) {
    case 'bed': {
      // Alternate long beds with raised parterres and urns. A lower edge
      // facing the road leaves the merchandise visible from the game camera.
      const timber = a.p.form === 'lodge' || a.p.form === 'cedar';
      const lng = Math.max(w, d);
      const variety = Math.abs(Math.round((x - shop.house.x) * 3 + (y - shop.house.y) * 5));
      if (lng < 1.4 || variety % 3 === 1) {
        const c = a.dry ? 0xad5034 : timber ? 0x785032 : 0xe7ceab;
        m.turn(
          x,
          y,
          0,
          [
            [0, 0.263],
            [0.57, 0.412],
            [0.57, 0.495],
            [0.677, 0.495],
            [0.69, 0.346],
          ],
          c,
          9,
        );
        if (a.dry) {
          for (let i = 0; i < 9; i++) {
            const v = (i * Math.PI * 2) / 9;
            m.face(
              i % 2 ? 0x2d685c : 0x73956c,
              [x - 0.13, y, 0.675],
              [x + 0.55 * Math.cos(v), y + 0.52 * Math.sin(v), 0.98 + 0.67 * (i % 2)],
              [x + 0.12, y, 0.675],
            );
          }
        } else {
          const leaf = a.snow ? 0xb7cdc6 : timber ? 0x25624e : 0x527835;
          m.turn(
            x,
            y,
            0.658,
            [
              [0, 0.285],
              [0.26, 0.536],
              [0.73, 0.361],
              [timber ? 1.34 : 0.98, 0.053],
            ],
            leaf,
            9,
          );
          if (timber)
            m.turn(
              x,
              y,
              1.14,
              [
                [0, 0.43],
                [1, 0.01],
              ],
              a.snow ? 0xf7fcff : 0x39735a,
              8,
            );
          else if (!a.snow)
            for (let i = 0; i < 6; i++)
              a.oval(
                x + 0.393 * Math.cos(i),
                y + 0.393 * Math.sin(i),
                0.088,
                0.083,
                i % 2 ? linen : a.p.bloom,
                6,
                0,
                1.13,
              );
        }
        if (lng > 1.5)
          for (const s of [-1, 1]) a.bush(x + (w > d ? s * 0.87 : 0), y + (w > d ? 0 : s * 0.856), 0.417, true);
        break;
      }
      if (!a.dry && variety % 3 === 2) {
        m.box(x - w * 0.46, y - d * 0.46, 0.92 * w, 0.92 * d, 0.02, 0.296, timber ? teak : 0xb39b80);
        m.box(x - w * 0.48, y - d * 0.48, 0.96 * w, 0.96 * d, 0.31, 0.093, timber ? 0x77422e : 0xe5d1b5);
        m.box(x - w * 0.41, y - d * 0.41, 0.82 * w, 0.82 * d, 0.398, 0.243, a.snow ? 0xf5faff : 0x467137);
        for (let j = 0; j < 11 && !a.snow; j++)
          a.oval(
            x + w * 0.366 * Math.cos(0.58 * j),
            y + d * 0.34 * Math.sin(0.58 * j),
            0.132,
            0.115,
            j % 3 ? a.p.bloom : linen,
            7,
            0,
            0.69,
          );
        break;
      }
      a.oval(x, y, w * 0.5, d * 0.45, shade(a.pave, 0.64), 14);
      a.oval(x, y, w * 0.48, d * 0.41, a.dry ? 0xf0b57d : 0x657341, 14);
      const n = Math.ceil(Math.max(w, d) * 1.25);
      for (let i = 0; i < n; i++) {
        const t = (i + 0.5) / n - 0.5;
        const u = x + (w >= d ? t * w * 0.81 : 0),
          v = y + (d > w ? t * d * 0.81 : 0);
        if (a.dry && i === 1) a.agave(u, v, 0.48);
        else a.bush(u, v, 0.35 + (i % 2) * 0.083, true);
      }
      break;
    }
    case 'lamp':
      a.oval(x, y, 0.411, 0.411, shade(a.pave, 0.68), 10);
      m.turn(
        x,
        y,
        0,
        [
          [0, 0.245],
          [0.155, 0.245],
          [0.28, 0.122],
          [0.42, 0.06],
          [1.68, 0.044],
          [1.804, 0.16],
        ],
        iron,
        8,
      );
      m.turn(
        x,
        y,
        1.804,
        [
          [0, 0.137],
          [0.36, 0.201],
        ],
        0xffdc90,
        6,
      );
      m.turn(
        x,
        y,
        2.164,
        [
          [0, 0.244],
          [0.181, 0.056],
          [0.31, 0],
        ],
        iron,
        6,
      );
      break;
    case 'bench':
      for (const dx of [-0.72, 0.72]) m.box(x + dx - 0.053, y - 0.23, 0.106, 0.46, 0.01, 0.44, iron);
      for (let i = 0; i < 3; i++) {
        m.box(x - 0.91, y - 0.264 + 0.18 * i, 1.82, 0.15, 0.399, 0.081, teak);
        m.box(x - 0.91, y - 0.296, 1.82, 0.076, 0.121, 0.48 + i * 0.153, teak);
      }
      break;
    case 'menu': {
      for (const u of [-0.36, 0.36]) m.box(x + u - 0.044, y - 0.2, 0.088, 0.35, 0.011, 1.046, teak);
      m.box(x - 0.426, y + 0.12, 0.852, 0.09, 0.185, 0.918, teak);
      const pen = m.panel(x - 0.37, y + 0.22, 0.25, 0.74);
      pen.rect(0, 0, 0.74, 0.798, iron);
      pen.label(shop.use === 'boutique' ? 'NEW' : 'MENU', 0.503, 0.232, linen, 0.06, 0.98);
      for (let i = 0; i < 3; i++) pen.rect(0.113, 0.142 + i * 0.115, 0.456 - i * 0.069, 0.031, 0xe0d5ab, 0.062);
      break;
    }
    default:
      table(a, shop, x, y, kind === 'parasol');
  }
}

export function paintShopPatios(g: Graphics, t: Town, snow: boolean) {
  for (const { shop, settings } of shopPatios(t)) {
    const a = new Gardens(new Masonry(g, 0, 0), shop.design, snow, t.look === 'autumn');
    const { house: b, lot } = shop;
    // Mainland lots have rectangular pavement. At the lagoon use only the
    // individual inlays above, so an angled parcel never spills into the sea.
    if (
      lot.boundary.every(
        (v) =>
          (Math.abs(v.x - lot.x) < 0.01 || Math.abs(v.x - lot.x - lot.w) < 0.01) &&
          (Math.abs(v.y - lot.y) < 0.01 || Math.abs(v.y - lot.y - lot.d) < 0.01),
      )
    ) {
      a.rect(lot.x + 0.13, lot.y + 0.13, lot.w - 0.26, lot.d - 0.26, shade(a.pave, 0.67));
      a.rect(lot.x + 0.25, lot.y + 0.25, lot.w - 0.5, lot.d - 0.5, a.pave);
      for (let u = 0.31; u < lot.w - 0.25; u += 0.88) a.rect(lot.x + u, lot.y + 0.25, 0.024, lot.d - 0.5, iron, 0.21);
      for (let v = 0.31; v < lot.d - 0.25; v += 0.88) a.rect(lot.x + 0.25, lot.y + v, lot.w - 0.5, 0.024, iron, 0.21);
    }
    const x = b.x + entrance(shop),
      y = b.y + b.d * b.cellSize;
    a.rect(x - 0.599, y, 1.198, 0.967, shop.paint);
    a.rect(x - 0.541, y + 0.831, 1.082, 0.045, 0xf8c362);
    for (const setting of settings) furnishing(a, shop, setting);
  }
}
