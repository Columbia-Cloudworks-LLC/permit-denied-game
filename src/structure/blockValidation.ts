import { BLOCK_KINDS, eachSquare, type BlockPlan } from './blockPlan';
import { MATERIALS } from './materials';
import { ROOFTOP_KINDS } from './rooftop';
import { CONTENT_ASSETS } from '../world/contents';

const fixtures = new Set(CONTENT_ASSETS.map((a) => a.id.slice(9)));
export function validateBlockPlan(plan: BlockPlan, w: number, d: number, floors: number) {
  if (plan.blocks.length > 8192 || plan.removed.length > 32768) return ['Too many parts'];
  const errors: string[] = [],
    ids = new Set<string>(),
    occupied = new Set<string>();
  let cells = 0;
  for (const p of plan.blocks) {
    const integral = [p.x, p.y, p.w, p.d].every(Number.isInteger);
    if (
      !/^[A-Za-z0-9_.-]{1,128}$/.test(p.id) ||
      ids.has(p.id) ||
      !BLOCK_KINDS.includes(p.kind) ||
      !Number.isInteger(p.floor) ||
      p.floor < 0 ||
      p.floor >= floors ||
      p.x < 0 ||
      p.y < 0 ||
      p.w <= 0 ||
      p.d <= 0 ||
      p.x + p.w > w + 1e-6 ||
      p.y + p.d > d + 1e-6 ||
      (!integral && p.kind !== 'prop') ||
      ![0, 1, 2, 3].includes(p.turn) ||
      !Object.hasOwn(MATERIALS, p.material) ||
      !Number.isInteger(p.strength) ||
      p.strength < 1 ||
      p.strength > 5 ||
      p.cash < 0 ||
      p.cash > 100000 ||
      (p.height !== undefined && (p.height <= 0 || p.height > 10)) ||
      (p.color !== undefined && (!Number.isInteger(p.color) || p.color < 0 || p.color > 0xffffff)) ||
      (p.weight !== undefined && !['light', 'heavy', 'crushing'].includes(p.weight)) ||
      (p.kind === 'prop' && (!p.fixture || !fixtures.has(p.fixture))) ||
      (p.kind === 'unit' &&
        (!p.unit ||
          !Object.hasOwn(ROOFTOP_KINDS, p.unit) ||
          p.w !== (p.turn % 2 ? 1 : ROOFTOP_KINDS[p.unit].span) ||
          p.d !== (p.turn % 2 ? ROOFTOP_KINDS[p.unit].span : 1))) ||
      (p.kind === 'sign' && (p.w > 4 || p.d > 4 || !/^[A-Z0-9 ]{0,16}$/.test(p.text ?? '')))
    ) {
      errors.push('Invalid part ' + p.id);
      continue;
    }
    ids.add(p.id);
    cells += Math.ceil(p.w) * Math.ceil(p.d);
    if (cells > 49152) return ['Too many occupied squares'];
    if (p.kind === 'prop') continue;
    let overlap = false;
    eachSquare(p, (x, y, edge) => {
      const claim = (layer: string) => {
        const key = [layer, p.floor, x, y].join('/');
        if (occupied.has(key)) overlap = true;
        occupied.add(key);
      };
      if (p.kind === 'room') {
        claim('slab');
        if (edge) claim('wall');
      } else claim(p.kind === 'pillar' ? 'wall' : p.kind);
    });
    if (overlap) errors.push('Overlapping part ' + p.id);
  }
  return errors;
}
