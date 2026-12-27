import type { Material } from '../structure/materials';

export const sides = [
  'south',
  'south-west',
  'west',
  'north-west',
  'north',
  'north-east',
  'east',
  'south-east',
] as const;
export const bearings = ['south', 'west', 'north', 'east'] as const;
export const effects = ['dust', 'sparks', 'smoke', 'scorch', 'blast', 'spill'] as const;
export const actions = [...effects, 'weaken', 'lean', 'break', 'drop'] as const;
export const triggers = ['impact', 'hit', 'break', 'fall', 'after', 'start'] as const;
export const swatches = ['glass', 'brick', 'wood', 'metal', 'concrete', 'ash'] as const;
export const seams = ['normal', 'weak', 'hinge', 'weld'] as const;
export const finishes = ['normal', 'cracks', 'scorch', 'scrap', 'machine', 'pile'] as const;
export const stays = ['light', 'normal', 'heavy'] as const;
export const speeds = ['crawl', 'cruise', 'ram', 'boost'] as const;
type Member<T extends readonly string[]> = T[number];
export type Direction = Member<typeof bearings>;
export type Action = Member<typeof actions>;
export type Aim = { side: Member<typeof sides>; offset: number; speed: Member<typeof speeds>; blade: boolean };
export const defaultAim: Aim = { side: 'south', offset: 0, speed: 'ram', blade: true };

export interface Rule {
  target: string;
  seam?: Member<typeof seams>;
  strength?: number;
  direction?: Direction;
  debris?: Member<typeof swatches>;
  size?: number;
  scatter?: number;
  stay?: Member<typeof stays>;
  tint?: string;
  finish?: Member<typeof finishes>;
}
export interface Cue {
  id: string;
  target: string;
  source: string;
  when: Member<typeof triggers>;
  after?: string;
  delay: number;
  action: Action;
  direction?: Direction;
  scale?: number;
  linger?: number;
  tint?: string;
  punch?: number;
  burst?: 'steam' | 'arc' | 'glass' | 'flame';
  minDamage?: number;
  shake?: number;
  offset?: [number, number, number];
}
export type Preset = {
  name: string;
  rule: Rule;
  effect?: Action;
  stamp?: Pick<Cue, 'delay' | 'direction' | 'scale' | 'linger' | 'tint' | 'punch' | 'offset'>;
};
export interface Plan {
  rules: Rule[];
  cues: Cue[];
  presets?: Preset[];
  preview?: Aim;
}
export const emptyPlan = (): Plan => ({ rules: [], cues: [] });
export const material = (r: Rule): Material => (r.debris === 'ash' ? 'wood' : (r.debris ?? 'concrete'));
export const pigment = (r: Rule | Cue) =>
  r.tint ? parseInt(r.tint.slice(1), 16) : 'debris' in r && r.debris === 'ash' ? 0x474745 : undefined;
export const resistance = (r?: Rule) =>
  (r?.strength ?? 1) * (r?.seam === 'weak' ? 0.48 : r?.seam === 'weld' ? 2.2 : r?.seam === 'hinge' ? 0.8 : 1);
export function vector(side: Direction, turn = 0) {
  const i = (bearings.indexOf(side) + turn) % 4;
  return { x: i === 1 ? -1 : i === 3 ? 1 : 0, y: i === 0 ? 1 : i === 2 ? -1 : 0 };
}

function check(ok: unknown): asserts ok {
  if (!ok) throw Error('Invalid destruction settings. Check the targets, cues and value ranges.');
}
const key = (v: unknown) => typeof v === 'string' && v.length > 0 && v.length <= 256;
const range = (v: unknown, min: number, max: number) =>
  typeof v === 'number' && Number.isFinite(v) && v >= min && v <= max;
