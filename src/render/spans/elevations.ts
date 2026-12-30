import type { Graphics } from "pixi.js";
import { FLOOR_Z as H } from "../../game/constants";
import { cellPresent, type Building, type Cell } from "../../structure/types";
import type { WallSpan } from "../buildingSurfaces";
import { DetailPen as Pen } from "../facadeDetails";
import { wallLight } from "../lighting";
import { address } from "../homeStyles";
import { shade } from "../palette";
import {
  cold,
  freight,
  hub,
  store,
  recycle,
  steel,
  works,
  ink,
  iron,
  silver,
  cream,
  yellow,
  glass,
  oxide,
  garage,
  style,
  cross,
  louvre,
  doubleLight,
} from "./style";

interface Bay {
  p: Pen;
  id: string;
  seed: number;
  front: boolean;
  i: number;
  end: boolean;
  upper: boolean;
  wall: number;
  frame: number;
  edge: number;
  accent: number;
  detail: boolean;
}

// One insulated shutter is three independently breakable panels. Keep the
// plate, weather seal and visor within each panel's original horizontal span.
function dock(q: Bay, part: number, label: string) {
  const { p, frame, accent, id, detail } = q;
  const deep = id === freight || id === hub;
  const lip = id === hub ? 0.87 : deep ? 0.79 : id === works ? 0.31 : 0.54;
  const center = part === 1,
    x = part === 0 ? 0.25 : 0,
    w = center ? 1 : 0.75;
  const shadeColor = id === cold ? 0xbdd4d9 : id === recycle ? 0x36544c : id === steel ? 0x7895a5 : 0xa09783;
  p.rect(x, 0.09, w, 1.96, ink, 0.035);
  p.rect(x, 0.3, w, 1.48, shadeColor, 0.041);
  p.box(x, 0.048, 0.038, w, 0.29, 0.19, iron);
  if (detail) {
    for (let j = 0; j < 8; j++) p.rect(x, 0.342 + 0.181 * j, w, 0.026, shade(shadeColor, 0.68), 0.051);
    const left = center ? 0.13 : x + (part === 0 ? 0.237 : 0.033);
    p.rect(left, 0.932, center ? 0.74 : 0.48, 0.375, ink, 0.061);
    p.rect(left + 0.025, 0.977, center ? 0.69 : 0.43, 0.254, glass, 0.066);
    p.rect(left + 0.025, 1.124, center ? 0.69 : 0.43, 0.054, silver, 0.069);
    p.rect(x, 1.521, w, 0.253, shade(shadeColor, 0.71), 0.072);
    for (let j = 0; j < 3; j++) p.box(x + w * (0.03 + j / 3), 0.174, 0.236, w * 0.12, 0.157, 0.014, yellow);
  }
  if (!center) {
    const left = part === 0 ? 0.106 : 0.712;
    p.box(left, 0.04, 0.065, 0.187, 0.158, 1.846, ink);
    p.rect(left + 0.038, 0.182, 0.048, 1.681, iron, 0.208);
    p.box(left - 0.045, 0.16, 0.044, 0.274, 0.218, 0.394, 0x20272a);
    p.rect(left - 0.041, 0.233, 0.265, 0.056, yellow, 0.393);
    if (detail) {
      const side = part === 0 ? 0.014 : 0.919;
      p.box(side, 0.04, 0.76, 0.072, 0.107, 0.366, iron);
      p.rect(side + 0.006, 1.001, 0.065, 0.073, part === 0 ? 0xc44b2f : 0x8beab1, 0.16);
      p.poly(
        [
          [left, 1.466],
          [left + 0.126, 1.466],
          [left + 0.206, 1.978],
          [left + 0.013, 1.978],
        ],
        frame,
        0.172,
      );
      const sideP = p.plane((i, h, d = 0) => p.point(left + d, h, i), 1);
      sideP.poly(
        [
          [0, 1.388],
          [0.081, 1.388],
          [lip * 0.89, 1.971],
          [lip * 0.71, 1.971],
        ],
        frame,
        0.076,
      );
    }
  } else {
    p.rect(0, 1.508, 1, 0.458, frame, 0.083);
  }
  p.box(0, 0.022, 1.953, 1, lip, 0.096, accent);
  if (center) {
    p.box(0.146, lip - 0.014, 1.817, 0.708, 0.064, 0.399, frame);
    p.label(label, 1.865, 0.298, cream, lip + 0.057);
  }
  p.rect(0, 1.959, 1, 0.035, id === hub ? cream : yellow, lip + 0.037);
  if (detail) {
    p.box(0.06, 0.216, 2.051, 0.035, lip - 0.233, 0.018, silver);
    p.rect(0, 1.887, 1, 0.047, ink, 0.161);
  }
}

