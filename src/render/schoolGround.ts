import { schoolById } from "../world/schoolVariants";
import type { Graphics } from "pixi.js";
import type { GroundPatch } from "../structure/types";
import { drawGroundPoly, drawWorldPoly } from "./drawIso";

const white = 0xf6f2d8, asphalt = 0x555861, gold = 0xffc639, navy = 0x254475;

export function drawSchoolGround(g: Graphics, p: GroundPatch, snow: boolean) {
  const { w, d } = p;
  const school = p.schoolId && schoolById.get(p.schoolId);
  const primary = school ? school.color : navy;
  const trim = school ? school.accent : gold;
  const west = school && school.westParking;
  const rect = (x: number, y: number, width: number, depth: number, color: number) =>
    drawGroundPoly(g, p.x + x, p.y + y, width, depth, color, 1, p.z);
  function polygon(points: number[][], color: number) {
    drawWorldPoly(g, points.map(([x, y]) => ({ x: p.x + x!, y: p.y + y!, z: p.z })), color);
  }
  function oval(inset: number, color: number) {
    const r = d / 2 - inset;
    const points: number[][] = [];
    for (const side of [0, 1]) for (let i = 0; i <= 16; i++) {
      const a = (i / 16 + side - .5) * Math.PI;
      points.push([(side ? d / 2 : w - d / 2) + Math.cos(a) * r, d / 2 + Math.sin(a) * r]);
    }
    polygon(points, color);
  }

  if (p.campus === "loop") {
    oval(0, 0xc5c0aa);
    oval(.13, asphalt);
    oval(1.76, gold);
    oval(1.87, 0xd7d0b7);
    oval(2.03, snow ? 0xd8e0e3 : 0x74944a);
    // Direction arrows in the two straight lanes and a zebra crossing.
    for (const [cx, cy, sign] of [[3.6, 4.42, -1], [8.6, .95, 1]] as const) {
      rect(cx - .46, cy - .07, .92, .14, white);
      polygon([[cx, cy - .36], [cx + sign * .65, cy], [cx, cy + .36]], white);
    }
    for (let i = 0; i < 6; i++) rect(west ? 8.14 : 2.7, .19 + i * .25, .76, .13, white);
  } else if (p.campus === "parking") {
    rect(0, 0, w, d, asphalt);
    for (const x of [.17, w - 2.47]) {
      rect(x, .2, 2.3, .1, white);
      for (let i = 1; i <= 7; i++) rect(x, .2 + i * 1.24, 2.3, .065, white);
      rect(x === .17 ? x : x + 2.22, .2, .08, 8.7, white);
      for (let i = 0; i < 7; i++) rect(x === .17 ? x + .16 : x + 2, .5 + i * 1.24, .12, .64, 0xb5b2ac);
    }
    for (let i = 0; i < 7; i++) rect(w / 2, .5 + i * 1.4, .07, .7, gold);
    for (let i = 0; i < 7; i++) rect((west ? 6.4 : .25) + i * .3, 9.25, .16, 1.5, white);
  } else if (p.campus === "field") {
    const yard = w / 120;
    rect(-.12, -.12, w + .24, d + .24, white);
    rect(0, 0, w, d, primary);
    for (let i = 0; i < 20; i++) {
      const x = (10 + 5 * i) * yard;
      rect(x, 0, 5 * yard, d, i % 2 ? 0x418050 : 0x478c54);
      rect(x, 0, i % 2 ? .035 : .065, d, white);
      for (const y of [.25, d - .44, 3.2, d - 3.39]) {
        for (let j = 1; j < 5; j++) rect(x + j * yard, y, .034, .19, white);
      }
    }
    rect(w - 10 * yard, 0, .065, d, white);
    if (school && school.index >= 6) {
      for (const x of [0, w - 10 * yard]) for (let i = 0; i < 16; i++) {
        rect(x + (i % 2) * .53, i * d / 16, .53, d / 16, trim);
      }
    } else for (const x of [.34, w - .48]) for (let i = 0; i < 8; i++) rect(x, .39 + i, .14, .62, trim);
    // Yard numbers face the spectators on each sideline.
    const digits = ["1111110", "0110000", "1101101", "1111001", "0110011", "1011011"];
    const strokes = [[0, 0, .32, .06], [.26, 0, .06, .26], [.26, .26, .06, .26],
      [0, .46, .32, .06], [0, .26, .06, .26], [0, 0, .06, .26], [0, .23, .32, .06]] as const;
    for (let n = 1; n <= 9; n++) for (const flip of [false, true]) {
      const mid = (n + 1) * 10 * yard;
      for (const [place, digit] of [Math.min(n, 10 - n), 0].entries()) {
        strokes.forEach(([x, y, a, b], index) => {
          if (digits[digit]![index] !== "1") return;
          const offset = x - .42 + place * .52;
          rect(mid + (flip ? -offset - a : offset), flip ? 1 + .52 - y - b : d - 1.52 + y, a, b, white);
        });
      }
    }
    const cx = w / 2, cy = d / 2;
    polygon([[cx - 1.33, cy], [cx, cy - 1.32], [cx + 1.33, cy], [cx, cy + 1.32]], trim);
    polygon([[cx - 1.2, cy], [cx, cy - 1.19], [cx + 1.2, cy], [cx, cy + 1.19]], primary);
    const letters: Record<string, string[]> = {
      R: ["110","101","110","101","101"], W: ["10001","10001","10101","10101","01010"],
      F: ["111","100","110","100","100"], B: ["110","101","110","101","110"],
      A: ["010","101","111","101","101"],
      H: ["101","101","111","101","101"], L: ["100","100","100","100","111"],
      S: ["111","100","111","001","111"], E: ["111","100","110","100","111"],
      V: ["101","101","101","101","010"], N: ["1001","1101","1111","1011","1001"],
    };
    const glyph = letters[school && school.index ? school.name[0]! : "H"]!;
    glyph.forEach((row, y) => [...row].forEach((bit, x) => {
      if (bit === "1") rect(cx + (x - row.length / 2) * .24, cy + (y - 2.5) * .22, .25, .23, white);
    }));
  } else {
    const index = school ? school.index : 0;
    const play = (x: number, y: number, width: number, depth: number, color: number) =>
      rect(west ? w - x - width : x, y, width, depth, color);
    play(0, 0, w, d, 0xd8cfb5);
    play(.16, .16, 9.35, d - .32, index ? primary : 0xa05b42);
    play([2, 3, 6, 9].includes(index) ? 4.1 : .4, .4, 5, d - .8, index ? trim : 0xbf7856);
    play(9.85, .16, 4.58, d - .32, 0x688188);
    if (index === 6 || index === 8 || index === 10) {
      // Painted bullseye for beanbag toss.
      [white, primary, white, trim, primary].forEach((color, i) => {
        const radius = 1.84 - i * .37;
        polygon(Array.from({ length: 32 }, (_, k) => {
          const a = k * Math.PI / 16;
          return [(west ? w - 12.1 : 12.1) + radius * Math.cos(a), d / 2 + radius * Math.sin(a)];
        }), color);
      });
    } else if (index === 1 || index === 4 || index === 9) {
      for (let i = 0; i < 7; i++) {
        const wide = i === 2 || i === 5;
        for (const dy of wide ? [-.27,.27] : [0]) {
          play(10.35 + i * .51, 2 + dy, .49, .49, white);
          play(10.4 + i * .51, 2.05 + dy, .39, .39, i % 2 ? primary : trim);
        }
      }
    } else {
      play(10.52, .74, 3.1, 3.1, white);
      [0xe56343, 0xf3bd32, 0x3ca5b7, 0x649945].forEach((c, i) =>
        play(10.61 + i % 2 * 1.51, .83 + Math.floor(i / 2) * 1.51, 1.41, 1.41, c));
    }
  }
  if (snow && p.campus !== "loop") drawGroundPoly(g, p.x, p.y, w, d, 0xe3eaf0, .45, p.z);
}
