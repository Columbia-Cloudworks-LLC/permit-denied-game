import type { Graphics } from "pixi.js";
import { ISO_H, ISO_W } from "../game/constants";
import type { Prop } from "../structure/types";
import { worldToScreen } from "../world/iso";
import { privacyFinishes, type ResidentialId } from "../world/residentialAssets";
import type { SeasonId } from "../world/season";
import { drawOrientedIsoBox, drawWorldPoly, mixHex } from "./drawIso";
import { foundation, barrel, bench, condenser, trestle } from "./gardenDraw";
import { DetailPen } from "./facadeDetails";
import { daylight, illuminate, roofSlopeLight, sideLight } from "./lighting";
import { PAL, shade } from "./palette";

const ivory = 0xf9f0d7, iron = 0x343b43, zinc = 0xa0adb3, cedar = 0xc99863, soil = 0x553528;
const coral = 0xe34c36, yellow = 0xffc840, aqua = 0x26a9ad, lake = 0x38bfd8;
const sides = [-1, 1];
type Point = [number, number, number];

/** A shared local frame for solid boxes, fabric, bent wire and round sections.
 * Only the visible half of a cylinder needs a wall. These paths are cached by
 * the normal prop pass until the model moves, takes damage or changes season. */
function yardPen(g: Graphics, p: Prop, season: SeasonId) {
  const theta = p.heading + p.pose.roll, c = Math.cos(theta), s = Math.sin(theta);
  const cx = p.x + p.w / 2, cy = p.y + p.d / 2;
  const lean = p.pose.lean * .26, squash = 1 - p.pose.crush * .55;
  const v = p.variant, winter = season === "winter";
  const color = (p.worn ? [0xbc7161, 0x70a19c, 0xdeb472] : [coral, aqua, yellow])[v % 3];
  const nx = c + s > 0 ? 1 : -1, ny = c - s > 0 ? 1 : -1;
  function world(x: number, y: number, z: number) {
    return { x: cx + c * x - s * y + lean * z * p.pose.leanX,
      y: cy + s * x + c * y + lean * z * p.pose.leanY, z: p.elev + z * squash };
  }
  function screen(x: number, y: number, z: number) {
    const a = world(x, y, z);
    return worldToScreen(a.x, a.y, a.z);
  }
  const cap = (paint: number) => winter ? PAL.roofSnow : paint;
  function box(paint: number, x: number, y: number, z: number, w: number, d: number, h: number, snow = false) {
    const a = world(x, y, z);
    drawOrientedIsoBox(g, a.x, a.y, theta, w, d, a.z, h * squash,
      snow ? cap(paint) : paint, shade(paint, .59), shade(paint, .88));
  }
  function line(paint: number, thickness: number, ...path: Point[]) {
    path.forEach((xyz, i) => {
      const a = screen(...xyz);
      if (i) g.lineTo(a.x, a.y);
      else g.moveTo(a.x, a.y);
    });
    g.stroke({ color: illuminate(paint, .24), width: thickness, join: "round", cap: "round" });
  }
  function face(paint: number, path: Point[], alpha = 1, roof = false) {
    const verts = path.map(xyz => world(...xyz));
    drawWorldPoly(g, verts, illuminate(paint, roof ? roofSlopeLight(verts) : .38), alpha);
  }
  function disc(paint: number, x: number, y: number, z: number, radius: number, stroke = 0) {
    const a = screen(x, y, z);
    const color = illuminate(paint, .58);
    g.ellipse(a.x, a.y, ISO_W * Math.SQRT2 * radius, ISO_H * Math.SQRT2 * radius);
    if (stroke) g.stroke({ color, width: stroke });
    else g.fill(color);
  }
  function drum(paint: number, x: number, y: number, z: number, r: number, height: number) {
    const a = world(x, y, z), top = a.z + height * squash;
    const n = r > 1 ? 14 : 6;
    const arc = (i: number) => {
      const az = Math.PI * (i / n - .25);
      return { x: a.x + r * Math.cos(az), y: a.y + r * Math.sin(az), z: a.z };
    };
    let prev = arc(0);
    for (let i = 1; i <= n; i++) {
      const b = arc(i), az = Math.PI * ((i - .5) / n - .25);
      const light = sideLight(Math.cos(az), Math.sin(az));
      drawWorldPoly(g, [prev, b, { ...b, z: top }, { ...prev, z: top }], illuminate(shade(paint, .79), light));
      prev = b;
    }
    disc(paint, x, y, z + height, r);
  }
  function legs(paint: number, w: number, d: number, h: number, size = .054) {
    for (const x of sides) for (const y of sides) box(paint, x * w, y * d, 0, size, size, h);
  }
  return { g, p, winter, season, color, v, nx, ny, world, box, line, disc, drum, face, legs, cap };
}

export type Pen = ReturnType<typeof yardPen>;