function validStamp(c: NonNullable<Preset['stamp']>) {
  appearance(c);
  check(Number.isInteger(c.delay) && range(c.delay, 0, 3600));
  check(c.scale === undefined || range(c.scale, 0.25, 3));
  check(c.linger === undefined || range(c.linger, 0.25, 3));
  check(c.punch === undefined || (Number.isInteger(c.punch) && range(c.punch, 0, 6)));
  check(
    c.offset === undefined ||
      (Array.isArray(c.offset) && c.offset.length === 3 && c.offset.every((n) => range(n, -128, 128))),
  );
}
function appearance(a: Pick<Cue, 'direction' | 'tint'>) {
  check(a.direction === undefined || bearings.includes(a.direction));
  check(a.tint === undefined || (typeof a.tint === 'string' && /^#[0-9a-f]{6}$/i.test(a.tint)));
}
function validRule(r: Rule) {
  check(r && key(r.target));
  appearance(r);
  check(r.seam === undefined || seams.includes(r.seam));
  check(r.strength === undefined || range(r.strength, 0.2, 3));
  check(r.debris === undefined || swatches.includes(r.debris));
  check(r.size === undefined || range(r.size, 0.25, 2));
  check(r.scatter === undefined || range(r.scatter, 0, 3));
  check(r.stay === undefined || stays.includes(r.stay));
  check(r.finish === undefined || finishes.includes(r.finish));
}

/** Read only declarative data. Authoring keeps extra fields in the original package. */
export function parsePlan(raw: unknown): Plan {
  const p = raw as Plan;
  check(p && Array.isArray(p.rules) && p.rules.length <= 4096 && Array.isArray(p.cues) && p.cues.length <= 128);
  const ids = new Set<string>();
  for (const r of p.rules) {
    validRule(r);
    check(!ids.has(r.target));
    ids.add(r.target);
  }
  ids.clear();
  for (const c of p.cues) {
    check(c && key(c.id) && !ids.has(c.id) && key(c.target) && key(c.source));
    ids.add(c.id);
    check(actions.includes(c.action) && triggers.includes(c.when) && (c.after === undefined || key(c.after)));
    validStamp(c);
    check(c.burst === undefined || ['steam', 'arc', 'glass', 'flame'].includes(c.burst));
    check(c.minDamage === undefined || range(c.minDamage, 0, 1));
    check(c.shake === undefined || range(c.shake, 0, 1));
  }
  if (p.preview !== undefined) {
    const a = p.preview;
    check(
      a && sides.includes(a.side) && speeds.includes(a.speed) && range(a.offset, -1, 1) && typeof a.blade === 'boolean',
    );
  }
  if (p.presets !== undefined) {
    check(Array.isArray(p.presets) && p.presets.length <= 32);
    for (const preset of p.presets) {
      check(preset && key(preset.name) && (!preset.effect || actions.includes(preset.effect)));
      validRule(preset.rule);
      if (preset.stamp) validStamp(preset.stamp);
    }
  }
  return p;
}

/** Missing parts and incomplete chains can be fixed without losing the rest of a draft. */
export function warnings(p: Plan, parts: ReadonlySet<string>) {
  const out = new Set<string>();
  const missing = (id: string) => {
    if (!parts.has(id)) out.add('Missing part · ' + id);
  };
  for (const r of p.rules) missing(r.target);
  const byId = new Map(p.cues.map((c) => [c.id, c]));
  for (const c of p.cues) {
    missing(c.target);
    if (c.when === 'break' || c.when === 'fall' || c.when === 'hit') missing(c.source);
    const path = new Set<string>();
    let next: Cue | undefined = c;
    while (next?.when === 'after') {
      if (path.has(next.id)) {
        out.add('Loop in cue chain · ' + next.id);
        break;
      }
      path.add(next.id);
      next = byId.get(next.after ?? '');
      if (!next) out.add('Missing earlier cue · ' + c.id);
    }
  }
  if (p.cues.filter((c) => c.action === 'blast').length > 8) out.add('High blast count · space out the effects');
  if (p.cues.reduce((sum, c) => sum + Math.round(14 * (c.scale ?? 1) * (c.linger ?? 1)), 0) > 480)
    out.add('Dense effects · some particles may be skipped');
  return [...out];
}
