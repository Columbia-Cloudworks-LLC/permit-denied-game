import type { CountyWorks } from '../game/countyWorks';
import { centre, range, type Point } from '../game/worksSites';
import { cellWorldBox, cellPresent, type WorldEvent } from '../structure/types';
import { applyCellDamage } from '../structure/building';
import { destroyProp } from './assets';
import type { OrderKind } from '../game/raidPlan';
import { hazardsOf } from './fuse';
import { burstAt, charAt, igniteWreck } from './ignition';
import { igniteCell, wetness } from './hazards';
import { damp } from './saturation';
import { wreckFromAbove } from '../vehicle/runtime';
import type { ParticlePool } from '../fx/particles';
import type { Dozer } from '../vehicle/dozer';

/** Shells, Marine charges and aircraft share the same contact path.
 * Return actual destruction, including utility and vehicle chain reactions. */
export function blast(
  w: CountyWorks,
  r: Point & { z: number },
  radius: number,
  power: number,
  d: Dozer,
  fx: ParticlePool,
  events: WorldEvent[],
  source?: { kind: OrderKind; angle: number } & Partial<Point>
) {
  const t = w.town;
  const hazards = hazardsOf(t);
  const wet = wetness(t.weather);
  const submerged = damp(t, r.x, r.y);
  const cold = source?.kind === 'ice' || source?.kind === 'hook';
  const hot = !cold && !submerged;
  const dx = Math.cos(source?.angle ?? 0), dy = Math.sin(source?.angle ?? 0);
  const heavy = power >= 400;
  const sweep = power < 150 && source && source.kind !== 'marine';
  // IGNITION heights are relative to the local terrain. Keep the original
  // contact and damage clock. A second fuse here would pay for the hit twice.
  const front = submerged || source?.kind === 'ice' ? 'steam' : cold ? 'impact'
    : heavy ? 'breach' : sweep ? 'strafe' : 'shell';
  const scale = radius * (heavy ? 0.86 : sweep ? 0.58 : 0.78);
  burstAt(hazards, front, r.x, r.y, 0.35, scale, dx, dy);
  if (hot) {
    charAt(hazards, r.x, r.y, 0.04, scale * (sweep ? 0.48 : 0.78));
    if (sweep) {
      const x = r.x - (source.x ?? r.x), y = r.y - (source.y ?? r.y);
      const across = Math.abs(y*dx - x*dy) > Math.abs(x*dx + y*dy);
      hazards.burn.scars.at(-1)!.bearing = source.angle + (across ? Math.PI/2 : 0);
    }
    if (heavy) burstAt(hazards, 'dust', r.x, r.y, 0.14, radius, dx, dy);
    // Sequences of cannon hits must not strobe the entire screen.
    if (!sweep && hazards.flash < 0.12) {
      hazards.flash = heavy ? 0.83 : 0.35;
      hazards.flashTint = 'fire';
    }
  }
  let cash = 0,
    vehicles = 0;
  if (range(d, r) < radius && Math.abs((d.elev ?? 0) - r.z) < 3 && !d.fall) {
    const a = Math.atan2(d.y - r.y, d.x - r.x);
    d.heat += d.bladeDown ? 8 : 17;
    d.track += d.bladeDown ? 12 : 22;
    d.lastImpact = 0.6;
    d.vx += Math.cos(a) * 5;
    d.vy += Math.sin(a) * 5;
  }
  for (const v of t.vehicles) {
    const dist = range(r, v);
    if (dist > radius + 2 || v.afloat || v.rail || Math.abs(v.elev - r.z) > 2.5) continue;
    const a = Math.atan2(v.y - r.y, v.x - r.x);
    if (dist <= radius && v.status !== 'wreck') {
      wreckFromAbove(v, 13);
      if (w.ignitionImpacts && hot) igniteWreck(t, hazards, v, wet);
      vehicles++;
    }
    w.toss(v, false);
    v.vx += Math.cos(a) * (13 - dist);
    v.vy += Math.sin(a) * (13 - dist);
    v.omega += 1.8;
  }
  for (const p of t.props) {
    if (
      p.broken ||
      Math.abs(p.elev - r.z) > 2.5 ||
      Math.abs(p.x - r.x) > radius + p.w ||
      Math.abs(p.y - r.y) > radius + p.d
    )
      continue;
    if (range(r, centre(p)) < radius && !w.siege?.battle?.absorbs(p, power)) cash += destroyProp(t, p, fx, events, r.x, r.y);
  }
  for (const b of t.buildings) {
    if (
      b.retired ||
      Math.abs(b.elev - r.z) > 4 ||
      b.x > r.x + radius ||
      b.y > r.y + radius ||
      b.x + b.w * b.cellSize < r.x - radius ||
      b.y + b.d * b.cellSize < r.y - radius
    )
      continue;
    for (const cell of b.cells) {
      if (cell.floor !== 0 || !cellPresent(cell)) continue;
      const q = centre(cellWorldBox(b, cell)),
        dist = range(q, r);
      if (dist > radius) continue;
      const angle = Math.atan2(q.y - r.y, q.x - r.x);
      const burn = w.ignitionImpacts && hot && dist < radius * 0.88 && cell.material === 'wood';
      cash += applyCellDamage(
        b,
        cell,
        power * (1 - (0.72 * dist) / radius),
        Math.cos(angle),
        Math.sin(angle),
        fx,
        events
      );
      if (burn) igniteCell(t, b, cell, (heavy ? 12 : 6) * (1 - wet * 0.7));
    }
  }
  // Wake actual fallen pieces at the impact grade. Leave upper decks alone.
  if (w.ignitionImpacts) for (const chunk of t.rubble) {
    if (Math.abs(chunk.elev - r.z) > 2.5) continue;
    const x = chunk.x - r.x, y = chunk.y - r.y;
    if (Math.abs(x) > radius || Math.abs(y) > radius) continue;
    const distance = Math.hypot(x, y);
    if (distance >= radius) continue;
    const push = (1 - distance / radius) * (heavy ? 10 : 5) / Math.max(0.5, Math.sqrt(chunk.mass));
    chunk.vx += push * x / (distance || 1);
    chunk.vy += push * y / (distance || 1);
    chunk.vz = Math.max(chunk.vz, push * 0.65);
    chunk.sleeping = false;
    chunk.sleepT = 0;
  }
  for (const g of w.siege?.gates ?? []) if (range(g, r) < radius + 1) g.broken = true;
  fx.radialDust(r.x, r.y, r.z + 0.35, 23);
  if (hot) fx.sparks(r.x, r.y, dx, dy, heavy ? 14 : 4, 3.8);
  events.push({ kind: 'impact', x: r.x, y: r.y, z: r.z + 0.8, mag: 2.3, material: 'metal' });
  return { cash, vehicles };
}
