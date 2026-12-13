import type { ParticlePool } from '../fx/particles';
import { DOZER } from '../game/constants';
import { applyCellDamage } from '../structure/building';
import { cellPresent, type Building, type WorldEvent } from '../structure/types';
import type { Dozer } from '../vehicle/dozer';
import { gradient } from '../world/elevation';
import type { Exhibit, Heap } from '../world/exhibit';
import { movementBlocked, terrainTraversalAt } from '../world/terrainFeatures';
import type { Town } from '../world/town';
import { damageObservers } from './demolition';
import { addDebrisBody } from './debris';

function slide(town: Town, p: Heap, dt: number, friction: number) {
  const x = p.x + p.vx * dt, y = p.y + p.vy * dt;
  if (x < town.minX || x > town.maxX || y < town.minY || y > town.maxY ||
      movementBlocked(terrainTraversalAt(town.features, x, y, town.surface), town.frozen)) {
    p.vx *= -.25; p.vy *= -.25;
  } else {
    p.x = x; p.y = y;
    if (!p.z && town.network.grade) {
      const slope = gradient(town.network.grade, x, y);
      p.vx -= slope.dx * 10 * dt; p.vy -= slope.dy * 10 * dt;
    }
  }
  p.vz -= 20 * dt;
  p.z = Math.max(0, p.z + p.vz * dt);
  if (!p.z) {
    p.vz = 0;
    p.vx *= 1 - friction * dt; p.vy *= 1 - friction * dt;
    if (p.vx*p.vx+p.vy*p.vy < .04) p.vx = p.vy = 0;
  }
}

/** Independent heaps instead of adding a sixth material to every world's rubble grid.
 * Dormant heaps wake on blade contact. Newly landed heaps entrain nearby light debris. */
function spill(town: Town, e: Exhibit, d: Dozer, dt: number) {
  const fx = Math.cos(d.heading), fy = Math.sin(d.heading);
  const reach = DOZER.bladeReach + .55, half = DOZER.bladeHalf * (d.bladeWidthMul ?? 1);
  const speed = d.vx*fx + d.vy*fy;
  const age = e.ages[0], b = e.targets[0];
  while (e.heaps.length < Math.min(96, 1 + Math.floor(age * 36))) {
    const i = e.heaps.length, theta = i*2.39996;
    const bin = b.silos?.[i%2]?.definition;
    const x = b.x + (bin ? bin.gx + bin.diameter/2 : b.w/2)*b.cellSize;
    const y = b.y + (bin ? bin.gy + bin.diameter/2 : b.d/2)*b.cellSize;
    const force = 3 + (i*17 % 11);
    e.heaps.push({x,y,vx:force*Math.cos(theta),vy:force*Math.sin(theta),z:6-age*1.8,vz:1,size:.72 + (i%6)*.095});
  }
  let load = 0;
  for (const p of e.heaps) {
    const dx = p.x-d.x, dy = p.y-d.y;
    if (!p.z && dx*dx+dy*dy < 16) {
      const along = dx*fx + dy*fy, across = dy*fx - dx*fy;
      if (Math.abs(across) < half+.4 && Math.abs(along-reach) < 1 && d.bladeDown && speed > .1) {
        e.pushed = true;
        p.vx = fx*(speed+1.5) - fy*across; p.vy = fy*(speed+1.5) + fx*across;
      }
      if (dx*dx+dy*dy < 2) load++;
    }
    if (!(p.vx || p.vy || p.z)) continue;
    const falling = p.z > 0;
    slide(town,p,dt,2.7);
    if (falling && !p.z) for (const r of town.rubble) {
      if (r.mass < 1 && (r.x-p.x)**2 + (r.y-p.y)**2 < 3) {
        r.vx += .4*p.vx; r.vy += .4*p.vy;
      }
    }
  }
  const drag = Math.max(.975,1-load*.3*dt);
  d.vx *= drag; d.vy *= drag;
}

function strike(b: Building, x: number, y: number, radius: number, fx: number, fy: number,
  particles: ParticlePool, events: WorldEvent[]) {
  let cash = 0;
  for (const c of b.cells) {
    if (c.floor > 1 || !cellPresent(c)) continue;
    const dx = b.x + (c.gx+.5)*b.cellSize-x, dy = b.y + (c.gy+.5)*b.cellSize-y;
    if (dx*dx+dy*dy < radius*radius) cash += applyCellDamage(b,c,200,fx,fy,particles,events);
  }
  return cash;
}

