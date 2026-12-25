import { entranceDamage } from './entryWear';
import { Graphics, type Container } from "pixi.js";
import { drawGroundPoly } from "./drawIso";
import type { Town } from "../world/town";
import { FLOOR_Z } from "../game/constants";
import type { Building } from "../structure/types";
import { depthKey } from "../world/iso";
import { civicEntryMounted } from "./civicStyle";
import { DetailPen } from "./facadeDetails";

const ivory = 0xffedc9,
  gold = 0xeeb656,
  bronze = 0x875236,
  lead = 0x233849;
const panes = [0x317498, 0xd49650, 0x5fabb2, 0x974858, 0x495994];

function star(p: DetailPen, x: number, z: number, r: number, out: number) {
  for (const sign of [1, -1]) {
    const triangle = (s: number) => [
      [x, z + sign * s],
      [x - 0.86 * s, z - (sign * s) / 2],
      [x + 0.86 * s, z - (sign * s) / 2],
    ];
    p.poly(triangle(r), gold, out);
    p.poly(triangle(0.65 * r), lead, out);
  }
  // Complete the two crossing edges above the second triangle.
  p.rect(x - 0.83 * r, z - 0.5 * r, 1.66 * r, 0.16 * r, gold, out);
  for (const side of [-1, 1])
    p.poly(
      [
        [x, z + r],
        [x + side * r * 0.86, z - r * 0.5],
        [x + side * r * 0.66, z - r * 0.5],
        [x, z + 0.65 * r],
      ],
      gold,
      out,
    );
}

export function synagogueBay(
  p: DetailPen,
  b: Building,
  i: number,
  floor: number,
  front: boolean,
  door: boolean,
) {
  const form = b.archetypeId.slice("synagogue-".length);
  const trim = b.fasciaColor!,
    moor = form === "moorish";
  const sash = form === "georgian" || form === "chabad";
  const school = form === "campus" && front && i >= 7;
  const glazed = form === "modern" || (form === "campus" && !school);
  const shop = form === "storefront";
  const frame = sash ? 0xfffaf0 : ivory;
  p.rect(0, 0, 1, 0.23, 0x857568);
  if (moor || form === "byzantine" || form === "prairie")
    for (let n = 0; n < 6; n++)
      p.rect(0, n * 0.39, 1, moor ? 0.125 : 0.025, moor ? 0xeaba82 : 0xb69473);
  if (door) {
    p.box(0.06, 0, 0, 0.88, 0.11, 1.93, frame);
    p.rect(0.13, 0, 0.74, 1.81, shop ? trim : bronze, 0.12);
    for (const u of [0.17, 0.53]) {
      p.rect(u, 0.75, 0.3, 0.93, shop ? 0xb0d7dc : lead, 0.13);
      p.rect(u, 0.11, 0.3, 0.51, trim, 0.13);
    }
    p.rect(0.47, 0.61, 0.06, 0.25, gold, 0.14);
  } else if (glazed || shop || school) {
    p.rect(0.01, 0.24, 0.98, 1.94, lead);
    for (let j = 0; j < 3; j++) {
      const color = shop
        ? 0xb7d3d6
        : school
          ? 0x6b8b94
          : form === "modern"
            ? [0x447e99, 0x84becd, 0x5a94a2][j]!
            : panes[(i * 3 + j) % 5]!;
      p.rect(0.049, 0.31 + j * 0.605, 0.902, 0.56, color);
    }
    p.box(0, 0, 0.18, 0.075, 0.13, 2.09, glazed ? ivory : trim);
  } else if (sash) {
    for (const u of [0.03, 0.83]) p.rect(u, 0.43, 0.14, 1.36, trim);
    p.rect(0.17, 0.36, 0.66, 1.53, frame);
    for (let x = 0; x < 2; x++)
      for (let y = 0; y < 3; y++)
        p.rect(0.22 + x * 0.3, 0.43 + y * 0.47, 0.255, 0.405, lead);
    p.box(0.11, 0, 0.31, 0.78, 0.15, 0.09, frame);
  } else {
    const arch = (r: number, color: number) => {
      const angle = moor ? 2.04 : Math.PI / 2;
      const points = Array.from({ length: 15 }, (_, j) => {
        const t = (j / 7 - 1) * angle;
        return [0.5 + r * Math.sin(t), 1.47 + r * 1.24 * Math.cos(t)];
      });
      p.poly([[points[0]![0]!, 0.4], ...points, [points[14]![0]!, 0.4]], color);
    };
    arch(0.424, frame);
    arch(0.354, lead);
    arch(
      0.288,
      form === "byzantine"
        ? i === 4
          ? 0xab4845
          : floor
            ? 0x396796
            : 0x347f87
        : panes[(i + floor) % 5]!,
    );
    p.rect(0.47, 0.4, 0.06, 1.41, lead);
    p.rect(0.19, 1.24, 0.62, 0.069, lead);
    if (form === "byzantine") {
      for (const [r, c] of [
        [0.185, lead],
        [0.14, gold],
        [0.09, floor ? 0x71cfd3 : 0xcf6245],
      ] as const)
        p.poly(
          [
            [0.5 - r, 1.13],
            [0.5, 1.13 + r * 1.93],
            [0.5 + r, 1.13],
            [0.5, 1.13 - r * 1.93],
          ],
          c,
        );
      p.rect(0, 2.05, 1, 0.1, gold);
      p.box(0.02, 0, 1.9, 0.25, 0.21, 0.15, ivory);
    }
    p.box(0.09, 0, 0.32, 0.82, 0.14, 0.12, frame);
  }
  p.box(0, 0, 2.16, 1, 0.14, 0.16, sash || moor ? frame : trim);
  if (form === "classical" || (form === "byzantine" && i % 2 === 0))
    p.box(0, 0, 0, 0.19, 0.19, FLOOR_Z, ivory);
  if (form === "rowhouse" && floor === 2)
    p.box(0.27, 0.12, 2.02, 0.46, 0.19, 0.28, ivory);
}

