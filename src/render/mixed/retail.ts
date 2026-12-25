import type { Building } from "../../structure/types";
import { DetailPen as Pen } from "../facadeDetails";
import { mixHex } from "../drawIso";
import { shade } from "../palette";
import { glazing } from "../glazing";
import {
  bakery,
  brew,
  corner,
  tap,
  hotel,
  lofts,
  market,
  river,
  shop,
  iron,
  shadow,
  limestone,
  ivory,
  brass,
  slate,
  oak,
  leaf,
  terra,
  style,
} from "./style";

export function disc(p: Pen, u: number, z: number, r: number, color: number, out: number, ratio = 1) {
  p.poly(
    Array.from({ length: 12 }, (_, j) => [
      u + r * Math.cos((j * Math.PI) / 6),
      z + ratio * r * Math.sin((j * Math.PI) / 6),
    ]),
    color,
    out,
  );
}
function stock(p: Pen, b: Building, i: number) {
  const id = b.archetypeId,
    { sign, paint } = style(b);
  if (id === lofts) {
    p.rect(0.14, 0.38, 0.72, 0.84, 0xd9d7bb);
    p.rect(0.2, 1, 0.62, 0.13, slate);
    disc(p, 0.5, 0.69, 0.23, iron, 0.06);
    disc(p, 0.5, 0.69, 0.17, 0x779caa, 0.07);
  } else if (id === hotel) {
    p.rect(0.48, 0.33, 0.05, 0.79, brass);
    p.poly(
      [
        [0.28, 1],
        [0.37, 1.33],
        [0.63, 1.33],
        [0.72, 1],
      ],
      0xffd78c,
    );
    p.rect(0.18, 0.32, 0.64, 0.36, 0x995034);
  } else if (id === brew || id === tap) {
    for (const z of [0.5, 0.92]) {
      for (let n = 0; n < 5; n++) {
        const x = 0.17 + n * 0.14,
          c = n % 2 ? 0xde8c38 : 0x898a49;
        p.rect(x + 0.025, z, 0.04, 0.28, c);
        p.rect(x, z, 0.09, 0.2, c);
        p.rect(x, z + 0.04, 0.09, 0.08, limestone);
      }
      p.rect(0.12, z - 0.07, 0.77, 0.07, oak);
    }
  } else if (sign === "BOOKS" || id === river || sign === "MART") {
    for (let n = 0; n < 8; n++)
      p.rect(
        0.12 + 0.096 * n,
        0.39,
        0.08,
        0.31 + ((i + n * 7) % 5) * 0.082,
        [terra, brass, 0x649392, ivory][n % 4]!,
      );
    p.rect(0.09, 0.36, 0.82, 0.09, oak);
  } else {
    for (let k = 0; k < 2; k++) {
      const z = 0.34 + 0.375 * k;
      if (id === bakery) {
        for (let n = 0; n < 3; n++) {
          const u = 0.25 + 0.23 * n;
          disc(p, u, z + 0.135, 0.117, 0xefab51, 0.061, 1.4);
          p.rect(u - 0.054, z + 0.124, 0.102, 0.04, ivory, 0.063);
        }
      } else {
        const c = [0xd45634, 0xecad31, 0x97ae4d, 0xda7660][(i + k) % 4]!;
        for (let n = 0; n < 4; n++) {
          disc(p, 0.2 + n * 0.192, z + 0.187, 0.113, sign === "FLORA" ? leaf : c, 0.06);
          disc(p, 0.21 + n * 0.192, z + 0.26, 0.06, sign === "FLORA" ? c : shade(c, 1.21), 0.064);
        }
      }
      p.rect(0.107, z, 0.79, 0.105, oak, 0.07);
      p.rect(0.12, z + 0.085, 0.76, 0.03, brass, 0.08);
    }
  }
  p.rect(0.696, 0.44, 0.127, 0.097, ivory, 0.094);
  p.rect(0.72, 0.47, 0.08, 0.025, paint, 0.096);
}

