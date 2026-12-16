import type { Building } from "../../structure/types";
import type { DetailPen as Pen } from "../facadeDetails";
import { address } from "../homeStyles";
import { mixHex } from "../drawIso";
import { wallLight } from "../lighting";
import { shade } from "../palette";
import {
  archive,
  exchange,
  twins,
  studio,
  court,
  finishOf,
  ink,
  graphite,
  gold,
  steel,
  pale,
  white,
  mid,
} from "./style";

export function lobby(p: Pen, b: Building, front: boolean, i: number, detail: boolean) {
  const id = b.archetypeId,
    s = finishOf(b),
    carved = id === archive || id === exchange;
  const trim = carved || id === twins ? gold : id === studio || id === court ? s.trim : white;
  const edge = carved ? 0.141 : 0.075,
    side = front ? "south" : "east",
    frame = wallLight(s.frame, side);
  const entry = front && (i === mid(b) || i === mid(b) - 1),
    door = !front && i === 0;
  const end = i === (front ? b.w : b.d) - 1;
  const pier = carved || !(i % 2) || entry || end;
  // Offset the vestibule behind the column line. Stone returns, ceiling
  // light and a second set of doors give the entrance a readable depth.
  const back = entry ? -0.086 : -0.097;
  const q = p.plane((u, h, z = 0) => p.point(u, h, back + z), 1);
  p.rect(0, 0, 1, 2.35, ink, back - 0.01);
  q.rect(0.034, 0.12, 0.923, 1.99, mixHex(s.glass, ink, 0.48), 0);
  if (door) {
    q.rect(0.03, 0.11, 0.94, 2.09, graphite, 0.02);
    q.rect(0.18, 0.27, 0.682, 1.8, steel, 0.04);
    for (let j = 0; j < 5; j++) q.rect(0.242, 0.39 + j * 0.087, 0.565, 0.032, ink, 0.057);
    q.rect(0.714, 1.03, 0.089, 0.178, ink, 0.066);
    p.box(0.039, -0.1, 2.07, 0.941, 0.4, 0.081, s.trim);
  } else if (entry) {
    q.rect(0.042, 0.083, 0.916, 1.925, b.powerOut ? ink : 0x97613f, 0.019);
    q.rect(0.085, 0.107, 0.83, 1.793, trim, 0.023);
    q.rect(0.131, 0.155, 0.733, 1.644, 0x23394b, 0.029);
    q.rect(0.136, 0.202, 0.728, 0.26, 0x304d56, 0.033);
    if (detail) {
      q.rect(0.12, 1.655, 0.745, 0.054, b.powerOut ? steel : pale, 0.039);
      const u = i === mid(b) ? 0.179 : 0.759;
      q.rect(u, 0.61, 0.061, 0.705, trim, 0.074);
      q.rect(0.132, 0.287, 0.74, 0.065, trim, 0.061);
      q.plane(q.point, 1, 0.23).poly(
        [
          [0.146, 0.45],
          [0.84, 1.61],
          [0.84, 1.05],
          [0.146, 0.24],
        ],
        white,
        0.082,
      );
    }
    p.box(0.002, back, 0.01, 0.996, 1.32, 0.102, frame);
    p.box(0.002, back, 0.112, 0.996, 0.98, 0.041, steel);
    p.box(0.021, 0.07, 0.156, 0.958, 0.466, 0.019, s.lobby);
    // Each half of the hood is cantilevered from its own lintel.
    p.box(0.001, back, 2.048, 1, 0.449, 0.157, carved ? s.trim : graphite);
    p.rect(0, 2.138, 1, 0.059, trim, 0.37);
    p.rect(0.086, 2.019, 0.828, 0.031, b.powerOut ? graphite : pale, 0.37);
    p.box(i === mid(b) ? 0.862 : 0.007, back + 0.045, 0.154, 0.094, 0.263, 1.873, s.frame);
  } else {
    q.rect(0.088, 0.325, 0.826, 1.39, b.powerOut ? ink : 0x263b43, 0.021);
    if (detail) {
      q.rect(0.091, 1.62, 0.805, 0.066, b.powerOut ? graphite : 0xffdfa3, 0.034);
      const along = address(b, 735 + i + (front ? 0 : 52));
      if (along < 0.34) {
        q.rect(0.122, 0.311, 0.741, 1.253, shade(s.lobby, 0.61), 0.024);
        for (let k = 0; k < 5; k++)
          q.rect(0.212, 0.493 + 0.181 * k, k === 3 ? 0.256 : 0.479, 0.044, trim, 0.037);
      } else q.rect(0.14, 0.368, 0.642, 0.436, shade(s.lobby, 0.81), 0.038);
      q.rect(0.12, 0.793, 0.71, 0.105, trim, 0.042);
      q.rect(0.328, 0.912, 0.337, 0.243, ink, 0.043);
      q.plane(q.point, 1, 0.3).poly(
        [
          [0.059, 0.244],
          [0.966, 1.357],
          [0.966, 2.037],
          [0.667, 2.037],
          [0.059, 1.091],
        ],
        0x94e4ef,
        0.046,
      );
      q.rect(0.469, 0.19, 0.045, 1.835, s.frame, 0.057);
      q.rect(0.042, 1.523, 0.899, 0.062, frame, 0.059);
    }
    p.box(0.002, -0.148, 0.005, 0.996, 0.306, 0.255, frame);
    p.rect(0.003, 1.905, 1, 0.166, ink, 0.015);
  }
  if (entry) {
    p.rect(i === mid(b) ? 0.006 : 0.935, 0.15, 0.051, 1.88, trim, 0.027);
  }
  if (!entry) {
    p.box(0.003, back, 0, pier ? edge + 0.055 : 0.055, 0.316, 2.35, s.frame);
    p.rect(0.009, 0.016, pier ? edge : 0.042, 2.287, frame, 0.183);
    if (end) p.box(0.871, back, 0, 0.129, 0.31, 2.35, s.frame);
    if (detail && pier) {
      p.rect(0.025, 0.08, 0.025, 2.18, trim, 0.19);
      p.box(0.004, 0.166, 1.16, 0.111, 0.083, 0.44, ink);
      p.rect(0.024, 1.204, 0.066, 0.354, b.powerOut ? graphite : pale, 0.256);
    }
    if (front && i === mid(b) - 2 && detail) {
      p.box(0.334, 0.016, 0.986, 0.43, 0.116, 0.488, ink);
      p.plane((u, h, d) => p.point(0.263 + u, h, d), 0.58).label(
        String(100 + Math.floor(address(b, 71) * 80) * 10),
        1.135,
        0.174,
        trim,
        0.137,
      );
    }
    if (front && (i === 1 || i === b.w - 2)) {
      p.box(0.091, 0.16, 0.024, 0.84, 0.559, 0.33, graphite);
      if (id === court || carved) {
        p.box(0.134, 0.216, 0.346, 0.742, 0.437, 0.225, 0x507239);
        if (detail)
          for (let k = 0; k < 4; k++)
            p.box(0.15 + 0.159 * k, 0.301, 0.55, 0.136, 0.226, k % 2 ? 0.107 : 0.166, 0x779745);
      } else {
        for (let j = 0; j < 4; j++) p.box(0.067, 0.16 + j * 0.143, 0.346, 0.888, 0.116, 0.071, 0xb67545);
      }
    }
  }
  if (carved && !door && !entry) {
    p.box(0.014, -0.013, 0.005, 0.198, 0.282, 0.403, s.frame);
    p.rect(0.027, 0.462, 0.036, 1.448, trim, 0.193);
    p.rect(0.088, 0.462, 0.019, 1.448, trim, 0.193);
    p.box(0.011, 0.041, 1.949, 0.197, 0.216, 0.221, s.frame);
    p.box(0.009, 0.041, 2.15, 0.246, 0.273, 0.112, trim);
  }
  if (front && entry && detail) {
    const left = i === mid(b) - 1;
    if (id === exchange || id === twins) {
      const x = left ? 0.016 : 0.823;
      p.box(x, 0.046, 0.019, 0.146, 0.281, 2.132, frame);
      p.rect(x + 0.039, 0.263, 0.056, 1.742, trim, 0.333);
      p.box(left ? -0.042 : 0.011, 0.013, 2.115, 1.047, 0.435, 0.234, frame);
      p.rect(0, 2.141, 1, 0.038, trim, 0.455);
    } else if (id === archive) {
      p.poly(
        left
          ? [
              [0, 1.551],
              [0.069, 1.735],
              [0.384, 2.065],
              [1, 2.21],
              [1, 2.349],
              [0, 2.349],
            ]
          : [
              [0, 2.21],
              [0.616, 2.065],
              [0.931, 1.735],
              [1, 1.551],
              [1, 2.349],
              [0, 2.349],
            ],
        frame,
        0.386,
      );
    }
  }
  p.rect(0, 2.23, 1, 0.12, frame, 0.041);
}
