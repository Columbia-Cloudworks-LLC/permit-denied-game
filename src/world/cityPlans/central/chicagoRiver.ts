import { viaduct } from '../viaduct';
import { roofScreens } from '../../../render/cityRoofs';
import { courts } from './courts';
import { sidewalkProp } from '../sidewalkProp';
import { gradeTown, smooth } from '../../grading';
import type { Town } from '../../town';
import { drawGroundPoly, drawIsoBox, drawOrientedGround, drawWorldPoly } from '../../../render/drawIso';
import { chicagoWindow, steel } from './facades';

// A shallow lake plain cut at the wharf. Roads stay level at the four crossings.
// The grade reaches its low point mid-block on the service side of Wacker.
function section(x: number, y: number) {
  const bay = Math.abs(((x - 16 + 32) % 32) - 16);
  const low = smooth((13 - bay) / 9) * smooth((8 - Math.abs(y - 69)) / 5);
  const lake = smooth((125 - x) / 11);
  const river = smooth((Math.abs(y - 62.5) - 5) / 10);
  const quay = Math.min(0.32 + lake * (0.8 + 0.58 * river), 0.42 + 1.28 * smooth((x - 8) / 12));
  return (quay - 0.84 * low * lake) * smooth(Math.min(y, 200 - y) / 16);
}

const bridges = [16, 48, 80, 112];

const chicagoGround: NonNullable<Town['placeGround']> = (g, town) => {
  // Lay individual blocks of limestone on each bank. Mooring irons and
  // expansion joints have different rhythms above and below the river.
  for (const x of bridges.slice(0, 3)) {
    for (const y of [56.45, 66.05]) {
      drawGroundPoly(g, x + 2.5, y, 27, 2.35, 0x80766a);
      for (let i = 0; i < 18; i++) {
        const u = x + 2.5 + i * 1.5;
        drawGroundPoly(g, u, y, 1.465, 2.29, i % 3 ? 0xbfb49b : 0xaf9e89);
        if (y < 60) {
          drawIsoBox(g, u, 58.5, 1.49, 0.42, 0.02, 0.44, 0xe0ceb1, 0x87715d, 0xa08b73);
          drawGroundPoly(g, u, 59, 1.46, 0.34, 0x29231e, 0.38);
        } else if (i % 3 === 1) {
          drawIsoBox(g, u, 66.3, 0.22, 0.28, 0, 0.34, 0x413e3e, 0x27282a, 0x51433c);
        }
      }
    }
    // Coping and shallow terraced seating beneath the southern ramps.
    for (let i = 0; i < 5; i++)
      drawIsoBox(
        g,
        x + 11 + i * 0.45,
        67.9 - i * 0.3,
        10 - i * 0.9,
        0.33,
        0,
        0.09 + i * 0.115,
        0xd2b994,
        0x8c6a50,
        0x997a63,
      );
  }
  // River crossings are permanent members of the street mesh. Separate
  // leaves, knee braces, kerbstones and housings never cover a traffic lane.
  for (const x of bridges) {
    drawGroundPoly(g, x - 1.65, 62.45, 3.3, 0.1, 0x201e22);
    for (const side of [-1, 1]) {
      const edge = x + side * 1.77;
      for (const y of [57.15, 66]) {
        drawIsoBox(g, edge - 0.48, y, 0.96, 1.85, -0.04, 0.47, 0xe5d6ae, 0x846754, 0xc8aa7a);
        drawIsoBox(g, edge - 0.32, y + 0.28, 0.64, 1.29, 0.43, 0.41, 0xaba38d, 0x705348, 0xb9a07c);
      }
      for (const y of [59, 62.55]) {
        drawIsoBox(g, edge - 0.11, y, 0.22, 3.45, 0, 0.19, 0x7c3226, 0x57281e, 0x532619);
        drawIsoBox(g, edge - 0.09, y, 0.18, 3.45, 0.79, 0.14, 0xd87c52, 0x73221d, 0xa33725);
        for (let j = 0; j < 6; j++) {
          const a = y + j * 0.575,
            h = j % 2 ? 0.14 : 0.83;
          drawWorldPoly(
            g,
            [
              { x: edge, y: a, z: h },
              { x: edge, y: a + 0.11, z: h },
              { x: edge, y: a + 0.61, z: 0.97 - h },
              { x: edge, y: a + 0.5, z: 0.97 - h },
            ],
            0x8f3623,
          );
        }
      }
    }
  }
  // Stone terrace in front of the Mart. The articulated bays echo
  // its entrance piers. Planting strips step down to the lower path.
  for (const u of [21, 25, 35, 39]) {
    drawGroundPoly(g, u, 52, 3.75, 3.8, 0xd8cbb7);
    drawGroundPoly(g, u + 0.15, 52.15, 3.45, 3.5, 0xb19980);
    drawGroundPoly(g, u + 0.25, 52.25, 3.25, 3.3, 0xcbb397);
  }
  for (let i = 0; i < 4; i++) drawGroundPoly(g, 29 - i * 0.22, 51.5 + i * 0.52, 5.5 + i * 0.44, 0.47, 0xe5ccad);
  // A recessed river court with a clear sightline to the far bank. Omit
  // each bay independently if an alternate seed fills the space.
  for (const x of [84, 89, 94, 99, 104]) {
    if (town.buildings.some(b =>
      b.x < x + 4.9 && b.x + b.w * b.cellSize > x && b.y < 55.8 && b.y + b.d * b.cellSize > 43)) continue;
    for (let j = 0; j < 8; j++) {
      drawGroundPoly(g, x, 43 + j * 1.6, 4.92, 1.54, j % 3 ? 0xb79f88 : 0xd8c3a8);
    }
    if (x === 94) continue;
    for (const y of [44.2, 50.1]) {
      drawIsoBox(g, x + .7, y, 3.45, 2.25, 0, .27, 0xd8d0be, 0x726353, 0x9c8672);
      drawGroundPoly(g, x + .91, y + .21, 3.03, 1.83, 0x566d3c, 1, .285);
    }
  }
  // Formal axes through Grant Park interrupt the open lawns.
  for (const x of [117, 126, 135]) drawGroundPoly(g, x - 0.46, 84, 0.92, 62, 0xdac39b);
  for (const y of [87, 103, 122, 141]) drawGroundPoly(g, 114, y - 0.55, 23.7, 1.1, 0xcab799);
  for (const h of [-0.79, 0.79]) drawOrientedGround(g, 126, 122, h, 26, 0.82, 0xdac39b);
};