/** A deep rim, reflected sky, short caustic ripples and one striped ring. */
function pool({ p, v, nx, ny, winter, drum, disc, box, line }: Pen) {
  const shell = [0x76aac4, 0x5095b6, 0x7daaaf, 0x4586af][v];
  drum(shell, 0, 0, 0, 1.48, .93);
  for (let i = 0; i < 16; i++) {
    const x = 1.48 * Math.cos(i * Math.PI / 8), y = 1.48 * Math.sin(i * Math.PI / 8);
    if (x * nx + y * ny > 0) box(0xe6edde, x, y, 0, .065, .065, .95);
  }
  drum(0xe6edde, 0, 0, .93, 1.52, .09);
  disc(0x285580, 0, 0, 1.02, 1.4);
  if (winter) {
    disc(0x557d92, 0, 0, 1.03, 1.34);
    disc(PAL.roofSnow, -.04, -.04, 1.04, 1.22);
    return;
  }
  const water = mixHex(lake, daylight().highlight, .19 * daylight().warmth);
  disc(water, nx * .03, ny * .03, 1.02, 1.31);
  for (let i = 0; i < 9; i++) {
    const x = .91 * Math.sin(i * 8), y = .84 * Math.cos(i * 4);
    line(i % 2 ? 0x8be3ed : 0x58d5e5, .9, [x - .11, y + .09, 1.03], [x, y, 1.03], [x + .11, y - .03, 1.03]);
  }
  const x = -.44 * nx, y = .17 * ny;
  disc(0x278ba9, x, y, 1.04, .34);
  drum(0xff743c, x, y, 1.05, .31, .13);
  for (const i of sides) {
    box(ivory, x + .23 * i, y, 1.18, .155, .103, .01);
    box(ivory, x, y + .23 * i, 1.18, .103, .155, .01);
  }
  disc(0x287899, x, y, 1.19, .16);
  disc(water, x, y, 1.19, .116);
  if (v === 3) for (let i = 0; i < 12; i++) {
    const a = i * Math.PI / 6;
    const dx = Math.cos(a) * 1.033, dy = Math.sin(a) * 1.033;
    drum(yellow, dx, dy, 1.04, .146, .12);
    drum(yellow, dx + nx * .08, dy, 1.16, .096, .128);
    box(0xff6931, dx + nx * .18, dy, 1.184, .088, .098, .052);
    box(iron, dx + nx * .108, dy + ny * .098, 1.232, .043, .031, .044);
  }
  if (p.hp < p.maxHp) line(0x21637a, 2, [1.45 * nx, .25 * ny, .94], [1.52 * nx, 0, .51], [1.5 * nx, .09 * ny, .2]);
  for (const a of [-.2, .2]) line(zinc, 1.9, [a, 1.72 * ny, 0], [a, 1.58 * ny, 1.32],
    [a, 1.31 * ny, 1.32], [a, 1.26 * ny, 1.01]);
  for (const z of [.22, .5, .78]) box(ivory, 0, (1.72 - .11 * z) * ny, z, .45, .105, .038);
}

function trampoline({ line, drum, disc, cap, winter }: Pen) {
  for (let i = 0; i < 6; i++) {
    const a = i * Math.PI / 3;
    const leg = (offset: number, z: number): Point => [1.15 * Math.cos(a + offset), 1.15 * Math.sin(a + offset), z];
    line(iron, 2.35, leg(-.3, .62), leg(-.21, .025), leg(.21, .025), leg(.3, .62));
    line(zinc, 1, leg(-.3, .64), leg(-.21, .05), leg(.21, .05), leg(.3, .64));
  }
  drum(aqua, 0, 0, .6, 1.31, .13);
  disc(cap(0x242b39), 0, 0, .73, 1.12);
  disc(winter ? 0xc6d5dd : 0x7b91a2, 0, 0, .73, .96, .92);
  for (let i = 0; i < 12; i++) {
    const x = Math.cos(i * Math.PI / 6), y = Math.sin(i * Math.PI / 6);
    line(0x106169, .95, [1.12 * x, 1.12 * y, .74], [1.3 * x, 1.3 * y, .74]);
  }
}

function patio({ color, box, drum, disc, face, winter }: Pen) {
  drum(iron, 0, 0, 0, .28, .07);
  box(iron, 0, 0, 0, .085, .085, 1.89);
  drum(cedar, 0, 0, .56, .5, .09);
  disc(ivory, 0, 0, .65, .435, 1);
  box(0xd2effa, .27, .08, .66, .11, .09, .13);
  const fabric = (angle: number): Point => {
    const r = winter ? .15 : .775;
    return [Math.cos(angle) * r, Math.sin(angle) * r, winter ? .86 : 1.59];
  };
  for (let i = 0; i < 10; i++) {
    const a = fabric(i * Math.PI / 5), b = fabric((i + 1) * Math.PI / 5);
    const paint = i % 2 ? ivory : color;
    face(shade(paint, .68), [a, b, [(a[0] + b[0]) / 2, (a[1] + b[1]) / 2, a[2] - .105]]);
    face(paint, [a, b, [0, 0, 1.94]], 1, true);
  }
  disc(ivory, 0, 0, 1.94, .05);
}

function hoop({ box, line, disc, ny }: Pen) {
  box(iron, 0, -.21, 0, .6, .3, .13);
  box(iron, 0, -.22, 0, .1, .1, 2.14);
  box(iron, 0, -.12, 2.06, .075, .29, .07);
  const basket = () => {
    for (const x of [-.15, 0, .15]) line(ivory, .79, [x, .24, 1.96], [x * .61, .24, 1.68]);
    disc(ivory, 0, .24, 1.68, .097, .8);
    disc(0xff5422, 0, .20, 1.96, .16, 1.72);
  };
  if (ny < 0) basket();
  box(iron, 0, 0, 1.82, 1.1, .06, .68);
  box(ivory, 0, .035 * ny, 1.87, 1, .025, .58);
  line(coral, 1.28, [-.2, .06 * ny, 1.99], [-.2, .06 * ny, 2.25], [.2, .06 * ny, 2.25], [.2, .06 * ny, 1.99]);
  if (ny > 0) basket();
}

