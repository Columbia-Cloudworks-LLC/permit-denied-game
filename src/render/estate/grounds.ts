import { Graphics, type Container } from "pixi.js";
import type { Town } from "../../world/town";
import { drawGroundPoly, drawWorldPoly, drawIsoBox } from "../drawIso";
import { shade } from "../palette";
import { gate, wing, coach, style, type Style } from "./style";

// Recognise the authored ensemble by its two lodges and wings, not the
// origin of the county. The site may be translated in the yard and its
// principal building can be a statehouse. Never paint a full park around
// an individual catalogue bay or a neighbouring standalone building.
export function estateOrigin(town: Town) {
  const west = town.buildings.find((b) => b.archetypeId === coach);
  if (!west) return;
  const x = west.x - 8,
    y = west.y - 36;
  const at = (id: string, u: number, v: number) =>
    town.buildings.some(
      (b) =>
        b.archetypeId === id &&
        Math.abs(b.x - x - u) < 0.01 &&
        Math.abs(b.y - y - v) < 0.01,
    );
  if (
    at(wing, 8, 18) &&
    at(wing, 46, 18) &&
    at(gate, 33, 42) &&
    at(gate, 33, 4)
  )
    return { x, y, key: style(west)! };
}
export function grounds(root: Container, town: Town, snow: boolean) {
  const site = estateOrigin(town);
  if (!site) return;
  garden(
    root.addChild(new Graphics()),
    site.x,
    site.y,
    site.key,
    snow,
    town.look === "autumn",
  );
}

