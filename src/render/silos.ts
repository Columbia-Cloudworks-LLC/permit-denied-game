import { farms } from './farms/registry';
import type { Graphics } from 'pixi.js';
import { FLOOR_Z, ISO_H, ISO_Z } from '../game/constants';
import type { RenderFrame } from './renderFrame';
import type { VisibilityFades } from './occlusion';
import type { WallSpan } from './buildingSurfaces';
import type { Cell } from '../structure/types';
import type { DebugView } from '../debug/view';
import { cellPresent, type Building } from '../structure/types';
import { siloCells, siloPose } from '../structure/silos';
import { depthKey } from '../world/iso';
import { drawWorldPoly } from './drawIso';
import { shade } from './palette';

type Cmd = {
  key?: string;
  version?: string;
  retain?: boolean;
  alpha?: number;
  depth: number;
  run: (g: Graphics) => void;
};
type Point = { x: number; y: number; z: number };
type Silo = NonNullable<Building['silos']>[number];
type SiloPose = ReturnType<typeof siloPose>;
const addPoly = (parts: Cmd[], points: Point[], color: number) =>
  parts.push({
    depth: Math.max(...points.map((v) => depthKey(v.x, v.y, v.z))),
    run: (g) => drawWorldPoly(g, points, color),
  });

// The many hoops around an intact bin don't move just because a neighbouring
// bin bursts. Cache the plan independently of camera fade and feed supports.
const shells = new WeakMap<Silo, { signature: string; commands: Cmd[] }>();

export function visibleSilos(b: Building, frame: RenderFrame, fades: VisibilityFades, light: string) {
  const { view, dozer } = frame;
  return siloCommands(b, view, (s, p) => {
    // Cut back just the cylinder crossed by the player's sightline.
    const x = p.x - dozer.x, y = p.y - dozer.y;
    const hides = frame.showPlayer && !view.overview && x + y > 0 && Math.abs(x - y) < p.radius * 1.414 + 2 &&
      (x + y) * ISO_H < (b.elev + p.height - (dozer.elev ?? 0)) * ISO_Z + 50;
    return fades.sample('silo:' + b.id + ':' + s.definition.id, hides ? .19 : 1, frame.dt);
  }, light);
}

// A bin rupture can revise the headhouse several times in one step.
// The farm painter's intact panels and shaft lining depend on the local
// cell. Broken edges, merged spans and custom walls keep the shell key.
export function siloPanelPaint(b: Building, s: WallSpan, receiver = '') {
  if (s.gx0 !== s.gx1 || s.gy0 !== s.gy1 || s.visual === 'broken-edge' ||
      b.placeWall || b.wallFrame || !farms?.farm(b)) return;
  const c = b.grid[s.floor]?.[s.gx0]?.[s.gy0];
  if (!c?.exterior[s.dir] || !cellPresent(c) || c.cladding?.hp === 0) return;
  return ['panel', s.visual, c.sag, !!b.powerOut, receiver].join(':');
}

export function siloLiningPaint(b: Building, c: Cell) {
  if (!farms?.farm(b)) return;
  return {
    stationaryId: 'lining:' + c.floor + ':' + c.gx + ':' + c.gy,
    interiorPaint: ['lining', c.material, c.sag, c.exterior.north, !!b.powerOut].join(':'),
  };
}

