import { mixSeed, Rng } from '../game/rng';
import { FLOOR_Z } from '../game/constants';
import { applyCellDamage, startFall } from '../structure/building';
import { startDeadLoad } from '../structure/rooftop';
import { cellCenter, cellPresent, type RoofSection, type WorldEvent } from '../structure/types';
import type { RoofHit } from '../sim/recovery';
import type { ParticlePool } from './particles';

type Edge = 'west' | 'north' | 'east' | 'south';
type Fracture = {
  strips: number;
  /** Seconds to traverse the crown, then seconds it hangs before the foot gives. */
  shear: number;
  hold: number;
  lift: number;
  twist: number;
  feature: 'cornice' | 'duct' | 'parapet' | 'marquee';
};
export type StrikeOverrides = Partial<Record<Edge, Partial<Fracture>>>;
const profiles: Record<Edge, Fracture> = {
  west: { strips: 2, shear: 0.4, hold: 0.45, lift: 10, twist: 1, feature: 'cornice' },
  north: { strips: 3, shear: 0.52, hold: 0.42, lift: 12, twist: -1, feature: 'duct' },
  east: { strips: 4, shear: 0.59, hold: 0.34, lift: 9, twist: -1, feature: 'parapet' },
  south: { strips: 2, shear: 0.44, hold: 0.58, lift: 11, twist: 1, feature: 'marquee' },
};
const buildings: Record<string, StrikeOverrides> = {
  'bmo-palace': {
    west: { lift: 13, hold: 0.58 },
    north: { shear: 0.64 },
    east: { strips: 5 },
    south: { hold: 0.7, lift: 14 },
  },
};

export type FlyingPanel = {
  roof: RoofSection;
  x: number;
  y: number;
  z: number;
  start: number;
  speed: number;
  drift: number;
  spin: number;
  roll: number;
  yaw: number;
  lift: number;
};

/** All references point into EncoreWorld's private cast. Section vertices are already
 * in world XY. Keep the actual roof outline, including setbacks and pitched gables. */