function door(p: Pen, paint: number, power: boolean, detail: boolean) {
  // A splayed vestibule with a visible soffit and stone threshold.
  p.rect(0.045, 0.04, 0.91, 1.91, shadow, 0);
  p.poly(
    [
      [0.08, 0.06],
      [0.22, 0.24],
      [0.22, 1.76],
      [0.08, 1.94],
    ],
    shade(paint, 0.72),
    0.025,
  );
  p.poly(
    [
      [0.92, 0.06],
      [0.78, 0.24],
      [0.78, 1.76],
      [0.92, 1.94],
    ],
    paint,
    0.025,
  );
  p.rect(0.22, 0.2, 0.56, 1.58, paint, 0.03);
  p.rect(0.27, 0.56, 0.46, 1.14, power ? 0x37515a : iron, 0.04);
  p.rect(0.27, 1.41, 0.46, 0.045, limestone, 0.05);
  if (detail) {
    p.rect(0.32, 0.75, 0.042, 0.32, brass, 0.079);
    p.rect(0.28, 0.3, 0.44, 0.142, shade(paint, 0.7), 0.054);
    p.rect(0.37, 1.818, 0.26, 0.058, power ? 0xffd88a : slate, 0.06);
  }
  p.box(0.044, 0, 0.015, 0.912, 0.28, 0.1, limestone);
  p.box(0.15, 0.01, 0.113, 0.7, 0.125, 0.088, 0xbda786);
}
function diagonal(p: Pen, paint: number, power: boolean, detail: boolean) {
  const q = p.point;
  // Both returns occupy one corner cell. The door spans its diagonal.
  const facet = p.plane((u, z, out = 0) => q(0.18 + 0.82 * u + out * 0.71, z, -0.943 * u + out * 0.71), 1);
  facet.box(-0.04, 0, -0.03, 1.09, 0.69, 0.086, 0xbaa989);
  facet.box(0.01, 0, 0.045, 0.98, 0.46, 0.074, 0xe4c99e);
  door(facet, paint, power, detail);
  facet.box(-0.01, 0, 1.91, 1.02, 0.21, 0.28, paint);
  facet.rect(-0.012, 2.095, 1.024, 0.055, brass, 0.22);
}
function awning(p: Pen, paint: number, striped: boolean, detail: boolean) {
  const q = p.point;
  const n = striped && detail ? 4 : 1;
  for (let i = 0; i < n; i++) {
    const x = i / n,
      end = (i + 1) / n,
      c = i % 2 ? ivory : paint;
    p.world([q(x, 1.88, 0.1), q(end, 1.88, 0.1), q(end, 1.44, 0.595), q(x, 1.44, 0.595)], shade(c, 1.09));
    p.rect(x, 1.26, 1 / n, 0.19, shade(c, 0.78), 0.6);
    if (detail && striped) disc(p, x + 0.125, 1.269, 0.124, shade(c, 0.78), 0.606, 0.68);
  }
  if (detail) {
    p.world([q(0.93, 0.95, 0.1), q(0.93, 1.02, 0.1), q(0.93, 1.43, 0.58), q(0.93, 1.36, 0.58)], iron);
    p.world([q(1, 1.88, 0.1), q(1, 1.44, 0.59), q(1, 1.44, 0.1)], shade(paint, 0.58));
  }
}
function marquee(p: Pen, i: number, detail: boolean) {
  p.box(0, 0.038, 1.67, 1, 1.64, 0.38, iron);
  p.box(0, 0.038, 2.05, 1, 1.7, 0.07, brass);
  p.rect(0, 1.68, 1, 0.054, brass, 1.69);
  if (i === 4 || i === 7) {
    p.box(0.36, 1.26, 0.03, 0.21, 0.22, 1.72, slate);
    p.box(0.32, 1.24, 0, 0.29, 0.27, 0.35, limestone);
    p.box(0.41, 1.48, 0.37, 0.04, 0.025, 1.3, brass);
  }
  if (detail) {
    p.box(0.45, 0.06, 2.12, 0.055, 1.61, 0.042, brass);
    for (let j = 0; j < 5; j++) p.rect(j * 0.2 + 0.05, 1.81, 0.07, 0.099, 0xffeaad, 1.69);
  }
}
export function retail(p: Pen, b: Building, front: boolean, i: number, detail: boolean, broken: boolean, cracked: boolean) {
  // After the pane is gone, buckle the post at blade height. The gap stays clear.
  const post = (out: number, w: number, depth: number, h: number, color: number) => {
    if (!cracked) return p.box(0, out, 0, w, depth, h, color);
    p.box(0, out, 0, w, depth, .46, color);
    p.box(.04, out, .42, w + .06, .19, .21, oak);
    p.box(0, out, .61, w, depth, h - .61, shade(color, .66));
  };
  const id = b.archetypeId,
    { sign, paint, trim, door: entry } = style(b),
    power = !b.powerOut;
  const clipped = id === corner || id === tap,
    last = i === (front ? b.w : b.d) - 1;
  if (clipped && last) {
    post(-0.045, 0.18, 0.18, 2.35, trim);
    if (front) {
      if (!broken) diagonal(p, paint, power, detail);
      else p.rect(0, 2.13, 1, 0.2, iron);
    }
    return;
  }
  const pub = id === brew || id === tap,
    lobby = id === hotel;
  const service = !front && i < 2;
  const privateDoor = front && [bakery, market, lofts].includes(id) && last;
  const opening = (front && (i === entry || (lobby && i === 6))) || privateDoor || (!front && i === 1);
  const framing = privateDoor ? 0x723b2a : paint;
  const industrial = id === brew && front && i >= 3;
  const enamel = pub || id === lofts || lobby;
  const canopy = front && !enamel && !privateDoor && id !== river;
  // The lintel and columns survive the shop glass. Broken panes open onto the room.
  p.box(-0.005, -0.076, 1.94, 1.01, 0.185, 0.41, iron);
  if (!broken) {
    p.rect(0, 0.015, 1, 1.944, shadow, 0);
    if (opening) {
      door(p, framing, power, detail);
      if (privateDoor && detail)
        for (let j = 0; j < 3; j++) p.rect(0.84, 0.71 + 0.1 * j, 0.078, 0.08, brass, 0.14);
    } else if (service || (!front && !clipped && i === 2)) {
      p.rect(0, 0.12, 1, 1.82, shade(trim, 0.61));
      if (detail) {
        for (let j = 0; j < 11; j++) p.rect(0.07, 0.26 + j * 0.143, 0.86, 0.025, slate, 0.06);
        p.box(0.19, 0.05, 0.51, 0.34, 0.19, 0.47, 0x98a6a3);
        disc(p, 0.36, 0.81, 0.105, iron, 0.26);
        p.box(0.32, 0.045, 0, 0.058, 0.07, 0.54, slate);
      }
    } else {
      const glass = glazing(b, front ? "south" : "east", 0, i);
      p.rect(0.04, 0.18, 0.92, 1.624, mixHex(glass.base, shadow, 0.48));
      if (detail) stock(p, b, i);
      p.plane(p.point, 1, 0.29).poly(
        [
          [0.08, 0.69],
          [0.93, 1.13],
          [0.93, 1.75],
          [0.08, 1.75],
        ],
        glass.glint,
        0.112,
      );
      p.rect(0.04, 0, 0.93, 0.345, framing, 0.113);
      p.rect(0.1, 0.073, 0.804, 0.213, shade(framing, 0.74), 0.116);
      p.rect(0.04, 1.53, 0.93, 0.061, framing, 0.121);
      if (detail) {
        p.rect(0.483, 0.33, 0.038, 1.55, framing, 0.126);
        p.rect(0.05, 0.33, 0.91, 0.046, brass, 0.128);
        if (industrial || lobby) for (const n of [0.26, 0.74]) p.rect(n, 0.33, 0.036, 1.55, iron, 0.12);
        if (id === shop && sign === "MART" && i === 0)
          for (let j = 0; j < 8; j++) p.rect(0.07, 1.84 - j * 0.092, 0.86, 0.078, 0x92978f, 0.14);
      }
    }
    if (!service) {
      p.rect(0, 1.94, 1, 0.355, framing, 0.121);
      p.rect(0, 2.273, 1, 0.035, enamel ? brass : trim, 0.127);
    }
  }
  const pier = industrial || i % 2 === 0 || privateDoor || lobby;
  post(0.002, pier ? 0.109 : 0.052, 0.155, 2.07, pier ? trim : iron);
  if (pier && detail) {
    p.box(0, 0, 0.01, 0.146, 0.194, 0.24, slate);
    p.box(-0.01, 0, 1.81, 0.156, 0.193, 0.121, trim);
  }
  if (last && !clipped) p.box(0.9, 0.005, 0, 0.1, 0.15, 2.35, trim);
  if (broken) return;
  if (canopy) awning(p, id === market && i >= 4 ? 0xaf3c2e : paint, id !== shop || sign === "DELI", detail);
  if (front && lobby && i >= 4 && i <= 7) marquee(p, i, detail);
  else if ((front && id === lofts) || id === tap || id === corner || (front && id === brew && i < 3)) {
    p.box(0, 0.08, 1.69, 1, id === tap ? 0.66 : 0.47, 0.15, paint);
    p.rect(0, 1.73, 1, 0.045, brass, id === tap ? 0.75 : 0.56);
  }
  if (front && canopy && detail) {
    const x = entry === i ? 0.15 : 0.43;
    p.rect(x, 1.64, 0.047, 0.32, brass, 0.1);
  }
  if (front && detail && (id === lofts || (id === brew && i < 3) || canopy || id === corner)) {
    // Letter the projecting fascia itself. A bay takes its letter with it.
    const lettering = id === brew ? "ALE" : id === corner ? "DELI" : sign;
    const k = i - Math.max(0, Math.floor((b.w - lettering.length) / 2));
    const text =
      id === shop && sign.length > b.w
        ? k === 3
          ? sign.slice(3)
          : lettering[k]
        : id === corner
          ? i === 1
            ? "DE"
            : i === 2
              ? "LI"
              : ""
          : lettering[k];
    if (text) {
      const out = canopy ? 0.63 : 0.62;
      const z = canopy ? 1.245 : 1.54;
      p.box(0, out - 0.09, z, 0.999, 0.094, 0.349, paint);
      p.rect(0, z, 0.999, 0.03, brass, out + 0.008);
      p.label(text, z + 0.046, 0.268, ivory, out + 0.013, 0.99);
    }
  }
  if (front && id === tap && i === 3 && detail) {
    p.box(0.37, 0.12, 1.42, 0.113, 0.99, 0.072, iron);
    p.box(0.37, 0.12, 1.81, 0.113, 0.99, 0.072, iron);
    const blade = p.plane((u, h, v = 0) => p.point(0.38 + v, h, 0.53 + u), 1);
    blade.box(0, 0, 0.57, 0.96, 0.103, 1.51, brass);
    blade.rect(0.044, 0.625, 0.872, 1.395, paint, 0.117);
    blade.rect(0.241, 0.858, 0.432, 0.747, brass, 0.136);
    blade.rect(0.616, 0.957, 0.19, 0.471, brass, 0.137);
    blade.rect(0.669, 1.029, 0.096, 0.299, paint, 0.14);
    for (const x of [0.286, 0.475, 0.627]) disc(blade, x, 1.614, 0.137, ivory, 0.15);
  }
  if (detail && front && (id === market || id === corner || sign === "FLORA") && !opening && i % 3 === 1) {
    p.box(0.074, 0.19, 0.02, 0.83, 0.444, 0.39, oak);
    for (let j = 0; j < 5; j++)
      p.box(
        0.1 + j * 0.158,
        0.237,
        0.41,
        0.151,
        0.306,
        0.127 + (j % 2) * 0.069,
        [terra, leaf, brass][(j + i) % 3]!,
      );
    p.rect(0.1, 0.22, 0.78, 0.046, 0x75482d, 0.65);
  }
  if (detail && front && pub && i === 0) {
    p.box(0.12, 0.39, 0, 0.1, 0.1, 0.49, iron);
    p.box(-0.1, 0.19, 0.49, 0.55, 0.52, 0.068, oak);
    for (const x of [-0.16, 0.48]) p.box(x, 0.37, 0.02, 0.19, 0.25, 0.39, 0x8f5435);
  }
}
