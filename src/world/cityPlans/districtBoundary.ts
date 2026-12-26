import { Graphics } from 'pixi.js';
import { warning, band } from '../../render/boundaryTape';
import type { CityPlan } from '../cityPlan';
import { isoQuad, worldToScreen } from '../iso';
import { Rng } from '../../game/rng';

// Continue the low roofline, river mouths and tree canopy behind the playable survey.
export const districtBoundary = cityBoundary(false);
export function cityBoundary(ottawa: boolean): NonNullable<CityPlan['perimeter']> {
  return {
  band,
  overviewFloor: 0.022,
  batchOverview: true,
  tape: (g, f, x, y, inset) =>
    warning(g, f, x, y, inset, { minX: f.ox, minY: f.oy, maxX: f.ox + f.cols - 1, maxY: f.oy + f.rows - 1 }),
  backdrop(layer, f, network) {
    const rng = new Rng(4140963),
      g = layer.addChild(new Graphics());
    const patch = (x: number, y: number, w: number, d: number, c: number, z = 0) =>
      g.poly(isoQuad(x, y, w, d, z)).fill(c);
    const east = f.ox + f.cols - 1,
      south = f.oy + f.rows - 1;
    patch(-1600, -1600, east + 3200, south + 3200, 0x657654);
    // Carry the city beyond all four corners at the widest camera setting.
    // Work in larger wards outside the survey, keeping the detailed fringe.
    for (let i = -22; i <= Math.ceil(east / 42) + 21; i++)
      for (let j = -22; j <= Math.ceil(south / 42) + 21; j++) {
        const x = i * 42,
          y = j * 42;
        if (x >= -126 && x < east + 107 && y >= -126 && y < south + 107) continue;
        if (x + y < -650 || x + y > 2700 || x - y < -1530 || x - y > 1780) continue;
        const green =
          (!ottawa && ((x < 385 && y > 284 && x > -390) || (x > 150 && x < 796 && y > 620 && y < 1170))) || rng.chance(0.096);
        patch(x, y, 42, 42, green ? (rng.chance(0.5) ? 0x586e46 : 0x607650) : 0x69695f);
        if (!green) {
          patch(x + 2, y + 2, 38, 38, 0x878575);
          const campus = rng.chance(0.37);
          for (let n = 0; n < (campus ? 2 : 4); n++) {
            const w = campus ? rng.range(24, 32) : rng.range(10.8, 15.4),
              d = rng.range(10.2, 15.6);
            const a = x + 4 + (n > 1 ? 17 : 0),
              b = y + 4 + (n % 2) * 17;
            const h = rng.range(3, 13);
            patch(a, b, w, d, 0x635649);
            patch(a, b, w, d, rng.chance(0.6) ? 0x8a8376 : 0x9a9386, h);
            patch(a + 2, b + 3, w * 0.43, d * 0.39, rng.chance(0.5) ? 0x706c65 : 0x8b8d83, h + 0.4);
          }
        } else
          for (let n = 0; n < 8; n++) {
            const p = worldToScreen(x + rng.range(0, 42), y + rng.range(0, 42), 2);
            g.ellipse(p.x, p.y, 148, 72).fill(rng.chance(0.5) ? 0x506644 : 0x4d603f);
          }
      }
    for (let i = -8; i <= Math.ceil(east / 20) + 7; i++)
      for (let j = -8; j <= Math.ceil(south / 20) + 7; j++) {
        const x = i * 20,
          y = j * 20;
        if (x >= 0 && x + 20 <= east && y >= 0 && y + 20 <= south) continue;
        const green = ottawa ? rng.chance(.14) : (x < 260 && y > 300) || (y > 660 && x < 745);
        if (!green) {
          patch(x, y, 20, 20, 0x716f69);
          patch(x + 1.4, y + 1.4, 17.2, 17.2, 0x928d77);
          for (let n = 0; n < 3; n++) {
            const h = rng.range(3.95, 10.2);
            patch(x + 2 + n * 5.4, y + 3, 4.86, 11.5, 0x735d4d);
            patch(x + 2 + n * 5.4, y + 3, 4.86, 11.5, rng.chance(0.6) ? 0x878176 : 0xa69f8f, h);
          }
        }
        for (let n = 0; n < (green ? 7 : 3); n++) {
          const p = worldToScreen(x + rng.range(0, 20), y + rng.range(0, 20), 1);
          g.ellipse(p.x, p.y, 44, 34).fill(0x394f3b);
          g.ellipse(p.x + 5, p.y - 17, 44, 37).fill(rng.chance(0.5) ? 0x61794b : 0x4d683e);
        }
      }
    for (const n of network.nodes)
      if (n.gateway) {
        if (n.y <= 1 || n.y >= south - 1) patch(n.x - 1.8, n.y < 1 ? -39 : south, 3.6, 40, 0x585855);
        else patch(n.x <= 1 ? -39 : east, n.y - 1.8, 40, 3.6, 0x585855);
      }
    const water = (points: number[][], color: number) =>
      g
        .poly(
          points.flatMap(([x, y]) => {
            const p = worldToScreen(x, y, 0);
            return [p.x, p.y];
          }),
        )
        .fill(color);
    // The three rivers continue past the largest photo frame.
    const reach = (axis: number[][]) => {
      for (const [fraction, color] of [
        [1.085, 0x607949],
        [1.023, 0x768865],
        [1, 0x306275],
        [0.91, 0x29536b],
        [0.65, 0x28516a],
      ]) {
        const left: number[][] = [],
          right: number[][] = [];
        for (const [x, y, a, b] of axis) {
          left.push([x - a * fraction, y - b * fraction]);
          right.push([x + a * fraction, y + b * fraction]);
        }
        water([...left, ...right.reverse()], color);
      }
      for (let i = 1; i < axis.length; i++) {
        const [px, py, pa, pb] = axis[i - 1],
          [x, y, a, b] = axis[i];
        const n = Math.ceil(Math.hypot(x - px, y - py) * 0.82);
        for (let j = 0; j < n; j++) {
          const t = j / n,
            offset = rng.range(-0.91, 0.91);
          const wx = px + (x - px) * t + (pa + (a - pa) * t) * offset,
            wy = py + (y - py) * t + (pb + (b - pb) * t) * offset;
          const len = rng.range(1.6, 7.2);
          const p = worldToScreen(wx, wy, 0);
          g.ellipse(p.x, p.y, len * 21, 4.3).fill({ color: 0x76949a, alpha: 0.19 });
        }
      }
    };
    if(ottawa) {
      reach([[0,465,0,137],[-112,501,0,138],[-368,513,0,130],[-712,605,0,155],[-1200,540,0,129]]);
      reach([[708,0,116,0],[757,-170,107,0],[832,-399,134,0],[1016,-640,130,0],[1203,-1200,191,0]]);
      reach([[612,1000,9,0],[618,1088,9,0],[789,1243,13,0],[911,1511,13,0]]);
      return;
    }
    reach([
      [0, 364, 0, 30],
      [-87, 334, 0, 36],
      [-222, 322, 0, 40],
      [-333, 258, 0, 38],
      [-460, 143, 0, 39],
      [-661, 86, 0, 52],
      [-1180, -220, 0, 70],
    ]);
    reach([
      [576, 868, 96, 0],
      [535, 969, 110, 0],
      [427, 1086, 132, 0],
      [318, 1201, 130, 0],
      [242, 1322, 135, 0],
      [142, 1511, 143, 0],
      [-132, 1833, 128, 0],
    ]);
    reach([
      [1120, 608, 0, 43],
      [1210, 544, 0, 39],
      [1277, 436, 0, 45],
      [1375, 367, 0, 36],
      [1540, 257, 0, 45],
      [1750, 221, 0, 41],
      [2141, 136, 0, 56],
    ]);
  },
};
}
