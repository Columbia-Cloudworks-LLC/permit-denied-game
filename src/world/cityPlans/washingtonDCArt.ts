import { poolDecor } from './districtWater';
import { depthKey } from '../iso';
import type { Town } from '../town';
import type { Building } from '../../structure/types';
import type { DecorPiece } from '../../render/cityDecor';
import { Masonry, glass, ivory, stone, slate } from './districtStone';
import { commercial } from './districtBlocks';
import { envelope, METRES_PER_UNIT } from './districtScale';
import { FLOOR_Z } from '../../game/constants';
import { streetModels } from './districtStreets';
import { buildings } from './districtBuildings';
import { districtDecor, paths } from './districtParks';
import { districtScene } from './districtScene';
import { jobWall, localBuildings, speaker, van } from './districtWork';

function row(m: Masonry, b: Building) {
  const colors = [0x884535, 0xb76644, 0xb99660, 0xa04e3a, 0x667e7d, 0xccab91, 0x89463d];
  const doors = [0x272d32, 0x13423e, 0x972520, 0x355169];
  for (let i = 0; i < 3; i++) {
    const x = i * 2,
      k = Math.floor(b.x + 3 * b.y + i),
      color = colors[k % colors.length];
    const h = 4.25 + (k % 3) * 0.19;
    m.box(x, 0, 2, 4, 0.01, h, color);
    m.box(x - 0.03, 0, 2.06, 4.08, h, 0.16, stone);
    m.box(x + 0.08, 0.09, 1.84, 3.76, h + 0.16, 0.09, slate);
    m.box(x + 0.09, 0.39, 0.34, 0.49, h + 0.25, 0.63, color);
    m.windows(m.panel(x, 4, 0, 2), 2, 1.64, 1, 2.24);
    m.box(x + 0.09, 4, 0.95, 0.36, 0.23, 1.83, color);
    m.windows(m.panel(x + 0.09, 4.36, 0, 0.95), 2, 1.57, 1, 0.37);
    m.box(x + 0.035, 4, 1.08, 0.43, 2.04, 0.13, stone);
    const p = m.panel(x, 4, 0, 2);
    p.rect(1.12, 0.42, 0.81, 1.74, ivory);
    p.rect(1.2, 0.42, 0.65, 1.66, doors[k % 4]);
    p.rect(1.25, 1.78, 0.54, 0.18, glass);
    p.rect(1.66, 1.13, 0.07, 0.09, 0xffd883);
    m.stairs(x + 1.13, 4, 0.81, 0.46, 3);
    for (let j = 0; j < 7; j++) m.box(x + j * 0.29, 4, 0.104, 0.12, h - 0.17, 0.19, stone);
  }
  m.windows(m.panel(6, 0, 0, 4, true), 3, 1.94, 2, 0.24);
}

function publicBlock(m: Masonry, b: Building) {
  const id = b.archetypeId.slice(3),
    w = b.w,
    d = b.d;
  const air = id === 'air',
    h = air ? 4.7 : 4.25;
  m.box(0, 0, w, d, 0, h, 0xc9bbac);
  for (const east of [false, true]) {
    const p = m.panel(east ? w : 0, east ? 0 : d, 0, east ? d : w, east);
    for (let j = 0; j < p.w; j++) {
      const pavilion = air && j % 4 !== 3;
      if (pavilion) {
        p.rect(j, 0, 0.996, h, stone);
        continue;
      }
      p.rect(j, 0.13, 0.99, h - 0.17, glass);
      for (let i = 0; i < 6; i++) p.rect(j, 0.32 + i * 0.59, 0.99, 0.04, slate);
      p.box(j, 0, 0, 0.11, 0.17, h, air ? slate : ivory);
    }
    if (!east) {
      const plate = m.panel(w / 2 - 2.5, d, 1.21, 5);
      plate.rect(0, 0, 5, 0.44, 0x293943, 0.29);
      plate.label(air ? 'AIR AND SPACE' : 'AMERICAN HISTORY', 0.1, 0.23, ivory, 0.31, 1);
    }
  }
  m.box(-0.1, -0.1, w + 0.2, d + 0.2, h, 0.2, stone);
  for (let i = 0; i < 3; i++)
    m.box(0.37 + (i * w) / 3, 0.31, w / 3 - 0.69, d - 0.69, h + 0.2, air ? 0.68 : 0.18, air ? ivory : slate);
}

