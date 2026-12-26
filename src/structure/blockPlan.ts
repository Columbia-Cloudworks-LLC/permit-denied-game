import type { Material } from './materials';
import type { FixtureKind, RooftopKind } from './types';

/** Coordinates are local grid units. Heights are world units and floors are zero based. */
export const BLOCK_KINDS = ['wall', 'pillar', 'slab', 'room', 'roof', 'sign', 'unit', 'prop'] as const;
export type BlockKind = (typeof BLOCK_KINDS)[number];
export interface Block {
  id: string;
  kind: BlockKind;
  x: number;
  y: number;
  w: number;
  d: number;
  floor: number;
  turn: number;
  material: Material;
  bearing: boolean;
  strength: number;
  cash: number;
  height?: number;
  color?: number;
  hazard?: boolean;
  text?: string;
  fixture?: FixtureKind;
  unit?: RooftopKind;
  weight?: 'light' | 'heavy' | 'crushing';
}

/** Existing packages stay intact. A block with the same id replaces its generated counterpart. */
export interface BlockPlan {
  origin?: { x: number; y: number };
  blocks: Block[];
  removed: string[];
}

export const gridId = (what: 'cell' | 'tile', floor: number, x: number, y: number) =>
  what + '-' + floor + '-' + x + '-' + y;

export const blockColors: Record<Material, number> = {
  wood: 0xca955a,
  brick: 0xc36046,
  concrete: 0xb5b8ab,
  glass: 0x69c7d9,
  metal: 0x65849a,
};

export function blockColor(p: Block) {
  return p.color ?? (p.hazard ? 0xf5902a : blockColors[p.material]);
}

export function eachSquare(p: Block, visit: (x: number, y: number, edge: boolean) => void) {
  for (let i = 0; i < p.w; i++)
    for (let j = 0; j < p.d; j++) visit(p.x + i, p.y + j, !i || !j || i === p.w - 1 || j === p.d - 1);
}
