import { roundNave } from './romanesque';
import { timberHall } from './aframe';
import { nave } from './cathedral';
import type { Graphics } from 'pixi.js';
import { roofCoverage } from '../structure/roof';
import { cellPresent, impactWear, type Building, type Cell, type RoofSection } from '../structure/types';
import { worldToScreen, depthKey } from '../world/iso';
import { plan, type Church } from './catalog';
import { drawChurch } from './exterior';
import { tone, type Point, type Surface } from './geometry';

type Support = Cell | RoofSection;
type Piece = { support?: Support; color: number; points: Point[] };
const cache = new WeakMap<Building, { shell: Piece[]; lining: Piece[]; pavement: Piece[] }>();

// Split a continuous facade or roof plane only where it crosses a grid line.
// Vertical faces on an integer boundary belong to the cell just inside it.
function divide(points: Point[], axis: 0 | 1, emit: (p: Point[]) => void) {
  const coords = points.map((p) => p[axis]);
  const cut = Math.floor(Math.min(...coords) + 1e-6) + 1;
  if (cut >= Math.max(...coords) - 1e-6) {
    emit(points);
    return;
  }
  const low: Point[] = [],
    high: Point[] = [];
  let a = points[points.length - 1];
  for (const b of points) {
    if ((a[axis] - cut) * (b[axis] - cut) < 0) {
      const t = (cut - a[axis]) / (b[axis] - a[axis]);
      const p: Point = [a[0] + t * (b[0] - a[0]), a[1] + t * (b[1] - a[1]), a[2] + t * (b[2] - a[2])];
      low.push(p);
      high.push(p);
    }
    if (b[axis] <= cut) low.push(b);
    if (b[axis] >= cut) high.push(b);
    a = b;
  }
  if (low.length >= 3) emit(low);
  if (high.length >= 3) divide(high, axis, emit);
}

function bind(c: Church, b: Building) {
  const shell: Piece[] = [],
    lining: Piece[] = [],
    pavement: Piece[] = [];
  const occupied = new Set(b.cells);
  const roofs = new Map<number, RoofSection>();
  for (const r of b.roofs) for (const { gx, gy } of roofCoverage(r)) roofs.set(gx + b.w * gy, r);
  const supports = new Map<number, Support>();
  function owner(x: number, y: number, roof: boolean) {
    const gx = Math.min(b.w - 1, Math.max(0, Math.ceil(x) - 1)),
      gy = Math.min(b.d - 1, Math.max(0, Math.ceil(y) - 1));
    const index = gx + gy * b.w,
      key = roof ? index + b.w * b.d : index;
    let support = supports.get(key);
    if (!support) {
      support = (roof ? roofs.get(index) : undefined) ?? b.grid[0][gx]?.[gy];
      // A projecting portico or a cornice in the notch between two wings.
      if (!support || (!('verts' in support) && !occupied.has(support))) {
        let best = Infinity;
        for (const cell of b.cells) {
          const dist = (gx - cell.gx) ** 2 + (gy - cell.gy) ** 2;
          if (dist < best) {
            best = dist;
            support = cell;
          }
        }
      }
      supports.set(key, support!);
    }
    return support;
  }
  function collect(surface: Surface, color: number, points: Point[]) {
    if (surface === 'parking') {
      pavement.push({ points, color });
      return;
    }
    // Belfries and domes move as single objects on their bearing bay.
    if (Array.isArray(surface)) {
      shell.push({ points, color, support: owner(surface[0], surface[1], true) });
      return;
    }
    divide(points, 0, (column) =>
      divide(column, 1, (p) => {
        const x = p.reduce((sum, v) => sum + v[0], 0) / p.length,
          y = p.reduce((sum, v) => sum + v[1], 0) / p.length;
        // From this camera the far slope is the chapel's interior ceiling.
        // Draw it behind the rafters, never over their hanging lights.
        const farSlope =
          c.key === 'aframe' &&
          surface === 'roof' &&
          x < b.w / 2 &&
          y < b.d &&
          p.some((v) => v[1] !== p[0][1]);
        const layer = farSlope ? lining : shell;
        layer.push({
          points: p,
          color: farSlope ? 0x624033 : color,
          support: owner(x, y, surface === 'roof'),
        });
      }),
    );
  }
  drawChurch(undefined, c, b.x, b.y, collect);
  // The back faces are visible through a breach. They follow the rear cells,
  // behind the standard floor and contents commands, never a second solid box.
  const [nave] = plan(c);
  for (const support of b.cells) {
    const { gx: x, gy: y, exterior } = support;
    const h = (x < nave.x || x >= nave.x + nave.w ? 3 : c.height) - 0.16;
    if (exterior.north)
      lining.push({
        support,
        color: tone(c.wall, 0.55),
        points: [
          [x, y, 0],
          [x + 1, y, 0],
          [x + 1, y, h],
          [x, y, h],
        ],
      });
    if (exterior.west)
      lining.push({
        support,
        color: tone(c.wall, 0.68),
        points: [
          [x, y, 0],
          [x, y + 1, 0],
          [x, y + 1, h],
          [x, y, h],
        ],
      });
  }
  const drawing = { shell, lining, pavement };
  cache.set(b, drawing);
  return drawing;
}