function lobby(q: Bay) {
  const { p, detail, accent } = q;
  p.rect(0.042, 0.031, 0.909, 1.947, ink, 0.071);
  p.rect(0.103, 0.146, 0.796, 1.722, 0x32606a, 0.081);
  p.rect(0.105, 1.024, 0.79, 0.715, glass, 0.083);
  if (detail) {
    p.rect(0.106, 1.57, 0.781, 0.064, cream, 0.085);
    p.rect(0.46, 0.158, 0.043, 1.701, silver, 0.098);
    p.box(0.532, 0.131, 0.621, 0.037, 0.056, 0.538, cream);
  }
  p.box(0.007, 0.018, 0.01, 0.981, 0.364, 0.1, silver);
  p.box(0, 0.021, 1.966, 1, 0.748, 0.131, accent);
}

// Low plinth and merchandise behind the glazing. These are display reflections
// on the pane. The room's movable stock is drawn separately on its actual slab.
function display(q: Bay, motor: boolean) {
  const { p, detail, seed, accent, i } = q;
  p.rect(0, 0.171, 1, 1.98, ink, 0.018);
  p.rect(0.035, 0.29, 0.93, 1.631, 0x254752, 0.025);
  p.rect(0.038, 1.411, 0.924, 0.483, 0x7dabae, 0.027);
  if (detail) {
    p.rect(0.047, 0.428, 0.901, 0.605, 0x946b46, 0.03);
    if (motor) {
      for (let k = 0; k < 3; k++) {
        p.box(0.118, 0.041, 0.449 + 0.174 * k, 0.71, 0.108, 0.147, ink);
        p.rect(0.242, 0.494 + 0.174 * k, 0.472, 0.034, silver, 0.154);
      }
      p.rect(0.17, 1.127, 0.626, 0.181, oxide, 0.123);
    } else {
      const wood = i % 3 === 1 ? 0xe5a04f : i % 3 ? 0xce6d50 : 0x509890;
      p.box(0.116, 0.038, 0.481, 0.761, 0.086, 0.433, wood);
      p.rect(0.164, 0.68, 0.234, 0.218, cream, 0.129);
      p.box(0.116, 0.115, 0.453, 0.761, 0.073, 0.191, shade(wood, 1.17));
      p.rect(0.78, 0.821, 0.024, 0.439, yellow, 0.149);
      p.poly(
        [
          [0.646, 1.148],
          [0.923, 1.148],
          [0.872, 1.403],
          [0.702, 1.403],
        ],
        0xffe1a1,
        0.156,
      );
    }
    const film = p.plane(p.point, 1, 0.27);
    film.poly(
      [
        [0.038, 0.32],
        [0.364, 0.32],
        [0.907, 1.89],
        [0.583, 1.89],
      ],
      0xdaeeed,
      0.198,
    );
    film.poly(
      [
        [0.423, 0.32],
        [0.49, 0.32],
        [0.956, 1.724],
        [0.956, 1.902],
      ],
      cream,
      0.199,
    );
    p.rect(0.051, 1.684, 0.911, 0.028, seed > 0.4 ? cream : silver, 0.197);
  }
  p.box(0, 0.06, 0.022, 1, 0.22, 0.266, 0x524539);
  p.box(0, 0.139, 0.259, 1, 0.184, 0.058, cream);
  p.rect(0.019, 0.275, 0.046, 1.653, cream, 0.2);
  p.rect(0, 1.466, 1, 0.051, iron, 0.211);
  p.box(0, 0.022, 1.916, 1, 0.627, 0.157, accent);
  p.rect(0, 2.027, 1, 0.067, cream, 0.659);
  if (detail && i % 3 === 0) p.box(0.041, 0.461, 0, 0.047, 0.044, 1.927, iron);
}

