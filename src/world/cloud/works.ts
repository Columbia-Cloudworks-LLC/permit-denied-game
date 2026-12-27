import { fitting } from './fitting';
import { impacts } from './impact';
import { coolingShell } from './shell';
import { Part, assembly, clamp, hinge } from './rig';
import type { DecorPiece } from '../../render/cityDecor';
import { box } from '../../render/uraniumSigns';
import { MONUMENT_BALL_GIRTH as G } from '../../structure/monument';
import { depthKey } from '../iso';
import type { Town } from '../town';
import { cellPresent, type Building, type Prop, type WorldEvent } from '../../structure/types';
import type { ParticlePool } from '../../fx/particles';
import { destroyProp } from '../../sim/assets';
import { paint, silver, steel, piece, stand } from './art';
import { iron, rod, type Point } from './metal';

const red = 0x9d472e,
  primer = 0xc57852,
  gold = 0xe29924;
const mastX = 121.25,
  mastY = 37;

function lattice(g: Part, x: number, y: number, height: number) {
  const n = 8,
    base = 1.18;
  const at = (i: number, k: number): Point => {
    const r = base - (0.92 * i) / n;
    return [x + (k === 1 || k === 2 ? r : -r), y + (k > 1 ? r : -r), (height * i) / n];
  };
  for (let k = 0; k < 4; k++) {
    const [u, v] = at(0, k);
    g.box(u - 0.24, v - 0.24, 0, 0.48, 0.48, 0.45, 0x898880);
  }
  for (const k of [0, 3, 1, 2]) {
    const l = (k + 1) % 4;
    g.bar(at(0, k), at(n, k), 0.15, iron);
    for (let i = 0; i < n; i++) {
      g.bar(at(i, k), at(i + 1, l), 0.08, steel);
      g.bar(at(i, l), at(i + 1, k), 0.062, steel);
      g.bar(at(i + 1, k), at(i + 1, l), 0.079, iron);
    }
  }
  for (const z of [height - 4.2, height - 1.2]) {
    for (const s of [-1, 1]) {
      g.bar([x, y, z + 1.18], [x, y + s * 2.7, z], 0.11, iron);
      g.bar([x, y, z], [x, y + s * 2.7, z], 0.17, iron);
      for (let j = 0; j < 4; j++)
        g.box(x - 0.11, y + s * 2.55 - 0.115, z - 0.21 - j * 0.19, 0.22, 0.23, 0.13, 0x487472);
    }
  }
}

// The mast, cab, jib bays, counterweights and suspenders keep their
// construction geometry. Each pin lets go at its own point of contact.
function buildCrane() {
  const mast = new Part();
  const pt = (u: number, y: number, h: number): Point => [mastX + u, mastY + y, h];
  for (const side of [-1, 1])
    for (const other of [-1, 1]) {
      const u = 0.65 * side,
        v = 0.65 * other;
      mast.bar(pt(u, v, 0.36), pt(u, v, 19), 0.2, side === 1 ? gold : paint);
      for (let k = 0; k < 10; k++) {
        const h = 0.36 + k * 1.864;
        const a = pt(u, v, h),
          b = side === other ? pt(-u, v, h + 1.864) : pt(u, -v, h + 1.864);
        mast.bar(a, b, 0.09, paint);
        mast.bar(pt(u, v, h + 1.864), b, 0.09, gold);
      }
    }
  for (const side of [-1, 1]) mast.bar(pt(side, 0, 20.2), pt(0, 0, 24), 0.2, paint);
  const cab = new Part();
  cab.box(mastX - 2.1, mastY - 0.54, 18, 1.72, 1.48, 1.68, 0x327081);
  cab.box(mastX - 2.2, mastY - 0.6, 19.61, 1.93, 1.63, 0.18, paint);
  cab.box(mastX - 2.16, mastY - 0.6, 17.66, 1.85, 1.63, 0.48, gold);
  for (const u of [-2.1, -1.5, -0.45]) cab.bar(pt(u, 0.95, 18), pt(u, 0.95, 19.7), 0.074, iron);
  const weight = new Part();
  for (let i = 0; i < 3; i++) weight.box(mastX + 3 + i * 0.69, mastY - 0.93, 18, 0.64, 1.86, 1.65, 0x878d88);
  const stays = [-23, -13, 5].map((u) => {
    const mesh = new Part();
    mesh.bar(pt(u, 0, 20.2), pt(0, 0, 24), 0.059, iron);
    return { u, mesh };
  });
  const hook = new Part();
  for (const u of [-16, -15.72]) hook.bar(pt(u, 0.39, 19), pt(u, 0.39, 13.35), 0.054, iron);
  hook.box(mastX - 16.22, mastY + 0.23, 12.8, 0.71, 0.38, 0.65, gold);
  hook.box(mastX - 15.94, mastY + 0.25, 12.51, 0.19, 0.19, 0.34, iron);
  const bays = [-24, -19, -14, -9, -4, 0].map((u, k) => {
    const mesh = new Part(),
      end = k === 4 ? 0 : u + 5;
    for (const v of [-0.31, 0.31]) {
      mesh.bar(pt(u, v, 19), pt(end, v, 19), 0.23, gold);
      for (let j = u; j < end; j++) {
        const joint = (m: number) => pt(m, m % 2 ? v : 0, m % 2 ? 19 : 20.2);
        mesh.bar(joint(j), joint(j + 1), 0.125, v < 0 ? gold : paint);
        mesh.bar(pt(j, -0.31, 19), pt(j, 0.31, 19), 0.075, iron);
      }
    }
    mesh.bar(pt(u, 0, 20.2), pt(end, 0, 20.2), 0.175, paint);
    return { mesh, u, end, k };
  });
  const members = [mast, cab, weight, hook, ...stays.map((t) => t.mesh), ...bays.map((t) => t.mesh)];
  const toe: Point = pt(-0.65, 0, 0.36);
  return { members, mast, cab, weight, hook, stays, bays, toe, pt };
}