function paint(g: Graphics, b: Building, pieces: Piece[]) {
  const cs = b.cellSize;
  // Breached masonry is already drawn at stump height during the delay before
  // it falls. Once the last wall gives way, bring the remaining eaves with it.
  const unsupported = !b.cells.some(cellPresent);
  for (const { support: s, color, points } of pieces) {
    if (s?.state === 'gone') continue;
    const t = s?.state === 'falling' ? s.fallT : 0;
    const breach = s?.state === 'breached' || (s?.state === 'falling' && 'hp' in s && s.hp <= 0);
    const drop = breach || (unsupported && s && 'verts' in s) ? 0.72 + 0.28 * t * t : t * t;
    const sag = s?.sag ?? 0;
    const skin = s && 'cladding' in s ? s.cladding : undefined;
    const shade = breach ? 0.46 : s?.state === 'cracked' ? 0.63 : skin && !skin.hp ? 0.78 :
      s && 'hp' in s && impactWear(s.hp, s.maxHp) ? 0.84 : 1 - 0.45 * t;
    const coords: number[] = [];
    for (const [x, y, z] of points) {
      const p = worldToScreen(
        b.x + x * cs + (s?.fallDx ?? 0) * t,
        b.y + y * cs + (s?.fallDy ?? 0) * t,
        Math.max(0, z * cs * 1.55 * (1 - drop) - sag),
      );
      coords.push(p.x, p.y);
    }
    g.poly(coords).fill(shade === 1 ? color : tone(color, shade));
  }
}

export function churchCommands(c: Church, b: Building, alpha: number) {
  const { shell, lining, pavement } = cache.get(b) ?? bind(c, b);
  const cmds = [];
  if (pavement.length && !b.lotId)
    cmds.push({
      key: 'parking:' + b.id,
      depth: depthKey(b.x, b.y),
      alpha: 1,
      run: (g: Graphics) => paint(g, b, pavement),
    });
  if (
    (c.key === 'aframe' || b.cells.some((cell) => cell.state !== 'intact')) &&
    lining.some((p) => p.support?.state !== 'gone')
  )
    cmds.push({
      key: 'lining:' + b.id,
      depth: depthKey(b.x, b.y) + 1,
      alpha,
      run: (g: Graphics) => paint(g, b, lining),
    });
  if (
    (c.key === 'cathedral' || c.key === 'aframe' || c.key === 'romanesque') &&
    b.cells.some((cell) => cell.state !== 'intact')
  ) {
    cmds.push({
      key: 'nave:' + b.id,
      depth: depthKey(b.x + b.w * b.cellSize, b.y + b.d * b.cellSize) - 1,
      alpha,
      run: (g: Graphics) =>
        c.key === 'aframe' ? timberHall(g, b) : c.key === 'romanesque' ? roundNave(g, b) : nave(g, b),
    });
  }
  if (b.cells.some((cell) => cell.state !== 'gone') || b.roofs.some((r) => r.state !== 'gone'))
    cmds.push({
      key: 'church:' + b.id,
      depth: depthKey(b.x + b.w * b.cellSize, b.y + b.d * b.cellSize),
      alpha,
      run: (g: Graphics) => paint(g, b, shell),
    });
  return cmds;
}
