import type { Graphics } from "pixi.js";
import { FLOOR_Z } from "../../game/constants";
import type { Building, Cell, InteriorFixture } from "../../structure/types";
import { DetailPen } from "../facadeDetails";
import { drawTopCap } from "../drawIso";
import { fixturePen } from "../homeInterior";
import { shade } from "../palette";
import { address } from "../homeStyles";
import {
  office,
  pump,
  hall,
  exchange,
  storage,
  works,
  steel,
  cream,
  copper,
  terra,
  dark,
  zinc,
  amber,
  marine,
  has,
  accent,
} from "./style";

export function floor(g: Graphics, b: Building, x: number, y: number, z: number, alpha: number) {
  const cs = b.cellSize,
    id = b.archetypeId,
    tech = id === exchange || id === hall;
  const mark = (i: number, j: number, w: number, d: number, col: number, a = 1) =>
    drawTopCap(g, b.x + (x + i) * cs, b.y + (y + j) * cs, w * cs, d * cs, z, col, alpha * a);
  const tile =
    id === pump
      ? 0x965e49
      : tech
        ? 0xadb7b5
        : id === storage
          ? 0x8b8578
          : id === works && x >= 6
            ? 0xcca572
            : 0x728387;
  mark(0, 0, 1.005, 1.005, shade(tile, 0.95 + address(b, x + y * 37) * 0.09));
  const steps = tech || id === pump ? 3 : 1;
  for (let i = 0; i < steps; i++) {
    mark(i / steps, 0, 0.015, 1, dark, 0.37);
    mark(0, i / steps, 1, 0.016, dark, 0.37);
  }
  if (id === hall) {
    if (y === 2 || y === 5) {
      mark(0, 0.25, 1, 0.51, steel);
      for (let i = 0; i < 12; i++) mark(i / 12, 0.28, 0.037, 0.44, dark);
      mark(0, 0.81, 1, 0.048, amber);
    }
    if (x === 0 || x === 11) mark(0.5, 0, 0.055, 1, amber);
    if (y === 7 && x >= 1 && x < 3) for (let i = 0; i < 6; i++) mark(i / 6, 0.77, 0.072, 0.2, amber);
  } else if (id === exchange) {
    if (y === 0 || y === 5) mark(0, 0.42, 1, 0.06, 0x4a8293);
  } else if (id === storage) {
    if (x % 3 === 0) mark(0, 0, 0.056, 1, dark);
    if (y === 2) {
      mark(0, 0.83, 1, 0.105, steel);
      mark(0, 0.86, 1, 0.035, zinc);
    }
    for (let j = 0; j < 3; j++) mark(0.21 + j * 0.17, 0.14, 0.048, 0.63, steel, 0.18);
  } else if (id === pump) {
    if (x === 2) {
      mark(0, 0, 0.19, 1, steel);
      for (let k = 0; k < 9; k++) mark(0.01, k / 9, 0.17, 0.04, dark);
    }
    if (x === 0 || x === 3) mark(x === 0 ? 0.17 : 0.8, 0, 0.052, 1, amber);
  } else if (id === office && x >= 3 && y >= 1 && y <= 2) {
    // A patterned runner ends at the glazed entrance.
    mark(0, 0, 1, 1, 0x425661);
    for (let k = 0; k < 6; k++) mark(0.06 + k * 0.16, 0, 0.02, 1, 0x4c666c);
    if (x === 3) mark(0.09, 0, 0.033, 1, amber);
  } else if (y === b.d - 1) {
    mark(0.04, 0.31, 0.92, 0.65, x === Math.floor(b.w / 2) ? steel : shade(tile, 0.91));
  }
}
export function lining(g: Graphics, b: Building, c: Cell, alpha: number) {
  const n = c.exterior.north,
    s = b.cellSize,
    id = b.archetypeId;
  const p = new DetailPen(
    g,
    (u, z, v = 0) => ({
      x: b.x + c.gx * s + (n ? u * s : 0.16 + v),
      y: b.y + c.gy * s + (n ? 0.16 + v : u * s),
      z: c.floor * FLOOR_Z + z * (1 - (c.sag * 0.38) / FLOOR_Z),
    }),
    alpha,
    1,
  );
  const k = n ? c.gx : c.gy;
  p.rect(0, 0.12, 1, 2.22, id === hall ? 0x839599 : id === storage ? 0xa1aaa6 : 0xe0d4b8);
  p.rect(0, 0.14, 1, 0.59, id === pump ? copper : id === exchange ? 0x764e3e : steel, 0.057);
  p.box(0, 0.06, 2.08, 1, 0.099, 0.131, dark);
  if (id === storage) {
    for (let j = 0; j < 6; j++) p.rect(j / 6, 0.19, 0.02, 1.86, steel, 0.085);
    p.box(0, 0.07, 1.19, 1, 0.092, 0.11, zinc);
  } else if (id === exchange || id === hall || id === pump) {
    for (const j of [0, 1]) p.box(0, 0.07, 1.68 + j * 0.21, 1, 0.134, 0.088, j === 1 ? terra : marine);
    if (k % 2 === 0) {
      p.box(0.19, 0.08, 0.49, 0.56, 0.185, 0.966, steel);
      p.rect(0.21, 0.55, 0.51, 0.834, zinc, 0.274);
      for (let i = 0; i < 3; i++)
        p.rect(0.255 + i * 0.109, 1.21, 0.067, 0.082, i === 1 ? amber : dark, 0.29);
      p.box(0.44, 0.088, 1.41, 0.081, 0.095, 0.57, cream);
    }
  } else {
    if (k % 3 === 1) {
      p.box(0.11, 0.082, 1, 0.81, 0.065, 0.71, steel);
      p.rect(0.15, 1.06, 0.734, 0.59, 0xf4edcf, 0.158);
      for (let j = 0; j < 4; j++) p.rect(0.224 + j * 0.149, 1.12, 0.084, 0.13 + j * 0.086, marine, 0.164);
    } else {
      p.rect(0.097, 0.811, 0.807, 1.051, dark, 0.07);
      for (let j = 0; j < 3; j++) p.rect(0.135 + j * 0.245, 0.89, 0.213, 0.883, 0x7fa5ab, 0.083);
    }
  }
  if (id === office) {
    // Modular built-ins leave with their wall cell. The centre stays clear for the desk.
    const col = accent(b);
    if (n && k < 4) {
      p.box(0.06, 0.12, 0.16, 0.91, 0.48, 0.66, 0x987052);
      p.box(0.04, 0.095, 0.82, 0.96, 0.54, 0.086, cream);
      for (let i = 0; i < 3; i++) {
        p.rect(0.09 + i * 0.29, 0.23, 0.271, 0.491, col, 0.612);
        p.rect(0.137 + i * 0.29, 0.605, 0.135, 0.023, zinc, 0.63);
      }
      if (k === 2 || k === 3) {
        p.box(0.25, 0.22, 0.9, 0.41, 0.296, 0.13, zinc);
        p.box(0.16, 0.27, 1.023, 0.63, 0.1, 0.463, dark);
        p.rect(0.2, 1.063, 0.55, 0.369, b.powerOut ? dark : 0x5796a6, 0.382);
      } else
        for (let i = 0; i < 4; i++)
          p.box(0.16 + i * 0.12, 0.18, 0.9, 0.106, 0.286, 0.26 + 0.035 * i, i % 2 ? terra : marine);
    } else if (k !== 0) {
      p.box(0.032, 0.13, 0.16, 0.933, 0.611, 0.292, steel);
      p.box(0.032, 0.13, 0.45, 0.933, 0.638, 0.177, col);
      p.box(0.034, 0.149, 0.621, 0.933, 0.176, 0.414, col);
      p.box(0.048, 0.163, 0.57, 0.092, 0.598, 0.209, 0xad784e);
    }
  }
  p.box(0, 0.064, 0.19, 0.067, 0.137, 1.94, id === pump ? terra : steel);
}
type Box = ReturnType<typeof fixturePen>["box"];
function cabinets(box: Box, tele: boolean, power: boolean) {
  // Twin rows on a plinth in the hall, individual distribution frames in the exchange.
  const rows = tele ? 5 : 3,
    cols = tele ? 1 : 2;
  box(0, 0, 1, 1, 0, 0.069, steel);
  for (let j = 0; j < rows; j++)
    for (let k = 0; k < cols; k++) {
      const u = k / cols + 0.02,
        v = (j + 0.04) / rows,
        w = tele ? 0.945 : 0.45,
        d = 0.932 / rows;
      box(u, v, w, d, 0.068, 0.84, tele ? 0xb9a98c : dark);
      box(u + 0.02, v + 0.009, w - 0.04, d - 0.025, 0.91, 0.024, steel);
      for (let i = 0; i < 6; i++) {
        const h = 0.13 + i * 0.119;
        box(u + 0.04, v + d - 0.009, w - 0.087, 0.015, h, 0.069, tele ? 0x554642 : 0x50616a);
        box(u + w - 0.025, v + 0.011, 0.036, d - 0.03, h, 0.058, tele ? 0x735746 : 0x3e505c);
        if (power) box(u + 0.055, v + d + 0.006, 0.044, 0.009, h + 0.012, 0.024, i % 3 ? 0x73e4bc : amber);
      }
      box(u + 0.009, v + d - 0.012, 0.037, 0.019, 0.18, 0.67, tele ? terra : marine);
    }
  for (const i of [0.18, 0.69]) box(i, 0, 0.051, 1, 0.95, 0.042, tele ? amber : zinc);
  for (const i of [0.06, 0.9]) box(0.12, i, 0.698, 0.031, 0.933, 0.09, steel);
  box(0.293, 0, 0.216, 1, 0.947, 0.075, tele ? copper : marine);
}
// Split-case pump, suction flanges, ribbed motor and gate wheel. All coordinates
// are local to this fixture, so thrust, crush and drop use its own pose.
function pumpSet(g: Graphics, f: InteriorFixture, z: number, alpha: number, box: Box) {
  box(0.04, 0, 0.92, 1, 0, 0.18, 0x979383);
  box(0.126, 0.15, 0.75, 0.706, 0.16, 0.126, steel);
  box(0.25, 0.05, 0.49, 0.352, 0.28, 0.395, marine);
  for (let k = 0; k < 6; k++) box(0.22, 0.064 + k * 0.054, 0.55, 0.017, 0.277, 0.429, 0x407e8a);
  box(0.4, 0.39, 0.19, 0.183, 0.42, 0.138, amber);
  box(0.19, 0.537, 0.62, 0.222, 0.27, 0.463, copper);
  box(0.12, 0.533, 0.76, 0.236, 0.474, 0.063, 0x6ea18f);
  box(0.33, 0.744, 0.34, 0.237, 0.34, 0.222, marine);
  for (const v of [0.783, 0.91]) box(0.274, v, 0.452, 0.034, 0.289, 0.317, steel);
  box(0.12, 0.571, 0.23, 0.126, 0.51, 0.456, 0x548488);
  box(0.061, 0.55, 0.348, 0.165, 0.82, 0.094, steel);
  box(0.186, 0.611, 0.075, 0.047, 0.875, 0.136, terra);
  const p = new DetailPen(
    g,
    (u, h, v = 0) => {
      const i = (u - 0.5) * f.w,
        j = (v - 0.5) * f.d,
        a = Math.cos(f.heading),
        b = Math.sin(f.heading);
      return {
        x: f.x + f.w * 0.5 + i * a - j * b,
        y: f.y + f.d * 0.5 + i * b + j * a,
        z: z + h * f.h * (1 - f.pose.crush * 0.4),
      };
    },
    alpha,
    1,
  );
  for (const radius of [0.213, 0.146])
    p.world(
      Array.from({ length: 14 }, (_, i) =>
        p.point(
          0.23 + radius * Math.cos((i * Math.PI) / 7),
          1,
          0.633 + 0.084 * (radius / 0.213) * Math.sin((i * Math.PI) / 7),
        ),
      ),
      radius > 0.2 ? terra : steel,
    );
  p.box(0.061, 0.626, 0.99, 0.338, 0.016, 0.025, terra);
  p.box(0.226, 0.55, 0.99, 0.032, 0.151, 0.025, terra);
}
function stored(box: Box, kind: string, n: number) {
  if (kind === "partition") {
    box(0, 0, 1, 1, 0, 1, 0x969e9b);
    for (let i = 0; i < 14; i++) box(0.95, i / 14, 0.17, 0.014, 0.019, 0.957, 0x666865);
    for (const j of [0.08, 0.52, 0.95]) box(0.087, 0, 1.18, 1, j, 0.046, steel);
    return;
  }
  if (kind === "shelf") {
    for (const i of [0.03, 0.91]) for (const j of [0, 0.955]) box(i, j, 0.057, 0.03, 0, 1, steel);
    for (let k = 0; k < 3; k++) {
      box(0, 0, 1, 1, k * 0.32, 0.055, zinc);
      for (let v = 0; v < 3; v++)
        if ((k + v + n) % 6 !== 0) {
          box(
            0.09,
            0.03 + v * 0.31,
            0.844,
            0.252,
            k * 0.32 + 0.069,
            0.195,
            [marine, 0xc6905f, copper, 0xe5c388][(n + k + v) % 4]!,
          );
          box(0.091, 0.03 + v * 0.31, 0.844, 0.252, k * 0.32 + 0.251, 0.029, cream);
        }
    }
    return;
  }
  box(0, 0, 1, 1, 0, 0.144, 0x9a6737);
  if (n === 1) {
    box(0.04, 0.069, 0.78, 0.69, 0.14, 1.42, zinc);
    box(0.08, 0.749, 0.69, 0.035, 0.249, 1.199, cream);
    box(0.15, 0.788, 0.045, 0.037, 0.62, 0.462, steel);
    box(0.08, 0.786, 0.69, 0.024, 1.154, 0.028, steel);
  } else if (n === 2) {
    box(0.05, 0.03, 0.91, 0.92, 0.15, 0.41, 0x5f786a);
    box(0.054, 0.041, 0.91, 0.239, 0.55, 0.54, copper);
    for (const x of [0.08, 0.77]) box(x, 0.243, 0.15, 0.68, 0.513, 0.338, copper);
    for (const x of [0.25, 0.5]) box(x, 0.284, 0.238, 0.562, 0.55, 0.127, 0xa6ae80);
  } else
    for (let i = 0; i < 2; i++)
      for (let j = 0; j < 2; j++)
        for (let k = 0; k < ((i + j + n) % 2 ? 1 : 2); k++) {
          const a = 0.026 + i * 0.49,
            d = 0.018 + j * 0.482,
            h = 0.139 + k * 0.431;
          box(a, d, 0.438, 0.458, h, 0.422, k ? 0xc6965a : 0xd8ab76);
          box(a + 0.176, d, 0.068, 0.46, h, 0.437, cream);
          box(a + 0.023, d + 0.46, 0.121, 0.012, h + 0.214, 0.131, 0xf8f2d9);
        }
}