function goal({ winter, line }: Pen) {
  const post = winter ? 0xe43b2d : ivory;
  for (let i = 0; i <= 8; i++) {
    const x = -.74 + i * .185;
    line(zinc, .69, [x, .3, .96], [x, -.18, .72], [x, -.31, .04]);
  }
  for (const [y, z] of [[-.09, .75], [-.22, .55], [-.26, .3]]) line(zinc, .65, [-.74, y, z], [.74, y, z]);
  for (const x of [-.74, .74]) line(post, 1.7, [x, .3, .04], [x, -.31, .04], [x, -.18, .72], [x, .3, .96]);
  line(post, 2.2, [-.74, .3, 0], [-.74, .3, .96], [.74, .3, .96], [.74, .3, 0]);
}

/** Upright rims project to slanted ellipses, unlike a tire stack on the ground. */
function bicycle({ color, box, line, cap, ny }: Pen) {
  for (const x of [-.32, .32]) {
    const ring: Point[] = Array.from({ length: 17 }, (_, i) => {
      const a = Math.PI * i / 8;
      return [x + .2 * Math.cos(a), 0, .222 + .2 * Math.sin(a)];
    });
    for (let i = 0; i < 8; i += 2) line(zinc, .49, ring[i], ring[i + 8]);
    line(0x272728, 1.95, ...ring);
    line(zinc, .64, ...ring);
  }
  const rear: Point = [-.32, 0, .222], seat: Point = [-.118, 0, .499];
  const head: Point = [.203, 0, .528], crank: Point = [-.027, 0, .19];
  line(color, 1.54, rear, seat, head, crank, seat);
  line(iron, 1.13, rear, crank, [.074, .052 * ny, 0]);
  line(color, 1.62, [.32, 0, .222], head, [.18, 0, .641]);
  line(zinc, 1.32, [.143, -.171, .652], [.18, 0, .641], [.143, .171, .652]);
  line(iron, 1.12, seat, [-.139, 0, .57]);
  box(cap(iron), -.139, 0, .565, .164, .092, .045);
  for (const i of sides) box(iron, .143, .15 * i, .628, .058, .078, .054);
  box(iron, -.026, .048 * ny, .145, .085, .063, .085);
}

/** The little houses share a gable frame. Doors only appear on the actual
 * front. The potting house shows rows of starts through a translucent shell. */
function outbuilding({ p, v, color, nx, ny, winter, box, line, face, cap }: Pen) {
  const glass = p.assetId === "greenhouse", toy = p.assetId === "playhouse";
  const w = toy ? .75 : glass ? 1.15 : 1.175, d = toy ? .625 : glass ? .8 : .9;
  const eave = toy ? 1.04 : 1.55, peak = toy ? 1.45 : glass ? 1.98 : 2.05;
  const paint = glass ? 0x86c2c6 : toy ? [0xf5c55c, 0x74bab5, 0xe87c5b][v] : [0xad5641, 0x729686, 0x7897a4][v];
  const roof = glass ? 0xb7f1ef : toy ? color : p.worn ? 0x6c6b61 : 0x465662;
  const trim = glass ? zinc : p.worn ? 0xc8b492 : ivory;
  const front = (d - .08) * ny, end = (w - .09) * nx;
  box(soil, 0, 0, 0, 2 * w - .15, 2 * d - .12, .12);
  if (glass) {
    for (const y of [-.42, .09, .43]) {
      box(cedar, 0, y, .12, 1.99, .25, .2);
      for (let i = -2; i <= 2; i++) box(i % 2 ? 0x89c455 : 0x4a9355, i * .38, y, .32, .25, .25, i ? .49 : .67);
    }
    for (const i of sides) {
      face(paint, [[-end, i * front, .12], [end, i * front, .12], [end, i * front, eave], [-end, i * front, eave]], .26);
      face(paint, [[i * end, -front, .12], [i * end, front, .12], [i * end, front, eave], [i * end, -front, eave]], .26);
    }
    for (const x of [-end, -end / 2, 0, end / 2, end]) box(trim, x, front, .12, .047, .04, eave - .12);
    for (const y of [-front, 0, front]) box(trim, end, y, .12, .04, .047, eave - .12);
  } else {
    box(paint, 0, 0, .12, w * 2 - .18, d * 2 - .16, eave - .12);
    for (let z = .25; z < eave; z += .19) line(shade(paint, .54), .73, [-end, front, z], [end, front, z], [end, -front, z]);
    if (!toy && p.worn) for (const i of [-.79, .61, .91]) {
      const z = .3 + Math.abs(i) * .74;
      line(0x785335, .95, [i, front, z], [i + .077, front, z + .06], [i + .131, front, z - .12]);
    }
    if (ny > 0) {
      box(trim, 0, front + .02, .12, w, .055, eave * .8);
      box(toy ? iron : shade(paint, .68), 0, front + .055, .12, w - .126, .045, eave * .75);
      if (!toy) for (const i of sides) {
        line(ivory, 1.28, [i * .492, front + .08, .18], [0, front + .08, 1.22], [0, front + .08, .18]);
        box(iron, i * .09, front + .08, .64, .059, .045, .12);
      }
    }
    box(trim, end, 0, eave * .44, .075, d, eave * .4);
    box(0x394f5a, end * 1.04, 0, eave * .48, .062, d * .87, eave * .32);
    box(trim, end * 1.07, 0, eave * .46, .04, .05, eave * .36);
    for (const x of sides) box(trim, end * x, front, .12, .072, .072, eave - .12);
  }
  if(!glass && ny>0){
    if(toy){
      box(trim,0,front+.06,eave*.45,w,.082,.064);
      box(0x91b8bc,0,front+.08,eave*.56,w*.76,.038,eave*.27);
      box(trim,0,front+.1,eave*.53,.052,.044,eave*.32);
      box(cedar,0,front+.13,.015,w+.04,.23,.09);
    }
    for (const i of sides)box(iron,i*(w*.5-.13),front+.087,eave*.42,.07,.075,.14);
  }
  face(paint, [[-end, front, eave], [end, front, eave], [0, front, peak]], glass ? .46 : 1);
  if(!glass){
    box(trim,0,front,eave+.025,.43,.06,.185);
    for(const h of [.05,.12])box(iron,0,front+ny*.044,eave+h,.32,.03,.03);
  }
  for (const side of [-nx, nx]) {
    const x = side * w;
    face(cap(roof), [[x, -d, eave], [x, d, eave], [0, d, peak], [0, -d, peak]], glass && !winter ? .57 : 1, true);
    for (const y of [-.58, 0, .58]) line(glass ? trim : shade(cap(roof), .79), 1, [x, d * y, eave], [0, d * y, peak]);
  }
  line(trim, 1.6, [-w, d * ny, eave], [0, d * ny, peak], [w, d * ny, eave]);
  line(trim, 1.25, [end, front, eave], [end, -front, eave]);
}

