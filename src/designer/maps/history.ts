import type { MapFile } from '../../maps/document';

// Commands retain only changed entries, including all side effects of a gesture.
type Table = 'tiles' | 'objects' | 'pins' | 'rules' | '';
type Change = { table: Table; key: string; before: unknown; after: unknown };
interface Command {
  changes: Change[];
  label: string;
}
export class History {
  private past: Command[] = [];
  private future: Command[] = [];
  // History position, not depth, identifies a named save after undoing and branching.
  private savedAt: Command | null | undefined = null;
  markSaved(changed = false) {
    this.savedAt = changed ? undefined : (this.past.at(-1) ?? null);
  }
  get changed() {
    return this.savedAt !== (this.past.at(-1) ?? null);
  }
  get undoLabel() {
    return this.past.at(-1)?.label;
  }
  get redoLabel() {
    return this.future.at(-1)?.label;
  }
  record(label: string, before: MapFile, after: MapFile, prepare?: () => void) {
    const changes: Change[] = [];
    const diff = (table: Table, a: object, b: object) => {
      for (const key of new Set([...Object.keys(a), ...Object.keys(b)])) {
        if (!table && ['tiles', 'objects', 'pins', 'rules'].includes(key)) continue;
        const old = a[key as keyof typeof a],
          next = b[key as keyof typeof b];
        if (JSON.stringify(old) !== JSON.stringify(next))
          changes.push({ table, key, before: structuredClone(old), after: structuredClone(next) });
      }
    };
    diff('', before, after);
    for (const t of ['tiles', 'objects', 'pins', 'rules'] as const) diff(t, before[t], after[t]);
    if (!changes.length) return false;
    // Only commit the command once the new scene fits the engine's limits.
    prepare?.();
    this.past.push({ label, changes });
    this.future = [];
    return true;
  }
  step(doc: MapFile, redo = false) {
    const command = (redo ? this.future : this.past).pop();
    if (!command) return;
    for (const c of command.changes) {
      const table = (c.table ? doc[c.table] : doc) as Record<string, unknown>;
      const data = redo ? c.after : c.before;
      if (data === undefined) delete table[c.key];
      else table[c.key] = structuredClone(data);
    }
    (redo ? this.past : this.future).push(command);
    return command.label;
  }
}