// Local drawing coordinates for the parametric profiles. Models authored
// directly in metres (including the executive complex) use the default frame.
function frame(b: Building, id: string) {
  const profiles: Record<string, number[]> = {
    capitol: [11, 22, 19.83],
    lincoln: [8, 8, 6.26],
    monument: [2.96, 2.96, 27.35],
    castle: [12, 5.2, 13.99],
    station: [15, 7.53, 6.99],
    chair: [3, 3, 7.34],
    atlas: [9, 7, 7.8],
    corner: [7, 5, 5.26],
    bens: [6, 7, 5.26],
    row: [6, 4, 5.1],
    court: [9, 10, 5.85],
    library: [9, 7, 8.49],
    natural: [10, 7.5, 7.55],
    nga: [9, 7.5, 5.61],
    jefferson: [7.84, 7.84, 6.9],
    weaver: [8.6, 5, 6.78],
    eastern: [b.w, b.d, 4.85],
    history: [b.w, b.d, 4.63],
    air: [b.w, b.d, 5.58],
    cart: [3, 2, 3.09],
    price: [2, 1, 2.55],
    plaza: [2, 2, 3.56],
    popup: [b.w, b.d, 7.3],
  };
  const { w, d, h } = envelope(id);
  const local =
    profiles[id] ??
    (['studio', 'office', 'market', 'annex'].includes(id) ? [b.w, b.d, b.floors * FLOOR_Z + 0.155] : null);
  const sx = local ? w / local[0] : 1 / METRES_PER_UNIT,
    sy = local ? d / local[1] : 1 / METRES_PER_UNIT,
    sz = local ? h / local[2] : 1 / METRES_PER_UNIT;
  const ox = b.x + (b.w * b.cellSize - w) * 0.5,
    oy = b.y + (b.d * b.cellSize - d) * 0.5;
  return { ox, oy, sx, sy, sz, h };
}

