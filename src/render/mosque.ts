import type { Graphics } from "pixi.js";
import { CELL, FLOOR_Z } from "../game/constants";
import { displacedRoofVerts, roofCoverage } from "../structure/roof";
import type { Building, RoofSection } from "../structure/types";
import type { FlatDeck, WallSpan } from "./buildingSurfaces";
import { DetailPen } from "./facadeDetails";
import { drawWorldPoly } from "./drawIso";
import { shade } from "./palette";

const gold = 0xe5b453,
  ivory = 0xfff0cf,
  ink = 0x263d45;
const palettes: Record<string, [number, number]> = {
  brick: [0xb76549, 0x409583],
  ottoman: [0xeee4cf, 0x708da2],
  mughal: [0xfff0d4, 0x268980],
  andalusian: [0xf2cd95, 0xc55b38],
  mamluk: [0xe0c698, 0x21669a],
  modern: [0xd4d9d5, 0x428693],
  prairie: [0xeacfa2, 0x357663],
  adobe: [0xd9915e, 0x924d32],
  storefront: [0x904e3c, 0x136349],
  converted: [0xaf6550, 0x485767],
};

export function mosqueWall(
  g: Graphics,
  b: Building,
  s: WallSpan,
  alpha: number,
  detail: boolean,
) {
  if (!b.archetypeId.startsWith("mosque-") || s.visual !== "intact")
    return false;
  const key = b.archetypeId.slice(7),
    [wall, trim] = palettes[key]!;
  const front = s.dir === "south",
    cs = b.cellSize;
  for (let i = front ? s.gx0 : s.gy0; i <= (front ? s.gx1 : s.gy1); i++) {
    const gx = front ? i : s.gx0,
      gy = front ? s.gy0 : i;
    const c = b.grid[s.floor]![gx]![gy]!;
    const p = new DetailPen(
      g,
      (u, z, out = 0) => ({
        x: b.x + gx * cs + (front ? u * cs : cs + out),
        y: b.y + gy * cs + (front ? cs + out : u * cs),
        z: s.floor * FLOOR_Z + z,
      }),
      alpha,
      1,
    );
    p.rect(0, 0, 1, FLOOR_Z, shade(wall, front ? 0.82 : 1), 0);
    if (!c.exterior[s.dir] || c.cladding?.hp === 0) continue;
    const door = front && c.doorS,
      low = door ? 0 : 0.42;
    const shop = key === "storefront" && front && !s.floor;
    const glass = door ? ink : (i + s.floor) % 3 === 0 ? 0x638693 : 0x385462;
    if (
      detail &&
      (key === "brick" ||
        key === "storefront" ||
        key === "converted" ||
        key === "prairie")
    ) {
      for (let j = 1; j <= 8; j++) {
        p.rect(0, j * 0.25, 1, 0.017, shade(wall, front ? 0.69 : 0.86));
        if (key !== "prairie")
          p.rect(
            j % 2 ? 0.28 : 0.76,
            j * 0.25 - 0.25,
            0.02,
            0.25,
            shade(wall, front ? 0.69 : 0.86),
          );
      }
    }
    if (key === "modern" || shop) {
      p.rect(0.045, low, 0.91, 2.18 - low, glass);
      p.poly(
        [
          [0.05, low],
          [0.05, 2.16],
          [0.84, 2.16],
        ],
        0x719da6,
      );
      p.rect(0.48, low, 0.045, 2.18 - low, ink);
      p.rect(0, 1.6, 1, 0.06, ink);
    } else if (
      door ||
      i % 2 === 0 ||
      key === "mamluk" ||
      key === "andalusian"
    ) {
      const arch = (r: number, color: number) => {
        const pts = [
          [0.5 - r, low],
          [0.5 + r, low],
        ];
        for (let j = 0; j <= 12; j++) {
          const a = (j * Math.PI) / 12;
          const rise = Math.sin(a);
          const bulge = key === "andalusian" ? 1 + 0.48 * rise : 1;
          pts.push([
            0.5 + r * Math.cos(a) * bulge,
            1.42 +
              r *
                1.4 *
                (key === "mughal" ? 1 - Math.abs(Math.cos(a)) ** 0.7 : rise),
          ]);
        }
        p.poly(pts, color);
      };
      arch(door ? 0.47 : 0.38, key === "adobe" ? trim : ivory);
      arch(door ? 0.38 : 0.3, glass);
      p.rect(0.475, low, 0.05, 1.35 - low, gold);
      if (detail) p.box(0.08, 0, 1.36, 0.84, 0.09, 0.07, trim);
    }
    p.rect(0, 2.12, 1, 0.17, trim);
    if (key === "brick") {
      const tile = 0x135365;
      p.box(0, 0, 2.02, 1, 0.11, 0.29, tile);
      p.rect(0, 2.29, 1, 0.06, ivory, 0.12);
      for (const x of [0.16, 0.5, 0.84])
        p.poly(
          [
            [x - 0.14, 2.16],
            [x, 2.28],
            [x + 0.14, 2.16],
            [x, 2.04],
          ],
          x === 0.5 ? gold : trim,
          0.12,
        );
      if (i % 2) {
        p.box(0.38, 0, 0, 0.24, 0.16, 2.05, 0xa24b36);
        for (const z of [0.12, 1.75, 1.93])
          p.box(0.33, 0, z, 0.34, 0.21, 0.1, ivory);
      } else if (!door) {
        for (const z of [0.73, 1.15, 1.57])
          for (const [r, color] of [
            [0.155, gold],
            [0.1, ink],
          ] as const)
            p.poly(
              [
                [0.5 - r, z],
                [0.5, z + r * 1.36],
                [0.5 + r, z],
                [0.5, z - r * 1.36],
              ],
              color,
            );
        p.box(0.08, 0, 0.31, 0.84, 0.14, 0.12, ivory);
      }
      continue;
    }
    if (key === "mamluk" || key === "mughal")
      p.poly(
        [
          [0.35, 2.2],
          [0.5, 2.34],
          [0.65, 2.2],
          [0.5, 2.06],
        ],
        gold,
      );
    if (key === "mamluk" && front && !s.floor && i >= 3 && i <= 5) {
      p.box(0, 0, 0, 0.13, 0.55, 2.12, ivory);
      p.box(0, 0, 1.99, 1, 0.63, 0.23, trim);
      p.box(0, 0, 2.22, 1, 0.64, 0.08, gold);
    } else if (shop || door) {
      p.box(0, 0, 1.87, 1, 0.44, 0.16, trim);
      p.rect(0, 1.84, 1, 0.06, gold, 0.45);
    }
    if (
      shop &&
      i === 3 &&
      detail &&
      [1, 2].every((x) => b.grid[0]![x]![gy]?.state === "intact")
    ) {
      const sign = p.plane((u, v, out) => p.point(u - 2, v, out), 3);
      sign.box(0, 0.46, 1.85, 3, 0.04, 0.5, trim);
      sign.label("MASJID", 1.92, 0.36, gold, 0.52);
    }
  }
  return true;
}