export function synagogueEntry(
  b: Building,
  x: number,
  y: number,
  w: number,
  maxFloor: number,
) {
  const form = b.archetypeId.slice("synagogue-".length);
  const tall = maxFloor >= 1 && civicEntryMounted(b, 1);
  const classical = form === "classical" && tall;
  const row =
    form === "rowhouse" && tall && maxFloor >= 2 && civicEntryMounted(b, 2);
  const trim = b.fasciaColor!,
    mid = w / 2;
  const z1 = row ? 8.6 : tall ? 6 : 3.6;
  return {
    x,
    y,
    w,
    d: 1.65,
    z0: 0,
    z1,
    depth: depthKey(b.x + b.w * b.cellSize + 0.25, y + 0.3, z1),
    draw(g: Graphics, alpha: number) {
      const p = new DetailPen(
        g,
        (u, z, out = 0) => ({ x: x + u, y: y + out, z }),
        alpha,
        w,
      );
      if (form === "storefront") {
        p.box(0, 0, 1.96, w, 0.74, 0.58, trim);
        p.rect(0, 1.94, w, 0.06, gold, 0.75);
        p.plane(p.point, 4.67).label("BETH SHALOM", 2.04, 0.43, ivory, 0.77, 1);
        // שלום, laid out from the right along the awning.
        [
          "1010110101101011010011110",
          "1000010000111110000100010",
          "0110000100001000010000100",
          "0111111001100011000111111",
        ].forEach((bits, k) => {
          [...bits].forEach((bit, n) => {
            if (bit === "1")
              p.rect(
                6.19 - k * 0.51 + (n % 5) * 0.083,
                2.04 + Math.floor((24 - n) / 5) * 0.086,
                0.083,
                0.086,
                gold,
                0.77,
              );
          });
        });
        return;
      }
      for (let j = 0; j < (classical ? 5 : 3); j++)
        p.box(
          0.06 * j,
          0,
          j * 0.086,
          w - 0.12 * j,
          (classical ? 1.59 : 1.03) - j * 0.21,
          0.09,
          ivory,
        );
      entranceDamage(p,b,Math.round((x-b.x)/b.cellSize),b.d-1,classical ? 1.59 : 1.03,.09);
      if (form === "chabad") {
        const sign = p.plane(
          (u, z, o = 0) => p.point(u - 1.93, z, o + 1.23),
          1.96,
        );
        for (const u of [0.12, 1.74]) sign.box(u, 0, 0, 0.1, 0.1, 1.08, ivory);
        sign.box(0, 0, 0.38, 1.96, 0.12, 0.69, trim);
        sign.label("CHABAD", 0.54, 0.37, ivory, 0.14, 1);
        return;
      }
      const h = classical ? 4.61 : 2.18;
      const depth = classical ? 0.91 : 0.53;
      for (const u of classical
        ? [0.28, 1.07, w - 1.07, w - 0.28]
        : [0.22, w - 0.22]) {
        p.box(u - 0.125, depth - 0.22, 0.23, 0.25, 0.26, h - 0.23, ivory);
        p.rect(u - 0.09, 0.38, 0.052, h - 0.64, 0xfffae5, depth + 0.045);
        for (const z of [0.25, h - 0.22])
          p.box(u - 0.18, depth - 0.29, z, 0.36, 0.39, 0.2, ivory);
      }
      p.box(
        -0.08,
        0,
        h,
        w + 0.16,
        depth + 0.22,
        0.21,
        form === "georgian" || classical ? ivory : trim,
      );
      if (classical || form === "georgian" || form === "prairie") {
        const base = form === "prairie" ? 2.36 : h + 0.2;
        p.poly(
          [
            [-0.17, base],
            [mid, base + 0.91],
            [w + 0.17, base],
          ],
          ivory,
          depth + 0.24,
        );
        p.poly(
          [
            [0.15, base + 0.06],
            [mid, base + 0.76],
            [w - 0.15, base + 0.06],
          ],
          lead,
          depth + 0.25,
        );
        star(p, mid, base + 0.34, 0.33, depth + 0.26);
      } else if (form === "byzantine" && tall) {
        const ray = (i: number, r: number) => [
          mid + r * Math.cos((i * Math.PI) / 12),
          3.58 + 1.44 * r * Math.sin((i * Math.PI) / 12),
        ];
        for (let j = 0; j < 24; j++) {
          for (const [r, c] of [
            [1.13, ivory],
            [1.04, lead],
            [0.98, j % 2 ? 0x427b9e : 0x96424c],
            [0.73, gold],
            [0.68, lead],
          ] as const)
            p.poly([ray(j, r), ray(j + 1, r), [mid, 3.58]], c, 0.33);
        }
        star(p, mid, 3.58, 0.66, 0.36);
        p.rect(-0.08, h + 0.11, w + 0.16, 0.06, gold, depth + 0.23);
      } else if (form === "moorish" && tall) {
        for (let i = 0; i < 16; i++) {
          const ray = (k: number, r: number) => [
            mid + r * Math.cos((k * Math.PI) / 8),
            3.54 + r * Math.sin((k * Math.PI) / 8),
          ];
          p.poly([ray(i, 1.15), ray(i + 1, 1.15), [mid, 3.54]], ivory, 0.21);
          p.poly(
            [ray(i + 0.06, 1.02), ray(i + 0.94, 1.02), [mid, 3.54]],
            panes[i % 5]!,
            0.22,
          );
          p.poly([ray(i, 0.62), ray(i + 1, 0.62), [mid, 3.54]], lead, 0.23);
        }
        star(p, mid, 3.54, 0.58, 0.24);
      } else {
        const z = row ? 7.43 : tall ? 3.52 : 2.65;
        p.box(mid - 0.58, 0.05, z - 0.54, 1.16, 0.22, 1.12, ivory);
        p.rect(mid - 0.49, z - 0.46, 0.98, 0.96, lead, 0.29);
        star(p, mid, z, 0.45, 0.31);
      }
    },
  };
}

// Keep the parking stalls inside the campus setback, beside the school.
export function synagogueGrounds(root: Container, t: Town, snow: boolean) {
  let g: Graphics | undefined;
  for (const b of t.buildings) {
    const campus = b.archetypeId === "synagogue-campus";
    if (!campus && b.archetypeId !== "synagogue-chabad") continue;
    g ??= root.addChild(new Graphics());
    const s = b.cellSize;
    const paint = (x: number, y: number, w: number, h: number, color: number) =>
      drawGroundPoly(
        g!,
        b.x + x * s,
        b.y + y * s,
        w * s,
        h * s,
        color,
        snow ? 0.38 : 1,
      );
    if (campus) {
      paint(7, 5, 5, 3.5, 0x68696a);
      for (let i = 0; i <= 3; i++)
        paint(7.17 + i * 1.52, 5.28, 0.062, 2.55, 0xf4e6b8);
      for (let i = 0; i < 3; i++)
        paint(7.44 + i * 1.52, 5.43, 1, 0.14, 0xc0b9a4);
    } else {
      paint(4.85, 6, 2.2, 1.67, 0xb7b1a2);
      paint(5.91, 6, 0.035, 1.67, 0x908773);
    }
  }
}