export class CrownStrike {
  readonly edge: Edge;
  readonly style: Fracture;
  readonly panels: FlyingPanel[] = [];
  private queue: { at: number; fire(): void }[] = [];
  private next = 0;
  private detachedAt?: number;
  private events: WorldEvent[] = [];
  readonly x: number;
  readonly y: number;
  readonly dx: number;
  readonly dy: number;
  readonly snag: number;
  readonly release: number;
  constructor(
    readonly hit: RoofHit,
    x: number,
    y: number,
    heading: number,
    fx: ParticlePool
  ) {
    const b = hit.building,
      cs = b.cellSize;
    const dx = (this.dx = Math.cos(heading)),
      dy = (this.dy = Math.sin(heading));
    const w = b.w * cs,
      d = b.d * cs;
    const east = dx > 0;
    const north = dy > 0;
    // Whichever slab was entered last is the struck edge, including corner grazes.
    const ax = Math.abs(dx) < 1e-6 ? -Infinity : (b.x + (east ? -0.72 : w + 0.72) - x) / dx;
    const ay = Math.abs(dy) < 1e-6 ? -Infinity : (b.y + (north ? -0.72 : d + 0.72) - y) / dy;
    const alongX = ax > ay;
    const edge = (this.edge = alongX ? (east ? 'west' : 'east') : north ? 'north' : 'south');
    const style = (this.style = { ...profiles[edge], ...buildings[b.archetypeId]?.[edge], ...b.roofStrikes?.[edge] });
    this.x = Math.max(b.x, Math.min(b.x + w, x + dx * (hit.enter + 0.72)));
    this.y = Math.max(b.y, Math.min(b.y + d, y + dy * (hit.enter + 0.72)));
    const offset = (px: number, py: number) => (py - this.y) * dx - (px - this.x) * dy;
    const bias = offset(b.x + w / 2, b.y + d / 2);
    this.snag = Math.abs(bias) > 0.52 ? Math.sign(bias) : style.twist;
    const timing = (px: number, py: number) => {
      const depth = alongX ? (px - b.x) / w : (py - b.y) / d;
      const progress = (alongX ? east : north) ? depth : 1 - depth;
      const strip = Math.floor(style.strips * Math.min(0.999, Math.max(0, progress)));
      return (
        style.shear *
        ((0.58 * strip) / style.strips +
          0.24 * progress +
          0.18 * Math.min(1, Math.abs(offset(px, py)) / (alongX ? d : w)))
      );
    };
    const top = Math.round((hit.top - b.elev) / FLOOR_Z) - 1;
    const queue = (at: number, fire: () => void) => this.queue.push({ at, fire });
    queue(0, () => {
      fx.burst('spark', this.x, this.y, hit.top, 3.2);
      fx.burst('metal', this.x, this.y, hit.top, 1.7);
      if (style.feature === 'marquee') b.facadeDetails = b.facadeDetails.filter((a) => a.kind !== 'rooftop-sign');
      b.directedPanels = true;
      if (!b.coreCollapse) b.roofImpact = { x: this.x, y: this.y, dx, dy, floor: top };
      if (b.coreCollapse && top === b.floors - 1) b.strippedCrown = true;
      b.visualRevision++;
    });
    const mounted = b.placeRoof && b.roofs.every((r) => r.state === 'intact');
    for (const r of b.roofs) {
      if (r.floor < top || !r.verts.length) continue;
      const average = (axis: 'x' | 'y' | 'z') => r.verts.reduce((s, v) => s + v[axis], 0) / r.verts.length;
      const px = average('x'),
        py = average('y'),
        z = average('z');
      const start = timing(px, py),
        side = offset(px, py);
      queue(start, () => {
        if (r.state === 'gone' || r.state === 'falling') return;
        if (mounted && this.detachedAt === undefined) {
          this.detachedAt = start;
          b.crownMotion = { age: 0, dx, dy };
        }
        r.state = 'gone';
        b.structureDirty = b.roofDirty = b.collisionDirty = true;
        b.visualRevision++;
        // Leave large silhouettes among finer roofing fragments.
        const noise = Math.sin(78.63 * r.id + 9 * side);
        if (b.roofs.length > 26 && noise < (mounted ? 0.38 : -0.12)) {
          fx.burst('metal', px, py, z + b.elev, 0.45);
          return;
        }
        // Sampling the impulse independently of the survival test keeps
        // the largest sheets from all reaching their apex together. Use a
        // per-section stream so missing neighbours never change a replay.
        const rng = new Rng(mixSeed(r.id));
        const direction = Math.sign(side) || this.snag;
        this.panels.push({
          roof: r,
          x: px,
          y: py,
          z,
          start,
          speed: rng.range(3.2, 11.4),
          drift: side * 0.53 + rng.range(-2.8, 2.8),
          spin: direction * rng.range(2.3, 7.8),
          roll: rng.range(-3.2, 3.2),
          yaw: rng.range(-4.4, 4.4),
          lift: style.lift * rng.range(0.58, 1.24),
        });
      });
    }
    for (const unit of b.rooftop) {
      if (unit.floor < top) continue;
      queue(style.feature === 'duct' ? 0.02 : timing(b.x + (unit.gx + 0.5) * cs, b.y + (unit.gy + 0.5) * cs), () => {
        if (unit.state === 'mounted') startDeadLoad(b, unit);
      });
    }
    this.release = style.shear + style.hold;
    for (const c of b.cells) {
      if (!cellPresent(c) || (c.floor !== top && c.floor !== 0)) continue;
      const p = cellCenter(b, c),
        at = timing(p.x, p.y);
      queue(c.floor === top ? 0.07 + at : this.release + 0.48 * at, () => {
        if (!cellPresent(c)) return;
        applyCellDamage(b, c, 1e6, dx, dy, fx, this.events);
        // A direct strike tears the frame loose on contact. Waiting for
        // the normal breach timeout makes a missing wall reappear nearly
        // a second later, upright, just before it starts to fall.
        if (c.state === 'breached') {
          if (!b.coreCollapse) startFall(b, c, fx, this.events);
          else if (c.floor === top) {
            // The core animates the rest of the shell as one piece.
            c.state = 'gone';
            b.visualRevision++;
          }
        }
        c.fallDx = dx;
        c.fallDy = dy;
      });
    }
    this.queue.sort((a, b) => a.at - b.at);
  }
  advance(seconds: number) {
    while (this.next < this.queue.length && this.queue[this.next]!.at <= seconds) this.queue[this.next++]!.fire();
    const motion = this.hit.building.crownMotion;
    if (motion && this.detachedAt !== undefined) motion.age = seconds - this.detachedAt;
    this.events.length = 0;
  }
}