function steelwork(town: Town) {
  const posts = Array.from({ length: 4 }, (_, j) =>
    Array.from({ length: 5 }, (_, i) => {
      const x = 98 + i * 5,
        y = 27 + j * 5,
        levels = 3 - Number(i + j > 4) - Number(i + j > 6);
      const p = stand(town, 'bridge-pier', x, y, 0.58, 0.58, (g, p) => {
        box(g, p.x - 0.17, p.y - 0.17, 0, 0.92, 0.92, 0.41, 0x949791);
        box(g, p.x, p.y, 0.41, 0.58, 0.58, 0.24, red);
      });
      p.fragmentColor = red;
      const column = new Part();
      column.box(x - 0.09, y - 0.18, 0.59, 0.18, 0.36, levels * 4 + 0.24, red);
      for (const v of [-0.23, 0.13]) column.box(x - 0.25, y + v, 0.59, 0.5, 0.1, levels * 4 + 0.24, primer);
      for (let k = 1; k <= levels; k++) column.box(x - 0.29, y - 0.28, k * 4 - 0.12, 0.58, 0.56, 0.49, red);
      return { x, y, i, j, levels, p, column, age: 0, shock: Infinity, hit: false };
    }),
  );
  const girders = posts.flatMap((row, j) =>
    row.flatMap((a, i) =>
      [row[i + 1], posts[j + 1]?.[i]].flatMap((b, axis) => {
        if (!b) return [];
        const { x, y } = a,
          w = axis ? 0.28 : 5,
          d = axis ? 5 : 0.28;
        const span = Array.from({ length: Math.min(a.levels, b.levels) }, (_, k) => {
          const m = new Part(),
            z = (k + 1) * 4;
          m.light = k === 0;
          m.box(x - 0.09, y - 0.09, z - 0.24, w, d, 0.39, red);
          for (const dz of [-0.27, 0.13]) m.box(x - 0.14, y - 0.14, z + dz, w + 0.1, d + 0.1, 0.085, primer);
          if ((!axis && j === 3 && i === 0) || (axis && i === 4 && j === 1) || (!axis && j === 0 && i === 2)) {
            m.bar([x, y, z - 3.75], [b.x, b.y, z - 0.17], 0.13, steel);
            m.bar([x, y, z - 0.17], [b.x, b.y, z - 3.75], 0.13, iron);
          }
          return m;
        });
        return [{ a, b, span, down: false, age: 0, fromA: false }];
      }),
    ),
  );
  const decks = posts.slice(0, 2).flatMap((row, j) =>
    row.slice(0, 3 - j).map(({ x, y, p }, i) => {
      const h = j ? 4.24 : 8.24,
        mesh = new Part();
      mesh.box(x, y, h, 5, 5, 0.14, 0x879093);
      for (let m = 0; m < 10; m++)
        mesh.bar([x + 0.5 * m, y, h + 0.18], [x + 0.5 * m, y + 5, h + 0.18], 0.07, silver, 0.4);
      for (const u of [0.1, 2.5, 4.9]) mesh.bar([x + u, y + 4.91, h + 0.16], [x + u, y + 4.91, h + 0.98], 0.087, gold);
      mesh.bar([x, y + 4.91, h + 0.98], [x + 5, y + 4.91, h + 0.98], 0.09, paint);
      return { supports: [p, row[i + 1].p, posts[j + 1][i].p, posts[j + 1][i + 1].p], mesh };
    }),
  );
  return { posts: posts.flat(), girders, decks };
}

