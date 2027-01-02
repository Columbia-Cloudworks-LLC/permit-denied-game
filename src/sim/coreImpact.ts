import { vehicleLoad } from '../vehicle/world';
import type { CoreImpact } from '../structure/coreCollapse';
import type { Material, WorldEvent } from '../structure/types';
import type { Town } from '../world/town';
import type { Dozer } from '../vehicle/dozer';
import type { ParticlePool } from '../fx/particles';

// Impact processing is synchronous. Preserve sample order and Float64 precision
// across materials so the pile sees exactly the same sequence of deposits.
const radial = Float64Array.from({length: 256}, (_, i) => Math.pow((i + .5) / 256, .72));
const sampleX = new Float64Array(256), sampleY = new Float64Array(256);

/** Bounded aggregate pulses. No rigid bodies are allocated by a tower collapse. */
export function applyCoreImpact(town: Town, dozer: Dozer, particles: ParticlePool, impact: CoreImpact, events: WorldEvent[]): void {
  const b = impact.building, cx = b.x + b.w * b.cellSize / 2, cy = b.y + b.d * b.cellSize / 2;
  const progress = (impact.pulse + 1) / b.floors;
  const radius = Math.max(b.w, b.d) * b.cellSize * (.48 + .35 * progress);
  vehicleLoad(town,cx,cy,100,radius,5,`collapse:${b.id}:${impact.pulse}`);
  const owner = town.debrisOwnerAt?.(cx, cy);
  // Fixed 256 samples distribute each material into a widening, center-heavy mound.
  // The pile's own 3x3 kernel smooths samples; ownership follows the source building.
  for (let i = 0; i < radial.length; i++) {
    const angle = i * 2.399963229728653 + impact.pulse * .37, r = radius * radial[i];
    sampleX[i] = cx + Math.cos(angle) * r;
    sampleY[i] = cy + Math.sin(angle) * r;
  }
  for (const material in impact.mass) {
    const m = material as Material, portion = impact.mass[m]! / radial.length;
    for (let i = 0; i < radial.length; i++) town.pile.addMass(sampleX[i], sampleY[i], portion, m, owner);
  }
  particles.radialDust(cx, cy, radius * .72, 24, owner);
  const dx = dozer.x - cx, dy = dozer.y - cy, distance = Math.hypot(dx, dy);
  const strength = Math.max(0, 1 - distance / (radius + 5));
  if (strength > 0) {
    dozer.vx += (distance > .01 ? dx / distance : 0) * strength * 2;
    dozer.vy += (distance > .01 ? dy / distance : 1) * strength * 2;
    dozer.track = Math.min(100, dozer.track + strength * 3);
    dozer.lastImpact = .3;
  }
  if (impact.pulse % 3 === 0) events.push({
    kind: 'collapse', x: cx, y: cy, z: 0, mag: .3 + strength * 1.7,
    material: b.construction.structure, coreCue: impact.pulse === 0 ? 'release' : 'debris',
  });
}