export function siloCommands(
  b: Building,
  view: DebugView,
  fade?: (s: Silo, p: SiloPose) => number,
  light = '',
) {
  const commands: Cmd[] = [];
  for (const s of b.silos ?? []) {
    if (s.phase === 'gone') continue;
    const pose = siloPose(b, s),
      alpha = fade?.(s, pose);
    if (s.phase !== 'standing') {
      const start = commands.length;
      pushSilo(commands, b, s, view);
      for (let i = start; i < commands.length; i++) commands[i]!.alpha = alpha;
      continue;
    }
    const d = s.definition;
    let signature = [
      b.x,
      b.y,
      b.cellSize,
      view.maxFloor,
      +view.walls,
      +view.roofs,
      +view.details,
      Number(!!s.stock),
    ].join(':');
    if (!s.stock) for (const c of siloCells(b, s)) signature += cellPresent(c) ? 'a' : 'b';
    for (const h of s.stock?.holes ?? []) signature += ':' + h.angle + ',' + h.z;
    let hit = shells.get(s);
    if (hit?.signature !== signature) {
      const parts: Cmd[] = [];
      pushSilo(parts, b, s, view);
      hit = { signature, commands: parts };
      shells.set(s, hit);
    }
    const version = signature + ':' + light;
    for (let i = 0; i < hit.commands.length; i++) {
      commands.push({
        ...hit.commands[i]!,
        key: 'silo:' + b.id + ':' + d.id + ':' + i,
        version,
        retain: true,
        alpha,
      });
    }
    if (view.details) {
      const feed = commands.length;
      pushFeedChute(commands, b, s, pose, view.maxFloor);
      for (let i = feed; i < commands.length; i++) {
        const c = commands[i]!;
        c.alpha = alpha;
        c.key = 'chute:' + b.id + ':' + d.id + ':' + (i - feed);
        c.version = version;
        c.retain = true;
      }
    }
  }
  return commands;
}
/** One silo drawn as a single sorted assembly, plus the feed chute from its mount while it stands. */
function pushSilo(commands: Cmd[], b: Building, s: Silo, view: DebugView): void {
  if (s.burst && s.phase === 'falling') return peel(commands, b, s, view);
  const p = siloPose(b, s),
    cells = siloCells(b, s),
    parts: Cmd[] = [];
  const point = (angle: number, z: number, r = p.radius) => ({
    x: p.x + Math.cos(angle) * r + z * s.dx * p.tilt,
    y: p.y + Math.sin(angle) * r + z * s.dy * p.tilt,
    z,
  });
  const height = Math.min(p.height, (view.maxFloor + 1) * FLOOR_Z);
  for (let i = 0; i < 32; i++) {
    const a = (i * Math.PI) / 16,
      c = ((i + 1) * Math.PI) / 16;
    if (view.walls) pushSiloStave(parts, s, cells, point, a, c, height, p.radius);
    if (view.roofs && height === p.height)
      addPoly(
        parts,
        [
          point(a, height),
          point(c, height),
          {
            x: p.x + height * s.dx * p.tilt,
            y: p.y + height * s.dy * p.tilt,
            z: height + 0.55 * (1 - s.progress),
          },
        ],
        shade(0xbec8bd, 0.8 + 0.15 * Math.cos(a)),
      );
  }
  parts.sort((a, c) => a.depth - c.depth);
  if (parts.length)
    commands.push({
      depth: Math.max(...parts.map((c) => c.depth)),
      run: (g) => {
        for (const c of parts) c.run(g);
        if (view.walls && view.details) farms?.bin(g, b, s, p, height, view.roofs);
        if (view.walls)
          for (const hole of s.stock?.holes ?? []) {
            const a = hole.angle,
              z = hole.z + 0.55;
            if (height < z + 0.4 || Math.cos(a) + Math.sin(a) <= 0) continue;
            const edge = (u: number, v: number, r = 0.05) => point(a + u / p.radius, z + v, p.radius + r);
            drawWorldPoly(
              g,
              [
                edge(-0.74, -0.53),
                edge(-0.61, 0.24),
                edge(-0.3, 0.33),
                edge(-0.12, 0.68),
                edge(0.12, 0.34),
                edge(0.65, 0.43),
                edge(0.58, -0.53),
                edge(0.22, -0.47),
                edge(0.05, -0.59),
              ],
              0x322c27,
            );
            drawWorldPoly(
              g,
              [
                edge(-0.64, -0.44),
                edge(-0.38, -0.14),
                edge(-0.1, -0.24),
                edge(0.41, -0.15),
                edge(0.54, -0.43),
                edge(0.05, -0.53),
              ],
              0x56402c,
            );
            drawWorldPoly(
              g,
              [edge(-0.71, -0.53), edge(-0.61, 0.24), edge(-0.89, 0.14, 0.39), edge(-0.83, -0.61, 0.47)],
              0xd7d5bd,
            );
            drawWorldPoly(
              g,
              [edge(0.65, 0.43), edge(0.95, 0.21, 0.43), edge(0.83, -0.63, 0.58), edge(0.58, -0.53)],
              0x697673,
            );
            drawWorldPoly(
              g,
              [edge(-0.74, -0.53), edge(0.58, -0.53), edge(0.38, -0.7, 0.4), edge(-0.42, -0.76, 0.34)],
              0x929b93,
            );
            drawWorldPoly(
              g,
              [edge(-0.72, -0.5), edge(0.58, -0.5), edge(0.58, -0.56), edge(-0.7, -0.56)],
              0xe6e1c8,
            );
            drawWorldPoly(
              g,
              [edge(-0.3, 0.33), edge(-0.12, 0.68), edge(-0.32, 0.73, 0.32), edge(-0.45, 0.52, 0.29)],
              0xe6e1c8,
            );
          }
      },
    });
}