/** A severed walkway drops once, prying out its remaining mount. */
function dropWalkways(town: Town, e: Exhibit, dt: number, particles: ParticlePool, events: WorldEvent[]) {
  let cash = 0;
  for (const l of e.links) {
    if (l.fall >= 1) continue;
    if (!l.from) l.from = [l.a,l.b].find(b => e.ages[e.targets.indexOf(b)] >= 0);
    if (!l.from) continue;
    l.fall = Math.min(1,l.fall+dt*1.65);
    if (l.fall < 1) continue;
    const end = l.from === l.a ? 1 : 0, sign = end*2-1;
    const x = l.x + end*l.dx, y = l.y + end*l.dy, heading = Math.atan2(l.dy,l.dx);
    const fx = sign*Math.cos(heading), fy = sign*Math.sin(heading);
    events.push({kind:'collapse', x, y, z:0, mag:1.3, material:'metal'});
    particles.radialDust(x,y,2,12);
    for (let i=0;i<8;i++) {
      const u = (i+.5)/8;
      addDebrisBody(town,{x:l.x+l.dx*u,y:l.y+l.dy*u,w:1.15,d:.6,
        material:i%2?'glass':'metal',layer:'fragment',heading,vz:2,vx:fx,vy:fy});
    }
    const recipient = end ? l.b : l.a;
    const damage = strike(recipient,x,y,2.45,fx,fy,particles,events);
    if (damage) damageObservers.get(town)?.secondary(l.from, recipient);
    cash += damage;
  }
  return cash;
}

function roll(town: Town, e: Exhibit, d: Dozer, dt: number, particles: ParticlePool, events: WorldEvent[]) {
  const p = e.statue;
  const dx = p.x-d.x, dy = p.y-d.y, dist = Math.max(.01,Math.hypot(dx,dy));
  const speed = (dx*d.vx + dy*d.vy)/dist;
  p.contact = Math.max(0,p.contact-dt);
  if (e.ages[0] === 0 || (speed > .4 && dist < 3.8 && !p.contact && p.z < 1)) {
    const impulse = Math.min(21,Math.max(8,speed*1.2));
    const launch = e.ages[0] === 0 && dist < 6;
    p.vx = impulse*(launch ? Math.cos(d.heading) : dx/dist);
    p.vy = impulse*(launch ? Math.sin(d.heading) : dy/dist); p.vz = 4;
    p.z = Math.max(p.z, e.ages[0] === 0 ? 2.4 : .15);
    p.contact = .45;
    events.push({kind:'impact',x:p.x,y:p.y,z:p.z,mag:1.7,material:'metal'});
  }
  if (!(p.vx || p.vy || p.z)) return 0;
  slide(town,p,dt,1.1);
  const v = Math.hypot(p.vx,p.vy);
  p.spin += (p.vx > p.vy ? 1 : -1)*v*dt*.44;
  if (v < 3) return 0;
  for (const b of town.buildings) {
    if (b.fullyDown || b === e.targets[0] || p.x < b.x-2 || p.x > b.x+b.w*b.cellSize+2 ||
        p.y < b.y-2 || p.y > b.y+b.d*b.cellSize+2) continue;
    const cash = strike(b,p.x,p.y,2.3,p.vx/v,p.vy/v,particles,events);
    if (cash) { damageObservers.get(town)?.secondary(e.targets[0], b); p.vx *= .58; p.vy *= .58; return cash; }
  }
  return 0;
}

/** The top-heavy truss progressively tears its anchors after three uprights fail.
 * Use normal cell damage so the falling roof, debris and payments stay synchronized. */
function buckle(e: Exhibit, dt: number, particles: ParticlePool, events: WorldEvent[]) {
  const b = e.targets[0];
  if (!b.canopy || b.fullyDown) return 0;
  let lost = 0;
  for (const c of b.cells) if (!cellPresent(c)) lost++;
  if (lost < 3 || lost === b.cells.length) return 0;
  e.trussStrain += dt;
  if (e.trussStrain < .32) return 0;
  e.trussStrain = 0;
  const post = b.cells.find(cellPresent)!;
  return applyCellDamage(b, post, post.maxHp + (post.cladding?.hp ?? 0), 0, 1, particles, events);
}

export function stepExhibit(town: Town, e: Exhibit, d: Dozer, dt: number, events: WorldEvent[], particles: ParticlePool) {
  e.time += dt;
  for (let i=0; i<e.targets.length; i++) {
    if (e.ages[i] >= 0) { e.ages[i] += dt; continue; }
    const b = e.targets[i];
    if (b.visualRevision === e.revisions[i]) continue;
    e.revisions[i] = b.visualRevision;
    let broken = 0;
    for (const c of b.cells) if (!cellPresent(c)) broken++;
    const trigger = e.kind === 'grain' ? b.silos?.some(s => s.phase !== 'standing') || broken >= 2
      : b.canopy ? broken >= 1
      : e.kind === 'mall' ? broken >= 2 : broken >= Math.ceil(b.cells.length*.23);
    if (!trigger) continue;
    e.ages[i] = 0;
    if (!e.discovered && (!i || e.kind === 'mall' || e.kind === 'office')) {
      e.discovered = true;
      damageObservers.get(town)?.exhibit?.(b.name);
    }
    events.push({kind:'snap',x:b.x,y:b.y,z:2,mag:1.6,material:e.kind === 'mall' ? 'glass' : 'metal'});
  }
  if (e.ages[0] >= 0) {
    if (e.kind === 'grain') spill(town,e,d,dt);
    if (e.kind === 'cow' || e.kind === 'fair') {
      return roll(town,e,d,dt,particles,events) + buckle(e,dt,particles,events);
    }
  }
  return e.links.length ? dropWalkways(town,e,dt,particles,events) : 0;
}