function loft(q: Bay) {
  const { p, detail, wall, edge, seed, upper, i } = q;
  p.rect(0, 0.048, 1, 2.285, wall);
  if (detail) {
    for (let j = 0; j < 4; j++) {
      const z = 0.166 + j * 0.119;
      p.rect(0, z, 1, 0.017, shade(wall, 0.68), 0.061);
      for (let k = 0; k < 2; k++)
        p.rect(0.04 + k * 0.457 + (j % 2) * 0.223, z, 0.021, 0.117, shade(wall, 1.28), 0.067);
    }
  }
  p.box(0, 0.03, 0, 0.126, 0.194, H, edge);
  p.box(0, 0.015, 2.11, 1, 0.15, 0.176, edge);
  if (upper || i % 2 === 0) {
    doubleLight(
      p,
      0.154,
      0.649,
      0.829,
      1.399,
      seed < 0.16 ? 0xcc9863 : seed < 0.42 ? 0x637e82 : 0x46616b,
      detail,
    );
    if (detail) {
      p.rect(0.149, 1.697, 0.83, 0.024, ink, 0.102);
      p.box(0.113, 0.068, 2.015, 0.885, 0.097, 0.1, edge);
      if (seed > 0.71) {
        p.rect(0.39, 1.029, 0.314, 0.461, ink, 0.128);
        p.box(0.374, 0.13, 1.277, 0.358, 0.194, 0.046, glass);
      }
    }
  } else louvre(p, 0.228, 0.618, 0.657, 0.552, 0.064);
}