function pergola({ color, box, nx, ny, line }: Pen) {
  for (let i = 0; i < 10; i++) box(cedar, (i - 4.5) * .273, 0, 0, .26, 2.08, .1);
  for (const i of sides) box(cedar, -1.24 * nx, .96 * i, .1, .12, .12, 1.92);
  for (const i of sides) {
    box(0x82573a, 0, .65 * i, .1, 1.74, .49, .27);
    box(color, 0, .65 * i, .37, 1.74, .49, .14, true);
    box(ivory, 0, .856 * i, .5, 1.74, .09, .35, true);
  }
  box(iron, 0, 0, .1, .51, .31, .39);
  box(cedar, 0, 0, .49, 1.21, .58, .11, true);
  for (const i of sides) {
    box(cedar, 1.24 * nx, .96 * i, .1, .12, .12, 1.92);
    box(0xa57144, 0, .96 * i, 1.94, 2.85, .14, .16, true);
  }
  for (let i = -3; i <= 3; i++) box(cedar, i * .437, 0, 2.1, .153, 2.25, .15, true);
  line(iron, 1, [-1.24, ny, 1.94], [0, ny, 1.65], [1.24, ny, 1.94]);
  for (let i = -3; i <= 3; i++) box(ivory, i * .31, ny, 1.56 + .075 * Math.abs(i), .079, .079, .09);
}

function boundary({ g, p, v, ny, box, face, line, cap, world }: Pen) {
  const w = Math.max(p.w, p.d), id = p.assetId;
  const tint = (base: number, i = 0) => shade(base, .92 + (v + i) % 3 * .042);
  if (id === "stone-wall") {
    box(0x635f56, 0, 0, 0, w, .235, .7);
    for (let j = 0; j < 3; j++) {
      const n = Math.round(w * 1.9) + j % 2;
      for (let i = 0; i < n; i++) {
        const x = w * ((i + .5) / n - .5), z = j * .235 + .01;
        face(tint([0x999488, 0x817e74, 0x9a8776][(i + j) % 3], i), [
          [x - .48 * w / n, ny * .125, z], [x + .48 * w / n, ny * .125, z],
          [x + .45 * w / n, ny * .125, z + .21], [x - .45 * w / n, ny * .125, z + .21],
        ]);
      }
    }
    box(0xb3ada0, 0, 0, .7, w, .28, .1, true);
    return;
  }
  const rail = id === "rail-fence", picket = id === "picket-fence", worn = id === "weathered-fence";
  const wire = id === "chain-fence";
  const h = wire ? 1.27 : rail ? 1.03 : picket ? .94 : worn ? 1.3 : 1.43;
  const paint = wire ? tint(v === 2 ? 0x607e72 : zinc) : rail ? tint(0xb88654) :
    picket ? tint(ivory) : worn ? tint(0x9d8b71) : privacyFinishes[v];
  const beam = shade(paint, .76), top = h - .1;
  const section = Math.abs(Math.floor(7 * p.x + 17 * p.y));
  if (wire) {
    // One stroke per panel. Use broad, subdued diamonds rather than a fine grid.
    const n = Math.ceil(w / .31);
    for (const sign of sides) for (let row = 0; row < 2; row++) {
      for (let i = 0; i <= n; i++) {
        const a = world(w * (i / n - .5), 0, .12 + (row + .5 + sign * (i % 2 - .5)) * .51);
        const q = worldToScreen(a.x, a.y, a.z);
        if (i) g.lineTo(q.x, q.y);
        else g.moveTo(q.x, q.y);
      }
    }
    g.stroke({ color: illuminate(beam, .26), width: .72, alpha: .59 });
    line(beam, 1, [-w / 2, 0, .12], [w / 2, 0, .12]);
    box(paint, 0, 0, 1.13, w, .057, .057, true);
  } else if (!rail && !picket && !worn) {
    box(paint, 0, 0, .06, w, .093, top - .06);
    const n = Math.round(w / .21);
    for (let i = 1; i < n; i++) {
      const x = w * (i / n - .5);
      if (v !== 3 && (i + section) % 9 === 1) {
        const a = x + w / n;
        face(v === 2 ? 0xc68c5d : 0xefbc8b,
          [[x, 0, .07], [a, 0, .07], [a, 0, top], [x, 0, top]], .51);
      }
      line(shade(beam, .74), .72, [x, ny * .05, .07], [x, ny * .05, top]);
    }
    box(paint, 0, 0, top, w, .136, .05, true);
  } else {
    for (const z of [.22, .69]) box(rail ? paint : beam, 0, 0, z * h, w, .083, .093, true);
    if (!rail) {
      const n = Math.round(w / .237), b = w / n * (worn ? .46 : .32);
      for (let i = 0; i < n; i++) {
        if (worn && (i * 5 + section) % 11 === 3) continue;
        const x = w * ((i + .5) / n - .5), y = ny * .061;
        const z = worn ? top - ((i * 7 + v) % 5) * .055 : top - .1;
        const a = worn ? ((i * 3 + v) % 4 - 2) * .018 : 0;
        face(worn ? (i + section) % 16 === 0 ? cedar : tint(0x998876, i) : paint, [[x - b, y, .04], [x + b, y, .04], [x + b + a, y, z],
          [x + a, y, z + (worn ? .025 : .105)], [x - b + a, y, z]]);
      }
    }
  }
  for (const i of sides) {
    const x = (w / 2 - .04) * i;
    box(paint, x, 0, 0, .083, .16, h - .05);
    box(cap(shade(paint, 1.09)), x, 0, h - .05, .091, .18, .05);
  }
  if(picket || worn || id==="privacy-fence"){
    for(const i of sides){
      const x=i*(w/2-.06);
      box(cap(shade(paint,1.17)),x,0,h,.125,.18,.054);
      box(cap(shade(paint,.92)),x,0,h+.054,.076,.112,.043);
      box(beam,x,ny*.086,.09,.09,.028,.16);
    }
  }
  if (p.gate) {
    const end = p.gate * (w / 2 - .1), y = ny * .08;
    const brace = wire ? zinc : shade(beam, .82);
    line(brace, wire ? 1.8 : 3, [-end, y, .2], [end, y, h - .24]);
    for (const z of [.2, h - .24]) {
      if (!wire) box(beam, 0, y, z - .043, w - .18, .041, .086, true);
      box(iron, -end + .087 * p.gate, y * 1.3, z - .036, .28, .038, .072);
    }
    box(iron, end, y * 1.3, h * .54, .18, .065, .086);
    line(iron, 1.65, [end, y * 1.6, h * .56], [end - p.gate * .07, y * 1.6, h * .7]);
  }
}