export function buildWorks(town: Town) {
  const { posts, girders, decks } = steelwork(town);
  const mast = stand(town, 'bridge-pier', mastX, mastY, 1.85, 1.85, (g, p) =>
    box(g, p.x, p.y, 0, p.w, p.d, 0.39, 0x707873),
  );
  mast.fragmentColor = gold;
  mast.hp = mast.maxHp = 40;
  const towers = [
    [75, 51.9, 18],
    [56.15, 58, 16],
    [27.1, 58, 15],
    [10, 58.2, 13],
    [87.6, 57, 15],
    [86.62, 77.8, 15],
    [87.95, 39, 14],
  ].map(([x, y, h]) => {
    const foot = stand(town, 'bridge-pier', x, y, 1.6, 1.6, (g, p) => box(g, p.x, p.y, 0, p.w, p.d, 0.23, 0x737779));
    foot.fragmentColor = steel;
    const mesh = new Part();
    lattice(mesh, x, y, h);
    return {
      x,
      y,
      h,
      foot,
      mesh,
      age: 0,
      art: assembly('pylon-' + x, [mesh]),
      tripped: false,
    };
  });
  type Anchor = { x: number; y: number; h: number; alive: () => boolean };
  const wires: { a: Anchor; b: Anchor; art: DecorPiece }[] = [];
  function join(a: Anchor, b: Anchor, end = false) {
    const sag = Math.min(2.2, Math.hypot(a.x - b.x, a.y - b.y) * 0.095);
    const art = piece(
      Math.min(a.x, b.x) - 0.4,
      Math.min(a.y, b.y) - 3,
      Math.abs(a.x - b.x) + 1,
      Math.abs(a.y - b.y) + 6,
      Math.max(a.h, b.h) + 1,
      (g) => {
        for (const sign of [-1, 1])
          for (const dz of [1.96, 4.96]) {
            const pt = (f: number): Point => [
              a.x + (b.x - a.x) * f,
              a.y + (b.y - a.y) * f + sign * (2.55 - (end ? 1.87 * f : 0)),
              a.h - dz + (b.h - a.h + (end ? dz : 0)) * f - 4 * sag * f * (1 - f),
            ];
            for (let i = 0; i < 9; i++) rod(g, pt(i / 9), pt((i + 1) / 9), 0.064, 0x222b30);
          }
      },
    );
    wires.push({ a, b, art });
  }
  const ties = towers.map((t) => ({ ...t, alive: () => !t.foot.broken }));
  for (const [a, b] of [
    [0, 1],
    [1, 2],
    [2, 3],
    [0, 4],
    [4, 5],
    [0, 6],
  ])
    join(ties[a], ties[b]);
  const connections = new Map<Prop, Building>();
  for (const [i, name, gx, gy] of [
    [1, 'INFINITE SCROLL', 11, 2],
    [4, 'REPLY ALL', 0, 2],
    [5, 'SLOP FACTORY', 11, 0],
    [6, 'AUTO COMPLETE', 11, 6],
  ] as const) {
    const b = town.buildings.find((b) => b.name === name)!;
    connections.set(towers[i].foot, b);
    const cell = b.grid[b.floors - 1][gx][gy];
    join(
      ties[i],
      {
        x: b.x + gx * 2 + 1,
        y: b.y + gy * 2 + 1,
        h: b.floors * 2.35 + 0.24,
        alive: () => !b.retired && !b.fullyDown && cellPresent(cell),
      },
      true,
    );
  }
  const fittings = town
    .planGimmicks!.slice(0, 2)
    .flatMap((g) => g.triggers)
    .map(fitting);
  const dust = impacts();
  const shell = coolingShell(
    town.buildings.find((b) => b.monument?.definition.figure === 'cooling-tower')!,
    dust,
  );
  const crane = buildCrane();
  const steelParts = [...posts.map((p) => p.column), ...girders.flatMap((g) => g.span), ...decks.map((d) => d.mesh)];
  // Put the folded assembly in front of its footing, including the frame
  // where the far end of the jib crosses the first row of columns.
  const frame = assembly('frame', [...steelParts, ...crane.members], depthKey(mastX, mastY + 0.5, 0));
  const assemblies = [frame, shell.art, ...fittings.map((f) => f.art), ...towers.map((t) => t.art)];
  const airborne = [...steelParts, ...crane.members, ...towers.map((t) => t.mesh)];
  let fall = 0;
  town.placeShade = (layer) => {
    for (const a of assemblies) a.shade(layer);
  };
  function paintWorks(pieces: DecorPiece[]) {
    for (const a of assemblies) a.show(pieces);
    dust.show(pieces);
    for (const s of wires) if (s.a.alive() && s.b.alive()) pieces.push(s.art);
  }
  function step(dt: number, fx: ParticlePool, events: WorldEvent[], trip: (b: Building) => void) {
    dust.step(dt);
    for (const f of fittings) f.step(dt, town, fx);
    shell.step(dt, town, fx);
    let cash = 0;
    const strike = (p: (typeof posts)[number]) => {
      if (p.p.broken) return;
      cash += destroyProp(town, p.p, fx, events, p.x + 1, p.y);
      p.hit = true;
      dust.hit([p.x, p.y, 4 * p.levels], 'shear');
      fx.arcSparks(p.x, p.y, p.levels * 4, 0.56);
      // Transfer the impact through connected bays only. A blade hit on a
      // lone support still releases just its own beams.
      for (const g of girders) {
        const next = g.a === p ? g.b : g.b === p ? g.a : undefined;
        if (next && !next.p.broken)
          next.shock = Math.min(next.shock, next.j === p.j ? 0.32 : 0.236 + 0.018 * (next.i % 3));
      }
    };
    if (mast.broken && fall < 1.94) {
      if (!fall) dust.hit([mastX, mastY, 0.6], 'shear');
      fall += dt;
      const { mast: shaft, pt, toe, cab, weight, hook, bays, stays } = crane;
      const theta = Math.min(Math.PI / 2, (Math.PI / 2) * (fall / 1.94) ** 2);
      const swing = hinge(toe, -1, 0, theta);
      for (const m of crane.members) if (!m.released && m !== hook) m.move(swing);
      if (!hook.released) {
        const pin = pt(-16, 0.39, 19),
          [u, v, h] = swing(pin);
        hook.move(hinge(pin, 1, 0, theta * 0.46, 0, u - pin[0], v - pin[1], h - pin[2]));
        if (h < 18.5) hook.release(-2, 0.82, -3, 1.15, 2.16, 0.31);
      }
      // Test the lower chord against the top of every standing pier it
      // spans. Release only the bay which actually caught on the frame.
      for (const { mesh, u, end, k } of bays) {
        if (mesh.released) continue;
        const a = swing(pt(u, 0, 19)),
          b = swing(pt(end, 0, 19));
        const hit = posts.find((p) => {
          if (p.j !== 2 || p.p.broken || p.x < a[0] - 0.28 || p.x > b[0] + 0.28) return false;
          const f = clamp((p.x - a[0]) / Math.max(0.001, b[0] - a[0]));
          return a[2] + (b[2] - a[2]) * f <= p.levels * 4 + 0.87;
        });
        if (hit) strike(hit);
        if (hit || mesh.low[2] < 0.34 || (k < 5 && theta > 0.63 + 0.119 * k)) {
          const sign = k % 2 ? 1 : -1;
          mesh.release(-2.7 + k * 0.38, sign * (1.5 + 0.26 * k), hit ? -4 : -8, Math.PI, sign * 0.59, sign * 0.43);
          fx.burst('metal', a[0], a[1], Math.max(0.34, a[2]), 0.52);
          for (const t of stays)
            if (t.u >= u && t.u <= end && !t.mesh.released) t.mesh.release(-2.8, 0.4, -5, Math.PI, 0.36, 0.08);
        }
      }
      if (theta > 0.64 && !weight.released) weight.release(-3.6, 2.8, -1, 2.2, 2.1, -0.55);
      if (theta > 0.82 && !cab.released) cab.release(-3.8, 1.4, -9, 2.96, 1.64, 0.56);
      for (const p of posts) {
        if (p.p.broken || p.j !== 2) continue;
        const reach = toe[0] - p.x;
        if (reach <= 9.68 * Math.sin(theta) && 0.36 + (reach / Math.tan(theta) - 0.86) / G <= p.levels * 4 + 0.81)
          strike(p);
      }
      if (theta >= Math.PI / 2) {
        shaft.release(-0.62, 0.34, 0.5, 0.88, 0.05, 0.06);
        for (const m of crane.members) if (!m.released) m.release(-1, 0.32, -2, 1, 0.48, 0.09);
        const [x, y] = shaft.center;
        fx.radialDust(x, y, 3.1, 16);
        events.push({ kind: 'collapse', x, y, z: 0.2, mag: 1.7 });
      }
    }
    for (const p of posts) {
      if (!p.p.broken && (p.shock -= dt) <= 0) strike(p);
      if (!p.p.broken || p.column.released) continue;
      p.age += dt;
      const dir = Math.PI + 0.51 * Math.sin(7 * p.x + 4 * p.y) + (p.j - 2) * 0.57;
      const t = p.age / (0.86 + 0.045 * p.levels);
      const angle = Math.min(Math.PI / 2, 1.27 * t * t + (p.hit ? 0.49 : 0.21) * t);
      p.column.move(hinge([p.x, p.y, 0.59], Math.cos(dir), Math.sin(dir), angle));
      if (angle >= Math.PI / 2) p.column.release(-0.43, 0.16, -1, dir, 0.04, 0.06);
    }
    for (const g of girders)
      if (g.a.p.broken || g.b.p.broken) {
        if (!g.down) g.fromA = g.a.p.broken;
        g.down = true;
        g.age += dt;
        const [pivot, end] = g.fromA ? [g.b, g.a] : [g.a, g.b];
        const dx = (end.x - pivot.x) / 5,
          dy = (end.y - pivot.y) / 5;
        for (const [k, m] of g.span.entries()) {
          if (m.released) continue;
          const t = Math.max(0, g.age - 0.03 * k),
            z = (k + 1) * 4;
          const angle = 1.23 * t * t;
          m.move(hinge([pivot.x, pivot.y, z], dx, dy, angle));
          if (pivot.p.broken || t > 0.26 + 0.047 * Math.sin(k * 3 + pivot.x)) {
            const yaw = Math.sin(k * 11 + end.y * 0.81 + pivot.x);
            m.release(
              dx * 0.78 - dy * yaw,
              dy * 0.78 + dx * yaw,
              -11 * t,
              Math.atan2(dy, dx),
              0.23 + 0.58 * t,
              0.64 * yaw,
            );
          }
        }
      }
    for (const d of decks)
      if (!d.mesh.released) {
        const i = d.supports.findIndex((p) => p.broken);
        if (i >= 0)
          d.mesh.release(
            i % 2 ? 0.75 : -0.75,
            i >= 2 ? 0.61 : -0.61,
            -0.42,
            (i >= 2 ? 1 : -1) * (i % 2 ? 0.76 : 2.38),
            0.53,
            0.18,
          );
      }
    for (const t of towers)
      if (t.foot.broken && !t.tripped) {
        t.tripped = true;
        fx.arcSparks(t.x, t.y, 3, 1.7);
        events.push({ kind: 'spark', x: t.x, y: t.y, z: 2, mag: 1.2 });

        const hall = connections.get(t.foot);
        if (hall) trip(hall);
        else if (t === towers[2] || t === towers[3]) trip(connections.get(towers[1].foot)!);
      }
    for (const t of towers)
      if (t.foot.broken && !t.mesh.released) {
        t.age += dt;
        const a = Math.min(Math.PI / 2, t.age * t.age * 0.96);
        t.mesh.move(hinge([t.x - 1.18, t.y, 0], -1, 0, a));
        if (a >= Math.PI / 2) t.mesh.release(-0.27, 0.15, -0.8, 0, 0.08, 0.12);
      }
    for (const m of airborne)
      if (m.released) {
        const contact = m.step(dt, town, fx);
        if (contact) dust.hit(contact, 'steel');
      }
    return cash;
  }
  return { mast, towers, posts, girders, step, paintWorks, shell, crane };
}
export type Works = ReturnType<typeof buildWorks>;
