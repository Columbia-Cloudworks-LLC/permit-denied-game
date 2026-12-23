import { DetailPen } from '../../render/facadeDetails';
import { drawIsoBox } from '../../render/drawIso';
import type { Prop } from '../../structure/types';
import type { Town } from '../town';
import { sidewalkProp } from './sidewalkProp';

type Paint = NonNullable<Prop['drawSiteProp']>;
const placard: Paint = (g, p) => {
  const x = p.x + p.w / 2,
    y = p.y + p.d / 2;
  if (p.broken) return drawIsoBox(g, x - 0.22, y - 0.15, 0.44, 0.3, p.elev, 0.08, 0xc1b9ab, 0x666772, 0x827f81);
  const pen = new DetailPen(
    g,
    (u, v, out = 0) => ({
      x: x + u - 0.72 + v * p.pose.leanX * 0.12,
      y: y + out + v * p.pose.leanY * 0.12,
      z: p.elev + v,
    }),
    1,
    1.44,
  );
  if (p.laFixture === 'shade') {
    pen.box(0.64, 0, 0, 0.16, 0.16, 3.6, 0x0ccebd);
    pen.box(0.23, 0.15, 1.6, 0.98, 0.12, 1.95, 0x15b7b8);
    pen.box(0.23, 0.15, 3.49, 0.98, 1.07, 0.12, 0x83f5de);
    for (let i = 0; i < 4; i++)
      for (let j = 0; j < 6; j++) pen.rect(0.34 + i * 0.22, 1.8 + j * 0.27, 0.1, 0.13, 0x144959, 0.29);
    pen.rect(0.24, 0.8, 0.96, 0.67, 0x1f4349);
    pen.label('BUS', 0.94, 0.4, 0xffffeb, 0.18);
    return;
  }
  pen.box(0.66, 0, 0, 0.12, 0.13, 4.55, 0x767c7e);
  for (const [i, text] of ['GOOD LUCK', 'TOW', '15 MIN', 'EXCEPT', '7 TO 9', 'NO PARK'].entries()) {
    const z = 1 + 0.59 * i;
    pen.rect(0, z, pen.w, 0.55, i === 2 ? 0x19825b : 0xc02c35, 0.15);
    pen.rect(0.04, z + 0.04, pen.w - 0.08, 0.47, 0xfff6da, 0.17);
    pen.label(text, z + 0.14, 0.3, 0x752634, 0.19, 1);
  }
};

const lawyers = [
  ['HURT', 'CALL BURT'],
  ['ACCIDENT', 'KING'],
  ['INJURED BY', 'A BILLBOARD'],
  ['1 800', 'SUE THEM'],
  ['WE FIGHT', 'YOU CASH'],
  ['CALL NOW', 'PAY LATER'],
];
export const bulldozerAd = billboard('HIT BY A', 'BULLDOZER', 0xdf3523);

function billboard(top: string, bottom: string, color: number): Paint {
  return (g, p) => {
    const x = p.x + p.w / 2,
      y = p.y + p.d / 2;
    if (p.broken) return drawIsoBox(g, x - 1, y - 0.14, 2, 0.28, p.elev, 0.09, color, 0x484748, 0xa9a496);
    const pen = new DetailPen(
      g,
      (u, v, out = 0) => ({
        x: x - 2.8 + u + p.pose.leanX * v * 0.11,
        y: y + out + p.pose.leanY * v * 0.11,
        z: p.elev + v,
      }),
      1,
      5.6,
    );
    for (const u of [1.72, 3.72]) pen.box(u, -0.17, 0, 0.16, 0.2, 3.5, 0x9aa1a4);
    pen.box(0, -0.1, 1.88, 5.6, 0.24, 2.24, 0xf3d299);
    pen.rect(0.06, 1.95, 5.48, 2.1, color, 0.16);
    pen.rect(0.06, 1.95, 5.48, 1, 0x231f34, 0.17);
    pen.label(top, 3.06, 0.89, 0xfff7d3, 0.2, 1);
    pen.label(bottom, 2.1, 0.74, 0xffcb44, 0.2, 1);
  };
}

// Keep each hunt on a single curb per boulevard, even on a re-rolled block.
// Reserve the fixtures before palms and parked cars claim the free frontage.
export function losAngelesSigns(town: Town) {
  function curb(x: number, y: number, asset: string, paint: Paint, kind?: Prop['laFixture']) {
    for (const side of [1, -1])
      for (let dx = 0; dx <= 18; dx++) {
        const at = x + Math.ceil(dx / 2) * (dx % 2 ? -1 : 1);
        if ([16, 44, 77, 106, 136].some((road) => Math.abs(at - road) < 4.5)) continue;
        const offset = y === 198 ? 4.7 : y === 140 ? 3.65 : 3.1;
        const p = sidewalkProp(town, asset, at, y + offset * side);
        if (!p) continue;
        p.laFixture = kind;
        p.drawSiteProp = paint;
        return p;
      }
  }
  for (const x of [26, 54, 68, 90, 120]) curb(x, 115, 'stop-sign', placard, 'parking');
  for (const x of [32, 62, 88, 118]) curb(x, 140, 'stop-sign', placard, 'shade');
  const stop = town.props.find((p) => p.laFixture === 'shade');
  if (stop) {
    for (const dx of [2.5, -2.5, 4, -4, 5, -5]) {
      if (sidewalkProp(town, 'mature-tree', stop.x + dx, stop.y + 0.6)) break;
    }
  }
  const boards = [
    [36, 115],
    [99, 115],
    [51, 140],
    [128, 140],
    [88, 198],
    [121, 198],
  ];
  for (const [i, [x, y]] of boards.entries()) {
    const [top, bottom] = lawyers[i];
    curb(x, y, 'billboard', billboard(top, bottom, [0xad2541, 0x234a88, 0x883145][i % 3]), 'lawyer');
  }
  // Construction perimeter with openings for a straight run through all three cores.
  for (const x of [83, 85, 87, 95, 97, 99, 112, 114, 116]) {
    sidewalkProp(town, 'chain-fence', x, 185.8);
    sidewalkProp(town, 'traffic-barrel', x, 173.6);
  }
  for (const x of [158, 174]) {
    const lamp = sidewalkProp(town, 'light', x, 171.1);
    if (lamp) lamp.dark = true;
  }
  curb(146, 168, 'billboard', billboard('LIGHT REPAIR', '180 DAYS', 0x424752));
  curb(145, 198, 'billboard', billboard('DOWNTOWN', '4 MI 47 MIN', 0x166554));
  curb(99, 198, 'billboard', billboard('THE 405', 'ONE MORE LANE', 0x166554));
  curb(148, 140, 'billboard', billboard('NOW REVIEWING', 'PERMITS 2019', 0x284f67));
  curb(23, 140, 'billboard', billboard('SMOOTHIES 22', 'ONE BERRY 19', 0x397b54));
  curb(127, 168, 'billboard', billboard('LUXURY APTS', 'PARKING EXTRA', 0x923652));
}