function siding(q: Bay) {
  const { p, id, wall, accent, frame, edge, detail, front, i, seed, end } = q;
  const seam = id === cold || id === hub;
  p.rect(0, 0, 1, H, wall, 0.002);
  p.rect(0, 0.038, 1, 0.39, id === recycle ? 0x756f5a : 0x777874, 0.021);
  if (detail) {
    const n = seam ? 2 : 6;
    for (let j = 0; j < n; j++) {
      p.rect(j / n, 0.353, 0.021, 1.981, shade(wall, 0.72), 0.016);
      p.rect(j / n + 0.022, 0.353, 0.014, 1.981, shade(wall, 1.14), 0.018);
    }
    p.box(0, 0.025, 0.348, 1, 0.043, 0.074, silver);
  }
  p.rect(0, 1.939, 1, 0.314, accent, 0.043);
  p.rect(0, 1.927, 1, 0.047, edge, 0.046);
  if (id === recycle) {
    if (!front && i % 4 <= 1) cross(p, 0.01, 0.387, 0.979, 1.824, 0.088, frame, 0.115);
    else if (!end && i % 4 === 0) louvre(p, 0.167, 0.768, 0.634, 0.732, 0.052);
  } else if (id === store) {
    p.rect(0, 0.39, 1, 1.63, 0x995132, 0.047);
    for (let k = 0; k < 3; k++) p.box(k / 3, 0.041, 0.41, 0.076, 0.174, 1.775, edge);
  } else if (id === cold) {
    if (!front && i === 1) louvre(p, 0.119, 0.861, 0.761, 0.677, 0.041);
  } else if (!end && (id === steel || id === hub || i % 3 !== 0))
    doubleLight(p, 0.089, 1.112, 0.824, 0.703, seed > 0.7 ? 0x65919f : 0x3d5969, detail, id === hub ? 4 : 2);
  if (i % 2 === 0 || end || id === recycle) {
    p.box(0.004, 0.04, 0, 0.091, 0.123, H, frame);
    p.box(0, 0.056, 0.018, 0.158, 0.182, 0.38, iron);
    if (detail) p.rect(0.023, 0.115, 0.108, 0.081, yellow, 0.241);
  }
  if (detail && end) {
    p.box(0.747, 0.043, 0.171, 0.084, 0.131, 2.14, silver);
    p.box(0.726, 0.048, 0.021, 0.121, 0.174, 0.461, iron);
    for (const z of [0.52, 1.486]) p.rect(0.73, z, 0.118, 0.054, ink, 0.181);
  }
}
// Keep enough of the original fabric to identify the damaged bay. Vary the
// tear by address so neighbouring panels never form a repeating cutout.
function damage({ p, seed, frame, wall, edge, id, i, front }: Bay, loading: boolean) {
  const split = 0.293 + seed * 0.357;
  const left = (i + Number(front)) % 2 === 0;
  const h = 0.424 + seed * 0.946;
  p.rect(0, 0, 1, H, ink, 0.009);
  p.box(0.007, 0.026, 0.038, 0.084, 0.128, 2.241, frame);
  if (loading) {
    // The bottom rail twists with the remaining slats, leaving a dark gap.
    const bias = left ? 0.38 : -0.36;
    for (let j = 0; j < 7; j++) {
      const z = 1.941 - j * (0.136 + seed * 0.064);
      const drop = (j / 7) ** 2 * bias;
      p.poly(
        [
          [0.048, z],
          [0.969, z - drop],
          [0.969, z - drop - 0.124],
          [0.064, z - 0.117],
        ],
        j % 2 ? silver : 0xa3a4a3,
        0.067 + j * 0.014,
      );
    }
    p.box(0.816, 0.059, 0.044, 0.148, 0.147, 1.75, iron);
    p.box(0.013, 0.048, 0.018, 0.974, 0.163, 0.122, yellow);
  } else if (id === works || id === freight) {
    // Broken courses on one side of the pier and a torn steel sash.
    for (let j = 0; j < 13; j++) {
      const u = (j * 3 + i + Number(front)) % 5,
        width = Math.min(0.91, (j < 2 || j > 10 ? 0.48 : 0.08) + u * 0.064 + seed * 0.216);
      const x = left ? 0.014 : 0.988 - width;
      p.rect(x, 0.056 + j * 0.165, width, 0.154, shade(wall, 0.88 + u * 0.061), 0.035);
      if (u === 2 && width > 0.29) p.rect(x + width * 0.45, 0.056 + j * 0.165, 0.017, 0.156, iron, 0.049);
    }
    const post = left ? 0.052 : 0.797;
    p.box(post, 0.035, 0.014, 0.134, 0.148, h + 0.159, edge);
    p.box(post, 0.034, 1.76, 0.127, 0.142, 0.486, edge);
    p.poly(
      [
        [0.182, 2.169],
        [0.871, 2.169],
        [0.704, 1.692],
        [split, 2.024],
        [0.173, 1.469 + seed * 0.24],
      ],
      glass,
      0.099,
    );
    p.poly(
      [
        [split - 0.057, h * 0.42],
        [split, h * 0.42],
        [0.553, 2.122],
        [0.509, 2.122],
      ],
      silver,
      0.145,
    );
    p.poly(
      [
        [0.095, h],
        [0.946, h + 0.17],
        [0.931, h + 0.222],
        [0.095, h + 0.071],
      ],
      iron,
      0.179,
    );
    for (let j = 0; j < 3; j++)
      p.box(0.112 + j * 0.233, 0.088, 0.071, 0.169, 0.149, 0.079 + ((j + i) % 3) * 0.074, wall);
  } else {
    // Folded sheets. A lip of insulation remains visible at the cold store.
    for (let j = 0; j < 5; j++) {
      const u = 0.012 + j * 0.197;
      const top = j < 2 === left;
      const v = top ? H - 0.022 : 0.056;
      const tear = top
        ? Math.min(2.099, h + 0.33 + 0.174 * ((j + i) % 4))
        : Math.max(0.234, h - 0.143 * ((j + i) % 4));
      const lean = Math.max(-u, Math.min(0.99 - u - 0.164, (left ? 1 : -1) * seed * 0.179 * (top ? 1 : -1)));
      p.poly(
        [
          [u, v],
          [u + 0.188, v],
          [u + 0.164 + lean, tear],
          [u + lean, tear + 0.169],
        ],
        shade(wall, 0.83 + 0.166 * (j % 2)),
        0.064,
      );
      p.poly(
        [
          [u, v],
          [u + 0.027, v],
          [u + 0.031 + lean, tear],
          [u + lean, tear + 0.149],
        ],
        silver,
        0.078,
      );
      if (id === cold)
        p.poly(
          [
            [u + lean, tear + 0.148],
            [u + 0.164 + lean, tear],
            [u + 0.147 + lean, tear + (top ? -0.129 : 0.192)],
          ],
          cream,
          0.071,
        );
    }
    const x = left ? 0.147 : 0.761;
    p.poly(
      [
        [x, 0],
        [x + 0.066, 0],
        [split + 0.076, h],
        [split, h],
      ],
      frame,
      0.136,
    );
    p.poly(
      [
        [split, h],
        [split + 0.076, h],
        [1 - x, H],
        [0.939 - x, H],
      ],
      iron,
      0.159,
    );
    p.poly(
      [
        [0.084, 1.965],
        [0.948, 1.688 + seed * 0.421],
        [0.969, 1.785 + seed * 0.421],
        [0.123, 2.014],
      ],
      edge,
      0.174,
    );
  }
  p.box(0, 0.091, 2.142, 1, 0.106, 0.106, frame);
  p.box(0, 0.063, 0.019, 1, 0.134, 0.092, iron);
}

