import { austinDress } from './austinDress';
import { viaduct } from '../viaduct';
import { drawGroundPoly, drawOrientedGround, drawIsoBox } from '../../../render/drawIso';
import { courts } from './courts';
import { austinWall, civic, deco, masonry } from './facades';
import { sidewalkProp } from '../sidewalkProp';
import { gradeTown, smooth } from '../../grading';
import type { Town } from '../../town';

function prospect(x: number, y: number) {
  const river = smooth((Math.abs(x - 63) - 11) / 35);
  const valley = smooth((Math.abs(y - 153.5) - 5) / 32);
  const rim = smooth((136 - x) / 21);
  return (
    (0.22 + 0.28 * rim + river * valley * rim * (2.34 + 0.31 * smooth((80 - y) / 30))) *
    smooth(Math.min(x, y, 208 - y) / 38)
  );
}

function dodge(x: number, y: number) {
  // The western half rises in two benches. Dampen both into Carter Lake
  // and into the freight yard. The entire train stays on one level datum.
  const oxbow = smooth((x - 80) / 23) * smooth((69 - y) / 28);
  const hill = 3.4 * smooth((126 - x) / 56) + 4.25 * smooth((70 - x) / 47);
  return (0.43 + hill * (1 - oxbow)) * smooth((186 - y) / 68) * smooth((156 - x) / 20) * smooth(y / 64);
}

function mall(x: number, y: number) {
  x -= 26; y -= 52;
  const bluff = smooth((x - 15) / 20);
  if (y >= 146) return 2.85 * smooth((y - 168) / 40) * bluff * smooth((158 - x) / 24);
  const shoal = smooth((Math.abs(x - 40) - 4) / 25);
  const creek = smooth((y - 49) / 38);
  const high = 3.94 * smooth((138 - y) / 78) + 1.08 * smooth((60 - y) / 38);
  const campus = 0.65 * smooth((28 - Math.abs(x - 98)) / 21);
  return (
    (high + campus + 0.34) *
    smooth((146 - y) / 11) *
    (1 - creek * (1 - shoal) * 0.91) *
    (1 - smooth((y - 83) / 30) * (1 - bluff))
  );
}

export function fitMilwaukee(t: Town) {
  gradeTown(
    t,
    (x, y) => prospect(x, y) * (1 + 0.19 * Math.sin(y / 12) * smooth((x - 115) / 7) * smooth((136 - x) / 8)),
    prospect,
    false,
    undefined,
    true,
  );
  eastBank(t);
}
export function fitOmaha(t: Town) {
  t.pavedWalks = true;
  gradeTown(t, (x, y) => dodge(x, y) * (1 + 0.12 * Math.cos((x + y) / 15)), dodge);
  market(t);
  viaduct(t,46,58,26,4.5);
}
export function fitAustin(t: Town) {
  t.pavedWalks = true;
  gradeTown(t, (x, y) => mall(x, y) * (1 + 0.04 * Math.cos(y / 8) * Math.sin(x / 12)), mall);
  capitol(t);
  austinDress(t);
}

function pave(t: Town, x: number, y: number, w: number, d: number) {
  t.ground.unshift({ x, y, w, d, cover: 'concrete', seed: x + y, z: 0, heading: 0 });
}

