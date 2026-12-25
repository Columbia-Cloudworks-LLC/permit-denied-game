import { RoadBuilder, type RoadNetwork } from '../world/roads';
import type { CityPlanRail } from '../world/cityPlan';
import { drawSlopedQuad, drawWorldPoly } from '../render/drawIso';
import { paintStreetSurface } from '../render/streetSurface';
import type { Graphics } from 'pixi.js';
import type { Layout } from './layout';
import { TILE, key, tilePoint } from './document';

/** Walk continuous runs, splitting streets at junctions and bends to preserve connected lanes. */
export function routes(layout: Layout) {
  const roads = new RoadBuilder(),
    rails: CityPlanRail[] = [];
  for (const kind of ['road', 'rail'] as const)
    for (const axis of ['x', 'y'] as const) {
      const across = axis === 'x';
      for (let row = 0; row < layout.size; row++) {
        const cell = (i: number, r = row) => layout.tiles[across ? key(i, r) : key(r, i)];
        const on = (i: number, r = row) => !!cell(i, r)?.[kind];
        const cross = (i: number) => on(i, row - 1) || on(i, row + 1);
        for (let i = 0; i < layout.size; i++) {
          if (!on(i) || (i > 0 && on(i - 1) && (kind === 'rail' || !cross(i)))) continue;
          let end = i;
          while (on(end + 1)) {
            end++;
            if (kind === 'road' && cross(end)) break;
          }
          if (end === i && (cross(i) || on(i - 1) || !across)) continue;
          const at = (row + 0.5) * TILE;
          const from = i * TILE + (kind === 'road' && i > 0 && i !== end ? TILE / 2 : 0);
          const to = (end + 1) * TILE - (kind === 'road' && end < layout.size - 1 && end !== i ? TILE / 2 : 0);
          if (kind === 'rail') {
            rails.push({ axis, from, to, at, name: 'Freight line', consists: [] });
            continue;
          }
          const node = (s: number) => roads.node(across ? s : at, across ? at : s);
          const a = node(from),
            b = node(to);
          if (from === 0) a.gateway = true;
          if (to === layout.size * TILE) b.gateway = true;
          roads.segment(
            a,
            b,
            [
              { x: a.x, y: a.y, elev: 0 },
              { x: b.x, y: b.y, elev: 0 },
            ],
            { width: 3, roadClass: 'residential' },
          );
        }
      }
    }
  return { network: roads.finish({ normalize: false }), rails };
}

export function streets(g: Graphics, network: RoadNetwork, layout: Layout) {
  const quad = (x: number, y: number, w: number, d: number, color: number) =>
    drawWorldPoly(
      g,
      [
        [x, y],
        [x + w, y],
        [x + w, y + d],
        [x, y + d],
      ].map(([x, y]) => ({ x, y, z: 0.025 })),
      color,
    );
  const entries = Object.entries(layout.tiles);
  for (const [k, t] of entries) {
    const { x, y } = tilePoint(k);
    if (t.cover === 'asphalt' || t.cover === 'concrete')
      quad(x - 1, y - 1, 2, 2, t.cover === 'concrete' ? 0xbeb7a4 : 0x545554);
    if (t.cover === 'wash')
      for (let i = 0; i < 3; i++) quad(x - 0.75 + i * 0.45, y - 0.6 + i * 0.3, 0.06, 0.42, 0x937858);
    if ((t.height ?? 0) > 0)
      for (const [dx, dy] of [
        [1, 0],
        [0, 1],
      ]) {
        const next = layout.tiles[key((x - 1) / TILE + dx, (y - 1) / TILE + dy)];
        const high = t.height ?? 0,
          low = next?.height ?? 0;
        if (high - low > 1) {
          // Course the steep exposed faces. Both sides use the same world-space sill and cap.
          for (let row = low; row < high; row += 0.5)
            for (let i = 0; i < 4; i++) {
              const px = x - 1 + dx * 1.98 + i * dy * 0.5,
                py = y - 1 + dy * 1.98 + i * dx * 0.5;
              const verts = [
                [0, row],
                [0.49, row],
                [0.49, Math.min(high, row + 0.48)],
                [0, Math.min(high, row + 0.48)],
              ].map(([u, z]) => ({ x: px + dy * u, y: py + dx * u, z }));
              drawSlopedQuad(g, verts, (i + row * 2) % 2 ? 0x7c7465 : 0x978b76, 0x655c4f);
            }
        }
      }
  }
  if (network.segments.length) paintStreetSurface(g, network);
  for (const [k, t] of entries)
    if (t.road || t.rail) {
      const { x, y } = tilePoint(k),
        i = (x - 1) / 2,
        j = (y - 1) / 2;
      const road = (a: number, b: number) => layout.tiles[key(a, b)]?.road;
      const horizontal = road(i - 1, j) || road(i + 1, j);
      const vertical = road(i, j - 1) || road(i, j + 1);
      if (t.cover === 'water') {
        const along = horizontal || layout.tiles[key(i - 1, j)]?.rail || layout.tiles[key(i + 1, j)]?.rail;
        for (const side of [-1, 1])
          quad(
            x + (along ? -1 : side * 1.42),
            y + (along ? side * 1.42 : -1),
            along ? 2 : 0.13,
            along ? 0.13 : 2,
            0xd7c6a0,
          );
      }
      if (t.road && vertical && horizontal) {
        for (const d of [-1, 1])
          for (let n = -1.08; n < 1.1; n += 0.45) {
            if (road(i + d, j)) quad(x + d * 1.8, y + n, 0.54, 0.22, 0xe3e0c8);
            if (road(i, j + d)) quad(x + n, y + d * 1.8, 0.22, 0.54, 0xe3e0c8);
          }
      }
    }
}