function planting({ p, season, v, box, disc, drum, winter }: Pen) {
  const garden = p.assetId === "raised-bed", pot = p.assetId === "planter";
  const len = garden ? 1.75 : 1.45, depth = garden ? .87 : .46, z = garden || pot ? .26 : .09;
  if (pot) {
    drum(0xca6742, 0, 0, 0, .193, .215);
    drum(0xe58d57, 0, 0, .21, .23, .05);
    disc(winter ? PAL.roofSnow : soil, 0, 0, z, .182);
  } else {
    box(garden ? cedar : 0xb49c7c, 0, 0, 0, len, depth, z);
    box(soil, 0, 0, z, len - .124, depth - .105, .017, true);
  }
  if (winter) return;
  const spring = season === "spring", fall = season === "autumn";
  const bloom = spring ? [0xff93af, ivory, 0xdaa3f5][v] : fall ? 0xef902f : [0xff6c66, yellow, 0xbd96ff][v];
  const count = pot ? 2 : garden ? 5 : 7;
  for (const y of garden ? [-.18, .18] : [0]) for (let i = 0; i < count; i++) {
    const x = (i - (count - 1) / 2) * (garden ? .323 : pot ? .16 : .197);
    const a = y + (i % 2 ? .044 : -.036);
    if (garden && fall && i % 3 === 0) continue;
    const h = (spring ? .083 : .147) + (i + v) % 3 * .04;
    box(i % 2 ? 0x4a8739 : 0x80a145, x, a, z, garden ? .236 : .147, garden ? .264 : .18, h);
    if (garden && spring) continue;
    box(garden ? [coral, 0x92c051, 0xcf8426][v] : i % 3 === 1 ? ivory : bloom, x + .016, a, z + h, .116, .101, .078);
  }
}

const notices = [
  ["ALL", "NECESSARY", "PERMITS", "OBTAINED"], ["PERMIT", "PENDING", "SINCE 1998"], ["HISTORIC", "LAWN"],
  ["FUTURE", "SITE OF", "A SHED"], ["STOP", "WORK"], ["SOLD"], ["PLEASE", "DO NOT", "DEMOLISH"], ["TEMPORARY", "STRUCTURE"],
  ["SHED HAS", "RETAINED", "COUNSEL"], ["YARD", "SALE"],
];

function sign({ g, v, world, ny, box }: Pen) {
  const rows = notices[v], ink = v === 4 || v === 5 ? 0x9f2e1c : 0x173d3e;
  box(cedar, 0, 0, 0, .114, .13, .37);
  box(ink, 0, 0, .36, 1.4, .075, 1.11, true);
  // Read the nearer face left-to-right on either street axis.
  const signPoint = (u: number, z: number) => world((u - .7) * ny, .041 * ny, z);
  new DetailPen(g, signPoint, 1, 1.4).rect(.041, .4, 1.318, 1.03, illuminate(ivory, .39));
  // Account for vertical foreshortening on these very small placards.
  const step = Math.min(.44, .98 / rows.length);
  rows.forEach((text, i) => {
    const h = Math.min(.82 * step, .21 / text.length * 8);
    const base = .915 + (rows.length / 2 - i - .5) * step - h / 2;
    const pen = new DetailPen(g, (u, z) => signPoint(u, base + z * 1.32), 1, 1.4);
    pen.label(text, 0, h / 1.32, ink, 0, 1);
  });
}

/** A flat transom and outboard distinguish the trailer from the two pointed
 * ends and small cockpit of a kayak. Front end of the trailer is the hitch. */