function dispatch(box: Box, kind: string, color: number, on: boolean) {
  if (kind === "counter" || kind === "filing-cabinet") {
    box(0.01, 0.01, 0.98, 0.96, 0, 0.91, color);
    const count = kind === "counter" ? 4 : 7;
    for (let i = 0; i < count; i++) {
      if (kind === "counter") box(0.014 + i * 0.25, 0.962, 0.23, 0.038, 0.053, 0.8, 0xb67f54);
      else
        for (let k = 0; k < 3; k++) {
          box(0.981, (i + 0.04) / count, 0.044, 0.917 / count, k * 0.295 + 0.019, 0.266, zinc);
          box(1.024, (i + 0.376) / count, 0.044, 0.27 / count, k * 0.295 + 0.2, 0.034, steel);
        }
    }
    box(0, 0, 1, 1, 0.91, 0.08, cream);
    if (kind === "counter") {
      box(0.27, 0.25, 0.21, 0.52, 1, 0.027, zinc);
      box(0.72, 0.31, 0.105, 0.28, 1, 0.49, steel);
      box(0.692, 0.23, 0.159, 0.39, 1.46, 0.058, dark);
    }
  } else {
    for (const x of [0.04, 0.89]) box(x, 0.03, 0.071, 0.55, 0.014, 0.697, steel);
    box(0.006, 0.016, 0.98, 0.632, 0.69, 0.111, 0xc29062);
    box(0.094, 0.099, 0.34, 0.131, 0.786, 0.098, dark);
    box(0.067, 0.116, 0.41, 0.052, 0.837, 0.414, dark);
    box(0.092, 0.169, 0.358, 0.023, 0.877, 0.321, on ? 0x6498a4 : steel);
    box(0.15, 0.424, 0.299, 0.122, 0.801, 0.055, steel);
    box(0.628, 0.168, 0.273, 0.339, 0.809, 0.033, cream);
    for (let i = 0; i < 3; i++) box(0.67, 0.224 + i * 0.076, 0.135, 0.026, 0.84, 0.012, marine);
    box(0.342, 0.68, 0.329, 0.231, 0.322, 0.126, color);
    box(0.347, 0.861, 0.321, 0.067, 0.347, 0.518, color);
    box(0.469, 0.767, 0.046, 0.065, 0, 0.353, dark);
  }
}
export function fixture(g: Graphics, b: Building, f: InteriorFixture, z: number, alpha: number) {
  if (b.archetypeId === "ccgt-hall" && f.kind === "machine") {
    const { box } = fixturePen(g, f, z, alpha);
    const generator = f.h < 1.4;
    const color = generator ? amber : f.h > 1.6 ? marine : copper;
    box(0,0,1,1,0,.14,steel);
    box(.12,.12,.76,.76,.14,.19,dark);
    box(.43,-.06,.14,1.12,.39,.2,zinc);
    box(.13,.15,.74,.7,.29,.46,color);
    box(.22,.15,.56,.7,.75,.15,color);
    for (const y of [.17,.34,.51,.68,.81]) {
      box(.1,y,.8,.04,.32,.46,steel);
      box(.19,y,.62,.04,.78,.15,zinc);
    }
    box(.4,.88,.2,.1,.32,.35,amber);
    return true;
  }
  if (!has(b)) return false;
  const { box } = fixturePen(g, f, z, alpha),
    id = b.archetypeId;
  if (id === storage)
    stored(
      box,
      f.kind,
      Math.abs(Math.floor((f.x - b.x) / (3 * b.cellSize)) + Math.floor(address(b, 58) * 4)) % 4,
    );
  else if (id === pump) pumpSet(g, f, z, alpha, box);
  else if (f.kind === "shelf") stored(box, "shelf", 2);
  else if (id === hall || id === exchange) cabinets(box, id === exchange, !b.powerOut);
  else if (f.kind === "partition") return false;
  else dispatch(box, f.kind, accent(b), !b.powerOut);
  return true;
}