function eastBank(t: Town) {
  // Shoreline gaps remain open. The turn at the confluence is deliberately
  // below the Prospect ridge. A pair of paths links Juneau to the pavilion.
  for (const [a, b] of [
    [51, 75],
    [81, 105],
    [111, 133],
  ]) {
    for (let y = a + 1; y < b; y += 5) sidewalkProp(t, 'mature-tree', 68.3, y);
  }
  for (let y = 24; y < 70; y += 7) sidewalkProp(t, 'mature-tree', 18.8, y);
  pave(t, 2, 1, 56, 105);
  pave(t, 67, 2, 47, 143);
  pave(t, 139, 61, 17, 15);
  courts(
    t,
    [
      [19, 21, 22, 24],
      [19, 51, 22, 24],
      [87, 21, 22, 24],
      [87, 81, 22, 24],
      [87, 111, 22, 22],
    ],
    (g) => {
      for (const [a, b] of [
        [51, 75],
        [81, 105],
        [111, 133],
      ]) {
        drawGroundPoly(g, 66.05, a, 1.8, b - a, 0x755444);
        for (let y = a; y < b - 0.4; y += 0.56) drawGroundPoly(g, 66.1, y, 1.68, 0.51, 0xc99e71);
        for (let y = a; y < b - 0.5; y += 2.85)
          drawIsoBox(g, 66.1, y, 0.21, 0.27, 0, 0.73, 0x4a4d49, 0x3e3429, 0x645748);
      }
      for (const y of [18, 48, 78, 108, 136]) {
        for (const sign of [-1, 1]) {
          const edge = y + sign * (y === 78 ? 2.3 : 1.79);
          drawIsoBox(g, 60, edge - 0.11, 6, 0.22, 0, 0.38, 0x657c77, 0x26504c, 0x69847a);
          for (const x of [59.4, 66]) drawIsoBox(g, x, edge - 0.28, 0.6, 0.56, 0, 0.68, 0xe2c698, 0x875e44, 0xbe9776);
        }
      }
      for (const [a, b] of [
        [5, 74],
        [82, 144],
      ]) {
        drawGroundPoly(g, 130, a, 1.25, b - a, 0xc9bda1);
        for (let y = a + 12; y < b - 8; y += 21) {
          drawOrientedGround(g, 124, y, 0.54, 15, 0.94, 0xc9bda1);
          for (let i = 0; i < 17; i++) {
            const u = 118 + i * 0.58;
            drawGroundPoly(g, u, y + 3.5, 0.54, 1.14, 0xded0af);
            drawGroundPoly(g, u + 0.43, y + 3.5, 0.11, 1.14, 0x83694f);
          }
        }
      }
      for (let x = 137; x < 156; x += 1.2) drawGroundPoly(g, x, 72, 1.13, 3, 0xdfdcd4);
    },
  );
  for (const b of t.buildings) {
    if (b.archetypeId === 'lakefront-wing-museum' || b.archetypeId === 'milwaukee-central-library') b.placeWall = deco;
    else if ((!b.cityLandmark && !b.commandHq && b.floors <= 9) || b.archetypeId === 'pabst-theater-hall') {
      if (b.x < 60 && b.y < 52) b.wallColor = 0xdac08b;
      b.placeWall = masonry;
    }
  }
}

function market(t: Town) {
  pave(t, 45, 60, 55, 109);
  pave(t, 99, 132, 25, 40);
  pave(t, 20, 173, 107, 12);
  for (let y = 121; y < 169; y += 5.8) sidewalkProp(t, 'mature-tree', 95.1, y);
  for (let x = 78; x < 126; x += 8) sidewalkProp(t, 'mature-tree', x, 151.2);
  courts(
    t,
    [
      [49, 61, 20, 24],
      [49, 91, 20, 24],
      [75, 121, 20, 24],
      [75, 151, 20, 18],
      [101, 151, 22, 18],
    ],
    (g) => {
      // Brick carriageway in the Old Market, laid in staggered courses.
      for (const x of [75, 101]) {
        for (let i = 0; i < 36; i++) {
          const u = x + i * 0.54;
          drawGroundPoly(g, u, 146.4, 0.51, 3.2, i % 3 ? 0x8c4932 : 0xb36248, 0.74);
          drawGroundPoly(g, u, 146.7 + (i % 2) * 0.55, 0.5, 0.041, 0x5e3423);
          drawGroundPoly(g, u, 148.1 + (i % 2) * 0.55, 0.5, 0.041, 0x5e3423);
        }
        for (const y of [145.77, 150]) drawGroundPoly(g, x, y, 19.5, 0.21, 0xcca783);
      }
      // Rail apron, out of the path of every consist.
      drawGroundPoly(g, 101, 184.2, 23.6, 2.2, 0xa3967d);
      for (let i = 0; i < 23; i++) drawGroundPoly(g, 101.5 + i, 185.91, 0.88, 0.19, 0xffcf68);
      for (let i = 0; i < 3; i++) drawGroundPoly(g, 107 - i * 0.46, 183.88 + i * 0.34, 7 + i * 0.92, 0.29, 0xd2c6ae);
      drawGroundPoly(g, 101, 124.9, 21, 0.85, 0xd3ba92);
      drawGroundPoly(g, 144, 120, 1, 26, 0xd3ba92);
      drawGroundPoly(g, 131, 134, 22, 1, 0xd3ba92);
      drawOrientedGround(g, 148, 125, 0.8, 12, 0.85, 0xd3ba92);
    },
  );
  for (const b of t.buildings) {
    if (b.archetypeId === 'union-station-terminal') b.placeWall = deco;
    else if (b.archetypeId === 'first-national-step-tower' || b.archetypeId === 'woodmen-grid-tower')
      b.placeWall = civic;
    else if (!b.cityLandmark && !b.commandHq && b.y >= 118 && b.floors < 12) {
      b.placeWall = masonry;
      b.wallColor = [0x9a4937, 0x8a4738, 0xb4603e][b.id % 3];
    }
  }
}

