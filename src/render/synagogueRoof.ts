import type { Graphics } from "pixi.js";
import type { Building } from "../structure/types";
import { flatRoofDecks, type FlatDeck } from "./buildingSurfaces";
import { drawWorldPoly } from "./drawIso";
import { shade } from "./palette";

// Anchor the raised skin to complete merged deck rectangles. Loose panels
// retain the ordinary deck surface as the sanctuary opens up.
export function synagogueRoof(
  g: Graphics,
  b: Building,
  d: FlatDeck,
  alpha: number,
  snow: boolean,
) {
  const form = b.archetypeId.slice("synagogue-".length);
  const trim = b.fasciaColor!,
    skin = snow ? 0xe6f1ef : trim,
    gold = 0xe6ad51,
    stone = 0xead6af;
  const at = (x: number, y: number, z: number) => ({
    x: b.x + x * b.cellSize,
    y: b.y + y * b.cellSize,
    z: d.z + z,
  });
  const face = (points: ReturnType<typeof at>[], tone: number) =>
    drawWorldPoly(g, points, tone, alpha);
  // A wing can split one sanctuary roof across several decks. Draw on
  // the last overlapping deck in painter order, while the central bearing remains.
  function covers(x: number, y: number, w: number, h: number) {
    const x1 = x + w - 1,
      y1 = y + h - 1;
    let area = 0;
    let owner: FlatDeck | undefined;
    for (const r of flatRoofDecks(b).decks) {
      if (r.floor !== d.floor) continue;
      const overlap =
        Math.max(0, Math.min(r.gx1, x1) - Math.max(r.gx0, x) + 1) *
        Math.max(0, Math.min(r.gy1, y1) - Math.max(r.gy0, y) + 1);
      if (!overlap) continue;
      area += overlap;
      if (!owner || r.x1 + r.y1 >= owner.x1 + owner.y1) owner = r;
    }
    // One missing edge panel can split an otherwise sound deck into loose
    // panels. Keep the raised roof while its centre and bearing area remain.
    const cx = x + Math.floor(w / 2), cy = y + Math.floor(h / 2);
    return owner === d && (area === w * h || (area >= w * h * .89 &&
      flatRoofDecks(b).decks.some(r => r.floor === d.floor &&
        r.gx0 <= cx && cx <= r.gx1 && r.gy0 <= cy && cy <= r.gy1)));
  }

  function dome(
    x: number,
    y: number,
    r: number,
    profile: [number, number, number][],
  ) {
    const ring = (z: number, radius: number) =>
      Array.from({ length: 16 }, (_, i) => {
        const a = (i * Math.PI) / 8;
        return at(
          x + r * radius * Math.cos(a),
          y + r * radius * Math.sin(a),
          z,
        );
      });
    let lower = ring(0, 1);
    for (const [z, radius, color] of profile) {
      const upper = ring(z, radius);
      for (let j = 0; j < 16; j++) {
        const i = (j + 10) % 16,
          k = (i + 1) % 16;
        const light = 0.92 + 0.23 * Math.cos(((i + 0.5) * Math.PI) / 8 + 1.1);
        face([lower[i]!, lower[k]!, upper[k]!, upper[i]!], shade(color, light));
        if (form === "byzantine") {
          // Interpolate on each facet so the ribs meet across changes of slope.
          const point = (u: number, t: number) => {
            const mix = (v: "x" | "y" | "z") =>
              (lower[i]![v] * (1 - u) + lower[k]![v] * u) * (1 - t) +
              (upper[i]![v] * (1 - u) + upper[k]![v] * u) * t;
            return { x: mix("x"), y: mix("y"), z: mix("z") };
          };
          if (color === skin) {
            face(
              [point(0, 0), point(0.07, 0), point(0.07, 1), point(0, 1)],
              shade(gold, light),
            );
          } else if (color === 0x995438) {
            for (const x of [0.27, 0.73]) {
              for (const [r, c] of [
                [0.21, stone],
                [0.15, 0x25445e],
              ] as const)
                face(
                  [
                    point(x - r, 0.07),
                    point(x - r, 0.62),
                    point(x - r * 0.68, 0.81),
                    point(x, 0.91),
                    point(x + r * 0.68, 0.81),
                    point(x + r, 0.62),
                    point(x + r, 0.07),
                  ],
                  c,
                );
              face(
                [
                  point(x - 0.036, 0.1),
                  point(x - 0.036, 0.75),
                  point(x + 0.036, 0.75),
                  point(x + 0.036, 0.1),
                ],
                gold,
              );
            }
          }
        }
      }
      lower = upper;
    }
    face(lower, gold);
  }
  if (form === "moorish" && d.floor === 2) {
    for (const x of [0, 7])
      if (covers(x, 6, 2, 2))
        dome(x + 1, 7, 0.98, [
          [0.22, 1, stone],
          [0.28, 0.78, gold],
          [0.62, 0.78, trim],
          [0.7, 0.94, gold],
          [1.59, 1.03, skin],
          [2.3, 0.85, skin],
          [3.12, 0.25, skin],
          [3.49, 0.08, gold],
          [4.02, 0.04, gold],
        ]);
  }
  if (form === "byzantine" && covers(1, 1, 7, 7))
    dome(4.5, 4.5, 3.38, [
      [0.21, 1, stone],
      [0.29, 0.94, gold],
      [1.47, 0.94, 0x995438],
      [1.54, 1, stone],
      [1.67, 1, trim],
      [1.74, 1, gold],
      [2.13, 0.95, skin],
      [2.65, 0.8, skin],
      [3.27, 0.55, skin],
      [3.62, 0.21, skin],
      [3.7, 0.21, gold],
      [3.76, 0.14, stone],
      [4.12, 0.14, trim],
      [4.19, 0.17, gold],
      [4.46, 0.04, gold],
    ]);
  if (form === "classical" && covers(2, 1, 7, 7))
    dome(5.5, 4.5, 3.32, [
      [0.32, 1, stone],
      [0.48, 0.96, trim],
      [1.14, 0.78, skin],
      [1.58, 0.44, skin],
      [1.72, 0.13, skin],
      [1.87, 0.12, gold],
    ]);
  if (form !== "modern" && form !== "campus") return;

  const tent = form === "modern";
  const width = tent ? 9 : 7;
  if (!covers(0, 0, width, 8)) return;
  // Pleated plates on the school campus, a tapered glass lantern on the modern hall.
  const n = tent ? 10 : 6;
  const point = (i: number, t: number) => {
    const x = (width * i) / n;
    return at(
      tent ? x + (4.5 - x) * t * 0.58 : x,
      t * 8,
      tent
        ? 0.28 + Math.min(i, n - i) * (0.44 + 0.36 * t)
        : i % 2
          ? 1.61
          : 0.28,
    );
  };
  if (tent) {
    face([at(9, 0, 0), at(9, 8, 0), point(n, 1), point(n, 0)], 0xa2b5bf);
    face([at(0, 0, 0), at(0, 8, 0), point(0, 1), point(0, 0)], 0xd6dfdc);
  }
  for (let i = 0; i < n; i++) {
    const a = point(i, 0),
      f = point(i + 1, 0);
    face([a, f, { ...f, z: d.z }, { ...a, z: d.z }], trim);
  }
  for (let i = 0; i < n; i++) {
    const a = point(i, 0),
      c = point(i, 1),
      e = point(i + 1, 1),
      f = point(i + 1, 0);
    face(
      [a, c, e, f],
      tent
        ? i === 4 || i === 5
          ? 0x81cbdb
          : shade(snow ? skin : 0xe6e6dc, 1 - i * 0.035)
        : shade(skin, i % 2 ? 0.81 : 1.22),
    );
    face([c, e, { ...e, z: d.z }, { ...c, z: d.z }], tent ? 0x52869b : stone);

    face([a, c, point(i + 0.054, 1), point(i + 0.054, 0)], tent ? trim : stone);
    face([c, e, { ...e, z: e.z - 0.105 }, { ...c, z: c.z - 0.105 }], stone);
  }
}