// The foot of each stave kicks out first. The upper ring lags,
// folding at its seams, then hands off to independent metal bodies.
function peel(commands: Cmd[], b: Building, s: Silo, view: DebugView) {
  if (!view.walls) return;
  const p = siloPose(b, s),
    t = s.progress;
  const h = Math.min(p.height, (view.maxFloor + 1) * FLOOR_Z);
  for (let i = 0; i < 12; i++) {
    const a = ((i + 0.5) * Math.PI) / 6,
      wave = Math.sin(i * 8.54);
    const f = t + t * (1 - t) * wave * 0.37;
    const stave = (u: number, v: number, lip = 0) => {
      const reach =
        p.radius +
        Math.min(1, p.radius / 2.88) * (f * (1.87 - 3.28 * v) + 1.55 * Math.sin(Math.PI * f) * (1 - v)) +
        lip;
      const angle = a + ((u * Math.PI) / 12) * (1 - 0.22 * f) + 0.16 * f * wave;
      const z = h * v * (1 - f) + f * (1.91 + wave * 0.85 + 2.38 * v) + Math.sin(Math.PI * f) * (1 - v) * 0.85;
      return { x: p.x + Math.cos(angle) * reach, y: p.y + Math.sin(angle) * reach, z };
    };
    const color = shade(0xb5c3be, 0.76 + 0.19 * Math.cos(a) + wave * 0.09);
    const parts: Cmd[] = [];
    for (let j = 0; j < 3; j++) {
      const lo = j / 3,
        hi = (j + 1) / 3;
      addPoly(parts, [stave(-1, lo), stave(1, lo), stave(1, hi), stave(-1, hi)], shade(color, 1 - 0.07 * j));
    }
    for (let k = 0; k < 16; k++) {
      const v = (k + 0.42) / 16;
      addPoly(
        parts,
        [stave(-1, v, 0.02), stave(1, v, 0.02), stave(1, v + 0.008, 0.02), stave(-1, v + 0.008, 0.02)],
        shade(color, 0.74),
      );
    }
    addPoly(
      parts,
      [stave(-1, 0), stave(-1, 1), stave(-0.94, 1, 0.1), stave(-0.92, 0, 0.16)],
      shade(color, 1.26),
    );
    if (view.roofs)
      addPoly(
        parts,
        [stave(-1, 1), stave(1, 1), { x: p.x, y: p.y, z: h * (1 - f) + 0.55 + 3.4 * f }],
        shade(color, 1.14),
      );
    const base = stave(0, 0);
    commands.push({
      depth: depthKey(base.x, base.y, base.z),
      run: (g) => {
        for (const c of parts) c.run(g);
      },
    });
  }
}

