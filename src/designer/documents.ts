import { chassisId, stockVehicleSource } from '../vehicle/definitions';
import { propModel } from '../garage/specialModels';
import { ASSET_CATALOG } from '../world/catalog';
import { listCatalog, openCatalogItem } from './catalog';
import {
  canonicalFiles,
  cloneDraft,
  draftFromFiles,
  nextDraftId,
  parseDraft,
  primaryFile,
  type DraftPackage,
  type Subject,
} from './package';
import { canonicalJson, canonicalize, fileKind } from './schema';
import type { Block, BlockPlan } from '../structure/blockPlan';

export const stock = listCatalog();
export const props = ASSET_CATALOG.filter(
  (a) => !a.id.startsWith('interior-') && !a.immovable && a.boxes.length && !propModel(a.id),
);
export const categories = ['Building', 'Prop', 'Landmark', 'Vehicle'] as const;
export type Category = (typeof categories)[number];
export interface Source {
  id: string;
  label?: string;
  name?: string;
  blockPlan?: BlockPlan;
  w?: number;
  d?: number;
  floors?: number;
  footprint?: string[][];
  [key: string]: unknown;
}
export const source = (d: DraftPackage) => JSON.parse(primaryFile(d).text) as Source;
export const title = (d: DraftPackage) => String(source(d)[d.kind === 'building' ? 'label' : 'name'] ?? d.id);
export const category = (d: DraftPackage): Category =>
  d.kind === 'prop'
    ? 'Prop'
    : d.kind === 'vehicle'
      ? 'Vehicle'
      : source(d).monument
        ? 'Landmark'
        : 'Building';
export function readSubject(d: DraftPackage): Subject {
  const result = parseDraft(d);
  if (!result.ok) throw Error(result.issues.join(' · '));
  if (result.subject.definition.id !== d.id) throw Error('The asset ID must match the package.');
  return result.subject;
}
export function canonical(d: DraftPackage): DraftPackage {
  const files = canonicalFiles(d).sort(
    (a, b) =>
      Number(!a.name.endsWith('.' + d.kind + '.json')) - Number(!b.name.endsWith('.' + d.kind + '.json')) ||
      a.name.localeCompare(b.name, 'en'),
  );
  return { ...d, files, schemaVersion: 1 };
}
export function stockCopy(id: string, customId = nextDraftId(id)) {
  const item = stock.find((i) => i.id === id);
  if (!item) throw Error('Unknown asset ' + id);
  const draft = canonical(cloneDraft(openCatalogItem(item), customId));
  // Keep the model separate from the editable package name, id and fleet number.
  if (draft.kind === 'vehicle') {
    const file = stockVehicleSource(id);
    return editSource(draft, (s) => (s.modelId ??= file ? chassisId(file) : id));
  }
  return draft.kind === 'building'
    ? editSource(draft, (s) => {
        s.blockPlan ??= { origin: { x: s.w! / 2, y: s.d! / 2 }, blocks: [], removed: [] };
      })
    : draft;
}
export function newProp(base = 'crate-stack', id = nextDraftId('prop')) {
  // Older prop packages can still be opened, resized and saved.
  const p = (propModel(base) ? ASSET_CATALOG : props).find((p) => p.id === base) ?? props[0];
  const { w: width, d: depth, h: height } = p.footprint;
  const entry = {
    id,
    base: p.id,
    name: p.id.replaceAll('-', ' '),
    width,
    depth,
    height,
    turn: 0,
    cash: p.cash,
    strength: 3,
  };
  return canonical(draftFromFiles([{ name: 'main.prop.json', text: JSON.stringify(entry) }]));
}
export function newAsset(kind: Category, id = nextDraftId(kind.toLowerCase())) {
  if (kind === 'Vehicle') return stockCopy('pickup', id);
  if (kind === 'Prop') return newProp('crate-stack', id);
  if (kind === 'Landmark') return stockCopy('liberty-statue', id);
  const file = {
    version: 1,
    id,
    label: 'New building',
    kind: 'house',
    w: 8,
    d: 6,
    floors: 1,
    construction: 'timber-house',
    roof: 'flat',
    theme: 'ranch',
    windowStride: 0,
    layout: 'main.layout.json',
    footprint: [Array(6).fill('........')],
    openings: [],
    zones: { residential: 1, commercial: 1, industrial: 0 },
    features: { awning: false, porch: false, garage: false, chimney: false, parapet: false },
    blockPlan: { origin: { x: 0, y: 0 }, blocks: [], removed: [] },
  };
  return canonical(
    draftFromFiles([
      { name: 'main.building.json', text: JSON.stringify(file) },
      { name: 'main.layout.json', text: JSON.stringify({ rooms: [], partitions: false }) },
    ]),
  );
}
export function editSource(d: DraftPackage, mutate: (s: Source) => void) {
  const f = primaryFile(d),
    s = source(d);
  const { modelId, body, family, steering } = s;
  mutate(s);
  // A freeform change to a different chassis must not claim the old body.
  if (modelId && modelId === s.modelId && (body !== s.body || family !== s.family || steering !== s.steering))
    delete s.modelId;
  return {
    ...d,
    files: d.files.map((file) => (file === f ? { ...file, text: canonicalJson(file.name, s) } : file)),
  };
}
export function resize(s: Source, w: number, d: number, floors: number) {
  if (![w, d, floors].every((x) => Number.isInteger(x) && x > 0 && x <= 64) || w * d * floors > 8192)
    throw Error('Use 1 to 64 squares per side and up to 8,192 squares overall.');
  if (floors > s.floors!) s.blockPlan ??= { origin: { x: 0, y: 0 }, blocks: [], removed: [] };
  if (s.footprint) {
    const filled = s.footprint.some((f) => f.some((row) => row.includes('#')));
    s.footprint = Array.from({ length: floors }, (_, f) =>
      Array.from({ length: d }, (_, y) =>
        (s.footprint?.[f]?.[y] ?? '').slice(0, w).padEnd(w, filled && f < s.floors! ? '#' : '.'),
      ),
    );
  }
  Object.assign(s, { w, d, floors });
}
export function changeBlocks(d: DraftPackage, upsert: Block[], remove: string[] = []) {
  return editSource(d, (s) => {
    const plan = (s.blockPlan ??= { origin: { x: 0, y: 0 }, blocks: [], removed: [] });
    const parts = new Map(plan.blocks.map((p) => [p.id, p])),
      removed = new Set(plan.removed);
    for (const id of remove) {
      parts.delete(id);
      if (!id.startsWith('part-')) removed.add(id);
    }
    for (const p of upsert) {
      parts.set(p.id, { ...parts.get(p.id), ...p });
      removed.delete(p.id);
      if (p.floor >= s.floors!) resize(s, s.w!, s.d!, p.floor + 1);
    }
    plan.blocks = [...parts.values()].sort((a, b) => a.id.localeCompare(b.id, 'en'));
    plan.removed = [...removed].sort();
  });
}