export function wall(g: Graphics, b: Building, s: WallSpan, a: number, detail: boolean) {
  if (s.visual === "broken-edge") return false;
  const id = b.archetypeId,
    t = style(b),
    front = s.dir === "south",
    cs = b.cellSize,
    f = s.floor,
    n = front ? b.w : b.d;
  const accent = b.fasciaColor ?? t.accent;
  for (let i = front ? s.gx0 : s.gy0; i <= (front ? s.gx1 : s.gy1); i++) {
    const c = b.grid[f]?.[front ? i : s.gx0]?.[front ? s.gy0 : i];
    if (!c || !c.exterior[s.dir] || !cellPresent(c) || c.cladding?.hp === 0) continue;
    const p = new Pen(
      g,
      (u, z, d = 0) => ({
        x: b.x + (c.gx + (front ? u : 1)) * cs + (front ? 0 : d),
        y: b.y + (c.gy + (front ? 1 : u)) * cs + (front ? d : 0),
        z: f * H + z * (1 - (c.sag * 0.38) / H),
      }),
      a,
      1,
    );
    const seed = address(b, 29 * i + 57 * f + (front ? 49 : 152));
    const bay = {
      p,
      id,
      seed,
      front,
      i,
      end: i === 0 || i === n - 1,
      upper: f > 0,
      wall: wallLight(t.wall, s.dir),
      edge: wallLight(t.edge, s.dir),
      frame: wallLight(t.frame, s.dir),
      accent,
      detail,
    };
    if (c.state !== "intact") {
      damage(bay, front && c.loadingS);
      continue;
    }
    const door =
      front && !f && b.facadeDetails.find((d) => d.kind === "roll-up-door" && i >= d.gx && i < d.gx + d.width);
    if (door) {
      p.rect(0, 0, 1, H, bay.wall, 0.002);
      dock(bay, i - door.gx, door.text ?? "01");
    } else if (id === works) loft(bay);
    else if (id === store && (front || i >= 3)) {
      if (front && c.doorS) lobby(bay);
      else display(bay, garage(b));
    } else if (id === hub && ((front && i >= 24) || (!front && i >= 16))) {
      p.rect(0, 0, 1, H, bay.edge);
      if (front && c.doorS) lobby(bay);
      else doubleLight(p, 0.004, 0.31, 0.992, 1.79, seed > 0.64 ? glass : 0x244859, detail, 4);
      p.box(0, 0.044, 2.106, 1, 0.377, 0.165, f ? accent : cream);
    } else {
      siding(bay);
      if (front && c.doorS) lobby(bay);
    }
  }
  if (s.visual === "intact") b.placeWall?.(g, b, s, a, detail);
  return true;
}