function garden(
  g: Graphics,
  X: number,
  Y: number,
  key: Style,
  snow: boolean,
  fall: boolean,
) {
  const dry = key === "villa",
    wild = key === "alpine",
    formal = key === "atlantic",
    south = key === "south";
  const grass = snow
    ? 0xd7dedb
    : dry
      ? 0xb7a077
      : wild
        ? 0x667446
        : fall
          ? 0x999448
          : 0x738b48;
  const leaf = snow ? 0x87988c : dry ? 0x607751 : wild ? 0x2b533b : 0x386138;
  const pave = snow
    ? 0xc0caca
    : dry
      ? 0xd29e70
      : formal
        ? 0xc6b388
        : wild
          ? 0x998a75
          : 0xc7baa1;
  const shadeBed = shade(grass, 0.57),
    stone = shade(pave, 1.18);
  const rect = (x: number, y: number, w: number, d: number, c: number, a = 1) =>
    drawGroundPoly(g, X + x, Y + y, w, d, c, a);
  const poly = (pts: number[][], c: number, a = 1) =>
    drawWorldPoly(
      g,
      pts.map(([x, y]) => ({ x: X + x!, y: Y + y!, z: 0 })),
      c,
      a,
    );
  const disk = (
    x: number,
    y: number,
    w: number,
    d: number,
    c: number,
    count = 32,
    jitter = 0,
  ) => {
    const pts = Array.from({ length: count }, (_, i) => {
      const t = (i * Math.PI * 2) / count,
        q = 1 + jitter * (Math.sin(t * 3) + 0.54 * Math.sin(t * 5 + 0.62));
      return [x + w * q * Math.cos(t), y + d * q * Math.sin(t)];
    });
    poly(pts, c);
  };
  function border(x: number, y: number, w: number, d: number) {
    rect(x - 0.33, y - 0.12, w + 0.33, d + 0.23, 0x1d3524, 0.42);
    drawIsoBox(
      g,
      X + x,
      Y + y,
      w,
      d,
      0,
      0.31,
      shade(leaf, snow ? 1.48 : 1.27),
      shade(leaf, 0.75),
      leaf,
    );
  }
  function bed(x: number, y: number, w: number, d: number) {
    rect(x - 0.22, y - 0.22, w + 0.44, d + 0.44, stone);
    rect(x, y, w, d, shadeBed);
    for (const v of [y, y + d - 0.38]) border(x, v, w, 0.38);
    for (const u of [x, x + w - 0.38]) border(u, y, 0.38, d);
    rect(x + 0.58, y + 0.58, w - 1.16, d - 1.16, shade(grass, 1.18));
    if (south) {
      disk(x + w / 2, y + d / 2, w * 0.39, d * 0.36, leaf, 20);
      disk(x + w / 2, y + d / 2, w * 0.325, d * 0.28, shade(grass, 1.11), 20);
    } else if (formal) {
      poly(
        [
          [x + 0.6, y + d / 2],
          [x + w / 2, y + 0.5],
          [x + w - 0.6, y + d / 2],
          [x + w / 2, y + d - 0.5],
        ],
        leaf,
      );
      disk(x + w / 2, y + d / 2, w * 0.2, d * 0.19, shadeBed, 12);
    }
    for (let i = 0; i < 10; i++) {
      const t = i * 2.4;
      const u = x + w * (0.5 + 0.28 * Math.cos(t)),
        v = y + d * (0.5 + 0.21 * Math.sin(t));
      disk(u, v, 0.46, 0.37, i % 2 ? leaf : shade(leaf, 1.18), 6);
      disk(
        u + 0.03,
        v - 0.08,
        0.24,
        0.19,
        snow
          ? 0xe9eae7
          : i % 2
            ? dry
              ? 0xf49852
              : 0xfbe3c1
            : fall
              ? 0xd8863e
              : 0xbc5963,
        6,
      );
    }
  }
  // Graded planting borders and alternating mowing passes, with a clear
  // sightline from the south entrance to the steps and the water garden.
  rect(0.6, 0.85, 70.3, 52.85, shadeBed);
  rect(1.1, 1.26, 69.3, 51.9, grass);
  for (let i = 0; i < 13; i++)
    rect(
      1.1 + i * 5.3,
      1.3,
      2.57,
      51.8,
      0xf5ebb4,
      snow ? 0.02 : dry ? 0.035 : 0.068,
    );
  for (const side of [1.2, 69.1]) {
    border(side, 1.4, 1.16, 25);
    border(side, 29.4, 1.16, 23.55);
  }
  for (const j of [1.27, 51.97]) {
    border(1.22, j, 28, 1.04);
    border(40.7, j, 29.48, 1.04);
  }
  // Two sweeping carriage lanes around the planted oval, joined at both lodges.
  const axis = 32.6;
  function drive(x: number, y: number, w: number, d: number) {
    rect(x - 0.23, y - 0.23, w + 0.46, d + 0.46, shade(pave, 0.61));
    rect(x, y, w, d, pave);
    if (w > d)
      for (const v of [y + 0.14, y + d - 0.26]) rect(x, v, w, 0.12, stone);
    else for (const u of [x + 0.14, x + w - 0.26]) rect(u, y, 0.12, d, stone);
  }
  drive(30.6, 1.1, 9.3, 10.8);
  drive(8.1, 26.3, 51.8, 2.45);
  drive(8, 25.9, 6.7, 18.4);
  drive(55.7, 25.9, 5.3, 18.4);
  drive(8, 42.25, 53, 2.92);
  drive(29.2, 39, 11.55, 14.5);
  drive(25.3, 14.1, 14.6, 13.65);
  drive(7.36, 17.34, 10.5, 9.3);
  drive(45.4, 17.34, 10.45, 9.3);
  for (const [x, y] of [
    [12, 26],
    [50, 26],
    [33, 14],
    [30, 42],
    [41, 42],
  ] as const)
    for (let i = 0; i < 6; i++)
      rect(x + i * 0.34, y, 0.045, 0.72, shadeBed, 0.62);
  const round = (k: number, c: number) => {
    if (key === "prairie")
      rect(axis - 11.3 * k, 31.9 - 7.35 * k, 22.6 * k, 14.7 * k, c);
    else disk(axis, 31.9, 11.55 * k, 7.4 * k, c, 48, wild ? 0.064 : 0);
  };
  for (const [k, col] of [
    [1.04, shadeBed],
    [1.02, stone],
    [0.99, pave],
    [0.73, stone],
    [0.69, shadeBed],
    [0.65, grass],
  ] as const)
    round(k, col);
  // A shallow reflecting rill lies flush with the stone apron. Its borders
  // break up the reflection and leave the existing approach driveable.
  function rill(
    x: number,
    y: number,
    rx: number,
    ry: number,
    natural: boolean,
  ) {
    const shape = (t: number, c: number) => {
      if (natural || south)
        disk(x, y, t * rx, t * ry, c, 50, natural ? 0.115 : 0);
      else if (formal || dry) {
        rect(x - rx * t, y - ry * t, 2 * rx * t, 2 * ry * t, c);
        for (const v of [-1, 1])
          disk(x + v * rx * t, y, t * ry * 0.43, t * ry * 0.68, c);
      } else rect(x - rx * t, y - ry * t, 2 * rx * t, 2 * ry * t, c);
    };
    shape(1.19, shadeBed);
    shape(1.13, natural ? leaf : stone);
    shape(1.015, 0x3c4f47);
    shape(1, snow ? 0xa1b9bf : dry ? 0x328d93 : wild ? 0x47746c : 0x56858a);
    shape(0.77, snow ? 0xbed4d9 : dry ? 0x50b3b3 : wild ? 0x4e8881 : 0x6b9ea1);
    for (let i = 0; i < 21; i++)
      rect(
        x + rx * 0.64 * Math.sin(i * 2.7) - 0.27,
        y + ry * 0.56 * Math.cos(i * 2),
        0.25 + (i % 4) * 0.34,
        0.086,
        0xd6eeee,
        0.72,
      );
  }
  // The forward sweep has a continuous coping and a radial stone joint
  // around the carriage circle. Leave space by both driveway mouths.
  if (key !== "prairie" && !wild)
    for (let i = 0; i < 54; i++) {
      const t = (i * Math.PI) / 27;
      if (Math.abs(Math.sin(t)) > 0.97) continue;
      const p = (k: number, a: number) => [
        axis + 11.55 * k * Math.cos(a),
        31.9 + 7.4 * k * Math.sin(a),
      ];
      poly(
        [p(0.74, t), p(0.99, t), p(0.99, t + 0.004), p(0.74, t + 0.004)],
        0x735b44,
        0.44,
      );
    }
  rill(axis, 31.9, 4.3, 1.75, wild);
  for (let j = 0; j < 2; j++) {
    const q = j ? 1 : -1;
    for (let i = 0; i < 9; i++) {
      const angle = (i - 4) * 0.187;
      const u = axis + q * (dry ? 6.33 : 5.84) * Math.cos(angle),
        v = 31.9 + 3.74 * Math.sin(angle);
      const radius = wild ? 0.36 : dry ? 0.27 : 0.48;
      disk(u - 0.14, v, radius + 0.14, radius + 0.09, shadeBed, 8);
      disk(u, v, radius, radius, shade(leaf, 1.24), 9);
      disk(
        u + 0.04,
        v - 0.05,
        radius * 0.58,
        radius * 0.58,
        snow
          ? stone
          : south
            ? i % 2
              ? 0xd76377
              : 0xf9e3cd
            : dry
              ? 0xb5bf7d
              : shade(leaf, 1.54),
        7,
      );
    }
  }
  // Long rear vista, framed by a low terrace and opposing walks.
  drive(7, 11.6, 55, 1.2);
  if (wild) {
    rill(51.5, 7.2, 9.1, 3.3, true);
    rill(15.8, 7.4, 8.6, 3.2, true);
  } else {
    for (const u of [6.3, 42.5]) {
      bed(u, 4.1, 8.4, 5.9);
      bed(u + 10.1, 4.1, 8.3, 5.9);
    }
  }
  for (const u of [16.6, 45.8]) bed(u, 31.15, 4.5, 7.7);
  for (const u of [19.1, 41.2]) bed(u, 15.9, 4.6, 8.6);
  for (const u of [7.4, 44.6]) {
    if (dry || key === "prairie") rill(u + 8, 48.6, 6.7, 1.66, false);
    else bed(u, 46.26, 15.9, 4.58);
  }
  // Low clusters on the two flanks. Existing mature trees, lamps, shrubs
  // and vehicles keep their world poses and own all large vertical accents.
  for (let i = 0; i < 71; i++) {
    const u = (i % 2 ? 64.9 : 4.74) + 1.1 * Math.sin(i * 1.46),
      v = 3.1 + ((i * 7.92) % 46);
    const r = 0.43 + 0.29 * (1 + Math.sin(1.07 * i));
    disk(u - 0.2, v + 0.09, r * 1.28, r, shadeBed, 8);
    disk(u, v, r, r * 0.83, leaf, 8);
    disk(
      u + 0.15,
      v - 0.12,
      r * 0.77,
      r * 0.6,
      snow ? 0xdce2db : fall && i % 3 === 0 ? 0xb67b36 : shade(leaf, 1.39),
      7,
    );
  }
}