export function dress(town: Town) {
  const scene = districtScene(town);
  const dynamic: Building[] = [];
  const models = {
    ...buildings,
    ...commercial,
    ...localBuildings,
    row,
    ...streetModels,
    history: publicBlock,
    air: publicBlock,
  };
  for (const b of town.buildings) {
    if (!b.archetypeId.startsWith('dc-')) continue;
    const id = b.archetypeId.slice(3);
    const paint = models[id as keyof typeof models];
    if (id === 'van' || id === 'speaker') {
      b.ownShell = true;
      dynamic.push(b);
    } else if (paint) {
      const { ox, oy, sx, sy, sz, h } = frame(b, id);
      b.placeRoofHeight = h + 3;
      if (['annex', 'hoover', 'forrestal', 'market', 'wharf', 'yard', 'studio', 'office', 'popup'].includes(id)) {
        b.trimStoreys = true;
        b.placeWall = jobWall;
      }
      const street = streetModels[id as keyof typeof streetModels];
      b.placeModel = {
        distant: street
          ? {
              key: 'dc:mass:' + b.id,
              version: town.seed,
              retain: true,
              depth: depthKey(b.x + b.w * b.cellSize, b.y + b.d * b.cellSize, 4),
              run: (g) => street(new Masonry(g, ox, oy, b.elev, 1, sx, sy, sz), b, true),
            }
          : undefined,
        key: 'dc:' + b.id,
        version: town.seed,
        retain: true,
        depth: depthKey(b.x + b.w * b.cellSize, b.y + b.d * b.cellSize, 4),
        run: (g) => paint(new Masonry(g, ox, oy, b.elev, 1, sx, sy, sz), b),
      };
    } else {
      b.trimStoreys = true;
      b.placeWall = jobWall;
    }
    if (id === 'row' || id === 'flat' || id === 'speaker' || id === 'plaza') delete b.regionalSignature;
  }
  const old = town.placeDecor,
    fixed = districtDecor(town);
  const annex = town.buildings.find((b) => b.archetypeId === 'dc-annex')!;
  const monument = town.buildings.find((b) => b.archetypeId === 'dc-monument');
  const theater = town.buildings.find((b) => b.archetypeId === 'dc-atlas')!;
  town.placeGround = paths;
  town.placeDecor = (t, d, time) => {
    const list: DecorPiece[] = [...fixed, ...(old?.(t, d, time) ?? [])];
    for (const b of dynamic) {
      if (b.retired || b.fullyDown || b.cells.every((c) => c.state === 'gone')) continue;
      const { x, y } = b,
        w = b.w * b.cellSize,
        d = b.d * b.cellSize;
      list.push({
        x,
        y,
        w,
        d,
        h: 4,
        cmd: {
          depth: depthKey(x + w, y + d, 2),
          run: (g) => {
            if (b.archetypeId === 'dc-van') van(g, b, Math.floor(time * 2.4));
            else speaker(new Masonry(g, x, y, b.elev, 1, 0.5, 0.5, 0.5), time);
          },
        },
      });
    }
    if (annex.retired || annex.fullyDown)
      list.push({
        x: 674,
        y: 513,
        w: 3,
        d: 1,
        h: 4,
        cmd: {
          depth: depthKey(676, 513, 3),
          run: (g) => {
            const m = new Masonry(g, 674, 513, annex.elev);
            m.box(1.45, 0, 0.09, 0.09, 0, 2.51, slate);
            const p = m.panel(0, 0.1, 1.35, 3);
            p.rect(0, 0, 3, 1.27, 0x154463);
            p.label('WHARF', 0.63, 0.48, ivory, 0.06, 1);
            p.poly(
              [
                [1.25, 0.1],
                [1.76, 0.1],
                [1.5, 0.54],
              ],
              ivory,
              0.09,
            );
          },
        },
      });
    if (scene.streetcar !== undefined && !theater.fullyDown && !theater.retired) {
      const f = (scene.time - scene.streetcar) / 4.7;
      if (f >= 0 && f < 1)
        list.push({
          x: 1062,
          y: 154.65,
          w: 20,
          d: 2,
          h: 5,
          cmd: {
            depth: depthKey(1082, 155, 4),
            run: (g) => {
              const p = new Masonry(
                g,
                1062,
                154.63,
                theater.elev,
                Math.sin(f * Math.PI) * 0.69,
                19.45 / 9,
                1,
                1.8,
              ).panel(0, 0, 0, 9);
              for (let j = 0; j < 60; j++) {
                const u = f * 12 - 3.5 + j * 0.067;
                if (u < 1.52 || u > 7.5 || u % 1 < 0.1) continue;
                p.rect(u, 0.43, 0.07, 0.85, 0xe13f38);
                if (j % 10 > 1) p.rect(u, 0.76, 0.07, 0.39, 0xbde2e8);
                p.rect(u, 0.44, 0.07, 0.13, 0xffecbd);
              }
            },
          },
        });
    }
    if (scene.slab !== undefined && scene.time - scene.slab < 10)
      list.push({
        x: 625,
        y: 291,
        w: 8,
        d: 1,
        h: 6,
        cmd: {
          depth: depthKey(633, 292, 5),
          run: (g) => {
            const age = scene.time - scene.slab!;
            const m = new Masonry(
              g,
              625,
              291,
              0.68 + Math.max(0, 5 - age * age * 9) + 0.3 * Math.sin(age * 8) * Math.exp(-age),
            );
            m.box(0.3, 0, 7, 1.15, 0, 1.16, stone);
            const p = m.panel(0.3, 1.16, 0, 7);
            p.label('TEMPORARY', 0.29, 0.64, 0x493b2b, 0.14, 1);
            for (let i = 0; i < 14; i++) m.box(i * 0.56, 1.18, 0.044, 0.06, -0.15, 1.53, 0x987735);
          },
        },
      });
    poolDecor(t, list, monument?.monument?.phase === 'standing');
    return list;
  };
}