// Each ornament belongs to one original roof cell, including when the deck
// splits into loose panels. Transform every vertex with that panel as it falls.
export function mosqueRoof(
  g: Graphics,
  b: Building,
  d: FlatDeck | RoofSection,
  alpha: number,
  snow: boolean,
) {
  if (!b.archetypeId.startsWith("mosque-") || d.floor !== b.floors - 1) return;
  const key = b.archetypeId.slice(7);
  if (key === "storefront") return;
  const [wall, trim] = palettes[key]!,
    cap = snow ? 0xe2edf4 : trim;
  const panel = "verts" in d ? d : undefined;
  if (panel?.state === "gone") return;
  const coverage = panel && roofCoverage(panel);
  const z = "verts" in d ? (d.ridge?.az ?? d.verts[0]!.z) : d.z;
  const cx = b.w / 2,
    cy = key === "andalusian" ? 3 : b.d / 2;
  function mount(x: number, y: number, draw: () => void) {
    const gx = Math.floor(x),
      gy = Math.floor(y);
    if (
      "verts" in d
        ? !coverage?.some((c) => c.gx === gx && c.gy === gy)
        : gx < d.gx0 || gx > d.gx1 || gy < d.gy0 || gy > d.gy1
    )
      return;
    ox = b.x + x * b.cellSize;
    oy = b.y + y * b.cellSize;
    draw();
  }
  const scale = b.cellSize / CELL;
  let ox = 0,
    oy = 0;
  function face(points: number[][], color: number) {
    const verts = points.map(([x, y, h]) => ({
      x: ox + x! * scale,
      y: oy + y! * scale,
      z: z + h! * 1.48,
    }));
    drawWorldPoly(
      g,
      panel && (panel.sag || panel.state !== "intact")
        ? displacedRoofVerts(panel, verts)
        : verts,
      color,
      alpha,
    );
  }
  function block(
    r: number,
    h: number,
    height: number,
    color: number,
    depth = r,
  ) {
    const t = h + height;
    face(
      [
        [-r, depth, h],
        [r, depth, h],
        [r, depth, t],
        [-r, depth, t],
      ],
      shade(color, 0.72),
    );
    face(
      [
        [r, -depth, h],
        [r, depth, h],
        [r, depth, t],
        [r, -depth, t],
      ],
      shade(color, 0.93),
    );
    face(
      [
        [-r, -depth, t],
        [r, -depth, t],
        [r, depth, t],
        [-r, depth, t],
      ],
      color,
    );
  }
  // Revolve a radius/height profile, painting the far facets first.
  function lathe(profile: [number, number][], color: number, n = 16) {
    for (let j = 1; j < profile.length; j++) {
      const [r, h] = profile[j - 1]!,
        [s, t] = profile[j]!;
      const point = (a: number, radius: number, height: number) => [
        radius * Math.cos(a),
        radius * Math.sin(a),
        height,
      ];
      for (let i = 0; i < n; i++) {
        const a =
          Math.PI * 1.25 +
          (Math.ceil(i / 2) * (i % 2 ? 1 : -1) * Math.PI * 2) / n;
        const l = a - Math.PI / n,
          u = a + Math.PI / n;
        face(
          [point(l, r, h), point(u, r, h), point(u, s, t), point(l, s, t)],
          shade(color, 0.9 + 0.19 * Math.cos(a + 0.32) + 0.045 * j),
        );
        if (key === "brick" && color === cap && n === 16) {
          face(
            [
              point(l, r, h),
              point(l + 0.024, r, h),
              point(l + 0.024, s, t),
              point(l, s, t),
            ],
            snow ? ivory : 0x93ccb0,
          );
        }
      }
    }
  }
  function crescent(h: number) {
    block(0.045, h, 0.48, gold);
    const arc = (a: number, r: number, shift: number) => {
      const x = 0.78 * (r * Math.cos(a) + shift);
      return [x, -x, h + 0.69 + r * 1.95 * Math.sin(a)];
    };
    for (let i = 0; i < 12; i++) {
      const a = 0.72 + i * 0.4;
      face(
        [
          arc(a, 0.22, 0),
          arc(a + 0.4, 0.22, 0),
          arc(a + 0.4, 0.174, 0.075),
          arc(a, 0.174, 0.075),
        ],
        gold,
      );
    }
  }
  function dome(
    r: number,
    h: number,
    color: number,
    onion = false,
    finial = true,
  ) {
    lathe(
      [
        [r * 0.89, h],
        [r * 0.89, h + 0.32],
        [r, h + 0.4],
      ],
      wall,
    );
    const base = h + 0.4;
    lathe(
      [
        [r, base],
        [r * 0.98, base + 0.09],
      ],
      gold,
    );
    const peak = base + r * (onion ? 1.48 : 0.88);
    lathe(
      onion
        ? [
            [r * 0.95, base + 0.09],
            [r * 1.1, base + r * 0.42],
            [r * 0.96, base + r * 0.8],
            [r * 0.42, base + r * 1.18],
            [0, peak],
          ]
        : [
            [r * 0.98, base + 0.09],
            [r * 0.91, base + r * 0.34],
            [r * 0.69, base + r * 0.62],
            [r * 0.38, base + r * 0.81],
            [0, peak],
          ],
      color,
    );
    if (finial) crescent(peak);
  }
  function spire(height: number, r: number) {
    if (key === "brick") block(0.59, 0, 0.32, wall);
    lathe(
      [
        [r, key === "brick" ? 0.32 : 0],
        [r * 0.72, height],
      ],
      ivory,
      10,
    );
    if (key === "brick") {
      for (const z of [0.33, 0.67, 2.16, 2.8, 3.87, 4.4])
        lathe(
          [
            [0.51, z],
            [0.51, z + 0.09],
          ],
          gold,
          10,
        );
    }
    for (const h of [height * 0.57, height * 0.91]) {
      lathe(
        [
          [r * 0.78, h - 0.22],
          [r * 1.24, h],
          [r * 1.24, h + 0.16],
          [r * 0.72, h + 0.18],
        ],
        trim,
        10,
      );
    }
    lathe(
      [
        [r * 0.82, height],
        [0, height + 1.65],
      ],
      cap,
      10,
    );
    crescent(height + 1.65);
  }
  switch (key) {
    case "brick":
      mount(cx, cy, () => {
        lathe(
          [
            [2.52, 0],
            [2.52, 0.15],
            [2.31, 0.22],
            [2.31, 0.96],
          ],
          wall,
        );
        for (let j = -2; j <= 6; j++) {
          const a = (j * Math.PI) / 8;
          const pt = (u: number, h: number) => [
            2.27 * Math.cos(a) - u * Math.sin(a),
            2.27 * Math.sin(a) + u * Math.cos(a),
            h,
          ];
          for (const [r, c] of [
            [0.33, ivory],
            [0.25, 0x154859],
          ] as const)
            face(
              [
                pt(-r, 0.24),
                pt(-r, 0.61),
                pt(0, 0.61 + r),
                pt(r, 0.61),
                pt(r, 0.24),
              ],
              c,
            );
          face(
            [
              pt(-0.035, 0.24),
              pt(-0.035, 0.75),
              pt(0.035, 0.75),
              pt(0.035, 0.24),
            ],
            gold,
          );
        }
        lathe(
          [
            [2.32, 0.94],
            [2.45, 1],
            [2.45, 1.1],
          ],
          gold,
        );
        dome(2.65, 1.1, cap);
      });
      mount(8, 1.1, () => spire(4.6, 0.54));
      break;
    case "ottoman":
      mount(1.5, 7.5, () => spire(6.2, 0.45));
      mount(9.5, 1.5, () => spire(6.2, 0.45));
      for (const [x, y] of [
        [-2.3, 0],
        [0, -2.3],
        [2.3, 0],
        [0, 2.3],
      ] as const)
        mount(cx + x, cy + y, () => dome(1.35, 0, cap, false, false));
      mount(cx, cy, () => dome(2.54, 0.08, cap));
      break;
    case "mughal":
      for (const x of [1.45, 7.55])
        mount(x, cy, () => dome(1.22, 0, 0xead9b4, true));
      mount(cx, cy, () => dome(1.94, 0, 0xead9b4, true));
      for (const x of [0.7, 8.3])
        mount(x, 7.3, () => {
          block(0.46, 0, 0.79, trim);
          dome(0.61, 0.75, cap, true, false);
        });
      break;
    case "andalusian":
      mount(cx, cy, () => dome(1.64, 0, cap));
      mount(1, 7.7, () => {
        block(0.92, 0, 3.9, wall);
        block(0.99, 3.7, 0.22, trim);
        block(0.62, 3.92, 0.85, ivory);
        block(0.7, 4.77, 0.2, cap);
        crescent(4.97);
      });
      break;
    case "mamluk":
      mount(cx, cy, () => dome(2.05, 0, cap, true));
      mount(7.15, 1.9, () => {
        block(0.8, 0, 1.72, wall);
        block(0.93, 1.72, 0.24, trim);
        lathe(
          [
            [0.72, 1.96],
            [0.62, 3.4],
            [0.84, 3.65],
            [0.45, 3.8],
            [0.4, 4.6],
          ],
          ivory,
          8,
        );
        lathe(
          [
            [0.83, 3.62],
            [0.83, 3.78],
          ],
          gold,
          8,
        );
        dome(0.64, 4.6, cap, true);
      });
      break;
    case "modern":
      mount(cx, cy, () => {
        block(2, 0, 0.22, ink);
        for (const side of [-1, 1]) {
          face(
            [
              [-2, 2 * side, 0.22],
              [2, 2 * side, 0.22],
              [0, 0, 1.9],
            ],
            shade(cap, 0.77),
          );
          face(
            [
              [2 * side, -2, 0.22],
              [2 * side, 2, 0.22],
              [0, 0, 1.9],
            ],
            cap,
          );
        }
      });
      mount(6, 1.1, () => {
        block(0.45, 0, 4.8, ivory);
        block(0.49, 3.25, 1, trim);
        block(0.5, 4.18, 0.09, gold);
      });
      break;
    case "adobe":
      for (const x of [1.4, 4, 6.6])
        mount(x, 2, () => dome(1.41, 0, snow ? cap : 0xe5a672, false, x === 4));
      for (const x of [2, 6])
        mount(x, 5, () => {
          for (let i = 0; i < 10; i++) {
            const edge = (j: number, y: number) => [
              1.7 * Math.cos((j * Math.PI) / 10),
              y,
              1.08 * Math.sin((j * Math.PI) / 10),
            ];
            face(
              [
                edge(i, -1.65),
                edge(i, 1.65),
                edge(i + 1, 1.65),
                edge(i + 1, -1.65),
              ],
              shade(snow ? cap : wall, 1.15 - i * 0.045),
            );
            face(
              [[0, 1.65, 0], edge(i, 1.65), edge(i + 1, 1.65)],
              shade(wall, 0.8),
            );
          }
        });
      break;
    case "prairie":
    case "converted":
      if (panel?.ridge)
        mount(cx, cy, () => {
          block(0.69, -0.45, 1.1, wall);
          block(0.73, 0.6, 0.13, trim);
          if (key === "prairie") dome(0.75, 0.73, cap, true);
          else {
            block(0.52, 0.73, 1.18, ivory);
            lathe(
              [
                [0.86, 1.91],
                [0, 4.2],
              ],
              cap,
              4,
            );
            crescent(4.2);
          }
        });
  }
}
