import { drawWorldPoly } from '../../render/drawIso';
import { shade } from '../../render/palette';
import type { Prop } from '../../structure/types';
import { cream, hot, paint, steel, silver, label, type Painter } from './art';
import { bar } from './scrap';

// Preserve the gate lights, street art, mechanical valves and other objects
// that already have site-specific painters on these catalog hitboxes.
export function detailStreetObjects(props: Prop[]) {
  for (const p of props) {
    if (p.drawSiteProp) continue;
    switch (p.assetId) {
      case 'stop-sign':
      case 'traffic-barrel':
      case 'fire-hydrant':
      case 'barricade':
      case 'vending':
      case 'light':
        p.drawSiteProp = hardware;
        break;
    }
  }
}

const hardware: Painter = (g, p) => {
  const a = p.heading + p.pose.roll,
    c = Math.cos(a),
    s = Math.sin(a);
  const x = p.x + p.w * 0.5 + p.pose.leanX * p.pose.lean * 0.35,
    y = p.y + p.d * 0.5 + p.pose.leanY * p.pose.lean * 0.35;
  const z = p.elev - 0.18 * p.pose.crush,
    scale = 1 - 0.28 * p.pose.crush;
  const view = (u: number, v: number, h: number) => ({ x: x + c * u - s * v, y: y + s * u + c * v, z: z + h * scale });
  const box = (u: number, v: number, t: number, w: number, d: number, h: number, color: number) => {
    const pt = view(u, v, t);
    bar(g, pt.x, pt.y, pt.z, a, w, d, h * scale, color);
  };
  const drum = (t: number, b: number, r: number, k: number, color: number) => {
    const ring = (h: number, r: number) =>
      Array.from({ length: 10 }, (_, i) => view(r * Math.cos((i * Math.PI) / 5), r * Math.sin((i * Math.PI) / 5), h));
    const top = ring(t + b, k),
      low = ring(t, r);
    for (let i = 0; i < 10; i++) {
      const j = (i + 1) % 10,
        u = top[i],
        v = top[j];
      if (v.y - u.y <= v.x - u.x) continue;
      drawWorldPoly(g, [low[i], low[j], v, u], shade(color, v.y > u.y ? 0.56 : 0.8));
    }
    drawWorldPoly(g, top, color);
  };
  const dark = 0x213037;
  if (p.assetId === 'stop-sign') {
    box(0, 0, 0, 0.094, 0.094, 1.96, steel);
    box(0, 0, 0, 0.21, 0.21, 0.09, silver);
    for (const [r, v, col] of [
      [0.438, 0, steel],
      [0.429, 0.04, cream],
      [0.381, 0.06, 0xc13c28],
    ]) {
      drawWorldPoly(
        g,
        Array.from({ length: 8 }, (_, i) => {
          const angle = (Math.PI * (i + 0.5)) / 4;
          return { x: x + Math.cos(angle) * r, y: y + v, z: z + (1.77 + Math.sin(angle) * r) * scale };
        }),
        col,
      );
    }
    label(g, x - 0.453, y + 0.07, z + 1.81 * scale, 0.906, 'STOP', cream, 0.038);
  } else if (p.assetId === 'traffic-barrel') {
    box(0, 0, 0, 0.48, 0.48, 0.082, dark);
    drum(0.074, 0.15, 0.22, 0.204, hot);
    drum(0.222, 0.119, 0.204, 0.194, cream);
    drum(0.34, 0.135, 0.194, 0.185, hot);
    drum(0.473, 0.112, 0.185, 0.174, cream);
    drum(0.582, 0.139, 0.174, 0.15, hot);
    box(0, 0, 0.715, 0.17, 0.064, 0.052, 0x9d4526);
  } else if (p.assetId === 'fire-hydrant') {
    drum(0, 0.078, 0.236, 0.22, steel);
    drum(0.07, 0.56, 0.162, 0.15, 0xb12820);
    box(0, 0, 0.305, 0.52, 0.193, 0.181, hot);
    box(0, 0.184, 0.29, 0.194, 0.132, 0.182, steel);
    box(0, 0.246, 0.304, 0.155, 0.052, 0.15, paint);
    drum(0.58, 0.081, 0.198, 0.195, cream);
    drum(0.656, 0.121, 0.185, 0.094, 0xcb3926);
    drum(0.773, 0.055, 0.065, 0.056, steel);
  } else if (p.assetId === 'barricade') {
    for (const u of [-0.48, 0.48]) {
      box(u, 0, 0, 0.165, 0.4, 0.081, dark);
      box(u, 0, 0.078, 0.083, 0.088, 0.63, silver);
      box(u, 0, 0.668, 0.145, 0.14, 0.14, paint);
    }
    box(0, 0.042, 0.226, 1.4, 0.122, 0.36, cream);
    for (let j = 0; j < 4; j++) {
      const u = -0.688 + 0.331 * j;
      drawWorldPoly(
        g,
        [
          view(u, 0.112, 0.232),
          view(u + 0.17, 0.112, 0.232),
          view(u + 0.339, 0.112, 0.58),
          view(u + 0.168, 0.112, 0.58),
        ],
        hot,
      );
    }
  } else if (p.assetId === 'light') {
    box(0, 0, 0, 0.386, 0.38, 0.14, steel);
    box(0, 0, 0.136, 0.137, 0.137, 3.36, steel);
    box(0, 0, 0.344, 0.178, 0.178, 0.184, paint);
    box(0.204, 0, 3.38, 0.58, 0.09, 0.085, silver);
    box(0.55, 0, 3.31, 0.59, 0.317, 0.1, p.dark ? 0x3b494b : 0xffe69f);
    box(0.55, 0, 3.405, 0.62, 0.334, 0.116, dark);
    box(0.56, 0, 3.52, 0.48, 0.26, 0.031, silver);
  } else {
    box(0, 0, 0, 0.549, 0.41, 1.21, 0xb64234);
    box(0, 0.216, 0.12, 0.51, 0.043, 1.02, steel);
    box(-0.059, 0.249, 0.42, 0.34, 0.026, 0.626, dark);
    box(0.171, 0.251, 0.717, 0.086, 0.037, 0.125, 0x76ceca);
    for (let i = 0; i < 3; i++)
      for (let j = 0; j < 3; j++)
        box(-0.16 + i * 0.105, 0.271, 0.48 + j * 0.186, 0.074, 0.033, 0.116, [paint, silver, hot][(i + j) % 3]);
    box(0, 0.258, 0.175, 0.4, 0.057, 0.136, dark);
  }
};
