import { canonicalJSON, readMap, writeMap, type Box, type MapFile } from '../../maps/document';
import { readNeighborhood, type Neighborhood } from './neighborhood';
import { openWork, store, type SaveLink } from './storage';

export type LibraryItem = MapFile | Neighborhood;
export type Section = 'map' | 'neighborhood';
export interface Card extends SaveLink {
  name: string;
  kind: Section;
  cols: number;
  rows: number;
  count: number;
  mode?: MapFile['rules']['mode'];
  thumbnail: string;
  updated: number;
  favorite: boolean;
  starter?: boolean;
  milestone?: string;
  checkpoint?: boolean;
  restoredFrom?: number;
  restoredArea?: Box;
}
const cards = () => IDBKeyRange.bound('card/', 'card/\uffff');
const key = (id: string) => 'card/' + id;
const body = (id: string) => 'body/' + id;
const metadata = (id: string) => 'versions/' + id + '/';
const documents = (id: string) => 'snapshots/' + id + '/';
const range = (prefix: string) => IDBKeyRange.bound(prefix, prefix + '\uffff');

export interface DraftSnapshot {
  item: MapFile;
  thumbnail: string;
  count: number;
}
interface Restore {
  from: number;
  active: boolean;
  area?: Box;
  draft?: DraftSnapshot;
}
export function isBlock(item: LibraryItem): item is Neighborhood {
  return 'kind' in item && item.kind === 'neighborhood' && 'cols' in item;
}
export function describeItem(item: LibraryItem, thumbnail: string, count = Object.keys(item.objects).length): Card {
  const block = isBlock(item);
  return {
    id: '',
    version: 0,
    name: item.name,
    kind: block ? 'neighborhood' : 'map',
    cols: block ? item.cols : item.size,
    rows: block ? item.rows : item.size,
    count,
    mode: block ? undefined : item.rules.mode,
    thumbnail,
    updated: Date.now(),
    favorite: false,
  };
}
export function serialize(item: LibraryItem) {
  return isBlock(item) ? canonicalJSON(item) : writeMap(item);
}
function read<T>(request: IDBRequest<T>) {
  return new Promise<T>((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error);
  });
}
// Keep document payloads out of gallery scans. Both parts of a save commit in the same transaction.
export async function listCards(): Promise<Card[]> {
  const db = await openWork();
  return read(db.transaction(store).objectStore(store).getAll(cards()));
}
export async function loadItem(card: Card): Promise<LibraryItem> {
  const db = await openWork();
  const tx = db.transaction(store).objectStore(store);
  const [current, raw] = await Promise.all([read(tx.get(key(card.id))), read(tx.get(body(card.id)))]);
  if (!current || current.version !== card.version || !raw) throw Error('This save changed. Reopen the Library.');
  return card.kind === 'map' ? readMap(raw) : readNeighborhood(raw);
}
const changed = 'This save changed in another tab. Reopen the Library or save a copy.';

/** The current version remains in card/ and body/ so existing libraries need no migration. */
export async function listVersions(id: string): Promise<Card[]> {
  const db = await openWork();
  const s = db.transaction(store).objectStore(store);
  const [head, prior] = await Promise.all([
    read<Card | undefined>(s.get(key(id))),
    read<Card[]>(s.getAll(range(metadata(id)))),
  ]);
  if (!head || head.kind !== 'map') throw Error('This map is no longer in the library.');
  return [head, ...prior.sort((a, b) => b.version - a.version)];
}
export async function loadVersion(head: Card, version: number): Promise<MapFile> {
  const db = await openWork();
  const s = db.transaction(store).objectStore(store);
  const [current, raw] = await Promise.all([
    read<Card | undefined>(s.get(key(head.id))),
    read<string | undefined>(s.get(version === head.version ? body(head.id) : documents(head.id) + version)),
  ]);
  if (!current || current.version !== head.version) throw Error(changed);
  if (!raw) throw Error('That map version is unavailable.');
  return readMap(raw);
}

