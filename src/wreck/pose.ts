import type { Cmd } from '../render/WorldRenderer';
import { worldToScreen } from '../world/iso';
import { FLOOR_Z } from '../game/constants';
import { spawnCollapseDebris, type CollapseSpawn } from '../sim/debris';
import type { Town } from '../world/town';
import { material, pigment, type Rule } from './plan';

/** Offset each storey in the projection. Keep the colliders on their support grid until release. */
export class Lean {
  x = 0;
  y = 0;
  constructor(private floors: number) {}
  paint(cmds: Cmd[], start: number) {
    const delta = worldToScreen(this.x, this.y);
    for (let i = start; i < cmds.length; i++) {
      const c = cmds[i];
      const height = ((c.floor ?? (c.key?.includes(':roof:') ? this.floors - 1 : 0)) + 0.5) * FLOOR_Z;
      cmds[i] = { ...c, offsetX: (c.offsetX ?? 0) + height * delta.x, offsetY: (c.offsetY ?? 0) + height * delta.y };
    }
  }
}

/** Retain the simulation's body budget, including the overflow path into the pile. */
export function spawnStyled(town: Town, spawn: CollapseSpawn, cap: number, r: Rule) {
  const bodies = spawnCollapseDebris(town, { ...spawn, material: material(r), tint: pigment(r) ?? spawn.tint }, cap);
  for (const body of bodies) {
    const scale = r.size ?? 1,
      scatter = r.scatter ?? 1;
    body.w *= scale;
    body.d *= scale;
    body.vx *= scatter;
    body.vy *= scatter;
    body.vz *= Math.sqrt(scatter);
    if (r.stay === 'heavy') {
      body.layer = 'remnant';
      body.mass *= 1.6;
      body.wreckStay = 2;
    }
    if (r.stay === 'light') {
      body.layer = 'fragment';
      body.mass *= 0.45;
      body.wreckStay = 0.35;
    }
  }
}