// A loft bay is almost entirely glass. A generic half panel would
// instantly reveal a light slab on the first tick of an upper floor drop.
// Carry both planes of a corner, with the original lights and lintel.
function fallingLoft(g: Graphics, b: Building, c: Cell, a: number, front: boolean) {
  const s = b.cellSize, f = c.floor, t = c.fallT;
  const i = front ? c.gx : c.gy;
  const seed = address(b, 29 * i + 57 * f + (front ? 49 : 152));
  const drop = t*t, theta = (1.04 + .39*seed)*drop;
  const sin = Math.sin(theta), cos = Math.cos(theta);
  const p = new Pen(g, (u,z,d = 0) => {
    z *= 1 - (c.sag * .38) / H;
    const out = (z - .42*H*t)*sin + d*cos;
    return {
      x: b.x + (c.gx + (front ? u : 1))*s + c.fallDx*drop + (front ? 0 : out),
      y: b.y + (c.gy + (front ? 1 : u))*s + c.fallDy*drop + (front ? out : 0),
      z: Math.max(.02, f*H*(1-drop) + z*cos - d*sin),
    };
  }, a, 1);
  const dir = front ? "south" : "east", finish = style(b);
  const bay: Bay = {
    p, id: works, i, front, seed, upper: f > 0, detail: true,
    wall: wallLight(finish.wall, dir), edge: wallLight(finish.edge, dir),
    accent: finish.accent, frame: wallLight(finish.frame, dir), end: false,
  };
  if (c.damagedAtRelease) damage(bay, front && c.loadingS);
  else loft(bay);
}

export function fallingWall(g: Graphics, b: Building, c: Cell, a: number) {
  if (b.victoryReplay && b.archetypeId === works && c.floor && (c.exterior.south || c.exterior.east)) {
    if (c.exterior.east) fallingLoft(g, b, c, a, false);
    if (c.exterior.south) fallingLoft(g, b, c, a, true);
    return;
  }
  const t = c.fallT,
    s = b.cellSize,
    front = c.exterior.south || c.exterior.north;
  const p = new Pen(
    g,
    (u, z, d = 0) => {
      const depth = (front ? +c.exterior.south : +c.exterior.east) * s * 0.89 + z * t * 0.46 + d;
      return {
        x: b.x + c.gx * s + c.fallDx * t + (front ? u * s : depth),
        y: b.y + c.gy * s + c.fallDy * t + (front ? depth : u * s),
        z: 0.05 + (c.floor * H + z) * (1 - t * 0.88),
      };
    },
    a,
    1,
  );
  const finish = style(b);
  p.poly(
    [
      [0, 0],
      [0.982, 0],
      [0.94, 0.752],
      [0.421, 0.878],
      [0.736, 1.078],
      [0.41, 1.689],
      [0.61, 2.26],
      [0, 2.29],
    ],
    finish.wall,
  );
  p.box(0.015, 0, 0, 0.098, 0.129, 2.29, finish.frame);
  p.box(0.035, 0, 0.009, 0.959, 0.073, 0.234, iron);
  p.rect(0.056, 1.925, 0.369, 0.207, finish.accent, 0.17);
}