export async function labelVersion(head: Card, card: Card, text: string) {
  const db = await openWork();
  const milestone = text.trim().slice(0, 60);
  const id = head.id;
  if (id !== card.id || card.kind !== 'map') throw Error('Choose a saved version.');
  const path = card.version === head.version ? key(id) : metadata(id) + card.version;
  return new Promise<string>((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    const s = tx.objectStore(store);
    const newer = s.get(key(id)),
      q = s.get(path);
    q.onsuccess = () => {
      const entry = q.result as Card | undefined;
      if (
        newer.result?.version !== head.version ||
        !entry ||
        entry.version !== card.version ||
        entry.milestone !== card.milestone
      ) {
        tx.abort();
        reject(Error(changed));
        return;
      }
      s.put({ ...entry, milestone }, path);
    };
    tx.oncomplete = () => resolve(milestone);
    tx.onabort = () => reject(tx.error ?? Error(changed));
  });
}

/** Queue the old body read before overwriting it. A missing body or failed archive aborts the entire save. */
function archive(s: IDBObjectStore, old: Card) {
  s.add(old, metadata(old.id) + old.version);
  const previous = s.get(body(old.id));
  previous.onsuccess = () => {
    if (typeof previous.result !== 'string') {
      s.transaction.abort();
      return;
    }
    s.add(previous.result, documents(old.id) + old.version);
  };
}
async function edit<T>(operation: (s: IDBObjectStore, existing: Card[]) => T): Promise<T> {
  const db = await openWork();
  return new Promise<T>((resolve, reject) => {
    const tx = db.transaction(store, 'readwrite');
    const s = tx.objectStore(store);
    const q = s.getAll(cards());
    let result: T;
    q.onsuccess = () => {
      try {
        result = operation(s, q.result);
      } catch (error) {
        tx.abort();
        reject(error);
      }
    };
    tx.oncomplete = () => resolve(result);
    tx.onabort = () =>
      reject(
        tx.error?.name === 'QuotaExceededError'
          ? Error('Browser storage is full. Export your draft before freeing space.')
          : (tx.error ?? Error('Could not update the Library. Your last save is intact.')),
      );
  });
}
export async function saveItem(
  item: LibraryItem,
  thumb: string,
  count?: number,
  link?: SaveLink,
  restore?: Restore,
): Promise<Card> {
  const card = describeItem(item, thumb, count);
  const raw = serialize(item);
  // A local snapshot must still be readable by the receiving editor.
  if (isBlock(item)) readNeighborhood(raw);
  else readMap(raw);
  const id = link?.id ?? crypto.getRandomValues(new Uint32Array(4)).join('-');
  const draft = restore?.draft;
  const backup = draft ? writeMap(draft.item) : undefined;
  if (backup) readMap(backup);
  return edit((s, existing) => {
    const old = existing.find((c) => c.id === id);
    if (link && (!old || old.version !== link.version || old.kind !== card.kind)) throw Error(changed);
    if (
      existing.some(
        (c) => c.id !== id && c.kind === card.kind && c.name.trim().toLowerCase() === card.name.trim().toLowerCase(),
      )
    )
      throw Error('That name is taken. Choose a different name.');
    let version = old?.version ?? 0;
    if (old?.kind === 'map') archive(s, old);
    if (restore) {
      if (!old || old.kind !== 'map' || card.kind !== 'map' || old.name !== card.name) throw Error(changed);
      if (draft && backup) {
        const checkpoint: Card = {
          ...describeItem(draft.item, draft.thumbnail, draft.count),
          id,
          version: ++version,
          checkpoint: true,
        };
        s.add(checkpoint, metadata(id) + version);
        s.add(backup, documents(id) + version);
      }
      card.restoredFrom = restore.from;
      if (restore.area) card.restoredArea = restore.area;
    }
    Object.assign(card, { id, version: version + 1, favorite: old?.favorite ?? false });
    if (restore?.active) s.put({ raw, link: { id, version: card.version }, changed: false }, 'draft');
    s.put(raw, body(id));
    s.put(card, key(id));
    return card;
  });
}
export async function removeItem(link: SaveLink) {
  return edit((s, existing) => {
    if (existing.find((c) => c.id === link.id)?.version !== link.version) throw Error(changed);
    s.delete(key(link.id));
    s.delete(body(link.id));
    s.delete(range(metadata(link.id)));
    s.delete(range(documents(link.id)));
  });
}
export async function favorite(card: Card) {
  return edit((s, existing) => {
    const current = existing.find((c) => c.id === card.id);
    if (!current) throw Error(changed);
    current.favorite = !current.favorite;
    s.put(current, key(card.id));
    return current.favorite;
  });
}