function watercraft({ p, ny, v, color, box, line, face, cap, winter }: Pen) {
  const boat = p.assetId === "boat-trailer";
  if (boat) {
    box(zinc, .1, 0, .23, 3.5, .095, .104);
    box(iron, 1.79, 0, .23, .15, .16, .12);
    for (const y of sides) {
      box(zinc, -.39, y * .38, .29, 2.32, .08, .13);
      box(iron, -.51, y * .61, 0, .58, .211, .52);
      box(zinc, -.51, y * .71, .11, .27, .033, .27);
      line(zinc, 2.2, [.58, y * .45, .29], [1.53, 0, .29]);
    }
    box(iron, -1.68, 0, .09, .12, .15, .92);
  } else {
    for (const x of sides) {
      box(cedar, x * .72, 0, 0, .082, .105, 1.12);
      for (const z of [.2, .78]) box(cedar, x * .72, 0, z, .082, .94, .08);
    }
  }
  for (const layer of boat ? [0] : [0, 1]) {
    const z = boat ? .403 : .28 + .58 * layer, h = boat ? .58 : .26;
    const paint = layer ? [yellow, coral, aqua][v] : color;
    const rim: Point[] = boat ?
      [[-1.58, -.52, 1], [.48, -.61, 1], [1.08, -.36, 1.07], [1.39, 0, 1.14], [1.08, .36, 1.07], [.48, .61, 1], [-1.58, .52, 1]] :
      [[-1.31, 0, z + .32], [-.61, -.31, z + h], [.61, -.31, z + h], [1.31, 0, z + .32], [.61, .31, z + h], [-.61, .31, z + h]];
    const hull: Point[] = rim.map(([x, y]) => [x * .78, y * .68, z]);
    rim.forEach((a, i) => {
      const j = (i + 1) % rim.length;
      face(shade(paint, .78), [a, rim[j], hull[j], hull[i]]);
    });
    face(boat ? cap(0x56696d) : cap(paint), rim);
    line(boat ? ivory : iron, boat ? 1.85 : .88, ...rim, rim[0]);
    if (winter) continue;
    if (boat) {
      for (const x of [-1.02, -.2, .63]) box(zinc, x, 0, 1, .234, 1.06, .066);
      box(iron, -1.677, 0, .86, .307, .35, .32);
      line(ivory, 1.14, [-1.83, ny * .18, 1.02], [-1.53, ny * .18, 1.02]);
    } else {
      box(iron, 0, 0, z + h, .56, .36, .036);
      box(soil, -.2, 0, z + h, .08, .34, .111);
      for (const i of sides) line(iron, 1, [i * .65, .18, z + h], [i * .92, -.12, z + h]);
    }
  }
}

type ModelId = ResidentialId | "doghouse" | "swing-set" | "clothesline" | "woodpile";

