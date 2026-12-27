import type { Replay } from './wreckReplay';

// One graph per snapshot preserves cross-references between the bay, the
// town's vehicle list, the seeded particle pool and Wreck's target index.
// Share only the immutable model, fixed input tape and static road geometry.
// In particular, don't serialize class instances and lose their prototypes.
function snapshot(r: Replay) {
  const { session, run, fx, lot } = r;
  const seen = new Map<object, unknown>();
  for (const item of [lot.bay.asset, lot.town.network, lot.town.terrain]) seen.set(item, item);
  function copy<T>(value: T): T {
    if (!value || typeof value !== 'object') return value;
    if (seen.has(value)) return seen.get(value) as T;
    if (ArrayBuffer.isView(value)) return structuredClone(value);
    if (value instanceof Map) {
      const m = new Map();
      seen.set(value, m);
      for (const [k, v] of value) m.set(copy(k), copy(v));
      return m as T;
    }
    if (value instanceof Set) {
      const s = new Set();
      seen.set(value, s);
      for (const v of value) s.add(copy(v));
      return s as T;
    }
    const target = Array.isArray(value) ? [] : Object.create(Object.getPrototypeOf(value));
    seen.set(value, target);
    for (const key of Object.keys(value)) target[key] = copy(value[key as keyof T]);
    return target;
  }
  return copy({ lot, session, run, fx });
}

/** A bounded ring for the isolated vehicle lot. Checkpoints are consumed on
 * rewind so a resumed step can mutate its own state without another copy. */
export class Checkpoints {
  private ring: ReturnType<typeof snapshot>[] = [];
  private beforeImpact?: ReturnType<typeof snapshot>;
  save(r: Replay) {
    if (!r.lot.bay.vehicle?.custom || r.frame % 15 !== 0 || r.frame > 600) return;
    const state = snapshot(r);
    if (!r.run.moments.length) this.beforeImpact = state;
    this.ring.push(state);
    if (this.ring.length > 8) this.ring.shift();
  }
  restore(r: Replay, frame: number, clean = false) {
    let state = this.beforeImpact;
    if (!clean) for (const mark of this.ring) if (mark.session.ticks <= frame) state = mark;
    if (!state || state.session.ticks > frame) return false;
    if (this.beforeImpact && this.beforeImpact.session.ticks >= state.session.ticks) this.beforeImpact = undefined;
    this.ring = this.ring.filter((s) => s.session.ticks < state.session.ticks);
    Object.assign(r, state);
    return true;
  }
  clear() {
    this.ring.length = 0;
    this.beforeImpact = undefined;
  }
}