function capitol(t: Town) {
  for (const x of [120.6, 127.4]) {
    for (let y = 118; y < 188; y += 5.2) sidewalkProp(t, 'mature-tree', x, y);
  }
  for (let x = 132; x < 198; x += 6.3) sidewalkProp(t, 'oak', x, 167.7);
  for (let y = 145; y < 169; y += 5) sidewalkProp(t, 'oak', 63, y);
  pave(t, 91, 112, 84, 76);
  pave(t, 71, 139, 103, 26);
  pave(t, 130, 149, 67, 16);
  pave(t, 49, 170, 18, 18);
  courts(
    t,
    [
      [101, 115, 20, 20],
      [127, 115, 20, 20],
      [127, 141, 20, 20],
      [153, 141, 20, 20],
      [127, 167, 20, 20],
    ],
    (g) => {
      // The Capitol grounds and the university share an axis but the mall is
      // interrupted by 11th Street and MLK. Both approaches remain drivable.
      for (const y of [72, 101.5]) {
        drawGroundPoly(g, 122.36, y, 3.28, 9, 0xcab596);
        for (let i = 0; i < 9; i++) drawGroundPoly(g, 122.48, y + i, 3.04, 0.925, 0xe9d9c4);
        for (const sign of [-1, 1]) drawOrientedGround(g, 124 + sign * 4.5, y + 5, sign * 0.33, 9.1, 0.87, 0xdac7aa);
      }
      for (const x of [26, 49, 74, 101, 127]) {
        const w = x === 49 ? 19 : x === 26 ? 13 : 20;
        drawGroundPoly(g, x+26, 192.85, w, 1.1, 0xdfc597);
        drawGroundPoly(g, x+26, 222.15, w, 1.1, 0xdfc597);
      }
      for (const y of [195, 220.4]) {
        for (const x of [121, 126.3]) drawIsoBox(g, x, y, 0.7, 2.5, -0.08, 0.63, 0xdec5a4, 0x98795b, 0xbd9d7c);
      }
    },
  );
  for (const b of t.buildings) {
    if (b.archetypeId.startsWith('atx-')) b.placeWall = austinWall;
    else if (b.archetypeId === 'deco-power-plant') b.placeWall = deco;
    else if (b.archetypeId === 'sunset-granite-capitol' || b.archetypeId === 'university-main-tower' || b.archetypeId === 'folded-crown-tower')
      b.placeWall = civic;
    else if (!b.cityLandmark && !b.commandHq && b.floors < 9 && b.y > 86 && b.y < 195 && b.x < 177) {
      b.placeWall = masonry;
      b.wallColor = b.id % 3 ? 0xe9c999 : 0x99513b;
    }
  }
}