const models: Record<ModelId, (pen: Pen) => void> = {
  "swing-set": ({ box, line, color, cap }) => {
    for (const x of [-.69, .69]) {
      line(iron, 2.9, [x, -.29, 0], [x, 0, 1.46], [x, .29, 0]);
      line(zinc, 1.38, [x, -.29, 0], [x, 0, 1.46], [x, .29, 0]);
      line(color, 1.66, [x, -.2, .46], [x, .2, .46]);
    }
    box(color, 0, 0, 1.42, 1.55, .1, .12, true);
    for (const x of [-.31, .31]) {
      for (const i of sides) line(0x3f4240, .92, [x + i * .182, 0, 1.44], [x + i * .156, 0, .39]);
      box(cap(yellow), x, 0, .35, .37, .18, .062);
    }
  },
  clothesline: ({ line, winter, color, box, face }) => {
    for (const x of [-.8, .8]) box(zinc, x, 0, 0, .066, .066, 1.42, true);
    line(ivory, 1, [-.8, 0, 1.38], [0, 0, 1.27], [.8, 0, 1.38]);
    if (winter) return;
    for (let i = 0; i < 4; i++) {
      const x = (i - 1.5) * .36;
      const a = 1.27 + Math.abs(x - .14) * .1375, b = 1.27 + Math.abs(x + .14) * .1375;
      const bottom = i % 2 ? .81 : .61;
      face([ivory, color, 0x76b5d4, ivory][i], [[x - .14, 0, a], [x + .14, 0, b], [x + .14, .06, bottom], [x - .14, .03, bottom]]);
      for (const j of sides) box(cedar, x + j * .12, 0, (j < 0 ? a : b) - .04, .038, .051, .076);
    }
  },
  woodpile: ({ box, ny, winter }) => {
    for (let j = 0; j < 3; j++) {
      const n = 5 - j;
      for (let i = 0; i < n; i++) {
        const x = (i - (n - 1) / 2) * .202, z = j * .174;
        box((i + j) % 2 ? 0x87532d : 0x9b6037, x, 0, z, .19, .5, .169, winter && j === 2);
        box((i + j) % 2 ? 0xedbd81 : cedar, x, .255 * ny, z + .022, .14, .029, .126);
      }
    }
  },
  "foundation-bed": foundation, "rain-barrel": barrel, "garden-bench": bench,
  "yard-sale": trestle, "model-town": trestle, condenser,
  "yard-pool": pool,
  "paddling-pool": ({ drum, disc, cap }) => {
    drum(aqua, 0, 0, 0, .749, .15);
    drum(yellow, 0, 0, .145, .775, .13);
    drum(coral, 0, 0, .275, .75, .125);
    disc(cap(lake), 0, 0, .4, .59);
    disc(ivory, -.19, .12, .42, .105);
  },
  "hot-tub": ({ box, disc, line, nx, ny }) => {
    box(cedar, 0, 0, 0, 1.8, 1.8, .67);
    for (let i = -.72; i < .8; i += .18) {
      line(soil, .8, [i, .9 * ny, 0], [i, .9 * ny, .67]);
      line(soil, .8, [.9 * nx, i, 0], [.9 * nx, i, .67]);
    }
    box(ivory, 0, 0, .67, 1.9, 1.9, .09, true);
    box(lake, 0, 0, .76, 1.57, 1.57, .021);
    for (let i = 0; i < 18; i++) disc(0xbbf1f0, Math.sin(i * 4) * .61, Math.cos(i) * .62, .79, .04 + .016 * (i % 3), .84);
  },
  doghouse: ({box,face,ny,nx,v,cap})=>{
    const paint=v?0x8e5439:0xbc6540;
    const y=ny*.292;
    box(paint,0,0,0,.68,.58,.42);
    face(paint,[[-.34,y,.42],[.34,y,.42],[0,y,.68]]);
    for(const x of [-nx*.38,nx*.38])face(cap(x<0?0x38434a:0x55616b),[[x,-.32,.39],[0,-.32,.7],[0,.32,.7],[x,.32,.39]],1,true);
    for(const [u,c] of [[.185,ivory],[.141,iron]] as const){
      const out=y+(u===.185?.011:.019)*ny;
      face(c,[[-u,out,.01],[u,out,.01],[u,out,.22],[u*.7,out,.22+u*.72],[0,out,.22+u],[-u*.7,out,.22+u*.72],[-u,out,.22]]);
    }
    box(ivory,0,y,.01,.43,.06,.04);
  },
  trampoline, hoop, goal, bicycle, playhouse: outbuilding,
  sandbox: ({ box, drum, line, winter }) => {
    box(cedar, 0, 0, 0, 1.45, 1.15, .19);
    box(0xeecd8c, 0, 0, .19, 1.25, .95, .037, true);
    if (winter) return;
    drum(coral, -.31, .08, .23, .13, .16);
    line(aqua, 2, [.1, .1, .25], [.38, -.09, .25]);
    box(aqua, .1, .1, .23, .15, .11, .045);
  },
  "patio-table": patio,
  "patio-chair": ({ color, box, legs, ny }) => {
    legs(iron, .218, .221, .32);
    box(color, 0, 0, .315, .56, .58, .081, true);
    for (const x of sides) box(iron, x * .252, -.254, .35, .05, .06, .52);
    for (const z of [.52, .72]) box(color, 0, -.254 + .008 * ny, z, .518, .058, .143, true);
  },
  lounger: ({ face, legs, box, cap, color, line }) => {
    legs(ivory, .45, .271, .234);
    box(color, .19, 0, .22, 1.1, .64, .093, true);
    face(cap(color), [[-.77, -.32, .72], [-.35, -.32, .31], [-.35, .32, .31], [-.77, .32, .72]], 1, true);
    for (const i of sides) line(ivory, 1.8, [-.77, i * .32, .72], [-.35, i * .32, .31], [.74, i * .32, .31]);
    line(ivory, 3.5, [-.66, .27, .63], [-.66, -.27, .63]);
  },
  grill: ({ v, legs, box, ny }) => {
    legs(iron, .271, .193, .52);
    box(iron, 0, 0, .17, .62, .44, .043);
    box(zinc, 0, 0, .53, .95, .51, .056);
    box(iron, 0, 0, .59, .62, .55, .137);
    box([coral, 0x235461, 0x52555c][v], 0, 0, .72, .58, .47, .22, true);
    box(zinc, 0, .25 * ny, .78, .39, .05, .049);
  },
  smoker: ({ drum, box, disc, ny }) => {
    drum(iron, 0, 0, 0, .34, 1.11);
    drum(zinc, 0, 0, .8, .35, .036);
    drum(iron, 0, 0, 1.1, .28, .08);
    box(iron, -.174, 0, 1.16, .11, .11, .16);
    disc(ivory, .11, 0, 1.19, .081);
    box(cedar, 0, .34 * ny, .87, .29, .064, .069);
  },
  "fire-pit": ({ drum, disc, line, box, cap }) => {
    drum(0x99897a, 0, 0, 0, .55, .29);
    disc(cap(iron), 0, 0, .29, .393);
    for (let i = 0; i < 10; i++) {
      const x = Math.cos(i * Math.PI / 5), y = Math.sin(i * Math.PI / 5);
      line(soil, .86, [.39 * x, .39 * y, .29], [.55 * x, .55 * y, .29]);
    }
    for (const i of sides) box(cedar, 0, i * .12, .3, .51, .085, .084, true);
  },
  pergola, "garden-shed": outbuilding, greenhouse: outbuilding,
  "raised-bed": planting, "flower-border": planting, planter: planting,
  birdbath: ({ drum, disc, box, cap }) => {
    drum(0xb4aca2, 0, 0, 0, .206, .1);
    box(ivory, 0, 0, .1, .142, .142, .61);
    drum(ivory, 0, 0, .71, .303, .12);
    disc(cap(0x73b7bd), 0, 0, .83, .23);
  },
  topiary: ({ box }) => {
    box(soil, 0, 0, 0, .094, .094, .95);
    box(0x669842, 0, 0, .23, .62, .62, .47, true);
    box(0x80ad49, 0, 0, .81, .39, .39, .37, true);
  },
  flamingo: ({ line, box, nx, ny }) => {
    const pink = 0xff669b;
    line(iron, .92, [-.04, 0, 0], [-.04, 0, .49]);
    line(iron, .88, [.04, 0, .48], [.11, 0, .31], [-.112, 0, .274]);
    box(pink, -.045, 0, .433, .279, .154, .181);
    box(0xff9eab, -.083, ny * .067, .486, .194, .081, .118);
    const y = nx > 0 ? -.094 * ny : 0;
    line(pink, 2, [.043, 0, .5], [.113, y, .626], [.022, y, .764], [.11, y, .844]);
    box(pink, .116, y, .791, .114, .111, .11);
    box(iron, .186, y, .763, .048, .088, .063);
  },
  gnome: ({ box, face, color, ny, nx }) => {
    box(0x377192, 0, 0, 0, .26, .211, .27);
    box(0xf1ad78, 0, 0, .257, .22, .21, .16);
    face(ivory, [[.12, ny * .124, .32], [-.12, ny * .124, .32], [0, ny * .14, .105]]);
    box(color, 0, 0, .37, .245, .22, .041);
    const peak: Point = [-.086 * nx, -.054 * ny, .63];
    const edge: Point = [.061 * nx, .061 * ny, .39];
    face(shade(color, .78), [[-.14 * nx, .14 * ny, .39], edge, peak]);
    face(color, [edge, [.14 * nx, -.14 * ny, .39], peak]);
    box(0xffb787, .086 * nx, .097 * ny, .26, .088, .087, .092);
  },
  "yard-sign": sign,
  "tool-chest": ({ box, v, ny, legs }) => {
    const paint = [coral, 0x34789d, 0x419564][v];
    legs(iron, .33, .18, .106, .087);
    box(paint, 0, 0, .1, .82, .46, .75);
    for (let i = 0; i < 5; i++) box(zinc, 0, ny * .232, .21 + i * .13, .69, .034, .048);
    box(iron, 0, 0, .85, .85, .5, .05, true);
  },
  tires: ({ drum, disc, cap }) => {
    for (let i = 0; i < 4; i++) drum(i % 2 ? iron : 0x242328, 0, 0, i * .195, .319, .184);
    disc(cap(0x15181b), 0, 0, .78, .169);
  },
  workbench: ({ legs, box }) => {
    legs(0x905632, .57, .24, .61, .086);
    box(cedar, 0, 0, .58, 1.4, .62, .094, true);
    box(iron, .48, .08, .68, .25, .25, .18);
    box(zinc, .48, .08, .86, .29, .083, .031);
    box(coral, -.33, 0, .68, .32, .19, .134);
  },
  "boat-trailer": watercraft, "kayak-rack": watercraft,
  cooler: ({ box, color, ny }) => {
    box(color, 0, 0, 0, .59, .39, .33);
    box(ivory, 0, 0, .33, .62, .42, .09, true);
    box(iron, 0, .201 * ny, .272, .09, .018, .086);
  },
  lumber: ({ box, line, ny }) => {
    for (let i = 0; i < 4; i++) box(i % 2 ? 0xe8b370 : cedar, 0, 0, i * .13, 1.9 - i * .046, .61, .114, true);
    for (const x of sides) line(iron, 1.4, [x * .61, .31 * ny, 0], [x * .61, .31 * ny, .51], [x * .61, -.31 * ny, .51]);
  },
  ladder: ({ box }) => {
    for (const i of sides) box(0xe77c2c, 0, .19 * i, 0, 1.85, .06, .1, true);
    for (let i = -3; i <= 3; i++) box(zinc, i * .24, 0, .025, .055, .341, .052);
  },
  boxes: ({ box }) => {
    for (const [x, y, z] of [[-.222, -.13, 0], [.204, .109, 0], [-.222, -.13, .434]]) {
      box(0xcc965a, x, y, z, .419, .45, .423, true);
      box(0xffdd9b, x, y, z + .421, .064, .45, .009);
    }
  },
  sofa: ({ box, v }) => {
    const paint = [0xb29562, 0x96796a, 0x839588][v];
    box(shade(paint, .79), 0, 0, 0, 1.54, .64, .28);
    box(paint, 0, -.25, .28, 1.54, .17, .55, true);
    for (const i of sides) {
      box(paint, i * .329, .073, .28, .636, .47, .147, true);
      box(paint, i * .709, .073, .28, .124, .49, .312, true);
    }
  },
  wheelbarrow: ({ color, line, box }) => {
    box(iron, .34, 0, 0, .28, .104, .28);
    for (const y of sides) {
      line(zinc, 1.58, [.34, y * .081, .13], [-.53, y * .2, .421]);
      line(iron, 1.52, [-.218, y * .16, .28], [-.193, y * .16, .02]);
    }
    box(color, .06, 0, .27, .56, .44, .19);
    box(color, .06, 0, .46, .74, .54, .16);
    box(soil, .06, 0, .62, .61, .43, .034, true);
  },
  "recycling-bin": ({ box, ny, v }) => {
    box(0x3776af, 0, 0, .066, .429, .438, .701);
    box([0x4894cb, yellow, aqua][v], 0, 0, .766, .5, .5, .096, true);
    box(ivory, 0, ny * .22, .49, .22, .03, .147);
    for (const i of sides) box(iron, .164 * i, -.17, 0, .11, .14, .161);
  },
  hedge: ({ v, box, season }) => {
    const paint = season === "autumn" ? 0x87974a : [0x648c3c, 0x598948, 0x769a45][v];
    box(shade(paint, .64), 0, 0, 0, 1.57, .46, .32);
    box(paint, 0, 0, .18, 1.65, .56, .563, true);
    for (let i = 0; i < 4; i++) box(shade(paint, 1.14), (i - 1.5) * .392, .04, .74, .364, .383, i % 2 ? .095 : .062, true);
  },
  "chain-fence": boundary, "privacy-fence": boundary, "rail-fence": boundary, "picket-fence": boundary,
  "weathered-fence": boundary, "stone-wall": boundary,
};

export function drawResidential(g: Graphics, p: Prop, season: SeasonId): boolean {
  const paint = models[p.assetId as ModelId];
  if (!paint) return false;
  paint(yardPen(g, p, season));
  return true;
}