export function fitChicago(town: Town) {
  town.pavedWalks = true;
  gradeTown(town, section, section);
  viaduct(town,80,142,32,3.5);
  // Fill only hard-stand gaps left by ordinary lots. Preserve river sightlines.
  courts(
    town,
    [
      [19, 31, 26, 24],
      [51, 31, 26, 24],
      [83, 31, 26, 24],
      [19, 72.2, 26, 7.3],
      [51, 72.2, 26, 7.3],
      [83, 72.2, 26, 7.3],
      [19, 3, 26, 22],
      [51, 3, 26, 22],
      [83, 3, 26, 22],
      [19, 85, 26, 24],
      [51, 85, 26, 24],
      [83, 85, 26, 24],
      [19, 115, 26, 24],
      [51, 115, 26, 24],
      [83, 115, 26, 24],
      [19, 145, 26, 24],
      [51, 145, 26, 24],
      [83, 145, 26, 24],
    ],
    chicagoGround,
  );
  for (let x = 84; x < 110; x += 5) sidewalkProp(town, 'mature-tree', x, 53.7);
  for (const y of [57.2, 73, 79, 109, 115, 139]) {
    for (let x = 21; x < 110; x += 8) sidewalkProp(town, 'mature-tree', x, y);
  }
  for (let y = 25; y < 151; y += 5) {
    if (y < 58 || y > 66) sidewalkProp(town, 'mature-tree', 115.6, y);
  }
  // Paving under the downtown parcels stops at the river and park.
  for (const [x, y, w, d] of [
    [10, 2, 105, 54],
    [10, 68, 102, 103],
    [127, 47, 33, 9],
    [116, 158, 20, 13],
    [123, 174, 15, 10],
  ]) {
    town.ground.unshift({ x, y, w, d, seed: x + y, heading: 0, z: 0, cover: 'concrete' });
  }
  roofScreens(town, 'loop');
  for (const b of town.buildings) {
    if (b.archetypeId === 'willis-bundle-tower' || b.archetypeId === 'hancock-taper-tower') b.placeWall = steel;
    else if (
      b.archetypeId === 'river-mart' ||
      b.archetypeId === 'navy-pier-hall' ||
      (!b.cityLandmark && b.floors >= 5 && b.floors <= 12)
    )
      b.placeWall = chicagoWindow;
  }
}