/** One wall stave with its hoops; a stave over a destroyed cell starts a story up while the silo stands. */
function pushSiloStave(
  parts: Cmd[],
  s: Silo,
  cells: ReturnType<typeof siloCells>,
  point: (angle: number, z: number, r?: number) => Point,
  a: number,
  c: number,
  height: number,
  radius: number,
): void {
  const owner = cells.find(
    (cell) =>
      Math.round((a + Math.PI / 32) / (Math.PI / 4)) % 8 === Math.round(cell.silo!.angle / (Math.PI / 4)),
  );
  const damaged = owner && !cellPresent(owner);
  // A lost support tears the seam at its lip. The sheet below it
  // still restrains the heel until the shell unzips.
  const base = damaged && !s.stock && s.phase === 'standing' ? Math.min(FLOOR_Z, height) : 0;
  const color = shade(0xa8b5b1, 0.68 + (0.25 * (Math.cos(a - 0.5) + 1)) / 2);
  addPoly(parts, [point(a, base), point(c, base), point(c, height), point(a, height)], color);
  const hoop = radius + 0.012;
  for (let z = base + 0.2; z < height; z += 0.45)
    addPoly(
      parts,
      [
        point(a, z, hoop),
        point(c, z, hoop),
        point(c, Math.min(height, z + 0.025), hoop),
        point(a, Math.min(height, z + 0.025), hoop),
      ],
      shade(color, 0.82),
    );
}

function pushFeedChute(commands: Cmd[], b: Building, s: Silo, p: SiloPose, maxFloor: number): void {
  const feed = s.definition.feed,
    mount = b.grid[feed.floor]?.[feed.gx]?.[feed.gy];
  if (!mount || !cellPresent(mount) || feed.floor > maxFloor) return;
  if (s.definition.diameter === 3) {
    const index = b.silos!.indexOf(s),
      prev = b.silos![index - 1];
    if (prev && prev.phase !== 'standing') return;
    const start = prev ? siloPose(b, prev).x : b.x + 3.68 * b.cellSize;
    const rail = Math.max(...b.silos!.map((bin) => bin.definition.height)) + 0.88;
    commands.push({
      depth: depthKey(p.x + p.radius, p.y + p.radius, rail) + 1,
      run: (g) => {
        const q = (x: number, w: number, z: number) => ({ x, y: p.y + w, z: rail + z });
        const beam = (x: number, y: number, z: number, h: number, col: number, w = 0.22) =>
          drawWorldPoly(g, [q(x, w, z), q(y, w, z), q(y, w, z + h), q(x, w, z + h)], col);
        beam(p.x - 0.18, p.x + 0.18, p.height + 0.4 - rail, rail - p.height - 0.25, 0x5b645f);
        beam(start, p.x, 0, 0.16, 0x505958);
        drawWorldPoly(
          g,
          [q(start, -0.22, 0.16), q(p.x, -0.22, 0.16), q(p.x, 0.22, 0.16), q(start, 0.22, 0.16)],
          0xd7d8c6,
        );
        beam(start, p.x, 0.57, 0.055, 0xc08a39);
        beam(start, p.x, 0.32, 0.035, 0xb27c32);
        for (let i = 0; i <= 4; i++) {
          const x = start + ((p.x - start) * i) / 4;
          beam(x - 0.03, x + 0.03, 0.16, 0.45, 0x765339);
          if (i < 4)
            drawWorldPoly(
              g,
              [q(x, 0.22, 0.02), q(x + 0.06, 0.22, 0.02), q(x + 0.51, 0.22, -0.23), q(x + 0.44, 0.22, -0.23)],
              0x53605e,
            );
        }
      },
    });
    return;
  }
  const a = {
    x: b.x + (feed.gx + 0.5) * b.cellSize,
    y: b.y + (feed.gy + 0.5) * b.cellSize,
    z: (feed.floor + 1) * FLOOR_Z,
  };
  const c = { x: p.x, y: p.y, z: p.height + 0.45 };
  commands.push({
    depth: Math.max(depthKey(a.x, a.y, a.z), depthKey(p.x + p.radius, p.y + p.radius, p.height)) + 0.5,
    run: (g) =>
      farms?.spout(g, b, a, c) ||
      drawWorldPoly(
        g,
        [
          { ...a, y: a.y - 0.1 },
          { ...c, y: c.y - 0.1 },
          { ...c, y: c.y + 0.1 },
          { ...a, y: a.y + 0.1 },
        ],
        0x647c73,
      ),
  });
}
