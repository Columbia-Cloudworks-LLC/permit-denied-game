import type { AssetDef } from '../world/catalog';
import type { DebrisSkin, PropPose } from '../structure/types';

export interface DamageableObject { hp: number; broken: boolean; pose: PropPose }
/** The same material response applies to room furnishings and outdoor placements. */
export function hitObject(object: DamageableObject, def: AssetDef, amount: number, nx: number, ny: number): void {
  // Fixed scenery (`immovable`) takes the hit and gives nothing: it stays a solid.
  if (object.broken || amount <= 0 || def.immovable) return;
  object.hp = Math.max(0, object.hp - amount * def.bladeMul);
  const length = Math.hypot(nx, ny) || 1;
  if (def.destruction === 'bend-snap' || def.destruction === 'topple') {
    object.pose.lean = Math.min(1, object.pose.lean + amount * .08);
    object.pose.leanX = nx / length;
    object.pose.leanY = ny / length;
  }
  if (def.destruction === 'crush') object.pose.crush = Math.min(.7, object.pose.crush + amount * .05);
}

const keepsakes: Record<string, DebrisSkin | undefined> = {
  "hay-bale-round": "reel", "hay-bale-square": "hay", "farm-implement": "harrow", "grain-bin": "tin",
  "windpump": "vanes", "water-trough": "basin", "stock-tank": "basin", "solar-panel": "pv",
  'interior-toilet': 'porcelain', 'interior-sofa': 'cushion', 'interior-diner-booth': 'cushion',
  'interior-bed': 'mattress', 'interior-fridge': 'icebox', 'interior-display-fridge': 'icebox',
  'interior-filing-cabinet': 'drawer', 'interior-office-desk': 'drawer', 'interior-washer-dryer': 'drum',
};

/** Placement supplies location and support height; the catalog supplies all breakage behavior. */
export function objectFragments(def: AssetDef, placement: { x: number; y: number; w: number; d: number; h: number; elev: number }, nx: number, ny: number) {
  const length = Math.hypot(nx, ny) || 1, dx = nx / length, dy = ny / length;
  const count = def.debris.remnants + def.debris.fragments;
  const crush = def.destruction === 'crush';
  const mass = Math.max(.01, def.mass - (crush ? def.debris.pileMass : 0)) / Math.max(1, count);
  return Array.from({ length: count }, (_, i) => {
    // Dress one existing piece, with no extra bodies or mass.
    const skin = i === 0 ? keepsakes[def.id] : undefined;
    const remnant = i < def.debris.remnants;
    const speed = def.destruction === 'roll' ? 2.4 : 1 + i * .2;
    return {
      x: placement.x + placement.w / 2 + dx * (i - .5) * .16,
      y: placement.y + placement.d / 2 + dy * (i - .5) * .16,
      ...(remnant ? remnantSize(def, placement) : { w: Math.max(.12, placement.w * .22), d: Math.max(.1, placement.d * .22) }),
      skin,
      vz: skin === 'cushion' || skin === 'mattress' ? 3.8 : skin ? 1.5 : 0,
      omega: skin ? Math.sin(placement.x * 31 + placement.y) * 5 : 0,
      material: def.material, mass, elev: placement.elev,
      pileMass: i === 0 && crush ? def.debris.pileMass : 0,
      vx: dx * speed, vy: dy * speed,
      shape: def.debris.shape, layer: remnant ? 'remnant' as const : 'fragment' as const,
    };
  });
}

/** A toppled or collapsed panel lies down, so its remnant spans the taller side of the placement. */
function remnantSize(def: AssetDef, placement: { w: number; d: number; h: number }): { w: number; d: number } {
  const tall = def.destruction === 'topple' || def.destruction === 'panel-collapse';
  const scale = def.debris.remnantScale;
  return {
    w: Math.max(.12, (tall ? Math.max(placement.w, placement.h) : placement.w) * scale),
    d: Math.max(.1, placement.d * (scale * (def.destruction === 'topple' ? .4 : 1))),
  };
}