/** Portable files are JSON objects, never encoded JSON strings, paths or scripts. */
export function writeAsset(d: DraftPackage) {
  const files = Object.fromEntries(canonical(d).files.map((f) => [f.name, JSON.parse(f.text)]));
  return (
    JSON.stringify(
      { ...(canonicalize(d.extensions, undefined) as object), schemaVersion: 1, files },
      null,
      2,
    ) + '\n'
  );
}
export function importFiles(picked: { name: string; text: string }[]) {
  let extensions: Record<string, unknown> | undefined;
  if (picked.length === 1) {
    const entry = JSON.parse(picked[0].text);
    if (entry?.files && !Array.isArray(entry.files)) {
      const { schemaVersion, files, ...rest } = entry;
      if (schemaVersion !== 1) throw Error('This asset needs schema version 1.');
      extensions = rest;
      picked = Object.entries(files).map(([name, data]) => ({ name, text: JSON.stringify(data) }));
    }
  }
  if (
    picked.length > 256 ||
    new Set(picked.map((f) => f.name)).size !== picked.length ||
    picked.some((f) => !fileKind(f.name) || !/^[a-zA-Z0-9_-]+\.[a-z]+\.json$/.test(f.name))
  )
    throw Error('Choose an exported asset or its JSON package files.');
  const d = canonical({ ...draftFromFiles(picked), extensions });
  if (
    !/^[a-z0-9][a-z0-9-]*$/.test(d.id) ||
    d.files.length !== picked.length ||
    picked.filter((f) => ['building', 'prop', 'vehicle'].includes(fileKind(f.name)!)).length !== 1
  )
    throw Error('Use one asset with a lowercase ID, digits and dashes.');
  readSubject(d);
  return d;
}
export const readAsset = (text: string) => importFiles([{ name: 'asset.json', text }]);

export interface Snapshot {
  draft: DraftPackage;
  selected: string;
}
interface Command {
  before: Snapshot;
  after: Snapshot;
}
/** A transaction is one gesture, regardless of how many samples were previewed. */
export class Commands {
  past: Command[] = [];
  future: Command[] = [];
  private start?: Snapshot;
  constructor(public now: Snapshot) {}
  begin() {
    this.start ??= this.now;
  }
  preview(after: Snapshot) {
    this.begin();
    this.now = after;
  }
  cancel() {
    if (this.start) this.now = this.start;
    this.start = undefined;
  }
  commit() {
    const before = this.start;
    this.start = undefined;
    if (!before || writeAsset(before.draft) === writeAsset(this.now.draft)) return false;
    this.past.push({ before, after: this.now });
    this.future = [];
    return true;
  }
  undo() {
    this.cancel();
    const cmd = this.past.pop();
    if (cmd) {
      this.future.push(cmd);
      this.now = cmd.before;
    }
  }
  redo() {
    this.cancel();
    const cmd = this.future.pop();
    if (cmd) {
      this.past.push(cmd);
      this.now = cmd.after;
    }
  }
}
